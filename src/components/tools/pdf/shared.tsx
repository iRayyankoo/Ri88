"use client";

import React, { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeftRight, FileText, ShieldCheck, Sparkles, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { usePdfPipeline } from '@/context/PdfPipelineContext';
import { getToolBySlug } from '@/data/tools';

export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadUint8Array(bytes: Uint8Array, filename: string, mime = 'application/pdf') {
    const safeCopy = new Uint8Array(bytes);
    const blob = new Blob([safeCopy], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(text: string, filename: string, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyToClipboard(text: string, successMsg = 'تم النسخ إلى الحافظة') {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(successMsg);
    } catch {
        toast.error('تعذر النسخ إلى الحافظة');
    }
}

export function LocalPrivacyBadge() {
    return (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>معالجة محلية 100% داخل متصفحك — ملفاتك لا تُرفع لأي خادم</span>
        </div>
    );
}

interface FileDropzoneProps {
    accept: string;
    multiple?: boolean;
    label: string;
    sublabel?: string;
    onFiles: (files: File[]) => void;
    selectedSummary?: { name: string; size: number; pages?: number } | null;
    onClear?: () => void;
}

export function FileDropzone({
    accept,
    multiple = false,
    label,
    sublabel,
    onFiles,
    selectedSummary,
    onClear,
}: FileDropzoneProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);

    const handleFileList = (list: FileList | null) => {
        if (!list || list.length === 0) return;
        const arr = Array.from(list);
        onFiles(arr);
        if (inputRef.current) {
            inputRef.current.value = '';
        }
    };

    return (
        <div className="space-y-2.5">
            <div
                role="button"
                tabIndex={0}
                aria-label={label}
                onClick={() => inputRef.current?.click()}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        inputRef.current?.click();
                    }
                }}
                onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    handleFileList(e.dataTransfer.files);
                }}
                className={`p-6 rounded-2xl border-2 border-dashed text-center transition-all cursor-pointer ${
                    dragging
                        ? 'border-brand-primary bg-brand-primary/10'
                        : 'border-border-strong bg-surface-base hover:border-brand-primary/50 hover:bg-surface-glass'
                }`}
            >
                <input
                    ref={inputRef}
                    type="file"
                    accept={accept}
                    multiple={multiple}
                    onChange={(e) => handleFileList(e.target.files)}
                    className="hidden"
                />
                <div className="w-11 h-11 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto mb-3">
                    <Upload className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-text-primary font-cairo">{label}</div>
                {sublabel && <div className="text-xs text-text-muted mt-1">{sublabel}</div>}
            </div>

            {selectedSummary && (
                <div className="p-3 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs font-bold text-text-primary truncate">{selectedSummary.name}</div>
                            <div className="text-[11px] text-text-muted">
                                {formatBytes(selectedSummary.size)}
                                {typeof selectedSummary.pages === 'number' && ` • ${selectedSummary.pages} صفحة`}
                            </div>
                        </div>
                    </div>
                    {onClear && (
                        <button
                            type="button"
                            onClick={onClear}
                            title="إزالة الملف"
                            className="p-1.5 rounded-lg text-text-muted hover:text-red-600 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

/**
 * All 23 PDF-accepting tools (every PDF tool except img-to-pdf and md-html-to-pdf).
 */
export const PDF_PIPELINE_RECEIVER_SLUGS: readonly string[] = [
    'pdf-merge',
    'pdf-split',
    'pdf-rem',
    'pdf-ord',
    'pdf-rotate',
    'pdf-crop',
    'pdf-sign',
    'pdf-annotate',
    'pdf-header-footer',
    'pdf-watermark',
    'pdf-page-num',
    'pdf-protect',
    'pdf-unlock',
    'pdf-redact',
    'pdf-metadata',
    'pdf-ocr',
    'pdf-to-word',
    'pdf-to-img',
    'pdf-extract-text',
    'pdf-compress',
    'pdf-compare',
    'pdf-nup',
    'pdf-extract-images',
] as const;

const PIPELINE_FALLBACK_LABELS: Record<string, string> = {
    'pdf-merge': 'دمج ملفات PDF',
    'pdf-split': 'تقسيم ملف PDF',
    'pdf-rem': 'حذف صفحات PDF',
    'pdf-ord': 'ترتيب صفحات PDF',
    'pdf-rotate': 'تدوير صفحات PDF',
    'pdf-crop': 'قص صفحات PDF',
    'pdf-sign': 'توقيع وختم PDF',
    'pdf-annotate': 'تعبئة وتعليق PDF',
    'pdf-header-footer': 'ترويسة وتذييل PDF',
    'pdf-watermark': 'علامة مائية PDF',
    'pdf-page-num': 'ترقيم صفحات PDF',
    'pdf-protect': 'حماية PDF بكلمة مرور',
    'pdf-unlock': 'فك قفل PDF',
    'pdf-redact': 'تعتيم PDF الحقيقي',
    'pdf-metadata': 'بيانات PDF الوصفية',
    'pdf-ocr': 'التعرف الضوئي OCR',
    'pdf-to-word': 'تحويل PDF إلى Word',
    'pdf-to-img': 'تحويل PDF إلى صور',
    'pdf-extract-text': 'استخراج نص PDF',
    'pdf-compress': 'ضغط ملف PDF',
    'pdf-compare': 'مقارنة ملفات PDF',
    'pdf-nup': 'تجميع صفحات N-Up',
    'pdf-extract-images': 'استخراج صور PDF',
};

const DEFAULT_SUGGESTED_TARGETS = [
    'pdf-sign',
    'pdf-page-num',
    'pdf-compress',
    'pdf-protect',
    'pdf-split',
];

function getPipelineToolLabel(slug: string): string {
    return getToolBySlug(slug)?.titleAr ?? PIPELINE_FALLBACK_LABELS[slug] ?? slug;
}

export interface PdfPipelineActionBarProps {
    bytes: Uint8Array;
    filename: string;
    pageCount?: number;
    currentToolId: string;
    suggestedTargets?: string[];
}

export function PdfPipelineActionBar({
    bytes,
    filename,
    pageCount,
    currentToolId,
    suggestedTargets,
}: PdfPipelineActionBarProps) {
    const router = useRouter();
    const { stageFile } = usePdfPipeline();
    const [selectedMore, setSelectedMore] = useState('');

    const receiverSet = useMemo(() => new Set(PDF_PIPELINE_RECEIVER_SLUGS), []);

    const quickTargets = useMemo(() => {
        const base = suggestedTargets && suggestedTargets.length > 0
            ? suggestedTargets
            : DEFAULT_SUGGESTED_TARGETS;
        const filtered = base.filter(
            (slug, idx) =>
                slug !== currentToolId &&
                receiverSet.has(slug) &&
                base.indexOf(slug) === idx
        );
        if (filtered.length >= 4) return filtered.slice(0, 5);
        for (const fallback of PDF_PIPELINE_RECEIVER_SLUGS) {
            if (filtered.length >= 4) break;
            if (fallback !== currentToolId && !filtered.includes(fallback)) {
                filtered.push(fallback);
            }
        }
        return filtered;
    }, [suggestedTargets, currentToolId, receiverSet]);

    const remainingTargets = useMemo(
        () =>
            PDF_PIPELINE_RECEIVER_SLUGS.filter(
                (slug) => slug !== currentToolId && !quickTargets.includes(slug)
            ),
        [currentToolId, quickTargets]
    );

    const handleContinue = (targetSlug: string) => {
        if (!targetSlug || targetSlug === currentToolId || !receiverSet.has(targetSlug)) return;
        stageFile({
            bytes: bytes.slice(),
            filename,
            pageCount,
            sourceToolId: currentToolId,
        });
        router.push(`/tools/${targetSlug}`);
    };

    const handleOpenStudioHub = () => {
        stageFile({
            bytes: bytes.slice(),
            filename,
            pageCount,
            sourceToolId: currentToolId,
        });
        router.push('/tools/pdf');
    };

    return (
        <div
            className="mt-4 pt-4 border-t border-border-subtle text-right space-y-2.5"
            dir="rtl"
            data-testid="pdf-pipeline-action-bar"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-black font-cairo text-text-primary">
                    <ArrowLeftRight className="w-3.5 h-3.5 text-brand-primary shrink-0" aria-hidden="true" />
                    <span>متابعة بأداة أخرى</span>
                </div>
                <span className="text-[11px] text-text-muted font-cairo">
                    يمرّر الملف مباشرة في الذاكرة دون إعادة رفع
                </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
                {quickTargets.map((slug) => (
                    <button
                        key={slug}
                        type="button"
                        data-pipeline-target={slug}
                        onClick={() => handleContinue(slug)}
                        className="px-2.5 py-1.5 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary hover:bg-brand-primary/10 text-text-primary text-[11px] font-bold font-cairo transition-colors cursor-pointer"
                    >
                        {getPipelineToolLabel(slug)}
                    </button>
                ))}
                <button
                    type="button"
                    data-pipeline-target="pdf"
                    onClick={handleOpenStudioHub}
                    className="px-2.5 py-1.5 rounded-xl bg-brand-primary/10 border border-brand-primary/30 hover:bg-brand-primary/20 text-brand-primary text-[11px] font-bold font-cairo transition-colors cursor-pointer"
                >
                    استوديو PDF
                </button>
            </div>

            {remainingTargets.length > 0 && (
                <div>
                    <select
                        aria-label="اختر أداة PDF أخرى للمتابعة"
                        value={selectedMore}
                        onChange={(e) => {
                            const val = e.target.value;
                            setSelectedMore('');
                            if (val) handleContinue(val);
                        }}
                        className="w-full px-3 py-2 rounded-xl bg-surface-base border border-border-subtle text-xs font-bold font-cairo text-text-secondary focus:outline-none focus:border-brand-primary cursor-pointer"
                    >
                        <option value="">أداة أخرى من استوديو PDF ({remainingTargets.length})...</option>
                        {remainingTargets.map((slug) => (
                            <option key={slug} value={slug}>
                                {getPipelineToolLabel(slug)}
                            </option>
                        ))}
                    </select>
                </div>
            )}
        </div>
    );
}

export interface PdfPipelineIncomingBannerProps {
    message: string | null;
    onDismiss?: () => void;
}

export function PdfPipelineIncomingBanner({ message, onDismiss }: PdfPipelineIncomingBannerProps) {
    if (!message) return null;

    return (
        <div
            role="status"
            data-testid="pdf-pipeline-incoming-banner"
            dir="rtl"
            className="rounded-xl bg-brand-primary/10 border border-brand-primary/25 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs font-bold font-cairo text-text-primary"
        >
            <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                <span className="truncate">{message}</span>
            </div>
            {onDismiss && (
                <button
                    type="button"
                    onClick={onDismiss}
                    aria-label="إغلاق الإشعار"
                    className="p-1 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-raised/60 transition-colors cursor-pointer shrink-0"
                >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
            )}
        </div>
    );
}

