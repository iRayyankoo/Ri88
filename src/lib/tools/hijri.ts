export const HIJRI_MONTHS_AR = [
    'محرم',
    'صفر',
    'ربيع الأول',
    'ربيع الآخر',
    'جمادى الأولى',
    'جمادى الآخرة',
    'رجب',
    'شعبان',
    'رمضان',
    'شوال',
    'ذو القعدة',
    'ذو الحجة',
] as const;

export const GREGORIAN_MONTHS_AR = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
] as const;

export const WEEKDAYS_AR = [
    'الأحد',
    'الإثنين',
    'الثلاثاء',
    'الأربعاء',
    'الخميس',
    'الجمعة',
    'السبت',
] as const;

export interface HijriConversionResult {
    hijriYear: number;
    hijriMonth: number;
    hijriDay: number;
    hijriMonthNameAr: string;
    hijriFormattedAr: string;
    hijriNumeric: string;
    gregorianYear: number;
    gregorianMonth: number;
    gregorianDay: number;
    gregorianIso: string;
    gregorianFormattedAr: string;
    weekdayAr: string;
    hijriMonthLength: 29 | 30;
}

export interface HijriYearProgress {
    hijriYear: number;
    hijriMonth: number;
    hijriDay: number;
    hijriMonthNameAr: string;
    hijriFormattedAr: string;
    dayOfYear: number;
    totalDaysInYear: number;
    remainingDays: number;
    percentElapsed: number;
    yearStartGregorianIso: string;
    nextYearStartGregorianIso: string;
}

const MS_PER_DAY = 86_400_000;
const EPOCH_MIDDAY_MS = new Date(1970, 0, 1, 12, 0, 0, 0).getTime();

let umalquraNumericFormatter: Intl.DateTimeFormat | null = null;

function getUmalquraNumericFormatter(): Intl.DateTimeFormat {
    if (!umalquraNumericFormatter) {
        umalquraNumericFormatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
            year: 'numeric',
            month: 'numeric',
            day: 'numeric',
        });
    }
    return umalquraNumericFormatter;
}

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

function pad4(n: number): string {
    return String(n).padStart(4, '0');
}

/**
 * Constructs a Date at local midday (12:00:00) to completely eliminate UTC/DST off-by-one drift.
 */
export function createLocalMiddayDate(year: number, month: number, day: number): Date {
    const d = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (year >= 0 && year < 100) {
        d.setFullYear(d.getFullYear() - 1900);
    }
    return d;
}

/**
 * Formats a Date into local YYYY-MM-DD without UTC timezone conversion.
 */
