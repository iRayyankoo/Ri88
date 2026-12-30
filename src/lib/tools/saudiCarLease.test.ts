// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
    calculateSamaMaxAdminFee,
    calculateSaudiCarLease,
    computeLeasePresentValue,
    solveEffectiveMonthlyApr,
    type SaudiCarLeaseInput,
} from './saudiCarLease';

function round2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

describe('saudiCarLease pure engine', () => {
    it('computes SAMA admin fee cap as min(5000, 1% * financedAmount)', () => {
        expect(calculateSamaMaxAdminFee(108_000)).toBe(1080);
        expect(calculateSamaMaxAdminFee(500_000)).toBe(5000);
        expect(calculateSamaMaxAdminFee(900_000)).toBe(5000);
        expect(calculateSamaMaxAdminFee(0)).toBe(0);
        expect(calculateSamaMaxAdminFee(-100)).toBe(0);
    });

    it('satisfies exact financial identities, PV convergence, and exact halala schedule sums in flat mode', () => {
        const input: SaudiCarLeaseInput = {
            carPrice: 120_000,
            downPaymentValue: 10,
            downPaymentMode: 'percent',
            balloonValue: 25,
            balloonMode: 'percent',
            years: 5,
            annualProfitRate: 4.5,
            rateType: 'flat',
            annualInsuranceRate: 3.5,
            adminFees: 1080,
        };
        const res = calculateSaudiCarLease(input);
        expect(res.valid).toBe(true);
        expect(res.downPayment).toBe(12_000);
        expect(res.balloonPayment).toBe(30_000);
        expect(res.financedAmount).toBe(108_000);
        expect(res.principalAmortized).toBe(78_000);
        expect(res.months).toBe(60);
        expect(res.totalProfit).toBe(24_300); // 108000 * 4.5% * 5
        expect(res.totalInsurance).toBe(21_000); // 120000 * 3.5% * 5
        expect(res.totalInstallments).toBe(123_300);
        expect(res.monthlyInstallment).toBe(2055);
        expect(res.totalPaid).toBe(166_380);
        expect(res.totalExtraCost).toBe(round2(res.totalProfit + res.totalInsurance + res.adminFees));
        expect(res.adminFeesExceedsSamaCap).toBe(false);
        expect(res.effectiveAprPct).toBeGreaterThan(10);
        expect(res.effectiveEarPct).toBeGreaterThan(res.effectiveAprPct);
        expect(res.tafqeetMonthlyAr).toContain('فقط لا غير');

        // Exact PV convergence invariant
        const pv = computeLeasePresentValue(
            res.monthlyInstallmentRaw,
            res.balloonPayment,
            res.months,
            res.effectiveMonthlyRate
        );
        expect(Math.abs(pv - (res.financedAmount - res.adminFees))).toBeLessThan(0.01);

        // Exact schedule sum invariants (0.00 SAR drift)
        expect(res.schedule).toHaveLength(5);
        expect(round2(res.schedule.reduce((a, r) => a + r.principalPaid, 0))).toBe(res.principalAmortized);
        expect(round2(res.schedule.reduce((a, r) => a + r.profitPaid, 0))).toBe(res.totalProfit);
        expect(round2(res.schedule.reduce((a, r) => a + r.insurancePaid, 0))).toBe(res.totalInsurance);
        expect(round2(res.schedule.reduce((a, r) => a + r.totalYearlyPaid, 0))).toBe(res.totalInstallments);
        expect(res.schedule[res.schedule.length - 1].remainingBalance).toBe(res.balloonPayment);
    });

    it('satisfies exact PV convergence, reducing-balance balloon behavior, and halala schedule sums in reducing mode', () => {
        const base: SaudiCarLeaseInput = {
            carPrice: 150_000,
            downPaymentValue: 20_000,
            downPaymentMode: 'amount',
            balloonValue: 15_000,
            balloonMode: 'amount',
            years: 4.5, // fractional years (54 months)
            annualProfitRate: 6,
            rateType: 'reducing',
            annualInsuranceRate: 2.8,
            adminFees: 2000, // exceeds SAMA cap (1300)
        };
        const res = calculateSaudiCarLease(base);
        expect(res.valid).toBe(true);
        expect(res.months).toBe(54);
        expect(res.adminFeesExceedsSamaCap).toBe(true);
        expect(res.samaMaxAdminFee).toBe(1300);

        const pv = computeLeasePresentValue(
            res.monthlyInstallmentRaw,
            res.balloonPayment,
            res.months,
            res.effectiveMonthlyRate
        );
        expect(Math.abs(pv - (res.financedAmount - res.adminFees))).toBeLessThan(0.01);

        expect(res.schedule).toHaveLength(5);
        expect(res.schedule[4].monthsInYear).toBe(6);
        expect(round2(res.schedule.reduce((a, r) => a + r.principalPaid, 0))).toBe(res.principalAmortized);
        expect(round2(res.schedule.reduce((a, r) => a + r.profitPaid, 0))).toBe(res.totalProfit);
        expect(round2(res.schedule.reduce((a, r) => a + r.insurancePaid, 0))).toBe(res.totalInsurance);
        expect(round2(res.schedule.reduce((a, r) => a + r.totalYearlyPaid, 0))).toBe(res.totalInstallments);
        expect(res.schedule[res.schedule.length - 1].remainingBalance).toBe(res.balloonPayment);

        // Higher balloon strictly lowers monthly installment and raises totalProfit in reducing mode
        const higherBalloon = calculateSaudiCarLease({ ...base, balloonValue: 45_000 });
        expect(higherBalloon.monthlyInstallment).toBeLessThan(res.monthlyInstallment);
        expect(higherBalloon.totalProfit).toBeGreaterThan(res.totalProfit);
    });

    it('handles zero-cost (0% profit, 0% insurance, 0 admin) and admin-only APR accurately', () => {
        const zeroCost = calculateSaudiCarLease({
            carPrice: 100_000,
            downPaymentValue: 10,
            downPaymentMode: 'percent',
            balloonValue: 20,
            balloonMode: 'percent',
            years: 5,
            annualProfitRate: 0,
            annualInsuranceRate: 0,
            adminFees: 0,
        });
        expect(zeroCost.valid).toBe(true);
        expect(zeroCost.totalExtraCost).toBe(0);
        expect(zeroCost.effectiveAprPct).toBe(0);
        expect(solveEffectiveMonthlyApr(1000, 0, 12, 12000)).toBe(0);

        const adminOnly = calculateSaudiCarLease({
            carPrice: 100_000,
            downPaymentValue: 10,
            downPaymentMode: 'percent',
            balloonValue: 20,
            balloonMode: 'percent',
            years: 5,
            annualProfitRate: 0,
            annualInsuranceRate: 0,
            adminFees: 900,
        });
        expect(adminOnly.valid).toBe(true);
        expect(adminOnly.totalExtraCost).toBe(900);
        expect(adminOnly.effectiveAprPct).toBeGreaterThan(0);
    });

    it('rejects invalid, negative, NaN, and sum>=carPrice edge inputs cleanly', () => {
        const base: SaudiCarLeaseInput = {
            carPrice: 100_000,
            downPaymentValue: 10,
            downPaymentMode: 'percent',
            balloonValue: 20,
            balloonMode: 'percent',
            years: 5,
            annualProfitRate: 4,
            annualInsuranceRate: 3,
            adminFees: 500,
        };
        expect(calculateSaudiCarLease({ ...base, carPrice: 0 }).valid).toBe(false);
        expect(calculateSaudiCarLease({ ...base, carPrice: Number.NaN }).valid).toBe(false);
        expect(calculateSaudiCarLease({ ...base, years: 0.25 }).valid).toBe(false);
        expect(calculateSaudiCarLease({ ...base, downPaymentValue: 60, balloonValue: 40 }).valid).toBe(false);
        expect(calculateSaudiCarLease({ ...base, adminFees: 90_000 }).valid).toBe(false);
        expect(calculateSaudiCarLease({ ...base, annualProfitRate: -1 }).valid).toBe(false);
    });
});
