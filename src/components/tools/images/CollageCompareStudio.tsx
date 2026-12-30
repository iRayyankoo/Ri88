"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ArrowLeft,
    ArrowLeftRight,
    ArrowRight,
    Columns2,
    Download,
    Grid,
    Loader2,
    Rows2,
    ShieldCheck,
    SlidersHorizontal,
    Trash2,
    Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { ImageDropzone } from './ImageDropzone';
import { ToolButton, ToolCheckbox, ToolInput } from '../ToolUi';
import { formatFileSize, type ImageOutputFormat } from '@/lib/tools/media';
import {
    COLLAGE_ASPECT_PRESETS,
    COLLAGE_LAYOUT_PRESETS,
    getExpectedCollageSlotCount,
    renderCollageToCanvas,
    renderCompareToCanvas,
    swapItems,
    type CollageAspectId,
    type CollageLayoutId,
    type CollageStudioMode,
    type CompareOrientation,
} from '@/lib/tools/imageCollage';

interface LoadedSlotImage {
    id: string;
    name: string;
    objectUrl: string;
    element: HTMLImageElement;
    width: number;
    height: number;
}

const COLLAGE_BG_SWATCHES = ['#0F172A', '#FFFFFF', '#F8FAFC', '#1E293B', '#0D9488', '#FEF3C7'];

function decodeSlotImage(file: File, id: string): Promise<LoadedSlotImage> {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.decoding = 'async';
        img.onload = () =>
            resolve({
                id,
                name: file.name || 'image.png',
                objectUrl,
                element: img,
                width: img.naturalWidth || img.width || 1,
                height: img.naturalHeight || img.height || 1,
            });
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error(`تعذر قراءة الصورة: ${file.name}`));
        };
        img.src = objectUrl;
    });
}

function canvasToBlobAsync(
    canvas: HTMLCanvasElement,
    format: ImageOutputFormat,
    quality?: number
): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob) {
                    reject(new Error('تعذر توليد الصورة النهائية'));
                    return;
                }
                resolve(blob);
            },
            format,
            format === 'image/png' ? undefined : quality
        );
    });
}

function clamp(val: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, val));
}

