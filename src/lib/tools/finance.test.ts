// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    calculateCAGR,
    calculateCompoundInterest,
    calculateComprehensiveZakat,
    calculateDiscount,
    calculateFirePlan,
    calculateGoldZakat,
    calculateLoan,
    calculateLoanAmortization,
    calculateMarkup,
    calculateProfitMargin,
    calculateRunway,
    calculateSalary,
    calculateSaudiMortgage,
    calculateSaudiNetSalary,
    calculateSaudiVat,
    calculateSavings,
    calculateStockZakat,
    calculateVAT,
} from './finance';

describe('Suite 1 — Saudi 15% VAT & Dynamic Nisab Zakat', () => {
    it('calculates Saudi 15% VAT add, extract, and quantity multiplication accurately', () => {
        const added = calculateSaudiVat({ amount: 1000, rate: 15, mode: 'add' });
        expect(added.net).toBe(1000);
        expect(added.vat).toBe(150);
        expect(added.gross).toBe(1150);

        const extracted = calculateSaudiVat({ amount: 1150, rate: 15, mode: 'extract' });
        expect(extracted.net).toBe(1000);
        expect(extracted.vat).toBe(150);
        expect(extracted.gross).toBe(1150);

        const qty = calculateSaudiVat({ amount: 100, rate: 15, mode: 'add', quantity: 3 });
        expect(qty.net).toBe(300);
        expect(qty.vat).toBe(45);
        expect(qty.gross).toBe(345);

        // Legacy calculateVAT parity
        const legacy = calculateVAT({ amount: 1150, rate: 15, mode: 'remove' });
        expect(legacy.raw.original).toBeCloseTo(1000, 2);
        expect(legacy.raw.tax).toBeCloseTo(150, 2);
    });

    it('calculates Comprehensive Zakat with real 85g gold / 595g silver Nisab and Hijri 2.5% vs Gregorian 2.577%', () => {
        // Nisab = 85 * 340 = 28,900 SAR
        const belowNisab = calculateComprehensiveZakat({
            cash: 20000,
            gold24g: 0,
            gold21g: 0,
            gold18g: 0,
            silverGrams: 0,
            inventory: 0,
            shares: 0,
            debts: 0,
            goldPrice24K: 340,
            silverPrice: 4,
            nisabStandard: 'gold',
            calendar: 'hijri',
        });
        expect(belowNisab.nisabValue).toBe(28900);
        expect(belowNisab.isEligible).toBe(false);
        expect(belowNisab.zakatDue).toBe(0);

        // Above Nisab with Cash + 21K gold + inventory - debts
        const hijri = calculateComprehensiveZakat({
            cash: 40000,
            gold24g: 0,
            gold21g: 24, // 21g pure 24K -> 21 * 340 = 7,140
            gold18g: 0,
            silverGrams: 0,
            inventory: 10000,
            shares: 0,
            debts: 7140, // netWealth = 50,000
            goldPrice24K: 340,
            silverPrice: 4,
            nisabStandard: 'gold',
            calendar: 'hijri',
        });
        expect(hijri.pureGold24g).toBe(21);
        expect(hijri.netWealth).toBe(50000);
        expect(hijri.isEligible).toBe(true);
        expect(hijri.zakatDue).toBe(1250);

        const greg = calculateComprehensiveZakat({
            cash: 50000,
            gold24g: 0,
            gold21g: 0,
            gold18g: 0,
            silverGrams: 0,
            inventory: 0,
            shares: 0,
            debts: 0,
            goldPrice24K: 340,
            silverPrice: 4,
            nisabStandard: 'gold',
            calendar: 'gregorian',
        });
        expect(greg.zakatDue).toBe(1288.5); // 50,000 * 0.02577

        // Silver standard: 595 * 4 = 2,380 SAR
        const silver = calculateComprehensiveZakat({
            cash: 5000,
            gold24g: 0,
            gold21g: 0,
            gold18g: 0,
            silverGrams: 0,
            inventory: 0,
            shares: 0,
            debts: 0,
            goldPrice24K: 340,
            silverPrice: 4,
            nisabStandard: 'silver',
            calendar: 'hijri',
        });
        expect(silver.nisabValue).toBe(2380);
        expect(silver.isEligible).toBe(true);
        expect(silver.zakatDue).toBe(125);

        // Regression: do not pre-round pureGold24g before multiplying by goldPrice24K, and preserve 2.577% ratePct
        const gold1g21k = calculateComprehensiveZakat({
            cash: 0,
            gold24g: 0,
            gold21g: 1, // 0.875g pure 24K * 400 = exact 350 SAR
            gold18g: 0,
            silverGrams: 0,
            inventory: 0,
            shares: 0,
            debts: 0,
            goldPrice24K: 400,
            silverPrice: 4,
            nisabStandard: 'gold',
            calendar: 'gregorian',
        });
        expect(gold1g21k.goldValue).toBe(350);
        expect(gold1g21k.goldValue).toBe(
            calculateGoldZakat({ grams: 1, karat: 21, pricePerGram24K: 400 }).totalValue
        );
        expect(gold1g21k.zakatRatePct).toBe(2.577);
    });

    it('applies exact Karat purity Nisab thresholds in calculateGoldZakat (24K=85g, 21K=97.14g, 18K=113.33g)', () => {
        expect(calculateGoldZakat({ grams: 84, karat: 24, pricePerGram24K: 340 }).isEligible).toBe(false);
        expect(calculateGoldZakat({ grams: 85, karat: 24, pricePerGram24K: 340 }).isEligible).toBe(true);

        expect(calculateGoldZakat({ grams: 97, karat: 21, pricePerGram24K: 340 }).isEligible).toBe(false);
        expect(calculateGoldZakat({ grams: 97.15, karat: 21, pricePerGram24K: 340 }).isEligible).toBe(true);

        expect(calculateGoldZakat({ grams: 113, karat: 18, pricePerGram24K: 340 }).isEligible).toBe(false);
        expect(calculateGoldZakat({ grams: 113.34, karat: 18, pricePerGram24K: 340 }).isEligible).toBe(true);
    });

    it('calculates Stock Market Zakat for speculation vs long-term investment', () => {
        const spec = calculateStockZakat({
            portfolioValue: 100000,
            investmentType: 'speculation',
            calendar: 'hijri',
        });
        expect(spec.zakatBase).toBe(100000);
        expect(spec.zakatDue).toBe(2500);

        const inv = calculateStockZakat({
            portfolioValue: 100000,
            investmentType: 'investment',
            calendar: 'gregorian',
            zakatablePercentage: 20,
        });
        expect(inv.zakatBase).toBe(20000);
        expect(inv.zakatDue).toBe(515.4);
    });
});

