import { describe, expect, it } from 'vitest';
import {
    COLLAGE_ASPECT_PRESETS,
    COLLAGE_LAYOUT_PRESETS,
    computeCollageCells,
    computeCompareGeometry,
    getExpectedCollageSlotCount,
    renderCollageToCanvas,
    swapItems,
    type CollageCellRect,
    type CollageLayoutId,
} from './imageCollage';

function rectsOverlap(a: CollageCellRect, b: CollageCellRect): boolean {
    const overlapW = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
    const overlapH = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
    return overlapW > 0 && overlapH > 0;
}

describe('imageCollage grid partition & before/after comparison geometry', () => {
    it('guarantees zero overlap, positive dimensions, and exact outer padding bounds across ALL layouts, aspects, gaps, and paddings', () => {
        const fixedLayouts: CollageLayoutId[] = ['2x1', '1x2', '1+2', '2x2', '2+3', '3x2'];
        const gaps = [0, 8, 24];
        const paddings = [0, 16, 40];

        expect(COLLAGE_LAYOUT_PRESETS.length).toBe(7);

        for (const aspect of COLLAGE_ASPECT_PRESETS) {
            for (const gap of gaps) {
                for (const padding of paddings) {
                    // Test all 6 fixed layouts
                    for (const layoutId of fixedLayouts) {
                        const cells = computeCollageCells({
                            layoutId,
                            width: aspect.width,
                            height: aspect.height,
                            gap,
                            padding,
                        });
                        expect(cells.length).toBe(getExpectedCollageSlotCount(layoutId));

                        for (let i = 0; i < cells.length; i++) {
                            const c = cells[i];
                            expect(c.index).toBe(i);
                            expect(c.width).toBeGreaterThan(0);
                            expect(c.height).toBeGreaterThan(0);
                            expect(c.x).toBeGreaterThanOrEqual(padding);
                            expect(c.y).toBeGreaterThanOrEqual(padding);
                            expect(c.x + c.width).toBeLessThanOrEqual(aspect.width - padding);
                            expect(c.y + c.height).toBeLessThanOrEqual(aspect.height - padding);

                            for (let j = i + 1; j < cells.length; j++) {
                                expect(rectsOverlap(c, cells[j])).toBe(false);
                            }
                        }
                    }

                    // Test dynamic mosaic layout across counts 2..6
                    for (const count of [2, 3, 4, 5, 6]) {
                        const cells = computeCollageCells({
                            layoutId: 'mosaic',
                            width: aspect.width,
                            height: aspect.height,
                            gap,
                            padding,
                            count,
                        });
                        expect(cells.length).toBe(count);

                        for (let i = 0; i < cells.length; i++) {
                            const c = cells[i];
                            expect(c.width).toBeGreaterThan(0);
                            expect(c.height).toBeGreaterThan(0);
                            expect(c.x).toBeGreaterThanOrEqual(padding);
                            expect(c.y).toBeGreaterThanOrEqual(padding);
                            expect(c.x + c.width).toBeLessThanOrEqual(aspect.width - padding);
                            expect(c.y + c.height).toBeLessThanOrEqual(aspect.height - padding);

                            for (let j = i + 1; j < cells.length; j++) {
                                expect(rectsOverlap(c, cells[j])).toBe(false);
                            }
                        }
                    }
                }
            }
        }
    });

    it('clamps extreme gaps and paddings gracefully without inverting cell sizes', () => {
        const cells = computeCollageCells({
            layoutId: '3x2',
            width: 80,
            height: 80,
            gap: 500,
            padding: 500,
        });
        expect(cells.length).toBe(6);
        for (const c of cells) {
            expect(c.width).toBeGreaterThan(0);
            expect(c.height).toBeGreaterThan(0);
        }
    });

    it('swaps collage slots immutably and handles out-of-bounds indices safely', () => {
        const original = ['a', 'b', 'c', 'd'];
        const swapped = swapItems(original, 0, 3);
        expect(swapped).toEqual(['d', 'b', 'c', 'a']);
        expect(original).toEqual(['a', 'b', 'c', 'd']);

        expect(swapItems(original, -1, 2)).toEqual(original);
        expect(swapItems(original, 0, 99)).toEqual(original);
        expect(swapItems(original, 2, 2)).toEqual(original);
    });

    it('computes exact zero-gap Before/After split partitions for vertical and horizontal orientations', () => {
        for (const splitPct of [0, 25, 50, 75, 100]) {
            const vert = computeCompareGeometry({
                width: 1200,
                height: 800,
                splitPct,
                orientation: 'vertical',
                dividerWidth: 4,
            });
            expect(vert.beforeClip.width + vert.afterClip.width).toBe(1200);
            expect(vert.beforeClip.x).toBe(0);
            expect(vert.afterClip.x).toBe(vert.beforeClip.width);
            expect(vert.divider.x1).toBe(vert.beforeClip.width);
            expect(vert.divider.x2).toBe(vert.beforeClip.width);

            const horiz = computeCompareGeometry({
                width: 1200,
                height: 800,
                splitPct,
                orientation: 'horizontal',
                dividerWidth: 6,
            });
            expect(horiz.beforeClip.height + horiz.afterClip.height).toBe(800);
            expect(horiz.beforeClip.y).toBe(0);
            expect(horiz.afterClip.y).toBe(horiz.beforeClip.height);
            expect(horiz.divider.y1).toBe(horiz.beforeClip.height);
            expect(horiz.divider.y2).toBe(horiz.beforeClip.height);
        }

        // Clamps out-of-range splitPct cleanly
        expect(
            computeCompareGeometry({ width: 1000, height: 500, splitPct: -25, orientation: 'vertical' })
                .splitPct
        ).toBe(0);
        expect(
            computeCompareGeometry({ width: 1000, height: 500, splitPct: 180, orientation: 'vertical' })
                .splitPct
        ).toBe(100);
    });

    it('Tier 5: renderCollageToCanvas clamps small (<40) and NaN dimensions consistently with computeCollageCells', () => {
        const fakeCanvas = {
            width: 0,
            height: 0,
            getContext: () => null,
        } as unknown as HTMLCanvasElement;

        const cellsSmall = renderCollageToCanvas(fakeCanvas, [], {
            layoutId: '2x1',
            width: 10,
            height: -5,
            gap: 4,
            padding: 4,
            borderRadius: 0,
            backgroundColor: '#000000',
            scale: 2,
            count: 2,
        });
        expect(fakeCanvas.width).toBe(80); // 40 * 2
        expect(fakeCanvas.height).toBe(80); // 40 * 2
        expect(cellsSmall.length).toBe(2);

        renderCollageToCanvas(fakeCanvas, [], {
            layoutId: '2x2',
            width: Number.NaN,
            height: Number.POSITIVE_INFINITY,
            gap: 8,
            padding: 8,
            borderRadius: 0,
            backgroundColor: '#000000',
            scale: 1,
            count: 4,
        });
        expect(fakeCanvas.width).toBe(1200);
        expect(fakeCanvas.height).toBe(1200);
    });
});
