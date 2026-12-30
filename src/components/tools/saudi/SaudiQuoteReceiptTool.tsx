"use client";

import React, { useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import { useClientTodayIso } from '@/lib/tools/clientDate';
import type { InvoiceLineItem } from '@/lib/tools/saudi';
import {
    VOUCHER_CURRENCY_LABELS,
    VOUCHER_DOC_META,
    VOUCHER_PAYMENT_METHOD_LABELS,
    computeQuoteReceiptSummary,
    formatQuoteReceiptWhatsApp,
    formatVoucherAmount,
    type QuoteReceiptInput,
    type VoucherCurrency,
    type VoucherDocKind,
    type VoucherPaymentMethod,
} from '@/lib/tools/saudiQuoteReceipt';
import { sanitizeExportFilename } from '@/lib/tools/calculatorExport';
import { exportQuoteReceiptPdf } from './quoteReceiptPdf';
import {
    Copy,
    FileDown,
    ImagePlus,
    Loader2,
    Plus,
    Printer,
    Trash2,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const ALLOWED_LOGO_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function downloadBytes(bytes: Uint8Array, filename: string) {
    const safeCopy = new Uint8Array(bytes.byteLength);
    safeCopy.set(bytes);
    const blob = new Blob([safeCopy], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    try {
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
    } finally {
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export function SaudiQuoteReceiptTool() {
    const todayIso = useClientTodayIso();
    const yearStr = todayIso.slice(0, 4) || '2027';

    const [docKind, setDocKind] = useState<VoucherDocKind>('receipt_voucher');
    const [customDocNumber, setCustomDocNumber] = useState<string | null>(null);
    const [customIssueDate, setCustomIssueDate] = useState<string | null>(null);
    const [validUntilIso, setValidUntilIso] = useState('');
    const [currency, setCurrency] = useState<VoucherCurrency>('SAR');

    const [companyName, setCompanyName] = useState('شركة آفاق السعودية للتقنية');
    const [companyCr, setCompanyCr] = useState('1010554321');
    const [companyVat, setCompanyVat] = useState('310122393500003');
    const [companyPhone, setCompanyPhone] = useState('+966 11 456 7890');
    const [companyAddress, setCompanyAddress] = useState('الرياض — طريق الملك فهد');

    const [partyName, setPartyName] = useState('مؤسسة النجاح للتجارة');
    const [partyContact, setPartyContact] = useState('+966 55 987 6543');
    const [partyIdOrVat, setPartyIdOrVat] = useState('');

    // Quotation items
    const [includeVat, setIncludeVat] = useState(true);
    const [vatRate, setVatRate] = useState('15');
    const [items, setItems] = useState<InvoiceLineItem[]>([
        { id: 'item-1', desc: 'تصميم وتطوير منصة ويب متكاملة', qty: 1, unitPrice: 8500, discount: 0 },
        { id: 'item-2', desc: 'استضافة ودعم فني سنوي', qty: 1, unitPrice: 1500, discount: 0 },
    ]);

    // Voucher fields
    const [voucherAmount, setVoucherAmount] = useState('5250');
    const [paymentMethod, setPaymentMethod] = useState<VoucherPaymentMethod>('bank_transfer');
    const [paymentReference, setPaymentReference] = useState('مصرف الراجحي — حوالة رقم 849201');
    const [purpose, setPurpose] = useState('دفعة مقدمة مقابل عقد تطوير الموقع الإلكتروني وتوريد الخدمات الرقمية');
    const [notes, setNotes] = useState('هذا السند معتمد بعد التحصيل الفعلي في الحساب البنكي.');

    const [accountantName, setAccountantName] = useState('');
    const [receiverName, setReceiverName] = useState('');
    const [managerName, setManagerName] = useState('');
    const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(undefined);
    const [exporting, setExporting] = useState(false);

    const meta = VOUCHER_DOC_META[docKind];
    const docNumber = customDocNumber ?? `${meta.prefix}-${yearStr}-001`;
    const issueDateIso = customIssueDate ?? todayIso;

    const payloadInput = useMemo<QuoteReceiptInput>(() => {
        const parsedVatRate = parseFloat(vatRate);
        return {
            docKind,
            docNumber,
            issueDateIso,
            validUntilIso: validUntilIso || undefined,
            currency,
            companyName,
            companyCr,
            companyVat,
            companyPhone,
            companyAddress,
            partyName,
            partyContact,
            partyIdOrVat,
            includeVat,
            vatRate: Number.isFinite(parsedVatRate) ? parsedVatRate : 15,
            items,
            voucherAmount: parseFloat(voucherAmount) || 0,
            paymentMethod,
            paymentReference,
            purpose,
            notes,
            accountantName,
            receiverName,
            managerName,
            logoDataUrl,
        };
    }, [
            docKind,
            docNumber,
            issueDateIso,
            validUntilIso,
            currency,
            companyName,
            companyCr,
            companyVat,
            companyPhone,
            companyAddress,
            partyName,
            partyContact,
            partyIdOrVat,
            includeVat,
            vatRate,
            items,
            voucherAmount,
            paymentMethod,
            paymentReference,
            purpose,
            notes,
            accountantName,
            receiverName,
            managerName,
            logoDataUrl,
        ]
    );

    const summary = useMemo(() => computeQuoteReceiptSummary(payloadInput), [payloadInput]);

    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!ALLOWED_LOGO_MIMES.has(file.type)) {
            toast.error('يرجى اختيار صورة شعار بصيغة PNG أو JPG أو WebP فقط');
            return;
        }
        if (file.size > MAX_LOGO_BYTES) {
            toast.error('حجم الشعار يجب ألا يتجاوز 2 ميجابايت');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setLogoDataUrl(reader.result);
                toast.success('تم رفع شعار المنشأة بنجاح');
            }
        };
        reader.onerror = () => toast.error('تعذر قراءة ملف الشعار');
        reader.readAsDataURL(file);
    };

    const updateItem = (idx: number, patch: Partial<InvoiceLineItem>) => {
        setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
    };

    const addItem = () => {
        setItems((prev) => [
            ...prev,
            { id: `item-${Date.now()}`, desc: '', qty: 1, unitPrice: 0, discount: 0 },
        ]);
    };

    const removeItem = (idx: number) => {
        setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
    };

    const handleExportPdf = async () => {
        if (!summary.valid || exporting) return;
        setExporting(true);
        try {
            const pdfBytes = await exportQuoteReceiptPdf(payloadInput, summary);
            downloadBytes(pdfBytes, sanitizeExportFilename(docNumber, 'pdf'));
            toast.success(`تم تصدير ${meta.ar} بصيغة PDF بنجاح`);
        } catch {
            toast.error('تعذر تصدير المستند بصيغة PDF');
        } finally {
            setExporting(false);
        }
    };

    const handleCopySummary = async () => {
        try {
            await navigator.clipboard.writeText(formatQuoteReceiptWhatsApp(payloadInput, summary));
            toast.success('تم نسخ ملخص المستند بنجاح');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const previewPanel = (
        <div className="space-y-4">
            <style>{`
                @media print {
                    body * { visibility: hidden !important; }
                    #voucher-paper-preview, #voucher-paper-preview * { visibility: visible !important; }
                    #voucher-paper-preview {
                        position: fixed !important;
                        inset: 0 !important;
                        border: none !important;
                        border-radius: 0 !important;
                    }
                }
            `}</style>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <ToolButton
                    type="button"
                    size="sm"
                    data-testid="voucher-export-pdf"
                    onClick={handleExportPdf}
                    disabled={!summary.valid || exporting}
                    className="w-full"
                >
                    {exporting ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <FileDown className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>تحميل PDF عربي</span>
                </ToolButton>
                <ToolButton type="button" size="sm" variant="secondary" onClick={handleCopySummary} className="w-full">
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>نسخ الملخص</span>
                </ToolButton>
                <ToolButton type="button" size="sm" variant="secondary" onClick={() => window.print()} className="w-full">
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>طباعة</span>
                </ToolButton>
            </div>

            {!summary.valid && summary.errorAr && (
                <div
                    role="alert"
                    className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold"
                >
                    {summary.errorAr}
                </div>
            )}

            {/* Official White Paper Preview */}
            <div
                id="voucher-paper-preview"
                dir="rtl"
                className="rounded-2xl bg-white text-slate-900 border-2 shadow-sm overflow-hidden text-xs"
                style={{ borderColor: meta.accentHex }}
            >
                <div className="px-5 py-3 text-white flex items-center justify-between" style={{ backgroundColor: meta.accentHex }}>
                    <div>
                        <div className="text-base font-black">{meta.ar}</div>
                        <div className="text-[10px] tracking-widest opacity-85">{meta.en}</div>
                    </div>
                    <div className="text-left font-mono text-xs font-bold">{docNumber}</div>
                </div>

                <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
                        <div className="space-y-0.5">
                            <div className="text-sm font-black text-slate-900">{companyName || 'اسم المنشأة'}</div>
                            {companyCr && <div className="text-[11px] text-slate-500">س.ت: {companyCr}</div>}
                            {companyVat && <div className="text-[11px] text-slate-500">الرقم الضريبي: {companyVat}</div>}
                            {(companyPhone || companyAddress) && (
                                <div className="text-[11px] text-slate-500">
                                    {[companyPhone, companyAddress].filter(Boolean).join(' — ')}
                                </div>
                            )}
                        </div>
                        {logoDataUrl && (
                            <img src={logoDataUrl} alt="شعار المنشأة" className="max-h-14 max-w-[110px] object-contain" />
                        )}
                    </div>

                    <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div>
                            <div className="text-[10px] text-slate-500">التاريخ الميلادي</div>
                            <div className="font-mono font-bold text-slate-800">{issueDateIso}</div>
                        </div>
                        <div>
                            <div className="text-[10px] text-slate-500">التاريخ الهجري (أم القرى)</div>
                            <div className="font-bold text-slate-800">{summary.issueDateHijri || '—'}</div>
                        </div>
                    </div>

                    <div className="p-3 rounded-xl border border-slate-200 space-y-1">
                        <div className="text-[11px] font-bold text-slate-500">{meta.partyLabelAr}</div>
                        <div className="text-sm font-black text-slate-900">{partyName || '—'}</div>
                        {(partyContact || partyIdOrVat) && (
                            <div className="text-[11px] text-slate-500">
                                {[partyContact, partyIdOrVat].filter(Boolean).join(' • ')}
                            </div>
                        )}
                    </div>

                    {docKind === 'quotation' && summary.totals ? (
                        <div className="space-y-3">
                            <div className="border border-slate-200 rounded-xl overflow-hidden">
                                <table className="w-full text-[11px] text-right">
                                    <thead className="bg-slate-900 text-white">
                                        <tr>
                                            <th className="p-2">البند</th>
                                            <th className="p-2 text-center">الكمية</th>
                                            <th className="p-2 text-center">السعر</th>
                                            <th className="p-2 text-left">الإجمالي</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200">
                                        {summary.lines.map((line) => (
                                            <tr key={line.id}>
                                                <td className="p-2 font-semibold text-slate-800">{line.desc || '—'}</td>
                                                <td className="p-2 text-center font-mono">{line.qty}</td>
                                                <td className="p-2 text-center font-mono">
                                                    {formatVoucherAmount(line.unitPrice, currency)}
                                                </td>
                                                <td className="p-2 text-left font-mono font-bold">
                                                    {formatVoucherAmount(line.lineTotal, currency)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                                <div className="flex justify-between">
                                    <span className="text-slate-600">المجموع قبل الضريبة</span>
                                    <span className="font-mono font-bold">
                                        {formatVoucherAmount(summary.totals.taxableSubtotal, currency)} {summary.currencySymbolAr}
                                    </span>
                                </div>
                                {includeVat && (
                                    <div className="flex justify-between">
                                        <span className="text-slate-600">ضريبة القيمة المضافة ({summary.totals.vatRate}%)</span>
                                        <span className="font-mono font-bold">
                                            {formatVoucherAmount(summary.totals.vatAmount, currency)} {summary.currencySymbolAr}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between pt-1.5 border-t border-slate-200 text-sm font-black" style={{ color: meta.accentHex }}>
                                    <span>الإجمالي النهائي</span>
                                    <span className="font-mono">
                                        {formatVoucherAmount(summary.amount, currency)} {summary.currencySymbolAr}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div
                                className="p-4 rounded-xl text-center border-2"
                                style={{
                                    borderColor: meta.accentHex,
                                    backgroundColor: docKind === 'receipt_voucher' ? '#F0FDFA' : '#EFF6FF',
                                }}
                            >
                                <div className="text-[11px] font-bold text-slate-500">المبلغ رقماً</div>
                                <div className="text-2xl font-black font-mono mt-0.5" style={{ color: meta.accentHex }}>
                                    {formatVoucherAmount(summary.amount, currency)} {summary.currencySymbolAr}
                                </div>
                            </div>

                            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                                <div className="text-[11px] text-slate-500">طريقة الدفع</div>
                                <div className="font-bold text-slate-900">
                                    {VOUCHER_PAYMENT_METHOD_LABELS[paymentMethod].ar}
                                    {paymentReference ? ` — ${paymentReference}` : ''}
                                </div>
                            </div>

                            <div className="p-3 rounded-xl border border-slate-200 space-y-1">
                                <div className="text-[11px] text-slate-500">وذلك مقابل (البيان)</div>
                                <div className="font-semibold text-slate-800 whitespace-pre-line">{purpose || '—'}</div>
                            </div>
                        </div>
                    )}

                    {summary.tafqeetAr && (
                        <div
                            className="p-3 rounded-xl border text-center font-bold text-xs"
                            style={{
                                borderColor: meta.accentHex,
                                color: meta.accentHex,
                                backgroundColor: docKind === 'payment_voucher' ? '#EFF6FF' : '#F0FDFA',
                            }}
                        >
                            {summary.tafqeetAr}
                        </div>
                    )}

                    {docKind !== 'quotation' && (
                        <div className="grid grid-cols-3 gap-2 pt-4 text-center text-[11px] text-slate-500 border-t border-slate-200">
                            <div>
                                <div className="font-bold text-slate-800">المحاسب / المُعِدّ</div>
                                <div>{accountantName || '...............'}</div>
                            </div>
                            <div>
                                <div className="font-bold text-slate-800">المستلم</div>
                                <div>{receiverName || '...............'}</div>
                            </div>
                            <div>
                                <div className="font-bold text-slate-800">الاعتماد</div>
                                <div>{managerName || '...............'}</div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );

    return (
        <ToolShell results={previewPanel}>
            <div className="space-y-5">
                {/* Mode Switcher */}
                <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    {(['quotation', 'receipt_voucher', 'payment_voucher'] as VoucherDocKind[]).map((kind) => (
                        <button
                            key={kind}
                            type="button"
                            data-testid={`voucher-mode-${kind}`}
                            onClick={() => {
                                setDocKind(kind);
                                setCustomDocNumber(null);
                            }}
                            className={`py-2.5 px-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                                docKind === kind ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted'
                            }`}
                        >
                            {VOUCHER_DOC_META[kind].ar}
                        </button>
                    ))}
                </div>

                {/* Document Meta */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <ToolInputRow label="رقم المستند">
                        <ToolInput
                            dir="ltr"
                            value={docNumber}
                            onChange={(e) => setCustomDocNumber(e.target.value)}
                        />
                    </ToolInputRow>
                    <ToolInputRow label="تاريخ الإصدار">
                        <ToolInput
                            type="date"
                            value={issueDateIso}
                            onChange={(e) => setCustomIssueDate(e.target.value)}
                        />
                    </ToolInputRow>
                    <ToolInputRow label="العملة">
                        <ToolSelect
                            value={currency}
                            onChange={(e) => setCurrency(e.target.value as VoucherCurrency)}
                            title="العملة"
                        >
                            {(Object.keys(VOUCHER_CURRENCY_LABELS) as VoucherCurrency[]).map((c) => (
                                <option key={c} value={c}>
                                    {c} ({VOUCHER_CURRENCY_LABELS[c].symbolAr})
                                </option>
                            ))}
                        </ToolSelect>
                    </ToolInputRow>
                </div>

                {/* Company + Optional Logo */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-black text-brand-primary">بيانات الجهة المُصدِرة والشعار</h3>
                        <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-surface-raised border border-border-subtle hover:border-brand-primary cursor-pointer text-text-primary">
                                <ImagePlus className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                                <span>{logoDataUrl ? 'تغيير الشعار' : 'رفع شعار (PNG/JPG)'}</span>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={handleLogoUpload}
                                />
                            </label>
                            {logoDataUrl && (
                                <button
                                    type="button"
                                    onClick={() => setLogoDataUrl(undefined)}
                                    className="p-1.5 rounded-lg text-red-500 border border-border-subtle hover:bg-red-500/10 cursor-pointer"
                                    title="إزالة الشعار"
                                >
                                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="اسم الشركة / المؤسسة">
                            <ToolInput value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="رقم السجل التجاري (اختياري)">
                            <ToolInput dir="ltr" value={companyCr} onChange={(e) => setCompanyCr(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="الرقم الضريبي (اختياري)">
                            <ToolInput dir="ltr" value={companyVat} onChange={(e) => setCompanyVat(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="الهاتف / الجوال">
                            <ToolInput dir="ltr" value={companyPhone} onChange={(e) => setCompanyPhone(e.target.value)} />
                        </ToolInputRow>
                    </div>
                    <ToolInputRow label="العنوان">
                        <ToolInput value={companyAddress} onChange={(e) => setCompanyAddress(e.target.value)} />
                    </ToolInputRow>
                </div>

                {/* Counterparty */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">{meta.partyActionAr}</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <ToolInputRow label={meta.partyLabelAr}>
                            <ToolInput value={partyName} onChange={(e) => setPartyName(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="رقم التواصل (اختياري)">
                            <ToolInput dir="ltr" value={partyContact} onChange={(e) => setPartyContact(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="الرقم الضريبي / الهوية (اختياري)">
                            <ToolInput dir="ltr" value={partyIdOrVat} onChange={(e) => setPartyIdOrVat(e.target.value)} />
                        </ToolInputRow>
                    </div>
                </div>

                {/* Mode-Specific Details */}
                {docKind === 'quotation' ? (
                    <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-black text-brand-primary">بنود عرض السعر</h3>
                            <ToolButton type="button" size="sm" variant="secondary" onClick={addItem}>
                                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>إضافة بند</span>
                            </ToolButton>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <ToolInputRow label="صلاحية العرض حتى (اختياري)">
                                <ToolInput
                                    type="date"
                                    value={validUntilIso}
                                    onChange={(e) => setValidUntilIso(e.target.value)}
                                />
                            </ToolInputRow>
                            <div className="flex items-end gap-3">
                                <ToolCheckbox
                                    label="شامل ضريبة القيمة المضافة"
                                    checked={includeVat}
                                    onChange={setIncludeVat}
                                />
                                {includeVat && (
                                    <div className="w-24">
                                        <ToolInput
                                            type="number"
                                            min={0}
                                            max={100}
                                            dir="ltr"
                                            value={vatRate}
                                            onChange={(e) => setVatRate(e.target.value)}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>

                        {items.map((item, idx) => (
                            <div key={item.id} className="grid grid-cols-12 gap-2 items-center">
                                <div className="col-span-6">
                                    <ToolInput
                                        placeholder="وصف البند أو الخدمة"
                                        value={item.desc}
                                        onChange={(e) => updateItem(idx, { desc: e.target.value })}
                                    />
                                </div>
                                <div className="col-span-2">
                                    <ToolInput
                                        type="number"
                                        min={1}
                                        dir="ltr"
                                        value={item.qty}
                                        onChange={(e) =>
                                            updateItem(idx, { qty: parseFloat(e.target.value) || 0 })
                                        }
                                    />
                                </div>
                                <div className="col-span-3">
                                    <ToolInput
                                        type="number"
                                        min={0}
                                        step="any"
                                        dir="ltr"
                                        value={item.unitPrice}
                                        onChange={(e) =>
                                            updateItem(idx, { unitPrice: parseFloat(e.target.value) || 0 })
                                        }
                                    />
                                </div>
                                <div className="col-span-1 flex justify-end">
                                    <button
                                        type="button"
                                        onClick={() => removeItem(idx)}
                                        className="p-2 text-red-500 hover:bg-red-500/10 rounded-lg cursor-pointer"
                                        title="حذف البند"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                        <h3 className="text-xs font-black text-brand-primary">تفاصيل السند والدفع</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <ToolInputRow label={`المبلغ (${VOUCHER_CURRENCY_LABELS[currency].symbolAr})`}>
                                <ToolInput
                                    type="number"
                                    min={0}
                                    step="any"
                                    dir="ltr"
                                    value={voucherAmount}
                                    onChange={(e) => setVoucherAmount(e.target.value)}
                                />
                            </ToolInputRow>
                            <ToolInputRow label="طريقة الدفع">
                                <ToolSelect
                                    value={paymentMethod}
                                    onChange={(e) => setPaymentMethod(e.target.value as VoucherPaymentMethod)}
                                    title="طريقة الدفع"
                                >
                                    {(Object.keys(VOUCHER_PAYMENT_METHOD_LABELS) as VoucherPaymentMethod[]).map(
                                        (m) => (
                                            <option key={m} value={m}>
                                                {VOUCHER_PAYMENT_METHOD_LABELS[m].ar}
                                            </option>
                                        )
                                    )}
                                </ToolSelect>
                            </ToolInputRow>
                        </div>
                        <ToolInputRow label="المرجع / اسم البنك / رقم الشيك (اختياري)">
                            <ToolInput
                                value={paymentReference}
                                onChange={(e) => setPaymentReference(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="وذلك مقابل (البيان)">
                            <ToolTextarea
                                rows={2}
                                value={purpose}
                                onChange={(e) => setPurpose(e.target.value)}
                            />
                        </ToolInputRow>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <ToolInputRow label="اسم المحاسب (اختياري)">
                                <ToolInput value={accountantName} onChange={(e) => setAccountantName(e.target.value)} />
                            </ToolInputRow>
                            <ToolInputRow label="اسم المستلم (اختياري)">
                                <ToolInput value={receiverName} onChange={(e) => setReceiverName(e.target.value)} />
                            </ToolInputRow>
                            <ToolInputRow label="اسم المدير (اختياري)">
                                <ToolInput value={managerName} onChange={(e) => setManagerName(e.target.value)} />
                            </ToolInputRow>
                        </div>
                    </div>
                )}

                <ToolInputRow label="ملاحظات / شروط إضافية">
                    <ToolTextarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}
