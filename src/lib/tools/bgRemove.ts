/**
 * Pure TypeScript RGBA & Alpha-Mask Processing Engine for `img-bg-remove`.
 * Zero DOM/Canvas/ONNX imports — 100% deterministic and Vitest-testable.
 */

export const U2NET_INPUT_SIZE = 320;
export const IMAGENET_MEAN = [0.485, 0.456, 0.406] as const;
export const IMAGENET_STD = [0.229, 0.224, 0.225] as const;

export interface RgbColor {
    r: number; // 0..255
    g: number; // 0..255
    b: number; // 0..255
}

export interface PostprocessMaskOptions {
    /** Contrast matte low cutoff (0..1, default 0.05). */
    lowCut?: number;
    /** Contrast matte high cutoff (0..1, default 0.95). */
    highCut?: number;
    /** Optional feather radius applied after upsampling (0..8, default 0). */
    featherRadius?: number;
}

export interface MagicWandOptions {
    /** Color tolerance 0..100 (mapped to perceptual RGB distance). */
    tolerance: number;
    /** Seed points in pixel coords. If omitted or empty, uses the 4 image corners. */
    seeds?: ReadonlyArray<{ x: number; y: number }>;
    /** Soft edge transition width in tolerance units (0..40, default 10). */
    softness?: number;
    /** Existing alpha mask to refine. If omitted, starts fully opaque (255). */
    baseMask?: Uint8ClampedArray;
}

export interface ChromaKeyOptions {
    targetColor: RgbColor;
    /** Color tolerance 0..100. */
    tolerance: number;
    /** Soft ramp width (0..40, default 12) for smooth edge falloff. */
    softness?: number;
    /** Optional existing alpha mask to combine with via min(). */
    baseMask?: Uint8ClampedArray;
}

export type BrushMode = 'erase' | 'restore' | 'feather';

export interface BrushStroke {
    mode: BrushMode;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    /** Brush radius in image pixels (>= 1). */
    radius: number;
    /** Edge hardness 0..1 (1 = hard circle, 0 = soft radial falloff; default 0.65). */
    hardness?: number;
    /** Opacity/strength 0..1 (default 1.0). */
    strength?: number;
}

export type BgReplacement =
    | { kind: 'transparent' }
    | { kind: 'solid'; color: RgbColor }
    | { kind: 'gradient'; from: RgbColor; to: RgbColor; angleDeg?: number };

export interface AlphaMaskStats {
    totalPixels: number;
    transparentPixels: number; // alpha < 16
    opaquePixels: number; // alpha > 239
    semiTransparentPixels: number;
    foregroundRatio: number; // 0..1
}

export interface MaskHistoryState {
    snapshots: Uint8ClampedArray[];
    index: number;
    maxSnapshots: number;
}

function clamp(value: number, min: number, max: number): number {
    if (!Number.isFinite(value)) return min;
    return value < min ? min : value > max ? max : value;
}

/**
 * Validates that RGBA buffer and dimensions are consistent positive integers.
 */
export function validateRgbaDimensions(
    rgba: Uint8ClampedArray,
    width: number,
    height: number
): void {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
        throw new Error(`Invalid image dimensions: ${width}x${height}`);
    }
    const expected = width * height * 4;
    if (rgba.length < expected) {
        throw new Error(`RGBA buffer too small: got ${rgba.length}, expected at least ${expected}`);
    }
}

/**
 * Validates that an alpha mask matches width * height.
 */
export function validateMaskDimensions(
    mask: Uint8ClampedArray,
    width: number,
    height: number
): void {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
        throw new Error(`Invalid mask dimensions: ${width}x${height}`);
    }
    const expected = width * height;
    if (mask.length < expected) {
        throw new Error(`Mask buffer too small: got ${mask.length}, expected at least ${expected}`);
    }
}

/**
 * Parses #RGB or #RRGGBB hex string into RgbColor with safe white fallback.
 */
export function hexToRgb(hex: string): RgbColor {
    const cleaned = (hex || '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
        return {
            r: parseInt(cleaned[0] + cleaned[0], 16),
            g: parseInt(cleaned[1] + cleaned[1], 16),
            b: parseInt(cleaned[2] + cleaned[2], 16),
        };
    }
    if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
        return {
            r: parseInt(cleaned.slice(0, 2), 16),
            g: parseInt(cleaned.slice(2, 4), 16),
            b: parseInt(cleaned.slice(4, 6), 16),
        };
    }
    return { r: 255, g: 255, b: 255 };
}

