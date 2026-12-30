import { tafqeet } from './saudi';

const MAX_FINANCE_AMOUNT = 1e15;

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

function safeNonNeg(n: number): number {
    return Number.isFinite(n) && n > 0 ? n : 0;
}

// ------------------------------------------------------------------
// Backwards-Compatible Core Finance Helpers
// ------------------------------------------------------------------

/**
 * Calculate loan details including monthly payment, total interest, and total payment.
 */
export function calculateLoan({ amount, rate, term }: { amount: number; rate: number; term: number }) {
    if (!Number.isFinite(amount) || !Number.isFinite(term) || !Number.isFinite(rate) || amount <= 0 || term <= 0 || rate < 0) {
        throw new Error('مبلغ القرض والمدة يجب أن يكونا أكبر من صفر ونسبة الفائدة غير سالبة');
    }

    const r = rate / 100 / 12;
    const n = term * 12;

    let monthly = 0;
    if (rate === 0) {
        monthly = amount / n;
    } else {
        const denom = 1 - Math.pow(1 + r, -n);
        monthly = denom === 0 ? amount / n : (amount * r) / denom;
    }

    const totalPay = monthly * n;
    const totalInt = totalPay - amount;

    if (!Number.isFinite(monthly) || !Number.isFinite(totalPay) || !Number.isFinite(totalInt)) {
        throw new Error('تعذر حساب القرض — القيم المدخلة تتجاوز النطاق الرياضي المدعوم');
    }

    return {
        monthly: monthly.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        interest: totalInt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        total: totalPay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        raw: { monthly, totalInt, totalPay },
    };
}

/**
 * Calculate VAT details (Add or Remove tax).
 */
export function calculateVAT({ amount, rate = 15, mode }: { amount: number; rate: number; mode: 'add' | 'remove' }) {
    const safeAmount = safeNonNeg(amount);
    const safeRate = safeNonNeg(rate);
    const r = safeRate / 100;

    let original: number;
    let tax: number;
    let final: number;
    let label: string;

    if (mode === 'add') {
        original = safeAmount;
        tax = safeAmount * r;
        final = safeAmount + tax;
        label = 'المبلغ شامل الضريبة';
    } else {
        final = safeAmount;
        original = safeAmount / (1 + r);
        tax = final - original;
        label = 'المبلغ قبل الضريبة';
    }

    return {
        original: original.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        tax: tax.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        final: final.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        label,
        raw: { original, tax, final },
    };
}

/**
 * Legacy Net Salary helper after 9.75% GOSI deduction.
 */
export function calculateSalary({ gross, basic = 0, housing = 0 }: { gross?: number; basic?: number; housing?: number }) {
    let total = gross;
    if (!total && (basic || housing)) {
        total = basic + housing;
    }
    if (!total || !Number.isFinite(total) || total <= 0) {
        throw new Error('Either gross salary or basic + housing must be provided.');
    }

    const gosi = total * 0.0975;
    const net = total - gosi;

    return {
        gosi: gosi.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        net: net.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        raw: { gosi, net, total },
    };
}

/**
 * Legacy Zakat helper (2.5% on total assets).
 */
export function calculateZakat({ assets }: { assets: number }) {
    if (!assets || !Number.isFinite(assets) || assets <= 0) {
        throw new Error('Assets amount is required.');
    }

    const zakat = assets * 0.025;

    return {
        zakat: zakat.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        raw: { zakat },
    };
}

/**
 * Calculate savings goal projection (Time to Goal).
 */
export function calculateSavings({ goal, current, monthly }: { goal: number; current: number; monthly: number }) {
    if (!Number.isFinite(goal) || !Number.isFinite(monthly) || goal <= 0 || monthly <= 0) {
        throw new Error('يرجى إدخال الهدف المالي ومبلغ الادخار الشهري بقيم أكبر من صفر');
    }

    const safeCurrent = safeNonNeg(current);
    const remaining = goal - safeCurrent;

    if (remaining <= 0) {
        return {
            time: 'مبروك! حققت الهدف',
            total: '0',
            remaining: '0 ريال',
            raw: { months: 0, total: 0, remaining: 0 },
        };
    }

    const months = Math.ceil(remaining / monthly);
    const total = months * monthly;

    return {
        time: `${months} شهر`,
        total: total.toLocaleString() + ' ريال',
        remaining: remaining.toLocaleString() + ' ريال',
        raw: { months, total, remaining },
    };
}

/**
 * Calculate discounted price.
 */
export function calculateDiscount({ price, off }: { price: number; off: number }) {
    if (!Number.isFinite(price) || !Number.isFinite(off) || price <= 0 || off < 0) {
        throw new Error('السعر يجب أن يكون أكبر من صفر ونسبة الخصم غير سالبة');
    }

    const clampedOff = Math.min(100, Math.max(0, off));
    const save = price * (clampedOff / 100);
    const final = price - save;

    return {
        final: final.toFixed(2),
        save: save.toFixed(2),
        raw: { final, save },
    };
}

/**
 * Calculate bill split with optional tip.
 */
export function calculateBillSplit({ total, people, tip }: { total: number; people: number; tip: number }) {
    const count = Math.max(1, Math.floor(people || 1));
    const safeTotal = safeNonNeg(total);
    const safeTip = safeNonNeg(tip);
    const tipAmount = safeTotal * (safeTip / 100);
    const totalPay = safeTotal + tipAmount;
    const perPerson = totalPay / count;

    return {
        perPerson: perPerson.toFixed(2),
        totalPay: totalPay.toFixed(2),
        tipAmount: tipAmount.toFixed(2),
        raw: { perPerson, totalPay, tipAmount },
    };
}

/**
 * Legacy simple invoice total.
 */
export function calculateInvoice({ items }: { items: { desc: string; price: number }[] }) {
    const total = items.reduce((acc, curr) => acc + safeNonNeg(curr.price), 0);
    return {
        total: total.toLocaleString(),
        count: items.length,
        raw: { total },
    };
}

// ------------------------------------------------------------------
// Flagship Suite 1: Saudi 15% VAT & Comprehensive / Gold / Stock Zakat
// ------------------------------------------------------------------

export const GOLD_NISAB_24K_GRAMS = 85;
export const SILVER_NISAB_GRAMS = 595;
export const ZAKAT_RATE_HIJRI = 0.025;
export const ZAKAT_RATE_GREGORIAN = 0.02577;

export const GOLD_KARAT_PURITY = {
    24: 1,
    22: 22 / 24,
    21: 21 / 24,
    18: 18 / 24,
} as const;

