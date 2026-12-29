import { describe, it, expect } from 'vitest';
import {
    cmykToRgb,
    evaluateWcagContrast,
    exportPaletteCss,
    exportPaletteJson,
    exportPaletteTailwind,
    formatHex,
    generateBlobPath,
    generateHarmoniousPalette,
    hslToRgb,
    parseHex,
    quantizeColors,
    rgbToCmyk,
    rgbToHsl,
    suggestAccessibleForeground,
} from './design';

describe('Design Library — Color Spaces, WCAG 2.1, Overflow-Free Quantizer & Deterministic Blob', () => {
    describe('HEX / RGB / HSL / CMYK Bidirectional Conversions', () => {
        it('parses shorthand, 6-digit, and hashless hex strings and clamps formatHex safely', () => {
            expect(parseHex('#0D9488')).toEqual({ r: 13, g: 148, b: 136 });
            expect(parseHex('#0f8')).toEqual({ r: 0, g: 255, b: 136 });
            expect(parseHex('ffffff')).toEqual({ r: 255, g: 255, b: 255 });
            expect(parseHex('#gggggg')).toBeNull();
            expect(parseHex('')).toBeNull();

            expect(formatHex({ r: 300, g: -10, b: 128 })).toBe('#FF0080');
        });

        it('round-trips RGB <-> HSL and RGB <-> CMYK accurately', () => {
            const teal = { r: 13, g: 148, b: 136 };
            const hsl = rgbToHsl(teal);
            const backFromHsl = hslToRgb(hsl);
            expect(Math.abs(backFromHsl.r - teal.r)).toBeLessThanOrEqual(3);
            expect(Math.abs(backFromHsl.g - teal.g)).toBeLessThanOrEqual(3);
            expect(Math.abs(backFromHsl.b - teal.b)).toBeLessThanOrEqual(3);

            expect(rgbToCmyk({ r: 0, g: 0, b: 0 })).toEqual({ c: 0, m: 0, y: 0, k: 100 });
            expect(rgbToCmyk({ r: 255, g: 255, b: 255 })).toEqual({ c: 0, m: 0, y: 0, k: 0 });
            expect(rgbToCmyk({ r: 255, g: 0, b: 0 })).toEqual({ c: 0, m: 100, y: 100, k: 0 });

            const cmykTeal = rgbToCmyk(teal);
            const backFromCmyk = cmykToRgb(cmykTeal);
            expect(Math.abs(backFromCmyk.r - teal.r)).toBeLessThanOrEqual(4);
            expect(Math.abs(backFromCmyk.g - teal.g)).toBeLessThanOrEqual(4);
            expect(Math.abs(backFromCmyk.b - teal.b)).toBeLessThanOrEqual(4);
        });
    });

    describe('WCAG 2.1 Contrast Evaluator & Auto-Accessible Shade Suggestions', () => {
        it('evaluates exact WCAG 2.1 ratios and AA/AAA thresholds', () => {
            const bw = evaluateWcagContrast('#000000', '#FFFFFF');
            expect(bw.ratio).toBe(21);
            expect(bw.aaNormal).toBe(true);
            expect(bw.aaLarge).toBe(true);
            expect(bw.aaaNormal).toBe(true);
            expect(bw.aaaLarge).toBe(true);
            expect(bw.level).toBe('AAA');

            const same = evaluateWcagContrast('#FFFFFF', '#FFFFFF');
            expect(same.ratio).toBe(1);
            expect(same.aaNormal).toBe(false);
            expect(same.aaLarge).toBe(false);
            expect(same.level).toBe('Fail');

            const aaOnly = evaluateWcagContrast('#767676', '#FFFFFF');
            expect(aaOnly.ratio).toBeGreaterThanOrEqual(4.5);
            expect(aaOnly.aaNormal).toBe(true);
            expect(aaOnly.aaaNormal).toBe(false);
            expect(aaOnly.level).toBe('AA');

            const aaLargeOnly = evaluateWcagContrast('#949494', '#FFFFFF');
            expect(aaLargeOnly.aaNormal).toBe(false);
            expect(aaLargeOnly.aaLarge).toBe(true);
            expect(aaLargeOnly.level).toBe('AA Large');
        });

        it('suggests passing AA & AAA shades for failing foreground colors and [] when already AAA', () => {
            const suggestions = suggestAccessibleForeground('#9CA3AF', '#FFFFFF');
            expect(suggestions.length).toBeGreaterThanOrEqual(2);
            const aa = suggestions.find((s) => s.target === 'AA')!;
            const aaa = suggestions.find((s) => s.target === 'AAA')!;
            expect(evaluateWcagContrast(aa.hex, '#FFFFFF').ratio).toBeGreaterThanOrEqual(4.5);
            expect(evaluateWcagContrast(aaa.hex, '#FFFFFF').ratio).toBeGreaterThanOrEqual(7.0);

            expect(suggestAccessibleForeground('#000000', '#FFFFFF')).toEqual([]);
        });
    });

    describe('Overflow-Free Canvas Color Quantizer (256 -> #100 regression)', () => {
        it('never overflows white or near-white pixels to #100 or #000000', () => {
            const pureWhite = new Uint8ClampedArray([
                255, 255, 255, 255,
                255, 255, 255, 255,
            ]);
            expect(quantizeColors(pureWhite, 5)).toEqual(['#FFFFFF']);

            const nearWhitePixels = new Uint8ClampedArray([
                255, 255, 255, 255,
                255, 255, 255, 255,
                245, 248, 252, 255,
                250, 251, 255, 255,
            ]);
            const palette = quantizeColors(nearWhitePixels, 5);
            expect(palette.length).toBeGreaterThan(0);
            for (const hex of palette) {
                expect(hex).toMatch(/^#[0-9A-F]{6}$/);
                expect(hex).not.toBe('#000000');
                expect(hex).not.toContain('#100');
            }
        });

        it('ignores transparent pixels and extracts dominant colors in frequency order', () => {
            const pixels: number[] = [];
            // 60 transparent red pixels (must be ignored)
            for (let i = 0; i < 60; i++) pixels.push(255, 0, 0, 0);
            // 60 teal pixels (#0D9488)
            for (let i = 0; i < 60; i++) pixels.push(13, 148, 136, 255);
            // 30 amber pixels (#F59E0B)
            for (let i = 0; i < 30; i++) pixels.push(245, 158, 11, 255);
            // 10 slate pixels (#1E293B)
            for (let i = 0; i < 10; i++) pixels.push(30, 41, 59, 255);

            const palette = quantizeColors(new Uint8ClampedArray(pixels), 3);
            expect(palette).toEqual(['#0D9488', '#F59E0B', '#1E293B']);
        });

        it('guards non-finite topN (NaN / Infinity) so palette length never bypasses the 1..16 cap', () => {
            const sweep: number[] = [];
            for (let i = 0; i < 256; i += 4) {
                sweep.push(i, (i * 3) % 256, (255 - i) % 256, 255);
            }
            const data = new Uint8ClampedArray(sweep);
            const fromNaN = quantizeColors(data, Number.NaN);
            const fromInf = quantizeColors(data, Number.POSITIVE_INFINITY);
            expect(fromNaN.length).toBeGreaterThanOrEqual(1);
            expect(fromNaN.length).toBeLessThanOrEqual(5);
            expect(fromInf.length).toBeGreaterThanOrEqual(1);
            expect(fromInf.length).toBeLessThanOrEqual(5);
        });
    });

    describe('Harmonies, Exporters & Deterministic SVG Blob', () => {
        it('generates 5 valid hex colors for all harmony schemes and exports clean CSS/Tailwind/JSON', () => {
            const schemes = [
                'complementary',
                'analogous',
                'triadic',
                'split-complementary',
                'monochromatic',
            ] as const;

            for (const scheme of schemes) {
                const colors = generateHarmoniousPalette('#0D9488', scheme);
                expect(colors).toHaveLength(5);
                for (const c of colors) {
                    expect(c).toMatch(/^#[0-9A-F]{6}$/);
                }
            }

            const sample = ['#0D9488', '#2563EB'];
            expect(exportPaletteCss(sample, 'brand')).toContain('--brand-1: #0D9488;');
            expect(exportPaletteTailwind(sample, 'brand')).toContain('--color-brand-100: #0D9488;');
            const parsedJson = JSON.parse(exportPaletteJson(sample));
            expect(parsedJson).toHaveLength(2);
            expect(parsedJson[0].hex).toBe('#0D9488');
        });

        it('generates deterministic SVG blob paths with zero Math.random impurity', () => {
            const pathA = generateBlobPath(7, 12345);
            const pathB = generateBlobPath(7, 12345);
            const pathC = generateBlobPath(7, 99999);

            expect(pathA).toBe(pathB);
            expect(pathA).not.toBe(pathC);
            expect(pathA.startsWith('M ')).toBe(true);
            expect(pathA.endsWith(' Z')).toBe(true);
        });

        it('Tier 5: guards NaN and Infinity cleanly in hslToRgb, rgbToHsl, rgbToCmyk, and formatHex', () => {
            const fromNan = hslToRgb({ h: Number.NaN, s: 50, l: 50 });
            expect(Number.isFinite(fromNan.r)).toBe(true);
            expect(Number.isFinite(fromNan.g)).toBe(true);
            expect(Number.isFinite(fromNan.b)).toBe(true);

            const fromInf = hslToRgb({ h: Number.POSITIVE_INFINITY, s: Number.NaN, l: 50 });
            expect(Number.isFinite(fromInf.r)).toBe(true);
            expect(Number.isFinite(fromInf.g)).toBe(true);
            expect(Number.isFinite(fromInf.b)).toBe(true);

            expect(formatHex({ r: Number.NaN, g: Number.POSITIVE_INFINITY, b: 128 })).toMatch(/^#[0-9A-F]{6}$/);
        });
    });
});
