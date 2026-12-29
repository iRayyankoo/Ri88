import * as XLSX from 'xlsx';

export const UTF8_BOM = '\uFEFF';
export type CsvDelimiter = ',' | ';' | '\t';
export type TextEncodingOption = 'auto' | 'utf-8' | 'windows-1256';

export interface ParsedTableResult {
    sheetNames: string[];
    activeSheet: string;
    rows: Record<string, unknown>[];
    columns: string[];
    encodingUsed?: 'utf-8' | 'windows-1256';
    delimiter?: CsvDelimiter;
}

export function stripBom(text: string): string {
    return text.startsWith(UTF8_BOM) ? text.slice(1) : text;
}

function hasOwn(obj: Record<string, unknown>, key: string): boolean {
    return Object.prototype.hasOwnProperty.call(obj, key);
}

function setOwnProp(obj: Record<string, unknown>, key: string, value: unknown): void {
    Object.defineProperty(obj, key, {
        value,
        writable: true,
        enumerable: true,
        configurable: true,
    });
}

/**
 * Auto-detects the CSV delimiter (comma, semicolon, or tab) by counting unquoted occurrences
 * in the first non-empty line.
 */
export function detectCsvDelimiter(text: string): CsvDelimiter {
    const clean = stripBom(text);
    const counts: Record<CsvDelimiter, number> = { ',': 0, ';': 0, '\t': 0 };

    // Skip leading empty/whitespace-only lines before scanning the first logical CSV record
    let start = 0;
    while (start < clean.length) {
        let lineEnd = start;
        while (lineEnd < clean.length && clean[lineEnd] !== '\r' && clean[lineEnd] !== '\n') {
            lineEnd++;
        }
        if (clean.slice(start, lineEnd).trim().length > 0) {
            break;
        }
        start = lineEnd;
        if (clean[start] === '\r' && clean[start + 1] === '\n') start += 2;
        else if (start < clean.length) start += 1;
    }

    let inQuotes = false;
    let atCellStart = true;
    for (let i = start; i < clean.length; i++) {
        const ch = clean[i];
        if (inQuotes) {
            if (ch === '"') {
                if (clean[i + 1] === '"') {
                    i++;
                } else {
                    inQuotes = false;
                }
            }
        } else if (ch === '\r' || ch === '\n') {
            break;
        } else if (ch === '"' && atCellStart) {
            inQuotes = true;
            atCellStart = false;
        } else if (ch === ',' || ch === ';' || ch === '\t') {
            counts[ch]++;
            atCellStart = true;
        } else {
            atCellStart = false;
        }
    }

    if (counts['\t'] > counts[','] && counts['\t'] >= counts[';']) return '\t';
    if (counts[';'] > counts[',']) return ';';
    return ',';
}

/**
 * Decodes raw CSV bytes as UTF-8 (with automatic fallback to legacy Windows-1256 Arabic encoding
 * when invalid UTF-8 byte sequences are encountered).
 */
export function decodeTextBytes(
    bytes: Uint8Array,
    encoding: TextEncodingOption = 'auto'
): { text: string; encodingUsed: 'utf-8' | 'windows-1256' } {
    if (encoding === 'windows-1256') {
        const text = stripBom(new TextDecoder('windows-1256').decode(bytes));
        return { text, encodingUsed: 'windows-1256' };
    }

    if (encoding === 'utf-8') {
        const text = stripBom(new TextDecoder('utf-8').decode(bytes));
        return { text, encodingUsed: 'utf-8' };
    }

    // Auto mode: strict UTF-8 first, fallback to windows-1256 on TypeError
    try {
        const text = stripBom(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
        return { text, encodingUsed: 'utf-8' };
    } catch {
        const text = stripBom(new TextDecoder('windows-1256').decode(bytes));
        return { text, encodingUsed: 'windows-1256' };
    }
}

function parseCsvMatrix(text: string, delimiter: CsvDelimiter): string[][] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentCell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const ch = text[i];

        if (inQuotes) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    currentCell += '"';
                    i++;
                } else {
                    inQuotes = false;
                }
            } else {
                currentCell += ch;
            }
            continue;
        }

        if (ch === '"' && currentCell.length === 0) {
            inQuotes = true;
        } else if (ch === delimiter) {
            currentRow.push(currentCell);
            currentCell = '';
        } else if (ch === '\r') {
            if (text[i + 1] === '\n') i++;
            currentRow.push(currentCell);
            rows.push(currentRow);
            currentRow = [];
            currentCell = '';
        } else if (ch === '\n') {
            currentRow.push(currentCell);
            rows.push(currentRow);
            currentRow = [];
            currentCell = '';
        } else {
            currentCell += ch;
        }
    }

    if (currentCell.length > 0 || currentRow.length > 0) {
        currentRow.push(currentCell);
        rows.push(currentRow);
    }

    // Drop leading and trailing completely empty rows
    let firstNonEmpty = 0;
    while (firstNonEmpty < rows.length && rows[firstNonEmpty].every((cell) => cell.trim() === '')) {
        firstNonEmpty++;
    }
    if (firstNonEmpty > 0) {
        rows.splice(0, firstNonEmpty);
    }
    while (rows.length > 0 && rows[rows.length - 1].every((cell) => cell.trim() === '')) {
        rows.pop();
    }

    return rows;
}

