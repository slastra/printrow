export interface CsvData {
	columns: string[];
	rows: Record<string, string>[];
}

/**
 * RFC 4180-ish CSV: quoted fields, escaped double quotes, CR/LF line ends.
 * Empty header cells become column1, column2…; duplicate headers get a
 * numeric suffix so every column stays individually addressable.
 */
export function parseCsv(text: string): CsvData {
	if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // BOM

	const records: string[][] = [];
	let record: string[] = [];
	let field = '';
	let inQuotes = false;

	const endField = () => {
		record.push(field);
		field = '';
	};
	const endRecord = () => {
		endField();
		// a blank line, or a row of nothing but commas as spreadsheets leave at
		// the end, is not a data row: it would print as a blank label
		if (record.some((f) => f.trim() !== '')) records.push(record);
		record = [];
	};

	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (inQuotes) {
			if (c === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i++;
				} else {
					inQuotes = false;
				}
			} else {
				field += c;
			}
		} else if (c === '"' && field === '') {
			// a quote opens a quoted field only at its start; mid-field, as in
			// `24" monitor`, it is just a character, or it would swallow the file
			inQuotes = true;
		} else if (c === ',') {
			endField();
		} else if (c === '\n') {
			endRecord();
		} else if (c !== '\r') {
			field += c;
		}
	}
	if (field !== '' || record.length) endRecord();

	if (!records.length) return { columns: [], rows: [] };

	const taken = new Set<string>();
	const columns = records[0].map((h, i) => {
		const base = h.trim() || `column${i + 1}`;
		let name = base;
		// keep counting past suffixes the file already uses: `a, a, a (2)`
		for (let n = 2; taken.has(name); n++) name = `${base} (${n})`;
		taken.add(name);
		return name;
	});

	const rows = records.slice(1).map((rec) => {
		const row: Record<string, string> = {};
		columns.forEach((col, i) => (row[col] = rec[i] ?? ''));
		return row;
	});

	return { columns, rows };
}