export type GoldKarat = keyof typeof GOLD_KARAT_PURITY;

export interface SaudiVatResult {
    unitNet: number;
    unitVat: number;
    unitGross: number;
    quantity: number;
    rate: number;
    mode: 'add' | 'extract';
    net: number;
    vat: number;
    gross: number;
    tafqeetAr: string;
    valid?: boolean;
    error?: string;
}

export function calculateSaudiVat(input: {
    amount: number;
    rate?: number;
    mode: 'add' | 'extract';
    quantity?: number;
}): SaudiVatResult {
    const amount = safeNonNeg(input.amount);
    const rate = safeNonNeg(input.rate ?? 15);
    const rawQty = Number.isFinite(input.quantity) && (input.quantity ?? 1) >= 1 ? Math.floor(input.quantity!) : 1;
    const quantity = rawQty;

    if (amount > MAX_FINANCE_AMOUNT || quantity > MAX_FINANCE_AMOUNT || rate > 10_000) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            unitNet: 0,
            unitVat: 0,
            unitGross: 0,
            quantity: 1,
            rate: Math.min(rate, 10_000),
            mode: input.mode,
            net: 0,
            vat: 0,
            gross: 0,
            tafqeetAr: '',
        };
    }

    const r = rate / 100;

    let unitNet: number;
    let unitVat: number;
    let unitGross: number;

    if (input.mode === 'add') {
        unitNet = amount;
        unitVat = amount * r;
        unitGross = unitNet + unitVat;
    } else {
        unitGross = amount;
        unitNet = r > 0 ? amount / (1 + r) : amount;
        unitVat = unitGross - unitNet;
    }

    const net = round2(unitNet * quantity);
    const vat = round2(unitVat * quantity);
    const gross = round2(unitGross * quantity);

    if (
        !Number.isFinite(net) ||
        !Number.isFinite(vat) ||
        !Number.isFinite(gross) ||
        gross > MAX_FINANCE_AMOUNT
    ) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            unitNet: 0,
            unitVat: 0,
            unitGross: 0,
            quantity: 1,
            rate,
            mode: input.mode,
            net: 0,
            vat: 0,
            gross: 0,
            tafqeetAr: '',
        };
    }

    return {
        valid: true,
        unitNet: round2(unitNet),
        unitVat: round2(unitVat),
        unitGross: round2(unitGross),
        quantity,
        rate,
        mode: input.mode,
        net,
        vat,
        gross,
        tafqeetAr: tafqeet(gross),
    };
}

export interface ComprehensiveZakatInput {
    cash: number;
    gold24g: number;
    gold21g: number;
    gold18g: number;
    silverGrams: number;
    inventory: number;
    shares: number;
    debts: number;
    goldPrice24K: number;
    silverPrice: number;
    nisabStandard: 'gold' | 'silver';
    calendar: 'hijri' | 'gregorian';
}

export interface ComprehensiveZakatResult {
    pureGold24g: number;
    goldValue: number;
    silverValue: number;
    grossAssets: number;
    debts: number;
    netWealth: number;
    nisabValue: number;
    isEligible: boolean;
    zakatRate: number;
    zakatRatePct: number;
    zakatDue: number;
    tafqeetAr: string;
    valid?: boolean;
    error?: string;
}

export function calculateComprehensiveZakat(input: ComprehensiveZakatInput): ComprehensiveZakatResult {
    const cash = safeNonNeg(input.cash);
    const gold24g = safeNonNeg(input.gold24g);
    const gold21g = safeNonNeg(input.gold21g);
    const gold18g = safeNonNeg(input.gold18g);
    const silverGrams = safeNonNeg(input.silverGrams);
    const inventory = safeNonNeg(input.inventory);
    const shares = safeNonNeg(input.shares);
    const debts = safeNonNeg(input.debts);
    const goldPrice24K = safeNonNeg(input.goldPrice24K);
    const silverPrice = safeNonNeg(input.silverPrice);
    const zakatRate = input.calendar === 'hijri' ? ZAKAT_RATE_HIJRI : ZAKAT_RATE_GREGORIAN;
    const zakatRatePct = Math.round(zakatRate * 100000) / 1000;

    if (
        cash > MAX_FINANCE_AMOUNT ||
        gold24g > MAX_FINANCE_AMOUNT ||
        gold21g > MAX_FINANCE_AMOUNT ||
        gold18g > MAX_FINANCE_AMOUNT ||
        silverGrams > MAX_FINANCE_AMOUNT ||
        inventory > MAX_FINANCE_AMOUNT ||
        shares > MAX_FINANCE_AMOUNT ||
        debts > MAX_FINANCE_AMOUNT ||
        goldPrice24K > MAX_FINANCE_AMOUNT ||
        silverPrice > MAX_FINANCE_AMOUNT
    ) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            pureGold24g: 0,
            goldValue: 0,
            silverValue: 0,
            grossAssets: 0,
            debts: 0,
            netWealth: 0,
            nisabValue: 0,
            isEligible: false,
            zakatRate,
            zakatRatePct,
            zakatDue: 0,
            tafqeetAr: '',
        };
    }

    const rawPureGold24g =
        gold24g + gold21g * GOLD_KARAT_PURITY[21] + gold18g * GOLD_KARAT_PURITY[18];
    const goldValue = round2(rawPureGold24g * goldPrice24K);
    const pureGold24g = round2(rawPureGold24g);
    const silverValue = round2(silverGrams * silverPrice);
    const grossAssets = round2(cash + goldValue + silverValue + inventory + shares);
    const netWealth = round2(Math.max(0, grossAssets - debts));

    const nisabValue = round2(
        input.nisabStandard === 'gold'
            ? GOLD_NISAB_24K_GRAMS * goldPrice24K
            : SILVER_NISAB_GRAMS * silverPrice
    );

    const isEligible = nisabValue > 0 && netWealth >= nisabValue;
    const zakatDue = isEligible ? round2(netWealth * zakatRate) : 0;

    if (
        !Number.isFinite(goldValue) ||
        !Number.isFinite(silverValue) ||
        !Number.isFinite(grossAssets) ||
        !Number.isFinite(netWealth) ||
        !Number.isFinite(nisabValue) ||
        !Number.isFinite(zakatDue) ||
        grossAssets > MAX_FINANCE_AMOUNT
    ) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            pureGold24g: 0,
            goldValue: 0,
            silverValue: 0,
            grossAssets: 0,
            debts: 0,
            netWealth: 0,
            nisabValue: 0,
            isEligible: false,
            zakatRate,
            zakatRatePct,
            zakatDue: 0,
            tafqeetAr: '',
        };
    }

    return {
        valid: true,
        pureGold24g,
        goldValue,
        silverValue,
        grossAssets,
        debts,
        netWealth,
        nisabValue,
        isEligible,
        zakatRate,
        zakatRatePct,
        zakatDue,
        tafqeetAr: tafqeet(zakatDue),
    };
}

