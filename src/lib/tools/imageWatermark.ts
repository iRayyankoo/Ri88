/**
 * Pure Placement Math & Canvas Renderer for `img-watermark` (Batch Image Watermark Studio).
 */

export type WatermarkKind = 'text' | 'logo';
export type WatermarkMode = 'anchor' | 'tiled';
export type WatermarkAnchor =
    | 'top-left'
    | 'top-center'
    | 'top-right'
    | 'middle-left'
    | 'center'
    | 'middle-right'
    | 'bottom-left'
    | 'bottom-center'
    | 'bottom-right';

export interface WatermarkPoint {
    x: number;
    y: number;
    angleRad: number;
}

export interface WatermarkMetrics {
    fontSizePx: number;
    logoMaxWidthPx: number;
    marginPx: number;
}

export interface WatermarkConfig {
    kind: WatermarkKind;
    mode: WatermarkMode;
    text: string;
    fontFamily: 'arabic-sans' | 'serif' | 'mono';
    fontWeight: 'bold' | 'semibold';
    color: string;
    strokeEnabled: boolean;
    strokeColor: string;
    shadowEnabled: boolean;
    opacity: number; // 0.05..1
    sizePct: number; // 5..60
    angleDeg: number; // -60..60
    marginPct: number; // 2..15
    anchor: WatermarkAnchor;
    tileSpacing: number; // 1.2..4.0
}

export const DEFAULT_WATERMARK_CONFIG: WatermarkConfig = {
    kind: 'text',
    mode: 'anchor',
    text: '© متجر الأفق',
    fontFamily: 'arabic-sans',
    fontWeight: 'bold',
    color: '#FFFFFF',
    strokeEnabled: true,
    strokeColor: '#000000',
    shadowEnabled: true,
    opacity: 0.6,
    sizePct: 18,
    angleDeg: 0,
    marginPct: 5,
    anchor: 'bottom-right',
    tileSpacing: 1.8,
};

export const WATERMARK_ANCHORS: ReadonlyArray<{ id: WatermarkAnchor; labelAr: string }> = [
    { id: 'top-left', labelAr: 'أعلى اليسار' },
    { id: 'top-center', labelAr: 'أعلى المنتصف' },
    { id: 'top-right', labelAr: 'أعلى اليمين' },
    { id: 'middle-left', labelAr: 'وسط اليسار' },
    { id: 'center', labelAr: 'المنتصف' },
    { id: 'middle-right', labelAr: 'وسط اليمين' },
    { id: 'bottom-left', labelAr: 'أسفل اليسار' },
    { id: 'bottom-center', labelAr: 'أسفل المنتصف' },
    { id: 'bottom-right', labelAr: 'أسفل اليمين' },
];

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return value < min ? min : value > max ? max : value;
}

/**
 * Detects Arabic / Hebrew RTL characters for proper Canvas ctx.direction rendering.
 */
export function detectRtlText(text: string): boolean {
    return /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF\u0590-\u05FF]/.test(
        text || ''
    );
}

/**
 * Scales font size, logo max width, and margin proportionally to the image's shortest edge.
 */
export function computeWatermarkMetrics(
    canvasW: number,
    canvasH: number,
    sizePct: number,
    marginPct: number
): WatermarkMetrics {
    const safeW = Math.max(1, Number.isFinite(canvasW) ? canvasW : 1);
    const safeH = Math.max(1, Number.isFinite(canvasH) ? canvasH : 1);
    const baseSide = Math.min(safeW, safeH);

    const clampedSize = clamp(sizePct, 4, 65);
    const clampedMargin = clamp(marginPct, 0, 25);

    return {
        fontSizePx: Math.max(10, Math.round(baseSide * (clampedSize / 100) * 0.45)),
        logoMaxWidthPx: Math.max(16, Math.round(baseSide * (clampedSize / 100))),
        marginPx: Math.max(4, Math.round(baseSide * (clampedMargin / 100))),
    };
}

/**
 * Fits a logo image inside [maxWidthPx, maxHeightPx] preserving aspect ratio
 * so narrow tall logos never blow up past the canvas height.
 */
export function computeLogoDimensions(
    logoWidth: number,
    logoHeight: number,
    maxWidthPx: number,
    maxHeightPx: number
): { width: number; height: number } {
    const safeLw = Math.max(1, Number.isFinite(logoWidth) ? logoWidth : 1);
    const safeLh = Math.max(1, Number.isFinite(logoHeight) ? logoHeight : 1);
    const safeMaxW = Math.max(8, Number.isFinite(maxWidthPx) ? maxWidthPx : 8);
    const safeMaxH = Math.max(8, Number.isFinite(maxHeightPx) ? maxHeightPx : 8);
    const scale = Math.min(safeMaxW / safeLw, safeMaxH / safeLh);
    return {
        width: Math.max(1, Math.min(safeMaxW, Math.round(safeLw * scale))),
        height: Math.max(1, Math.min(safeMaxH, Math.round(safeLh * scale))),
    };
}

