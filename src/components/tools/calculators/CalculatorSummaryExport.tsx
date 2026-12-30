"use client";

import React, { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Check, FileDown, ImageDown, Loader2, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';
import { useTheme } from '@/components/ThemeProvider';
import {
    exportCalculatorReportPdf,
    formatWhatsAppSummary,
    renderSummaryCardPng,
    sanitizeExportFilename,
    type CalculatorExportPayload,
} from '@/lib/tools/calculatorExport';

const CalculatorChart = dynamic(
    () => import('./CalculatorChart').then((m) => m.CalculatorChart),
    {
        ssr: false,
        loading: () => (
            <div className="w-full h-[240px] rounded-xl bg-surface-base/70 border border-border-subtle animate-pulse" />
        ),
    }
);

function downloadBytes(bytes: Uint8Array, filename: string, mime: string) {
    const safeCopy = new Uint8Array(bytes.byteLength);
    safeCopy.set(bytes);
    const blob = new Blob([safeCopy], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    try {
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
    } finally {
        anchor.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export function CalculatorSummaryExport({
    payload,
    className = '',
}: {
    payload: CalculatorExportPayload;
    className?: string;
}) {
    const { theme } = useTheme();
    const [exportingPdf, setExportingPdf] = useState(false);
    const [exportingPng, setExportingPng] = useState(false);
    const [copiedWa, setCopiedWa] = useState(false);
    const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (copyTimerRef.current) {
                clearTimeout(copyTimerRef.current);
            }
        };
    }, []);

    const handleExportPdf = async () => {
        if (exportingPdf) return;
        setExportingPdf(true);
        try {
            const pdfBytes = await exportCalculatorReportPdf(payload);
            downloadBytes(
                pdfBytes,
                sanitizeExportFilename(payload.filenameBase, 'pdf'),
                'application/pdf'
            );
            toast.success('تم تصدير التقرير بصيغة PDF بنجاح');
        } catch {
            toast.error('تعذر إنشاء ملف PDF — يرجى المحاولة مرة أخرى');
        } finally {
            setExportingPdf(false);
        }
    };

    const handleExportPng = async () => {
        if (exportingPng) return;
        setExportingPng(true);
        try {
            const pngBytes = await renderSummaryCardPng(payload, theme);
            downloadBytes(
                pngBytes,
                sanitizeExportFilename(payload.filenameBase, 'png'),
                'image/png'
            );
            toast.success('تم حفظ بطاقة الملخص كصورة PNG');
        } catch {
            toast.error('تعذر حفظ بطاقة الصورة PNG — يرجى المحاولة مرة أخرى');
        } finally {
            setExportingPng(false);
        }
    };

    const handleCopyWhatsApp = async () => {
        try {
            const text = formatWhatsAppSummary(payload);
            await navigator.clipboard.writeText(text);
            setCopiedWa(true);
            toast.success('تم نسخ ملخص واتساب بنجاح');
            if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
            copyTimerRef.current = setTimeout(() => setCopiedWa(false), 2000);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة — يرجى التحقق من صلاحيات المتصفح');
        }
    };

    return (
        <div className={`space-y-3 ${className}`} dir="rtl">
            {payload.chart && (
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle">
                    <CalculatorChart chart={payload.chart} />
                </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                    type="button"
                    data-testid="calc-export-pdf"
                    onClick={handleExportPdf}
                    disabled={exportingPdf}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold bg-brand-primary text-white hover:bg-brand-primary/90 disabled:opacity-60 transition-colors cursor-pointer"
                >
                    {exportingPdf ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <FileDown className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>تحميل تقرير PDF</span>
                </button>

                <button
                    type="button"
                    data-testid="calc-export-png"
                    onClick={handleExportPng}
                    disabled={exportingPng}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold bg-surface-raised text-text-primary border border-border-subtle hover:border-brand-primary/50 hover:text-brand-primary disabled:opacity-60 transition-colors cursor-pointer"
                >
                    {exportingPng ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <ImageDown className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>حفظ بطاقة PNG</span>
                </button>

                <button
                    type="button"
                    data-testid="calc-copy-whatsapp"
                    onClick={handleCopyWhatsApp}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 hover:bg-emerald-500/20 transition-colors cursor-pointer"
                >
                    {copiedWa ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                        <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{copiedWa ? 'تم النسخ!' : 'نسخ ملخص واتساب'}</span>
                </button>
            </div>
        </div>
    );
}
