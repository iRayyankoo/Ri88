import { describe, expect, it } from 'vitest';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import {
    buildOrganizedPdf,
    createSampleInteractiveFormPdf,
    fillPdfFormFields,
    inspectPdfBookmarks,
    inspectPdfFontsAndAttachments,
    inspectPdfFormFields,
    isWinAnsiSafe,
    savePdfBookmarks,
    stripPdfAttachments,
} from './pdfCraft';
import {
    classifyOcrConfidence,
    extractOcrWordsFromData,
    rebuildTextFromOcrWords,
} from './pdfOcr';

async function createMultiPagePdf(pagesCount: number): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 1; i <= pagesCount; i++) {
        const page = doc.addPage([595.28, 841.89]);
        page.drawText(`Page ${i} Content`, { x: 50, y: 780, size: 14, font });
    }
    return doc.save();
}

describe('pdfCraft Engine (AcroForms, Bookmarks, Fonts/Attachments, Organized Builder)', () => {
    it('inspects and fills interactive AcroForms including Arabic Unicode without crashing', async () => {
        const sampleBytes = await createSampleInteractiveFormPdf();
        const inspected = await inspectPdfFormFields(sampleBytes);

        expect(inspected.pageCount).toBe(1);
        expect(inspected.hasXfa).toBe(false);
        expect(inspected.fields.length).toBeGreaterThanOrEqual(5);

        const fieldNames = inspected.fields.map((f) => f.name);
        expect(fieldNames).toContain('applicant_name');
        expect(fieldNames).toContain('department');
        expect(fieldNames).toContain('priority');
        expect(fieldNames).toContain('confirm_accuracy');
        expect(fieldNames).toContain('notes');

        expect(isWinAnsiSafe('Ahmed Ali 123')).toBe(true);
        expect(isWinAnsiSafe('عبدالله بن محمد')).toBe(false);

        const filledBytes = await fillPdfFormFields(
            sampleBytes,
            {
                applicant_name: 'عبدالله السعودي',
                reference_id: 'RI88-2027-999',
                department: 'Finance',
                priority: 'Urgent',
                confirm_accuracy: true,
                notes: 'Approved for Q1 2027',
            },
            { flatten: false }
        );

        const reInspected = await inspectPdfFormFields(filledBytes);
        const byName = new Map(reInspected.fields.map((f) => [f.name, f]));
        expect(byName.get('reference_id')?.value).toBe('RI88-2027-999');
        expect(byName.get('department')?.value).toBe('Finance');
        expect(byName.get('priority')?.value).toBe('Urgent');
        expect(byName.get('confirm_accuracy')?.value).toBe(true);
        expect(byName.get('notes')?.value).toBe('Approved for Q1 2027');

        // Flattening locks fields cleanly
        const flattened = await fillPdfFormFields(
            sampleBytes,
            { reference_id: 'FLAT-100', confirm_accuracy: true },
            { flatten: true }
        );
        const afterFlatten = await inspectPdfFormFields(flattened);
        expect(afterFlatten.fields).toHaveLength(0);
    });

    it('writes and reads back nested Arabic RTL and English PDF Bookmarks (/Outlines)', async () => {
        const pdfBytes = await createMultiPagePdf(5);
        const initial = await inspectPdfBookmarks(pdfBytes);
        expect(initial.pageCount).toBe(5);
        expect(initial.bookmarks).toHaveLength(0);

        const saved = await savePdfBookmarks(pdfBytes, [
            { id: '1', title: 'المقدمة التنفيذية', pageNumber: 1, level: 0 },
            { id: '2', title: 'الفصل الأول: التحليل المالي', pageNumber: 2, level: 0 },
            { id: '3', title: 'ملخص الإيرادات 2027', pageNumber: 3, level: 1 },
            { id: '4', title: 'تفاصيل الربع الأول', pageNumber: 4, level: 2 },
            { id: '5', title: 'Conclusion & Appendix', pageNumber: 5, level: 0 },
        ]);

        const roundTrip = await inspectPdfBookmarks(saved);
        expect(roundTrip.bookmarks).toHaveLength(5);
        expect(roundTrip.bookmarks.map((b) => ({ t: b.title, p: b.pageNumber, l: b.level }))).toEqual([
            { t: 'المقدمة التنفيذية', p: 1, l: 0 },
            { t: 'الفصل الأول: التحليل المالي', p: 2, l: 0 },
            { t: 'ملخص الإيرادات 2027', p: 3, l: 1 },
            { t: 'تفاصيل الربع الأول', p: 4, l: 2 },
            { t: 'Conclusion & Appendix', p: 5, l: 0 },
        ]);

        // Clearing bookmarks removes /Outlines cleanly
        const cleared = await savePdfBookmarks(saved, []);
        const afterClear = await inspectPdfBookmarks(cleared);
        expect(afterClear.bookmarks).toHaveLength(0);
    });

    it('inspects fonts and extracts/strips embedded PDF attachments', async () => {
        const doc = await PDFDocument.create();
        const font = await doc.embedFont(StandardFonts.Helvetica);
        const page = doc.addPage([595.28, 841.89]);
        page.drawText('Report with attachment', { x: 40, y: 780, size: 12, font });

        const payloadBase64 = Buffer.from('ri88-secret-csv,2027\n100,200', 'utf8').toString('base64');
        await doc.attach(payloadBase64, 'budget-2027.csv', {
            mimeType: 'text/csv',
            description: 'Annual Budget CSV',
        });
        const bytes = await doc.save();

        const inspected = await inspectPdfFontsAndAttachments(bytes);
        expect(inspected.fonts.some((f) => f.name === 'Helvetica')).toBe(true);
        expect(inspected.attachments).toHaveLength(1);
        expect(inspected.attachments[0].name).toBe('budget-2027.csv');
        expect(new TextDecoder().decode(inspected.attachments[0].bytes)).toContain('ri88-secret-csv');

        const stripped = await stripPdfAttachments(bytes);
        const afterStrip = await inspectPdfFontsAndAttachments(stripped);
        expect(afterStrip.attachments).toHaveLength(0);
    });

    it('builds organized PDFs with reordered pages, rotations, and inserted blank A4 pages', async () => {
        const src = await createMultiPagePdf(3);
        const organized = await buildOrganizedPdf(src, [
            { kind: 'source', originalIndex: 2, rotationDelta: 90 },
            { kind: 'blank' },
            { kind: 'source', originalIndex: 0, rotationDelta: 180 },
        ]);

        const outDoc = await PDFDocument.load(organized);
        expect(outDoc.getPageCount()).toBe(3);
        expect(outDoc.getPage(0).getRotation().angle).toBe(90);
        expect(outDoc.getPage(1).getRotation().angle).toBe(0);
        expect(outDoc.getPage(2).getRotation().angle).toBe(180);
    });

    it('classifies OCR word confidences and rebuilds corrected multi-page text', () => {
        expect(classifyOcrConfidence(92)).toBe('high');
        expect(classifyOcrConfidence(75)).toBe('medium');
        expect(classifyOcrConfidence(48)).toBe('suspect');

        const words = extractOcrWordsFromData(
            {
                blocks: [
                    {
                        paragraphs: [
                            {
                                lines: [
                                    {
                                        words: [
                                            { text: 'فاتورة', confidence: 94 },
                                            { text: 'ضرييية', confidence: 52 },
                                            { text: '2027', confidence: 78 },
                                        ],
                                    },
                                ],
                            },
                        ],
                    },
                ],
            },
            1
        );

        expect(words).toHaveLength(3);
        expect(words.map((w) => w.tier)).toEqual(['high', 'suspect', 'medium']);

        const rebuilt = rebuildTextFromOcrWords(
            [{ pageNumber: 1, text: 'فاتورة ضرييية 2027', source: 'ocr', words }],
            { [words[1].id]: 'ضريبية' }
        );
        expect(rebuilt).toBe('فاتورة ضريبية 2027');
    });
});
