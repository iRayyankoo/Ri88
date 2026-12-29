import {
    PDFDocument,
    StandardFonts,
    degrees,
    rgb,
    type PDFFont,
    type PDFImage,
    type PDFPage,
    type RGB,
} from 'pdf-lib';
import { detectImageMagicMime, parsePageRange } from './pdf';
import { toArabicIndicDigits } from './pdfArabicRender';
import { getTodayHijri } from './hijri';

export interface PdfBox {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface PdfDrawPlacement {
    x: number;
    y: number;
    width: number;
    height: number;
    rotateDeg: 0 | 90 | 180 | 270;
    visW: number;
    visH: number;
}

export interface PdfOverlayBase {
    pageIndex: number;
    xNorm: number;
    yNorm: number;
    wNorm: number;
    hNorm: number;
    opacity?: number;
    applyToAllPages?: boolean;
}

export interface PdfImageOverlayItem extends PdfOverlayBase {
    kind: 'image';
    bytes: Uint8Array;
    mime?: 'image/png' | 'image/jpeg';
}

export interface PdfRectOverlayItem extends PdfOverlayBase {
    kind: 'rect';
    fillColor?: string;
    fillOpacity?: number;
    borderColor?: string;
    borderWidth?: number;
    borderOpacity?: number;
}

export type PdfOverlayItem = PdfImageOverlayItem | PdfRectOverlayItem;

export type HeaderFooterSlot =
    | 'header-right'
    | 'header-center'
    | 'header-left'
    | 'footer-right'
    | 'footer-center'
    | 'footer-left';

export interface HeaderFooterLogoOptions {
    bytes: Uint8Array;
    placement: HeaderFooterSlot;
    heightPt?: number;
    opacity?: number;
}

export interface HeaderFooterRenderContext {
    fontSize: number;
    color: string;
    align: 'left' | 'center' | 'right';
    maxWidthPt: number;
}

export type HeaderFooterLabelRenderer = (
    text: string,
    ctx: HeaderFooterRenderContext
) => Promise<{ pngBytes: Uint8Array; widthPt: number; heightPt: number }>;

export interface HeaderFooterOptions {
    headerLeft?: string;
    headerCenter?: string;
    headerRight?: string;
    footerLeft?: string;
    footerCenter?: string;
    footerRight?: string;
    logo?: HeaderFooterLogoOptions | null;
    numeralStyle?: 'arabic' | 'western';
    dateFormat?: 'hijri' | 'gregorian' | 'iso';
    dateText?: string;
    now?: Date;
    startNumber?: number;
    fontSize?: number;
    color?: string;
    opacity?: number;
    marginX?: number;
    marginY?: number;
    skipFirstPage?: boolean;
    pageRange?: string;
    renderLabelPng?: HeaderFooterLabelRenderer;
}

function finiteOr(val: number | undefined, fallback: number): number {
    return typeof val === 'number' && Number.isFinite(val) ? val : fallback;
}

function clamp(val: number, min: number, max: number): number {
    if (!Number.isFinite(val)) return min;
    if (max < min) return min;
    return Math.min(max, Math.max(min, val));
}

function normalizeBoxBounds(box: PdfBox): { x1: number; y1: number; x2: number; y2: number } {
    const bx = finiteOr(box.x, 0);
    const by = finiteOr(box.y, 0);
    const bw = finiteOr(box.width, 0);
    const bh = finiteOr(box.height, 0);
    return {
        x1: Math.min(bx, bx + bw),
        y1: Math.min(by, by + bh),
        x2: Math.max(bx, bx + bw),
        y2: Math.max(by, by + bh),
    };
}

/**
 * Computes the effective visible PDF page box (CropBox ∩ MediaBox), handling
 * negative box dimensions and CropBox values extending outside MediaBox to
 * match pdfjs-dist `page.view` (PDF Spec §14.11.2).
 */
export function getEffectiveVisibleBox(page: PDFPage): PdfBox {
    const media = normalizeBoxBounds(page.getMediaBox());
    const crop = normalizeBoxBounds(page.getCropBox() ?? page.getMediaBox());

    const ix1 = Math.max(media.x1, crop.x1);
    const iy1 = Math.max(media.y1, crop.y1);
    const ix2 = Math.min(media.x2, crop.x2);
    const iy2 = Math.min(media.y2, crop.y2);

    if (ix2 > ix1 && iy2 > iy1) {
        return { x: ix1, y: iy1, width: ix2 - ix1, height: iy2 - iy1 };
    }
    return {
        x: media.x1,
        y: media.y1,
        width: Math.max(1, media.x2 - media.x1),
        height: Math.max(1, media.y2 - media.y1),
    };
}

/**
 * Normalizes any raw PDF page rotation angle (including negative, >=360, or NaN)
 * into canonical `{0, 90, 180, 270}` clockwise viewer degrees.
 */
export function normalizePageRotation(rawAngle: number): 0 | 90 | 180 | 270 {
    if (!Number.isFinite(rawAngle)) return 0;
    const snapped = (((Math.round(rawAngle / 90) * 90) % 360) + 360) % 360;
    if (snapped === 90 || snapped === 180 || snapped === 270) {
        return snapped;
    }
    return 0;
}

export interface PdfVisiblePageSize {
    width: number;
    height: number;
    visW: number;
    visH: number;
    rotation: 0 | 90 | 180 | 270;
}

/**
 * Inspects a PDF and returns each page's effective visible dimensions
 * (`CropBox ∩ MediaBox` with `/Rotate` applied) matching `pdfjs-dist` viewports.
 */
export async function getPdfVisiblePageSizes(
    bytes: Uint8Array
): Promise<PdfVisiblePageSize[]> {
    const pdf = await PDFDocument.load(bytes);
    return pdf.getPages().map((page) => {
        const box = getEffectiveVisibleBox(page);
        const rotation = normalizePageRotation(page.getRotation().angle);
        const visW = rotation === 90 || rotation === 270 ? box.height : box.width;
        const visH = rotation === 90 || rotation === 270 ? box.width : box.height;
        return {
            width: visW,
            height: visH,
            visW,
            visH,
            rotation,
        };
    });
}

/**
 * Converts a visual top-left rectangle `(vx, vy, w, h)` in PDF points (relative
 * to the viewer's rotated & cropped page viewport) into unrotated PDF user space
 * coordinates `(x, y, width, height, rotateDeg)` for `pdf-lib` `drawImage`,
 * `drawRectangle`, and `drawText`.
 */
export function mapVisualRectPtToPdf(
    box: PdfBox,
    rawRotation: number,
    vx: number,
    vy: number,
    w: number,
    h: number
): PdfDrawPlacement {
    const rot = normalizePageRotation(rawRotation);
    const cx = finiteOr(box.x, 0);
    const cy = finiteOr(box.y, 0);
    const cw = Math.max(1, finiteOr(box.width, 1));
    const ch = Math.max(1, finiteOr(box.height, 1));

    const visW = rot === 90 || rot === 270 ? ch : cw;
    const visH = rot === 90 || rot === 270 ? cw : ch;

    const safeW = Math.max(0, finiteOr(w, 0));
    const safeH = Math.max(0, finiteOr(h, 0));
    const safeVx = finiteOr(vx, 0);
    const safeVy = finiteOr(vy, 0);

    switch (rot) {
        case 90:
            return {
                x: cx + safeVy + safeH,
                y: cy + safeVx,
                width: safeW,
                height: safeH,
                rotateDeg: 90,
                visW,
                visH,
            };
        case 180:
            return {
                x: cx + cw - safeVx,
                y: cy + safeVy + safeH,
                width: safeW,
                height: safeH,
                rotateDeg: 180,
                visW,
                visH,
            };
        case 270:
            return {
                x: cx + cw - safeVy - safeH,
                y: cy + ch - safeVx,
                width: safeW,
                height: safeH,
                rotateDeg: 270,
                visW,
                visH,
            };
        case 0:
        default:
            return {
                x: cx + safeVx,
                y: cy + ch - safeVy - safeH,
                width: safeW,
                height: safeH,
                rotateDeg: 0,
                visW,
                visH,
            };
    }
}

/**
 * Maps normalized top-left viewer coordinates `(xNorm, yNorm, wNorm, hNorm)` in
 * `[0..1]` onto the page's effective visible box & rotation in `pdf-lib` space.
 */
export function mapNormalizedRectToPdf(
    page: PDFPage,
    xNorm: number,
    yNorm: number,
    wNorm: number,
    hNorm: number
): PdfDrawPlacement {
    const box = getEffectiveVisibleBox(page);
    const rot = normalizePageRotation(page.getRotation().angle);
    const visW = rot === 90 || rot === 270 ? box.height : box.width;
    const visH = rot === 90 || rot === 270 ? box.width : box.height;

    const safeW = clamp(finiteOr(wNorm, 0.1), 0.001, 1);
    const safeH = clamp(finiteOr(hNorm, 0.1), 0.001, 1);
    const safeX = clamp(finiteOr(xNorm, 0), 0, Math.max(0, 1 - safeW));
    const safeY = clamp(finiteOr(yNorm, 0), 0, Math.max(0, 1 - safeH));

    return mapVisualRectPtToPdf(
        box,
        rot,
        safeX * visW,
        safeY * visH,
        safeW * visW,
        safeH * visH
    );
}

/**
 * Normalizes a `#rgb` or `#rrggbb` hex string, returning `fallback` when the
 * input is missing or invalid.
 */
export function normalizeHexColor(hex: string | undefined, fallback = '#1e293b'): string {
    if (typeof hex === 'string') {
        const trimmed = hex.trim();
        if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed)) {
            return trimmed;
        }
    }
    return fallback;
}

