import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
    IMAGENET_MEAN,
    IMAGENET_STD,
    U2NET_INPUT_SIZE,
    applyBrushStroke,
    chromaKeyRemove,
    colorDistanceWeighted,
    compositeWithBackground,
    computeAlphaMaskStats,
    createMaskHistory,
    featherAlphaMask,
    hexToRgb,
    magicWandFloodFill,
    postprocessU2NetMask,
    preprocessU2NetInput,
    pushMaskHistory,
    redoMaskHistory,
    rgbToHex,
    sampleRgbaColor,
    undoMaskHistory,
    validateRgbaDimensions,
} from './bgRemove';
import {
    BG_REMOVE_ASSET_BASE,
    BG_REMOVE_MODEL_URL,
    BG_REMOVE_WASM_CONFIG,
    BG_REMOVE_WASM_URL,
    supportsWasmSimd,
} from './bgRemoveOnnx';

function makeSolidRgba(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
    const buf = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
        const off = i * 4;
        buf[off] = r;
        buf[off + 1] = g;
        buf[off + 2] = b;
        buf[off + 3] = a;
    }
    return buf;
}

function setPixel(
    rgba: Uint8ClampedArray,
    w: number,
    x: number,
    y: number,
    r: number,
    g: number,
    b: number,
    a = 255
) {
    const off = (y * w + x) * 4;
    rgba[off] = r;
    rgba[off + 1] = g;
    rgba[off + 2] = b;
    rgba[off + 3] = a;
}

