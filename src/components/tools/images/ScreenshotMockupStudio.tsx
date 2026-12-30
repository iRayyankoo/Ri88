"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Clipboard,
    Download,
    Frame,
    Loader2,
    Monitor,
    RefreshCw,
    ShieldCheck,
    Sliders,
} from 'lucide-react';
import { toast } from 'sonner';
import { ImageDropzone } from './ImageDropzone';
import { ToolButton, ToolInput } from '../ToolUi';
import { buildOutputFilename, formatFileSize, type ImageOutputFormat } from '@/lib/tools/media';
import {
    MOCKUP_ASPECT_PRESETS,
    MOCKUP_BG_PRESETS,
    computeMockupLayout,
    renderMockupToCanvas,
    type MockupAspectPresetId,
    type MockupBackgroundKind,
    type MockupFrameType,
    type MockupRenderOptions,
} from '@/lib/tools/imageMockup';

interface LoadedMockupImage {
    fileName: string;
    objectUrl: string;
    element: HTMLImageElement;
    width: number;
    height: number;
}

const FRAME_OPTIONS: ReadonlyArray<{ id: MockupFrameType; labelAr: string }> = [
    { id: 'macos-dark', labelAr: 'macOS داكن' },
    { id: 'macos-light', labelAr: 'macOS فاتح' },
    { id: 'windows', labelAr: 'Windows' },
    { id: 'phone-frame', labelAr: 'إطار هاتف' },
    { id: 'glass-border', labelAr: 'إطار زجاجي' },
    { id: 'none', labelAr: 'بدون إطار' },
];

function loadImageElementFromFile(file: File): Promise<LoadedMockupImage> {
    return new Promise((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
            resolve({
                fileName: file.name || 'screenshot.png',
                objectUrl,
                element: img,
                width: img.naturalWidth || img.width || 1,
                height: img.naturalHeight || img.height || 1,
            });
        };
        img.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            reject(new Error('تعذر قراءة الصورة المختارة'));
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
                    reject(new Error('تعذر إنشاء صورة الموك أب'));
                    return;
                }
                resolve(blob);
            },
            format,
            format === 'image/png' ? undefined : quality
        );
    });
}

