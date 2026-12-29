// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    createLocalMiddayDate,
    formatIsoDateLocal,
    getHijriMonthLength,
    getHijriYearProgress,
    getNextHijriOccurrence,
    getTodayHijri,
    gregorianIsoToHijri,
    gregorianToHijri,
    hijriToGregorian,
    parseIsoDateLocal,
} from './hijri';

describe('Saudi Umm al-Qura Hijri/Gregorian Converter', () => {
    it('matches verified official Saudi Umm al-Qura anchor dates in both directions', () => {
        // Eid al-Fitr 1447: 2026-03-20 = 1 Shawwal 1447 (Friday)
        const eid1447 = gregorianToHijri(2026, 3, 20);
        expect(eid1447.hijriYear).toBe(1447);
        expect(eid1447.hijriMonth).toBe(10);
        expect(eid1447.hijriDay).toBe(1);
        expect(eid1447.weekdayAr).toBe('الجمعة');
        expect(eid1447.hijriMonthNameAr).toBe('شوال');

        const back1447 = hijriToGregorian(1447, 10, 1);
        expect(back1447?.gregorianIso).toBe('2026-03-20');

        // Eid al-Fitr 1446: 2025-03-30 = 1 Shawwal 1446 (Sunday)
        const eid1446 = gregorianToHijri(2025, 3, 30);
        expect(eid1446.hijriNumeric).toBe('1446-10-01');
        expect(eid1446.weekdayAr).toBe('الأحد');
        expect(hijriToGregorian(1446, 10, 1)?.gregorianIso).toBe('2025-03-30');

        // Eid al-Adha 1445: 2024-06-16 = 10 Dhul-Hijjah 1445 (Sunday)
        const adha1445 = gregorianToHijri(2024, 6, 16);
        expect(adha1445.hijriNumeric).toBe('1445-12-10');
        expect(adha1445.weekdayAr).toBe('الأحد');
        expect(hijriToGregorian(1445, 12, 10)?.gregorianIso).toBe('2024-06-16');
    });

    it('preserves year rollovers in createLocalMiddayDate while still correcting 2-digit years', () => {
        expect(formatIsoDateLocal(createLocalMiddayDate(2026, 12, 15 + 30))).toBe('2027-01-14');
        expect(formatIsoDateLocal(createLocalMiddayDate(2026, 1, 15 - 30))).toBe('2025-12-16');
        expect(formatIsoDateLocal(createLocalMiddayDate(2026, 9 + 6, 15))).toBe('2027-03-15');
        expect(createLocalMiddayDate(50, 1, 1).getFullYear()).toBe(50);
    });

    it('achieves 100% deterministic round-trip accuracy across 400 consecutive days including leap day 2024-02-29', () => {
        const start = createLocalMiddayDate(2024, 1, 1);
        const seenYears = new Set<number>();
        for (let offset = 0; offset < 400; offset++) {
            const d = createLocalMiddayDate(start.getFullYear(), start.getMonth() + 1, start.getDate() + offset);
            seenYears.add(d.getFullYear());
            if (offset === 366) {
                expect(formatIsoDateLocal(d)).toBe('2025-01-01');
            }
            const h = gregorianToHijri(d.getFullYear(), d.getMonth() + 1, d.getDate());
            const roundTrip = hijriToGregorian(h.hijriYear, h.hijriMonth, h.hijriDay);
            expect(roundTrip).not.toBeNull();
            expect(roundTrip!.gregorianIso).toBe(h.gregorianIso);
            expect(roundTrip!.hijriNumeric).toBe(h.hijriNumeric);
        }
        expect(seenYears.has(2024)).toBe(true);
        expect(seenYears.has(2025)).toBe(true);
    });

    it('accurately detects 29-day vs 30-day Hijri months and returns null for day 30 in a 29-day month', () => {
        let found29 = false;
        let found30 = false;
        for (let m = 1; m <= 12; m++) {
            const len = getHijriMonthLength(1447, m);
            expect(len === 29 || len === 30).toBe(true);
            if (len === 29) {
                found29 = true;
                expect(hijriToGregorian(1447, m, 30)).toBeNull();
                expect(hijriToGregorian(1447, m, 29)).not.toBeNull();
            } else {
                found30 = true;
                expect(hijriToGregorian(1447, m, 30)).not.toBeNull();
            }
        }
        expect(found29).toBe(true);
        expect(found30).toBe(true);
    });

    it('rejects invalid Gregorian ISO dates and out-of-range Hijri inputs safely', () => {
        expect(parseIsoDateLocal('2026-02-30')).toBeNull();
        expect(parseIsoDateLocal('2026-13-01')).toBeNull();
        expect(parseIsoDateLocal('invalid')).toBeNull();
        expect(gregorianIsoToHijri('2026-02-30')).toBeNull();
        expect(hijriToGregorian(1447, 13, 1)).toBeNull();
        expect(hijriToGregorian(1447, 1, 31)).toBeNull();
        expect(hijriToGregorian(1200, 1, 1)).toBeNull();
    });

    it('computes getNextHijriOccurrence cleanly before and after an Islamic date', () => {
        // Before 1 Shawwal 1447 (2026-03-20)
        const before = getNextHijriOccurrence(10, 1, createLocalMiddayDate(2026, 3, 1));
        expect(before.gregorianIso).toBe('2026-03-20');
        expect(before.hijriYear).toBe(1447);

        // After 1 Shawwal 1447 -> advances to 1 Shawwal 1448
        const after = getNextHijriOccurrence(10, 1, createLocalMiddayDate(2026, 3, 25));
        expect(after.hijriYear).toBe(1448);
        expect(after.hijriMonth).toBe(10);
        expect(after.hijriDay).toBe(1);
    });

    it('computes today Hijri & Hijri year progress accurately', () => {
        const ref = createLocalMiddayDate(2026, 3, 20);
        const today = getTodayHijri(ref);
        expect(today.hijriNumeric).toBe('1447-10-01');

        const prog = getHijriYearProgress(ref);
        expect(prog.hijriYear).toBe(1447);
        expect(prog.totalDaysInYear).toBeGreaterThanOrEqual(354);
        expect(prog.totalDaysInYear).toBeLessThanOrEqual(355);
        expect(prog.percentElapsed).toBeGreaterThan(70);
        expect(prog.percentElapsed).toBeLessThan(90);
    });
});
