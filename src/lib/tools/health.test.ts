// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    calculateBMI,
    calculateBMR,
    calculateBodyFatNavy,
    calculateHealthyWeightRange,
    calculateIdealWeight,
    calculateMacros,
    calculatePregnancyDueDate,
    calculateSleepCycles,
    calculateWakeTimesFromNow,
    calculateWaterNeed,
} from './health';

describe('Health & Wellness Pure Engine (src/lib/tools/health.ts)', () => {
    it('calculates authentic US Navy body fat for both male AND female (NOT hardcoded 25%)', () => {
        // Male: height=180, neck=40, waist=90 -> ~18.3%
        const male = calculateBodyFatNavy({
            gender: 'm',
            heightCm: 180,
            neckCm: 40,
            waistCm: 90,
        });
        expect(male.bodyFat).toBeCloseTo(18.3, 0);
        expect(male.categoryAr).toBeTruthy();

        // Female: height=165, neck=33, waist=75, hip=98 -> 495 / (1.29579 - 0.35004*log10(140) + 0.221*log10(165)) - 450 = 28.4%
        const female1 = calculateBodyFatNavy({
            gender: 'f',
            heightCm: 165,
            neckCm: 33,
            waistCm: 75,
            hipCm: 98,
        });
        expect(female1.bodyFat).not.toBe(25);
        expect(female1.bodyFat).toBeCloseTo(28.4, 1);

        // Increasing hip circumference MUST strictly increase female body fat %
        const female2 = calculateBodyFatNavy({
            gender: 'f',
            heightCm: 165,
            neckCm: 33,
            waistCm: 75,
            hipCm: 110,
        });
        expect(female2.bodyFat).toBeGreaterThan(female1.bodyFat);
    });

    it('rejects invalid US Navy body fat dimensions (waist <= neck, waist + hip <= neck, missing hip)', () => {
        expect(() =>
            calculateBodyFatNavy({ gender: 'm', heightCm: 180, neckCm: 40, waistCm: 40 })
        ).toThrow();
        expect(() =>
            calculateBodyFatNavy({ gender: 'm', heightCm: 180, neckCm: 42, waistCm: 38 })
        ).toThrow();
        expect(() =>
            calculateBodyFatNavy({ gender: 'f', heightCm: 165, neckCm: 33, waistCm: 75 })
        ).toThrow();
        expect(() =>
            calculateBodyFatNavy({ gender: 'f', heightCm: 165, neckCm: 100, waistCm: 40, hipCm: 50 })
        ).toThrow();
        expect(() =>
            calculateBodyFatNavy({ gender: 'm', heightCm: 0, neckCm: 35, waistCm: 80 })
        ).toThrow();
    });

    it('calculates Pregnancy due date (+280 days UTC-safe), Umm al-Qura Hijri, weeks, and trimesters', () => {
        // LMP 2026-01-01 + 280 days = 2026-10-08
        const t1 = calculatePregnancyDueDate('2026-01-01', new Date(2026, 2, 12, 12, 0, 0)); // 70 days = 10 weeks
        expect(t1.dueDateIso).toBe('2026-10-08');
        expect(t1.dueDateHijri).toContain('هـ');
        expect(t1.weeks).toBe(10);
        expect(t1.extraDays).toBe(0);
        expect(t1.trimester).toBe(1);

        const t2 = calculatePregnancyDueDate('2026-01-01', new Date(2026, 4, 21, 12, 0, 0)); // 140 days = 20 weeks
        expect(t2.weeks).toBe(20);
        expect(t2.trimester).toBe(2);

        const t3 = calculatePregnancyDueDate('2026-01-01', new Date(2026, 7, 13, 12, 0, 0)); // 224 days = 32 weeks
        expect(t3.weeks).toBe(32);
        expect(t3.trimester).toBe(3);

        // Year-boundary rollovers (+280 days crossing into next year)
        const refMid2026 = new Date(2026, 5, 15, 12, 0, 0); // 2026-06-15
        const crossNext = calculatePregnancyDueDate('2026-05-18', refMid2026);
        expect(crossNext.dueDateIso).toBe('2027-02-22');
        expect(crossNext.daysRemaining).toBe(252);

        const crossPrev = calculatePregnancyDueDate('2025-09-22', refMid2026);
        expect(crossPrev.dueDateIso).toBe('2026-06-29');
        expect(crossPrev.daysRemaining).toBe(14);

        // Future LMP must be rejected with clear Arabic error
        expect(() => calculatePregnancyDueDate('2026-07-15', refMid2026)).toThrow(
            'تاريخ آخر دورة لا يمكن أن يكون في المستقبل'
        );

        expect(() => calculatePregnancyDueDate('invalid-date')).toThrow();
    });

    it('calculates BMI categories and healthy WHO weight range', () => {
        expect(calculateBMI(50, 175).cat).toBe('نحافة');
        expect(calculateBMI(70, 175).cat).toBe('وزن طبيعي');
        expect(calculateBMI(85, 175).cat).toBe('وزن زائد');
        expect(calculateBMI(100, 175).cat).toBe('سمنة');
        expect(() => calculateBMI(0, 175)).toThrow();

        const range = calculateHealthyWeightRange(175);
        expect(range.minKg).toBeCloseTo(56.7, 1);
        expect(range.maxKg).toBeCloseTo(76.3, 1);
    });

    it('calculates Mifflin-St Jeor BMR & TDEE for male vs female', () => {
        const m = calculateBMR({ gender: 'm', age: 30, weight: 80, height: 180, activity: 1.55 });
        const f = calculateBMR({ gender: 'f', age: 30, weight: 80, height: 180, activity: 1.55 });
        expect(m.bmr - f.bmr).toBe(166); // +5 vs -161
        expect(m.tdee).toBe(Math.round(m.bmr * 1.55));
        expect(() => calculateBMR({ gender: 'm', age: 0, weight: 80, height: 180, activity: 1.2 })).toThrow();
    });

    it('calculates Water intake with backwards compatibility and optional exercise/climate boost', () => {
        const base = calculateWaterNeed(70);
        expect(base.l).toBe('2.5');
        expect(base.cups).toBe(10);

        const boosted = calculateWaterNeed(70, { activityMinutes: 60, hotClimate: true });
        expect(parseFloat(boosted.l)).toBeGreaterThan(parseFloat(base.l));
        expect(() => calculateWaterNeed(0)).toThrow();
    });

    it('calculates Sleep cycles backwards and wake times from now', () => {
        const bedtimes = calculateSleepCycles('06:30');
        expect(bedtimes).toHaveLength(3);
        expect(() => calculateSleepCycles('bad')).toThrow();

        const wakeTimes = calculateWakeTimesFromNow(new Date(2026, 0, 1, 22, 0, 0));
        expect(wakeTimes).toHaveLength(3);
        expect(wakeTimes.map((w) => w.cycles)).toEqual([4, 5, 6]);
    });

    it('calculates Macros and Ideal Weight (Miller, Devine, Robinson) with guards', () => {
        const cut = calculateMacros({ calories: 2000, goal: 'cut' });
        expect(cut.proteinGrams).toBe(200);
        expect(cut.carbsGrams).toBe(150);
        expect(cut.fatGrams).toBe(67);
        expect(() => calculateMacros({ calories: 0, goal: 'balance' })).toThrow();

        const idealM = calculateIdealWeight({ gender: 'm', heightCm: 175 });
        const idealF = calculateIdealWeight({ gender: 'f', heightCm: 175 });
        expect(idealM.millerKg).toBeGreaterThan(idealF.millerKg);
        expect(idealM.devineKg).toBeGreaterThan(0);
        expect(idealM.robinsonKg).toBeGreaterThan(0);
        expect(() => calculateIdealWeight({ gender: 'm', heightCm: 0 })).toThrow();
    });

    it('Tier 5: guards NaN activityMinutes in calculateWaterNeed and rejects unrealistic age/negative BMR', () => {
        const water = calculateWaterNeed(70, { activityMinutes: Number.NaN });
        expect(water.l).toBe('2.5');
        expect(water.cups).toBe(10);
        expect(water.ml).toBe(2450);

        expect(() =>
            calculateBMR({ gender: 'f', age: 400, weight: 40, height: 150, activity: 1.2 })
        ).toThrow();
        expect(() =>
            calculateBMR({ gender: 'f', age: 120, weight: 5, height: 50, activity: 1.2 })
        ).toThrow();
    });
});
