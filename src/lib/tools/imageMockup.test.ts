import { describe, expect, it } from 'vitest';
import {
    MOCKUP_ASPECT_PRESETS,
    MOCKUP_BG_PRESETS,
    computeLinearGradientCoords,
    computeMockupLayout,
    getMockupChromeMetrics,
    type MockupFrameType,
} from './imageMockup';

const ALL_FRAMES: readonly MockupFrameType[] = [
    'none',
    'macos-light',
    'macos-dark',
    'windows',
    'phone-frame',
    'glass-border',
];

describe('imageMockup pure presets & geometry engine', () => {
    it('provides at least 12 curated background presets with unique IDs and valid hex colors', () => {
        expect(MOCKUP_BG_PRESETS.length).toBeGreaterThanOrEqual(12);
        const ids = new Set<string>();
        for (const preset of MOCKUP_BG_PRESETS) {
            expect(ids.has(preset.id)).toBe(false);
            ids.add(preset.id);
            expect(preset.labelAr.trim().length).toBeGreaterThan(0);
            expect(preset.colors.length).toBeGreaterThanOrEqual(1);
            for (const color of preset.colors) {
                expect(color).toMatch(/^#[0-9A-Fa-f]{6}$/);
            }
        }
    });

    it('provides all 6 required social & auto aspect ratio presets', () => {
        const ids = MOCKUP_ASPECT_PRESETS.map((p) => p.id);
        expect(ids).toEqual(['auto', '16:9', '1.91:1', '1:1', '4:5', '9:16']);
        for (const preset of MOCKUP_ASPECT_PRESETS) {
            if (preset.id === 'auto') {
                expect(preset.width).toBe(0);
                expect(preset.height).toBe(0);
            } else {
                expect(preset.width).toBeGreaterThanOrEqual(1080);
                expect(preset.height).toBeGreaterThanOrEqual(627);
            }
        }
    });

    it('computes valid, strictly bounded, aspect-preserving layouts for every frame x aspect x HiDPI scale', () => {
        const imgW = 1440;
        const imgH = 900;
        const sourceAspect = imgW / imgH;

        for (const frame of ALL_FRAMES) {
            const chrome = getMockupChromeMetrics(frame);
            for (const preset of MOCKUP_ASPECT_PRESETS) {
                for (const scale of [1, 2] as const) {
                    const layout = computeMockupLayout({
                        imgWidth: imgW,
                        imgHeight: imgH,
                        aspectId: preset.id,
                        padding: 64,
                        frame,
                        borderRadius: 16,
                        scale,
                    });

                    // Export scale invariants
                    expect(layout.exportWidth).toBe(layout.canvasWidth * scale);
                    expect(layout.exportHeight).toBe(layout.canvasHeight * scale);

                    // Frame strictly inside canvas
                    expect(layout.frameRect.x).toBeGreaterThanOrEqual(0);
                    expect(layout.frameRect.y).toBeGreaterThanOrEqual(0);
                    expect(layout.frameRect.x + layout.frameRect.width).toBeLessThanOrEqual(
                        layout.canvasWidth
                    );
                    expect(layout.frameRect.y + layout.frameRect.height).toBeLessThanOrEqual(
                        layout.canvasHeight
                    );

                    // Image strictly inside frame with chrome offsets
                    expect(layout.imageRect.x).toBe(layout.frameRect.x + chrome.sideBezel);
                    expect(layout.imageRect.y).toBe(layout.frameRect.y + chrome.topBar);
                    expect(layout.imageRect.width).toBeGreaterThan(0);
                    expect(layout.imageRect.height).toBeGreaterThan(0);
                    expect(
                        layout.imageRect.x + layout.imageRect.width + chrome.sideBezel
                    ).toBe(layout.frameRect.x + layout.frameRect.width);
                    expect(
                        layout.imageRect.y + layout.imageRect.height + chrome.bottomBar
                    ).toBe(layout.frameRect.y + layout.frameRect.height);

                    // Preserves source aspect ratio without distortion
                    const renderedAspect = layout.imageRect.width / layout.imageRect.height;
                    expect(Math.abs(renderedAspect - sourceAspect)).toBeLessThanOrEqual(0.02);

                    // Fixed aspect canvas dimensions match preset exactly
                    if (preset.id !== 'auto') {
                        expect(layout.canvasWidth).toBe(preset.width);
                        expect(layout.canvasHeight).toBe(preset.height);
                    }
                }
            }
        }
    });

    it('clamps invalid, negative, NaN, and huge padding inputs safely without negative bounds', () => {
        const layout = computeMockupLayout({
            imgWidth: Number.NaN,
            imgHeight: -200,
            aspectId: '1:1',
            padding: 9999,
            frame: 'phone-frame',
            borderRadius: 500,
            scale: 2,
        });

        expect(layout.canvasWidth).toBe(1080);
        expect(layout.canvasHeight).toBe(1080);
        expect(layout.imageRect.width).toBeGreaterThan(0);
        expect(layout.imageRect.height).toBeGreaterThan(0);
        expect(layout.effectiveRadius).toBeLessThanOrEqual(48);
        expect(layout.exportWidth).toBe(2160);
    });

    it('computes CSS-aligned linear gradient endpoints for 0, 90, 135, and 180 degrees', () => {
        const g0 = computeLinearGradientCoords(200, 100, 0);
        expect(g0.x0).toBeCloseTo(100, 4);
        expect(g0.x1).toBeCloseTo(100, 4);
        expect(g0.y0).toBeGreaterThan(g0.y1); // bottom-to-top

        const g90 = computeLinearGradientCoords(200, 100, 90);
        expect(g90.x0).toBeCloseTo(0, 4);
        expect(g90.x1).toBeCloseTo(200, 4);
        expect(g90.y0).toBeCloseTo(50, 4);

        const g135 = computeLinearGradientCoords(100, 100, 135);
        expect(g135.x0).toBeLessThan(g135.x1);
        expect(g135.y0).toBeLessThan(g135.y1);

        const g180 = computeLinearGradientCoords(200, 100, 180);
        expect(g180.y0).toBeLessThan(g180.y1); // top-to-bottom
    });
});
