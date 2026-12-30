import {
    calculateInvoiceTotals,
    tafqeet,
    type ComputedInvoiceLine,
    type InvoiceLineItem,
    type InvoiceTotalsResult,
    type TafqeetCurrencyCode,
} from './saudi';
import { gregorianIsoToHijri } from './hijri';

export type VoucherDocKind = 'quotation' | 'receipt_voucher' | 'payment_voucher';
export type VoucherPaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'mada' | 'other';
export type VoucherCurrency = Exclude<TafqeetCurrencyCode, 'NONE'>;

export const VOUCHER_DOC_META: Record<
    VoucherDocKind,
    {
        ar: string;
        en: string;
        prefix: string;
        partyLabelAr: string;
        partyActionAr: string;
        accentHex: string;
    }
> = {
    quotation: {
        ar: 'عرض سعر',
        en: 'QUOTATION',
        prefix: 'QT',
        partyLabelAr: 'مقدّم إلى العميل / الجهة',
        partyActionAr: 'بيانات العميل',
        accentHex: '#0D9488',
    },
    receipt_voucher: {
        ar: 'سند قبض',
        en: 'RECEIPT VOUCHER',
        prefix: 'RV',
        partyLabelAr: 'استلمنا من السيد / السادة',
        partyActionAr: 'الدافع / المودع',
        accentHex: '#0F766E',
    },
    payment_voucher: {
        ar: 'سند صرف',
        en: 'PAYMENT VOUCHER',
        prefix: 'PV',
        partyLabelAr: 'يُصرف لأمر السيد / السادة',
        partyActionAr: 'المستفيد',
        accentHex: '#1D4ED8',
    },
};

export const VOUCHER_PAYMENT_METHOD_LABELS: Record<VoucherPaymentMethod, { ar: string; en: string }> = {
    bank_transfer: { ar: 'تحويل بنكي', en: 'Bank Transfer' },
    mada: { ar: 'بطاقة مدى / شبكة', en: 'Mada / POS' },
    cash: { ar: 'نقداً', en: 'Cash' },
    cheque: { ar: 'شيك', en: 'Cheque' },
    other: { ar: 'أخرى', en: 'Other' },
};

export const VOUCHER_CURRENCY_LABELS: Record<VoucherCurrency, { symbolAr: string; code: string; decimals: number }> = {
    SAR: { symbolAr: 'ر.س', code: 'SAR', decimals: 2 },
    AED: { symbolAr: 'د.إ', code: 'AED', decimals: 2 },
    KWD: { symbolAr: 'د.ك', code: 'KWD', decimals: 3 },
    USD: { symbolAr: '$', code: 'USD', decimals: 2 },
};

export interface QuoteReceiptInput {
    docKind: VoucherDocKind;
    docNumber: string;
    issueDateIso: string;
    validUntilIso?: string;
    currency: VoucherCurrency;
    companyName: string;
    companyCr?: string;
    companyVat?: string;
    companyPhone?: string;
    companyAddress?: string;
    partyName: string;
    partyContact?: string;
    partyIdOrVat?: string;
    // Quotation fields
    includeVat: boolean;
    vatRate?: number;
    items: InvoiceLineItem[];
    // Voucher fields
    voucherAmount: number;
    paymentMethod: VoucherPaymentMethod;
    paymentReference?: string;
    purpose: string;
    notes?: string;
    accountantName?: string;
    receiverName?: string;
    managerName?: string;
    logoDataUrl?: string;
}

export interface QuoteReceiptSummary {
    valid: boolean;
    errorAr?: string;
    docKind: VoucherDocKind;
    currency: VoucherCurrency;
    currencySymbolAr: string;
    amount: number;
    tafqeetAr: string;
    issueDateHijri: string;
    validUntilHijri: string;
    totals: InvoiceTotalsResult | null;
    lines: ComputedInvoiceLine[];
}

export function formatVoucherAmount(amount: number, currency: VoucherCurrency): string {
    const decimals = VOUCHER_CURRENCY_LABELS[currency].decimals;
    return amount.toLocaleString('en-US', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    });
}

