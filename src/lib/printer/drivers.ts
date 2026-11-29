import {
	describeStatus,
	imageDataToRows as ypRows,
	buildStream,
	printJob as ypPrint
} from '@slastra/yplib';
import { connect as ypConnect } from '@slastra/yplib/web-bluetooth';
import {
	Cmd,
	buildPage,
	describeHeartbeat,
	exchange,
	imageDataToRows as nbRows,
	printJob as nbPrint,
	readHeartbeat,
	readRfidInfo,
	type RfidInfo
} from '@slastra/nblib';
import {
	connect as nbConnect,
	hasBluetooth as nbHasBluetooth,
	isSecureContext as nbIsSecure
} from '@slastra/nblib/web-bluetooth';
import {
	buildLabel,
	describeStatus as tsDescribe,
	isFault as tsIsFault,
	imageDataToRows as tsRows,
	printJob as tsPrint,
	type MediaType
} from '@slastra/tsplib';
import {
	connect as tsConnect,
	hasBluetooth as tsHasBluetooth,
	isSecureContext as tsIsSecure
} from '@slastra/tsplib/web-bluetooth';
import { leadFeed, trimAcross } from './feed';
import { MODELS, type PrintDirection, type PrinterId, type PrinterModel } from './models';

/** What the status dot and its caption say. */
export interface PrinterStatus {
	/** null when the printer did not answer — unknown is not the same as faulted. */
	ready: boolean | null;
	text: string;
	/**
	 * Whether the printer read a tag in the loaded roll. Only models with a
	 * reader report it, and only while paper is present. False is worth a
	 * warning on its own: the B1 still accepts a job on untagged stock, but
	 * burns it at near-zero density so the label comes out blank.
	 */
	tagRead?: boolean;
}

/** Firmware and hardware revisions as the printer reports them, "5.20" style. */
export interface PrinterVersions {
	firmware: string;
	hardware: string;
}

export interface PrintRunOptions {
	/** Burn density. Ignored by printers that do not expose it. */
	density: number;
	/** Stock type. Ignored by printers that do not expose it. */
	labelType: number;
	/** Which edge of the label feeds first. */
	direction: PrintDirection;
	onProgress?: (done: number, total: number) => void;
	signal?: AbortSignal;
}

/**
 * A connected printer, in the vocabulary this app uses. Everything below the
 * seam — framing, rasterizing, chunking, pacing — belongs to the protocol
 * library behind it, and the three are shaped nothing alike: YPL streams a
 * framed raster one way, NIIMBOT holds a request/response conversation, and
 * the TSPL printers take plain TSPL down a BLE pipe, metered by credits where
 * the printer returns them and checked by a status query where it answers one.
 */
export interface PrinterLink {
	readonly deviceName: string;
	disconnect(): void;
	readStatus(): Promise<PrinterStatus>;
	/**
	 * Print each canvas, rendered lazily so a thousand-row batch does not
	 * rasterize a thousand labels up front.
	 */
	print(builds: (() => Promise<HTMLCanvasElement>)[], options: PrintRunOptions): Promise<number>;
	/**
	 * Read the tag in the loaded roll, where the printer has a reader at all.
	 * Absent on models that do not, so a caller can offer the control only
	 * where it means something rather than showing one that always fails.
	 */
	readRfid?(): Promise<RfidInfo | null>;
	/**
	 * Firmware and hardware versions, where the protocol exposes them. Shown
	 * so a user chasing a firmware image knows which one fits their unit.
	 */
	readVersions?(): Promise<PrinterVersions>;
}

export interface PrinterDriver {
	readonly model: PrinterModel;
	hasBluetooth(): boolean;
	isSecureContext(): boolean;
	connect(onDisconnect: () => void): Promise<PrinterLink>;
}

function imageData(cv: HTMLCanvasElement): ImageData {
	const ctx = cv.getContext('2d', { willReadFrequently: true });
	if (!ctx) throw new Error('canvas has no 2d context');
	return ctx.getImageData(0, 0, cv.width, cv.height);
}

const y50p: PrinterDriver = {
	model: MODELS.y50p,
	hasBluetooth: () => typeof navigator !== 'undefined' && 'bluetooth' in navigator,
	isSecureContext: () => typeof window !== 'undefined' && window.isSecureContext,
	async connect(onDisconnect) {
		const link = await ypConnect({ onDisconnect });
		return {
			deviceName: link.deviceName,
			disconnect: () => link.disconnect(),
			async readStatus() {
				const v = await link.readStatus();
				// silence is unknown, not a fault: the dot stays grey rather than red
				if (v === null) return { ready: null, text: 'unknown' };
				return { ready: v === 0, text: describeStatus(v) };
			},
			print(builds, { onProgress, signal }) {
				return ypPrint(
					link,
					builds.map((build) => async () => {
						const cv = await build();
						// YPL carries the media width in millimetres and refuses a row
						// that is not exactly that wide, so it comes from the canvas
						return buildStream(ypRows(imageData(cv)), Math.round(cv.width / 8));
					}),
					{ onProgress, signal }
				);
			}
		};
	}
};