/**
 * Computes axis-aligned bounding box of a rectangle rotated by angleDeg.
 */
export function computeRotatedBounds(
    width: number,
    height: number,
    angleDeg: number
): { width: number; height: number } {
    const w = Math.max(1, Number.isFinite(width) ? width : 1);
    const h = Math.max(1, Number.isFinite(height) ? height : 1);
    const rad = ((Number.isFinite(angleDeg) ? angleDeg : 0) * Math.PI) / 180;
    const c = Math.abs(Math.cos(rad));
    const s = Math.abs(Math.sin(rad));
    return {
        width: w * c + h * s,
        height: w * s + h * c,
    };
}

/**
 * Computes center coordinates for any of the 9 anchor points while keeping
 * rotated stamps inside the canvas margin whenever they fit.
 */
export function computeAnchorPosition(
    canvasW: number,
    canvasH: number,
    stampW: number,
    stampH: number,
    anchor: WatermarkAnchor,
    marginPx: number,
    angleDeg = 0
): WatermarkPoint {
    const safeW = Math.max(1, Number.isFinite(canvasW) ? canvasW : 1);
    const safeH = Math.max(1, Number.isFinite(canvasH) ? canvasH : 1);
    const safeMargin = Math.max(0, Number.isFinite(marginPx) ? marginPx : 0);
    const safeAngle = clamp(angleDeg, -180, 180);
    const rot = computeRotatedBounds(stampW, stampH, safeAngle);
    const halfW = rot.width / 2;
    const halfH = rot.height / 2;

    const minX = safeMargin + halfW;
    const maxX = safeW - safeMargin - halfW;
    const minY = safeMargin + halfH;
    const maxY = safeH - safeMargin - halfH;

    let x: number;
    if (anchor.endsWith('-left')) {
        x = minX <= maxX ? minX : safeW / 2;
    } else if (anchor.endsWith('-right')) {
        x = minX <= maxX ? maxX : safeW / 2;
    } else {
        x = safeW / 2;
    }

    let y: number;
    if (anchor.startsWith('top-')) {
        y = minY <= maxY ? minY : safeH / 2;
    } else if (anchor.startsWith('bottom-')) {
        y = minY <= maxY ? maxY : safeH / 2;
    } else {
        y = safeH / 2;
    }

    return {
        x,
        y,
        angleRad: (safeAngle * Math.PI) / 180,
    };
}

/**
 * Computes a brick-staggered tiled watermark grid spanning the entire canvas with bounded maxTiles.
 */
export function computeTiledPositions(
    canvasW: number,
    canvasH: number,
    stampW: number,
    stampH: number,
    tileSpacing: number,
    angleDeg: number,
    maxTiles = 400
): WatermarkPoint[] {
    const safeW = Math.max(1, Number.isFinite(canvasW) ? canvasW : 1);
    const safeH = Math.max(1, Number.isFinite(canvasH) ? canvasH : 1);
    const safeStampW = Math.max(8, Number.isFinite(stampW) ? stampW : 8);
    const safeStampH = Math.max(8, Number.isFinite(stampH) ? stampH : 8);
    const safeAngle = clamp(angleDeg, -180, 180);
    const angleRad = (safeAngle * Math.PI) / 180;
    const spacing = clamp(tileSpacing, 1.1, 5.0);
    const safeCap = Math.max(1, Math.min(1000, Math.round(Number.isFinite(maxTiles) ? maxTiles : 400)));

    const rot = computeRotatedBounds(safeStampW, safeStampH, safeAngle);
    let stepX = Math.max(24, Math.round(Math.max(rot.width, safeStampW) * spacing));
    let stepY = Math.max(24, Math.round(Math.max(rot.height, safeStampH) * spacing));

    const estCols = Math.ceil((safeW + stepX) / stepX) + 1;
    const estRows = Math.ceil((safeH + stepY) / stepY) + 1;
    const estTotal = estCols * estRows;

    if (estTotal > safeCap) {
        const scaleFactor = Math.sqrt(estTotal / safeCap) * 1.12;
        stepX = Math.max(stepX + 1, Math.ceil(stepX * scaleFactor));
        stepY = Math.max(stepY + 1, Math.ceil(stepY * scaleFactor));
    }

    const halfW = rot.width / 2;
    const halfH = rot.height / 2;
    const points: WatermarkPoint[] = [];

    let row = 0;
    for (let y = -stepY * 0.25; y <= safeH + stepY * 0.5; y += stepY) {
        const stagger = row % 2 === 1 ? stepX * 0.5 : 0;
        for (let x = -stepX * 0.25 + stagger; x <= safeW + stepX * 0.5; x += stepX) {
            if (x + halfW < 0 || x - halfW > safeW || y + halfH < 0 || y - halfH > safeH) {
                continue;
            }
            points.push({ x, y, angleRad });
            if (points.length >= safeCap) {
                return points;
            }
        }
        row++;
    }

    if (points.length === 0) {
        points.push({ x: safeW / 2, y: safeH / 2, angleRad });
    }

    return points;
}