/**
 * Converts RgbColor into an uppercase #RRGGBB hex string.
 */
export function rgbToHex(color: RgbColor): string {
    const toHex = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
    return `#${toHex(color.r)}${toHex(color.g)}${toHex(color.b)}`.toUpperCase();
}

/**
 * Safely samples an RGB pixel from an RGBA buffer with clamped coordinates.
 */
export function sampleRgbaColor(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    x: number,
    y: number
): RgbColor {
    validateRgbaDimensions(rgba, width, height);
    const cx = clamp(Math.round(x), 0, width - 1);
    const cy = clamp(Math.round(y), 0, height - 1);
    const off = (cy * width + cx) * 4;
    return {
        r: rgba[off],
        g: rgba[off + 1],
        b: rgba[off + 2],
    };
}

/**
 * Perceptual Redmean-weighted RGB color distance normalized to [0, 255].
 */
export function colorDistanceWeighted(
    r1: number,
    g1: number,
    b1: number,
    r2: number,
    g2: number,
    b2: number
): number {
    const rmean = (r1 + r2) * 0.5;
    const dr = r1 - r2;
    const dg = g1 - g2;
    const db = b1 - b2;
    const weightedSq =
        ((512 + rmean) * dr * dr) / 256 +
        4 * dg * dg +
        ((767 - rmean) * db * db) / 256;
    // Max possible distance (black <-> white): sqrt((512+127.5)/256*255^2 + 4*255^2 + (767-127.5)/256*255^2) = sqrt(9*255^2) = 765
    return Math.min(255, (Math.sqrt(Math.max(0, weightedSq)) * 255) / 765);
}

/**
 * Preprocesses RGBA image into U2-Net-P NCHW Float32 tensor [1, 3, size, size]
 * using bilinear resampling, white-matte compositing for alpha, and ImageNet normalization.
 */
export function preprocessU2NetInput(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    size = U2NET_INPUT_SIZE
): Float32Array {
    validateRgbaDimensions(rgba, width, height);
    if (!Number.isInteger(size) || size <= 0) {
        throw new Error(`Invalid U2-Net input size: ${size}`);
    }

    const plane = size * size;
    const out = new Float32Array(3 * plane);
    const meanR = IMAGENET_MEAN[0];
    const meanG = IMAGENET_MEAN[1];
    const meanB = IMAGENET_MEAN[2];
    const invStdR = 1 / IMAGENET_STD[0];
    const invStdG = 1 / IMAGENET_STD[1];
    const invStdB = 1 / IMAGENET_STD[2];

    const maxX = width - 1;
    const maxY = height - 1;

    for (let y = 0; y < size; y++) {
        const srcY = clamp(((y + 0.5) * height) / size - 0.5, 0, maxY);
        const y0 = Math.floor(srcY);
        const y1 = Math.min(maxY, y0 + 1);
        const wy = srcY - y0;
        const wy0 = 1 - wy;
        const row0 = y0 * width;
        const row1 = y1 * width;

        for (let x = 0; x < size; x++) {
            const srcX = clamp(((x + 0.5) * width) / size - 0.5, 0, maxX);
            const x0 = Math.floor(srcX);
            const x1 = Math.min(maxX, x0 + 1);
            const wx = srcX - x0;
            const wx0 = 1 - wx;

            const w00 = wx0 * wy0;
            const w10 = wx * wy0;
            const w01 = wx0 * wy;
            const w11 = wx * wy;

            const o00 = (row0 + x0) * 4;
            const o10 = (row0 + x1) * 4;
            const o01 = (row1 + x0) * 4;
            const o11 = (row1 + x1) * 4;

            // Composite each sample over white matte before bilinear blend
            const sampleChannel = (offset: number, ch: number): number => {
                const a = rgba[offset + 3] / 255;
                return rgba[offset + ch] * a + 255 * (1 - a);
            };

            const r =
                sampleChannel(o00, 0) * w00 +
                sampleChannel(o10, 0) * w10 +
                sampleChannel(o01, 0) * w01 +
                sampleChannel(o11, 0) * w11;
            const g =
                sampleChannel(o00, 1) * w00 +
                sampleChannel(o10, 1) * w10 +
                sampleChannel(o01, 1) * w01 +
                sampleChannel(o11, 1) * w11;
            const b =
                sampleChannel(o00, 2) * w00 +
                sampleChannel(o10, 2) * w10 +
                sampleChannel(o01, 2) * w01 +
                sampleChannel(o11, 2) * w11;

            const idx = y * size + x;
            out[idx] = (r / 255 - meanR) * invStdR;
            out[plane + idx] = (g / 255 - meanG) * invStdG;
            out[2 * plane + idx] = (b / 255 - meanB) * invStdB;
        }
    }

    return out;
}

