/**
 * Pure Grid Collage Cell Partitioning, Before/After Compare Geometry & Canvas Renderers
 * for `img-collage` (Collage Maker & Before/After Image Comparison).
 */

import { computeCoverDrawRect } from './media';
import { traceRoundedRect } from './imageMockup';

export type CollageStudioMode = 'collage' | 'compare';

export type CollageLayoutId = '2x1' | '1x2' | '1+2' | '2x2' | '2+3' | '3x2' | 'mosaic';

export type CollageAspectId = '1:1' | '4:5' | '16:9' | '9:16' | '4:3';

export interface CollageAspectPreset {
    id: CollageAspectId;
    labelAr: string;
    width: number;
    height: number;
}

export interface CollageLayoutPreset {
    id: CollageLayoutId;
    labelAr: string;
    slots: number; // default / canonical slot count (mosaic is flexible 2..6)
    flexible?: boolean;
}

export interface CollageCellRect {
    index: number;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface CollageLayoutInput {
    layoutId: CollageLayoutId;
    width: number;
    height: number;
    gap: number; // 0..64
    padding: number; // 0..64
    count?: number; // 2..6 (used by 'mosaic')
}

export type CompareOrientation = 'vertical' | 'horizontal';

export interface CompareGeometryInput {
    width: number;
    height: number;
    splitPct: number; // 0..100
    orientation: CompareOrientation;
    dividerWidth?: number; // 2..10
}

export interface CompareClipRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface CompareGeometry {
    width: number;
    height: number;
    splitPct: number;
    orientation: CompareOrientation;
    beforeClip: CompareClipRect;
    afterClip: CompareClipRect;
    divider: { x1: number; y1: number; x2: number; y2: number; width: number };
    beforeLabelAnchor: { x: number; y: number };
    afterLabelAnchor: { x: number; y: number };
}

export interface CollageImageInput {
    source: CanvasImageSource;
    width: number;
    height: number;
}

export interface CollageRenderOptions {
    layoutId: CollageLayoutId;
    width: number;
    height: number;
    gap: number;
    padding: number;
    borderRadius: number;
    backgroundColor: string;
    scale: 1 | 2;
    count?: number;
}

export interface CompareRenderOptions {
    width: number;
    height: number;
    splitPct: number;
    orientation: CompareOrientation;
    dividerColor: string;
    dividerWidth: number;
    showLabels: boolean;
    beforeLabel: string;
    afterLabel: string;
    scale: 1 | 2;
}

export const COLLAGE_ASPECT_PRESETS: readonly CollageAspectPreset[] = [
    { id: '1:1', labelAr: '1:1 مربع', width: 1200, height: 1200 },
    { id: '4:5', labelAr: '4:5 إنستغرام', width: 1080, height: 1350 },
    { id: '16:9', labelAr: '16:9 عريض', width: 1600, height: 900 },
    { id: '9:16', labelAr: '9:16 ستوري', width: 1080, height: 1920 },
    { id: '4:3', labelAr: '4:3 كلاسيكي', width: 1600, height: 1200 },
] as const;

export const COLLAGE_LAYOUT_PRESETS: readonly CollageLayoutPreset[] = [
    { id: '2x1', labelAr: '2×1 أفقي', slots: 2 },
    { id: '1x2', labelAr: '1×2 عمودي', slots: 2 },
    { id: '1+2', labelAr: '1+2 مميز', slots: 3 },
    { id: '2x2', labelAr: '2×2 شبكة', slots: 4 },
    { id: '2+3', labelAr: '2+3 خماسي', slots: 5 },
    { id: '3x2', labelAr: '3×2 سداسي', slots: 6 },
    { id: 'mosaic', labelAr: 'فسيفساء مرن', slots: 4, flexible: true },
] as const;

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return value < min ? min : value > max ? max : value;
}

/**
 * Exact zero-overlap partition of [origin, origin + totalLen] into tracks with weights[]
 * separated by exact safeGap pixels.
 */
function partitionSpan(
    origin: number,
    totalLen: number,
    weights: readonly number[],
    gap: number
): Array<{ start: number; size: number }> {
    const n = weights.length;
    if (n <= 0) return [];
    const safeLen = Math.max(n, Math.round(totalLen));
    const maxGap = n > 1 ? Math.max(0, Math.floor((safeLen - n) / (n - 1))) : 0;
    const safeGap = clamp(Math.round(gap), 0, maxGap);
    const usable = safeLen - safeGap * (n - 1);

    let totalWeight = 0;
    for (let i = 0; i < n; i++) {
        totalWeight += weights[i] > 0 ? weights[i] : 1;
    }

    const cum: number[] = [0];
    let acc = 0;
    for (let i = 0; i < n; i++) {
        acc += (weights[i] > 0 ? weights[i] : 1) / totalWeight;
        cum.push(i === n - 1 ? 1 : acc);
    }

    const tracks: Array<{ start: number; size: number }> = [];
    for (let i = 0; i < n; i++) {
        const relStart = Math.round(usable * cum[i]) + i * safeGap;
        const relEnd =
            i === n - 1
                ? safeLen
                : Math.round(usable * cum[i + 1]) + i * safeGap;
        tracks.push({
            start: origin + relStart,
            size: Math.max(1, relEnd - relStart),
        });
    }
    return tracks;
}