describe('bgRemove pure image & alpha-mask engine', () => {
    it('validates RGBA dimensions and throws on invalid dimensions or short buffers', () => {
        expect(() => validateRgbaDimensions(new Uint8ClampedArray(16), 2, 2)).not.toThrow();
        expect(() => validateRgbaDimensions(new Uint8ClampedArray(12), 2, 2)).toThrow();
        expect(() => validateRgbaDimensions(new Uint8ClampedArray(16), 0, 2)).toThrow();
        expect(() => validateRgbaDimensions(new Uint8ClampedArray(16), 2.5, 2)).toThrow();
    });

    it('preprocessU2NetInput produces exact NCHW Float32 length with ImageNet mean/std normalization', () => {
        const white = makeSolidRgba(8, 8, 255, 255, 255, 255);
        const tensorWhite = preprocessU2NetInput(white, 8, 8, U2NET_INPUT_SIZE);
        const plane = U2NET_INPUT_SIZE * U2NET_INPUT_SIZE;
        expect(tensorWhite.length).toBe(3 * plane);

        expect(tensorWhite[0]).toBeCloseTo((1 - IMAGENET_MEAN[0]) / IMAGENET_STD[0], 4);
        expect(tensorWhite[plane]).toBeCloseTo((1 - IMAGENET_MEAN[1]) / IMAGENET_STD[1], 4);
        expect(tensorWhite[2 * plane]).toBeCloseTo((1 - IMAGENET_MEAN[2]) / IMAGENET_STD[2], 4);

        const black = makeSolidRgba(4, 4, 0, 0, 0, 255);
        const tensorBlack = preprocessU2NetInput(black, 4, 4, 16);
        expect(tensorBlack[0]).toBeCloseTo((0 - IMAGENET_MEAN[0]) / IMAGENET_STD[0], 4);

        // Fully transparent red pixel must composite over white matte (255,255,255)
        const transparentRed = makeSolidRgba(4, 4, 255, 0, 0, 0);
        const tensorTrans = preprocessU2NetInput(transparentRed, 4, 4, 8);
        expect(tensorTrans[0]).toBeCloseTo((1 - IMAGENET_MEAN[0]) / IMAGENET_STD[0], 4);
        expect(tensorTrans[64]).toBeCloseTo((1 - IMAGENET_MEAN[1]) / IMAGENET_STD[1], 4);
        expect(tensorTrans[128]).toBeCloseTo((1 - IMAGENET_MEAN[2]) / IMAGENET_STD[2], 4);
    });

    it('postprocessU2NetMask handles min-max normalization, flat-mask zero-division safety, and bilinear upsampling', () => {
        // Flat all-zero mask -> all 0 without NaN
        const flatZero = new Float32Array(16).fill(0);
        const resZero = postprocessU2NetMask(flatZero, 4, 4, 10, 6);
        expect(resZero.length).toBe(60);
        expect(Array.from(resZero).every((v) => v === 0)).toBe(true);

        // Flat all-one mask -> all 255 without NaN
        const flatOne = new Float32Array(16).fill(1);
        const resOne = postprocessU2NetMask(flatOne, 4, 4, 6, 10);
        expect(resOne.length).toBe(60);
        expect(Array.from(resOne).every((v) => v === 255)).toBe(true);

        // Left half low (-2), right half high (+4) upsampled to non-square 20x10
        const split = new Float32Array(16);
        for (let y = 0; y < 4; y++) {
            for (let x = 0; x < 4; x++) {
                split[y * 4 + x] = x < 2 ? -2 : 4;
            }
        }
        const up = postprocessU2NetMask(split, 4, 4, 20, 10);
        expect(up.length).toBe(200);
        expect(up[5 * 20 + 0]).toBe(0);
        expect(up[5 * 20 + 19]).toBe(255);
    });

    it('magicWandFloodFill removes connected corner background while preserving enclosed center subject and interior donut hole', () => {
        // 15x15 white background, red ring (donut) from 3..11, white hole inside 6..8
        const w = 15;
        const h = 15;
        const rgba = makeSolidRgba(w, h, 255, 255, 255, 255);
        for (let y = 3; y <= 11; y++) {
            for (let x = 3; x <= 11; x++) {
                const isHole = x >= 6 && x <= 8 && y >= 6 && y <= 8;
                if (!isHole) {
                    setPixel(rgba, w, x, y, 220, 20, 20, 255);
                }
            }
        }

        const mask = magicWandFloodFill(rgba, w, h, { tolerance: 15, softness: 5 });
        // Outer white corners are cleared
        expect(mask[0]).toBe(0);
        expect(mask[w - 1]).toBe(0);
        // Red ring is preserved
        expect(mask[4 * w + 4]).toBe(255);
        // Enclosed white hole inside the donut is NOT reached by 4-corner BFS -> preserved!
        expect(mask[7 * w + 7]).toBe(255);

        // Clicking directly inside the interior hole clears the hole while keeping red ring
        const maskAfterHoleClick = magicWandFloodFill(rgba, w, h, {
            tolerance: 15,
            softness: 0,
            seeds: [{ x: 7, y: 7 }],
            baseMask: mask,
        });
        expect(maskAfterHoleClick[7 * w + 7]).toBe(0);
        expect(maskAfterHoleClick[4 * w + 4]).toBe(255);
    });

    it('magicWandFloodFill handles 1x1 edge case and monotonic tolerance expansion', () => {
        const onePx = makeSolidRgba(1, 1, 240, 240, 240, 255);
        const mask1 = magicWandFloodFill(onePx, 1, 1, { tolerance: 10 });
        expect(mask1[0]).toBe(0);

        // Horizontal gradient from white (255) to gray (155)
        const w = 20;
        const grad = new Uint8ClampedArray(w * 4);
        for (let x = 0; x < w; x++) {
            const v = 255 - x * 5;
            setPixel(grad, w, x, 0, v, v, v, 255);
        }
        const lowTol = magicWandFloodFill(grad, w, 1, { tolerance: 5, seeds: [{ x: 0, y: 0 }], softness: 0 });
        const highTol = magicWandFloodFill(grad, w, 1, { tolerance: 40, seeds: [{ x: 0, y: 0 }], softness: 0 });
        const clearedLow = Array.from(lowTol).filter((a) => a === 0).length;
        const clearedHigh = Array.from(highTol).filter((a) => a === 0).length;
        expect(clearedHigh).toBeGreaterThan(clearedLow);
    });

    it('chromaKeyRemove clears green-screen pixels globally, keeps foreground opaque, and produces soft ramp', () => {
        const w = 6;
        const h = 1;
        const rgba = new Uint8ClampedArray(w * h * 4);
        setPixel(rgba, w, 0, 0, 0, 255, 0); // pure green -> 0
        setPixel(rgba, w, 1, 0, 20, 235, 20); // near green -> 0
        setPixel(rgba, w, 2, 0, 75, 195, 75); // transition band -> intermediate
        setPixel(rgba, w, 3, 0, 240, 20, 20); // red foreground -> 255
        setPixel(rgba, w, 4, 0, 20, 30, 240); // blue foreground -> 255
        setPixel(rgba, w, 5, 0, 240, 20, 20, 128); // semi-transparent red -> <= 128

        const mask = chromaKeyRemove(rgba, w, h, {
            targetColor: { r: 0, g: 255, b: 0 },
            tolerance: 25,
            softness: 30,
        });
        expect(mask[0]).toBe(0);
        expect(mask[1]).toBe(0);
        expect(mask[2]).toBeGreaterThan(0);
        expect(mask[2]).toBeLessThan(255);
        expect(mask[3]).toBe(255);
        expect(mask[4]).toBe(255);
        expect(mask[5]).toBe(128);
    });

    it('featherAlphaMask returns identity for radius=0 and smoothly softens hard step edge for radius=1..8', () => {
        const w = 21;
        const h = 5;
        const hard = new Uint8ClampedArray(w * h);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                hard[y * w + x] = x < 10 ? 0 : 255;
            }
        }

        const zero = featherAlphaMask(hard, w, h, 0);
        expect(Array.from(zero)).toEqual(Array.from(hard));
        expect(zero).not.toBe(hard);

        const soft = featherAlphaMask(hard, w, h, 3);
        const midRow = 2 * w;
        expect(soft[midRow + 0]).toBe(0);
        expect(soft[midRow + 20]).toBe(255);
        // Edge pixels should now be strictly intermediate (0 < a < 255)
        expect(soft[midRow + 9]).toBeGreaterThan(0);
        expect(soft[midRow + 9]).toBeLessThan(255);
        expect(soft[midRow + 10]).toBeGreaterThan(0);
        expect(soft[midRow + 10]).toBeLessThan(255);
    });

    it('applyBrushStroke performs continuous erase, restore, and feather strokes without gaps or OOB errors', () => {
        const w = 30;
        const h = 30;
        const opaque = new Uint8ClampedArray(w * h).fill(255);

        // Diagonal erase stroke from (4,4) to (24,24)
        const erased = applyBrushStroke(opaque, w, h, {
            mode: 'erase',
            fromX: 4,
            fromY: 4,
            toX: 24,
            toY: 24,
            radius: 4,
            hardness: 1,
            strength: 1,
        });
        // Every point along the diagonal should be cleared to 0 (no dotted gaps!)
        for (let p = 5; p <= 23; p++) {
            expect(erased[p * w + p]).toBe(0);
        }
        // Far corner remains opaque
        expect(erased[0 * w + 29]).toBe(255);

        // Restore along the same line
        const restored = applyBrushStroke(erased, w, h, {
            mode: 'restore',
            fromX: 4,
            fromY: 4,
            toX: 24,
            toY: 24,
            radius: 5,
            hardness: 1,
            strength: 1,
        });
        for (let p = 5; p <= 23; p++) {
            expect(restored[p * w + p]).toBe(255);
        }

        // Feather brush on a hard boundary softens edge
        const stepMask = new Uint8ClampedArray(w * h);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                stepMask[y * w + x] = x < 15 ? 0 : 255;
            }
        }
        const feathered = applyBrushStroke(stepMask, w, h, {
            mode: 'feather',
            fromX: 15,
            fromY: 15,
            toX: 15,
            toY: 15,
            radius: 4,
            hardness: 1,
            strength: 1,
        });
        expect(feathered[15 * w + 15]).toBeLessThan(255);
        expect(feathered[15 * w + 14]).toBeGreaterThan(0);

        // Out-of-bounds coordinates clamp cleanly without throwing
        expect(() =>
            applyBrushStroke(opaque, w, h, {
                mode: 'erase',
                fromX: -50,
                fromY: -50,
                toX: 100,
                toY: 100,
                radius: 6,
            })
        ).not.toThrow();

        // Single-click dab (dist === 0) must apply exactly 1 dab, NOT 2
        const singleClick = applyBrushStroke(opaque, w, h, {
            mode: 'erase',
            fromX: 15,
            fromY: 15,
            toX: 15,
            toY: 15,
            radius: 3,
            hardness: 1,
            strength: 0.5,
        });
        // 1 dab at strength 0.5: Math.round(255 * (1 - 0.5)) = 128 (2 dabs would yield 64)
        expect(singleClick[15 * w + 15]).toBe(128);
    });

    it('compositeWithBackground handles transparent, solid, and gradient backgrounds accurately', () => {
        const w = 4;
        const h = 2;
        const rgba = makeSolidRgba(w, h, 200, 100, 50, 255);
        const mask = new Uint8ClampedArray([0, 255, 128, 0, 255, 0, 255, 0]);

        // Transparent: zeros RGB where alpha=0, preserves RGB where alpha>0
        const trans = compositeWithBackground(rgba, mask, w, h, { kind: 'transparent' });
        expect([trans[0], trans[1], trans[2], trans[3]]).toEqual([0, 0, 0, 0]);
        expect([trans[4], trans[5], trans[6], trans[7]]).toEqual([200, 100, 50, 255]);
        expect(trans[11]).toBe(128);

        // Solid white: transparent pixel becomes exact white (255,255,255,255)
        const solid = compositeWithBackground(rgba, mask, w, h, {
            kind: 'solid',
            color: { r: 255, g: 255, b: 255 },
        });
        expect([solid[0], solid[1], solid[2], solid[3]]).toEqual([255, 255, 255, 255]);
        expect([solid[4], solid[5], solid[6], solid[7]]).toEqual([200, 100, 50, 255]);

        // Gradient: varies smoothly across cleared pixels with alpha=255
        const clearMask = new Uint8ClampedArray(w * h).fill(0);
        const grad = compositeWithBackground(rgba, clearMask, w, h, {
            kind: 'gradient',
            from: { r: 0, g: 0, b: 0 },
            to: { r: 255, g: 255, b: 255 },
            angleDeg: 90,
        });
        expect(grad[3]).toBe(255);
        expect(grad[0]).toBeLessThan(grad[(w - 1) * 4]);
    });

    it('supports color helpers, stats, and capped Undo/Redo history without aliasing', () => {
        expect(hexToRgb('#0D9488')).toEqual({ r: 13, g: 148, b: 136 });
        expect(hexToRgb('#fff')).toEqual({ r: 255, g: 255, b: 255 });
        expect(rgbToHex({ r: 13, g: 148, b: 136 })).toBe('#0D9488');
        expect(colorDistanceWeighted(0, 0, 0, 255, 255, 255)).toBeCloseTo(255, 0);
        expect(colorDistanceWeighted(42, 42, 42, 42, 42, 42)).toBe(0);

        const img = makeSolidRgba(3, 3, 10, 20, 30);
        expect(sampleRgbaColor(img, 3, 3, 99, -5)).toEqual({ r: 10, g: 20, b: 30 });

        const stats = computeAlphaMaskStats(new Uint8ClampedArray([0, 0, 128, 255]));
        expect(stats.transparentPixels).toBe(2);
        expect(stats.semiTransparentPixels).toBe(1);
        expect(stats.opaquePixels).toBe(1);

        const m0 = new Uint8ClampedArray([255, 255]);
        let hist = createMaskHistory(m0, 3);
        m0[0] = 99; // Mutating original must NOT mutate stored snapshot
        expect(hist.snapshots[0][0]).toBe(255);

        hist = pushMaskHistory(hist, new Uint8ClampedArray([100, 255]));
        hist = pushMaskHistory(hist, new Uint8ClampedArray([50, 255]));
        hist = pushMaskHistory(hist, new Uint8ClampedArray([0, 255]));
        expect(hist.snapshots.length).toBe(3); // Capped at maxSnapshots=3

        const u1 = undoMaskHistory(hist);
        expect(u1.mask?.[0]).toBe(50);
        const r1 = redoMaskHistory(u1.state);
        expect(r1.mask?.[0]).toBe(0);
    });

    it('validates WASM SIMD probe and enforces self-hosted ONNX config constants and zero external CDN URLs across M3 bg-remove files', () => {
        expect(supportsWasmSimd()).toBe(true);
        expect(BG_REMOVE_ASSET_BASE).toBe('/bg-remove');
        expect(BG_REMOVE_MODEL_URL).toBe('/bg-remove/u2netp.onnx');
        expect(BG_REMOVE_WASM_URL).toBe('/bg-remove/ort-wasm-simd-threaded.wasm');
        expect(BG_REMOVE_WASM_CONFIG.numThreads).toBe(1);
        expect(BG_REMOVE_WASM_CONFIG.proxy).toBe(false);
        expect(BG_REMOVE_WASM_CONFIG).toEqual({ numThreads: 1, proxy: false, simd: true });

        const forbiddenHosts = [
            ['unpkg', 'com'].join('.'),
            ['cdn', 'jsdelivr', 'net'].join('.'),
            ['cdnjs', 'cloudflare', 'com'].join('.'),
            ['staticimgly', 'com'].join('.'),
            ['huggingface', 'co'].join('.'),
        ];
        const filesToCheck = [
            resolve(process.cwd(), 'src/lib/tools/bgRemove.ts'),
            resolve(process.cwd(), 'src/lib/tools/bgRemoveOnnx.ts'),
            resolve(process.cwd(), 'src/components/tools/images/BgRemoverStudio.tsx'),
        ];
        for (const filePath of filesToCheck) {
            const content = readFileSync(filePath, 'utf8').toLowerCase();
            for (const host of forbiddenHosts) {
                expect(content).not.toContain(host);
            }
        }
    });

    it('Tier 5: magicWandFloodFill preserves source alpha channel on already-transparent PNGs', () => {
        // 10x10 image: 84 transparent outer pixels (alpha=0), 4x4=16 opaque center pixels (alpha=255)
        const w = 10;
        const h = 10;
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let y = 3; y < 7; y++) {
            for (let x = 3; x < 7; x++) {
                const off = (y * w + x) * 4;
                rgba[off] = 20;
                rgba[off + 1] = 160;
                rgba[off + 2] = 120;
                rgba[off + 3] = 255;
            }
        }

        const mask = magicWandFloodFill(rgba, w, h, { tolerance: 28, softness: 10 });
        const stats = computeAlphaMaskStats(mask);
        expect(stats.transparentPixels).toBe(84);
        expect(stats.opaquePixels).toBe(16);
        expect(stats.foregroundRatio).toBeCloseTo(0.16, 4);
    });
});