const b1: PrinterDriver = {
	model: MODELS.b1,
	hasBluetooth: nbHasBluetooth,
	isSecureContext: nbIsSecure,
	async connect(onDisconnect) {
		const link = await nbConnect({ onDisconnect });
		return {
			deviceName: link.deviceName,
			disconnect: () => link.disconnect(),
			async readStatus() {
				try {
					const hb = await readHeartbeat(link);
					const text = describeHeartbeat(hb);
					// the tag flag means nothing with no roll to read, so it is only
					// reported while paper is in
					const tagRead = hb.paperInserted === true ? hb.paperRfidSuccess : undefined;
					return { ready: text === 'ready', text, tagRead };
				} catch {
					// a printer mid-job answers its heartbeat late; unknown beats a lie,
					// and it must not read as a fault either
					return { ready: null, text: 'unknown' };
				}
			},
			print(builds, { density, labelType, direction, onProgress, signal }) {
				// Some stock starts the page short of the label edge; the lead is
				// blank feed before the design, which buildPage collapses into a
				// single packet so it costs nothing on the wire.
				const offsetMm = MODELS.b1.labelTypes.find((t) => t.value === labelType)?.feedOffsetMm ?? 0;
				const lead = Math.round(offsetMm * MODELS.b1.dotsPerMm);
				return nbPrint(
					link,
					builds.map((build) => async () => {
						const cv = await build();
						// Stock is sold as 50 mm and the head is 48, so a full-width
						// design loses 1 mm of bleed off each edge here rather than
						// being refused or shrunk.
						const rows = trimAcross(nbRows(imageData(cv)), MODELS.b1.printheadDots, direction);
						return buildPage(leadFeed(rows, lead, direction), {
							direction,
							printheadPixels: MODELS.b1.printheadDots,
							// A design narrower than the head would otherwise print hard
							// against one edge: the printer starts every row at dot 0
							// and has no notion of a margin.
							align: 'center'
						});
					}),
					{ density, labelType, onProgress, signal }
				);
			},
			readRfid: () => readRfidInfo(link),
			async readVersions() {
				// PrinterInfoType.SoftwareVersion = 9, HardwareVersion = 12. Each
				// answers two bytes, major then minor: 0x0514 is "5.20".
				const read = async (type: number) => {
					const { data } = await exchange(link, Cmd.PrinterInfo, [type]);
					return `${data[0] ?? 0}.${String(data[1] ?? 0).padStart(2, '0')}`;
				};
				return { firmware: await read(9), hardware: await read(12) };
			}
		};
	}
};

/** The model's stock-type values, as TSPL names them. */
const TSPL_MEDIA: Record<number, MediaType> = { 0: 'gap', 1: 'mark', 2: 'continuous' };

/**
 * The TSPL printers share one GATT layout: TSPL on `ff00`/`ff02` and a flow
 * channel on `ff03`. They differ in the name they advertise, in whether that
 * flow channel ever hands a credit back, and in whether they answer a status
 * query. tsplib knows the last from the name the printer connects under.
 */
function tsplDriver(
	model: PrinterModel,
	link: { namePrefix: string; credits: boolean }
): PrinterDriver {
	return {
		model,
		hasBluetooth: tsHasBluetooth,
		isSecureContext: tsIsSecure,
		async connect(onDisconnect) {
			const conn = await tsConnect({ ...link, onDisconnect });
			const answers = conn.printer?.status === true;
			// Asked before each label, so a jam or an open lid stops the run at
			// the next label rather than spooling the rest into it. Silence is
			// not a fault: the label still goes.
			const checked = {
				async send(bytes: Uint8Array) {
					const v = answers ? await conn.readStatus() : null;
					if (v !== null && tsIsFault(v)) throw new Error(`printer reports ${tsDescribe(v)}`);
					await conn.send(bytes);
				}
			};
			return {
				deviceName: conn.deviceName,
				disconnect: () => conn.disconnect(),
				// The Y43BT and CTP800BD answer no status query anyone has found,
				// so their dot stays grey. With credits on, a stalled job still
				// fails: tsplib gives up when the printer stops handing back write
				// credits. The PM220S answers TSPL's status byte.
				async readStatus() {
					const v = answers ? await conn.readStatus() : null;
					if (v === null) return { ready: null, text: 'unknown' };
					return { ready: !tsIsFault(v), text: tsDescribe(v) };
				},
				print(builds, { density, labelType, onProgress, signal }) {
					const media = TSPL_MEDIA[labelType] ?? 'gap';
					return tsPrint(
						checked,
						builds.map((build) => async () => {
							const cv = await build();
							// Stock wider than the head loses its overhang evenly off both
							// edges, as on the B1. Only the PM220S has any to lose.
							const rows = trimAcross(tsRows(imageData(cv)), model.printheadDots, 'top');
							// TSPL is told the label size outright, so it comes from the
							// raster: the template's size in dots, less that trim
							return buildLabel(rows, {
								widthMm: rows[0].length / model.dotsPerMm,
								heightMm: cv.height / model.dotsPerMm,
								media,
								density
							});
						}),
						{ onProgress, signal }
					);
				},
				...(answers && {
					async readVersions() {
						const config = await conn.readConfig();
						if (!config) throw new Error('printer did not answer CONFIG?');
						return { firmware: config.firmware, hardware: config.hardware };
					}
				})
			};
		}
	};
}

const y43 = tsplDriver(MODELS.y43, { namePrefix: 'Y43BT', credits: true });

// Advertises as `Shipping Printer-XXXX`. It grants ten credits on connecting
// and never returns another, so metering by credit would stall on the
// eleventh write; it takes a whole 4 × 6 raster back to back without loss.
// The cost is the only fault signal: a jammed printer no longer fails the job.
const ctp800 = tsplDriver(MODELS.ctp800, { namePrefix: 'Shipping Printer', credits: false });

// Advertises as plain `PM220S`. Its flow channel is silent, so it goes
// unmetered like the CTP800BD, but it is the one TSPL printer here that says
// how it is: a status byte before each label, and its versions on connecting.
const pm220s = tsplDriver(MODELS.pm220s, { namePrefix: 'PM220S', credits: false });

export const DRIVERS: Record<PrinterId, PrinterDriver> = { y50p, b1, y43, ctp800, pm220s };
