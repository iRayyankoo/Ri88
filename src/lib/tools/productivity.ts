import { generateSecurePassword } from './developer';

// ============================================================================
// 1. Bidirectional 7-Category Unit Converter (+ backward-compat convertUnit)
// ============================================================================

export type UnitType = 'len' | 'wgt' | 'tmp';

export type MeasurementCategory =
    | 'length'
    | 'weight'
    | 'temp'
    | 'area'
    | 'speed'
    | 'data'
    | 'volume';

export interface UnitDefinition {
    id: string;
    labelAr: string;
    symbol: string;
    toBase: number; // ignored for 'temp'
}

export const MEASUREMENT_CATEGORIES: Record<
    MeasurementCategory,
    { labelAr: string; units: readonly UnitDefinition[] }
> = {
    length: {
        labelAr: 'الطول',
        units: [
            { id: 'mm', labelAr: 'مليمتر', symbol: 'mm', toBase: 0.001 },
            { id: 'cm', labelAr: 'سنتيمتر', symbol: 'cm', toBase: 0.01 },
            { id: 'm', labelAr: 'متر', symbol: 'm', toBase: 1 },
            { id: 'km', labelAr: 'كيلومتر', symbol: 'km', toBase: 1000 },
            { id: 'in', labelAr: 'بوصة', symbol: 'in', toBase: 0.0254 },
            { id: 'ft', labelAr: 'قدم', symbol: 'ft', toBase: 0.3048 },
            { id: 'mi', labelAr: 'ميل', symbol: 'mi', toBase: 1609.344 },
        ],
    },
    weight: {
        labelAr: 'الوزن',
        units: [
            { id: 'mg', labelAr: 'مليغرام', symbol: 'mg', toBase: 0.001 },
            { id: 'g', labelAr: 'غرام', symbol: 'g', toBase: 1 },
            { id: 'kg', labelAr: 'كيلوغرام', symbol: 'kg', toBase: 1000 },
            { id: 'ton', labelAr: 'طن متري', symbol: 't', toBase: 1_000_000 },
            { id: 'oz', labelAr: 'أونصة', symbol: 'oz', toBase: 28.349523125 },
            { id: 'lb', labelAr: 'باوند', symbol: 'lb', toBase: 453.59237 },
        ],
    },
    temp: {
        labelAr: 'الحرارة',
        units: [
            { id: 'c', labelAr: 'مئوي (سيلسيوس)', symbol: '°C', toBase: 1 },
            { id: 'f', labelAr: 'فهرنهايت', symbol: '°F', toBase: 1 },
            { id: 'k', labelAr: 'كلفن', symbol: 'K', toBase: 1 },
        ],
    },
    area: {
        labelAr: 'المساحة',
        units: [
            { id: 'sqm', labelAr: 'متر مربع', symbol: 'm²', toBase: 1 },
            { id: 'sqkm', labelAr: 'كيلومتر مربع', symbol: 'km²', toBase: 1_000_000 },
            { id: 'hectare', labelAr: 'هكتار', symbol: 'ha', toBase: 10_000 },
            { id: 'sqft', labelAr: 'قدم مربع', symbol: 'ft²', toBase: 0.09290304 },
            { id: 'acre', labelAr: 'فدان (Acre)', symbol: 'ac', toBase: 4046.8564224 },
        ],
    },
    speed: {
        labelAr: 'السرعة',
        units: [
            { id: 'mps', labelAr: 'متر/ثانية', symbol: 'm/s', toBase: 1 },
            { id: 'kmh', labelAr: 'كم/ساعة', symbol: 'km/h', toBase: 1 / 3.6 },
            { id: 'mph', labelAr: 'ميل/ساعة', symbol: 'mph', toBase: 0.44704 },
            { id: 'knot', labelAr: 'عقدة بحرية', symbol: 'kn', toBase: 0.514444444 },
        ],
    },
    data: {
        labelAr: 'البيانات الرقمية',
        units: [
            { id: 'B', labelAr: 'بايت', symbol: 'B', toBase: 1 },
            { id: 'KB', labelAr: 'كيلوبايت (1024)', symbol: 'KB', toBase: 1024 },
            { id: 'MB', labelAr: 'ميجابايت', symbol: 'MB', toBase: 1024 ** 2 },
            { id: 'GB', labelAr: 'جيجابايت', symbol: 'GB', toBase: 1024 ** 3 },
            { id: 'TB', labelAr: 'تيرابايت', symbol: 'TB', toBase: 1024 ** 4 },
        ],
    },
    volume: {
        labelAr: 'الحجم والسعة',
        units: [
            { id: 'ml', labelAr: 'مليلتر', symbol: 'mL', toBase: 0.001 },
            { id: 'l', labelAr: 'لتر', symbol: 'L', toBase: 1 },
            { id: 'm3', labelAr: 'متر مكعب', symbol: 'm³', toBase: 1000 },
            { id: 'cup', labelAr: 'كوب قياسي', symbol: 'cup', toBase: 0.24 },
            { id: 'gal', labelAr: 'جالون أمريكي', symbol: 'gal', toBase: 3.785411784 },
        ],
    },
};

