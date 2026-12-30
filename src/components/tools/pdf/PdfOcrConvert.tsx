"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import { embedImagesToPdf, getPdfInfo, parsePageRange } from '@/lib/tools/pdf';
import { extractPdfTextClient, renderPdfPagesToImages } from '@/lib/tools/pdfClient';
import { renderBlocksToA4Pages } from '@/lib/tools/pdfArabicRender';
import {
    buildDocxFromImages,
    buildDocxFromTextPages,
    markdownOrHtmlToDocBlocks,
    renderSanitizedHtmlPreview,
    type MarkupInputMode,
} from '@/lib/tools/pdfAdvanced';
import {
    rebuildTextFromOcrWords,
    runPdfOcr,
    type OcrLanguage,
    type OcrProgress,
    type OcrWordItem,
    type PdfOcrResult,
} from '@/lib/tools/pdfOcr';
import { UTF8_BOM } from '@/lib/tools/spreadsheet';
import { usePipelineIncoming } from '@/context/PdfPipelineContext';
import {
    FileDropzone,
    LocalPrivacyBadge,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
    copyToClipboard,
    downloadTextFile,
    downloadUint8Array,
    formatBytes,
} from './shared';
import {
    AlertTriangle,
    CheckCircle2,
    Code2,
    Copy,
    Download,
    Eye,
    FileCode2,
    FileText,
    HardDriveDownload,
    Image as ImageIcon,
    Loader2,
    ScanText,
    Sparkles,
    Square,
} from 'lucide-react';
import { toast } from 'sonner';

export type PdfOcrConvertToolId = 'pdf-ocr' | 'pdf-to-word' | 'md-html-to-pdf';

const DOCX_MIME =
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

// ==================================================================
// 1. Local Arabic + English OCR (pdf-ocr)
// ==================================================================

