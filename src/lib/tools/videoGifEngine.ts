import { calculateDimensions } from './media';

export interface GifFrameInput {
    rgba: Uint8Array | Uint8ClampedArray;
    width: number;
    height: number;
    delayMs?: number;
}

export interface GifEncodeOptions {
    fps: number;
    /** Palette colors in [2..256], default 128 */
    maxColors?: number;
    /** 0 = loop forever, -1 = play once */
    repeat?: number;
    onProgress?: (ratio: number) => void;
    signal?: AbortSignal;
}

export const MAX_GIF_DURATION_SEC = 15;
export const MAX_GIF_FRAMES = 225;

function createAbortError(): Error {
    if (typeof DOMException !== 'undefined') {
        return new DOMException('تم إلغاء العملية', 'AbortError');
    }
    const err = new Error('تم إلغاء العملية');
    err.name = 'AbortError';
    return err;
}

function toEvenDim(value: number): number {
    return Math.max(2, Math.floor(value / 2) * 2);
}

/**
 * Computes aspect-locked output dimensions (even integers >= 2) using calculateDimensions().
 */
export function computeGifDimensions(
    videoWidth: number,
    videoHeight: number,
    targetWidth: number
): { width: number; height: number } {
    const MAX_DIM = 1920;
    const MAX_PIXELS = 2_073_600; // 1920 x 1080
    const safeVideoW = Number.isFinite(videoWidth) && videoWidth > 0 ? Math.round(videoWidth) : 320;
    const safeVideoH = Number.isFinite(videoHeight) && videoHeight > 0 ? Math.round(videoHeight) : 240;
    const requestedW =
        Number.isFinite(targetWidth) && targetWidth > 0 ? Math.round(targetWidth) : safeVideoW;
    const boundedTargetW = Math.max(2, Math.min(MAX_DIM, Math.min(requestedW, safeVideoW)));

    const resized = calculateDimensions(safeVideoW, safeVideoH, boundedTargetW, undefined, MAX_DIM);
    let outW = Math.max(2, resized.width);
    let outH = Math.max(2, resized.height);

    if (outH > MAX_DIM) {
        const scale = MAX_DIM / outH;
        outW = Math.max(2, outW * scale);
        outH = MAX_DIM;
    }

    if (outW * outH > MAX_PIXELS) {
        const scale = Math.sqrt(MAX_PIXELS / (outW * outH));
        outW = Math.max(2, outW * scale);
        outH = Math.max(2, outH * scale);
    }

    return {
        width: Math.min(MAX_DIM, toEvenDim(outW)),
        height: Math.min(MAX_DIM, toEvenDim(outH)),
    };
}

/**
 * Clamps [startSec, endSec] safely within [0, durationSec] and maxDurationSec (default 15s for GIF).
 * Resilient against NaN, Infinity, or inverted ranges.
 */
export function clampVideoRange(
    startSec: number,
    endSec: number,
    durationSec: number,
    maxDurationSec: number = MAX_GIF_DURATION_SEC
): { startSec: number; endSec: number; durationSec: number } {
    const safeMaxSpan =
        Number.isFinite(maxDurationSec) && maxDurationSec > 0
            ? maxDurationSec
            : MAX_GIF_DURATION_SEC;

    const finiteDuration =
        Number.isFinite(durationSec) && durationSec > 0
            ? durationSec
            : Math.min(safeMaxSpan, Number.isFinite(endSec) && endSec > 0 ? endSec : 5);

    const rawStart = Number.isFinite(startSec) && startSec >= 0 ? startSec : 0;
    let clampedStart = Math.min(rawStart, Math.max(0, finiteDuration - 0.1));
    if (!Number.isFinite(clampedStart) || clampedStart < 0) clampedStart = 0;

    const rawEnd =
        Number.isFinite(endSec) && endSec > 0
            ? endSec
            : Math.min(finiteDuration, clampedStart + safeMaxSpan);

    let clampedEnd = Math.min(finiteDuration, rawEnd);
    if (clampedEnd <= clampedStart) {
        clampedEnd = Math.min(finiteDuration, clampedStart + Math.min(1, safeMaxSpan));
    }
    if (clampedEnd - clampedStart > safeMaxSpan) {
        clampedEnd = Math.min(finiteDuration, clampedStart + safeMaxSpan);
    }

    const span = Math.max(0, Number((clampedEnd - clampedStart).toFixed(3)));
    return {
        startSec: Number(clampedStart.toFixed(3)),
        endSec: Number(clampedEnd.toFixed(3)),
        durationSec: span,
    };
}

/**
 * Generates deterministic frame sample timestamps in seconds within [startSec, endSec]
 * at `fps`, strictly capped at `maxFrames` (default 225).
 */