function resolveWatermarkFontFamily(family: WatermarkConfig['fontFamily']): string {
    switch (family) {
        case 'serif':
            return "Georgia, 'Times New Roman', 'IBM Plex Sans Arabic', serif";
        case 'mono':
            return "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";
        case 'arabic-sans':
        default:
            return "'IBM Plex Sans Arabic', 'Cairo', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    }
}

export interface LogoSourceInfo {
    source: CanvasImageSource;
    width: number;
    height: number;
}

/**
 * Renders the source image with configured Arabic RTL text or PNG logo watermark onto canvas.
 */
export function renderWatermarkedCanvas(
    canvas: HTMLCanvasElement,
    sourceImg: CanvasImageSource,
    targetW: number,
    targetH: number,
    config: WatermarkConfig,
    logo?: LogoSourceInfo | null
): void {
    const safeW = Math.max(1, Math.round(targetW));
    const safeH = Math.max(1, Math.round(targetH));
    canvas.width = safeW;
    canvas.height = safeH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, safeW, safeH);
    ctx.drawImage(sourceImg, 0, 0, safeW, safeH);

    const metrics = computeWatermarkMetrics(safeW, safeH, config.sizePct, config.marginPct);
    const opacity = clamp(config.opacity, 0.05, 1);

    if (config.kind === 'logo') {
        if (!logo || logo.width <= 0 || logo.height <= 0) return;
        const logoMaxHeightPx = Math.max(
            16,
            Math.round(safeH * (clamp(config.sizePct, 4, 65) / 100))
        );
        const { width: logoW, height: logoH } = computeLogoDimensions(
            logo.width,
            logo.height,
            metrics.logoMaxWidthPx,
            logoMaxHeightPx
        );

        const points =
            config.mode === 'tiled'
                ? computeTiledPositions(
                      safeW,
                      safeH,
                      logoW,
                      logoH,
                      config.tileSpacing,
                      config.angleDeg
                  )
                : [
                      computeAnchorPosition(
                          safeW,
                          safeH,
                          logoW,
                          logoH,
                          config.anchor,
                          metrics.marginPx,
                          config.angleDeg
                      ),
                  ];

        for (let i = 0; i < points.length; i++) {
            const pt = points[i];
            ctx.save();
            ctx.translate(pt.x, pt.y);
            ctx.rotate(pt.angleRad);
            ctx.globalAlpha = opacity;
            if (config.shadowEnabled) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
                ctx.shadowBlur = Math.max(2, logoW * 0.04);
                ctx.shadowOffsetY = 2;
            }
            ctx.drawImage(logo.source, -logoW / 2, -logoH / 2, logoW, logoH);
            ctx.restore();
        }
        return;
    }

    // Text watermark
    const text = config.text.trim();
    if (!text) return;

    const weight = config.fontWeight === 'bold' ? '700' : '600';
    const fontStr = `${weight} ${metrics.fontSizePx}px ${resolveWatermarkFontFamily(config.fontFamily)}`;
    ctx.save();
    ctx.font = fontStr;
    const measured = ctx.measureText(text);
    ctx.restore();

    const stampW = Math.max(metrics.fontSizePx, Math.ceil(measured.width) + 12);
    const stampH = Math.ceil(metrics.fontSizePx * 1.25);

    const points =
        config.mode === 'tiled'
            ? computeTiledPositions(
                  safeW,
                  safeH,
                  stampW,
                  stampH,
                  config.tileSpacing,
                  config.angleDeg
              )
            : [
                  computeAnchorPosition(
                      safeW,
                      safeH,
                      stampW,
                      stampH,
                      config.anchor,
                      metrics.marginPx,
                      config.angleDeg
                  ),
              ];

    const isRtl = detectRtlText(text);

    for (let i = 0; i < points.length; i++) {
        const pt = points[i];
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.angleRad);
        ctx.globalAlpha = opacity;
        ctx.font = fontStr;
        ctx.direction = isRtl ? 'rtl' : 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (config.shadowEnabled) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
            ctx.shadowBlur = Math.max(2, metrics.fontSizePx * 0.12);
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = Math.max(1, metrics.fontSizePx * 0.04);
        }

        if (config.strokeEnabled) {
            ctx.lineJoin = 'round';
            ctx.lineWidth = Math.max(1.5, metrics.fontSizePx * 0.06);
            ctx.strokeStyle = config.strokeColor || '#000000';
            ctx.strokeText(text, 0, 0);
        }

        ctx.fillStyle = config.color || '#FFFFFF';
        ctx.fillText(text, 0, 0);
        ctx.restore();
    }
}