/**
 * Returns the canonical cell count for a collage layout and optional photo count.
 */
export function getExpectedCollageSlotCount(layoutId: CollageLayoutId, count?: number): number {
    switch (layoutId) {
        case '2x1':
        case '1x2':
            return 2;
        case '1+2':
            return 3;
        case '2x2':
            return 4;
        case '2+3':
            return 5;
        case '3x2':
            return 6;
        case 'mosaic':
            return clamp(Math.round(count ?? 4), 2, 6);
    }
}

/**
 * Computes exact, zero-overlap, strictly bounded cell rectangles for all 7 collage layouts.
 */
export function computeCollageCells(input: CollageLayoutInput): CollageCellRect[] {
    const safeW = Math.max(40, Math.round(Number.isFinite(input.width) ? input.width : 1200));
    const safeH = Math.max(40, Math.round(Number.isFinite(input.height) ? input.height : 1200));

    const maxPad = Math.max(0, Math.floor(Math.min(safeW, safeH) / 2) - 16);
    const pad = clamp(Math.round(Number.isFinite(input.padding) ? input.padding : 0), 0, Math.min(64, maxPad));
    const gap = clamp(Math.round(Number.isFinite(input.gap) ? input.gap : 0), 0, 64);

    const innerX = pad;
    const innerY = pad;
    const innerW = safeW - pad * 2;
    const innerH = safeH - pad * 2;

    const cells: CollageCellRect[] = [];
    const push = (x: number, y: number, width: number, height: number) => {
        cells.push({ index: cells.length, x, y, width, height });
    };

    if (input.layoutId === '2x1') {
        const cols = partitionSpan(innerX, innerW, [1, 1], gap);
        for (const col of cols) push(col.start, innerY, col.size, innerH);
        return cells;
    }

    if (input.layoutId === '1x2') {
        const rows = partitionSpan(innerY, innerH, [1, 1], gap);
        for (const row of rows) push(innerX, row.start, innerW, row.size);
        return cells;
    }

    if (input.layoutId === '1+2') {
        const cols = partitionSpan(innerX, innerW, [0.55, 0.45], gap);
        push(cols[0].start, innerY, cols[0].size, innerH);
        const rightRows = partitionSpan(innerY, innerH, [1, 1], gap);
        for (const row of rightRows) push(cols[1].start, row.start, cols[1].size, row.size);
        return cells;
    }

    if (input.layoutId === '2x2') {
        const rows = partitionSpan(innerY, innerH, [1, 1], gap);
        const cols = partitionSpan(innerX, innerW, [1, 1], gap);
        for (const row of rows) {
            for (const col of cols) push(col.start, row.start, col.size, row.size);
        }
        return cells;
    }

    if (input.layoutId === '2+3') {
        const rows = partitionSpan(innerY, innerH, [1, 1], gap);
        const topCols = partitionSpan(innerX, innerW, [1, 1], gap);
        const botCols = partitionSpan(innerX, innerW, [1, 1, 1], gap);
        for (const col of topCols) push(col.start, rows[0].start, col.size, rows[0].size);
        for (const col of botCols) push(col.start, rows[1].start, col.size, rows[1].size);
        return cells;
    }

    if (input.layoutId === '3x2') {
        const rows = partitionSpan(innerY, innerH, [1, 1], gap);
        const cols = partitionSpan(innerX, innerW, [1, 1, 1], gap);
        for (const row of rows) {
            for (const col of cols) push(col.start, row.start, col.size, row.size);
        }
        return cells;
    }

    // Flexible mosaic layout (2..6 photos)
    const count = clamp(Math.round(input.count ?? 4), 2, 6);
    if (count === 2) {
        const cols = partitionSpan(innerX, innerW, [0.6, 0.4], gap);
        for (const col of cols) push(col.start, innerY, col.size, innerH);
    } else if (count === 3) {
        const cols = partitionSpan(innerX, innerW, [0.58, 0.42], gap);
        push(cols[0].start, innerY, cols[0].size, innerH);
        const rightRows = partitionSpan(innerY, innerH, [1, 1], gap);
        for (const row of rightRows) push(cols[1].start, row.start, cols[1].size, row.size);
    } else if (count === 4) {
        const cols = partitionSpan(innerX, innerW, [0.55, 0.45], gap);
        push(cols[0].start, innerY, cols[0].size, innerH);
        const rightRows = partitionSpan(innerY, innerH, [1, 1, 1], gap);
        for (const row of rightRows) push(cols[1].start, row.start, cols[1].size, row.size);
    } else if (count === 5) {
        const rows = partitionSpan(innerY, innerH, [0.58, 0.42], gap);
        const topCols = partitionSpan(innerX, innerW, [0.62, 0.38], gap);
        const botCols = partitionSpan(innerX, innerW, [1, 1, 1], gap);
        for (const col of topCols) push(col.start, rows[0].start, col.size, rows[0].size);
        for (const col of botCols) push(col.start, rows[1].start, col.size, rows[1].size);
    } else {
        const cols = partitionSpan(innerX, innerW, [0.42, 0.29, 0.29], gap);
        const col0Rows = partitionSpan(innerY, innerH, [0.65, 0.35], gap);
        const col1Rows = partitionSpan(innerY, innerH, [0.35, 0.65], gap);
        const col2Rows = partitionSpan(innerY, innerH, [0.5, 0.5], gap);
        for (const row of col0Rows) push(cols[0].start, row.start, cols[0].size, row.size);
        for (const row of col1Rows) push(cols[1].start, row.start, cols[1].size, row.size);
        for (const row of col2Rows) push(cols[2].start, row.start, cols[2].size, row.size);
    }

    return cells;
}

