import { describe, it, expect } from 'vitest';
import {
    buildOutputFilename,
    calculateDimensions,
    calculateSavings,
    computeContainDrawRect,
    computeCoverDrawRect,
    crc32,
    createStoreZip,
    formatFileSize,
    pickSupportedAudioMime,
    pickSupportedVideoMime,
    SOCIAL_CROP_PRESETS,
} from './media';

describe('Media Library — Image Math, Social Crop Geometry, MIME Negotiation & Store-Only ZIP', () => {
    describe('Dimension & Aspect Ratio Calculations', () => {
        it('preserves aspect ratio for width-only and height-only resizing and respects maxWidth clamping', () => {
            expect(calculateDimensions(1920, 1080, 960)).toEqual({ width: 960, height: 540 });
            expect(calculateDimensions(1920, 1080, undefined, 540)).toEqual({ width: 960, height: 540 });
            expect(calculateDimensions(800, 600, undefined, undefined, 1200)).toEqual({ width: 800, height: 600 });
            expect(calculateDimensions(2400, 1600, undefined, undefined, 1200)).toEqual({ width: 1200, height: 800 });
        });

        it('guards zero, negative, and NaN dimensions cleanly', () => {
            const safe = calculateDimensions(0, -10, Number.NaN, -5);
            expect(safe.width).toBeGreaterThanOrEqual(1);
            expect(safe.height).toBeGreaterThanOrEqual(1);
        });
    });

    describe('Social Media Presets & Crop/Contain Geometry', () => {
        it('includes all required Snapchat, Instagram, X, and LinkedIn presets with exact pixel dimensions', () => {
            const byId = Object.fromEntries(SOCIAL_CROP_PRESETS.map((p) => [p.id, p]));
            expect(byId['snapchat-story']).toMatchObject({ width: 1080, height: 1920 });
            expect(byId['instagram-post']).toMatchObject({ width: 1080, height: 1080 });
            expect(byId['instagram-portrait']).toMatchObject({ width: 1080, height: 1350 });
            expect(byId['instagram-story']).toMatchObject({ width: 1080, height: 1920 });
            expect(byId['x-post']).toMatchObject({ width: 1600, height: 900 });
            expect(byId['x-header']).toMatchObject({ width: 1500, height: 500 });
            expect(byId['linkedin-post']).toMatchObject({ width: 1200, height: 627 });
            expect(byId['linkedin-cover']).toMatchObject({ width: 1584, height: 396 });
        });

        it('guarantees zero gaps on Cover rect at any zoom [1..4] and pan [-1..1]', () => {
            for (const zoom of [1, 1.5, 2.5, 4]) {
                for (const ox of [-1, 0, 1]) {
                    for (const oy of [-1, 0, 1]) {
                        const r = computeCoverDrawRect(1600, 900, 1080, 1920, zoom, ox, oy);
                        expect(r.dx).toBeLessThanOrEqual(0.01);
                        expect(r.dy).toBeLessThanOrEqual(0.01);
                        expect(r.dx + r.dw).toBeGreaterThanOrEqual(1080 - 0.01);
                        expect(r.dy + r.dh).toBeGreaterThanOrEqual(1920 - 0.01);
                    }
                }
            }
        });

        it('keeps Contain rect strictly inside target bounds while preserving aspect ratio', () => {
            const r = computeContainDrawRect(1920, 1080, 1080, 1920, 0.1);
            expect(r.dx).toBeGreaterThanOrEqual(0);
            expect(r.dy).toBeGreaterThanOrEqual(0);
            expect(r.dx + r.dw).toBeLessThanOrEqual(1080.01);
            expect(r.dy + r.dh).toBeLessThanOrEqual(1920.01);
            expect(Math.abs(r.dw / r.dh - 1920 / 1080)).toBeLessThan(0.01);
        });
    });

    describe('Savings, Filenames, File Size & MIME Negotiation', () => {
        it('calculates savings, growth, and builds Unicode filenames properly', () => {
            expect(calculateSavings(1000, 250)).toEqual({ savedBytes: 750, percentSaved: 75, grew: false });
            expect(calculateSavings(500, 600)).toEqual({ savedBytes: -100, percentSaved: 20, grew: true });
            expect(calculateSavings(0, 100)).toEqual({ savedBytes: 0, percentSaved: 0, grew: false });

            expect(buildOutputFilename('صورة-منتج.png', 'image/webp')).toBe('صورة-منتج.webp');
            expect(buildOutputFilename('archive.v1.photo.jpeg', 'image/png')).toBe('archive.v1.photo.png');
            expect(buildOutputFilename('noext', 'image/jpeg')).toBe('noext.jpg');

            expect(formatFileSize(0)).toBe('0 Bytes');
            expect(formatFileSize(1536)).toBe('1.5 KB');
        });

        it('negotiates supported MediaRecorder MIME types safely', () => {
            expect(pickSupportedAudioMime((m) => m === 'audio/mp4')).toEqual({
                mimeType: 'audio/mp4',
                extension: 'm4a',
            });
            expect(pickSupportedAudioMime(() => false)).toEqual({ mimeType: '', extension: 'webm' });

            expect(pickSupportedVideoMime((m) => m === 'video/mp4')).toEqual({
                mimeType: 'video/mp4',
                extension: 'mp4',
            });
        });
    });

    describe('Pure-TS Store-Only ZIP & IEEE CRC-32', () => {
        it('matches the standard IEEE 802.3 CRC-32 check vector 0xCBF43926', () => {
            expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
        });

        it('builds valid PKWARE Store-Only ZIP with UTF-8 flag 0x0800 and duplicate name deduplication', () => {
            const payload1 = new TextEncoder().encode('Hello Ri88');
            const payload2 = new TextEncoder().encode('مرحباً بالعالم');

            const zip = createStoreZip([
                { name: 'صورة.webp', data: payload1 },
                { name: 'صورة.webp', data: payload2 },
            ]);
            const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);

            // Local file header signature 0x04034b50
            expect(view.getUint32(0, true)).toBe(0x04034b50);
            // General purpose bit flag 0x0800 (UTF-8)
            expect(view.getUint16(6, true)).toBe(0x0800);
            // Compression method 0 (Store)
            expect(view.getUint16(8, true)).toBe(0);

            // EOCD at the end (last 22 bytes)
            const eocdOffset = zip.length - 22;
            expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
            expect(view.getUint16(eocdOffset + 8, true)).toBe(2);
            expect(view.getUint16(eocdOffset + 10, true)).toBe(2);

            // Central directory signature at recorded CD offset
            const cdOffset = view.getUint32(eocdOffset + 16, true);
            expect(view.getUint32(cdOffset, true)).toBe(0x02014b50);

            // Deduplicated name "صورة (2).webp" must appear in the binary archive
            const zipText = new TextDecoder().decode(zip);
            expect(zipText).toContain('صورة.webp');
            expect(zipText).toContain('صورة (2).webp');
            expect(zipText).toContain('Hello Ri88');
            expect(zipText).toContain('مرحباً بالعالم');
        });

        it('returns a valid 22-byte EOCD ZIP for empty entries', () => {
            const emptyZip = createStoreZip([]);
            expect(emptyZip).toHaveLength(22);
            const view = new DataView(emptyZip.buffer);
            expect(view.getUint32(0, true)).toBe(0x06054b50);
            expect(view.getUint16(10, true)).toBe(0);
        });

        it('applies fallback filename after stripping slashes and traversal segments (no 0-length ZIP names)', () => {
            const zip = createStoreZip([
                { name: '///', data: new Uint8Array([1]) },
                { name: '../../nested/photo.png', data: new Uint8Array([2]) },
            ]);
            const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
            // First local file header name length at offset 26 must equal "file_1".length (6)
            const firstNameLen = view.getUint16(26, true);
            expect(firstNameLen).toBe(6);
            const firstName = new TextDecoder().decode(zip.subarray(30, 30 + firstNameLen));
            expect(firstName).toBe('file_1');

            const zipText = new TextDecoder().decode(zip);
            expect(zipText).toContain('nested/photo.png');
            expect(zipText).not.toContain('../');
        });
    });
});
