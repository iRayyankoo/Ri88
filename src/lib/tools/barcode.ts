export type BarcodeFormat = 'code128' | 'ean13';

export interface BarcodeEncodeResult {
    format: BarcodeFormat;
    value: string;
    displayText: string;
    bars: string;
    quietZoneModules: number;
    rightQuietZoneModules?: number;
    guardIndices?: number[];
    checkDigit?: number;
}

export interface BarcodeRenderOptions {
    moduleWidth?: number;
    height?: number;
    fgColor?: string;
    bgColor?: string;
    showText?: boolean;
    fontSize?: number;
}

// ISO/IEC 15417 Code128 run-length patterns (indices 0..106)
// Entries 0..105 have 6 alternating bar/space widths summing to 11.
// Entry 106 (Stop) has 7 alternating bar/space widths summing to 13.
const CODE128_PATTERNS: readonly string[] = [
    '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
    '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
    '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
    '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
    '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
    '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
    '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
    '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
    '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
    '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
    '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
    '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
    '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
    '211214', '211232', '2331112',
];

const CODE128_START_B = 104;
const CODE128_STOP = 106;

// ISO/IEC 15420 EAN-13 L / G / R 7-module digit encodings
const EAN_L: readonly string[] = [
    '0001101', '0011001', '0010011', '0111101', '0100011',
    '0110001', '0101111', '0111011', '0110111', '0001011',
];

const EAN_G: readonly string[] = [
    '0100111', '0110011', '0011011', '0100001', '0011101',
    '0111001', '0000101', '0010001', '0001001', '0010111',
];

const EAN_R: readonly string[] = [
    '1110010', '1100110', '1101100', '1000010', '1011100',
    '1001110', '1010000', '1000100', '1001000', '1110100',
];

