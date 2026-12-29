import { describe, expect, it } from 'vitest';
import {
    A4_HEIGHT_PT,
    A4_WIDTH_PT,
    detectTextDirection,
    layoutBlocksToPages,
    toArabicIndicDigits,
    wrapTextByWidth,
    type PdfDocBlock,
} from './pdfArabicRender';

const fixedCharMeasure = (text: string, fontSizePt = 12) => text.length * (fontSizePt * 0.55);

describe('pdfArabicRender pure RTL layout & text helpers', () => {
    it('detects RTL vs LTR text direction accurately', () => {
        expect(detectTextDirection('بسم الله الرحمن الرحيم')).toBe('rtl');
        expect(detectTextDirection('123 - مستند رسمي')).toBe('rtl');
        expect(detectTextDirection('Hello World PDF')).toBe('ltr');
        expect(detectTextDirection('PDF التقرير الشهري')).toBe('ltr');
        expect(detectTextDirection('التقرير الشهري PDF')).toBe('rtl');
        expect(detectTextDirection('2026-04-01')).toBe('ltr');
    });

    it('converts Western digits to Arabic-Indic digits while preserving surrounding text', () => {
        expect(toArabicIndicDigits(1234567890)).toBe('١٢٣٤٥٦٧٨٩٠');
        expect(toArabicIndicDigits('صفحة 3 من 15')).toBe('صفحة ٣ من ١٥');
    });

    it('wraps lines greedily, preserves explicit newlines, and breaks overlong tokens safely', () => {
        const lines = wrapTextByWidth(
            'سطر أول قصير\n\nهذا نص عربي طويل نسبياً يجب أن يلتف على أكثر من سطر',
            100,
            (s) => s.length * 8
        );
        expect(lines[0]).toBe('سطر أول قصير');
        expect(lines[1]).toBe('');
        expect(lines.length).toBeGreaterThan(3);
        for (const line of lines) {
            expect(line.length * 8).toBeLessThanOrEqual(100);
        }

        const brokenUrl = wrapTextByWidth(
            'https://www.ri88.org/very-long-unbreakable-token-for-testing-overflow',
            80,
            (s) => s.length * 8
        );
        expect(brokenUrl.length).toBeGreaterThan(4);
        for (const chunk of brokenUrl) {
            expect(chunk.length * 8).toBeLessThanOrEqual(80);
        }
    });

    it('lays out RTL Arabic blocks, tables, lists, code, blockquotes, and hr across A4 pages with page numbers', () => {
        const blocks: PdfDocBlock[] = [
            { type: 'heading', level: 1, text: 'تقرير الأداء السنوي' },
            { type: 'paragraph', text: 'هذه فقرة عربية تمهيدية تختبر المحاذاة الصحيحة من اليمين إلى اليسار.' },
            { type: 'list', ordered: true, items: ['البند الأول', 'البند الثاني'] },
            { type: 'blockquote', text: 'اقتباس مهم يتم تنسيقه بخلفية ناعمة وحد جانبي.' },
            { type: 'code', text: 'const pdf = "Ri88 Studio";' },
            {
                type: 'table',
                headers: ['العنصر', 'الحالة'],
                rows: [
                    ['التشفير', 'AES-256'],
                    ['التعتيم', 'نهائي'],
                ],
            },
            { type: 'hr' },
        ];

        const pages = layoutBlocksToPages(blocks, {
            dir: 'rtl',
            fontSize: 12,
            marginPt: 48,
            showPageNumbers: true,
            measureWidth: (text, size) => fixedCharMeasure(text, size),
        });

        expect(pages).toHaveLength(1);
        expect(pages[0].widthPt).toBe(A4_WIDTH_PT);
        expect(pages[0].heightPt).toBe(A4_HEIGHT_PT);

        const textOps = pages[0].ops.filter((op) => op.kind === 'text');
        const headingOp = textOps.find((op) => op.text === 'تقرير الأداء السنوي');
        expect(headingOp?.dir).toBe('rtl');
        expect(headingOp?.align).toBe('right');

        const codeOp = textOps.find((op) => op.monospace);
        expect(codeOp?.dir).toBe('ltr');
        expect(codeOp?.align).toBe('left');

        const footerOp = textOps.find((op) => op.text.includes('صفحة ١ من ١'));
        expect(footerOp).toBeDefined();
        expect(footerOp?.align).toBe('center');

        // Verify RTL table header mirroring: column 0 ('العنصر') must sit further right than column 1 ('الحالة')
        const headerCol0 = textOps.find((op) => op.text === 'العنصر');
        const headerCol1 = textOps.find((op) => op.text === 'الحالة');
        expect(headerCol0).toBeDefined();
        expect(headerCol1).toBeDefined();
        expect(headerCol0!.x).toBeGreaterThan(headerCol1!.x);
    });

    it('paginates long content across multiple A4 pages and prevents orphan headings at page bottom', () => {
        const blocks: PdfDocBlock[] = [];
        for (let i = 0; i < 27; i++) {
            blocks.push({
                type: 'paragraph',
                text: `فقرة رقم ${i + 1} لاختبار ملء الصفحة الأولى حتى الاقتراب من الهامش السفلي.`,
            });
        }
        blocks.push({ type: 'heading', level: 2, text: 'عنوان لا يجب أن يبقى يتيماً' });
        blocks.push({ type: 'paragraph', text: 'الفقرة التابعة مباشرة للعنوان الجديد.' });

        const pages = layoutBlocksToPages(blocks, {
            dir: 'rtl',
            fontSize: 12,
            marginPt: 48,
            showPageNumbers: true,
            measureWidth: (text, size) => fixedCharMeasure(text, size),
        });

        expect(pages.length).toBeGreaterThanOrEqual(2);

        // Locate page containing the heading and page containing its following paragraph:
        // they must reside on the SAME page (zero orphan heading).
        const headingPageIndex = pages.findIndex((p) =>
            p.ops.some((op) => op.kind === 'text' && op.text.includes('عنوان لا يجب أن يبقى يتيماً'))
        );
        const followPageIndex = pages.findIndex((p) =>
            p.ops.some((op) => op.kind === 'text' && op.text.includes('الفقرة التابعة مباشرة'))
        );

        expect(headingPageIndex).toBeGreaterThan(0);
        expect(followPageIndex).toBe(headingPageIndex);
    });

    it('emits logical RTL ordered list markers ("١." not ".١") for ctx.direction="rtl"', () => {
        const pages = layoutBlocksToPages(
            [{ type: 'list', ordered: true, items: ['البند الأول', 'البند الثاني'] }],
            {
                dir: 'rtl',
                fontSize: 12,
                marginPt: 48,
                measureWidth: (text, size) => fixedCharMeasure(text, size),
            }
        );

        const textOps = pages[0].ops.filter((op) => op.kind === 'text');
        const markers = textOps.filter((op) => op.fontWeight === 700).map((op) => op.text);
        expect(markers).toEqual(['١.', '٢.']);
    });

    it('prevents orphan headings before multi-line blockquote and code blocks across filler counts', () => {
        const cases: Array<{ label: string; followBlock: PdfDocBlock; matchText: string }> = [
            {
                label: 'blockquote-multiline',
                followBlock: {
                    type: 'blockquote',
                    text: 'هذا اقتباس عربي متعدد الأسطر يحتوي على تفاصيل مهمة يجب أن تبقى مرتبطة بالعنوان الذي يسبقها مباشرة دون انفصال بين الصفحتين.',
                },
                matchText: 'هذا اقتباس عربي',
            },
            {
                label: 'code-multiline',
                followBlock: {
                    type: 'code',
                    text: 'const line1 = "alpha";\nconst line2 = "beta";\nconst line3 = "gamma";',
                },
                matchText: 'const line1',
            },
        ];

        for (const testCase of cases) {
            for (let fillerCount = 20; fillerCount <= 30; fillerCount++) {
                const blocks: PdfDocBlock[] = [];
                for (let i = 0; i < fillerCount; i++) {
                    blocks.push({
                        type: 'paragraph',
                        text: `فقرة تمهيدية رقم ${i + 1}.`,
                    });
                }
                blocks.push({ type: 'heading', level: 2, text: 'عنوان القسم التالي' });
                blocks.push(testCase.followBlock);

                const pages = layoutBlocksToPages(blocks, {
                    dir: 'rtl',
                    fontSize: 12,
                    marginPt: 48,
                    showPageNumbers: true,
                    measureWidth: (text, size) => fixedCharMeasure(text, size),
                });

                const headingPage = pages.findIndex((p) =>
                    p.ops.some((op) => op.kind === 'text' && op.text.includes('عنوان القسم التالي'))
                );
                const followPage = pages.findIndex((p) =>
                    p.ops.some((op) => op.kind === 'text' && op.text.includes(testCase.matchText))
                );

                expect(
                    followPage,
                    `Orphan heading detected for ${testCase.label} at fillerCount=${fillerCount}`
                ).toBe(headingPage);
            }
        }
    });

    it('renders Arabic page footer for table-only Arabic documents with dir="auto"', () => {
        const rows = Array.from({ length: 40 }, (_, i) => [`البند ${i + 1}`, `القيمة ${i + 1}`]);
        const pages = layoutBlocksToPages(
            [
                {
                    type: 'table',
                    headers: ['اسم البند', 'التفاصيل'],
                    rows,
                },
            ],
            {
                dir: 'auto',
                fontSize: 12,
                marginPt: 48,
                showPageNumbers: true,
                measureWidth: (text, size) => fixedCharMeasure(text, size),
            }
        );

        expect(pages.length).toBeGreaterThanOrEqual(2);
        const totalArabic = toArabicIndicDigits(pages.length);
        const firstPageFooter = pages[0].ops.find(
            (op) => op.kind === 'text' && op.text === `صفحة ١ من ${totalArabic}`
        );
        expect(firstPageFooter).toBeDefined();
    });

    it('safely guards NaN and Infinity in marginPt, fontSize, and maxWidth without producing NaN draw ops', () => {
        const wrappedNan = wrapTextByWidth('كلمة اولى ثانية', Number.NaN, (s) => s.length * 8);
        expect(wrappedNan.length).toBeGreaterThan(1);

        const wrappedInf = wrapTextByWidth('كلمة اولى', Number.POSITIVE_INFINITY, (s) => s.length * 8);
        expect(wrappedInf.length).toBeGreaterThan(1);

        const pages = layoutBlocksToPages(
            [
                { type: 'heading', level: 1, text: 'اختبار القيم الرقمية' },
                { type: 'paragraph', text: 'نص تجريبي للتحقق من سلامة الإحداثيات.' },
            ],
            {
                dir: 'rtl',
                fontSize: Number.NaN,
                marginPt: Number.NaN,
                showPageNumbers: true,
                measureWidth: (text, size) => fixedCharMeasure(text, size),
            }
        );

        expect(pages.length).toBe(1);
        for (const op of pages[0].ops) {
            if (op.kind === 'text') {
                expect(Number.isFinite(op.x)).toBe(true);
                expect(Number.isFinite(op.y)).toBe(true);
                expect(Number.isFinite(op.fontSize)).toBe(true);
            } else if (op.kind === 'line') {
                expect(Number.isFinite(op.x1)).toBe(true);
                expect(Number.isFinite(op.y1)).toBe(true);
                expect(Number.isFinite(op.x2)).toBe(true);
                expect(Number.isFinite(op.y2)).toBe(true);
            } else if (op.kind === 'rect') {
                expect(Number.isFinite(op.x)).toBe(true);
                expect(Number.isFinite(op.y)).toBe(true);
                expect(Number.isFinite(op.width)).toBe(true);
                expect(Number.isFinite(op.height)).toBe(true);
            }
        }
    });

    it('BUG-A4: preserves 4-space, 8-space, tab, and internal alignment whitespace in code block draw ops', () => {
        const codeText = [
            'def hello():',
            '    if True:',
            '        return "indented"',
            '\tconst a   =   42;',
        ].join('\n');

        const pages = layoutBlocksToPages([{ type: 'code', text: codeText }], {
            dir: 'auto',
            fontSize: 12,
            marginPt: 40,
            showPageNumbers: false,
            measureWidth: (text, size) => fixedCharMeasure(text, size),
        });

        expect(pages).toHaveLength(1);
        const codeLines = pages[0].ops
            .filter((op): op is Extract<typeof op, { kind: 'text' }> => op.kind === 'text')
            .map((op) => op.text);

        expect(codeLines).toEqual([
            'def hello():',
            '    if True:',
            '        return "indented"',
            '    const a   =   42;',
        ]);
    });
});
