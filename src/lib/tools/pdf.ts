import { PDFDocument, PageSizes, StandardFonts, degrees, rgb, type PDFPage } from 'pdf-lib';

export interface PdfPageDimension {
    pageIndex: number;
    width: number;
    height: number;
    rotation: number;
}

export interface PdfInfo {
    pageCount: number;
    pages: PdfPageDimension[];
}

export interface PdfCompressResult {
    bytes: Uint8Array;
    originalSize: number;
    compressedSize: number;
    savedBytes: number;
    savedPercent: number;
}

export interface EmbedImageInput {
    bytes: Uint8Array;
    mime: 'image/png' | 'image/jpeg';
}

/**
 * Inspects raw header magic bytes to identify genuine PNG (89 50 4E 47) or JPEG (FF D8 FF) images,
 * returning null for WebP/GIF/BMP/SVG or unrecognized bytes so callers can re-encode via Canvas.
 */
export function detectImageMagicMime(bytes: Uint8Array): 'image/png' | 'image/jpeg' | null {
    if (
        bytes.length >= 4 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47
    ) {
        return 'image/png';
    }
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
        return 'image/jpeg';
    }
    return null;
}

export interface EmbedImagesOptions {
    pageSize?: 'a4' | 'letter' | 'fit';
    margin?: number;
    orientation?: 'portrait' | 'landscape' | 'auto';
}

export interface WatermarkPngOptions {
    opacity?: number;
    angle?: number;
    scale?: number;
    tiled?: boolean;
    logicalWidth?: number;
    logicalHeight?: number;
}

export type PageNumberPosition =
    | 'bottom-center'
    | 'bottom-right'
    | 'bottom-left'
    | 'top-center'
    | 'top-right'
    | 'top-left';

export interface PageNumberOptions {
    position?: PageNumberPosition;
    startPage?: number;
    startNumber?: number;
    format?: string;
    fontSize?: number;
    margin?: number;
    color?: { r: number; g: number; b: number };
    renderLabelPng?: (
        label: string,
        fontSize: number
    ) => Promise<{ pngBytes: Uint8Array; width: number; height: number }>;
}

export interface CropMargins {
    top: number;
    right: number;
    bottom: number;
    left: number;
}

function normalizeDigitsAndDelimiters(input: string): string {
    return input
        .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
        .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0))
        .replace(/[\u2010-\u2015\u2212]/g, '-')
        .replace(/[،;؛]/g, ',');
}

/**
 * Parses a positive integer (>= 1) from user input, normalizing Arabic-Indic (٠-٩)
 * and Persian (۰-۹) digits before validation.
 */
export function parsePositiveIntInput(raw: string): number | null {
    const normalized = normalizeDigitsAndDelimiters(raw).trim();
    if (!/^\d+$/.test(normalized)) return null;
    const num = parseInt(normalized, 10);
    if (!Number.isSafeInteger(num) || num < 1) return null;
    return num;
}

/**
 * Parses a human page range string (e.g., "1-3, 5, 7-9" or Arabic "١-٣، ٥") into deduplicated sorted 0-based page indices.
 */
export function parsePageRange(
    rangeStr: string,
    totalPages: number,
    opts?: { emptyMeansAll?: boolean }
): number[] {
    if (!Number.isFinite(totalPages) || totalPages <= 0) {
        return [];
    }
    const maxPages = Math.floor(totalPages);
    const normalized = normalizeDigitsAndDelimiters(rangeStr).trim();

    if (!normalized) {
        return opts?.emptyMeansAll === false
            ? []
            : Array.from({ length: maxPages }, (_, i) => i);
    }

    const indices = new Set<number>();
    const tokens = normalized.split(',');

    for (const rawToken of tokens) {
        const token = rawToken.trim();
        if (!token) continue;

        if (/^\d+$/.test(token)) {
            const p = parseInt(token, 10);
            if (p >= 1 && p <= maxPages) {
                indices.add(p - 1);
            }
            continue;
        }

        const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
        if (rangeMatch) {
            const start = parseInt(rangeMatch[1], 10);
            const end = parseInt(rangeMatch[2], 10);
            if (start <= end) {
                const lo = Math.max(1, start);
                const hi = Math.min(maxPages, end);
                for (let p = lo; p <= hi; p++) {
                    indices.add(p - 1);
                }
            }
        }
    }

    return Array.from(indices).sort((a, b) => a - b);
}

