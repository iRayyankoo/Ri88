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
    rectSortingStrategy,
    sortableKeyboardCoordinates,
    useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolInput } from '../ToolUi';
import {
    getPdfInfo,
    parsePageRange,
    reorderAndDeletePdfPages,
    rotatePdfPages,
} from '@/lib/tools/pdf';
import { renderPdfThumbnails, type PdfThumbnail } from '@/lib/tools/pdfClient';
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
    ArrowLeft,
    ArrowRight,
    ArrowUpDown,
    CheckCircle2,
    Download,
    GripVertical,
    Loader2,
    RotateCcw,
    RotateCw,
    Trash2,
    Undo2,
} from 'lucide-react';
import { toast } from 'sonner';

interface PageCardState {
    id: string;
    originalIndex: number;
    pageNumber: number;
    dataUrl: string;
    rotationDelta: number;
    markedForRemoval: boolean;
}

function SortablePageCard({
    card,
    position,
    total,
    mode,
    canDelete,
    onRotate,
    onMove,
    onToggleDelete,
}: {
    card: PageCardState;
    position: number;
    total: number;
    mode: 'rotate' | 'reorder' | 'remove';
    canDelete: boolean;
    onRotate: (id: string, delta: number) => void;
    onMove: (from: number, to: number) => void;
    onToggleDelete: (id: string) => void;
}) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
        id: card.id,
        disabled: mode !== 'reorder',
    });

    const style: React.CSSProperties = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.65 : 1,
    };

    const isRemoved = card.markedForRemoval;

    return (
        <div
            ref={setNodeRef}
            style={style}
            onClick={mode === 'remove' ? () => onToggleDelete(card.id) : undefined}
            className={`p-2.5 rounded-xl border transition-all flex flex-col gap-2 ${
                isRemoved
                    ? 'border-red-500/50 bg-red-500/10'
                    : 'border-border-subtle bg-surface-base hover:border-brand-primary/40'
            } ${mode === 'remove' ? 'cursor-pointer' : ''}`}
        >
            <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="px-2 py-0.5 rounded bg-surface-raised border border-border-subtle text-text-primary">
                    {mode === 'reorder' ? `#${position + 1} (أصل ${card.pageNumber})` : `صفحة ${card.pageNumber}`}
                </span>
                {card.rotationDelta !== 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-brand-primary/15 text-brand-primary font-mono">
                        {card.rotationDelta}°
                    </span>
                )}
                {mode === 'reorder' && (
                    <button
                        type="button"
                        {...attributes}
                        {...listeners}
                        title="اسحب للترتيب"
                        className="p-1 text-text-muted hover:text-text-primary cursor-grab active:cursor-grabbing"
                    >
                        <GripVertical className="w-4 h-4" />
                    </button>
                )}
            </div>

            <div className="h-32 rounded-lg bg-white border border-border-subtle overflow-hidden flex items-center justify-center relative">
                {card.dataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={card.dataUrl}
                        alt={`صفحة ${card.pageNumber}`}
                        style={{ transform: `rotate(${card.rotationDelta}deg)` }}
                        className={`max-h-full max-w-full object-contain transition-transform duration-200 ${
                            isRemoved ? 'opacity-35 grayscale' : ''
                        }`}
                    />
                ) : (
                    <span className="text-xs text-slate-400">صفحة {card.pageNumber}</span>
                )}
                {isRemoved && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <span className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold shadow">
                            سيتم الحذف
                        </span>
                    </div>
                )}
            </div>

            {mode === 'rotate' && (
                <div className="grid grid-cols-2 gap-1.5">
                    <button
                        type="button"
                        onClick={() => onRotate(card.id, -90)}
                        title="تدوير يسار 90°"
                        className="py-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/50 flex items-center justify-center cursor-pointer"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onRotate(card.id, 90)}
                        title="تدوير يمين 90°"
                        className="py-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/50 flex items-center justify-center cursor-pointer"
                    >
                        <RotateCw className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {mode === 'reorder' && (
                <div className="grid grid-cols-4 gap-1">
                    <button
                        type="button"
                        onClick={() => onMove(position, position - 1)}
                        disabled={position === 0}
                        title="تقديم الصفحة"
                        className="py-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary disabled:opacity-30 flex items-center justify-center cursor-pointer"
                    >
                        <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onMove(position, position + 1)}
                        disabled={position === total - 1}
                        title="تأخير الصفحة"
                        className="py-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary disabled:opacity-30 flex items-center justify-center cursor-pointer"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onRotate(card.id, 90)}
                        title="تدوير 90°"
                        className="py-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary flex items-center justify-center cursor-pointer"
                    >
                        <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => onToggleDelete(card.id)}
                        disabled={!isRemoved && !canDelete}
                        title={isRemoved ? 'استعادة الصفحة' : 'حذف الصفحة'}
                        className={`py-1.5 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-30 ${
                            isRemoved
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
                                : 'bg-red-500/10 border-red-500/25 text-red-600'
                        }`}
                    >
                        {isRemoved ? <Undo2 className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                </div>
            )}
        </div>
    );
}

