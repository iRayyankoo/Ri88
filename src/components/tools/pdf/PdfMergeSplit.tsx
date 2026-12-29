"use client";

import React, { useMemo, useRef, useState } from 'react';
import {
    DndContext,
    KeyboardSensor,
    PointerSensor,
    closestCenter,
    useSensor,
    useSensors,
    type DragEndEvent,
} from '@dnd-kit/core';
import {
    SortableContext,
    arrayMove,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolInput } from '../ToolUi';
import {
    getPdfInfo,
    mergePdfs,
    parsePageRange,
    splitPdfAllPages,
    splitPdfByRanges,
} from '@/lib/tools/pdf';
import { renderPdfThumbnails, type PdfThumbnail } from '@/lib/tools/pdfClient';
import {
    FileDropzone,
    LocalPrivacyBadge,
    downloadUint8Array,
    formatBytes,
} from './shared';
import {
    CheckCircle2,
    ChevronDown,
    ChevronUp,
    Download,
    FilePlus2,
    GripVertical,
    Loader2,
    Scissors,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

interface MergeFileItem {
    id: string;
    name: string;
    size: number;
    pageCount: number;
    bytes: Uint8Array;
}

function SortableMergeRow({
    item,
    index,
    total,
    onMove,
    onRemove,
}: {
    item: MergeFileItem;
    index: number;
    total: number;
    onMove: (from: number, to: number) => void;
    onRemove: (id: string) => void;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: item.id,
    });

    const style: React.CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.65 : 1,
    };

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="p-3 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between gap-2.5"
        >
            <div className="flex items-center gap-2.5 min-w-0">
                <button
                    type="button"
                    {...attributes}
                    {...listeners}
                    title="اسحب لإعادة الترتيب"
                    className="p-1.5 rounded-lg text-text-muted hover:text-text-primary cursor-grab active:cursor-grabbing"
                >
                    <GripVertical className="w-4 h-4" />
                </button>
                <span className="w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary text-xs font-bold flex items-center justify-center shrink-0">
                    {index + 1}
                </span>
                <div className="min-w-0">
                    <div className="text-xs font-bold text-text-primary truncate">{item.name}</div>
                    <div className="text-[11px] text-text-muted">
                        {item.pageCount} صفحة • {formatBytes(item.size)}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
                <button
                    type="button"
                    onClick={() => onMove(index, index - 1)}
                    disabled={index === 0}
                    title="تحريك للأعلى"
                    className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-glass disabled:opacity-30 cursor-pointer"
                >
                    <ChevronUp className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={() => onMove(index, index + 1)}
                    disabled={index === total - 1}
                    title="تحريك للأسفل"
                    className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-glass disabled:opacity-30 cursor-pointer"
                >
                    <ChevronDown className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    onClick={() => onRemove(item.id)}
                    title="حذف الملف"
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 cursor-pointer"
                >
                    <Trash2 className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
}

