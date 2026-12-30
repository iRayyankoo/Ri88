import {
    createLocalMiddayDate,
    getNextHijriOccurrence,
    getTodayHijri,
    gregorianToHijri,
    parseIsoDateLocal,
} from './hijri';

// Re-export canonical ZATCA functions & types for backwards compatibility with tools.test.ts
export {
    ZATCA_TAG_LABELS,
    bytesToHex,
    decodeZatcaTlv,
    encodeZatcaTlv,
    encodeZatcaTlvDetailed,
    formatZatcaAmount,
    formatZatcaTimestamp,
    getUtf8ByteLength,
    validateSaudiVatNumber,
    verifyZatcaTlv,
    type ZatcaEncodedResult,
    type ZatcaTlvField,
    type ZatcaTlvInput,
    type ZatcaVatValidation,
    type ZatcaVerificationReport,
} from './zatca';

// ------------------------------------------------------------------
// 1. Saudi IBAN (ISO 7064 Mod-97-10 + SAMA Bank Codes + Generator)
// ------------------------------------------------------------------

export interface SaudiIbanInfo {
    valid: boolean;
    cleaned: string;
    formatted: string;
    countryCode: string;
    checkDigits: string;
    bankCode: string;
    bankName: string;
    accountNumber: string;
    reason?: string;
}

export const SAMA_BANK_CODES: Record<string, string> = {
    '10': 'البنك الأهلي السعودي (SNB)',
    '80': 'مصرف الراجحي (Al Rajhi Bank)',
    '20': 'بنك الرياض (Riyad Bank)',
    '45': 'البنك السعودي الأول (SAB)',
    '05': 'مصرف الإنماء (Alinma Bank)',
    '15': 'بنك البلاد (Bank Albilad)',
    '60': 'بنك الجزيرة (Bank AlJazira)',
    '30': 'البنك السعودي الفرنسي (BSF)',
    '55': 'البنك السعودي للاستثمار (SAIB)',
    '65': 'البنك العربي الوطني (ANB)',
    '76': 'بنك الخليج الدولي (GIB / ميم)',
    '95': 'بنك الإمارات دبي الوطني (Emirates NBD)',
    '86': 'بنك STC (STC Bank)',
    '83': 'بنك دال الرقمي (D360 Bank)',
    '85': 'بنك فيجن (Vision Bank)',
    '40': 'البنك السعودي الهولندي / الأول (سابقاً)',
};

function computeIbanMod97(rearranged: string): number {
    const expanded = rearranged.replace(/[A-Z]/g, (ch) => String(ch.charCodeAt(0) - 55));
    let remainder = 0;
    for (let i = 0; i < expanded.length; i++) {
        remainder = (remainder * 10 + (expanded.charCodeAt(i) - 48)) % 97;
    }
    return remainder;
}

export function formatSaudiIBAN(iban: string): string {
    const clean = iban.replace(/\s+/g, '').toUpperCase();
    return clean.replace(/(.{4})(?=.)/g, '$1 ');
}

/**
 * Genuine ISO 7064 Mod-97-10 Saudi IBAN validation + SAMA bank lookup.
 */
export function parseSaudiIBAN(iban: string): SaudiIbanInfo {
    const cleaned = iban.replace(/\s+/g, '').toUpperCase();
    const formatted = formatSaudiIBAN(cleaned);
    const countryCode = cleaned.slice(0, 2);
    const checkDigits = cleaned.slice(2, 4);
    const bankCode = cleaned.slice(4, 6);
    const accountNumber = cleaned.slice(6);
    const bankName = SAMA_BANK_CODES[bankCode] || (bankCode ? `بنك سعودي (رمز ${bankCode})` : 'غير معروف');

    if (!cleaned) {
        return {
            valid: false,
            cleaned,
            formatted,
            countryCode,
            checkDigits,
            bankCode,
            bankName,
            accountNumber,
            reason: 'يرجى إدخال رقم الآيبان السعودي',
        };
    }

    if (!cleaned.startsWith('SA')) {
        return {
            valid: false,
            cleaned,
            formatted,
            countryCode,
            checkDigits,
            bankCode,
            bankName,
            accountNumber,
            reason: 'الآيبان السعودي يجب أن يبدأ بالحرفين SA',
        };
    }

    if (cleaned.length !== 24) {
        return {
            valid: false,
            cleaned,
            formatted,
            countryCode,
            checkDigits,
            bankCode,
            bankName,
            accountNumber,
            reason: `طول الآيبان السعودي يجب أن يكون 24 خانة (المدخل ${cleaned.length} خانة)`,
        };
    }

    if (!/^SA\d{22}$/.test(cleaned)) {
        return {
            valid: false,
            cleaned,
            formatted,
            countryCode,
            checkDigits,
            bankCode,
            bankName,
            accountNumber,
            reason: 'بعد SA يجب أن يحتوي الآيبان السعودي على 22 رقماً فقط',
        };
    }

    // ISO 7064 Mod-97-10: move first 4 chars to end, convert A=10..Z=35, remainder must equal 1
    const remainder = computeIbanMod97(cleaned.slice(4) + cleaned.slice(0, 4));
    if (remainder !== 1) {
        return {
            valid: false,
            cleaned,
            formatted,
            countryCode,
            checkDigits,
            bankCode,
            bankName,
            accountNumber,
            reason: 'فشل التحقق الحسابي (ISO 7064 Mod-97) — تأكد من صحة الأرقام المدخلة',
        };
    }

    return {
        valid: true,
        cleaned,
        formatted,
        countryCode,
        checkDigits,
        bankCode,
        bankName,
        accountNumber,
    };
}

export function validateSAIBAN(iban: string): boolean {
    return parseSaudiIBAN(iban).valid;
}

/**
 * Generates a valid 24-character Saudi IBAN from a 2-digit SAMA bank code and account number (up to 18 digits).
 */