/**
 * Post-processes U2-Net raw saliency logits into a target-resolution alpha mask (0..255):
 * min-max normalization with flat-mask zero-division safety, optional contrast smoothstep,
 * bilinear upsampling, and optional separable edge feathering.
 */
export function postprocessU2NetMask(
    rawMask: Float32Array | ArrayLike<number>,
    maskW: number,
    maskH: number,
    targetW: number,
    targetH: number,
    options?: PostprocessMaskOptions
): Uint8ClampedArray {
    if (
        !Number.isInteger(maskW) ||
        !Number.isInteger(maskH) ||
        maskW <= 0 ||
        maskH <= 0 ||
        !Number.isInteger(targetW) ||
        !Number.isInteger(targetH) ||
        targetW <= 0 ||
        targetH <= 0
    ) {
        throw new Error(`Invalid mask resize dimensions: ${maskW}x${maskH} -> ${targetW}x${targetH}`);
    }
    const maskPixels = maskW * maskH;
    if (rawMask.length < maskPixels) {
        throw new Error(`Raw mask buffer too small: got ${rawMask.length}, expected ${maskPixels}`);
    }

    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let i = 0; i < maskPixels; i++) {
        const raw = rawMask[i];
        const v = Number.isFinite(raw) ? raw : 0;
        if (v < minVal) minVal = v;
        if (v > maxVal) maxVal = v;
    }

    const out = new Uint8ClampedArray(targetW * targetH);
    const span = maxVal - minVal;
    if (!Number.isFinite(span) || span < 1e-6) {
        out.fill(Number.isFinite(maxVal) && maxVal >= 0.5 ? 255 : 0);
        return out;
    }

    const lowCut = clamp(options?.lowCut ?? 0.05, 0, 0.49);
    const highCut = clamp(options?.highCut ?? 0.95, lowCut + 0.02, 1);
    const cutSpan = highCut - lowCut;

    const norm = new Float32Array(maskPixels);
    for (let i = 0; i < maskPixels; i++) {
        const raw = rawMask[i];
        const v = Number.isFinite(raw) ? raw : 0;
        const n = (v - minVal) / span;
        const t = clamp((n - lowCut) / cutSpan, 0, 1);
        norm[i] = t * t * (3 - 2 * t);
    }

    const maxMX = maskW - 1;
    const maxMY = maskH - 1;

    for (let y = 0; y < targetH; y++) {
        const srcY = clamp(((y + 0.5) * maskH) / targetH - 0.5, 0, maxMY);
        const y0 = Math.floor(srcY);
        const y1 = Math.min(maxMY, y0 + 1);
        const wy = srcY - y0;
        const wy0 = 1 - wy;
        const row0 = y0 * maskW;
        const row1 = y1 * maskW;

        for (let x = 0; x < targetW; x++) {
            const srcX = clamp(((x + 0.5) * maskW) / targetW - 0.5, 0, maxMX);
            const x0 = Math.floor(srcX);
            const x1 = Math.min(maxMX, x0 + 1);
            const wx = srcX - x0;
            const wx0 = 1 - wx;

            const interp =
                norm[row0 + x0] * wx0 * wy0 +
                norm[row0 + x1] * wx * wy0 +
                norm[row1 + x0] * wx0 * wy +
                norm[row1 + x1] * wx * wy;

            out[y * targetW + x] = Math.round(clamp(interp, 0, 1) * 255);
        }
    }

    const featherRadius = options?.featherRadius ?? 0;
    return featherRadius > 0 ? featherAlphaMask(out, targetW, targetH, featherRadius) : out;
}

/**
 * Iterative typed-array 4-neighbor BFS Magic Wand flood-fill from 4 corners or custom seed points.
 * Zero recursion (safe for 4K images), with optional anti-aliased boundary feather band.
 */
