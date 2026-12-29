import { describe, it, expect } from 'vitest';
import {
    describeCronArabic,
    getNextCronRuns,
    parseCronExpression,
} from './cron';

describe('Pure-TS 5-Field Cron Parser, Arabic Explainer & Next-Runs Scheduler', () => {
    it('parses wildcards, steps, ranges, lists, month/weekday aliases, and normalizes DOW 7 to 0', () => {
        const res = parseCronExpression('*/15 9-17 1,15 JAN-MAR MON-FRI');
        expect(res.valid).toBe(true);
        if (!res.valid) return;
        expect(res.minute.values).toEqual([0, 15, 30, 45]);
        expect(res.hour.values).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
        expect(res.dom.values).toEqual([1, 15]);
        expect(res.month.values).toEqual([1, 2, 3]);
        expect(res.dow.values).toEqual([1, 2, 3, 4, 5]);

        const sunSeven = parseCronExpression('0 0 * * 5-7');
        expect(sunSeven.valid).toBe(true);
        if (sunSeven.valid) {
            expect(sunSeven.dow.values).toEqual([0, 5, 6]);
        }

        const friSun = parseCronExpression('0 0 * * FRI-SUN');
        expect(friSun.valid).toBe(true);
        if (friSun.valid) {
            expect(friSun.dow.values).toEqual([0, 5, 6]);
        }

        const satSun = parseCronExpression('0 0 * * SAT-SUN');
        expect(satSun.valid).toBe(true);
        if (satSun.valid) {
            expect(satSun.dow.values).toEqual([0, 6]);
        }

        // Numeric reversed range 5-0 must still be rejected
        expect(parseCronExpression('0 0 * * 5-0').valid).toBe(false);
    });

    it('strictly rejects malformed or out-of-range Cron expressions', () => {
        const invalidCases = [
            '',
            '* * * *',
            '* * * * * *',
            '60 * * * *',
            '0 24 * * *',
            '0 0 0 * *',
            '0 0 32 * *',
            '0 0 * 13 *',
            '0 0 * * 8',
            '*/0 * * * *',
            '10-5 * * * *',
            '1,,2 * * * *',
            'not a cron expr here',
        ];
        for (const expr of invalidCases) {
            expect(parseCronExpression(expr).valid, `Expected "${expr}" to be invalid`).toBe(false);
        }
    });

    it('computes exact deterministic next runs including Saudi workdays, DOM+DOW union, leap year Feb 29, and impossible dates', () => {
        const everyMin = getNextCronRuns('* * * * *', 3, new Date('2026-05-01T10:00:30Z'), { utc: true });
        expect(everyMin.map((d) => d.toISOString())).toEqual([
            '2026-05-01T10:01:00.000Z',
            '2026-05-01T10:02:00.000Z',
            '2026-05-01T10:03:00.000Z',
        ]);

        const every15 = getNextCronRuns('*/15 * * * *', 4, new Date('2026-05-01T10:07:00Z'), { utc: true });
        expect(every15.map((d) => d.toISOString())).toEqual([
            '2026-05-01T10:15:00.000Z',
            '2026-05-01T10:30:00.000Z',
            '2026-05-01T10:45:00.000Z',
            '2026-05-01T11:00:00.000Z',
        ]);

        // Saudi Sun-Thu workdays (0-4): 2026-05-01 is Friday (5), 2026-05-02 is Saturday (6) -> next run Sunday 2026-05-03
        const saudiWork = getNextCronRuns('0 9 * * 0-4', 2, new Date('2026-05-01T00:00:00Z'), { utc: true });
        expect(saudiWork.map((d) => d.toISOString())).toEqual([
            '2026-05-03T09:00:00.000Z',
            '2026-05-04T09:00:00.000Z',
        ]);

        // Vixie Cron DOM + DOW union semantics: 15th of month OR every Monday (1)
        const unionRuns = getNextCronRuns('0 0 15 * 1', 3, new Date('2026-06-01T00:00:00Z'), { utc: true });
        // June 2026 Mondays: 1 (already at start, so next is 8, 15, 22)
        // Use May 2026: May 1 is Fri; Mondays are May 4, May 11, May 18; plus May 15 (Fri)!
        const mayUnion = getNextCronRuns('0 0 15 * 1', 4, new Date('2026-05-01T00:00:00Z'), { utc: true });
        expect(unionRuns).toHaveLength(3);
        expect(mayUnion.map((d) => d.toISOString())).toEqual([
            '2026-05-04T00:00:00.000Z',
            '2026-05-11T00:00:00.000Z',
            '2026-05-15T00:00:00.000Z',
            '2026-05-18T00:00:00.000Z',
        ]);

        // Leap year Feb 29 — must return all 5 upcoming leap-year runs (and across non-leap 2100)
        const leapRuns = getNextCronRuns('0 0 29 2 *', 5, new Date('2026-01-01T00:00:00Z'), { utc: true });
        expect(leapRuns.map((d) => d.toISOString())).toEqual([
            '2028-02-29T00:00:00.000Z',
            '2032-02-29T00:00:00.000Z',
            '2036-02-29T00:00:00.000Z',
            '2040-02-29T00:00:00.000Z',
            '2044-02-29T00:00:00.000Z',
        ]);

        const centuryLeapRuns = getNextCronRuns('0 0 29 2 *', 5, new Date('2096-03-01T00:00:00Z'), { utc: true });
        expect(centuryLeapRuns.map((d) => d.toISOString())).toEqual([
            '2104-02-29T00:00:00.000Z',
            '2108-02-29T00:00:00.000Z',
            '2112-02-29T00:00:00.000Z',
            '2116-02-29T00:00:00.000Z',
            '2120-02-29T00:00:00.000Z',
        ]);

        // Impossible dates must terminate immediately with []
        const t0 = performance.now();
        expect(getNextCronRuns('0 0 31 2 *', 5, new Date('2026-01-01T00:00:00Z'), { utc: true })).toEqual([]);
        expect(getNextCronRuns('0 0 31 4 *', 5, new Date('2026-01-01T00:00:00Z'), { utc: true })).toEqual([]);
        expect(performance.now() - t0).toBeLessThan(100);
    });

    it('generates clear Arabic schedule explanations including distinct 12 AM vs 12 PM phrasing', () => {
        expect(describeCronArabic('* * * * *')).toContain('كل دقيقة');
        expect(describeCronArabic('*/5 * * * *')).toContain('كل 5 دقائق');
        expect(describeCronArabic('0 * * * *')).toContain('كل ساعة');
        expect(describeCronArabic('0 0 * * *')).toContain('منتصف الليل');
        expect(describeCronArabic('0 12 * * *')).toContain('ظهراً');
        expect(describeCronArabic('0 9 * * 0-4')).toContain('الأحد إلى الخميس');
        expect(describeCronArabic('0 0 1 * *')).toContain('أول يوم من الشهر');
    });
});
