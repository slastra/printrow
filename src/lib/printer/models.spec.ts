import { describe, expect, test } from 'bun:test';
import {
	MAX_STOCK_DOTS,
	MODELS,
	MODEL_LIST,
	acrossHeadDots,
	fitsPrinter,
	printableWidthMm,
	stockWidthMm
} from './models';
import { MEDIA_PRESETS, DOTS_PER_MM, TemplateSchema } from '#lib/template/schema.js';

const dots = (wMm: number, hMm: number) => ({
	width: wMm * DOTS_PER_MM,
	height: hMm * DOTS_PER_MM
});

describe('print head widths', () => {
	test('the B1 is 48 mm, not the 50 mm its stock is', () => {
		expect(MODELS.b1.printheadDots).toBe(384);
		expect(printableWidthMm(MODELS.b1)).toBe(48);
	});

	test('but it takes 50 mm stock, so 50 mm designs are allowed', () => {
		expect(stockWidthMm(MODELS.b1)).toBe(50);
	});

	test('no head is wider than its stock', () => {
		for (const m of MODEL_LIST) expect(m.printheadDots).toBeLessThanOrEqual(m.stockDots);
	});

	test('the PM220S has the same 48 mm head on 50 mm stock', () => {
		expect(MODELS.pm220s.printheadDots).toBe(384);
		expect(stockWidthMm(MODELS.pm220s)).toBe(50);
	});

	test('the Y50P is 50 mm', () => {
		expect(printableWidthMm(MODELS.y50p)).toBe(50);
	});

	test('the schema bound covers every model, so no model can outgrow it', () => {
		// If this fails, a template valid for the new printer would be rejected
		// by TemplateSchema on load and the whole design discarded.
		for (const m of MODEL_LIST) expect(m.stockDots).toBeLessThanOrEqual(MAX_STOCK_DOTS);
	});
});

describe('which dimension crosses the head', () => {
	test('top feeds the width across', () => {
		expect(acrossHeadDots(dots(50, 30), 'top')).toBe(400);
	});

	test('left rotates a quarter turn, so the height crosses instead', () => {
		expect(acrossHeadDots(dots(50, 30), 'left')).toBe(240);
	});
});

describe('fitsPrinter', () => {
	test("printrow's 50 mm default fits the B1, at the width of its stock", () => {
		const fit = fitsPrinter(dots(50, 30), 'top', MODELS.b1);
		expect(fit.fits).toBe(true);
		expect(fit.across).toBe(400);
	});

	test('wider than the stock does not', () => {
		const fit = fitsPrinter(dots(51, 30), 'top', MODELS.b1);
		expect(fit.fits).toBe(false);
		expect(fit.reason).toBe('51 mm across the head, and the NIIMBOT B1 takes 50 mm stock');
	});

	test('rotating the same label makes it fit, because 30 mm crosses instead', () => {
		expect(fitsPrinter(dots(50, 30), 'left', MODELS.b1).fits).toBe(true);
	});

	test('50 mm fits the Y50P exactly, at its limit', () => {
		expect(fitsPrinter(dots(50, 30), 'top', MODELS.y50p).fits).toBe(true);
		expect(fitsPrinter(dots(51, 30), 'top', MODELS.y50p).fits).toBe(false);
	});

	test('4 × 6 in stock fits the Y43BT, as the whole millimetres it rounds to', () => {
		const sixByFour = MEDIA_PRESETS.find((p) => p.label === '4 × 6 in')!;
		expect(fitsPrinter(dots(sixByFour.wMm, sixByFour.hMm), 'top', MODELS.y43).fits).toBe(true);
		// and a millimetre past 4 in does not
		expect(fitsPrinter(dots(103, 152), 'top', MODELS.y43).fits).toBe(false);
	});

	test('4 × 6 in stock fits the CTP800BD, and a millimetre past 4 in does not', () => {
		const sixByFour = MEDIA_PRESETS.find((p) => p.label === '4 × 6 in')!;
		expect(fitsPrinter(dots(sixByFour.wMm, sixByFour.hMm), 'top', MODELS.ctp800).fits).toBe(true);
		expect(fitsPrinter(dots(103, 152), 'top', MODELS.ctp800).fits).toBe(false);
	});

	test('50 mm stock fits the PM220S, and 51 mm does not', () => {
		expect(fitsPrinter(dots(50, 30), 'top', MODELS.pm220s).fits).toBe(true);
		expect(fitsPrinter(dots(51, 30), 'top', MODELS.pm220s).fits).toBe(false);
	});

	test('inch stock wider than 2 in is refused by the 50 mm printers, not squeezed', () => {
		for (const label of ['4 × 6 in', '2 × 1 in']) {
			const p = MEDIA_PRESETS.find((x) => x.label === label)!;
			expect(fitsPrinter(dots(p.wMm, p.hMm), 'top', MODELS.y50p).fits).toBe(false);
			expect(fitsPrinter(dots(p.wMm, p.hMm), 'top', MODELS.b1).fits).toBe(false);
			expect(fitsPrinter(dots(p.wMm, p.hMm), 'top', MODELS.pm220s).fits).toBe(false);
		}
	});

	test('height is unbounded — the printer takes rows until the raster ends', () => {
		expect(fitsPrinter(dots(48, 200), 'top', MODELS.b1).fits).toBe(true);
	});
});

describe('media presets', () => {
	test('every printer has presets it can actually take', () => {
		for (const m of MODEL_LIST) {
			const usable = MEDIA_PRESETS.filter((p) => fitsPrinter(dots(p.wMm, p.hMm), 'top', m).fits);
			expect(usable.length).toBeGreaterThan(0);
		}
	});

	test('no preset is wider than the widest head', () => {
		for (const p of MEDIA_PRESETS) expect(p.wMm * DOTS_PER_MM).toBeLessThanOrEqual(MAX_STOCK_DOTS);
	});
});

describe('template defaults', () => {
	test('a blank template targets the Y50P, feeding top-first', () => {
		const t = TemplateSchema.parse({ id: 'x' });
		expect(t.printer).toBe('y50p');
		expect(t.printDirection).toBe('top');
		expect(fitsPrinter(t, t.printDirection, MODELS[t.printer]).fits).toBe(true);
	});

	test('a Y43BT template round-trips through the schema at 4 × 6 in', () => {
		const t = TemplateSchema.parse({ id: 'x', printer: 'y43', width: 816, height: 1216 });
		expect(t.printer).toBe('y43');
		expect(fitsPrinter(t, t.printDirection, MODELS[t.printer]).fits).toBe(true);
	});

	test('a CTP800BD template round-trips through the schema at 4 × 6 in', () => {
		const t = TemplateSchema.parse({ id: 'x', printer: 'ctp800', width: 816, height: 1216 });
		expect(t.printer).toBe('ctp800');
		expect(fitsPrinter(t, t.printDirection, MODELS[t.printer]).fits).toBe(true);
	});

	test('a template saved before printers existed still loads', () => {
		// the autosave key is unversioned, so yesterday's template must survive
		const legacy = { id: 'x', version: 1, name: 'Old', width: 400, height: 240, elements: [] };
		const parsed = TemplateSchema.safeParse(legacy);
		expect(parsed.success).toBe(true);
		expect(parsed.data?.printer).toBe('y50p');
		expect(parsed.data?.printDirection).toBe('top');
	});
});
