// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
    computeQuoteReceiptSummary,
    formatQuoteReceiptWhatsApp,
    formatVoucherAmount,
    type QuoteReceiptInput,
} from './saudiQuoteReceipt';

function makeBaseInput(overrides: Partial<QuoteReceiptInput> = {}): QuoteReceiptInput {
    return {
        docKind: 'receipt_voucher',
        docNumber: 'RV-2027-001',
        issueDateIso: '2027-01-15',
        currency: 'SAR',
        companyName: 'شركة آفاق السعودية للتقنية',
        partyName: 'مؤسسة النجاح للتجارة',
        includeVat: true,
        vatRate: 15,
        items: [
            { id: '1', desc: 'تطوير موقع', qty: 1, unitPrice: 10000, discount: 0 },
            { id: '2', desc: 'دعم فني', qty: 2, unitPrice: 1000, discount: 500 },
        ],
        voucherAmount: 5250.5,
        paymentMethod: 'bank_transfer',
        paymentReference: 'مصرف الراجحي',
        purpose: 'دفعة مقدمة',
        ...overrides,
    };
}

describe('saudiQuoteReceipt pure engine', () => {
    it('computes Receipt Voucher & Payment Voucher with exact Arabic Tafqeet and Hijri date', () => {
        const rvInput = makeBaseInput({ docKind: 'receipt_voucher', voucherAmount: 5250.5 });
        const rv = computeQuoteReceiptSummary(rvInput);
        expect(rv.valid).toBe(true);
        expect(rv.amount).toBe(5250.5);
        expect(rv.currencySymbolAr).toBe('ر.س');
        expect(rv.tafqeetAr).toContain('فقط لا غير');
        expect(rv.tafqeetAr).toContain('خمسون هللة');
        expect(rv.issueDateHijri.length).toBeGreaterThan(4);

        const pvInput = makeBaseInput({ docKind: 'payment_voucher', currency: 'KWD', voucherAmount: 120.375 });
        const pv = computeQuoteReceiptSummary(pvInput);
        expect(pv.valid).toBe(true);
        expect(pv.amount).toBe(120.375);
        expect(formatVoucherAmount(pv.amount, 'KWD')).toBe('120.375');
        expect(pv.tafqeetAr).toContain('فلس');

        const wa = formatQuoteReceiptWhatsApp(rvInput, rv);
        expect(wa).toContain('سند قبض');
        expect(wa).toContain('5,250.50 ر.س');
        expect(wa).toContain('تحويل بنكي');
        expect(wa).toContain('https://www.ri88.org');
        expect(wa).not.toContain(['ri88', 'info'].join('.'));
    });

    it('computes Quotation totals with 15% VAT and discounts accurately', () => {
        const qtInput = makeBaseInput({ docKind: 'quotation', docNumber: 'QT-2027-009' });
        const qt = computeQuoteReceiptSummary(qtInput);
        expect(qt.valid).toBe(true);
        expect(qt.totals).not.toBeNull();
        expect(qt.totals?.taxableSubtotal).toBe(11500); // 10000 + (2000 - 500)
        expect(qt.totals?.vatAmount).toBe(1725);
        expect(qt.amount).toBe(13225);
        expect(qt.tafqeetAr).toContain('فقط لا غير');

        const wa = formatQuoteReceiptWhatsApp(qtInput, qt);
        expect(wa).toContain('عرض سعر');
        expect(wa).toContain('13,225.00 ر.س');
    });

    it('rejects non-positive, sub-unit rounding-to-zero, NaN, or overflow voucher amounts cleanly', () => {
        expect(computeQuoteReceiptSummary(makeBaseInput({ voucherAmount: 0 })).valid).toBe(false);
        expect(computeQuoteReceiptSummary(makeBaseInput({ voucherAmount: -50 })).valid).toBe(false);
        expect(computeQuoteReceiptSummary(makeBaseInput({ voucherAmount: Number.NaN })).valid).toBe(false);
        expect(computeQuoteReceiptSummary(makeBaseInput({ docKind: 'quotation', items: [] })).valid).toBe(false);

        const subSar = computeQuoteReceiptSummary(makeBaseInput({ currency: 'SAR', voucherAmount: 0.004 }));
        expect(subSar.valid).toBe(false);
        expect(subSar.amount).toBe(0);
        expect(subSar.tafqeetAr).toBe('');

        const subKwd = computeQuoteReceiptSummary(
            makeBaseInput({ docKind: 'payment_voucher', currency: 'KWD', voucherAmount: 0.0004 })
        );
        expect(subKwd.valid).toBe(false);
        expect(subKwd.amount).toBe(0);
        expect(subKwd.tafqeetAr).toBe('');

        // Smallest valid currency units still succeed
        const minSar = computeQuoteReceiptSummary(makeBaseInput({ currency: 'SAR', voucherAmount: 0.005 }));
        expect(minSar.valid).toBe(true);
        expect(minSar.amount).toBe(0.01);

        const minKwd = computeQuoteReceiptSummary(makeBaseInput({ currency: 'KWD', voucherAmount: 0.001 }));
        expect(minKwd.valid).toBe(true);
        expect(minKwd.amount).toBe(0.001);

        // Explicit 0% VAT rate on quotation is honored without falling back to 15%
        const zeroVatQuote = computeQuoteReceiptSummary(
            makeBaseInput({ docKind: 'quotation', includeVat: true, vatRate: 0 })
        );
        expect(zeroVatQuote.valid).toBe(true);
        expect(zeroVatQuote.totals?.vatAmount).toBe(0);
        expect(zeroVatQuote.amount).toBe(11500);

        // Tier 5: Quotation qty=1e307 overflow must return valid:false with zero Infinity
        const hugeQuote = computeQuoteReceiptSummary(
            makeBaseInput({
                docKind: 'quotation',
                items: [{ id: 'big', desc: 'بند ضخم', qty: 1e307, unitPrice: 1000, discount: 0 }],
            })
        );
        expect(hugeQuote.valid).toBe(false);
        expect(hugeQuote.errorAr).toBeTruthy();
        expect(Number.isFinite(hugeQuote.amount)).toBe(true);
        expect(hugeQuote.amount).toBe(0);
        expect(hugeQuote.totals).toBeNull();
    });
});