export function convertMeasurement(
    value: number,
    category: MeasurementCategory,
    fromId: string,
    toId: string
): number {
    if (!Number.isFinite(value)) throw new Error('قيمة غير صالحة');
    const spec = MEASUREMENT_CATEGORIES[category];
    if (!spec) throw new Error('فئة وحدات غير معروفة');

    const fromUnit = spec.units.find((u) => u.id === fromId);
    const toUnit = spec.units.find((u) => u.id === toId);
    if (!fromUnit || !toUnit) throw new Error('وحدة قياس غير صالحة');
    if (fromId === toId) return value;

    let result: number;
    if (category === 'temp') {
        let celsius = value;
        if (fromId === 'f') celsius = ((value - 32) * 5) / 9;
        else if (fromId === 'k') celsius = value - 273.15;

        if (toId === 'c') result = celsius;
        else if (toId === 'f') result = (celsius * 9) / 5 + 32;
        else result = celsius + 273.15;
    } else {
        result = (value * fromUnit.toBase) / toUnit.toBase;
    }

    if (!Number.isFinite(result)) {
        throw new Error('القيمة الناتجة تتجاوز النطاق الرياضي المدعوم');
    }
    return result;
}

export function convertToAllUnits(
    value: number,
    category: MeasurementCategory,
    fromId: string
): Array<{ unit: UnitDefinition; value: number }> {
    const spec = MEASUREMENT_CATEGORIES[category];
    if (!spec) return [];
    return spec.units.map((u) => ({
        unit: u,
        value: convertMeasurement(value, category, fromId, u.id),
    }));
}

const LEGACY_UNIT_MAP: Record<string, { cat: MeasurementCategory; id: string }> = {
    Meters: { cat: 'length', id: 'm' },
    Kilometers: { cat: 'length', id: 'km' },
    Feet: { cat: 'length', id: 'ft' },
    Miles: { cat: 'length', id: 'mi' },
    Grams: { cat: 'weight', id: 'g' },
    Kilograms: { cat: 'weight', id: 'kg' },
    Pounds: { cat: 'weight', id: 'lb' },
    Ounces: { cat: 'weight', id: 'oz' },
    Celsius: { cat: 'temp', id: 'c' },
    Fahrenheit: { cat: 'temp', id: 'f' },
    Kelvin: { cat: 'temp', id: 'k' },
};

export function convertUnit(value: number, type: UnitType, from: string, to: string): number {
    if (Number.isNaN(value)) throw new Error('Invalid value');
    if (from === to) return value;
    const f = LEGACY_UNIT_MAP[from];
    const t = LEGACY_UNIT_MAP[to];
    if (!f || !t || f.cat !== t.cat) throw new Error('Invalid unit');
    const expectedCat: MeasurementCategory =
        type === 'len' ? 'length' : type === 'wgt' ? 'weight' : 'temp';
    if (f.cat !== expectedCat) throw new Error('Invalid unit');
    return convertMeasurement(value, f.cat, f.id, t.id);
}

// ============================================================================
// 2. Cryptographically Secure Password Generator (delegates to CSPRNG)
// ============================================================================