export interface GoldZakatResult {
    valid?: boolean;
    error?: string;
    grams: number;
    karat: GoldKarat;
    purity: number;
    pure24kGrams: number;
    nisabGramsForKarat: number;
    karatGramPrice: number;
    totalValue: number;
    nisabValueSar: number;
    isEligible: boolean;
    zakatRate: number;
    zakatGrams: number;
    zakatAmount: number;
    tafqeetAr: string;
}

export function calculateGoldZakat(input: {
    grams: number;
    karat: GoldKarat;
    pricePerGram24K: number;
    calendar?: 'hijri' | 'gregorian';
}): GoldZakatResult {
    const grams = safeNonNeg(input.grams);
    const purity = GOLD_KARAT_PURITY[input.karat] ?? 1;
    const price24 = safeNonNeg(input.pricePerGram24K);
    const rate = input.calendar === 'gregorian' ? ZAKAT_RATE_GREGORIAN : ZAKAT_RATE_HIJRI;
    const nisabGramsForKarat = round2(GOLD_NISAB_24K_GRAMS / purity);

    const overflowRes = (): GoldZakatResult => ({
        valid: false,
        error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
        grams: 0,
        karat: input.karat,
        purity,
        pure24kGrams: 0,
        nisabGramsForKarat,
        karatGramPrice: 0,
        totalValue: 0,
        nisabValueSar: 0,
        isEligible: false,
        zakatRate: rate,
        zakatGrams: 0,
        zakatAmount: 0,
        tafqeetAr: '',
    });

    if (grams > MAX_FINANCE_AMOUNT || price24 > MAX_FINANCE_AMOUNT) {
        return overflowRes();
    }

    const pure24kGramsRaw = grams * purity;
    const pure24kGrams = round2(pure24kGramsRaw);
    const karatGramPrice = round2(price24 * purity);
    const totalValue = round2(pure24kGramsRaw * price24);
    const nisabValueSar = round2(GOLD_NISAB_24K_GRAMS * price24);
    // Tiny floating tolerance (1e-6) so exact boundary 97.142857...g of 21K matches 85g pure 24K cleanly
    const isEligible = pure24kGramsRaw + 1e-6 >= GOLD_NISAB_24K_GRAMS;
    const zakatGrams = isEligible ? round2(grams * rate) : 0;
    const zakatAmount = isEligible ? round2(totalValue * rate) : 0;

    if (
        !Number.isFinite(pure24kGrams) ||
        !Number.isFinite(karatGramPrice) ||
        !Number.isFinite(totalValue) ||
        !Number.isFinite(nisabValueSar) ||
        !Number.isFinite(zakatGrams) ||
        !Number.isFinite(zakatAmount) ||
        totalValue > MAX_FINANCE_AMOUNT * 100
    ) {
        return overflowRes();
    }

    return {
        valid: true,
        grams,
        karat: input.karat,
        purity,
        pure24kGrams,
        nisabGramsForKarat,
        karatGramPrice,
        totalValue,
        nisabValueSar,
        isEligible,
        zakatRate: rate,
        zakatGrams,
        zakatAmount,
        tafqeetAr: tafqeet(zakatAmount),
    };
}

export interface StockZakatResult {
    valid?: boolean;
    error?: string;
    portfolioValue: number;
    zakatBase: number;
    zakatablePercentage: number;
    nisabValue: number;
    isEligible: boolean;
    zakatRate: number;
    zakatDue: number;
    tafqeetAr: string;
}

export function calculateStockZakat(input: {
    portfolioValue: number;
    investmentType: 'speculation' | 'investment';
    calendar: 'hijri' | 'gregorian';
    zakatablePercentage?: number;
    goldPrice24K?: number;
    applyNisabCheck?: boolean;
}): StockZakatResult {
    const portfolioValue = safeNonNeg(input.portfolioValue);
    const goldPrice24K = safeNonNeg(input.goldPrice24K ?? 340);
    const pct =
        input.investmentType === 'speculation'
            ? 100
            : Math.min(100, Math.max(0, Number.isFinite(input.zakatablePercentage) ? input.zakatablePercentage! : 20));
    const zakatRate = input.calendar === 'hijri' ? ZAKAT_RATE_HIJRI : ZAKAT_RATE_GREGORIAN;

    const overflowRes = (): StockZakatResult => ({
        valid: false,
        error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
        portfolioValue: 0,
        zakatBase: 0,
        zakatablePercentage: pct,
        nisabValue: 0,
        isEligible: false,
        zakatRate,
        zakatDue: 0,
        tafqeetAr: '',
    });

    if (portfolioValue > MAX_FINANCE_AMOUNT || goldPrice24K > MAX_FINANCE_AMOUNT) {
        return overflowRes();
    }

    const zakatBase = round2(portfolioValue * (pct / 100));
    const nisabValue = round2(GOLD_NISAB_24K_GRAMS * goldPrice24K);
    const applyNisab = input.applyNisabCheck ?? false;
    const isEligible = applyNisab ? nisabValue > 0 && zakatBase >= nisabValue : zakatBase > 0;
    const zakatDue = isEligible ? round2(zakatBase * zakatRate) : 0;

    if (
        !Number.isFinite(zakatBase) ||
        !Number.isFinite(nisabValue) ||
        !Number.isFinite(zakatDue) ||
        zakatBase > MAX_FINANCE_AMOUNT * 100
    ) {
        return overflowRes();
    }

    return {
        valid: true,
        portfolioValue,
        zakatBase,
        zakatablePercentage: pct,
        nisabValue,
        isEligible,
        zakatRate,
        zakatDue,
        tafqeetAr: tafqeet(zakatDue),
    };
}

// ------------------------------------------------------------------
// Kept M2 Finance & Business Engines (Unit-Tested Pure Functions)
// ------------------------------------------------------------------

export interface CompoundInterestRow {
    year: number;
    totalDeposited: number;
    totalInterest: number;
    balance: number;
}

