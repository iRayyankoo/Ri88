// @vitest-environment node
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import {
    applyHeaderFooterToPdf,
    applyVisualOverlaysToPdf,
    formatHeaderFooterDate,
    getEffectiveVisibleBox,
    getPdfVisiblePageSizes,
    mapNormalizedRectToPdf,
    normalizeHexColor,
    normalizePageRotation,
    parseHexColorToRgb,
    resolveHeaderFooterTemplate,
} from './pdfSignAnnotate';

// Valid minimal 1x1 transparent PNG
const TINY_PNG_B64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TINY_PNG = new Uint8Array(Buffer.from(TINY_PNG_B64, 'base64'));

// Valid minimal 1x1 JPEG
const TINY_JPG_B64 =
    '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
const TINY_JPG = new Uint8Array(Buffer.from(TINY_JPG_B64, 'base64'));

type PdfJsLegacyModule = typeof import('pdfjs-dist/legacy/build/pdf.js');
let cachedPdfJs: PdfJsLegacyModule | null = null;

async function loadPdfJsNode(): Promise<PdfJsLegacyModule> {
    if (!cachedPdfJs) {
        const mod = await import('pdfjs-dist/legacy/build/pdf.js');
        const maybeDefault = (mod as unknown as { default?: PdfJsLegacyModule }).default;
        cachedPdfJs = typeof mod.getDocument === 'function' ? mod : (maybeDefault ?? mod);
    }
    return cachedPdfJs;
}

beforeAll(async () => {
    await loadPdfJsNode();
}, 30_000);

function crc32(buf: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
        crc ^= buf[i];
        for (let b = 0; b < 8; b++) {
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    const crc = crc32(out.subarray(4, 8 + data.length));
    dv.setUint32(8 + data.length, crc, false);
    return out;
}

function createSolidPng(width: number, height: number): Uint8Array {
    const sig = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = new Uint8Array(13);
    const ihdrView = new DataView(ihdr.buffer);
    ihdrView.setUint32(0, width, false);
    ihdrView.setUint32(4, height, false);
    ihdr[8] = 8; // bit depth
    ihdr[9] = 6; // RGBA
    const rowBytes = 1 + width * 4;
    const raw = new Uint8Array(rowBytes * height);
    for (let y = 0; y < height; y++) {
        const base = y * rowBytes;
        raw[base] = 0; // filter none
        for (let x = 0; x < width; x++) {
            raw[base + 1 + x * 4] = 30;
            raw[base + 1 + x * 4 + 1] = 64;
            raw[base + 1 + x * 4 + 2] = 175;
            raw[base + 1 + x * 4 + 3] = 255;
        }
    }
    const idat = deflateSync(raw);
    const chunks = [sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array(0))];
    const total = chunks.reduce((acc, c) => acc + c.length, 0);
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
        merged.set(c, offset);
        offset += c.length;
    }
    return merged;
}

function imageBBox(img: InspectedImageDraw): InspectedRectDraw {
    const xs = [img.tl[0], img.tr[0], img.bl[0], img.br[0]];
    const ys = [img.tl[1], img.tr[1], img.bl[1], img.br[1]];
    return {
        minX: Math.min(...xs),
        minY: Math.min(...ys),
        maxX: Math.max(...xs),
        maxY: Math.max(...ys),
    };
}

function boxesOverlap(a: InspectedRectDraw, b: InspectedRectDraw, eps = 0.05): boolean {
    return (
        a.minX < b.maxX - eps &&
        a.maxX > b.minX + eps &&
        a.minY < b.maxY - eps &&
        a.maxY > b.minY + eps
    );
}

type Matrix6 = [number, number, number, number, number, number];

function mulMatrix(m1: Matrix6, m2: Matrix6): Matrix6 {
    return [
        m1[0] * m2[0] + m1[2] * m2[1],
        m1[1] * m2[0] + m1[3] * m2[1],
        m1[0] * m2[2] + m1[2] * m2[3],
        m1[1] * m2[2] + m1[3] * m2[3],
        m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
        m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
    ];
}