export function generatePassword(
    len: number,
    opts: { upper: boolean; lower: boolean; num: boolean; sym: boolean; excludeAmbiguous?: boolean }
): string {
    return generateSecurePassword({
        length: len,
        upper: opts.upper,
        lower: opts.lower,
        digits: opts.num,
        symbols: opts.sym,
        excludeAmbiguous: opts.excludeAmbiguous,
    });
}

// ============================================================================
// 3. International Morse Code Encoder & Decoder
// ============================================================================

const CHAR_TO_MORSE: Readonly<Record<string, string>> = {
    A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.',
    G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..',
    M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
    S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-',
    Y: '-.--', Z: '--..',
    '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-',
    '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
    '.': '.-.-.-', ',': '--..--', '?': '..--..', '!': '-.-.--',
    '-': '-....-', '/': '-..-.', '@': '.--.-.', ':': '---...',
    '(': '-.--.', ')': '-.--.-', '&': '.-...', '=': '-...-', '+': '.-.-.',
};

const CHAR_TO_MORSE_MAP = new Map<string, string>(Object.entries(CHAR_TO_MORSE));

const MORSE_TO_CHAR_MAP = new Map<string, string>(
    Array.from(CHAR_TO_MORSE_MAP.entries()).map(([ch, code]) => [code, ch])
);

export function encodeMorse(text: string): string {
    if (!text || !text.trim()) return '';
    return text
        .trim()
        .toUpperCase()
        .split(/\s+/)
        .map((word) =>
            Array.from(word)
                .map((ch) => CHAR_TO_MORSE_MAP.get(ch) ?? '?')
                .join(' ')
        )
        .join(' / ');
}

export function decodeMorse(morse: string): string {
    if (!morse || !morse.trim()) return '';
    // Normalize 3+ spaces or '/' into explicit word boundaries
    const normalized = morse
        .trim()
        .replace(/[·•]/g, '.')
        .replace(/[—–−]/g, '-')
        .replace(/\s*\/\s*|\s{3,}/g, ' / ');

    return normalized
        .split(' / ')
        .map((word) =>
            word
                .trim()
                .split(/\s+/)
                .filter(Boolean)
                .map((token) => MORSE_TO_CHAR_MAP.get(token) ?? '?')
                .join('')
        )
        .join(' ');
}

// ============================================================================
// 4. Bidirectional BigInt Number Base Converter (Bin / Oct / Dec / Hex)
// ============================================================================

export type NumberBase = 2 | 8 | 10 | 16;

const BASE_PATTERNS: Record<NumberBase, RegExp> = {
    2: /^[01]+$/,
    8: /^[0-7]+$/,
    10: /^[0-9]+$/,
    16: /^[0-9a-fA-F]+$/,
};

export function normalizeArabicDigits(str: string): string {
    return (str || '')
        .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
        .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
        .replace(/٫/g, '.');
}

export function parseBaseBigInt(raw: string, base: NumberBase): bigint {
    const cleaned = normalizeArabicDigits(raw)
        .trim()
        .replace(/[_\s,]+/g, '');
    if (!cleaned) {
        throw new Error('يرجى إدخال رقم للتحويل');
    }

    const negative = cleaned.startsWith('-');
    let body = negative || cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;

    if (base === 16 && /^0x/i.test(body)) body = body.slice(2);
    else if (base === 2 && /^0b/i.test(body)) body = body.slice(2);
    else if (base === 8 && /^0o/i.test(body)) body = body.slice(2);

    if (!body || !BASE_PATTERNS[base].test(body)) {
        throw new Error(`الرقم يحتوي على خانات غير مسموحة في النظام ذي الأساس ${base}`);
    }

    let val: bigint;
    if (base === 16) val = BigInt(`0x${body}`);
    else if (base === 2) val = BigInt(`0b${body}`);
    else if (base === 8) val = BigInt(`0o${body}`);
    else val = BigInt(body);

    return negative ? -val : val;
}

export type BaseConvertResult =
    | {
          valid: true;
          binary: string;
          octal: string;
          decimal: string;
          hex: string;
          bitLength: number;
          isNegative: boolean;
      }
    | { valid: false; error: string };

