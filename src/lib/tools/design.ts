export interface RgbColor {
    r: number;
    g: number;
    b: number;
}

export interface HslColor {
    h: number;
    s: number;
    l: number;
}

export interface CmykColor {
    c: number;
    m: number;
    y: number;
    k: number;
}

export interface WcagResult {
    ratio: number;
    aaNormal: boolean;
    aaLarge: boolean;
    aaaNormal: boolean;
    aaaLarge: boolean;
    level: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

export interface AccessibleSuggestion {
    target: 'AA' | 'AAA';
    hex: string;
    ratio: number;
    direction: 'darker' | 'lighter';
}

export type HarmonyScheme =
    | 'complementary'
    | 'analogous'
    | 'triadic'
    | 'split-complementary'
    | 'monochromatic';

function clamp(val: number, min: number, max: number): number {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
}

export function parseHex(hex: string): RgbColor | null {
    const clean = (hex || '').trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
        return {
            r: parseInt(clean[0] + clean[0], 16),
            g: parseInt(clean[1] + clean[1], 16),
            b: parseInt(clean[2] + clean[2], 16),
        };
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
        return {
            r: parseInt(clean.slice(0, 2), 16),
            g: parseInt(clean.slice(2, 4), 16),
            b: parseInt(clean.slice(4, 6), 16),
        };
    }
    return null;
}