/**
 * Pure immutable swap helper for reordering collage slots.
 */
export function swapItems<T>(list: readonly T[], indexA: number, indexB: number): T[] {
    const next = list.slice();
    if (
        !Number.isInteger(indexA) ||
        !Number.isInteger(indexB) ||
        indexA < 0 ||
        indexB < 0 ||
        indexA >= next.length ||
        indexB >= next.length ||
        indexA === indexB
    ) {
        return next;
    }
    const temp = next[indexA];
    next[indexA] = next[indexB];
    next[indexB] = temp;
    return next;
}

/**
 * Computes exact partition clip rectangles, divider coordinates, and label anchors
 * for vertical or horizontal Before/After comparison splits.
 */
export function computeCompareGeometry(input: CompareGeometryInput): CompareGeometry {
    const safeW = Math.max(2, Math.round(Number.isFinite(input.width) ? input.width : 1200));
    const safeH = Math.max(2, Math.round(Number.isFinite(input.height) ? input.height : 800));
    const splitPct = clamp(Number.isFinite(input.splitPct) ? input.splitPct : 50, 0, 100);
    const dividerWidth = clamp(
        Math.round(Number.isFinite(input.dividerWidth ?? 4) ? (input.dividerWidth ?? 4) : 4),
        2,
        10
    );

    if (input.orientation === 'horizontal') {
        const splitY = Math.round((safeH * splitPct) / 100);
        return {
            width: safeW,
            height: safeH,
            splitPct,
            orientation: 'horizontal',
            beforeClip: { x: 0, y: 0, width: safeW, height: splitY },
            afterClip: { x: 0, y: splitY, width: safeW, height: safeH - splitY },
            divider: { x1: 0, y1: splitY, x2: safeW, y2: splitY, width: dividerWidth },
            beforeLabelAnchor: { x: 24, y: 24 },
            afterLabelAnchor: { x: 24, y: Math.max(24, safeH - 58) },
        };
    }

    const splitX = Math.round((safeW * splitPct) / 100);
    return {
        width: safeW,
        height: safeH,
        splitPct,
        orientation: 'vertical',
        beforeClip: { x: 0, y: 0, width: splitX, height: safeH },
        afterClip: { x: splitX, y: 0, width: safeW - splitX, height: safeH },
        divider: { x1: splitX, y1: 0, x2: splitX, y2: safeH, width: dividerWidth },
        beforeLabelAnchor: { x: 24, y: 24 },
        afterLabelAnchor: { x: Math.max(24, safeW - 24), y: 24 },
    };
}

const CANVAS_FONT_STACK =
    "'IBM Plex Sans Arabic', 'Cairo', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

/**
 * Renders the multi-image grid collage onto the given canvas at 1x or 2x resolution.
 */
