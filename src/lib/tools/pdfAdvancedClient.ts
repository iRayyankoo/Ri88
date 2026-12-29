"use client";

import { loadPdfJsDocument, renderPdfPageToCanvas } from './pdfClient';
import { computeRgbaPixelDiff, extractRawJpegImagesFromPdf } from './pdfAdvanced';

export interface ExtractedClientImage {
    id: string;
    pageNumber: number | null;
    width: number;
    height: number;
    mime: 'image/png' | 'image/jpeg';
    bytes: Uint8Array;
    filename: string;
}

export interface VisualPageDiffResult {
    width: number;
    height: number;
    changedPixels: number;
    totalPixels: number;
    diffPercent: number;
    pageCountA: number;
    pageCountB: number;
    missingInA: boolean;
    missingInB: boolean;
    imageADataUrl: string;
    imageBDataUrl: string;
    diffDataUrl: string;
}

interface PdfJsObjectStore {
    has: (id: string) => boolean;
    get: (id: string, cb?: (val: unknown) => void) => unknown;
}

interface PdfJsImageLike {
    width?: number;
    height?: number;
    kind?: number;
    bitmap?: ImageBitmap;
    data?: Uint8ClampedArray | Uint8Array;
}

function resolvePdfJsObject(
    objs: PdfJsObjectStore,
    objId: string,
    timeoutMs = 3000
): Promise<unknown | null> {
    if (objs.has(objId)) {
        try {
            return Promise.resolve(objs.get(objId));
        } catch {
            return Promise.resolve(null);
        }
    }
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), timeoutMs);
        try {
            objs.get(objId, (data) => {
                clearTimeout(timer);
                resolve(data ?? null);
            });
        } catch {
            clearTimeout(timer);
            resolve(null);
        }
    });
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array | null> {
    return new Promise((resolve) => {
        canvas.toBlob(
            async (blob) => {
                if (!blob) {
                    resolve(null);
                    return;
                }
                try {
                    const buf = await blob.arrayBuffer();
                    resolve(new Uint8Array(buf));
                } catch {
                    resolve(null);
                }
            },
            'image/png'
        );
    });
}

const MATCH_THUMB_SIZE = 16;

function hashBytesFull(bytes: Uint8Array): string {
    let hash = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
        hash ^= bytes[i];
        hash = Math.imul(hash, 16777619);
    }
    return `${bytes.length}:${(hash >>> 0).toString(16)}`;
}

function areBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

function hasOrAddSeenBytes(buckets: Map<string, Uint8Array[]>, bytes: Uint8Array): boolean {
    const key = hashBytesFull(bytes);
    const list = buckets.get(key);
    if (list) {
        if (list.some((existing) => areBytesEqual(existing, bytes))) {
            return true;
        }
        list.push(bytes);
    } else {
        buckets.set(key, [bytes]);
    }
    return false;
}

function sampleSource16x16(source: CanvasImageSource): Uint8ClampedArray | null {
    const thumb = document.createElement('canvas');
    thumb.width = MATCH_THUMB_SIZE;
    thumb.height = MATCH_THUMB_SIZE;
    try {
        const ctx = thumb.getContext('2d');
        if (!ctx) return null;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, MATCH_THUMB_SIZE, MATCH_THUMB_SIZE);
        ctx.drawImage(source, 0, 0, MATCH_THUMB_SIZE, MATCH_THUMB_SIZE);
        return new Uint8ClampedArray(
            ctx.getImageData(0, 0, MATCH_THUMB_SIZE, MATCH_THUMB_SIZE).data
        );
    } catch {
        return null;
    } finally {
        thumb.width = 0;
        thumb.height = 0;
    }
}

async function sampleJpegBytes16x16(bytes: Uint8Array): Promise<Uint8ClampedArray | null> {
    if (typeof Blob === 'undefined' || typeof URL === 'undefined') return null;
    const blob = new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' });

    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(blob);
            try {
                return sampleSource16x16(bitmap);
            } finally {
                bitmap.close();
            }
        } catch {
            // Fall through to HTMLImageElement decoder
        }
    }

    const url = URL.createObjectURL(blob);
    try {
        const img = await new Promise<HTMLImageElement | null>((resolve) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => resolve(null);
            el.src = url;
        });
        return img ? sampleSource16x16(img) : null;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function thumbnailsMatchWithinTolerance(
    a: Uint8ClampedArray,
    b: Uint8ClampedArray
): boolean {
    if (a.length !== b.length || a.length === 0) return false;
    let totalDiff = 0;
    let channelCount = 0;
    for (let i = 0; i < a.length; i += 4) {
        const dr = Math.abs(a[i] - b[i]);
        const dg = Math.abs(a[i + 1] - b[i + 1]);
        const db = Math.abs(a[i + 2] - b[i + 2]);
        if (dr > 45 || dg > 45 || db > 45) return false;
        totalDiff += dr + dg + db;
        channelCount += 3;
    }
    return channelCount > 0 && totalDiff / channelCount < 12;
}

