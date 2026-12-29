"use client";

import { detectImageMagicMime } from './pdf';

export const PDFJS_WORKER_SRC = '/pdfjs/pdf.worker.min.js';
export const PDFJS_CMAP_URL = '/pdfjs/cmaps/';
export const PDFJS_STANDARD_FONT_DATA_URL = '/pdfjs/standard_fonts/';

export interface PdfThumbnail {
    pageNumber: number;
    pageIndex: number;
    dataUrl: string;
    width: number;
    height: number;
    intrinsicRotation: number;
}

export interface RenderedPdfImage {
    pageNumber: number;
    blob: Blob;
    bytes: Uint8Array;
    previewUrl: string;
    width: number;
    height: number;
    extension: 'png' | 'jpg' | 'webp';
}

export interface ExtractedPdfTextResult {
    totalPages: number;
    pages: Array<{ pageNumber: number; text: string }>;
    fullText: string;
    charCount: number;
}

type PdfJsModule = typeof import('pdfjs-dist');
export type PdfJsDocumentProxy = import('pdfjs-dist').PDFDocumentProxy;

let pdfJsPromise: Promise<PdfJsModule> | null = null;

/**
 * Lazily loads pdfjs-dist in the browser only (safe during Next.js SSG) and configures
 * strictly local worker & CMap paths under /pdfjs/.
 */
async function getPdfJs(): Promise<PdfJsModule> {
    if (typeof window === 'undefined') {
        throw new Error('معالجة عرض PDF متاحة فقط داخل المتصفح');
    }

    if (typeof Promise.withResolvers === 'undefined') {
        // Polyfill for older browser engines
        (Promise as unknown as { withResolvers: () => unknown }).withResolvers = function <T>() {
            let resolve!: (value: T | PromiseLike<T>) => void;
            let reject!: (reason?: unknown) => void;
            const promise = new Promise<T>((res, rej) => {
                resolve = res;
                reject = rej;
            });
            return { promise, resolve, reject };
        };
    }

    if (!pdfJsPromise) {
        pdfJsPromise = import('pdfjs-dist').then((mod) => {
            mod.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_SRC;
            return mod;
        });
    }

    return pdfJsPromise;
}

/**
 * Loads a PDFDocumentProxy via local worker, CMaps & standard fonts, ALWAYS slicing
 * bytes so the caller's Uint8Array buffer is never detached by Web Worker transfer.
 */
export async function loadPdfJsDocument(
    bytes: Uint8Array,
    opts?: { password?: string }
): Promise<PdfJsDocumentProxy> {
    const pdfjsLib = await getPdfJs();
    const loadingTask = pdfjsLib.getDocument({
        data: bytes.slice(),
        cMapUrl: PDFJS_CMAP_URL,
        cMapPacked: true,
        standardFontDataUrl: PDFJS_STANDARD_FONT_DATA_URL,
        useSystemFonts: true,
        ...(opts?.password !== undefined ? { password: opts.password } : {}),
    });
    return loadingTask.promise;
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) resolve(blob);
                else reject(new Error('فشل تحويل الرسم إلى صورة'));
            },
            type,
            quality
        );
    });
}

/**
 * Renders a single 1-based PDF page onto a fresh canvas with white background.
 */
export async function renderPdfPageToCanvas(
    pdfDoc: PdfJsDocumentProxy,
    pageNumber: number,
    opts?: { scale?: number; extraRotation?: number }
): Promise<HTMLCanvasElement> {
    const page = await pdfDoc.getPage(pageNumber);
    try {
        const rotation = (((page.rotate + (opts?.extraRotation ?? 0)) % 360) + 360) % 360;
        const viewport = page.getViewport({ scale: opts?.scale ?? 1.5, rotation });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));

        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة سياق الرسم Canvas');

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({ canvasContext: ctx, viewport }).promise;
        return canvas;
    } finally {
        page.cleanup();
    }
}

/**
 * Renders fast thumbnails for every page of a PDF (width capped to keep memory low).
 */
export async function renderPdfThumbnails(
    bytes: Uint8Array,
    opts?: { maxWidth?: number; maxPages?: number; onProgress?: (done: number, total: number) => void }
): Promise<PdfThumbnail[]> {
    const pdfDoc = await loadPdfJsDocument(bytes);
    const maxWidth = opts?.maxWidth ?? 220;
    const thumbnails: PdfThumbnail[] = [];

    try {
        const total = pdfDoc.numPages;
        const limit =
            opts?.maxPages !== undefined && Number.isFinite(opts.maxPages)
                ? Math.min(total, Math.max(1, Math.floor(opts.maxPages)))
                : total;
        for (let pageNumber = 1; pageNumber <= limit; pageNumber++) {
            const page = await pdfDoc.getPage(pageNumber);
            try {
                const baseVp = page.getViewport({ scale: 1 });
                const scale = Math.min(0.6, maxWidth / Math.max(1, baseVp.width));
                const vp = page.getViewport({ scale });
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, Math.floor(vp.width));
                canvas.height = Math.max(1, Math.floor(vp.height));

                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    await page.render({ canvasContext: ctx, viewport: vp }).promise;
                }

                thumbnails.push({
                    pageNumber,
                    pageIndex: pageNumber - 1,
                    dataUrl: canvas.toDataURL('image/jpeg', 0.8),
                    width: Math.round(baseVp.width),
                    height: Math.round(baseVp.height),
                    intrinsicRotation: ((page.rotate % 360) + 360) % 360,
                });
            } finally {
                page.cleanup();
            }
            opts?.onProgress?.(pageNumber, limit);
        }
    } finally {
        await pdfDoc.destroy();
    }

    return thumbnails;
}

