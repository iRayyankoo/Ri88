"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Archive,
    Download,
    Image as ImageIcon,
    Loader2,
    ShieldCheck,
    Stamp,
    Trash2,
    Type,
    Upload,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ImageDropzone } from './ImageDropzone';
import { ToolButton, ToolCheckbox, ToolInput } from '../ToolUi';
import {
    buildOutputFilename,
    calculateDimensions,
    createStoreZip,
    formatFileSize,
    type ImageOutputFormat,
    type ZipEntry,
} from '@/lib/tools/media';
import {
    DEFAULT_WATERMARK_CONFIG,
    WATERMARK_ANCHORS,
    renderWatermarkedCanvas,
    type LogoSourceInfo,
    type WatermarkConfig,
} from '@/lib/tools/imageWatermark';

interface WatermarkQueueItem {
    id: string;
    file: File;
    objectUrl: string;
    element: HTMLImageElement;
    width: number;
    height: number;
    resultBlob?: Blob;
    resultName?: string;
    resultSettingsKey?: string;
}

interface LoadedLogoAsset extends LogoSourceInfo {
    name: string;
    objectUrl: string;
}

function decodeImageElement(file: File): Promise<{
    objectUrl: string;
    element: HTMLImageElement;
    width: number;
    height: number;
}> {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.decoding = 'async';
        img.onload = () =>
            resolve({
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
    quality: number
): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob) {
                    reject(new Error('تعذر توليد الصورة بالعلامة المائية'));
                    return;
                }
                resolve(blob);
            },
            format,
            format === 'image/png' ? undefined : quality
        );
    });
}