/**
 * Parses a `#rgb` or `#rrggbb` hex string into a `pdf-lib` RGB color, returning
 * a safe fallback on malformed or empty inputs.
 */
export function parseHexColorToRgb(
    hex: string | undefined,
    fallback: { r: number; g: number; b: number } = { r: 0.06, g: 0.09, b: 0.16 }
): RGB {
    const fbR = clamp(finiteOr(fallback.r, 0.06), 0, 1);
    const fbG = clamp(finiteOr(fallback.g, 0.09), 0, 1);
    const fbB = clamp(finiteOr(fallback.b, 0.16), 0, 1);

    if (typeof hex !== 'string') {
        return rgb(fbR, fbG, fbB);
    }

    const cleaned = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
        const r = parseInt(cleaned[0] + cleaned[0], 16) / 255;
        const g = parseInt(cleaned[1] + cleaned[1], 16) / 255;
        const b = parseInt(cleaned[2] + cleaned[2], 16) / 255;
        return rgb(r, g, b);
    }
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
        const r = parseInt(cleaned.slice(0, 2), 16) / 255;
        const g = parseInt(cleaned.slice(2, 4), 16) / 255;
        const b = parseInt(cleaned.slice(4, 6), 16) / 255;
        return rgb(r, g, b);
    }
    return rgb(fbR, fbG, fbB);
}

