"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolInput, ToolButton, ToolCheckbox, ToolTextarea } from '../ToolUi';
import {
    calculateInvoiceTotals,
    encodeZatcaTlv,
    formatZatcaAmount,
    formatZatcaTimestamp,
    validateSaudiVatNumber,
    type InvoiceDocType,
    type InvoiceLineItem,
} from '@/lib/tools/saudi';
import { gregorianIsoToHijri } from '@/lib/tools/hijri';
import { useClientTodayIso } from '@/lib/tools/clientDate';
import { generateQrDataUrl } from '@/lib/tools/qr';
import { exportInvoiceToPdf } from './invoicePdf';
import { Copy, Download, FileDown, ImagePlus, Plus, Printer, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';

const DOC_TYPE_LABELS: Record<InvoiceDocType, { ar: string; en: string; prefix: string }> = {
    simplified: { ar: 'فاتورة ضريبية مبسطة', en: 'SIMPLIFIED TAX INVOICE', prefix: 'INV' },
    tax: { ar: 'فاتورة ضريبية', en: 'TAX INVOICE', prefix: 'TAX' },
    quote: { ar: 'عرض سعر', en: 'QUOTATION', prefix: 'QT' },
};

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

export function InvoiceGenerator() {
    const todayIso = useClientTodayIso();
    const [docType, setDocType] = useState<InvoiceDocType>('simplified');
    const [customDocNumber, setCustomDocNumber] = useState<string | null>(null);
    const [customIssueDate, setCustomIssueDate] = useState<string | null>(null);
    const docNumber = customDocNumber ?? `${DOC_TYPE_LABELS[docType].prefix}-${todayIso.slice(0, 4)}-001`;
    const issueDate = customIssueDate ?? todayIso;
    const [dueDate, setDueDate] = useState('');

    // Seller
    const [sellerName, setSellerName] = useState('مؤسسة آفاق للتقنية والأعمال');
    const [sellerVat, setSellerVat] = useState('300000000000003');
    const [sellerCr, setSellerCr] = useState('1010123456');
    const [sellerAddress, setSellerAddress] = useState('الرياض، المملكة العربية السعودية');
    const [sellerLogo, setSellerLogo] = useState<string | null>(null);

    // Buyer
    const [buyerName, setBuyerName] = useState('شركة النور للاستشارات');
    const [buyerVat, setBuyerVat] = useState('');
    const [buyerAddress, setBuyerAddress] = useState('');

    // Items & Options
    const [includeVat, setIncludeVat] = useState(true);
    const [notes, setNotes] = useState('شكراً لتعاملكم معنا. يرجى سداد الفاتورة خلال 15 يوماً من تاريخ الإصدار.');
    const [items, setItems] = useState<InvoiceLineItem[]>([
        { id: '1', desc: 'تصميم وتطوير موقع إلكتروني متكامل', qty: 1, unitPrice: 3500, discount: 0 },
        { id: '2', desc: 'تهيئة محركات البحث والاستضافة السنوية', qty: 1, unitPrice: 1200, discount: 200 },
    ]);

    const [qrState, setQrState] = useState<{ key: string; url: string }>({ key: '', url: '' });
    const [exportingPdf, setExportingPdf] = useState(false);
    const logoInputRef = useRef<HTMLInputElement>(null);

    const hijriIssueDate = useMemo(() => {
        const h = gregorianIsoToHijri(issueDate);
        return h ? h.hijriFormattedAr : '';
    }, [issueDate]);

    const vatStatus = useMemo(() => validateSaudiVatNumber(sellerVat), [sellerVat]);

    const totals = useMemo(
        () => calculateInvoiceTotals(items, { includeVat, vatRate: 15 }),
        [items, includeVat]
    );

    const zatcaBase64 = useMemo(() => {
        if (
            docType === 'quote' ||
            !Number.isFinite(totals.grandTotal) ||
            totals.grandTotal <= 0 ||
            totals.grandTotal >= 1e20 ||
            !Number.isFinite(totals.vatAmount) ||
            totals.vatAmount < 0 ||
            totals.vatAmount >= 1e20
        ) {
            return '';
        }
        try {
            const trimmedDate = issueDate.trim();
            const tsInput = /^\d{4}-\d{2}-\d{2}$/.test(trimmedDate) ? `${trimmedDate}T12:00:00Z` : '';
            return encodeZatcaTlv({
                sellerName: sellerName.trim() || 'Seller',
                vatNumber: sellerVat.replace(/\s+/g, '') || '300000000000003',
                timestamp: formatZatcaTimestamp(tsInput),
                invoiceTotal: formatZatcaAmount(totals.grandTotal),
                vatTotal: formatZatcaAmount(totals.vatAmount),
            });
        } catch {
            return '';
        }
    }, [docType, sellerName, sellerVat, issueDate, totals.grandTotal, totals.vatAmount]);

    const qrDataUrl = zatcaBase64 && qrState.key === zatcaBase64 ? qrState.url : '';

    useEffect(() => {
        if (!zatcaBase64) return;
        let active = true;
        generateQrDataUrl(zatcaBase64, { width: 220, margin: 1, errorCorrectionLevel: 'M' })
            .then((url) => {
                if (active) setQrState({ key: zatcaBase64, url });
            })
            .catch(() => {
                if (active) setQrState({ key: zatcaBase64, url: '' });
            });
        return () => {
            active = false;
        };
    }, [zatcaBase64]);

    const handleDocTypeSwitch = (nextType: InvoiceDocType) => {
        setDocType(nextType);
        const prefix = DOC_TYPE_LABELS[nextType].prefix;
        setCustomDocNumber((prev) => (prev ? prev.replace(/^(INV|TAX|QT)-/, `${prefix}-`) : null));
    };

    const addItem = () => {
        setItems((prev) => [
            ...prev,
            { id: `${Date.now()}-${prev.length + 1}`, desc: '', qty: 1, unitPrice: 0, discount: 0 },
        ]);
    };

    const updateItem = (id: string, field: keyof InvoiceLineItem, value: string | number) => {
        setItems((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
    };

    const removeItem = (id: string) => {
        setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
    };

    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > MAX_LOGO_BYTES) {
            toast.error('حجم الشعار يجب أن لا يتجاوز 2 ميجابايت');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setSellerLogo(reader.result);
                toast.success('تم إضافة شعار المنشأة محلياً');
            }
        };
        reader.onerror = () => toast.error('تعذر قراءة ملف الشعار');
        reader.readAsDataURL(file);
    };

    const handleDownloadPdf = async () => {
        if (totals.valid === false) {
            toast.error(totals.error || 'تتجاوز القيم المدخلة الحد الأقصى المدعوم للحساب');
            return;
        }
        setExportingPdf(true);
        try {
            const pdfBytes = await exportInvoiceToPdf({
                docType,
                docNumber,
                issueDateGregorian: issueDate,
                issueDateHijri: hijriIssueDate,
                dueDateGregorian: dueDate || undefined,
                sellerName,
                sellerVat,
                sellerCr: sellerCr || undefined,
                sellerAddress: sellerAddress || undefined,
                sellerLogoDataUrl: sellerLogo,
                buyerName,
                buyerVat: buyerVat || undefined,
                buyerAddress: buyerAddress || undefined,
                notes: notes || undefined,
                lines: totals.lines,
                grossSubtotal: totals.grossSubtotal,
                totalDiscount: totals.totalDiscount,
                taxableSubtotal: totals.taxableSubtotal,
                vatRate: totals.vatRate,
                vatAmount: totals.vatAmount,
                grandTotal: totals.grandTotal,
                tafqeetAr: totals.tafqeetAr,
                qrDataUrl: docType !== 'quote' ? qrDataUrl : null,
            });

            const safeBuf = new Uint8Array(pdfBytes);
            const blob = new Blob([safeBuf], { type: 'application/pdf' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            try {
                a.href = url;
                a.download = `${docNumber || 'invoice'}.pdf`;
                document.body.appendChild(a);
                a.click();
            } finally {
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
            toast.success('تم إنشاء وتحميل ملف PDF العربي بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر تصدير ملف PDF');
        } finally {
            setExportingPdf(false);
        }
    };

    const handleCopySummary = async () => {
        const titleAr = DOC_TYPE_LABELS[docType].ar;
        const linesText = totals.lines
            .map(
                (l, i) =>
                    `${i + 1}. ${l.desc || 'بند'} — الكمية: ${l.qty} × ${l.unitPrice.toFixed(2)} = ${l.lineNet.toFixed(2)} ر.س`
            )
            .join('\n');
        const text = [
            `${titleAr} (${docNumber})`,
            `البائع: ${sellerName} | الرقم الضريبي: ${sellerVat}`,
            `العميل: ${buyerName || 'عميل نقدي'}`,
            `التاريخ: ${issueDate}${hijriIssueDate ? ` (${hijriIssueDate})` : ''}`,
            '--- البنود ---',
            linesText,
            '--- الإجماليات ---',
            `المجموع الفرعي: ${totals.grossSubtotal.toFixed(2)} ر.س`,
            totals.totalDiscount > 0 ? `الخصم: -${totals.totalDiscount.toFixed(2)} ر.س` : null,
            includeVat ? `ضريبة القيمة المضافة (15%): ${totals.vatAmount.toFixed(2)} ر.س` : null,
            `الإجمالي النهائي: ${totals.grandTotal.toFixed(2)} ر.س`,
            `التفقيط: ${totals.tafqeetAr}`,
        ]
            .filter(Boolean)
            .join('\n');

        try {
            await navigator.clipboard.writeText(text);
            toast.success('تم نسخ ملخص الفاتورة');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const handlePrint = () => {
        window.print();
    };

    const docMeta = DOC_TYPE_LABELS[docType];

    const previewPanel = (
        <div className="space-y-4">
            <style>{`
                @page { size: A4; margin: 10mm; }
                @media print {
                    body * { visibility: hidden !important; }
                    #invoice-print-sheet, #invoice-print-sheet * { visibility: visible !important; }
                    #invoice-print-sheet {
                        position: fixed !important;
                        inset: 0 !important;
                        width: 100% !important;
                        margin: 0 !important;
                        padding: 20px !important;
                        box-shadow: none !important;
                        border: none !important;
                        border-radius: 0 !important;
                        background: #ffffff !important;
                        color: #0f172a !important;
                    }
                }
            `}</style>

            {totals.valid === false && totals.error && (
                <div
                    role="alert"
                    className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold"
                >
                    {totals.error}
                </div>
            )}

            {/* Printable A4 White Paper Sheet */}
            <div
                id="invoice-print-sheet"
                className="bg-white text-slate-900 p-5 sm:p-6 rounded-xl border border-border-subtle shadow-sm space-y-5 text-right"
                dir="rtl"
            >
                <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
                    <div className="space-y-1 min-w-0">
                        <div className="inline-block px-2.5 py-0.5 rounded-md bg-teal-50 text-teal-800 text-[11px] font-bold">
                            {docMeta.ar}
                        </div>
                        <h3 className="text-lg font-black text-slate-900 break-words">
                            {sellerName || 'اسم المنشأة'}
                        </h3>
                        {sellerVat && (
                            <div className="text-[11px] text-slate-600 font-mono">
                                الرقم الضريبي: {sellerVat}
                            </div>
                        )}
                        {sellerCr && (
                            <div className="text-[11px] text-slate-600 font-mono">
                                السجل التجاري: {sellerCr}
                            </div>
                        )}
                        {sellerAddress && (
                            <div className="text-[11px] text-slate-500">{sellerAddress}</div>
                        )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {sellerLogo && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={sellerLogo}
                                alt="شعار المنشأة"
                                className="w-16 h-16 object-contain rounded-lg border border-slate-200 p-1 bg-white"
                            />
                        )}
                        {docType !== 'quote' && qrDataUrl && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={qrDataUrl}
                                alt="ZATCA QR"
                                className="w-20 h-20 rounded-lg border border-slate-200 p-1 bg-white"
                            />
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-lg border border-slate-200">
                    <div className="space-y-0.5">
                        <div className="text-slate-500 text-[11px]">رقم المستند</div>
                        <div className="font-bold font-mono text-slate-900">{docNumber}</div>
                        <div className="text-slate-600 pt-1">الميلادي: {issueDate}</div>
                        {hijriIssueDate && <div className="text-slate-600">الهجري: {hijriIssueDate}</div>}
                        {dueDate && (
                            <div className="text-slate-600">
                                {docType === 'quote' ? 'صالح حتى:' : 'الاستحقاق:'} {dueDate}
                            </div>
                        )}
                    </div>
                    <div className="space-y-0.5">
                        <div className="text-slate-500 text-[11px]">العميل / المشتري</div>
                        <div className="font-bold text-slate-900">{buyerName || 'عميل نقدي'}</div>
                        {buyerVat && <div className="text-slate-600 font-mono">ضريبي: {buyerVat}</div>}
                        {buyerAddress && <div className="text-slate-500">{buyerAddress}</div>}
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                        <thead>
                            <tr className="bg-slate-900 text-white">
                                <th className="py-2 px-2 text-right font-bold rounded-tr-md">البند</th>
                                <th className="py-2 px-1.5 text-center font-bold">الكمية</th>
                                <th className="py-2 px-1.5 text-center font-bold">السعر</th>
                                <th className="py-2 px-1.5 text-center font-bold">الخصم</th>
                                <th className="py-2 px-2 text-left font-bold rounded-tl-md">الصافي</th>
                            </tr>
                        </thead>
                        <tbody>
                            {totals.lines.map((line) => (
                                <tr key={line.id} className="border-b border-slate-200">
                                    <td className="py-2 px-2 font-semibold text-slate-900">
                                        {line.desc || 'بند بدون وصف'}
                                    </td>
                                    <td className="py-2 px-1.5 text-center font-mono text-slate-700">
                                        {line.qty}
                                    </td>
                                    <td className="py-2 px-1.5 text-center font-mono text-slate-700">
                                        {line.unitPrice.toFixed(2)}
                                    </td>
                                    <td className="py-2 px-1.5 text-center font-mono text-red-600">
                                        {line.lineDiscount > 0 ? `-${line.lineDiscount.toFixed(2)}` : '—'}
                                    </td>
                                    <td className="py-2 px-2 text-left font-mono font-bold text-slate-900">
                                        {line.lineNet.toFixed(2)}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <div className="space-y-1.5 text-xs border-t border-slate-200 pt-3">
                    <div className="flex justify-between text-slate-600">
                        <span>المجموع الفرعي</span>
                        <span className="font-mono font-semibold">{totals.grossSubtotal.toFixed(2)} ر.س</span>
                    </div>
                    {totals.totalDiscount > 0 && (
                        <div className="flex justify-between text-red-600">
                            <span>إجمالي الخصم</span>
                            <span className="font-mono font-semibold">-{totals.totalDiscount.toFixed(2)} ر.س</span>
                        </div>
                    )}
                    {includeVat && (
                        <div className="flex justify-between text-slate-600">
                            <span>ضريبة القيمة المضافة (15%)</span>
                            <span className="font-mono font-semibold">{totals.vatAmount.toFixed(2)} ر.س</span>
                        </div>
                    )}
                    <div className="flex justify-between text-base font-black text-teal-700 pt-2 border-t border-slate-200">
                        <span>الإجمالي النهائي</span>
                        <span className="font-mono">{totals.grandTotal.toFixed(2)} ر.س</span>
                    </div>
                    {totals.tafqeetAr && (
                        <div className="mt-2 p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-bold">
                            {totals.tafqeetAr}
                        </div>
                    )}
                </div>

                {notes.trim() && (
                    <div className="text-[11px] text-slate-600 border-t border-slate-200 pt-2 whitespace-pre-wrap">
                        <span className="font-bold text-slate-800">ملاحظات: </span>
                        {notes}
                    </div>
                )}
            </div>

            {/* Export Action Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <ToolButton
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={exportingPdf || totals.valid === false}
                    className="w-full"
                >
                    <FileDown className="w-4 h-4" />
                    <span>{exportingPdf ? 'جاري التصدير...' : 'تحميل PDF عربي'}</span>
                </ToolButton>
                <ToolButton type="button" variant="secondary" onClick={handlePrint} className="w-full">
                    <Printer className="w-4 h-4" />
                    <span>طباعة</span>
                </ToolButton>
                <ToolButton type="button" variant="outline" onClick={handleCopySummary} className="w-full">
                    <Copy className="w-4 h-4" />
                    <span>نسخ الملخص</span>
                </ToolButton>
            </div>
        </div>
    );

    return (
        <ToolShell results={previewPanel}>
            <div className="space-y-6">
                {/* Document Type Selector */}
                <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    {(Object.keys(DOC_TYPE_LABELS) as InvoiceDocType[]).map((type) => (
                        <button
                            key={type}
                            type="button"
                            onClick={() => handleDocTypeSwitch(type)}
                            className={`py-2.5 px-2 rounded-lg text-xs font-bold font-cairo transition-all cursor-pointer ${
                                docType === type
                                    ? 'bg-brand-primary text-white shadow-sm'
                                    : 'text-text-muted hover:text-text-primary'
                            }`}
                        >
                            {DOC_TYPE_LABELS[type].ar}
                        </button>
                    ))}
                </div>

                {/* Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <ToolInputRow label="رقم المستند">
                        <ToolInput
                            value={docNumber}
                            onChange={(e) => setCustomDocNumber(e.target.value)}
                            dir="ltr"
                            className="font-mono"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="تاريخ الإصدار">
                        <ToolInput
                            type="date"
                            value={issueDate}
                            onChange={(e) => setCustomIssueDate(e.target.value)}
                        />
                    </ToolInputRow>
                    <ToolInputRow label={docType === 'quote' ? 'تاريخ انتهاء العرض' : 'تاريخ الاستحقاق (اختياري)'}>
                        <ToolInput
                            type="date"
                            value={dueDate}
                            onChange={(e) => setDueDate(e.target.value)}
                        />
                    </ToolInputRow>
                </div>

                {/* Seller Section */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-text-primary font-cairo">بيانات البائع / المنشأة</h4>
                        <div className="flex items-center gap-2">
                            <input
                                ref={logoInputRef}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={handleLogoUpload}
                                className="hidden"
                            />
                            <button
                                type="button"
                                onClick={() => logoInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary/50 transition-colors cursor-pointer"
                            >
                                <ImagePlus className="w-3.5 h-3.5 text-brand-primary" />
                                <span>{sellerLogo ? 'تغيير الشعار' : 'إضافة شعار'}</span>
                            </button>
                            {sellerLogo && (
                                <button
                                    type="button"
                                    onClick={() => setSellerLogo(null)}
                                    title="حذف الشعار"
                                    className="p-1.5 rounded-lg bg-red-500/10 text-red-600 border border-red-500/20 cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="اسم المنشأة">
                            <ToolInput
                                value={sellerName}
                                onChange={(e) => setSellerName(e.target.value)}
                                placeholder="مؤسسة ..."
                            />
                        </ToolInputRow>
                        <ToolInputRow label="الرقم الضريبي (15 رقم)">
                            <ToolInput
                                value={sellerVat}
                                onChange={(e) => setSellerVat(e.target.value)}
                                dir="ltr"
                                className="font-mono"
                                maxLength={15}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="رقم السجل التجاري (اختياري)">
                            <ToolInput
                                value={sellerCr}
                                onChange={(e) => setSellerCr(e.target.value)}
                                dir="ltr"
                                className="font-mono"
                            />
                        </ToolInputRow>
                        <ToolInputRow label="العنوان / المدينة">
                            <ToolInput
                                value={sellerAddress}
                                onChange={(e) => setSellerAddress(e.target.value)}
                                placeholder="الرياض، المملكة العربية السعودية"
                            />
                        </ToolInputRow>
                    </div>

                    {docType !== 'quote' && sellerVat && (vatStatus.error || vatStatus.warning) && (
                        <div
                            className={`text-xs font-semibold px-3 py-2 rounded-lg border ${
                                vatStatus.error
                                    ? 'bg-red-500/10 border-red-500/25 text-red-600'
                                    : 'bg-amber-500/10 border-amber-500/25 text-amber-600'
                            }`}
                        >
                            {vatStatus.error || vatStatus.warning}
                        </div>
                    )}
                </div>

                {/* Buyer Section */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h4 className="text-sm font-bold text-text-primary font-cairo">بيانات العميل / المشتري</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="اسم العميل">
                            <ToolInput
                                value={buyerName}
                                onChange={(e) => setBuyerName(e.target.value)}
                                placeholder="اسم العميل أو الجهة"
                            />
                        </ToolInputRow>
                        <ToolInputRow label={docType === 'tax' ? 'الرقم الضريبي للعميل (مهم للفاتورة الضريبية)' : 'الرقم الضريبي للعميل (اختياري)'}>
                            <ToolInput
                                value={buyerVat}
                                onChange={(e) => setBuyerVat(e.target.value)}
                                dir="ltr"
                                className="font-mono"
                                maxLength={15}
                            />
                        </ToolInputRow>
                    </div>
                    <ToolInputRow label="عنوان العميل أو رقم الجوال (اختياري)">
                        <ToolInput
                            value={buyerAddress}
                            onChange={(e) => setBuyerAddress(e.target.value)}
                            placeholder="جدة - حي الروضة"
                        />
                    </ToolInputRow>
                </div>

                {/* Line Items */}
                <div className="space-y-3">
                    <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-text-primary font-cairo">بنود الفاتورة</h4>
                        <ToolButton type="button" size="sm" variant="secondary" onClick={addItem}>
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة بند</span>
                        </ToolButton>
                    </div>

                    <div className="space-y-2.5">
                        {items.map((item, idx) => (
                            <div
                                key={item.id}
                                className="p-3 rounded-xl bg-surface-base border border-border-subtle space-y-2.5"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-bold flex items-center justify-center shrink-0">
                                        {idx + 1}
                                    </span>
                                    <div className="flex-1">
                                        <ToolInput
                                            value={item.desc}
                                            onChange={(e) => updateItem(item.id, 'desc', e.target.value)}
                                            placeholder="وصف الخدمة أو المنتج"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removeItem(item.id)}
                                        disabled={items.length <= 1}
                                        title="حذف البند"
                                        className="p-2 rounded-lg text-red-600 hover:bg-red-500/10 disabled:opacity-30 transition-colors cursor-pointer"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    <div>
                                        <span className="block text-[11px] font-bold text-text-muted mb-1">الكمية</span>
                                        <ToolInput
                                            type="number"
                                            min={0}
                                            step="any"
                                            value={item.qty}
                                            onChange={(e) =>
                                                updateItem(item.id, 'qty', Math.max(0, parseFloat(e.target.value) || 0))
                                            }
                                            dir="ltr"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-[11px] font-bold text-text-muted mb-1">سعر الوحدة</span>
                                        <ToolInput
                                            type="number"
                                            min={0}
                                            step="any"
                                            value={item.unitPrice}
                                            onChange={(e) =>
                                                updateItem(item.id, 'unitPrice', Math.max(0, parseFloat(e.target.value) || 0))
                                            }
                                            dir="ltr"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-[11px] font-bold text-text-muted mb-1">الخصم (ر.س)</span>
                                        <ToolInput
                                            type="number"
                                            min={0}
                                            step="any"
                                            value={item.discount}
                                            onChange={(e) =>
                                                updateItem(item.id, 'discount', Math.max(0, parseFloat(e.target.value) || 0))
                                            }
                                            dir="ltr"
                                        />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* VAT Toggle + Notes */}
                <ToolCheckbox
                    label="تضمين ضريبة القيمة المضافة السعودية (15%)"
                    checked={includeVat}
                    onChange={setIncludeVat}
                />

                <ToolInputRow label="ملاحظات إضافية / رقم الآيبان البنكي (اختياري)">
                    <ToolTextarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={2}
                        className="min-h-[74px]"
                    />
                </ToolInputRow>

                <div className="flex items-center gap-2 text-xs text-text-muted">
                    <Download className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                    <span>تتم معالجة الفاتورة وتوليد رمز ZATCA QR وملف PDF محلياً 100% داخل متصفحك.</span>
                </div>
            </div>
        </ToolShell>
    );
}