export function convertNumberBase(raw: string, fromBase: NumberBase): BaseConvertResult {
    try {
        const value = parseBaseBigInt(raw, fromBase);
        const isNegative = value < BigInt(0);
        const abs = isNegative ? -value : value;
        const sign = isNegative ? '-' : '';
        const binAbs = abs.toString(2);

        return {
            valid: true,
            binary: `${sign}${binAbs}`,
            octal: `${sign}${abs.toString(8)}`,
            decimal: `${sign}${abs.toString(10)}`,
            hex: `${sign}${abs.toString(16).toUpperCase()}`,
            bitLength: abs === BigInt(0) ? 1 : binAbs.length,
            isNegative,
        };
    } catch (e: unknown) {
        return {
            valid: false,
            error: e instanceof Error ? e.message : 'رقم غير صالح',
        };
    }
}

// ============================================================================
// 5. Bill Splitter
// ============================================================================

export type BillSplitResult =
    | {
          valid: true;
          subtotal: number;
          tipAmount: number;
          total: number;
          perPerson: number;
          people: number;
      }
    | { valid: false; error: string };

export function splitBill(amount: number, people: number, tipPercent = 0): BillSplitResult {
    if (!Number.isFinite(amount) || amount < 0) {
        return { valid: false, error: 'يجب أن يكون مبلغ الفاتورة صفراً أو أكبر' };
    }
    if (!Number.isFinite(people) || people <= 0 || !Number.isInteger(people)) {
        return { valid: false, error: 'يجب أن يكون عدد الأشخاص عدداً صحيحاً أكبر من صفر' };
    }
    if (!Number.isFinite(tipPercent) || tipPercent < 0 || tipPercent > 200) {
        return { valid: false, error: 'نسبة الإكرامية/الخدمة غير صالحة' };
    }

    const tipAmount = (amount * tipPercent) / 100;
    const total = amount + tipAmount;
    const perPerson = total / people;
    if (!Number.isFinite(tipAmount) || !Number.isFinite(total) || !Number.isFinite(perPerson)) {
        return { valid: false, error: 'القيمة المدخلة تتجاوز النطاق الرياضي المدعوم' };
    }

    const subtotalOut = Number(amount.toFixed(2));
    const tipOut = Number(tipAmount.toFixed(2));
    const totalOut = Number(total.toFixed(2));
    const perPersonOut = Number(perPerson.toFixed(2));
    if (
        !Number.isFinite(subtotalOut) ||
        !Number.isFinite(tipOut) ||
        !Number.isFinite(totalOut) ||
        !Number.isFinite(perPersonOut)
    ) {
        return { valid: false, error: 'القيمة المدخلة تتجاوز النطاق الرياضي المدعوم' };
    }

    return {
        valid: true,
        subtotal: subtotalOut,
        tipAmount: tipOut,
        total: totalOut,
        perPerson: perPersonOut,
        people,
    };
}

// ============================================================================
// 6. Arabic-Aware List Processor
// ============================================================================

export type ListAction = 'asc' | 'desc' | 'reverse' | 'unique' | 'trim' | 'number';

export function processList(
    text: string,
    action: ListAction
): { output: string; beforeCount: number; afterCount: number } {
    const rawLines = text === '' ? [] : text.split(/\r?\n/);
    const beforeCount = rawLines.filter((l) => l.trim().length > 0).length;
    let lines = rawLines.map((l) => l.trim()).filter(Boolean);

    switch (action) {
        case 'asc':
            lines = [...lines].sort((a, b) =>
                a.localeCompare(b, 'ar', { numeric: true, sensitivity: 'base' })
            );
            break;
        case 'desc':
            lines = [...lines].sort((a, b) =>
                b.localeCompare(a, 'ar', { numeric: true, sensitivity: 'base' })
            );
            break;
        case 'reverse':
            lines = [...lines].reverse();
            break;
        case 'unique': {
            const seen = new Set<string>();
            lines = lines.filter((line) => {
                const key = line.toLowerCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
            });
            break;
        }
        case 'trim':
            lines = lines.map((l) => l.replace(/\s+/g, ' ').trim());
            break;
        case 'number':
            lines = lines.map((l, idx) => `${idx + 1}. ${l.replace(/^\d+[\.\-\)]\s*/, '')}`);
            break;
    }

    return {
        output: lines.join('\n'),
        beforeCount,
        afterCount: lines.length,
    };
}

