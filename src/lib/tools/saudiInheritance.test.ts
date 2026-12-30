// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
    F_ONE,
    F_ZERO,
    calculateSaudiInheritance,
    fAdd,
    fEq,
    fFormat,
    frac,
    type HeirId,
    type SaudiInheritanceInput,
    type SaudiInheritanceResult,
} from './saudiInheritance';

function round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

function getShare(res: SaudiInheritanceResult, id: HeirId) {
    const row = res.shares.find((s) => s.id === id);
    expect(row, `Expected heir '${id}' to be present in shares`).toBeDefined();
    return row!;
}

function assertSumInvariant(res: SaudiInheritanceResult, allowUnallocated = false) {
    expect(res.valid).toBe(true);
    let sumFrac = F_ZERO;
    for (const s of res.shares) {
        sumFrac = fAdd(sumFrac, s.groupFraction);
    }
    const fullFrac = fAdd(sumFrac, res.unallocatedFraction);
    expect(fEq(fullFrac, F_ONE)).toBe(true);
    if (!allowUnallocated) {
        expect(fEq(sumFrac, F_ONE)).toBe(true);
        expect(res.unallocatedAmount).toBe(0);
    }
    const sumAmounts = round2(res.shares.reduce((acc, s) => acc + s.groupAmount, 0) + res.unallocatedAmount);
    expect(sumAmounts).toBe(res.netEstate);
}