/**
 * RFC 4180 compliant CSV parser supporting UTF-8 Arabic, BOM stripping, multiline quoted fields,
 * escaped quotes, delimiter auto-detection, and preserving leading zeros (e.g., Saudi mobile numbers).
 */
export function parseCsvText(
    csvText: string,
    opts?: { delimiter?: CsvDelimiter | 'auto' }
): { rows: Record<string, unknown>[]; columns: string[]; delimiter: CsvDelimiter } {
    const clean = stripBom(csvText);
    const delimiter =
        opts?.delimiter && opts.delimiter !== 'auto'
            ? opts.delimiter
            : detectCsvDelimiter(clean);

    const matrix = parseCsvMatrix(clean, delimiter);
    if (matrix.length === 0) {
        return { rows: [], columns: [], delimiter };
    }

    const rawHeaders = matrix[0];
    const usedNames = new Set<string>();
    const columns = rawHeaders.map((h, idx) => {
        const base = stripBom(h).trim() || `عمود_${idx + 1}`;
        let candidate = base;
        let suffix = 2;
        while (usedNames.has(candidate)) {
            candidate = `${base}_${suffix}`;
            suffix += 1;
        }
        usedNames.add(candidate);
        return candidate;
    });

    const rows: Record<string, unknown>[] = [];
    for (let r = 1; r < matrix.length; r++) {
        const line = matrix[r];
        if (line.every((cell) => cell === '')) continue;

        const record: Record<string, unknown> = {};
        for (let c = 0; c < columns.length; c++) {
            setOwnProp(record, columns[c], line[c] ?? '');
        }
        // Preserve any extra columns beyond header length
        for (let c = columns.length; c < line.length; c++) {
            let extraCol = `عمود_${c + 1}`;
            let suffix = 2;
            while (usedNames.has(extraCol)) {
                extraCol = `عمود_${c + 1}_${suffix}`;
                suffix += 1;
            }
            usedNames.add(extraCol);
            columns.push(extraCol);
            setOwnProp(record, extraCol, line[c] ?? '');
        }
        rows.push(record);
    }

    return { rows, columns, delimiter };
}

function hasZipMagic(bytes: Uint8Array): boolean {
    return (
        bytes.length >= 4 &&
        bytes[0] === 0x50 &&
        bytes[1] === 0x4b &&
        bytes[2] === 0x03 &&
        bytes[3] === 0x04
    );
}

function hasOle2Magic(bytes: Uint8Array): boolean {
    return (
        bytes.length >= 4 &&
        bytes[0] === 0xd0 &&
        bytes[1] === 0xcf &&
        bytes[2] === 0x11 &&
        bytes[3] === 0xe0
    );
}

function isBinarySpreadsheet(bytes: Uint8Array, fileName?: string): boolean {
    const lower = (fileName ?? '').toLowerCase();
    if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
        return false;
    }
    if (hasZipMagic(bytes) || hasOle2Magic(bytes)) {
        return true;
    }
    return lower.endsWith('.xlsx') || lower.endsWith('.xls');
}

export function collectColumnsFromRows(rows: Record<string, unknown>[]): string[] {
    const colSet = new Set<string>();
    for (const row of rows) {
        for (const key of Object.keys(row)) {
            colSet.add(key);
        }
    }
    return Array.from(colSet);
}

/**
 * Parses uploaded .xlsx, .xls, .csv, or .tsv bytes with full Arabic UTF-8 support (zero BOM-less mojibake)
 * and multi-sheet Excel selection.
 */