export function generateSaudiIBAN(bankCode: string, accountNumber: string): SaudiIbanInfo {
    const cleanBank = bankCode.replace(/\D/g, '');
    const cleanAccount = accountNumber.replace(/\D/g, '');

    if (!/^\d{2}$/.test(cleanBank)) {
        return {
            valid: false,
            cleaned: '',
            formatted: '',
            countryCode: 'SA',
            checkDigits: '',
            bankCode: cleanBank,
            bankName: 'غير معروف',
            accountNumber: cleanAccount,
            reason: 'رمز البنك السعودي (SAMA) يجب أن يتكون من رقمين بالضبط',
        };
    }

    if (!cleanAccount || cleanAccount.length > 18) {
        return {
            valid: false,
            cleaned: '',
            formatted: '',
            countryCode: 'SA',
            checkDigits: '',
            bankCode: cleanBank,
            bankName: SAMA_BANK_CODES[cleanBank] || `بنك سعودي (رمز ${cleanBank})`,
            accountNumber: cleanAccount,
            reason: cleanAccount.length > 18
                ? `رقم الحساب لا يجب أن يتجاوز 18 رقماً (المدخل ${cleanAccount.length} رقماً)`
                : 'يرجى إدخال رقم الحساب البنكي',
        };
    }

    const paddedAccount = cleanAccount.padStart(18, '0');
    const bban = cleanBank + paddedAccount;
    const checkNum = 98 - computeIbanMod97(`${bban}SA00`);
    const checkDigits = String(checkNum).padStart(2, '0');
    return parseSaudiIBAN(`SA${checkDigits}${bban}`);
}

// ------------------------------------------------------------------
// 2. Complete Arabic Financial Tafqeet (0 to 999,999,999,999,999.99)
// ------------------------------------------------------------------

export type TafqeetCurrencyCode = 'SAR' | 'AED' | 'KWD' | 'USD' | 'NONE';

export interface TafqeetOptions {
    currency?: TafqeetCurrencyCode;
    includeSuffix?: boolean;
}

interface CurrencyGrammar {
    singular: string;
    dual: string;
    plural: string;
    accusative: string;
    feminine: boolean;
    subSingular: string;
    subDual: string;
    subPlural: string;
    subAccusative: string;
    subFeminine: boolean;
    subDecimals: number;
}

const TAFQEET_CURRENCIES: Record<Exclude<TafqeetCurrencyCode, 'NONE'>, CurrencyGrammar> = {
    SAR: {
        singular: 'ريال سعودي',
        dual: 'ريالان سعوديان',
        plural: 'ريالات سعودية',
        accusative: 'ريالاً سعودياً',
        feminine: false,
        subSingular: 'هللة',
        subDual: 'هللتان',
        subPlural: 'هللات',
        subAccusative: 'هللة',
        subFeminine: true,
        subDecimals: 2,
    },
    AED: {
        singular: 'درهم إماراتي',
        dual: 'درهمان إماراتيان',
        plural: 'دراهم إماراتية',
        accusative: 'درهماً إماراتياً',
        feminine: false,
        subSingular: 'فلس',
        subDual: 'فلسان',
        subPlural: 'فلوس',
        subAccusative: 'فلساً',
        subFeminine: false,
        subDecimals: 2,
    },
    KWD: {
        singular: 'دينار كويتي',
        dual: 'ديناران كويتيان',
        plural: 'دنانير كويتية',
        accusative: 'ديناراً كويتياً',
        feminine: false,
        subSingular: 'فلس',
        subDual: 'فلسان',
        subPlural: 'فلوس',
        subAccusative: 'فلساً',
        subFeminine: false,
        subDecimals: 3,
    },
    USD: {
        singular: 'دولار أمريكي',
        dual: 'دولاران أمريكيان',
        plural: 'دولارات أمريكية',
        accusative: 'دولاراً أمريكياً',
        feminine: false,
        subSingular: 'سنت',
        subDual: 'سنتان',
        subPlural: 'سنتات',
        subAccusative: 'سنتاً',
        subFeminine: false,
        subDecimals: 2,
    },
};

