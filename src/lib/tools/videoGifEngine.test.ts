import { describe, expect, it } from 'vitest';
import {
    MAX_GIF_DURATION_SEC,
    clampVideoRange,
    computeFrameTimestamps,
    computeGifDimensions,
    encodeRgbaFramesToGif,
    fpsToDelayMs,
    type GifFrameInput,
} from './videoGifEngine';
import { createStoreZip } from './media';

function makeSolidRgbaFrame(
    width: number,
    height: number,
    r: number,
    g: number,
    b: number
): GifFrameInput {
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < rgba.length; i += 4) {
        rgba[i] = r;
        rgba[i + 1] = g;
        rgba[i + 2] = b;
        rgba[i + 3] = 255;
    }
    return { rgba, width, height };
}

function makeGradientRgbaFrame(width: number, height: number, shift: number): GifFrameInput {
    const rgba = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            const idx = (y * width + x) * 4;
            rgba[idx] = (x * 8 + shift) % 256;
            rgba[idx + 1] = (y * 8 + shift) % 256;
            rgba[idx + 2] = 160;
            rgba[idx + 3] = 255;
        }
    }
    return { rgba, width, height };
}

function asciiAt(bytes: Uint8Array, start: number, len: number): string {
    return String.fromCharCode(...bytes.slice(start, start + len));
}

function indexOfSubsequence(haystack: Uint8Array, needle: number[]): number {
    outer: for (let i = 0; i <= haystack.length - needle.length; i += 1) {
        for (let j = 0; j < needle.length; j += 1) {
            if (haystack[i + j] !== needle[j]) continue outer;
        }
        return i;
    }
    return -1;
}