export function BatchWatermarkStudio() {
    const [items, setItems] = useState<WatermarkQueueItem[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [config, setConfig] = useState<WatermarkConfig>(DEFAULT_WATERMARK_CONFIG);
    const [logoAsset, setLogoAsset] = useState<LoadedLogoAsset | null>(null);
    const [outputFormat, setOutputFormat] = useState<ImageOutputFormat>('image/png');
    const [qualityPct, setQualityPct] = useState(90);
    const [processing, setProcessing] = useState(false);
    const [progressText, setProgressText] = useState('');

    const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const logoInputRef = useRef<HTMLInputElement | null>(null);
    const urlsRef = useRef<Set<string>>(new Set());
    const idCounterRef = useRef(0);
    const itemsRef = useRef<WatermarkQueueItem[]>([]);
    const logoAssetRef = useRef<LoadedLogoAsset | null>(null);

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

    const activeItem =
        items.find((item) => item.id === selectedId) ?? (items.length > 0 ? items[0] : null);

    const currentSettingsKey = useMemo(
        () =>
            JSON.stringify({
                config,
                logoUrl: logoAsset?.objectUrl ?? null,
                outputFormat,
                qualityPct,
            }),
        [config, logoAsset, outputFormat, qualityPct]
    );

    // Live preview rendering on Canvas
    useEffect(() => {
        if (!activeItem || !previewCanvasRef.current) return;
        const previewDims = calculateDimensions(activeItem.width, activeItem.height, undefined, undefined, 960);
        renderWatermarkedCanvas(
            previewCanvasRef.current,
            activeItem.element,
            previewDims.width,
            previewDims.height,
            config,
            logoAsset
        );
    }, [activeItem, config, logoAsset]);

    const handleAddFiles = useCallback(
        async (files: File[]) => {
            const decodedItems: WatermarkQueueItem[] = [];
            for (let i = 0; i < files.length; i++) {
                try {
                    const decoded = await decodeImageElement(files[i]);
                    urlsRef.current.add(decoded.objectUrl);
                    idCounterRef.current += 1;
                    decodedItems.push({
                        id: `wm-${idCounterRef.current}`,
                        file: files[i],
                        objectUrl: decoded.objectUrl,
                        element: decoded.element,
                        width: decoded.width,
                        height: decoded.height,
                    });
                } catch {
                    toast.error(`تعذر قراءة الملف: ${files[i].name}`);
                }
            }
            if (decodedItems.length === 0) return;

            const prev = itemsRef.current;
            const remainingCapacity = Math.max(0, 30 - prev.length);
            const accepted = decodedItems.slice(0, remainingCapacity);
            const overflow = decodedItems.slice(remainingCapacity);

            for (let i = 0; i < overflow.length; i++) {
                releaseUrl(overflow[i].objectUrl);
            }

            if (accepted.length === 0) {
                toast.info('تم الوصول للحد الأقصى (30 صورة في الدفعة)');
                return;
            }

            const next = [...prev, ...accepted];
            itemsRef.current = next;
            setItems(next);
            setSelectedId((cur) => cur ?? accepted[0].id);

            if (overflow.length > 0) {
                toast.success(
                    `تمت إضافة ${accepted.length} صورة بنجاح (الحد الأقصى 30 — تم تجاهل ${overflow.length})`
                );
            } else {
                toast.success(`تمت إضافة ${accepted.length} صورة بنجاح`);
            }
        },
        [releaseUrl]
    );

    const handleLogoUpload = async (file: File) => {
        try {
            const decoded = await decodeImageElement(file);
            urlsRef.current.add(decoded.objectUrl);
            const nextLogo: LoadedLogoAsset = {
                name: file.name,
                objectUrl: decoded.objectUrl,
                source: decoded.element,
                width: decoded.width,
                height: decoded.height,
            };
            const prevLogo = logoAssetRef.current;
            logoAssetRef.current = nextLogo;
            setLogoAsset(nextLogo);
            if (prevLogo) releaseUrl(prevLogo.objectUrl);
            setConfig((prev) => ({ ...prev, kind: 'logo' }));
            toast.success('تم تحميل الشعار الشفاف بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر قراءة ملف الشعار');
        }
    };

    const handleRemoveItem = (id: string) => {
        if (processing) return;
        const prev = itemsRef.current;
        const target = prev.find((it) => it.id === id);
        const remaining = prev.filter((it) => it.id !== id);
        itemsRef.current = remaining;
        setItems(remaining);
        if (target) releaseUrl(target.objectUrl);
        if (selectedId === id) {
            setSelectedId(remaining[0]?.id ?? null);
        }
    };

    const handleApplyAll = async () => {
        if (items.length === 0 || processing) return;
        if (config.kind === 'logo' && !logoAsset) {
            toast.error('يرجى رفع صورة الشعار أولاً أو التبديل إلى العلامة النصية');
            return;
        }
        if (config.kind === 'text' && !config.text.trim()) {
            toast.error('يرجى كتابة نص العلامة المائية أولاً');
            return;
        }

        const snapshot = items;
        const appliedSettingsKey = currentSettingsKey;
        setProcessing(true);
        const renderedById = new Map<
            string,
            { resultBlob: Blob; resultName: string; resultSettingsKey: string }
        >();
        try {
            const offscreen = document.createElement('canvas');
            for (let i = 0; i < snapshot.length; i++) {
                const item = snapshot[i];
                setProgressText(`جاري المعالجة (${i + 1} / ${snapshot.length})...`);
                renderWatermarkedCanvas(
                    offscreen,
                    item.element,
                    item.width,
                    item.height,
                    config,
                    logoAsset
                );
                const blob = await canvasToBlobAsync(offscreen, outputFormat, qualityPct / 100);
                const finalFormat = (blob.type as ImageOutputFormat) || outputFormat;
                renderedById.set(item.id, {
                    resultBlob: blob,
                    resultName: buildOutputFilename(item.file.name, finalFormat, 'watermarked'),
                    resultSettingsKey: appliedSettingsKey,
                });
            }
            const next = itemsRef.current.map((existing) => {
                const fresh = renderedById.get(existing.id);
                return fresh ? { ...existing, ...fresh } : existing;
            });
            itemsRef.current = next;
            setItems(next);
            toast.success(`تم تطبيق العلامة المائية على ${renderedById.size} صورة بنجاح`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'حدث خطأ أثناء المعالجة الجماعية');
        } finally {
            setProcessing(false);
            setProgressText('');
        }
    };

    const triggerBlobDownload = (blob: Blob, filename: string) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        let downloadTriggered = false;
        try {
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            downloadTriggered = true;
        } finally {
            a.remove();
            if (downloadTriggered) {
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            } else {
                URL.revokeObjectURL(url);
            }
        }
    };

    const handleDownloadSingle = async (item: WatermarkQueueItem) => {
        if (processing) return;
        if (config.kind === 'logo' && !logoAsset) {
            toast.error('يرجى رفع صورة الشعار أولاً أو التبديل إلى العلامة النصية');
            return;
        }
        if (config.kind === 'text' && !config.text.trim()) {
            toast.error('يرجى كتابة نص العلامة المائية أولاً');
            return;
        }
        const appliedSettingsKey = currentSettingsKey;
        try {
            const offscreen = document.createElement('canvas');
            renderWatermarkedCanvas(
                offscreen,
                item.element,
                item.width,
                item.height,
                config,
                logoAsset
            );
            const blob = await canvasToBlobAsync(offscreen, outputFormat, qualityPct / 100);
            const finalFormat = (blob.type as ImageOutputFormat) || outputFormat;
            const filename = buildOutputFilename(item.file.name, finalFormat, 'watermarked');
            const next = itemsRef.current.map((existing) =>
                existing.id === item.id
                    ? {
                          ...existing,
                          resultBlob: blob,
                          resultName: filename,
                          resultSettingsKey: appliedSettingsKey,
                      }
                    : existing
            );
            itemsRef.current = next;
            setItems(next);
            triggerBlobDownload(blob, filename);
        } catch {
            toast.error('تعذر تصدير الصورة');
        }
    };

    const handleDownloadZip = async () => {
        if (items.length === 0 || processing) return;
        if (config.kind === 'logo' && !logoAsset) {
            toast.error('يرجى رفع صورة الشعار أولاً أو التبديل إلى العلامة النصية');
            return;
        }
        if (config.kind === 'text' && !config.text.trim()) {
            toast.error('يرجى كتابة نص العلامة المائية أولاً');
            return;
        }

        const snapshot = items;
        const appliedSettingsKey = currentSettingsKey;
        setProcessing(true);
        const renderedList: Array<{ id: string; resultBlob: Blob; resultName: string }> = [];
        const renderedById = new Map<
            string,
            { resultBlob: Blob; resultName: string; resultSettingsKey: string }
        >();
        try {
            const offscreen = document.createElement('canvas');
            for (let i = 0; i < snapshot.length; i++) {
                const item = snapshot[i];
                setProgressText(`جاري تجهيز الحزمة (${i + 1} / ${snapshot.length})...`);
                renderWatermarkedCanvas(
                    offscreen,
                    item.element,
                    item.width,
                    item.height,
                    config,
                    logoAsset
                );
                const blob = await canvasToBlobAsync(offscreen, outputFormat, qualityPct / 100);
                const finalFormat = (blob.type as ImageOutputFormat) || outputFormat;
                const resultName = buildOutputFilename(item.file.name, finalFormat, 'watermarked');
                renderedList.push({ id: item.id, resultBlob: blob, resultName });
                renderedById.set(item.id, {
                    resultBlob: blob,
                    resultName,
                    resultSettingsKey: appliedSettingsKey,
                });
            }
            const next = itemsRef.current.map((existing) => {
                const fresh = renderedById.get(existing.id);
                return fresh ? { ...existing, ...fresh } : existing;
            });
            itemsRef.current = next;
            setItems(next);

            if (renderedList.length === 1) {
                triggerBlobDownload(renderedList[0].resultBlob, renderedList[0].resultName);
                toast.success('تم تنزيل الصورة بالعلامة المائية');
                return;
            }

            const entries: ZipEntry[] = [];
            for (let i = 0; i < renderedList.length; i++) {
                const it = renderedList[i];
                const ab = await it.resultBlob.arrayBuffer();
                entries.push({
                    name: it.resultName,
                    data: new Uint8Array(ab),
                });
            }
            const zipBytes = createStoreZip(entries);
            const cleanBuf = new ArrayBuffer(zipBytes.byteLength);
            new Uint8Array(cleanBuf).set(zipBytes);
            const zipBlob = new Blob([cleanBuf], { type: 'application/zip' });
            triggerBlobDownload(zipBlob, 'ri88-watermarked.zip');
            toast.success(`تم تنزيل أرشيف ZIP (${entries.length} صور)`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر إنشاء أرشيف ZIP');
        } finally {
            setProcessing(false);
            setProgressText('');
        }
    };

    return (
        <div className="space-y-6" dir="rtl">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2.5 text-sm font-bold">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>علامة مائية جماعية محلية 100% — يدعم النص العربي RTL وشعارات PNG الشفافة وحزم ZIP</span>
                </div>
                <span className="text-xs font-semibold opacity-85">حتى 30 صورة في الدفعة الواحدة</span>
            </div>

            <ImageDropzone
                multiple
                maxFiles={30}
                maxSizeMB={25}
                compact={items.length > 0}
                onFiles={handleAddFiles}
                title={
                    items.length > 0
                        ? 'أضف المزيد من الصور إلى الدفعة (حتى 30 صورة)'
                        : 'اسحب وأفلت عدة صور هنا، أو اضغط للاختيار'
                }
            />

            {items.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Live Preview & Batch Queue */}
                    <div className="lg:col-span-7 space-y-4">
                        <div className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                            <div className="flex items-center justify-between text-xs font-bold text-text-muted">
                                <span className="flex items-center gap-1.5 text-text-primary">
                                    <Stamp className="w-4 h-4 text-brand-primary" />
                                    <span>معاينة حية: {activeItem?.file.name}</span>
                                </span>
                                <span dir="ltr">
                                    {activeItem ? `${activeItem.width}×${activeItem.height} px` : ''}
                                </span>
                            </div>

                            <div className="flex items-center justify-center rounded-xl border border-border-subtle bg-surface-base p-3 min-h-[280px]">
                                <canvas
                                    ref={previewCanvasRef}
                                    data-testid="watermark-preview-canvas"
                                    className="max-h-[440px] max-w-full w-auto h-auto rounded-lg shadow"
                                />
                            </div>

                            {/* Thumbnail Strip */}
                            <div className="flex items-center gap-2 overflow-x-auto pb-1">
                                {items.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setSelectedId(item.id)}
                                        aria-label={`معاينة ${item.file.name}`}
                                        className={`relative shrink-0 w-16 h-16 rounded-xl border-2 overflow-hidden bg-cover bg-center cursor-pointer transition-all ${
                                            activeItem?.id === item.id
                                                ? 'border-brand-primary ring-2 ring-brand-primary/25'
                                                : 'border-border-subtle opacity-75 hover:opacity-100'
                                        }`}
                                        style={{ backgroundImage: `url(${item.objectUrl})` }}
                                    >
                                        {item.resultBlob && item.resultSettingsKey === currentSettingsKey && (
                                            <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-emerald-600 text-[9px] font-bold text-white">
                                                جاهز
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Batch Cards & ZIP Bar */}
                        <div className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-sm font-bold text-text-primary">
                                    قائمة الصور ({items.length})
                                </span>
                                <div className="flex items-center gap-2">
                                    {items.length > 0 && (
                                        <ToolButton
                                            type="button"
                                            variant="iridescent"
                                            size="sm"
                                            data-testid="watermark-download-zip"
                                            disabled={processing}
                                            onClick={handleDownloadZip}
                                        >
                                            <Archive className="w-4 h-4" />
                                            <span>
                                                {items.length === 1
                                                    ? 'تحميل الصورة الجاهزة'
                                                    : `تحميل الكل ZIP (${items.length})`}
                                            </span>
                                        </ToolButton>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-2 max-h-[260px] overflow-y-auto">
                                {items.map((item) => {
                                    const hasFreshResult = Boolean(
                                        item.resultBlob &&
                                            item.resultName &&
                                            item.resultSettingsKey === currentSettingsKey
                                    );
                                    return (
                                        <div
                                            key={item.id}
                                            className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-base px-3 py-2"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <p className="text-xs font-bold text-text-primary truncate">
                                                    {hasFreshResult && item.resultName
                                                        ? item.resultName
                                                        : item.file.name}
                                                </p>
                                                <p className="text-[11px] text-text-muted" dir="ltr">
                                                    {item.width}×{item.height} •{' '}
                                                    {hasFreshResult && item.resultBlob
                                                        ? formatFileSize(item.resultBlob.size)
                                                        : formatFileSize(item.file.size)}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    disabled={processing}
                                                    onClick={() => handleDownloadSingle(item)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-surface-raised text-xs font-bold text-brand-primary hover:border-brand-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    <Download className="w-3.5 h-3.5" />
                                                    <span>تحميل</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={processing}
                                                    aria-label={`حذف ${item.file.name}`}
                                                    onClick={() => handleRemoveItem(item.id)}
                                                    className="p-1.5 rounded-lg border border-border-subtle text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    {/* Controls Panel */}
                    <div className="lg:col-span-5 space-y-4">
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-4">
                            {/* Kind Toggle: Text vs Logo */}
                            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                                <button
                                    type="button"
                                    onClick={() => setConfig((prev) => ({ ...prev, kind: 'text' }))}
                                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                        config.kind === 'text'
                                            ? 'bg-brand-primary text-white shadow-sm'
                                            : 'text-text-muted hover:text-text-primary'
                                    }`}
                                >
                                    <Type className="w-3.5 h-3.5" />
                                    <span>نص عربي / إنجليزي</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setConfig((prev) => ({ ...prev, kind: 'logo' }))}
                                    className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                        config.kind === 'logo'
                                            ? 'bg-brand-primary text-white shadow-sm'
                                            : 'text-text-muted hover:text-text-primary'
                                    }`}
                                >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                    <span>شعار PNG شفاف</span>
                                </button>
                            </div>

                            {config.kind === 'text' ? (
                                <div className="space-y-3">
                                    <div className="space-y-1">
                                        <label
                                            htmlFor="watermark-text-input"
                                            className="text-xs font-semibold text-text-muted"
                                        >
                                            نص العلامة المائية
                                        </label>
                                        <ToolInput
                                            id="watermark-text-input"
                                            data-testid="watermark-text-input"
                                            value={config.text}
                                            onChange={(e) =>
                                                setConfig((prev) => ({
                                                    ...prev,
                                                    text: e.target.value,
                                                }))
                                            }
                                            placeholder="© جميع الحقوق محفوظة"
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3">
                                        <label className="flex items-center gap-2 text-xs font-semibold text-text-muted">
                                            <span>لون النص</span>
                                            <input
                                                type="color"
                                                value={config.color}
                                                onChange={(e) =>
                                                    setConfig((prev) => ({
                                                        ...prev,
                                                        color: e.target.value,
                                                    }))
                                                }
                                                className="w-8 h-8 rounded-lg border border-border-subtle cursor-pointer"
                                            />
                                        </label>
                                        {config.strokeEnabled && (
                                            <label className="flex items-center gap-2 text-xs font-semibold text-text-muted">
                                                <span>لون الحدود</span>
                                                <input
                                                    type="color"
                                                    value={config.strokeColor}
                                                    onChange={(e) =>
                                                        setConfig((prev) => ({
                                                            ...prev,
                                                            strokeColor: e.target.value,
                                                        }))
                                                    }
                                                    className="w-8 h-8 rounded-lg border border-border-subtle cursor-pointer"
                                                />
                                            </label>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-2">
                                        <ToolCheckbox
                                            label="حد خارجي للنص"
                                            checked={config.strokeEnabled}
                                            onChange={(v) =>
                                                setConfig((prev) => ({ ...prev, strokeEnabled: v }))
                                            }
                                        />
                                        <ToolCheckbox
                                            label="ظل ناعم"
                                            checked={config.shadowEnabled}
                                            onChange={(v) =>
                                                setConfig((prev) => ({ ...prev, shadowEnabled: v }))
                                            }
                                        />
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <input
                                        ref={logoInputRef}
                                        type="file"
                                        accept="image/png,image/webp,image/svg+xml"
                                        className="hidden"
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) void handleLogoUpload(f);
                                            e.target.value = '';
                                        }}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => logoInputRef.current?.click()}
                                        className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border-subtle bg-surface-base p-4 text-xs font-bold text-text-primary hover:border-brand-primary cursor-pointer"
                                    >
                                        <Upload className="w-4 h-4 text-brand-primary" />
                                        <span>
                                            {logoAsset
                                                ? `تغيير الشعار (${logoAsset.name})`
                                                : 'اختر ملف شعار PNG شفاف'}
                                        </span>
                                    </button>
                                    {logoAsset && (
                                        <div className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-base px-3 py-2 text-xs">
                                            <span className="font-bold text-text-primary truncate">
                                                {logoAsset.name} ({logoAsset.width}×{logoAsset.height})
                                            </span>
                                            <button
                                                type="button"
                                                disabled={processing}
                                                aria-label="إزالة الشعار"
                                                onClick={() => {
                                                    if (processing) return;
                                                    const urlToRelease =
                                                        logoAssetRef.current?.objectUrl ?? logoAsset.objectUrl;
                                                    logoAssetRef.current = null;
                                                    setLogoAsset(null);
                                                    releaseUrl(urlToRelease);
                                                }}
                                                className="text-rose-600 dark:text-rose-400 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </section>

                        {/* Placement: 9-Point Anchor vs Diagonal Tiled */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-4">
                            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                                <button
                                    type="button"
                                    onClick={() =>
                                        setConfig((prev) => ({ ...prev, mode: 'anchor' }))
                                    }
                                    className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                        config.mode === 'anchor'
                                            ? 'bg-brand-primary text-white shadow-sm'
                                            : 'text-text-muted hover:text-text-primary'
                                    }`}
                                >
                                    موضع محدد (9 نقاط)
                                </button>
                                <button
                                    type="button"
                                    data-testid="watermark-tiled-tab"
                                    onClick={() =>
                                        setConfig((prev) => ({
                                            ...prev,
                                            mode: 'tiled',
                                            angleDeg: prev.angleDeg === 0 ? -30 : prev.angleDeg,
                                        }))
                                    }
                                    className={`py-2 rounded-lg text-xs font-bold cursor-pointer ${
                                        config.mode === 'tiled'
                                            ? 'bg-brand-primary text-white shadow-sm'
                                            : 'text-text-muted hover:text-text-primary'
                                    }`}
                                >
                                    تكرار قطري مبلّط
                                </button>
                            </div>

                            {config.mode === 'anchor' ? (
                                <div className="space-y-2">
                                    <span className="text-xs font-semibold text-text-muted block">
                                        اختر نقطة التثبيت على الصورة:
                                    </span>
                                    {/* dir="ltr" ensures visual top-left matches top-left anchor 1:1 */}
                                    <div
                                        dir="ltr"
                                        className="grid grid-cols-3 gap-2 max-w-[210px] mx-auto"
                                    >
                                        {WATERMARK_ANCHORS.map((anc) => (
                                            <button
                                                key={anc.id}
                                                type="button"
                                                title={anc.labelAr}
                                                aria-label={anc.labelAr}
                                                onClick={() =>
                                                    setConfig((prev) => ({
                                                        ...prev,
                                                        anchor: anc.id,
                                                    }))
                                                }
                                                className={`h-10 rounded-xl border flex items-center justify-center transition-all cursor-pointer ${
                                                    config.anchor === anc.id
                                                        ? 'bg-brand-primary text-white border-brand-primary shadow-sm'
                                                        : 'bg-surface-base text-text-muted border-border-subtle hover:border-brand-primary/50'
                                                }`}
                                            >
                                                <span className="w-2.5 h-2.5 rounded-full bg-current" />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>التباعد بين التكرارات</span>
                                        <span dir="ltr">{config.tileSpacing.toFixed(1)}x</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={1.2}
                                        max={4}
                                        step={0.1}
                                        value={config.tileSpacing}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                tileSpacing: Number(e.target.value),
                                            }))
                                        }
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>
                            )}

                            {/* Sliders */}
                            <div className="space-y-3">
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>الشفافية (Opacity)</span>
                                        <span dir="ltr">{Math.round(config.opacity * 100)}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={5}
                                        max={100}
                                        value={Math.round(config.opacity * 100)}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                opacity: Number(e.target.value) / 100,
                                            }))
                                        }
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>الحجم النسبي</span>
                                        <span dir="ltr">{config.sizePct}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={5}
                                        max={60}
                                        value={config.sizePct}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                sizePct: Number(e.target.value),
                                            }))
                                        }
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>زاوية الميلان</span>
                                        <span dir="ltr">{config.angleDeg}°</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={-60}
                                        max={60}
                                        value={config.angleDeg}
                                        onChange={(e) =>
                                            setConfig((prev) => ({
                                                ...prev,
                                                angleDeg: Number(e.target.value),
                                            }))
                                        }
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                {config.mode === 'anchor' && (
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-xs font-semibold text-text-muted">
                                            <span>الهامش عن الحافة</span>
                                            <span dir="ltr">{config.marginPct}%</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={2}
                                            max={15}
                                            value={config.marginPct}
                                            onChange={(e) =>
                                                setConfig((prev) => ({
                                                    ...prev,
                                                    marginPct: Number(e.target.value),
                                                }))
                                            }
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Format & Batch Apply */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                                {(
                                    [
                                        { id: 'image/png', label: 'PNG' },
                                        { id: 'image/webp', label: 'WebP' },
                                        { id: 'image/jpeg', label: 'JPG' },
                                    ] as const
                                ).map((fmt) => (
                                    <button
                                        key={fmt.id}
                                        type="button"
                                        onClick={() => setOutputFormat(fmt.id)}
                                        className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                            outputFormat === fmt.id
                                                ? 'bg-brand-primary text-white'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        {fmt.label}
                                    </button>
                                ))}
                            </div>

                            {outputFormat !== 'image/png' && (
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>جودة الضغط</span>
                                        <span dir="ltr">{qualityPct}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={50}
                                        max={100}
                                        value={qualityPct}
                                        onChange={(e) => setQualityPct(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>
                            )}

                            <ToolButton
                                type="button"
                                variant="primary"
                                size="md"
                                className="w-full"
                                data-testid="watermark-apply-all"
                                disabled={processing}
                                onClick={handleApplyAll}
                            >
                                {processing ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        <span>{progressText || 'جاري المعالجة...'}</span>
                                    </>
                                ) : (
                                    <>
                                        <Stamp className="w-4 h-4" />
                                        <span>تطبيق على جميع الصور ({items.length})</span>
                                    </>
                                )}
                            </ToolButton>
                        </section>
                    </div>
                </div>
            )}
        </div>
    );
}