const ONES_MASC = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const ONES_FEM = ['', 'واحدة', 'اثنتان', 'ثلاث', 'أربع', 'خمس', 'ست', 'سبع', 'ثمان', 'تسع'];
const TEENS_MASC = [
    'عشرة',
    'أحد عشر',
    'اثنا عشر',
    'ثلاثة عشر',
    'أربعة عشر',
    'خمسة عشر',
    'ستة عشر',
    'سبعة عشر',
    'ثمانية عشر',
    'تسعة عشر',
];
const TEENS_FEM = [
    'عشر',
    'إحدى عشرة',
    'اثنتا عشرة',
    'ثلاث عشرة',
    'أربع عشرة',
    'خمس عشرة',
    'ست عشرة',
    'سبع عشرة',
    'ثماني عشرة',
    'تسع عشرة',
];
const TENS = ['', 'عشرة', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const HUNDREDS = [
    '',
    'مائة',
    'مائتان',
    'ثلاثمائة',
    'أربعمائة',
    'خمسمائة',
    'ستمائة',
    'سبعمائة',
    'ثمانمائة',
    'تسعمائة',
];

const SCALES: Array<{ singular: string; dual: string; plural: string; accusative: string }> = [
    { singular: '', dual: '', plural: '', accusative: '' },
    { singular: 'ألف', dual: 'ألفان', plural: 'آلاف', accusative: 'ألفاً' },
    { singular: 'مليون', dual: 'مليونان', plural: 'ملايين', accusative: 'مليوناً' },
    { singular: 'مليار', dual: 'ملياران', plural: 'مليارات', accusative: 'ملياراً' },
    { singular: 'تريليون', dual: 'تريليونان', plural: 'تريليونات', accusative: 'تريليوناً' },
];

function tripletToArabicWords(n: number, feminine: boolean): string {
    if (n <= 0 || n > 999) return '';
    const parts: string[] = [];

    const h = Math.floor(n / 100);
    const rem = n % 100;

    if (h > 0) {
        parts.push(HUNDREDS[h]);
    }

    if (rem > 0) {
        const ones = feminine ? ONES_FEM : ONES_MASC;
        const teens = feminine ? TEENS_FEM : TEENS_MASC;
        if (rem < 10) {
            parts.push(ones[rem]);
        } else if (rem < 20) {
            parts.push(teens[rem - 10]);
        } else {
            const u = rem % 10;
            const t = Math.floor(rem / 10);
            if (u > 0) {
                parts.push(`${ones[u]} و${TENS[t]}`);
            } else {
                parts.push(TENS[t]);
            }
        }
    }

    return parts.join(' و');
}

function integerToArabicWords(value: number, feminine = false): string {
    if (value === 0) return 'صفر';
    const groups: number[] = [];
    let remaining = Math.floor(value);
    while (remaining > 0) {
        groups.push(remaining % 1000);
        remaining = Math.floor(remaining / 1000);
    }

    const parts: string[] = [];
    for (let idx = groups.length - 1; idx >= 0; idx--) {
        const grp = groups[idx];
        if (grp === 0) continue;

        if (idx === 0) {
            parts.push(tripletToArabicWords(grp, feminine));
        } else {
            const scale = SCALES[idx];
            if (!scale) continue;
            if (grp === 1) {
                parts.push(scale.singular);
            } else if (grp === 2) {
                parts.push(scale.dual);
            } else if (grp >= 3 && grp <= 10) {
                parts.push(`${tripletToArabicWords(grp, false)} ${scale.plural}`);
            } else {
                // 11..999 followed by singular scale (e.g. "مائة ألف", "خمسة وعشرون ألفاً" / "ألف")
                const mod100 = grp % 100;
                const scaleWord = mod100 >= 11 && mod100 <= 99 ? scale.accusative : scale.singular;
                parts.push(`${tripletToArabicWords(grp, false)} ${scaleWord}`);
            }
        }
    }

    return parts.join(' و');
}

function formatCountWithUnit(
    count: number,
    unit: { singular: string; dual: string; plural: string; accusative: string; feminine: boolean }
): string {
    if (count === 0) {
        return `صفر ${unit.singular}`;
    }
    if (count === 1) {
        return `${unit.singular} ${unit.feminine ? 'واحدة' : 'واحد'}`;
    }
    if (count === 2) {
        return unit.dual;
    }
    const mod100 = count % 100;
    const words = integerToArabicWords(count, unit.feminine);
    if (mod100 >= 3 && mod100 <= 10 && count < 100) {
        return `${words} ${unit.plural}`;
    }
    if (mod100 === 0) {
        return `${words} ${unit.singular}`;
    }
    if (mod100 >= 11 && mod100 <= 99) {
        return `${words} ${unit.accusative}`;
    }
    // e.g. 101, 102, 103..110
    if (mod100 >= 3 && mod100 <= 10) {
        return `${words} ${unit.plural}`;
    }
    return `${words} ${unit.singular}`;
}

/**
 * Converts a number (0 to 999,999,999,999,999.99) into full, grammatically accurate Arabic financial words.
 */
export function tafqeet(num: number, options: TafqeetOptions = {}): string {
    if (typeof num !== 'number' || !Number.isFinite(num)) return '';
    const currencyCode = options.currency ?? 'SAR';
    const includeSuffix = options.includeSuffix ?? true;

    const absVal = Math.abs(num);
    if (absVal > 999_999_999_999_999) {
        return 'الرقم يتجاوز الحد الأقصى المدعوم (تريليونات)';
    }

    if (currencyCode === 'NONE') {
        let intPart = Math.trunc(absVal);
        let fracPart = Math.round((absVal - intPart) * 100);
        if (fracPart >= 100) {
            intPart += 1;
            fracPart -= 100;
        }
        const prefix = num < 0 && (intPart > 0 || fracPart > 0) ? 'سالب ' : '';
        let text = integerToArabicWords(intPart, false);
        if (fracPart > 0) {
            text += ` فاصلة ${integerToArabicWords(fracPart, false)} من مائة`;
        }
        return `${prefix}${text}`.trim();
    }

    const curr = TAFQEET_CURRENCIES[currencyCode];
    const factor = Math.pow(10, curr.subDecimals);
    let intPart = Math.trunc(absVal);
    let subPart = Math.round((absVal - intPart) * factor);
    if (subPart >= factor) {
        intPart += 1;
        subPart -= factor;
    }

    const prefix = num < 0 && (intPart > 0 || subPart > 0) ? 'سالب ' : '';

    const segments: string[] = [];
    if (intPart > 0 || subPart === 0) {
        segments.push(
            formatCountWithUnit(intPart, {
                singular: curr.singular,
                dual: curr.dual,
                plural: curr.plural,
                accusative: curr.accusative,
                feminine: curr.feminine,
            })
        );
    }

    if (subPart > 0) {
        segments.push(
            formatCountWithUnit(subPart, {
                singular: curr.subSingular,
                dual: curr.subDual,
                plural: curr.subPlural,
                accusative: curr.subAccusative,
                feminine: curr.subFeminine,
            })
        );
    }

    const body = `${prefix}${segments.join(' و')}`;
    return includeSuffix ? `${body} فقط لا غير` : body;
}

// ------------------------------------------------------------------
// 3. Saudi End-of-Service Award (Saudi Labor Law Art. 80/81/84/85/87)
// ------------------------------------------------------------------

export type EosReason =
    | 'art84_employer'
    | 'art84_expiry'
    | 'art85_resign'
    | 'art87_female'
    | 'art81_breach'
    | 'art80_cause'
    | 'art53_probation';

export type EosDurationMode = 'dates' | 'manual';

export interface SaudiEosInput {
    salary: number;
    reason: EosReason;
    mode: EosDurationMode;
    startDate?: string;
    endDate?: string;
    years?: number;
    months?: number;
    days?: number;
}

export interface EosYearlyProjectionPoint {
    year: number;
    labelAr: string;
    cumulativeBase: number;
    cumulativeNet: number;
}

export interface SaudiEosResult {
    valid: boolean;
    error?: string;
    totalDays: number;
    exactYears: number;
    years: number;
    months: number;
    days: number;
    first5Years: number;
    after5Years: number;
    first5Amount: number;
    after5Amount: number;
    baseReward: number;
    multiplier: number;
    multiplierPercent: number;
    multiplierLabelAr: string;
    legalArticleAr: string;
    netReward: number;
    tafqeetAr: string;
    withinProbationWindow: boolean;
    noticePeriodDays: {
        employeeNotice: number;
        employerNotice: number;
    };
    noticeGuidanceAr: string;
    yearlyProjection: EosYearlyProjectionPoint[];
}

function round2(val: number): number {
    return Math.round(val * 100) / 100;
}

function computeCalendarYmdDiff(start: Date, end: Date): { years: number; months: number; days: number } {
    let years = end.getFullYear() - start.getFullYear();
    let months = end.getMonth() - start.getMonth();
    let days = end.getDate() - start.getDate();

    if (days < 0) {
        const prevMonthLastDay = new Date(end.getFullYear(), end.getMonth(), 0).getDate();
        days += prevMonthLastDay;
        months -= 1;
    }
    if (months < 0) {
        months += 12;
        years -= 1;
    }
    return { years: Math.max(0, years), months: Math.max(0, months), days: Math.max(0, days) };
}

/**
 * Full Saudi Labor Law End-of-Service Benefits calculator (Articles 53, 75, 80, 81, 84, 85, 87).
 */
const MAX_SAUDI_FINANCIAL_AMOUNT = 1e15;

export function calculateSaudiEOS(input: SaudiEosInput): SaudiEosResult {
    const emptyError = (error: string): SaudiEosResult => ({
        valid: false,
        error,
        totalDays: 0,
        exactYears: 0,
        years: 0,
        months: 0,
        days: 0,
        first5Years: 0,
        after5Years: 0,
        first5Amount: 0,
        after5Amount: 0,
        baseReward: 0,
        multiplier: 0,
        multiplierPercent: 0,
        multiplierLabelAr: '',
        legalArticleAr: '',
        netReward: 0,
        tafqeetAr: '',
        withinProbationWindow: false,
        noticePeriodDays: { employeeNotice: 0, employerNotice: 0 },
        noticeGuidanceAr: '',
        yearlyProjection: [],
    });

    const { salary, reason, mode } = input;
    if (!Number.isFinite(salary) || salary <= 0) {
        return emptyError('يرجى إدخال الأجر الشهري الفعلي بشكل صحيح (أكبر من صفر)');
    }
    if (salary > MAX_SAUDI_FINANCIAL_AMOUNT) {
        return emptyError('الأجر الشهري المدخل يتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)');
    }

    let totalDays = 0;
    let exactYears = 0;
    let years = 0;
    let months = 0;
    let days = 0;

    if (mode === 'dates') {
        const start = input.startDate ? parseIsoDateLocal(input.startDate) : null;
        const end = input.endDate ? parseIsoDateLocal(input.endDate) : null;
        if (!start || !end) {
            return emptyError('يرجى إدخال تاريخ بداية ونهاية الخدمة بصيغة صحيحة');
        }
        totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
        if (totalDays <= 0) {
            return emptyError('تاريخ نهاية الخدمة يجب أن يكون بعد تاريخ البداية');
        }
        const diff = computeCalendarYmdDiff(start, end);
        years = diff.years;
        months = diff.months;
        days = diff.days;
        exactYears = totalDays / 365;
    } else {
        const rawY = input.years ?? 0;
        const rawM = input.months ?? 0;
        const rawD = input.days ?? 0;
        if (
            !Number.isFinite(rawY) ||
            !Number.isFinite(rawM) ||
            !Number.isFinite(rawD) ||
            rawY < 0 ||
            rawM < 0 ||
            rawD < 0
        ) {
            return emptyError('قيم مدة الخدمة يجب أن تكون أرقاماً غير سالبة');
        }
        if (rawY + rawM + rawD <= 0) {
            return emptyError('يرجى إدخال مدة خدمة أكبر من صفر');
        }
        const EPS = 1e-9;
        exactYears = rawY + rawM / 12 + rawD / 365;
        totalDays = Math.round(exactYears * 365);

        // Derive normalized Y/M/D directly from exactYears so displayed years
        // always matches Math.floor(exactYears) and never contradicts Article 85 brackets.
        years = Math.floor(exactYears + EPS);
        const remYears = Math.max(0, exactYears - years);
        months = Math.floor(remYears * 12 + EPS);
        const remMonthsYears = Math.max(0, remYears - months / 12);
        days = Math.round(remMonthsYears * 365);
        if (days >= 31) {
            days -= 30;
            months += 1;
            if (months >= 12) {
                months -= 12;
                years += 1;
            }
        }
    }

    if (!Number.isFinite(totalDays) || !Number.isFinite(exactYears) || exactYears > 1000) {
        return emptyError('مدة الخدمة المدخلة تتجاوز النطاق المنطقي المدعوم للحساب');
    }

    if (reason === 'art53_probation' && totalDays > 180) {
        return emptyError(
            'لا يمكن تطبيق إنهاء فترة التجربة (المادة 53) لمدة خدمة تتجاوز 180 يوماً — يرجى اختيار سبب انتهاء آخر (مثل المادة 84 أو 85) أو إدخال مدة خدمة لا تتجاوز 180 يوماً.'
        );
    }

    const first5Years = Math.min(exactYears, 5);
    const after5Years = mode === 'dates' && years < 5 ? 0 : Math.max(0, exactYears - 5);
    const first5Amount = round2((salary / 2) * first5Years);
    const after5Amount = round2(salary * after5Years);
    const baseReward = (salary / 2) * first5Years + salary * after5Years;
    if (!Number.isFinite(first5Amount) || !Number.isFinite(after5Amount) || !Number.isFinite(baseReward)) {
        return emptyError('القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب');
    }

    let multiplier = 1;
    let multiplierLabelAr = 'المكافأة كاملة (100%)';
    let legalArticleAr = 'المادة 84 من نظام العمل السعودي';

    let noticePeriodDays = { employeeNotice: 0, employerNotice: 0 };
    let noticeGuidanceAr = '';

    switch (reason) {
        case 'art53_probation':
            multiplier = 0;
            multiplierLabelAr = 'إنهاء خلال فترة التجربة (حتى 180 يوماً) — لا يستحق مكافأة (0%)';
            legalArticleAr = 'المادة 53 المعدّلة من نظام العمل السعودي (فترة التجربة حتى 180 يوماً)';
            noticePeriodDays = { employeeNotice: 0, employerNotice: 0 };
            noticeGuidanceAr =
                'المادة 53 المعدّلة: يحق لأي من الطرفين إنهاء العقد خلال فترة التجربة (حتى 180 يوماً) دون مهلة إشعار أو تعويض أو مكافأة نهاية خدمة ما لم يُنص على غير ذلك.';
            break;
        case 'art80_cause':
            multiplier = 0;
            multiplierLabelAr = 'لا يستحق مكافأة (فسخ بموجب المادة 80)';
            legalArticleAr = 'المادة 80 من نظام العمل السعودي';
            noticePeriodDays = { employeeNotice: 0, employerNotice: 0 };
            noticeGuidanceAr =
                'المادة 80: يتيح الفسخ التأديبي إنهاء العقد دون إشعار أو مكافأة في الحالات المحددة نظاماً فقط مع إتاحة إبداء أوجه المعارضة للعامل.';
            break;
        case 'art81_breach':
            multiplier = 1;
            multiplierLabelAr = 'المكافأة كاملة (100%) — ترك العمل لإخلال صاحب العمل';
            legalArticleAr = 'المادة 81 من نظام العمل السعودي';
            noticePeriodDays = { employeeNotice: 0, employerNotice: 0 };
            noticeGuidanceAr =
                'المادة 81: يحق للعامل ترك العمل دون إشعار مع احتفاظه بكامل حقوقه النظامية عند إخلال صاحب العمل.';
            break;
        case 'art84_employer':
            multiplier = 1;
            multiplierLabelAr = 'المكافأة كاملة (100%) — إنهاء من صاحب العمل';
            legalArticleAr = 'المادة 84 من نظام العمل السعودي';
            noticePeriodDays = { employeeNotice: 30, employerNotice: 60 };
            noticeGuidanceAr =
                'المادة 75 المعدّلة: يلتزم صاحب العمل بمهلة إشعار لا تقل عن 60 يوماً للعقود غير محددة المدة ذات الأجر الشهري (و30 يوماً عند الإنهاء من قِبل العامل).';
            break;
        case 'art84_expiry':
            multiplier = 1;
            multiplierLabelAr = 'المكافأة كاملة (100%) — انتهاء العقد أو اتفاق الطرفين';
            legalArticleAr = 'المادة 84 من نظام العمل السعودي';
            noticePeriodDays = { employeeNotice: 0, employerNotice: 0 };
            noticeGuidanceAr =
                'المادة 74 و84: ينتهي العقد محدد المدة بانتهاء أجله أو باتفاق الطرفين مع استحقاق المكافأة كاملة (100%)، ويُراعى إشعار عدم التجديد حسب شروط العقد.';
            break;
        case 'art87_female':
            multiplier = 1;
            multiplierLabelAr = 'المكافأة كاملة (100%) — زواج أو إنجاب العاملة';
            legalArticleAr = 'المادة 87 من نظام العمل السعودي';
            noticePeriodDays = { employeeNotice: 0, employerNotice: 0 };
            noticeGuidanceAr =
                'المادة 87: تستحق العاملة المكافأة كاملة إذا أنهت العقد خلال 6 أشهر من تاريخ الزواج أو 3 أشهر من تاريخ الوضع.';
            break;
        case 'art85_resign': {
            legalArticleAr = 'المادة 85 من نظام العمل السعودي';
            noticePeriodDays = { employeeNotice: 30, employerNotice: 60 };
            noticeGuidanceAr =
                'المادة 75 و75 مكرر المعدّلة: مهلة الإشعار في العقود غير محددة المدة 30 يوماً عند إنهاء العامل و60 يوماً عند إنهاء صاحب العمل؛ وفي استقالة العقد محدد المدة يملك صاحب العمل 30 يوماً للبت في الطلب.';
            const tierYears = mode === 'dates' ? years : exactYears;
            if (tierYears < 2) {
                multiplier = 0;
                multiplierLabelAr = 'أقل من سنتين — لا يستحق مكافأة (0%)';
            } else if (tierYears < 5) {
                multiplier = 1 / 3;
                multiplierLabelAr = 'من سنتين إلى أقل من 5 سنوات — ثلث المكافأة (33.33%)';
            } else if (tierYears < 10) {
                multiplier = 2 / 3;
                multiplierLabelAr = 'من 5 إلى أقل من 10 سنوات — ثلثا المكافأة (66.67%)';
            } else {
                multiplier = 1;
                multiplierLabelAr = '10 سنوات فأكثر — المكافأة كاملة (100%)';
            }
            break;
        }
    }

    const netReward = round2(baseReward * multiplier);
    if (!Number.isFinite(netReward)) {
        return emptyError('القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب');
    }
    const multiplierPercent = round2(multiplier * 100);
    const withinProbationWindow = totalDays <= 180;

    const maxWholeYears = Math.min(40, mode === 'dates' ? years : Math.floor(exactYears));
    const yearlyProjection: EosYearlyProjectionPoint[] = [];
    const computeMultiplierAtYear = (y: number): number => {
        if (reason === 'art80_cause' || reason === 'art53_probation') return 0;
        if (reason === 'art85_resign') {
            if (y < 2) return 0;
            if (y < 5) return 1 / 3;
            if (y < 10) return 2 / 3;
            return 1;
        }
        return 1;
    };

    for (let y = 1; y <= maxWholeYears; y++) {
        const baseY = (salary / 2) * Math.min(y, 5) + salary * Math.max(0, y - 5);
        const multY = computeMultiplierAtYear(y);
        yearlyProjection.push({
            year: y,
            labelAr: `السنة ${y}`,
            cumulativeBase: round2(baseY),
            cumulativeNet: round2(baseY * multY),
        });
    }

    const roundedBaseReward = round2(baseReward);
    if (mode === 'dates' && months === 0 && days === 0 && years > 0 && years <= 40) {
        const lastIdx = yearlyProjection.length - 1;
        if (lastIdx >= 0) {
            yearlyProjection[lastIdx] = {
                ...yearlyProjection[lastIdx],
                cumulativeBase: roundedBaseReward,
                cumulativeNet: netReward,
            };
        }
    } else {
        const lastPoint = yearlyProjection[yearlyProjection.length - 1];
        const needsTerminalPoint =
            yearlyProjection.length === 0 ||
            Math.abs(lastPoint.cumulativeNet - netReward) > 0.005 ||
            Math.abs(lastPoint.cumulativeBase - roundedBaseReward) > 0.005 ||
            Math.abs(exactYears - maxWholeYears) > 0.01 ||
            exactYears > 40;
        if (needsTerminalPoint) {
            yearlyProjection.push({
                year: round2(exactYears),
                labelAr: maxWholeYears === 0 ? `${totalDays} يوم` : 'الإجمالي الفعلي',
                cumulativeBase: roundedBaseReward,
                cumulativeNet: netReward,
            });
        }
    }

    return {
        valid: true,
        totalDays,
        exactYears: Math.round(exactYears * 10000) / 10000,
        years,
        months,
        days,
        first5Years: Math.round(first5Years * 10000) / 10000,
        after5Years: Math.round(after5Years * 10000) / 10000,
        first5Amount,
        after5Amount,
        baseReward: round2(baseReward),
        multiplier,
        multiplierPercent,
        multiplierLabelAr,
        legalArticleAr,
        netReward,
        tafqeetAr: tafqeet(netReward),
        withinProbationWindow,
        noticePeriodDays,
        noticeGuidanceAr,
        yearlyProjection,
    };
}

/**
 * Legacy backwards-compatible EOS helper.
 */
export function calculateEOS(salary: number, years: number, reason: 'term' | 'resign'): number {
    if (!Number.isFinite(salary) || !Number.isFinite(years) || salary <= 0 || years <= 0) return 0;
    const res = calculateSaudiEOS({
        salary,
        mode: 'manual',
        years,
        months: 0,
        days: 0,
        reason: reason === 'resign' ? 'art85_resign' : 'art84_employer',
    });
    return res.valid ? res.netReward : 0;
}

// ------------------------------------------------------------------
// 4. Saudi Vacation & Statutory Leaves Calculator (Arts. 109, 111, 113, 151)
// ------------------------------------------------------------------

export type SaudiLeaveType =
    | 'annual'
    | 'maternity'
    | 'marriage'
    | 'paternity'
    | 'bereavement_close'
    | 'bereavement_sibling'
    | 'encashment';

export interface SaudiVacationResult {
    valid: boolean;
    error?: string;
    dailyWage: number;
    vacationPay: number;
    annualEntitlement: 21 | 30;
    remainingBalance: number;
    returnDateIso: string | null;
    returnDateGregorianAr: string | null;
    returnDateHijriAr: string | null;
    returnWeekdayAr: string | null;
    tafqeetAr: string;
    leaveType: SaudiLeaveType;
    leaveTitleAr: string;
    statutoryDays: number;
    legalArticleAr: string;
    policyNoteAr: string;
}

function resolveSaudiLeavePolicy(
    leaveType: SaudiLeaveType,
    annualEntitlement: 21 | 30
): {
    leaveTitleAr: string;
    statutoryDays: number;
    legalArticleAr: string;
    policyNoteAr: string;
} {
    switch (leaveType) {
        case 'maternity':
            return {
                leaveTitleAr: 'إجازة الوضع للمرأة العاملة (12 أسبوعاً)',
                statutoryDays: 84,
                legalArticleAr: 'المادة 151 المعدّلة من نظام العمل السعودي (2025–2027)',
                policyNoteAr:
                    '12 أسبوعاً (84 يوماً) بأجر كامل: 6 أسابيع وجوبية بعد الوضع، و6 أسابيع اختيارية يمكن بدء حتى 4 أسابيع منها قبل الوضع، مع إمكانية التمديد شهراً إضافياً بدون أجر.',
            };
        case 'marriage':
            return {
                leaveTitleAr: 'إجازة زواج',
                statutoryDays: 5,
                legalArticleAr: 'المادة 113 من نظام العمل السعودي',
                policyNoteAr: '5 أيام متصلة بأجر كامل عند زواج العامل.',
            };
        case 'paternity':
            return {
                leaveTitleAr: 'إجازة مولود للأب',
                statutoryDays: 3,
                legalArticleAr: 'المادة 113 من نظام العمل السعودي',
                policyNoteAr: '3 أيام بأجر كامل خلال 7 أيام من تاريخ الولادة.',
            };
        case 'bereavement_close':
            return {
                leaveTitleAr: 'إجازة وفاة (الزوج/الأصول/الفروع)',
                statutoryDays: 5,
                legalArticleAr: 'المادة 113 من نظام العمل السعودي',
                policyNoteAr: '5 أيام بأجر كامل في حال وفاة الزوج أو أحد الأصول أو الفروع.',
            };
        case 'bereavement_sibling':
            return {
                leaveTitleAr: 'إجازة وفاة الأخ أو الأخت',
                statutoryDays: 3,
                legalArticleAr: 'المادة 113 المعدّلة من نظام العمل السعودي (2025–2027)',
                policyNoteAr:
                    'أضافت تعديلات نظام العمل إجازة 3 أيام بأجر كامل في حال وفاة الأخ أو الأخت.',
            };
        case 'encashment':
            return {
                leaveTitleAr: 'تعويض رصيد الإجازات عند نهاية الخدمة',
                statutoryDays: annualEntitlement,
                legalArticleAr: 'المادة 111 من نظام العمل السعودي',
                policyNoteAr:
                    'يستحق العامل أجراً عن أيام الإجازة السنوية المتبقية التي لم يتمتع بها عند ترك العمل على أساس الأجر الفعلي الأخير.',
            };
        case 'annual':
        default:
            return {
                leaveTitleAr: 'إجازة سنوية اعتيادية',
                statutoryDays: annualEntitlement,
                legalArticleAr: 'المادة 109 من نظام العمل السعودي',
                policyNoteAr:
                    'يستحق العامل 21 يوماً سنوياً وتُزاد إلى 30 يوماً بعد إمضاء 5 سنوات متصلة لدى صاحب العمل.',
            };
    }
}

export function calculateSaudiVacation(input: {
    salary: number;
    days: number;
    startDate?: string;
    serviceYears?: 'under5' | '5plus';
    leaveType?: SaudiLeaveType;
}): SaudiVacationResult {
    const annualEntitlement: 21 | 30 = input.serviceYears === '5plus' ? 30 : 21;
    const leaveType: SaudiLeaveType = input.leaveType ?? 'annual';
    const policy = resolveSaudiLeavePolicy(leaveType, annualEntitlement);

    if (!Number.isFinite(input.salary) || input.salary <= 0 || !Number.isFinite(input.days) || input.days <= 0) {
        return {
            valid: false,
            error: 'يرجى إدخال الراتب وعدد أيام الإجازة بقيم موجبة',
            dailyWage: 0,
            vacationPay: 0,
            annualEntitlement,
            remainingBalance: leaveType === 'encashment' ? 0 : policy.statutoryDays,
            returnDateIso: null,
            returnDateGregorianAr: null,
            returnDateHijriAr: null,
            returnWeekdayAr: null,
            tafqeetAr: '',
            leaveType,
            ...policy,
        };
    }

    const dailyWage = round2(input.salary / 30);
    const vacationPay = round2((input.salary / 30) * input.days);
    const remainingBalance =
        leaveType === 'encashment' ? 0 : Math.max(0, round2(policy.statutoryDays - input.days));

    let returnDateIso: string | null = null;
    let returnDateGregorianAr: string | null = null;
    let returnDateHijriAr: string | null = null;
    let returnWeekdayAr: string | null = null;

    if (!Number.isFinite(dailyWage) || !Number.isFinite(vacationPay)) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز النطاق الرياضي المدعوم',
            dailyWage: 0,
            vacationPay: 0,
            annualEntitlement,
            remainingBalance: leaveType === 'encashment' ? 0 : policy.statutoryDays,
            returnDateIso: null,
            returnDateGregorianAr: null,
            returnDateHijriAr: null,
            returnWeekdayAr: null,
            tafqeetAr: '',
            leaveType,
            ...policy,
        };
    }

    if (input.startDate && leaveType !== 'encashment') {
        const start = parseIsoDateLocal(input.startDate);
        const roundedDays = Math.round(input.days);
        if (start && Number.isFinite(roundedDays) && roundedDays <= 3_650_000) {
            const ret = createLocalMiddayDate(
                start.getFullYear(),
                start.getMonth() + 1,
                start.getDate() + roundedDays
            );
            if (Number.isFinite(ret.getTime()) && ret.getFullYear() >= 1 && ret.getFullYear() <= 9999) {
                try {
                    const h = gregorianToHijri(ret.getFullYear(), ret.getMonth() + 1, ret.getDate());
                    returnDateIso = h.gregorianIso;
                    returnDateGregorianAr = h.gregorianFormattedAr;
                    returnDateHijriAr = h.hijriFormattedAr;
                    returnWeekdayAr = h.weekdayAr;
                } catch {
                    // Out-of-range calendar date — keep returnDate fields null gracefully
                }
            }
        }
    }

    return {
        valid: true,
        dailyWage,
        vacationPay,
        annualEntitlement,
        remainingBalance,
        returnDateIso,
        returnDateGregorianAr,
        returnDateHijriAr,
        returnWeekdayAr,
        tafqeetAr: tafqeet(vacationPay),
        leaveType,
        ...policy,
    };
}

