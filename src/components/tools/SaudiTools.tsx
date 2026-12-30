"use client";

import React, { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ToolShell, ToolInputRow } from './ToolShell';
import { ToolInput, ToolButton, ToolSelect, ToolCheckbox, ToolTextarea } from './ToolUi';
import {
    SAMA_BANK_CODES,
    calculateSaudiEOS,
    calculateSaudiRett,
    calculateSaudiVacation,
    encodeZatcaTlvDetailed,
    formatZatcaAmount,
    formatZatcaTimestamp,
    generateSaudiIBAN,
    getSaudiUpcomingEvents,
    getUtf8ByteLength,
    parseSaudiIBAN,
    tafqeet,
    validateSaudiVatNumber,
    verifyZatcaTlv,
    type EosDurationMode,
    type EosReason,
    type SaudiLeaveType,
    type TafqeetCurrencyCode,
} from '@/lib/tools/saudi';
import {
    shiftIsoYears,
    useClientNowDate,
    useClientTimestampLocal,
    useClientTodayIso,
} from '@/lib/tools/clientDate';
import { generateQrDataUrl, generateQrSvg } from '@/lib/tools/qr';
import { InvoiceGenerator } from './saudi/InvoiceGenerator';
import { CalculatorSummaryExport } from './calculators/CalculatorSummaryExport';
import {
    AlertTriangle,
    Building2,
    Calendar,
    CheckCircle2,
    Clock,
    Copy,
    Download,
    FileCheck,
    Loader2,
    Printer,
    QrCode,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import { toast } from 'sonner';

const SaudiModuleLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full" dir="rtl">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" aria-hidden="true" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

const CvBuilderTool = dynamic(
    () => import('./saudi/CvBuilderTool').then((m) => m.CvBuilderTool),
    { loading: () => <SaudiModuleLoader /> }
);
const SaudiQuoteReceiptTool = dynamic(
    () => import('./saudi/SaudiQuoteReceiptTool').then((m) => m.SaudiQuoteReceiptTool),
    { loading: () => <SaudiModuleLoader /> }
);
const SaudiCarLeaseTool = dynamic(
    () => import('./saudi/SaudiCarLeaseTool').then((m) => m.SaudiCarLeaseTool),
    { loading: () => <SaudiModuleLoader /> }
);
const SaudiInheritanceTool = dynamic(
    () => import('./saudi/SaudiInheritanceTool').then((m) => m.SaudiInheritanceTool),
    { loading: () => <SaudiModuleLoader /> }
);
const SaudiPdplTool = dynamic(
    () => import('./saudi/SaudiPdplTool').then((m) => m.SaudiPdplTool),
    { loading: () => <SaudiModuleLoader /> }
);

interface ToolProps {
    toolId: string;
}

async function copyText(text: string, msg = 'تم النسخ إلى الحافظة') {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(msg);
    } catch {
        toast.error('تعذر النسخ إلى الحافظة');
    }
}