// ============================================================================
// 7. Recipe Scaler (Arabic-Indic digits + Fractions + Mixed Numbers)
// ============================================================================

const UNICODE_FRACTIONS: Readonly<Record<string, number>> = {
    '½': 0.5,
    '¼': 0.25,
    '¾': 0.75,
    '⅓': 1 / 3,
    '⅔': 2 / 3,
    '⅛': 0.125,
    '⅜': 0.375,
    '⅝': 0.625,
    '⅞': 0.875,
};

function formatScaledQty(n: number): string {
    if (!Number.isFinite(n)) return '0';
    if (Math.abs(n) >= 1e15) {
        return n.toExponential(2);
    }
    const rounded = Math.round(n * 100) / 100;
    return Number.isInteger(rounded) ? String(rounded) : String(parseFloat(rounded.toFixed(2)));
}

export function scaleRecipe(
    recipeText: string,
    currentServings: number,
    targetServings: number
): { valid: boolean; output: string; ratio: number; error?: string } {
    if (!Number.isFinite(currentServings) || currentServings <= 0) {
        return {
            valid: false,
            output: recipeText,
            ratio: 1,
            error: 'يجب أن يكون عدد الحصص الحالي أكبر من صفر',
        };
    }
    if (!Number.isFinite(targetServings) || targetServings <= 0) {
        return {
            valid: false,
            output: recipeText,
            ratio: 1,
            error: 'يجب أن يكون عدد الحصص المطلوب أكبر من صفر',
        };
    }

    const ratio = targetServings / currentServings;
    const roundedRatio = Number(ratio.toFixed(4));
    if (!Number.isFinite(ratio) || ratio <= 0 || !Number.isFinite(roundedRatio)) {
        return {
            valid: false,
            output: recipeText,
            ratio: 1,
            error: 'نسبة تعديل الحصص تتجاوز النطاق الرياضي المدعوم',
        };
    }

    const normalized = normalizeArabicDigits(recipeText || '');

    const parseArabicVerbalFraction = (phrase: string): number => {
        const compact = phrase.replace(/\s+/g, ' ').trim();
        if (compact === 'نصف' || compact === 'نص') return 0.5;
        if (compact === 'ربع') return 0.25;
        if (compact === 'ثلث') return 1 / 3;
        if (/^ثلاثة?\s+[أا]رباع$/.test(compact)) return 0.75;
        return 0;
    };

    let overflowed = false;
    const scaleValue = (val: number): string => {
        const scaled = val * ratio;
        if (!Number.isFinite(scaled)) {
            overflowed = true;
            return '0';
        }
        return formatScaledQty(scaled);
    };

    // Replace Arabic mixed verbal fractions (٢ ونصف), mixed numbers (1 1/2), unicode mixed (1½),
    // slash fractions (1/2), unicode fractions (½), standalone Arabic verbal fractions (نصف / ربع), and plain numbers (2.5)
    const qtyRegex =
        /(\d+)\s+و\s*(ثلاثة?\s+[أا]رباع|نصف|نص|ربع|ثلث)(?!\p{L})|(\d+)\s+(\d+)\/(\d+)|(\d+)\s*([½¼¾⅓⅔⅛⅜⅝⅞])|(\d+)\/(\d+)|([½¼¾⅓⅔⅛⅜⅝⅞])|(?<![\p{L}\d])(ثلاثة?\s+[أا]رباع|نصف|نص|ربع|ثلث)(?!\p{L})|(\d+(?:\.\d+)?)/gu;

    const output = normalized.replace(
        qtyRegex,
        (
            match,
            arabicMixedWhole,
            arabicMixedFrac,
            mixedWhole,
            mixedNum,
            mixedDen,
            uniWhole,
            uniFracInMixed,
            fracNum,
            fracDen,
            uniFrac,
            standaloneArabicFrac,
            plainNum
        ) => {
            if (arabicMixedWhole !== undefined && arabicMixedFrac !== undefined) {
                const val = Number(arabicMixedWhole) + parseArabicVerbalFraction(arabicMixedFrac);
                return scaleValue(val);
            }
            if (mixedWhole !== undefined && mixedNum !== undefined && mixedDen !== undefined) {
                const den = Number(mixedDen);
                if (den === 0) return match;
                const val = Number(mixedWhole) + Number(mixedNum) / den;
                return scaleValue(val);
            }
            if (uniWhole !== undefined && uniFracInMixed !== undefined) {
                const val = Number(uniWhole) + (UNICODE_FRACTIONS[uniFracInMixed] ?? 0);
                return scaleValue(val);
            }
            if (fracNum !== undefined && fracDen !== undefined) {
                const den = Number(fracDen);
                if (den === 0) return match;
                return scaleValue(Number(fracNum) / den);
            }
            if (uniFrac !== undefined) {
                const val = UNICODE_FRACTIONS[uniFrac] ?? 0;
                return scaleValue(val);
            }
            if (standaloneArabicFrac !== undefined) {
                const val = parseArabicVerbalFraction(standaloneArabicFrac);
                return scaleValue(val);
            }
            if (plainNum !== undefined) {
                return scaleValue(Number(plainNum));
            }
            return match;
        }
    );

    if (overflowed) {
        return {
            valid: false,
            output: recipeText,
            ratio: 1,
            error: 'إحدى الكميات الناتجة تتجاوز النطاق الرياضي المدعوم',
        };
    }

    return { valid: true, output, ratio: roundedRatio };
}