export function renderCollageToCanvas(
    canvas: HTMLCanvasElement,
    images: ReadonlyArray<CollageImageInput | null>,
    options: CollageRenderOptions
): CollageCellRect[] {
    const scale: 1 | 2 = options.scale === 2 ? 2 : 1;
    const safeW = Math.max(40, Math.round(Number.isFinite(options.width) ? options.width : 1200));
    const safeH = Math.max(40, Math.round(Number.isFinite(options.height) ? options.height : 1200));
    const cells = computeCollageCells({
        layoutId: options.layoutId,
        width: safeW,
        height: safeH,
        gap: options.gap,
        padding: options.padding,
        count: options.count,
    });

    canvas.width = safeW * scale;
    canvas.height = safeH * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return cells;

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    ctx.fillStyle = options.backgroundColor || '#0F172A';
    ctx.fillRect(0, 0, safeW, safeH);

    for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const radius = clamp(
            options.borderRadius,
            0,
            Math.floor(Math.min(cell.width, cell.height) / 2)
        );
        const item = images[cell.index] ?? null;

        ctx.save();
        traceRoundedRect(ctx, cell.x, cell.y, cell.width, cell.height, radius);
        ctx.clip();

        if (item && item.width > 0 && item.height > 0) {
            const cover = computeCoverDrawRect(item.width, item.height, cell.width, cell.height);
            ctx.drawImage(
                item.source,
                cell.x + cover.dx,
                cell.y + cover.dy,
                cover.dw,
                cover.dh
            );
        } else {
            ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
            ctx.fillRect(cell.x, cell.y, cell.width, cell.height);
            ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
            ctx.font = `700 ${Math.max(16, Math.round(Math.min(cell.width, cell.height) * 0.12))}px ${CANVAS_FONT_STACK}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
                `${cell.index + 1}`,
                cell.x + cell.width / 2,
                cell.y + cell.height / 2
            );
        }

        ctx.restore();
    }

    return cells;
}

function drawCompareBadge(
    ctx: CanvasRenderingContext2D,
    label: string,
    x: number,
    y: number,
    alignRight: boolean,
    fontSize: number
): void {
    const clean = label.trim();
    if (!clean) return;
    ctx.save();
    ctx.font = `700 ${fontSize}px ${CANVAS_FONT_STACK}`;
    ctx.direction = 'rtl';
    const textW = Math.ceil(ctx.measureText(clean).width);
    const padX = Math.round(fontSize * 0.85);
    const pillW = textW + padX * 2;
    const pillH = Math.round(fontSize * 2);
    const pillX = alignRight ? x - pillW : x;
    const pillY = y;

    traceRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(clean, pillX + pillW / 2, pillY + pillH / 2 + 1);
    ctx.restore();
}

/**
 * Renders the composite Before/After split image at current splitPct with divider and Arabic labels.
 */
export function renderCompareToCanvas(
    canvas: HTMLCanvasElement,
    beforeImg: CollageImageInput,
    afterImg: CollageImageInput,
    options: CompareRenderOptions
): CompareGeometry {
    const scale: 1 | 2 = options.scale === 2 ? 2 : 1;
    const geom = computeCompareGeometry({
        width: options.width,
        height: options.height,
        splitPct: options.splitPct,
        orientation: options.orientation,
        dividerWidth: options.dividerWidth,
    });

    canvas.width = geom.width * scale;
    canvas.height = geom.height * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return geom;

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Draw Before region
    if (geom.beforeClip.width > 0 && geom.beforeClip.height > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(
            geom.beforeClip.x,
            geom.beforeClip.y,
            geom.beforeClip.width,
            geom.beforeClip.height
        );
        ctx.clip();
        const cover = computeCoverDrawRect(beforeImg.width, beforeImg.height, geom.width, geom.height);
        ctx.drawImage(beforeImg.source, cover.dx, cover.dy, cover.dw, cover.dh);
        ctx.restore();
    }

    // Draw After region
    if (geom.afterClip.width > 0 && geom.afterClip.height > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(
            geom.afterClip.x,
            geom.afterClip.y,
            geom.afterClip.width,
            geom.afterClip.height
        );
        ctx.clip();
        const cover = computeCoverDrawRect(afterImg.width, afterImg.height, geom.width, geom.height);
        ctx.drawImage(afterImg.source, cover.dx, cover.dy, cover.dw, cover.dh);
        ctx.restore();
    }

    // Divider line
    if (geom.splitPct > 0 && geom.splitPct < 100) {
        ctx.save();
        ctx.strokeStyle = options.dividerColor || '#FFFFFF';
        ctx.lineWidth = geom.divider.width;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(geom.divider.x1, geom.divider.y1);
        ctx.lineTo(geom.divider.x2, geom.divider.y2);
        ctx.stroke();
        ctx.restore();
    }

    // Optional Arabic labels
    if (options.showLabels) {
        const fontSize = Math.max(14, Math.min(28, Math.round(Math.min(geom.width, geom.height) * 0.03)));
        if (geom.splitPct >= 8) {
            drawCompareBadge(
                ctx,
                options.beforeLabel,
                geom.beforeLabelAnchor.x,
                geom.beforeLabelAnchor.y,
                false,
                fontSize
            );
        }
        if (geom.splitPct <= 92) {
            drawCompareBadge(
                ctx,
                options.afterLabel,
                geom.afterLabelAnchor.x,
                geom.afterLabelAnchor.y,
                geom.orientation === 'vertical',
                fontSize
            );
        }
    }

    return geom;
}
