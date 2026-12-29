"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolInput } from '../ToolUi';
import { ImageDropzone } from './ImageDropzone';
import {
    buildOutputFilename,
    calculateDimensions,
    calculateSavings,
    createStoreZip,
    formatFileSize,
    type ImageOutputFormat,
} from '@/lib/tools/media';
import { Archive, Download, Loader2, Lock, RefreshCw, Trash2, Unlock } from 'lucide-react';
import { toast } from 'sonner';

interface BatchImageItem {
    id: string;
    file: File;
    originalUrl: string;
    originalWidth: number;
    originalHeight: number;
    processedBlob: Blob | null;
    processedUrl: string | null;
    processedWidth: number;
    processedHeight: number;
    outputName: string;
    actualMime: string;
    processing: boolean;
    error: string | null;
}

export interface BatchImageStudioProps {
    mode: 'compress' | 'webp' | 'resize';
}

async function loadBitmapOrImage(file: File): Promise<{
    source: CanvasImageSource;
    width: number;
    height: number;
    cleanup: () => void;
}> {
    if (typeof createImageBitmap === 'function') {
        try {
            const bmp = await createImageBitmap(file);
            return {
                source: bmp,
                width: bmp.width,
                height: bmp.height,
                cleanup: () => bmp.close(),
            };
        } catch {
            // Fall through to HTMLImageElement
        }
    }

    const url = URL.createObjectURL(file);
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
            resolve({
                source: img,
                width: img.naturalWidth || img.width,
                height: img.naturalHeight || img.height,
                cleanup: () => URL.revokeObjectURL(url),
            });
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('تعذر قراءة الصورة'));
        };
        img.src = url;
    });
}

function canvasToBlobAsync(
    canvas: HTMLCanvasElement,
    format: ImageOutputFormat,
    quality: number
): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) resolve(blob);
                else reject(new Error('فشل تحويل الصورة'));
            },
            format,
            format === 'image/png' ? undefined : quality
        );
    });
}