export interface CompoundInterestResult {
    valid?: boolean;
    futureValue: number;
    totalDeposited: number;
    totalInterest: number;
    yearlyBreakdown: CompoundInterestRow[];
    overflow?: boolean;
    error?: string;
}

/**
 * Compound interest calculator with exact rate === 0 handling (zero NaN) and yearly schedule.
 */
export function calculateCompoundInterest(input: {
    principal: number;
    monthlyContribution: number;
    annualRate: number;
    years: number;
    compoundingPerYear?: number;
}): CompoundInterestResult {
    const principal = safeNonNeg(input.principal);
    const monthly = safeNonNeg(input.monthlyContribution);
    const annualRate = safeNonNeg(input.annualRate);
    const years = Math.min(100, Math.floor(safeNonNeg(input.years)));
    const n =
        typeof input.compoundingPerYear === 'number' &&
        Number.isFinite(input.compoundingPerYear) &&
        input.compoundingPerYear > 0
            ? input.compoundingPerYear
            : 12;

    const roundedPrincipal = round2(principal);
    const roundedMonthly = round2(monthly);
    if (
        principal > MAX_FINANCE_AMOUNT ||
        monthly > MAX_FINANCE_AMOUNT ||
        !Number.isFinite(roundedPrincipal) ||
        !Number.isFinite(roundedMonthly)
    ) {
        return {
            valid: false,
            futureValue: 0,
            totalDeposited: 0,
            totalInterest: 0,
            yearlyBreakdown: [],
            overflow: true,
            error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
        };
    }

    if (years === 0) {
        return {
            valid: true,
            futureValue: roundedPrincipal,
            totalDeposited: roundedPrincipal,
            totalInterest: 0,
            yearlyBreakdown: [],
        };
    }

    const r = annualRate / 100;
    const yearlyBreakdown: CompoundInterestRow[] = [];

    for (let y = 1; y <= years; y++) {
        const deposited = principal + monthly * 12 * y;
        let bal: number;
        if (r === 0) {
            bal = deposited;
        } else {
            const growthFactor = Math.pow(1 + r / n, n * y);
            const principalFV = principal * growthFactor;
            // Monthly contribution compounded at rate r / n (for standard n=12, exact annuity formula)
            const monthlyRate = Math.pow(1 + r / n, n / 12) - 1;
            const contribFV =
                monthlyRate > 0
                    ? monthly * ((Math.pow(1 + monthlyRate, 12 * y) - 1) / monthlyRate)
                    : monthly * 12 * y;
            bal = principalFV + contribFV;
        }
        const interest = Math.max(0, bal - deposited);
        const roundedDeposited = round2(deposited);
        const roundedInterest = round2(interest);
        const roundedBal = round2(bal);
        if (!Number.isFinite(roundedDeposited) || !Number.isFinite(roundedInterest) || !Number.isFinite(roundedBal)) {
            const totalDepositedAll = round2(principal + monthly * 12 * years);
            return {
                valid: false,
                futureValue: 0,
                totalDeposited: Number.isFinite(totalDepositedAll) ? totalDepositedAll : 0,
                totalInterest: 0,
                yearlyBreakdown: [],
                overflow: true,
                error: 'الناتج يتجاوز النطاق الرياضي المدعوم — يرجى تقليل نسبة العائد السنوي أو عدد السنوات',
            };
        }
        yearlyBreakdown.push({
            year: y,
            totalDeposited: roundedDeposited,
            totalInterest: roundedInterest,
            balance: roundedBal,
        });
    }

    const last = yearlyBreakdown[yearlyBreakdown.length - 1];
    return {
        valid: true,
        futureValue: last.balance,
        totalDeposited: last.totalDeposited,
        totalInterest: last.totalInterest,
        yearlyBreakdown,
    };
}

export interface FireTrajectoryPoint {
    year: number;
    calendarYear: number;
    balance: number;
    target: number;
}

export interface FirePlanResult {
    valid: boolean;
    error?: string;
    fireNumber: number;
    annualExpenses: number;
    progressPct: number;
    achieved: boolean;
    reachable: boolean;
    monthsToFire: number | null;
    yearsToFire: number | null;
    remainingMonths: number;
    projectedYear: number | null;
    yearlyTrajectory: FireTrajectoryPoint[];
}

/**
 * Financial Independence, Retire Early (FIRE) planner actively wiring monthlySavings & currentPortfolio.
 */
