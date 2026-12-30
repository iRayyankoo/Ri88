/**
 * Pure Geometry, Presets & Canvas Renderer for `img-mockup` (Screenshot Mockup Studio).
 */

export type MockupFrameType =
    | 'none'
    | 'macos-light'
    | 'macos-dark'
    | 'windows'
    | 'phone-frame'
    | 'glass-border';

export type MockupAspectPresetId = 'auto' | '16:9' | '1.91:1' | '1:1' | '4:5' | '9:16';

export type MockupBackgroundKind = 'gradient' | 'solid';

export interface MockupBackgroundPreset {
    id: string;
    labelAr: string;
    kind: MockupBackgroundKind;
    colors: readonly [string] | readonly [string, string] | readonly [string, string, string];
    angleDeg: number;
}

export interface MockupAspectPreset {
    id: MockupAspectPresetId;
    labelAr: string;
    platformAr: string;
    width: number; // 0 for 'auto'
    height: number; // 0 for 'auto'
}

export interface MockupRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface MockupChromeMetrics {
    topBar: number;
    bottomBar: number;
    sideBezel: number;
    outerRadiusOffset: number;
}

export interface MockupLayoutInput {
    imgWidth: number;
    imgHeight: number;
    aspectId: MockupAspectPresetId;
    padding: number; // 0..240 logical px
    frame: MockupFrameType;
    borderRadius: number; // 0..48 logical px
    scale?: 1 | 2;
    maxAutoImageSide?: number; // default 1400
}

export interface MockupLayout {
    canvasWidth: number;
    canvasHeight: number;
    exportWidth: number;
    exportHeight: number;
    scale: 1 | 2;
    chrome: MockupChromeMetrics;
    frameRect: MockupRect;
    imageRect: MockupRect;
    effectiveRadius: number;
    outerRadius: number;
}

export interface MockupRenderOptions {
    aspectId: MockupAspectPresetId;
    frame: MockupFrameType;
    urlText: string;
    padding: number;
    borderRadius: number;
    shadowIntensity: number; // 0..100
    background: {
        kind: MockupBackgroundKind;
        colorStart: string;
        colorMid?: string;
        colorEnd: string;
        angleDeg: number;
    };
    scale: 1 | 2;
}

export const MOCKUP_BG_PRESETS: readonly MockupBackgroundPreset[] = [
    {
        id: 'sunset-coral',
        labelAr: 'غروب المرجان',
        kind: 'gradient',
        colors: ['#FF6B6B', '#FF8E53', '#FEC89A'],
        angleDeg: 135,
    },
    {
        id: 'ocean-teal',
        labelAr: 'المحيط الهادئ',
        kind: 'gradient',
        colors: ['#0D9488', '#0284C7', '#1E3A8A'],
        angleDeg: 135,
    },
    {
        id: 'royal-violet',
        labelAr: 'البنفسجي الملكي',
        kind: 'gradient',
        colors: ['#4F46E5', '#7C3AED', '#DB2777'],
        angleDeg: 135,
    },
    {
        id: 'aurora-mint',
        labelAr: 'شفق الشمال',
        kind: 'gradient',
        colors: ['#06B6D4', '#10B981', '#84CC16'],
        angleDeg: 125,
    },
    {
        id: 'desert-gold',
        labelAr: 'ذهب الصحراء',
        kind: 'gradient',
        colors: ['#F59E0B', '#D97706', '#92400E'],
        angleDeg: 135,
    },
    {
        id: 'midnight-ink',
        labelAr: 'منتصف الليل',
        kind: 'gradient',
        colors: ['#0F172A', '#1E293B', '#334155'],
        angleDeg: 145,
    },
    {
        id: 'rose-quartz',
        labelAr: 'كوارتز وردي',
        kind: 'gradient',
        colors: ['#F43F5E', '#EC4899', '#A855F7'],
        angleDeg: 135,
    },
    {
        id: 'sky-breeze',
        labelAr: 'نسيم السماء',
        kind: 'gradient',
        colors: ['#38BDF8', '#818CF8'],
        angleDeg: 135,
    },
    {
        id: 'emerald-saudi',
        labelAr: 'الزمرد السعودي',
        kind: 'gradient',
        colors: ['#064E3B', '#059669', '#34D399'],
        angleDeg: 135,
    },
    {
        id: 'peach-cloud',
        labelAr: 'سحابة الخوخ',
        kind: 'gradient',
        colors: ['#FDE68A', '#FCA5A5', '#F9A8D4'],
        angleDeg: 120,
    },
    {
        id: 'obsidian-glow',
        labelAr: 'سبج فاخر',
        kind: 'gradient',
        colors: ['#09090B', '#18181B', '#27272A'],
        angleDeg: 135,
    },
    {
        id: 'arctic-silver',
        labelAr: 'فضي نقي',
        kind: 'gradient',
        colors: ['#F8FAFC', '#E2E8F0', '#CBD5E1'],
        angleDeg: 135,
    },
    {
        id: 'solid-dark',
        labelAr: 'داكن موحد',
        kind: 'solid',
        colors: ['#111827'],
        angleDeg: 0,
    },
    {
        id: 'solid-white',
        labelAr: 'أبيض نقي',
        kind: 'solid',
        colors: ['#FFFFFF'],
        angleDeg: 0,
    },
] as const;