async function loadValidatedPdf(pdfBytes: Uint8Array): Promise<PDFDocument> {
    if (!(pdfBytes instanceof Uint8Array) || pdfBytes.byteLength === 0) {
        throw new Error('ملف PDF فارغ أو غير صالح');
    }
    let pdf: PDFDocument;
    try {
        pdf = await PDFDocument.load(pdfBytes);
    } catch {
        throw new Error('تعذر قراءة ملف PDF — تأكد من سلامة الملف وأنه غير محمي بكلمة مرور');
    }
    if (pdf.getPageCount() === 0) {
        throw new Error('ملف PDF لا يحتوي على صفحات');
    }
    return pdf;
}

async function embedValidatedImage(
    pdf: PDFDocument,
    bytes: Uint8Array,
    errorMessage: string
): Promise<PDFImage> {
    if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
        throw new Error(errorMessage);
    }
    const detected = detectImageMagicMime(bytes);
    if (!detected) {
        throw new Error(errorMessage);
    }
    try {
        return detected === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    } catch {
        throw new Error(errorMessage);
    }
}

/**
 * Applies visual image overlays (transparent PNG/JPEG signatures, stamps, Arabic
 * text overlays, date/check badges) and translucent vector rectangles/boxes onto
 * exact PDF coordinates while respecting page rotation and CropBox offsets.
 */