export function CollageCompareStudio() {
    const [mode, setMode] = useState<CollageStudioMode>('collage');

    // Mode 1: Grid Collage state
    const [slots, setSlots] = useState<LoadedSlotImage[]>([]);
    const [layoutId, setLayoutId] = useState<CollageLayoutId>('2x2');
    const [aspectId, setAspectId] = useState<CollageAspectId>('1:1');
    const [gap, setGap] = useState(14);
    const [padding, setPadding] = useState(18);
    const [borderRadius, setBorderRadius] = useState(16);
    const [backgroundColor, setBackgroundColor] = useState('#0F172A');
    const [collageScale, setCollageScale] = useState<1 | 2>(2);
    const [collageFormat, setCollageFormat] = useState<'image/png' | 'image/webp'>('image/png');
    const [exportingCollage, setExportingCollage] = useState(false);

    // Mode 2: Before/After Compare state
    const [beforeImg, setBeforeImg] = useState<LoadedSlotImage | null>(null);
    const [afterImg, setAfterImg] = useState<LoadedSlotImage | null>(null);
    const [splitPct, setSplitPct] = useState(50);
    const [orientation, setOrientation] = useState<CompareOrientation>('vertical');
    const [showLabels, setShowLabels] = useState(true);
    const [beforeLabel, setBeforeLabel] = useState('قبل');
    const [afterLabel, setAfterLabel] = useState('بعد');
    const [dividerColor, setDividerColor] = useState('#FFFFFF');
    const [dividerWidth, setDividerWidth] = useState(4);
    const [compareScale, setCompareScale] = useState<1 | 2>(2);
    const [compareFormat, setCompareFormat] = useState<'image/png' | 'image/webp'>('image/png');
    const [exportingCompare, setExportingCompare] = useState(false);

    const collageCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const compareStageRef = useRef<HTMLDivElement | null>(null);
    const beforeInputRef = useRef<HTMLInputElement | null>(null);
    const afterInputRef = useRef<HTMLInputElement | null>(null);
    const draggingSplitRef = useRef(false);
    const urlsRef = useRef<Set<string>>(new Set());
    const idSeqRef = useRef(0);
    const slotsRef = useRef<LoadedSlotImage[]>([]);
    const beforeImgRef = useRef<LoadedSlotImage | null>(null);
    const afterImgRef = useRef<LoadedSlotImage | null>(null);

    const releaseUrl = useCallback((url: string) => {
        URL.revokeObjectURL(url);
        urlsRef.current.delete(url);
    }, []);

    useEffect(() => {
        const tracked = urlsRef.current;
        return () => {
            Array.from(tracked).forEach((url) => URL.revokeObjectURL(url));
            tracked.clear();
        };
    }, []);

    const activeAspect = useMemo(
        () => COLLAGE_ASPECT_PRESETS.find((p) => p.id === aspectId) ?? COLLAGE_ASPECT_PRESETS[0],
        [aspectId]
    );

    // Live collage canvas preview (1x logical)
    useEffect(() => {
        if (mode !== 'collage' || !collageCanvasRef.current) return;
        renderCollageToCanvas(
            collageCanvasRef.current,
            slots.map((s) => ({ source: s.element, width: s.width, height: s.height })),
            {
                layoutId,
                width: activeAspect.width,
                height: activeAspect.height,
                gap,
                padding,
                borderRadius,
                backgroundColor,
                scale: 1,
                count: Math.max(2, Math.min(6, slots.length || 4)),
            }
        );
    }, [mode, slots, layoutId, activeAspect, gap, padding, borderRadius, backgroundColor]);

    const handleAddCollageFiles = useCallback(
        async (files: File[]) => {
            const loaded: LoadedSlotImage[] = [];
            for (let i = 0; i < files.length; i++) {
                idSeqRef.current += 1;
                try {
                    const decoded = await decodeSlotImage(files[i], `col-${idSeqRef.current}`);
                    urlsRef.current.add(decoded.objectUrl);
                    loaded.push(decoded);
                } catch {
                    toast.error(`تعذر قراءة الصورة: ${files[i].name}`);
                }
            }
            if (loaded.length === 0) return;

            const prev = slotsRef.current;
            const remainingCapacity = Math.max(0, 6 - prev.length);
            const accepted = loaded.slice(0, remainingCapacity);
            const overflow = loaded.slice(remainingCapacity);

            for (let i = 0; i < overflow.length; i++) {
                releaseUrl(overflow[i].objectUrl);
            }

            if (accepted.length === 0) {
                toast.info('تم الوصول للحد الأقصى (6 صور للكولاج)');
                return;
            }

            const next = [...prev, ...accepted];
            slotsRef.current = next;
            setSlots(next);

            if (prev.length === 0) {
                if (next.length === 2) setLayoutId('2x1');
                else if (next.length === 3) setLayoutId('1+2');
                else if (next.length === 4) setLayoutId('2x2');
                else if (next.length === 5) setLayoutId('2+3');
                else if (next.length >= 6) setLayoutId('3x2');
            }

            if (overflow.length > 0) {
                toast.success(
                    `تمت إضافة ${accepted.length} صورة للكولاج (الحد الأقصى 6 صور — تم تجاهل ${overflow.length})`
                );
            } else {
                toast.success(`تمت إضافة ${accepted.length} صورة للكولاج`);
            }
        },
        [releaseUrl]
    );

    const handleRemoveSlot = (id: string) => {
        const prev = slotsRef.current;
        const target = prev.find((s) => s.id === id);
        const next = prev.filter((s) => s.id !== id);
        slotsRef.current = next;
        setSlots(next);
        if (target) releaseUrl(target.objectUrl);
    };

    const handleSwapSlot = (idxA: number, idxB: number) => {
        const next = swapItems(slotsRef.current, idxA, idxB);
        slotsRef.current = next;
        setSlots(next);
    };

    const handleExportCollage = async () => {
        if (slots.length < 2 || exportingCollage) {
            if (slots.length < 2) toast.error('أضف صورتين على الأقل لتصدير الكولاج');
            return;
        }
        setExportingCollage(true);
        try {
            const offscreen = document.createElement('canvas');
            renderCollageToCanvas(
                offscreen,
                slots.map((s) => ({ source: s.element, width: s.width, height: s.height })),
                {
                    layoutId,
                    width: activeAspect.width,
                    height: activeAspect.height,
                    gap,
                    padding,
                    borderRadius,
                    backgroundColor,
                    scale: collageScale,
                    count: Math.max(2, Math.min(6, slots.length)),
                }
            );
            const blob = await canvasToBlobAsync(offscreen, collageFormat, 0.92);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            try {
                a.href = url;
                a.download = `ri88-collage-${layoutId}.${collageFormat === 'image/webp' ? 'webp' : 'png'}`;
                document.body.appendChild(a);
                a.click();
            } finally {
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            }
            toast.success(
                `تم تصدير الكولاج (${offscreen.width}×${offscreen.height} • ${formatFileSize(blob.size)})`
            );
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر تصدير الكولاج');
        } finally {
            setExportingCollage(false);
        }
    };

    // Mode 2: Compare image loaders
    const loadCompareSlot = useCallback(
        async (slot: 'before' | 'after', file: File) => {
            idSeqRef.current += 1;
            try {
                const decoded = await decodeSlotImage(file, `cmp-${slot}-${idSeqRef.current}`);
                urlsRef.current.add(decoded.objectUrl);
                if (slot === 'before') {
                    const prev = beforeImgRef.current;
                    beforeImgRef.current = decoded;
                    setBeforeImg(decoded);
                    if (prev) releaseUrl(prev.objectUrl);
                } else {
                    const prev = afterImgRef.current;
                    afterImgRef.current = decoded;
                    setAfterImg(decoded);
                    if (prev) releaseUrl(prev.objectUrl);
                }
                toast.success(slot === 'before' ? 'تم تحميل صورة «قبل»' : 'تم تحميل صورة «بعد»');
            } catch (err) {
                toast.error(err instanceof Error ? err.message : 'تعذر قراءة الصورة');
            }
        },
        [releaseUrl]
    );

    // Single smart clipboard paste listener ONLY in Compare mode (when ImageDropzone is unmounted)
    useEffect(() => {
        if (mode !== 'compare') return;
        const onPaste = (event: ClipboardEvent) => {
            const items = event.clipboardData?.items;
            if (!items) return;
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item.kind === 'file' && item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) {
                        void loadCompareSlot(!beforeImg ? 'before' : 'after', file);
                        return;
                    }
                }
            }
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [mode, beforeImg, loadCompareSlot]);

    const updateSplitFromPointer = (clientX: number, clientY: number) => {
        const stage = compareStageRef.current;
        if (!stage) return;
        const rect = stage.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const ratio =
            orientation === 'vertical'
                ? ((clientX - rect.left) / rect.width) * 100
                : ((clientY - rect.top) / rect.height) * 100;
        setSplitPct(clamp(Math.round(ratio * 10) / 10, 0, 100));
    };

    const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingSplitRef.current = true;
        updateSplitFromPointer(e.clientX, e.clientY);
    };

    const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!draggingSplitRef.current) return;
        updateSplitFromPointer(e.clientX, e.clientY);
    };

    const handleStagePointerUp = () => {
        draggingSplitRef.current = false;
    };

    const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const step = e.shiftKey ? 5 : 1;
        switch (e.key) {
            case 'ArrowRight':
            case 'ArrowUp':
                e.preventDefault();
                setSplitPct((prev) => clamp(prev + step, 0, 100));
                break;
            case 'ArrowLeft':
            case 'ArrowDown':
                e.preventDefault();
                setSplitPct((prev) => clamp(prev - step, 0, 100));
                break;
            case 'PageUp':
                e.preventDefault();
                setSplitPct((prev) => clamp(prev + 10, 0, 100));
                break;
            case 'PageDown':
                e.preventDefault();
                setSplitPct((prev) => clamp(prev - 10, 0, 100));
                break;
            case 'Home':
                e.preventDefault();
                setSplitPct(0);
                break;
            case 'End':
                e.preventDefault();
                setSplitPct(100);
                break;
            default:
                break;
        }
    };

    const handleExportCompare = async () => {
        if (!beforeImg || !afterImg || exportingCompare) {
            if (!beforeImg || !afterImg) toast.error('يرجى رفع صورتَي «قبل» و«بعد» أولاً');
            return;
        }
        setExportingCompare(true);
        try {
            // Cap logical dimensions to <= 2048px before 2x HiDPI export
            const baseW = Math.max(beforeImg.width, afterImg.width);
            const baseH = Math.max(beforeImg.height, afterImg.height);
            const longest = Math.max(baseW, baseH);
            const ratio = longest > 2048 ? 2048 / longest : 1;
            const logicalW = Math.max(320, Math.round(baseW * ratio));
            const logicalH = Math.max(240, Math.round(baseH * ratio));

            const offscreen = document.createElement('canvas');
            renderCompareToCanvas(
                offscreen,
                { source: beforeImg.element, width: beforeImg.width, height: beforeImg.height },
                { source: afterImg.element, width: afterImg.width, height: afterImg.height },
                {
                    width: logicalW,
                    height: logicalH,
                    splitPct,
                    orientation,
                    dividerColor,
                    dividerWidth,
                    showLabels,
                    beforeLabel,
                    afterLabel,
                    scale: compareScale,
                }
            );
            const blob = await canvasToBlobAsync(offscreen, compareFormat, 0.92);
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            try {
                a.href = url;
                a.download = `ri88-before-after.${compareFormat === 'image/webp' ? 'webp' : 'png'}`;
                document.body.appendChild(a);
                a.click();
            } finally {
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            }
            toast.success(
                `تم تصدير صورة المقارنة (${offscreen.width}×${offscreen.height} • ${formatFileSize(blob.size)})`
            );
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر تصدير صورة المقارنة');
        } finally {
            setExportingCompare(false);
        }
    };

    const expectedSlots = getExpectedCollageSlotCount(layoutId, Math.max(2, Math.min(6, slots.length || 4)));

    return (
        <div className="space-y-6" dir="rtl">
            {/* Privacy Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2.5 text-sm font-bold">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>تجميع الكولاج ومقارنة الصور قبل/بعد محلياً 100% — تصدير عالي الدقة حتى 2x</span>
                </div>
            </div>

            {/* Mode Switcher */}
            <div
                role="tablist"
                aria-label="وضع الاستوديو"
                className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl border border-border-subtle bg-surface-raised max-w-xl"
            >
                <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'collage'}
                    data-testid="collage-mode-tab"
                    onClick={() => setMode('collage')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                        mode === 'collage'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    <Grid className="w-4 h-4" />
                    <span>الكولاج الشبكي (2–6 صور)</span>
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'compare'}
                    data-testid="compare-mode-tab"
                    onClick={() => setMode('compare')}
                    className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                        mode === 'compare'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    <SlidersHorizontal className="w-4 h-4" />
                    <span>مقارنة قبل / بعد</span>
                </button>
            </div>

            {mode === 'collage' ? (
                <div className="space-y-6">
                    <ImageDropzone
                        multiple
                        maxFiles={6}
                        maxSizeMB={25}
                        compact={slots.length > 0}
                        onFiles={handleAddCollageFiles}
                        title={
                            slots.length > 0
                                ? `أضف المزيد من الصور (${slots.length}/6)`
                                : 'اسحب وأفلت من 2 إلى 6 صور لإنشاء الكولاج'
                        }
                    />

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                        {/* Collage Live Canvas & Slot Order */}
                        <div className="lg:col-span-7 space-y-4">
                            <div className="flex flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface-base p-4 min-h-[340px]">
                                <canvas
                                    ref={collageCanvasRef}
                                    data-testid="collage-preview-canvas"
                                    className="max-h-[480px] max-w-full w-auto h-auto rounded-xl shadow-md"
                                />
                            </div>

                            {slots.length > 0 && (
                                <div className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-2.5">
                                    <div className="flex items-center justify-between text-xs font-bold text-text-muted">
                                        <span className="text-text-primary">
                                            ترتيب الخانات ({slots.length} / {expectedSlots})
                                        </span>
                                        <span>استخدم الأسهم لتبديل المواقع</span>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                                        {slots.map((slot, idx) => (
                                            <div
                                                key={slot.id}
                                                className="flex items-center gap-2 rounded-xl border border-border-subtle bg-surface-base p-2"
                                            >
                                                <div
                                                    role="img"
                                                    aria-label={slot.name}
                                                    className="w-11 h-11 rounded-lg bg-cover bg-center shrink-0 border border-border-subtle"
                                                    style={{ backgroundImage: `url(${slot.objectUrl})` }}
                                                />
                                                <div className="min-w-0 flex-1 space-y-1">
                                                    <p className="text-[11px] font-bold text-text-primary truncate">
                                                        #{idx + 1} {slot.name}
                                                    </p>
                                                    <div className="flex items-center gap-1">
                                                        <button
                                                            type="button"
                                                            disabled={idx === 0}
                                                            aria-label="تحريك لليمين"
                                                            onClick={() => handleSwapSlot(idx, idx - 1)}
                                                            className="p-1 rounded bg-surface-raised border border-border-subtle disabled:opacity-30 cursor-pointer"
                                                        >
                                                            <ArrowRight className="w-3 h-3" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={idx === slots.length - 1}
                                                            aria-label="تحريك لليسار"
                                                            onClick={() => handleSwapSlot(idx, idx + 1)}
                                                            className="p-1 rounded bg-surface-raised border border-border-subtle disabled:opacity-30 cursor-pointer"
                                                        >
                                                            <ArrowLeft className="w-3 h-3" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            aria-label="حذف الصورة"
                                                            onClick={() => handleRemoveSlot(slot.id)}
                                                            className="p-1 rounded bg-surface-raised border border-border-subtle text-rose-600 dark:text-rose-400 cursor-pointer"
                                                        >
                                                            <Trash2 className="w-3 h-3" />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Collage Controls */}
                        <div className="lg:col-span-5 space-y-4">
                            <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                                <h3 className="text-sm font-bold text-text-primary">تخطيط الشبكة</h3>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                    {COLLAGE_LAYOUT_PRESETS.map((preset) => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => setLayoutId(preset.id)}
                                            className={`px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                                layoutId === preset.id
                                                    ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                                    : 'border-border-subtle bg-surface-base text-text-muted hover:text-text-primary'
                                            }`}
                                        >
                                            {preset.labelAr}
                                        </button>
                                    ))}
                                </div>
                            </section>

                            <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                                <h3 className="text-sm font-bold text-text-primary">نسبة الأبعاد</h3>
                                <div className="grid grid-cols-3 gap-2">
                                    {COLLAGE_ASPECT_PRESETS.map((preset) => (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            onClick={() => setAspectId(preset.id)}
                                            className={`px-2.5 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                                aspectId === preset.id
                                                    ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                                    : 'border-border-subtle bg-surface-base text-text-muted hover:text-text-primary'
                                            }`}
                                        >
                                            {preset.labelAr}
                                        </button>
                                    ))}
                                </div>
                            </section>

                            <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>المسافة البينية (Gap)</span>
                                        <span dir="ltr">{gap} px</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={48}
                                        value={gap}
                                        onChange={(e) => setGap(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>الحاشية الخارجية (Padding)</span>
                                        <span dir="ltr">{padding} px</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={48}
                                        value={padding}
                                        onChange={(e) => setPadding(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>استدارة الزوايا</span>
                                        <span dir="ltr">{borderRadius} px</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={40}
                                        value={borderRadius}
                                        onChange={(e) => setBorderRadius(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <span className="text-xs font-semibold text-text-muted block">
                                        لون خلفية الإطار
                                    </span>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <input
                                            type="color"
                                            value={backgroundColor}
                                            onChange={(e) => setBackgroundColor(e.target.value)}
                                            aria-label="اختيار لون خلفية الكولاج"
                                            className="w-8 h-8 rounded-lg border border-border-subtle cursor-pointer"
                                        />
                                        {COLLAGE_BG_SWATCHES.map((hex) => (
                                            <button
                                                key={hex}
                                                type="button"
                                                aria-label={`خلفية ${hex}`}
                                                onClick={() => setBackgroundColor(hex)}
                                                className={`w-7 h-7 rounded-lg border cursor-pointer ${
                                                    backgroundColor.toUpperCase() === hex
                                                        ? 'ring-2 ring-brand-primary border-white'
                                                        : 'border-border-strong'
                                                }`}
                                                style={{ backgroundColor: hex }}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </section>

                            <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                                <div className="flex items-center gap-2">
                                    <div className="inline-flex flex-1 rounded-xl border border-border-subtle bg-surface-base p-1">
                                        {(['image/png', 'image/webp'] as const).map((fmt) => (
                                            <button
                                                key={fmt}
                                                type="button"
                                                onClick={() => setCollageFormat(fmt)}
                                                className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                    collageFormat === fmt
                                                        ? 'bg-brand-primary text-white'
                                                        : 'text-text-muted'
                                                }`}
                                            >
                                                {fmt === 'image/png' ? 'PNG' : 'WebP'}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="inline-flex rounded-xl border border-border-subtle bg-surface-base p-1">
                                        {([1, 2] as const).map((sc) => (
                                            <button
                                                key={sc}
                                                type="button"
                                                onClick={() => setCollageScale(sc)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                    collageScale === sc
                                                        ? 'bg-brand-primary text-white'
                                                        : 'text-text-muted'
                                                }`}
                                            >
                                                {sc}x
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <ToolButton
                                    type="button"
                                    variant="iridescent"
                                    size="md"
                                    className="w-full"
                                    data-testid="collage-export-btn"
                                    disabled={slots.length < 2 || exportingCollage}
                                    onClick={handleExportCollage}
                                >
                                    {exportingCollage ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Download className="w-4 h-4" />
                                    )}
                                    <span>
                                        تحميل الكولاج ({collageFormat === 'image/webp' ? 'WebP' : 'PNG'})
                                    </span>
                                </ToolButton>
                            </section>
                        </div>
                    </div>
                </div>
            ) : (
                /* Mode 2: Interactive Before / After Comparison */
                <div className="space-y-6">
                    {/* Two Upload Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {(
                            [
                                {
                                    key: 'before' as const,
                                    title: 'صورة قبل (Before)',
                                    item: beforeImg,
                                    refObj: beforeInputRef,
                                },
                                {
                                    key: 'after' as const,
                                    title: 'صورة بعد (After)',
                                    item: afterImg,
                                    refObj: afterInputRef,
                                },
                            ]
                        ).map(({ key, title, item, refObj }) => (
                            <div
                                key={key}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    const file = e.dataTransfer.files?.[0];
                                    if (file && file.type.startsWith('image/')) {
                                        void loadCompareSlot(key, file);
                                    }
                                }}
                                className="flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-border-subtle bg-surface-raised p-4 hover:border-brand-primary/50 transition-all"
                            >
                                <input
                                    ref={refObj}
                                    type="file"
                                    accept="image/*"
                                    data-testid={`compare-${key}-input`}
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) void loadCompareSlot(key, file);
                                        e.target.value = '';
                                    }}
                                />
                                <div className="flex items-center gap-3 min-w-0">
                                    {item ? (
                                        <div
                                            role="img"
                                            aria-label={title}
                                            className="w-12 h-12 rounded-xl bg-cover bg-center shrink-0 border border-border-subtle"
                                            style={{ backgroundImage: `url(${item.objectUrl})` }}
                                        />
                                    ) : (
                                        <div className="w-12 h-12 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                                            <Upload className="w-5 h-5" />
                                        </div>
                                    )}
                                    <div className="min-w-0">
                                        <p className="text-sm font-bold text-text-primary">{title}</p>
                                        <p className="text-xs text-text-muted truncate">
                                            {item
                                                ? `${item.name} (${item.width}×${item.height})`
                                                : 'اسحب صورة أو اضغط للاختيار (أو Ctrl+V)'}
                                        </p>
                                    </div>
                                </div>
                                <ToolButton
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => refObj.current?.click()}
                                >
                                    {item ? 'تغيير' : 'اختيار'}
                                </ToolButton>
                            </div>
                        ))}
                    </div>

                    {beforeImg && afterImg && (
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                            {/* Interactive Split Stage (dir="ltr" so pointer coordinates match visually) */}
                            <div className="lg:col-span-8 space-y-3">
                                <div
                                    ref={compareStageRef}
                                    dir="ltr"
                                    onPointerDown={handleStagePointerDown}
                                    onPointerMove={handleStagePointerMove}
                                    onPointerUp={handleStagePointerUp}
                                    onPointerCancel={handleStagePointerUp}
                                    className={`relative w-full aspect-[16/10] max-h-[540px] rounded-2xl overflow-hidden border border-border-subtle bg-surface-base select-none touch-none shadow-md ${orientation === 'vertical' ? 'cursor-ew-resize' : 'cursor-ns-resize'}`}
                                >
                                    {/* Base layer: After */}
                                    <div
                                        role="img"
                                        aria-label={afterLabel || 'بعد'}
                                        className="absolute inset-0 bg-cover bg-center"
                                        style={{ backgroundImage: `url(${afterImg.objectUrl})` }}
                                    />

                                    {/* Clipped overlay: Before */}
                                    <div
                                        role="img"
                                        aria-label={beforeLabel || 'قبل'}
                                        className="absolute inset-0 bg-cover bg-center"
                                        style={{
                                            backgroundImage: `url(${beforeImg.objectUrl})`,
                                            clipPath:
                                                orientation === 'vertical'
                                                    ? `inset(0 ${100 - splitPct}% 0 0)`
                                                    : `inset(0 0 ${100 - splitPct}% 0)`,
                                        }}
                                    />

                                    {/* Divider line */}
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute"
                                        style={
                                            orientation === 'vertical'
                                                ? {
                                                      top: 0,
                                                      bottom: 0,
                                                      left: `${splitPct}%`,
                                                      width: `${dividerWidth}px`,
                                                      transform: 'translateX(-50%)',
                                                      backgroundColor: dividerColor,
                                                      boxShadow: '0 0 10px rgba(0,0,0,0.45)',
                                                  }
                                                : {
                                                      left: 0,
                                                      right: 0,
                                                      top: `${splitPct}%`,
                                                      height: `${dividerWidth}px`,
                                                      transform: 'translateY(-50%)',
                                                      backgroundColor: dividerColor,
                                                      boxShadow: '0 0 10px rgba(0,0,0,0.45)',
                                                  }
                                        }
                                    />

                                    {/* Accessible draggable handle */}
                                    <div
                                        role="slider"
                                        tabIndex={0}
                                        data-testid="compare-split-slider"
                                        aria-label="موضع خط المقارنة قبل وبعد"
                                        aria-orientation={
                                            orientation === 'vertical' ? 'horizontal' : 'vertical'
                                        }
                                        aria-valuemin={0}
                                        aria-valuemax={100}
                                        aria-valuenow={Math.round(splitPct)}
                                        aria-valuetext={`${Math.round(splitPct)}%`}
                                        onKeyDown={handleSliderKeyDown}
                                        style={
                                            orientation === 'vertical'
                                                ? {
                                                      left: `${splitPct}%`,
                                                      top: '50%',
                                                      transform: 'translate(-50%, -50%)',
                                                  }
                                                : {
                                                      top: `${splitPct}%`,
                                                      left: '50%',
                                                      transform: 'translate(-50%, -50%)',
                                                  }
                                        }
                                        className="absolute z-10 w-11 h-11 rounded-full bg-slate-900/90 text-white border-2 border-white shadow-lg flex items-center justify-center focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-primary"
                                    >
                                        <ArrowLeftRight
                                            className={`w-5 h-5 ${orientation === 'horizontal' ? 'rotate-90' : ''}`}
                                        />
                                    </div>

                                    {/* Optional Arabic Labels */}
                                    {showLabels && splitPct >= 8 && beforeLabel.trim() && (
                                        <span
                                            dir="rtl"
                                            className="pointer-events-none absolute top-3 left-3 px-3 py-1 rounded-full bg-slate-900/80 text-white text-xs font-bold border border-white/25 backdrop-blur-sm"
                                        >
                                            {beforeLabel}
                                        </span>
                                    )}
                                    {showLabels && splitPct <= 92 && afterLabel.trim() && (
                                        <span
                                            dir="rtl"
                                            className={`pointer-events-none absolute px-3 py-1 rounded-full bg-slate-900/80 text-white text-xs font-bold border border-white/25 backdrop-blur-sm ${
                                                orientation === 'vertical'
                                                    ? 'top-3 right-3'
                                                    : 'bottom-3 left-3'
                                            }`}
                                        >
                                            {afterLabel}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Compare Controls */}
                            <div className="lg:col-span-4 space-y-4">
                                <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <h3 className="text-sm font-bold text-text-primary">
                                            إعدادات المقارنة
                                        </h3>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const nextBefore = afterImgRef.current;
                                                const nextAfter = beforeImgRef.current;
                                                beforeImgRef.current = nextBefore;
                                                afterImgRef.current = nextAfter;
                                                setBeforeImg(nextBefore);
                                                setAfterImg(nextAfter);
                                            }}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border-subtle bg-surface-base text-xs font-bold text-brand-primary hover:border-brand-primary cursor-pointer"
                                        >
                                            <ArrowLeftRight className="w-3.5 h-3.5" />
                                            <span>تبديل قبل / بعد</span>
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                                        <button
                                            type="button"
                                            onClick={() => setOrientation('vertical')}
                                            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                                orientation === 'vertical'
                                                    ? 'bg-brand-primary text-white'
                                                    : 'text-text-muted'
                                            }`}
                                        >
                                            <Columns2 className="w-3.5 h-3.5" />
                                            <span>فاصل عمودي</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setOrientation('horizontal')}
                                            className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                                orientation === 'horizontal'
                                                    ? 'bg-brand-primary text-white'
                                                    : 'text-text-muted'
                                            }`}
                                        >
                                            <Rows2 className="w-3.5 h-3.5" />
                                            <span>فاصل أفقي</span>
                                        </button>
                                    </div>

                                    <div className="space-y-1">
                                        <div className="flex justify-between text-xs font-semibold text-text-muted">
                                            <span>موضع الفاصل</span>
                                            <span dir="ltr">{Math.round(splitPct)}%</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={0}
                                            max={100}
                                            value={Math.round(splitPct)}
                                            onChange={(e) => setSplitPct(Number(e.target.value))}
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>

                                    <ToolCheckbox
                                        label="إظهار تسميات قبل / بعد"
                                        checked={showLabels}
                                        onChange={setShowLabels}
                                    />

                                    {showLabels && (
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-semibold text-text-muted">
                                                    تسمية قبل
                                                </label>
                                                <ToolInput
                                                    value={beforeLabel}
                                                    onChange={(e) => setBeforeLabel(e.target.value)}
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-semibold text-text-muted">
                                                    تسمية بعد
                                                </label>
                                                <ToolInput
                                                    value={afterLabel}
                                                    onChange={(e) => setAfterLabel(e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center justify-between gap-3">
                                        <label className="flex items-center gap-2 text-xs font-semibold text-text-muted">
                                            <span>لون الفاصل</span>
                                            <input
                                                type="color"
                                                value={dividerColor}
                                                onChange={(e) => setDividerColor(e.target.value)}
                                                className="w-8 h-8 rounded-lg border border-border-subtle cursor-pointer"
                                            />
                                        </label>
                                        <div className="flex-1 space-y-1">
                                            <div className="flex justify-between text-[11px] font-semibold text-text-muted">
                                                <span>سمك الخط</span>
                                                <span dir="ltr">{dividerWidth}px</span>
                                            </div>
                                            <input
                                                type="range"
                                                min={2}
                                                max={8}
                                                value={dividerWidth}
                                                onChange={(e) =>
                                                    setDividerWidth(Number(e.target.value))
                                                }
                                                className="w-full accent-brand-primary cursor-pointer"
                                            />
                                        </div>
                                    </div>
                                </section>

                                <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                        <div className="inline-flex flex-1 rounded-xl border border-border-subtle bg-surface-base p-1">
                                            {(['image/png', 'image/webp'] as const).map((fmt) => (
                                                <button
                                                    key={fmt}
                                                    type="button"
                                                    onClick={() => setCompareFormat(fmt)}
                                                    className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                        compareFormat === fmt
                                                            ? 'bg-brand-primary text-white'
                                                            : 'text-text-muted'
                                                    }`}
                                                >
                                                    {fmt === 'image/png' ? 'PNG' : 'WebP'}
                                                </button>
                                            ))}
                                        </div>
                                        <div className="inline-flex rounded-xl border border-border-subtle bg-surface-base p-1">
                                            {([1, 2] as const).map((sc) => (
                                                <button
                                                    key={sc}
                                                    type="button"
                                                    onClick={() => setCompareScale(sc)}
                                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                        compareScale === sc
                                                            ? 'bg-brand-primary text-white'
                                                            : 'text-text-muted'
                                                    }`}
                                                >
                                                    {sc}x
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    <ToolButton
                                        type="button"
                                        variant="iridescent"
                                        size="md"
                                        className="w-full"
                                        data-testid="compare-export-btn"
                                        disabled={exportingCompare}
                                        onClick={handleExportCompare}
                                    >
                                        {exportingCompare ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <Download className="w-4 h-4" />
                                        )}
                                        <span>
                                            تصدير صورة المقارنة ({compareFormat === 'image/webp' ? 'WebP' : 'PNG'})
                                        </span>
                                    </ToolButton>
                                </section>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