export function calculateFirePlan(input: {
    monthlyExpenses: number;
    monthlySavings: number;
    currentPortfolio?: number;
    annualReturnRate?: number;
    safeWithdrawalRate?: number;
    currentYear?: number;
}): FirePlanResult {
    const monthlyExpenses = safeNonNeg(input.monthlyExpenses);
    const monthlySavings = safeNonNeg(input.monthlySavings);
    const currentPortfolio = safeNonNeg(input.currentPortfolio ?? 0);
    const annualReturnRate = Math.min(1000, safeNonNeg(input.annualReturnRate ?? 7));
    const swr = Number.isFinite(input.safeWithdrawalRate) && (input.safeWithdrawalRate ?? 4) > 0 ? input.safeWithdrawalRate! : 4;
    const baseYear = input.currentYear ?? new Date().getFullYear();

    const invalidFire = (error: string): FirePlanResult => ({
        valid: false,
        error,
        fireNumber: 0,
        annualExpenses: 0,
        progressPct: 0,
        achieved: false,
        reachable: false,
        monthsToFire: null,
        yearsToFire: null,
        remainingMonths: 0,
        projectedYear: null,
        yearlyTrajectory: [],
    });

    if (monthlyExpenses <= 0) {
        return invalidFire('يرجى إدخال المصاريف الشهرية بقيمة أكبر من صفر');
    }

    if (
        monthlyExpenses > MAX_FINANCE_AMOUNT ||
        monthlySavings > MAX_FINANCE_AMOUNT ||
        currentPortfolio > MAX_FINANCE_AMOUNT
    ) {
        return invalidFire('القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)');
    }

    const annualExpenses = round2(monthlyExpenses * 12);
    const fireNumber = round2(annualExpenses / (swr / 100));
    if (
        !Number.isFinite(annualExpenses) ||
        !Number.isFinite(fireNumber) ||
        fireNumber <= 0 ||
        fireNumber > MAX_FINANCE_AMOUNT * 100
    ) {
        return invalidFire('القيم المدخلة (أو نسبة السحب الآمن) تتجاوز النطاق الرياضي المدعوم للحساب');
    }
    const progressPct = Math.min(100, round2((currentPortfolio / fireNumber) * 100));

    if (currentPortfolio >= fireNumber) {
        return {
            valid: true,
            fireNumber,
            annualExpenses,
            progressPct: 100,
            achieved: true,
            reachable: true,
            monthsToFire: 0,
            yearsToFire: 0,
            remainingMonths: 0,
            projectedYear: baseYear,
            yearlyTrajectory: [
                {
                    year: 0,
                    calendarYear: baseYear,
                    balance: round2(currentPortfolio),
                    target: fireNumber,
                },
            ],
        };
    }

    if (monthlySavings <= 0 && (currentPortfolio <= 0 || annualReturnRate <= 0)) {
        return {
            valid: true,
            fireNumber,
            annualExpenses,
            progressPct,
            achieved: false,
            reachable: false,
            monthsToFire: null,
            yearsToFire: null,
            remainingMonths: 0,
            projectedYear: null,
            yearlyTrajectory: [
                {
                    year: 0,
                    calendarYear: baseYear,
                    balance: round2(currentPortfolio),
                    target: fireNumber,
                },
            ],
        };
    }

    const rMonthly = annualReturnRate / 100 / 12;
    let balance = currentPortfolio;
    let months = 0;
    const MAX_MONTHS = 1200; // 100 years cap
    const rawTrajectory: FireTrajectoryPoint[] = [
        {
            year: 0,
            calendarYear: baseYear,
            balance: round2(currentPortfolio),
            target: fireNumber,
        },
    ];

    while (balance < fireNumber && months < MAX_MONTHS) {
        const nextBalance = balance * (1 + rMonthly) + monthlySavings;
        if (!Number.isFinite(nextBalance)) {
            balance = fireNumber;
            months++;
            break;
        }
        balance = nextBalance;
        months++;
        if (months % 12 === 0) {
            const yr = months / 12;
            rawTrajectory.push({
                year: yr,
                calendarYear: baseYear + yr,
                balance: round2(balance),
                target: fireNumber,
            });
        }
    }

    if (balance < fireNumber) {
        return {
            valid: true,
            fireNumber,
            annualExpenses,
            progressPct,
            achieved: false,
            reachable: false,
            monthsToFire: null,
            yearsToFire: null,
            remainingMonths: 0,
            projectedYear: null,
            yearlyTrajectory: rawTrajectory.slice(0, 31),
        };
    }

    if (months % 12 !== 0) {
        rawTrajectory.push({
            year: Math.round((months / 12) * 10) / 10,
            calendarYear: baseYear + Math.ceil(months / 12),
            balance: round2(balance),
            target: fireNumber,
        });
    }

    const yearsWhole = Math.floor(months / 12);
    const remMonths = months % 12;

    return {
        valid: true,
        fireNumber,
        annualExpenses,
        progressPct,
        achieved: false,
        reachable: true,
        monthsToFire: months,
        yearsToFire: Math.round((months / 12) * 10) / 10,
        remainingMonths: remMonths,
        projectedYear: baseYear + yearsWhole + (remMonths > 0 ? 1 : 0),
        yearlyTrajectory: rawTrajectory,
    };
}

export interface LoanAmortizationRow {
    year: number;
    totalPayment: number;
    principalPaid: number;
    interestPaid: number;
    remainingBalance: number;
}

export interface LoanAmortizationResult {
    valid: boolean;
    error?: string;
    monthlyPayment: number;
    totalPayment: number;
    totalInterest: number;
    schedule: LoanAmortizationRow[];
}

/**
 * Full Loan EMI + yearly Amortization Schedule with zero-years & zero-rate guards.
 */
export function calculateLoanAmortization(input: {
    amount: number;
    annualRate: number;
    years: number;
}): LoanAmortizationResult {
    const { amount, annualRate, years } = input;
    if (
        !Number.isFinite(amount) ||
        !Number.isFinite(annualRate) ||
        !Number.isFinite(years) ||
        amount <= 0 ||
        years <= 0 ||
        annualRate < 0
    ) {
        return {
            valid: false,
            error: 'يرجى إدخال مبلغ القرض والمدة بالسنوات بقيم أكبر من صفر ونسبة فائدة غير سالبة',
            monthlyPayment: 0,
            totalPayment: 0,
            totalInterest: 0,
            schedule: [],
        };
    }

    const safeYears = Math.min(50, years);
    const totalMonths = Math.max(1, Math.round(safeYears * 12));
    const r = annualRate / 100 / 12;

    const denom = r === 0 ? 0 : 1 - Math.pow(1 + r, -totalMonths);
    const monthlyPayment =
        r === 0 || denom === 0
            ? amount / totalMonths
            : (amount * r) / denom;

    if (!Number.isFinite(monthlyPayment) || !Number.isFinite(round2(monthlyPayment))) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز النطاق الرياضي المدعوم لحساب القسط بدقة',
            monthlyPayment: 0,
            totalPayment: 0,
            totalInterest: 0,
            schedule: [],
        };
    }

    let balance = amount;
    const schedule: LoanAmortizationRow[] = [];
    let yearPayment = 0;
    let yearPrincipal = 0;
    let yearInterest = 0;
    let totalInterestAccum = 0;

    for (let m = 1; m <= totalMonths; m++) {
        const interestForMonth = balance * r;
        let principalForMonth = monthlyPayment - interestForMonth;
        if (m === totalMonths || principalForMonth > balance) {
            principalForMonth = balance;
        }
        const paymentForMonth = principalForMonth + interestForMonth;
        balance = Math.max(0, balance - principalForMonth);

        yearPayment += paymentForMonth;
        yearPrincipal += principalForMonth;
        yearInterest += interestForMonth;
        totalInterestAccum += interestForMonth;

        if (m % 12 === 0 || m === totalMonths) {
            schedule.push({
                year: Math.ceil(m / 12),
                totalPayment: round2(yearPayment),
                principalPaid: round2(yearPrincipal),
                interestPaid: round2(yearInterest),
                remainingBalance: balance < 0.01 ? 0 : round2(balance),
            });
            yearPayment = 0;
            yearPrincipal = 0;
            yearInterest = 0;
        }
    }

    const finalTotalPayment = round2(amount + totalInterestAccum);
    const finalTotalInterest = round2(totalInterestAccum);
    if (!Number.isFinite(finalTotalPayment) || !Number.isFinite(finalTotalInterest)) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز النطاق الرياضي المدعوم لحساب القسط بدقة',
            monthlyPayment: 0,
            totalPayment: 0,
            totalInterest: 0,
            schedule: [],
        };
    }

    return {
        valid: true,
        monthlyPayment: round2(monthlyPayment),
        totalPayment: finalTotalPayment,
        totalInterest: finalTotalInterest,
        schedule,
    };
}

