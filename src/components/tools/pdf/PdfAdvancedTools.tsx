"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolSelect } from '../ToolUi';
import { getPdfInfo } from '@/lib/tools/pdf';
import { extractPdfTextClient } from '@/lib/tools/pdfClient';
import {
    buildNupPdf,
    computeNupSlotRects,
    type NupOrientation,
    type NupPagesPerSheet,
} from '@/lib/tools/pdfAdvanced';
import {
    comparePdfPagesVisual,
    extractEmbeddedImagesClient,
    type ExtractedClientImage,
    type VisualPageDiffResult,
} from '@/lib/tools/pdfAdvancedClient';
import { buildSideBySideRows, computeLineDiff } from '@/lib/tools/diff';
import { usePipelineIncoming } from '@/context/PdfPipelineContext';
import {
    FileDropzone,
    LocalPrivacyBadge,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
    downloadUint8Array,
    formatBytes,
} from './shared';
import {
    Archive,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Columns2,
    Download,
    FileDiff,
    FileText,
    Grid2x2,
    Image as ImageIcon,
    Images,
    Layers,
    Loader2,
    SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';

export type PdfAdvancedToolId = 'pdf-compare' | 'pdf-nup' | 'pdf-extract-images';

// ==================================================================
// 1. Visual & Text PDF Comparison (pdf-compare)
// ==================================================================

type CompareTab = 'visual' | 'text';
type VisualViewMode = 'side-by-side' | 'diff-overlay' | 'onion-skin';

function PdfCompareTool() {
    const [fileA, setFileA] = useState<{
        id: number;
        name: string;
        bytes: Uint8Array;
        pages: number;
    } | null>(null);
    const [fileB, setFileB] = useState<{
        id: number;
        name: string;
        bytes: Uint8Array;
        pages: number;
    } | null>(null);

    const [activeTab, setActiveTab] = useState<CompareTab>('visual');
    const [viewMode, setViewMode] = useState<VisualViewMode>('side-by-side');
    const [onionOpacity, setOnionOpacity] = useState<number>(50);
    const [currentPage, setCurrentPage] = useState<number>(1);

    const [visualState, setVisualState] = useState<{
        key: string;
        result: VisualPageDiffResult | null;
        failed?: boolean;
    } | null>(null);

    const [textState, setTextState] = useState<{
        key: string;
        pair: { textA: string; textB: string; charCountA: number; charCountB: number } | null;
        failed?: boolean;
    } | null>(null);
    const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
    const [ignoreTashkeel, setIgnoreTashkeel] = useState(false);

    const fileIdSeqRef = useRef(0);

    const loadDocA = async (bytes: Uint8Array, name: string) => {
        try {
            const info = await getPdfInfo(bytes);
            const id = ++fileIdSeqRef.current;
            setFileA({ id, name, bytes, pages: info.pageCount });
            setCurrentPage(1);
            setVisualState(null);
            setTextState(null);
        } catch {
            toast.error('تعذر قراءة الملف الأول (A) — تأكد أنه ملف PDF سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const loadDocB = async (bytes: Uint8Array, name: string) => {
        try {
            const info = await getPdfInfo(bytes);
            const id = ++fileIdSeqRef.current;
            setFileB({ id, name, bytes, pages: info.pageCount });
            setCurrentPage(1);
            setVisualState(null);
            setTextState(null);
        } catch {
            toast.error('تعذر قراءة الملف الثاني (B) — تأكد أنه ملف PDF سليم وغير مشفّر');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-compare', (incoming) =>
        loadDocA(incoming.bytes, incoming.filename)
    );

    const maxPages = Math.max(fileA?.pages ?? 0, fileB?.pages ?? 0);
    const visualKey = fileA && fileB ? `${fileA.id}:${fileB.id}:${currentPage}` : null;
    const textKey = fileA && fileB ? `${fileA.id}:${fileB.id}` : null;

    const visualDiff = visualKey && visualState?.key === visualKey ? visualState.result : null;
    const loadingVisual = Boolean(
        visualKey && activeTab === 'visual' && visualState?.key !== visualKey
    );

    const textPair = textKey && textState?.key === textKey ? textState.pair : null;
    const loadingText = Boolean(textKey && activeTab === 'text' && textState?.key !== textKey);

    // Run visual diff whenever both files are ready and page changes
    useEffect(() => {
        if (!fileA || !fileB || !visualKey || activeTab !== 'visual') return;
        if (visualState?.key === visualKey) return;
        let cancelled = false;
        comparePdfPagesVisual(fileA.bytes, fileB.bytes, currentPage, { scale: 1.5 })
            .then((res) => {
                if (!cancelled) setVisualState({ key: visualKey, result: res });
            })
            .catch(() => {
                if (!cancelled) {
                    setVisualState({ key: visualKey, result: null, failed: true });
                    toast.error('تعذر تنفيذ المقارنة البصرية لهذه الصفحة');
                }
            });
        return () => {
            cancelled = true;
        };
    }, [fileA, fileB, currentPage, activeTab, visualKey, visualState?.key]);

    // Extract text from both PDFs when Text Diff tab is active
    useEffect(() => {
        if (!fileA || !fileB || !textKey || activeTab !== 'text') return;
        if (textState?.key === textKey) return;
        let cancelled = false;
        Promise.all([extractPdfTextClient(fileA.bytes), extractPdfTextClient(fileB.bytes)])
            .then(([resA, resB]) => {
                if (!cancelled) {
                    setTextState({
                        key: textKey,
                        pair: {
                            textA: resA.fullText,
                            textB: resB.fullText,
                            charCountA: resA.charCount,
                            charCountB: resB.charCount,
                        },
                    });
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setTextState({ key: textKey, pair: null, failed: true });
                    toast.error('تعذر استخراج النصوص للمقارنة');
                }
            });
        return () => {
            cancelled = true;
        };
    }, [fileA, fileB, activeTab, textKey, textState?.key]);

    const textDiffData = useMemo(() => {
        if (!textPair) return null;
        if (textPair.charCountA === 0 && textPair.charCountB === 0) {
            return {
                diff: null,
                rows: [],
                bothEmpty: true,
                oneEmpty: null as 'A' | 'B' | null,
            };
        }
        const opts = { ignoreWhitespace, ignoreTashkeel };
        const diff = computeLineDiff(textPair.textA, textPair.textB, opts);
        const rows = buildSideBySideRows(diff.lines, opts);
        const oneEmpty: 'A' | 'B' | null =
            textPair.charCountA === 0 ? 'A' : textPair.charCountB === 0 ? 'B' : null;
        return { diff, rows, bothEmpty: false, oneEmpty };
    }, [textPair, ignoreWhitespace, ignoreTashkeel]);

    return (
        <div className="space-y-6" dir="rtl">
            <div className="p-5 sm:p-6 rounded-2xl bg-surface-raised border border-border-subtle shadow-sm space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <div className="text-xs font-black text-text-primary">المستند الأول (الأصل — A)</div>
                        <FileDropzone
                            accept="application/pdf,.pdf"
                            label="اختر أو اسحب ملف PDF الأول (A)"
                            sublabel="الإصدار الأصلي للمقارنة"
                            onFiles={async (files) => {
                                const f = files[0];
                                if (!f) return;
                                try {
                                    await loadDocA(new Uint8Array(await f.arrayBuffer()), f.name);
                                } catch {
                                    // Handled
                                }
                            }}
                            selectedSummary={
                                fileA
                                    ? { name: fileA.name, size: fileA.bytes.byteLength, pages: fileA.pages }
                                    : null
                            }
                            onClear={() => {
                                setFileA(null);
                                setVisualState(null);
                                setTextState(null);
                            }}
                        />
                    </div>

                    <div className="space-y-2">
                        <div className="text-xs font-black text-text-primary">المستند الثاني (المعدّل — B)</div>
                        <FileDropzone
                            accept="application/pdf,.pdf"
                            label="اختر أو اسحب ملف PDF الثاني (B)"
                            sublabel="الإصدار الجديد لكشف التعديلات"
                            onFiles={async (files) => {
                                const f = files[0];
                                if (!f) return;
                                await loadDocB(new Uint8Array(await f.arrayBuffer()), f.name);
                            }}
                            selectedSummary={
                                fileB
                                    ? { name: fileB.name, size: fileB.bytes.byteLength, pages: fileB.pages }
                                    : null
                            }
                            onClear={() => {
                                setFileB(null);
                                setVisualState(null);
                                setTextState(null);
                            }}
                        />
                    </div>
                </div>
            </div>

            {fileA && fileB && (
                <div className="p-5 sm:p-6 rounded-2xl bg-surface-raised border border-border-subtle shadow-sm space-y-5">
                    {/* Primary Mode Tabs */}
                    <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                        <button
                            type="button"
                            onClick={() => setActiveTab('visual')}
                            className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo flex items-center justify-center gap-2 cursor-pointer transition-all ${
                                activeTab === 'visual'
                                    ? 'bg-brand-primary text-white shadow-sm'
                                    : 'text-text-muted hover:text-text-primary'
                            }`}
                        >
                            <FileDiff className="w-4 h-4" />
                            <span>المقارنة البصرية (Visual Diff)</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setActiveTab('text')}
                            className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo flex items-center justify-center gap-2 cursor-pointer transition-all ${
                                activeTab === 'text'
                                    ? 'bg-brand-primary text-white shadow-sm'
                                    : 'text-text-muted hover:text-text-primary'
                            }`}
                        >
                            <FileText className="w-4 h-4" />
                            <span>مقارنة النصوص (Text Diff)</span>
                        </button>
                    </div>

                    {activeTab === 'visual' ? (
                        <div className="space-y-4">
                            {/* Toolbar: View Mode + Page Nav + Diff % Badge */}
                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(
                                        [
                                            { id: 'side-by-side', label: 'جنباً إلى جنب', icon: Columns2 },
                                            { id: 'diff-overlay', label: 'إبراز الفروقات', icon: Layers },
                                            { id: 'onion-skin', label: 'منزلق الشفافية', icon: SlidersHorizontal },
                                        ] as Array<{
                                            id: VisualViewMode;
                                            label: string;
                                            icon: React.ComponentType<{ className?: string }>;
                                        }>
                                    ).map((m) => {
                                        const Icon = m.icon;
                                        return (
                                            <button
                                                key={m.id}
                                                type="button"
                                                onClick={() => setViewMode(m.id)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                                                    viewMode === m.id
                                                        ? 'bg-brand-primary text-white shadow-sm'
                                                        : 'text-text-muted hover:text-text-primary hover:bg-surface-glass'
                                                }`}
                                            >
                                                <Icon className="w-3.5 h-3.5" />
                                                <span>{m.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="flex items-center gap-3">
                                    {visualDiff && (
                                        <span
                                            data-testid="pdf-compare-diff-badge"
                                            className={`px-2.5 py-1 rounded-full text-xs font-black font-mono border ${
                                                visualDiff.missingInA || visualDiff.missingInB
                                                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400'
                                                    : visualDiff.diffPercent === 0
                                                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
                                                      : 'bg-rose-500/10 border-rose-500/30 text-rose-600'
                                            }`}
                                        >
                                            {visualDiff.missingInA && !visualDiff.missingInB
                                                ? 'صفحة إضافية في المستند B'
                                                : visualDiff.missingInB && !visualDiff.missingInA
                                                  ? 'صفحة إضافية في المستند A'
                                                  : visualDiff.missingInA && visualDiff.missingInB
                                                    ? 'صفحة خارج نطاق المستندين'
                                                    : visualDiff.diffPercent === 0
                                                      ? 'متطابق 0%'
                                                      : `نسبة الاختلاف: ${visualDiff.diffPercent}%`}
                                        </span>
                                    )}

                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            disabled={currentPage <= 1 || loadingVisual}
                                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                            aria-label="الصفحة السابقة"
                                            className="p-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary disabled:opacity-35 cursor-pointer"
                                        >
                                            <ChevronRight className="w-4 h-4" />
                                        </button>
                                        <span className="text-xs font-bold font-mono px-2 text-text-primary">
                                            {currentPage} / {maxPages}
                                        </span>
                                        <button
                                            type="button"
                                            disabled={currentPage >= maxPages || loadingVisual}
                                            onClick={() =>
                                                setCurrentPage((p) => Math.min(maxPages, p + 1))
                                            }
                                            aria-label="الصفحة التالية"
                                            className="p-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary disabled:opacity-35 cursor-pointer"
                                        >
                                            <ChevronLeft className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {viewMode === 'onion-skin' && (
                                <div className="p-3 rounded-xl bg-surface-base border border-border-subtle flex items-center gap-4">
                                    <span className="text-xs font-bold text-text-primary shrink-0">
                                        شفافية المستند B ({onionOpacity}%)
                                    </span>
                                    <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        value={onionOpacity}
                                        onChange={(e) => setOnionOpacity(Number(e.target.value))}
                                        className="w-full accent-brand-primary"
                                    />
                                </div>
                            )}

                            {loadingVisual ? (
                                <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs font-bold text-text-muted">
                                    <Loader2 className="w-6 h-6 animate-spin text-brand-primary" />
                                    <span>جاري تحليل ومقارنة صفحة {currentPage}...</span>
                                </div>
                            ) : visualDiff ? (
                                viewMode === 'side-by-side' ? (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div className="space-y-1.5">
                                            <div className="text-xs font-bold text-text-muted flex flex-wrap items-center gap-1.5">
                                                <span>المستند A — صفحة {currentPage}</span>
                                                {(visualDiff.missingInA || currentPage > fileA.pages) && (
                                                    <span className="text-amber-700 dark:text-amber-400">
                                                        (غير موجودة — {fileA.pages} صفحة فقط)
                                                    </span>
                                                )}
                                            </div>
                                            <div className="p-2 rounded-xl bg-surface-base border border-border-subtle flex justify-center">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={visualDiff.imageADataUrl}
                                                    alt={`المستند A صفحة ${currentPage}`}
                                                    className="max-h-[560px] w-auto rounded bg-white shadow-sm"
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-1.5">
                                            <div className="text-xs font-bold text-text-muted flex flex-wrap items-center gap-1.5">
                                                <span>المستند B — صفحة {currentPage}</span>
                                                {(visualDiff.missingInB || currentPage > fileB.pages) && (
                                                    <span className="text-amber-700 dark:text-amber-400">
                                                        (غير موجودة — {fileB.pages} صفحة فقط)
                                                    </span>
                                                )}
                                            </div>
                                            <div className="p-2 rounded-xl bg-surface-base border border-border-subtle flex justify-center">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={visualDiff.imageBDataUrl}
                                                    alt={`المستند B صفحة ${currentPage}`}
                                                    className="max-h-[560px] w-auto rounded bg-white shadow-sm"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                ) : viewMode === 'diff-overlay' ? (
                                    <div className="space-y-2">
                                        {(visualDiff.missingInA || visualDiff.missingInB) && (
                                            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-700 dark:text-amber-400">
                                                {visualDiff.missingInA
                                                    ? `المستند A — صفحة ${currentPage} (غير موجودة — ${fileA.pages} صفحة فقط)`
                                                    : `المستند B — صفحة ${currentPage} (غير موجودة — ${fileB.pages} صفحة فقط)`}
                                            </div>
                                        )}
                                        <div className="text-xs text-text-muted flex items-center justify-between">
                                            <span>الفروقات البصرية مُبرَزة باللون الوردي/الأحمر</span>
                                            <span className="font-mono">
                                                {visualDiff.changedPixels.toLocaleString()} /{' '}
                                                {visualDiff.totalPixels.toLocaleString()} px
                                            </span>
                                        </div>
                                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle flex justify-center">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={visualDiff.diffDataUrl}
                                                alt={`خريطة الفروقات لصفحة ${currentPage}`}
                                                className="max-h-[600px] w-auto rounded bg-white shadow-sm"
                                            />
                                        </div>
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {(visualDiff.missingInA || visualDiff.missingInB) && (
                                            <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-700 dark:text-amber-400">
                                                {visualDiff.missingInA
                                                    ? `المستند A — صفحة ${currentPage} (غير موجودة — ${fileA.pages} صفحة فقط)`
                                                    : `المستند B — صفحة ${currentPage} (غير موجودة — ${fileB.pages} صفحة فقط)`}
                                            </div>
                                        )}
                                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle flex justify-center">
                                            <div className="relative inline-block rounded overflow-hidden bg-white shadow-sm">
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={visualDiff.imageADataUrl}
                                                    alt={`المستند A صفحة ${currentPage}`}
                                                    className="max-h-[600px] w-auto block"
                                                />
                                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                                <img
                                                    src={visualDiff.imageBDataUrl}
                                                    alt={`المستند B صفحة ${currentPage}`}
                                                    style={{ opacity: onionOpacity / 100 }}
                                                    className="absolute inset-0 w-full h-full object-contain pointer-events-none"
                                                />
                                            </div>
                                        </div>
                                    </div>
                                )
                            ) : null}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="flex flex-wrap items-center gap-4">
                                    <ToolCheckbox
                                        label="تجاهل المسافات الزائدة"
                                        checked={ignoreWhitespace}
                                        onChange={setIgnoreWhitespace}
                                    />
                                    <ToolCheckbox
                                        label="تجاهل التشكيل العربي"
                                        checked={ignoreTashkeel}
                                        onChange={setIgnoreTashkeel}
                                    />
                                </div>

                                {textDiffData && textDiffData.diff && (
                                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold font-mono">
                                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-600 border border-emerald-500/25">
                                            +{textDiffData.diff.summary.added} مضاف
                                        </span>
                                        <span className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-600 border border-red-500/25">
                                            -{textDiffData.diff.summary.removed} محذوف
                                        </span>
                                        <span className="px-2.5 py-1 rounded-lg bg-surface-raised text-text-muted border border-border-subtle">
                                            ={textDiffData.diff.summary.unchanged} متطابق
                                        </span>
                                    </div>
                                )}
                            </div>

                            {loadingText ? (
                                <div className="py-12 flex flex-col items-center justify-center gap-3 text-xs font-bold text-text-muted">
                                    <Loader2 className="w-6 h-6 animate-spin text-brand-primary" />
                                    <span>جاري استخراج ومقارنة نصوص المستندين...</span>
                                </div>
                            ) : textDiffData && !textDiffData.bothEmpty && textDiffData.rows.length > 0 ? (
                                <div className="space-y-3">
                                    {textDiffData.oneEmpty && (
                                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-700 dark:text-amber-400">
                                            تنبيه: لم يتم العثور على نص رقمي في المستند{' '}
                                            {textDiffData.oneEmpty} (قد يكون ممسوحاً ضوئياً أو فارغاً). استخدم تبويب «المقارنة البصرية» للمطابقة الكاملة.
                                        </div>
                                    )}
                                    <div className="max-h-[520px] overflow-y-auto rounded-xl border border-border-subtle divide-y divide-border-subtle text-xs">
                                    {textDiffData.rows.map((row, idx) => (
                                        <div
                                            key={idx}
                                            className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-border-subtle"
                                        >
                                            <div
                                                dir="auto"
                                                className={`p-2.5 leading-relaxed whitespace-pre-wrap break-words ${
                                                    row.type === 'removed' || row.type === 'modified'
                                                        ? 'bg-red-500/10 text-text-primary'
                                                        : 'bg-surface-base text-text-secondary'
                                                }`}
                                            >
                                                <span className="inline-block w-8 font-mono text-[10px] text-text-dim select-none">
                                                    {row.oldLine ?? ''}
                                                </span>
                                                {row.leftSegments
                                                    ? row.leftSegments.map((seg, sIdx) => (
                                                          <span
                                                              key={sIdx}
                                                              className={
                                                                  seg.type === 'removed'
                                                                      ? 'bg-red-500/25 rounded px-0.5 font-bold'
                                                                      : ''
                                                              }
                                                          >
                                                              {seg.text}
                                                          </span>
                                                      ))
                                                    : (row.left ?? '')}
                                            </div>
                                            <div
                                                dir="auto"
                                                className={`p-2.5 leading-relaxed whitespace-pre-wrap break-words ${
                                                    row.type === 'added' || row.type === 'modified'
                                                        ? 'bg-emerald-500/10 text-text-primary'
                                                        : 'bg-surface-base text-text-secondary'
                                                }`}
                                            >
                                                <span className="inline-block w-8 font-mono text-[10px] text-text-dim select-none">
                                                    {row.newLine ?? ''}
                                                </span>
                                                {row.rightSegments
                                                    ? row.rightSegments.map((seg, sIdx) => (
                                                          <span
                                                              key={sIdx}
                                                              className={
                                                                  seg.type === 'added'
                                                                      ? 'bg-emerald-500/25 rounded px-0.5 font-bold'
                                                                      : ''
                                                              }
                                                          >
                                                              {seg.text}
                                                          </span>
                                                      ))
                                                    : (row.right ?? '')}
                                            </div>
                                        </div>
                                    ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="p-8 text-center text-xs text-text-muted bg-surface-base rounded-xl border border-border-subtle">
                                    لم يتم العثور على نص رقمي للمقارنة في أحد المستندين (قد يكون ممسوحاً ضوئياً). استخدم تبويب «المقارنة البصرية».
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ==================================================================
// 2. Multi-Page N-Up Sheet Merger (pdf-nup)
// ==================================================================

function PdfNupTool() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);

    const [pagesPerSheet, setPagesPerSheet] = useState<NupPagesPerSheet>(4);
    const [rtl, setRtl] = useState(true);
    const [orientation, setOrientation] = useState<NupOrientation>('auto');
    const [marginPt, setMarginPt] = useState(24);
    const [gutterPt, setGutterPt] = useState(12);
    const [drawBorders, setDrawBorders] = useState(true);

    const [building, setBuilding] = useState(false);
    const [result, setResult] = useState<{
        bytes: Uint8Array;
        filename: string;
        sheetCount: number;
    } | null>(null);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        try {
            const info = await getPdfInfo(bytes);
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
            setResult(null);
        } catch {
            toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-nup', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const previewLayout = useMemo(
        () =>
            computeNupSlotRects({
                pagesPerSheet,
                rtl,
                orientation,
                marginPt,
                gutterPt,
            }),
        [pagesPerSheet, rtl, orientation, marginPt, gutterPt]
    );

    const expectedSheets = pageCount > 0 ? Math.ceil(pageCount / pagesPerSheet) : 0;

    // Build visual grid order (row-major, left-to-right columns so DOM grid matches PDF visual X)
    const previewGridCells = useMemo(() => {
        const grid: Array<{ row: number; colVisual: number; pageNum: number }> = [];
        for (const slot of previewLayout.slots) {
            grid.push({
                row: slot.row,
                colVisual: slot.colVisual,
                pageNum: slot.slotIndex + 1,
            });
        }
        return grid.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.colVisual - b.colVisual));
    }, [previewLayout]);

    const handleBuildNup = async () => {
        if (!fileBytes) return;
        setBuilding(true);
        try {
            const outBytes = await buildNupPdf(fileBytes, {
                pagesPerSheet,
                rtl,
                orientation,
                marginPt,
                gutterPt,
                drawBorders,
            });
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            const filename = `nup_${pagesPerSheet}up_${base}.pdf`;
            const sheetCount = Math.ceil(pageCount / pagesPerSheet);
            setResult({ bytes: outBytes, filename, sheetCount });
            downloadUint8Array(outBytes, filename);
            toast.success(`تم تجميع ${pageCount} صفحة في ${sheetCount} ورقة بنجاح`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل تجميع صفحات N-Up');
        } finally {
            setBuilding(false);
        }
    };

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    {/* Live Mini-Grid Order Preview */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-text-muted">
                            <span>معاينة ترتيب الصفحات داخل الورقة</span>
                            <span className="font-mono">
                                {rtl ? 'عربي RTL (يمين ← يسار)' : 'إنجليزي LTR (يسار → يمين)'}
                            </span>
                        </div>
                        <div className="p-4 rounded-xl bg-surface-base border border-border-subtle flex justify-center">
                            <div
                                dir="ltr"
                                style={{
                                    aspectRatio: `${previewLayout.sheetWidth} / ${previewLayout.sheetHeight}`,
                                    gridTemplateColumns: `repeat(${previewLayout.cols}, minmax(0, 1fr))`,
                                    gridTemplateRows: `repeat(${previewLayout.rows}, minmax(0, 1fr))`,
                                }}
                                className="w-52 bg-white rounded-lg border border-border-strong p-3 grid gap-2 shadow-sm"
                            >
                                {previewGridCells.map((cell) => (
                                    <div
                                        key={`${cell.row}-${cell.colVisual}`}
                                        className={`rounded flex items-center justify-center text-sm font-black font-mono text-brand-primary bg-brand-primary/10 ${
                                            drawBorders
                                                ? 'border border-brand-primary/40'
                                                : 'border border-dashed border-slate-200'
                                        }`}
                                    >
                                        {cell.pageNum}
                                    </div>
                                ))}
                            </div>
                        </div>
                        {pageCount > 0 && (
                            <div className="text-center text-xs font-bold text-text-muted">
                                سيتم تحويل {pageCount} صفحة إلى{' '}
                                <span className="text-brand-primary">{expectedSheets}</span> ورقة A4
                            </div>
                        )}
                    </div>

                    {result && (
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center space-y-3">
                            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>
                                    جاهز: {result.sheetCount} ورقة ({formatBytes(result.bytes.byteLength)})
                                </span>
                            </div>
                            <ToolButton
                                type="button"
                                size="sm"
                                onClick={() => downloadUint8Array(result.bytes, result.filename)}
                                className="w-full"
                            >
                                <Download className="w-3.5 h-3.5" />
                                <span>تحميل الملف المجمّع مجدداً</span>
                            </ToolButton>
                            <PdfPipelineActionBar
                                bytes={result.bytes}
                                filename={result.filename}
                                pageCount={result.sheetCount}
                                currentToolId="pdf-nup"
                                suggestedTargets={[
                                    'pdf-compress',
                                    'pdf-page-num',
                                    'pdf-protect',
                                    'pdf-watermark',
                                    'pdf-sign',
                                ]}
                            />
                        </div>
                    )}
                </div>
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لتجميع صفحاته في ورقة واحدة"
                    sublabel="دمج 2 أو 4 أو 6 أو 9 صفحات في كل ورقة A4 بجودة متجهية بدون فقدان"
                    onFiles={async (files) => {
                        const f = files[0];
                        if (!f) return;
                        try {
                            await loadPdfBytes(new Uint8Array(await f.arrayBuffer()), f.name);
                        } catch {
                            // Handled
                        }
                    }}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setResult(null);
                    }}
                />

                <div className="space-y-2 text-right" role="group" aria-label="عدد الصفحات في كل ورقة">
                    <span className="block text-xs sm:text-sm font-bold text-text-primary font-cairo">
                        عدد الصفحات في كل ورقة
                    </span>
                    <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                        {([2, 4, 6, 9] as NupPagesPerSheet[]).map((n) => (
                            <button
                                key={n}
                                type="button"
                                onClick={() => setPagesPerSheet(n)}
                                className={`py-2 px-3 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-all ${
                                    pagesPerSheet === n
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                {n} صفحات
                            </button>
                        ))}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <ToolInputRow label="اتجاه الورقة">
                        <ToolSelect
                            value={orientation}
                            onChange={(e) => setOrientation(e.target.value as NupOrientation)}
                            title="اتجاه الورقة"
                        >
                            <option value="auto">تلقائي (الأمثل)</option>
                            <option value="portrait">عمودي (Portrait)</option>
                            <option value="landscape">أفقي (Landscape)</option>
                        </ToolSelect>
                    </ToolInputRow>

                    <ToolInputRow label={`الهامش الخارجي (${marginPt} pt)`}>
                        <input
                            type="range"
                            min={0}
                            max={60}
                            step={4}
                            value={marginPt}
                            onChange={(e) => setMarginPt(Number(e.target.value))}
                            className="w-full accent-brand-primary mt-2"
                        />
                    </ToolInputRow>

                    <ToolInputRow label={`المسافة بين الصفحات (${gutterPt} pt)`}>
                        <input
                            type="range"
                            min={0}
                            max={36}
                            step={2}
                            value={gutterPt}
                            onChange={(e) => setGutterPt(Number(e.target.value))}
                            className="w-full accent-brand-primary mt-2"
                        />
                    </ToolInputRow>
                </div>

                <div className="space-y-2.5">
                    <ToolCheckbox
                        label="ترتيب عربي من اليمين إلى اليسار (RTL)"
                        checked={rtl}
                        onChange={setRtl}
                    />
                    <ToolCheckbox
                        label="رسم إطار خفيف حول كل صفحة مصغّرة"
                        checked={drawBorders}
                        onChange={setDrawBorders}
                    />
                </div>

                <ToolButton
                    type="button"
                    onClick={handleBuildNup}
                    disabled={!fileBytes || building}
                    className="w-full"
                >
                    {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <Grid2x2 className="w-4 h-4" />}
                    <span>{building ? 'جاري التجميع...' : `تجميع ${pagesPerSheet} صفحات لكل ورقة وتحميل PDF`}</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

// ==================================================================
// 3. Extract Embedded Images from PDF (pdf-extract-images)
// ==================================================================

interface GalleryImageItem extends ExtractedClientImage {
    previewUrl: string;
}

function PdfExtractImagesTool() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);

    const [extracting, setExtracting] = useState(false);
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [hasScanned, setHasScanned] = useState(false);
    const [images, setImages] = useState<GalleryImageItem[]>([]);
    const [zipping, setZipping] = useState(false);

    const previewUrlsRef = useRef<string[]>([]);
    const scanSeqRef = useRef(0);

    const clearImages = () => {
        scanSeqRef.current += 1;
        previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        previewUrlsRef.current = [];
        setImages([]);
        setHasScanned(false);
        setExtracting(false);
        setProgress(null);
    };

    useEffect(() => {
        return () => {
            scanSeqRef.current += 1;
            previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
            previewUrlsRef.current = [];
        };
    }, []);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        clearImages();
        try {
            const info = await getPdfInfo(bytes);
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
        } catch {
            toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-extract-images', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleExtract = async () => {
        if (!fileBytes) return;
        clearImages();
        const seq = ++scanSeqRef.current;
        setExtracting(true);
        setProgress({ done: 0, total: pageCount });
        try {
            const rawList = await extractEmbeddedImagesClient(fileBytes, (done, total) => {
                if (seq === scanSeqRef.current) {
                    setProgress({ done, total });
                }
            });
            if (seq !== scanSeqRef.current) {
                return;
            }
            const galleryItems: GalleryImageItem[] = rawList.map((img) => {
                const blob = new Blob([new Uint8Array(img.bytes)], { type: img.mime });
                const previewUrl = URL.createObjectURL(blob);
                return { ...img, previewUrl };
            });
            previewUrlsRef.current = galleryItems.map((i) => i.previewUrl);
            setImages(galleryItems);
            setHasScanned(true);
            if (galleryItems.length > 0) {
                toast.success(`تم استخراج ${galleryItems.length} صورة مضمّنة بنجاح`);
            } else {
                toast.info('لم يتم العثور على صور مضمّنة داخل هذا الملف');
            }
        } catch (err) {
            if (seq !== scanSeqRef.current) return;
            toast.error(err instanceof Error ? err.message : 'فشل استخراج الصور المضمّنة');
        } finally {
            if (seq === scanSeqRef.current) {
                setExtracting(false);
                setProgress(null);
            }
        }
    };

    const handleDownloadZip = async () => {
        if (images.length === 0) return;
        setZipping(true);
        try {
            const { default: JSZip } = await import('jszip');
            const zip = new JSZip();
            for (const img of images) {
                zip.file(img.filename, img.bytes);
            }
            const zipBytes = await zip.generateAsync({ type: 'uint8array' });
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            downloadUint8Array(zipBytes, `${base}_embedded_images.zip`, 'application/zip');
            toast.success('تم إنشاء وتحميل أرشيف الصور (ZIP) بنجاح');
        } catch {
            toast.error('تعذر إنشاء ملف ZIP للصور');
        } finally {
            setZipping(false);
        }
    };

    return (
        <ToolShell
            results={
                hasScanned ? (
                    images.length > 0 ? (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-text-primary">
                                    تم استخراج {images.length} صورة مضمّنة
                                </span>
                                <ToolButton
                                    type="button"
                                    size="sm"
                                    onClick={handleDownloadZip}
                                    disabled={zipping}
                                >
                                    {zipping ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Archive className="w-3.5 h-3.5" />
                                    )}
                                    <span>تحميل الكل كملف ZIP</span>
                                </ToolButton>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[500px] overflow-y-auto p-1">
                                {images.map((item) => (
                                    <div
                                        key={item.id}
                                        className="p-2.5 rounded-xl bg-surface-base border border-border-subtle space-y-2"
                                    >
                                        <div className="h-36 rounded-lg bg-white border border-border-subtle overflow-hidden flex items-center justify-center relative">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={item.previewUrl}
                                                alt={item.filename}
                                                className="max-h-full max-w-full object-contain"
                                            />
                                            <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-slate-900/75 text-white text-[10px] font-bold">
                                                {item.pageNumber ? `صفحة ${item.pageNumber}` : 'مضمّنة'}
                                            </span>
                                            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-brand-primary/90 text-white text-[10px] font-mono uppercase">
                                                {item.mime === 'image/jpeg' ? 'JPG' : 'PNG'}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-[11px]">
                                            <span className="font-mono font-bold text-text-primary truncate">
                                                {item.width}×{item.height}
                                            </span>
                                            <span className="text-text-muted font-mono">
                                                {formatBytes(item.bytes.byteLength)}
                                            </span>
                                        </div>
                                        <ToolButton
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            onClick={() =>
                                                downloadUint8Array(item.bytes, item.filename, item.mime)
                                            }
                                            className="w-full"
                                        >
                                            <Download className="w-3.5 h-3.5" />
                                            <span>تحميل الصورة</span>
                                        </ToolButton>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="py-10 text-center space-y-3">
                            <div className="w-12 h-12 rounded-2xl bg-surface-base border border-border-subtle text-text-muted flex items-center justify-center mx-auto">
                                <ImageIcon className="w-6 h-6" />
                            </div>
                            <div className="text-sm font-black text-text-primary">
                                لم يتم العثور على صور مضمّنة داخل هذا الملف
                            </div>
                            <p className="text-xs text-text-muted max-w-xs mx-auto leading-relaxed">
                                يحتوي هذا المستند على نصوص أو رسوم متجهية فقط. إذا أردت حفظ الصفحات كصور، استخدم أداة «تحويل PDF إلى صور».
                            </p>
                        </div>
                    )
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لاستخراج الصور المضمّنة"
                    sublabel="يفحص الكائنات الداخلية ويستخرج الصور الأصلية بجودتها الكاملة مع تنزيل ZIP"
                    onFiles={async (files) => {
                        const f = files[0];
                        if (!f) return;
                        try {
                            await loadPdfBytes(new Uint8Array(await f.arrayBuffer()), f.name);
                        } catch {
                            // Handled
                        }
                    }}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        clearImages();
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                    }}
                />

                {fileBytes && (
                    <ToolButton
                        type="button"
                        onClick={handleExtract}
                        disabled={extracting}
                        className="w-full"
                    >
                        {extracting ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>
                                    {progress
                                        ? `جاري فحص صفحة ${progress.done} من ${progress.total}...`
                                        : 'جاري استخراج الصور...'}
                                </span>
                            </>
                        ) : (
                            <>
                                <Images className="w-4 h-4" />
                                <span>فحص واستخراج الصور المضمّنة الآن</span>
                            </>
                        )}
                    </ToolButton>
                )}
            </div>
        </ToolShell>
    );
}

// ==================================================================
// Root Exported Switcher (Preserves exact M1 dynamic contract)
// ==================================================================

export function PdfAdvancedTools({ toolId }: { toolId: PdfAdvancedToolId }) {
    switch (toolId) {
        case 'pdf-compare':
            return <PdfCompareTool />;
        case 'pdf-nup':
            return <PdfNupTool />;
        case 'pdf-extract-images':
            return <PdfExtractImagesTool />;
    }
}

export default PdfAdvancedTools;