/**
 * Inspects a PDF buffer and returns page count, dimensions, and normalized rotations.
 */
export async function getPdfInfo(bytes: Uint8Array): Promise<PdfInfo> {
    const pdf = await PDFDocument.load(bytes);
    const pages = pdf.getPages().map((page, pageIndex) => {
        const { width, height } = page.getSize();
        const rawAngle = page.getRotation().angle;
        const rotation = ((rawAngle % 360) + 360) % 360;
        return { pageIndex, width, height, rotation };
    });
    return {
        pageCount: pages.length,
        pages,
    };
}

/**
 * Merges multiple PDF buffers in order into a single optimized PDF.
 */
export async function mergePdfs(buffers: Uint8Array[]): Promise<Uint8Array> {
    if (!buffers.length) {
        throw new Error('يرجى اختيار ملف PDF واحد على الأقل للدمج');
    }

    const mergedPdf = await PDFDocument.create();
    for (const buf of buffers) {
        const src = await PDFDocument.load(buf);
        const copied = await mergedPdf.copyPages(src, src.getPageIndices());
        for (const page of copied) {
            mergedPdf.addPage(page);
        }
    }

    return mergedPdf.save({ useObjectStreams: true });
}

/**
 * Extracts selected pages (0-based array or range string) from a PDF into a new PDF.
 */
export async function splitPdfByRanges(
    bytes: Uint8Array,
    pages: number[] | string
): Promise<Uint8Array> {
    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    const indices =
        typeof pages === 'string'
            ? parsePageRange(pages, total, { emptyMeansAll: false })
            : pages.filter((i) => Number.isInteger(i) && i >= 0 && i < total);

    if (indices.length === 0) {
        throw new Error('لم يتم العثور على صفحات صالحة ضمن النطاق المحدد');
    }

    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, indices);
    for (const page of copied) {
        out.addPage(page);
    }

    return out.save({ useObjectStreams: true });
}

/**
 * Splits every page of a PDF into its own independent 1-page PDF buffer.
 */
export async function splitPdfAllPages(
    bytes: Uint8Array
): Promise<Array<{ pageNumber: number; bytes: Uint8Array }>> {
    const src = await PDFDocument.load(bytes);
    const count = src.getPageCount();
    if (count === 0) {
        throw new Error('ملف PDF لا يحتوي على صفحات');
    }

    const results: Array<{ pageNumber: number; bytes: Uint8Array }> = [];
    for (let i = 0; i < count; i++) {
        const single = await PDFDocument.create();
        const [copied] = await single.copyPages(src, [i]);
        single.addPage(copied);
        const outBytes = await single.save({ useObjectStreams: true });
        results.push({ pageNumber: i + 1, bytes: outBytes });
    }
    return results;
}

export interface PdfSplitChunk {
    chunkIndex: number;
    startPage: number;
    endPage: number;
    pageCount: number;
    bytes: Uint8Array;
}

/**
 * Splits a PDF into consecutive chunks of `pagesPerChunk` pages each
 * (the final chunk contains any remainder pages).
 */
export async function splitPdfEveryNPages(
    bytes: Uint8Array,
    pagesPerChunk: number
): Promise<PdfSplitChunk[]> {
    if (!Number.isFinite(pagesPerChunk) || !Number.isInteger(pagesPerChunk) || pagesPerChunk < 1) {
        throw new Error('عدد الصفحات لكل جزء يجب أن يكون رقماً صحيحاً أكبر من أو يساوي 1');
    }

    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    if (total === 0) {
        throw new Error('ملف PDF لا يحتوي على صفحات');
    }

    const chunks: PdfSplitChunk[] = [];
    let chunkIndex = 1;
    for (let start = 0; start < total; start += pagesPerChunk) {
        const end = Math.min(start + pagesPerChunk, total);
        const indices: number[] = [];
        for (let i = start; i < end; i++) {
            indices.push(i);
        }
        const chunkDoc = await PDFDocument.create();
        const copied = await chunkDoc.copyPages(src, indices);
        for (const page of copied) {
            chunkDoc.addPage(page);
        }
        const outBytes = await chunkDoc.save({ useObjectStreams: true });
        chunks.push({
            chunkIndex,
            startPage: start + 1,
            endPage: end,
            pageCount: indices.length,
            bytes: outBytes,
        });
        chunkIndex++;
    }

    return chunks;
}