export function magicWandFloodFill(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    options: MagicWandOptions
): Uint8ClampedArray {
    validateRgbaDimensions(rgba, width, height);
    const pixelCount = width * height;
    const hasBaseMask = Boolean(options.baseMask && options.baseMask.length >= pixelCount);
    const mask = new Uint8ClampedArray(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
        const baseAlpha = hasBaseMask ? options.baseMask![i] : 255;
        const srcAlpha = rgba[i * 4 + 3];
        mask[i] = srcAlpha < baseAlpha ? srcAlpha : baseAlpha;
    }

    const rawSeeds: ReadonlyArray<{ x: number; y: number }> =
        options.seeds && options.seeds.length > 0
            ? options.seeds
            : [
                  { x: 0, y: 0 },
                  { x: width - 1, y: 0 },
                  { x: 0, y: height - 1 },
                  { x: width - 1, y: height - 1 },
              ];

    const hardThresh = (clamp(options.tolerance, 0, 100) / 100) * 200;
    const softBand = (clamp(options.softness ?? 10, 0, 40) / 100) * 80;

    const queue = new Int32Array(pixelCount);
    const visited = new Uint8Array(pixelCount);
    const seenSeedIndices = new Set<number>();

    for (let s = 0; s < rawSeeds.length; s++) {
        const sx = clamp(Math.round(rawSeeds[s].x), 0, width - 1);
        const sy = clamp(Math.round(rawSeeds[s].y), 0, height - 1);
        const seedIdx = sy * width + sx;
        if (seenSeedIndices.has(seedIdx)) continue;
        seenSeedIndices.add(seedIdx);

        const seedOff = seedIdx * 4;
        if (rgba[seedOff + 3] < 16) continue;

        const sr = rgba[seedOff];
        const sg = rgba[seedOff + 1];
        const sb = rgba[seedOff + 2];

        // Reset visited per distinct seed so independent clicks can flood cleanly
        visited.fill(0);
        let head = 0;
        let tail = 0;
        visited[seedIdx] = 1;
        queue[tail++] = seedIdx;

        while (head < tail) {
            const p = queue[head++];
            const off = p * 4;
            const d = colorDistanceWeighted(rgba[off], rgba[off + 1], rgba[off + 2], sr, sg, sb);

            if (d <= hardThresh) {
                mask[p] = 0;
                const px = p % width;
                const py = (p - px) / width;

                if (px > 0) {
                    const left = p - 1;
                    if (!visited[left]) {
                        visited[left] = 1;
                        queue[tail++] = left;
                    }
                }
                if (px + 1 < width) {
                    const right = p + 1;
                    if (!visited[right]) {
                        visited[right] = 1;
                        queue[tail++] = right;
                    }
                }
                if (py > 0) {
                    const up = p - width;
                    if (!visited[up]) {
                        visited[up] = 1;
                        queue[tail++] = up;
                    }
                }
                if (py + 1 < height) {
                    const down = p + width;
                    if (!visited[down]) {
                        visited[down] = 1;
                        queue[tail++] = down;
                    }
                }
            } else if (softBand > 0 && d < hardThresh + softBand) {
                const softAlpha = Math.round(((d - hardThresh) / softBand) * 255);
                if (softAlpha < mask[p]) {
                    mask[p] = softAlpha;
                }
            }
        }
    }

    return mask;
}

/**
 * Global Chroma Key background removal with smooth linear transition band.
 */
export function chromaKeyRemove(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    options: ChromaKeyOptions
): Uint8ClampedArray {
    validateRgbaDimensions(rgba, width, height);
    const pixelCount = width * height;
    const out = new Uint8ClampedArray(pixelCount);

    const tr = clamp(options.targetColor.r, 0, 255);
    const tg = clamp(options.targetColor.g, 0, 255);
    const tb = clamp(options.targetColor.b, 0, 255);

    const hardThresh = (clamp(options.tolerance, 0, 100) / 100) * 200;
    const softBand = (clamp(options.softness ?? 12, 0, 40) / 100) * 80;
    const base =
        options.baseMask && options.baseMask.length >= pixelCount ? options.baseMask : null;

    for (let i = 0; i < pixelCount; i++) {
        const off = i * 4;
        const srcAlpha = rgba[off + 3];
        const d = colorDistanceWeighted(rgba[off], rgba[off + 1], rgba[off + 2], tr, tg, tb);
        let alpha: number;
        if (d <= hardThresh) {
            alpha = 0;
        } else if (softBand <= 0 || d >= hardThresh + softBand) {
            alpha = 255;
        } else {
            alpha = Math.round(((d - hardThresh) / softBand) * 255);
        }
        if (base !== null && base[i] < alpha) {
            alpha = base[i];
        }
        out[i] = alpha < srcAlpha ? alpha : srcAlpha;
    }

    return out;
}