export type SaudiGosiSystem = 'legacy' | 'progressive';
export type SaudiGosiProgressiveYear = 2025 | 2026 | 2027 | 2028;

export const SAUDI_GOSI_MAX_WAGE = 45_000;
export const SAUDI_GOSI_LEGACY_ANNUITIES = 9.0;
export const SAUDI_GOSI_SANED_RATE = 0.75;
export const SAUDI_GOSI_HAZARDS_RATE = 2.0;
export const SAUDI_GOSI_PROGRESSIVE_ANNUITIES: Record<SaudiGosiProgressiveYear, number> = {
    2025: 9.5,
    2026: 10.0,
    2027: 10.5,
    2028: 11.0,
};

export interface SaudiNetSalaryResult {
    basicSalary: number;
    housingAllowance: number;
    otherAllowances: number;
    grossSalary: number;
    gosiWageBase: number;
    isCapped: boolean;
    annuities: number;
    saned: number;
    totalGosi: number;
    netSalary: number;
    nationality: 'saudi' | 'expat';
    gosiSystem: SaudiGosiSystem;
    gosiYear: SaudiGosiProgressiveYear | null;
    annuitiesRatePct: number;
    sanedRatePct: number;
    totalEmployeeRatePct: number;
    employerAnnuities: number;
    employerSaned: number;
    employerHazards: number;
    totalEmployerGosi: number;
    totalCompanyCost: number;
    tafqeetNetAr: string;
    valid?: boolean;
    error?: string;
}

/**
 * Saudi Net Salary calculator implementing statutory 45,000 SAR GOSI cap (basic + housing),
 * Legacy GOSI (9% Annuities + 0.75% SANED = 9.75%) vs New Progressive GOSI (post-July 2024:
 * 2025: 10.25%, 2026: 10.75%, 2027: 11.25%, 2028+: 11.75%), employer cost breakdown,
 * and 0% employee deduction for Expats (2% occupational hazards on employer).
 */
export function calculateSaudiNetSalary(input: {
    basicSalary: number;
    housingAllowance?: number;
    otherAllowances?: number;
    nationality?: 'saudi' | 'expat';
    gosiAnnuitiesRate?: number;
    sanedRate?: number;
    gosiSystem?: SaudiGosiSystem;
    gosiYear?: SaudiGosiProgressiveYear;
}): SaudiNetSalaryResult {
    const basicSalary = safeNonNeg(input.basicSalary);
    const housingAllowance = safeNonNeg(input.housingAllowance ?? 0);
    const otherAllowances = safeNonNeg(input.otherAllowances ?? 0);
    const nationality = input.nationality ?? 'saudi';
    const gosiSystem: SaudiGosiSystem = input.gosiSystem === 'progressive' ? 'progressive' : 'legacy';
    const resolvedYear: SaudiGosiProgressiveYear | null =
        gosiSystem === 'progressive'
            ? input.gosiYear && input.gosiYear in SAUDI_GOSI_PROGRESSIVE_ANNUITIES
                ? input.gosiYear
                : 2027
            : null;
    const defaultAnnuities =
        gosiSystem === 'progressive' && resolvedYear
            ? SAUDI_GOSI_PROGRESSIVE_ANNUITIES[resolvedYear]
            : SAUDI_GOSI_LEGACY_ANNUITIES;
    const annuitiesRate =
        input.gosiAnnuitiesRate !== undefined ? safeNonNeg(input.gosiAnnuitiesRate) : defaultAnnuities;
    const sanedRate =
        input.sanedRate !== undefined ? safeNonNeg(input.sanedRate) : SAUDI_GOSI_SANED_RATE;

    const annuitiesRatePct = nationality === 'saudi' ? annuitiesRate : 0;
    const sanedRatePct = nationality === 'saudi' ? sanedRate : 0;
    const totalEmployeeRatePct = nationality === 'saudi' ? round2(annuitiesRate + sanedRate) : 0;

    if (
        basicSalary > MAX_FINANCE_AMOUNT ||
        housingAllowance > MAX_FINANCE_AMOUNT ||
        otherAllowances > MAX_FINANCE_AMOUNT
    ) {
        return {
            valid: false,
            error: 'القيم المدخلة للراتب تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            basicSalary: 0,
            housingAllowance: 0,
            otherAllowances: 0,
            grossSalary: 0,
            gosiWageBase: 0,
            isCapped: false,
            annuities: 0,
            saned: 0,
            totalGosi: 0,
            netSalary: 0,
            nationality,
            gosiSystem,
            gosiYear: resolvedYear,
            annuitiesRatePct,
            sanedRatePct,
            totalEmployeeRatePct,
            employerAnnuities: 0,
            employerSaned: 0,
            employerHazards: 0,
            totalEmployerGosi: 0,
            totalCompanyCost: 0,
            tafqeetNetAr: '',
        };
    }

    const rawGosiEligible = basicSalary + housingAllowance;
    const isCapped = rawGosiEligible > SAUDI_GOSI_MAX_WAGE;
    const gosiWageBase = Math.min(SAUDI_GOSI_MAX_WAGE, rawGosiEligible);

    const annuities = nationality === 'saudi' ? round2(gosiWageBase * (annuitiesRate / 100)) : 0;
    const saned = nationality === 'saudi' ? round2(gosiWageBase * (sanedRate / 100)) : 0;
    const totalGosi = round2(annuities + saned);

    const employerAnnuities = nationality === 'saudi' ? annuities : 0;
    const employerSaned = nationality === 'saudi' ? saned : 0;
    const employerHazards = round2(gosiWageBase * (SAUDI_GOSI_HAZARDS_RATE / 100));
    const totalEmployerGosi = round2(employerAnnuities + employerSaned + employerHazards);

    const grossSalary = round2(basicSalary + housingAllowance + otherAllowances);
    const netSalary = round2(Math.max(0, grossSalary - totalGosi));
    const totalCompanyCost = round2(grossSalary + totalEmployerGosi);

    if (
        !Number.isFinite(grossSalary) ||
        !Number.isFinite(netSalary) ||
        !Number.isFinite(totalCompanyCost) ||
        grossSalary > MAX_FINANCE_AMOUNT
    ) {
        return {
            valid: false,
            error: 'القيم المدخلة للراتب تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            basicSalary: 0,
            housingAllowance: 0,
            otherAllowances: 0,
            grossSalary: 0,
            gosiWageBase: 0,
            isCapped: false,
            annuities: 0,
            saned: 0,
            totalGosi: 0,
            netSalary: 0,
            nationality,
            gosiSystem,
            gosiYear: resolvedYear,
            annuitiesRatePct,
            sanedRatePct,
            totalEmployeeRatePct,
            employerAnnuities: 0,
            employerSaned: 0,
            employerHazards: 0,
            totalEmployerGosi: 0,
            totalCompanyCost: 0,
            tafqeetNetAr: '',
        };
    }

    return {
        valid: true,
        basicSalary,
        housingAllowance,
        otherAllowances,
        grossSalary,
        gosiWageBase,
        isCapped,
        annuities,
        saned,
        totalGosi,
        netSalary,
        nationality,
        gosiSystem,
        gosiYear: resolvedYear,
        annuitiesRatePct,
        sanedRatePct,
        totalEmployeeRatePct,
        employerAnnuities,
        employerSaned,
        employerHazards,
        totalEmployerGosi,
        totalCompanyCost,
        tafqeetNetAr: tafqeet(netSalary),
    };
}

