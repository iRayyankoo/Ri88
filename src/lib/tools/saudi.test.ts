// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    calculateEOS,
    calculateInvoiceTotals,
    calculateSaudiEOS,
    calculateSaudiRett,
    calculateSaudiVacation,
    calculateVacation,
    generateSaudiIBAN,
    getSaudiUpcomingEvents,
    parseSaudiIBAN,
    tafqeet,
    validateSAIBAN,
} from './saudi';

describe('Saudi Labor Law End-of-Service (saudi-eos)', () => {
    it('calculates Art. 84 employer termination accurately across years brackets', () => {
        expect(calculateEOS(10000, 3, 'term')).toBe(15000);
        expect(calculateEOS(10000, 5, 'term')).toBe(25000);
        expect(calculateEOS(10000, 8, 'term')).toBe(55000);
        expect(calculateEOS(10000, 10, 'term')).toBe(75000);
    });

    it('applies Art. 85 resignation brackets accurately (0%, 1/3, 2/3, 100%)', () => {
        // < 2 years -> 0
        expect(calculateEOS(10000, 1.9, 'resign')).toBe(0);
        // 3 years -> 1/3 of 15,000 = 5,000
        expect(calculateEOS(10000, 3, 'resign')).toBe(5000);
        // 6 years -> 2/3 of (25,000 + 10,000 = 35,000) = 23,333.33
        expect(calculateEOS(10000, 6, 'resign')).toBe(23333.33);
        // 10 years -> 100% of 75,000 = 75,000
        expect(calculateEOS(10000, 10, 'resign')).toBe(75000);
    });

    it('handles Art. 80 (0%), Art. 81 (100%), and Art. 87 female marriage/childbirth (100%)', () => {
        const art80 = calculateSaudiEOS({
            salary: 12000,
            mode: 'manual',
            years: 8,
            reason: 'art80_cause',
        });
        expect(art80.valid).toBe(true);
        expect(art80.multiplier).toBe(0);
        expect(art80.netReward).toBe(0);

        const art81 = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 1,
            months: 6,
            reason: 'art81_breach',
        });
        expect(art81.multiplier).toBe(1);
        expect(art81.netReward).toBe(7500);

        const art87 = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 1,
            months: 6,
            reason: 'art87_female',
        });
        expect(art87.multiplier).toBe(1);
        expect(art87.netReward).toBe(7500);
        expect(art87.tafqeetAr).toContain('سبعة آلاف وخمسمائة');
    });

    it('computes exact Date Range pro-rata duration and rejects endDate <= startDate', () => {
        const res = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2021-01-01',
            endDate: '2023-01-01',
            reason: 'art84_employer',
        });
        expect(res.valid).toBe(true);
        expect(res.totalDays).toBe(730);
        expect(res.exactYears).toBe(2);
        expect(res.netReward).toBe(10000);

        const invalid = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2025-01-01',
            endDate: '2024-01-01',
            reason: 'art84_employer',
        });
        expect(invalid.valid).toBe(false);
        expect(invalid.error).toBeTruthy();
    });

    it('computes manual duration with years & months accurately', () => {
        const res = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 5,
            months: 6,
            days: 0,
            reason: 'art84_expiry',
        });
        expect(res.exactYears).toBe(5.5);
        expect(res.netReward).toBe(30000);
    });

    it('uses completed calendar years for Art. 85 resignation brackets in dates mode across leap years', () => {
        const under2 = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2020-01-01',
            endDate: '2021-12-31',
            reason: 'art85_resign',
        });
        expect(under2.years).toBe(1);
        expect(under2.multiplierPercent).toBe(0);
        expect(under2.netReward).toBe(0);

        const exact2 = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2020-01-01',
            endDate: '2022-01-01',
            reason: 'art85_resign',
        });
        expect(exact2.years).toBe(2);
        expect(exact2.multiplierPercent).toBe(33.33);

        const under5 = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2020-01-01',
            endDate: '2024-12-30',
            reason: 'art85_resign',
        });
        expect(under5.years).toBe(4);
        expect(under5.multiplierPercent).toBe(33.33);
        expect(under5.after5Amount).toBe(0);

        const under5Eve = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2020-01-01',
            endDate: '2024-12-31',
            reason: 'art85_resign',
        });
        expect(under5Eve.years).toBe(4);
        expect(under5Eve.multiplierPercent).toBe(33.33);
        expect(under5Eve.after5Amount).toBe(0);

        const exact5 = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2020-01-01',
            endDate: '2025-01-01',
            reason: 'art85_resign',
        });
        expect(exact5.years).toBe(5);
        expect(exact5.multiplierPercent).toBe(66.67);

        const under10 = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2016-01-01',
            endDate: '2025-12-29',
            reason: 'art85_resign',
        });
        expect(under10.years).toBe(9);
        expect(under10.multiplierPercent).toBe(66.67);

        const exact10 = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2016-01-01',
            endDate: '2026-01-01',
            reason: 'art85_resign',
        });
        expect(exact10.years).toBe(10);
        expect(exact10.multiplierPercent).toBe(100);
    });
});

