// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
    addPageNumbersToPdf,
    applyPngWatermarkToPdf,
    compressPdfLossless,
    cropPdfPages,
    detectImageMagicMime,
    embedImagesToPdf,
    getPdfInfo,
    mergePdfs,
    parsePageRange,
    removePdfPages,
    reorderAndDeletePdfPages,
    rotatePdfPages,
    splitPdfAllPages,
    splitPdfByRanges,
} from './pdf';

// Valid minimal 1x1 transparent PNG (67 bytes)
const TINY_PNG_B64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_PNG = new Uint8Array(Buffer.from(TINY_PNG_B64, 'base64'));

// Valid minimal 1x1 JPEG
const TINY_JPG_B64 =
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const TINY_JPG = new Uint8Array(Buffer.from(TINY_JPG_B64, 'base64'));

async function makeSamplePdf(
    pageCount: number,
    sizes?: Array<[number, number]>,
    metadata?: {
        title?: string;
        author?: string;
        subject?: string;
        keywords?: string[];
        creator?: string;
        producer?: string;
    }
): Promise<Uint8Array> {
    const doc = await PDFDocument.create({ updateMetadata: false });
    if (metadata?.title) doc.setTitle(metadata.title);
    if (metadata?.author) doc.setAuthor(metadata.author);
    if (metadata?.subject) doc.setSubject(metadata.subject);
    if (metadata?.keywords) doc.setKeywords(metadata.keywords);
    if (metadata?.creator) doc.setCreator(metadata.creator);
    if (metadata?.producer) doc.setProducer(metadata.producer);

    for (let i = 0; i < pageCount; i++) {
        const size: [number, number] = sizes?.[i] ?? [500, 700];
        const page = doc.addPage(size);
        page.drawText(`Page ${i + 1}`, { x: 40, y: size[1] - 60, size: 16 });
    }
    return doc.save({ useObjectStreams: false });
}