export function formatHex({ r, g, b }: RgbColor): string {
    const toByteHex = (v: number) =>
        clamp(Math.round(Number.isFinite(v) ? v : 0), 0, 255)
            .toString(16)
            .padStart(2, '0');
    return `#${toByteHex(r)}${toByteHex(g)}${toByteHex(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;

    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

    let h = 0;
    if (d !== 0) {
        if (max === rn) h = ((gn - bn) / d) % 6;
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h = Math.round(h * 60);
        if (h < 0) h += 360;
    }

    return {
        h: Math.round(h) % 360,
        s: Math.round(s * 100),
        l: Math.round(l * 100),
    };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
    const safeH = Number.isFinite(h) ? h : 0;
    const hn = ((safeH % 360) + 360) % 360;
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;

    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;

    let rp = 0;
    let gp = 0;
    let bp = 0;

    if (hn < 60) {
        rp = c;
        gp = x;
    } else if (hn < 120) {
        rp = x;
        gp = c;
    } else if (hn < 180) {
        gp = c;
        bp = x;
    } else if (hn < 240) {
        gp = x;
        bp = c;
    } else if (hn < 300) {
        rp = x;
        bp = c;
    } else {
        rp = c;
        bp = x;
    }

    return {
        r: clamp(Math.round((rp + m) * 255), 0, 255),
        g: clamp(Math.round((gp + m) * 255), 0, 255),
        b: clamp(Math.round((bp + m) * 255), 0, 255),
    };
}

export function rgbToCmyk({ r, g, b }: RgbColor): CmykColor {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;

    const k = 1 - Math.max(rn, gn, bn);
    if (k >= 1) {
        return { c: 0, m: 0, y: 0, k: 100 };
    }
    const c = (1 - rn - k) / (1 - k);
    const m = (1 - gn - k) / (1 - k);
    const y = (1 - bn - k) / (1 - k);

    return {
        c: Math.round(c * 100),
        m: Math.round(m * 100),
        y: Math.round(y * 100),
        k: Math.round(k * 100),
    };
}

export function cmykToRgb({ c, m, y, k }: CmykColor): RgbColor {
    const cn = clamp(c, 0, 100) / 100;
    const mn = clamp(m, 0, 100) / 100;
    const yn = clamp(y, 0, 100) / 100;
    const kn = clamp(k, 0, 100) / 100;

    return {
        r: clamp(Math.round(255 * (1 - cn) * (1 - kn)), 0, 255),
        g: clamp(Math.round(255 * (1 - mn) * (1 - kn)), 0, 255),
        b: clamp(Math.round(255 * (1 - yn) * (1 - kn)), 0, 255),
    };
}

export function relativeLuminance({ r, g, b }: RgbColor): number {
    const linearize = (v: number) => {
        const s = clamp(v, 0, 255) / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function rawContrastRatio(c1: RgbColor, c2: RgbColor): number {
    const l1 = relativeLuminance(c1);
    const l2 = relativeLuminance(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function evaluateWcagContrast(fgHex: string, bgHex: string): WcagResult {
    const fg = parseHex(fgHex);
    const bg = parseHex(bgHex);
    if (!fg || !bg) {
        return {
            ratio: 0,
            aaNormal: false,
            aaLarge: false,
            aaaNormal: false,
            aaaLarge: false,
            level: 'Fail',
        };
    }

    const raw = rawContrastRatio(fg, bg);
    const ratio = Number(raw.toFixed(2));
    const aaNormal = raw >= 4.5;
    const aaLarge = raw >= 3.0;
    const aaaNormal = raw >= 7.0;
    const aaaLarge = raw >= 4.5;

    let level: WcagResult['level'] = 'Fail';
    if (aaaNormal) level = 'AAA';
    else if (aaNormal) level = 'AA';
    else if (aaLarge) level = 'AA Large';

    return { ratio, aaNormal, aaLarge, aaaNormal, aaaLarge, level };
}

export function calculateContrastRatio(bg: string, fg: string) {
    const res = evaluateWcagContrast(fg, bg);
    if (res.ratio === 0) return { ratio: 0, rating: 'Invalid' };
    const rating = res.aaaNormal ? 'Excellent (AAA)' : res.aaNormal ? 'Good (AA)' : 'Poor';
    return { ratio: res.ratio, rating };
}

export function suggestAccessibleForeground(fgHex: string, bgHex: string): AccessibleSuggestion[] {
    const fg = parseHex(fgHex);
    const bg = parseHex(bgHex);
    if (!fg || !bg) return [];

    const currentRatio = rawContrastRatio(fg, bg);
    const baseHsl = rgbToHsl(fg);
    const targets: Array<{ target: 'AA' | 'AAA'; threshold: number }> = [
        { target: 'AA', threshold: 4.5 },
        { target: 'AAA', threshold: 7.0 },
    ];

    const suggestions: AccessibleSuggestion[] = [];

    for (const { target, threshold } of targets) {
        if (currentRatio >= threshold) continue;

        let bestDarker: { hex: string; ratio: number; dist: number } | null = null;
        for (let l = Math.floor(baseHsl.l); l >= 0; l--) {
            const rgb = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l });
            const ratio = rawContrastRatio(rgb, bg);
            if (ratio >= threshold) {
                bestDarker = { hex: formatHex(rgb), ratio: Number(ratio.toFixed(2)), dist: Math.abs(l - baseHsl.l) };
                break;
            }
        }

        let bestLighter: { hex: string; ratio: number; dist: number } | null = null;
        for (let l = Math.ceil(baseHsl.l); l <= 100; l++) {
            const rgb = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l });
            const ratio = rawContrastRatio(rgb, bg);
            if (ratio >= threshold) {
                bestLighter = { hex: formatHex(rgb), ratio: Number(ratio.toFixed(2)), dist: Math.abs(l - baseHsl.l) };
                break;
            }
        }

        if (bestDarker && bestLighter) {
            if (bestDarker.dist <= bestLighter.dist) {
                suggestions.push({ target, hex: bestDarker.hex, ratio: bestDarker.ratio, direction: 'darker' });
            } else {
                suggestions.push({ target, hex: bestLighter.hex, ratio: bestLighter.ratio, direction: 'lighter' });
            }
        } else if (bestDarker) {
            suggestions.push({ target, hex: bestDarker.hex, ratio: bestDarker.ratio, direction: 'darker' });
        } else if (bestLighter) {
            suggestions.push({ target, hex: bestLighter.hex, ratio: bestLighter.ratio, direction: 'lighter' });
        } else {
            // Fallback to pure black or pure white whichever has higher contrast
            const blackRatio = rawContrastRatio({ r: 0, g: 0, b: 0 }, bg);
            const whiteRatio = rawContrastRatio({ r: 255, g: 255, b: 255 }, bg);
            if (blackRatio >= whiteRatio && blackRatio >= threshold) {
                suggestions.push({ target, hex: '#000000', ratio: Number(blackRatio.toFixed(2)), direction: 'darker' });
            } else if (whiteRatio >= threshold) {
                suggestions.push({ target, hex: '#FFFFFF', ratio: Number(whiteRatio.toFixed(2)), direction: 'lighter' });
            }
        }
    }

    return suggestions;
}

/**
 * Overflow-free color quantizer (fixes 256 -> #100 overflow bug).
 * Uses bounded 11-bin channel bucketing + true cluster averaging + perceptual distance filtering.
 */
export function quantizeColors(imageData: Uint8ClampedArray, topN = 5): string[] {
    const safeTopN = Number.isFinite(topN) ? topN : 5;
    const limit = Math.max(1, Math.min(16, Math.round(safeTopN)));
    const buckets = new Map<number, { rSum: number; gSum: number; bSum: number; count: number }>();

    for (let i = 0; i + 3 < imageData.length; i += 4) {
        const a = imageData[i + 3];
        if (a < 128) continue;

        const r = imageData[i];
        const g = imageData[i + 1];
        const b = imageData[i + 2];

        const br = Math.min(10, Math.floor(r / 24));
        const bg = Math.min(10, Math.floor(g / 24));
        const bb = Math.min(10, Math.floor(b / 24));
        const key = (br << 8) | (bg << 4) | bb;

        const existing = buckets.get(key);
        if (existing) {
            existing.rSum += r;
            existing.gSum += g;
            existing.bSum += b;
            existing.count += 1;
        } else {
            buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
        }
    }

    const candidates = Array.from(buckets.values())
        .sort((a, b) => b.count - a.count)
        .map((bucket) => ({
            r: clamp(Math.round(bucket.rSum / bucket.count), 0, 255),
            g: clamp(Math.round(bucket.gSum / bucket.count), 0, 255),
            b: clamp(Math.round(bucket.bSum / bucket.count), 0, 255),
        }));

    if (candidates.length === 0) return [];

    const rgbDist = (a: RgbColor, b: RgbColor) =>
        Math.sqrt((a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2);

    const selected: RgbColor[] = [];
    const thresholds = [42, 18, 0];

    for (const minDist of thresholds) {
        for (const cand of candidates) {
            if (selected.length >= limit) break;
            const hex = formatHex(cand);
            const alreadyExact = selected.some((s) => formatHex(s) === hex);
            if (alreadyExact) continue;
            if (minDist === 0 || selected.every((s) => rgbDist(s, cand) >= minDist)) {
                selected.push(cand);
            }
        }
        if (selected.length >= limit) break;
    }

    return selected.map(formatHex);
}

export function generateHarmoniousPalette(baseHex: string, scheme: HarmonyScheme): string[] {
    const rgb = parseHex(baseHex) ?? { r: 13, g: 148, b: 136 };
    const { h, s, l } = rgbToHsl(rgb);

    const make = (hue: number, sat = s, light = l) =>
        formatHex(hslToRgb({ h: ((hue % 360) + 360) % 360, s: clamp(sat, 5, 100), l: clamp(light, 8, 94) }));

    switch (scheme) {
        case 'complementary':
            return [
                make(h, s, clamp(l - 18, 12, 88)),
                make(h, s, l),
                make(h, clamp(s - 15, 10, 95), clamp(l + 20, 15, 92)),
                make(h + 180, s, l),
                make(h + 180, s, clamp(l - 15, 12, 88)),
            ];
        case 'analogous':
            return [
                make(h - 40, s, l),
                make(h - 20, s, l),
                make(h, s, l),
                make(h + 20, s, l),
                make(h + 40, s, l),
            ];
        case 'triadic':
            return [
                make(h, s, l),
                make(h, s, clamp(l + 18, 15, 90)),
                make(h + 120, s, l),
                make(h + 240, s, l),
                make(h + 240, s, clamp(l - 16, 12, 85)),
            ];
        case 'split-complementary':
            return [
                make(h, s, l),
                make(h, clamp(s - 10, 10, 95), clamp(l + 18, 15, 90)),
                make(h + 150, s, l),
                make(h + 210, s, l),
                make(h + 180, clamp(s - 25, 8, 85), clamp(l - 20, 12, 82)),
            ];
        case 'monochromatic':
        default:
            return [
                make(h, s, 18),
                make(h, s, 34),
                make(h, s, clamp(l, 20, 75)),
                make(h, clamp(s - 8, 10, 95), 72),
                make(h, clamp(s - 16, 8, 90), 88),
            ];
    }
}

export function exportPaletteCss(colors: string[], prefix = 'palette'): string {
    const safePrefix = (prefix || 'palette').replace(/[^a-zA-Z0-9_-]/g, '') || 'palette';
    const lines = colors.map((c, idx) => `  --${safePrefix}-${idx + 1}: ${c.toUpperCase()};`);
    return `:root {\n${lines.join('\n')}\n}`;
}

export function exportPaletteTailwind(colors: string[], prefix = 'brand'): string {
    const safePrefix = (prefix || 'brand').replace(/[^a-zA-Z0-9_-]/g, '') || 'brand';
    const lines = colors.map((c, idx) => `  --color-${safePrefix}-${(idx + 1) * 100}: ${c.toUpperCase()};`);
    return `@theme {\n${lines.join('\n')}\n}`;
}

export function exportPaletteJson(colors: string[]): string {
    const items = colors.map((hex, idx) => {
        const rgb = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
        return {
            name: `color-${idx + 1}`,
            hex: formatHex(rgb),
            rgb,
            hsl: rgbToHsl(rgb),
            cmyk: rgbToCmyk(rgb),
        };
    });
    return JSON.stringify(items, null, 2);
}

export function generateShadowCSS(
    x: number,
    y: number,
    blur: number,
    spread: number,
    color: string,
    opacity: number,
    inset = false
): string {
    const rgb = parseHex(color) ?? { r: 0, g: 0, b: 0 };
    const a = clamp(Number.isFinite(opacity) ? opacity : 0.25, 0, 1);
    const rgba = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Number(a.toFixed(2))})`;
    return `${inset ? 'inset ' : ''}${x}px ${y}px ${blur}px ${spread}px ${rgba}`;
}