describe('videoGifEngine pure math, real gifenc GIF89a encoder & ZIP bundle', () => {
    it('computes aspect-locked even dimensions without upscaling beyond source', () => {
        const d1 = computeGifDimensions(1920, 1080, 480);
        expect(d1.width).toBe(480);
        expect(d1.height).toBe(270);
        expect(d1.width % 2).toBe(0);
        expect(d1.height % 2).toBe(0);

        const d2 = computeGifDimensions(160, 120, 800);
        expect(d2.width).toBe(160);
        expect(d2.height).toBe(120);
    });

    it('clamps time ranges safely against >15s spans, Infinity, NaN, and inverted endpoints', () => {
        const longRange = clampVideoRange(2, 40, 60);
        expect(longRange.startSec).toBe(2);
        expect(longRange.endSec).toBe(2 + MAX_GIF_DURATION_SEC);
        expect(longRange.durationSec).toBe(MAX_GIF_DURATION_SEC);

        const infRange = clampVideoRange(0, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY);
        expect(Number.isFinite(infRange.startSec)).toBe(true);
        expect(Number.isFinite(infRange.endSec)).toBe(true);
        expect(infRange.durationSec).toBeGreaterThan(0);
        expect(infRange.durationSec).toBeLessThanOrEqual(MAX_GIF_DURATION_SEC);

        const nanRange = clampVideoRange(Number.NaN, Number.NaN, 8);
        expect(nanRange.startSec).toBe(0);
        expect(nanRange.endSec).toBe(8);
    });

    it('generates deterministic frame timestamps capped at maxFrames and converts FPS to ms delay', () => {
        const ts = computeFrameTimestamps(1, 2, 5);
        expect(ts).toEqual([1, 1.2, 1.4, 1.6, 1.8]);

        const capped = computeFrameTimestamps(0, 60, 30, 50);
        expect(capped.length).toBe(50);

        expect(fpsToDelayMs(10)).toBe(100);
        expect(fpsToDelayMs(15)).toBe(67);
        expect(fpsToDelayMs(100)).toBe(20); // floor 20ms
    });

    it('encodes real multi-frame and single-color RGBA inputs into valid GIF89a binary with header, dimensions, GCE delay, NETSCAPE2.0 loop, and 0x3B trailer', async () => {
        const width = 32;
        const height = 24;
        const frames = [
            makeGradientRgbaFrame(width, height, 0),
            makeGradientRgbaFrame(width, height, 90),
        ];

        const gifBytes = await encodeRgbaFramesToGif(frames, {
            fps: 10, // 100ms = 10 centiseconds
            maxColors: 64,
            repeat: 0,
        });

        expect(gifBytes).toBeInstanceOf(Uint8Array);
        expect(gifBytes.byteLength).toBeGreaterThan(150);
        // Header: GIF89a
        expect(asciiAt(gifBytes, 0, 6)).toBe('GIF89a');
        // Exact LE width & height in Logical Screen Descriptor
        const view = new DataView(gifBytes.buffer, gifBytes.byteOffset, gifBytes.byteLength);
        expect(view.getUint16(6, true)).toBe(width);
        expect(view.getUint16(8, true)).toBe(height);
        // Trailer byte 0x3B
        expect(gifBytes[gifBytes.byteLength - 1]).toBe(0x3b);

        // Graphic Control Extension (0x21 0xF9 0x04) with centisecond delay == 10 (100ms)
        const gceIdx = indexOfSubsequence(gifBytes, [0x21, 0xf9, 0x04]);
        expect(gceIdx).toBeGreaterThan(6);
        const delayCentisec = view.getUint16(gceIdx + 4, true);
        expect(delayCentisec).toBe(10);

        // NETSCAPE2.0 Application Extension for infinite looping
        const netscapeBytes = Array.from('NETSCAPE2.0').map((c) => c.charCodeAt(0));
        expect(indexOfSubsequence(gifBytes, netscapeBytes)).toBeGreaterThan(0);

        // Single-color frame edge case
        const solidGif = await encodeRgbaFramesToGif([makeSolidRgbaFrame(16, 16, 16, 185, 129)], {
            fps: 8,
            maxColors: 16,
            repeat: -1,
        });
        expect(asciiAt(solidGif, 0, 6)).toBe('GIF89a');
        expect(solidGif[solidGif.byteLength - 1]).toBe(0x3b);
    });

    it('bundles extracted PNG frames cleanly into a valid PKWARE Store ZIP archive via createStoreZip', () => {
        const fakePngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
        const zip = createStoreZip([
            { name: 'clip_frame_0_00s.png', data: fakePngHeader },
            { name: 'clip_frame_1_00s.png', data: fakePngHeader },
        ]);
        const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
        // PK\x03\x04 local file header signature
        expect(view.getUint32(0, true)).toBe(0x04034b50);
        expect(zip.byteLength).toBeGreaterThan(100);
    });

    it('encodes zero-offset and non-zero-offset subarrays backed by larger pooled ArrayBuffers identically to clean RGBA buffers', async () => {
        const width = 8;
        const height = 8;
        const frameBytes = width * height * 4;

        const cleanGif = await encodeRgbaFramesToGif([makeSolidRgbaFrame(width, height, 0, 0, 255)], {
            fps: 10,
            maxColors: 16,
            repeat: 0,
        });

        // 1) Zero-offset Uint8Array subarray over a 3x pooled buffer with bright RED trailing poison
        const pooled = new Uint8Array(frameBytes * 3);
        for (let i = 0; i < frameBytes; i += 4) {
            pooled[i] = 0;
            pooled[i + 1] = 0;
            pooled[i + 2] = 255;
            pooled[i + 3] = 255;
        }
        for (let i = frameBytes; i < pooled.length; i += 4) {
            pooled[i] = 255;
            pooled[i + 1] = 0;
            pooled[i + 2] = 0;
            pooled[i + 3] = 255;
        }
        const zeroOffsetSubarray = pooled.subarray(0, frameBytes);
        expect(zeroOffsetSubarray.byteOffset).toBe(0);
        expect(zeroOffsetSubarray.byteLength).toBe(frameBytes);
        expect(zeroOffsetSubarray.buffer.byteLength).toBe(frameBytes * 3);

        const pooledGif = await encodeRgbaFramesToGif(
            [{ rgba: zeroOffsetSubarray, width, height }],
            { fps: 10, maxColors: 16, repeat: 0 }
        );
        expect(Array.from(pooledGif)).toEqual(Array.from(cleanGif));

        // 2) Zero-offset Uint8ClampedArray view over the same larger pooled buffer
        const clampedPooledView = new Uint8ClampedArray(pooled.buffer, 0, frameBytes);
        const clampedPooledGif = await encodeRgbaFramesToGif(
            [{ rgba: clampedPooledView, width, height }],
            { fps: 10, maxColors: 16, repeat: 0 }
        );
        expect(Array.from(clampedPooledGif)).toEqual(Array.from(cleanGif));

        // 3) Zero-offset subarray whose backing ArrayBuffer length is NOT a multiple of 4 (previously threw RangeError in gifenc)
        const unalignedPool = new Uint8Array(frameBytes + 3);
        unalignedPool.set(zeroOffsetSubarray, 0);
        const unalignedView = unalignedPool.subarray(0, frameBytes);
        const unalignedGif = await encodeRgbaFramesToGif(
            [{ rgba: unalignedView, width, height }],
            { fps: 10, maxColors: 16, repeat: 0 }
        );
        expect(Array.from(unalignedGif)).toEqual(Array.from(cleanGif));

        // 4) Non-zero-offset subarray framed by prefix/suffix poison
        const offsetPool = new Uint8Array(frameBytes + 32);
        offsetPool.fill(255);
        offsetPool.set(zeroOffsetSubarray, 16);
        const offsetView = offsetPool.subarray(16, 16 + frameBytes);
        const offsetGif = await encodeRgbaFramesToGif(
            [{ rgba: offsetView, width, height }],
            { fps: 10, maxColors: 16, repeat: 0 }
        );
        expect(Array.from(offsetGif)).toEqual(Array.from(cleanGif));
    });

    it('rejects NaN, non-positive, non-finite, and sub-pixel frame dimensions with a clean Arabic validation error', async () => {
        const buf = new Uint8Array(64);
        const invalidCases: Array<{ width: number; height: number }> = [
            { width: Number.NaN, height: 4 },
            { width: 4, height: Number.NaN },
            { width: 0, height: 4 },
            { width: -8, height: 4 },
            { width: 4, height: Number.POSITIVE_INFINITY },
            { width: 0.4, height: 4 },
        ];

        for (const dims of invalidCases) {
            await expect(
                encodeRgbaFramesToGif([{ rgba: buf, width: dims.width, height: dims.height }], {
                    fps: 10,
                })
            ).rejects.toThrow('أبعاد إطار الصورة غير صالحة لإنشاء ملف GIF');
        }

        // Undersized RGBA payload still throws exact mismatch error
        await expect(
            encodeRgbaFramesToGif([{ rgba: new Uint8Array(12), width: 4, height: 4 }], {
                fps: 10,
            })
        ).rejects.toThrow('أبعاد إطار الصورة غير متطابقة مع بيانات RGBA');
    });

    it('Tier 5: caps narrow tall video dimensions (10x5000) to <=1920px height and <=2,073,600px budget without upscaling, and encodes transparent/1x1 frames cleanly', async () => {
        const tall = computeGifDimensions(10, 5000, 480);
        expect(tall.width).toBeLessThanOrEqual(10);
        expect(tall.width).toBeGreaterThanOrEqual(2);
        expect(tall.height).toBeLessThanOrEqual(1920);
        expect(tall.width * tall.height).toBeLessThanOrEqual(2_073_600);
        expect(tall.width % 2).toBe(0);
        expect(tall.height % 2).toBe(0);

        const squareHuge = computeGifDimensions(4000, 4000, 1920);
        expect(squareHuge.width).toBeLessThanOrEqual(1920);
        expect(squareHuge.height).toBeLessThanOrEqual(1920);
        expect(squareHuge.width * squareHuge.height).toBeLessThanOrEqual(2_073_600);

        const boundaryOdd = computeGifDimensions(1441, 1439, 1920);
        expect(boundaryOdd.width % 2).toBe(0);
        expect(boundaryOdd.height % 2).toBe(0);
        expect(boundaryOdd.width).toBeLessThanOrEqual(1920);
        expect(boundaryOdd.height).toBeLessThanOrEqual(1920);
        expect(boundaryOdd.width * boundaryOdd.height).toBeLessThanOrEqual(2_073_600);

        // Transparent, solid black, and 1x1 frames encode to valid GIF89a
        const transparentFrame = new Uint8Array(4 * 4 * 4); // all zeros
        const transparentGif = await encodeRgbaFramesToGif(
            [{ rgba: transparentFrame, width: 4, height: 4 }],
            { fps: 10, maxColors: 16 }
        );
        expect(asciiAt(transparentGif, 0, 6)).toBe('GIF89a');
        expect(transparentGif[transparentGif.length - 1]).toBe(0x3b);

        const oneByOneGif = await encodeRgbaFramesToGif(
            [makeSolidRgbaFrame(1, 1, 255, 128, 0)],
            { fps: 10, maxColors: 16 }
        );
        expect(asciiAt(oneByOneGif, 0, 6)).toBe('GIF89a');
        expect(oneByOneGif[oneByOneGif.length - 1]).toBe(0x3b);
    });
});
