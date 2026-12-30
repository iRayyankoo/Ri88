"use client";

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import {
    createSampleInteractiveFormPdf,
    fillPdfFormFields,
    inspectPdfBookmarks,
    inspectPdfFormFields,
    savePdfBookmarks,
    type PdfBookmarkItem,
    type PdfFormFieldInfo,
} from '@/lib/tools/pdfCraft';
import { usePipelineIncoming } from '@/context/PdfPipelineContext';
import { PdfPagePreview } from './PdfPagePreview';
import {
    FileDropzone,
    LocalPrivacyBadge,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
    downloadUint8Array,
    formatBytes,
} from './shared';
import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    Bookmark,
    CheckCircle2,
    Download,
    FileCheck2,
    IndentDecrease,
    IndentIncrease,
    Loader2,
    Plus,
    Sparkles,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

export type PdfCraftToolId = 'pdf-forms' | 'pdf-bookmarks';

async function renderArabicFormValuePng(
    text: string,
    widthPt: number,
    heightPt: number,
    multiline: boolean
): Promise<Uint8Array | null> {
    if (typeof document === 'undefined' || !text.trim()) return null;
    const scale = 3;
    const w = Math.max(60, Math.round(widthPt * scale));
    const h = Math.max(36, Math.round(heightPt * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, w, h);
    const hasArabic = /[\u0600-\u06FF]/.test(text);
    const fontSize = Math.max(
        18,
        Math.min(multiline ? 30 : Math.round(h * 0.54), 38)
    );
    ctx.font = `600 ${fontSize}px "Cairo", "Segoe UI", Tahoma, Arial, sans-serif`;
    ctx.fillStyle = '#0f172a';
    ctx.direction = hasArabic ? 'rtl' : 'ltr';
    ctx.textAlign = hasArabic ? 'right' : 'left';
    ctx.textBaseline = multiline ? 'top' : 'middle';

    const padX = Math.max(8, Math.round(6 * scale));
    const drawX = hasArabic ? w - padX : padX;

    if (!multiline) {
        ctx.fillText(text, drawX, h / 2, w - padX * 2);
    } else {
        const lines = text.split(/\r?\n/);
        const lineHeight = Math.round(fontSize * 1.35);
        let y = Math.round(6 * scale);
        for (const line of lines) {
            if (y + fontSize > h) break;
            ctx.fillText(line, drawX, y, w - padX * 2);
            y += lineHeight;
        }
    }

    const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png')
    );
    canvas.width = 0;
    canvas.height = 0;
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
}

/* ============================================================================
 * 1. INTERACTIVE PDF FORMS FILLER (pdf-forms — AcroForms)
 * ============================================================================ */