/**
 * Legacy backwards-compatible Vacation helper (UTC-safe fix applied).
 */
export function calculateVacation(salary: number, days: number, startDate?: string) {
    if (!Number.isFinite(salary) || !Number.isFinite(days) || salary <= 0 || days <= 0) {
        return { amount: 0, returnDate: null as string | null };
    }
    const res = calculateSaudiVacation({ salary, days, startDate });
    return {
        amount: res.vacationPay,
        returnDate: res.returnDateGregorianAr,
    };
}

// ------------------------------------------------------------------
// 5. Saudi Invoice & Quotation Totals
// ------------------------------------------------------------------

export type InvoiceDocType = 'simplified' | 'tax' | 'quote';

export interface InvoiceLineItem {
    id: string;
    desc: string;
    qty: number;
    unitPrice: number;
    discount: number;
}

export interface ComputedInvoiceLine {
    id: string;
    desc: string;
    qty: number;
    unitPrice: number;
    lineGross: number;
    lineDiscount: number;
    lineNet: number;
    lineVat: number;
    lineTotal: number;
}

export interface InvoiceTotalsResult {
    valid?: boolean;
    error?: string;
    lines: ComputedInvoiceLine[];
    grossSubtotal: number;
    totalDiscount: number;
    taxableSubtotal: number;
    vatRate: number;
    vatAmount: number;
    grandTotal: number;
    tafqeetAr: string;
}

