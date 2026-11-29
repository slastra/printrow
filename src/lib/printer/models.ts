import { LabelType, type PrintDirection } from '@slastra/nblib';

export type { PrintDirection };

export type PrinterId = 'y50p' | 'b1' | 'y43' | 'ctp800' | 'pm220s';

export interface LabelTypeOption {
	value: number;
	label: string;
	/**
	 * How far past the page start the design should begin, along the feed.
	 * On some stock the sensor that starts the page is not level with the
	 * head, so the print lands short of the label edge by a fixed amount.
	 */
	feedOffsetMm?: number;
}

/**
 * What each supported printer physically is. Pure metadata, deliberately free
 * of any transport import, so the template schema can depend on it without
 * dragging Web Bluetooth into the SSR bundle.
 *
 * The head width is the field that matters most: it is a HARD cap on whichever
 * of the label's dimensions crosses the head, and the supported printers
 * disagree about it: the Y50P and B1 by 2 mm, exactly enough to make a 50 mm
 * template unprintable on one of them, and the 4 in printers by twice the width.
 */
export interface PrinterModel {
	readonly id: PrinterId;
	readonly name: string;
	/** One line for the picker, naming what makes this model different. */
	readonly blurb: string;
	readonly dotsPerMm: number;
	/** Dots across the print head. */
	readonly printheadDots: number;
	/**
	 * Dots across the widest stock the printer takes, which is what a design
	 * is allowed to be. Where this is wider than the head, the overhang is
	 * trimmed evenly off both edges at print time: the outer strip of a
	 * label is bleed on every roll sold for it, and cropping keeps text and
	 * barcodes at the size they were drawn where scaling would not.
	 */
	readonly stockDots: number;
	readonly maxHeightMm: number;
	/** Which controls this model exposes. */
	readonly features: { direction: boolean; density: boolean; labelType: boolean };
	readonly densityRange: [number, number];
	readonly defaultDensity: number;
	readonly labelTypes: LabelTypeOption[];
	readonly defaultLabelType: number;
}