function applyMatrix(m: Matrix6, x: number, y: number): [number, number] {
    return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

interface InspectedImageDraw {
    tl: [number, number];
    tr: [number, number];
    bl: [number, number];
    br: [number, number];
}

interface InspectedRectDraw {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

interface InspectedTextItem {
    str: string;
    x: number;
    y: number;
}

interface InspectedPage {
    width: number;
    height: number;
    images: InspectedImageDraw[];
    rects: InspectedRectDraw[];
    text: string;
    textItems: InspectedTextItem[];
}

async function inspectPdfWithPdfJs(pdfBytes: Uint8Array): Promise<InspectedPage[]> {
    const pdfjs = await loadPdfJsNode();
    const task = pdfjs.getDocument({
        data: new Uint8Array(pdfBytes),
        standardFontDataUrl: `${path.join(process.cwd(), 'public/pdfjs/standard_fonts')}/`,
        useWorkerFetch: false,
        isEvalSupported: false,
        useSystemFonts: true,
        verbosity: pdfjs.VerbosityLevel.ERRORS,
    });

    try {
        const doc = await task.promise;
        try {
            const results: InspectedPage[] = [];
            for (let p = 1; p <= doc.numPages; p++) {
                const page = await doc.getPage(p);
                const vp = page.getViewport({ scale: 1 });
                const vpTransform = vp.transform as unknown as Matrix6;
                const opList = await page.getOperatorList();
                const textContent = await page.getTextContent();
                const text = textContent.items
                    .map((item) => ('str' in item ? item.str : ''))
                    .join(' ');
                const textItems: InspectedTextItem[] = [];
                for (const item of textContent.items) {
                    if ('str' in item && 'transform' in item && Array.isArray(item.transform)) {
                        const [vx, vy] = applyMatrix(
                            vpTransform,
                            item.transform[4] as number,
                            item.transform[5] as number
                        );
                        textItems.push({ str: item.str, x: vx, y: vy });
                    }
                }

                const images: InspectedImageDraw[] = [];
                const rects: InspectedRectDraw[] = [];

                let ctm: Matrix6 = [1, 0, 0, 1, 0, 0];
                const stack: Matrix6[] = [];

                for (let i = 0; i < opList.fnArray.length; i++) {
                    const fn = opList.fnArray[i];
                    const args = opList.argsArray[i];

                    if (fn === pdfjs.OPS.save) {
                        stack.push([...ctm]);
                    } else if (fn === pdfjs.OPS.restore) {
                        ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
                    } else if (fn === pdfjs.OPS.transform && Array.isArray(args) && args.length === 6) {
                        ctm = mulMatrix(ctm, args as Matrix6);
                    } else if (
                        fn === pdfjs.OPS.paintImageXObject ||
                        fn === pdfjs.OPS.paintInlineImageXObject
                    ) {
                        const combined = mulMatrix(vpTransform, ctm);
                        images.push({
                            tl: applyMatrix(combined, 0, 1),
                            tr: applyMatrix(combined, 1, 1),
                            bl: applyMatrix(combined, 0, 0),
                            br: applyMatrix(combined, 1, 0),
                        });
                    } else if (fn === pdfjs.OPS.constructPath && Array.isArray(args) && args.length >= 2) {
                        const ops = args[0] as number[];
                        const coords = args[1] as number[];
                        if (Array.isArray(ops) && Array.isArray(coords) && coords.length >= 4) {
                            const combined = mulMatrix(vpTransform, ctm);
                            const pts: Array<[number, number]> = [];
                            let ci = 0;
                            for (const subOp of ops) {
                                if (subOp === pdfjs.OPS.rectangle && ci + 3 < coords.length) {
                                    const rx = coords[ci];
                                    const ry = coords[ci + 1];
                                    const rw = coords[ci + 2];
                                    const rh = coords[ci + 3];
                                    ci += 4;
                                    pts.push(
                                        applyMatrix(combined, rx, ry),
                                        applyMatrix(combined, rx + rw, ry),
                                        applyMatrix(combined, rx, ry + rh),
                                        applyMatrix(combined, rx + rw, ry + rh)
                                    );
                                } else if (
                                    (subOp === pdfjs.OPS.moveTo || subOp === pdfjs.OPS.lineTo) &&
                                    ci + 1 < coords.length
                                ) {
                                    pts.push(applyMatrix(combined, coords[ci], coords[ci + 1]));
                                    ci += 2;
                                }
                            }
                            if (pts.length >= 4) {
                                const xs = pts.map((pt) => pt[0]);
                                const ys = pts.map((pt) => pt[1]);
                                rects.push({
                                    minX: Math.min(...xs),
                                    minY: Math.min(...ys),
                                    maxX: Math.max(...xs),
                                    maxY: Math.max(...ys),
                                });
                            }
                        }
                    }
                }

                results.push({
                    width: vp.width,
                    height: vp.height,
                    images,
                    rects,
                    text,
                    textItems,
                });
            }
            return results;
        } finally {
            await doc.destroy();
        }
    } finally {
        await task.destroy().catch(() => {});
    }
}

async function createSamplePdf(
    pageCount = 3,
    size: [number, number] = [400, 600]
): Promise<Uint8Array> {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (let i = 0; i < pageCount; i++) {
        const page = doc.addPage(size);
        page.drawText(`Sample Page ${i + 1}`, { x: 40, y: size[1] - 60, size: 12, font });
    }
    return doc.save({ useObjectStreams: false });
}

describe('pdfSignAnnotate coordinate & formatting helpers', () => {
    it('normalizes positive, negative, >=360, and non-finite rotations', () => {
        expect(normalizePageRotation(0)).toBe(0);
        expect(normalizePageRotation(90)).toBe(90);
        expect(normalizePageRotation(180)).toBe(180);
        expect(normalizePageRotation(270)).toBe(270);
        expect(normalizePageRotation(-90)).toBe(270);
        expect(normalizePageRotation(-180)).toBe(180);
        expect(normalizePageRotation(-270)).toBe(90);
        expect(normalizePageRotation(360)).toBe(0);
        expect(normalizePageRotation(450)).toBe(90);
        expect(normalizePageRotation(Number.NaN)).toBe(0);
        expect(normalizePageRotation(Number.POSITIVE_INFINITY)).toBe(0);
    });

    it('computes effective visible box as CropBox ∩ MediaBox', async () => {
        const doc = await PDFDocument.create();
        const page1 = doc.addPage([600, 800]);
        page1.setCropBox(40, 60, 400, 500);
        expect(getEffectiveVisibleBox(page1)).toEqual({ x: 40, y: 60, width: 400, height: 500 });

        const page2 = doc.addPage([300, 400]);
        page2.setMediaBox(20, 30, 300, 400);
        page2.setCropBox(0, 0, 500, 600);
        expect(getEffectiveVisibleBox(page2)).toEqual({ x: 20, y: 30, width: 300, height: 400 });

        // Negative CropBox width/height must normalize identically to positive bounds
        const page3 = doc.addPage([600, 800]);
        page3.setCropBox(440, 560, -400, -500);
        expect(getEffectiveVisibleBox(page3)).toEqual({ x: 40, y: 60, width: 400, height: 500 });
    });

    it('parses #rgb and #rrggbb hex colors safely with fallback on malformed input', () => {
        const short = parseHexColorToRgb('#f0a');
        expect(short.red).toBeCloseTo(1, 3);
        expect(short.green).toBeCloseTo(0, 3);
        expect(short.blue).toBeCloseTo(170 / 255, 3);

        const full = parseHexColorToRgb(' #1e3a8a ');
        expect(full.red).toBeCloseTo(0x1e / 255, 3);
        expect(full.green).toBeCloseTo(0x3a / 255, 3);
        expect(full.blue).toBeCloseTo(0x8a / 255, 3);

        const fallback = parseHexColorToRgb('not-a-color', { r: 0.2, g: 0.4, b: 0.6 });
        expect(fallback.red).toBeCloseTo(0.2, 3);
        expect(fallback.green).toBeCloseTo(0.4, 3);
        expect(fallback.blue).toBeCloseTo(0.6, 3);

        expect(normalizeHexColor(' #abc ')).toBe('#abc');
        expect(normalizeHexColor('#1e3a8a')).toBe('#1e3a8a');
        expect(normalizeHexColor('not-a-color')).toBe('#1e293b');
        expect(normalizeHexColor('#zzzzzz')).toBe('#1e293b');
        expect(normalizeHexColor('#12')).toBe('#1e293b');
        expect(normalizeHexColor('#12345678')).toBe('#1e293b');
    });

    it('formats header/footer placeholders with Arabic-Indic and Western numerals', () => {
        const fixedDate = new Date(2026, 2, 29, 12, 0, 0);
        const arDate = formatHeaderFooterDate({
            dateFormat: 'iso',
            numeralStyle: 'arabic',
            now: fixedDate,
        });
        expect(arDate).toBe('٢٠٢٦-٠٣-٢٩');

        const enDate = formatHeaderFooterDate({
            dateFormat: 'iso',
            numeralStyle: 'western',
            now: fixedDate,
        });
        expect(enDate).toBe('2026-03-29');

        const hijriDate = formatHeaderFooterDate({
            dateFormat: 'hijri',
            numeralStyle: 'arabic',
            now: fixedDate,
        });
        expect(hijriDate).toContain('هـ');
        expect(hijriDate).toMatch(/[٠-٩]/);

        expect(
            resolveHeaderFooterTemplate('صفحة {n} من {total} — {date}', {
                pageNumber: 2,
                totalPages: 10,
                dateStr: arDate,
                numeralStyle: 'arabic',
            })
        ).toBe('صفحة ٢ من ١٠ — ٢٠٢٦-٠٣-٢٩');

        expect(
            resolveHeaderFooterTemplate('Page {n} / {total} ({date})', {
                pageNumber: 2,
                totalPages: 10,
                dateStr: enDate,
                numeralStyle: 'western',
            })
        ).toBe('Page 2 / 10 (2026-03-29)');

        // Invalid Date (NaN) must safely fall back to current date without throwing RangeError
        expect(() =>
            formatHeaderFooterDate({
                dateFormat: 'hijri',
                numeralStyle: 'arabic',
                now: new Date(Number.NaN),
            })
        ).not.toThrow();
        const safeFallbackDate = formatHeaderFooterDate({
            dateFormat: 'hijri',
            numeralStyle: 'arabic',
            now: new Date(Number.NaN),
        });
        expect(safeFallbackDate).toContain('هـ');
    });
});

describe('applyVisualOverlaysToPdf', () => {
    it('embeds PNG and JPEG overlays onto specific pages and supports applyToAllPages', async () => {
        const baseBytes = await createSamplePdf(3);

        const outBytes = await applyVisualOverlaysToPdf(baseBytes, [
            {
                kind: 'image',
                pageIndex: 0,
                xNorm: 0.1,
                yNorm: 0.2,
                wNorm: 0.3,
                hNorm: 0.15,
                bytes: TINY_PNG,
            },
            {
                kind: 'image',
                pageIndex: 2,
                xNorm: 0.5,
                yNorm: 0.7,
                wNorm: 0.25,
                hNorm: 0.1,
                bytes: TINY_JPG,
            },
            {
                kind: 'image',
                pageIndex: 0,
                applyToAllPages: true,
                xNorm: 0.7,
                yNorm: 0.05,
                wNorm: 0.2,
                hNorm: 0.08,
                bytes: TINY_PNG,
            },
        ]);

        expect(outBytes.byteLength).toBeGreaterThan(baseBytes.byteLength);

        const loaded = await PDFDocument.load(outBytes);
        expect(loaded.getPageCount()).toBe(3);

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages).toHaveLength(3);
        // Page 0: first PNG + applyToAllPages PNG = 2
        expect(pages[0].images).toHaveLength(2);
        // Page 1: applyToAllPages PNG = 1
        expect(pages[1].images).toHaveLength(1);
        // Page 2: JPEG + applyToAllPages PNG = 2
        expect(pages[2].images).toHaveLength(2);
    }, 20_000);

    it('maps top-left normalized image rects with exact upright corners across rotations 0, 90, 180, 270, -90, 450 and non-zero CropBox', async () => {
        const rotations = [0, 90, 180, 270, -90, 450];
        const doc = await PDFDocument.create({ updateMetadata: false });
        for (const angle of rotations) {
            const page = doc.addPage([600, 800]);
            page.setCropBox(40, 60, 400, 500);
            page.setRotation(degrees(angle));
        }
        const srcBytes = await doc.save({ useObjectStreams: false });

        const xNorm = 0.15;
        const yNorm = 0.2;
        const wNorm = 0.3;
        const hNorm = 0.25;

        const outBytes = await applyVisualOverlaysToPdf(
            srcBytes,
            rotations.map((_, pageIndex) => ({
                kind: 'image' as const,
                pageIndex,
                xNorm,
                yNorm,
                wNorm,
                hNorm,
                bytes: TINY_PNG,
            }))
        );

        const inspected = await inspectPdfWithPdfJs(outBytes);
        expect(inspected).toHaveLength(rotations.length);

        for (let i = 0; i < rotations.length; i++) {
            const p = inspected[i];
            expect(p.images).toHaveLength(1);
            const img = p.images[0];

            const expL = xNorm * p.width;
            const expR = (xNorm + wNorm) * p.width;
            const expT = yNorm * p.height;
            const expB = (yNorm + hNorm) * p.height;

            expect(img.tl[0]).toBeCloseTo(expL, 2);
            expect(img.tl[1]).toBeCloseTo(expT, 2);
            expect(img.tr[0]).toBeCloseTo(expR, 2);
            expect(img.tr[1]).toBeCloseTo(expT, 2);
            expect(img.bl[0]).toBeCloseTo(expL, 2);
            expect(img.bl[1]).toBeCloseTo(expB, 2);
            expect(img.br[0]).toBeCloseTo(expR, 2);
            expect(img.br[1]).toBeCloseTo(expB, 2);
        }
    }, 20_000);

    it('renders translucent highlights & bordered boxes accurately across rotations and CropBox > MediaBox', async () => {
        const rotations = [0, 90, 180, 270];
        const doc = await PDFDocument.create({ updateMetadata: false });
        for (const angle of rotations) {
            const page = doc.addPage([300, 400]);
            page.setMediaBox(20, 30, 300, 400);
            page.setCropBox(0, 0, 500, 600);
            page.setRotation(degrees(angle));
        }
        const srcBytes = await doc.save({ useObjectStreams: false });

        const xNorm = 0.1;
        const yNorm = 0.2;
        const wNorm = 0.4;
        const hNorm = 0.3;

        const outBytes = await applyVisualOverlaysToPdf(
            srcBytes,
            rotations.map((_, pageIndex) => ({
                kind: 'rect' as const,
                pageIndex,
                xNorm,
                yNorm,
                wNorm,
                hNorm,
                fillColor: '#facc15',
                fillOpacity: 0.35,
                borderColor: '#b45309',
                borderWidth: 2,
                borderOpacity: 0.9,
            }))
        );

        const inspected = await inspectPdfWithPdfJs(outBytes);
        expect(inspected).toHaveLength(4);

        for (const p of inspected) {
            expect(p.rects.length).toBeGreaterThanOrEqual(1);
            const rect = p.rects[p.rects.length - 1];
            expect(rect.minX).toBeCloseTo(xNorm * p.width, 2);
            expect(rect.minY).toBeCloseTo(yNorm * p.height, 2);
            expect(rect.maxX).toBeCloseTo((xNorm + wNorm) * p.width, 2);
            expect(rect.maxY).toBeCloseTo((yNorm + hNorm) * p.height, 2);
        }
    }, 20_000);

    it('renders border-only rect (fillColor: transparent) at exact visual coordinates', async () => {
        const srcBytes = await createSamplePdf(1, [400, 600]);
        const outBytes = await applyVisualOverlaysToPdf(srcBytes, [
            {
                kind: 'rect',
                pageIndex: 0,
                xNorm: 0.2,
                yNorm: 0.25,
                wNorm: 0.35,
                hNorm: 0.2,
                fillColor: 'transparent',
                fillOpacity: 0,
                borderColor: '#dc2626',
                borderWidth: 3,
                borderOpacity: 0.65,
            },
        ]);

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages).toHaveLength(1);
        expect(pages[0].rects.length).toBeGreaterThanOrEqual(1);
        const rect = pages[0].rects[pages[0].rects.length - 1];
        expect(rect.minX).toBeCloseTo(0.2 * 400, 2);
        expect(rect.minY).toBeCloseTo(0.25 * 600, 2);
        expect(rect.maxX).toBeCloseTo(0.55 * 400, 2);
        expect(rect.maxY).toBeCloseTo(0.45 * 600, 2);
    }, 20_000);

    it('clamps NaN, Infinity, and out-of-bounds coordinates safely without emitting NaN', async () => {
        const srcBytes = await createSamplePdf(1);
        const doc = await PDFDocument.load(srcBytes);
        const placement = mapNormalizedRectToPdf(
            doc.getPage(0),
            Number.NaN,
            Number.POSITIVE_INFINITY,
            -5,
            999
        );
        expect(Number.isFinite(placement.x)).toBe(true);
        expect(Number.isFinite(placement.y)).toBe(true);
        expect(Number.isFinite(placement.width)).toBe(true);
        expect(Number.isFinite(placement.height)).toBe(true);

        const outBytes = await applyVisualOverlaysToPdf(srcBytes, [
            {
                kind: 'image',
                pageIndex: 0,
                xNorm: Number.NaN,
                yNorm: Number.POSITIVE_INFINITY,
                wNorm: -2,
                hNorm: 50,
                opacity: Number.NaN,
                bytes: TINY_PNG,
            },
            {
                kind: 'rect',
                pageIndex: 0,
                xNorm: 99,
                yNorm: -10,
                wNorm: Number.NaN,
                hNorm: Number.NEGATIVE_INFINITY,
                fillColor: 'invalid',
                fillOpacity: 5,
                borderColor: '#123456',
                borderWidth: Number.NaN,
            },
        ]);

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages).toHaveLength(1);
        expect(pages[0].images).toHaveLength(1);
    }, 20_000);

    it('throws clear Arabic errors for empty PDF, corrupt PDF, and invalid image bytes', async () => {
        await expect(applyVisualOverlaysToPdf(new Uint8Array(0), [])).rejects.toThrow(
            'ملف PDF فارغ أو غير صالح'
        );

        await expect(
            applyVisualOverlaysToPdf(new Uint8Array([1, 2, 3, 4, 5]), [])
        ).rejects.toThrow('تعذر قراءة ملف PDF');

        const srcBytes = await createSamplePdf(1);
        await expect(
            applyVisualOverlaysToPdf(srcBytes, [
                {
                    kind: 'image',
                    pageIndex: 0,
                    xNorm: 0.1,
                    yNorm: 0.1,
                    wNorm: 0.2,
                    hNorm: 0.1,
                    bytes: new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x00, 0x00]),
                },
            ])
        ).rejects.toThrow('صيغة الصورة غير مدعومة');
    });

    it('BUG-B1: getPdfVisiblePageSizes reports CropBox visible dimensions and preserves 1:1 stamp aspect ratio on cropped PDFs', async () => {
        const doc = await PDFDocument.create({ updateMetadata: false });
        // Cropped A4 page: MediaBox 595.28 x 841.89, CropBox 300.28 x 600.89 (aspect 0.5 vs 0.707)
        const p1 = doc.addPage([595.28, 841.89]);
        p1.setCropBox(147, 121, 300.28, 600.89);
        // Second page cropped AND rotated 90 degrees
        const p2 = doc.addPage([595.28, 841.89]);
        p2.setCropBox(100, 120, 300, 500);
        p2.setRotation(degrees(90));
        const croppedBytes = await doc.save({ useObjectStreams: false });

        const visibleSizes = await getPdfVisiblePageSizes(croppedBytes);
        expect(visibleSizes).toHaveLength(2);
        expect(visibleSizes[0].visW).toBeCloseTo(300.28, 2);
        expect(visibleSizes[0].visH).toBeCloseTo(600.89, 2);
        expect(visibleSizes[1].visW).toBeCloseTo(500, 2);
        expect(visibleSizes[1].visH).toBeCloseTo(300, 2);
        expect(visibleSizes[1].rotation).toBe(90);

        // Compute normalized rect for a 100x100 (1:1) square stamp using visible CropBox dimensions
        const targetWNorm = 0.22;
        const hNorm = targetWNorm * (100 / 100) * (visibleSizes[0].visW / visibleSizes[0].visH);
        const squareStamp = createSolidPng(100, 100);

        const outBytes = await applyVisualOverlaysToPdf(croppedBytes, [
            {
                kind: 'image',
                pageIndex: 0,
                xNorm: 0.25,
                yNorm: 0.3,
                wNorm: targetWNorm,
                hNorm,
                bytes: squareStamp,
            },
        ]);

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages[0].images).toHaveLength(1);
        const box = imageBBox(pages[0].images[0]);
        const drawnWidth = box.maxX - box.minX;
        const drawnHeight = box.maxY - box.minY;
        expect(drawnWidth).toBeCloseTo(targetWNorm * 300.28, 1);
        expect(Math.abs(drawnWidth - drawnHeight)).toBeLessThan(0.5);
    }, 20_000);
});

