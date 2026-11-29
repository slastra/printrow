import { describe, expect, test } from 'bun:test';
import {
	DEFAULT_FORMAT,
	extractVars,
	formatValue,
	interpolate,
	resolveValues,
	splitVars,
	unknownVars,
	varsInString
} from './vars';
import { ColumnFormatSchema, TemplateSchema } from './schema';

const fmt = (patch: Record<string, unknown>) => ColumnFormatSchema.parse(patch);

describe('varsInString', () => {
	test('finds, dedupes, and preserves order', () => {
		expect(varsInString('{{sku}} {{ name }} {{sku}}')).toEqual(['sku', 'name']);
	});

	test('allows dots and dashes, ignores stray braces', () => {
		expect(varsInString('{{lot-no}} {{a.b}} {{}} {{ }} plain')).toEqual(['lot-no', 'a.b']);
	});
	test('takes the column names spreadsheets actually have', () => {
		expect(varsInString('{{Product Name}} {{ Größe }} {{Prix (€)}} {{name (2)}}')).toEqual([
			'Product Name',
			'Größe',
			'Prix (€)',
			'name (2)'
		]);
	});
});

describe('extractVars', () => {
	test('scans text and barcode elements in element order', () => {
		const t = TemplateSchema.parse({
			id: 't1',
			elements: [
				{ id: 'a', type: 'text', x: 0, y: 0, w: 100, h: 40, text: '{{name}} — {{size}}' },
				{ id: 'b', type: 'barcode', x: 0, y: 50, w: 100, h: 40, data: '{{sku}}' },
				{ id: 'c', type: 'rect', x: 0, y: 100, w: 20, h: 20 }
			]
		});
		expect(extractVars(t)).toEqual(['name', 'size', 'sku']);
	});
});

describe('interpolate', () => {
	test('substitutes known vars and leaves unknown placeholders visible', () => {
		expect(interpolate('{{a}}-{{b}}', { a: 'x' })).toBe('x-{{b}}');
	});

	test('empty string is a valid value, not a miss', () => {
		expect(interpolate('[{{a}}]', { a: '' })).toBe('[]');
	});
});

describe('formatValue', () => {
	test('passes text through untouched by default', () => {
		expect(formatValue('Cedar Widget', DEFAULT_FORMAT)).toBe('Cedar Widget');
		expect(formatValue(undefined)).toBe('');
	});

	test('case transforms', () => {
		expect(formatValue('cedar widget', fmt({ transform: 'upper' }))).toBe('CEDAR WIDGET');
		expect(formatValue('Cedar Widget', fmt({ transform: 'lower' }))).toBe('cedar widget');
		expect(formatValue('cedar WIDGET', fmt({ transform: 'title' }))).toBe('Cedar Widget');
	});

	test('decimals and thousands apply only to numeric text', () => {
		expect(formatValue('1234.5', fmt({ kind: 'number', decimals: 2, thousands: true }))).toBe(
			'1,234.50'
		);
		expect(formatValue('Widget', fmt({ kind: 'number', decimals: 2 }))).toBe('Widget');
	});

	test('affixes wrap the formatted value', () => {
		expect(formatValue('4.5', fmt({ kind: 'number', decimals: 2, prefix: '$' }))).toBe('$4.50');
		expect(formatValue('250', fmt({ suffix: ' pcs' }))).toBe('250 pcs');
	});

	test('maxChars truncates with an ellipsis, counting affixes', () => {
		expect(formatValue('Thermistor NTC 100K', fmt({ maxChars: 10 }))).toBe('Thermisto…');
		expect(formatValue('short', fmt({ maxChars: 10 }))).toBe('short');
	});
});

describe('resolveValues', () => {
	test('formats each column and keys by column name', () => {
		const row = { sku: 'inv-1', price: '4.5' };
		expect(
			resolveValues(row, {
				sku: fmt({ transform: 'upper' }),
				price: fmt({ kind: 'number', decimals: 2 })
			})
		).toEqual({ sku: 'INV-1', price: '4.50' });
	});

	test('no row yields no values', () => {
		expect(resolveValues(undefined)).toEqual({});
	});
});

describe('unknownVars', () => {
	test('flags variables with no matching column', () => {
		const t = TemplateSchema.parse({
			id: 't',
			elements: [{ id: 'a', type: 'text', x: 0, y: 0, w: 80, h: 20, text: '{{sku}} {{nope}}' }]
		});
		expect(unknownVars(t, ['sku', 'price'])).toEqual(['nope']);
	});
});