/**
 * Applies per-page relative rotation deltas (multiples of 90 degrees) to a PDF.
 */
export async function rotatePdfPages(
    bytes: Uint8Array,
    rotations: Record<number, number>
): Promise<Uint8Array> {
    const pdf = await PDFDocument.load(bytes);
    const pages = pdf.getPages();

    for (const [idxStr, delta] of Object.entries(rotations)) {
        const idx = Number(idxStr);
        if (!Number.isInteger(idx) || idx < 0 || idx >= pages.length || !Number.isFinite(delta)) {
            continue;
        }
        const normDelta = Math.round(delta / 90) * 90;
        const current = pages[idx].getRotation().angle;
        const next = (((current + normDelta) % 360) + 360) % 360;
        pages[idx].setRotation(degrees(next));
    }

    return pdf.save({ useObjectStreams: true });
}

/**
 * Reorders and/or deletes PDF pages according to an explicit array of 0-based page indices.
 */
export async function reorderAndDeletePdfPages(
    bytes: Uint8Array,
    pageOrder: number[]
): Promise<Uint8Array> {
    if (!pageOrder.length) {
        throw new Error('يجب الإبقاء على صفحة واحدة على الأقل');
    }

    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();

    for (const idx of pageOrder) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= total) {
            throw new Error(`رقم الصفحة (${idx + 1}) خارج حدود المستند (${total} صفحة)`);
        }
    }

    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pageOrder);
    for (const page of copied) {
        out.addPage(page);
    }

    return out.save({ useObjectStreams: true });
}

/**
 * Performs lossless structural PDF compression:
 * copies pages into a clean document (purging orphan objects & revision history),
 * optionally strips metadata, and saves with compressed object streams (useObjectStreams: true).
 */
export async function compressPdfLossless(
    bytes: Uint8Array,
    opts?: { stripMetadata?: boolean }
): Promise<PdfCompressResult> {
    const src = await PDFDocument.load(bytes, { updateMetadata: false });
    const out = await PDFDocument.create({ updateMetadata: false });
    const copied = await out.copyPages(src, src.getPageIndices());
    for (const page of copied) {
        out.addPage(page);
    }

    if (opts?.stripMetadata !== false) {
        out.setTitle('');
        out.setAuthor('');
        out.setSubject('');
        out.setKeywords([]);
        out.setProducer('');
        out.setCreator('');
    } else {
        const title = src.getTitle();
        const author = src.getAuthor();
        const subject = src.getSubject();
        const keywords = src.getKeywords();
        const creator = src.getCreator();
        const producer = src.getProducer();

        if (title !== undefined) out.setTitle(title);
        if (author !== undefined) out.setAuthor(author);
        if (subject !== undefined) out.setSubject(subject);
        if (keywords !== undefined) {
            const kwList = keywords.trim() ? keywords.trim().split(/\s+/) : [];
            out.setKeywords(kwList);
        }
        if (creator !== undefined) out.setCreator(creator);
        if (producer !== undefined) out.setProducer(producer);
    }

    const compressedBytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
    const originalSize = bytes.byteLength;
    const compressedSize = compressedBytes.byteLength;
    const savedBytes = originalSize - compressedSize;
    const savedPercent =
        originalSize > 0 ? Math.round((savedBytes / originalSize) * 1000) / 10 : 0;

    return {
        bytes: compressedBytes,
        originalSize,
        compressedSize,
        savedBytes,
        savedPercent,
    };
}

/**
 * Embeds an ordered list of PNG/JPEG images into a PDF with A4, Letter, or Fit sizing.
 */