describe('applyHeaderFooterToPdf', () => {
    it('renders Arabic-Indic and Western labels via renderLabelPng and caches static headers', async () => {
        const srcBytes = await createSamplePdf(4);
        const renderedTexts: string[] = [];

        const renderLabelPng = vi.fn(async (text: string) => {
            renderedTexts.push(text);
            return { pngBytes: TINY_PNG, widthPt: 80, heightPt: 14 };
        });

        const outBytes = await applyHeaderFooterToPdf(srcBytes, {
            headerRight: 'وثيقة رسمية',
            headerLeft: '{date}',
            footerCenter: 'صفحة {n} من {total}',
            numeralStyle: 'arabic',
            dateText: '1448-07-20',
            fontSize: 11,
            color: '#1e293b',
            renderLabelPng,
        });

        expect(outBytes.byteLength).toBeGreaterThan(srcBytes.byteLength);
        // Static headerRight + static {date} cached once each (2 calls) + 4 dynamic footer calls = 6 total
        expect(renderLabelPng).toHaveBeenCalledTimes(6);
        expect(renderedTexts).toContain('وثيقة رسمية');
        expect(renderedTexts).toContain('١٤٤٨-٠٧-٢٠');
        expect(renderedTexts).toContain('صفحة ١ من ٤');
        expect(renderedTexts).toContain('صفحة ٤ من ٤');

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages).toHaveLength(4);
        for (const p of pages) {
            expect(p.images).toHaveLength(3);
        }
    }, 20_000);

    it('supports Western digits, logo embedding (PNG & JPEG), same-slot offset, skipFirstPage, and Arabic pageRange', async () => {
        const srcBytes = await createSamplePdf(4);
        const labels: string[] = [];

        const outBytes = await applyHeaderFooterToPdf(srcBytes, {
            headerRight: 'Official Report',
            footerCenter: 'Page {n} / {total}',
            numeralStyle: 'western',
            startNumber: 5,
            skipFirstPage: true,
            pageRange: '١-٣',
            logo: {
                bytes: TINY_JPG,
                placement: 'header-right',
                heightPt: 22,
                opacity: 0.9,
            },
            renderLabelPng: async (text) => {
                labels.push(text);
                return { pngBytes: TINY_PNG, widthPt: 70, heightPt: 12 };
            },
        });

        // pageRange "1-3" -> indices [0, 1, 2]; skipFirstPage removes 0 -> applied to indices 1 and 2
        expect(labels).toContain('Official Report');
        expect(labels).toContain('Page 6 / 4');
        expect(labels).toContain('Page 7 / 4');
        expect(labels).not.toContain('Page 5 / 4');

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages[0].images).toHaveLength(0); // Skipped cover page
        expect(pages[1].images).toHaveLength(3); // logo + headerRight + footerCenter
        expect(pages[2].images).toHaveLength(3);
        expect(pages[3].images).toHaveLength(0); // Outside range 1-3

        // Verify same-slot logo and headerRight text do not overlap horizontally
        const [logoDraw, textDraw] = pages[1].images;
        expect(textDraw.tr[0]).toBeLessThan(logoDraw.tl[0]);
    }, 20_000);

    it('places headers at visual top and footers at visual bottom across rotated (90/180/270) and cropped pages', async () => {
        const rotations = [0, 90, 180, 270];
        const doc = await PDFDocument.create({ updateMetadata: false });
        for (const angle of rotations) {
            const page = doc.addPage([600, 800]);
            page.setCropBox(30, 40, 420, 560);
            page.setRotation(degrees(angle));
        }
        const srcBytes = await doc.save({ useObjectStreams: false });

        const outBytes = await applyHeaderFooterToPdf(srcBytes, {
            headerCenter: 'HEADER',
            footerCenter: 'FOOTER',
            marginX: 24,
            marginY: 20,
            renderLabelPng: async () => ({ pngBytes: TINY_PNG, widthPt: 80, heightPt: 14 }),
        });

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages).toHaveLength(4);
        for (const p of pages) {
            expect(p.images).toHaveLength(2);
            const [headerImg, footerImg] = p.images;
            // Header near visual top
            expect(headerImg.tl[1]).toBeCloseTo(20, 1);
            expect(headerImg.bl[1]).toBeCloseTo(34, 1);
            // Footer near visual bottom
            expect(footerImg.bl[1]).toBeCloseTo(p.height - 20, 1);
            expect(footerImg.tl[1]).toBeCloseTo(p.height - 34, 1);
        }
    }, 20_000);

    it('falls back cleanly to WinAnsi Helvetica without renderLabelPng and rejects invalid pageRange / bad logo', async () => {
        const srcBytes = await createSamplePdf(2);

        const outBytes = await applyHeaderFooterToPdf(srcBytes, {
            headerLeft: 'Doc Title - وثيقة',
            footerCenter: 'Page {n} of {total}',
            numeralStyle: 'western',
            fontSize: Number.NaN,
            marginX: Number.POSITIVE_INFINITY,
            marginY: -10,
            opacity: Number.NaN,
        });

        const pages = await inspectPdfWithPdfJs(outBytes);
        expect(pages[0].text).toContain('Page 1 of 2');
        expect(pages[1].text).toContain('Page 2 of 2');
        expect(pages[0].text).toContain('Doc Title');

        await expect(
            applyHeaderFooterToPdf(srcBytes, {
                footerCenter: '{n}',
                pageRange: '99-100',
            })
        ).rejects.toThrow('لم يتم العثور على صفحات صالحة ضمن النطاق المحدد');

        await expect(
            applyHeaderFooterToPdf(srcBytes, {
                logo: {
                    bytes: new Uint8Array([1, 2, 3, 4]),
                    placement: 'header-right',
                },
            })
        ).rejects.toThrow('صيغة صورة الشعار غير مدعومة');
    }, 20_000);

    it('prevents horizontal overlap between logo in header-right + long headerCenter and wide 4:1 logo + all 3 slots on A4', async () => {
        const a4Bytes = await createSamplePdf(1, [595, 842]);
        const wideBannerPng = createSolidPng(200, 50);

        // Case A: Logo in header-right + long headerCenter only
        const outA = await applyHeaderFooterToPdf(a4Bytes, {
            marginX: 36,
            marginY: 24,
            logo: { bytes: wideBannerPng, placement: 'header-right', heightPt: 36 },
            headerCenter: 'Very Long Centered Header Document Title Here',
            renderLabelPng: async (_t, ctx) => ({
                pngBytes: TINY_PNG,
                widthPt: ctx.maxWidthPt,
                heightPt: 14,
            }),
        });
        const pagesA = await inspectPdfWithPdfJs(outA);
        expect(pagesA[0].images).toHaveLength(2);
        const logoBoxA = imageBBox(pagesA[0].images[0]);
        const centerBoxA = imageBBox(pagesA[0].images[1]);
        expect(boxesOverlap(logoBoxA, centerBoxA)).toBe(false);
        expect(centerBoxA.maxX).toBeLessThan(logoBoxA.minX);

        // Case B: Wide 4:1 logo in header-right + all 3 header text slots
        const outB = await applyHeaderFooterToPdf(a4Bytes, {
            marginX: 36,
            marginY: 24,
            logo: { bytes: wideBannerPng, placement: 'header-right', heightPt: 40 },
            headerLeft: 'Left Long Title',
            headerCenter: 'Center Long Title',
            headerRight: 'Right Text',
            renderLabelPng: async (_t, ctx) => ({
                pngBytes: TINY_PNG,
                widthPt: ctx.maxWidthPt,
                heightPt: 14,
            }),
        });
        const pagesB = await inspectPdfWithPdfJs(outB);
        expect(pagesB[0].images).toHaveLength(4);
        const boxesB = pagesB[0].images.map(imageBBox);
        for (let i = 0; i < boxesB.length; i++) {
            for (let j = i + 1; j < boxesB.length; j++) {
                expect(boxesOverlap(boxesB[i], boxesB[j])).toBe(false);
            }
        }

        // Case C: headerLeft + headerCenter without headerRight must remain disjoint
        const outC = await applyHeaderFooterToPdf(a4Bytes, {
            marginX: 36,
            marginY: 24,
            headerLeft: 'Left Long Header Label',
            headerCenter: 'Center Long Header Label',
            renderLabelPng: async (_t, ctx) => ({
                pngBytes: TINY_PNG,
                widthPt: ctx.maxWidthPt,
                heightPt: 14,
            }),
        });
        const pagesC = await inspectPdfWithPdfJs(outC);
        expect(pagesC[0].images).toHaveLength(2);
        expect(boxesOverlap(imageBBox(pagesC[0].images[0]), imageBBox(pagesC[0].images[1]))).toBe(
            false
        );
    }, 20_000);

    it('keeps coordinates in-bounds without vertical overlap on tiny 40x40 and 72x72 pages with huge margins', async () => {
        // 40x40 page with extreme margins + 100x25 logo + headerRight text -> zero negative X
        const tiny40 = await createSamplePdf(1, [40, 40]);
        const logo100x25 = createSolidPng(100, 25);
        const out40 = await applyHeaderFooterToPdf(tiny40, {
            marginX: 150,
            marginY: 150,
            logo: { bytes: logo100x25, placement: 'header-right', heightPt: 40 },
            headerRight: 'R',
            renderLabelPng: async (_t, ctx) => ({
                pngBytes: TINY_PNG,
                widthPt: ctx.maxWidthPt,
                heightPt: 10,
            }),
        });
        const pages40 = await inspectPdfWithPdfJs(out40);
        expect(pages40[0].images).toHaveLength(2);
        for (const img of pages40[0].images) {
            const box = imageBBox(img);
            expect(box.minX).toBeGreaterThanOrEqual(0);
            expect(box.maxX).toBeLessThanOrEqual(40.1);
            expect(box.minY).toBeGreaterThanOrEqual(0);
            expect(box.maxY).toBeLessThanOrEqual(40.1);
        }
        expect(boxesOverlap(imageBBox(pages40[0].images[0]), imageBBox(pages40[0].images[1]))).toBe(
            false
        );

        // 72x72 page with 40x40 square logo in footer-center + footerCenter text -> zero vertical overlap
        const tiny72 = await createSamplePdf(1, [72, 72]);
        const square40 = createSolidPng(40, 40);
        const out72 = await applyHeaderFooterToPdf(tiny72, {
            marginX: 12,
            marginY: 24,
            logo: { bytes: square40, placement: 'footer-center', heightPt: 24 },
            footerCenter: 'Footer Text',
            renderLabelPng: async () => ({
                pngBytes: TINY_PNG,
                widthPt: 40,
                heightPt: 14,
            }),
        });
        const pages72 = await inspectPdfWithPdfJs(out72);
        expect(pages72[0].images).toHaveLength(2);
        const logoBox72 = imageBBox(pages72[0].images[0]);
        const textBox72 = imageBBox(pages72[0].images[1]);
        expect(boxesOverlap(logoBox72, textBox72)).toBe(false);
        expect(textBox72.maxY).toBeLessThan(logoBox72.minY);
        expect(textBox72.minY).toBeGreaterThanOrEqual(23.9);
    }, 20_000);

    it('truncates long WinAnsi fallback text on narrow 200x800 pages without left bleed and sanitizes invalid color before renderLabelPng', async () => {
        const narrowBytes = await createSamplePdf(1, [200, 800]);
        const outNarrow = await applyHeaderFooterToPdf(narrowBytes, {
            marginX: 20,
            marginY: 20,
            headerRight:
                'This is a very long ASCII header text that will exceed 200pt even at 4pt font size when repeated multiple times across a narrow page width!!',
            numeralStyle: 'western',
        });
        const pagesNarrow = await inspectPdfWithPdfJs(outNarrow);
        const headerItem = pagesNarrow[0].textItems.find((t) => t.str.includes('This is'));
        expect(headerItem).toBeDefined();
        expect(headerItem!.x).toBeGreaterThanOrEqual(19.9);
        expect(headerItem!.str.endsWith('...')).toBe(true);

        // Sanitize invalid color hex before forwarding to renderLabelPng, and handle invalid Date safely
        const receivedColors: string[] = [];
        for (const badColor of ['not-a-color', '#zzzzzz', '#12']) {
            await applyHeaderFooterToPdf(narrowBytes, {
                headerLeft: '{date}',
                color: badColor,
                now: new Date(Number.NaN),
                renderLabelPng: async (_t, ctx) => {
                    receivedColors.push(ctx.color);
                    return { pngBytes: TINY_PNG, widthPt: 50, heightPt: 12 };
                },
            });
        }
        expect(receivedColors).toEqual(['#1e293b', '#1e293b', '#1e293b']);
    }, 20_000);
});
