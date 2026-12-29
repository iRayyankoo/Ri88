export interface CronFieldSpec {
    raw: string;
    isWildcard: boolean;
    values: number[];
}

export interface ParsedCron {
    valid: true;
    expression: string;
    minute: CronFieldSpec;
    hour: CronFieldSpec;
    dom: CronFieldSpec;
    month: CronFieldSpec;
    dow: CronFieldSpec;
}

export interface CronValidationError {
    valid: false;
    field?: 'expression' | 'minute' | 'hour' | 'dom' | 'month' | 'dow';
    error: string;
}

export type CronParseResult = ParsedCron | CronValidationError;

const MONTH_ALIASES: Readonly<Record<string, number>> = {
    JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6,
    JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};

const DOW_ALIASES: Readonly<Record<string, number>> = {
    SUN: 0, MON: 1, TUE: 2, WED: 3, THU: 4, FRI: 5, SAT: 6,
};

const ARABIC_MONTHS: readonly string[] = [
    '', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
    'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const ARABIC_WEEKDAYS: readonly string[] = [
    'الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت',
];

function parseAtom(
    raw: string,
    min: number,
    max: number,
    aliases?: Readonly<Record<string, number>>
): number | null {
    const upper = raw.toUpperCase();
    if (aliases && upper in aliases) {
        return aliases[upper];
    }
    if (!/^\d+$/.test(upper)) return null;
    const n = Number(upper);
    if (!Number.isInteger(n) || n < min || n > max) return null;
    return n;
}

function parseCronField(
    raw: string,
    fieldName: 'minute' | 'hour' | 'dom' | 'month' | 'dow',
    labelAr: string,
    min: number,
    max: number,
    aliases?: Readonly<Record<string, number>>,
    normalizeDowSeven = false
): { ok: true; spec: CronFieldSpec } | { ok: false; error: CronValidationError } {
    const trimmed = raw.trim();
    if (!trimmed) {
        return { ok: false, error: { valid: false, field: fieldName, error: `حقل ${labelAr} فارغ` } };
    }

    const isWildcard = trimmed === '*';
    const parts = trimmed.split(',');
    const valueSet = new Set<number>();

    for (const part of parts) {
        if (!part) {
            return {
                ok: false,
                error: { valid: false, field: fieldName, error: `فاصلة فارغة غير صالحة في حقل ${labelAr}` },
            };
        }

        const slashParts = part.split('/');
        if (slashParts.length > 2) {
            return {
                ok: false,
                error: { valid: false, field: fieldName, error: `صيغة خطوة غير صالحة في حقل ${labelAr}: "${part}"` },
            };
        }

        const [rangePart, stepPart] = slashParts;
        let step = 1;
        if (stepPart !== undefined) {
            if (!/^\d+$/.test(stepPart)) {
                return {
                    ok: false,
                    error: { valid: false, field: fieldName, error: `قيمة الخطوة يجب أن تكون عدداً صحيحاً موجباً في حقل ${labelAr}` },
                };
            }
            step = Number(stepPart);
            if (!Number.isInteger(step) || step <= 0) {
                return {
                    ok: false,
                    error: { valid: false, field: fieldName, error: `قيمة الخطوة يجب أن تكون أكبر من صفر في حقل ${labelAr}` },
                };
            }
        }

        const effectiveMax = normalizeDowSeven ? 7 : max;

        if (rangePart === '*') {
            for (let v = min; v <= max; v += step) {
                valueSet.add(v);
            }
            continue;
        }

        if (rangePart.includes('-')) {
            const dashParts = rangePart.split('-');
            if (dashParts.length !== 2 || !dashParts[0] || !dashParts[1]) {
                return {
                    ok: false,
                    error: { valid: false, field: fieldName, error: `نطاق غير صالح في حقل ${labelAr}: "${part}"` },
                };
            }
            const start = parseAtom(dashParts[0], min, effectiveMax, aliases);
            let end = parseAtom(dashParts[1], min, effectiveMax, aliases);
            if (
                normalizeDowSeven &&
                start !== null &&
                start > 0 &&
                end === 0 &&
                dashParts[1].toUpperCase() === 'SUN'
            ) {
                end = 7;
            }
            if (start === null || end === null) {
                return {
                    ok: false,
                    error: { valid: false, field: fieldName, error: `قيمة خارج النطاق المسموح (${min}-${effectiveMax}) في حقل ${labelAr}` },
                };
            }
            if (start > end) {
                return {
                    ok: false,
                    error: { valid: false, field: fieldName, error: `نطاق معكوس غير صالح (${start}-${end}) في حقل ${labelAr}` },
                };
            }
            for (let v = start; v <= end; v += step) {
                valueSet.add(normalizeDowSeven && v === 7 ? 0 : v);
            }
            continue;
        }

        const single = parseAtom(rangePart, min, effectiveMax, aliases);
        if (single === null) {
            return {
                ok: false,
                error: { valid: false, field: fieldName, error: `قيمة غير صالحة "${rangePart}" في حقل ${labelAr} (المسموح ${min}-${effectiveMax})` },
            };
        }

        if (stepPart !== undefined) {
            const startVal = normalizeDowSeven && single === 7 ? 0 : single;
            for (let v = startVal; v <= max; v += step) {
                valueSet.add(v);
            }
        } else {
            valueSet.add(normalizeDowSeven && single === 7 ? 0 : single);
        }
    }

    const values = Array.from(valueSet).sort((a, b) => a - b);
    if (values.length === 0) {
        return { ok: false, error: { valid: false, field: fieldName, error: `لا توجد قيم صالحة في حقل ${labelAr}` } };
    }

    return { ok: true, spec: { raw: trimmed, isWildcard, values } };
}