export async function embedImagesToPdf(
    images: EmbedImageInput[],
    opts?: EmbedImagesOptions
): Promise<Uint8Array> {
    if (!images.length) {
        throw new Error('يرجى اختيار صورة واحدة على الأقل');
    }

    const pageSize = opts?.pageSize ?? 'a4';
    const margin = opts?.margin ?? (pageSize === 'fit' ? 0 : 24);
    const orientation = opts?.orientation ?? 'auto';
    const pdf = await PDFDocument.create();

    for (const img of images) {
        const embedded =
            img.mime === 'image/png' ? await pdf.embedPng(img.bytes) : await pdf.embedJpg(img.bytes);

        if (pageSize === 'fit') {
            const page = pdf.addPage([embedded.width, embedded.height]);
            page.drawImage(embedded, {
                x: 0,
                y: 0,
                width: embedded.width,
                height: embedded.height,
            });
            continue;
        }

        const baseSize = pageSize === 'letter' ? PageSizes.Letter : PageSizes.A4;
        const [shortSide, longSide] = baseSize;
        const useLandscape =
            orientation === 'landscape' ||
            (orientation === 'auto' && embedded.width > embedded.height);
        const pageW = useLandscape ? longSide : shortSide;
        const pageH = useLandscape ? shortSide : longSide;

        const safeMargin = Math.max(0, Math.min(margin, Math.min(pageW, pageH) / 3));
        const availW = pageW - safeMargin * 2;
        const availH = pageH - safeMargin * 2;
        const scale = Math.min(availW / embedded.width, availH / embedded.height);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;
        const x = (pageW - drawW) / 2;
        const y = (pageH - drawH) / 2;

        const page = pdf.addPage([pageW, pageH]);
        page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    }

    return pdf.save({ useObjectStreams: true });
}

/**
 * Applies a transparent PNG watermark (supporting Arabic RTL & English rendered via Canvas)
 * to every page with exact center-rotation geometry (single centered or 3x3 tiled).
 */