export const MOCKUP_ASPECT_PRESETS: readonly MockupAspectPreset[] = [
    { id: 'auto', labelAr: 'تلقائي مرن', platformAr: 'مقاس الصورة', width: 0, height: 0 },
    { id: '16:9', labelAr: '16:9', platformAr: 'إكس (X) / عروض', width: 1600, height: 900 },
    { id: '1.91:1', labelAr: '1.91:1', platformAr: 'لينكدإن', width: 1200, height: 627 },
    { id: '1:1', labelAr: '1:1', platformAr: 'إنستغرام مربع', width: 1080, height: 1080 },
    { id: '4:5', labelAr: '4:5', platformAr: 'إنستغرام طولي', width: 1080, height: 1350 },
    { id: '9:16', labelAr: '9:16', platformAr: 'ستوري / سناب', width: 1080, height: 1920 },
] as const;

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return value < min ? min : value > max ? max : value;
}

function finiteOr(value: number, fallback: number): number {
    return Number.isFinite(value) ? value : fallback;
}

/**
 * Returns window/device chrome dimensions for a given frame type.
 */
export function getMockupChromeMetrics(frame: MockupFrameType): MockupChromeMetrics {
    switch (frame) {
        case 'macos-light':
        case 'macos-dark':
            return { topBar: 38, bottomBar: 0, sideBezel: 0, outerRadiusOffset: 0 };
        case 'windows':
            return { topBar: 36, bottomBar: 0, sideBezel: 0, outerRadiusOffset: 0 };
        case 'phone-frame':
            return { topBar: 28, bottomBar: 22, sideBezel: 14, outerRadiusOffset: 14 };
        case 'glass-border':
            return { topBar: 14, bottomBar: 14, sideBezel: 14, outerRadiusOffset: 8 };
        case 'none':
        default:
            return { topBar: 0, bottomBar: 0, sideBezel: 0, outerRadiusOffset: 0 };
    }
}

/**
 * Computes CSS-angle-matched linear gradient endpoints for Canvas2D createLinearGradient.
 * 0deg = bottom-to-top, 90deg = left-to-right, 135deg = top-left to bottom-right.
 */