/**
 * Renders selected (or all) PDF pages into PNG, JPEG, or WebP images with preview object URLs.
 */
export async function renderPdfPagesToImages(
    bytes: Uint8Array,
    opts: {
        format: 'image/png' | 'image/jpeg' | 'image/webp';
        scale: number;
        quality: number;
        pageNumbers?: number[];
        onProgress?: (done: number, total: number) => void;
    }
): Promise<RenderedPdfImage[]> {
    const pdfDoc = await loadPdfJsDocument(bytes);
    const extMap: Record<'image/png' | 'image/jpeg' | 'image/webp', 'png' | 'jpg' | 'webp'> = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/webp': 'webp',
    };
    const extension = extMap[opts.format];
    const results: RenderedPdfImage[] = [];

    try {
        const targets =
            opts.pageNumbers && opts.pageNumbers.length > 0
                ? opts.pageNumbers.filter((n) => n >= 1 && n <= pdfDoc.numPages)
                : Array.from({ length: pdfDoc.numPages }, (_, i) => i + 1);

        for (let i = 0; i < targets.length; i++) {
            const pageNumber = targets[i];
            const canvas = await renderPdfPageToCanvas(pdfDoc, pageNumber, { scale: opts.scale });
            try {
                const blob = await canvasToBlob(
                    canvas,
                    opts.format,
                    opts.format === 'image/png' ? undefined : opts.quality
                );
                const buf = new Uint8Array(await blob.arrayBuffer());
                const previewUrl = URL.createObjectURL(blob);

                results.push({
                    pageNumber,
                    blob,
                    bytes: buf,
                    previewUrl,
                    width: canvas.width,
                    height: canvas.height,
                    extension,
                });
            } finally {
                canvas.width = 0;
                canvas.height = 0;
            }
            opts.onProgress?.(i + 1, targets.length);
        }
    } finally {
        await pdfDoc.destroy();
    }

    return results;
}

/**
 * Rasterizes every PDF page to JPEG bytes at the requested scale and quality for PDF size reduction.
 */
export async function rasterizePdfToJpegPages(
    bytes: Uint8Array,
    opts: { scale: number; quality: number; onProgress?: (done: number, total: number) => void }
): Promise<Array<{ bytes: Uint8Array; mime: 'image/jpeg' }>> {
    const pdfDoc = await loadPdfJsDocument(bytes);
    const pages: Array<{ bytes: Uint8Array; mime: 'image/jpeg' }> = [];

    try {
        const total = pdfDoc.numPages;
        for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
            const canvas = await renderPdfPageToCanvas(pdfDoc, pageNumber, { scale: opts.scale });
            try {
                const blob = await canvasToBlob(canvas, 'image/jpeg', opts.quality);
                const jpegBytes = new Uint8Array(await blob.arrayBuffer());
                pages.push({ bytes: jpegBytes, mime: 'image/jpeg' });
            } finally {
                canvas.width = 0;
                canvas.height = 0;
            }
            opts.onProgress?.(pageNumber, total);
        }
    } finally {
        await pdfDoc.destroy();
    }

    return pages;
}

/**
 * Extracts text from a PDF locally using /pdfjs/cmaps/ with full Arabic/Unicode CMap support.
 */
export async function extractPdfTextClient(
    bytes: Uint8Array,
    opts?: { pageIndices?: number[]; onProgress?: (done: number, total: number) => void }
): Promise<ExtractedPdfTextResult> {
    const pdfDoc = await loadPdfJsDocument(bytes);
    const extractedPages: Array<{ pageNumber: number; text: string }> = [];

    try {
        const totalPages = pdfDoc.numPages;
        const targets =
            opts?.pageIndices && opts.pageIndices.length > 0
                ? opts.pageIndices
                      .map((idx) => idx + 1)
                      .filter((n) => n >= 1 && n <= totalPages)
                : Array.from({ length: totalPages }, (_, i) => i + 1);

        for (let i = 0; i < targets.length; i++) {
            const pageNumber = targets[i];
            const page = await pdfDoc.getPage(pageNumber);
            try {
                const content = await page.getTextContent();
                let line = '';
                const lines: string[] = [];

                for (const item of content.items) {
                    if (!('str' in item)) continue;
                    const str = item.str;
                    const hasEOL = 'hasEOL' in item && Boolean(item.hasEOL);
                    if (str) {
                        line += line && !line.endsWith(' ') && !str.startsWith(' ') ? ` ${str}` : str;
                    }
                    if (hasEOL) {
                        lines.push(line.trimEnd());
                        line = '';
                    }
                }
                if (line.trim()) {
                    lines.push(line.trimEnd());
                }

                extractedPages.push({
                    pageNumber,
                    text: lines.join('\n').trim(),
                });
            } finally {
                page.cleanup();
            }
            opts?.onProgress?.(i + 1, targets.length);
        }

        const fullText = extractedPages
            .map((p) => `--- صفحة ${p.pageNumber} ---\n${p.text}`)
            .join('\n\n')
            .trim();
        const charCount = extractedPages.reduce((sum, p) => sum + p.text.replace(/\s+/g, '').length, 0);

        return {
            totalPages,
            pages: extractedPages,
            fullText,
            charCount,
        };
    } finally {
        await pdfDoc.destroy();
    }
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('تعذر قراءة ملف الصورة'));
        img.src = src;
    });
}