export async function applyPngWatermarkToPdf(
    bytes: Uint8Array,
    pngBytes: Uint8Array,
    opts?: WatermarkPngOptions
): Promise<Uint8Array> {
    const pdf = await PDFDocument.load(bytes);
    const wm = await pdf.embedPng(pngBytes);

    const finiteOr = (val: number | undefined, fallback: number): number =>
        typeof val === 'number' && Number.isFinite(val) ? val : fallback;

    const opacity = Math.max(0.05, Math.min(1, finiteOr(opts?.opacity, 0.25)));
    const angle = finiteOr(opts?.angle, 45);
    const scaleRatio = Math.max(0.1, Math.min(0.95, finiteOr(opts?.scale, 0.55)));
    const tiled = Boolean(opts?.tiled);

    const rad = (angle * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    const drawAtCenter = (page: PDFPage, cx: number, cy: number, drawW: number, drawH: number) => {
        // Compensate for pdf-lib rotating around bottom-left (x, y)
        const dx = (drawW / 2) * cos - (drawH / 2) * sin;
        const dy = (drawW / 2) * sin + (drawH / 2) * cos;
        page.drawImage(wm, {
            x: cx - dx,
            y: cy - dy,
            width: drawW,
            height: drawH,
            opacity,
            rotate: degrees(angle),
        });
    };

    const intrinsicW =
        typeof opts?.logicalWidth === 'number' && Number.isFinite(opts.logicalWidth) && opts.logicalWidth > 0
            ? opts.logicalWidth
            : wm.width;
    const intrinsicH =
        typeof opts?.logicalHeight === 'number' && Number.isFinite(opts.logicalHeight) && opts.logicalHeight > 0
            ? opts.logicalHeight
            : wm.height;
    const aspect = intrinsicH / Math.max(1, intrinsicW);

    for (const page of pdf.getPages()) {
        const { width: pageW, height: pageH } = page.getSize();
        if (!tiled) {
            let drawW = pageW * scaleRatio;
            let drawH = drawW * aspect;
            if (drawH > pageH * 0.85) {
                drawH = pageH * 0.85;
                drawW = drawH / Math.max(0.01, aspect);
            }
            drawAtCenter(page, pageW / 2, pageH / 2, drawW, drawH);
        } else {
            const tileScale = Math.min(scaleRatio, 0.32);
            let drawW = pageW * tileScale;
            let drawH = drawW * aspect;
            if (drawH > pageH * 0.26) {
                drawH = pageH * 0.26;
                drawW = drawH / Math.max(0.01, aspect);
            }
            const cols = 3;
            const rows = 3;
            const stepX = pageW / cols;
            const stepY = pageH / rows;
            for (let c = 0; c < cols; c++) {
                for (let r = 0; r < rows; r++) {
                    drawAtCenter(page, stepX * (c + 0.5), stepY * (r + 0.5), drawW, drawH);
                }
            }
        }
    }

    return pdf.save({ useObjectStreams: true });
}

/**
 * Adds page numbers at any of 6 positions with optional custom PNG rendering for Arabic labels
 * (and safe ASCII fallback to prevent WinAnsi encoding crashes).
 */
export async function addPageNumbersToPdf(
    bytes: Uint8Array,
    opts?: PageNumberOptions
): Promise<Uint8Array> {
    const pdf = await PDFDocument.load(bytes);
    const pages = pdf.getPages();
    const total = pages.length;

    const finiteOr = (val: number | undefined, fallback: number): number =>
        typeof val === 'number' && Number.isFinite(val) ? val : fallback;

    const position = opts?.position ?? 'bottom-center';
    const startPage = Math.max(1, Math.floor(finiteOr(opts?.startPage, 1)));
    const startNumber = Math.floor(finiteOr(opts?.startNumber, 1));
    const format = opts?.format ?? '{n} / {total}';
    const fontSize = Math.max(6, Math.min(48, finiteOr(opts?.fontSize, 12)));
    const margin = Math.max(8, finiteOr(opts?.margin, 24));
    const rawColor = opts?.color;
    const color = {
        r: Math.max(0, Math.min(1, finiteOr(rawColor?.r, 0.2))),
        g: Math.max(0, Math.min(1, finiteOr(rawColor?.g, 0.2))),
        b: Math.max(0, Math.min(1, finiteOr(rawColor?.b, 0.2))),
    };

    let helveticaFont: Awaited<ReturnType<PDFDocument['embedFont']>> | null = null;
    const ensureHelvetica = async () => {
        if (!helveticaFont) {
            helveticaFont = await pdf.embedFont(StandardFonts.Helvetica);
        }
        return helveticaFont;
    };

    const displayTotal = startNumber + Math.max(0, total - startPage);

    const getVisibleBox = (page: PDFPage) => {
        const media = page.getMediaBox();
        const crop = page.getCropBox() ?? media;
        const norm = (b: { x: number; y: number; width: number; height: number }) => ({
            x1: Math.min(b.x, b.x + b.width),
            y1: Math.min(b.y, b.y + b.height),
            x2: Math.max(b.x, b.x + b.width),
            y2: Math.max(b.y, b.y + b.height),
        });
        const m = norm(media);
        const c = norm(crop);
        const ix1 = Math.max(m.x1, c.x1);
        const iy1 = Math.max(m.y1, c.y1);
        const ix2 = Math.min(m.x2, c.x2);
        const iy2 = Math.min(m.y2, c.y2);
        if (ix2 > ix1 && iy2 > iy1) {
            return { x: ix1, y: iy1, width: ix2 - ix1, height: iy2 - iy1 };
        }
        return {
            x: m.x1,
            y: m.y1,
            width: Math.max(1, m.x2 - m.x1),
            height: Math.max(1, m.y2 - m.y1),
        };
    };

    const normalizeRot = (rawAngle: number): 0 | 90 | 180 | 270 => {
        if (!Number.isFinite(rawAngle)) return 0;
        const snapped = (((Math.round(rawAngle / 90) * 90) % 360) + 360) % 360;
        return snapped === 90 || snapped === 180 || snapped === 270 ? snapped : 0;
    };

    const mapVisualToPdf = (
        box: { x: number; y: number; width: number; height: number },
        rot: 0 | 90 | 180 | 270,
        vx: number,
        vy: number,
        w: number,
        h: number
    ) => {
        switch (rot) {
            case 90:
                return { x: box.x + vy + h, y: box.y + vx, rotateDeg: 90 as const };
            case 180:
                return { x: box.x + box.width - vx, y: box.y + vy + h, rotateDeg: 180 as const };
            case 270:
                return {
                    x: box.x + box.width - vy - h,
                    y: box.y + box.height - vx,
                    rotateDeg: 270 as const,
                };
            case 0:
            default:
                return { x: box.x + vx, y: box.y + box.height - vy - h, rotateDeg: 0 as const };
        }
    };

    for (let idx = 0; idx < total; idx++) {
        const pageNum1Based = idx + 1;
        if (pageNum1Based < startPage) continue;

        const page = pages[idx];
        const box = getVisibleBox(page);
        const rot = normalizeRot(page.getRotation().angle);
        const visW = rot === 90 || rot === 270 ? box.height : box.width;
        const visH = rot === 90 || rot === 270 ? box.width : box.height;

        const displayNum = startNumber + (pageNum1Based - startPage);
        const label = format
            .replace(/\{n\}/g, String(displayNum))
            .replace(/\{total\}/g, String(displayTotal));

        const hasNonAscii = /[^\x20-\x7E]/.test(label);

        if (hasNonAscii && opts?.renderLabelPng) {
            const rendered = await opts.renderLabelPng(label, fontSize);
            const img = await pdf.embedPng(rendered.pngBytes);
            const drawW = rendered.width;
            const drawH = rendered.height;

            const vx = position.endsWith('left')
                ? margin
                : position.endsWith('right')
                  ? Math.max(margin, visW - margin - drawW)
                  : (visW - drawW) / 2;
            const vy = position.startsWith('top') ? margin : Math.max(0, visH - margin - drawH);
            const placed = mapVisualToPdf(box, rot, vx, vy, drawW, drawH);

            page.drawImage(img, {
                x: placed.x,
                y: placed.y,
                width: drawW,
                height: drawH,
                rotate: degrees(placed.rotateDeg),
            });
            continue;
        }

        const safeLabel = hasNonAscii ? `${displayNum} / ${displayTotal}` : label;
        const font = await ensureHelvetica();
        const textWidth = font.widthOfTextAtSize(safeLabel, fontSize);
        const textHeight = font.heightAtSize(fontSize);

        const vx = position.endsWith('left')
            ? margin
            : position.endsWith('right')
              ? Math.max(margin, visW - margin - textWidth)
              : (visW - textWidth) / 2;
        const vy = position.startsWith('top') ? margin : Math.max(0, visH - margin - textHeight);
        const placed = mapVisualToPdf(box, rot, vx, vy, textWidth, textHeight);

        page.drawText(safeLabel, {
            x: placed.x,
            y: placed.y,
            size: fontSize,
            font,
            color: rgb(color.r, color.g, color.b),
            rotate: degrees(placed.rotateDeg),
        });
    }

    return pdf.save({ useObjectStreams: true });
}

/**
 * Removes pages specified by a range string (supports ranges like "1, 3, 5-7" and Arabic numerals),
 * ensuring at least 1 page remains.
 */
export async function removePdfPages(bytes: Uint8Array, rangeStr: string): Promise<Uint8Array> {
    const src = await PDFDocument.load(bytes);
    const total = src.getPageCount();
    const toRemove = parsePageRange(rangeStr, total, { emptyMeansAll: false });

    if (toRemove.length === 0) {
        throw new Error('يرجى تحديد صفحة واحدة على الأقل للحذف ضمن عدد صفحات المستند');
    }

    const removeSet = new Set(toRemove);
    const keepIndices = Array.from({ length: total }, (_, i) => i).filter((i) => !removeSet.has(i));

    if (keepIndices.length === 0) {
        throw new Error('لا يمكن حذف جميع صفحات المستند؛ يجب الإبقاء على صفحة واحدة على الأقل');
    }

    return reorderAndDeletePdfPages(bytes, keepIndices);
}

/**
 * Crops PDF pages by 4 independent margins (top, right, bottom, left in pt) with strict bounds validation.
 */
export async function cropPdfPages(
    bytes: Uint8Array,
    margins: CropMargins,
    pageIndices?: number[]
): Promise<Uint8Array> {
    const { top, right, bottom, left } = margins;
    if (
        !Number.isFinite(top) ||
        !Number.isFinite(right) ||
        !Number.isFinite(bottom) ||
        !Number.isFinite(left) ||
        top < 0 ||
        right < 0 ||
        bottom < 0 ||
        left < 0
    ) {
        throw new Error('قيم الهوامش يجب أن تكون أرقاماً غير سالبة');
    }

    const pdf = await PDFDocument.load(bytes);
    const pages = pdf.getPages();
    const targets = pageIndices ?? pages.map((_, i) => i);

    for (const idx of targets) {
        if (!Number.isInteger(idx) || idx < 0 || idx >= pages.length) continue;
        const page = pages[idx];
        const box = page.getCropBox() ?? page.getMediaBox();

        if (left + right >= box.width) {
            throw new Error('مجموع الهامش الأيمن والأيسر يجب أن يكون أقل من عرض الصفحة');
        }
        if (top + bottom >= box.height) {
            throw new Error('مجموع الهامش العلوي والسفلي يجب أن يكون أقل من ارتفاع الصفحة');
        }

        page.setCropBox(
            box.x + left,
            box.y + bottom,
            box.width - left - right,
            box.height - top - bottom
        );
    }

    return pdf.save({ useObjectStreams: true });
}