export function computeQuoteReceiptSummary(input: QuoteReceiptInput): QuoteReceiptSummary {
    const currencyInfo = VOUCHER_CURRENCY_LABELS[input.currency];
    const issueDateHijri = gregorianIsoToHijri(input.issueDateIso)?.hijriFormattedAr ?? '';
    const validUntilHijri = input.validUntilIso
        ? gregorianIsoToHijri(input.validUntilIso)?.hijriFormattedAr ?? ''
        : '';

    if (input.docKind === 'quotation') {
        const totals = calculateInvoiceTotals(input.items, {
            includeVat: input.includeVat,
            vatRate: input.vatRate ?? 15,
        });
        const isValidQuotation =
            totals.valid !== false &&
            totals.lines.length > 0 &&
            Number.isFinite(totals.grandTotal) &&
            totals.grandTotal >= 0 &&
            totals.grandTotal <= 999_999_999_999_999;

        if (!isValidQuotation) {
            return {
                valid: false,
                errorAr:
                    totals.lines.length === 0
                        ? 'يرجى إضافة بند واحد على الأقل لعرض السعر'
                        : totals.error || 'تتجاوز القيم المدخلة الحد الأقصى المدعوم لعرض السعر',
                docKind: input.docKind,
                currency: input.currency,
                currencySymbolAr: currencyInfo.symbolAr,
                amount: 0,
                tafqeetAr: '',
                issueDateHijri,
                validUntilHijri,
                totals: null,
                lines: [],
            };
        }

        const tafqeetAr =
            totals.grandTotal > 0
                ? tafqeet(totals.grandTotal, { currency: input.currency, includeSuffix: true })
                : '';
        return {
            valid: true,
            docKind: input.docKind,
            currency: input.currency,
            currencySymbolAr: currencyInfo.symbolAr,
            amount: totals.grandTotal,
            tafqeetAr,
            issueDateHijri,
            validUntilHijri,
            totals,
            lines: totals.lines,
        };
    }

    const factor = input.currency === 'KWD' ? 1000 : 100;
    const safeAmount = Number.isFinite(input.voucherAmount)
        ? Math.round(input.voucherAmount * factor) / factor
        : 0;

    if (
        !Number.isFinite(input.voucherAmount) ||
        input.voucherAmount <= 0 ||
        safeAmount <= 0 ||
        input.voucherAmount > 999_999_999_999_999
    ) {
        return {
            valid: false,
            errorAr: 'يرجى إدخال مبلغ صحيح أكبر من صفر',
            docKind: input.docKind,
            currency: input.currency,
            currencySymbolAr: currencyInfo.symbolAr,
            amount: 0,
            tafqeetAr: '',
            issueDateHijri,
            validUntilHijri,
            totals: null,
            lines: [],
        };
    }

    const tafqeetAr = tafqeet(safeAmount, { currency: input.currency, includeSuffix: true });

    return {
        valid: true,
        docKind: input.docKind,
        currency: input.currency,
        currencySymbolAr: currencyInfo.symbolAr,
        amount: safeAmount,
        tafqeetAr,
        issueDateHijri,
        validUntilHijri,
        totals: null,
        lines: [],
    };
}

export function formatQuoteReceiptWhatsApp(input: QuoteReceiptInput, summary: QuoteReceiptSummary): string {
    const meta = VOUCHER_DOC_META[input.docKind];
    const lines: string[] = [];

    lines.push(`*${meta.ar} (${meta.en})* — ${input.docNumber || meta.prefix}`);
    if (input.companyName.trim()) {
        lines.push(`الجهة المُصدِرة: ${input.companyName.trim()}`);
    }
    if (input.partyName.trim()) {
        lines.push(`${meta.partyLabelAr}: ${input.partyName.trim()}`);
    }
    lines.push(
        `التاريخ: ${input.issueDateIso}${summary.issueDateHijri ? ` (${summary.issueDateHijri})` : ''}`
    );

    if (input.docKind === 'quotation' && summary.totals) {
        if (input.validUntilIso) {
            lines.push(`صلاحية العرض حتى: ${input.validUntilIso}`);
        }
        lines.push('');
        lines.push(`• عدد البنود: ${summary.lines.length}`);
        lines.push(
            `• المجموع قبل الضريبة: ${formatVoucherAmount(summary.totals.taxableSubtotal, input.currency)} ${summary.currencySymbolAr}`
        );
        if (input.includeVat) {
            lines.push(
                `• الضريبة (${summary.totals.vatRate}%): ${formatVoucherAmount(summary.totals.vatAmount, input.currency)} ${summary.currencySymbolAr}`
            );
        }
        lines.push(
            `*الإجمالي النهائي:* ${formatVoucherAmount(summary.amount, input.currency)} ${summary.currencySymbolAr}`
        );
    } else {
        lines.push('');
        lines.push(
            `*المبلغ:* ${formatVoucherAmount(summary.amount, input.currency)} ${summary.currencySymbolAr}`
        );
        lines.push(`• طريقة الدفع: ${VOUCHER_PAYMENT_METHOD_LABELS[input.paymentMethod].ar}`);
        if (input.paymentReference?.trim()) {
            lines.push(`• المرجع / البنك: ${input.paymentReference.trim()}`);
        }
        if (input.purpose.trim()) {
            lines.push(`• البيان: ${input.purpose.trim()}`);
        }
    }

    if (summary.tafqeetAr) {
        lines.push(`📝 ${summary.tafqeetAr}`);
    }

    lines.push('');
    lines.push('— عبر بوابة أدوات Ri88 | https://www.ri88.org');
    return lines.join('\n');
}