/**
 * Single pass of O(W*H) separable sliding-window box blur on an alpha plane.
 */
function boxBlurPass(
    src: Uint8ClampedArray,
    width: number,
    height: number,
    radius: number
): Uint8ClampedArray {
    const tmp = new Uint8ClampedArray(width * height);
    const dst = new Uint8ClampedArray(width * height);
    const kernel = radius * 2 + 1;

    // Horizontal pass
    for (let y = 0; y < height; y++) {
        const rowOffset = y * width;
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
            const cx = k < 0 ? 0 : k >= width ? width - 1 : k;
            sum += src[rowOffset + cx];
        }
        for (let x = 0; x < width; x++) {
            tmp[rowOffset + x] = Math.round(sum / kernel);
            const leaveX = x - radius < 0 ? 0 : x - radius;
            const enterX = x + radius + 1 >= width ? width - 1 : x + radius + 1;
            sum += src[rowOffset + enterX] - src[rowOffset + leaveX];
        }
    }

    // Vertical pass
    for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) {
            const cy = k < 0 ? 0 : k >= height ? height - 1 : k;
            sum += tmp[cy * width + x];
        }
        for (let y = 0; y < height; y++) {
            dst[y * width + x] = Math.round(sum / kernel);
            const leaveY = y - radius < 0 ? 0 : y - radius;
            const enterY = y + radius + 1 >= height ? height - 1 : y + radius + 1;
            sum += tmp[enterY * width + x] - tmp[leaveY * width + x];
        }
    }

    return dst;
}

/**
 * 2-pass separable box blur for smooth Gaussian-like alpha edge feathering (0..8 px).
 */
export function featherAlphaMask(
    mask: Uint8ClampedArray,
    width: number,
    height: number,
    radiusPx: number
): Uint8ClampedArray {
    validateMaskDimensions(mask, width, height);
    const r = Math.max(0, Math.min(8, Math.round(Number.isFinite(radiusPx) ? radiusPx : 0)));
    if (r === 0) {
        return mask.slice(0, width * height);
    }
    const pass1 = boxBlurPass(mask, width, height, r);
    return boxBlurPass(pass1, width, height, r);
}

/**
 * Mutates an alpha mask in-place along an interpolated brush stroke (60fps pointer drawing).
 */