describe('formatValue kinds', () => {
	test('currency renders symbol or code', () => {
		expect(formatValue('4.5', fmt({ kind: 'currency' }))).toBe('$4.50');
		expect(formatValue('4.5', fmt({ kind: 'currency', currency: 'EUR' }))).toBe('€4.50');
		expect(formatValue('1234.5', fmt({ kind: 'currency', currencyCode: true }))).toBe(
			'USD 1,234.50'
		);
	});

	test('number kind is required for decimal padding', () => {
		expect(formatValue('4.5', fmt({ decimals: 2 }))).toBe('4.5');
		expect(formatValue('4.5', fmt({ kind: 'number', decimals: 2 }))).toBe('4.50');
	});

	test('date patterns, parsed as calendar dates (no timezone drift)', () => {
		const d = (pattern: string) =>
			formatValue('2026-07-25', fmt({ kind: 'date', datePattern: pattern }));
		expect(d('iso')).toBe('2026-07-25');
		expect(d('us')).toBe('07/25/2026');
		expect(d('eu')).toBe('25/07/2026');
		expect(d('medium')).toBe('Jul 25, 2026');
		expect(d('long')).toBe('July 25, 2026');
		expect(d('day-month')).toBe('25 Jul 2026');
		expect(d('compact')).toBe('25Jul26');
	});

	test('accepts US and dotted date input', () => {
		expect(formatValue('7/25/2026', fmt({ kind: 'date' }))).toBe('2026-07-25');
		expect(formatValue('25.07.2026', fmt({ kind: 'date' }))).toBe('2026-07-25');
	});

	test('values that do not fit the kind pass through', () => {
		expect(formatValue('n/a', fmt({ kind: 'currency' }))).toBe('n/a');
		expect(formatValue('someday', fmt({ kind: 'date' }))).toBe('someday');
	});
});

describe('number padding', () => {
	test('zero-pads the integer part', () => {
		expect(formatValue('7', fmt({ kind: 'number', padDigits: 3 }))).toBe('007');
		expect(formatValue('1234', fmt({ kind: 'number', padDigits: 6, thousands: false }))).toBe(
			'001234'
		);
	});

	test('padding coexists with decimals and grouping', () => {
		expect(
			formatValue('7.5', fmt({ kind: 'number', padDigits: 3, decimals: 2, thousands: true }))
		).toBe('007.50');
	});

	test('values already longer than the pad are untouched', () => {
		expect(formatValue('12345', fmt({ kind: 'number', padDigits: 3, thousands: false }))).toBe(
			'12345'
		);
	});
});

describe('splitVars', () => {
	test('splits literals and variables in order', () => {
		expect(splitVars('SKU {{sku}} / {{qty}} ea')).toEqual([
			{ text: 'SKU ', isVar: false },
			{ text: 'sku', isVar: true },
			{ text: ' / ', isVar: false },
			{ text: 'qty', isVar: true },
			{ text: ' ea', isVar: false }
		]);
	});

	test('handles bare literals and bare variables', () => {
		expect(splitVars('plain')).toEqual([{ text: 'plain', isVar: false }]);
		expect(splitVars('{{a}}')).toEqual([{ text: 'a', isVar: true }]);
		expect(splitVars('')).toEqual([]);
	});
});

describe('dates the way CSVs write them', () => {
	const iso = (raw: string) => formatValue(raw, fmt({ kind: 'date' }));

	test('a first part over 12 can only be a day', () => {
		expect(iso('25/07/2026')).toBe('2026-07-25');
	});

	test('impossible dates pass through instead of rolling over', () => {
		expect(iso('2026-02-30')).toBe('2026-02-30');
		expect(iso('13/13/2026')).toBe('13/13/2026');
	});

	test('bare numbers are not dates', () => {
		expect(iso('12')).toBe('12');
	});

	test('a written-out month still parses', () => {
		expect(iso('Jul 25 2026')).toBe('2026-07-25');
	});
});

describe('numbers in either convention', () => {
	const two = (raw: string) => formatValue(raw, fmt({ kind: 'number', decimals: 2 }));

	test('a comma followed by anything but three digits is a decimal mark', () => {
		expect(two('4,99')).toBe('4.99');
		expect(two('1.234,56')).toBe('1,234.56');
	});

	test('a comma before three digits groups thousands', () => {
		expect(two('1,234')).toBe('1,234.00');
		expect(two('1,234.56')).toBe('1,234.56');
	});
});

describe('formatting edge cases', () => {
	test('title case handles accented first letters', () => {
		expect(formatValue('élan vital', fmt({ transform: 'title' }))).toBe('Élan Vital');
	});

	test('truncation never splits an emoji', () => {
		expect(formatValue('ab😀cd', fmt({ maxChars: 4 }))).toBe('ab😀…');
	});

	test('a variable named like an Object property is not found on Object', () => {
		expect(interpolate('{{constructor}}', {})).toBe('{{constructor}}');
	});
});