export function generateGradientCSS(
    deg: number,
    color1: string,
    color2: string,
    color3?: string,
    type: 'linear' | 'radial' | 'conic' = 'linear'
): string {
    const stops = color3 ? `${color1}, ${color2}, ${color3}` : `${color1}, ${color2}`;
    if (type === 'radial') return `radial-gradient(circle, ${stops})`;
    if (type === 'conic') return `conic-gradient(from ${deg}deg, ${stops})`;
    return `linear-gradient(${deg}deg, ${stops})`;
}

/**
 * Pure deterministic SVG organic blob path generator (Mulberry32 PRNG).
 * Safe to call inside useMemo during render without impure Math.random().
 */
export function generateBlobPath(complexity: number, seed: number, smoothness = 0.35): string {
    const numPoints = clamp(Math.round(Number.isFinite(complexity) ? complexity : 6), 3, 16);
    const smooth = clamp(Number.isFinite(smoothness) ? smoothness : 0.35, 0.1, 0.55);

    // Mulberry32 deterministic PRNG
    let state = (Math.floor(Math.abs(seed || 1)) >>> 0) || 1;
    const nextRand = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    const cx = 100;
    const cy = 100;
    const baseRadius = 72;
    const variance = 22;

    const points: Array<{ x: number; y: number }> = [];
    const angleStep = (Math.PI * 2) / numPoints;

    for (let i = 0; i < numPoints; i++) {
        const angle = i * angleStep;
        const r = baseRadius + (nextRand() * 2 - 1) * variance;
        points.push({
            x: cx + Math.cos(angle) * r,
            y: cy + Math.sin(angle) * r,
        });
    }

    const fmt = (n: number) => Number(n.toFixed(2));
    const parts: string[] = [`M ${fmt(points[0].x)} ${fmt(points[0].y)}`];

    for (let i = 0; i < numPoints; i++) {
        const p0 = points[(i - 1 + numPoints) % numPoints];
        const p1 = points[i];
        const p2 = points[(i + 1) % numPoints];
        const p3 = points[(i + 2) % numPoints];

        const cp1x = p1.x + (p2.x - p0.x) * smooth;
        const cp1y = p1.y + (p2.y - p0.y) * smooth;
        const cp2x = p2.x - (p3.x - p1.x) * smooth;
        const cp2y = p2.y - (p3.y - p1.y) * smooth;

        parts.push(
            `C ${fmt(cp1x)} ${fmt(cp1y)}, ${fmt(cp2x)} ${fmt(cp2y)}, ${fmt(p2.x)} ${fmt(p2.y)}`
        );
    }

    parts.push('Z');
    return parts.join(' ');
}