export function calculateInvoiceTotals(
    items: InvoiceLineItem[],
    options: { includeVat: boolean; vatRate?: number } = { includeVat: true, vatRate: 15 }
): InvoiceTotalsResult {
    const rawVatRate = options.vatRate;
    const rate = options.includeVat
        ? typeof rawVatRate === 'number' && Number.isFinite(rawVatRate)
            ? Math.min(1000, Math.max(0, rawVatRate))
            : 15
        : 0;
    let grossSubtotal = 0;
    let totalDiscount = 0;
    let taxableSubtotal = 0;
    let overflowed = false;

    const lines: ComputedInvoiceLine[] = items.map((item) => {
        const rawQty = Number.isFinite(item.qty) && item.qty > 0 ? item.qty : 0;
        const rawUnitPrice = Number.isFinite(item.unitPrice) && item.unitPrice > 0 ? item.unitPrice : 0;
        const rawDiscountInput = Number.isFinite(item.discount) && item.discount > 0 ? item.discount : 0;

        if (
            rawQty > MAX_SAUDI_FINANCIAL_AMOUNT ||
            rawUnitPrice > MAX_SAUDI_FINANCIAL_AMOUNT ||
            rawDiscountInput > MAX_SAUDI_FINANCIAL_AMOUNT
        ) {
            overflowed = true;
        }

        const qty = rawQty;
        const unitPrice = rawUnitPrice;
        const lineGross = round2(qty * unitPrice);
        const lineDiscount = round2(Math.min(rawDiscountInput, lineGross));
        const lineNet = round2(lineGross - lineDiscount);
        const lineVat = round2(lineNet * (rate / 100));
        const lineTotal = round2(lineNet + lineVat);

        if (
            !Number.isFinite(lineGross) ||
            !Number.isFinite(lineNet) ||
            !Number.isFinite(lineVat) ||
            !Number.isFinite(lineTotal) ||
            lineTotal > MAX_SAUDI_FINANCIAL_AMOUNT
        ) {
            overflowed = true;
        }

        grossSubtotal += lineGross;
        totalDiscount += lineDiscount;
        taxableSubtotal += lineNet;

        return {
            id: item.id,
            desc: item.desc,
            qty,
            unitPrice,
            lineGross: Number.isFinite(lineGross) ? lineGross : 0,
            lineDiscount: Number.isFinite(lineDiscount) ? lineDiscount : 0,
            lineNet: Number.isFinite(lineNet) ? lineNet : 0,
            lineVat: Number.isFinite(lineVat) ? lineVat : 0,
            lineTotal: Number.isFinite(lineTotal) ? lineTotal : 0,
        };
    });

    grossSubtotal = round2(grossSubtotal);
    totalDiscount = round2(totalDiscount);
    taxableSubtotal = round2(taxableSubtotal);
    const vatAmount = round2(taxableSubtotal * (rate / 100));
    const grandTotal = round2(taxableSubtotal + vatAmount);

    if (
        overflowed ||
        !Number.isFinite(grossSubtotal) ||
        !Number.isFinite(totalDiscount) ||
        !Number.isFinite(taxableSubtotal) ||
        !Number.isFinite(vatAmount) ||
        !Number.isFinite(grandTotal) ||
        grandTotal > MAX_SAUDI_FINANCIAL_AMOUNT
    ) {
        return {
            valid: false,
            error: 'تتجاوز القيم المدخلة في البنود الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            lines: lines.map((l) => ({
                ...l,
                lineGross: 0,
                lineDiscount: 0,
                lineNet: 0,
                lineVat: 0,
                lineTotal: 0,
            })),
            grossSubtotal: 0,
            totalDiscount: 0,
            taxableSubtotal: 0,
            vatRate: rate,
            vatAmount: 0,
            grandTotal: 0,
            tafqeetAr: '',
        };
    }

    return {
        valid: true,
        lines,
        grossSubtotal,
        totalDiscount,
        taxableSubtotal,
        vatRate: rate,
        vatAmount,
        grandTotal,
        tafqeetAr: tafqeet(grandTotal),
    };
}