const EAN13_PARITY: readonly string[] = [
    'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
    'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

function runsToBinary(pattern: string): string {
    let out = '';
    for (let i = 0; i < pattern.length; i++) {
        const bit = i % 2 === 0 ? '1' : '0';
        out += bit.repeat(Number(pattern[i]));
    }
    return out;
}

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizeColor(color: string | undefined, fallback: string): string {
    const trimmed = (color || '').trim();
    return /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ? trimmed : fallback;
}

export function calculateEan13CheckDigit(digits12: string): number {
    const clean = digits12.replace(/[\s-]+/g, '');
    if (!/^\d{12}$/.test(clean)) {
        throw new Error('يجب إدخال 12 رقماً لحساب خانة التحقق لباركود EAN-13');
    }
    let sum = 0;
    for (let i = 0; i < 12; i++) {
        const digit = clean.charCodeAt(i) - 48;
        sum += i % 2 === 0 ? digit : digit * 3;
    }
    return (10 - (sum % 10)) % 10;
}

export function validateEan13(code: string): {
    valid: boolean;
    normalized?: string;
    expectedCheckDigit?: number;
    error?: string;
} {
    const clean = (code || '').replace(/[\s-]+/g, '');
    if (!/^\d{12,13}$/.test(clean)) {
        return {
            valid: false,
            error: 'يتطلب باركود EAN-13 إدخال 12 أو 13 رقماً إنجليزياً فقط',
        };
    }

    const base12 = clean.slice(0, 12);
    const expected = calculateEan13CheckDigit(base12);

    if (clean.length === 12) {
        return {
            valid: true,
            normalized: `${base12}${expected}`,
            expectedCheckDigit: expected,
        };
    }

    const provided = clean.charCodeAt(12) - 48;
    if (provided !== expected) {
        return {
            valid: false,
            expectedCheckDigit: expected,
            error: `خانة التحقق غير صحيحة (الرقم الأخير يجب أن يكون ${expected} بدلاً من ${provided})`,
        };
    }

    return {
        valid: true,
        normalized: clean,
        expectedCheckDigit: expected,
    };
}

export function encodeEan13(input: string): BarcodeEncodeResult {
    const check = validateEan13(input);
    if (!check.valid || !check.normalized) {
        throw new Error(check.error || 'قيمة EAN-13 غير صالحة');
    }

    const digits = check.normalized;
    const firstDigit = digits.charCodeAt(0) - 48;
    const parity = EAN13_PARITY[firstDigit];

    let bars = '101'; // Start guard (indices 0..2)

    // Left 6 digits (indices 3..44)
    for (let i = 0; i < 6; i++) {
        const d = digits.charCodeAt(i + 1) - 48;
        bars += parity[i] === 'L' ? EAN_L[d] : EAN_G[d];
    }

    bars += '01010'; // Center guard (indices 45..49)

    // Right 6 digits (indices 50..91)
    for (let i = 0; i < 6; i++) {
        const d = digits.charCodeAt(i + 7) - 48;
        bars += EAN_R[d];
    }

    bars += '101'; // End guard (indices 92..94)

    return {
        format: 'ean13',
        value: digits,
        displayText: `${digits[0]} ${digits.slice(1, 7)} ${digits.slice(7)}`,
        bars,
        quietZoneModules: 11,
        rightQuietZoneModules: 7,
        guardIndices: [0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94],
        checkDigit: check.expectedCheckDigit,
    };
}

export const MAX_CODE128_LENGTH = 128;

export function encodeCode128B(input: string): BarcodeEncodeResult {
    if (!input || input.length === 0) {
        throw new Error('يرجى إدخال نص لتوليد باركود Code128');
    }
    if (input.length > MAX_CODE128_LENGTH) {
        throw new Error(`الحد الأقصى لطول النص في باركود Code128 هو ${MAX_CODE128_LENGTH} حرفاً`);
    }

    const values: number[] = [];
    for (let i = 0; i < input.length; i++) {
        const code = input.charCodeAt(i);
        if (code < 32 || code > 126) {
            throw new Error('يدعم Code128 الأحرف الإنجليزية والأرقام والرموز القياسية (ASCII) فقط');
        }
        values.push(code - 32);
    }

    let checksum = CODE128_START_B;
    for (let i = 0; i < values.length; i++) {
        checksum += values[i] * (i + 1);
    }
    checksum %= 103;

    let bars = runsToBinary(CODE128_PATTERNS[CODE128_START_B]);
    for (const val of values) {
        bars += runsToBinary(CODE128_PATTERNS[val]);
    }
    bars += runsToBinary(CODE128_PATTERNS[checksum]);
    bars += runsToBinary(CODE128_PATTERNS[CODE128_STOP]);

    return {
        format: 'code128',
        value: input,
        displayText: input,
        bars,
        quietZoneModules: 10,
        rightQuietZoneModules: 10,
        checkDigit: checksum,
    };
}

export function encodeBarcode(format: BarcodeFormat, input: string): BarcodeEncodeResult {
    return format === 'ean13' ? encodeEan13(input) : encodeCode128B(input);
}

interface BarRect {
    x: number;
    width: number;
    height: number;
}

function computeBarRects(result: BarcodeEncodeResult, moduleWidth: number, barHeight: number): BarRect[] {
    const leftQuiet = result.quietZoneModules;
    const guardSet = new Set(result.guardIndices ?? []);
    const guardExtension = result.format === 'ean13' ? Math.round(barHeight * 0.12) : 0;

    const rects: BarRect[] = [];
    let i = 0;
    while (i < result.bars.length) {
        if (result.bars[i] !== '1') {
            i++;
            continue;
        }
        const isGuard = guardSet.has(i);
        let runEnd = i + 1;
        while (
            runEnd < result.bars.length &&
            result.bars[runEnd] === '1' &&
            guardSet.has(runEnd) === isGuard
        ) {
            runEnd++;
        }
        rects.push({
            x: (leftQuiet + i) * moduleWidth,
            width: (runEnd - i) * moduleWidth,
            height: isGuard ? barHeight + guardExtension : barHeight,
        });
        i = runEnd;
    }
    return rects;
}

export function renderBarcodeSvg(result: BarcodeEncodeResult, opts?: BarcodeRenderOptions): string {
    const moduleWidth = Math.max(1, Math.min(8, Math.round(opts?.moduleWidth ?? 2)));
    const barHeight = Math.max(30, Math.min(300, Math.round(opts?.height ?? 90)));
    const fgColor = sanitizeColor(opts?.fgColor, '#000000');
    const bgColor = sanitizeColor(opts?.bgColor, '#ffffff');
    const showText = opts?.showText ?? true;
    const fontSize = Math.max(10, Math.min(28, Math.round(opts?.fontSize ?? 14)));

    const leftQuiet = result.quietZoneModules;
    const rightQuiet = result.rightQuietZoneModules ?? leftQuiet;
    const totalModules = leftQuiet + result.bars.length + rightQuiet;
    const width = totalModules * moduleWidth;
    const topPad = 10;
    const textArea = showText ? fontSize + 14 : 10;
    const guardExtra = result.format === 'ean13' ? Math.round(barHeight * 0.12) : 0;
    const totalHeight = topPad + barHeight + Math.max(guardExtra, 0) + textArea;

    const rects = computeBarRects(result, moduleWidth, barHeight);
    const rectMarkup = rects
        .map((r) => `  <rect x="${r.x}" y="${topPad}" width="${r.width}" height="${r.height}" fill="${fgColor}" />`)
        .join('\n');

    const textMarkup = showText
        ? `\n  <text x="${width / 2}" y="${topPad + barHeight + guardExtra + fontSize + 2}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="${fontSize}" font-weight="600" fill="${fgColor}">${escapeXml(result.displayText)}</text>`
        : '';

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalHeight}" viewBox="0 0 ${width} ${totalHeight}" shape-rendering="crispEdges">\n  <rect x="0" y="0" width="${width}" height="${totalHeight}" fill="${bgColor}" />\n${rectMarkup}${textMarkup}\n</svg>`;
}

export function renderBarcodeToCanvas(
    canvas: HTMLCanvasElement,
    result: BarcodeEncodeResult,
    opts?: BarcodeRenderOptions
): void {
    const moduleWidth = Math.max(1, Math.min(8, Math.round(opts?.moduleWidth ?? 2)));
    const barHeight = Math.max(30, Math.min(300, Math.round(opts?.height ?? 90)));
    const fgColor = sanitizeColor(opts?.fgColor, '#000000');
    const bgColor = sanitizeColor(opts?.bgColor, '#ffffff');
    const showText = opts?.showText ?? true;
    const fontSize = Math.max(10, Math.min(28, Math.round(opts?.fontSize ?? 14)));

    const leftQuiet = result.quietZoneModules;
    const rightQuiet = result.rightQuietZoneModules ?? leftQuiet;
    const totalModules = leftQuiet + result.bars.length + rightQuiet;
    const width = totalModules * moduleWidth;
    const topPad = 10;
    const guardExtra = result.format === 'ean13' ? Math.round(barHeight * 0.12) : 0;
    const textArea = showText ? fontSize + 14 : 10;
    const totalHeight = topPad + barHeight + guardExtra + textArea;

    canvas.width = width;
    canvas.height = totalHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, width, totalHeight);

    ctx.fillStyle = fgColor;
    const rects = computeBarRects(result, moduleWidth, barHeight);
    for (const r of rects) {
        ctx.fillRect(r.x, topPad, r.width, r.height);
    }

    if (showText) {
        ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(result.displayText, width / 2, topPad + barHeight + guardExtra + fontSize + 2);
    }
}