function PdfFormsFiller() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [fields, setFields] = useState<PdfFormFieldInfo[]>([]);
    const [hasXfa, setHasXfa] = useState(false);
    const [values, setValues] = useState<Record<string, string | boolean | string[]>>({});
    const [flatten, setFlatten] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; pageCount: number } | null>(null);
    const loadSeqRef = useRef(0);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        const seq = ++loadSeqRef.current;
        setLoading(true);
        setError(null);
        setResult(null);
        try {
            const inspected = await inspectPdfFormFields(bytes);
            if (seq !== loadSeqRef.current) return;
            setFileBytes(bytes);
            setFileName(name);
            setPageCount(inspected.pageCount);
            setCurrentPage(1);
            setFields(inspected.fields);
            setHasXfa(inspected.hasXfa);
            const initialVals: Record<string, string | boolean | string[]> = {};
            for (const f of inspected.fields) {
                initialVals[f.name] = f.value;
            }
            setValues(initialVals);
        } catch {
            if (seq === loadSeqRef.current) {
                const msg = 'تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر بكلمة مرور';
                setError(msg);
                toast.error(msg);
            }
            throw new Error('INVALID_PDF');
        } finally {
            if (seq === loadSeqRef.current) {
                setLoading(false);
            }
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-forms', (incoming) =>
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

    const handleLoadSample = async () => {
        try {
            const sampleBytes = await createSampleInteractiveFormPdf();
            await loadPdfBytes(sampleBytes, 'ri88_interactive_form_sample.pdf');
            toast.success('تم تحميل نموذج تفاعلي جاهز للتجربة');
        } catch {
            toast.error('تعذر إنشاء النموذج التجريبي');
        }
    };

    const handleSave = async () => {
        if (!fileBytes) return;
        setSaving(true);
        setError(null);
        try {
            const outBytes = await fillPdfFormFields(fileBytes, values, {
                flatten,
                renderUnicodeTextPng: renderArabicFormValuePng,
            });
            const base = fileName.replace(/\.pdf$/i, '') || 'form';
            const outName = `filled_${base}.pdf`;
            setResult({ bytes: outBytes, filename: outName, pageCount });
            downloadUint8Array(outBytes, outName);
            toast.success(
                flatten
                    ? 'تم تعبئة النموذج وتسطيح الحقول وتحميل الملف بنجاح'
                    : 'تم حفظ النموذج المعبّأ وتحميل الملف بنجاح'
            );
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر حفظ النموذج المعبّأ';
            setError(msg);
            toast.error(msg);
        } finally {
            setSaving(false);
        }
    };

    const handleClear = () => {
        loadSeqRef.current++;
        setFileBytes(null);
        setFileName('');
        setPageCount(0);
        setCurrentPage(1);
        setFields([]);
        setHasXfa(false);
        setValues({});
        setError(null);
        setResult(null);
    };

    const updateValue = (name: string, next: string | boolean | string[]) => {
        setValues((prev) => ({ ...prev, [name]: next }));
        setResult(null);
    };

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4 text-center" data-testid="pdf-forms-result">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                        </div>
                        <div>
                            <div className="text-base font-black text-text-primary">
                                تم تعبئة النموذج وحفظه بنجاح!
                            </div>
                            <div className="text-xs text-text-muted mt-1">
                                {result.pageCount} صفحة • {formatBytes(result.bytes.byteLength)}
                            </div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-4 h-4" aria-hidden="true" />
                            <span>تحميل النموذج المعبّأ مجدداً</span>
                        </ToolButton>
                        <PdfPipelineActionBar
                            bytes={result.bytes}
                            filename={result.filename}
                            pageCount={result.pageCount}
                            currentToolId="pdf-forms"
                            suggestedTargets={['pdf-sign', 'pdf-protect', 'pdf-compress', 'pdf-metadata']}
                        />
                    </div>
                ) : fileBytes ? (
                    <div className="space-y-3">
                        <p className="text-xs font-black font-cairo text-text-primary">
                            معاينة النموذج المباشرة
                        </p>
                        <PdfPagePreview
                            bytes={fileBytes}
                            pageNumber={currentPage}
                            totalPages={pageCount}
                            onPageChange={setCurrentPage}
                            maxWidth={560}
                        />
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF يحتوي على حقول نماذج تفاعلية (AcroForms)"
                    sublabel="قراءة وتعبئة حقول النصوص ومربعات الاختيار والقوائم المنسدلة محلياً مع دعم العربية"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={handleClear}
                />

                {!fileBytes && (
                    <div className="flex justify-center">
                        <ToolButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={handleLoadSample}
                            data-testid="pdf-forms-load-sample"
                        >
                            <Sparkles className="w-4 h-4" aria-hidden="true" />
                            <span>تجربة نموذج تفاعلي جاهز</span>
                        </ToolButton>
                    </div>
                )}

                {loading && (
                    <div className="flex items-center gap-2 text-xs font-bold text-brand-primary">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري فحص حقول النموذج داخل الملف...</span>
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-bold font-cairo flex items-start gap-2"
                    >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                {hasXfa && (
                    <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-xs font-bold font-cairo">
                        ملاحظة: يحتوي هذا الملف على طبقة XFA قديمة — سيتم عرض وتعبئة حقول AcroForm القياسية المتوافقة فقط.
                    </div>
                )}

                {fileBytes && !loading && fields.length === 0 && (
                    <div
                        className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3 text-right"
                        data-testid="pdf-forms-empty"
                    >
                        <p className="text-xs font-black font-cairo text-text-primary">
                            لا يحتوي هذا الملف على حقول نماذج تفاعلية (AcroForms)
                        </p>
                        <p className="text-xs text-text-muted leading-relaxed">
                            إذا كان النموذج عبارة عن PDF عادي أو ممسوح ضوئياً (صورة)، يمكنك الكتابة فوقه مباشرة ووضع علامات ✓ وتواريخ عبر أداة التعبئة والتعليق الحر.
                        </p>
                        <Link
                            href="/tools/pdf-annotate"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-bold font-cairo hover:opacity-90 transition-opacity"
                        >
                            <span>فتح أداة التعبئة والتعليق الحر</span>
                        </Link>
                    </div>
                )}

                {fileBytes && fields.length > 0 && (
                    <div className="space-y-4" data-testid="pdf-forms-fields">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                            <span className="text-text-primary flex items-center gap-1.5">
                                <FileCheck2 className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                                <span>تم اكتشاف {fields.length} حقل تفاعلي</span>
                            </span>
                            <span className="text-text-muted">انقر على أي حقل للقفز لصفحته في المعاينة</span>
                        </div>

                        <div className="space-y-3 max-h-[420px] overflow-y-auto p-1">
                            {fields.map((field) => {
                                const currentVal = values[field.name];
                                return (
                                    <div
                                        key={field.name}
                                        onFocus={() => setCurrentPage(field.pageNumber)}
                                        onClick={() => setCurrentPage(field.pageNumber)}
                                        className="p-3 rounded-xl bg-surface-base border border-border-subtle space-y-2"
                                    >
                                        <div className="flex items-center justify-between gap-2 text-xs">
                                            <span className="font-bold text-text-primary font-mono" dir="auto">
                                                {field.name}
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-surface-raised border border-border-subtle text-[10px] font-bold text-text-muted">
                                                صفحة {field.pageNumber}
                                                {field.readOnly ? ' • للقراءة فقط' : ''}
                                            </span>
                                        </div>

                                        {field.type === 'text' && !field.multiline && (
                                            <ToolInput
                                                value={typeof currentVal === 'string' ? currentVal : ''}
                                                onChange={(e) => updateValue(field.name, e.target.value)}
                                                disabled={field.readOnly}
                                                maxLength={field.maxLength}
                                                dir="auto"
                                                placeholder="أدخل القيمة (عربي أو إنجليزي)"
                                                data-testid={`pdf-form-field-${field.name}`}
                                            />
                                        )}

                                        {field.type === 'text' && field.multiline && (
                                            <ToolTextarea
                                                value={typeof currentVal === 'string' ? currentVal : ''}
                                                onChange={(e) => updateValue(field.name, e.target.value)}
                                                disabled={field.readOnly}
                                                dir="auto"
                                                className="min-h-[84px] text-xs"
                                                placeholder="أدخل النص متعدد الأسطر"
                                                data-testid={`pdf-form-field-${field.name}`}
                                            />
                                        )}

                                        {field.type === 'checkbox' && (
                                            <ToolCheckbox
                                                label={`تفعيل الخيار (${field.name})`}
                                                checked={Boolean(currentVal)}
                                                onChange={(checked) => updateValue(field.name, checked)}
                                            />
                                        )}

                                        {field.type === 'radio' && field.options && (
                                            <div className="flex flex-wrap gap-2">
                                                {field.options.map((opt) => {
                                                    const selected = currentVal === opt;
                                                    return (
                                                        <button
                                                            key={opt}
                                                            type="button"
                                                            disabled={field.readOnly}
                                                            onClick={() => updateValue(field.name, opt)}
                                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                                                                selected
                                                                    ? 'bg-brand-primary text-white border-brand-primary'
                                                                    : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                                                            }`}
                                                        >
                                                            {opt}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {(field.type === 'dropdown' || field.type === 'optionlist') &&
                                            field.options && (
                                                <ToolSelect
                                                    value={
                                                        Array.isArray(currentVal)
                                                            ? (currentVal[0] ?? '')
                                                            : typeof currentVal === 'string'
                                                              ? currentVal
                                                              : ''
                                                    }
                                                    onChange={(e) => updateValue(field.name, e.target.value)}
                                                    disabled={field.readOnly}
                                                    data-testid={`pdf-form-field-${field.name}`}
                                                >
                                                    <option value="">— اختر قيمة —</option>
                                                    {field.options.map((opt) => (
                                                        <option key={opt} value={opt}>
                                                            {opt}
                                                        </option>
                                                    ))}
                                                </ToolSelect>
                                            )}
                                    </div>
                                );
                            })}
                        </div>

                        <ToolCheckbox
                            label="تسطيح الحقول بعد التعبئة (Flatten — يمنع تعديل القيم لاحقاً ويضمن ظهورها في كل قارئ PDF)"
                            checked={flatten}
                            onChange={setFlatten}
                        />

                        <ToolButton
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
                            className="w-full"
                            data-testid="pdf-forms-save"
                        >
                            {saving ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4" />
                            )}
                            <span>{saving ? 'جاري حفظ النموذج...' : 'حفظ النموذج المعبّأ وتحميل PDF'}</span>
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

/* ============================================================================
 * 2. PDF BOOKMARKS / OUTLINE EDITOR (pdf-bookmarks)
 * ============================================================================ */

function PdfBookmarksEditor() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [bookmarks, setBookmarks] = useState<PdfBookmarkItem[]>([]);
    const [newTitle, setNewTitle] = useState('');
    const [newPage, setNewPage] = useState('1');
    const [newLevel, setNewLevel] = useState<number>(0);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; count: number } | null>(null);
    const seqRef = useRef(0);
    const idCounterRef = useRef(100);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        const seq = ++seqRef.current;
        setLoading(true);
        setError(null);
        setResult(null);
        try {
            const inspected = await inspectPdfBookmarks(bytes);
            if (seq !== seqRef.current) return;
            setFileBytes(bytes);
            setFileName(name);
            setPageCount(inspected.pageCount);
            setCurrentPage(1);
            setNewPage('1');
            setBookmarks(inspected.bookmarks);
        } catch {
            if (seq === seqRef.current) {
                const msg = 'تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر';
                setError(msg);
                toast.error(msg);
            }
            throw new Error('INVALID_PDF');
        } finally {
            if (seq === seqRef.current) setLoading(false);
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-bookmarks', (incoming) =>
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

    const handleAddBookmark = () => {
        const title = newTitle.trim();
        if (!title) {
            toast.error('يرجى كتابة عنوان الفهرس');
            return;
        }
        const parsedPage = Number.parseInt(newPage, 10);
        const clampedPage = Number.isFinite(parsedPage)
            ? Math.max(1, Math.min(pageCount || 1, parsedPage))
            : currentPage;

        setBookmarks((prev) => [
            ...prev,
            {
                id: `bm-user-${++idCounterRef.current}`,
                title,
                pageNumber: clampedPage,
                level: Math.max(0, Math.min(2, newLevel)),
            },
        ]);
        setNewTitle('');
        setResult(null);
    };

    const handleAutoGenerate = () => {
        if (pageCount <= 0) return;
        const limit = Math.min(pageCount, 30);
        const generated: PdfBookmarkItem[] = [];
        for (let p = 1; p <= limit; p++) {
            generated.push({
                id: `bm-auto-${++idCounterRef.current}`,
                title: `القسم ${p}`,
                pageNumber: p,
                level: 0,
            });
        }
        setBookmarks(generated);
        setResult(null);
        toast.success(`تم توليد ${generated.length} عنصر فهرس مبدئي قابل للتعديل`);
    };

    const moveBookmark = (index: number, dir: -1 | 1) => {
        const nextIdx = index + dir;
        if (nextIdx < 0 || nextIdx >= bookmarks.length) return;
        setBookmarks((prev) => {
            const copy = [...prev];
            const [item] = copy.splice(index, 1);
            copy.splice(nextIdx, 0, item);
            return copy;
        });
        setResult(null);
    };

    const shiftLevel = (id: string, delta: -1 | 1) => {
        setBookmarks((prev) =>
            prev.map((b) =>
                b.id === id ? { ...b, level: Math.max(0, Math.min(2, b.level + delta)) } : b
            )
        );
        setResult(null);
    };

    const updateBookmarkField = (id: string, patch: Partial<PdfBookmarkItem>) => {
        setBookmarks((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)));
        setResult(null);
    };

    const removeBookmark = (id: string) => {
        setBookmarks((prev) => prev.filter((b) => b.id !== id));
        setResult(null);
    };

    const handleSave = async () => {
        if (!fileBytes) return;
        setSaving(true);
        setError(null);
        try {
            const outBytes = await savePdfBookmarks(fileBytes, bookmarks);
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            const outName = `bookmarked_${base}.pdf`;
            setResult({ bytes: outBytes, filename: outName, count: bookmarks.length });
            downloadUint8Array(outBytes, outName);
            toast.success(
                bookmarks.length > 0
                    ? `تم حفظ ${bookmarks.length} فهرس داخل ملف PDF بنجاح`
                    : 'تمت إزالة الفهارس وحفظ ملف PDF بنجاح'
            );
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر حفظ الفهارس في ملف PDF';
            setError(msg);
            toast.error(msg);
        } finally {
            setSaving(false);
        }
    };

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4 text-center" data-testid="pdf-bookmarks-result">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                        </div>
                        <div>
                            <div className="text-base font-black text-text-primary">
                                تم تحديث فهرس PDF بنجاح!
                            </div>
                            <div className="text-xs text-text-muted mt-1">
                                {result.count} عنصر فهرس • {formatBytes(result.bytes.byteLength)}
                            </div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-4 h-4" aria-hidden="true" />
                            <span>تحميل الملف مجدداً</span>
                        </ToolButton>
                        <PdfPipelineActionBar
                            bytes={result.bytes}
                            filename={result.filename}
                            pageCount={pageCount}
                            currentToolId="pdf-bookmarks"
                            suggestedTargets={['pdf-page-num', 'pdf-header-footer', 'pdf-protect', 'pdf-compress']}
                        />
                    </div>
                ) : fileBytes ? (
                    <div className="space-y-3">
                        <p className="text-xs font-black font-cairo text-text-primary">
                            معاينة الصفحة المستهدفة (صفحة {currentPage} من {pageCount})
                        </p>
                        <PdfPagePreview
                            bytes={fileBytes}
                            pageNumber={currentPage}
                            totalPages={pageCount}
                            onPageChange={(p) => {
                                setCurrentPage(p);
                                setNewPage(String(p));
                            }}
                            maxWidth={560}
                        />
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لإضافة أو تعديل فهارسه الجانبية (Bookmarks / Outline)"
                    sublabel="إنشاء فهرس هرمي عربي وإنجليزي يظهر في القائمة الجانبية لجميع قارئات PDF"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        seqRef.current++;
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setBookmarks([]);
                        setResult(null);
                        setError(null);
                    }}
                />

                {loading && (
                    <div className="flex items-center gap-2 text-xs font-bold text-brand-primary">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري قراءة فهارس الملف...</span>
                    </div>
                )}

                {error && (
                    <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-bold font-cairo flex items-start gap-2"
                    >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                {fileBytes && !loading && (
                    <div className="space-y-4">
                        <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-black font-cairo text-text-primary flex items-center gap-1.5">
                                    <Bookmark className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                                    <span>إضافة عنصر فهرس جديد</span>
                                </span>
                                <ToolButton
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={handleAutoGenerate}
                                >
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>توليد فهرس لكل صفحة</span>
                                </ToolButton>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                <div className="sm:col-span-6">
                                    <ToolInputRow label="عنوان الفهرس">
                                        <ToolInput
                                            value={newTitle}
                                            onChange={(e) => setNewTitle(e.target.value)}
                                            placeholder="مثال: الفصل الأول — الملخص التنفيذي"
                                            dir="auto"
                                            data-testid="pdf-bookmark-title-input"
                                        />
                                    </ToolInputRow>
                                </div>
                                <div className="sm:col-span-3">
                                    <ToolInputRow label={`الصفحة (1-${pageCount})`}>
                                        <ToolInput
                                            type="number"
                                            min={1}
                                            max={pageCount}
                                            value={newPage}
                                            onChange={(e) => setNewPage(e.target.value)}
                                            dir="ltr"
                                            className="font-mono"
                                            data-testid="pdf-bookmark-page-input"
                                        />
                                    </ToolInputRow>
                                </div>
                                <div className="sm:col-span-3">
                                    <ToolInputRow label="المستوى">
                                        <ToolSelect
                                            value={String(newLevel)}
                                            onChange={(e) => setNewLevel(Number(e.target.value))}
                                        >
                                            <option value="0">رئيسي (0)</option>
                                            <option value="1">فرعي (1)</option>
                                            <option value="2">فرعي دقيق (2)</option>
                                        </ToolSelect>
                                    </ToolInputRow>
                                </div>
                            </div>

                            <ToolButton
                                type="button"
                                size="sm"
                                onClick={handleAddBookmark}
                                data-testid="pdf-bookmark-add"
                            >
                                <Plus className="w-4 h-4" />
                                <span>إضافة للفهرس</span>
                            </ToolButton>
                        </div>

                        <div className="space-y-2" data-testid="pdf-bookmarks-list">
                            <div className="flex items-center justify-between text-xs font-bold">
                                <span className="text-text-primary">
                                    شجرة الفهرس الحالية ({bookmarks.length} عنصر)
                                </span>
                                {bookmarks.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setBookmarks([]);
                                            setResult(null);
                                        }}
                                        className="text-red-600 hover:underline cursor-pointer"
                                    >
                                        مسح الكل
                                    </button>
                                )}
                            </div>

                            {bookmarks.length === 0 ? (
                                <p className="p-4 rounded-xl bg-surface-base border border-dashed border-border-subtle text-center text-xs text-text-muted">
                                    لا توجد فهارس بعد — أضف أول عنصر من الأعلى أو اضغط «توليد فهرس لكل صفحة».
                                </p>
                            ) : (
                                <div className="space-y-1.5 max-h-[340px] overflow-y-auto p-1">
                                    {bookmarks.map((bm, idx) => (
                                        <div
                                            key={bm.id}
                                            style={{ marginInlineStart: `${bm.level * 18}px` }}
                                            className="p-2 rounded-xl bg-surface-base border border-border-subtle flex flex-wrap items-center gap-1.5"
                                        >
                                            <input
                                                type="text"
                                                value={bm.title}
                                                onFocus={() => setCurrentPage(bm.pageNumber)}
                                                onChange={(e) =>
                                                    updateBookmarkField(bm.id, { title: e.target.value })
                                                }
                                                dir="auto"
                                                className="flex-1 min-w-[140px] px-2 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary"
                                            />
                                            <input
                                                type="number"
                                                min={1}
                                                max={pageCount}
                                                value={bm.pageNumber}
                                                onChange={(e) => {
                                                    const n = Math.max(
                                                        1,
                                                        Math.min(pageCount, Number.parseInt(e.target.value, 10) || 1)
                                                    );
                                                    updateBookmarkField(bm.id, { pageNumber: n });
                                                    setCurrentPage(n);
                                                }}
                                                title="رقم الصفحة"
                                                dir="ltr"
                                                className="w-16 px-2 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-mono text-center text-text-primary"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => shiftLevel(bm.id, -1)}
                                                disabled={bm.level === 0}
                                                title="ترقية للمستوى الأعلى"
                                                className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary disabled:opacity-30 cursor-pointer"
                                            >
                                                <IndentDecrease className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => shiftLevel(bm.id, 1)}
                                                disabled={bm.level >= 2}
                                                title="تضمين كعنصر فرعي"
                                                className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary disabled:opacity-30 cursor-pointer"
                                            >
                                                <IndentIncrease className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => moveBookmark(idx, -1)}
                                                disabled={idx === 0}
                                                title="نقل لأعلى"
                                                className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary disabled:opacity-30 cursor-pointer"
                                            >
                                                <ArrowUp className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => moveBookmark(idx, 1)}
                                                disabled={idx === bookmarks.length - 1}
                                                title="نقل لأسفل"
                                                className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary disabled:opacity-30 cursor-pointer"
                                            >
                                                <ArrowDown className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => removeBookmark(bm.id)}
                                                title="حذف"
                                                className="p-1.5 rounded-lg border border-red-500/25 bg-red-500/10 text-red-600 cursor-pointer"
                                            >
                                                <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <ToolButton
                            type="button"
                            onClick={handleSave}
                            disabled={saving}
                            className="w-full"
                            data-testid="pdf-bookmarks-save"
                        >
                            {saving ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Download className="w-4 h-4" />
                            )}
                            <span>{saving ? 'جاري حفظ الفهارس...' : 'حفظ الفهارس وتحميل PDF'}</span>
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

export function PdfCraftTools({ toolId }: { toolId: PdfCraftToolId }) {
    if (toolId === 'pdf-forms') return <PdfFormsFiller />;
    return <PdfBookmarksEditor />;
}

export default PdfCraftTools;