export async function applyVisualOverlaysToPdf(
    pdfBytes: Uint8Array,
    overlays: PdfOverlayItem[]
): Promise<Uint8Array> {
    const pdf = await loadValidatedPdf(pdfBytes);
    const pages = pdf.getPages();
    const totalPages = pages.length;

    if (!Array.isArray(overlays) || overlays.length === 0) {
        return pdf.save({ useObjectStreams: true });
    }

    const imageCache = new Map<Uint8Array, PDFImage>();

    for (const item of overlays) {
        if (!item) continue;

        let targetIndices: number[];
        if (item.applyToAllPages) {
            targetIndices = Array.from({ length: totalPages }, (_, idx) => idx);
        } else {
            const rawIdx = finiteOr(item.pageIndex, -1);
            const idx = Math.floor(rawIdx);
            if (idx < 0 || idx >= totalPages) {
                continue;
            }
            targetIndices = [idx];
        }

        if (item.kind === 'image') {
            let embedded = imageCache.get(item.bytes);
            if (!embedded) {
                embedded = await embedValidatedImage(
                    pdf,
                    item.bytes,
                    'صيغة الصورة غير مدعومة — يرجى استخدام صورة PNG أو JPEG صالحة'
                );
                imageCache.set(item.bytes, embedded);
            }

            const opacity = clamp(finiteOr(item.opacity, 1), 0, 1);

            for (const pageIdx of targetIndices) {
                const page = pages[pageIdx];
                const placement = mapNormalizedRectToPdf(
                    page,
                    item.xNorm,
                    item.yNorm,
                    item.wNorm,
                    item.hNorm
                );
                page.drawImage(embedded, {
                    x: placement.x,
                    y: placement.y,
                    width: placement.width,
                    height: placement.height,
                    rotate: degrees(placement.rotateDeg),
                    opacity,
                });
            }
        } else if (item.kind === 'rect') {
            const baseOpacity = clamp(finiteOr(item.opacity, 1), 0, 1);
            const hasFill =
                typeof item.fillColor === 'string' &&
                item.fillColor.trim().length > 0 &&
                item.fillColor.trim().toLowerCase() !== 'transparent';
            const fillColor = hasFill ? parseHexColorToRgb(item.fillColor) : undefined;
            const fillOpacity = hasFill
                ? clamp(finiteOr(item.fillOpacity, baseOpacity), 0, 1)
                : undefined;

            const borderWidth = clamp(finiteOr(item.borderWidth, 0), 0, 48);
            const hasBorder =
                borderWidth > 0 &&
                typeof item.borderColor === 'string' &&
                item.borderColor.trim().length > 0 &&
                item.borderColor.trim().toLowerCase() !== 'transparent';
            const borderColor = hasBorder ? parseHexColorToRgb(item.borderColor) : undefined;
            const borderOpacity = hasBorder
                ? clamp(finiteOr(item.borderOpacity, baseOpacity), 0, 1)
                : undefined;

            if (!hasFill && !hasBorder) {
                continue;
            }

            for (const pageIdx of targetIndices) {
                const page = pages[pageIdx];
                const placement = mapNormalizedRectToPdf(
                    page,
                    item.xNorm,
                    item.yNorm,
                    item.wNorm,
                    item.hNorm
                );

                page.drawRectangle({
                    x: placement.x,
                    y: placement.y,
                    width: placement.width,
                    height: placement.height,
                    rotate: degrees(placement.rotateDeg),
                    ...(hasFill ? { color: fillColor, opacity: fillOpacity } : {}),
                    ...(hasBorder
                        ? {
                              borderColor,
                              borderWidth,
                              borderOpacity,
                          }
                        : {}),
                });
            }
        }
    }

    return pdf.save({ useObjectStreams: true });
}

/**
 * Formats the `{date}` token for Header & Footer using either an explicit
 * custom string or today's Hijri / Gregorian / ISO date via `getTodayHijri`.
 */
export function formatHeaderFooterDate(opts: {
    dateFormat?: 'hijri' | 'gregorian' | 'iso';
    dateText?: string;
    numeralStyle?: 'arabic' | 'western';
    now?: Date;
}): string {
    const numeralStyle = opts.numeralStyle ?? 'arabic';
    let raw: string;
    if (typeof opts.dateText === 'string' && opts.dateText.trim().length > 0) {
        raw = opts.dateText.trim();
    } else {
        const validNow =
            opts.now instanceof Date && Number.isFinite(opts.now.getTime())
                ? opts.now
                : new Date();
        const info = getTodayHijri(validNow);
        const fmt = opts.dateFormat ?? 'hijri';
        if (fmt === 'gregorian') {
            raw = info.gregorianFormattedAr;
        } else if (fmt === 'iso') {
            raw = info.gregorianIso;
        } else {
            raw = info.hijriFormattedAr;
        }
    }
    return numeralStyle === 'arabic' ? toArabicIndicDigits(raw) : raw;
}

/**
 * Resolves `{n}`, `{total}`, and `{date}` placeholders inside a header/footer
 * template string with Arabic-Indic or Western numerals.
 */
export function resolveHeaderFooterTemplate(
    template: string,
    params: {
        pageNumber: number;
        totalPages: number;
        dateStr: string;
        numeralStyle: 'arabic' | 'western';
    }
): string {
    const trimmed = template.trim();
    if (!trimmed) return '';
    const formatNum = (n: number) =>
        params.numeralStyle === 'arabic' ? toArabicIndicDigits(n) : String(n);

    const replaced = trimmed
        .replace(/\{n\}/gi, formatNum(params.pageNumber))
        .replace(/\{total\}/gi, formatNum(params.totalPages))
        .replace(/\{date\}/gi, params.dateStr);

    return params.numeralStyle === 'arabic' ? toArabicIndicDigits(replaced) : replaced;
}