export function parseWorkbookBytes(
    bytes: Uint8Array,
    opts?: {
        fileName?: string;
        sheetName?: string;
        encoding?: TextEncodingOption;
        delimiter?: CsvDelimiter | 'auto';
    }
): ParsedTableResult {
    if (!bytes.byteLength) {
        throw new Error('الملف فارغ');
    }

    const lowerName = (opts?.fileName ?? '').toLowerCase();
    if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
        if (!hasZipMagic(bytes) && !hasOle2Magic(bytes)) {
            throw new Error('ملف Excel تالف أو لا يطابق صيغة XLSX/XLS الصالحة');
        }
    }

    if (!isBinarySpreadsheet(bytes, opts?.fileName)) {
        const { text, encodingUsed } = decodeTextBytes(bytes, opts?.encoding ?? 'auto');
        const { rows, columns, delimiter } = parseCsvText(text, {
            delimiter: opts?.delimiter ?? 'auto',
        });
        return {
            sheetNames: ['CSV'],
            activeSheet: 'CSV',
            rows,
            columns,
            encodingUsed,
            delimiter,
        };
    }

    const wb = XLSX.read(bytes, { type: 'array' });
    const sheetNames = wb.SheetNames;
    if (!sheetNames.length) {
        throw new Error('ملف Excel لا يحتوي على أي أوراق عمل');
    }

    const activeSheet =
        opts?.sheetName && sheetNames.includes(opts.sheetName) ? opts.sheetName : sheetNames[0];
    const ws = wb.Sheets[activeSheet];
    // Read via Array-of-Arrays (header: 1) and define own properties explicitly so
    // headers like __proto__, constructor, or toString never corrupt into *_NaN or drop values.
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });
    if (aoa.length === 0) {
        return { sheetNames, activeSheet, rows: [], columns: [] };
    }

    const rawHeaders = aoa[0] ?? [];
    const usedNames = new Set<string>();
    const columns = rawHeaders.map((h, idx) => {
        const base = stripBom(h === null || h === undefined ? '' : String(h)).trim() || `عمود_${idx + 1}`;
        let candidate = base;
        let suffix = 2;
        while (usedNames.has(candidate)) {
            candidate = `${base}_${suffix}`;
            suffix += 1;
        }
        usedNames.add(candidate);
        return candidate;
    });

    const rows: Record<string, unknown>[] = [];
    for (let r = 1; r < aoa.length; r++) {
        const line = aoa[r] ?? [];
        if (line.every((cell) => cell === '' || cell === null || cell === undefined)) continue;
        const record: Record<string, unknown> = {};
        for (let c = 0; c < columns.length; c++) {
            const cellVal = c < line.length && line[c] !== undefined && line[c] !== null ? line[c] : '';
            setOwnProp(record, columns[c], cellVal);
        }
        for (let c = columns.length; c < line.length; c++) {
            let extraCol = `عمود_${c + 1}`;
            let suffix = 2;
            while (usedNames.has(extraCol)) {
                extraCol = `عمود_${c + 1}_${suffix}`;
                suffix += 1;
            }
            usedNames.add(extraCol);
            columns.push(extraCol);
            setOwnProp(record, extraCol, line[c] ?? '');
        }
        rows.push(record);
    }

    return {
        sheetNames,
        activeSheet,
        rows,
        columns: rows.length > 0 ? columns : [],
    };
}

/**
 * Parses JSON text into an array of flat-ready row objects + ordered column union.
 */
export function parseJsonToRows(jsonText: string): {
    rows: Record<string, unknown>[];
    columns: string[];
} {
    const trimmed = stripBom(jsonText).trim();
    if (!trimmed) {
        throw new Error('يرجى إدخال بيانات JSON صالحة');
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(trimmed);
    } catch {
        throw new Error('صيغة JSON غير صحيحة — تحقق من الأقواس والفواصل وعلامات التنصيص');
    }

    let rawList: unknown[];
    if (Array.isArray(parsed)) {
        if (parsed.length === 0) {
            throw new Error('مصفوفة JSON فارغة — يجب أن تحتوي على صف واحد على الأقل');
        }
        rawList = parsed;
    } else if (parsed !== null && typeof parsed === 'object') {
        rawList = [parsed];
    } else {
        throw new Error('يجب أن يكون الإدخال مصفوفة من الكائنات (Objects) أو كائناً واحداً');
    }

    const rows: Record<string, unknown>[] = [];
    for (const item of rawList) {
        if (item === null || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error('جميع عناصر مصفوفة JSON يجب أن تكون كائنات (Objects)');
        }
        rows.push(item as Record<string, unknown>);
    }

    return {
        rows,
        columns: collectColumnsFromRows(rows),
    };
}