export function formatIsoDateLocal(date: Date): string {
    return `${pad4(date.getFullYear())}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/**
 * Strictly parses YYYY-MM-DD as a local midday Date, rejecting invalid calendar dates like 2026-02-30.
 */
export function parseIsoDateLocal(iso: string): Date | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
    }
    const d = createLocalMiddayDate(year, month, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) {
        return null;
    }
    return d;
}

function toDayIndex(year: number, month: number, day: number): number {
    const d = createLocalMiddayDate(year, month, day);
    return Math.round((d.getTime() - EPOCH_MIDDAY_MS) / MS_PER_DAY);
}

function fromDayIndex(dayIndex: number): Date {
    const d = new Date(1970, 0, 1 + dayIndex, 12, 0, 0, 0);
    return d;
}

function extractRawHijriParts(date: Date): { year: number; month: number; day: number } {
    const parts = getUmalquraNumericFormatter().formatToParts(date);
    let year = 0;
    let month = 0;
    let day = 0;
    for (const part of parts) {
        if (part.type === 'year') year = parseInt(part.value, 10);
        else if (part.type === 'month') month = parseInt(part.value, 10);
        else if (part.type === 'day') day = parseInt(part.value, 10);
    }
    return { year, month, day };
}

function compareHijriTuple(
    a: { year: number; month: number; day: number },
    b: { year: number; month: number; day: number }
): number {
    if (a.year !== b.year) return a.year < b.year ? -1 : 1;
    if (a.month !== b.month) return a.month < b.month ? -1 : 1;
    if (a.day !== b.day) return a.day < b.day ? -1 : 1;
    return 0;
}

function binarySearchHijriDayIndex(hijriYear: number, hijriMonth: number, hijriDay: number): number | null {
    if (
        !Number.isInteger(hijriYear) ||
        !Number.isInteger(hijriMonth) ||
        !Number.isInteger(hijriDay) ||
        hijriYear < 1318 ||
        hijriYear > 1550 ||
        hijriMonth < 1 ||
        hijriMonth > 12 ||
        hijriDay < 1 ||
        hijriDay > 30
    ) {
        return null;
    }

    const approxGYear = Math.floor(hijriYear * 0.970224 + 621.57);
    let lo = toDayIndex(approxGYear - 2, 1, 1);
    let hi = toDayIndex(approxGYear + 2, 12, 31);
    const target = { year: hijriYear, month: hijriMonth, day: hijriDay };

    while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const current = extractRawHijriParts(fromDayIndex(mid));
        const cmp = compareHijriTuple(current, target);
        if (cmp === 0) {
            return mid;
        }
        if (cmp < 0) {
            lo = mid + 1;
        } else {
            hi = mid - 1;
        }
    }

    return null;
}

/**
 * Returns the exact number of days (29 or 30) in a given Umm al-Qura Hijri month.
 */
export function getHijriMonthLength(hijriYear: number, hijriMonth: number): 29 | 30 {
    return binarySearchHijriDayIndex(hijriYear, hijriMonth, 30) !== null ? 30 : 29;
}

function buildConversionResult(date: Date, hijriParts?: { year: number; month: number; day: number }): HijriConversionResult {
    const h = hijriParts ?? extractRawHijriParts(date);
    const gYear = date.getFullYear();
    const gMonth = date.getMonth() + 1;
    const gDay = date.getDate();
    const weekdayAr = WEEKDAYS_AR[date.getDay()] ?? '';
    const hijriMonthNameAr = HIJRI_MONTHS_AR[h.month - 1] ?? String(h.month);
    const gregorianMonthNameAr = GREGORIAN_MONTHS_AR[gMonth - 1] ?? String(gMonth);
    const hijriMonthLength = getHijriMonthLength(h.year, h.month);

    return {
        hijriYear: h.year,
        hijriMonth: h.month,
        hijriDay: h.day,
        hijriMonthNameAr,
        hijriFormattedAr: `${h.day} ${hijriMonthNameAr} ${h.year} هـ`,
        hijriNumeric: `${pad4(h.year)}-${pad2(h.month)}-${pad2(h.day)}`,
        gregorianYear: gYear,
        gregorianMonth: gMonth,
        gregorianDay: gDay,
        gregorianIso: `${pad4(gYear)}-${pad2(gMonth)}-${pad2(gDay)}`,
        gregorianFormattedAr: `${gDay} ${gregorianMonthNameAr} ${gYear} م`,
        weekdayAr,
        hijriMonthLength,
    };
}

/**
 * Converts a Gregorian date (year, month 1..12, day 1..31) to Saudi Umm al-Qura Hijri.
 */
export function gregorianToHijri(year: number, month: number, day: number): HijriConversionResult {
    const date = createLocalMiddayDate(year, month, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
        throw new Error('التاريخ الميلادي غير صالح');
    }
    return buildConversionResult(date);
}

/**
 * Converts a Gregorian ISO string (YYYY-MM-DD) to Saudi Umm al-Qura Hijri.
 */
export function gregorianIsoToHijri(iso: string): HijriConversionResult | null {
    const d = parseIsoDateLocal(iso);
    if (!d) return null;
    return buildConversionResult(d);
}

/**
 * Converts a Saudi Umm al-Qura Hijri date (year, month 1..12, day 1..30) to Gregorian
 * using deterministic binary search with guaranteed 100% round-trip accuracy.
 * Returns null for invalid dates (e.g., day 30 in a 29-day month).
 */
export function hijriToGregorian(hijriYear: number, hijriMonth: number, hijriDay: number): HijriConversionResult | null {
    const dayIdx = binarySearchHijriDayIndex(hijriYear, hijriMonth, hijriDay);
    if (dayIdx === null) return null;
    const date = fromDayIndex(dayIdx);
    return buildConversionResult(date, { year: hijriYear, month: hijriMonth, day: hijriDay });
}

/**
 * Returns today's Saudi Umm al-Qura Hijri & Gregorian conversion result.
 */
export function getTodayHijri(now: Date = new Date()): HijriConversionResult {
    const midday = createLocalMiddayDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return buildConversionResult(midday);
}

/**
 * Returns the next upcoming occurrence (today or later) of a target Umm al-Qura Hijri month/day.
 */
export function getNextHijriOccurrence(
    targetHijriMonth: number,
    targetHijriDay: number,
    fromDate: Date = new Date()
): HijriConversionResult {
    const todayMidday = createLocalMiddayDate(
        fromDate.getFullYear(),
        fromDate.getMonth() + 1,
        fromDate.getDate()
    );
    const todayHijri = extractRawHijriParts(todayMidday);
    const todayIdx = toDayIndex(todayMidday.getFullYear(), todayMidday.getMonth() + 1, todayMidday.getDate());

    for (let offsetYear = 0; offsetYear <= 2; offsetYear++) {
        const candidateYear = todayHijri.year + offsetYear;
        const maxDay = getHijriMonthLength(candidateYear, targetHijriMonth);
        const safeDay = Math.min(targetHijriDay, maxDay);
        const foundIdx = binarySearchHijriDayIndex(candidateYear, targetHijriMonth, safeDay);
        if (foundIdx !== null && foundIdx >= todayIdx) {
            return buildConversionResult(fromDayIndex(foundIdx), {
                year: candidateYear,
                month: targetHijriMonth,
                day: safeDay,
            });
        }
    }

    // Fallback (unreachable for valid Hijri months 1..12)
    return buildConversionResult(todayMidday);
}

/**
 * Computes Hijri Umm al-Qura year progress (elapsed days, total days in Hijri year, % complete).
 */
export function getHijriYearProgress(now: Date = new Date()): HijriYearProgress {
    const today = getTodayHijri(now);
    const startIdx = binarySearchHijriDayIndex(today.hijriYear, 1, 1);
    const nextStartIdx = binarySearchHijriDayIndex(today.hijriYear + 1, 1, 1);
    const todayIdx = toDayIndex(today.gregorianYear, today.gregorianMonth, today.gregorianDay);

    const totalDaysInYear =
        startIdx !== null && nextStartIdx !== null ? Math.max(354, nextStartIdx - startIdx) : 354;
    const dayOfYear = startIdx !== null ? Math.max(1, todayIdx - startIdx + 1) : 1;
    const remainingDays = Math.max(0, totalDaysInYear - dayOfYear);
    const percentElapsed = Math.min(100, Math.max(0, (dayOfYear / totalDaysInYear) * 100));

    return {
        hijriYear: today.hijriYear,
        hijriMonth: today.hijriMonth,
        hijriDay: today.hijriDay,
        hijriMonthNameAr: today.hijriMonthNameAr,
        hijriFormattedAr: today.hijriFormattedAr,
        dayOfYear,
        totalDaysInYear,
        remainingDays,
        percentElapsed: Math.round(percentElapsed * 100) / 100,
        yearStartGregorianIso: startIdx !== null ? formatIsoDateLocal(fromDayIndex(startIdx)) : today.gregorianIso,
        nextYearStartGregorianIso:
            nextStartIdx !== null ? formatIsoDateLocal(fromDayIndex(nextStartIdx)) : today.gregorianIso,
    };
}
