import { tafqeet } from './saudi';

export type CarLeasePaymentMode = 'percent' | 'amount';
export type CarLeaseRateType = 'flat' | 'reducing';

export interface SaudiCarLeaseInput {
    carPrice: number;
    downPaymentValue: number;
    downPaymentMode: CarLeasePaymentMode;
    balloonValue: number;
    balloonMode: CarLeasePaymentMode;
    years: number;
    annualProfitRate: number;
    rateType?: CarLeaseRateType;
    annualInsuranceRate: number;
    adminFees: number;
}

export interface CarLeaseYearRow {
    year: number;
    monthsInYear: number;
    principalPaid: number;
    profitPaid: number;
    insurancePaid: number;
    totalYearlyPaid: number;
    remainingBalance: number;
}

export interface SaudiCarLeaseResult {
    valid: boolean;
    errorAr?: string;
    rateType: CarLeaseRateType;
    carPrice: number;
    downPayment: number;
    downPaymentPct: number;
    balloonPayment: number;
    balloonPct: number;
    financedAmount: number;
    principalAmortized: number;
    years: number;
    months: number;
    monthlyPrincipal: number;
    monthlyProfit: number;
    monthlyInsurance: number;
    monthlyInstallment: number;
    monthlyInstallmentRaw: number;
    totalInstallments: number;
    totalProfit: number;
    totalInsurance: number;
    adminFees: number;
    samaMaxAdminFee: number;
    adminFeesExceedsSamaCap: boolean;
    totalPaid: number;
    totalExtraCost: number;
    effectiveAprPct: number;
    effectiveEarPct: number;
    effectiveMonthlyRate: number;
    tafqeetMonthlyAr: string;
    tafqeetTotalAr: string;
    schedule: CarLeaseYearRow[];
}

function round2(n: number): number {
    const v = Math.round((n + Number.EPSILON) * 100) / 100;
    return Object.is(v, -0) ? 0 : v;
}

/**
 * SAMA administrative fee cap for Saudi auto finance: min(5,000 SAR, 1% of financed amount).
 */
export function calculateSamaMaxAdminFee(financedAmount: number): number {
    if (!Number.isFinite(financedAmount) || financedAmount <= 0) return 0;
    return round2(Math.min(5000, financedAmount * 0.01));
}

/**
 * Present value of lease installments + balloon payment discounted at monthlyRate.
 */
export function computeLeasePresentValue(
    monthlyInstallment: number,
    balloonPayment: number,
    months: number,
    monthlyRate: number
): number {
    if (monthlyRate <= 0) {
        return monthlyInstallment * months + balloonPayment;
    }
    const factor = Math.pow(1 + monthlyRate, -months);
    const annuityPv = monthlyInstallment * ((1 - factor) / monthlyRate);
    const balloonPv = balloonPayment * factor;
    return annuityPv + balloonPv;
}

/**
 * Dynamic-bracket bisection solver for the exact monthly effective rate r_m
 * satisfying PV(monthlyInstallment, balloonPayment, months, r_m) = netDisbursed.
 */
export function solveEffectiveMonthlyApr(
    monthlyInstallment: number,
    balloonPayment: number,
    months: number,
    netDisbursed: number
): number {
    if (netDisbursed <= 0 || months <= 0) return 0;
    const pv0 = monthlyInstallment * months + balloonPayment;
    if (pv0 <= netDisbursed + 1e-9) return 0;

    let lo = 0;
    let hi = 0.1;
    for (
        let i = 0;
        i < 30 && computeLeasePresentValue(monthlyInstallment, balloonPayment, months, hi) > netDisbursed;
        i++
    ) {
        hi *= 2;
    }

    for (let iter = 0; iter < 100; iter++) {
        const mid = (lo + hi) / 2;
        if (hi - lo < 1e-13) break;
        const pvMid = computeLeasePresentValue(monthlyInstallment, balloonPayment, months, mid);
        if (pvMid > netDisbursed) {
            lo = mid;
        } else {
            hi = mid;
        }
    }

    return (lo + hi) / 2;
}

function invalidResult(rateType: CarLeaseRateType, errorAr: string): SaudiCarLeaseResult {
    return {
        valid: false,
        errorAr,
        rateType,
        carPrice: 0,
        downPayment: 0,
        downPaymentPct: 0,
        balloonPayment: 0,
        balloonPct: 0,
        financedAmount: 0,
        principalAmortized: 0,
        years: 0,
        months: 0,
        monthlyPrincipal: 0,
        monthlyProfit: 0,
        monthlyInsurance: 0,
        monthlyInstallment: 0,
        monthlyInstallmentRaw: 0,
        totalInstallments: 0,
        totalProfit: 0,
        totalInsurance: 0,
        adminFees: 0,
        samaMaxAdminFee: 0,
        adminFeesExceedsSamaCap: false,
        totalPaid: 0,
        totalExtraCost: 0,
        effectiveAprPct: 0,
        effectiveEarPct: 0,
        effectiveMonthlyRate: 0,
        tafqeetMonthlyAr: '',
        tafqeetTotalAr: '',
        schedule: [],
    };
}