export const MODELS: Record<PrinterId, PrinterModel> = {
	y50p: {
		id: 'y50p',
		name: 'KNAON Y50P',
		blurb: '50 mm wide, 203 dpi. Also the FlashToy U8 and its white-label siblings.',
		dotsPerMm: 8,
		printheadDots: 400,
		stockDots: 400,
		maxHeightMm: 200,
		// The YPL protocol has no notion of print direction, density or stock
		// type: the raster is sent top-first and the printer decides the rest.
		features: { direction: false, density: false, labelType: false },
		densityRange: [1, 1],
		defaultDensity: 1,
		labelTypes: [],
		defaultLabelType: 0
	},
	b1: {
		id: 'b1',
		name: 'NIIMBOT B1',
		blurb: '48 mm printable, 203 dpi. Takes gap, black-mark or transparent stock.',
		dotsPerMm: 8,
		// 384 dots is 48 mm, NOT the 50 mm the stock is sold as. A 50 mm design
		// is still accepted; the driver trims 1 mm off each edge to fit the head.
		printheadDots: 384,
		stockDots: 400,
		maxHeightMm: 200,
		features: { direction: true, density: true, labelType: true },
		densityRange: [1, 5],
		defaultDensity: 3,
		labelTypes: [
			{ value: LabelType.WithGaps, label: 'Gap' },
			// The mark sensor trips 4 mm before the label edge reaches the head,
			// so without a lead the print sits 4 mm high. Measured on real stock.
			{ value: LabelType.Black, label: 'Black mark', feedOffsetMm: 4 },
			{ value: LabelType.Transparent, label: 'Transparent' }
		],
		defaultLabelType: LabelType.WithGaps
	},
	y43: {
		id: 'y43',
		name: 'Labeer Y43BT',
		blurb: '4 in wide, 203 dpi. A 4 × 6 shipping printer that also takes small stock.',
		dotsPerMm: 8,
		// Verified to print at least the full 101.6 mm of 4 in stock; the true head
		// is wider still but unmeasured. 816 dots is 102 mm, because label sizes
		// here are whole millimetres and 4 in rounds up to 102. The printer clips
		// the last fraction of a millimetre itself, so nothing is refused for it.
		printheadDots: 816,
		stockDots: 816,
		maxHeightMm: 200,
		// TSPL carries density and stock type. Its DIRECTION is a half turn, not
		// the quarter turn the feed-direction control means, so that stays off.
		features: { direction: false, density: true, labelType: true },
		densityRange: [0, 15],
		defaultDensity: 8,
		// Values are this app's, mapped to TSPL media types in the driver. Only
		// gap stock has been run on real hardware.
		labelTypes: [
			{ value: 0, label: 'Gap' },
			{ value: 1, label: 'Black mark' },
			{ value: 2, label: 'Continuous' }
		],
		defaultLabelType: 0
	},
	ctp800: {
		id: 'ctp800',
		name: 'Core Innovations CTP800BD',
		blurb:
			'4 in wide, 203 dpi. A 4 × 6 shipping printer; on Linux, BlueZ must be set to reach it over LE.',
		dotsPerMm: 8,
		// Sold as 4.01 in across. A 102 mm ruler burned past its 100 mm tick on
		// 4 × 6 stock, so it takes the same 816-dot design as the Y43BT.
		printheadDots: 816,
		stockDots: 816,
		maxHeightMm: 200,
		// The same TSPL as the Y43BT, so the same controls. Only gap stock at
		// density 8 has been run on real hardware.
		features: { direction: false, density: true, labelType: true },
		densityRange: [0, 15],
		defaultDensity: 8,
		labelTypes: [
			{ value: 0, label: 'Gap' },
			{ value: 1, label: 'Black mark' },
			{ value: 2, label: 'Continuous' }
		],
		defaultLabelType: 0
	},
	pm220s: {
		id: 'pm220s',
		name: 'POLONO PM220S',
		blurb:
			'48 mm printable, 203 dpi. A battery 2 in printer that reports its status; on Linux, BlueZ must be set to reach it over LE.',
		dotsPerMm: 8,
		// The B1's head again: 384 dots, centered on 50 mm stock. A 48 mm test
		// raster left an even margin on a 50 × 30 mm label, so a 50 mm design
		// loses 1 mm of bleed off each edge in the driver, as on the B1.
		printheadDots: 384,
		stockDots: 400,
		maxHeightMm: 200,
		// TSPL, so the Y43BT's controls. Only gap stock at density 8 has been
		// run on real hardware. POLONO's rolls carry an RFID tag, but a roll with
		// none prints the same, so there is no B1-style warning to give.
		features: { direction: false, density: true, labelType: true },
		densityRange: [0, 15],
		defaultDensity: 8,
		labelTypes: [
			{ value: 0, label: 'Gap' },
			{ value: 1, label: 'Black mark' },
			{ value: 2, label: 'Continuous' }
		],
		defaultLabelType: 0
	}
};

export const MODEL_LIST: PrinterModel[] = [
	MODELS.y50p,
	MODELS.b1,
	MODELS.y43,
	MODELS.ctp800,
	MODELS.pm220s
];

/** The widest stock of any supported model, which is what bounds the schema. */
export const MAX_STOCK_DOTS = Math.max(...MODEL_LIST.map((m) => m.stockDots));

/** Dots across the head, in millimetres — the width that actually burns. */
export function printableWidthMm(model: PrinterModel): number {
	return model.printheadDots / model.dotsPerMm;
}

/** The widest stock the model takes, in millimetres — the width a design may be. */
export function stockWidthMm(model: PrinterModel): number {
	return model.stockDots / model.dotsPerMm;
}

/**
 * Which of a label's two dimensions crosses the print head.
 *
 * `left` feeds the design's left edge first, i.e. the raster is rotated a
 * quarter turn, so it is the HEIGHT that has to fit. This is the setting that
 * silently prints a label sideways when it disagrees with the stock.
 */
export function acrossHeadDots(
	size: { width: number; height: number },
	direction: PrintDirection
): number {
	return direction === 'left' ? size.height : size.width;
}

/**
 * Whether a label fits this printer, and why not when it does not. The bound
 * is the stock, not the head: a design as wide as the roll is fine, and the
 * driver quietly drops whatever the head cannot reach.
 */
export function fitsPrinter(
	size: { width: number; height: number },
	direction: PrintDirection,
	model: PrinterModel
): { fits: boolean; across: number; reason?: string } {
	const across = acrossHeadDots(size, direction);
	if (across <= model.stockDots) return { fits: true, across };
	const mm = (d: number) => Math.round((d / model.dotsPerMm) * 10) / 10;
	return {
		fits: false,
		across,
		reason: `${mm(across)} mm across the head, and the ${model.name} takes ${mm(model.stockDots)} mm stock`
	};
}