function PdfOcrTool() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);

    const [lang, setLang] = useState<OcrLanguage>('ara+eng');
    const [rangeStr, setRangeStr] = useState('');
    const [hybridMode, setHybridMode] = useState(true);
    const [generateSearchablePdf, setGenerateSearchablePdf] = useState(true);

    const [running, setRunning] = useState(false);
    const [progress, setProgress] = useState<OcrProgress | null>(null);
    const [result, setResult] = useState<PdfOcrResult | null>(null);
    const [editableText, setEditableText] = useState('');
    const [wordOverrides, setWordOverrides] = useState<Record<string, string>>({});
    const [activeWordId, setActiveWordId] = useState<string | null>(null);
    const [verifyFilter, setVerifyFilter] = useState<'all' | 'suspect'>('all');

    const abortRef = useRef<AbortController | null>(null);

    const allOcrWords = useMemo<OcrWordItem[]>(() => {
        if (!result) return [];
        const out: OcrWordItem[] = [];
        for (const page of result.pages) {
            if (page.words && page.words.length > 0) {
                for (const w of page.words) out.push(w);
            }
        }
        return out;
    }, [result]);

    const suspectWords = useMemo(
        () => allOcrWords.filter((w) => w.tier !== 'high' && !(w.id in wordOverrides)),
        [allOcrWords, wordOverrides]
    );

    const visibleVerifyWords = useMemo(
        () => (verifyFilter === 'suspect' ? allOcrWords.filter((w) => w.tier !== 'high') : allOcrWords),
        [allOcrWords, verifyFilter]
    );

    const activeWord = useMemo(
        () => allOcrWords.find((w) => w.id === activeWordId) ?? null,
        [allOcrWords, activeWordId]
    );

    const handleWordCorrection = (wordId: string, nextValue: string) => {
        if (!result) return;
        const nextOverrides = { ...wordOverrides, [wordId]: nextValue };
        setWordOverrides(nextOverrides);
        setEditableText(rebuildTextFromOcrWords(result.pages, nextOverrides));
    };

    const handleJumpNextSuspect = () => {
        if (suspectWords.length === 0) {
            toast.success('تمت مراجعة جميع الكلمات المشكوك فيها');
            return;
        }
        const currIdx = suspectWords.findIndex((w) => w.id === activeWordId);
        const nextWord = suspectWords[(currIdx + 1) % suspectWords.length];
        setActiveWordId(nextWord.id);
    };

    useEffect(() => {
        return () => {
            abortRef.current?.abort();
        };
    }, []);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        abortRef.current?.abort();
        abortRef.current = null;
        setRunning(false);
        setProgress(null);
        try {
            const info = await getPdfInfo(bytes);
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
            setRangeStr('');
            setResult(null);
            setEditableText('');
            setWordOverrides({});
            setActiveWordId(null);
        } catch {
            toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-ocr', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown in loadPdfBytes
        }
    };

    const handleRunOcr = async () => {
        if (!fileBytes) return;

        let targetPages: number[] | undefined;
        if (rangeStr.trim()) {
            const indices = parsePageRange(rangeStr, pageCount, { emptyMeansAll: false });
            if (indices.length === 0) {
                toast.error('يرجى إدخال نطاق صفحات صالح');
                return;
            }
            targetPages = indices.map((i) => i + 1);
        }

        const controller = new AbortController();
        abortRef.current = controller;
        setRunning(true);
        setResult(null);
        setEditableText('');
        setWordOverrides({});
        setActiveWordId(null);
        setProgress({
            stage: 'init',
            pageNumber: targetPages?.[0] ?? 1,
            pageIndex: 0,
            totalPages: targetPages?.length ?? pageCount,
            pageProgress: 0,
            overallProgress: 0,
            statusAr: 'جاري تهيئة محرك التعرف الضوئي المحلي...',
        });

        try {
            const ocrResult = await runPdfOcr(fileBytes, {
                lang,
                pages: targetPages,
                hybridPreserveNativeText: hybridMode,
                generateSearchablePdf,
                signal: controller.signal,
                onProgress: (p) => {
                    if (!controller.signal.aborted && abortRef.current === controller) {
                        setProgress(p);
                    }
                },
            });
            if (controller.signal.aborted || abortRef.current !== controller) return;
            setResult(ocrResult);
            setEditableText(ocrResult.text);
            toast.success(`اكتمل التعرف الضوئي لـ ${ocrResult.totalPages} صفحة بنجاح`);
        } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') {
                toast.info('تم إيقاف عملية التعرف الضوئي');
            } else if (!controller.signal.aborted && abortRef.current === controller) {
                toast.error(err instanceof Error ? err.message : 'فشل التعرف الضوئي على الملف');
            }
        } finally {
            if (abortRef.current === controller) {
                abortRef.current = null;
                setRunning(false);
                setProgress(null);
            }
        }
    };

    const handleCancel = () => {
        abortRef.current?.abort();
    };

    const baseName = fileName.replace(/\.pdf$/i, '') || 'document';
    const searchableFilename = `ocr_${baseName}.pdf`;

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4">
                        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>
                                    اكتمل التعرف على {result.totalPages} صفحة
                                    {result.nativePageCount > 0 && ` (${result.nativePageCount} رقمية أصلية • ${result.ocrPageCount} عبر OCR)`}
                                </span>
                            </div>
                        </div>

                        {allOcrWords.length > 0 && (
                            <div
                                className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3"
                                data-testid="ocr-verify-panel"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="space-y-0.5">
                                        <span className="text-xs font-black font-cairo text-text-primary block">
                                            مراجعة الكلمات بثقة المحرك (OCR Verify)
                                        </span>
                                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold">
                                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                                عالية ≥85%
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                                متوسطة 65–84%
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                                                مشكوك فيها &lt;65% ({suspectWords.length})
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setVerifyFilter((prev) => (prev === 'all' ? 'suspect' : 'all'))
                                            }
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-border-subtle bg-surface-raised text-text-primary hover:border-brand-primary/40 cursor-pointer"
                                        >
                                            {verifyFilter === 'all' ? 'إظهار المشكوك فقط' : 'إظهار الكل'}
                                        </button>
                                        <ToolButton
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            onClick={handleJumpNextSuspect}
                                            data-testid="ocr-verify-next-suspect"
                                        >
                                            <span>التالي المشكوك فيه</span>
                                        </ToolButton>
                                    </div>
                                </div>

                                {activeWord && (
                                    <div className="p-2.5 rounded-lg bg-brand-primary/5 border border-brand-primary/25 flex flex-wrap items-center gap-2">
                                        <span className="text-[11px] font-bold text-text-muted">
                                            تصحيح كلمة (صفحة {activeWord.pageNumber} • ثقة {activeWord.confidence}%):
                                        </span>
                                        <ToolInput
                                            value={
                                                activeWord.id in wordOverrides
                                                    ? wordOverrides[activeWord.id]
                                                    : activeWord.text
                                            }
                                            onChange={(e) =>
                                                handleWordCorrection(activeWord.id, e.target.value)
                                            }
                                            dir="auto"
                                            className="flex-1 min-w-[140px] py-1 text-xs"
                                            data-testid="ocr-verify-word-input"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setActiveWordId(null)}
                                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-brand-primary text-white cursor-pointer"
                                        >
                                            تم
                                        </button>
                                    </div>
                                )}

                                <div
                                    className="max-h-36 overflow-y-auto p-2 rounded-lg bg-surface-raised border border-border-subtle flex flex-wrap gap-1.5"
                                    dir="auto"
                                >
                                    {visibleVerifyWords.slice(0, 250).map((word) => {
                                        const isEdited = word.id in wordOverrides;
                                        const display = isEdited ? wordOverrides[word.id] : word.text;
                                        const isSelected = activeWordId === word.id;
                                        const colorCls = isEdited
                                            ? 'bg-sky-500/15 border-sky-500/40 text-sky-800 dark:text-sky-200'
                                            : word.tier === 'high'
                                              ? 'bg-emerald-500/10 border-emerald-500/25 text-text-primary'
                                              : word.tier === 'medium'
                                                ? 'bg-amber-500/15 border-amber-500/35 text-amber-900 dark:text-amber-200'
                                                : 'bg-rose-500/15 border-rose-500/40 text-rose-900 dark:text-rose-200';
                                        return (
                                            <button
                                                key={word.id}
                                                type="button"
                                                title={`ثقة ${word.confidence}% — انقر للتعديل`}
                                                onClick={() => setActiveWordId(word.id)}
                                                className={`px-2 py-0.5 rounded-md border text-[11px] font-bold transition-all cursor-pointer ${colorCls} ${
                                                    isSelected ? 'ring-2 ring-brand-primary' : ''
                                                }`}
                                            >
                                                {display}
                                            </button>
                                        );
                                    })}
                                    {visibleVerifyWords.length === 0 && (
                                        <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold">
                                            لا توجد كلمات منخفضة الثقة — دقة ممتازة!
                                        </span>
                                    )}
                                </div>
                            </div>
                        )}

                        {result.searchablePdfBytes && (
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-black text-text-primary">
                                        ملف PDF قابل للبحث والنسخ (Searchable PDF)
                                    </span>
                                    <span className="font-mono text-text-muted">
                                        {formatBytes(result.searchablePdfBytes.byteLength)}
                                    </span>
                                </div>
                                <ToolButton
                                    type="button"
                                    onClick={() =>
                                        downloadUint8Array(
                                            result.searchablePdfBytes!,
                                            searchableFilename
                                        )
                                    }
                                    className="w-full"
                                >
                                    <Download className="w-4 h-4" />
                                    <span>تحميل PDF قابل للبحث</span>
                                </ToolButton>
                                <PdfPipelineActionBar
                                    bytes={result.searchablePdfBytes}
                                    filename={searchableFilename}
                                    pageCount={result.totalPages}
                                    currentToolId="pdf-ocr"
                                    suggestedTargets={[
                                        'pdf-compress',
                                        'pdf-to-word',
                                        'pdf-sign',
                                        'pdf-protect',
                                        'pdf-split',
                                    ]}
                                />
                            </div>
                        )}

                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-bold text-text-primary">
                                    النص المستخرج (قابل للتحرير والنسخ)
                                </span>
                                <div className="flex gap-2">
                                    <ToolButton
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => copyToClipboard(editableText, 'تم نسخ النص المستخرج')}
                                    >
                                        <Copy className="w-3.5 h-3.5" />
                                        <span>نسخ</span>
                                    </ToolButton>
                                    <ToolButton
                                        type="button"
                                        size="sm"
                                        onClick={() => {
                                            downloadTextFile(
                                                UTF8_BOM + editableText,
                                                `${baseName}_ocr.txt`,
                                                'text/plain;charset=utf-8'
                                            );
                                            toast.success('تم تحميل الملف النصي (UTF-8)');
                                        }}
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>تحميل TXT</span>
                                    </ToolButton>
                                </div>
                            </div>

                            <ToolTextarea
                                value={editableText}
                                onChange={(e) => setEditableText(e.target.value)}
                                dir="auto"
                                className="min-h-[240px] text-xs leading-relaxed font-normal"
                            />
                        </div>
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <div className="p-3 rounded-xl bg-brand-primary/5 border border-brand-primary/20 text-xs text-text-secondary flex items-start gap-2.5 leading-relaxed">
                    <HardDriveDownload className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                        يتم تحميل بيانات اللغة محلياً عند التشغيل فقط وتُحفظ للعمل دون إنترنت. لا يتم رفع أي ملف لأي خادم خارجي.
                    </span>
                </div>

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF ممسوح ضوئياً (Scanned PDF)"
                    sublabel="استخراج النصوص العربية والإنجليزية وإنشاء ملف PDF قابل للبحث والنسخ محلياً"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        abortRef.current?.abort();
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setRangeStr('');
                        setResult(null);
                        setEditableText('');
                    }}
                />

                <div className="space-y-2 text-right" role="group" aria-label="لغة المستند">
                    <span className="block text-xs sm:text-sm font-bold text-text-primary font-cairo">
                        لغة المستند
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                        {(
                            [
                                { id: 'ara', label: 'العربية' },
                                { id: 'eng', label: 'الإنجليزية' },
                                { id: 'ara+eng', label: 'عربي + إنجليزي' },
                            ] as Array<{ id: OcrLanguage; label: string }>
                        ).map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                disabled={running}
                                onClick={() => setLang(opt.id)}
                                className={`px-3 py-2 rounded-lg text-xs font-bold font-cairo transition-all cursor-pointer disabled:opacity-50 ${
                                    lang === opt.id
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary hover:bg-surface-glass'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {fileBytes && (
                    <div className="space-y-4">

                        <ToolInputRow label={`نطاق الصفحات (اختياري — اتركه فارغاً لكامل الملف 1-${pageCount})`}>
                            <ToolInput
                                value={rangeStr}
                                onChange={(e) => setRangeStr(e.target.value)}
                                placeholder="مثال: 1-3, 5"
                                disabled={running}
                                dir="ltr"
                                className="font-mono"
                            />
                        </ToolInputRow>

                        <div className="space-y-2.5">
                            <ToolCheckbox
                                label="الوضع الهجين: الاحتفاظ بالنص الرقمي والرسوم الأصلية للصفحات التي تحتوي نصاً بالفعل"
                                checked={hybridMode}
                                onChange={setHybridMode}
                            />
                            <ToolCheckbox
                                label="إنشاء ملف PDF قابل للبحث (Searchable PDF) مع طبقة نصية شفافة بالإضافة إلى TXT"
                                checked={generateSearchablePdf}
                                onChange={setGenerateSearchablePdf}
                            />
                        </div>

                        {running && progress && (
                            <div className="p-4 rounded-xl bg-surface-base border border-brand-primary/25 space-y-2.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-bold text-text-primary flex items-center gap-2">
                                        <Loader2 className="w-4 h-4 animate-spin text-brand-primary shrink-0" />
                                        <span>{progress.statusAr}</span>
                                    </span>
                                    <span className="font-mono font-bold text-brand-primary">
                                        {Math.round(progress.overallProgress * 100)}%
                                    </span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-surface-inset overflow-hidden">
                                    <div
                                        className="h-full bg-brand-primary transition-all duration-200 rounded-full"
                                        style={{
                                            width: `${Math.max(4, Math.round(progress.overallProgress * 100))}%`,
                                        }}
                                    />
                                </div>
                            </div>
                        )}

                        <div className="flex gap-2">
                            <ToolButton
                                type="button"
                                onClick={handleRunOcr}
                                disabled={running}
                                className="flex-1"
                            >
                                {running ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <ScanText className="w-4 h-4" />
                                )}
                                <span>{running ? 'جاري التعرف الضوئي...' : 'بدء التعرف الضوئي (OCR)'}</span>
                            </ToolButton>

                            {running && (
                                <ToolButton
                                    type="button"
                                    variant="outline"
                                    onClick={handleCancel}
                                    className="border-red-500/40 text-red-600 hover:bg-red-500/10"
                                >
                                    <Square className="w-3.5 h-3.5 fill-current" />
                                    <span>إلغاء</span>
                                </ToolButton>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ==================================================================
// 2. Dual-Mode Local PDF to Word (.docx) (pdf-to-word)
// ==================================================================

type PdfToWordMode = 'editable-rtl' | 'layout-images';

function PdfToWordTool() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);

    const [mode, setMode] = useState<PdfToWordMode>('editable-rtl');
    const [converting, setConverting] = useState(false);
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [result, setResult] = useState<{
        bytes: Uint8Array;
        filename: string;
        mode: PdfToWordMode;
        pages: number;
        sparseTextWarning?: boolean;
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

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-to-word', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown
        }
    };

    const handleConvert = async () => {
        if (!fileBytes) return;
        setConverting(true);
        setResult(null);
        setProgress({ done: 0, total: pageCount });

        try {
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            const filename = `${base}.docx`;

            if (mode === 'editable-rtl') {
                const extracted = await extractPdfTextClient(fileBytes, {
                    onProgress: (done, total) => setProgress({ done, total }),
                });
                const docxBytes = await buildDocxFromTextPages(extracted.pages, {
                    title: base,
                    rtl: true,
                });
                const sparseTextWarning = extracted.charCount < 20;
                setResult({
                    bytes: docxBytes,
                    filename,
                    mode,
                    pages: extracted.pages.length,
                    sparseTextWarning,
                });
                downloadUint8Array(docxBytes, filename, DOCX_MIME);
                toast.success('تم إنشاء ملف Word القابل للتعديل محلياً');
            } else {
                const rendered = await renderPdfPagesToImages(fileBytes, {
                    format: 'image/jpeg',
                    scale: 1.8,
                    quality: 0.88,
                    onProgress: (done, total) => setProgress({ done, total }),
                });
                try {
                    const imageInputs = rendered.map((img) => ({
                        bytes: img.bytes,
                        mime: 'image/jpeg' as const,
                        widthPt: Math.round(img.width / 1.8),
                        heightPt: Math.round(img.height / 1.8),
                    }));
                    const docxBytes = await buildDocxFromImages(imageInputs, { title: base });
                    setResult({
                        bytes: docxBytes,
                        filename,
                        mode,
                        pages: rendered.length,
                    });
                    downloadUint8Array(docxBytes, filename, DOCX_MIME);
                    toast.success('تم إنشاء ملف Word بحفظ التنسيق الكامل محلياً');
                } finally {
                    rendered.forEach((r) => URL.revokeObjectURL(r.previewUrl));
                }
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل تحويل PDF إلى Word');
        } finally {
            setConverting(false);
            setProgress(null);
        }
    };

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4 text-center">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div className="space-y-1">
                            <div className="text-base font-black text-text-primary">
                                تم إنشاء مستند Word (.docx) بنجاح!
                            </div>
                            <div className="text-xs text-text-muted">
                                {result.pages} صفحة • {formatBytes(result.bytes.byteLength)} •{' '}
                                {result.mode === 'editable-rtl'
                                    ? 'نص RTL قابل للتعديل'
                                    : 'حفظ التنسيق الكامل كصور'}
                            </div>
                        </div>

                        {result.sparseTextWarning && (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs text-right flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                    النص الرقمي المستخرج قليل جداً — قد يكون الملف ممسوحاً ضوئياً. جرّب وضع «حفظ التنسيق الكامل كصور صفحات» أو أداة التعرف الضوئي OCR أولاً.
                                </span>
                            </div>
                        )}

                        <ToolButton
                            type="button"
                            onClick={() =>
                                downloadUint8Array(result.bytes, result.filename, DOCX_MIME)
                            }
                            className="w-full"
                        >
                            <Download className="w-4 h-4" />
                            <span>تحميل ملف Word (.docx) مجدداً</span>
                        </ToolButton>
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لتحويله إلى Word (.docx)"
                    sublabel="بناء محلي كامل لملف OOXML داخل متصفحك بوضعين واضحين دون أي خادم"
                    onFiles={handleUpload}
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

                {fileBytes && (
                    <div className="space-y-4">
                        <div
                            className="space-y-2 text-right"
                            role="group"
                            aria-label="اختر وضع التحويل إلى Word (.docx)"
                        >
                            <span className="block text-xs sm:text-sm font-bold text-text-primary font-cairo">
                                اختر وضع التحويل إلى Word (.docx)
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setMode('editable-rtl')}
                                    className={`p-3.5 rounded-xl border text-right cursor-pointer transition-all ${
                                        mode === 'editable-rtl'
                                            ? 'border-brand-primary bg-brand-primary/10'
                                            : 'border-border-subtle bg-surface-base hover:border-brand-primary/40'
                                    }`}
                                >
                                    <div className="flex items-center gap-2 text-xs font-black text-text-primary">
                                        <FileText className="w-4 h-4 text-brand-primary shrink-0" />
                                        <span>نص عربي RTL قابل للتعديل (.docx)</span>
                                    </div>
                                    <p className="text-[11px] text-text-muted mt-1.5 leading-relaxed">
                                        يستخرج النص الرقمي ويرتّبه بفقرات Word عربية RTL أصلية (w:bidi / w:rtl) قابلة للتعديل والنسخ مع فواصل صفحات.
                                    </p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setMode('layout-images')}
                                    className={`p-3.5 rounded-xl border text-right cursor-pointer transition-all ${
                                        mode === 'layout-images'
                                            ? 'border-brand-primary bg-brand-primary/10'
                                            : 'border-border-subtle bg-surface-base hover:border-brand-primary/40'
                                    }`}
                                >
                                    <div className="flex items-center gap-2 text-xs font-black text-text-primary">
                                        <ImageIcon className="w-4 h-4 text-brand-primary shrink-0" />
                                        <span>حفظ التنسيق الكامل كصور صفحات (.docx)</span>
                                    </div>
                                    <p className="text-[11px] text-text-muted mt-1.5 leading-relaxed">
                                        يحفظ مظهر كل صفحة بدقة عالية كصورة داخل مستند Word — مثالي للجداول المعقدة والملفات المصوّرة.
                                    </p>
                                </button>
                            </div>
                        </div>

                        <ToolButton
                            type="button"
                            onClick={handleConvert}
                            disabled={converting}
                            className="w-full"
                        >
                            {converting ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>
                                        {progress
                                            ? `جاري معالجة صفحة ${progress.done} من ${progress.total}...`
                                            : 'جاري إنشاء ملف Word...'}
                                    </span>
                                </>
                            ) : (
                                <>
                                    <FileText className="w-4 h-4" />
                                    <span>تحويل وتحميل ملف Word (.docx)</span>
                                </>
                            )}
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ==================================================================
// 3. Markdown / HTML / Arabic Text to Professional PDF (md-html-to-pdf)
// ==================================================================

const SAMPLE_ARABIC_MARKDOWN = `# تقرير مشروع استوديو PDF المحلي

مرحباً بك في أداة تحويل **Markdown وHTML والنصوص العربية** إلى ملفات PDF احترافية بدقة عالية وتنسيق RTL سليم 100% داخل متصفحك.

## أبرز المميزات التقنية
- معالجة محلية كاملة داخل المتصفح دون رفع أي بيانات لأي خادم.
- دعم أصيل للغة العربية واتجاه النص من اليمين إلى اليسار (RTL).
- دعم الجداول، الاقتباسات، القوائم المرقّمة، والمقاطع البرمجية.

> "الخصوصية ليست ميزة إضافية؛ بل هي الأساس الذي تُبنى عليه الأدوات الموثوقة."

### جدول مقارنة سريع

| الميزة | المعالجة السحابية | استوديو Ri88 المحلي |
|---|---|---|
| سرية المستندات | تُرفع إلى خوادم خارجية | تبقى على جهازك 100% |
| سرعة التنفيذ | تعتمد على سرعة الرفع | فورية داخل المتصفح |
| دعم اللغة العربية | متفاوت | خط عربي واضح وتنسيق RTL |

---

\`\`\`ts
const status = '100% Local Arabic PDF Ready';
console.log(status);
\`\`\`
`;

const emptySubscribe = () => () => {};

function MdHtmlToPdfTool() {
    const [input, setInput] = useState(SAMPLE_ARABIC_MARKDOWN);
    const [mode, setMode] = useState<MarkupInputMode>('auto');
    const [dir, setDir] = useState<'rtl' | 'ltr' | 'auto'>('rtl');
    const [fontSize, setFontSize] = useState<number>(12);
    const [marginPt, setMarginPt] = useState<number>(48);
    const [showPageNumbers, setShowPageNumbers] = useState(true);
    const [fileTitle, setFileTitle] = useState('document-ri88');

    const [building, setBuilding] = useState(false);
    const [result, setResult] = useState<{
        bytes: Uint8Array;
        filename: string;
        pageCount: number;
    } | null>(null);

    const isHydrated = useSyncExternalStore(
        emptySubscribe,
        () => true,
        () => false
    );

    const sanitizedPreviewHtml = useMemo(
        () => (isHydrated ? renderSanitizedHtmlPreview(input, mode) : ''),
        [isHydrated, input, mode]
    );

    const previewDir = dir === 'auto' ? 'auto' : dir;

    const handleExportPdf = async () => {
        const blocks = markdownOrHtmlToDocBlocks(input, mode);
        if (blocks.length === 0) {
            toast.error('يرجى إدخال نص أو محتوى Markdown/HTML صالح قبل التصدير');
            return;
        }

        setBuilding(true);
        try {
            const pages = await renderBlocksToA4Pages(blocks, {
                dir,
                fontSize,
                marginPt,
                showPageNumbers,
            });
            const pdfBytes = await embedImagesToPdf(
                pages.map((p) => ({ bytes: p.pngBytes, mime: 'image/png' as const })),
                { pageSize: 'a4', margin: 0, orientation: 'portrait' }
            );
            const cleanBase =
                fileTitle
                    .trim()
                    .replace(/\.pdf$/i, '')
                    .replace(/[\\/:*?"<>|]/g, '-') || 'document-ri88';
            const filename = `${cleanBase}.pdf`;

            setResult({ bytes: pdfBytes, filename, pageCount: pages.length });
            downloadUint8Array(pdfBytes, filename);
            toast.success(`تم تصدير ملف PDF من ${pages.length} صفحة بنجاح`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل تحويل المحتوى إلى PDF');
        } finally {
            setBuilding(false);
        }
    };

    return (
        <div className="space-y-6" dir="rtl">
            <div className="p-5 sm:p-6 rounded-2xl bg-surface-raised border border-border-subtle shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <LocalPrivacyBadge />
                    <ToolButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                            setInput(SAMPLE_ARABIC_MARKDOWN);
                            setMode('markdown');
                            setDir('rtl');
                            toast.success('تم تحميل القالب العربي التجريبي');
                        }}
                    >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>تحميل قالب عربي تجريبي</span>
                    </ToolButton>
                </div>

                {/* Controls Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <ToolInputRow label="نوع الإدخال">
                        <ToolSelect
                            value={mode}
                            onChange={(e) => setMode(e.target.value as MarkupInputMode)}
                            title="نوع الإدخال"
                        >
                            <option value="auto">تلقائي (Auto)</option>
                            <option value="markdown">Markdown</option>
                            <option value="html">HTML</option>
                        </ToolSelect>
                    </ToolInputRow>

                    <ToolInputRow label="اتجاه المستند">
                        <ToolSelect
                            value={dir}
                            onChange={(e) => setDir(e.target.value as 'rtl' | 'ltr' | 'auto')}
                            title="اتجاه المستند"
                        >
                            <option value="rtl">عربي (يمين إلى يسار RTL)</option>
                            <option value="ltr">إنجليزي (يسار إلى يمين LTR)</option>
                            <option value="auto">تلقائي لكل فقرة</option>
                        </ToolSelect>
                    </ToolInputRow>

                    <ToolInputRow label="حجم الخط">
                        <ToolSelect
                            value={String(fontSize)}
                            onChange={(e) => setFontSize(Number(e.target.value))}
                            title="حجم الخط"
                        >
                            <option value="10">10 pt (مكثّف)</option>
                            <option value="11">11 pt</option>
                            <option value="12">12 pt (قياسي)</option>
                            <option value="14">14 pt (مريح)</option>
                            <option value="16">16 pt (كبير)</option>
                        </ToolSelect>
                    </ToolInputRow>

                    <ToolInputRow label="هوامش الصفحة">
                        <ToolSelect
                            value={String(marginPt)}
                            onChange={(e) => setMarginPt(Number(e.target.value))}
                            title="هوامش الصفحة"
                        >
                            <option value="32">ضيقة (32 pt)</option>
                            <option value="48">قياسية (48 pt)</option>
                            <option value="64">واسعة (64 pt)</option>
                        </ToolSelect>
                    </ToolInputRow>

                    <ToolInputRow label="اسم ملف PDF">
                        <ToolInput
                            value={fileTitle}
                            onChange={(e) => setFileTitle(e.target.value)}
                            placeholder="document-ri88"
                            dir="ltr"
                            className="font-mono text-xs"
                        />
                    </ToolInputRow>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <ToolCheckbox
                        label="إظهار ترقيم الصفحات أسفل كل صفحة A4"
                        checked={showPageNumbers}
                        onChange={setShowPageNumbers}
                    />
                    <ToolButton
                        type="button"
                        onClick={handleExportPdf}
                        disabled={building || !input.trim()}
                    >
                        {building ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <FileCode2 className="w-4 h-4" />
                        )}
                        <span>{building ? 'جاري بناء صفحات A4...' : 'تصدير وتحميل ملف PDF'}</span>
                    </ToolButton>
                </div>

                {/* Split Editor + Live Sanitized Preview */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-text-muted">
                            <span className="inline-flex items-center gap-1.5">
                                <Code2 className="w-3.5 h-3.5 text-brand-primary" />
                                <span>المحرر (Markdown / HTML / نص عربي)</span>
                            </span>
                            <button
                                type="button"
                                onClick={() => setInput('')}
                                className="text-red-600 hover:underline cursor-pointer"
                            >
                                مسح المحرر
                            </button>
                        </div>
                        <ToolTextarea
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            dir="auto"
                            placeholder="اكتب هنا بنص عادي أو Markdown أو HTML..."
                            className="min-h-[380px] font-mono text-xs leading-relaxed"
                        />
                    </div>

                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-text-muted">
                            <span className="inline-flex items-center gap-1.5">
                                <Eye className="w-3.5 h-3.5 text-brand-primary" />
                                <span>معاينة مباشرة آمنة (DOMPurify)</span>
                            </span>
                            <span className="text-[11px]">صفحة A4</span>
                        </div>
                        <div
                            dir={previewDir}
                            className="min-h-[380px] max-h-[520px] overflow-y-auto p-6 rounded-xl bg-white text-slate-900 border border-border-subtle shadow-inner prose prose-sm max-w-none [&_h1]:text-xl [&_h1]:font-black [&_h1]:border-b [&_h1]:border-slate-200 [&_h1]:pb-2 [&_h1]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-bold [&_h3]:mt-3 [&_h3]:mb-1.5 [&_p]:mb-2.5 [&_p]:leading-7 [&_ul]:list-disc [&_ul]:ps-5 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:ps-5 [&_ol]:mb-3 [&_blockquote]:border-s-4 [&_blockquote]:border-teal-600 [&_blockquote]:bg-slate-50 [&_blockquote]:px-3 [&_blockquote]:py-2 [&_blockquote]:my-3 [&_blockquote]:italic [&_pre]:bg-slate-900 [&_pre]:text-slate-100 [&_pre]:p-3 [&_pre]:rounded-lg [&_pre]:overflow-x-auto [&_pre]:text-left [&_pre]:[direction:ltr] [&_table]:w-full [&_table]:border-collapse [&_table]:my-3 [&_th]:border [&_th]:border-slate-300 [&_th]:bg-slate-100 [&_th]:px-2.5 [&_th]:py-1.5 [&_td]:border [&_td]:border-slate-300 [&_td]:px-2.5 [&_td]:py-1.5"
                            dangerouslySetInnerHTML={{
                                __html:
                                    sanitizedPreviewHtml ||
                                    '<p style="color:#94a3b8">ستظهر المعاينة المباشرة هنا أثناء الكتابة...</p>',
                            }}
                        />
                    </div>
                </div>
            </div>

            {result && (
                <div className="p-5 rounded-2xl bg-surface-raised border border-brand-primary/25 shadow-sm space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                                <CheckCircle2 className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="text-sm font-black text-text-primary">
                                    تم إنشاء ملف PDF الاحترافي بنجاح!
                                </div>
                                <div className="text-xs text-text-muted">
                                    {result.filename} • {result.pageCount} صفحة A4 •{' '}
                                    {formatBytes(result.bytes.byteLength)}
                                </div>
                            </div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                        >
                            <Download className="w-4 h-4" />
                            <span>تحميل الملف مجدداً</span>
                        </ToolButton>
                    </div>

                    <PdfPipelineActionBar
                        bytes={result.bytes}
                        filename={result.filename}
                        pageCount={result.pageCount}
                        currentToolId="md-html-to-pdf"
                        suggestedTargets={[
                            'pdf-sign',
                            'pdf-watermark',
                            'pdf-protect',
                            'pdf-compress',
                            'pdf-header-footer',
                        ]}
                    />
                </div>
            )}
        </div>
    );
}

// ==================================================================
// Root Exported Switcher (Preserves exact M1 dynamic contract)
// ==================================================================

export function PdfOcrConvert({ toolId }: { toolId: PdfOcrConvertToolId }) {
    switch (toolId) {
        case 'pdf-ocr':
            return <PdfOcrTool />;
        case 'pdf-to-word':
            return <PdfToWordTool />;
        case 'md-html-to-pdf':
            return <MdHtmlToPdfTool />;
    }
}

export default PdfOcrConvert;