async function decodePdfJsImageToPng(
    raw: unknown
): Promise<{ width: number; height: number; bytes: Uint8Array; thumbRgba: Uint8ClampedArray | null } | null> {
    if (!raw || typeof raw !== 'object') return null;

    const img = raw as PdfJsImageLike;
    const width = Math.floor(img.width ?? 0);
    const height = Math.floor(img.height ?? 0);
    if (width < 2 || height < 2) return null;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    try {
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;

        if (img.bitmap) {
            ctx.drawImage(img.bitmap, 0, 0, width, height);
        } else if (
            (typeof HTMLImageElement !== 'undefined' && raw instanceof HTMLImageElement) ||
            (typeof HTMLCanvasElement !== 'undefined' && raw instanceof HTMLCanvasElement)
        ) {
            ctx.drawImage(raw, 0, 0, width, height);
        } else if (img.data && img.data.length > 0) {
            const src = img.data;
            const imageData = ctx.createImageData(width, height);
            const dest = imageData.data;
            const pixelCount = width * height;
            const kind = img.kind;

            if (kind === 3 || src.length === pixelCount * 4) {
                // ImageKind.RGBA_32BPP
                dest.set(src.subarray(0, pixelCount * 4));
            } else if (kind === 2 || src.length === pixelCount * 3) {
                // ImageKind.RGB_24BPP
                let s = 0;
                let d = 0;
                for (let i = 0; i < pixelCount; i++) {
                    dest[d++] = src[s++];
                    dest[d++] = src[s++];
                    dest[d++] = src[s++];
                    dest[d++] = 255;
                }
            } else if (kind === 1) {
                // ImageKind.GRAYSCALE_1BPP (1-bit packed MSB-first)
                const rowStride = Math.ceil(width / 8);
                for (let y = 0; y < height; y++) {
                    const rowOffset = y * rowStride;
                    for (let x = 0; x < width; x++) {
                        const byteVal = src[rowOffset + (x >> 3)] ?? 0;
                        const bit = (byteVal >> (7 - (x & 7))) & 1;
                        const v = bit ? 255 : 0;
                        const d = (y * width + x) * 4;
                        dest[d] = v;
                        dest[d + 1] = v;
                        dest[d + 2] = v;
                        dest[d + 3] = 255;
                    }
                }
            } else if (src.length === pixelCount) {
                // 8-bit grayscale fallback
                for (let i = 0; i < pixelCount; i++) {
                    const v = src[i];
                    const d = i * 4;
                    dest[d] = v;
                    dest[d + 1] = v;
                    dest[d + 2] = v;
                    dest[d + 3] = 255;
                }
            } else {
                return null;
            }
            ctx.putImageData(imageData, 0, 0);
        } else {
            return null;
        }

        const thumbRgba = sampleSource16x16(canvas);
        const pngBytes = await canvasToPngBytes(canvas);
        if (!pngBytes) return null;
        return { width, height, bytes: pngBytes, thumbRgba };
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}

/**
 * Extracts embedded raster images from a PDF in the browser using `pdfjs-dist` operator lists
 * (capturing PNG/Flate/JPX/inline/JPEG images with per-page attribution) and cross-merges
 * with lossless raw DCTDecode extraction from `pdf-lib`.
 */
export async function extractEmbeddedImagesClient(
    bytes: Uint8Array,
    onProgress?: (done: number, total: number) => void
): Promise<ExtractedClientImage[]> {
    const pdfjsLib = await import('pdfjs-dist');
    const { OPS } = pdfjsLib;

    // Extract raw lossless JPEGs first for fast-path deduplication / fallback
    const rawJpegs = await extractRawJpegImagesFromPdf(bytes).catch(() => []);
    const rawJpegByDim = new Map<string, (typeof rawJpegs)[number][]>();
    for (const jpg of rawJpegs) {
        const key = `${jpg.width}x${jpg.height}`;
        const list = rawJpegByDim.get(key) ?? [];
        list.push(jpg);
        rawJpegByDim.set(key, list);
    }

    const pdfDoc = await loadPdfJsDocument(bytes);
    const extracted: ExtractedClientImage[] = [];
    const seenBytesBuckets = new Map<string, Uint8Array[]>();
    const consumedRawIds = new Set<string>();
    const rawThumbCache = new Map<string, Uint8ClampedArray | null>();

    const getRawThumb = async (raw: (typeof rawJpegs)[number]): Promise<Uint8ClampedArray | null> => {
        if (rawThumbCache.has(raw.id)) {
            return rawThumbCache.get(raw.id) ?? null;
        }
        const thumb = await sampleJpegBytes16x16(raw.bytes);
        rawThumbCache.set(raw.id, thumb);
        return thumb;
    };

    try {
        const totalPages = pdfDoc.numPages;

        for (let pageNumber = 1; pageNumber <= totalPages; pageNumber++) {
            const page = await pdfDoc.getPage(pageNumber);
            const seenPageObjIds = new Set<string>();

            try {
                const opList = await page.getOperatorList();
                const fnArray = opList.fnArray;
                const argsArray = opList.argsArray;

                for (let i = 0; i < fnArray.length; i++) {
                    const fn = fnArray[i];
                    let imgObj: unknown | null = null;

                    if (
                        fn === OPS.paintImageXObject ||
                        fn === OPS.paintImageXObjectRepeat
                    ) {
                        const objId = argsArray[i]?.[0];
                        if (typeof objId !== 'string' || seenPageObjIds.has(objId)) continue;
                        seenPageObjIds.add(objId);

                        const store = (
                            objId.startsWith('g_') ? page.commonObjs : page.objs
                        ) as unknown as PdfJsObjectStore;
                        imgObj = await resolvePdfJsObject(store, objId);
                    } else if (fn === OPS.paintInlineImageXObject) {
                        imgObj = argsArray[i]?.[0] ?? null;
                    } else {
                        continue;
                    }

                    if (!imgObj) continue;

                    const decoded = await decodePdfJsImageToPng(imgObj);
                    if (!decoded) continue;

                    if (hasOrAddSeenBytes(seenBytesBuckets, decoded.bytes)) continue;

                    // Only substitute a lossless raw JPEG if dimensions AND 16x16 RGB downsample match within strict pixel tolerance
                    const dimKey = `${decoded.width}x${decoded.height}`;
                    const candidates = rawJpegByDim.get(dimKey);
                    let matchingRaw: (typeof rawJpegs)[number] | undefined;

                    if (candidates && decoded.thumbRgba) {
                        for (const candidate of candidates) {
                            if (consumedRawIds.has(candidate.id)) continue;
                            const candidateThumb = await getRawThumb(candidate);
                            if (
                                candidateThumb &&
                                thumbnailsMatchWithinTolerance(decoded.thumbRgba, candidateThumb)
                            ) {
                                matchingRaw = candidate;
                                break;
                            }
                        }
                    }

                    const idx = extracted.length + 1;
                    if (matchingRaw) {
                        consumedRawIds.add(matchingRaw.id);
                        hasOrAddSeenBytes(seenBytesBuckets, matchingRaw.bytes);
                        extracted.push({
                            id: `img-${idx}`,
                            pageNumber,
                            width: decoded.width,
                            height: decoded.height,
                            mime: 'image/jpeg',
                            bytes: matchingRaw.bytes,
                            filename: `page_${pageNumber}_img_${idx}.jpg`,
                        });
                    } else {
                        extracted.push({
                            id: `img-${idx}`,
                            pageNumber,
                            width: decoded.width,
                            height: decoded.height,
                            mime: 'image/png',
                            bytes: decoded.bytes,
                            filename: `page_${pageNumber}_img_${idx}.png`,
                        });
                    }
                }
            } finally {
                page.cleanup();
            }

            onProgress?.(pageNumber, totalPages);
        }
    } finally {
        await pdfDoc.destroy();
    }

    // Fallback: only append raw DCTDecode JPEGs when pdfjs operator list captured zero images
    if (extracted.length === 0) {
        for (const raw of rawJpegs) {
            if (consumedRawIds.has(raw.id)) continue;
            if (hasOrAddSeenBytes(seenBytesBuckets, raw.bytes)) continue;

            const idx = extracted.length + 1;
            extracted.push({
                id: `img-${idx}`,
                pageNumber: null,
                width: raw.width,
                height: raw.height,
                mime: 'image/jpeg',
                bytes: raw.bytes,
                filename: `embedded_img_${idx}.jpg`,
            });
        }
    }

    return extracted;
}

function createPaddedWhiteCanvas(
    source: HTMLCanvasElement | null,
    targetWidth: number,
    targetHeight: number
): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = Math.max(1, targetWidth);
    out.height = Math.max(1, targetHeight);
    const ctx = out.getContext('2d');
    if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, out.width, out.height);
        if (source) {
            ctx.drawImage(source, 0, 0);
        }
    }
    return out;
}