export function parseCronExpression(expression: string): CronParseResult {
    const trimmed = (expression || '').trim();
    if (!trimmed) {
        return { valid: false, field: 'expression', error: 'يرجى إدخال تعبير Cron مكوّن من 5 حقول' };
    }

    const fields = trimmed.split(/\s+/);
    if (fields.length !== 5) {
        return {
            valid: false,
            field: 'expression',
            error: `تعبير Cron القياسي يتكون من 5 حقول فقط (الدقيقة، الساعة، يوم الشهر، الشهر، يوم الأسبوع) — تم العثور على ${fields.length}`,
        };
    }

    const minute = parseCronField(fields[0], 'minute', 'الدقيقة', 0, 59);
    if (!minute.ok) return minute.error;

    const hour = parseCronField(fields[1], 'hour', 'الساعة', 0, 23);
    if (!hour.ok) return hour.error;

    const dom = parseCronField(fields[2], 'dom', 'يوم الشهر', 1, 31);
    if (!dom.ok) return dom.error;

    const month = parseCronField(fields[3], 'month', 'الشهر', 1, 12, MONTH_ALIASES);
    if (!month.ok) return month.error;

    const dow = parseCronField(fields[4], 'dow', 'يوم الأسبوع', 0, 6, DOW_ALIASES, true);
    if (!dow.ok) return dow.error;

    return {
        valid: true,
        expression: fields.join(' '),
        minute: minute.spec,
        hour: hour.spec,
        dom: dom.spec,
        month: month.spec,
        dow: dow.spec,
    };
}

function formatArabicTime(hour: number, minute: number): string {
    const mm = String(minute).padStart(2, '0');
    if (hour === 0 && minute === 0) return 'منتصف الليل (12:00 صباحاً)';
    if (hour === 12 && minute === 0) return 'الساعة 12:00 ظهراً';
    const period = hour < 12 ? 'صباحاً' : 'مساءً';
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `الساعة ${h12}:${mm} ${period}`;
}

function describeStepOrList(spec: CronFieldSpec, singular: string, dual: string, plural: string): string | null {
    const stepMatch = spec.raw.match(/^\*\/(\d+)$/);
    if (stepMatch) {
        const n = Number(stepMatch[1]);
        if (n === 1) return `كل ${singular}`;
        if (n === 2) return `كل ${dual}`;
        return `كل ${n} ${plural}`;
    }
    return null;
}