export interface SaudiMortgageInput {
    monthlySalary: number;
    monthlyObligations?: number;
    years: number;
    annualProfitRate: number;
    dbrLimitPct?: number;
    downPaymentPct?: number;
}

export interface SaudiMortgageResult {
    valid: boolean;
    error?: string;
    monthlySalary: number;
    monthlyObligations: number;
    years: number;
    annualProfitRate: number;
    dbrLimitPct: number;
    downPaymentPct: number;
    maxMonthlyPmt: number;
    remainingSalary: number;
    maxLoan: number;
    downPaymentAmount: number;
    maxPropertyPrice: number;
    totalRepayment: number;
    totalProfit: number;
    tafqeetLoanAr: string;
    tafqeetPropertyAr: string;
}

/**
 * Saudi Mortgage Affordability Calculator following SAMA DBR limits (up to 65%)
 * and standard reducing-balance mortgage annuity present-value formula.
 */
export function calculateSaudiMortgage(input: SaudiMortgageInput): SaudiMortgageResult {
    const monthlySalary = safeNonNeg(input.monthlySalary);
    const monthlyObligations = safeNonNeg(input.monthlyObligations ?? 0);
    const years = Math.min(30, Math.max(1, Number.isFinite(input.years) && input.years > 0 ? input.years : 20));
    const annualProfitRate = safeNonNeg(input.annualProfitRate);
    const dbrLimitPct = Math.min(
        65,
        Math.max(1, Number.isFinite(input.dbrLimitPct) && (input.dbrLimitPct ?? 0) > 0 ? input.dbrLimitPct! : 55)
    );
    const downPaymentPct = Math.min(
        90,
        Math.max(0, Number.isFinite(input.downPaymentPct) ? input.downPaymentPct! : 10)
    );

    const invalidRes = (error: string): SaudiMortgageResult => ({
        valid: false,
        error,
        monthlySalary: 0,
        monthlyObligations: 0,
        years,
        annualProfitRate,
        dbrLimitPct,
        downPaymentPct,
        maxMonthlyPmt: 0,
        remainingSalary: 0,
        maxLoan: 0,
        downPaymentAmount: 0,
        maxPropertyPrice: 0,
        totalRepayment: 0,
        totalProfit: 0,
        tafqeetLoanAr: '',
        tafqeetPropertyAr: '',
    });

    if (monthlySalary <= 0) {
        return invalidRes('يرجى إدخال صافي الراتب الشهري بقيمة أكبر من صفر');
    }

    if (monthlySalary > MAX_FINANCE_AMOUNT || monthlyObligations > MAX_FINANCE_AMOUNT) {
        return invalidRes('القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)');
    }

    const maxMonthlyPmtRaw = Math.max(0, (monthlySalary * dbrLimitPct) / 100 - monthlyObligations);
    const n = years * 12;
    const r = annualProfitRate / 100 / 12;

    const maxLoanRaw =
        maxMonthlyPmtRaw <= 0
            ? 0
            : r === 0
              ? maxMonthlyPmtRaw * n
              : maxMonthlyPmtRaw * ((1 - Math.pow(1 + r, -n)) / r);

    const dpRatio = downPaymentPct / 100;
    const maxPropertyPriceRaw = dpRatio < 1 ? maxLoanRaw / (1 - dpRatio) : maxLoanRaw;
    const downPaymentAmountRaw = Math.max(0, maxPropertyPriceRaw - maxLoanRaw);
    const totalRepaymentRaw = maxMonthlyPmtRaw * n;
    const totalProfitRaw = Math.max(0, totalRepaymentRaw - maxLoanRaw);
    const remainingSalaryRaw = Math.max(0, monthlySalary - monthlyObligations - maxMonthlyPmtRaw);

    const maxMonthlyPmt = round2(maxMonthlyPmtRaw);
    const remainingSalary = round2(remainingSalaryRaw);
    const maxLoan = round2(maxLoanRaw);
    const downPaymentAmount = round2(downPaymentAmountRaw);
    const maxPropertyPrice = round2(maxPropertyPriceRaw);
    const totalRepayment = round2(totalRepaymentRaw);
    const totalProfit = round2(totalProfitRaw);

    if (
        !Number.isFinite(maxMonthlyPmt) ||
        !Number.isFinite(remainingSalary) ||
        !Number.isFinite(maxLoan) ||
        !Number.isFinite(downPaymentAmount) ||
        !Number.isFinite(maxPropertyPrice) ||
        !Number.isFinite(totalRepayment) ||
        !Number.isFinite(totalProfit) ||
        maxPropertyPrice > MAX_FINANCE_AMOUNT * 100 ||
        totalRepayment > MAX_FINANCE_AMOUNT * 100
    ) {
        return invalidRes('القيم المدخلة تتجاوز النطاق الرياضي المدعوم');
    }

    return {
        valid: true,
        monthlySalary,
        monthlyObligations,
        years,
        annualProfitRate,
        dbrLimitPct,
        downPaymentPct,
        maxMonthlyPmt,
        remainingSalary,
        maxLoan,
        downPaymentAmount,
        maxPropertyPrice,
        totalRepayment,
        totalProfit,
        tafqeetLoanAr: tafqeet(maxLoan),
        tafqeetPropertyAr: tafqeet(maxPropertyPrice),
    };
}