function toSafeWinAnsiAscii(text: string): string {
    const westernDigits = text
        .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
        .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));
    return westernDigits.replace(/[^\x20-\x7E]/g, '').replace(/\s+/g, ' ').trim();
}

interface SlotDefinition {
    slot: HeaderFooterSlot;
    row: 'header' | 'footer';
    align: 'left' | 'center' | 'right';
    template: string;
}

/**
 * Applies Arabic & English headers, footers, page numbering (`{n}`, `{total}`,
 * `{date}`), and an optional PNG/JPEG logo across target PDF pages, respecting
 * page rotation, CropBox offsets, `skipFirstPage`, and `pageRange`.
 */
export async function applyHeaderFooterToPdf(
    pdfBytes: Uint8Array,
    opts: HeaderFooterOptions
): Promise<Uint8Array> {
    const pdf = await loadValidatedPdf(pdfBytes);
    const pages = pdf.getPages();
    const totalPages = pages.length;

    const rawRange = typeof opts.pageRange === 'string' ? opts.pageRange : '';
    let targetIndices = parsePageRange(rawRange, totalPages);
    if (rawRange.trim().length > 0 && targetIndices.length === 0) {
        throw new Error('لم يتم العثور على صفحات صالحة ضمن النطاق المحدد');
    }
    if (opts.skipFirstPage) {
        targetIndices = targetIndices.filter((idx) => idx !== 0);
    }

    const fontSize = clamp(finiteOr(opts.fontSize, 10), 6, 48);
    const opacity = clamp(finiteOr(opts.opacity, 0.9), 0.05, 1);
    const marginX = clamp(finiteOr(opts.marginX, 36), 4, 200);
    const marginY = clamp(finiteOr(opts.marginY, 24), 4, 200);
    const startNumber = Math.max(1, Math.floor(finiteOr(opts.startNumber, 1)));
    const numeralStyle = opts.numeralStyle ?? 'arabic';
    const colorHex = normalizeHexColor(opts.color, '#1e293b');
    const colorRgb = parseHexColorToRgb(colorHex, { r: 0.12, g: 0.16, b: 0.23 });
    const dateStr = formatHeaderFooterDate({
        dateFormat: opts.dateFormat,
        dateText: opts.dateText,
        numeralStyle,
        now: opts.now,
    });

    const slotDefs: SlotDefinition[] = [
        { slot: 'header-left', row: 'header', align: 'left', template: opts.headerLeft ?? '' },
        { slot: 'header-center', row: 'header', align: 'center', template: opts.headerCenter ?? '' },
        { slot: 'header-right', row: 'header', align: 'right', template: opts.headerRight ?? '' },
        { slot: 'footer-left', row: 'footer', align: 'left', template: opts.footerLeft ?? '' },
        { slot: 'footer-center', row: 'footer', align: 'center', template: opts.footerCenter ?? '' },
        { slot: 'footer-right', row: 'footer', align: 'right', template: opts.footerRight ?? '' },
    ];

    let embeddedLogo: PDFImage | null = null;
    let logoHeightPt = 24;
    let logoOpacity = opacity;
    let logoPlacement: HeaderFooterSlot | null = null;

    if (opts.logo) {
        embeddedLogo = await embedValidatedImage(
            pdf,
            opts.logo.bytes,
            'صيغة صورة الشعار غير مدعومة — يرجى استخدام صورة PNG أو JPEG صالحة'
        );
        logoHeightPt = clamp(finiteOr(opts.logo.heightPt, 24), 8, 120);
        logoOpacity = clamp(finiteOr(opts.logo.opacity, opacity), 0.05, 1);
        logoPlacement = opts.logo.placement;
    }

    const hasAnyText = slotDefs.some((s) => s.template.trim().length > 0);
    if ((!hasAnyText && !embeddedLogo) || targetIndices.length === 0) {
        return pdf.save({ useObjectStreams: true });
    }

    const labelCache = new Map<string, { image: PDFImage; widthPt: number; heightPt: number }>();
    let fallbackFont: PDFFont | null = null;

    for (const pageIdx of targetIndices) {
        const page = pages[pageIdx];
        const box = getEffectiveVisibleBox(page);
        const rot = normalizePageRotation(page.getRotation().angle);
        const visW = rot === 90 || rot === 270 ? box.height : box.width;
        const visH = rot === 90 || rot === 270 ? box.width : box.height;

        const safeMarginX = Math.min(marginX, visW * 0.35);
        const safeMarginY = Math.min(marginY, visH * 0.35);
        const usableW = Math.max(1, visW - safeMarginX * 2);
        const availVertH = Math.max(2, visH - safeMarginY * 2);

        const displayPageNum = startNumber + pageIdx;

        // Resolve active text slots first so row occupancy accounts for both text and logo
        const resolvedSlots: Array<SlotDefinition & { text: string }> = [];
        for (const def of slotDefs) {
            const resolved = resolveHeaderFooterTemplate(def.template, {
                pageNumber: displayPageNum,
                totalPages,
                dateStr,
                numeralStyle,
            });
            const effectiveText = opts.renderLabelPng ? resolved : toSafeWinAnsiAscii(resolved);
            if (effectiveText.length > 0) {
                resolvedSlots.push({ ...def, text: effectiveText });
            }
        }

        // Compute per-row occupancy including BOTH non-empty text slots AND logoPlacement
        const rowOcc: Record<'header' | 'footer', { left: boolean; center: boolean; right: boolean }> = {
            header: { left: false, center: false, right: false },
            footer: { left: false, center: false, right: false },
        };
        for (const item of resolvedSlots) {
            rowOcc[item.row][item.align] = true;
        }
        let logoRow: 'header' | 'footer' | null = null;
        let logoAlign: 'left' | 'center' | 'right' | null = null;
        if (embeddedLogo && logoPlacement) {
            logoRow = logoPlacement.startsWith('header-') ? 'header' : 'footer';
            logoAlign = logoPlacement.endsWith('-left')
                ? 'left'
                : logoPlacement.endsWith('-right')
                  ? 'right'
                  : 'center';
            rowOcc[logoRow][logoAlign] = true;
        }

        // Guaranteed-disjoint horizontal zone widths inside [safeMarginX, visW - safeMarginX]
        const hGap = Math.min(8, usableW * 0.02);
        const computeZoneW = (occ: { left: boolean; center: boolean; right: boolean }): number => {
            if (occ.center && (occ.left || occ.right)) {
                return Math.max(1, (usableW - 2 * hGap) / 3);
            }
            if (occ.left && occ.right && !occ.center) {
                return Math.max(1, (usableW - hGap) / 2);
            }
            return usableW;
        };
        const rowZoneW: Record<'header' | 'footer', number> = {
            header: computeZoneW(rowOcc.header),
            footer: computeZoneW(rowOcc.footer),
        };

        // Vertical band budget per row (guarantees header and footer never collide vertically)
        const hasHeader = rowOcc.header.left || rowOcc.header.center || rowOcc.header.right;
        const hasFooter = rowOcc.footer.left || rowOcc.footer.center || rowOcc.footer.right;
        const rowBandH =
            hasHeader && hasFooter
                ? Math.max(1, Math.min(visH * 0.25, (availVertH - Math.min(4, availVertH * 0.1)) / 2))
                : Math.max(1, Math.min(visH * 0.25, availVertH));
        const vGap = Math.min(4, rowBandH * 0.1);

        // Compute logo dimensions in visual points within its row's exact disjoint zone
        let logoDrawW = 0;
        let logoDrawH = 0;
        let logoGap = 0;
        if (embeddedLogo && logoPlacement && logoRow && logoAlign) {
            const logoZoneW = rowZoneW[logoRow];
            const logoSharesText = resolvedSlots.some((s) => s.slot === logoPlacement);
            const natW = Math.max(1, embeddedLogo.width);
            const natH = Math.max(1, embeddedLogo.height);
            const aspect = natW / natH;

            logoGap = Math.min(6, logoZoneW * 0.08);

            let maxLogoW: number;
            let maxLogoH = rowBandH;
            if (logoSharesText && logoAlign !== 'center') {
                maxLogoW = Math.min(usableW * 0.35, Math.max(1, (logoZoneW - logoGap) * 0.48));
            } else if (logoSharesText && logoAlign === 'center') {
                maxLogoW = Math.min(usableW * 0.35, logoZoneW);
                maxLogoH = Math.max(1, (rowBandH - vGap) * 0.55);
            } else {
                maxLogoW = Math.min(usableW * 0.35, logoZoneW);
            }

            logoDrawH = Math.min(logoHeightPt, maxLogoH);
            logoDrawW = logoDrawH * aspect;
            if (logoDrawW > maxLogoW) {
                logoDrawW = maxLogoW;
                logoDrawH = logoDrawW / aspect;
            }
            if (logoDrawH > maxLogoH) {
                logoDrawH = maxLogoH;
                logoDrawW = logoDrawH * aspect;
            }
            logoDrawW = Math.min(logoDrawW, usableW);
            logoDrawH = Math.min(logoDrawH, rowBandH);

            const rawLogoVx =
                logoAlign === 'left'
                    ? safeMarginX
                    : logoAlign === 'right'
                      ? visW - safeMarginX - logoDrawW
                      : (visW - logoDrawW) / 2;
            const rawLogoVy =
                logoRow === 'header' ? safeMarginY : visH - safeMarginY - logoDrawH;
            const logoVx = clamp(
                rawLogoVx,
                safeMarginX,
                Math.max(safeMarginX, visW - safeMarginX - logoDrawW)
            );
            const logoVy = clamp(
                rawLogoVy,
                safeMarginY,
                Math.max(safeMarginY, visH - safeMarginY - logoDrawH)
            );

            const placement = mapVisualRectPtToPdf(box, rot, logoVx, logoVy, logoDrawW, logoDrawH);
            page.drawImage(embeddedLogo, {
                x: placement.x,
                y: placement.y,
                width: placement.width,
                height: placement.height,
                rotate: degrees(placement.rotateDeg),
                opacity: logoOpacity,
            });
        }

        for (const item of resolvedSlots) {
            const zoneW = rowZoneW[item.row];
            const sharesLogoSlot = embeddedLogo !== null && logoPlacement === item.slot;
            const maxSlotW =
                sharesLogoSlot && item.align !== 'center'
                    ? Math.max(1, zoneW - logoDrawW - logoGap)
                    : zoneW;
            const maxTextH =
                sharesLogoSlot && item.align === 'center'
                    ? Math.max(1, rowBandH - logoDrawH - vGap)
                    : rowBandH;

            if (opts.renderLabelPng) {
                const cacheKey = `${item.align}|${fontSize}|${colorHex}|${Math.round(maxSlotW)}|${item.text}`;
                let cached = labelCache.get(cacheKey);
                if (!cached) {
                    const rendered = await opts.renderLabelPng(item.text, {
                        fontSize,
                        color: colorHex,
                        align: item.align,
                        maxWidthPt: maxSlotW,
                    });
                    const embedded = await embedValidatedImage(
                        pdf,
                        rendered.pngBytes,
                        'تعذر تضمين نص الترويسة أو التذييل كصورة'
                    );
                    const safeW = Math.max(1, finiteOr(rendered.widthPt, fontSize * 2));
                    const safeH = Math.max(1, finiteOr(rendered.heightPt, fontSize * 1.4));
                    cached = { image: embedded, widthPt: safeW, heightPt: safeH };
                    labelCache.set(cacheKey, cached);
                }

                // Scale proportionally into disjoint slot width & height bounds
                const scaleDown = Math.min(1, maxSlotW / cached.widthPt, maxTextH / cached.heightPt);
                const drawW = Math.min(usableW, cached.widthPt * scaleDown);
                const drawH = Math.min(rowBandH, cached.heightPt * scaleDown);

                let rawVx: number;
                if (item.align === 'left') {
                    rawVx = sharesLogoSlot ? safeMarginX + logoDrawW + logoGap : safeMarginX;
                } else if (item.align === 'right') {
                    rawVx = sharesLogoSlot
                        ? visW - safeMarginX - logoDrawW - logoGap - drawW
                        : visW - safeMarginX - drawW;
                } else {
                    rawVx = (visW - drawW) / 2;
                }

                let rawVy: number;
                if (item.row === 'header') {
                    if (sharesLogoSlot && item.align === 'center') {
                        rawVy = safeMarginY + logoDrawH + vGap;
                    } else if (sharesLogoSlot && logoDrawH > drawH) {
                        rawVy = safeMarginY + (logoDrawH - drawH) / 2;
                    } else {
                        rawVy = safeMarginY;
                    }
                } else {
                    if (sharesLogoSlot && item.align === 'center') {
                        rawVy = visH - safeMarginY - logoDrawH - vGap - drawH;
                    } else if (sharesLogoSlot && logoDrawH > drawH) {
                        rawVy = visH - safeMarginY - logoDrawH + (logoDrawH - drawH) / 2;
                    } else {
                        rawVy = visH - safeMarginY - drawH;
                    }
                }

                const vx = clamp(
                    rawVx,
                    safeMarginX,
                    Math.max(safeMarginX, visW - safeMarginX - drawW)
                );
                const vy = clamp(
                    rawVy,
                    safeMarginY,
                    Math.max(safeMarginY, visH - safeMarginY - drawH)
                );

                const placement = mapVisualRectPtToPdf(box, rot, vx, vy, drawW, drawH);
                page.drawImage(cached.image, {
                    x: placement.x,
                    y: placement.y,
                    width: placement.width,
                    height: placement.height,
                    rotate: degrees(placement.rotateDeg),
                    opacity,
                });
            } else {
                // Safe WinAnsi ASCII fallback when called directly without renderLabelPng
                let renderedAscii = item.text;
                if (!renderedAscii) continue;

                if (!fallbackFont) {
                    fallbackFont = await pdf.embedFont(StandardFonts.Helvetica);
                }

                let effectiveFontSize = Math.min(fontSize, Math.max(4, maxTextH / 1.15));
                let textW = fallbackFont.widthOfTextAtSize(renderedAscii, effectiveFontSize);
                if (textW > maxSlotW && textW > 0) {
                    effectiveFontSize = Math.max(4, (effectiveFontSize * maxSlotW) / textW);
                    textW = fallbackFont.widthOfTextAtSize(renderedAscii, effectiveFontSize);
                }

                // Truncate cleanly with '...' if text still exceeds maxSlotW at 4pt
                if (textW > maxSlotW) {
                    const ellipsis = '...';
                    const ellipsisW = fallbackFont.widthOfTextAtSize(ellipsis, effectiveFontSize);
                    if (ellipsisW > maxSlotW) {
                        let fit = '';
                        for (const ch of renderedAscii) {
                            const next = fit + ch;
                            if (
                                fallbackFont.widthOfTextAtSize(next, effectiveFontSize) <= maxSlotW
                            ) {
                                fit = next;
                            } else {
                                break;
                            }
                        }
                        renderedAscii = fit;
                        textW = fit
                            ? fallbackFont.widthOfTextAtSize(fit, effectiveFontSize)
                            : 0;
                    } else {
                        let lo = 0;
                        let hi = renderedAscii.length;
                        while (lo < hi) {
                            const mid = Math.ceil((lo + hi) / 2);
                            const candidate = renderedAscii.slice(0, mid).trimEnd() + ellipsis;
                            if (
                                fallbackFont.widthOfTextAtSize(candidate, effectiveFontSize) <=
                                maxSlotW
                            ) {
                                lo = mid;
                            } else {
                                hi = mid - 1;
                            }
                        }
                        renderedAscii =
                            lo > 0 ? renderedAscii.slice(0, lo).trimEnd() + ellipsis : ellipsis;
                        textW = fallbackFont.widthOfTextAtSize(renderedAscii, effectiveFontSize);
                    }
                }
                if (!renderedAscii || textW <= 0) continue;

                const textH = Math.min(maxTextH, effectiveFontSize * 1.15);

                let rawVx: number;
                if (item.align === 'left') {
                    rawVx = sharesLogoSlot ? safeMarginX + logoDrawW + logoGap : safeMarginX;
                } else if (item.align === 'right') {
                    rawVx = sharesLogoSlot
                        ? visW - safeMarginX - logoDrawW - logoGap - textW
                        : visW - safeMarginX - textW;
                } else {
                    rawVx = (visW - textW) / 2;
                }

                let rawVy: number;
                if (item.row === 'header') {
                    if (sharesLogoSlot && item.align === 'center') {
                        rawVy = safeMarginY + logoDrawH + vGap;
                    } else if (sharesLogoSlot && logoDrawH > textH) {
                        rawVy = safeMarginY + (logoDrawH - textH) / 2;
                    } else {
                        rawVy = safeMarginY;
                    }
                } else {
                    if (sharesLogoSlot && item.align === 'center') {
                        rawVy = visH - safeMarginY - logoDrawH - vGap - textH;
                    } else if (sharesLogoSlot && logoDrawH > textH) {
                        rawVy = visH - safeMarginY - logoDrawH + (logoDrawH - textH) / 2;
                    } else {
                        rawVy = visH - safeMarginY - textH;
                    }
                }

                const vx = clamp(
                    rawVx,
                    safeMarginX,
                    Math.max(safeMarginX, visW - safeMarginX - textW)
                );
                const vy = clamp(
                    rawVy,
                    safeMarginY,
                    Math.max(safeMarginY, visH - safeMarginY - textH)
                );

                const placement = mapVisualRectPtToPdf(box, rot, vx, vy, textW, textH);
                page.drawText(renderedAscii, {
                    x: placement.x,
                    y: placement.y,
                    size: effectiveFontSize,
                    font: fallbackFont,
                    color: colorRgb,
                    opacity,
                    rotate: degrees(placement.rotateDeg),
                });
            }
        }
    }

    return pdf.save({ useObjectStreams: true });
}