export function applyBrushStrokeInPlace(
    mask: Uint8ClampedArray,
    width: number,
    height: number,
    stroke: BrushStroke
): void {
    validateMaskDimensions(mask, width, height);
    const radius = Math.max(1, Number.isFinite(stroke.radius) ? stroke.radius : 12);
    const hardness = clamp(stroke.hardness ?? 0.65, 0, 1);
    const strength = clamp(stroke.strength ?? 1, 0, 1);
    if (strength <= 0) return;

    const fx = Number.isFinite(stroke.fromX) ? stroke.fromX : 0;
    const fy = Number.isFinite(stroke.fromY) ? stroke.fromY : 0;
    const tx = Number.isFinite(stroke.toX) ? stroke.toX : fx;
    const ty = Number.isFinite(stroke.toY) ? stroke.toY : fy;

    const dist = Math.hypot(tx - fx, ty - fy);
    const step = Math.max(1, radius * 0.25);
    const steps = dist === 0 ? 0 : Math.max(1, Math.ceil(dist / step));

    for (let s = 0; s <= steps; s++) {
        const frac = steps === 0 ? 0 : s / steps;
        const cx = fx + (tx - fx) * frac;
        const cy = fy + (ty - fy) * frac;

        const minX = Math.max(0, Math.floor(cx - radius));
        const maxX = Math.min(width - 1, Math.ceil(cx + radius));
        const minY = Math.max(0, Math.floor(cy - radius));
        const maxY = Math.min(height - 1, Math.ceil(cy + radius));
        if (minX > maxX || minY > maxY) continue;

        let localSnap: Uint8ClampedArray | null = null;
        let snapMinX = minX;
        let snapMinY = minY;
        let snapW = 0;
        if (stroke.mode === 'feather') {
            snapMinX = Math.max(0, minX - 1);
            snapMinY = Math.max(0, minY - 1);
            const snapMaxX = Math.min(width - 1, maxX + 1);
            const snapMaxY = Math.min(height - 1, maxY + 1);
            snapW = snapMaxX - snapMinX + 1;
            const snapH = snapMaxY - snapMinY + 1;
            localSnap = new Uint8ClampedArray(snapW * snapH);
            for (let sy = 0; sy < snapH; sy++) {
                const srcRow = (snapMinY + sy) * width + snapMinX;
                localSnap.set(mask.subarray(srcRow, srcRow + snapW), sy * snapW);
            }
        }

        for (let y = minY; y <= maxY; y++) {
            const dy = y - cy;
            for (let x = minX; x <= maxX; x++) {
                const dx = x - cx;
                const d = Math.hypot(dx, dy);
                if (d > radius) continue;

                const t = d / radius;
                let weight: number;
                if (t <= hardness) {
                    weight = 1;
                } else {
                    const u = (t - hardness) / Math.max(1e-4, 1 - hardness);
                    weight = 1 - u * u * (3 - 2 * u);
                }
                const eff = weight * strength;
                const idx = y * width + x;

                if (stroke.mode === 'erase') {
                    mask[idx] = Math.round(mask[idx] * (1 - eff));
                } else if (stroke.mode === 'restore') {
                    mask[idx] = Math.round(mask[idx] + (255 - mask[idx]) * eff);
                } else if (stroke.mode === 'feather' && localSnap !== null) {
                    // 3x3 symmetric neighborhood average from pre-dab snapshot
                    let sum = 0;
                    let count = 0;
                    for (let oy = -1; oy <= 1; oy++) {
                        const ny = y + oy;
                        if (ny < 0 || ny >= height) continue;
                        const ly = ny - snapMinY;
                        for (let ox = -1; ox <= 1; ox++) {
                            const nx = x + ox;
                            if (nx < 0 || nx >= width) continue;
                            const lx = nx - snapMinX;
                            sum += localSnap[ly * snapW + lx];
                            count++;
                        }
                    }
                    const avg = count > 0 ? sum / count : mask[idx];
                    mask[idx] = Math.round(mask[idx] + (avg - mask[idx]) * eff);
                }
            }
        }
    }
}

/**
 * Pure immutable variant of applyBrushStrokeInPlace returning a cloned mask.
 */
export function applyBrushStroke(
    mask: Uint8ClampedArray,
    width: number,
    height: number,
    stroke: BrushStroke
): Uint8ClampedArray {
    validateMaskDimensions(mask, width, height);
    const next = mask.slice(0, width * height);
    applyBrushStrokeInPlace(next, width, height, stroke);
    return next;
}

/**
 * Composites source RGBA pixels and alpha mask onto transparent, solid, or linear-gradient background.
 */