export function BatchImageStudio({ mode }: BatchImageStudioProps) {
    const [items, setItems] = useState<BatchImageItem[]>([]);
    const [format, setFormat] = useState<ImageOutputFormat>(
        mode === 'webp' ? 'image/webp' : mode === 'compress' ? 'image/webp' : 'image/png'
    );
    const [qualityPct, setQualityPct] = useState<number>(mode === 'webp' ? 82 : 80);
    const [maxWidthStr, setMaxWidthStr] = useState<string>('');
    const [targetWidthStr, setTargetWidthStr] = useState<string>('');
    const [targetHeightStr, setTargetHeightStr] = useState<string>('');
    const [lockAspect, setLockAspect] = useState<boolean>(true);
    const [scalePct, setScalePct] = useState<number | null>(null);
    const [matteColor, setMatteColor] = useState<string>('#FFFFFF');
    const [isProcessingAll, setIsProcessingAll] = useState<boolean>(false);

    const urlsRef = useRef<Set<string>>(new Set());
    const webpFallbackWarnedRef = useRef<boolean>(false);

    const trackUrl = useCallback((url: string) => {
        urlsRef.current.add(url);
        return url;
    }, []);

    const releaseUrl = useCallback((url: string | null | undefined) => {
        if (!url) return;
        if (urlsRef.current.has(url)) {
            URL.revokeObjectURL(url);
            urlsRef.current.delete(url);
        }
    }, []);

    // Cleanup all Object URLs on unmount
    useEffect(() => {
        const set = urlsRef.current;
        return () => {
            set.forEach((u) => URL.revokeObjectURL(u));
            set.clear();
        };
    }, []);

    const processSingleFile = useCallback(
        async (
            file: File,
            overrideOpts?: {
                fmt?: ImageOutputFormat;
                qPct?: number;
                maxW?: number;
                tW?: number;
                tH?: number;
                scale?: number | null;
                matte?: string;
            }
        ): Promise<{
            blob: Blob;
            url: string;
            origW: number;
            origH: number;
            outW: number;
            outH: number;
            outputName: string;
            actualMime: string;
        }> => {
            const fmt = overrideOpts?.fmt ?? format;
            const q = Math.min(1, Math.max(0.1, (overrideOpts?.qPct ?? qualityPct) / 100));
            const maxW = overrideOpts?.maxW ?? (Number(maxWidthStr) > 0 ? Number(maxWidthStr) : undefined);
            const tW = overrideOpts?.tW ?? (Number(targetWidthStr) > 0 ? Number(targetWidthStr) : undefined);
            const tH = overrideOpts?.tH ?? (Number(targetHeightStr) > 0 ? Number(targetHeightStr) : undefined);
            const sPct = overrideOpts?.scale !== undefined ? overrideOpts.scale : scalePct;
            const matte = overrideOpts?.matte ?? matteColor;

            const loaded = await loadBitmapOrImage(file);
            try {
                let dims = { width: loaded.width, height: loaded.height };
                if (mode === 'resize') {
                    if (sPct && sPct > 0 && sPct <= 200) {
                        dims = {
                            width: Math.max(1, Math.round((loaded.width * sPct) / 100)),
                            height: Math.max(1, Math.round((loaded.height * sPct) / 100)),
                        };
                    } else if (tW || tH) {
                        if (lockAspect) {
                            dims = calculateDimensions(loaded.width, loaded.height, tW, tW ? undefined : tH);
                        } else {
                            dims = calculateDimensions(loaded.width, loaded.height, tW || loaded.width, tH || loaded.height);
                        }
                    }
                } else if (maxW) {
                    dims = calculateDimensions(loaded.width, loaded.height, undefined, undefined, maxW);
                }

                const canvas = document.createElement('canvas');
                canvas.width = dims.width;
                canvas.height = dims.height;
                const ctx = canvas.getContext('2d');
                if (!ctx) throw new Error('تعذر تهيئة سياق الرسم Canvas');

                // Paint opaque matte background before JPEG export so transparent PNGs never turn black
                if (fmt === 'image/jpeg') {
                    ctx.fillStyle = matte;
                    ctx.fillRect(0, 0, dims.width, dims.height);
                }
                ctx.imageSmoothingEnabled = true;
                ctx.imageSmoothingQuality = 'high';
                ctx.drawImage(loaded.source, 0, 0, dims.width, dims.height);

                const blob = await canvasToBlobAsync(canvas, fmt, q);
                const actualMime = (blob.type || fmt) as ImageOutputFormat;
                if (fmt === 'image/webp' && actualMime !== 'image/webp' && !webpFallbackWarnedRef.current) {
                    webpFallbackWarnedRef.current = true;
                    toast.warning('المتصفح لا يدعم تصدير WebP مباشرة — تم الحفظ بصيغة بديلة متوافقة');
                }
                const effectiveFmt: ImageOutputFormat =
                    actualMime === 'image/jpeg' || actualMime === 'image/png' || actualMime === 'image/webp'
                        ? actualMime
                        : fmt;

                const url = trackUrl(URL.createObjectURL(blob));
                const outputName = buildOutputFilename(file.name, effectiveFmt);

                return {
                    blob,
                    url,
                    origW: loaded.width,
                    origH: loaded.height,
                    outW: dims.width,
                    outH: dims.height,
                    outputName,
                    actualMime: effectiveFmt,
                };
            } finally {
                loaded.cleanup();
            }
        },
        [format, lockAspect, matteColor, maxWidthStr, mode, qualityPct, scalePct, targetHeightStr, targetWidthStr, trackUrl]
    );

    const handleFilesAdded = useCallback(
        async (files: File[]) => {
            const newEntries: BatchImageItem[] = files.map((file) => ({
                id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                file,
                originalUrl: trackUrl(URL.createObjectURL(file)),
                originalWidth: 0,
                originalHeight: 0,
                processedBlob: null,
                processedUrl: null,
                processedWidth: 0,
                processedHeight: 0,
                outputName: buildOutputFilename(file.name, format),
                actualMime: format,
                processing: true,
                error: null,
            }));

            setItems((prev) => [...prev, ...newEntries]);

            for (const entry of newEntries) {
                try {
                    const res = await processSingleFile(entry.file);
                    setItems((prev) =>
                        prev.map((item) =>
                            item.id === entry.id
                                ? {
                                      ...item,
                                      originalWidth: res.origW,
                                      originalHeight: res.origH,
                                      processedBlob: res.blob,
                                      processedUrl: res.url,
                                      processedWidth: res.outW,
                                      processedHeight: res.outH,
                                      outputName: res.outputName,
                                      actualMime: res.actualMime,
                                      processing: false,
                                      error: null,
                                  }
                                : item
                        )
                    );
                } catch (e: unknown) {
                    const msg = e instanceof Error ? e.message : 'فشلت معالجة الصورة';
                    setItems((prev) =>
                        prev.map((item) =>
                            item.id === entry.id ? { ...item, processing: false, error: msg } : item
                        )
                    );
                }
            }
        },
        [format, processSingleFile, trackUrl]
    );

    const handleReprocessAll = async () => {
        if (items.length === 0) return;
        setIsProcessingAll(true);
        try {
            const snapshot = [...items];
            for (const item of snapshot) {
                try {
                    const res = await processSingleFile(item.file);
                    setItems((prev) =>
                        prev.map((cur) => {
                            if (cur.id !== item.id) return cur;
                            releaseUrl(cur.processedUrl);
                            return {
                                ...cur,
                                originalWidth: res.origW,
                                originalHeight: res.origH,
                                processedBlob: res.blob,
                                processedUrl: res.url,
                                processedWidth: res.outW,
                                processedHeight: res.outH,
                                outputName: res.outputName,
                                actualMime: res.actualMime,
                                processing: false,
                                error: null,
                            };
                        })
                    );
                } catch (e: unknown) {
                    const msg = e instanceof Error ? e.message : 'فشلت إعادة المعالجة';
                    setItems((prev) =>
                        prev.map((cur) =>
                            cur.id === item.id ? { ...cur, processing: false, error: msg } : cur
                        )
                    );
                }
            }
            toast.success('تم تحديث جميع الصور بالإعدادات الجديدة');
        } finally {
            setIsProcessingAll(false);
        }
    };

    const removeItem = (id: string) => {
        setItems((prev) => {
            const target = prev.find((i) => i.id === id);
            if (target) {
                releaseUrl(target.originalUrl);
                releaseUrl(target.processedUrl);
            }
            return prev.filter((i) => i.id !== id);
        });
    };

    const clearAll = () => {
        items.forEach((item) => {
            releaseUrl(item.originalUrl);
            releaseUrl(item.processedUrl);
        });
        setItems([]);
    };

    const downloadOne = (item: BatchImageItem) => {
        if (!item.processedUrl) return;
        const a = document.createElement('a');
        a.href = item.processedUrl;
        a.download = item.outputName;
        a.click();
    };

    const downloadAllZip = async () => {
        const ready = items.filter((i) => i.processedBlob);
        if (ready.length === 0) return;
        if (ready.length === 1) {
            downloadOne(ready[0]);
            return;
        }
        try {
            const entries = await Promise.all(
                ready.map(async (item) => ({
                    name: item.outputName,
                    data: new Uint8Array(await item.processedBlob!.arrayBuffer()),
                }))
            );
            const zipBytes = createStoreZip(entries);
            const buffer = new ArrayBuffer(zipBytes.byteLength);
            new Uint8Array(buffer).set(zipBytes);
            const blob = new Blob([buffer], { type: 'application/zip' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'ri88-images.zip';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            toast.success(`تم تجهيز ملف ZIP يحتوي على ${ready.length} صور`);
        } catch {
            toast.error('تعذر إنشاء ملف ZIP');
        }
    };

    const aggregate = useMemo(() => {
        const ready = items.filter((i) => i.processedBlob);
        const origTotal = ready.reduce((sum, i) => sum + i.file.size, 0);
        const newTotal = ready.reduce((sum, i) => sum + (i.processedBlob?.size ?? 0), 0);
        return {
            readyCount: ready.length,
            origTotal,
            newTotal,
            savings: calculateSavings(origTotal, newTotal),
        };
    }, [items]);

    return (
        <div className="space-y-6">
            {/* Settings Card */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 items-end">
                    {/* Output Format */}
                    <div className="space-y-2">
                        <label className="text-xs font-bold text-text-muted block">صيغة التصدير</label>
                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    { id: 'image/webp', label: 'WebP' },
                                    { id: 'image/jpeg', label: 'JPG' },
                                    { id: 'image/png', label: 'PNG' },
                                ] as const
                            ).map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setFormat(opt.id)}
                                    className={`py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                        format === opt.id
                                            ? 'bg-brand-primary text-white border-brand-primary shadow-sm'
                                            : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Quality Slider */}
                    <div className="space-y-2">
                        <div className="flex justify-between text-xs font-bold">
                            <span className="text-text-muted">جودة الضغط</span>
                            <span className="text-brand-primary font-mono" dir="ltr">
                                {format === 'image/png' ? 'Lossless' : `${qualityPct}%`}
                            </span>
                        </div>
                        {format === 'image/png' ? (
                            <p className="text-xs text-text-muted bg-surface-raised border border-border-subtle rounded-xl px-3 py-2.5">
                                صيغة PNG غير فاقِدة للجودة (Lossless)
                            </p>
                        ) : (
                            <input
                                type="range"
                                min={10}
                                max={100}
                                step={5}
                                value={qualityPct}
                                onChange={(e) => setQualityPct(Number(e.target.value))}
                                aria-label="جودة الضغط"
                                className="w-full h-2 rounded-lg accent-brand-primary cursor-pointer"
                            />
                        )}
                    </div>

                    {/* Max Width (Compress/WebP) OR JPEG Matte */}
                    {mode !== 'resize' ? (
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-text-muted block">
                                أقصى عرض اختياري (px) — اتركه فارغاً للحجم الأصلي
                            </label>
                            <ToolInput
                                type="number"
                                min={64}
                                max={8000}
                                placeholder="مثال: 1600"
                                value={maxWidthStr}
                                onChange={(e) => setMaxWidthStr(e.target.value)}
                                dir="ltr"
                            />
                        </div>
                    ) : (
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-text-muted block">نسبة تصغير سريعة</label>
                            <div className="grid grid-cols-4 gap-1.5">
                                {[25, 50, 75, 100].map((pct) => (
                                    <button
                                        key={pct}
                                        type="button"
                                        onClick={() => {
                                            setScalePct(scalePct === pct ? null : pct);
                                            setTargetWidthStr('');
                                            setTargetHeightStr('');
                                        }}
                                        className={`py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                            scalePct === pct
                                                ? 'bg-brand-primary text-white border-brand-primary'
                                                : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                                        }`}
                                        dir="ltr"
                                    >
                                        {pct}%
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Explicit Width/Height Controls for Resize Mode */}
                {mode === 'resize' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end pt-2 border-t border-border-subtle">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">العرض المستهدف (px)</label>
                            <ToolInput
                                type="number"
                                min={16}
                                max={8000}
                                placeholder="مثال: 1200"
                                value={targetWidthStr}
                                onChange={(e) => {
                                    setScalePct(null);
                                    setTargetWidthStr(e.target.value);
                                    if (lockAspect && e.target.value) setTargetHeightStr('');
                                }}
                                dir="ltr"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">الارتفاع المستهدف (px)</label>
                            <ToolInput
                                type="number"
                                min={16}
                                max={8000}
                                placeholder="تلقائي"
                                value={targetHeightStr}
                                onChange={(e) => {
                                    setScalePct(null);
                                    setTargetHeightStr(e.target.value);
                                    if (lockAspect && e.target.value) setTargetWidthStr('');
                                }}
                                dir="ltr"
                            />
                        </div>
                        <ToolCheckbox
                            label={lockAspect ? 'قفل نسبة الأبعاد (متناسب)' : 'أبعاد حرة بدون قفل'}
                            checked={lockAspect}
                            onChange={setLockAspect}
                        />
                    </div>
                )}

                {/* JPEG Transparency Matte */}
                {format === 'image/jpeg' && (
                    <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border-subtle">
                        <span className="text-xs font-bold text-text-muted">
                            لون خلفية الشفافية لصور PNG عند التحويل إلى JPG:
                        </span>
                        <div className="flex items-center gap-2">
                            {['#FFFFFF', '#000000', '#F8FAFC'].map((hex) => (
                                <button
                                    key={hex}
                                    type="button"
                                    onClick={() => setMatteColor(hex)}
                                    aria-label={`خلفية ${hex}`}
                                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                                        matteColor.toUpperCase() === hex
                                            ? 'border-brand-primary scale-105'
                                            : 'border-border-subtle'
                                    }`}
                                    style={{ backgroundColor: hex }}
                                />
                            ))}
                            <input
                                type="color"
                                value={matteColor}
                                onChange={(e) => setMatteColor(e.target.value)}
                                aria-label="لون خلفية مخصص"
                                className="w-8 h-7 rounded border border-border-subtle bg-transparent cursor-pointer"
                            />
                        </div>
                    </div>
                )}

                {items.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-subtle">
                        <div className="flex items-center gap-2 text-xs text-text-muted">
                            {lockAspect ? <Lock className="w-3.5 h-3.5 text-brand-primary" /> : <Unlock className="w-3.5 h-3.5" />}
                            <span>عدّل الإعدادات ثم اضغط «تطبيق على جميع الصور» لتحديث النتائج</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <ToolButton
                                size="sm"
                                variant="primary"
                                onClick={handleReprocessAll}
                                disabled={isProcessingAll}
                            >
                                {isProcessingAll ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <RefreshCw className="w-4 h-4" />
                                )}
                                تطبيق على الكل ({items.length})
                            </ToolButton>
                            <ToolButton size="sm" variant="outline" onClick={clearAll}>
                                <Trash2 className="w-4 h-4" />
                                مسح الكل
                            </ToolButton>
                        </div>
                    </div>
                )}
            </div>

            {/* Dropzone */}
            <ImageDropzone
                multiple
                maxFiles={30}
                compact={items.length > 0}
                onFiles={handleFilesAdded}
                title={
                    items.length > 0
                        ? 'أضف المزيد من الصور للدفعة الحالية'
                        : 'اسحب وأفلت عدة صور هنا (حتى 30 صورة) أو اضغط للاختيار'
                }
            />

            {/* Aggregate Summary & Batch Download */}
            {aggregate.readyCount > 0 && (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="text-xs font-bold text-text-muted">
                            ملخص الدفعة ({aggregate.readyCount} {aggregate.readyCount === 1 ? 'صورة' : 'صور'})
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-text-primary">
                            <span dir="ltr">{formatFileSize(aggregate.origTotal)}</span>
                            <span className="text-text-muted">←</span>
                            <span className="text-brand-primary" dir="ltr">
                                {formatFileSize(aggregate.newTotal)}
                            </span>
                            <span
                                className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                                    aggregate.savings.grew
                                        ? 'bg-amber-500/15 text-amber-600'
                                        : 'bg-emerald-500/15 text-emerald-600'
                                }`}
                                dir="ltr"
                            >
                                {aggregate.savings.grew
                                    ? `+${aggregate.savings.percentSaved}%`
                                    : `-${aggregate.savings.percentSaved}% توفير`}
                            </span>
                        </div>
                    </div>

                    <ToolButton onClick={downloadAllZip} variant="primary" size="md">
                        {aggregate.readyCount > 1 ? (
                            <>
                                <Archive className="w-4 h-4" />
                                تحميل الكل كملف ZIP ({aggregate.readyCount})
                            </>
                        ) : (
                            <>
                                <Download className="w-4 h-4" />
                                تحميل الصورة
                            </>
                        )}
                    </ToolButton>
                </div>
            )}

            {/* Per-File Result Cards */}
            {items.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {items.map((item) => {
                        const savings = item.processedBlob
                            ? calculateSavings(item.file.size, item.processedBlob.size)
                            : null;
                        return (
                            <div
                                key={item.id}
                                className="bg-surface-base border border-border-subtle rounded-2xl p-3.5 flex items-center gap-3.5"
                            >
                                <div className="w-16 h-16 rounded-xl overflow-hidden bg-surface-raised border border-border-subtle shrink-0 flex items-center justify-center">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={item.processedUrl || item.originalUrl}
                                        alt={item.file.name}
                                        className="w-full h-full object-cover"
                                    />
                                </div>

                                <div className="min-w-0 flex-1 space-y-1">
                                    <div className="text-sm font-bold text-text-primary truncate" dir="auto">
                                        {item.outputName}
                                    </div>

                                    {item.processing ? (
                                        <div className="flex items-center gap-1.5 text-xs text-text-muted">
                                            <Loader2 className="w-3.5 h-3.5 animate-spin text-brand-primary" />
                                            جاري المعالجة محلياً...
                                        </div>
                                    ) : item.error ? (
                                        <div className="text-xs text-red-500 font-bold">{item.error}</div>
                                    ) : (
                                        <>
                                            <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted" dir="ltr">
                                                <span>
                                                    {item.originalWidth}×{item.originalHeight} → {item.processedWidth}×{item.processedHeight}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                                                <span className="text-text-muted" dir="ltr">
                                                    {formatFileSize(item.file.size)}
                                                </span>
                                                <span className="text-text-muted">←</span>
                                                <span className="text-text-primary font-bold" dir="ltr">
                                                    {formatFileSize(item.processedBlob?.size ?? 0)}
                                                </span>
                                                {savings && (
                                                    <span
                                                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                                            savings.grew
                                                                ? 'bg-amber-500/15 text-amber-600'
                                                                : 'bg-emerald-500/15 text-emerald-600'
                                                        }`}
                                                        dir="ltr"
                                                    >
                                                        {savings.grew
                                                            ? `+${savings.percentSaved}%`
                                                            : `-${savings.percentSaved}%`}
                                                    </span>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>

                                <div className="flex flex-col gap-1.5 shrink-0">
                                    <ToolButton
                                        size="sm"
                                        variant="primary"
                                        onClick={() => downloadOne(item)}
                                        disabled={!item.processedUrl}
                                        aria-label={`تحميل ${item.outputName}`}
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        تحميل
                                    </ToolButton>
                                    <ToolButton
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => removeItem(item.id)}
                                        aria-label={`حذف ${item.file.name}`}
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </ToolButton>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