export function computeFrameTimestamps(
    startSec: number,
    endSec: number,
    fps: number,
    maxFrames: number = MAX_GIF_FRAMES
): number[] {
    const safeStart = Number.isFinite(startSec) && startSec >= 0 ? startSec : 0;
    const safeEnd = Number.isFinite(endSec) && endSec > safeStart ? endSec : safeStart;
    const safeFps = Number.isFinite(fps) ? Math.max(1, Math.min(30, fps)) : 10;
    const safeMax = Number.isFinite(maxFrames) ? Math.max(1, Math.min(MAX_GIF_FRAMES, Math.floor(maxFrames))) : MAX_GIF_FRAMES;

    const span = safeEnd - safeStart;
    if (span <= 0) {
        return [Number(safeStart.toFixed(4))];
    }

    const step = 1 / safeFps;
    const estimatedCount = Math.max(1, Math.ceil(span * safeFps));
    const count = Math.min(safeMax, estimatedCount);
    const timestamps: number[] = [];

    for (let i = 0; i < count; i += 1) {
        const t = safeStart + i * step;
        if (i > 0 && t > safeEnd - 0.0005) break;
        timestamps.push(Number(Math.min(safeEnd, t).toFixed(4)));
    }

    if (timestamps.length === 0) {
        timestamps.push(Number(safeStart.toFixed(4)));
    }
    return timestamps;
}

/**
 * Converts FPS into GIF frame delay in milliseconds (gifenc converts internally to 1/100s).
 */
export function fpsToDelayMs(fps: number): number {
    const safeFps = Number.isFinite(fps) && fps > 0 ? Math.max(1, Math.min(50, fps)) : 10;
    return Math.max(20, Math.round(1000 / safeFps));
}

async function loadGifenc() {
    const mod = await import('gifenc');
    const GIFEncoder = mod.GIFEncoder ?? mod.default?.GIFEncoder;
    const quantize = mod.quantize ?? mod.default?.quantize;
    const applyPalette = mod.applyPalette ?? mod.default?.applyPalette;
    if (!GIFEncoder || !quantize || !applyPalette) {
        throw new Error('تعذر تحميل مُرمّز GIF المحلي');
    }
    return { GIFEncoder, quantize, applyPalette };
}

function ensureZeroOffsetRgba(
    rgba: Uint8Array | Uint8ClampedArray,
    expectedLength: number
): Uint8Array {
    if (rgba.byteLength < expectedLength) {
        throw new Error('أبعاد إطار الصورة غير متطابقة مع بيانات RGBA');
    }
    if (
        rgba.byteOffset === 0 &&
        rgba.byteLength === expectedLength &&
        rgba.buffer.byteLength === expectedLength
    ) {
        return rgba instanceof Uint8Array
            ? rgba
            : new Uint8Array(rgba.buffer, 0, expectedLength);
    }
    const copy = new Uint8Array(expectedLength);
    copy.set(rgba.subarray(0, expectedLength));
    return copy;
}

/**
 * Pure RGBA frames -> valid GIF89a binary Uint8Array using lazy `gifenc`.
 */
export async function encodeRgbaFramesToGif(
    frames: readonly GifFrameInput[],
    options: GifEncodeOptions
): Promise<Uint8Array> {
    if (options.signal?.aborted) {
        throw createAbortError();
    }
    if (frames.length === 0) {
        throw new Error('لا توجد إطارات متاحة لإنشاء ملف GIF');
    }

    const maxColors = Math.max(
        2,
        Math.min(256, Math.round(Number.isFinite(options.maxColors) ? (options.maxColors ?? 128) : 128))
    );
    const defaultDelayMs = fpsToDelayMs(options.fps);
    const repeat = options.repeat ?? 0;

    const { GIFEncoder, quantize, applyPalette } = await loadGifenc();
    if (options.signal?.aborted) {
        throw createAbortError();
    }

    const gif = GIFEncoder();

    for (let i = 0; i < frames.length; i += 1) {
        if (options.signal?.aborted) {
            throw createAbortError();
        }
        const frame = frames[i];
        if (
            !Number.isFinite(frame.width) ||
            frame.width <= 0 ||
            !Number.isFinite(frame.height) ||
            frame.height <= 0
        ) {
            throw new Error('أبعاد إطار الصورة غير صالحة لإنشاء ملف GIF');
        }
        const width = Math.round(frame.width);
        const height = Math.round(frame.height);
        if (width < 1 || height < 1) {
            throw new Error('أبعاد إطار الصورة غير صالحة لإنشاء ملف GIF');
        }
        const rgba = ensureZeroOffsetRgba(frame.rgba, width * height * 4);

        const palette = quantize(rgba, maxColors, { format: 'rgb565' });
        const index = applyPalette(rgba, palette, 'rgb565');
        const delay =
            typeof frame.delayMs === 'number' && Number.isFinite(frame.delayMs) && frame.delayMs >= 20
                ? Math.round(frame.delayMs)
                : defaultDelayMs;

        gif.writeFrame(index, width, height, {
            palette,
            delay,
            repeat: i === 0 ? repeat : undefined,
        });

        options.onProgress?.((i + 1) / frames.length);
        if ((i + 1) % 4 === 0 && i + 1 < frames.length) {
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
    }

    gif.finish();
    return new Uint8Array(gif.bytes());
}

export function buildVideoOutputFilename(originalName: string, ext: string, suffix?: string): string {
    const trimmed = (originalName || 'video').trim();
    const lastDot = trimmed.lastIndexOf('.');
    const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
    const safeBase = base.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'video';
    const cleanExt = ext.replace(/^\.+/, '').trim() || 'gif';
    const cleanSuffix = suffix ? `_${suffix}` : '';
    return `${safeBase}${cleanSuffix}.${cleanExt}`;
}