const MODE_TOOL_ID: Record<'rotate' | 'reorder' | 'remove', string> = {
    rotate: 'pdf-rotate',
    reorder: 'pdf-ord',
    remove: 'pdf-rem',
};

const MODE_SUGGESTED_TARGETS: Record<'rotate' | 'reorder' | 'remove', string[]> = {
    rotate: ['pdf-ord', 'pdf-crop', 'pdf-compress', 'pdf-sign', 'pdf-protect'],
    reorder: ['pdf-page-num', 'pdf-compress', 'pdf-sign', 'pdf-protect', 'pdf-split'],
    remove: ['pdf-ord', 'pdf-page-num', 'pdf-compress', 'pdf-sign', 'pdf-protect'],
};

export function PDFVisualOrganizer({ mode }: { mode: 'rotate' | 'reorder' | 'remove' }) {
    const currentToolId = MODE_TOOL_ID[mode];
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [cards, setCards] = useState<PageCardState[]>([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [removeRangeInput, setRemoveRangeInput] = useState('');
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; pageCount: number } | null>(null);
    const loadSeqRef = useRef(0);

    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        const seq = ++loadSeqRef.current;
        setLoading(true);
        setResult(null);
        setRemoveRangeInput('');
        try {
            const info = await getPdfInfo(bytes);
            if (seq !== loadSeqRef.current) return;
            setFileName(name);
            setFileBytes(bytes);

            let thumbs: PdfThumbnail[] = [];
            try {
                thumbs = await renderPdfThumbnails(bytes, { maxWidth: 180 });
            } catch {
                // Fallback placeholders if worker is unavailable
                thumbs = info.pages.map((p) => ({
                    pageNumber: p.pageIndex + 1,
                    pageIndex: p.pageIndex,
                    dataUrl: '',
                    width: p.width,
                    height: p.height,
                    intrinsicRotation: p.rotation,
                }));
            }

            if (seq !== loadSeqRef.current) return;
            setCards(
                thumbs.map((t) => ({
                    id: `page-${t.pageIndex}`,
                    originalIndex: t.pageIndex,
                    pageNumber: t.pageNumber,
                    dataUrl: t.dataUrl,
                    rotationDelta: 0,
                    markedForRemoval: false,
                }))
            );
        } catch {
            if (seq === loadSeqRef.current) {
                toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            }
            throw new Error('INVALID_PDF');
        } finally {
            if (seq === loadSeqRef.current) {
                setLoading(false);
            }
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming(currentToolId, (incoming) =>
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

    const keptCards = useMemo(() => cards.filter((c) => !c.markedForRemoval), [cards]);
    const removedCount = cards.length - keptCards.length;

    const handleRotate = (id: string, delta: number) => {
        setCards((prev) =>
            prev.map((c) =>
                c.id === id ? { ...c, rotationDelta: (((c.rotationDelta + delta) % 360) + 360) % 360 } : c
            )
        );
        setResult(null);
    };

    const handleRotateAll = (delta: number) => {
        setCards((prev) =>
            prev.map((c) => ({
                ...c,
                rotationDelta: (((c.rotationDelta + delta) % 360) + 360) % 360,
            }))
        );
        setResult(null);
    };

    const handleReset = () => {
        setCards((prev) =>
            [...prev]
                .sort((a, b) => a.originalIndex - b.originalIndex)
                .map((c) => ({ ...c, rotationDelta: 0, markedForRemoval: false }))
        );
        setRemoveRangeInput('');
        setResult(null);
    };

    const handleReverseOrder = () => {
        setCards((prev) => [...prev].reverse());
        setResult(null);
    };

    const handleMove = (from: number, to: number) => {
        if (to < 0 || to >= cards.length) return;
        setCards((prev) => arrayMove(prev, from, to));
        setResult(null);
    };

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event;
        if (!over || active.id === over.id) return;
        setCards((prev) => {
            const oldIdx = prev.findIndex((c) => c.id === active.id);
            const newIdx = prev.findIndex((c) => c.id === over.id);
            return arrayMove(prev, oldIdx, newIdx);
        });
        setResult(null);
    };

    const syncRangeFromCards = (updated: PageCardState[]) => {
        const removedNums = updated
            .filter((c) => c.markedForRemoval)
            .map((c) => c.pageNumber)
            .sort((a, b) => a - b);
        setRemoveRangeInput(removedNums.join(', '));
    };

    const handleToggleDelete = (id: string) => {
        setCards((prev) => {
            const target = prev.find((c) => c.id === id);
            if (!target) return prev;
            const currentlyKept = prev.filter((c) => !c.markedForRemoval).length;
            if (!target.markedForRemoval && currentlyKept <= 1) {
                toast.error('يجب الإبقاء على صفحة واحدة على الأقل في المستند');
                return prev;
            }
            const next = prev.map((c) => (c.id === id ? { ...c, markedForRemoval: !c.markedForRemoval } : c));
            if (mode === 'remove') syncRangeFromCards(next);
            return next;
        });
        setResult(null);
    };

    const handleRemoveRangeChange = (val: string) => {
        setRemoveRangeInput(val);
        const removeIdxSet = new Set(parsePageRange(val, cards.length, { emptyMeansAll: false }));
        setCards((prev) =>
            prev.map((c) => ({ ...c, markedForRemoval: removeIdxSet.has(c.originalIndex) }))
        );
        setResult(null);
    };

    const handleApply = async () => {
        if (!fileBytes || cards.length === 0) return;
        if (keptCards.length === 0) {
            toast.error('لا يمكن حذف جميع صفحات المستند؛ يجب الإبقاء على صفحة واحدة على الأقل');
            return;
        }
        if (mode === 'remove' && removedCount === 0) {
            toast.error('يرجى تحديد صفحة واحدة على الأقل للحذف');
            return;
        }

        setSaving(true);
        try {
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            let outBytes: Uint8Array;
            let outName: string;

            if (mode === 'rotate') {
                const rotMap: Record<number, number> = {};
                for (const c of cards) {
                    if (c.rotationDelta !== 0) rotMap[c.originalIndex] = c.rotationDelta;
                }
                outBytes = await rotatePdfPages(fileBytes, rotMap);
                outName = `rotated_${base}.pdf`;
            } else if (mode === 'reorder') {
                const orderedIndices = keptCards.map((c) => c.originalIndex);
                outBytes = await reorderAndDeletePdfPages(fileBytes, orderedIndices);
                const rotMap: Record<number, number> = {};
                keptCards.forEach((c, newIdx) => {
                    if (c.rotationDelta !== 0) rotMap[newIdx] = c.rotationDelta;
                });
                if (Object.keys(rotMap).length > 0) {
                    outBytes = await rotatePdfPages(outBytes, rotMap);
                }
                outName = `reordered_${base}.pdf`;
            } else {
                const keepIndices = keptCards.map((c) => c.originalIndex);
                outBytes = await reorderAndDeletePdfPages(fileBytes, keepIndices);
                outName = `trimmed_${base}.pdf`;
            }

            setResult({ bytes: outBytes, filename: outName, pageCount: keptCards.length });
            downloadUint8Array(outBytes, outName);
            toast.success('تم حفظ وتحميل ملف PDF بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر معالجة ملف PDF');
        } finally {
            setSaving(false);
        }
    };

    const labelMap = {
        rotate: 'اختر أو اسحب ملف PDF لتدوير الصفحات',
        reorder: 'اختر أو اسحب ملف PDF لإعادة ترتيب الصفحات',
        remove: 'اختر أو اسحب ملف PDF لحذف صفحات محددة',
    };

    const actionTextMap = {
        rotate: 'حفظ التدوير وتحميل PDF',
        reorder: 'حفظ الترتيب الجديد وتحميل PDF',
        remove: `حذف ${removedCount} صفحة وتحميل PDF`,
    };

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4 text-center">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="text-base font-black text-text-primary">تم تنفيذ العملية بنجاح!</div>
                            <div className="text-xs text-text-muted mt-1">
                                {result.pageCount} صفحة • {formatBytes(result.bytes.byteLength)}
                            </div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-4 h-4" />
                            <span>تحميل الملف مجدداً</span>
                        </ToolButton>
                        <PdfPipelineActionBar
                            bytes={result.bytes}
                            filename={result.filename}
                            pageCount={result.pageCount}
                            currentToolId={currentToolId}
                            suggestedTargets={MODE_SUGGESTED_TARGETS[mode]}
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
                    label={labelMap[mode]}
                    sublabel="معاينة فورية لجميع الصفحات داخل متصفحك"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: cards.length } : null
                    }
                    onClear={() => {
                        loadSeqRef.current++;
                        setFileBytes(null);
                        setFileName('');
                        setCards([]);
                        setLoading(false);
                        setRemoveRangeInput('');
                        setResult(null);
                    }}
                />

                {loading && (
                    <div className="flex items-center gap-2 text-xs font-bold text-brand-primary">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري توليد معاينة الصفحات...</span>
                    </div>
                )}

                {cards.length > 0 && (
                    <div className="space-y-4">
                        {/* Mode-specific controls */}
                        {mode === 'rotate' && (
                            <div className="flex flex-wrap gap-2">
                                <ToolButton type="button" size="sm" variant="secondary" onClick={() => handleRotateAll(90)}>
                                    <RotateCw className="w-3.5 h-3.5" />
                                    <span>تدوير الكل 90° يمين</span>
                                </ToolButton>
                                <ToolButton type="button" size="sm" variant="secondary" onClick={() => handleRotateAll(-90)}>
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span>تدوير الكل 90° يسار</span>
                                </ToolButton>
                                <ToolButton type="button" size="sm" variant="secondary" onClick={() => handleRotateAll(180)}>
                                    <span>قلب 180°</span>
                                </ToolButton>
                                <ToolButton type="button" size="sm" variant="ghost" onClick={handleReset}>
                                    إعادة التعيين
                                </ToolButton>
                            </div>
                        )}

                        {mode === 'reorder' && (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="text-xs font-bold text-text-muted">
                                    اسحب الصفحات أو استخدم الأسهم لإعادة الترتيب ({keptCards.length} صفحة محتفظ بها)
                                </div>
                                <div className="flex gap-2">
                                    <ToolButton type="button" size="sm" variant="secondary" onClick={handleReverseOrder}>
                                        <ArrowUpDown className="w-3.5 h-3.5" />
                                        <span>عكس الترتيب</span>
                                    </ToolButton>
                                    <ToolButton type="button" size="sm" variant="ghost" onClick={handleReset}>
                                        إعادة التعيين
                                    </ToolButton>
                                </div>
                            </div>
                        )}

                        {mode === 'remove' && (
                            <div className="space-y-2.5">
                                <ToolInputRow label="أرقام أو نطاق الصفحات المراد حذفها (أو انقر على الصفحات بالأسفل)">
                                    <ToolInput
                                        value={removeRangeInput}
                                        onChange={(e) => handleRemoveRangeChange(e.target.value)}
                                        placeholder="مثال: 1, 3, 5-7"
                                        dir="ltr"
                                        className="font-mono"
                                    />
                                </ToolInputRow>
                                <div className="flex items-center justify-between text-xs font-bold">
                                    <span className={keptCards.length === 0 ? 'text-red-600' : 'text-text-muted'}>
                                        سيتم حذف {removedCount} من أصل {cards.length} صفحة (يتبقى {keptCards.length} صفحة)
                                    </span>
                                    {removedCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={handleReset}
                                            className="text-brand-primary hover:underline cursor-pointer"
                                        >
                                            إلغاء التحديد
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Thumbnail Grid */}
                        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                            <SortableContext items={cards.map((c) => c.id)} strategy={rectSortingStrategy}>
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[460px] overflow-y-auto p-1">
                                    {cards.map((card, idx) => (
                                        <SortablePageCard
                                            key={card.id}
                                            card={card}
                                            position={idx}
                                            total={cards.length}
                                            mode={mode}
                                            canDelete={keptCards.length > 1}
                                            onRotate={handleRotate}
                                            onMove={handleMove}
                                            onToggleDelete={handleToggleDelete}
                                        />
                                    ))}
                                </div>
                            </SortableContext>
                        </DndContext>

                        <ToolButton
                            type="button"
                            onClick={handleApply}
                            disabled={saving || keptCards.length === 0 || (mode === 'remove' && removedCount === 0)}
                            className="w-full"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                            <span>{saving ? 'جاري المعالجة...' : actionTextMap[mode]}</span>
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}