export function compositeWithBackground(
    rgba: Uint8ClampedArray,
    mask: Uint8ClampedArray,
    width: number,
    height: number,
    bg: BgReplacement
): Uint8ClampedArray {
    validateRgbaDimensions(rgba, width, height);
    validateMaskDimensions(mask, width, height);

    const pixelCount = width * height;
    const out = new Uint8ClampedArray(pixelCount * 4);

    if (bg.kind === 'transparent') {
        for (let i = 0; i < pixelCount; i++) {
            const off = i * 4;
            const a = Math.round((rgba[off + 3] * mask[i]) / 255);
            if (a === 0) {
                out[off] = 0;
                out[off + 1] = 0;
                out[off + 2] = 0;
                out[off + 3] = 0;
            } else {
                out[off] = rgba[off];
                out[off + 1] = rgba[off + 1];
                out[off + 2] = rgba[off + 2];
                out[off + 3] = a;
            }
        }
        return out;
    }

    if (bg.kind === 'solid') {
        const br = clamp(bg.color.r, 0, 255);
        const bgC = clamp(bg.color.g, 0, 255);
        const bb = clamp(bg.color.b, 0, 255);

        for (let i = 0; i < pixelCount; i++) {
            const off = i * 4;
            const a = (rgba[off + 3] * mask[i]) / (255 * 255);
            const invA = 1 - a;
            out[off] = Math.round(rgba[off] * a + br * invA);
            out[off + 1] = Math.round(rgba[off + 1] * a + bgC * invA);
            out[off + 2] = Math.round(rgba[off + 2] * a + bb * invA);
            out[off + 3] = 255;
        }
        return out;
    }

    // Linear gradient background
    const angleRad = (((bg.angleDeg ?? 135) - 90) * Math.PI) / 180;
    const dx = Math.cos(angleRad);
    const dy = Math.sin(angleRad);
    const maxW = Math.max(1, width - 1);
    const maxH = Math.max(1, height - 1);

    // Project normalized [-0.5, 0.5] coords onto gradient direction vector
    const halfSpan = (Math.abs(dx) + Math.abs(dy)) * 0.5 || 0.5;
    const fr = clamp(bg.from.r, 0, 255);
    const fg = clamp(bg.from.g, 0, 255);
    const fb = clamp(bg.from.b, 0, 255);
    const tr = clamp(bg.to.r, 0, 255);
    const tg = clamp(bg.to.g, 0, 255);
    const tb = clamp(bg.to.b, 0, 255);

    for (let y = 0; y < height; y++) {
        const ny = y / maxH - 0.5;
        for (let x = 0; x < width; x++) {
            const nx = x / maxW - 0.5;
            const proj = (nx * dx + ny * dy) / (2 * halfSpan) + 0.5;
            const t = clamp(proj, 0, 1);

            const br = fr + (tr - fr) * t;
            const bgC = fg + (tg - fg) * t;
            const bb = fb + (tb - fb) * t;

            const i = y * width + x;
            const off = i * 4;
            const a = (rgba[off + 3] * mask[i]) / (255 * 255);
            const invA = 1 - a;

            out[off] = Math.round(rgba[off] * a + br * invA);
            out[off + 1] = Math.round(rgba[off + 1] * a + bgC * invA);
            out[off + 2] = Math.round(rgba[off + 2] * a + bb * invA);
            out[off + 3] = 255;
        }
    }

    return out;
}

/**
 * Computes summary statistics for an alpha mask.
 */
export function computeAlphaMaskStats(mask: Uint8ClampedArray): AlphaMaskStats {
    const totalPixels = mask.length;
    if (totalPixels === 0) {
        return {
            totalPixels: 0,
            transparentPixels: 0,
            opaquePixels: 0,
            semiTransparentPixels: 0,
            foregroundRatio: 0,
        };
    }

    let transparentPixels = 0;
    let opaquePixels = 0;
    let semiTransparentPixels = 0;

    for (let i = 0; i < totalPixels; i++) {
        const a = mask[i];
        if (a < 16) transparentPixels++;
        else if (a > 239) opaquePixels++;
        else semiTransparentPixels++;
    }

    return {
        totalPixels,
        transparentPixels,
        opaquePixels,
        semiTransparentPixels,
        foregroundRatio: (opaquePixels + semiTransparentPixels * 0.5) / totalPixels,
    };
}

/**
 * Pure capped Undo/Redo history stack helpers for alpha masks (prevents aliasing via .slice()).
 */
export function createMaskHistory(initialMask: Uint8ClampedArray, maxSnapshots = 15): MaskHistoryState {
    const safeMax = Math.max(2, Math.min(50, Math.round(maxSnapshots)));
    return {
        snapshots: [initialMask.slice()],
        index: 0,
        maxSnapshots: safeMax,
    };
}

export function pushMaskHistory(state: MaskHistoryState, nextMask: Uint8ClampedArray): MaskHistoryState {
    const truncated = state.snapshots.slice(0, state.index + 1);
    truncated.push(nextMask.slice());
    const trimmed =
        truncated.length > state.maxSnapshots
            ? truncated.slice(truncated.length - state.maxSnapshots)
            : truncated;
    return {
        snapshots: trimmed,
        index: trimmed.length - 1,
        maxSnapshots: state.maxSnapshots,
    };
}

export function undoMaskHistory(state: MaskHistoryState): { state: MaskHistoryState; mask: Uint8ClampedArray | null } {
    if (state.index <= 0) return { state, mask: null };
    const nextIndex = state.index - 1;
    return {
        state: { ...state, index: nextIndex },
        mask: state.snapshots[nextIndex].slice(),
    };
}

export function redoMaskHistory(state: MaskHistoryState): { state: MaskHistoryState; mask: Uint8ClampedArray | null } {
    if (state.index >= state.snapshots.length - 1) return { state, mask: null };
    const nextIndex = state.index + 1;
    return {
        state: { ...state, index: nextIndex },
        mask: state.snapshots[nextIndex].slice(),
    };
}