// ------------------------------------------------------------------
// 6. Saudi Real Estate Transaction Tax (RETT 5% + First Home Exemption)
// ------------------------------------------------------------------

export interface SaudiRettResult {
    valid?: boolean;
    error?: string;
    propertyPrice: number;
    taxBeforeExemption: number;
    exemptionAmount: number;
    taxDue: number;
    brokerageFee: number;
    brokerageVat: number;
    totalPayable: number;
    tafqeetTotalAr: string;
    tafqeetTaxAr: string;
}

export function calculateSaudiRett(input: {
    propertyPrice: number;
    isFirstHome: boolean;
    includeBrokerage: boolean;
}): SaudiRettResult {
    const propertyPrice = Number.isFinite(input.propertyPrice) && input.propertyPrice > 0 ? input.propertyPrice : 0;

    const overflowRes = (): SaudiRettResult => ({
        valid: false,
        error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
        propertyPrice: 0,
        taxBeforeExemption: 0,
        exemptionAmount: 0,
        taxDue: 0,
        brokerageFee: 0,
        brokerageVat: 0,
        totalPayable: 0,
        tafqeetTotalAr: '',
        tafqeetTaxAr: '',
    });

    if (propertyPrice > MAX_SAUDI_FINANCIAL_AMOUNT) {
        return overflowRes();
    }

    const taxBeforeExemption = round2(propertyPrice * 0.05);
    // Saudi First Home exemption covers RETT up to 1,000,000 SAR (max 50,000 SAR tax exemption)
    const exemptionAmount = input.isFirstHome ? round2(Math.min(propertyPrice, 1_000_000) * 0.05) : 0;
    const taxDue = round2(Math.max(0, taxBeforeExemption - exemptionAmount));
    const brokerageFee = input.includeBrokerage ? round2(propertyPrice * 0.025) : 0;
    const brokerageVat = input.includeBrokerage ? round2(brokerageFee * 0.15) : 0;
    const totalPayable = round2(propertyPrice + taxDue + brokerageFee + brokerageVat);

    if (
        !Number.isFinite(taxBeforeExemption) ||
        !Number.isFinite(exemptionAmount) ||
        !Number.isFinite(taxDue) ||
        !Number.isFinite(brokerageFee) ||
        !Number.isFinite(brokerageVat) ||
        !Number.isFinite(totalPayable)
    ) {
        return overflowRes();
    }

    return {
        valid: true,
        propertyPrice,
        taxBeforeExemption,
        exemptionAmount,
        taxDue,
        brokerageFee,
        brokerageVat,
        totalPayable,
        tafqeetTotalAr: tafqeet(totalPayable),
        tafqeetTaxAr: tafqeet(taxDue),
    };
}