// ------------------------------------------------------------------
// 1. PDF Merger (pdf-merge)
// ------------------------------------------------------------------
export function PDFMerger() {
    const [items, setItems] = useState<MergeFileItem[]>([]);
    const [loadingFiles, setLoadingFiles] = useState(false);
    const [merging, setMerging] = useState(false);
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; pages: number } | null>(null);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const handleAddFiles = async (files: File[]) => {
        setLoadingFiles(true);
        const added: MergeFileItem[] = [];
        try {
            for (const file of files) {
                try {
                    const bytes = new Uint8Array(await file.arrayBuffer());
                    const info = await getPdfInfo(bytes);
                    added.push({
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                        name: file.name,
                        size: bytes.byteLength,
                        pageCount: info.pageCount,
                        bytes,
                    });
                } catch {
                    toast.error(`تعذر قراءة الملف "${file.name}" — تأكد أنه ملف PDF غير محمي`);
                }
            }
            if (added.length > 0) {
                setItems((prev) => [...prev, ...added]);
                setResult(null);
                toast.success(`تمت إضافة ${added.length} ملف بنجاح`);
            }
        } finally {
            setLoadingFiles(false);
        }
    };

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        setItems((prev) => {
            const oldIdx = prev.findIndex((i) => i.id === active.id);
            const newIdx = prev.findIndex((i) => i.id === over.id);
            return arrayMove(prev, oldIdx, newIdx);
        });
        setResult(null);
    };

    const handleMove = (from: number, to: number) => {
        if (to < 0 || to >= items.length) return;
        setItems((prev) => arrayMove(prev, from, to));
        setResult(null);
    };

    const handleRemove = (id: string) => {
        setItems((prev) => prev.filter((i) => i.id !== id));
        setResult(null);
    };

    const totalPages = useMemo(() => items.reduce((sum, i) => sum + i.pageCount, 0), [items]);
    const totalSize = useMemo(() => items.reduce((sum, i) => sum + i.size, 0), [items]);

    const handleMerge = async () => {
        if (items.length < 2) {
            toast.error('يرجى إضافة ملفين PDF على الأقل للدمج');
            return;
        }
        setMerging(true);
        try {
            const merged = await mergePdfs(items.map((i) => i.bytes));
            const filename = 'merged-ri88.pdf';
            setResult({ bytes: merged, filename, pages: totalPages });
            downloadUint8Array(merged, filename);
            toast.success('تم دمج ملفات PDF محلياً بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل دمج الملفات');
        } finally {
            setMerging(false);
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
                            <div className="text-base font-black text-text-primary">تم دمج الملفات بنجاح!</div>
                            <div className="text-xs text-text-muted">
                                {result.pages} صفحة • {formatBytes(result.bytes.byteLength)}
                            </div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-4 h-4" />
                            <span>تحميل الملف المدمج مجدداً</span>
                        </ToolButton>
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    multiple
                    label={items.length > 0 ? 'إضافة المزيد من ملفات PDF' : 'اختر أو اسحب ملفات PDF للدمج'}
                    sublabel="يمكنك اختيار أكثر من ملف وإعادة ترتيبها بالسحب أو الأسهم"
                    onFiles={handleAddFiles}
                />

                {loadingFiles && (
                    <div className="flex items-center gap-2 text-xs font-bold text-brand-primary">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري فحص الصفحات...</span>
                    </div>
                )}

                {items.length > 0 && (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-text-primary">
                                {items.length} ملفات • {totalPages} صفحة إجمالاً • {formatBytes(totalSize)}
                            </span>
                            <button
                                type="button"
                                onClick={() => {
                                    setItems([]);
                                    setResult(null);
                                }}
                                className="text-red-600 font-bold hover:underline cursor-pointer"
                            >
                                مسح القائمة
                            </button>
                        </div>

                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                            <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
                                <div className="space-y-2">
                                    {items.map((item, idx) => (
                                        <SortableMergeRow
                                            key={item.id}
                                            item={item}
                                            index={idx}
                                            total={items.length}
                                            onMove={handleMove}
                                            onRemove={handleRemove}
                                        />
                                    ))}
                                </div>
                            </SortableContext>
                        </DndContext>

                        <ToolButton
                            type="button"
                            onClick={handleMerge}
                            disabled={merging || items.length < 2}
                            className="w-full"
                        >
                            {merging ? <Loader2 className="w-4 h-4 animate-spin" /> : <FilePlus2 className="w-4 h-4" />}
                            <span>{merging ? 'جاري الدمج...' : `دمج ${items.length} ملفات PDF`}</span>
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 2. PDF Splitter (pdf-split)
// ------------------------------------------------------------------
export function PDFSplitter() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);
    const [thumbnails, setThumbnails] = useState<PdfThumbnail[]>([]);
    const [loadingThumbs, setLoadingThumbs] = useState(false);

    const [mode, setMode] = useState<'range' | 'all'>('range');
    const [rangeStr, setRangeStr] = useState('1');
    const [processing, setProcessing] = useState(false);

    const [rangeResult, setRangeResult] = useState<{ bytes: Uint8Array; filename: string; count: number } | null>(
        null
    );
    const [allResults, setAllResults] = useState<Array<{ pageNumber: number; bytes: Uint8Array }>>([]);
    const uploadSeqRef = useRef(0);

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            const info = await getPdfInfo(bytes);
            if (seq !== uploadSeqRef.current) return;
            setFileName(file.name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
            setRangeStr(info.pageCount > 1 ? `1-${Math.min(3, info.pageCount)}` : '1');
            setRangeResult(null);
            setAllResults([]);
            setThumbnails([]);

            if (info.pageCount <= 30) {
                setLoadingThumbs(true);
                renderPdfThumbnails(bytes, { maxWidth: 160 })
                    .then((thumbs) => {
                        if (seq === uploadSeqRef.current) setThumbnails(thumbs);
                    })
                    .catch(() => {})
                    .finally(() => {
                        if (seq === uploadSeqRef.current) setLoadingThumbs(false);
                    });
            } else {
                setLoadingThumbs(false);
            }
        } catch {
            if (seq === uploadSeqRef.current) {
                toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            }
        }
    };

    const parsedIndices = useMemo(
        () => (pageCount > 0 ? parsePageRange(rangeStr, pageCount, { emptyMeansAll: false }) : []),
        [rangeStr, pageCount]
    );

    const toggleThumbPage = (pageIndex: number) => {
        const set = new Set(parsedIndices);
        if (set.has(pageIndex)) set.delete(pageIndex);
        else set.add(pageIndex);
        const sorted = Array.from(set).sort((a, b) => a - b);
        setRangeStr(sorted.map((i) => i + 1).join(', '));
    };

    const handleSplit = async () => {
        if (!fileBytes) return;
        setProcessing(true);
        try {
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            if (mode === 'range') {
                if (parsedIndices.length === 0) {
                    toast.error('يرجى تحديد نطاق صفحات صالح');
                    return;
                }
                const out = await splitPdfByRanges(fileBytes, parsedIndices);
                const outName = `${base}_split.pdf`;
                setRangeResult({ bytes: out, filename: outName, count: parsedIndices.length });
                setAllResults([]);
                downloadUint8Array(out, outName);
                toast.success(`تم استخراج ${parsedIndices.length} صفحة بنجاح`);
            } else {
                const pages = await splitPdfAllPages(fileBytes);
                setAllResults(pages);
                setRangeResult(null);
                toast.success(`تم تقسيم المستند إلى ${pages.length} ملف مستقل`);
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل تقسيم الملف');
        } finally {
            setProcessing(false);
        }
    };

    const downloadAllSequentially = async () => {
        const base = fileName.replace(/\.pdf$/i, '') || 'document';
        for (const page of allResults) {
            downloadUint8Array(page.bytes, `${base}_page_${page.pageNumber}.pdf`);
            await new Promise((r) => setTimeout(r, 180));
        }
        toast.success('تم بدء تحميل جميع الصفحات');
    };

    const resultsView = rangeResult ? (
        <div className="space-y-4 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
                <div className="text-base font-black text-text-primary">تم استخراج الصفحات بنجاح!</div>
                <div className="text-xs text-text-muted mt-1">
                    {rangeResult.count} صفحة • {formatBytes(rangeResult.bytes.byteLength)}
                </div>
            </div>
            <ToolButton
                type="button"
                onClick={() => downloadUint8Array(rangeResult.bytes, rangeResult.filename)}
                className="w-full"
            >
                <Download className="w-4 h-4" />
                <span>تحميل الملف المستخرج</span>
            </ToolButton>
        </div>
    ) : allResults.length > 0 ? (
        <div className="space-y-3">
            <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-primary">
                    تم تقسيم {allResults.length} صفحة مستقلة
                </span>
                <ToolButton type="button" size="sm" onClick={downloadAllSequentially}>
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل الكل</span>
                </ToolButton>
            </div>
            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {allResults.map((p) => (
                    <div
                        key={p.pageNumber}
                        className="p-2.5 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between text-xs"
                    >
                        <span className="font-bold text-text-primary">
                            صفحة {p.pageNumber} ({formatBytes(p.bytes.byteLength)})
                        </span>
                        <ToolButton
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() =>
                                downloadUint8Array(
                                    p.bytes,
                                    `${fileName.replace(/\.pdf$/i, '') || 'doc'}_page_${p.pageNumber}.pdf`
                                )
                            }
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span>تحميل</span>
                        </ToolButton>
                    </div>
                ))}
            </div>
        </div>
    ) : null;

    return (
        <ToolShell results={resultsView}>
            <div className="space-y-5">
                <LocalPrivacyBadge />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF للتقسيم"
                    sublabel="استخرج نطاق صفحات محدد أو افصل كل صفحة في ملف مستقل"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        uploadSeqRef.current++;
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setThumbnails([]);
                        setLoadingThumbs(false);
                        setRangeResult(null);
                        setAllResults([]);
                    }}
                />

                {fileBytes && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                            <button
                                type="button"
                                onClick={() => setMode('range')}
                                className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-all ${
                                    mode === 'range'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                استخراج نطاق صفحات
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('all')}
                                className={`py-2.5 px-3 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-all ${
                                    mode === 'all'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                تقسيم كل صفحة في ملف مستقل
                            </button>
                        </div>

                        {mode === 'range' && (
                            <div className="space-y-3">
                                <ToolInputRow label={`نطاق الصفحات المطلوبة (من 1 إلى ${pageCount})`}>
                                    <ToolInput
                                        value={rangeStr}
                                        onChange={(e) => setRangeStr(e.target.value)}
                                        placeholder="مثال: 1-3, 5, 7-9"
                                        dir="ltr"
                                        className="font-mono"
                                    />
                                </ToolInputRow>

                                <div className="text-xs font-bold text-text-muted">
                                    {parsedIndices.length > 0
                                        ? `سيتم استخراج ${parsedIndices.length} صفحة: ${parsedIndices
                                              .slice(0, 12)
                                              .map((i) => i + 1)
                                              .join('، ')}${parsedIndices.length > 12 ? '...' : ''}`
                                        : 'لم يتم تحديد أي صفحة صالحة بعد'}
                                </div>

                                {loadingThumbs && (
                                    <div className="flex items-center gap-2 text-xs text-text-muted">
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-primary" />
                                        <span>جاري عرض معاينة الصفحات...</span>
                                    </div>
                                )}

                                {thumbnails.length > 0 && (
                                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 max-h-64 overflow-y-auto p-1">
                                        {thumbnails.map((t) => {
                                            const selected = parsedIndices.includes(t.pageIndex);
                                            return (
                                                <button
                                                    key={t.pageIndex}
                                                    type="button"
                                                    onClick={() => toggleThumbPage(t.pageIndex)}
                                                    className={`p-1.5 rounded-xl border text-center transition-all cursor-pointer ${
                                                        selected
                                                            ? 'border-brand-primary bg-brand-primary/10 ring-2 ring-brand-primary/30'
                                                            : 'border-border-subtle bg-surface-base hover:border-brand-primary/40'
                                                    }`}
                                                >
                                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                                    <img
                                                        src={t.dataUrl}
                                                        alt={`صفحة ${t.pageNumber}`}
                                                        className="w-full h-24 object-contain rounded bg-white"
                                                    />
                                                    <div className="text-[11px] font-bold text-text-primary mt-1">
                                                        صفحة {t.pageNumber}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        )}

                        <ToolButton
                            type="button"
                            onClick={handleSplit}
                            disabled={processing || (mode === 'range' && parsedIndices.length === 0)}
                            className="w-full"
                        >
                            {processing ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <Scissors className="w-4 h-4" />
                            )}
                            <span>
                                {processing
                                    ? 'جاري التقسيم...'
                                    : mode === 'range'
                                      ? 'استخراج الصفحات المحددة'
                                      : `تقسيم جميع الصفحات (${pageCount})`}
                            </span>
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}