export function computeLinearGradientCoords(
    width: number,
    height: number,
    angleDeg: number
): { x0: number; y0: number; x1: number; y1: number } {
    const w = Math.max(1, finiteOr(width, 1));
    const h = Math.max(1, finiteOr(height, 1));
    const rad = ((finiteOr(angleDeg, 135) - 90) * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const halfLen = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
    const cx = w / 2;
    const cy = h / 2;
    return {
        x0: cx - dx * halfLen,
        y0: cy - dy * halfLen,
        x1: cx + dx * halfLen,
        y1: cy + dy * halfLen,
    };
}

/**
 * Computes exact logical + HiDPI export geometry for a screenshot mockup.
 */
export function computeMockupLayout(input: MockupLayoutInput): MockupLayout {
    const safeImgW = Math.max(1, Math.round(finiteOr(input.imgWidth, 1200)));
    const safeImgH = Math.max(1, Math.round(finiteOr(input.imgHeight, 750)));
    const safePad = clamp(Math.round(finiteOr(input.padding, 64)), 0, 240);
    const safeScale: 1 | 2 = input.scale === 2 ? 2 : 1;
    const safeMaxSide = clamp(Math.round(finiteOr(input.maxAutoImageSide ?? 1400, 1400)), 200, 2000);
    const chrome = getMockupChromeMetrics(input.frame);
    const preset = MOCKUP_ASPECT_PRESETS.find((p) => p.id === input.aspectId) ?? MOCKUP_ASPECT_PRESETS[0];

    let canvasWidth: number;
    let canvasHeight: number;
    let frameRect: MockupRect;
    let imageRect: MockupRect;

    if (preset.id === 'auto' || preset.width <= 0 || preset.height <= 0) {
        const longest = Math.max(safeImgW, safeImgH);
        const downscale = longest > safeMaxSide ? safeMaxSide / longest : 1;
        const drawW = Math.max(1, Math.round(safeImgW * downscale));
        const drawH = Math.max(1, Math.round(safeImgH * downscale));

        const frameW = drawW + chrome.sideBezel * 2;
        const frameH = drawH + chrome.topBar + chrome.bottomBar;

        canvasWidth = frameW + safePad * 2;
        canvasHeight = frameH + safePad * 2;
        frameRect = { x: safePad, y: safePad, width: frameW, height: frameH };
        imageRect = {
            x: frameRect.x + chrome.sideBezel,
            y: frameRect.y + chrome.topBar,
            width: drawW,
            height: drawH,
        };
    } else {
        canvasWidth = preset.width;
        canvasHeight = preset.height;

        const maxPadW = Math.max(0, Math.floor((canvasWidth - (chrome.sideBezel * 2 + 40)) / 2));
        const maxPadH = Math.max(
            0,
            Math.floor((canvasHeight - (chrome.topBar + chrome.bottomBar + 40)) / 2)
        );
        const effPad = Math.min(safePad, maxPadW, maxPadH);

        const innerAvailW = Math.max(1, canvasWidth - effPad * 2 - chrome.sideBezel * 2);
        const innerAvailH = Math.max(
            1,
            canvasHeight - effPad * 2 - chrome.topBar - chrome.bottomBar
        );

        const fitScale = Math.min(innerAvailW / safeImgW, innerAvailH / safeImgH);
        const drawW = Math.max(1, Math.min(innerAvailW, Math.round(safeImgW * fitScale)));
        const drawH = Math.max(1, Math.min(innerAvailH, Math.round(safeImgH * fitScale)));

        const frameW = drawW + chrome.sideBezel * 2;
        const frameH = drawH + chrome.topBar + chrome.bottomBar;
        const fx = Math.round((canvasWidth - frameW) / 2);
        const fy = Math.round((canvasHeight - frameH) / 2);

        frameRect = { x: fx, y: fy, width: frameW, height: frameH };
        imageRect = {
            x: fx + chrome.sideBezel,
            y: fy + chrome.topBar,
            width: drawW,
            height: drawH,
        };
    }

    const maxInnerRadius = Math.floor(Math.min(imageRect.width, imageRect.height) / 2);
    const effectiveRadius = clamp(
        Math.round(finiteOr(input.borderRadius, 12)),
        0,
        Math.min(48, maxInnerRadius)
    );
    const outerRadius = Math.min(
        effectiveRadius + chrome.outerRadiusOffset,
        Math.floor(Math.min(frameRect.width, frameRect.height) / 2)
    );

    return {
        canvasWidth,
        canvasHeight,
        exportWidth: canvasWidth * safeScale,
        exportHeight: canvasHeight * safeScale,
        scale: safeScale,
        chrome,
        frameRect,
        imageRect,
        effectiveRadius,
        outerRadius,
    };
}

/**
 * Traces a rounded rectangle path with optional per-corner radii (zero dependency on ctx.roundRect).
 */
export function traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radii: number | { tl: number; tr: number; br: number; bl: number }
): void {
    const maxR = Math.max(0, Math.min(w, h) / 2);
    const r =
        typeof radii === 'number'
            ? {
                  tl: clamp(radii, 0, maxR),
                  tr: clamp(radii, 0, maxR),
                  br: clamp(radii, 0, maxR),
                  bl: clamp(radii, 0, maxR),
              }
            : {
                  tl: clamp(radii.tl, 0, maxR),
                  tr: clamp(radii.tr, 0, maxR),
                  br: clamp(radii.br, 0, maxR),
                  bl: clamp(radii.bl, 0, maxR),
              };

    ctx.beginPath();
    ctx.moveTo(x + r.tl, y);
    ctx.lineTo(x + w - r.tr, y);
    if (r.tr > 0) ctx.quadraticCurveTo(x + w, y, x + w, y + r.tr);
    ctx.lineTo(x + w, y + h - r.br);
    if (r.br > 0) ctx.quadraticCurveTo(x + w, y + h, x + w - r.br, y + h);
    ctx.lineTo(x + r.bl, y + h);
    if (r.bl > 0) ctx.quadraticCurveTo(x, y + h, x, y + h - r.bl);
    ctx.lineTo(x, y + r.tl);
    if (r.tl > 0) ctx.quadraticCurveTo(x, y, x + r.tl, y);
    ctx.closePath();
}