const CSV_CONTROL_PREFIX_RE = /^[\t\r\n]/;
const CSV_LEADING_WS_BOM_RE = /^[\s\uFEFF]+/;
const CSV_FORMULA_TRIGGER_RE = /^[=+@]/;
const PURE_NEGATIVE_NUMBER_RE = /^-\d+(?:\.\d+)?$/;

function neutralizeCsvFormula(str: string): string {
    if (!str) return str;
    if (CSV_CONTROL_PREFIX_RE.test(str)) {
        return `'${str}`;
    }
    const stripped = str.replace(CSV_LEADING_WS_BOM_RE, '');
    if (!stripped) return str;
    if (CSV_FORMULA_TRIGGER_RE.test(stripped)) {
        return `'${str}`;
    }
    if (stripped.startsWith('-') && !PURE_NEGATIVE_NUMBER_RE.test(str.trim())) {
        return `'${str}`;
    }
    return str;
}

/**
 * Escapes a single cell value according to RFC 4180, with optional Excel formula-injection neutralization.
 */
export function escapeCsvCell(
    value: unknown,
    delimiter: CsvDelimiter = ',',
    opts?: { neutralizeFormulas?: boolean }
): string {
    if (value === null || value === undefined) return '';
    let str = typeof value === 'object' ? JSON.stringify(value) : String(value);

    if (opts?.neutralizeFormulas) {
        str = neutralizeCsvFormula(str);
    }

    const needsQuotes =
        str.includes(delimiter) ||
        str.includes('"') ||
        str.includes('\n') ||
        str.includes('\r');

    if (!needsQuotes) return str;
    return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Serializes row objects to RFC 4180 CSV with optional UTF-8 BOM (\uFEFF) for Arabic Excel compatibility.
 */
export function serializeRowsToCsv(
    rows: Record<string, unknown>[],
    opts?: { delimiter?: CsvDelimiter; includeBom?: boolean; columns?: string[]; neutralizeFormulas?: boolean }
): string {
    const delimiter = opts?.delimiter ?? ',';
    const includeBom = opts?.includeBom ?? true;
    const neutralizeFormulas = opts?.neutralizeFormulas ?? false;
    const columns = opts?.columns && opts.columns.length > 0 ? opts.columns : collectColumnsFromRows(rows);

    if (columns.length === 0) {
        return includeBom ? UTF8_BOM : '';
    }

    const headerLine = columns
        .map((col) => escapeCsvCell(col, delimiter, { neutralizeFormulas }))
        .join(delimiter);
    const dataLines = rows.map((row) =>
        columns
            .map((col) =>
                escapeCsvCell(hasOwn(row, col) ? row[col] : undefined, delimiter, { neutralizeFormulas })
            )
            .join(delimiter)
    );
    const body = [headerLine, ...dataLines].join('\r\n');
    return includeBom ? UTF8_BOM + body : body;
}

function sanitizeSheetName(name?: string): string {
    const cleaned = (name ?? 'Data')
        .replace(/[:\\/?*[\]]/g, '')
        .trim()
        .slice(0, 31);
    return cleaned || 'Data';
}

/**
 * Converts row objects to a standard .xlsx binary Uint8Array using SheetJS via aoa_to_sheet
 * so prototype-related column names (__proto__, constructor, toString) never leak or corrupt headers.
 */
export function rowsToXlsxBytes(
    rows: Record<string, unknown>[],
    opts?: { sheetName?: string; columns?: string[] }
): Uint8Array {
    const columns = opts?.columns && opts.columns.length > 0 ? opts.columns : collectColumnsFromRows(rows);
    const aoa: unknown[][] = [columns];
    for (const row of rows) {
        aoa.push(
            columns.map((col) => {
                if (!hasOwn(row, col)) return '';
                const val = row[col];
                if (val === null || val === undefined) return '';
                if (typeof val === 'object') return JSON.stringify(val);
                return val;
            })
        );
    }

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sanitizeSheetName(opts?.sheetName));
    const arr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer | number[];
    return new Uint8Array(arr);
}

/**
 * Formats rows to pretty or minified JSON string.
 */
export function formatRowsToJson(
    rows: Record<string, unknown>[],
    opts?: { pretty?: boolean }
): string {
    return opts?.pretty === false ? JSON.stringify(rows) : JSON.stringify(rows, null, 2);
}