// ------------------------------------------------------------------
// 7. Saudi National & Islamic Upcoming Events Countdown
// ------------------------------------------------------------------

export interface SaudiEventCountdown {
    id: string;
    titleAr: string;
    category: 'national' | 'islamic';
    gregorianIso: string;
    gregorianFormattedAr: string;
    hijriFormattedAr: string;
    weekdayAr: string;
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    totalMs: number;
    isToday: boolean;
}

function getNextGregorianEventDate(month: number, day: number, now: Date): Date {
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    let candidate = new Date(now.getFullYear(), month - 1, day, 0, 0, 0, 0);
    if (candidate.getTime() < todayStart.getTime()) {
        candidate = new Date(now.getFullYear() + 1, month - 1, day, 0, 0, 0, 0);
    }
    return candidate;
}

function buildCountdown(
    id: string,
    titleAr: string,
    category: 'national' | 'islamic',
    targetMidday: Date,
    now: Date
): SaudiEventCountdown {
    const h = gregorianToHijri(targetMidday.getFullYear(), targetMidday.getMonth() + 1, targetMidday.getDate());
    const targetStart = new Date(
        targetMidday.getFullYear(),
        targetMidday.getMonth(),
        targetMidday.getDate(),
        0,
        0,
        0,
        0
    );
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    const isToday = targetStart.getTime() === todayStart.getTime();
    const diffMs = Math.max(0, targetStart.getTime() - now.getTime());

    const totalSec = Math.floor(diffMs / 1000);
    const days = isToday ? 0 : Math.floor(totalSec / 86400);
    const hours = isToday ? 0 : Math.floor((totalSec % 86400) / 3600);
    const minutes = isToday ? 0 : Math.floor((totalSec % 3600) / 60);
    const seconds = isToday ? 0 : totalSec % 60;

    return {
        id,
        titleAr,
        category,
        gregorianIso: h.gregorianIso,
        gregorianFormattedAr: h.gregorianFormattedAr,
        hijriFormattedAr: h.hijriFormattedAr,
        weekdayAr: h.weekdayAr,
        days,
        hours,
        minutes,
        seconds,
        totalMs: diffMs,
        isToday,
    };
}