describe('Pure PDF Engine (src/lib/tools/pdf.ts)', () => {
    it('parsePageRange handles ranges, deduplication, out-of-bounds clamping, empty options, and Arabic numerals', () => {
        expect(parsePageRange('1-3, 5, 7-9', 10)).toEqual([0, 1, 2, 4, 6, 7, 8]);
        expect(parsePageRange('5, 2-4, 3, 1', 10)).toEqual([0, 1, 2, 3, 4]);
        expect(parsePageRange('0, 1-20, 99', 4)).toEqual([0, 1, 2, 3]);
        expect(parsePageRange('', 3)).toEqual([0, 1, 2]);
        expect(parsePageRange('', 3, { emptyMeansAll: false })).toEqual([]);
        expect(parsePageRange('١-٣، ٥', 6)).toEqual([0, 1, 2, 4]);
        expect(parsePageRange('abc, -2, 1-2-3, 5-2', 6)).toEqual([]);
        expect(parsePageRange('1-3', 0)).toEqual([]);
    });

    it('mergePdfs combines multiple PDFs preserving page order and rejects empty input', async () => {
        const pdfA = await makeSamplePdf(2, [
            [200, 300],
            [210, 310],
        ]);
        const pdfB = await makeSamplePdf(3, [
            [300, 400],
            [310, 410],
            [320, 420],
        ]);

        const merged = await mergePdfs([pdfA, pdfB]);
        const info = await getPdfInfo(merged);
        expect(info.pageCount).toBe(5);
        expect(info.pages.map((p) => Math.round(p.width))).toEqual([200, 210, 300, 310, 320]);

        await expect(mergePdfs([])).rejects.toThrow();
    });

    it('splitPdfByRanges & splitPdfAllPages extract exact pages and reject empty ranges', async () => {
        const src = await makeSamplePdf(5, [
            [200, 400],
            [250, 400],
            [300, 400],
            [350, 400],
            [400, 400],
        ]);

        const extracted = await splitPdfByRanges(src, '2, 4-5');
        const info = await getPdfInfo(extracted);
        expect(info.pageCount).toBe(3);
        expect(info.pages.map((p) => Math.round(p.width))).toEqual([250, 350, 400]);

        await expect(splitPdfByRanges(src, '99')).rejects.toThrow();
        await expect(splitPdfByRanges(src, '')).rejects.toThrow();

        const allPages = await splitPdfAllPages(await makeSamplePdf(3));
        expect(allPages).toHaveLength(3);
        for (let i = 0; i < 3; i++) {
            expect(allPages[i].pageNumber).toBe(i + 1);
            const pInfo = await getPdfInfo(allPages[i].bytes);
            expect(pInfo.pageCount).toBe(1);
        }
    });

    it('rotatePdfPages applies per-page rotations including negative wrap-around and cumulative angles', async () => {
        const src = await makeSamplePdf(3);
        const rot1 = await rotatePdfPages(src, { 0: 90, 2: 180 });
        const info1 = await getPdfInfo(rot1);
        expect(info1.pages.map((p) => p.rotation)).toEqual([90, 0, 180]);

        const rot2 = await rotatePdfPages(rot1, { 0: -180, 1: -90 });
        const info2 = await getPdfInfo(rot2);
        expect(info2.pages.map((p) => p.rotation)).toEqual([270, 270, 180]);
    });

    it('reorderAndDeletePdfPages reorders/deletes pages and rejects empty or out-of-bounds orders', async () => {
        const src = await makeSamplePdf(3, [
            [200, 500],
            [300, 500],
            [400, 500],
        ]);
        const reordered = await reorderAndDeletePdfPages(src, [2, 0]);
        const info = await getPdfInfo(reordered);
        expect(info.pageCount).toBe(2);
        expect(info.pages.map((p) => Math.round(p.width))).toEqual([400, 200]);

        await expect(reorderAndDeletePdfPages(src, [])).rejects.toThrow();
        await expect(reorderAndDeletePdfPages(src, [5])).rejects.toThrow();
    });

    it('compressPdfLossless strips all 6 metadata fields when stripMetadata: true and preserves them when stripMetadata: false', async () => {
        const src = await makeSamplePdf(3, undefined, {
            title: 'Secret Title',
            author: 'Rayyan',
            subject: 'Draft',
            keywords: ['ri88', 'pdf'],
            creator: 'TestSuite',
            producer: 'CustomProducer',
        });

        // stripMetadata: true -> all 6 metadata fields genuinely empty (including Producer)
        const stripped = await compressPdfLossless(src, { stripMetadata: true });
        expect(stripped.originalSize).toBe(src.byteLength);
        expect(stripped.compressedSize).toBe(stripped.bytes.byteLength);
        expect(stripped.savedBytes).toBe(stripped.originalSize - stripped.compressedSize);

        const reloadedStripped = await PDFDocument.load(stripped.bytes, { updateMetadata: false });
        expect(reloadedStripped.getPageCount()).toBe(3);
        expect(reloadedStripped.getTitle()).toBe('');
        expect(reloadedStripped.getAuthor()).toBe('');
        expect(reloadedStripped.getSubject()).toBe('');
        expect(reloadedStripped.getKeywords()).toBe('');
        expect(reloadedStripped.getCreator()).toBe('');
        expect(reloadedStripped.getProducer()).toBe('');

        // stripMetadata: false -> preserves original Title, Author, Subject, Keywords, Creator, Producer
        const preserved = await compressPdfLossless(src, { stripMetadata: false });
        const reloadedPreserved = await PDFDocument.load(preserved.bytes, { updateMetadata: false });
        expect(reloadedPreserved.getPageCount()).toBe(3);
        expect(reloadedPreserved.getTitle()).toBe('Secret Title');
        expect(reloadedPreserved.getAuthor()).toBe('Rayyan');
        expect(reloadedPreserved.getSubject()).toBe('Draft');
        expect(reloadedPreserved.getKeywords()).toBe('ri88 pdf');
        expect(reloadedPreserved.getCreator()).toBe('TestSuite');
        expect(reloadedPreserved.getProducer()).toBe('CustomProducer');
    });

    it('embedImagesToPdf supports PNG/JPEG with A4, Letter, and Fit sizing', async () => {
        const a4Pdf = await embedImagesToPdf(
            [
                { bytes: TINY_PNG, mime: 'image/png' },
                { bytes: TINY_JPG, mime: 'image/jpeg' },
            ],
            { pageSize: 'a4' }
        );
        const a4Info = await getPdfInfo(a4Pdf);
        expect(a4Info.pageCount).toBe(2);
        expect(a4Info.pages[0].width).toBeCloseTo(595.28, 1);
        expect(a4Info.pages[0].height).toBeCloseTo(841.89, 1);

        const letterPdf = await embedImagesToPdf([{ bytes: TINY_PNG, mime: 'image/png' }], {
            pageSize: 'letter',
        });
        const letterInfo = await getPdfInfo(letterPdf);
        expect(letterInfo.pages[0].width).toBeCloseTo(612, 1);
        expect(letterInfo.pages[0].height).toBeCloseTo(792, 1);

        const fitPdf = await embedImagesToPdf([{ bytes: TINY_PNG, mime: 'image/png' }], {
            pageSize: 'fit',
        });
        const fitInfo = await getPdfInfo(fitPdf);
        expect(fitInfo.pages[0].width).toBe(1);
        expect(fitInfo.pages[0].height).toBe(1);

        await expect(embedImagesToPdf([])).rejects.toThrow();
    });

    it('applyPngWatermarkToPdf embeds PNG watermark in both center and tiled modes without error', async () => {
        const src = await makeSamplePdf(2);
        const centered = await applyPngWatermarkToPdf(src, TINY_PNG, {
            opacity: 0.3,
            angle: 45,
            scale: 0.5,
            tiled: false,
        });
        const centeredInfo = await getPdfInfo(centered);
        expect(centeredInfo.pageCount).toBe(2);

        const tiled = await applyPngWatermarkToPdf(src, TINY_PNG, {
            opacity: 0.2,
            angle: -30,
            tiled: true,
        });
        const tiledInfo = await getPdfInfo(tiled);
        expect(tiledInfo.pageCount).toBe(2);
    });

    it('addPageNumbersToPdf supports ASCII, Arabic PNG callback without WinAnsi crash, and safe fallback', async () => {
        const src = await makeSamplePdf(3);

        const asciiOut = await addPageNumbersToPdf(src, {
            position: 'bottom-center',
            startPage: 2,
            format: '{n} / {total}',
        });
        expect((await getPdfInfo(asciiOut)).pageCount).toBe(3);

        const renderedLabels: string[] = [];
        const arabicOut = await addPageNumbersToPdf(src, {
            position: 'bottom-left',
            format: 'صفحة {n} من {total}',
            renderLabelPng: async (label) => {
                renderedLabels.push(label);
                return { pngBytes: TINY_PNG, width: 60, height: 14 };
            },
        });
        expect(renderedLabels).toEqual(['صفحة 1 من 3', 'صفحة 2 من 3', 'صفحة 3 من 3']);
        expect((await getPdfInfo(arabicOut)).pageCount).toBe(3);

        // Without renderLabelPng, Arabic format must gracefully fallback to ASCII (zero WinAnsi crash!)
        const fallbackOut = await addPageNumbersToPdf(src, {
            format: 'صفحة {n} من {total}',
        });
        expect((await getPdfInfo(fallbackOut)).pageCount).toBe(3);
    });

    it('removePdfPages removes ranges and prevents deleting all pages', async () => {
        const src = await makeSamplePdf(4, [
            [200, 400],
            [250, 400],
            [300, 400],
            [350, 400],
        ]);
        const trimmed = await removePdfPages(src, '2-3');
        const info = await getPdfInfo(trimmed);
        expect(info.pageCount).toBe(2);
        expect(info.pages.map((p) => Math.round(p.width))).toEqual([200, 350]);

        await expect(removePdfPages(src, '1-4')).rejects.toThrow();
        await expect(removePdfPages(src, '')).rejects.toThrow();
        await expect(removePdfPages(src, '99')).rejects.toThrow();
    });

    it('cropPdfPages applies 4-side margins accurately and enforces strict bounds validation', async () => {
        const src = await makeSamplePdf(1, [[500, 700]]);
        const cropped = await cropPdfPages(src, { top: 20, right: 30, bottom: 40, left: 10 });
        const doc = await PDFDocument.load(cropped);
        const box = doc.getPages()[0].getCropBox();
        expect(box).toEqual({ x: 10, y: 40, width: 460, height: 640 });

        await expect(cropPdfPages(src, { top: 0, right: 250, bottom: 0, left: 300 })).rejects.toThrow();
        await expect(cropPdfPages(src, { top: 400, right: 0, bottom: 350, left: 0 })).rejects.toThrow();
        await expect(cropPdfPages(src, { top: 0, right: 0, bottom: 0, left: -5 })).rejects.toThrow();
    });

    it('Tier 5: sanitizes NaN/Infinity numeric options in applyPngWatermarkToPdf and addPageNumbersToPdf', async () => {
        const src = await makeSamplePdf(2);

        const wmOut = await applyPngWatermarkToPdf(src, TINY_PNG, {
            opacity: Number.NaN,
            scale: Number.POSITIVE_INFINITY,
            angle: Number.NaN,
            logicalWidth: Number.NaN,
            logicalHeight: Number.NEGATIVE_INFINITY,
        });
        expect((await getPdfInfo(wmOut)).pageCount).toBe(2);

        const numOut = await addPageNumbersToPdf(src, {
            startPage: Number.NaN,
            startNumber: Number.POSITIVE_INFINITY,
            fontSize: Number.NaN,
            margin: Number.NaN,
            color: { r: Number.NaN, g: Number.POSITIVE_INFINITY, b: -5 },
        });
        expect((await getPdfInfo(numOut)).pageCount).toBe(2);
    });

    it('Tier 5 Round 2: detectImageMagicMime distinguishes genuine PNG, JPEG, and WebP/other bytes', () => {
        expect(detectImageMagicMime(TINY_PNG)).toBe('image/png');
        expect(detectImageMagicMime(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
        expect(detectImageMagicMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))).toBe('image/jpeg');
        // WebP RIFF header (even if file extension/MIME claims .jpg) must return null to trigger Canvas PNG conversion
        const webpHeader = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50]);
        expect(detectImageMagicMime(webpHeader)).toBeNull();
        expect(detectImageMagicMime(new Uint8Array([0x47, 0x49, 0x46, 0x38]))).toBeNull();
        expect(detectImageMagicMime(new Uint8Array([]))).toBeNull();
    });
});