function downloadBlob(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ------------------------------------------------------------------
// 1. ZATCA Phase 1 TLV QR Generator & Verifier (saudi-zatca-qr)
// ------------------------------------------------------------------
function ZatcaQrTool() {
    const [tab, setTab] = useState<'generate' | 'verify'>('generate');
    const [sellerName, setSellerName] = useState('شركة آفاق السعودية للتقنية');
    const [vatNumber, setVatNumber] = useState('300000000000003');
    const defaultTimestampLocal = useClientTimestampLocal();
    const [customTimestampLocal, setCustomTimestampLocal] = useState<string | null>(null);
    const timestampLocal = customTimestampLocal ?? defaultTimestampLocal;
    const [invoiceTotal, setInvoiceTotal] = useState('1150.00');
    const [vatTotal, setVatTotal] = useState('150.00');
    const [showHex, setShowHex] = useState(false);

    const [qrResult, setQrResult] = useState<{ key: string; png: string; svg: string }>({ key: '', png: '', svg: '' });

    // Verifier tab state
    const [verifyInput, setVerifyInput] = useState('');
    const [verifyQrState, setVerifyQrState] = useState<{ key: string; url: string }>({ key: '', url: '' });

    const sellerBytes = useMemo(() => getUtf8ByteLength(sellerName.trim()), [sellerName]);
    const vatCheck = useMemo(() => validateSaudiVatNumber(vatNumber), [vatNumber]);

    const encoded = useMemo(() => {
        try {
            const res = encodeZatcaTlvDetailed({
                sellerName: sellerName.trim(),
                vatNumber: vatNumber.replace(/\s+/g, ''),
                timestamp: formatZatcaTimestamp(timestampLocal),
                invoiceTotal: formatZatcaAmount(invoiceTotal),
                vatTotal: formatZatcaAmount(vatTotal),
            });
            return { data: res, error: null as string | null };
        } catch (err) {
            return {
                data: null,
                error: err instanceof Error ? err.message : 'تعذر ترميز بيانات TLV',
            };
        }
    }, [sellerName, vatNumber, timestampLocal, invoiceTotal, vatTotal]);

    const currentBase64 = encoded.data?.base64 ?? '';
    const qrDataUrl = currentBase64 && qrResult.key === currentBase64 ? qrResult.png : '';
    const qrSvg = currentBase64 && qrResult.key === currentBase64 ? qrResult.svg : '';

    useEffect(() => {
        if (!currentBase64) return;
        let active = true;
        Promise.all([
            generateQrDataUrl(currentBase64, { width: 320, margin: 2, errorCorrectionLevel: 'M' }),
            generateQrSvg(currentBase64, { width: 320, margin: 2, errorCorrectionLevel: 'M' }),
        ])
            .then(([png, svg]) => {
                if (active) {
                    setQrResult({ key: currentBase64, png, svg });
                }
            })
            .catch(() => {
                if (active) {
                    setQrResult({ key: currentBase64, png: '', svg: '' });
                }
            });
        return () => {
            active = false;
        };
    }, [currentBase64]);

    const verification = useMemo(() => {
        if (!verifyInput.trim()) return null;
        return verifyZatcaTlv(verifyInput);
    }, [verifyInput]);

    const verifyKey = verification?.fields.length && verifyInput.trim() ? verifyInput.replace(/\s+/g, '') : '';
    const verifyQrUrl = verifyKey && verifyQrState.key === verifyKey ? verifyQrState.url : '';

    useEffect(() => {
        if (!verifyKey) return;
        let active = true;
        generateQrDataUrl(verifyKey, { width: 220, margin: 2, errorCorrectionLevel: 'M' })
            .then((url) => {
                if (active) setVerifyQrState({ key: verifyKey, url });
            })
            .catch(() => {
                if (active) setVerifyQrState({ key: verifyKey, url: '' });
            });
        return () => {
            active = false;
        };
    }, [verifyKey]);

    const setNowTimestamp = () => {
        const now = new Date();
        const pad = (n: number) => String(n).padStart(2, '0');
        setCustomTimestampLocal(
            `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`
        );
    };

    const extractVat15 = () => {
        const gross = parseFloat(invoiceTotal);
        if (!Number.isFinite(gross) || gross <= 0) return;
        const vat = gross - gross / 1.15;
        setVatTotal(vat.toFixed(2));
    };

    const addVat15 = () => {
        const net = parseFloat(invoiceTotal);
        if (!Number.isFinite(net) || net <= 0) return;
        const vat = net * 0.15;
        setInvoiceTotal((net + vat).toFixed(2));
        setVatTotal(vat.toFixed(2));
    };

    const downloadPng = () => {
        if (!qrDataUrl) return;
        const a = document.createElement('a');
        a.href = qrDataUrl;
        a.download = 'zatca-qr.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        toast.success('تم تحميل صورة PNG لباركود ZATCA');
    };

    const downloadSvg = () => {
        if (!qrSvg) return;
        downloadBlob(new Blob([qrSvg], { type: 'image/svg+xml;charset=utf-8' }), 'zatca-qr.svg');
        toast.success('تم تحميل ملف SVG لباركود ZATCA');
    };

    const loadSampleIntoVerifier = () => {
        const sample = encodeZatcaTlvDetailed({
            sellerName: 'شركة آفاق السعودية للتقنية',
            vatNumber: '300000000000003',
            timestamp: '2027-01-15T12:00:00Z',
            invoiceTotal: '1150.00',
            vatTotal: '150.00',
        });
        setVerifyInput(sample.base64);
    };

    const resultsView =
        tab === 'generate' ? (
            encoded.error ? (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-sm font-bold">
                    {encoded.error}
                </div>
            ) : encoded.data ? (
                <div className="space-y-4">
                    <div className="flex flex-col items-center p-5 rounded-2xl bg-surface-base border border-border-subtle">
                        {qrDataUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={qrDataUrl}
                                alt="ZATCA Phase 1 QR Code"
                                className="w-52 h-52 rounded-xl bg-white p-2.5 border border-border-subtle shadow-sm"
                            />
                        ) : (
                            <div className="w-52 h-52 rounded-xl bg-surface-glass flex items-center justify-center text-text-muted text-xs">
                                جاري توليد الباركود...
                            </div>
                        )}
                        <div className="mt-3 flex items-center gap-2 text-xs font-bold text-emerald-600">
                            <ShieldCheck className="w-4 h-4" />
                            <span>ترميز TLV المرحلة الأولى ({encoded.data.totalBytes} بايت UTF-8)</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                        <ToolButton type="button" size="sm" onClick={downloadPng} disabled={!qrDataUrl} className="w-full">
                            <Download className="w-3.5 h-3.5" />
                            <span>PNG</span>
                        </ToolButton>
                        <ToolButton type="button" size="sm" variant="secondary" onClick={downloadSvg} disabled={!qrSvg} className="w-full">
                            <Download className="w-3.5 h-3.5" />
                            <span>SVG</span>
                        </ToolButton>
                        <ToolButton
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => copyText(encoded.data!.base64, 'تم نسخ نص Base64 TLV')}
                            className="w-full"
                        >
                            <Copy className="w-3.5 h-3.5" />
                            <span>Base64</span>
                        </ToolButton>
                    </div>

                    <div className="p-3 rounded-xl bg-surface-base border border-border-subtle space-y-1.5">
                        <div className="text-[11px] font-bold text-text-muted">نص Base64 الناتج</div>
                        <div
                            dir="ltr"
                            className="font-mono text-xs text-text-primary break-all select-all leading-relaxed"
                        >
                            {encoded.data.base64}
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <div className="text-xs font-bold text-text-muted">تفصيل حقول TLV (UTF-8 Bytes)</div>
                        <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle overflow-hidden bg-surface-base text-xs">
                            {encoded.data.fields.map((f) => (
                                <div key={f.tag} className="p-2.5 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <span className="inline-block px-1.5 py-0.5 rounded bg-brand-primary/10 text-brand-primary font-mono font-bold text-[10px] ml-2">
                                            Tag {f.tag}
                                        </span>
                                        <span className="font-bold text-text-primary">{f.labelAr}</span>
                                        <div className="text-text-muted font-mono text-[11px] truncate mt-0.5">
                                            {f.value}
                                        </div>
                                    </div>
                                    <span className="shrink-0 px-2 py-0.5 rounded-md bg-surface-glass border border-border-subtle font-mono text-[11px] text-text-muted">
                                        {f.byteLength} B
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div>
                        <button
                            type="button"
                            onClick={() => setShowHex((v) => !v)}
                            className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                        >
                            {showHex ? 'إخفاء عرض Hex الخام' : 'عرض بيانات Hex الخام'}
                        </button>
                        {showHex && (
                            <div
                                dir="ltr"
                                className="mt-2 p-3 rounded-xl bg-surface-base border border-border-subtle font-mono text-[11px] text-text-muted break-all"
                            >
                                {encoded.data.hex}
                            </div>
                        )}
                    </div>
                </div>
            ) : null
        ) : verification ? (
            <div className="space-y-4">
                <div
                    className={`p-4 rounded-xl border flex items-start gap-3 ${
                        verification.valid
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
                            : 'bg-red-500/10 border-red-500/30 text-red-600'
                    }`}
                >
                    {verification.valid ? (
                        <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                    ) : (
                        <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 text-xs">
                        <div className="font-black text-sm">
                            {verification.valid
                                ? 'رمز ZATCA TLV صالح ومطابق للمرحلة الأولى (5/5 حقول)'
                                : 'الرمز يحتوي على أخطاء أو حقول ناقصة'}
                        </div>
                        {verification.errors.map((err, i) => (
                            <div key={i}>• {err}</div>
                        ))}
                    </div>
                </div>

                {verification.warnings.length > 0 && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 text-xs space-y-1">
                        <div className="font-bold flex items-center gap-1.5">
                            <AlertTriangle className="w-4 h-4" />
                            <span>تنبيهات</span>
                        </div>
                        {verification.warnings.map((w, i) => (
                            <div key={i}>• {w}</div>
                        ))}
                    </div>
                )}

                {verification.fields.length > 0 && (
                    <div className="space-y-2">
                        {verification.fields.map((f, idx) => (
                            <div
                                key={`${f.tag}-${idx}-${f.value}`}
                                className="p-3 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between gap-2"
                            >
                                <div className="min-w-0">
                                    <div className="text-[11px] font-bold text-text-muted">
                                        Tag {f.tag} — {f.labelAr}
                                    </div>
                                    <div className="text-sm font-bold text-text-primary break-all mt-0.5">
                                        {f.value}
                                    </div>
                                </div>
                                <span className="shrink-0 font-mono text-[11px] text-brand-primary bg-brand-primary/10 px-2 py-0.5 rounded">
                                    {f.byteLength} B
                                </span>
                            </div>
                        ))}
                    </div>
                )}

                {verifyQrUrl && (
                    <div className="flex justify-center pt-1">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={verifyQrUrl}
                            alt="Verified ZATCA QR"
                            className="w-36 h-36 rounded-xl bg-white p-2 border border-border-subtle"
                        />
                    </div>
                )}
            </div>
        ) : (
            <div className="text-center py-6 text-xs text-text-muted">
                الصق نص Base64 المستخرج من أي فاتورة إلكترونية للتحقق من حقول TLV الخمسة.
            </div>
        );

    return (
        <ToolShell results={resultsView}>
            <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setTab('generate')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo flex items-center justify-center gap-2 cursor-pointer transition-all ${
                            tab === 'generate'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        <QrCode className="w-4 h-4" />
                        <span>توليد باركود ZATCA</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('verify')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo flex items-center justify-center gap-2 cursor-pointer transition-all ${
                            tab === 'verify'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        <FileCheck className="w-4 h-4" />
                        <span>فحص والتحقق من TLV</span>
                    </button>
                </div>

                {tab === 'generate' ? (
                    <div className="space-y-4">
                        <ToolInputRow label={`1. اسم المنشأة / البائع (${sellerBytes} / 255 بايت UTF-8)`}>
                            <ToolInput
                                value={sellerName}
                                onChange={(e) => setSellerName(e.target.value)}
                                placeholder="اسم المنشأة المسجل لدى الزكاة والضريبة"
                            />
                        </ToolInputRow>

                        <ToolInputRow label="2. الرقم الضريبي للمنشأة (15 رقماً)">
                            <ToolInput
                                value={vatNumber}
                                onChange={(e) => setVatNumber(e.target.value)}
                                dir="ltr"
                                className="font-mono"
                                maxLength={15}
                                placeholder="300000000000003"
                            />
                            {vatNumber && (
                                <div className="mt-1.5 text-xs font-semibold">
                                    {vatCheck.error ? (
                                        <span className="text-red-600">{vatCheck.error}</span>
                                    ) : vatCheck.warning ? (
                                        <span className="text-amber-600">{vatCheck.warning}</span>
                                    ) : (
                                        <span className="text-emerald-600">
                                            رقم ضريبي سعودي قياسي صحيح (15 رقماً) ✓
                                        </span>
                                    )}
                                </div>
                            )}
                        </ToolInputRow>

                        <ToolInputRow label="3. تاريخ ووقت إصدار الفاتورة">
                            <div className="flex gap-2">
                                <div className="flex-1">
                                    <ToolInput
                                        type="datetime-local"
                                        value={timestampLocal}
                                        onChange={(e) => setCustomTimestampLocal(e.target.value)}
                                        dir="ltr"
                                    />
                                </div>
                                <ToolButton type="button" variant="secondary" onClick={setNowTimestamp}>
                                    الوقت الآن
                                </ToolButton>
                            </div>
                        </ToolInputRow>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <ToolInputRow label="4. إجمالي الفاتورة (شامل الضريبة)">
                                <ToolInput
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={invoiceTotal}
                                    onChange={(e) => setInvoiceTotal(e.target.value)}
                                    dir="ltr"
                                    className="font-mono"
                                />
                            </ToolInputRow>
                            <ToolInputRow label="5. مبلغ ضريبة القيمة المضافة">
                                <ToolInput
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={vatTotal}
                                    onChange={(e) => setVatTotal(e.target.value)}
                                    dir="ltr"
                                    className="font-mono"
                                />
                            </ToolInputRow>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <ToolButton type="button" size="sm" variant="secondary" onClick={extractVat15}>
                                استخراج ضريبة 15% من الإجمالي
                            </ToolButton>
                            <ToolButton type="button" size="sm" variant="outline" onClick={addVat15}>
                                إضافة 15% على المبلغ
                            </ToolButton>
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <ToolInputRow label="نص Base64 TLV للفحص">
                            <ToolTextarea
                                value={verifyInput}
                                onChange={(e) => setVerifyInput(e.target.value)}
                                dir="ltr"
                                className="font-mono text-xs min-h-[140px]"
                                placeholder="AQ..."
                            />
                        </ToolInputRow>
                        <div className="flex flex-wrap gap-2">
                            <ToolButton type="button" size="sm" variant="secondary" onClick={loadSampleIntoVerifier}>
                                تحميل مثال جاهز
                            </ToolButton>
                            {encoded.data?.base64 && (
                                <ToolButton
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setVerifyInput(encoded.data!.base64)}
                                >
                                    استيراد من المولّد
                                </ToolButton>
                            )}
                            {verifyInput && (
                                <ToolButton
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => setVerifyInput('')}
                                >
                                    مسح
                                </ToolButton>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 2. Saudi End-of-Service Benefits Calculator (saudi-eos)
// ------------------------------------------------------------------
function EOSCalculator() {
    const [mode, setMode] = useState<EosDurationMode>('dates');
    const [salary, setSalary] = useState('10000');
    const [reason, setReason] = useState<EosReason>('art84_employer');
    const todayIso = useClientTodayIso();
    const defaultStartIso = useMemo(() => shiftIsoYears(todayIso, -5), [todayIso]);
    const [customStartDate, setCustomStartDate] = useState<string | null>(null);
    const [customEndDate, setCustomEndDate] = useState<string | null>(null);
    const startDate = customStartDate ?? defaultStartIso;
    const endDate = customEndDate ?? todayIso;
    const [years, setYears] = useState('5');
    const [months, setMonths] = useState('0');
    const [days, setDays] = useState('0');

    const res = useMemo(() => {
        return calculateSaudiEOS({
            salary: parseFloat(salary) || 0,
            reason,
            mode,
            startDate,
            endDate,
            years: parseFloat(years) || 0,
            months: parseFloat(months) || 0,
            days: parseFloat(days) || 0,
        });
    }, [salary, reason, mode, startDate, endDate, years, months, days]);

    const fmtSar = (n: number) =>
        n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const handleCopyReport = () => {
        if (!res.valid) return;
        const report = [
            'تقرير مكافأة نهاية الخدمة — نظام العمل السعودي',
            `الأجر الفعلي الشهري: ${(parseFloat(salary) || 0).toLocaleString()} ر.س`,
            `مدة الخدمة: ${res.years} سنة و ${res.months} شهر و ${res.days} يوم (${res.totalDays} يوماً)`,
            `السند النظامي: ${res.legalArticleAr}`,
            ...(reason !== 'art53_probation'
                ? [
                      `استحقاق أول 5 سنوات: ${res.first5Amount.toLocaleString()} ر.س`,
                      `استحقاق ما بعد 5 سنوات: ${res.after5Amount.toLocaleString()} ر.س`,
                      `المكافأة الأساسية: ${res.baseReward.toLocaleString()} ر.س`,
                  ]
                : []),
            `نسبة الاستحقاق: ${res.multiplierPercent}% (${res.multiplierLabelAr})`,
            `صافي المكافأة المستحقة: ${res.netReward.toLocaleString()} ر.س`,
            `التفقيط: ${res.tafqeetAr}`,
            res.noticeGuidanceAr ? `مهلة الإشعار: ${res.noticeGuidanceAr}` : '',
        ]
            .filter(Boolean)
            .join('\n');
        copyText(report, 'تم نسخ تقرير مكافأة نهاية الخدمة');
    };

    const eosChart = useMemo(() => {
        if (!res.valid) return undefined;
        if (res.yearlyProjection.length > 1) {
            return {
                kind: 'area' as const,
                titleAr: 'تراكم مكافأة نهاية الخدمة عبر سنوات الخدمة',
                xKey: 'labelAr',
                unit: 'ر.س',
                data: res.yearlyProjection.map((p) => ({
                    labelAr: p.labelAr,
                    cumulativeBase: p.cumulativeBase,
                    cumulativeNet: p.cumulativeNet,
                })),
                series: [
                    { dataKey: 'cumulativeBase', name: 'المكافأة الأساسية', color: '#64748B' },
                    { dataKey: 'cumulativeNet', name: 'المستحق الصافي', color: '#14B8A6' },
                ],
            };
        }
        if (res.baseReward > 0) {
            const deduction = Math.max(0, Math.round((res.baseReward - res.netReward) * 100) / 100);
            return {
                kind: 'donut' as const,
                titleAr: 'تفصيل استحقاق مكافأة نهاية الخدمة',
                unit: 'ر.س',
                data: [
                    { name: 'المستحق الصافي', value: res.netReward, color: '#14B8A6' },
                    ...(deduction > 0 ? [{ name: 'الفرق غير المستحق', value: deduction, color: '#EF4444' }] : []),
                ].filter((d) => d.value > 0),
            };
        }
        return undefined;
    }, [res]);

    const resultsPanel = res.valid ? (
        <div id="eos-print-sheet" className="space-y-4">
            <style>{`
                @media print {
                    body * { visibility: hidden !important; }
                    #eos-print-sheet, #eos-print-sheet * { visibility: visible !important; }
                    #eos-print-sheet {
                        position: fixed !important;
                        inset: 0 !important;
                        background: #ffffff !important;
                        color: #0f172a !important;
                        padding: 24px !important;
                    }
                }
            `}</style>

            <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                <div className="text-xs font-bold text-text-muted">صافي مكافأة نهاية الخدمة المستحقة</div>
                <div className="text-3xl sm:text-4xl font-black font-mono text-brand-primary">
                    {fmtSar(res.netReward)} <span className="text-base font-cairo">ر.س</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-brand-primary/10 text-brand-primary border border-brand-primary/25">
                        {res.legalArticleAr}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-surface-glass text-text-primary border border-border-subtle">
                        الاستحقاق: {res.multiplierPercent}%
                    </span>
                </div>
                {res.tafqeetAr && (
                    <div className="mt-2 p-2.5 rounded-xl bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                        {res.tafqeetAr}
                    </div>
                )}
            </div>

            {res.withinProbationWindow && reason !== 'art53_probation' && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed font-medium">
                        تنبيه المادة 53 المعدّلة: مدة الخدمة المدخلة (≤ 180 يوماً) تقع ضمن الحد الأقصى لفترة التجربة؛ إذا تضمن العقد شرط تجربة فلا تستحق مكافأة عند الإنهاء خلالها.
                    </span>
                </div>
            )}

            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">مدة الخدمة الفعلية</span>
                    <span className="font-bold text-text-primary">
                        {res.years} سنة و {res.months} شهر و {res.days} يوم ({res.totalDays} يوماً)
                    </span>
                </div>
                {reason !== 'art53_probation' && (
                    <>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">عن أول 5 سنوات (نصف راتب/سنة)</span>
                            <span className="font-mono font-bold text-text-primary">{fmtSar(res.first5Amount)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">عن ما زاد على 5 سنوات (راتب كامل/سنة)</span>
                            <span className="font-mono font-bold text-text-primary">{fmtSar(res.after5Amount)} ر.س</span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">المكافأة الأساسية قبل النسبة</span>
                            <span className="font-mono font-bold text-text-primary">{fmtSar(res.baseReward)} ر.س</span>
                        </div>
                    </>
                )}
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">حالة الاستحقاق</span>
                    <span className="font-bold text-brand-primary text-left">{res.multiplierLabelAr}</span>
                </div>
            </div>

            {res.noticeGuidanceAr && (
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-text-primary">ضوابط مهلة الإشعار (تعديلات نظام العمل)</span>
                        {res.noticePeriodDays.employerNotice > 0 && (
                            <div className="flex items-center gap-1.5">
                                <span className="px-2 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary font-bold">
                                    إشعار العامل: {res.noticePeriodDays.employeeNotice} يوماً
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-300 font-bold">
                                    إشعار المنشأة: {res.noticePeriodDays.employerNotice} يوماً
                                </span>
                            </div>
                        )}
                    </div>
                    <p className="text-text-muted leading-relaxed">{res.noticeGuidanceAr}</p>
                </div>
            )}

            <CalculatorSummaryExport
                payload={{
                    toolSlug: 'saudi-eos',
                    titleAr: 'تقرير مكافأة نهاية الخدمة',
                    subtitleAr: res.legalArticleAr,
                    heroLabel: 'صافي المكافأة المستحقة',
                    heroValue: `${fmtSar(res.netReward)} ر.س`,
                    tafqeetAr: res.tafqeetAr || undefined,
                    metrics: [
                        { label: 'الأجر الفعلي الشهري', value: `${fmtSar(parseFloat(salary) || 0)} ر.س` },
                        {
                            label: 'مدة الخدمة',
                            value: `${res.years} سنة و ${res.months} شهر و ${res.days} يوم (${res.totalDays} يوماً)`,
                        },
                        ...(reason !== 'art53_probation'
                            ? [
                                  { label: 'أول 5 سنوات', value: `${fmtSar(res.first5Amount)} ر.س` },
                                  { label: 'ما زاد على 5 سنوات', value: `${fmtSar(res.after5Amount)} ر.س` },
                                  { label: 'المكافأة الأساسية', value: `${fmtSar(res.baseReward)} ر.س` },
                              ]
                            : []),
                        { label: 'نسبة الاستحقاق', value: `${res.multiplierPercent}%`, accent: true },
                        { label: 'حالة الاستحقاق', value: res.multiplierLabelAr },
                        ...(res.noticePeriodDays.employerNotice > 0
                            ? [
                                  {
                                      label: 'مهلة الإشعار (المادة 75)',
                                      value: `${res.noticePeriodDays.employeeNotice} يوم للعامل / ${res.noticePeriodDays.employerNotice} يوم للمنشأة`,
                                  },
                              ]
                            : []),
                    ],
                    chart: eosChart,
                    disclaimerAr: res.noticeGuidanceAr,
                    filenameBase: 'ri88-saudi-eos',
                }}
            />

            <div className="grid grid-cols-2 gap-2.5">
                <ToolButton type="button" size="sm" variant="secondary" onClick={handleCopyReport} className="w-full">
                    <Copy className="w-3.5 h-3.5" />
                    <span>نسخ التقرير النصي</span>
                </ToolButton>
                <ToolButton type="button" size="sm" variant="secondary" onClick={() => window.print()} className="w-full">
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة الملخص</span>
                </ToolButton>
            </div>
        </div>
    ) : (
        <div
            role="alert"
            className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold leading-relaxed"
        >
            {res.error}
        </div>
    );

    return (
        <ToolShell results={resultsPanel}>
            <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setMode('dates')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-all ${
                            mode === 'dates'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        بحساب التواريخ (بداية ونهاية)
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('manual')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-all ${
                            mode === 'manual'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        بإدخال المدة يدوياً (سنة/شهر/يوم)
                    </button>
                </div>

                <ToolInputRow label="الأجر الفعلي الشهري الأخير (الأساسي + البدلات الثابتة — المادة 2)">
                    <ToolInput
                        type="number"
                        min={0}
                        value={salary}
                        onChange={(e) => setSalary(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>

                {mode === 'dates' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="تاريخ بداية الخدمة">
                            <ToolInput
                                type="date"
                                value={startDate}
                                onChange={(e) => setCustomStartDate(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="تاريخ نهاية الخدمة">
                            <ToolInput
                                type="date"
                                value={endDate}
                                onChange={(e) => setCustomEndDate(e.target.value)}
                            />
                        </ToolInputRow>
                    </div>
                ) : (
                    <div className="grid grid-cols-3 gap-3">
                        <ToolInputRow label="السنوات">
                            <ToolInput
                                type="number"
                                min={0}
                                value={years}
                                onChange={(e) => setYears(e.target.value)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                        <ToolInputRow label="الأشهر">
                            <ToolInput
                                type="number"
                                min={0}
                                max={11}
                                value={months}
                                onChange={(e) => setMonths(e.target.value)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                        <ToolInputRow label="الأيام">
                            <ToolInput
                                type="number"
                                min={0}
                                max={364}
                                value={days}
                                onChange={(e) => setDays(e.target.value)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                    </div>
                )}

                <ToolInputRow label="سبب انتهاء العلاقة التعاقدية (نظام العمل السعودي)">
                    <ToolSelect
                        value={reason}
                        onChange={(e) => setReason(e.target.value as EosReason)}
                        title="سبب انتهاء الخدمة"
                    >
                        <option value="art84_employer">إنهاء العقد من قبل صاحب العمل — المادة 84 (100%)</option>
                        <option value="art84_expiry">انتهاء مدة العقد أو اتفاق الطرفين / القوة القاهرة — المادة 84 (100%)</option>
                        <option value="art85_resign">استقالة العامل — المادة 85 (0% / ثلث / ثلثان / 100%)</option>
                        <option value="art87_female">إنهاء العاملة للعقد بسبب الزواج أو الإنجاب — المادة 87 (100%)</option>
                        <option value="art81_breach">ترك العامل العمل لإخلال صاحب العمل — المادة 81 (100%)</option>
                        <option value="art80_cause">فسخ العقد بموجب المادة 80 (فصل تأديبي — 0%)</option>
                        <option value="art53_probation">إنهاء خلال فترة التجربة (حتى 180 يوماً) — المادة 53 المعدّلة (0%)</option>
                    </ToolSelect>
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 3. Saudi Vacation & Statutory Leaves Calculator (saudi-vacation)
// ------------------------------------------------------------------
function VacationCalculator() {
    const [salary, setSalary] = useState('9000');
    const [days, setDays] = useState('21');
    const [leaveType, setLeaveType] = useState<SaudiLeaveType>('annual');
    const todayIso = useClientTodayIso();
    const [customStartDate, setCustomStartDate] = useState<string | null>(null);
    const startDate = customStartDate ?? todayIso;
    const [serviceYears, setServiceYears] = useState<'under5' | '5plus'>('under5');

    const handleLeaveTypeChange = (next: SaudiLeaveType) => {
        setLeaveType(next);
        switch (next) {
            case 'annual':
                setDays(serviceYears === '5plus' ? '30' : '21');
                break;
            case 'maternity':
                setDays('84');
                break;
            case 'marriage':
            case 'bereavement_close':
                setDays('5');
                break;
            case 'paternity':
            case 'bereavement_sibling':
                setDays('3');
                break;
            case 'encashment':
                break;
        }
    };

    const parsedSalary = parseFloat(salary) || 0;
    const parsedDays = parseFloat(days) || 0;

    const res = useMemo(
        () =>
            calculateSaudiVacation({
                salary: parsedSalary,
                days: parsedDays,
                startDate: leaveType === 'encashment' ? undefined : startDate,
                serviceYears,
                leaveType,
            }),
        [parsedSalary, parsedDays, startDate, serviceYears, leaveType]
    );

    const fmtSar = (n: number) =>
        n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const vacChart = useMemo(() => {
        if (!res.valid) return undefined;
        if (leaveType === 'encashment') {
            return {
                kind: 'donut' as const,
                titleAr: 'توزيع بدل الإجازة مقارنة بالراتب الشهري',
                unit: 'ر.س',
                data: [
                    { name: 'تعويض الإجازة المستحق', value: res.vacationPay, color: '#14B8A6' },
                    { name: 'الراتب الشهري المرجعي', value: parsedSalary, color: '#6366F1' },
                ].filter((d) => d.value > 0),
            };
        }
        const extraDays = Math.max(0, Math.round((parsedDays - res.statutoryDays) * 100) / 100);
        return {
            kind: 'donut' as const,
            titleAr: 'توزيع رصيد أيام الإجازة',
            unit: 'يوم',
            data: [
                {
                    name: 'أيام الإجازة المطلوبة',
                    value: Math.min(parsedDays, res.statutoryDays || parsedDays),
                    color: '#14B8A6',
                },
                ...(res.remainingBalance > 0
                    ? [{ name: 'الرصيد المتبقي', value: res.remainingBalance, color: '#10B981' }]
                    : []),
                ...(extraDays > 0
                    ? [{ name: 'أيام إضافية فوق الاستحقاق', value: extraDays, color: '#F59E0B' }]
                    : []),
            ].filter((d) => d.value > 0),
        };
    }, [leaveType, parsedDays, parsedSalary, res]);

    const resultsPanel = res.valid ? (
        <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                <div className="text-xs font-bold text-text-muted">راتب / بدل الإجازة المستحق</div>
                <div className="text-3xl font-black font-mono text-brand-primary">
                    {fmtSar(res.vacationPay)} ر.س
                </div>
                <div className="text-xs text-text-muted">الأجر اليومي: {res.dailyWage.toFixed(2)} ر.س</div>
                {res.tafqeetAr && (
                    <div className="mt-2 p-2 rounded-lg bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                        {res.tafqeetAr}
                    </div>
                )}
            </div>

            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                <div className="p-3 flex justify-between gap-2">
                    <span className="text-text-muted">
                        {res.leaveTitleAr} ({res.legalArticleAr})
                    </span>
                    <span className="font-bold text-text-primary shrink-0">{res.statutoryDays} يوماً</span>
                </div>
                {leaveType !== 'encashment' && (
                    <div className="p-3 flex justify-between">
                        <span className="text-text-muted">الرصيد المتبقي بعد الإجازة</span>
                        <span className="font-bold text-emerald-600">{res.remainingBalance} يوماً</span>
                    </div>
                )}
                {leaveType !== 'encashment' && res.returnDateGregorianAr ? (
                    <>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">تاريخ العودة للعمل (ميلادي)</span>
                            <span className="font-bold text-text-primary">
                                {res.returnWeekdayAr}، {res.returnDateGregorianAr}
                            </span>
                        </div>
                        <div className="p-3 flex justify-between">
                            <span className="text-text-muted">تاريخ العودة للعمل (هجري أم القرى)</span>
                            <span className="font-bold text-brand-primary">{res.returnDateHijriAr}</span>
                        </div>
                    </>
                ) : leaveType !== 'encashment' && startDate ? (
                    <div className="p-3 text-amber-600 font-bold">
                        تاريخ العودة خارج النطاق المدعوم للتقويم (يرجى إدخال عدد أيام واقعي).
                    </div>
                ) : null}
            </div>

            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle text-xs text-text-muted leading-relaxed">
                <span className="font-bold text-brand-primary">الضابط النظامي: </span>
                {res.policyNoteAr}
            </div>

            <CalculatorSummaryExport
                payload={{
                    toolSlug: 'saudi-vacation',
                    titleAr: 'حساب إجازة نظام العمل السعودي',
                    subtitleAr: `${res.leaveTitleAr} — ${res.legalArticleAr}`,
                    heroLabel: 'راتب / بدل الإجازة المستحق',
                    heroValue: `${fmtSar(res.vacationPay)} ر.س`,
                    tafqeetAr: res.tafqeetAr || undefined,
                    metrics: [
                        { label: 'نوع الإجازة', value: res.leaveTitleAr },
                        { label: 'الأجر اليومي', value: `${fmtSar(res.dailyWage)} ر.س` },
                        { label: 'عدد الأيام', value: `${parsedDays} يوماً` },
                        { label: 'الاستحقاق النظامي', value: `${res.statutoryDays} يوماً` },
                        { label: 'الرصيد المتبقي', value: `${res.remainingBalance} يوماً` },
                        ...(res.returnDateGregorianAr
                            ? [
                                  {
                                      label: 'تاريخ العودة (ميلادي)',
                                      value: `${res.returnWeekdayAr}، ${res.returnDateGregorianAr}`,
                                  },
                                  {
                                      label: 'تاريخ العودة (هجري)',
                                      value: res.returnDateHijriAr ?? '',
                                      accent: true,
                                  },
                              ]
                            : []),
                    ],
                    chart: vacChart,
                    disclaimerAr: res.policyNoteAr,
                    filenameBase: 'ri88-saudi-vacation',
                }}
            />
        </div>
    ) : (
        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
            {res.error}
        </div>
    );

    return (
        <ToolShell results={resultsPanel}>
            <div className="space-y-4">
                <ToolInputRow label="نوع الإجازة (نظام العمل السعودي المعدّل 2025–2027)">
                    <ToolSelect
                        value={leaveType}
                        onChange={(e) => handleLeaveTypeChange(e.target.value as SaudiLeaveType)}
                        title="نوع الإجازة"
                    >
                        <option value="annual">إجازة سنوية اعتيادية — المادة 109 (21 أو 30 يوماً)</option>
                        <option value="maternity">إجازة الوضع للمرأة العاملة — المادة 151 المعدّلة (12 أسبوعاً / 84 يوماً)</option>
                        <option value="marriage">إجازة زواج — المادة 113 (5 أيام)</option>
                        <option value="paternity">إجازة مولود للأب — المادة 113 (3 أيام)</option>
                        <option value="bereavement_close">إجازة وفاة (الزوج/الأصول/الفروع) — المادة 113 (5 أيام)</option>
                        <option value="bereavement_sibling">إجازة وفاة الأخ أو الأخت — المادة 113 المعدّلة (3 أيام)</option>
                        <option value="encashment">تعويض رصيد الإجازات عند نهاية الخدمة — المادة 111</option>
                    </ToolSelect>
                </ToolInputRow>

                {(leaveType === 'annual' || leaveType === 'encashment') && (
                    <ToolInputRow label="مدة الخدمة لدى صاحب العمل (المادة 109)">
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setServiceYears('under5');
                                    if (leaveType === 'annual') setDays('21');
                                }}
                                className={`py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                    serviceYears === 'under5'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-base text-text-muted border-border-subtle'
                                }`}
                            >
                                أقل من 5 سنوات (21 يوماً)
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setServiceYears('5plus');
                                    if (leaveType === 'annual') setDays('30');
                                }}
                                className={`py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                    serviceYears === '5plus'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-base text-text-muted border-border-subtle'
                                }`}
                            >
                                5 سنوات فأكثر (30 يوماً)
                            </button>
                        </div>
                    </ToolInputRow>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="الراتب الشهري الإجمالي (ر.س)">
                        <ToolInput
                            type="number"
                            min={0}
                            value={salary}
                            onChange={(e) => setSalary(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow
                        label={
                            leaveType === 'encashment'
                                ? 'عدد أيام الرصيد المتبقي للتعويض'
                                : 'عدد أيام الإجازة المطلوبة'
                        }
                    >
                        <ToolInput
                            type="number"
                            min={1}
                            value={days}
                            onChange={(e) => setDays(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                </div>

                {leaveType !== 'encashment' && (
                    <ToolInputRow label="تاريخ بداية الإجازة (لحساب تاريخ المباشرة)">
                        <ToolInput
                            type="date"
                            value={startDate}
                            onChange={(e) => setCustomStartDate(e.target.value)}
                        />
                    </ToolInputRow>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 4. Saudi IBAN Validator & Generator (prod-iban)
// ------------------------------------------------------------------
export function IbanValidator() {
    const [tab, setTab] = useState<'validate' | 'generate'>('validate');
    const [iban, setIban] = useState('SA03 8000 0000 6080 1016 7519');
    const [bankCode, setBankCode] = useState('80');
    const [accountNum, setAccountNum] = useState('608010167519');

    const validated = useMemo(() => parseSaudiIBAN(iban), [iban]);
    const generated = useMemo(() => generateSaudiIBAN(bankCode, accountNum), [bankCode, accountNum]);
    const activeInfo = tab === 'validate' ? validated : generated;

    const samples = [
        { label: 'الراجحي (80)', val: 'SA03 8000 0000 6080 1016 7519' },
        { label: 'الأهلي (10)', val: generateSaudiIBAN('10', '123456789012').formatted },
        { label: 'الإنماء (05)', val: generateSaudiIBAN('05', '68201234567800').formatted },
    ];

    const resultsPanel = (
        <div className="space-y-4">
            <div
                className={`p-4 rounded-2xl border flex items-start gap-3 ${
                    activeInfo.valid
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
                        : 'bg-red-500/10 border-red-500/30 text-red-600'
                }`}
            >
                {activeInfo.valid ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                ) : (
                    <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                    <div className="font-black text-sm">
                        {activeInfo.valid ? 'رقم آيبان سعودي صحيح (ISO 7064 Mod-97 ✓)' : 'رقم الآيبان غير صالح'}
                    </div>
                    {activeInfo.reason && <div className="text-xs mt-1">{activeInfo.reason}</div>}
                </div>
            </div>

            {activeInfo.valid && (
                <>
                    <div className="p-4 rounded-xl bg-surface-base border border-border-subtle text-center space-y-2">
                        <div className="text-xs font-bold text-text-muted">الآيبان المنسّق</div>
                        <div dir="ltr" className="text-base sm:text-lg font-mono font-black text-brand-primary tracking-wider select-all">
                            {activeInfo.formatted}
                        </div>
                        <div className="flex justify-center gap-2 pt-1">
                            <ToolButton
                                type="button"
                                size="sm"
                                onClick={() => copyText(activeInfo.formatted, 'تم نسخ الآيبان المنسّق')}
                            >
                                <Copy className="w-3.5 h-3.5" />
                                <span>نسخ منسّق</span>
                            </ToolButton>
                            <ToolButton
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => copyText(activeInfo.cleaned, 'تم نسخ الآيبان بدون مسافات')}
                            >
                                <Copy className="w-3.5 h-3.5" />
                                <span>نسخ متصل</span>
                            </ToolButton>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">البنك السعودي (SAMA)</div>
                            <div className="font-bold text-text-primary mt-1 flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                                <span>{activeInfo.bankName}</span>
                            </div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">رمز البلد / التحقق / البنك</div>
                            <div dir="ltr" className="font-mono font-bold text-text-primary mt-1 text-right">
                                {activeInfo.countryCode} • {activeInfo.checkDigits} • {activeInfo.bankCode}
                            </div>
                        </div>
                        <div className="col-span-2 p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">رقم الحساب الأساسي (18 خانة)</div>
                            <div dir="ltr" className="font-mono font-bold text-text-primary mt-1 text-right">
                                {activeInfo.accountNumber}
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );

    return (
        <ToolShell results={resultsPanel}>
            <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setTab('validate')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-all ${
                            tab === 'validate'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        التحقق من آيبان
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('generate')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-all ${
                            tab === 'generate'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        إنشاء آيبان من رقم الحساب
                    </button>
                </div>

                {tab === 'validate' ? (
                    <div className="space-y-3">
                        <ToolInputRow label="رقم الآيبان السعودي (24 خانة يبدأ بـ SA)">
                            <ToolInput
                                value={iban}
                                onChange={(e) => setIban(e.target.value)}
                                dir="ltr"
                                className="font-mono uppercase"
                                placeholder="SA00 0000 0000 0000 0000 0000"
                            />
                        </ToolInputRow>
                        <div className="flex flex-wrap gap-2">
                            {samples.map((s) => (
                                <button
                                    key={s.label}
                                    type="button"
                                    onClick={() => setIban(s.val)}
                                    className="px-2.5 py-1.5 rounded-lg bg-surface-base border border-border-subtle text-xs font-bold text-text-muted hover:text-brand-primary hover:border-brand-primary/40 transition-colors cursor-pointer"
                                >
                                    مثال: {s.label}
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <ToolInputRow label="اختر البنك السعودي (رمز SAMA)">
                            <ToolSelect
                                value={bankCode}
                                onChange={(e) => setBankCode(e.target.value)}
                                title="البنك السعودي"
                            >
                                {Object.entries(SAMA_BANK_CODES).map(([code, name]) => (
                                    <option key={code} value={code}>
                                        {code} — {name}
                                    </option>
                                ))}
                            </ToolSelect>
                        </ToolInputRow>
                        <ToolInputRow label="رقم الحساب البنكي (حتى 18 رقماً — يُكمَّل بأصفار يساراً تلقائياً)">
                            <ToolInput
                                value={accountNum}
                                onChange={(e) => setAccountNum(e.target.value.replace(/\D/g, '').slice(0, 18))}
                                dir="ltr"
                                className="font-mono"
                                placeholder="608010167519"
                            />
                        </ToolInputRow>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 5. Complete Arabic Financial Tafqeet (saudi-tafqeet)
// ------------------------------------------------------------------
function TafqeetTool() {
    const [amount, setAmount] = useState('25750.50');
    const [currency, setCurrency] = useState<TafqeetCurrencyCode>('SAR');
    const [includeSuffix, setIncludeSuffix] = useState(true);

    const parsedNum = parseFloat(amount.replace(/,/g, ''));
    const output = useMemo(() => {
        if (!Number.isFinite(parsedNum)) return '';
        return tafqeet(parsedNum, { currency, includeSuffix });
    }, [parsedNum, currency, includeSuffix]);

    const presets = ['1500', '25750.50', '1250000', '1000000000'];

    return (
        <ToolShell
            results={
                output ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                            <div className="text-xs font-bold text-text-muted">المبلغ بالحروف العربية</div>
                            <div className="text-lg sm:text-xl font-black text-text-primary leading-relaxed">
                                {output}
                            </div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => copyText(output, 'تم نسخ نص التفقيط')}
                            className="w-full"
                        >
                            <Copy className="w-4 h-4" />
                            <span>نسخ النص</span>
                        </ToolButton>
                    </div>
                ) : null
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="المبلغ الرقمي (يدعم الكسور والهللات حتى التريليونات)">
                    <ToolInput
                        type="number"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        dir="ltr"
                        className="font-mono text-lg"
                    />
                </ToolInputRow>

                <div className="flex flex-wrap gap-2">
                    {presets.map((p) => (
                        <button
                            key={p}
                            type="button"
                            onClick={() => setAmount(p)}
                            className="px-3 py-1.5 rounded-lg bg-surface-base border border-border-subtle text-xs font-mono font-bold text-text-muted hover:text-brand-primary hover:border-brand-primary/40 cursor-pointer"
                        >
                            {Number(p).toLocaleString('en-US')}
                        </button>
                    ))}
                </div>

                <ToolInputRow label="العملة">
                    <ToolSelect
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value as TafqeetCurrencyCode)}
                        title="العملة"
                    >
                        <option value="SAR">ريال سعودي / هللة (SAR)</option>
                        <option value="AED">درهم إماراتي / فلس (AED)</option>
                        <option value="KWD">دينار كويتي / فلس (KWD)</option>
                        <option value="USD">دولار أمريكي / سنت (USD)</option>
                        <option value="NONE">رقم عربي بدون عملة</option>
                    </ToolSelect>
                </ToolInputRow>

                {currency !== 'NONE' && (
                    <ToolCheckbox
                        label='إضافة عبارة "فقط لا غير" في نهاية النص'
                        checked={includeSuffix}
                        onChange={setIncludeSuffix}
                    />
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 6. Saudi National & Islamic Events Live Countdown (saudi-events)
// ------------------------------------------------------------------
function SaudiEvents() {
    const initialNow = useClientNowDate();
    const [tickNow, setTickNow] = useState<Date | null>(null);
    const now = tickNow ?? initialNow;

    useEffect(() => {
        const timer = setInterval(() => setTickNow(new Date()), 1000);
        return () => clearInterval(timer);
    }, []);

    const events = useMemo(() => (now ? getSaudiUpcomingEvents(now) : []), [now]);
    const nextEvent = events[0];

    return (
        <ToolShell layout="single">
            {!now || !nextEvent ? (
                <div className="p-8 text-center text-sm text-text-muted">جاري تحميل العد التنازلي للمناسبات...</div>
            ) : (
                <div className="space-y-6">
                    {/* Hero Next Event */}
                    <div className="p-6 rounded-2xl bg-surface-base border border-brand-primary/35 text-center space-y-4">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-primary/10 text-brand-primary text-xs font-bold">
                            <Clock className="w-3.5 h-3.5" />
                            <span>أقرب مناسبة قادمة</span>
                        </div>
                        <h3 className="text-2xl sm:text-3xl font-black text-text-primary">{nextEvent.titleAr}</h3>
                        <div className="text-xs sm:text-sm text-text-muted">
                            {nextEvent.weekdayAr} • {nextEvent.gregorianFormattedAr} • {nextEvent.hijriFormattedAr}
                        </div>

                        {nextEvent.isToday ? (
                            <div className="inline-block px-5 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 font-black text-lg border border-emerald-500/30">
                                اليوم هو يوم المناسبة! كل عام وأنتم بخير 🎉
                            </div>
                        ) : (
                            <div className="grid grid-cols-4 gap-2 sm:gap-4 max-w-md mx-auto pt-2">
                                {[
                                    { label: 'يوم', val: nextEvent.days },
                                    { label: 'ساعة', val: nextEvent.hours },
                                    { label: 'دقيقة', val: nextEvent.minutes },
                                    { label: 'ثانية', val: nextEvent.seconds },
                                ].map((box) => (
                                    <div
                                        key={box.label}
                                        className="p-3 rounded-xl bg-surface-raised border border-border-subtle"
                                    >
                                        <div className="text-2xl sm:text-3xl font-black font-mono text-brand-primary">
                                            {String(box.val).padStart(2, '0')}
                                        </div>
                                        <div className="text-[11px] font-bold text-text-muted mt-0.5">{box.label}</div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* All 7 Events Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {events.map((ev) => (
                            <div
                                key={ev.id}
                                className="p-4 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between gap-3"
                            >
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span
                                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                                ev.category === 'national'
                                                    ? 'bg-emerald-500/10 text-emerald-600'
                                                    : 'bg-brand-primary/10 text-brand-primary'
                                            }`}
                                        >
                                            {ev.category === 'national' ? 'وطنية' : 'إسلامية'}
                                        </span>
                                        <h4 className="font-bold text-sm text-text-primary truncate">{ev.titleAr}</h4>
                                    </div>
                                    <div className="text-xs text-text-muted flex items-center gap-1.5">
                                        <Calendar className="w-3.5 h-3.5 shrink-0" />
                                        <span>
                                            {ev.gregorianFormattedAr} ({ev.hijriFormattedAr})
                                        </span>
                                    </div>
                                </div>
                                <div className="shrink-0 text-center px-3 py-2 rounded-xl bg-surface-raised border border-border-subtle min-w-[74px]">
                                    {ev.isToday ? (
                                        <span className="text-xs font-black text-emerald-600">اليوم</span>
                                    ) : (
                                        <>
                                            <div className="text-lg font-black font-mono text-brand-primary">{ev.days}</div>
                                            <div className="text-[10px] font-bold text-text-muted">يوم متبقٍ</div>
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 7. Saudi RETT 5% Real Estate Tax Calculator (saudi-rett)
// ------------------------------------------------------------------
function RETTCalculator() {
    const [price, setPrice] = useState('1200000');
    const [isFirstHome, setIsFirstHome] = useState(true);
    const [includeBrokerage, setIncludeBrokerage] = useState(true);

    const res = useMemo(
        () =>
            calculateSaudiRett({
                propertyPrice: parseFloat(price) || 0,
                isFirstHome,
                includeBrokerage,
            }),
        [price, isFirstHome, includeBrokerage]
    );

    const copySummary = () => {
        const text = [
            'ملخص ضريبة التصرفات العقارية (RETT 5%)',
            `قيمة العقار: ${res.propertyPrice.toLocaleString()} ر.س`,
            `الإعفاء (المسكن الأول): ${res.exemptionAmount.toLocaleString()} ر.س`,
            `الضريبة المستحقة: ${res.taxDue.toLocaleString()} ر.س`,
            includeBrokerage
                ? `السعي (2.5%): ${res.brokerageFee.toLocaleString()} ر.س + ضريبة السعي (15%): ${res.brokerageVat.toLocaleString()} ر.س`
                : null,
            `الإجمالي الكلي للدفع: ${res.totalPayable.toLocaleString()} ر.س`,
            `التفقيط: ${res.tafqeetTotalAr}`,
        ]
            .filter(Boolean)
            .join('\n');
        copyText(text, 'تم نسخ ملخص حساب العقار');
    };

    return (
        <ToolShell
            results={
                res.valid === false ? (
                    <div
                        role="alert"
                        className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold"
                    >
                        {res.error || 'القيم المدخلة تتجاوز النطاق الرياضي المدعوم'}
                    </div>
                ) : res.propertyPrice > 0 ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                            <div className="text-xs font-bold text-text-muted">الإجمالي الكلي المطلوب سداده</div>
                            <div className="text-3xl font-black font-mono text-brand-primary">
                                {res.totalPayable.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                            </div>
                            {res.tafqeetTotalAr && (
                                <div className="mt-2 p-2 rounded-lg bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                                    {res.tafqeetTotalAr}
                                </div>
                            )}
                        </div>

                        <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">قيمة العقار</span>
                                <span className="font-mono font-bold text-text-primary">
                                    {res.propertyPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                </span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">ضريبة التصرفات العقارية (5%)</span>
                                <span className="font-mono font-bold text-text-primary">
                                    {res.taxBeforeExemption.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                </span>
                            </div>
                            {res.exemptionAmount > 0 && (
                                <div className="p-3 flex justify-between">
                                    <span className="text-emerald-600 font-bold">إعفاء المسكن الأول (حتى مليون ر.س)</span>
                                    <span className="font-mono font-bold text-emerald-600">
                                        -{res.exemptionAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                    </span>
                                </div>
                            )}
                            <div className="p-3 flex justify-between">
                                <span className="font-bold text-text-primary">صافي الضريبة المستحقة</span>
                                <span className="font-mono font-black text-brand-primary">
                                    {res.taxDue.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                </span>
                            </div>
                            {includeBrokerage && (
                                <>
                                    <div className="p-3 flex justify-between">
                                        <span className="text-text-muted">عمولة السعي العقاري (2.5%)</span>
                                        <span className="font-mono font-bold text-text-primary">
                                            {res.brokerageFee.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                        </span>
                                    </div>
                                    <div className="p-3 flex justify-between">
                                        <span className="text-text-muted">ضريبة القيمة المضافة على السعي (15%)</span>
                                        <span className="font-mono font-bold text-text-primary">
                                            {res.brokerageVat.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>

                        <ToolButton type="button" size="sm" onClick={copySummary} className="w-full">
                            <Copy className="w-3.5 h-3.5" />
                            <span>نسخ الملخص</span>
                        </ToolButton>
                    </div>
                ) : null
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="قيمة العقار (ريال سعودي)">
                    <ToolInput
                        type="number"
                        min={0}
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        dir="ltr"
                        className="font-mono text-lg"
                    />
                </ToolInputRow>

                <ToolCheckbox
                    label="شهادة إعفاء المسكن الأول (تتحمل الدولة الضريبة حتى 1,000,000 ر.س)"
                    checked={isFirstHome}
                    onChange={setIsFirstHome}
                />

                <ToolCheckbox
                    label="احتساب عمولة السعي العقاري (2.5% + 15% ضريبة القيمة المضافة)"
                    checked={includeBrokerage}
                    onChange={setIncludeBrokerage}
                />
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// Router Switch (All 13 Saudi Slugs Explicitly Routed)
// ------------------------------------------------------------------
export default function SaudiTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'saudi-zatca-qr':
            return <ZatcaQrTool />;
        case 'prod-inv':
            return <InvoiceGenerator />;
        case 'saudi-eos':
            return <EOSCalculator />;
        case 'saudi-vacation':
            return <VacationCalculator />;
        case 'saudi-events':
            return <SaudiEvents />;
        case 'prod-iban':
            return <IbanValidator />;
        case 'saudi-tafqeet':
            return <TafqeetTool />;
        case 'saudi-rett':
            return <RETTCalculator />;
        case 'cv-builder':
            return <CvBuilderTool />;
        case 'saudi-quote-receipt':
            return <SaudiQuoteReceiptTool />;
        case 'saudi-car-lease':
            return <SaudiCarLeaseTool />;
        case 'saudi-inheritance':
            return <SaudiInheritanceTool />;
        case 'saudi-pdpl-policy':
            return <SaudiPdplTool />;
        default:
            return null;
    }
}