describe('Kept M2 Finance & Business Engines', () => {
    it('handles Compound Interest rate === 0 without NaN and builds monotonic yearly schedule', () => {
        const zeroRate = calculateCompoundInterest({
            principal: 10000,
            monthlyContribution: 500,
            annualRate: 0,
            years: 5,
        });
        expect(Number.isNaN(zeroRate.futureValue)).toBe(false);
        expect(zeroRate.futureValue).toBe(40000);
        expect(zeroRate.totalInterest).toBe(0);
        expect(zeroRate.yearlyBreakdown).toHaveLength(5);

        const compounded = calculateCompoundInterest({
            principal: 10000,
            monthlyContribution: 1000,
            annualRate: 7,
            years: 10,
        });
        expect(compounded.yearlyBreakdown).toHaveLength(10);
        expect(compounded.yearlyBreakdown[9].balance).toBe(compounded.futureValue);
        expect(compounded.futureValue).toBeGreaterThan(compounded.totalDeposited);
        for (let i = 1; i < compounded.yearlyBreakdown.length; i++) {
            expect(compounded.yearlyBreakdown[i].balance).toBeGreaterThan(
                compounded.yearlyBreakdown[i - 1].balance
            );
        }

        // Regression: non-finite compoundingPerYear (Infinity) must fall back cleanly to 12 with zero NaN
        const infComp = calculateCompoundInterest({
            principal: 10000,
            monthlyContribution: 100,
            annualRate: 7,
            years: 2,
            compoundingPerYear: Infinity,
        });
        expect(Number.isFinite(infComp.futureValue)).toBe(true);
        expect(Number.isFinite(infComp.totalInterest)).toBe(true);
        expect(infComp.yearlyBreakdown).toHaveLength(2);
        for (const row of infComp.yearlyBreakdown) {
            expect(Number.isFinite(row.balance)).toBe(true);
            expect(Number.isFinite(row.totalInterest)).toBe(true);
        }
    });

    it('wires monthlySavings & currentPortfolio actively in FIRE planner', () => {
        const lowSavings = calculateFirePlan({
            monthlyExpenses: 5000,
            monthlySavings: 2000,
            currentPortfolio: 50000,
            annualReturnRate: 7,
            safeWithdrawalRate: 4,
        });
        const highSavings = calculateFirePlan({
            monthlyExpenses: 5000,
            monthlySavings: 5000,
            currentPortfolio: 50000,
            annualReturnRate: 7,
            safeWithdrawalRate: 4,
        });
        expect(lowSavings.fireNumber).toBe(1500000);
        expect(lowSavings.reachable).toBe(true);
        expect(highSavings.yearsToFire!).toBeLessThan(lowSavings.yearsToFire!);

        const zeroRate = calculateFirePlan({
            monthlyExpenses: 2000,
            monthlySavings: 5000,
            currentPortfolio: 0,
            annualReturnRate: 0,
            safeWithdrawalRate: 4,
        });
        expect(zeroRate.fireNumber).toBe(600000);
        expect(zeroRate.monthsToFire).toBe(120);

        const achieved = calculateFirePlan({
            monthlyExpenses: 3000,
            monthlySavings: 0,
            currentPortfolio: 1000000,
        });
        expect(achieved.achieved).toBe(true);
        expect(achieved.yearsToFire).toBe(0);

        const unreachable = calculateFirePlan({
            monthlyExpenses: 5000,
            monthlySavings: 0,
            currentPortfolio: 0,
            annualReturnRate: 0,
        });
        expect(unreachable.reachable).toBe(false);
        expect(unreachable.yearsToFire).toBeNull();
    });

    it('computes Loan EMI, amortization schedule to 0 balance, and guards years === 0', () => {
        const loan = calculateLoanAmortization({ amount: 100000, annualRate: 5, years: 5 });
        expect(loan.valid).toBe(true);
        expect(loan.monthlyPayment).toBeCloseTo(1887.12, 1);
        expect(loan.schedule).toHaveLength(5);
        expect(loan.schedule[4].remainingBalance).toBe(0);
        const totalPrincipal = loan.schedule.reduce((s, r) => s + r.principalPaid, 0);
        expect(totalPrincipal).toBeCloseTo(100000, 0);

        const zeroInterest = calculateLoanAmortization({ amount: 60000, annualRate: 0, years: 5 });
        expect(zeroInterest.monthlyPayment).toBe(1000);

        const invalid = calculateLoanAmortization({ amount: 100000, annualRate: 5, years: 0 });
        expect(invalid.valid).toBe(false);
        expect(() => calculateLoan({ amount: 100000, rate: 5, term: 0 })).toThrow();
    });

    it('enforces Saudi GOSI 45,000 SAR cap, 9% Annuities + 0.75% SANED, and 0% Expat deduction', () => {
        const belowCap = calculateSaudiNetSalary({
            basicSalary: 8000,
            housingAllowance: 2000,
            otherAllowances: 1000,
            nationality: 'saudi',
        });
        expect(belowCap.gosiWageBase).toBe(10000);
        expect(belowCap.annuities).toBe(900);
        expect(belowCap.saned).toBe(75);
        expect(belowCap.totalGosi).toBe(975);
        expect(belowCap.grossSalary).toBe(11000);
        expect(belowCap.netSalary).toBe(10025);
        expect(belowCap.isCapped).toBe(false);

        const aboveCap = calculateSaudiNetSalary({
            basicSalary: 40000,
            housingAllowance: 10000,
            otherAllowances: 2000,
            nationality: 'saudi',
        });
        expect(aboveCap.isCapped).toBe(true);
        expect(aboveCap.gosiWageBase).toBe(45000);
        expect(aboveCap.annuities).toBe(4050);
        expect(aboveCap.saned).toBe(337.5);
        expect(aboveCap.totalGosi).toBe(4387.5);
        expect(aboveCap.netSalary).toBe(47612.5);

        const expat = calculateSaudiNetSalary({
            basicSalary: 15000,
            housingAllowance: 3000,
            nationality: 'expat',
        });
        expect(expat.totalGosi).toBe(0);
        expect(expat.netSalary).toBe(18000);

        // Legacy export still works
        expect(calculateSalary({ gross: 10000 }).raw.gosi).toBe(975);
    });

    it('calculates Runway with MRR net-burn and handles profitable status without Invalid Date', () => {
        const burning = calculateRunway({
            cash: 500000,
            monthlyExpenses: 40000,
            monthlyRevenue: 15000,
            now: new Date(2026, 0, 15, 12, 0, 0),
        });
        expect(burning.netBurn).toBe(25000);
        expect(burning.months).toBe(20);
        expect(burning.isProfitable).toBe(false);
        expect(burning.runoutDateIso).toBe('2027-09');

        const profitable = calculateRunway({
            cash: 100000,
            monthlyExpenses: 20000,
            monthlyRevenue: 25000,
        });
        expect(profitable.isProfitable).toBe(true);
        expect(profitable.months).toBe(Infinity);
        expect(profitable.runoutDateIso).toBeNull();
    });

    it('calculates Savings, Discount, Profit Margin, Markup, and guarded CAGR accurately', () => {
        expect(calculateSavings({ goal: 60000, current: 10000, monthly: 2000 }).raw.months).toBe(25);
        expect(calculateSavings({ goal: 10000, current: 15000, monthly: 1000 }).raw.months).toBe(0);
        expect(() => calculateSavings({ goal: 10000, current: 0, monthly: 0 })).toThrow();

        expect(calculateDiscount({ price: 200, off: 25 }).raw.final).toBe(150);

        const markup = calculateMarkup(100, 25);
        expect(markup.sellingPrice).toBe(125);
        expect(markup.impliedMarginPct).toBe(20);

        const margin = calculateProfitMargin(125, 100);
        expect(margin.marginPct).toBe(20);
        expect(margin.impliedMarkupPct).toBe(25);

        const cagr = calculateCAGR(1000, 2000, 5);
        expect(cagr.valid).toBe(true);
        expect(cagr.cagrPct).toBeCloseTo(14.87, 1);

        expect(calculateCAGR(0, 2000, 5).valid).toBe(false);
        expect(calculateCAGR(1000, -50, 5).valid).toBe(false);
        expect(calculateCAGR(1000, 2000, 0).valid).toBe(false);
    });

    it('Tier 5: prevents NaN/Infinity overflow in loans, compound interest, and CAGR under extreme inputs', () => {
        // Overflow-safe loan formula (rate=3000%, 50 years -> finite, zero NaN)
        const loan = calculateLoan({ amount: 100000, rate: 3000, term: 50 });
        expect(Number.isFinite(loan.raw.monthly)).toBe(true);
        expect(Number.isFinite(loan.raw.totalPay)).toBe(true);
        expect(Number.isFinite(loan.raw.totalInt)).toBe(true);
        expect(loan.monthly).not.toContain('NaN');

        const amort = calculateLoanAmortization({ amount: 100000, annualRate: 3000, years: 50 });
        expect(amort.valid).toBe(true);
        expect(Number.isFinite(amort.monthlyPayment)).toBe(true);
        expect(Number.isFinite(amort.totalPayment)).toBe(true);
        expect(Number.isFinite(amort.totalInterest)).toBe(true);
        for (const row of amort.schedule) {
            expect(Number.isFinite(row.totalPayment)).toBe(true);
            expect(Number.isFinite(row.remainingBalance)).toBe(true);
        }

        // Compound interest overflow guard (rate=1000%, 100 years)
        const comp = calculateCompoundInterest({
            principal: 10000,
            monthlyContribution: 1000,
            annualRate: 1000,
            years: 100,
        });
        expect(comp.overflow).toBe(true);
        expect(comp.error).toBeTruthy();
        expect(Number.isFinite(comp.futureValue)).toBe(true);
        expect(Number.isFinite(comp.totalInterest)).toBe(true);

        // CAGR overflow guard (years=0.0001)
        const cagrOverflow = calculateCAGR(100000, 250000, 0.0001);
        expect(cagrOverflow.valid).toBe(false);
        expect(cagrOverflow.error).toBeTruthy();
        expect(Number.isFinite(cagrOverflow.cagrPct)).toBe(true);
    });
});

