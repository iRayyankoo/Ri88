"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ToolButton, ToolCheckbox, ToolInput } from '../ToolUi';
import { ImageDropzone } from './ImageDropzone';
import {
    computeContainDrawRect,
    computeCoverDrawRect,
    getExtensionForFormat,
    SOCIAL_CROP_PRESETS,
    type ImageOutputFormat,
    type SocialPreset,
} from '@/lib/tools/media';
import { Download, Grid3X3, Move, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

export interface SocialImageCropperProps {
    defaultMode?: 'social' | 'crop';
}

type PlatformFilter = 'all' | SocialPreset['platform'];
type FitMode = 'cover' | 'contain';
type BackdropMode = 'blur' | 'solid' | 'transparent';

const PLATFORM_TABS: ReadonlyArray<{ id: PlatformFilter; label: string }> = [
    { id: 'all', label: 'الكل' },
    { id: 'snapchat', label: 'سناب شات' },
    { id: 'instagram', label: 'إنستغرام' },
    { id: 'x', label: 'إكس (X)' },
    { id: 'linkedin', label: 'لينكدإن' },
    { id: 'tiktok', label: 'تيك توك' },
    { id: 'youtube', label: 'يوتيوب' },
    { id: 'custom', label: 'مخصص' },
];

const emptySubscribe = () => () => {};

function getUrlPresetParam(): string | null {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('preset');
}

export function SocialImageCropper({ defaultMode = 'social' }: SocialImageCropperProps) {
    const urlPresetParam = useSyncExternalStore(emptySubscribe, getUrlPresetParam, () => null);
    const urlPreset = useMemo(
        () => (urlPresetParam ? SOCIAL_CROP_PRESETS.find((p) => p.id === urlPresetParam) ?? null : null),
        [urlPresetParam]
    );
    const [customPlatformFilter, setCustomPlatformFilter] = useState<PlatformFilter | null>(null);
    const [customSelectedPresetId, setCustomSelectedPresetId] = useState<string | null>(null);
    const platformFilter: PlatformFilter =
        customPlatformFilter ?? urlPreset?.platform ?? (defaultMode === 'crop' ? 'custom' : 'all');
    const selectedPresetId: string =
        customSelectedPresetId ?? urlPreset?.id ?? (defaultMode === 'crop' ? 'custom' : SOCIAL_CROP_PRESETS[0].id);
    const [customWidth, setCustomWidth] = useState<number>(1080);
    const [customHeight, setCustomHeight] = useState<number>(1080);

    const [fitMode, setFitMode] = useState<FitMode>('cover');
    const [backdropMode, setBackdropMode] = useState<BackdropMode>('blur');
    const [blurPx, setBlurPx] = useState<number>(24);
    const [solidBg, setSolidBg] = useState<string>('#0F172A');
    const [paddingPct, setPaddingPct] = useState<number>(6);
    const [addShadow, setAddShadow] = useState<boolean>(true);

    const [zoom, setZoom] = useState<number>(1);
    const [offsetX, setOffsetX] = useState<number>(0);
    const [offsetY, setOffsetY] = useState<number>(0);
    const [showGrid, setShowGrid] = useState<boolean>(true);

    const [format, setFormat] = useState<ImageOutputFormat>('image/png');
    const [qualityPct, setQualityPct] = useState<number>(92);

    const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
    const [sourceName, setSourceName] = useState<string>('');
    const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const objectUrlRef = useRef<string | null>(null);
    const dragRef = useRef<{ active: boolean; startX: number; startY: number; origOX: number; origOY: number }>({
        active: false,
        startX: 0,
        startY: 0,
        origOX: 0,
        origOY: 0,
    });

    // Cleanup Object URL on unmount
    useEffect(() => {
        return () => {
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = null;
            }
        };
    }, []);

    const activeDimensions = useMemo(() => {
        if (selectedPresetId === 'custom') {
            return {
                id: 'custom',
                label: 'مقاس مخصص',
                width: Math.min(4096, Math.max(64, Math.round(customWidth || 1080))),
                height: Math.min(4096, Math.max(64, Math.round(customHeight || 1080))),
            };
        }
        const preset =
            SOCIAL_CROP_PRESETS.find((p) => p.id === selectedPresetId) ?? SOCIAL_CROP_PRESETS[0];
        return {
            id: preset.id,
            label: `${preset.platformAr} — ${preset.labelAr}`,
            width: preset.width,
            height: preset.height,
        };
    }, [customHeight, customWidth, selectedPresetId]);

    const visiblePresets = useMemo(() => {
        if (platformFilter === 'custom') return [];
        if (platformFilter === 'all') return SOCIAL_CROP_PRESETS;
        return SOCIAL_CROP_PRESETS.filter((p) => p.platform === platformFilter);
    }, [platformFilter]);

    const renderScene = useCallback(
        (canvas: HTMLCanvasElement, targetW: number, targetH: number, withPreviewGrid: boolean) => {
            canvas.width = targetW;
            canvas.height = targetH;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            ctx.clearRect(0, 0, targetW, targetH);

            if (!loadedImg) {
                ctx.fillStyle = '#1E293B';
                ctx.fillRect(0, 0, targetW, targetH);
                return;
            }

            const imgW = loadedImg.naturalWidth || loadedImg.width;
            const imgH = loadedImg.naturalHeight || loadedImg.height;

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';

            if (fitMode === 'cover') {
                if (format === 'image/jpeg') {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, targetW, targetH);
                }
                const rect = computeCoverDrawRect(imgW, imgH, targetW, targetH, zoom, offsetX, offsetY);
                ctx.drawImage(loadedImg, rect.dx, rect.dy, rect.dw, rect.dh);
            } else {
                // Fit / Contain mode with Blur, Solid, or Transparent backdrop
                const effectiveBackdrop: BackdropMode =
                    backdropMode === 'transparent' && format === 'image/jpeg' ? 'solid' : backdropMode;

                if (effectiveBackdrop === 'blur') {
                    const bgRect = computeCoverDrawRect(imgW, imgH, targetW, targetH, 1.15, 0, 0);
                    ctx.save();
                    const scaledBlur = Math.max(2, Math.round((blurPx * targetW) / 600));
                    ctx.filter = `blur(${scaledBlur}px)`;
                    ctx.drawImage(loadedImg, bgRect.dx, bgRect.dy, bgRect.dw, bgRect.dh);
                    ctx.restore();
                    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
                    ctx.fillRect(0, 0, targetW, targetH);
                } else if (effectiveBackdrop === 'solid') {
                    ctx.fillStyle = solidBg;
                    ctx.fillRect(0, 0, targetW, targetH);
                }

                const rect = computeContainDrawRect(imgW, imgH, targetW, targetH, paddingPct / 100);
                ctx.save();
                if (addShadow && paddingPct > 0) {
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
                    ctx.shadowBlur = Math.max(12, Math.round(targetW * 0.03));
                    ctx.shadowOffsetY = Math.round(targetH * 0.01);
                }
                ctx.drawImage(loadedImg, rect.dx, rect.dy, rect.dw, rect.dh);
                ctx.restore();
            }

            if (withPreviewGrid && showGrid) {
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
                ctx.lineWidth = Math.max(1, targetW / 400);
                ctx.setLineDash([6, 6]);
                for (let k = 1; k <= 2; k++) {
                    const vx = (targetW * k) / 3;
                    const hy = (targetH * k) / 3;
                    ctx.beginPath();
                    ctx.moveTo(vx, 0);
                    ctx.lineTo(vx, targetH);
                    ctx.stroke();
                    ctx.beginPath();
                    ctx.moveTo(0, hy);
                    ctx.lineTo(targetW, hy);
                    ctx.stroke();
                }
                ctx.restore();
            }
        },
        [addShadow, backdropMode, blurPx, fitMode, format, loadedImg, offsetX, offsetY, paddingPct, showGrid, solidBg, zoom]
    );

    // Re-render live preview canvas
    useEffect(() => {
        const canvas = previewCanvasRef.current;
        if (!canvas || !loadedImg) return;
        const maxPreviewSide = 560;
        const scale = Math.min(1, maxPreviewSide / Math.max(activeDimensions.width, activeDimensions.height));
        const pw = Math.max(120, Math.round(activeDimensions.width * scale));
        const ph = Math.max(120, Math.round(activeDimensions.height * scale));
        renderScene(canvas, pw, ph, true);
    }, [activeDimensions.height, activeDimensions.width, loadedImg, renderScene]);

    const handleFileSelected = useCallback((files: File[]) => {
        const file = files[0];
        if (!file) return;
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
        }
        const url = URL.createObjectURL(file);
        objectUrlRef.current = url;
        const img = new Image();
        img.onload = () => {
            setLoadedImg(img);
            setSourceName(file.name);
            setZoom(1);
            setOffsetX(0);
            setOffsetY(0);
        };
        img.onerror = () => {
            toast.error('تعذر تحميل الصورة');
        };
        img.src = url;
    }, []);

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (fitMode !== 'cover' || !loadedImg) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origOX: offsetX,
            origOY: offsetY,
        };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!dragRef.current.active || fitMode !== 'cover') return;
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dx = ((e.clientX - dragRef.current.startX) / rect.width) * 2;
        const dy = ((e.clientY - dragRef.current.startY) / rect.height) * 2;
        setOffsetX(Math.max(-1, Math.min(1, Number((dragRef.current.origOX + dx).toFixed(3)))));
        setOffsetY(Math.max(-1, Math.min(1, Number((dragRef.current.origOY + dy).toFixed(3)))));
    };

    const handlePointerUp = () => {
        dragRef.current.active = false;
    };

    const handleExport = () => {
        if (!loadedImg) return;
        const offscreen = document.createElement('canvas');
        renderScene(offscreen, activeDimensions.width, activeDimensions.height, false);
        const ext = getExtensionForFormat(format);
        offscreen.toBlob(
            (blob) => {
                if (!blob) {
                    toast.error('تعذر تصدير الصورة');
                    return;
                }
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `${activeDimensions.id}_${activeDimensions.width}x${activeDimensions.height}.${ext}`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
                toast.success(`تم التصدير بدقة ${activeDimensions.width}×${activeDimensions.height} px`);
            },
            format,
            format === 'image/png' ? undefined : qualityPct / 100
        );
    };

    return (
        <div className="space-y-6">
            {/* Platform Filter Chips */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                    {PLATFORM_TABS.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => {
                                setCustomPlatformFilter(tab.id);
                                if (tab.id === 'custom') {
                                    setCustomSelectedPresetId('custom');
                                } else if (tab.id !== 'all') {
                                    const first = SOCIAL_CROP_PRESETS.find((p) => p.platform === tab.id);
                                    if (first) setCustomSelectedPresetId(first.id);
                                }
                            }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                platformFilter === tab.id
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* Preset Cards */}
                {platformFilter !== 'custom' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {visiblePresets.map((preset) => {
                            const active = selectedPresetId === preset.id;
                            return (
                                <button
                                    key={preset.id}
                                    type="button"
                                    onClick={() => setCustomSelectedPresetId(preset.id)}
                                    className={`text-right p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                        active
                                            ? 'bg-brand-primary/10 border-brand-primary text-text-primary shadow-sm'
                                            : 'bg-surface-raised border-border-subtle text-text-primary hover:border-brand-primary/40'
                                    }`}
                                >
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-brand-primary">{preset.platformAr}</div>
                                        <div className="text-xs font-bold truncate">{preset.labelAr}</div>
                                    </div>
                                    <div className="text-left shrink-0" dir="ltr">
                                        <div className="text-xs font-mono font-bold">
                                            {preset.width}×{preset.height}
                                        </div>
                                        <div className="text-[11px] text-text-muted">{preset.aspectLabel}</div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">العرض (px)</label>
                            <ToolInput
                                type="number"
                                min={64}
                                max={4096}
                                value={customWidth}
                                onChange={(e) => setCustomWidth(Number(e.target.value))}
                                dir="ltr"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">الارتفاع (px)</label>
                            <ToolInput
                                type="number"
                                min={64}
                                max={4096}
                                value={customHeight}
                                onChange={(e) => setCustomHeight(Number(e.target.value))}
                                dir="ltr"
                            />
                        </div>
                    </div>
                )}
            </div>

            {!loadedImg ? (
                <ImageDropzone
                    onFiles={handleFileSelected}
                    title="ارفع الصورة لقصّها وتجهيزها بمقاسات السوشيال ميديا الدقيقة"
                />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Interactive Canvas Preview */}
                    <div className="lg:col-span-7 bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-text-primary truncate max-w-[60%]">
                                {activeDimensions.label}
                            </span>
                            <span
                                className="px-2.5 py-1 rounded-lg bg-brand-primary/10 text-brand-primary font-mono font-bold"
                                dir="ltr"
                            >
                                {activeDimensions.width} × {activeDimensions.height} px
                            </span>
                        </div>

                        <div className="flex items-center justify-center bg-surface-raised border border-border-subtle rounded-xl p-3 overflow-hidden min-h-[280px]">
                            <canvas
                                ref={previewCanvasRef}
                                onPointerDown={handlePointerDown}
                                onPointerMove={handlePointerMove}
                                onPointerUp={handlePointerUp}
                                onPointerCancel={handlePointerUp}
                                className={`max-w-full max-h-[460px] rounded-lg shadow-md border border-border-subtle touch-none ${
                                    fitMode === 'cover' ? 'cursor-grab active:cursor-grabbing' : ''
                                }`}
                            />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                            <span className="flex items-center gap-1.5">
                                <Move className="w-3.5 h-3.5 text-brand-primary" />
                                {fitMode === 'cover'
                                    ? 'اسحب الصورة داخل الإطار لضبط موضع القص بدقة'
                                    : `الصورة الأصلية: ${sourceName}`}
                            </span>
                            <button
                                type="button"
                                onClick={() => setLoadedImg(null)}
                                className="text-brand-primary font-bold hover:underline cursor-pointer"
                            >
                                تغيير الصورة
                            </button>
                        </div>
                    </div>

                    {/* Controls Panel */}
                    <div className="lg:col-span-5 bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-5">
                        {/* Mode Switcher */}
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setFitMode('cover')}
                                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    fitMode === 'cover'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                }`}
                            >
                                قص وملء الإطار (Cover)
                            </button>
                            <button
                                type="button"
                                onClick={() => setFitMode('contain')}
                                className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    fitMode === 'contain'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                }`}
                            >
                                احتواء مع خلفية (Fit)
                            </button>
                        </div>

                        {fitMode === 'cover' ? (
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <div className="flex justify-between text-xs font-bold">
                                        <span className="text-text-muted">التقريب (Zoom)</span>
                                        <span className="font-mono text-brand-primary" dir="ltr">
                                            {Math.round(zoom * 100)}%
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min={1}
                                        max={3}
                                        step={0.05}
                                        value={zoom}
                                        onChange={(e) => setZoom(Number(e.target.value))}
                                        aria-label="التقريب"
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-[11px] font-bold text-text-muted">
                                            <span>إزاحة أفقية X</span>
                                            <span dir="ltr">{Math.round(offsetX * 100)}%</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={-1}
                                            max={1}
                                            step={0.02}
                                            value={offsetX}
                                            onChange={(e) => setOffsetX(Number(e.target.value))}
                                            aria-label="إزاحة أفقية"
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-[11px] font-bold text-text-muted">
                                            <span>إزاحة عمودية Y</span>
                                            <span dir="ltr">{Math.round(offsetY * 100)}%</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={-1}
                                            max={1}
                                            step={0.02}
                                            value={offsetY}
                                            onChange={(e) => setOffsetY(Number(e.target.value))}
                                            aria-label="إزاحة عمودية"
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <ToolCheckbox
                                        label="شبكة الأثلاث (للمعاينة فقط)"
                                        checked={showGrid}
                                        onChange={setShowGrid}
                                    />
                                    <ToolButton
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                            setZoom(1);
                                            setOffsetX(0);
                                            setOffsetY(0);
                                        }}
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" />
                                        توسيط
                                    </ToolButton>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <div className="space-y-1.5">
                                    <span className="text-xs font-bold text-text-muted block">نوع الخلفية</span>
                                    <div className="grid grid-cols-3 gap-2">
                                        {(
                                            [
                                                { id: 'blur', label: 'تمويه ذكي' },
                                                { id: 'solid', label: 'لون موحد' },
                                                { id: 'transparent', label: 'شفاف' },
                                            ] as const
                                        ).map((opt) => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() => setBackdropMode(opt.id)}
                                                className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                                    backdropMode === opt.id
                                                        ? 'bg-brand-primary text-white border-brand-primary'
                                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {backdropMode === 'blur' && (
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-xs font-bold text-text-muted">
                                            <span>شدة التمويه</span>
                                            <span dir="ltr">{blurPx}px</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={4}
                                            max={48}
                                            value={blurPx}
                                            onChange={(e) => setBlurPx(Number(e.target.value))}
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>
                                )}

                                {backdropMode === 'solid' && (
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs font-bold text-text-muted">لون الخلفية:</span>
                                        <input
                                            type="color"
                                            value={solidBg}
                                            onChange={(e) => setSolidBg(e.target.value)}
                                            className="w-10 h-9 rounded-lg border border-border-subtle cursor-pointer"
                                        />
                                        <span className="text-xs font-mono text-text-primary" dir="ltr">
                                            {solidBg.toUpperCase()}
                                        </span>
                                    </div>
                                )}

                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-bold text-text-muted">
                                        <span>الهامش الداخلي</span>
                                        <span dir="ltr">{paddingPct}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={15}
                                        value={paddingPct}
                                        onChange={(e) => setPaddingPct(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <ToolCheckbox
                                    label="إضافة ظل ناعم خلف الصورة"
                                    checked={addShadow}
                                    onChange={setAddShadow}
                                />
                            </div>
                        )}

                        {/* Export Format */}
                        <div className="space-y-3 pt-4 border-t border-border-subtle">
                            <div className="grid grid-cols-3 gap-2">
                                {(
                                    [
                                        { id: 'image/png', label: 'PNG' },
                                        { id: 'image/jpeg', label: 'JPG' },
                                        { id: 'image/webp', label: 'WebP' },
                                    ] as const
                                ).map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setFormat(opt.id)}
                                        className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                            format === opt.id
                                                ? 'bg-brand-primary text-white border-brand-primary'
                                                : 'bg-surface-raised text-text-primary border-border-subtle'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>

                            {format !== 'image/png' && (
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-bold text-text-muted">
                                        <span>الجودة</span>
                                        <span dir="ltr">{qualityPct}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={10}
                                        max={100}
                                        step={2}
                                        value={qualityPct}
                                        onChange={(e) => setQualityPct(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>
                            )}

                            <ToolButton onClick={handleExport} variant="primary" className="w-full">
                                <Download className="w-4 h-4" />
                                تصدير بدقة {activeDimensions.width}×{activeDimensions.height} px
                            </ToolButton>
                        </div>
                    </div>
                </div>
            )}

            {/* Quick Hint */}
            <div className="flex items-center gap-2 text-xs text-text-muted">
                <Grid3X3 className="w-4 h-4 text-brand-primary shrink-0" />
                <span>تتم معالجة القص والتصدير بدقة البكسل الكاملة داخل متصفحك مباشرة دون رفع صورك لأي خادم.</span>
            </div>
        </div>
    );
}