/**
 * Saudi Car Lease-to-Own (التأجير التمويلي للسيارات) calculator supporting both flat and reducing
 * profit rates, percent/SAR down & balloon payments, comprehensive insurance, SAMA admin fee cap,
 * exact bisection APR/EAR, and exact halala-reconciled yearly schedule.
 */
export function calculateSaudiCarLease(input: SaudiCarLeaseInput): SaudiCarLeaseResult {
    const rateType: CarLeaseRateType = input.rateType === 'reducing' ? 'reducing' : 'flat';

    const nums = [
        input.carPrice,
        input.downPaymentValue,
        input.balloonValue,
        input.years,
        input.annualProfitRate,
        input.annualInsuranceRate,
        input.adminFees,
    ];
    if (nums.some((x) => !Number.isFinite(x))) {
        return invalidResult(rateType, 'يرجى إدخال قيم رقمية صحيحة في جميع الحقول');
    }

    if (input.carPrice <= 0 || input.carPrice > 100_000_000) {
        return invalidResult(rateType, 'يرجى إدخال سعر سيارة صحيح أكبر من الصفر');
    }

    const months = Math.round(input.years * 12);
    if (input.years < 0.5 || input.years > 10 || months < 1) {
        return invalidResult(rateType, 'مدة التأجير يجب أن تكون بين 6 أشهر و10 سنوات');
    }

    if (input.downPaymentValue < 0 || input.balloonValue < 0) {
        return invalidResult(rateType, 'الدفعة الأولى والأخيرة لا يمكن أن تكونا سالبتين');
    }

    if (
        (input.downPaymentMode === 'percent' && input.downPaymentValue >= 100) ||
        (input.balloonMode === 'percent' && input.balloonValue >= 100)
    ) {
        return invalidResult(rateType, 'النسبة المئوية للدفعة يجب أن تكون أقل من 100%');
    }

    if (input.annualProfitRate < 0 || input.annualProfitRate > 100) {
        return invalidResult(rateType, 'هامش الربح السنوي يجب أن يكون بين 0% و100%');
    }

    if (input.annualInsuranceRate < 0 || input.annualInsuranceRate > 50) {
        return invalidResult(rateType, 'نسبة التأمين الشامل يجب أن تكون بين 0% و50%');
    }

    if (input.adminFees < 0) {
        return invalidResult(rateType, 'الرسوم الإدارية لا يمكن أن تكون سالبة');
    }

    const carPrice = round2(input.carPrice);
    const downPayment =
        input.downPaymentMode === 'percent'
            ? round2((carPrice * input.downPaymentValue) / 100)
            : round2(input.downPaymentValue);
    const balloonPayment =
        input.balloonMode === 'percent'
            ? round2((carPrice * input.balloonValue) / 100)
            : round2(input.balloonValue);

    if (downPayment >= carPrice) {
        return invalidResult(rateType, 'الدفعة الأولى يجب أن تكون أقل من سعر السيارة');
    }

    if (downPayment + balloonPayment >= carPrice) {
        return invalidResult(
            rateType,
            'مجموع الدفعة الأولى والدفعة الأخيرة (البالون) يجب أن يكون أقل من سعر السيارة'
        );
    }

    const financedAmount = round2(carPrice - downPayment);
    const adminFees = round2(input.adminFees);
    if (adminFees >= financedAmount) {
        return invalidResult(rateType, 'الرسوم الإدارية يجب أن تكون أقل من مبلغ التمويل');
    }

    const principalAmortized = round2(financedAmount - balloonPayment);
    const effectiveYears = months / 12;

    const totalInsurance = round2(carPrice * (input.annualInsuranceRate / 100) * effectiveYears);
    const monthlyInsuranceRaw = totalInsurance / months;

    let totalProfit = 0;
    let monthlyFinRaw = 0;
    const rMonthly = input.annualProfitRate / 100 / 12;

    if (rateType === 'flat') {
        totalProfit = round2(financedAmount * (input.annualProfitRate / 100) * effectiveYears);
    } else {
        monthlyFinRaw =
            rMonthly === 0
                ? principalAmortized / months
                : (principalAmortized * rMonthly) / (1 - Math.pow(1 + rMonthly, -months)) +
                  balloonPayment * rMonthly;
        totalProfit = round2(Math.max(0, monthlyFinRaw * months + balloonPayment - financedAmount));
    }

    const totalInstallments = round2(principalAmortized + totalProfit + totalInsurance);
    const monthlyInstallmentRaw = totalInstallments / months;
    const monthlyInstallment = round2(monthlyInstallmentRaw);
    const monthlyPrincipal = round2(principalAmortized / months);
    const monthlyProfit = round2(totalProfit / months);
    const monthlyInsurance = round2(totalInsurance / months);

    const totalPaid = round2(downPayment + totalInstallments + balloonPayment + adminFees);
    const totalExtraCost = round2(totalPaid - carPrice);

    const samaMaxAdminFee = calculateSamaMaxAdminFee(financedAmount);
    const adminFeesExceedsSamaCap = adminFees > samaMaxAdminFee + 0.005;

    const netDisbursed = financedAmount - adminFees;
    const effectiveMonthlyRate = solveEffectiveMonthlyApr(
        monthlyInstallmentRaw,
        balloonPayment,
        months,
        netDisbursed
    );
    const effectiveAprPct = round2(effectiveMonthlyRate * 12 * 100);
    const effectiveEarPct = round2((Math.pow(1 + effectiveMonthlyRate, 12) - 1) * 100);

    // Telescoping yearly schedule guaranteeing exact halala sums
    const totalYearsCount = Math.ceil(months / 12);
    const schedule: CarLeaseYearRow[] = [];

    if (rateType === 'flat') {
        let prevCumP = 0;
        let prevCumProfit = 0;
        let prevCumIns = 0;

        for (let y = 1; y <= totalYearsCount; y++) {
            const startM = (y - 1) * 12 + 1;
            const endM = Math.min(y * 12, months);
            const monthsInYear = endM - startM + 1;

            const cumP = endM === months ? principalAmortized : round2((principalAmortized * endM) / months);
            const cumProfit = endM === months ? totalProfit : round2((totalProfit * endM) / months);
            const cumIns = endM === months ? totalInsurance : round2((totalInsurance * endM) / months);

            const principalPaid = round2(cumP - prevCumP);
            const profitPaid = round2(cumProfit - prevCumProfit);
            const insurancePaid = round2(cumIns - prevCumIns);
            const totalYearlyPaid = round2(principalPaid + profitPaid + insurancePaid);
            const remainingBalance = endM === months ? balloonPayment : round2(financedAmount - cumP);

            schedule.push({
                year: y,
                monthsInYear,
                principalPaid,
                profitPaid,
                insurancePaid,
                totalYearlyPaid,
                remainingBalance,
            });

            prevCumP = cumP;
            prevCumProfit = cumProfit;
            prevCumIns = cumIns;
        }
    } else {
        let bal = financedAmount;
        let accP = 0;
        let accProfit = 0;
        let accIns = 0;
        let prevCumP = 0;
        let prevCumProfit = 0;
        let prevCumIns = 0;

        for (let y = 1; y <= totalYearsCount; y++) {
            const startM = (y - 1) * 12 + 1;
            const endM = Math.min(y * 12, months);
            const monthsInYear = endM - startM + 1;

            for (let m = startM; m <= endM; m++) {
                const mProfit = bal * rMonthly;
                const mPrincipal = m === months ? bal - balloonPayment : monthlyFinRaw - mProfit;
                bal = m === months ? balloonPayment : bal - mPrincipal;
                accP += mPrincipal;
                accProfit += mProfit;
                accIns += monthlyInsuranceRaw;
            }

            const cumP = endM === months ? principalAmortized : round2(accP);
            const cumProfit = endM === months ? totalProfit : round2(accProfit);
            const cumIns = endM === months ? totalInsurance : round2(accIns);

            const principalPaid = round2(cumP - prevCumP);
            const profitPaid = round2(cumProfit - prevCumProfit);
            const insurancePaid = round2(cumIns - prevCumIns);
            const totalYearlyPaid = round2(principalPaid + profitPaid + insurancePaid);
            const remainingBalance = endM === months ? balloonPayment : round2(bal);

            schedule.push({
                year: y,
                monthsInYear,
                principalPaid,
                profitPaid,
                insurancePaid,
                totalYearlyPaid,
                remainingBalance,
            });

            prevCumP = cumP;
            prevCumProfit = cumProfit;
            prevCumIns = cumIns;
        }
    }

    return {
        valid: true,
        rateType,
        carPrice,
        downPayment,
        downPaymentPct: round2((downPayment / carPrice) * 100),
        balloonPayment,
        balloonPct: round2((balloonPayment / carPrice) * 100),
        financedAmount,
        principalAmortized,
        years: round2(effectiveYears),
        months,
        monthlyPrincipal,
        monthlyProfit,
        monthlyInsurance,
        monthlyInstallment,
        monthlyInstallmentRaw,
        totalInstallments,
        totalProfit,
        totalInsurance,
        adminFees,
        samaMaxAdminFee,
        adminFeesExceedsSamaCap,
        totalPaid,
        totalExtraCost,
        effectiveAprPct,
        effectiveEarPct,
        effectiveMonthlyRate,
        tafqeetMonthlyAr: tafqeet(monthlyInstallment, { currency: 'SAR' }),
        tafqeetTotalAr: tafqeet(totalPaid, { currency: 'SAR' }),
        schedule,
    };
}