describe('Suite 3 — M2 Saudi 2026-2027 Progressive GOSI, Mortgage & FIRE Trajectory', () => {
    it('computes Legacy vs Progressive GOSI (2025-2028+) with 45k cap and employer costs', () => {
        const legacy = calculateSaudiNetSalary({ basicSalary: 8000, housingAllowance: 2000, otherAllowances: 1000 });
        expect(legacy.gosiSystem).toBe('legacy');
        expect(legacy.gosiYear).toBeNull();
        expect(legacy.annuities).toBe(900);
        expect(legacy.saned).toBe(75);
        expect(legacy.totalGosi).toBe(975);
        expect(legacy.totalEmployeeRatePct).toBe(9.75);
        expect(legacy.employerHazards).toBe(200);
        expect(legacy.totalEmployerGosi).toBe(1175);
        expect(legacy.totalCompanyCost).toBe(12175);
        expect(legacy.tafqeetNetAr).toContain('فقط لا غير');

        const cases: Array<{ year: 2025 | 2026 | 2027 | 2028; annuities: number; totalGosi: number; pct: number; empGosi: number }> = [
            { year: 2025, annuities: 950, totalGosi: 1025, pct: 10.25, empGosi: 1225 },
            { year: 2026, annuities: 1000, totalGosi: 1075, pct: 10.75, empGosi: 1275 },
            { year: 2027, annuities: 1050, totalGosi: 1125, pct: 11.25, empGosi: 1325 },
            { year: 2028, annuities: 1100, totalGosi: 1175, pct: 11.75, empGosi: 1375 },
        ];

        for (const c of cases) {
            const res = calculateSaudiNetSalary({
                basicSalary: 8000,
                housingAllowance: 2000,
                gosiSystem: 'progressive',
                gosiYear: c.year,
            });
            expect(res.gosiSystem).toBe('progressive');
            expect(res.gosiYear).toBe(c.year);
            expect(res.annuities).toBe(c.annuities);
            expect(res.saned).toBe(75);
            expect(res.totalGosi).toBe(c.totalGosi);
            expect(res.totalEmployeeRatePct).toBe(c.pct);
            expect(res.totalEmployerGosi).toBe(c.empGosi);
        }

        // 45,000 SAR cap on progressive 2027
        const capped = calculateSaudiNetSalary({
            basicSalary: 40000,
            housingAllowance: 10000,
            gosiSystem: 'progressive',
            gosiYear: 2027,
        });
        expect(capped.isCapped).toBe(true);
        expect(capped.gosiWageBase).toBe(45000);
        expect(capped.annuities).toBe(4725);
        expect(capped.saned).toBe(337.5);
        expect(capped.totalGosi).toBe(5062.5);
        expect(capped.employerHazards).toBe(900);
        expect(capped.totalEmployerGosi).toBe(5962.5);

        // Expat: 0% employee, 2% employer occupational hazards capped at 45k
        const expat = calculateSaudiNetSalary({
            basicSalary: 50000,
            housingAllowance: 10000,
            nationality: 'expat',
            gosiSystem: 'progressive',
            gosiYear: 2027,
        });
        expect(expat.totalGosi).toBe(0);
        expect(expat.totalEmployeeRatePct).toBe(0);
        expect(expat.employerAnnuities).toBe(0);
        expect(expat.employerSaned).toBe(0);
        expect(expat.employerHazards).toBe(900);
        expect(expat.totalEmployerGosi).toBe(900);
        expect(expat.totalCompanyCost).toBe(60900);
    });

    it('computes Saudi Mortgage Affordability accurately including zero-rate and invalid guards', () => {
        const res = calculateSaudiMortgage({
            monthlySalary: 15000,
            monthlyObligations: 1500,
            years: 25,
            annualProfitRate: 4.5,
            dbrLimitPct: 65,
            downPaymentPct: 10,
        });
        expect(res.valid).toBe(true);
        expect(res.maxMonthlyPmt).toBe(8250);
        expect(res.remainingSalary).toBe(5250);
        expect(res.maxLoan).toBeGreaterThan(1_400_000);
        expect(res.maxPropertyPrice).toBeCloseTo(res.maxLoan / 0.9, 1);
        expect(res.downPaymentAmount).toBeCloseTo(res.maxPropertyPrice - res.maxLoan, 1);
        expect(res.tafqeetLoanAr).toContain('فقط لا غير');

        const zeroRate = calculateSaudiMortgage({
            monthlySalary: 10000,
            monthlyObligations: 0,
            years: 10,
            annualProfitRate: 0,
            dbrLimitPct: 50,
            downPaymentPct: 20,
        });
        expect(zeroRate.valid).toBe(true);
        expect(zeroRate.maxMonthlyPmt).toBe(5000);
        expect(zeroRate.maxLoan).toBe(600000);
        expect(zeroRate.totalProfit).toBe(0);
        expect(zeroRate.maxPropertyPrice).toBe(750000);

        const invalid = calculateSaudiMortgage({
            monthlySalary: 0,
            years: 20,
            annualProfitRate: 4,
        });
        expect(invalid.valid).toBe(false);
        expect(invalid.maxLoan).toBe(0);
    });

    it('populates yearlyTrajectory cleanly in calculateFirePlan', () => {
        const plan = calculateFirePlan({
            monthlyExpenses: 6000,
            monthlySavings: 4000,
            currentPortfolio: 50000,
            annualReturnRate: 7,
            safeWithdrawalRate: 4,
            currentYear: 2027,
        });
        expect(plan.valid).toBe(true);
        expect(plan.reachable).toBe(true);
        expect(plan.yearlyTrajectory.length).toBeGreaterThan(2);
        expect(plan.yearlyTrajectory[0]).toEqual({
            year: 0,
            calendarYear: 2027,
            balance: 50000,
            target: plan.fireNumber,
        });
        const last = plan.yearlyTrajectory[plan.yearlyTrajectory.length - 1];
        expect(last.balance).toBeGreaterThanOrEqual(plan.fireNumber);
        expect(last.calendarYear).toBe(plan.projectedYear);

        // Regression (BUG-4): extreme annualReturnRate must never emit Infinity or NaN in yearlyTrajectory
        const extreme = calculateFirePlan({
            monthlyExpenses: 10000,
            monthlySavings: 1000,
            currentPortfolio: 1000,
            annualReturnRate: 1e308,
            currentYear: 2027,
        });
        expect(extreme.valid).toBe(true);
        expect(extreme.reachable).toBe(true);
        expect(extreme.yearlyTrajectory.length).toBeGreaterThan(0);
        for (const pt of extreme.yearlyTrajectory) {
            expect(Number.isFinite(pt.balance)).toBe(true);
            expect(Number.isFinite(pt.target)).toBe(true);
            expect(Number.isFinite(pt.year)).toBe(true);
        }
    });

    it('Tier 5: rejects 1e307 and tiny SWR overflow cleanly without leaking Infinity across FIRE, Net Salary, VAT, and Zakat', () => {
        const fireHuge = calculateFirePlan({
            monthlyExpenses: 1e307,
            monthlySavings: 1000,
            currentPortfolio: 0,
            annualReturnRate: 7,
            safeWithdrawalRate: 4,
        });
        expect(fireHuge.valid).toBe(false);
        expect(Number.isFinite(fireHuge.fireNumber)).toBe(true);

        const fireTinySwr = calculateFirePlan({
            monthlyExpenses: 5000,
            monthlySavings: 1000,
            currentPortfolio: 0,
            annualReturnRate: 7,
            safeWithdrawalRate: 1e-305,
        });
        expect(fireTinySwr.valid).toBe(false);
        expect(Number.isFinite(fireTinySwr.fireNumber)).toBe(true);

        const salHuge = calculateSaudiNetSalary({
            basicSalary: 1e307,
            housingAllowance: 1000,
            nationality: 'saudi',
            gosiSystem: 'progressive',
            gosiYear: 2027,
        });
        expect(salHuge.valid).toBe(false);
        expect(Number.isFinite(salHuge.netSalary)).toBe(true);
        expect(Number.isFinite(salHuge.grossSalary)).toBe(true);

        const vatHuge = calculateSaudiVat({
            amount: 1e307,
            rate: 15,
            mode: 'add',
            quantity: 1,
        });
        expect(vatHuge.valid).toBe(false);
        expect(Number.isFinite(vatHuge.gross)).toBe(true);

        const zakatHuge = calculateComprehensiveZakat({
            cash: 1e307,
            gold24g: 0,
            gold21g: 0,
            gold18g: 0,
            silverGrams: 0,
            inventory: 0,
            shares: 0,
            debts: 0,
            goldPrice24K: 340,
            silverPrice: 4,
            nisabStandard: 'gold',
            calendar: 'hijri',
        });
        expect(zakatHuge.valid).toBe(false);
        expect(Number.isFinite(zakatHuge.zakatDue)).toBe(true);
        expect(Number.isFinite(zakatHuge.netWealth)).toBe(true);

        // Saudi Mortgage overflow (1e305, 1e306, 1e307 — post-round2 & MAX_FINANCE_AMOUNT guards)
        for (const salary of [1e305, 1e306, 1e307]) {
            const mort = calculateSaudiMortgage({
                monthlySalary: salary,
                monthlyObligations: 0,
                years: 25,
                annualProfitRate: 4.5,
                dbrLimitPct: 65,
                downPaymentPct: 10,
            });
            expect(mort.valid).toBe(false);
            expect(mort.error).toBeTruthy();
            expect(Number.isFinite(mort.maxLoan)).toBe(true);
            expect(Number.isFinite(mort.maxPropertyPrice)).toBe(true);
            expect(Number.isFinite(mort.totalRepayment)).toBe(true);
            expect(Number.isFinite(mort.totalProfit)).toBe(true);
        }

        // Gold Zakat overflow (1e307)
        const goldHuge = calculateGoldZakat({
            grams: 1e307,
            karat: 21,
            pricePerGram24K: 340,
            calendar: 'hijri',
        });
        expect(goldHuge.valid).toBe(false);
        expect(goldHuge.error).toBeTruthy();
        expect(Number.isFinite(goldHuge.pure24kGrams)).toBe(true);
        expect(Number.isFinite(goldHuge.totalValue)).toBe(true);
        expect(Number.isFinite(goldHuge.zakatAmount)).toBe(true);

        // Stock Zakat overflow (1e307)
        const stockHuge = calculateStockZakat({
            portfolioValue: 1e307,
            investmentType: 'speculation',
            calendar: 'hijri',
        });
        expect(stockHuge.valid).toBe(false);
        expect(stockHuge.error).toBeTruthy();
        expect(Number.isFinite(stockHuge.zakatBase)).toBe(true);
        expect(Number.isFinite(stockHuge.zakatDue)).toBe(true);

        // Compound Interest early return (years === 0, principal = 1e307)
        const compZeroHuge = calculateCompoundInterest({
            principal: 1e307,
            monthlyContribution: 0,
            annualRate: 5,
            years: 0,
        });
        expect(compZeroHuge.valid).toBe(false);
        expect(compZeroHuge.overflow).toBe(true);
        expect(compZeroHuge.error).toBeTruthy();
        expect(Number.isFinite(compZeroHuge.futureValue)).toBe(true);
        expect(Number.isFinite(compZeroHuge.totalDeposited)).toBe(true);

        // Profit Margin & Markup overflow (1e307)
        const marginHuge = calculateProfitMargin(1e307, 100);
        expect(marginHuge.valid).toBe(false);
        expect(marginHuge.error).toBeTruthy();
        expect(Number.isFinite(marginHuge.profit)).toBe(true);
        expect(Number.isFinite(marginHuge.marginPct)).toBe(true);

        const markupHuge = calculateMarkup(1e307, 25);
        expect(markupHuge.valid).toBe(false);
        expect(markupHuge.error).toBeTruthy();
        expect(Number.isFinite(markupHuge.sellingPrice)).toBe(true);
        expect(Number.isFinite(markupHuge.unitProfit)).toBe(true);
    });
});