export function describeCronArabic(expression: string): string {
    const parsed = parseCronExpression(expression);
    if (!parsed.valid) {
        return parsed.error;
    }

    const { minute, hour, dom, month, dow } = parsed;
    const parts: string[] = [];

    // Time description
    if (minute.isWildcard && hour.isWildcard) {
        parts.push('كل دقيقة');
    } else if (/^\*\/\d+$/.test(minute.raw) && hour.isWildcard) {
        parts.push(describeStepOrList(minute, 'دقيقة', 'دقيقتين', 'دقائق') ?? 'كل دقيقة');
    } else if (minute.values.length === 1 && minute.values[0] === 0 && hour.isWildcard) {
        parts.push('كل ساعة (عند الدقيقة 00)');
    } else if (minute.values.length === 1 && /^\*\/\d+$/.test(hour.raw)) {
        const stepDesc = describeStepOrList(hour, 'ساعة', 'ساعتين', 'ساعات');
        const mm = String(minute.values[0]).padStart(2, '0');
        parts.push(`${stepDesc} (عند الدقيقة :${mm})`);
    } else if (minute.values.length === 1 && hour.values.length === 1) {
        parts.push(`في ${formatArabicTime(hour.values[0], minute.values[0])}`);
    } else if (minute.values.length === 1 && hour.isWildcard) {
        parts.push(`كل ساعة عند الدقيقة ${String(minute.values[0]).padStart(2, '0')}`);
    } else {
        const minText = minute.isWildcard
            ? 'كل دقيقة'
            : describeStepOrList(minute, 'دقيقة', 'دقيقتين', 'دقائق') ??
              `عند الدقائق (${minute.values.join('، ')})`;
        const hrText = hour.isWildcard
            ? 'من كل ساعة'
            : describeStepOrList(hour, 'ساعة', 'ساعتين', 'ساعات') ??
              `خلال الساعات (${hour.values.join('، ')})`;
        parts.push(`${minText} ${hrText}`);
    }

    // Day / Weekday description
    if (dom.isWildcard && dow.isWildcard) {
        if (!hour.isWildcard || minute.values.length === 1) {
            parts.push('يومياً');
        }
    } else {
        const daySegments: string[] = [];
        if (!dom.isWildcard) {
            if (dom.values.length === 1 && dom.values[0] === 1) {
                daySegments.push('في أول يوم من الشهر');
            } else {
                daySegments.push(`في اليوم (${dom.values.join('، ')}) من الشهر`);
            }
        }
        if (!dow.isWildcard) {
            if (dow.raw === '0-4' || (dow.values.length === 5 && dow.values.join(',') === '0,1,2,3,4')) {
                daySegments.push('من الأحد إلى الخميس (أيام العمل)');
            } else if (dow.raw === '1-5' || (dow.values.length === 5 && dow.values.join(',') === '1,2,3,4,5')) {
                daySegments.push('من الإثنين إلى الجمعة');
            } else {
                const names = dow.values.map((d) => ARABIC_WEEKDAYS[d] ?? String(d));
                daySegments.push(`أيام (${names.join('، ')})`);
            }
        }
        parts.push(daySegments.join(' أو '));
    }

    // Month description
    if (!month.isWildcard) {
        const monthNames = month.values.map((m) => ARABIC_MONTHS[m] ?? String(m));
        parts.push(`في شهر (${monthNames.join('، ')})`);
    }

    return parts.join(' — ');
}