/**
 * Renders page `pageNumber` of two PDF documents at identical scale, pads mismatched page sizes
 * onto uniform white canvases, runs pixel-by-pixel RGBA diffing, and returns data URLs for
 * Document A, Document B, and the highlighted Diff overlay.
 */
export async function comparePdfPagesVisual(
    bytesA: Uint8Array,
    bytesB: Uint8Array,
    pageNumber: number,
    opts?: { scale?: number; threshold?: number }
): Promise<VisualPageDiffResult> {
    const scale = opts?.scale ?? 1.5;
    const threshold = opts?.threshold ?? 18;

    const [resA, resB] = await Promise.allSettled([
        loadPdfJsDocument(bytesA),
        loadPdfJsDocument(bytesB),
    ]);

    if (resA.status === 'rejected' || resB.status === 'rejected') {
        if (resA.status === 'fulfilled') {
            await resA.value.destroy().catch(() => {});
        }
        if (resB.status === 'fulfilled') {
            await resB.value.destroy().catch(() => {});
        }
        throw resA.status === 'rejected' ? resA.reason : (resB as PromiseRejectedResult).reason;
    }

    const docA = resA.value;
    const docB = resB.value;

    let rawCanvasA: HTMLCanvasElement | null = null;
    let rawCanvasB: HTMLCanvasElement | null = null;
    let normCanvasA: HTMLCanvasElement | null = null;
    let normCanvasB: HTMLCanvasElement | null = null;
    let diffCanvas: HTMLCanvasElement | null = null;

    try {
        const pageCountA = docA.numPages;
        const pageCountB = docB.numPages;
        const safePage = Math.max(1, Math.floor(pageNumber));

        if (safePage <= pageCountA) {
            rawCanvasA = await renderPdfPageToCanvas(docA, safePage, { scale });
        }
        if (safePage <= pageCountB) {
            rawCanvasB = await renderPdfPageToCanvas(docB, safePage, { scale });
        }

        const width = Math.max(rawCanvasA?.width ?? 0, rawCanvasB?.width ?? 0) || 595;
        const height = Math.max(rawCanvasA?.height ?? 0, rawCanvasB?.height ?? 0) || 842;

        normCanvasA = createPaddedWhiteCanvas(rawCanvasA, width, height);
        normCanvasB = createPaddedWhiteCanvas(rawCanvasB, width, height);

        const ctxA = normCanvasA.getContext('2d');
        const ctxB = normCanvasB.getContext('2d');
        if (!ctxA || !ctxB) {
            throw new Error('تعذر تهيئة سياق المقارنة البصرية');
        }

        const dataA = ctxA.getImageData(0, 0, width, height).data;
        const dataB = ctxB.getImageData(0, 0, width, height).data;
        const diff = computeRgbaPixelDiff(dataA, dataB, width, height, threshold);

        diffCanvas = document.createElement('canvas');
        diffCanvas.width = width;
        diffCanvas.height = height;
        const diffCtx = diffCanvas.getContext('2d');
        if (!diffCtx) {
            throw new Error('تعذر توليد صورة الفروقات البصرية');
        }
        const diffImageData = diffCtx.createImageData(width, height);
        diffImageData.data.set(diff.diffBuffer);
        diffCtx.putImageData(diffImageData, 0, 0);

        const missingInA = safePage > pageCountA;
        const missingInB = safePage > pageCountB;

        return {
            width,
            height,
            changedPixels: diff.changedPixels,
            totalPixels: diff.totalPixels,
            diffPercent: diff.diffPercent,
            pageCountA,
            pageCountB,
            missingInA,
            missingInB,
            imageADataUrl: normCanvasA.toDataURL('image/png'),
            imageBDataUrl: normCanvasB.toDataURL('image/png'),
            diffDataUrl: diffCanvas.toDataURL('image/png'),
        };
    } finally {
        for (const c of [rawCanvasA, rawCanvasB, normCanvasA, normCanvasB, diffCanvas]) {
            if (c) {
                c.width = 0;
                c.height = 0;
            }
        }
        await Promise.allSettled([docA.destroy(), docB.destroy()]);
    }
}