describe('Complete Arabic Financial Tafqeet (saudi-tafqeet)', () => {
    it('handles 0 to trillions with zero stub text and accurate Arabic grammar', () => {
        const samples = [
            0, 1, 2, 3, 10, 11, 12, 15, 21, 99, 100, 200, 525, 1000, 2000, 3500, 10000, 100000,
            1000000, 2500000, 1000000000, 1000000000000,
        ];
        for (const n of samples) {
            const text = tafqeet(n);
            expect(text.length).toBeGreaterThan(5);
            expect(text).not.toContain('راجع المكتبة الكاملة');
        }

        expect(tafqeet(0)).toContain('صفر');
        expect(tafqeet(1)).toContain('ريال سعودي واحد');
        expect(tafqeet(2)).toContain('ريالان سعوديان');
        expect(tafqeet(1000)).toContain('ألف');
        expect(tafqeet(1000000)).toContain('مليون');
        expect(tafqeet(1000000000)).toContain('مليار');
        expect(tafqeet(1000000000000)).toContain('تريليون');
    });

    it('formats halalas with feminine agreement and floating-point carry-over', () => {
        expect(tafqeet(150.5)).toContain('خمسون هللة');
        expect(tafqeet(100.01)).toContain('هللة واحدة');
        expect(tafqeet(100.02)).toContain('هللتان');
        expect(tafqeet(100.05)).toContain('خمس هللات');
        // 19.999 rounds to 20.00 -> no 100 halalas bug!
        const carry = tafqeet(19.999);
        expect(carry).toContain('عشرون ريالاً سعودياً');
        expect(carry).not.toContain('هللة');

        const carryMid = tafqeet(100.995);
        expect(carryMid).toContain('مائة وواحد ريال سعودي');
        expect(carryMid).not.toContain('هلل');
    });

    it('avoids MAX_SAFE_INTEGER overflow in the trillion range without hallucinating halalas/fils', () => {
        const maxTrillion = tafqeet(999_999_999_999_999);
        expect(maxTrillion).toContain('تريليون');
        expect(maxTrillion).not.toContain('هلل');

        const withQuarter = tafqeet(100_000_000_000_000.25);
        expect(withQuarter).toContain('خمس وعشرون هللة');

        const kwdTrillion = tafqeet(99_999_999_999_999, { currency: 'KWD' });
        expect(kwdTrillion).toContain('ديناراً كويتياً');
        expect(kwdTrillion).not.toContain('فلس');
        expect(kwdTrillion).not.toContain('فلوس');

        const plainTrillion = tafqeet(999_999_999_999_999, { currency: 'NONE' });
        expect(plainTrillion).toContain('تريليون');
        expect(plainTrillion).not.toContain('فاصلة');
    });
});

describe('Saudi IBAN Validator & Generator (prod-iban)', () => {
    it('validates real Saudi IBAN and generates valid Mod-97-10 IBANs for SAMA banks', () => {
        const rajhi = parseSaudiIBAN('SA03 8000 0000 6080 1016 7519');
        expect(rajhi.valid).toBe(true);
        expect(rajhi.bankName).toContain('الراجحي');

        const snb = generateSaudiIBAN('10', '1234567890');
        expect(snb.valid).toBe(true);
        expect(snb.cleaned).toHaveLength(24);
        expect(snb.cleaned.startsWith('SA')).toBe(true);
        expect(validateSAIBAN(snb.cleaned)).toBe(true);
        expect(snb.bankName).toContain('الأهلي');

        const badBank = generateSaudiIBAN('9', '12345');
        expect(badBank.valid).toBe(false);
    });
});