/**
 * Computes real live countdowns to Saudi national holidays and upcoming Umm al-Qura Islamic occasions,
 * sorted ascending by nearest upcoming date.
 */
export function getSaudiUpcomingEvents(now: Date = new Date()): SaudiEventCountdown[] {
    const events: SaudiEventCountdown[] = [];

    const fixedNational: Array<{ id: string; titleAr: string; month: number; day: number }> = [
        { id: 'founding-day', titleAr: 'يوم التأسيس السعودي', month: 2, day: 22 },
        { id: 'flag-day', titleAr: 'يوم العلم السعودي', month: 3, day: 11 },
        { id: 'national-day', titleAr: 'اليوم الوطني السعودي', month: 9, day: 23 },
    ];

    for (const ev of fixedNational) {
        const d = getNextGregorianEventDate(ev.month, ev.day, now);
        events.push(
            buildCountdown(
                ev.id,
                ev.titleAr,
                'national',
                createLocalMiddayDate(d.getFullYear(), d.getMonth() + 1, d.getDate()),
                now
            )
        );
    }

    const islamicEvents: Array<{ id: string; titleAr: string; hMonth: number; hDay: number }> = [
        { id: 'ramadan', titleAr: 'بداية شهر رمضان المبارك', hMonth: 9, hDay: 1 },
        { id: 'eid-fitr', titleAr: 'عيد الفطر المبارك', hMonth: 10, hDay: 1 },
        { id: 'arafah', titleAr: 'يوم عرفة', hMonth: 12, hDay: 9 },
        { id: 'eid-adha', titleAr: 'عيد الأضحى المبارك', hMonth: 12, hDay: 10 },
    ];

    for (const ev of islamicEvents) {
        const occ = getNextHijriOccurrence(ev.hMonth, ev.hDay, now);
        events.push(
            buildCountdown(
                ev.id,
                ev.titleAr,
                'islamic',
                createLocalMiddayDate(occ.gregorianYear, occ.gregorianMonth, occ.gregorianDay),
                now
            )
        );
    }

    return events.sort((a, b) => a.totalMs - b.totalMs);
}

/**
 * Returns today's Saudi Umm al-Qura Hijri date string.
 */
export function getSaudiHijriDate(now: Date = new Date()): string {
    const today = getTodayHijri(now);
    return `${today.weekdayAr}، ${today.hijriFormattedAr}`;
}