describe('saudiInheritance exact BigInt Faraid engine (All 17 Canonical Benchmark Cases)', () => {
    it('Case 1: Standard Family — Wife(1), Father, Mother, Sons(2), Daughter(1)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 120_000,
            deceasedGender: 'male',
            heirs: { wives: 1, father: 1, mother: 1, sons: 2, daughters: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('balanced');
        expect(res.originalBase).toBe(24);
        expect(res.adjustedBase).toBe(24);
        expect(fFormat(getShare(res, 'wives').groupFraction)).toBe('1/8');
        expect(fFormat(getShare(res, 'father').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(res, 'mother').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(res, 'sons').groupFraction)).toBe('13/30');
        expect(fFormat(getShare(res, 'sons').perPersonFraction)).toBe('13/60');
        expect(fFormat(getShare(res, 'daughters').groupFraction)).toBe('13/120');
    });

    it('Case 2: Awl 6 -> 7 — Husband(1), Full Sisters(2)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 70_000,
            deceasedGender: 'female',
            heirs: { husband: 1, fullSisters: 2 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('awl');
        expect(res.originalBase).toBe(6);
        expect(res.adjustedBase).toBe(7);
        expect(fFormat(getShare(res, 'husband').groupFraction)).toBe('3/7');
        expect(fFormat(getShare(res, 'fullSisters').groupFraction)).toBe('4/7');
        expect(fFormat(getShare(res, 'fullSisters').perPersonFraction)).toBe('2/7');
    });

    it('Case 3: أم الأرامل (Awl 12 -> 17) — Wife(1), Mother, Full Sisters(2), Maternal Sisters(2)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 170_000,
            deceasedGender: 'male',
            heirs: { wives: 1, mother: 1, fullSisters: 2, maternalSisters: 2 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('awl');
        expect(res.originalBase).toBe(12);
        expect(res.adjustedBase).toBe(17);
        expect(fFormat(getShare(res, 'wives').groupFraction)).toBe('3/17');
        expect(fFormat(getShare(res, 'mother').groupFraction)).toBe('2/17');
        expect(fFormat(getShare(res, 'fullSisters').groupFraction)).toBe('8/17');
        expect(fFormat(getShare(res, 'maternalSisters').groupFraction)).toBe('4/17');
    });

    it('Case 4: المنبرية (Awl 24 -> 27) — Wife(1), Father, Mother, Daughters(2)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 270_000,
            deceasedGender: 'male',
            heirs: { wives: 1, father: 1, mother: 1, daughters: 2 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('awl');
        expect(res.originalBase).toBe(24);
        expect(res.adjustedBase).toBe(27);
        expect(fFormat(getShare(res, 'wives').groupFraction)).toBe('1/9');
        expect(fFormat(getShare(res, 'father').groupFraction)).toBe('4/27');
        expect(fFormat(getShare(res, 'mother').groupFraction)).toBe('4/27');
        expect(fFormat(getShare(res, 'daughters').groupFraction)).toBe('16/27');
        expect(fFormat(getShare(res, 'daughters').perPersonFraction)).toBe('8/27');
    });

    it('Case 5: العمرية الأولى — Husband(1), Mother, Father', () => {
        const res = calculateSaudiInheritance({
            estateValue: 60_000,
            deceasedGender: 'female',
            heirs: { husband: 1, mother: 1, father: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('umariyyatan');
        expect(res.originalBase).toBe(6);
        expect(res.adjustedBase).toBe(6);
        expect(fFormat(getShare(res, 'husband').groupFraction)).toBe('1/2');
        expect(fFormat(getShare(res, 'mother').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(res, 'father').groupFraction)).toBe('1/3');
    });

    it('Case 6: العمرية الثانية — Wife(1), Mother, Father', () => {
        const res = calculateSaudiInheritance({
            estateValue: 100_000,
            deceasedGender: 'male',
            heirs: { wives: 1, mother: 1, father: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('umariyyatan');
        expect(res.originalBase).toBe(4);
        expect(res.adjustedBase).toBe(4);
        expect(fFormat(getShare(res, 'wives').groupFraction)).toBe('1/4');
        expect(fFormat(getShare(res, 'mother').groupFraction)).toBe('1/4');
        expect(fFormat(getShare(res, 'father').groupFraction)).toBe('1/2');
    });

    it('Case 7: Radd with Spouse (Art. 227) — Wife(1), Daughter(1)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 80_000,
            deceasedGender: 'male',
            heirs: { wives: 1, daughters: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('radd');
        expect(res.originalBase).toBe(8);
        expect(res.adjustedBase).toBe(8);
        expect(fFormat(getShare(res, 'wives').groupFraction)).toBe('1/8');
        expect(fFormat(getShare(res, 'daughters').groupFraction)).toBe('7/8');
    });

    it('Case 8: Completion of 2/3 + Asabah ma al-Ghayr — Daughter(1), Daughter of Son(1), Full Sister(1)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 60_000,
            deceasedGender: 'male',
            heirs: { daughters: 1, daughtersOfSon: 1, fullSisters: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('balanced');
        expect(res.originalBase).toBe(6);
        expect(res.adjustedBase).toBe(6);
        expect(fFormat(getShare(res, 'daughters').groupFraction)).toBe('1/2');
        expect(fFormat(getShare(res, 'daughtersOfSon').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(res, 'fullSisters').groupFraction)).toBe('1/3');
        expect(res.specialCasesAr.some((s) => s.includes('تكملة الثلثين'))).toBe(true);
        expect(res.specialCasesAr.some((s) => s.includes('عصبة مع الغير'))).toBe(true);
    });

    it('Case 9: الابن المبارك — Daughters(2), Daughter of Son(1), Son of Son(1)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 90_000,
            deceasedGender: 'male',
            heirs: { daughters: 2, daughtersOfSon: 1, sonsOfSon: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('balanced');
        expect(res.originalBase).toBe(3);
        expect(res.adjustedBase).toBe(3);
        expect(fFormat(getShare(res, 'daughters').groupFraction)).toBe('2/3');
        expect(fFormat(getShare(res, 'daughters').perPersonFraction)).toBe('1/3');
        expect(fFormat(getShare(res, 'sonsOfSon').groupFraction)).toBe('2/9');
        expect(fFormat(getShare(res, 'daughtersOfSon').groupFraction)).toBe('1/9');
        expect(res.specialCasesAr.some((s) => s.includes('الابن المبارك'))).toBe(true);
    });

    it('Case 10a & 10b: Maternal Siblings Equal Share (with Asabah & pure Radd)', () => {
        const resA = calculateSaudiInheritance({
            estateValue: 60_000,
            deceasedGender: 'male',
            heirs: { maternalBrothers: 1, maternalSisters: 1, fullBrothers: 1 },
        });
        assertSumInvariant(resA);
        expect(resA.caseType).toBe('balanced');
        expect(fFormat(getShare(resA, 'maternalBrothers').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(resA, 'maternalSisters').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(resA, 'fullBrothers').groupFraction)).toBe('2/3');

        const resB = calculateSaudiInheritance({
            estateValue: 60_000,
            deceasedGender: 'male',
            heirs: { maternalBrothers: 1, maternalSisters: 1 },
        });
        assertSumInvariant(resB);
        expect(resB.caseType).toBe('radd');
        expect(resB.adjustedBase).toBe(2);
        expect(fFormat(getShare(resB, 'maternalBrothers').groupFraction)).toBe('1/2');
        expect(fFormat(getShare(resB, 'maternalSisters').groupFraction)).toBe('1/2');
    });

    it('Case 11: Grandfather + 2 Full Brothers (Arts. 221-222)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 90_000,
            deceasedGender: 'male',
            heirs: { paternalGrandfather: 1, fullBrothers: 2 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('grandfather_siblings');
        expect(res.originalBase).toBe(3);
        expect(res.adjustedBase).toBe(3);
        expect(fFormat(getShare(res, 'paternalGrandfather').groupFraction)).toBe('1/3');
        expect(fFormat(getShare(res, 'fullBrothers').groupFraction)).toBe('2/3');
        expect(fFormat(getShare(res, 'fullBrothers').perPersonFraction)).toBe('1/3');
    });

    it('Case 12: الأكدرية — Husband(1), Mother, Paternal Grandfather, Full Sister(1)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 270_000,
            deceasedGender: 'female',
            heirs: { husband: 1, mother: 1, paternalGrandfather: 1, fullSisters: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('akdariyyah');
        expect(res.originalBase).toBe(6);
        expect(res.adjustedBase).toBe(27);
        expect(fFormat(getShare(res, 'husband').groupFraction)).toBe('1/3');
        expect(fFormat(getShare(res, 'mother').groupFraction)).toBe('2/9');
        expect(fFormat(getShare(res, 'paternalGrandfather').groupFraction)).toBe('8/27');
        expect(fFormat(getShare(res, 'fullSisters').groupFraction)).toBe('4/27');
    });

    it('Case 13: Both Grandmothers Share 1/6 — Maternal GM, Paternal GM, Full Brother(1)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 120_000,
            deceasedGender: 'male',
            heirs: { maternalGrandmother: 1, paternalGrandmother: 1, fullBrothers: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('balanced');
        expect(res.originalBase).toBe(6);
        expect(res.adjustedBase).toBe(6);
        expect(fFormat(getShare(res, 'maternalGrandmother').groupFraction)).toBe('1/12');
        expect(fFormat(getShare(res, 'paternalGrandmother').groupFraction)).toBe('1/12');
        expect(fFormat(getShare(res, 'fullBrothers').groupFraction)).toBe('5/6');
    });

    it('Case 14: Spouse-Only Remainder — Wife(1) only (Art. 227)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 100_000,
            deceasedGender: 'male',
            heirs: { wives: 1 },
        });
        assertSumInvariant(res, true);
        expect(res.caseType).toBe('spouse_only_remainder');
        expect(res.originalBase).toBe(4);
        expect(res.adjustedBase).toBe(4);
        expect(fFormat(getShare(res, 'wives').groupFraction)).toBe('1/4');
        expect(fFormat(res.unallocatedFraction)).toBe('3/4');
        expect(res.unallocatedAmount).toBe(75_000);
        expect(res.unallocatedNoteAr).toContain('227');
    });

    it('Case 15: Umariyyah Guard (2 Blocked Full Brothers reduce Mother to 1/6, NOT Umariyyatan)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 120_000,
            deceasedGender: 'male',
            heirs: { wives: 1, mother: 1, father: 1, fullBrothers: 2 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('balanced');
        expect(res.originalBase).toBe(12);
        expect(res.adjustedBase).toBe(12);
        expect(fFormat(getShare(res, 'wives').groupFraction)).toBe('1/4');
        expect(fFormat(getShare(res, 'mother').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(res, 'father').groupFraction)).toBe('7/12');
        expect(res.blockedHeirs.some((b) => b.id === 'fullBrothers' && b.blockedByAr === 'الأب')).toBe(true);
    });

    it('Case 16: Al-Muaddah — Paternal Grandfather, Full Sister(1), Paternal Brother(1)', () => {
        const res = calculateSaudiInheritance({
            estateValue: 100_000,
            deceasedGender: 'male',
            heirs: { paternalGrandfather: 1, fullSisters: 1, paternalBrothers: 1 },
        });
        assertSumInvariant(res);
        expect(res.caseType).toBe('grandfather_siblings');
        expect(res.originalBase).toBe(10);
        expect(res.adjustedBase).toBe(10);
        expect(fFormat(getShare(res, 'paternalGrandfather').groupFraction)).toBe('2/5');
        expect(fFormat(getShare(res, 'fullSisters').groupFraction)).toBe('1/2');
        expect(fFormat(getShare(res, 'paternalBrothers').groupFraction)).toBe('1/10');
        expect(res.specialCasesAr.some((s) => s.includes('المعادة'))).toBe(true);
    });

    it('Case 17: Estate Deductions, 1/3 Will Cap, Odd Halalas Largest-Remainder Invariant & Validation Guards', () => {
        const res = calculateSaudiInheritance({
            estateValue: 100_000,
            funeralExpenses: 2000,
            debts: 8000,
            willAmount: 40_000, // exceeds 1/3 of 90,000 = 30,000
            capWillAtThird: true,
            deceasedGender: 'male',
            heirs: { wives: 1, father: 1, mother: 1, daughters: 2 },
        });
        expect(res.valid).toBe(true);
        expect(res.maxLegalWill).toBe(30_000);
        expect(res.willExceedsThird).toBe(true);
        expect(res.appliedWill).toBe(30_000);
        expect(res.netEstate).toBe(60_000);
        expect(res.willWarningAr).toContain('الثلث');
        assertSumInvariant(res);

        // Odd halalas (99,999.99 SAR) across 3 equal sons + 1 daughter -> zero halala drift
        const oddCases: SaudiInheritanceInput[] = [
            { estateValue: 99_999.99, deceasedGender: 'male', heirs: { sons: 3 } },
            { estateValue: 99_999.99, deceasedGender: 'male', heirs: { wives: 1, father: 1, mother: 1, daughters: 2 } },
            { estateValue: 99_999.99, deceasedGender: 'female', heirs: { husband: 1, mother: 1, paternalGrandfather: 1, fullSisters: 1 } },
            { estateValue: 0, deceasedGender: 'male', heirs: { wives: 1, sons: 1, daughters: 1 } },
        ];
        for (const c of oddCases) {
            assertSumInvariant(calculateSaudiInheritance(c));
        }

        // Validation guards
        expect(
            calculateSaudiInheritance({ estateValue: 1000, deceasedGender: 'male', heirs: { husband: 1 } }).valid
        ).toBe(false);
        expect(
            calculateSaudiInheritance({ estateValue: 1000, deceasedGender: 'female', heirs: { wives: 1 } }).valid
        ).toBe(false);
        expect(
            calculateSaudiInheritance({ estateValue: 1000, deceasedGender: 'male', heirs: { wives: 5 } }).valid
        ).toBe(false);
        expect(
            calculateSaudiInheritance({ estateValue: 1000, deceasedGender: 'male', heirs: {} }).valid
        ).toBe(false);
        expect(fEq(frac(2, 4), frac(1, 2))).toBe(true);
    });

    it('Case 18: Akdariyyah Guard — Blocked Maternal Sibling reduces Mother to 1/6 (NOT Al-Akdariyyah)', () => {
        const resFull = calculateSaudiInheritance({
            estateValue: 180_000,
            deceasedGender: 'female',
            heirs: {
                husband: 1,
                mother: 1,
                paternalGrandfather: 1,
                fullSisters: 1,
                maternalBrothers: 1,
            },
        });
        assertSumInvariant(resFull);
        expect(resFull.caseType).toBe('grandfather_siblings');
        expect(fFormat(getShare(resFull, 'husband').groupFraction)).toBe('1/2');
        expect(fFormat(getShare(resFull, 'mother').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(resFull, 'paternalGrandfather').groupFraction)).toBe('2/9');
        expect(fFormat(getShare(resFull, 'fullSisters').groupFraction)).toBe('1/9');
        expect(getShare(resFull, 'husband').groupAmount).toBe(90_000);
        expect(getShare(resFull, 'mother').groupAmount).toBe(30_000);
        expect(getShare(resFull, 'paternalGrandfather').groupAmount).toBe(40_000);
        expect(getShare(resFull, 'fullSisters').groupAmount).toBe(20_000);
        expect(resFull.blockedHeirs.some((b) => b.id === 'maternalBrothers')).toBe(true);

        const resPat = calculateSaudiInheritance({
            estateValue: 180_000,
            deceasedGender: 'female',
            heirs: {
                husband: 1,
                mother: 1,
                paternalGrandfather: 1,
                paternalSisters: 1,
                maternalSisters: 1,
            },
        });
        assertSumInvariant(resPat);
        expect(resPat.caseType).toBe('grandfather_siblings');
        expect(fFormat(getShare(resPat, 'husband').groupFraction)).toBe('1/2');
        expect(fFormat(getShare(resPat, 'mother').groupFraction)).toBe('1/6');
        expect(fFormat(getShare(resPat, 'paternalGrandfather').groupFraction)).toBe('2/9');
        expect(fFormat(getShare(resPat, 'paternalSisters').groupFraction)).toBe('1/9');
        expect(resPat.blockedHeirs.some((b) => b.id === 'maternalSisters')).toBe(true);
    });

    it('Case 19: Exact BigInt Halala Reconciliation across 30M, 100M, and 500M SAR Awl Estates (0.00 SAR drift)', () => {
        const estateSizes = [30_000_000, 50_000_000, 100_000_000, 500_000_000];
        for (const estateValue of estateSizes) {
            const awl6to7 = calculateSaudiInheritance({
                estateValue,
                deceasedGender: 'female',
                heirs: { husband: 1, fullSisters: 2 },
            });
            expect(awl6to7.caseType).toBe('awl');
            expect(awl6to7.adjustedBase).toBe(7);
            assertSumInvariant(awl6to7);
            const sum6to7 = Math.round(awl6to7.shares.reduce((acc, s) => acc + s.groupAmount, 0) * 100) / 100;
            expect(sum6to7).toBe(estateValue);

            const awl24to27 = calculateSaudiInheritance({
                estateValue,
                deceasedGender: 'male',
                heirs: { wives: 1, father: 1, mother: 1, daughters: 2 },
            });
            expect(awl24to27.caseType).toBe('awl');
            expect(awl24to27.adjustedBase).toBe(27);
            assertSumInvariant(awl24to27);
            const sum24to27 = Math.round(awl24to27.shares.reduce((acc, s) => acc + s.groupAmount, 0) * 100) / 100;
            expect(sum24to27).toBe(estateValue);
        }
    });

    it('Case 20 (Tier 5): Rejects huge finite estate/deduction values (1e307, 1e308, MAX_VALUE) cleanly without throwing RangeError', () => {
        for (const huge of [1e16, 1e307, 1e308, Number.MAX_VALUE]) {
            expect(() =>
                calculateSaudiInheritance({
                    estateValue: huge,
                    deceasedGender: 'male',
                    heirs: { father: 1 },
                })
            ).not.toThrow();

            const res = calculateSaudiInheritance({
                estateValue: huge,
                deceasedGender: 'male',
                heirs: { father: 1, wives: 1 },
            });
            expect(res.valid).toBe(false);
            expect(res.errorAr).toBeTruthy();
            expect(res.netEstate).toBe(0);
        }

        const hugeDebt = calculateSaudiInheritance({
            estateValue: 100_000,
            debts: 1e307,
            deceasedGender: 'male',
            heirs: { father: 1 },
        });
        expect(hugeDebt.valid).toBe(false);

        const hugeFuneral = calculateSaudiInheritance({
            estateValue: 100_000,
            funeralExpenses: 1e307,
            deceasedGender: 'male',
            heirs: { father: 1 },
        });
        expect(hugeFuneral.valid).toBe(false);

        const hugeWill = calculateSaudiInheritance({
            estateValue: 100_000,
            willAmount: 1e307,
            deceasedGender: 'male',
            heirs: { father: 1 },
        });
        expect(hugeWill.valid).toBe(false);
    });
});