const CANVAS_FONT_STACK =
    "'IBM Plex Sans Arabic', 'Cairo', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

/**
 * Renders the full screenshot mockup onto the provided canvas at 1x or 2x HiDPI resolution.
 */
export function renderMockupToCanvas(
    canvas: HTMLCanvasElement,
    sourceImg: CanvasImageSource,
    imgWidth: number,
    imgHeight: number,
    options: MockupRenderOptions
): MockupLayout {
    const layout = computeMockupLayout({
        imgWidth,
        imgHeight,
        aspectId: options.aspectId,
        padding: options.padding,
        frame: options.frame,
        borderRadius: options.borderRadius,
        scale: options.scale,
    });

    canvas.width = layout.exportWidth;
    canvas.height = layout.exportHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return layout;

    ctx.setTransform(layout.scale, 0, 0, layout.scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // 1. Background fill
    if (options.background.kind === 'solid') {
        ctx.fillStyle = options.background.colorStart || '#111827';
        ctx.fillRect(0, 0, layout.canvasWidth, layout.canvasHeight);
    } else {
        const coords = computeLinearGradientCoords(
            layout.canvasWidth,
            layout.canvasHeight,
            options.background.angleDeg
        );
        const grad = ctx.createLinearGradient(coords.x0, coords.y0, coords.x1, coords.y1);
        grad.addColorStop(0, options.background.colorStart || '#0D9488');
        if (options.background.colorMid) {
            grad.addColorStop(0.5, options.background.colorMid);
        }
        grad.addColorStop(1, options.background.colorEnd || '#1E3A8A');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, layout.canvasWidth, layout.canvasHeight);
    }

    const { frameRect, imageRect, effectiveRadius, outerRadius, chrome } = layout;
    const shadowIntensity = clamp(options.shadowIntensity, 0, 100);

    // 2. Drop shadow pass
    if (shadowIntensity > 0) {
        ctx.save();
        ctx.shadowColor = `rgba(0, 0, 0, ${(0.12 + shadowIntensity * 0.0042).toFixed(3)})`;
        ctx.shadowBlur = 12 + shadowIntensity * 0.65;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 6 + shadowIntensity * 0.35;
        traceRoundedRect(
            ctx,
            frameRect.x,
            frameRect.y,
            frameRect.width,
            frameRect.height,
            outerRadius
        );
        ctx.fillStyle =
            options.frame === 'glass-border' ? 'rgba(15, 23, 42, 0.25)' : '#0F172A';
        ctx.fill();
        ctx.restore();
    }

    // 3. Frame chrome background & controls
    const isBrowserFrame =
        options.frame === 'macos-light' ||
        options.frame === 'macos-dark' ||
        options.frame === 'windows';

    if (options.frame === 'macos-light' || options.frame === 'macos-dark') {
        const isDark = options.frame === 'macos-dark';
        ctx.save();
        traceRoundedRect(
            ctx,
            frameRect.x,
            frameRect.y,
            frameRect.width,
            frameRect.height,
            outerRadius
        );
        ctx.clip();

        // Title bar
        ctx.fillStyle = isDark ? '#1F2937' : '#F3F4F6';
        ctx.fillRect(frameRect.x, frameRect.y, frameRect.width, chrome.topBar);

        // Title bar bottom divider
        ctx.fillStyle = isDark ? '#374151' : '#E5E7EB';
        ctx.fillRect(frameRect.x, frameRect.y + chrome.topBar - 1, frameRect.width, 1);

        // macOS traffic lights
        const dotY = frameRect.y + chrome.topBar / 2;
        const dots = ['#FF5F56', '#FFBD2E', '#27C93F'];
        for (let i = 0; i < dots.length; i++) {
            ctx.beginPath();
            ctx.arc(frameRect.x + 18 + i * 18, dotY, 5.5, 0, Math.PI * 2);
            ctx.fillStyle = dots[i];
            ctx.fill();
        }

        // Optional URL bar pill
        const trimmedUrl = options.urlText.trim();
        if (trimmedUrl && frameRect.width >= 240) {
            const pillW = Math.min(frameRect.width - 150, 360);
            const pillH = 22;
            const pillX = frameRect.x + (frameRect.width - pillW) / 2;
            const pillY = frameRect.y + (chrome.topBar - pillH) / 2;
            traceRoundedRect(ctx, pillX, pillY, pillW, pillH, 6);
            ctx.fillStyle = isDark ? '#111827' : '#FFFFFF';
            ctx.fill();
            ctx.strokeStyle = isDark ? '#374151' : '#E5E7EB';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.rect(pillX + 8, pillY, pillW - 16, pillH);
            ctx.clip();
            ctx.fillStyle = isDark ? '#9CA3AF' : '#64748B';
            ctx.font = `500 11px ${CANVAS_FONT_STACK}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.direction = 'ltr';
            ctx.fillText(trimmedUrl, pillX + pillW / 2, pillY + pillH / 2 + 0.5);
            ctx.restore();
        }

        ctx.restore();
    } else if (options.frame === 'windows') {
        ctx.save();
        traceRoundedRect(
            ctx,
            frameRect.x,
            frameRect.y,
            frameRect.width,
            frameRect.height,
            outerRadius
        );
        ctx.clip();

        ctx.fillStyle = '#F8FAFC';
        ctx.fillRect(frameRect.x, frameRect.y, frameRect.width, chrome.topBar);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(frameRect.x, frameRect.y + chrome.topBar - 1, frameRect.width, 1);

        // Windows right-side controls (-, [], x)
        const midY = frameRect.y + chrome.topBar / 2;
        const rightEdge = frameRect.x + frameRect.width;
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.4;
        // Minimize
        ctx.beginPath();
        ctx.moveTo(rightEdge - 86, midY);
        ctx.lineTo(rightEdge - 76, midY);
        ctx.stroke();
        // Maximize
        ctx.strokeRect(rightEdge - 56, midY - 4.5, 9, 9);
        // Close
        ctx.beginPath();
        ctx.moveTo(rightEdge - 26, midY - 4.5);
        ctx.lineTo(rightEdge - 17, midY + 4.5);
        ctx.moveTo(rightEdge - 17, midY - 4.5);
        ctx.lineTo(rightEdge - 26, midY + 4.5);
        ctx.stroke();

        // Optional URL/title bar on left
        const trimmedUrl = options.urlText.trim();
        if (trimmedUrl && frameRect.width >= 220) {
            const pillW = Math.min(frameRect.width - 130, 340);
            const pillH = 22;
            const pillX = frameRect.x + 14;
            const pillY = frameRect.y + (chrome.topBar - pillH) / 2;
            traceRoundedRect(ctx, pillX, pillY, pillW, pillH, 5);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
            ctx.strokeStyle = '#CBD5E1';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.save();
            ctx.beginPath();
            ctx.rect(pillX + 8, pillY, pillW - 16, pillH);
            ctx.clip();
            ctx.fillStyle = '#475569';
            ctx.font = `500 11px ${CANVAS_FONT_STACK}`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.direction = 'ltr';
            ctx.fillText(trimmedUrl, pillX + 10, pillY + pillH / 2 + 0.5);
            ctx.restore();
        }
        ctx.restore();
    } else if (options.frame === 'phone-frame') {
        ctx.save();
        traceRoundedRect(
            ctx,
            frameRect.x,
            frameRect.y,
            frameRect.width,
            frameRect.height,
            outerRadius
        );
        ctx.fillStyle = '#0F172A';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Dynamic Island notch
        const notchW = Math.min(96, Math.max(44, frameRect.width * 0.28));
        const notchH = 12;
        const notchX = frameRect.x + (frameRect.width - notchW) / 2;
        const notchY = frameRect.y + (chrome.topBar - notchH) / 2;
        traceRoundedRect(ctx, notchX, notchY, notchW, notchH, 6);
        ctx.fillStyle = '#020617';
        ctx.fill();

        // Home indicator bar
        const homeW = Math.min(110, Math.max(48, frameRect.width * 0.32));
        const homeH = 4;
        const homeX = frameRect.x + (frameRect.width - homeW) / 2;
        const homeY = frameRect.y + frameRect.height - chrome.bottomBar / 2 - homeH / 2;
        traceRoundedRect(ctx, homeX, homeY, homeW, homeH, 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fill();
        ctx.restore();
    } else if (options.frame === 'glass-border') {
        ctx.save();
        traceRoundedRect(
            ctx,
            frameRect.x,
            frameRect.y,
            frameRect.width,
            frameRect.height,
            outerRadius
        );
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
    }

    // 4. Screenshot clipped draw
    ctx.save();
    traceRoundedRect(
        ctx,
        imageRect.x,
        imageRect.y,
        imageRect.width,
        imageRect.height,
        isBrowserFrame
            ? { tl: 0, tr: 0, br: effectiveRadius, bl: effectiveRadius }
            : effectiveRadius
    );
    ctx.clip();
    ctx.drawImage(sourceImg, imageRect.x, imageRect.y, imageRect.width, imageRect.height);
    ctx.restore();

    // Crisp hairline border on browser frames
    if (isBrowserFrame) {
        ctx.save();
        traceRoundedRect(
            ctx,
            frameRect.x,
            frameRect.y,
            frameRect.width,
            frameRect.height,
            outerRadius
        );
        ctx.strokeStyle =
            options.frame === 'macos-dark'
                ? 'rgba(255, 255, 255, 0.14)'
                : 'rgba(15, 23, 42, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }

    return layout;
}