describe('Saudi Vacation, Invoice Totals, RETT & Upcoming Events', () => {
    it('calculates Art. 109 vacation pay and UTC-safe return date without off-by-one drift', () => {
        const vac = calculateSaudiVacation({
            salary: 9000,
            days: 21,
            startDate: '2026-01-01',
            serviceYears: 'under5',
        });
        expect(vac.valid).toBe(true);
        expect(vac.vacationPay).toBe(6300);
        expect(vac.annualEntitlement).toBe(21);
        expect(vac.remainingBalance).toBe(0);
        expect(vac.returnDateIso).toBe('2026-01-22');
        expect(vac.returnDateHijriAr).toContain('هـ');

        const vac5Plus = calculateSaudiVacation({ salary: 9000, days: 10, serviceYears: '5plus' });
        expect(vac5Plus.annualEntitlement).toBe(30);
        expect(vac5Plus.remainingBalance).toBe(20);

        const legacy = calculateVacation(9000, 21, '2026-01-01');
        expect(legacy.amount).toBe(6300);
        expect(legacy.returnDate).toContain('22');

        // Year-boundary rollover: Dec 20, 2026 + 21 days -> Jan 10, 2027
        const yearRollover = calculateSaudiVacation({
            salary: 9000,
            days: 21,
            startDate: '2026-12-20',
            serviceYears: 'under5',
        });
        expect(yearRollover.valid).toBe(true);
        expect(yearRollover.returnDateIso).toBe('2027-01-10');
    });

    it('calculates multi-line invoice totals with discounts, 15% VAT, and quote zero-VAT mode', () => {
        const inv = calculateInvoiceTotals(
            [
                { id: '1', desc: 'تصميم', qty: 2, unitPrice: 500, discount: 100 },
                { id: '2', desc: 'استضافة', qty: 1, unitPrice: 200, discount: 0 },
            ],
            { includeVat: true, vatRate: 15 }
        );
        expect(inv.grossSubtotal).toBe(1200);
        expect(inv.totalDiscount).toBe(100);
        expect(inv.taxableSubtotal).toBe(1100);
        expect(inv.vatAmount).toBe(165);
        expect(inv.grandTotal).toBe(1265);
        expect(inv.tafqeetAr).toContain('ألف ومائتان');

        const quote = calculateInvoiceTotals(
            [{ id: '1', desc: 'استشارة', qty: 1, unitPrice: 1000, discount: 0 }],
            { includeVat: false }
        );
        expect(quote.vatAmount).toBe(0);
        expect(quote.grandTotal).toBe(1000);
    });

    it('calculates Saudi RETT 5% with first-home exemption up to 1,000,000 SAR and brokerage fees', () => {
        const exemptFull = calculateSaudiRett({
            propertyPrice: 800000,
            isFirstHome: true,
            includeBrokerage: false,
        });
        expect(exemptFull.taxDue).toBe(0);
        expect(exemptFull.exemptionAmount).toBe(40000);

        const exemptPartial = calculateSaudiRett({
            propertyPrice: 1200000,
            isFirstHome: true,
            includeBrokerage: true,
        });
        expect(exemptPartial.exemptionAmount).toBe(50000);
        expect(exemptPartial.taxDue).toBe(10000);
        expect(exemptPartial.brokerageFee).toBe(30000);
        expect(exemptPartial.brokerageVat).toBe(4500);
        expect(exemptPartial.totalPayable).toBe(1244500);

        const nonFirst = calculateSaudiRett({
            propertyPrice: 1200000,
            isFirstHome: false,
            includeBrokerage: false,
        });
        expect(nonFirst.taxDue).toBe(60000);
    });

    it('returns all 7 Saudi national & Islamic events sorted by nearest upcoming date', () => {
        const ref = new Date(2026, 1, 1, 0, 0, 0); // 1 Feb 2026
        const events = getSaudiUpcomingEvents(ref);
        expect(events).toHaveLength(7);
        // 1 Feb 2026 -> Ramadan 1447 (~18 Feb 2026) and Founding Day (22 Feb 2026) are both in Feb
        const founding = events.find((e) => e.id === 'founding-day');
        expect(founding?.gregorianIso).toBe('2026-02-22');
        expect(founding?.days).toBe(21);
        for (let i = 1; i < events.length; i++) {
            expect(events[i].totalMs).toBeGreaterThanOrEqual(events[i - 1].totalMs);
        }
    });

    it('Tier 5: guards extreme vacation day offsets, NaN VAT rates, negative-zero tafqeet, and manual EOSB consistency', () => {
        // Bug 1: Extreme vacation days must never throw Invalid Date in gregorianToHijri
        const extremeVac = calculateSaudiVacation({
            salary: 9000,
            days: 100_000_000,
            startDate: '2026-01-01',
        });
        expect(extremeVac.valid).toBe(true);
        expect(Number.isFinite(extremeVac.vacationPay)).toBe(true);
        expect(extremeVac.returnDateIso).toBeNull();
        expect(extremeVac.returnDateHijriAr).toBeNull();

        // Bug 7: Manual EOSB 1y 11m 30d must NEVER claim years=2 while rejecting as <2 years
        const near2 = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 1,
            months: 11,
            days: 30,
            reason: 'art85_resign',
        });
        expect(near2.valid).toBe(true);
        expect(near2.exactYears).toBeLessThan(2);
        expect(near2.years).toBe(1);
        expect(near2.months).toBe(11);
        expect(near2.days).toBe(30);
        expect(near2.multiplier).toBe(0);

        // Bug 7: Fractional years (1.5) normalize cleanly to 1 year 6 months
        const fracYear = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 1.5,
            months: 0,
            days: 0,
            reason: 'art84_employer',
        });
        expect(fracYear.years).toBe(1);
        expect(fracYear.months).toBe(6);
        expect(fracYear.days).toBe(0);

        // Bug 8: tafqeet(-0.001) must never emit "سالب صفر"
        expect(tafqeet(-0.001)).toBe('صفر ريال سعودي فقط لا غير');
        expect(tafqeet(-0.001)).not.toContain('سالب');
        expect(tafqeet(-0.001, { currency: 'NONE' })).toBe('صفر');
        expect(tafqeet(-0.05)).toContain('سالب');

        // Bug 8: calculateInvoiceTotals guards NaN vatRate cleanly
        const nanVat = calculateInvoiceTotals(
            [{ id: '1', desc: 'خدمة', qty: 1, unitPrice: 100, discount: 0 }],
            { includeVat: true, vatRate: Number.NaN }
        );
        expect(Number.isFinite(nanVat.vatRate)).toBe(true);
        expect(nanVat.vatRate).toBe(15);
        expect(nanVat.vatAmount).toBe(15);
        expect(nanVat.grandTotal).toBe(115);
    });
});