/**
 * Normalizes any browser-supported image file (PNG, JPEG, WebP, GIF, BMP, SVG) into pdf-lib-compatible PNG/JPEG bytes.
 */
export async function normalizeImageFileToPdfInput(file: File): Promise<{
    bytes: Uint8Array;
    mime: 'image/png' | 'image/jpeg';
    width: number;
    height: number;
    previewUrl: string;
}> {
    const previewUrl = URL.createObjectURL(file);
    try {
        const img = await loadImageElement(previewUrl);
        const width = img.naturalWidth || img.width || 800;
        const height = img.naturalHeight || img.height || 600;

        const rawBytes = new Uint8Array(await file.arrayBuffer());
        const detectedMime = detectImageMagicMime(rawBytes);
        if (detectedMime) {
            return {
                bytes: rawBytes,
                mime: detectedMime,
                width,
                height,
                previewUrl,
            };
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة Canvas لتحويل الصورة');
        ctx.drawImage(img, 0, 0, width, height);

        const pngBlob = await canvasToBlob(canvas, 'image/png');
        const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
        return {
            bytes: pngBytes,
            mime: 'image/png',
            width,
            height,
            previewUrl,
        };
    } catch (err) {
        URL.revokeObjectURL(previewUrl);
        throw err;
    }
}

/**
 * Renders Arabic RTL or English text onto a transparent HiDPI PNG canvas so pdf-lib can
 * embed crisp watermarks and Arabic page numbers with ZERO WinAnsi crashes.
 */
export async function renderTextOverlayPng(
    text: string,
    opts: {
        fontSize: number;
        color: string;
        fontWeight?: 'normal' | 'bold' | '700' | '800';
        fontFamily?: string;
        padding?: number;
        dpr?: number;
    }
): Promise<{ pngBytes: Uint8Array; width: number; height: number }> {
    const trimmed = text.trim();
    if (!trimmed) {
        throw new Error('النص فارغ');
    }

    if (typeof document !== 'undefined' && document.fonts?.ready) {
        try {
            await document.fonts.ready;
        } catch {
            // Ignore font readiness failures
        }
    }

    const dpr = opts.dpr ?? 2;
    const fontSize = Math.max(8, opts.fontSize);
    const padding = opts.padding ?? Math.round(fontSize * 0.45);
    const fontWeight = opts.fontWeight ?? '700';
    const fontFamily =
        opts.fontFamily ??
        '"IBM Plex Sans Arabic", "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
    const fontSpec = `${fontWeight} ${fontSize}px ${fontFamily}`;

    const lines = trimmed.split(/\r?\n/);
    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    if (!measureCtx) throw new Error('تعذر تهيئة سياق الرسم');
    measureCtx.font = fontSpec;

    let maxLineWidth = 0;
    for (const line of lines) {
        const metrics = measureCtx.measureText(line);
        maxLineWidth = Math.max(maxLineWidth, metrics.width);
    }

    const lineHeight = Math.ceil(fontSize * 1.35);
    const logicalWidth = Math.max(24, Math.ceil(maxLineWidth + padding * 2));
    const logicalHeight = Math.max(18, Math.ceil(lines.length * lineHeight + padding * 2));

    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(logicalWidth * dpr);
    canvas.height = Math.ceil(logicalHeight * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تهيئة سياق الرسم');

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, logicalWidth, logicalHeight);
    ctx.font = fontSpec;
    ctx.fillStyle = opts.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = /[\u0600-\u06FF]/.test(trimmed) ? 'rtl' : 'ltr';

    lines.forEach((line, idx) => {
        const y = padding + lineHeight * (idx + 0.5);
        ctx.fillText(line, logicalWidth / 2, y);
    });

    const blob = await canvasToBlob(canvas, 'image/png');
    const pngBytes = new Uint8Array(await blob.arrayBuffer());

    return {
        pngBytes,
        width: logicalWidth,
        height: logicalHeight,
    };
}
