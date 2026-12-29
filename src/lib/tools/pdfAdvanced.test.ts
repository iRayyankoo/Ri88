// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, PDFName, PDFNumber, PDFRawStream, degrees } from 'pdf-lib';
import JSZip from 'jszip';
import {
    buildDocxFromImages,
    buildDocxFromTextPages,
    buildNupPdf,
    computeNupSlotRects,
    computeRgbaPixelDiff,
    escapeXml,
    extractRawJpegImagesFromPdf,
    markdownOrHtmlToDocBlocks,
    renderSanitizedHtmlPreview,
    sanitizeHtmlSafe,
    sanitizedHtmlToDocBlocks,
} from './pdfAdvanced';
import { preprocessRgbaForOcr } from './pdfOcr';
import { getPdfInfo } from './pdf';

// Valid minimal 1x1 PNG (67 bytes)
const TINY_PNG_B64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_PNG = new Uint8Array(Buffer.from(TINY_PNG_B64, 'base64'));

// Valid minimal 1x1 JPEG (wrapped in fresh Uint8Array so byteOffset === 0 for pdf-lib JpegEmbedder)
const TINY_JPG_B64 =
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const TINY_JPG = new Uint8Array(Buffer.from(TINY_JPG_B64, 'base64'));

async function makeTextPdf(pageCount: number, rotations?: number[]): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pageCount; i++) {
        const page = doc.addPage([400, 600]);
        page.drawText(`Page ${i + 1}`, { x: 40, y: 540, size: 18 });
        if (rotations?.[i]) {
            page.setRotation(degrees(rotations[i]));
        }
    }
    return doc.save();
}

