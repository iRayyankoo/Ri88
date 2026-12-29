import { describe, it, expect } from 'vitest';
import {
    calculateReadingPlan,
    convertMeasurement,
    convertNumberBase,
    convertToAllUnits,
    convertUnit,
    decodeMorse,
    encodeMorse,
    normalizeArabicDigits,
    parseBaseBigInt,
    processList,
    scaleRecipe,
    splitBill,
} from './productivity';

describe('Kept Productivity Utilities — Units, Morse, BigInt Bases, Bill, List, Recipe & Reading Plan', () => {
    it('converts measurements bidirectionally across all 7 categories and preserves legacy convertUnit', () => {
        expect(convertMeasurement(100, 'length', 'cm', 'm')).toBeCloseTo(1, 6);
        expect(convertMeasurement(1, 'length', 'km', 'm')).toBeCloseTo(1000, 6);
        expect(convertMeasurement(0, 'temp', 'c', 'f')).toBeCloseTo(32, 6);
        expect(convertMeasurement(32, 'temp', 'f', 'c')).toBeCloseTo(0, 6);
        expect(convertMeasurement(-40, 'temp', 'c', 'f')).toBeCloseTo(-40, 6);
        expect(convertMeasurement(0, 'temp', 'c', 'k')).toBeCloseTo(273.15, 6);
        expect(convertMeasurement(1024, 'data', 'MB', 'GB')).toBeCloseTo(1, 6);
        expect(convertMeasurement(36, 'speed', 'kmh', 'mps')).toBeCloseTo(10, 6);
        expect(convertMeasurement(1, 'area', 'hectare', 'sqm')).toBeCloseTo(10000, 6);
        expect(convertMeasurement(1000, 'volume', 'ml', 'l')).toBeCloseTo(1, 6);

        expect(convertToAllUnits(1, 'length', 'm').length).toBeGreaterThanOrEqual(6);
        expect(convertUnit(1, 'len', 'Kilometers', 'Meters')).toBeCloseTo(1000, 6);
        expect(() => convertMeasurement(10, 'length', 'invalid', 'm')).toThrow();
    });

    it('encodes and decodes International Morse Code bidirectionally', () => {
        const encoded = encodeMorse('HELLO WORLD 2026');
        expect(encoded).toBe('.... . .-.. .-.. --- / .-- --- .-. .-.. -.. / ..--- ----- ..--- -....');
        expect(decodeMorse(encoded)).toBe('HELLO WORLD 2026');
        // Multi-space tolerant decoding
        expect(decodeMorse('.... ..   - .... . .-. .')).toBe('HI THERE');
    });

    it('converts 64-bit/128-bit & negative numbers across Bin/Oct/Dec/Hex using BigInt without precision loss', () => {
        const u64Max = convertNumberBase('18446744073709551615', 10);
        expect(u64Max.valid).toBe(true);
        if (u64Max.valid) {
            expect(u64Max.hex).toBe('FFFFFFFFFFFFFFFF');
            expect(u64Max.bitLength).toBe(64);
        }

        const neg = convertNumberBase('-FF', 16);
        expect(neg.valid).toBe(true);
        if (neg.valid) {
            expect(neg.decimal).toBe('-255');
            expect(neg.binary).toBe('-11111111');
        }

        expect(parseBaseBigInt('1010', 2)).toBe(BigInt(10));
        expect(convertNumberBase('102', 2).valid).toBe(false);
        expect(convertNumberBase('89', 8).valid).toBe(false);
    });

    it('splits bills safely without Infinity or NaN on invalid people/amount', () => {
        const ok = splitBill(200, 4, 10);
        expect(ok.valid).toBe(true);
        if (ok.valid) {
            expect(ok.tipAmount).toBe(20);
            expect(ok.total).toBe(220);
            expect(ok.perPerson).toBe(55);
        }

        expect(splitBill(200, 0, 10).valid).toBe(false);
        expect(splitBill(-50, 2, 0).valid).toBe(false);
    });

    it('sorts Arabic lists with localeCompare(ar), deduplicates, reverses, and numbers lines cleanly', () => {
        const input = 'جاسم\nأحمد\nتامر\nبدر\nأحمد';
        expect(processList(input, 'unique').output.split('\n')).toEqual(['جاسم', 'أحمد', 'تامر', 'بدر']);
        const sorted = processList('جاسم\nأحمد\nتامر\nبدر', 'asc').output.split('\n');
        expect(sorted).toEqual(['أحمد', 'بدر', 'تامر', 'جاسم']);
        expect(processList('أ\nب', 'reverse').output).toBe('ب\nأ');
        expect(processList('أ\nب', 'number').output).toBe('1. أ\n2. ب');
    });

    it('scales recipes supporting Arabic-Indic digits, fractions, and mixed numbers while guarding invalid servings', () => {
        expect(normalizeArabicDigits('٢٫٥')).toBe('2.5');
        const res = scaleRecipe('٢ كوب دقيق\n1/2 كوب سكر\n1 1/2 ملعقة فانيليا', 4, 8);
        expect(res.valid).toBe(true);
        expect(res.output).toBe('4 كوب دقيق\n1 كوب سكر\n3 ملعقة فانيليا');

        expect(scaleRecipe('2 كوب', 0, 4).valid).toBe(false);
        expect(scaleRecipe('2 كوب', 4, -2).valid).toBe(false);

        // Arabic mixed and standalone verbal fractions (must not corrupt unrelated Arabic words)
        expect(scaleRecipe('٢ ونصف كوب دقيق', 2, 4).output).toBe('5 كوب دقيق');
        expect(scaleRecipe('2 ونص كوب حليب', 2, 4).output).toBe('5 كوب حليب');
        expect(scaleRecipe('٢ وربع كوب ماء', 2, 4).output).toBe('4.5 كوب ماء');
        expect(scaleRecipe('٢ وثلاثة أرباع كوب سكر', 2, 4).output).toBe('5.5 كوب سكر');
        expect(scaleRecipe('نصف ملعقة ملح', 2, 4).output).toBe('1 ملعقة ملح');
        expect(scaleRecipe('ربع كوب زيت', 2, 4).output).toBe('0.5 كوب زيت');
        expect(scaleRecipe('نصيحة: أضف نصف ملعقة ملح و مربع زبدة', 2, 4).output).toBe(
            'نصيحة: أضف 1 ملعقة ملح و مربع زبدة'
        );
    });

    it('calculates reading plan with Gregorian and Umm al-Qura Hijri dates and guards zero/negative/fractional < 1 inputs', () => {
        const plan = calculateReadingPlan(305, 20, new Date('2026-01-01T12:00:00Z'));
        expect(plan.valid).toBe(true);
        if (plan.valid) {
            expect(plan.days).toBe(16);
            expect(plan.milestones).toHaveLength(4);
            expect(plan.gregorianAr.length).toBeGreaterThan(5);
            expect(plan.hijriAr.length).toBeGreaterThan(5);
        }

        expect(calculateReadingPlan(0, 20).valid).toBe(false);
        expect(calculateReadingPlan(200, 0).valid).toBe(false);
        expect(calculateReadingPlan(300, 0.4).valid).toBe(false);
        expect(calculateReadingPlan(0.4, 10).valid).toBe(false);
    });

    it('Tier 5: guards extreme page counts and Invalid startDate in calculateReadingPlan without RangeError', () => {
        const huge1 = calculateReadingPlan(100_000_000, 1, new Date('2026-12-28T00:00:00Z'));
        expect(huge1.valid).toBe(false);

        const huge2 = calculateReadingPlan(1e10, 20, new Date('2026-12-28T00:00:00Z'));
        expect(huge2.valid).toBe(false);

        const badDate = calculateReadingPlan(300, 20, new Date(Number.NaN));
        expect(badDate.valid).toBe(false);
    });

    it('Tier 5 Round 2: prevents decodeMorse prototype-chain leaks and guards Infinity overflows in productivity math', () => {
        expect(decodeMorse('toString')).toBe('?');
        expect(decodeMorse('constructor')).toBe('?');
        expect(decodeMorse('__proto__')).toBe('?');
        expect(decodeMorse('toString / constructor / __proto__')).toBe('? ? ?');
        expect(decodeMorse('toString constructor __proto__')).toBe('???');
        expect(decodeMorse('toString constructor __proto__')).not.toContain('native code');
        expect(decodeMorse('toString constructor __proto__')).not.toContain('object Object');

        const billOverflow = splitBill(1e308, 1, 15);
        expect(billOverflow.valid).toBe(false);

        expect(() => convertMeasurement(1e308, 'data', 'TB', 'B')).toThrow();

        const recipeRatioOverflow = scaleRecipe('1 cup', 1e-300, 1e308);
        expect(recipeRatioOverflow.valid).toBe(false);

        const recipeQtyOverflow = scaleRecipe('100000000000000000000 cup', 1e-290, 1e10);
        expect(recipeQtyOverflow.valid).toBe(false);
    });
});