describe('M2 — Saudi Labor Law 2025-2027 Updates (Art. 53, Art. 75, Art. 113, Art. 151)', () => {
    it('supports Art. 53 180-day probation reason, withinProbationWindow flag, notice guidance, and yearlyProjection', () => {
        const prob = calculateSaudiEOS({
            salary: 12000,
            mode: 'manual',
            years: 0,
            months: 5,
            days: 0,
            reason: 'art53_probation',
        });
        expect(prob.valid).toBe(true);
        expect(prob.netReward).toBe(0);
        expect(prob.multiplier).toBe(0);
        expect(prob.withinProbationWindow).toBe(true);
        expect(prob.legalArticleAr).toContain('53');
        expect(prob.noticePeriodDays).toEqual({ employeeNotice: 0, employerNotice: 0 });
        expect(prob.yearlyProjection.length).toBeGreaterThan(0);

        // Non-probation reason with <= 180 days still calculates reward while flagging withinProbationWindow
        const shortEmp = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 0,
            months: 0,
            days: 180,
            reason: 'art84_employer',
        });
        expect(shortEmp.withinProbationWindow).toBe(true);
        expect(shortEmp.netReward).toBeGreaterThan(0);
        expect(shortEmp.noticePeriodDays).toEqual({ employeeNotice: 30, employerNotice: 60 });
        expect(shortEmp.noticeGuidanceAr).toContain('75');

        // 7-year resignation yearly projection matches Art. 85 milestones
        const resign7 = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 7,
            months: 0,
            days: 0,
            reason: 'art85_resign',
        });
        expect(resign7.withinProbationWindow).toBe(false);
        expect(resign7.yearlyProjection).toHaveLength(7);
        expect(resign7.yearlyProjection[0].cumulativeNet).toBe(0); // year 1: <2y -> 0%
        expect(resign7.yearlyProjection[2].cumulativeNet).toBe(5000); // year 3: 1/3 of 15,000
        expect(resign7.yearlyProjection[6].cumulativeNet).toBe(resign7.netReward);
    });

    it('supports all 7 Saudi Labor Law statutory leave types including Art. 151 12-week maternity & Art. 113 sibling bereavement', () => {
        const mat = calculateSaudiVacation({
            salary: 9000,
            days: 84,
            startDate: '2027-01-01',
            leaveType: 'maternity',
        });
        expect(mat.valid).toBe(true);
        expect(mat.leaveType).toBe('maternity');
        expect(mat.statutoryDays).toBe(84);
        expect(mat.vacationPay).toBe(25200);
        expect(mat.remainingBalance).toBe(0);
        expect(mat.legalArticleAr).toContain('151');
        expect(mat.returnDateIso).toBe('2027-03-26');

        const sibling = calculateSaudiVacation({
            salary: 9000,
            days: 3,
            startDate: '2027-02-01',
            leaveType: 'bereavement_sibling',
        });
        expect(sibling.statutoryDays).toBe(3);
        expect(sibling.vacationPay).toBe(900);
        expect(sibling.legalArticleAr).toContain('113');

        const marriage = calculateSaudiVacation({ salary: 9000, days: 5, leaveType: 'marriage' });
        expect(marriage.statutoryDays).toBe(5);
        expect(marriage.remainingBalance).toBe(0);

        const paternity = calculateSaudiVacation({ salary: 9000, days: 3, leaveType: 'paternity' });
        expect(paternity.statutoryDays).toBe(3);

        const close = calculateSaudiVacation({ salary: 9000, days: 5, leaveType: 'bereavement_close' });
        expect(close.statutoryDays).toBe(5);

        const encash = calculateSaudiVacation({
            salary: 9000,
            days: 15,
            startDate: '2027-01-01',
            leaveType: 'encashment',
        });
        expect(encash.valid).toBe(true);
        expect(encash.vacationPay).toBe(4500);
        expect(encash.remainingBalance).toBe(0);
        expect(encash.returnDateIso).toBeNull();
        expect(encash.legalArticleAr).toContain('111');
    });

    it('reconciles calculateSaudiEOS yearlyProjection terminal point with exact netReward across leap years', () => {
        const leapCases: Array<{
            startDate: string;
            endDate: string;
            reason: 'art85_resign' | 'art84_employer';
            expectedNet: number;
        }> = [
            { startDate: '2024-01-01', endDate: '2025-12-31', reason: 'art85_resign', expectedNet: 0 },
            { startDate: '2021-01-01', endDate: '2025-12-31', reason: 'art85_resign', expectedNet: 8333.33 },
            { startDate: '2016-01-01', endDate: '2025-12-31', reason: 'art85_resign', expectedNet: 50036.53 },
            { startDate: '2020-01-01', endDate: '2025-01-01', reason: 'art84_employer', expectedNet: 25054.79 },
        ];

        for (const c of leapCases) {
            const res = calculateSaudiEOS({
                salary: 10000,
                mode: 'dates',
                startDate: c.startDate,
                endDate: c.endDate,
                reason: c.reason,
            });
            expect(res.valid).toBe(true);
            expect(res.netReward).toBe(c.expectedNet);
            expect(res.yearlyProjection.length).toBeGreaterThan(0);
            const last = res.yearlyProjection[res.yearlyProjection.length - 1];
            expect(last.cumulativeNet).toBe(res.netReward);
            expect(last.cumulativeBase).toBe(res.baseReward);
        }
    });

    it('Tier 5: enforces Art. 53 180-day probation cap (180d valid vs 181d/5y rejected) and guards 1e307 overflow in EOS & invoices', () => {
        const at180 = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 0,
            months: 0,
            days: 180,
            reason: 'art53_probation',
        });
        expect(at180.valid).toBe(true);
        expect(at180.withinProbationWindow).toBe(true);
        expect(at180.netReward).toBe(0);

        const at181 = calculateSaudiEOS({
            salary: 10000,
            mode: 'manual',
            years: 0,
            months: 0,
            days: 181,
            reason: 'art53_probation',
        });
        expect(at181.valid).toBe(false);
        expect(at181.error).toContain('180');

        const fiveYearsProb = calculateSaudiEOS({
            salary: 10000,
            mode: 'dates',
            startDate: '2022-01-01',
            endDate: '2027-01-01',
            reason: 'art53_probation',
        });
        expect(fiveYearsProb.valid).toBe(false);
        expect(fiveYearsProb.error).toContain('53');

        const eosOverflow = calculateSaudiEOS({
            salary: 1e307,
            mode: 'manual',
            years: 5,
            months: 0,
            days: 0,
            reason: 'art84_employer',
        });
        expect(eosOverflow.valid).toBe(false);
        expect(Number.isFinite(eosOverflow.netReward)).toBe(true);

        const invOverflow = calculateInvoiceTotals(
            [{ id: '1', desc: 'بند ضخم', qty: 1e307, unitPrice: 100, discount: 0 }],
            { includeVat: true, vatRate: 15 }
        );
        expect(invOverflow.valid).toBe(false);
        expect(Number.isFinite(invOverflow.grandTotal)).toBe(true);
        expect(invOverflow.grandTotal).toBe(0);

        const rettOverflow = calculateSaudiRett({
            propertyPrice: 1e307,
            isFirstHome: true,
            includeBrokerage: true,
        });
        expect(rettOverflow.valid).toBe(false);
        expect(rettOverflow.error).toBeTruthy();
        expect(Number.isFinite(rettOverflow.totalPayable)).toBe(true);
        expect(rettOverflow.totalPayable).toBe(0);
    });
});