// ============================================================================
// 8. Reading Plan Calculator (Gregorian + Umm al-Qura Hijri)
// ============================================================================

export type ReadingPlanResult =
    | {
          valid: true;
          days: number;
          weeks: number;
          finishDate: Date;
          gregorianAr: string;
          hijriAr: string;
          milestones: Array<{ label: string; page: number; day: number }>;
      }
    | { valid: false; error: string };

const MAX_READING_PLAN_DAYS = 365_000;

export function calculateReadingPlan(
    pages: number,
    perDay: number,
    startDate = new Date()
): ReadingPlanResult {
    if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime())) {
        return { valid: false, error: 'تاريخ البداية غير صالح' };
    }
    if (!Number.isFinite(pages) || pages < 1) {
        return { valid: false, error: 'يجب أن يكون عدد صفحات الكتاب صفحة واحدة على الأقل' };
    }
    if (!Number.isFinite(perDay) || perDay < 1) {
        return { valid: false, error: 'يجب أن يكون عدد الصفحات اليومي صفحة واحدة على الأقل' };
    }

    const totalPages = Math.round(pages);
    const daily = Math.round(perDay);
    const days = Math.ceil(totalPages / daily);
    if (!Number.isFinite(days) || days > MAX_READING_PLAN_DAYS) {
        return {
            valid: false,
            error: 'المدة المحسوبة طويلة جداً (تتجاوز 1000 سنة) — يرجى تقليل عدد الصفحات أو زيادة الورد اليومي',
        };
    }
    const weeks = Number((days / 7).toFixed(1));

    const finishDate = new Date(startDate.getTime());
    finishDate.setDate(finishDate.getDate() + days);
    if (Number.isNaN(finishDate.getTime())) {
        return { valid: false, error: 'تاريخ الانتهاء خارج النطاق الزمني المدعوم' };
    }

    let gregorianAr = finishDate.toISOString().slice(0, 10);
    let hijriAr = '';
    try {
        gregorianAr = new Intl.DateTimeFormat('ar-SA', { dateStyle: 'full' }).format(finishDate);
    } catch {
        gregorianAr = finishDate.toDateString();
    }
    try {
        hijriAr = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
            dateStyle: 'full',
        }).format(finishDate);
    } catch {
        hijriAr = '';
    }

    const milestones: Array<{ label: string; page: number; day: number }> = [25, 50, 75, 100].map(
        (pct) => {
            const targetPage = Math.min(totalPages, Math.ceil((totalPages * pct) / 100));
            return {
                label: `${pct}%`,
                page: targetPage,
                day: Math.min(days, Math.ceil(targetPage / daily)),
            };
        }
    );

    return {
        valid: true,
        days,
        weeks,
        finishDate,
        gregorianAr,
        hijriAr,
        milestones,
    };
}