export function ScreenshotMockupStudio() {
    const [loaded, setLoaded] = useState<LoadedMockupImage | null>(null);
    const [aspectId, setAspectId] = useState<MockupAspectPresetId>('16:9');
    const [frame, setFrame] = useState<MockupFrameType>('macos-dark');
    const [urlText, setUrlText] = useState('https://www.ri88.org');
    const [padding, setPadding] = useState(72);
    const [borderRadius, setBorderRadius] = useState(16);
    const [shadowIntensity, setShadowIntensity] = useState(55);

    const [bgPresetId, setBgPresetId] = useState<string>('ocean-teal');
    const [customBgMode, setCustomBgMode] = useState(false);
    const [customBgKind, setCustomBgKind] = useState<MockupBackgroundKind>('gradient');
    const [customStart, setCustomStart] = useState('#0D9488');
    const [customEnd, setCustomEnd] = useState('#1E3A8A');
    const [customAngle, setCustomAngle] = useState(135);

    const [exportScale, setExportScale] = useState<1 | 2>(2);
    const [exportFormat, setExportFormat] = useState<'image/png' | 'image/webp'>('image/png');
    const [exporting, setExporting] = useState(false);

    const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const urlsRef = useRef<Set<string>>(new Set());
    const loadSeqRef = useRef(0);
    const activeUrlRef = useRef<string | null>(null);

    const releaseObjectUrl = useCallback((url: string) => {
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

    const handleLoadFiles = useCallback(
        async (files: File[]) => {
            const file = files[0];
            if (!file) return;
            const seq = ++loadSeqRef.current;
            try {
                const decoded = await loadImageElementFromFile(file);
                if (loadSeqRef.current !== seq) {
                    URL.revokeObjectURL(decoded.objectUrl);
                    return;
                }
                const prevUrl = activeUrlRef.current;
                urlsRef.current.add(decoded.objectUrl);
                activeUrlRef.current = decoded.objectUrl;
                setLoaded(decoded);
                if (prevUrl) releaseObjectUrl(prevUrl);
                toast.success(`تم تحميل لقطة الشاشة (${decoded.width}×${decoded.height})`);
            } catch (err) {
                if (loadSeqRef.current !== seq) return;
                toast.error(err instanceof Error ? err.message : 'تعذر تحميل الصورة');
            }
        },
        [releaseObjectUrl]
    );

    // Single paste-listener rule: attach window paste ONLY while ImageDropzone is unmounted (loaded !== null)
    useEffect(() => {
        if (!loaded) return;
        const onPaste = (event: ClipboardEvent) => {
            const items = event.clipboardData?.items;
            if (!items) return;
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item.kind === 'file' && item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file) {
                        void handleLoadFiles([file]);
                        return;
                    }
                }
            }
        };
        window.addEventListener('paste', onPaste);
        return () => window.removeEventListener('paste', onPaste);
    }, [loaded, handleLoadFiles]);

    const renderOptions = useMemo<MockupRenderOptions>(() => {
        if (customBgMode) {
            return {
                aspectId,
                frame,
                urlText,
                padding,
                borderRadius,
                shadowIntensity,
                scale: exportScale,
                background: {
                    kind: customBgKind,
                    colorStart: customStart,
                    colorEnd: customEnd,
                    angleDeg: customAngle,
                },
            };
        }
        const preset =
            MOCKUP_BG_PRESETS.find((p) => p.id === bgPresetId) ?? MOCKUP_BG_PRESETS[1];
        const colors = preset.colors;
        return {
            aspectId,
            frame,
            urlText,
            padding,
            borderRadius,
            shadowIntensity,
            scale: exportScale,
            background: {
                kind: preset.kind,
                colorStart: colors[0],
                colorMid: colors.length === 3 ? colors[1] : undefined,
                colorEnd: colors[colors.length - 1],
                angleDeg: preset.angleDeg,
            },
        };
    }, [
        aspectId,
        bgPresetId,
        borderRadius,
        customAngle,
        customBgKind,
        customBgMode,
        customEnd,
        customStart,
        exportScale,
        frame,
        padding,
        shadowIntensity,
        urlText,
    ]);

    const layout = useMemo(() => {
        if (!loaded) return null;
        return computeMockupLayout({
            imgWidth: loaded.width,
            imgHeight: loaded.height,
            aspectId: renderOptions.aspectId,
            padding: renderOptions.padding,
            frame: renderOptions.frame,
            borderRadius: renderOptions.borderRadius,
            scale: renderOptions.scale,
        });
    }, [loaded, renderOptions]);

    // Render live preview canvas (1x logical for instant responsiveness)
    useEffect(() => {
        if (!loaded || !previewCanvasRef.current) return;
        renderMockupToCanvas(
            previewCanvasRef.current,
            loaded.element,
            loaded.width,
            loaded.height,
            { ...renderOptions, scale: 1 }
        );
    }, [loaded, renderOptions]);

    const handleExport = async () => {
        if (!loaded || exporting) return;
        setExporting(true);
        try {
            const offscreen = document.createElement('canvas');
            renderMockupToCanvas(
                offscreen,
                loaded.element,
                loaded.width,
                loaded.height,
                renderOptions
            );
            const blob = await canvasToBlobAsync(offscreen, exportFormat, 0.92);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            try {
                link.href = url;
                link.download = buildOutputFilename(loaded.fileName, exportFormat, 'mockup');
                document.body.appendChild(link);
                link.click();
            } finally {
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            }
            toast.success(
                `تم تصدير الموك أب (${offscreen.width}×${offscreen.height} • ${formatFileSize(blob.size)})`
            );
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر تصدير الموك أب');
        } finally {
            setExporting(false);
        }
    };

    const showUrlField =
        frame === 'macos-dark' || frame === 'macos-light' || frame === 'windows';

    return (
        <div className="space-y-6" dir="rtl">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2.5 text-sm font-bold">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>تجميل لقطات الشاشة محلياً 100% — يدعم اللصق الفوري من الحافظة Ctrl+V</span>
                </div>
                <span className="text-xs font-semibold opacity-85">تصدير PNG و WebP بدقة 2x Retina</span>
            </div>

            {!loaded ? (
                <ImageDropzone
                    multiple={false}
                    maxSizeMB={25}
                    onFiles={handleLoadFiles}
                    title="اسحب وأفلت لقطة الشاشة هنا، أو الصقها مباشرة بـ Ctrl+V"
                    subtitle="جهّز لقطات شاشة احترافية لمنصات X و LinkedIn و Instagram بإطارات macOS و Windows والهاتف"
                />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Preview Panel */}
                    <div className="lg:col-span-7 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-surface-raised px-4 py-2.5">
                            <div className="flex items-center gap-2 text-xs font-bold text-text-primary">
                                <Monitor className="w-4 h-4 text-brand-primary" />
                                <span dir="ltr">
                                    {layout
                                        ? `${layout.canvasWidth}×${layout.canvasHeight} • ${layout.scale}x → ${layout.exportWidth}×${layout.exportHeight} px`
                                        : ''}
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) void handleLoadFiles([file]);
                                        e.target.value = '';
                                    }}
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border-subtle bg-surface-base text-xs font-bold text-text-primary hover:border-brand-primary cursor-pointer"
                                >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                    <span>استبدال الصورة</span>
                                </button>
                                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-text-muted">
                                    <Clipboard className="w-3.5 h-3.5" />
                                    <span>Ctrl+V للصق صورة جديدة</span>
                                </span>
                            </div>
                        </div>

                        <div className="flex items-center justify-center rounded-2xl border border-border-subtle bg-surface-base p-4 min-h-[340px]">
                            <canvas
                                ref={previewCanvasRef}
                                data-testid="mockup-preview-canvas"
                                className="max-h-[520px] max-w-full w-auto h-auto rounded-xl shadow-lg"
                            />
                        </div>

                        {/* Export Bar */}
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-raised p-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <div className="inline-flex rounded-xl border border-border-subtle bg-surface-base p-1">
                                    {(['image/png', 'image/webp'] as const).map((fmt) => (
                                        <button
                                            key={fmt}
                                            type="button"
                                            onClick={() => setExportFormat(fmt)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                exportFormat === fmt
                                                    ? 'bg-brand-primary text-white'
                                                    : 'text-text-muted hover:text-text-primary'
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
                                            onClick={() => setExportScale(sc)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                exportScale === sc
                                                    ? 'bg-brand-primary text-white'
                                                    : 'text-text-muted hover:text-text-primary'
                                            }`}
                                        >
                                            {sc}x {sc === 2 ? 'HiDPI' : ''}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <ToolButton
                                type="button"
                                variant="iridescent"
                                size="md"
                                data-testid="mockup-export-btn"
                                disabled={exporting}
                                onClick={handleExport}
                            >
                                {exporting ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Download className="w-4 h-4" />
                                )}
                                <span>تحميل الموك أب</span>
                            </ToolButton>
                        </div>
                    </div>

                    {/* Controls Panel */}
                    <div className="lg:col-span-5 space-y-4">
                        {/* Frame Selector */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                            <h3 className="font-bold text-text-primary text-sm flex items-center gap-2">
                                <Frame className="w-4 h-4 text-brand-primary" />
                                <span>إطار النافذة / الجهاز</span>
                            </h3>
                            <div className="grid grid-cols-3 gap-2">
                                {FRAME_OPTIONS.map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setFrame(opt.id)}
                                        className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                            frame === opt.id
                                                ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                                : 'border-border-subtle bg-surface-base text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        {opt.labelAr}
                                    </button>
                                ))}
                            </div>

                            {showUrlField && (
                                <div className="space-y-1">
                                    <label className="text-xs font-semibold text-text-muted">
                                        شريط العنوان (اختياري)
                                    </label>
                                    <ToolInput
                                        dir="ltr"
                                        value={urlText}
                                        onChange={(e) => setUrlText(e.target.value)}
                                        placeholder="https://www.ri88.org"
                                    />
                                </div>
                            )}
                        </section>

                        {/* Aspect Ratio Presets */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                            <h3 className="font-bold text-text-primary text-sm">
                                نسبة الأبعاد للمنصات
                            </h3>
                            <div className="grid grid-cols-3 gap-2">
                                {MOCKUP_ASPECT_PRESETS.map((preset) => (
                                    <button
                                        key={preset.id}
                                        type="button"
                                        onClick={() => setAspectId(preset.id)}
                                        className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                                            aspectId === preset.id
                                                ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                                : 'border-border-subtle bg-surface-base text-text-primary hover:border-brand-primary/40'
                                        }`}
                                    >
                                        <div className="text-xs font-bold" dir="ltr">
                                            {preset.labelAr}
                                        </div>
                                        <div className="text-[10px] text-text-muted truncate">
                                            {preset.platformAr}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </section>

                        {/* Background Presets + Custom */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="font-bold text-text-primary text-sm">
                                    الخلفية ({MOCKUP_BG_PRESETS.length} نمط جاهز)
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setCustomBgMode((prev) => !prev)}
                                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                                        customBgMode
                                            ? 'border-brand-primary bg-brand-primary text-white'
                                            : 'border-border-subtle bg-surface-base text-text-muted hover:text-text-primary'
                                    }`}
                                >
                                    {customBgMode ? 'ألوان مخصصة ✓' : 'لون مخصص'}
                                </button>
                            </div>

                            <div className="grid grid-cols-7 gap-2">
                                {MOCKUP_BG_PRESETS.map((preset) => {
                                    const cssBg =
                                        preset.kind === 'solid'
                                            ? preset.colors[0]
                                            : `linear-gradient(${preset.angleDeg}deg, ${preset.colors.join(', ')})`;
                                    const selected = !customBgMode && bgPresetId === preset.id;
                                    return (
                                        <button
                                            key={preset.id}
                                            type="button"
                                            title={preset.labelAr}
                                            aria-label={preset.labelAr}
                                            onClick={() => {
                                                setCustomBgMode(false);
                                                setBgPresetId(preset.id);
                                            }}
                                            className={`h-8 rounded-lg border transition-transform cursor-pointer ${
                                                selected
                                                    ? 'ring-2 ring-brand-primary scale-105 border-white'
                                                    : 'border-border-strong hover:scale-105'
                                            }`}
                                            style={{ background: cssBg }}
                                        />
                                    );
                                })}
                            </div>

                            {customBgMode && (
                                <div className="rounded-xl border border-border-subtle bg-surface-base p-3 space-y-3">
                                    <div className="flex items-center gap-2">
                                        {(['gradient', 'solid'] as const).map((k) => (
                                            <button
                                                key={k}
                                                type="button"
                                                onClick={() => setCustomBgKind(k)}
                                                className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                    customBgKind === k
                                                        ? 'bg-brand-primary text-white'
                                                        : 'bg-surface-raised text-text-muted'
                                                }`}
                                            >
                                                {k === 'gradient' ? 'تدرج لوني' : 'لون موحد'}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <label className="flex items-center gap-2 text-xs font-semibold text-text-muted">
                                            <span>{customBgKind === 'gradient' ? 'البداية' : 'اللون'}</span>
                                            <input
                                                type="color"
                                                value={customStart}
                                                onChange={(e) => setCustomStart(e.target.value)}
                                                className="w-8 h-8 rounded-lg border border-border-subtle cursor-pointer"
                                            />
                                        </label>
                                        {customBgKind === 'gradient' && (
                                            <label className="flex items-center gap-2 text-xs font-semibold text-text-muted">
                                                <span>النهاية</span>
                                                <input
                                                    type="color"
                                                    value={customEnd}
                                                    onChange={(e) => setCustomEnd(e.target.value)}
                                                    className="w-8 h-8 rounded-lg border border-border-subtle cursor-pointer"
                                                />
                                            </label>
                                        )}
                                    </div>
                                    {customBgKind === 'gradient' && (
                                        <div className="space-y-1">
                                            <div className="flex justify-between text-xs font-semibold text-text-muted">
                                                <span>زاوية التدرج</span>
                                                <span dir="ltr">{customAngle}°</span>
                                            </div>
                                            <input
                                                type="range"
                                                min={0}
                                                max={360}
                                                value={customAngle}
                                                onChange={(e) => setCustomAngle(Number(e.target.value))}
                                                className="w-full accent-brand-primary cursor-pointer"
                                            />
                                        </div>
                                    )}
                                </div>
                            )}
                        </section>

                        {/* Sliders: Padding, Radius, Shadow */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                            <h3 className="font-bold text-text-primary text-sm flex items-center gap-2">
                                <Sliders className="w-4 h-4 text-brand-primary" />
                                <span>الهوامش والزوايا والظل</span>
                            </h3>

                            <div className="space-y-1">
                                <div className="flex justify-between text-xs font-semibold text-text-muted">
                                    <span>الهوامش (Padding)</span>
                                    <span dir="ltr">{padding} px</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={200}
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

                            <div className="space-y-1">
                                <div className="flex justify-between text-xs font-semibold text-text-muted">
                                    <span>شدة الظل</span>
                                    <span dir="ltr">{shadowIntensity}%</span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    value={shadowIntensity}
                                    onChange={(e) => setShadowIntensity(Number(e.target.value))}
                                    className="w-full accent-brand-primary cursor-pointer"
                                />
                            </div>
                        </section>
                    </div>
                </div>
            )}
        </div>
    );
}