describe('M4 Pure Advanced PDF & Conversion Engine (src/lib/tools/pdfAdvanced.ts)', () => {
    describe('N-Up Sheet Merger (computeNupSlotRects & buildNupPdf)', () => {
        it('orders RTL columns strictly right-to-left and LTR columns left-to-right', () => {
            const rtl4 = computeNupSlotRects({ pagesPerSheet: 4, rtl: true });
            const ltr4 = computeNupSlotRects({ pagesPerSheet: 4, rtl: false });

            expect(rtl4.slots).toHaveLength(4);
            expect(ltr4.slots).toHaveLength(4);

            // Top row: slot 0 vs slot 1
            expect(rtl4.slots[0].x).toBeGreaterThan(rtl4.slots[1].x);
            expect(rtl4.slots[0].y).toBeCloseTo(rtl4.slots[1].y, 3);
            expect(ltr4.slots[0].x).toBeLessThan(ltr4.slots[1].x);
            expect(ltr4.slots[0].y).toBeCloseTo(ltr4.slots[1].y, 3);

            // Top row is above bottom row in PDF coordinates (origin bottom-left)
            expect(rtl4.slots[0].y).toBeGreaterThan(rtl4.slots[2].y);

            // 6-up RTL top row: slot 0 > slot 1 > slot 2
            const rtl6 = computeNupSlotRects({ pagesPerSheet: 6, rtl: true, orientation: 'landscape' });
            expect(rtl6.cols).toBe(3);
            expect(rtl6.rows).toBe(2);
            expect(rtl6.slots[0].x).toBeGreaterThan(rtl6.slots[1].x);
            expect(rtl6.slots[1].x).toBeGreaterThan(rtl6.slots[2].x);
        });

        it('reduces sheet counts accurately across 2, 4, 6, and 9 pages per sheet', async () => {
            const pdf4 = await makeTextPdf(4);
            expect((await getPdfInfo(await buildNupPdf(pdf4, { pagesPerSheet: 4, rtl: true }))).pageCount).toBe(1);

            const pdf5 = await makeTextPdf(5);
            expect((await getPdfInfo(await buildNupPdf(pdf5, { pagesPerSheet: 4, rtl: true }))).pageCount).toBe(2);

            const pdf7 = await makeTextPdf(7);
            expect((await getPdfInfo(await buildNupPdf(pdf7, { pagesPerSheet: 6, rtl: true }))).pageCount).toBe(2);

            const pdf10 = await makeTextPdf(10);
            expect((await getPdfInfo(await buildNupPdf(pdf10, { pagesPerSheet: 9, rtl: false }))).pageCount).toBe(2);

            const pdf3 = await makeTextPdf(3);
            expect((await getPdfInfo(await buildNupPdf(pdf3, { pagesPerSheet: 2, rtl: true }))).pageCount).toBe(2);
        });

        it('safely handles blank pages without /Contents and rotated pages (90/180/270) with borders', async () => {
            const doc = await PDFDocument.create();
            // Page 1: completely blank page (no /Contents stream at all!)
            doc.addPage([400, 600]);
            // Page 2..4: rotated 90, 180, 270
            const p2 = doc.addPage([400, 600]);
            p2.drawText('Rot 90', { x: 40, y: 500, size: 16 });
            p2.setRotation(degrees(90));

            const p3 = doc.addPage([400, 600]);
            p3.drawText('Rot 180', { x: 40, y: 500, size: 16 });
            p3.setRotation(degrees(180));

            const p4 = doc.addPage([400, 600]);
            p4.drawText('Rot 270', { x: 40, y: 500, size: 16 });
            p4.setRotation(degrees(270));

            const srcBytes = await doc.save();
            const nupBytes = await buildNupPdf(srcBytes, {
                pagesPerSheet: 4,
                rtl: true,
                drawBorders: true,
                marginPt: 20,
                gutterPt: 10,
            });
            const info = await getPdfInfo(nupBytes);
            expect(info.pageCount).toBe(1);
            expect(info.pages[0].width).toBeCloseTo(595.28, 1);
            expect(info.pages[0].height).toBeCloseTo(841.89, 1);
        });
    });

    describe('Dual-Mode Local OOXML (.docx) Builders', () => {
        it('escapeXml escapes XML entities and strips illegal XML 1.0 control chars, U+FFFE/U+FFFF, and lone surrogates', () => {
            expect(
                escapeXml('A & B <C> "D" \'E\'\u0000\u0007\uFFFE\uFFFF\uDC00\uD800 😀')
            ).toBe('A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos; 😀');
            expect(escapeXml('hi\uD800mid\uDC00end')).toBe('himidend');
        });

        it('buildDocxFromTextPages builds valid RTL OOXML archive with strict rPr ordering, XML 1.0 cleanliness, and page breaks', async () => {
            const docxBytes = await buildDocxFromTextPages(
                [
                    { pageNumber: 1, text: 'مرحباً بكم في استوديو Ri88 & PDF <العربي>\uFFFE\uFFFF\uD800' },
                    { pageNumber: 2, text: 'الصفحة الثانية من التقرير' },
                ],
                { title: 'تقرير عربي' }
            );

            const zip = await JSZip.loadAsync(docxBytes);
            expect(zip.file('[Content_Types].xml')).not.toBeNull();
            expect(zip.file('_rels/.rels')).not.toBeNull();
            expect(zip.file('word/document.xml')).not.toBeNull();
            expect(zip.file('word/_rels/document.xml.rels')).not.toBeNull();
            expect(zip.file('word/styles.xml')).not.toBeNull();
            expect(zip.file('docProps/core.xml')).not.toBeNull();

            const docXml = await zip.file('word/document.xml')!.async('string');
            expect(docXml).toContain('<w:bidi/>');
            expect(docXml).toContain('<w:rtl/>');
            expect(docXml).toContain('ar-SA');
            expect(docXml).toContain('Ri88 &amp; PDF &lt;العربي&gt;');
            expect(docXml).toContain('<w:br w:type="page"/>');
            // Verify zero XML 1.0 illegal non-characters or lone surrogates remain
            expect(docXml).not.toMatch(/[\uFFFE\uFFFF]/);
            // Strict ECMA-376 CT_RPr ordering: <w:rFonts .../> MUST precede <w:rtl/>
            const rPrMatch = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(docXml);
            expect(rPrMatch).not.toBeNull();
            const rPrInner = rPrMatch![1];
            expect(rPrInner.indexOf('<w:rFonts')).toBeGreaterThanOrEqual(0);
            expect(rPrInner.indexOf('<w:rtl/>')).toBeGreaterThan(rPrInner.indexOf('<w:rFonts'));

            const coreXml = await zip.file('docProps/core.xml')!.async('string');
            expect(coreXml).toContain('<dc:creator>Ri88 PDF Studio</dc:creator>');
        });

        it('buildDocxFromImages embeds JPEG/PNG media files with valid EMU dimensions and globally distinct DrawingML IDs', async () => {
            const docxBytes = await buildDocxFromImages(
                [
                    { bytes: TINY_JPG, mime: 'image/jpeg', widthPt: 595.28, heightPt: 841.89 },
                    { bytes: TINY_PNG, mime: 'image/png', widthPt: 400, heightPt: 300 },
                ],
                { title: 'صور صفحات' }
            );

            const zip = await JSZip.loadAsync(docxBytes);
            expect(zip.file('word/media/page_1.jpg')).not.toBeNull();
            expect(zip.file('word/media/page_2.png')).not.toBeNull();

            const docXml = await zip.file('word/document.xml')!.async('string');
            expect(docXml).toContain('<w:drawing>');
            expect(docXml).toContain('<wp:docPr id="1"');
            expect(docXml).toContain('<pic:cNvPr id="2"');
            expect(docXml).toContain('<wp:docPr id="3"');
            expect(docXml).toContain('<pic:cNvPr id="4"');
            expect(docXml).toContain('<w:br w:type="page"/>');
            const extentMatch = /<wp:extent cx="(\d+)" cy="(\d+)"\/>/.exec(docXml);
            expect(extentMatch).not.toBeNull();
            expect(Number(extentMatch?.[1])).toBeGreaterThan(100000);
            expect(Number(extentMatch?.[2])).toBeGreaterThan(100000);

            const relsXml = await zip.file('word/_rels/document.xml.rels')!.async('string');
            expect(relsXml).toContain('Target="media/page_1.jpg"');
            expect(relsXml).toContain('Target="media/page_2.png"');

            const coreXml = await zip.file('docProps/core.xml')!.async('string');
            expect(coreXml).toContain('<dc:creator>Ri88 PDF Studio</dc:creator>');
        });

        it('buildDocxFromImages handles extreme widthPt/heightPt (1e305) without NaN or Infinity EMUs', async () => {
            const docxBytes = await buildDocxFromImages([
                { bytes: TINY_JPG, mime: 'image/jpeg', widthPt: 1e305, heightPt: 100 },
                { bytes: TINY_PNG, mime: 'image/png', widthPt: 1e305, heightPt: 1e305 },
            ]);

            const zip = await JSZip.loadAsync(docxBytes);
            const docXml = await zip.file('word/document.xml')!.async('string');

            expect(docXml).not.toContain('NaN');
            expect(docXml).not.toContain('Infinity');

            const extents = Array.from(docXml.matchAll(/<wp:extent cx="(\d+)" cy="(\d+)"\/>/g));
            expect(extents).toHaveLength(2);
            for (const m of extents) {
                const cx = Number(m[1]);
                const cy = Number(m[2]);
                expect(Number.isSafeInteger(cx) && cx >= 12700 && cx <= 520 * 12700).toBe(true);
                expect(Number.isSafeInteger(cy) && cy >= 12700 && cy <= 760 * 12700).toBe(true);
            }

            // Globally distinct IDs across wp:docPr and pic:cNvPr
            const allIds = Array.from(docXml.matchAll(/<(?:wp:docPr|pic:cNvPr) id="(\d+)"/g)).map(
                (m) => m[1]
            );
            expect(allIds).toEqual(['1', '2', '3', '4']);
            expect(new Set(allIds).size).toBe(allIds.length);
        });
    });

    describe('Raw Embedded JPEG Image Extraction (extractRawJpegImagesFromPdf)', () => {
        it('extracts embedded JPEG with exact magic bytes and returns [] for 0-image PDFs', async () => {
            // 0-image PDF -> []
            const textOnlyPdf = await makeTextPdf(2);
            expect(await extractRawJpegImagesFromPdf(textOnlyPdf)).toEqual([]);

            // PDF with real embedded JPEG
            const imgDoc = await PDFDocument.create();
            const embedded = await imgDoc.embedJpg(TINY_JPG);
            const page = imgDoc.addPage([200, 200]);
            page.drawImage(embedded, { x: 10, y: 10, width: 50, height: 50 });
            const pdfWithJpg = await imgDoc.save();

            const extracted = await extractRawJpegImagesFromPdf(pdfWithJpg);
            expect(extracted).toHaveLength(1);
            expect(extracted[0].mime).toBe('image/jpeg');
            expect(extracted[0].width).toBe(1);
            expect(extracted[0].height).toBe(1);
            expect(extracted[0].bytes[0]).toBe(0xff);
            expect(extracted[0].bytes[1]).toBe(0xd8);
            expect(extracted[0].bytes[2]).toBe(0xff);
        });

        it('extracts both distinct 1024-byte JPEGs differing only at offset 301 while deduplicating true duplicates', async () => {
            const doc = await PDFDocument.create();
            doc.addPage([200, 200]);

            const makeJpegPayload = (overrideByte: number) => {
                const buf = new Uint8Array(1024);
                buf[0] = 0xff;
                buf[1] = 0xd8;
                buf[2] = 0xff;
                buf[3] = 0xe0;
                buf[301] = overrideByte;
                buf[1022] = 0xff;
                buf[1023] = 0xd9;
                return buf;
            };

            const jpgA = makeJpegPayload(0x11);
            const jpgB = makeJpegPayload(0xab);
            const jpgADup = makeJpegPayload(0x11);

            for (const payload of [jpgA, jpgB, jpgADup]) {
                const dict = doc.context.obj({
                    Type: PDFName.of('XObject'),
                    Subtype: PDFName.of('Image'),
                    Width: PDFNumber.of(32),
                    Height: PDFNumber.of(32),
                    ColorSpace: PDFName.of('DeviceRGB'),
                    BitsPerComponent: PDFNumber.of(8),
                    Filter: PDFName.of('DCTDecode'),
                    Length: PDFNumber.of(payload.length),
                });
                doc.context.register(PDFRawStream.of(dict, payload));
            }

            const pdfBytes = await doc.save();
            const extracted = await extractRawJpegImagesFromPdf(pdfBytes);
            expect(extracted).toHaveLength(2);
            expect(extracted.map((e) => e.bytes[301]).sort((a, b) => a - b)).toEqual([0x11, 0xab]);
        });
    });

    describe('Markdown / HTML Sanitizer & Block Converter', () => {
        it('parses headings (clamping h5/h6 to 4), lists, tables, blockquotes, code, hr, and Arabic text', () => {
            expect(markdownOrHtmlToDocBlocks('   \n\t  ')).toEqual([]);

            const md = [
                '# عنوان رئيسي',
                '###### عنوان سادس',
                'فقرة عربية مع **نص عريض** و &amp; رموز.',
                '- عنصر أول\n- عنصر ثاني',
                '1. خطوة أولى\n2. خطوة ثانية',
                '> اقتباس مهم جداً',
                '| العمود الأول | العمود الثاني |\n|---|---|\n| قيمة 1 | قيمة 2 |',
                '---',
                '```js\nconst x = 1 < 2 && 3 > 1;\n```',
            ].join('\n\n');

            const blocks = markdownOrHtmlToDocBlocks(md, 'markdown');
            expect(blocks.some((b) => b.type === 'heading' && b.level === 1 && b.text === 'عنوان رئيسي')).toBe(true);
            expect(blocks.some((b) => b.type === 'heading' && b.level === 4 && b.text === 'عنوان سادس')).toBe(true);
            expect(
                blocks.some(
                    (b) => b.type === 'list' && !b.ordered && b.items.includes('عنصر أول') && b.items.includes('عنصر ثاني')
                )
            ).toBe(true);
            expect(
                blocks.some(
                    (b) => b.type === 'list' && b.ordered && b.items.includes('خطوة أولى')
                )
            ).toBe(true);
            expect(blocks.some((b) => b.type === 'blockquote' && b.text.includes('اقتباس مهم'))).toBe(true);
            expect(
                blocks.some(
                    (b) =>
                        b.type === 'table' &&
                        b.headers[0] === 'العمود الأول' &&
                        b.headers[1] === 'العمود الثاني' &&
                        b.rows[0]?.[0] === 'قيمة 1'
                )
            ).toBe(true);
            expect(blocks.some((b) => b.type === 'hr')).toBe(true);
            expect(blocks.some((b) => b.type === 'code' && b.text.includes('const x = 1 < 2 && 3 > 1;'))).toBe(true);
        });

        it('neutralizes XSS payloads completely in both HTML preview and PdfDocBlock[] output', () => {
            const xssPayload =
                '<script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">رابط</a><h1>عنوان آمن</h1>';

            const sanitized = sanitizeHtmlSafe(xssPayload);
            expect(sanitized.toLowerCase()).not.toContain('<script');
            expect(sanitized.toLowerCase()).not.toContain('onerror');
            expect(sanitized.toLowerCase()).not.toContain('javascript:');
            expect(sanitized.toLowerCase()).not.toContain('alert(');
            expect(sanitized).toContain('عنوان آمن');

            const preview = renderSanitizedHtmlPreview(xssPayload, 'html');
            expect(preview.toLowerCase()).not.toContain('alert(');

            const blocks = markdownOrHtmlToDocBlocks(xssPayload, 'html');
            const serialized = JSON.stringify(blocks).toLowerCase();
            expect(serialized).not.toContain('<script');
            expect(serialized).not.toContain('onerror');
            expect(serialized).not.toContain('javascript:');
            expect(serialized).not.toContain('alert(');
            expect(blocks.some((b) => b.type === 'heading' && b.level === 1 && b.text === 'عنوان آمن')).toBe(true);
        });

        it('emits empty headers array for headerless HTML tables', () => {
            const html = '<table><tr><td>A</td><td>B</td></tr><tr><td>C</td><td>D</td></tr></table>';
            const blocks = markdownOrHtmlToDocBlocks(html, 'html');
            expect(blocks).toEqual([
                {
                    type: 'table',
                    headers: [],
                    rows: [
                        ['A', 'B'],
                        ['C', 'D'],
                    ],
                },
            ]);
        });

        it('neutralizes unclosed tags, quoted > inside attributes, and SVG/CDATA payloads in auto mode', () => {
            const payloads = [
                '<img src=x onerror=alert(1)',
                '<svg/onload=alert(1)',
                '<img src=">" onerror="alert(1)">',
                '<a title=">" href="javascript:alert(1)">click</a>',
                '<div title=">" onmouseover="alert(1)">text</div>',
                '<svg/onload=alert(1)><desc><![CDATA[</desc><script>alert(1)</script>]]></svg>',
            ];

            for (const payload of payloads) {
                const sanitized = sanitizeHtmlSafe(payload).toLowerCase();
                expect(sanitized).not.toContain('onerror');
                expect(sanitized).not.toContain('onload');
                expect(sanitized).not.toContain('onmouseover');
                expect(sanitized).not.toContain('javascript:');
                expect(sanitized).not.toContain('<script');
                expect(sanitized).not.toContain('cdata');

                const previewAuto = renderSanitizedHtmlPreview(payload, 'auto').toLowerCase();
                expect(previewAuto).not.toContain('onerror');
                expect(previewAuto).not.toContain('onload');
                expect(previewAuto).not.toContain('onmouseover');
                expect(previewAuto).not.toContain('javascript:');
                expect(previewAuto).not.toContain('<script');
                expect(previewAuto).not.toContain('cdata');

                const blocksAuto = JSON.stringify(markdownOrHtmlToDocBlocks(payload, 'auto')).toLowerCase();
                expect(blocksAuto).not.toContain('onerror');
                expect(blocksAuto).not.toContain('onload');
                expect(blocksAuto).not.toContain('onmouseover');
                expect(blocksAuto).not.toContain('javascript:');
                expect(blocksAuto).not.toContain('<script');
                expect(blocksAuto).not.toContain('cdata');
            }

            // Safe link with &amp; in query string stays valid without double-escaping
            expect(sanitizeHtmlSafe('<a href="https://example.com?a=1&amp;b=2">ok</a>')).toBe(
                '<a href="https://example.com?a=1&amp;b=2">ok</a>'
            );

            // Unclosed dangerous tag immediately preceding a safe tag must still be stripped cleanly
            const precededByUnclosed = sanitizeHtmlSafe('<img src=x onerror=alert(1) <p>hi</p>');
            expect(precededByUnclosed.toLowerCase()).not.toContain('onerror');
            expect(precededByUnclosed.toLowerCase()).not.toContain('<img');
            expect(precededByUnclosed).toBe('<p>hi</p>');
        });

        it('executes sanitizeHtmlSafe in strict O(N) linear time on 10k+ repeated unclosed tags (zero ReDoS)', () => {
            const payload10k = `${'<a '.repeat(3400)}x`; // 10,201 chars
            const start10k = performance.now();
            const out10k = sanitizeHtmlSafe(payload10k);
            const elapsed10k = performance.now() - start10k;

            expect(out10k).not.toContain('<a');
            expect(elapsed10k).toBeLessThan(50);

            const payload20k = `${'<a '.repeat(6800)}x`; // 20,401 chars
            const start20k = performance.now();
            const out20k = sanitizeHtmlSafe(payload20k);
            const elapsed20k = performance.now() - start20k;

            expect(out20k).not.toContain('<a');
            expect(elapsed20k).toBeLessThan(50);
        });

        it('parses quoted > inside attributes cleanly without leaking attribute syntax into PdfDocBlock[]', () => {
            const htmlWithQuotedGt =
                '<p><a title=">" href="https://example.com/?a=1&amp;b=2">click</a></p>';

            expect(markdownOrHtmlToDocBlocks(htmlWithQuotedGt, 'html')).toEqual([
                { type: 'paragraph', text: 'click' },
            ]);

            // Directly exercise parseSanitizedHtmlTree with DOMPurify-preserved title=">"
            expect(sanitizedHtmlToDocBlocks(htmlWithQuotedGt)).toEqual([
                { type: 'paragraph', text: 'click' },
            ]);

            // Directly exercise parseSanitizedHtmlTree with both '>' and '<' inside quoted attribute
            expect(
                sanitizedHtmlToDocBlocks(
                    '<p><a title="a>b<c" href="https://example.com/?a=1&amp;b=2">click</a></p>'
                )
            ).toEqual([{ type: 'paragraph', text: 'click' }]);

            // Unmatched literal '<' inside text must never stall or drop characters
            expect(sanitizedHtmlToDocBlocks('<p>a < b</p>')).toEqual([
                { type: 'paragraph', text: 'a < b' },
            ]);
        });

        it('strips unclosed tags with quoted > preceding another tag and adversarial HTML5 mutations (F1 / BUG-4)', () => {
            expect(sanitizeHtmlSafe('<img src=">" onerror="alert(1)" <p>hi</p>')).toBe('<p>hi</p>');
            expect(sanitizeHtmlSafe("<img src='>' onerror='alert(1)' <p>hi</p>")).toBe('<p>hi</p>');
            expect(sanitizeHtmlSafe('<a title=">" href="javascript:alert(1)" <p>safe</p>')).toBe(
                '<p>safe</p>'
            );
            expect(sanitizeHtmlSafe('<div title="a>b" onmouseover="alert(1)" <p>hi</p>')).toBe(
                '<p>hi</p>'
            );
            expect(sanitizeHtmlSafe('<img src="x" alt=">" onerror=alert(1) <br>')).toBe('<br>');

            const unclosedQuote = sanitizeHtmlSafe('<img src="unclosed <p>hi</p>');
            expect(unclosedQuote.toLowerCase()).not.toContain('<img');
            expect(unclosedQuote).toBe('');

            // Additional HTML5 tokenizer edge cases: unquoted apostrophe, --!> comment closer,
            // nested tag splicing, namespaced <svg:script>, and decoy href inside another attribute
            expect(
                sanitizeHtmlSafe('<img alt=don\'t src=">" onerror="alert(1)" <p>hi</p>')
            ).toBe('<p>hi</p>');
            expect(
                sanitizeHtmlSafe('<!-- a --!><img src=x onerror=alert(1)><p>ok</p>')
            ).toBe('<p>ok</p>');
            expect(sanitizeHtmlSafe('<<!---->script>alert(1)</script>')).toBe('');
            expect(sanitizeHtmlSafe('<sc<script>ript>alert(1)</script>')).toBe('');
            expect(sanitizeHtmlSafe('<svg:script>alert(1)</svg:script><p>safe</p>')).toBe(
                '<p>safe</p>'
            );
            expect(
                sanitizeHtmlSafe(
                    '<a title="href=\'javascript:alert(1)\'" href="https://example.com/?a=1&amp;b=2">ok</a>'
                )
            ).toBe('<a href="https://example.com/?a=1&amp;b=2">ok</a>');
        });

        it('preserves numeric <number and >number text verbatim in both sanitizeHtmlSafe and sanitizedHtmlToDocBlocks (F2)', () => {
            const cases = [
                { html: '<p>price <100 and >50</p>', text: 'price <100 and >50' },
                {
                    html: '<p>I <3 Arabic & >99% accuracy</p>',
                    text: 'I <3 Arabic & >99% accuracy',
                },
                {
                    html: '<p>price <100 and 1<2<3 and >50</p>',
                    text: 'price <100 and 1<2<3 and >50',
                },
            ];

            for (const { html, text } of cases) {
                expect(sanitizeHtmlSafe(html)).toBe(html);
                expect(sanitizedHtmlToDocBlocks(html)).toEqual([{ type: 'paragraph', text }]);
                expect(markdownOrHtmlToDocBlocks(html, 'html')).toEqual([
                    { type: 'paragraph', text },
                ]);
            }
        });

        it('executes sanitizeHtmlSafe in strict O(N) linear time across all hostile unclosed constructs (F3 / BUG-1)', () => {
            const hostileCases: Array<{ label: string; payload: string; expected: string }> = [
                { label: 'unclosed comments', payload: `${'<!-- '.repeat(4000)}x`, expected: '' },
                { label: 'unclosed CDATA', payload: `${'<![CDATA[ '.repeat(4000)}x`, expected: '' },
                { label: 'unclosed script', payload: `${'<script>'.repeat(4000)}x`, expected: '' },
                { label: 'unclosed anchor', payload: `${'<a '.repeat(6800)}x`, expected: '' },
                {
                    label: 'repeated unclosed quoted-gt img',
                    payload: `${'<img src=">" '.repeat(4000)}<p>ok</p>`,
                    expected: '<p>ok</p>',
                },
            ];

            for (const { label, payload, expected } of hostileCases) {
                const start = performance.now();
                const out = sanitizeHtmlSafe(payload);
                const elapsed = performance.now() - start;

                expect(out, `Output mismatch for ${label}`).toBe(expected);
                expect(elapsed, `Linear-time budget exceeded for ${label}: ${elapsed}ms`).toBeLessThan(
                    50
                );
            }
        });

        it('preserves UTF-16 scanner indices across U+0130 (İ) without leaking containers or corrupting tags', () => {
            expect(sanitizeHtmlSafe('İ<script>alert(1)</script><p>İstanbul</p>')).toBe(
                'İ<p>İstanbul</p>'
            );
            expect(sanitizeHtmlSafe('<h1>İstanbul</h1><p>Welcome</p>')).toBe(
                '<h1>İstanbul</h1><p>Welcome</p>'
            );
            expect(sanitizeHtmlSafe('<p>İstanbul</p><script>İalert(1)</script><p>safe</p>')).toBe(
                '<p>İstanbul</p><p>safe</p>'
            );
            expect(sanitizeHtmlSafe('İ<style>body{display:none}</style><p>hi</p>')).toBe(
                'İ<p>hi</p>'
            );
            expect(sanitizeHtmlSafe('İ<![CDATA[secret]]><p>ok</p>')).toBe('İ<p>ok</p>');
            expect(sanitizeHtmlSafe('İİa<x href="https://evil.test">click</x>')).toBe('İİaclick');
            expect(sanitizeHtmlSafe('<script>var s="İİİİİİİİİİ";</script><p>KEEP_ME</p>')).toBe(
                '<p>KEEP_ME</p>'
            );

            const mdPreview = renderSanitizedHtmlPreview(
                '# İstanbul\n\nPrice <100 and >50',
                'markdown'
            );
            expect(mdPreview).toContain('<h1>İstanbul</h1>');
            expect(mdPreview).toContain('<p>Price &lt;100 and &gt;50</p>');
        });

        it('handles repeated closed HTML comments in strict O(N) time and obeys HTML5 comment boundary rules', () => {
            const commentStressCases: Array<{ label: string; payload: string }> = [
                {
                    label: '10k repeated <!-- --> comments',
                    payload: `${'<!-- -->'.repeat(10000)}<p>ok</p>`,
                },
                {
                    label: '10k repeated <!-- --!> comments',
                    payload: `${'<!-- --!>'.repeat(10000)}<p>ok</p>`,
                },
                {
                    label: '20k dash run inside comment',
                    payload: `<!-- ${'-'.repeat(20000)}---><p>ok</p>`,
                },
            ];

            for (const { label, payload } of commentStressCases) {
                const start = performance.now();
                const out = sanitizeHtmlSafe(payload);
                const elapsed = performance.now() - start;

                expect(out, `Output mismatch for ${label}`).toBe('<p>ok</p>');
                expect(elapsed, `Linear-time budget exceeded for ${label}: ${elapsed}ms`).toBeLessThan(
                    50
                );
            }

            // HTML5 comment boundary rules
            expect(sanitizeHtmlSafe('<!--><p>ok</p>')).toBe('<p>ok</p>');
            expect(sanitizeHtmlSafe('<!---><p>ok</p>')).toBe('<p>ok</p>');
            expect(sanitizeHtmlSafe('<!----><p>ok</p>')).toBe('<p>ok</p>');
            expect(sanitizeHtmlSafe('<!--!><p>hidden</p>')).toBe('');
            expect(sanitizeHtmlSafe('<!---!><p>hidden</p>')).toBe('');
            expect(sanitizeHtmlSafe('<!----!><p>ok</p>')).toBe('<p>ok</p>');
            expect(sanitizeHtmlSafe('<!-- a ---><p>ok</p>')).toBe('<p>ok</p>');
            expect(sanitizeHtmlSafe('<!-- a --!><p>ok</p>')).toBe('<p>ok</p>');
            expect(sanitizeHtmlSafe('<!-- a --!--><p>ok</p>')).toBe('<p>ok</p>');
        });

        it('caps HTML tree nesting depth in sanitizedHtmlToDocBlocks without stack overflow', () => {
            const deepSpans = `${'<span>'.repeat(5000)}deep${'</span>'.repeat(5000)}`;
            expect(sanitizedHtmlToDocBlocks(deepSpans)).toEqual([
                { type: 'paragraph', text: 'deep' },
            ]);

            const deepDivs = `${'<div>'.repeat(5000)}<p>deep</p>${'</div>'.repeat(5000)}`;
            expect(sanitizedHtmlToDocBlocks(deepDivs)).toEqual([
                { type: 'paragraph', text: 'deep' },
            ]);

            const deepThenSibling = `${deepSpans}<p>after</p>`;
            expect(sanitizedHtmlToDocBlocks(deepThenSibling)).toEqual([
                { type: 'paragraph', text: 'deep' },
                { type: 'paragraph', text: 'after' },
            ]);
        });

        it('strips img and external media tags in sanitizeHtmlSafe while preserving safe text paragraphs', () => {
            const cleaned = sanitizeHtmlSafe('<img src="x" onerror="alert(1)"><p>ok</p>');
            expect(cleaned.toLowerCase()).not.toContain('<img');
            expect(cleaned).toBe('<p>ok</p>');

            const mediaCleaned = sanitizeHtmlSafe(
                '<picture><source src="a.webp"><img src="b.png"></picture><audio src="c.mp3"></audio><video src="d.mp4"><track kind="subtitles" src="https://evil.example/sub.vtt"></video><p>safe</p>'
            );
            expect(mediaCleaned.toLowerCase()).not.toContain('<img');
            expect(mediaCleaned.toLowerCase()).not.toContain('<picture');
            expect(mediaCleaned.toLowerCase()).not.toContain('<source');
            expect(mediaCleaned.toLowerCase()).not.toContain('<audio');
            expect(mediaCleaned.toLowerCase()).not.toContain('<video');
            expect(mediaCleaned.toLowerCase()).not.toContain('<track');
            expect(mediaCleaned).toBe('<p>safe</p>');
        });

        it('BUG-A1: strips table/cell background egress, class UI-redressing, dialog/popover, download, and protocol-relative // hrefs', () => {
            const payload = [
                '<table background="https://evil.example/track.png"><tr><th background="https://evil.example/th.png">H</th><td background="https://evil.example/td.png">x</td></tr></table>',
                '<div class="fixed inset-0 z-50 bg-red-600 text-white" popover="auto">OVERLAY</div>',
                '<dialog open>FAKE LOGIN</dialog>',
                '<a href="https://evil.example/file.exe" download="invoice.pdf">dl</a>',
                '<a href="//evil.example/phish">proto-rel</a>',
                '<a href="/safe/path">local-ok</a>',
            ].join('');

            const cleaned = sanitizeHtmlSafe(payload);
            const lower = cleaned.toLowerCase();
            expect(lower).not.toContain('background=');
            expect(lower).not.toContain('evil.example/track.png');
            expect(lower).not.toContain('evil.example/th.png');
            expect(lower).not.toContain('evil.example/td.png');
            expect(lower).not.toContain('class=');
            expect(lower).not.toContain('fixed inset-0');
            expect(lower).not.toContain('<dialog');
            expect(lower).not.toContain('popover');
            expect(lower).not.toContain('download=');
            expect(lower).not.toContain('//evil.example/phish');
            expect(cleaned).toContain('href="/safe/path"');
            expect(cleaned).toContain('href="https://evil.example/file.exe"');
        });
    });

    describe('RGBA Visual Pixel Diff Engine (computeRgbaPixelDiff)', () => {
        it('returns 0% diff for identical buffers and highlights mutated pixels accurately', () => {
            const width = 4;
            const height = 4;
            const bufA = new Uint8ClampedArray(width * height * 4);
            const bufB = new Uint8ClampedArray(width * height * 4);
            bufA.fill(240);
            bufB.fill(240);

            const identical = computeRgbaPixelDiff(bufA, bufB, width, height);
            expect(identical.changedPixels).toBe(0);
            expect(identical.totalPixels).toBe(16);
            expect(identical.diffPercent).toBe(0);

            // Mutate 2 pixels strongly
            bufB[0] = 10;
            bufB[1] = 10;
            bufB[2] = 10;
            bufB[4] = 0;
            bufB[5] = 0;
            bufB[6] = 0;

            const changed = computeRgbaPixelDiff(bufA, bufB, width, height);
            expect(changed.changedPixels).toBe(2);
            expect(changed.diffPercent).toBe(12.5);
            // Highlighted pixel 0 in vivid magenta-red (235, 35, 95, 255)
            expect(Array.from(changed.diffBuffer.slice(0, 4))).toEqual([235, 35, 95, 255]);
            // Unchanged pixel 2 is muted grayscale
            expect(changed.diffBuffer[8]).toBe(changed.diffBuffer[9]);
            expect(changed.diffBuffer[9]).toBe(changed.diffBuffer[10]);
            expect(changed.diffBuffer[11]).toBe(255);
        });
    });

    describe('Self-Hosted Local OCR Assets & Lazy Import Invariants', () => {
        const repoRoot = process.cwd();

        it('verifies all 6 self-hosted OCR assets exist on disk with valid gzip headers and non-trivial sizes', () => {
            const requiredCoreFiles = [
                { rel: 'public/ocr/worker.min.js', minBytes: 50_000 },
                { rel: 'public/ocr/tesseract-core-relaxedsimd-lstm.wasm.js', minBytes: 1_000_000 },
                { rel: 'public/ocr/tesseract-core-simd-lstm.wasm.js', minBytes: 1_000_000 },
                { rel: 'public/ocr/tesseract-core-lstm.wasm.js', minBytes: 1_000_000 },
            ];
            for (const entry of requiredCoreFiles) {
                const abs = path.join(repoRoot, entry.rel);
                expect(fs.existsSync(abs), `Missing ${entry.rel}`).toBe(true);
                expect(fs.statSync(abs).size).toBeGreaterThan(entry.minBytes);
            }

            const trainedDataFiles = [
                'public/ocr/tessdata/ara.traineddata.gz',
                'public/ocr/tessdata/eng.traineddata.gz',
            ];
            for (const rel of trainedDataFiles) {
                const abs = path.join(repoRoot, rel);
                expect(fs.existsSync(abs), `Missing ${rel}`).toBe(true);
                const buf = fs.readFileSync(abs);
                expect(buf.byteLength).toBeGreaterThan(500_000);
                // Verify GZIP magic bytes 0x1F 0x8B
                expect(buf[0]).toBe(0x1f);
                expect(buf[1]).toBe(0x8b);
            }
        });

        it('verifies pdfOcr.ts has NO top-level tesseract.js import, sets Arabic spacing param, and has ZERO external CDN URLs', () => {
            const ocrSource = fs.readFileSync(
                path.join(repoRoot, 'src/lib/tools/pdfOcr.ts'),
                'utf8'
            );

            // Must NOT have a static top-level import from tesseract.js
            expect(ocrSource).not.toMatch(/^\s*import\s+[\s\S]*?from\s+['"]tesseract\.js['"]/m);
            // Must use dynamic lazy import
            expect(ocrSource).toContain("await import('tesseract.js')");
            // Must enforce Arabic interword spacing parameter
            expect(ocrSource).toContain('preserve_interword_spaces');
            expect(ocrSource).toContain("'/ocr/worker.min.js'");
            expect(ocrSource).toContain("'/ocr/tessdata'");

            // Dynamically construct forbidden CDN hosts so this test file itself stays zero-CDN compliant
            const forbiddenHosts = [
                ['cdn', 'jsdelivr', 'net'].join('.'),
                ['unpkg', 'com'].join('.'),
                ['cdnjs', 'cloudflare', 'com'].join('.'),
            ];
            for (const host of forbiddenHosts) {
                expect(ocrSource.toLowerCase()).not.toContain(host);
            }
        });

        it('smooths isolated salt-and-pepper noise and preserves solid ink regions in preprocessRgbaForOcr', () => {
            const width = 20;
            const height = 20;
            const rgba = new Uint8ClampedArray(width * height * 4);
            // White background
            rgba.fill(255);
            // Isolated 1px dark speckle at (2, 2) should be smoothed away
            const speckleOff = (2 * width + 2) * 4;
            rgba[speckleOff] = 0;
            rgba[speckleOff + 1] = 0;
            rgba[speckleOff + 2] = 0;
            // Solid 10x10 dark ink block at (8..17, 8..17) should remain black at its center (13, 13)
            for (let y = 8; y < 18; y++) {
                for (let x = 8; x < 18; x++) {
                    const off = (y * width + x) * 4;
                    rgba[off] = 0;
                    rgba[off + 1] = 0;
                    rgba[off + 2] = 0;
                }
            }

            const out = preprocessRgbaForOcr(rgba, width, height, 2, 180);
            // Speckle removed -> pure white
            expect(out[speckleOff]).toBe(255);
            expect(out[speckleOff + 3]).toBe(255);
            // Solid ink center preserved -> pure black
            const centerOff = (13 * width + 13) * 4;
            expect(out[centerOff]).toBe(0);
            expect(out[centerOff + 3]).toBe(255);
        });

        it('validates dimensions and RGBA buffer bounds strictly in preprocessRgbaForOcr', () => {
            // Valid zero-area edge dimensions return empty buffer cleanly
            expect(preprocessRgbaForOcr(new Uint8ClampedArray(0), 0, 0)).toHaveLength(0);
            expect(preprocessRgbaForOcr(new Uint8ClampedArray(0), 0, 10)).toHaveLength(0);
            expect(preprocessRgbaForOcr(new Uint8ClampedArray(0), 10, 0)).toHaveLength(0);

            // Valid 1x1, 1x10, 10x1, and oversized buffer
            const singleBlack = new Uint8ClampedArray([0, 0, 0, 255]);
            expect(Array.from(preprocessRgbaForOcr(singleBlack, 1, 1))).toEqual([0, 0, 0, 255]);

            const singleWhite = new Uint8ClampedArray([255, 255, 255, 255]);
            expect(Array.from(preprocessRgbaForOcr(singleWhite, 1, 1))).toEqual([255, 255, 255, 255]);

            const strip1x10 = new Uint8ClampedArray(10 * 4).fill(255);
            const out1x10 = preprocessRgbaForOcr(strip1x10, 1, 10, 3, 180);
            expect(out1x10).toHaveLength(40);
            expect(out1x10.every((v) => v === 255)).toBe(true);

            const strip10x1 = new Uint8ClampedArray(10 * 4).fill(255);
            const out10x1 = preprocessRgbaForOcr(strip10x1, 10, 1, 3, 180);
            expect(out10x1).toHaveLength(40);
            expect(out10x1.every((v) => v === 255)).toBe(true);

            // Oversized buffer (800 bytes for 10x10 = 400 bytes required) succeeds cleanly
            const oversized = new Uint8ClampedArray(800).fill(255);
            const outOversized = preprocessRgbaForOcr(oversized, 10, 10, 2, 180);
            expect(outOversized).toHaveLength(400);
            expect(outOversized.every((v) => v === 255)).toBe(true);

            // Invalid dimensions throw descriptive Error
            const dummyBuf = new Uint8ClampedArray(400).fill(255);
            expect(() => preprocessRgbaForOcr(dummyBuf, -5, 5)).toThrow(/Invalid image dimensions/i);
            expect(() => preprocessRgbaForOcr(dummyBuf, 5, -5)).toThrow(/Invalid image dimensions/i);
            expect(() => preprocessRgbaForOcr(dummyBuf, -5, -5)).toThrow(/Invalid image dimensions/i);
            expect(() => preprocessRgbaForOcr(dummyBuf, 2.5, 2.5)).toThrow(/Invalid image dimensions/i);
            expect(() => preprocessRgbaForOcr(dummyBuf, Number.NaN, 10)).toThrow(
                /Invalid image dimensions/i
            );
            expect(() => preprocessRgbaForOcr(dummyBuf, 10, Number.NaN)).toThrow(
                /Invalid image dimensions/i
            );
            expect(() => preprocessRgbaForOcr(dummyBuf, Number.POSITIVE_INFINITY, 1)).toThrow(
                /Invalid image dimensions/i
            );

            // Truncated RGBA buffers throw descriptive Error
            const shortBuf = new Uint8ClampedArray(40).fill(255);
            expect(() => preprocessRgbaForOcr(shortBuf, 10, 10)).toThrow(/RGBA buffer is shorter/i);
            expect(() => preprocessRgbaForOcr(new Uint8ClampedArray(0), 4, 4)).toThrow(
                /RGBA buffer is shorter/i
            );
        });

        it('normalizes fractional/NaN radius and alpha-composites transparent pixels over white in preprocessRgbaForOcr', () => {
            // Fractional (1.5) and NaN radius on all-white 5x5 preserve 100% white (0 black pixels)
            const allWhite5x5 = new Uint8ClampedArray(5 * 5 * 4).fill(255);
            const outFrac = preprocessRgbaForOcr(allWhite5x5, 5, 5, 1.5, 180);
            expect(outFrac).toHaveLength(100);
            expect(outFrac.every((v) => v === 255)).toBe(true);

            const outNanRadius = preprocessRgbaForOcr(allWhite5x5, 5, 5, Number.NaN, 180);
            expect(outNanRadius).toHaveLength(100);
            expect(outNanRadius.every((v) => v === 255)).toBe(true);

            // Radius larger than height (r >= height) on 4x3 strip with dark top & white bottom
            const strip4x3 = new Uint8ClampedArray(4 * 3 * 4).fill(255);
            for (let x = 0; x < 4; x++) {
                const off = x * 4;
                strip4x3[off] = 0;
                strip4x3[off + 1] = 0;
                strip4x3[off + 2] = 0;
            }
            // Average of [0, 255, 255] = 170 (< 180 -> all black after blur with r=5 >= height=3)
            const outLargeR = preprocessRgbaForOcr(strip4x3, 4, 3, 5, 180);
            for (let i = 0; i < 12; i++) {
                expect(outLargeR[i * 4]).toBe(0);
                expect(outLargeR[i * 4 + 3]).toBe(255);
            }

            // Transparent pixels rgba(0, 0, 0, 0) composite over white (255), NOT black (0)
            const transparentBlack = new Uint8ClampedArray(10 * 10 * 4);
            const outTransparent = preprocessRgbaForOcr(transparentBlack, 10, 10, 2, 180);
            expect(outTransparent.every((v) => v === 255)).toBe(true);

            // 50% alpha black rgba(0, 0, 0, 128) -> ~127 luminance (< 180 -> black)
            const halfAlphaBlack = new Uint8ClampedArray(4 * 4 * 4);
            for (let i = 0; i < 16; i++) {
                halfAlphaBlack[i * 4 + 3] = 128;
            }
            const outHalfAlpha = preprocessRgbaForOcr(halfAlphaBlack, 4, 4, 1, 180);
            for (let i = 0; i < 16; i++) {
                expect(outHalfAlpha[i * 4]).toBe(0);
                expect(outHalfAlpha[i * 4 + 3]).toBe(255);
            }

            // 20% alpha black rgba(0, 0, 0, 51) -> 204 luminance (>= 180 -> white)
            const lowAlphaBlack = new Uint8ClampedArray(4 * 4 * 4);
            for (let i = 0; i < 16; i++) {
                lowAlphaBlack[i * 4 + 3] = 51;
            }
            const outLowAlpha = preprocessRgbaForOcr(lowAlphaBlack, 4, 4, 1, 180);
            expect(outLowAlpha.every((v) => v === 255)).toBe(true);
        });
    });
});