export interface RunwayResult {
    cash: number;
    monthlyExpenses: number;
    monthlyRevenue: number;
    netBurn: number;
    isProfitable: boolean;
    months: number;
    runoutDateIso: string | null;
    runoutDateAr: string | null;
}

/**
 * Startup Cash Runway calculator with MRR net-burn and safe date math (no Invalid Date overflow).
 */
export function calculateRunway(input: {
    cash: number;
    monthlyExpenses: number;
    monthlyRevenue?: number;
    now?: Date;
}): RunwayResult {
    const cash = safeNonNeg(input.cash);
    const monthlyExpenses = safeNonNeg(input.monthlyExpenses);
    const monthlyRevenue = safeNonNeg(input.monthlyRevenue ?? 0);
    const netBurn = round2(monthlyExpenses - monthlyRevenue);

    if (netBurn <= 0) {
        return {
            cash,
            monthlyExpenses,
            monthlyRevenue,
            netBurn,
            isProfitable: true,
            months: Infinity,
            runoutDateIso: null,
            runoutDateAr: null,
        };
    }

    const months = round2(cash / netBurn);
    const now = input.now ?? new Date();
    const clampedAddMonths = Math.min(1200, Math.floor(months));
    const runoutDate = new Date(now.getFullYear(), now.getMonth() + clampedAddMonths, 1, 12, 0, 0);
    const runoutDateIso = `${runoutDate.getFullYear()}-${String(runoutDate.getMonth() + 1).padStart(2, '0')}`;
    const runoutDateAr = runoutDate.toLocaleDateString('ar-SA', { month: 'long', year: 'numeric' });

    return {
        cash,
        monthlyExpenses,
        monthlyRevenue,
        netBurn,
        isProfitable: false,
        months,
        runoutDateIso,
        runoutDateAr,
    };
}

// ------------------------------------------------------------------
// Business Calculations (Margin, Markup, CAGR)
// ------------------------------------------------------------------

export function calculateProfitMargin(revenue: number, cost: number): {
    valid: boolean;
    error?: string;
    profit: number;
    marginPct: number;
    impliedMarkupPct: number | null;
} {
    if (!Number.isFinite(revenue) || !Number.isFinite(cost) || revenue <= 0 || cost < 0) {
        return {
            valid: false,
            error: 'الإيرادات يجب أن تكون أكبر من صفر والتكلفة غير سالبة',
            profit: 0,
            marginPct: 0,
            impliedMarkupPct: null,
        };
    }

    if (revenue > MAX_FINANCE_AMOUNT || cost > MAX_FINANCE_AMOUNT) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            profit: 0,
            marginPct: 0,
            impliedMarkupPct: null,
        };
    }

    const profit = round2(revenue - cost);
    const marginPct = round2((profit / revenue) * 100);
    const impliedMarkupPct = cost > 0 ? round2((profit / cost) * 100) : null;

    if (
        !Number.isFinite(profit) ||
        !Number.isFinite(marginPct) ||
        (impliedMarkupPct !== null && !Number.isFinite(impliedMarkupPct))
    ) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز النطاق الرياضي المدعوم',
            profit: 0,
            marginPct: 0,
            impliedMarkupPct: null,
        };
    }

    return { valid: true, profit, marginPct, impliedMarkupPct };
}

export function calculateMarkup(cost: number, markupPct: number): {
    valid: boolean;
    error?: string;
    sellingPrice: number;
    unitProfit: number;
    impliedMarginPct: number;
} {
    if (!Number.isFinite(cost) || !Number.isFinite(markupPct) || cost < 0 || markupPct < -100) {
        return {
            valid: false,
            error: 'التكلفة يجب أن تكون غير سالبة ونسبة الزيادة لا تقل عن -100%',
            sellingPrice: 0,
            unitProfit: 0,
            impliedMarginPct: 0,
        };
    }

    if (cost > MAX_FINANCE_AMOUNT || markupPct > MAX_FINANCE_AMOUNT) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز الحد الأقصى المدعوم للحساب (1,000 تريليون ر.س)',
            sellingPrice: 0,
            unitProfit: 0,
            impliedMarginPct: 0,
        };
    }

    const unitProfit = round2(cost * (markupPct / 100));
    const sellingPrice = round2(cost + unitProfit);
    const impliedMarginPct = sellingPrice > 0 ? round2((unitProfit / sellingPrice) * 100) : 0;

    if (
        !Number.isFinite(unitProfit) ||
        !Number.isFinite(sellingPrice) ||
        !Number.isFinite(impliedMarginPct) ||
        sellingPrice > MAX_FINANCE_AMOUNT * 100
    ) {
        return {
            valid: false,
            error: 'القيم المدخلة تتجاوز النطاق الرياضي المدعوم',
            sellingPrice: 0,
            unitProfit: 0,
            impliedMarginPct: 0,
        };
    }

    return { valid: true, sellingPrice, unitProfit, impliedMarginPct };
}

export function calculateCAGR(startVal: number, endVal: number, years: number): {
    valid: boolean;
    error?: string;
    cagrPct: number;
    cumulativeGrowthPct: number;
    absoluteChange: number;
} {
    if (
        !Number.isFinite(startVal) ||
        !Number.isFinite(endVal) ||
        !Number.isFinite(years) ||
        startVal <= 0 ||
        endVal <= 0 ||
        years <= 0
    ) {
        return {
            valid: false,
            error: 'القيمة الابتدائية والقيمة النهائية وعدد السنوات يجب أن تكون جميعها أكبر من صفر',
            cagrPct: 0,
            cumulativeGrowthPct: 0,
            absoluteChange: 0,
        };
    }

    const rawCagr = (Math.pow(endVal / startVal, 1 / years) - 1) * 100;
    const cagrPct = round2(rawCagr);
    const cumulativeGrowthPct = round2(((endVal - startVal) / startVal) * 100);
    const absoluteChange = round2(endVal - startVal);

    if (
        !Number.isFinite(rawCagr) ||
        !Number.isFinite(cagrPct) ||
        !Number.isFinite(cumulativeGrowthPct) ||
        !Number.isFinite(absoluteChange)
    ) {
        return {
            valid: false,
            error: 'معدل النمو الناتج يتجاوز النطاق الرياضي المدعوم — يرجى التحقق من القيم والمدة',
            cagrPct: 0,
            cumulativeGrowthPct: 0,
            absoluteChange: 0,
        };
    }

    return { valid: true, cagrPct, cumulativeGrowthPct, absoluteChange };
}