function daysInMonth(year: number, month1Based: number): number {
    return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function getDateParts(date: Date, utc: boolean) {
    return utc
        ? {
              year: date.getUTCFullYear(),
              month: date.getUTCMonth() + 1,
              day: date.getUTCDate(),
              dow: date.getUTCDay(),
              hour: date.getUTCHours(),
              minute: date.getUTCMinutes(),
          }
        : {
              year: date.getFullYear(),
              month: date.getMonth() + 1,
              day: date.getDate(),
              dow: date.getDay(),
              hour: date.getHours(),
              minute: date.getMinutes(),
          };
}

function makeDate(
    year: number,
    month1Based: number,
    day: number,
    hour: number,
    minute: number,
    utc: boolean
): Date {
    return utc
        ? new Date(Date.UTC(year, month1Based - 1, day, hour, minute, 0, 0))
        : new Date(year, month1Based - 1, day, hour, minute, 0, 0);
}

/**
 * Computes the next N execution timestamps for a 5-field Cron expression.
 * Uses fast-jump stepping with Vixie Cron DOM/DOW union semantics, leap-year support,
 * and guaranteed termination on impossible calendar dates (e.g. Feb 31).
 */
export function getNextCronRuns(
    expression: string,
    count = 5,
    fromDate = new Date(),
    options?: { utc?: boolean }
): Date[] {
    const parsed = parseCronExpression(expression);
    if (!parsed.valid || count <= 0) return [];

    const utc = options?.utc ?? false;
    const limit = Math.min(50, Math.max(1, Math.floor(count)));

    const minuteSet = new Set(parsed.minute.values);
    const hourSet = new Set(parsed.hour.values);
    const domSet = new Set(parsed.dom.values);
    const monthSet = new Set(parsed.month.values);
    const dowSet = new Set(parsed.dow.values);

    // Round up strictly after fromDate to the next whole minute
    const startMs = fromDate.getTime();
    const nextMinMs = Math.floor(startMs / 60000) * 60000 + 60000;
    let cursor = new Date(nextMinMs);

    const startYear = getDateParts(cursor, utc).year;
    const maxYear = startYear + 32;
    const MAX_STEPS = 10_000;

    const runs: Date[] = [];
    let steps = 0;

    while (runs.length < limit && steps < MAX_STEPS) {
        steps++;
        const p = getDateParts(cursor, utc);
        if (p.year > maxYear) break;

        // 1. Month jump
        if (!monthSet.has(p.month)) {
            const nextMonth = parsed.month.values.find((m) => m > p.month);
            if (nextMonth !== undefined) {
                cursor = makeDate(p.year, nextMonth, 1, parsed.hour.values[0], parsed.minute.values[0], utc);
            } else {
                cursor = makeDate(p.year + 1, parsed.month.values[0], 1, parsed.hour.values[0], parsed.minute.values[0], utc);
            }
            continue;
        }

        // 2. Day match (Vixie Cron DOM + DOW union semantics)
        const domMatches = domSet.has(p.day);
        const dowMatches = dowSet.has(p.dow);
        let dayOk: boolean;
        if (!parsed.dom.isWildcard && !parsed.dow.isWildcard) {
            dayOk = domMatches || dowMatches;
        } else if (!parsed.dom.isWildcard) {
            dayOk = domMatches;
        } else if (!parsed.dow.isWildcard) {
            dayOk = dowMatches;
        } else {
            dayOk = true;
        }

        if (!dayOk) {
            const dim = daysInMonth(p.year, p.month);
            if (p.day < dim) {
                cursor = makeDate(p.year, p.month, p.day + 1, parsed.hour.values[0], parsed.minute.values[0], utc);
            } else {
                const nextMonth = parsed.month.values.find((m) => m > p.month);
                if (nextMonth !== undefined) {
                    cursor = makeDate(p.year, nextMonth, 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                } else {
                    cursor = makeDate(p.year + 1, parsed.month.values[0], 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                }
            }
            continue;
        }

        // 3. Hour jump
        if (!hourSet.has(p.hour)) {
            const nextHour = parsed.hour.values.find((h) => h > p.hour);
            if (nextHour !== undefined) {
                cursor = makeDate(p.year, p.month, p.day, nextHour, parsed.minute.values[0], utc);
            } else {
                const dim = daysInMonth(p.year, p.month);
                if (p.day < dim) {
                    cursor = makeDate(p.year, p.month, p.day + 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                } else {
                    const nextMonth = parsed.month.values.find((m) => m > p.month);
                    if (nextMonth !== undefined) {
                        cursor = makeDate(p.year, nextMonth, 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                    } else {
                        cursor = makeDate(p.year + 1, parsed.month.values[0], 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                    }
                }
            }
            continue;
        }

        // 4. Minute jump
        if (!minuteSet.has(p.minute)) {
            const nextMin = parsed.minute.values.find((m) => m > p.minute);
            if (nextMin !== undefined) {
                cursor = makeDate(p.year, p.month, p.day, p.hour, nextMin, utc);
            } else {
                const nextHour = parsed.hour.values.find((h) => h > p.hour);
                if (nextHour !== undefined) {
                    cursor = makeDate(p.year, p.month, p.day, nextHour, parsed.minute.values[0], utc);
                } else {
                    const dim = daysInMonth(p.year, p.month);
                    if (p.day < dim) {
                        cursor = makeDate(p.year, p.month, p.day + 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                    } else {
                        const nextMonth = parsed.month.values.find((m) => m > p.month);
                        if (nextMonth !== undefined) {
                            cursor = makeDate(p.year, nextMonth, 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                        } else {
                            cursor = makeDate(p.year + 1, parsed.month.values[0], 1, parsed.hour.values[0], parsed.minute.values[0], utc);
                        }
                    }
                }
            }
            continue;
        }

        // Exact match!
        runs.push(new Date(cursor.getTime()));
        cursor = new Date(cursor.getTime() + 60000);
    }

    return runs;
}
