// @vitest-environment node
import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import {
    UTF8_BOM,
    decodeTextBytes,
    detectCsvDelimiter,
    escapeCsvCell,
    formatRowsToJson,
    parseCsvText,
    parseJsonToRows,
    parseWorkbookBytes,
    rowsToXlsxBytes,
    serializeRowsToCsv,
} from './spreadsheet';

describe('Bidirectional Excel / CSV / JSON Engine (src/lib/tools/spreadsheet.ts)', () => {
    it('exports Arabic CSV with UTF-8 BOM by default and allows disabling BOM', () => {
        const rows = [{ الاسم: 'ريان', المدينة: 'الرياض', الجوال: '0501234567' }];
        const withBom = serializeRowsToCsv(rows);
        expect(withBom.startsWith(UTF8_BOM)).toBe(true);
        expect(withBom).toContain('الاسم,المدينة,الجوال');
        expect(withBom).toContain('ريان,الرياض,0501234567');

        const noBom = serializeRowsToCsv(rows, { includeBom: false });
        expect(noBom.startsWith(UTF8_BOM)).toBe(false);
    });

    it('escapes RFC 4180 commas, double quotes, newlines, nested objects, and unions heterogeneous keys', () => {
        expect(escapeCsvCell('سارة, أ', ',')).toBe('"سارة, أ"');
        expect(escapeCsvCell('قال "مرحباً"', ',')).toBe('"قال ""مرحباً"""');
        expect(escapeCsvCell('سطر1\nسطر2', ',')).toBe('"سطر1\nسطر2"');
        expect(escapeCsvCell('a;b', ';')).toBe('"a;b"');
        expect(escapeCsvCell(null, ',')).toBe('');
        expect(escapeCsvCell({ x: 1 }, ',')).toBe('"{""x"":1}"');

        const csv = serializeRowsToCsv(
            [
                { a: 1, meta: { ok: true } },
                { a: 2, b: 'قيمة' },
            ],
            { includeBom: false }
        );
        const parsed = parseCsvText(csv);
        expect(parsed.columns).toEqual(['a', 'meta', 'b']);
        expect(parsed.rows).toHaveLength(2);
        expect(parsed.rows[1].b).toBe('قيمة');
    });

    it('imports BOM-less UTF-8 Arabic CSV without mojibake and strips BOM when present', () => {
        const rawNoBom = new TextEncoder().encode('الاسم,المدينة,الجوال\nريان,الرياض,0501234567');
        const parsed = parseWorkbookBytes(rawNoBom, { fileName: 'arabic.csv' });
        expect(parsed.encodingUsed).toBe('utf-8');
        expect(parsed.columns).toEqual(['الاسم', 'المدينة', 'الجوال']);
        expect(parsed.rows[0]).toEqual({ الاسم: 'ريان', المدينة: 'الرياض', الجوال: '0501234567' });

        // With BOM -> first header key must NOT retain \uFEFF
        const rawWithBom = new TextEncoder().encode(`${UTF8_BOM}الاسم,المدينة\nسارة,جدة`);
        const parsedBom = parseWorkbookBytes(rawWithBom, { fileName: 'bom.csv' });
        expect(parsedBom.columns[0]).toBe('الاسم');
        expect(parsedBom.rows[0]['الاسم']).toBe('سارة');
    });

    it('auto-detects semicolon and tab delimiters and round-trips quoted multiline CSV cells', () => {
        expect(detectCsvDelimiter('الاسم;العمر;المدينة\nأحمد;30;الرياض')).toBe(';');
        expect(detectCsvDelimiter('الاسم\tالعمر\nأحمد\t30')).toBe('\t');

        const original = [
            { الاسم: 'خالد "أبو فهد"', ملاحظة: 'سطر أول\nسطر ثاني, مهم', الجوال: '0551112222' },
        ];
        const csv = serializeRowsToCsv(original, { delimiter: ',', includeBom: true });
        const roundTrip = parseCsvText(csv);
        expect(roundTrip.rows).toEqual(original);
    });

    it('falls back cleanly to windows-1256 for legacy Windows Arabic CSV bytes', () => {
        // Windows-1256 bytes for "ريان" = 0xD1 0xED 0xC7 0xE4 (invalid UTF-8)
        const win1256Bytes = new Uint8Array([0xd1, 0xed, 0xc7, 0xe4]);
        const decoded = decodeTextBytes(win1256Bytes, 'auto');
        expect(decoded.encodingUsed).toBe('windows-1256');
        expect(decoded.text).toBe('ريان');
    });

    it('round-trips multi-sheet .xlsx workbooks preserving Arabic sheets and rows', () => {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(
            wb,
            XLSX.utils.json_to_sheet([{ الاسم: 'ريان', المدينة: 'الرياض' }]),
            'ورقة1'
        );
        XLSX.utils.book_append_sheet(
            wb,
            XLSX.utils.json_to_sheet([{ المنتج: 'قهوة عربية', السعر: 45 }]),
            'ورقة2'
        );
        const xlsxBytes = new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));

        const sheet1 = parseWorkbookBytes(xlsxBytes, { fileName: 'multi.xlsx' });
        expect(sheet1.sheetNames).toEqual(['ورقة1', 'ورقة2']);
        expect(sheet1.activeSheet).toBe('ورقة1');
        expect(sheet1.rows[0]).toEqual({ الاسم: 'ريان', المدينة: 'الرياض' });

        const sheet2 = parseWorkbookBytes(xlsxBytes, { fileName: 'multi.xlsx', sheetName: 'ورقة2' });
        expect(sheet2.activeSheet).toBe('ورقة2');
        expect(sheet2.rows[0]).toEqual({ المنتج: 'قهوة عربية', السعر: 45 });

        // Round-trip via rowsToXlsxBytes
        const generated = rowsToXlsxBytes([{ الاسم: 'نورة', الدرجة: 98 }], { sheetName: 'النتائج' });
        const reloaded = parseWorkbookBytes(generated, { fileName: 'out.xlsx' });
        expect(reloaded.activeSheet).toBe('النتائج');
        expect(reloaded.rows[0]).toEqual({ الاسم: 'نورة', الدرجة: 98 });
    });

    it('validates JSON inputs and formats pretty vs minified JSON', () => {
        const single = parseJsonToRows('{"الاسم":"ريان","العمر":30}');
        expect(single.rows).toHaveLength(1);
        expect(single.columns).toEqual(['الاسم', 'العمر']);

        expect(() => parseJsonToRows('')).toThrow();
        expect(() => parseJsonToRows('{invalid')).toThrow();
        expect(() => parseJsonToRows('[]')).toThrow();
        expect(() => parseJsonToRows('"hello"')).toThrow();
        expect(() => parseJsonToRows('[1, 2, 3]')).toThrow();

        const pretty = formatRowsToJson(single.rows, { pretty: true });
        const mini = formatRowsToJson(single.rows, { pretty: false });
        expect(pretty).toContain('\n');
        expect(mini).not.toContain('\n');
    });

    it('disambiguates colliding duplicate CSV headers without overwriting cell values', () => {
        const parsed = parseCsvText('a,a,a_2\n1,2,3');
        expect(parsed.columns).toHaveLength(3);
        expect(new Set(parsed.columns).size).toBe(3);
        expect(parsed.columns).toEqual(['a', 'a_2', 'a_2_2']);
        expect(parsed.rows[0]).toEqual({ a: '1', a_2: '2', a_2_2: '3' });

        const reverse = parseCsvText('a_2,a,a\n1,2,3');
        expect(reverse.columns).toEqual(['a_2', 'a', 'a_3']);
        expect(reverse.rows[0]).toEqual({ a_2: '1', a: '2', a_3: '3' });
    });

    it('rejects corrupt non-ZIP/non-OLE2 bytes when fileName ends with .xlsx or .xls', () => {
        const bogus = new TextEncoder().encode('NOT A REAL EXCEL FILE');
        expect(() => parseWorkbookBytes(bogus, { fileName: 'corrupt.xlsx' })).toThrow(/Excel/);
        expect(() => parseWorkbookBytes(bogus, { fileName: 'CORRUPT.XLS' })).toThrow(/Excel/);
    });

    it('Tier 5: prevents prototype-chain leakage and preserves __proto__/constructor/toString across CSV and XLSX', () => {
        const json =
            '[{"a":1,"toString":"custom","constructor":"ctor","__proto__":{"polluted":true}},{"a":2}]';
        const parsedJson = parseJsonToRows(json);
        const csv = serializeRowsToCsv(parsedJson.rows, { includeBom: false, columns: parsedJson.columns });
        expect(csv).not.toContain('[native code]');
        expect(csv).not.toContain('function toString');
        expect(csv).not.toContain('function Object');
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();

        // JSON -> XLSX -> JSON round-trip must NOT mangle headers into *_NaN
        const xlsxBytes = rowsToXlsxBytes(parsedJson.rows, { columns: parsedJson.columns });
        const reloaded = parseWorkbookBytes(xlsxBytes, { fileName: 'proto.xlsx' });
        expect(reloaded.columns).toEqual(['a', 'toString', 'constructor', '__proto__']);
        expect(reloaded.columns.some((c) => c.includes('_NaN'))).toBe(false);
        expect(reloaded.rows[0].toString).toBe('custom');
        expect(reloaded.rows[0].constructor).toBe('ctor');
        expect(reloaded.rows[1].toString).toBe('');
        expect(reloaded.rows[1].constructor).toBe('');
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();

        // CSV -> JSON with __proto__ header must preserve __proto__ as own property
        const csvProto = parseCsvText('name,__proto__,constructor\nAli,evil,ctorVal');
        expect(csvProto.columns).toEqual(['name', '__proto__', 'constructor']);
        expect(Object.prototype.hasOwnProperty.call(csvProto.rows[0], '__proto__')).toBe(true);
        expect(csvProto.rows[0]['__proto__']).toBe('evil');
        expect(JSON.stringify(csvProto.rows[0])).toContain('"__proto__":"evil"');
    });

    it('Tier 5: treats unquoted mid-cell double quotes as literal characters (RFC 4180) without swallowing subsequent rows', () => {
        const csv = 'name,desc,price\nAli,15" screen,100\nSara,Normal,200\nKhalid,Good,300';
        const parsed = parseCsvText(csv);
        expect(parsed.rows).toHaveLength(3);
        expect(parsed.rows[0]).toEqual({ name: 'Ali', desc: '15" screen', price: '100' });
        expect(parsed.rows[1]).toEqual({ name: 'Sara', desc: 'Normal', price: '200' });
        expect(parsed.rows[2]).toEqual({ name: 'Khalid', desc: 'Good', price: '300' });
    });

    it('Tier 5: neutralizes Excel formula injection triggers while preserving negative numbers', () => {
        const rows = [
            {
                cmd: "=CMD|' /C calc'!A0",
                plus: '+1+1',
                at: '@SUM(A1:A2)',
                tab: '\t=2+2',
                negNum: '-100.5',
                negFormula: '-1+1',
            },
        ];
        const safeCsv = serializeRowsToCsv(rows, { includeBom: false, neutralizeFormulas: true });
        const [, dataLine] = safeCsv.split('\r\n');
        expect(dataLine).toContain("'=CMD|' /C calc'!A0");
        expect(dataLine).toContain("'+1+1");
        expect(dataLine).toContain("'@SUM(A1:A2)");
        expect(dataLine).toContain("'\t=2+2");
        expect(dataLine).toContain(',-100.5,');
        expect(dataLine).toContain("'-1+1");
    });

    it('Tier 5 Round 2: neutralizes CSV formula injection via leading newline, whitespace, and BOM while keeping negative numbers', () => {
        expect(escapeCsvCell('\n=1+1', ',', { neutralizeFormulas: true })).toBe("\"'\\n=1+1\"".replace('\\n', '\n'));
        expect(escapeCsvCell(" =CMD|' /C calc'!A0", ',', { neutralizeFormulas: true })).toBe(
            "' =CMD|' /C calc'!A0"
        );
        expect(escapeCsvCell(' +1+1', ',', { neutralizeFormulas: true })).toBe("' +1+1");
        expect(escapeCsvCell(' @SUM(1,2)', ',', { neutralizeFormulas: true })).toBe("\"' @SUM(1,2)\"");
        expect(escapeCsvCell(" -2+3+cmd|' /C calc'!A0", ',', { neutralizeFormulas: true })).toBe(
            "' -2+3+cmd|' /C calc'!A0"
        );
        expect(escapeCsvCell('\uFEFF=1+1', ',', { neutralizeFormulas: true })).toBe("'\uFEFF=1+1");

        // Pure negative numbers (with or without leading space) stay unprefixed
        expect(escapeCsvCell('-100.5', ',', { neutralizeFormulas: true })).toBe('-100.5');
        expect(escapeCsvCell(' -100.5', ',', { neutralizeFormulas: true })).toBe(' -100.5');
    });

    it('Tier 5 Round 2: auto-detects semicolon and tab delimiters across multiline quoted headers', () => {
        const semiCsv = '"الاسم\nالكامل";العمر;المدينة\nعلي;30;الرياض\nسارة;25;جدة';
        expect(detectCsvDelimiter(semiCsv)).toBe(';');
        const parsedSemi = parseCsvText(semiCsv);
        expect(parsedSemi.delimiter).toBe(';');
        expect(parsedSemi.columns).toEqual(['الاسم\nالكامل', 'العمر', 'المدينة']);
        expect(parsedSemi.rows).toHaveLength(2);
        expect(parsedSemi.rows[0]).toEqual({ 'الاسم\nالكامل': 'علي', العمر: '30', المدينة: 'الرياض' });

        const tabCsv = '\n  \r\n"Full\nName"\tAge\tCity\nAli\t30\tRiyadh';
        expect(detectCsvDelimiter(tabCsv)).toBe('\t');
        const parsedTab = parseCsvText(tabCsv);
        expect(parsedTab.columns).toEqual(['Full\nName', 'Age', 'City']);
        expect(parsedTab.rows[0]).toEqual({ 'Full\nName': 'Ali', Age: '30', City: 'Riyadh' });
    });
});
