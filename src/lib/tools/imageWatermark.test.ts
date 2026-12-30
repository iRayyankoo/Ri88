import { describe, expect, it } from 'vitest';
import {
    WATERMARK_ANCHORS,
    computeAnchorPosition,
    computeLogoDimensions,
    computeRotatedBounds,
    computeTiledPositions,
    computeWatermarkMetrics,
    detectRtlText,
} from './imageWatermark';
import { buildOutputFilename, createStoreZip } from './media';

describe('imageWatermark placement math & batch ZIP integration', () => {
    it('detects Arabic/RTL text accurately vs pure English/numbers', () => {
        expect(detectRtlText('© متجر الأفق')).toBe(true);
        expect(detectRtlText('Ri88 بوابة')).toBe(true);
        expect(detectRtlText('Copyright 2027 Ri88')).toBe(false);
        expect(detectRtlText('123456')).toBe(false);
    });

    it('scales watermark metrics proportionally across small and large images', () => {
        const small = computeWatermarkMetrics(400, 400, 20, 5);
        const large = computeWatermarkMetrics(4000, 3000, 20, 5);

        expect(small.fontSizePx).toBeGreaterThanOrEqual(10);
        expect(large.fontSizePx).toBeGreaterThan(small.fontSizePx * 5);
        expect(large.logoMaxWidthPx).toBeGreaterThan(small.logoMaxWidthPx * 5);
        expect(large.marginPx).toBeGreaterThan(small.marginPx * 5);
    });

    it('computes all 9 anchor positions with exact ordering and rotated margin clearance', () => {
        expect(WATERMARK_ANCHORS.length).toBe(9);
        const canvasW = 1200;
        const canvasH = 800;
        const stampW = 160;
        const stampH = 44;
        const margin = 40;

        for (const angle of [0, -30, 45]) {
            const rot = computeRotatedBounds(stampW, stampH, angle);
            const posMap = Object.fromEntries(
                WATERMARK_ANCHORS.map((a) => [
                    a.id,
                    computeAnchorPosition(canvasW, canvasH, stampW, stampH, a.id, margin, angle),
                ])
            );

            // Ordering invariants
            expect(posMap['top-left'].x).toBeLessThan(posMap['top-center'].x);
            expect(posMap['top-center'].x).toBeLessThan(posMap['top-right'].x);
            expect(posMap['top-left'].y).toBeLessThan(posMap['middle-left'].y);
            expect(posMap['middle-left'].y).toBeLessThan(posMap['bottom-left'].y);
            expect(posMap['center'].x).toBeCloseTo(canvasW / 2, 4);
            expect(posMap['center'].y).toBeCloseTo(canvasH / 2, 4);

            // Rotated bounding box remains strictly within [margin, canvas - margin]
            for (const pt of Object.values(posMap)) {
                expect(pt.x - rot.width / 2).toBeGreaterThanOrEqual(margin - 0.01);
                expect(pt.x + rot.width / 2).toBeLessThanOrEqual(canvasW - margin + 0.01);
                expect(pt.y - rot.height / 2).toBeGreaterThanOrEqual(margin - 0.01);
                expect(pt.y + rot.height / 2).toBeLessThanOrEqual(canvasH - margin + 0.01);
            }
        }

        // Oversized stamp falls back cleanly to canvas center
        const oversized = computeAnchorPosition(200, 100, 500, 300, 'top-left', 20, 0);
        expect(oversized.x).toBe(100);
        expect(oversized.y).toBe(50);
    });

    it('computes bounded diagonal tiled positions covering all 4 canvas quadrants', () => {
        for (const angle of [-45, 0, 30]) {
            const pts = computeTiledPositions(1200, 800, 140, 40, 1.8, angle, 400);
            expect(pts.length).toBeGreaterThanOrEqual(4);
            expect(pts.length).toBeLessThanOrEqual(400);

            const hasQ1 = pts.some((p) => p.x < 600 && p.y < 400);
            const hasQ2 = pts.some((p) => p.x >= 600 && p.y < 400);
            const hasQ3 = pts.some((p) => p.x < 600 && p.y >= 400);
            const hasQ4 = pts.some((p) => p.x >= 600 && p.y >= 400);
            expect(hasQ1 && hasQ2 && hasQ3 && hasQ4).toBe(true);
        }

        // Extreme huge canvas + tiny stamp must respect maxTiles cap (zero browser freeze!)
        const capped = computeTiledPositions(10000, 10000, 10, 10, 1.1, -30, 250);
        expect(capped.length).toBeGreaterThanOrEqual(1);
        expect(capped.length).toBeLessThanOrEqual(250);
    });

    it('packages Arabic watermarked filenames into a valid UTF-8 PKWARE ZIP via createStoreZip', () => {
        const name1 = buildOutputFilename('منتج.png', 'image/png', 'watermarked');
        const name2 = buildOutputFilename('منتج.png', 'image/png', 'watermarked');
        expect(name1).toBe('watermarked_منتج.png');

        const zip = createStoreZip([
            { name: name1, data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) },
            { name: name2, data: new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]) },
        ]);
        const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
        // Local File Header signature 0x04034b50
        expect(view.getUint32(0, true)).toBe(0x04034b50);
        // UTF-8 bit flag 0x0800 set in local header
        expect(view.getUint16(6, true) & 0x0800).toBe(0x0800);
        // EOCD signature 0x06054b50 at tail
        expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
        // 2 entries recorded in EOCD
        expect(view.getUint16(zip.length - 12, true)).toBe(2);
    });

    it('Tier 5: bounds tall narrow watermark logo (10x1000) cleanly within maxWidthPx and maxHeightPx', () => {
        const tall = computeLogoDimensions(10, 1000, 180, 200);
        expect(tall.height).toBeLessThanOrEqual(200);
        expect(tall.width).toBeLessThanOrEqual(180);
        expect(tall.width).toBeGreaterThanOrEqual(1);
        expect(tall.height).toBe(200);
        expect(tall.width).toBe(2);

        const wide = computeLogoDimensions(400, 100, 180, 200);
        expect(wide.width).toBe(180);
        expect(wide.height).toBe(45);
    });
});
