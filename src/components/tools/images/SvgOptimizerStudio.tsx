"use client";

import React, { useMemo, useRef, useState } from 'react';
import {
    AlertTriangle,
    Code2,
    Copy,
    Download,
    FileImage,
    Loader2,
    Lock,
    RotateCcw,
    ShieldAlert,
    ShieldCheck,
    Sparkles,
    Trash2,
    Unlock,
    Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import { ToolButton, ToolCheckbox, ToolInput, ToolTextarea } from '../ToolUi';
import { formatFileSize } from '@/lib/tools/media';
import {
    SVG_SAMPLE_PRESETS,
    applySvgEdits,
    optimizeSvg,
    rasterizeSvgToBlob,
    sanitizeSvg,
    scopeSvgStylesForPreview,
    utf8ByteLength,
    type SvgOptimizeOptions,
} from '@/lib/tools/svgOptimizer';

type PreviewBgMode = 'checker-light' | 'checker-dark' | 'white' | 'dark';

const CHECKER_LIGHT_STYLE: React.CSSProperties = {
    backgroundColor: '#F8FAFC',
    backgroundImage:
        'linear-gradient(45deg, #E2E8F0 25%, transparent 25%), linear-gradient(-45deg, #E2E8F0 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #E2E8F0 75%), linear-gradient(-45deg, transparent 75%, #E2E8F0 75%)',
    backgroundSize: '20px 20px',
    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
};

const CHECKER_DARK_STYLE: React.CSSProperties = {
    backgroundColor: '#0F172A',
    backgroundImage:
        'linear-gradient(45deg, #1E293B 25%, transparent 25%), linear-gradient(-45deg, #1E293B 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #1E293B 75%), linear-gradient(-45deg, transparent 75%, #1E293B 75%)',
    backgroundSize: '20px 20px',
    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
};

export function SvgOptimizerStudio() {
    const [rawSvg, setRawSvg] = useState<string>(SVG_SAMPLE_PRESETS[0].svg);
    const [filename, setFilename] = useState<string>(SVG_SAMPLE_PRESETS[0].filename);
    const [options, setOptions] = useState<SvgOptimizeOptions>({
        sanitize: true,
        removeXmlDeclaration: true,
        removeComments: true,
        removeMetadata: true,
        removeTitleDesc: false,
        removeEditorData: true,
        removeEmptyContainers: true,
        collapseWhitespace: true,
        precision: 2,
    });

    // Optional dimension & color overrides (cleared directly inside input event handlers — zero setState in useEffect)
    const [overrideWidth, setOverrideWidth] = useState<string>('');
    const [overrideHeight, setOverrideHeight] = useState<string>('');
    const [aspectLocked, setAspectLocked] = useState<boolean>(true);
    const [fillEnabled, setFillEnabled] = useState<boolean>(false);
    const [fillColor, setFillColor] = useState<string>('#0D9488');
    const [strokeEnabled, setStrokeEnabled] = useState<boolean>(false);
    const [strokeColor, setStrokeColor] = useState<string>('#0F172A');

    const [previewBg, setPreviewBg] = useState<PreviewBgMode>('checker-light');
    const [exportScale, setExportScale] = useState<1 | 2 | 3 | 4>(2);
    const [exportFormat, setExportFormat] = useState<'image/png' | 'image/webp'>('image/png');
    const [exporting, setExporting] = useState<boolean>(false);
    const [showOutputCode, setShowOutputCode] = useState<boolean>(true);

    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const optimizedResult = useMemo(() => optimizeSvg(rawSvg, options), [rawSvg, options]);

    const parsedOverrideW = useMemo(() => {
        const n = Number(overrideWidth);
        return overrideWidth.trim() !== '' && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
    }, [overrideWidth]);

    const parsedOverrideH = useMemo(() => {
        const n = Number(overrideHeight);
        return overrideHeight.trim() !== '' && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined;
    }, [overrideHeight]);

    const editedSvg = useMemo(() => {
        if (!optimizedResult.valid || !optimizedResult.svg) return '';
        return applySvgEdits(optimizedResult.svg, {
            width: parsedOverrideW,
            height: parsedOverrideH,
            fillOverride: fillEnabled ? fillColor : null,
            strokeOverride: strokeEnabled ? strokeColor : null,
        });
    }, [
        optimizedResult,
        parsedOverrideW,
        parsedOverrideH,
        fillEnabled,
        fillColor,
        strokeEnabled,
        strokeColor,
    ]);

    const finalMetrics = useMemo(() => {
        const beforeBytes = optimizedResult.metrics.beforeBytes;
        const afterBytes = utf8ByteLength(editedSvg);
        const savedBytes = beforeBytes - afterBytes;
        const percentSaved =
            beforeBytes > 0 ? Number(((savedBytes / beforeBytes) * 100).toFixed(1)) : 0;
        return { beforeBytes, afterBytes, savedBytes, percentSaved };
    }, [optimizedResult.metrics.beforeBytes, editedSvg]);

    const scopedPreviewSvg = useMemo(
        () => scopeSvgStylesForPreview(sanitizeSvg(editedSvg)),
        [editedSvg]
    );

    const displayWidth =
        overrideWidth !== '' ? overrideWidth : String(Math.round(optimizedResult.dimensions.width));
    const displayHeight =
        overrideHeight !== ''
            ? overrideHeight
            : String(Math.round(optimizedResult.dimensions.height));

    const effectiveExportBaseW = parsedOverrideW ?? Math.round(optimizedResult.dimensions.width);
    const effectiveExportBaseH = parsedOverrideH ?? Math.round(optimizedResult.dimensions.height);

    const resetEdits = () => {
        setOverrideWidth('');
        setOverrideHeight('');
        setFillEnabled(false);
        setStrokeEnabled(false);
    };

    const loadNewSvgContent = (svgCode: string, nextFilename: string) => {
        setRawSvg(svgCode);
        setFilename(nextFilename);
        resetEdits();
    };

    const handleSvgFile = async (file: File) => {
        if (file.size > 5 * 1024 * 1024) {
            toast.error('حجم ملف SVG يتجاوز 5 ميجابايت');
            return;
        }
        const isSvgExt = file.name.toLowerCase().endsWith('.svg');
        const isSvgMime = file.type === 'image/svg+xml' || file.type === 'text/xml' || file.type === '';
        if (!isSvgExt && !isSvgMime) {
            toast.error('يرجى اختيار ملف SVG صالح بامتداد .svg');
            return;
        }
        try {
            const text = await file.text();
            if (!/<svg\b/i.test(text)) {
                toast.error('الملف لا يحتوي على كود SVG صالح');
                return;
            }
            loadNewSvgContent(text, file.name);
            toast.success(`تم تحميل ${file.name} بنجاح`);
        } catch {
            toast.error('تعذر قراءة ملف SVG');
        }
    };

    const handleWidthChange = (val: string) => {
        setOverrideWidth(val);
        const numW = Number(val);
        if (aspectLocked && val.trim() !== '' && Number.isFinite(numW) && numW > 0) {
            const nextH = Math.max(1, Math.round(numW / optimizedResult.dimensions.aspectRatio));
            setOverrideHeight(String(nextH));
        }
    };

    const handleHeightChange = (val: string) => {
        setOverrideHeight(val);
        const numH = Number(val);
        if (aspectLocked && val.trim() !== '' && Number.isFinite(numH) && numH > 0) {
            const nextW = Math.max(1, Math.round(numH * optimizedResult.dimensions.aspectRatio));
            setOverrideWidth(String(nextW));
        }
    };

    const handleCopySvg = async () => {
        if (!editedSvg) return;
        try {
            await navigator.clipboard.writeText(editedSvg);
            toast.success('تم نسخ كود SVG المضغوط');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const handleDownloadSvg = () => {
        if (!editedSvg) return;
        const blob = new Blob([editedSvg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        try {
            a.href = url;
            const base = filename.replace(/\.svg$/i, '') || 'optimized';
            a.download = `${base}.min.svg`;
            document.body.appendChild(a);
            a.click();
        } finally {
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        }
        toast.success(`تم تحميل SVG المضغوط (${formatFileSize(blob.size)})`);
    };

    const handleDownloadRaster = async () => {
        if (!editedSvg || exporting) return;
        setExporting(true);
        try {
            const result = await rasterizeSvgToBlob(editedSvg, {
                scale: exportScale,
                format: exportFormat,
                quality: 0.92,
                width: effectiveExportBaseW,
                height: effectiveExportBaseH,
            });
            const url = URL.createObjectURL(result.blob);
            const a = document.createElement('a');
            try {
                a.href = url;
                const base = filename.replace(/\.svg$/i, '') || 'vector';
                const ext = result.mimeType === 'image/webp' ? 'webp' : 'png';
                a.download = `${base}-${exportScale}x.${ext}`;
                document.body.appendChild(a);
                a.click();
            } finally {
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            }
            toast.success(
                `تم التصدير (${result.width}×${result.height} • ${formatFileSize(result.blob.size)})`
            );
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر تحويل SVG إلى صورة');
        } finally {
            setExporting(false);
        }
    };

    const previewBgStyle: React.CSSProperties =
        previewBg === 'checker-light'
            ? CHECKER_LIGHT_STYLE
            : previewBg === 'checker-dark'
              ? CHECKER_DARK_STYLE
              : previewBg === 'white'
                ? { backgroundColor: '#FFFFFF' }
                : { backgroundColor: '#0F172A' };

    return (
        <div className="space-y-6" dir="rtl">
            {/* Security & Privacy Badge */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2.5 text-sm font-bold">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>تعقيم أمني صارم ضد XSS عبر DOMPurify — معالجة محلية 100% داخل متصفحك</span>
                </div>
                {optimizedResult.removedThreats > 0 && (
                    <span
                        data-testid="svg-threats-badge"
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-200 text-xs font-bold"
                    >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>تم تحييد {optimizedResult.removedThreats} عنصر/سمة خطرة تلقائياً</span>
                    </span>
                )}
            </div>

            {/* File Drop & Built-in Samples Bar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                        e.preventDefault();
                        const file = e.dataTransfer.files?.[0];
                        if (file) void handleSvgFile(file);
                    }}
                    className="lg:col-span-5 flex items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-border-subtle bg-surface-raised p-4 hover:border-brand-primary/50 transition-all"
                >
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".svg,image/svg+xml"
                        data-testid="svg-file-input"
                        className="hidden"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleSvgFile(f);
                            e.target.value = '';
                        }}
                    />
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                            <Upload className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-sm font-bold text-text-primary truncate">
                                رفع ملف SVG (حتى 5MB)
                            </p>
                            <p className="text-xs text-text-muted truncate" dir="ltr">
                                {filename}
                            </p>
                        </div>
                    </div>
                    <ToolButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                    >
                        اختيار ملف
                    </ToolButton>
                </div>

                <div className="lg:col-span-7 flex flex-wrap items-center gap-2 rounded-2xl border border-border-subtle bg-surface-raised p-4">
                    <span className="text-xs font-bold text-text-muted flex items-center gap-1 ml-1">
                        <Sparkles className="w-3.5 h-3.5 text-brand-primary" />
                        <span>نماذج جاهزة:</span>
                    </span>
                    {SVG_SAMPLE_PRESETS.map((preset) => (
                        <button
                            key={preset.id}
                            type="button"
                            onClick={() => loadNewSvgContent(preset.svg, preset.filename)}
                            className="px-3 py-1.5 rounded-xl border border-border-subtle bg-surface-base text-xs font-bold text-text-primary hover:border-brand-primary transition-all cursor-pointer"
                        >
                            {preset.labelAr}
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={() => loadNewSvgContent('', 'custom.svg')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border-subtle bg-surface-base text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer mr-auto"
                    >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>مسح</span>
                    </button>
                </div>
            </div>

            {/* Byte Savings Metrics Strip */}
            <div
                data-testid="svg-metrics"
                className="grid grid-cols-1 sm:grid-cols-3 gap-3"
            >
                <div className="rounded-2xl border border-border-subtle bg-surface-raised px-4 py-3">
                    <p className="text-xs font-semibold text-text-muted">الحجم الأصلي (UTF-8)</p>
                    <p className="text-lg font-extrabold text-text-primary mt-0.5" dir="ltr">
                        {formatFileSize(finalMetrics.beforeBytes)}{' '}
                        <span className="text-xs font-semibold text-text-muted">
                            ({finalMetrics.beforeBytes} B)
                        </span>
                    </p>
                </div>
                <div className="rounded-2xl border border-border-subtle bg-surface-raised px-4 py-3">
                    <p className="text-xs font-semibold text-text-muted">الحجم بعد التحسين</p>
                    <p className="text-lg font-extrabold text-brand-primary mt-0.5" dir="ltr">
                        {formatFileSize(finalMetrics.afterBytes)}{' '}
                        <span className="text-xs font-semibold text-text-muted">
                            ({finalMetrics.afterBytes} B)
                        </span>
                    </p>
                </div>
                <div className="rounded-2xl border border-border-subtle bg-surface-raised px-4 py-3 flex items-center justify-between">
                    <div>
                        <p className="text-xs font-semibold text-text-muted">نسبة التوفير</p>
                        <p className="text-lg font-extrabold text-text-primary mt-0.5" dir="ltr">
                            {finalMetrics.savedBytes >= 0
                                ? formatFileSize(finalMetrics.savedBytes)
                                : `+${formatFileSize(Math.abs(finalMetrics.savedBytes))}`}
                        </p>
                    </div>
                    <span
                        data-testid="svg-savings-badge"
                        dir="ltr"
                        className={`px-3 py-1 rounded-full text-sm font-extrabold ${
                            finalMetrics.savedBytes > 0
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-surface-base text-text-muted border border-border-subtle'
                        }`}
                    >
                        {finalMetrics.savedBytes > 0
                            ? `-${finalMetrics.percentSaved}%`
                            : `${finalMetrics.percentSaved}%`}
                    </span>
                </div>
            </div>

            {/* Main 2-Column Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Preview & Export Column */}
                <div className="lg:col-span-7 space-y-4">
                    <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-bold text-text-primary">
                                المعاينة الحية المعقّمة
                            </h3>
                            <div className="flex items-center gap-1.5">
                                {(
                                    [
                                        { id: 'checker-light', label: 'شفاف فاتح' },
                                        { id: 'checker-dark', label: 'شفاف داكن' },
                                        { id: 'white', label: 'أبيض' },
                                        { id: 'dark', label: 'داكن' },
                                    ] as const
                                ).map((bg) => (
                                    <button
                                        key={bg.id}
                                        type="button"
                                        onClick={() => setPreviewBg(bg.id)}
                                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold cursor-pointer ${
                                            previewBg === bg.id
                                                ? 'border-brand-primary bg-brand-primary text-white'
                                                : 'border-border-subtle bg-surface-base text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        {bg.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {!optimizedResult.valid ? (
                            <div
                                role="alert"
                                className="flex items-center gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm font-bold text-rose-700 dark:text-rose-300"
                            >
                                <AlertTriangle className="w-5 h-5 shrink-0" />
                                <span>{optimizedResult.errorAr}</span>
                            </div>
                        ) : (
                            <div
                                style={previewBgStyle}
                                className="flex items-center justify-center rounded-xl border border-border-subtle p-6 min-h-[260px] overflow-hidden"
                            >
                                <div
                                    data-testid="svg-preview"
                                    data-svg-preview-scope="ri88-svg"
                                    className="flex items-center justify-center max-w-full [&>svg]:max-w-full [&>svg]:max-h-[300px] [&>svg]:w-auto [&>svg]:h-auto"
                                    dangerouslySetInnerHTML={{ __html: scopedPreviewSvg }}
                                />
                            </div>
                        )}
                    </section>

                    {/* Raw SVG Code Editor & Output Toggle */}
                    <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                        <div className="flex items-center justify-between">
                            <label
                                htmlFor="svg-code-editor"
                                className="text-sm font-bold text-text-primary flex items-center gap-1.5"
                            >
                                <Code2 className="w-4 h-4 text-brand-primary" />
                                <span>كود SVG المدخل</span>
                            </label>
                            <button
                                type="button"
                                onClick={() => setShowOutputCode((prev) => !prev)}
                                className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                            >
                                {showOutputCode ? 'إخفاء الكود المضغوط' : 'عرض الكود المضغوط'}
                            </button>
                        </div>

                        <ToolTextarea
                            id="svg-code-editor"
                            dir="ltr"
                            data-testid="svg-code-input"
                            value={rawSvg}
                            onChange={(e) => {
                                setRawSvg(e.target.value);
                                resetEdits();
                            }}
                            placeholder="<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>...</svg>"
                            className="font-mono text-xs min-h-[180px] resize-y"
                        />

                        {showOutputCode && editedSvg && (
                            <div className="space-y-1.5">
                                <span className="text-xs font-bold text-text-muted block">
                                    كود SVG الناتج (المعقّم والمضغوط):
                                </span>
                                <pre
                                    dir="ltr"
                                    data-testid="svg-output-code"
                                    className="rounded-xl border border-border-subtle bg-surface-base p-3 text-[11px] font-mono text-text-primary overflow-x-auto max-h-[180px] whitespace-pre-wrap break-all"
                                >
                                    {editedSvg}
                                </pre>
                            </div>
                        )}
                    </section>
                </div>

                {/* Controls & Export Column */}
                <div className="lg:col-span-5 space-y-4">
                    {/* Optimization Controls */}
                    <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                        <h3 className="text-sm font-bold text-text-primary">خيارات التنظيف والضغط</h3>

                        <div className="grid grid-cols-1 gap-2">
                            <ToolCheckbox
                                label="إزالة التعليقات وإعلان XML/DOCTYPE"
                                checked={Boolean(options.removeComments)}
                                onChange={(checked) =>
                                    setOptions((prev) => ({
                                        ...prev,
                                        removeComments: checked,
                                        removeXmlDeclaration: checked,
                                    }))
                                }
                            />
                            <ToolCheckbox
                                label="إزالة بيانات المحررات (Inkscape/Sketch/metadata)"
                                checked={Boolean(options.removeEditorData)}
                                onChange={(checked) =>
                                    setOptions((prev) => ({
                                        ...prev,
                                        removeEditorData: checked,
                                        removeMetadata: checked,
                                    }))
                                }
                            />
                            <ToolCheckbox
                                label="إزالة الحاويات الفارغة (<g> و <defs>)"
                                checked={Boolean(options.removeEmptyContainers)}
                                onChange={(checked) =>
                                    setOptions((prev) => ({
                                        ...prev,
                                        removeEmptyContainers: checked,
                                    }))
                                }
                            />
                            <ToolCheckbox
                                label="ضغط المسافات الزائدة (مع حماية <text>)"
                                checked={Boolean(options.collapseWhitespace)}
                                onChange={(checked) =>
                                    setOptions((prev) => ({
                                        ...prev,
                                        collapseWhitespace: checked,
                                    }))
                                }
                            />
                            <ToolCheckbox
                                label="إزالة وسوم <title> و <desc>"
                                checked={Boolean(options.removeTitleDesc)}
                                onChange={(checked) =>
                                    setOptions((prev) => ({
                                        ...prev,
                                        removeTitleDesc: checked,
                                    }))
                                }
                            />
                        </div>

                        <div className="space-y-1.5 pt-1">
                            <div className="flex justify-between text-xs font-semibold text-text-muted">
                                <span>دقة الأرقام العشرية (Precision)</span>
                                <span dir="ltr">{options.precision ?? 2} خانات</span>
                            </div>
                            <div
                                data-testid="svg-precision"
                                className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle"
                            >
                                {([1, 2, 3, 4] as const).map((p) => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() =>
                                            setOptions((prev) => ({ ...prev, precision: p }))
                                        }
                                        className={`py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                            (options.precision ?? 2) === p
                                                ? 'bg-brand-primary text-white'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        {p}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </section>

                    {/* Dimensions & Color Overrides */}
                    <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-text-primary">
                                تعديل الأبعاد والألوان
                            </h3>
                            <button
                                type="button"
                                onClick={resetEdits}
                                className="inline-flex items-center gap-1 text-xs font-bold text-text-muted hover:text-brand-primary cursor-pointer"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>إعادة تعيين</span>
                            </button>
                        </div>

                        <div className="flex items-end gap-2">
                            <div className="flex-1 space-y-1">
                                <label className="text-xs font-semibold text-text-muted">
                                    العرض (px)
                                </label>
                                <ToolInput
                                    type="number"
                                    min={1}
                                    max={8192}
                                    dir="ltr"
                                    value={displayWidth}
                                    onChange={(e) => handleWidthChange(e.target.value)}
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => setAspectLocked((prev) => !prev)}
                                title={aspectLocked ? 'فك قفل النسبة' : 'قفل نسبة الأبعاد'}
                                aria-label={aspectLocked ? 'فك قفل النسبة' : 'قفل نسبة الأبعاد'}
                                className={`h-11 sm:h-12 px-3 rounded-xl border flex items-center justify-center cursor-pointer ${
                                    aspectLocked
                                        ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                        : 'border-border-subtle bg-surface-base text-text-muted'
                                }`}
                            >
                                {aspectLocked ? (
                                    <Lock className="w-4 h-4" />
                                ) : (
                                    <Unlock className="w-4 h-4" />
                                )}
                            </button>
                            <div className="flex-1 space-y-1">
                                <label className="text-xs font-semibold text-text-muted">
                                    الارتفاع (px)
                                </label>
                                <ToolInput
                                    type="number"
                                    min={1}
                                    max={8192}
                                    dir="ltr"
                                    value={displayHeight}
                                    onChange={(e) => handleHeightChange(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-1">
                            <div className="rounded-xl border border-border-subtle bg-surface-base p-2.5 space-y-2">
                                <label className="flex items-center gap-2 text-xs font-bold text-text-primary cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={fillEnabled}
                                        onChange={(e) => setFillEnabled(e.target.checked)}
                                        className="accent-brand-primary"
                                    />
                                    <span>توحيد لون التعبئة</span>
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="color"
                                        value={fillColor}
                                        disabled={!fillEnabled}
                                        onChange={(e) => setFillColor(e.target.value)}
                                        aria-label="لون التعبئة"
                                        className="w-8 h-8 rounded border border-border-subtle disabled:opacity-40 cursor-pointer"
                                    />
                                    <span className="text-xs font-mono text-text-muted" dir="ltr">
                                        {fillColor.toUpperCase()}
                                    </span>
                                </div>
                            </div>

                            <div className="rounded-xl border border-border-subtle bg-surface-base p-2.5 space-y-2">
                                <label className="flex items-center gap-2 text-xs font-bold text-text-primary cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={strokeEnabled}
                                        onChange={(e) => setStrokeEnabled(e.target.checked)}
                                        className="accent-brand-primary"
                                    />
                                    <span>توحيد لون الحدود</span>
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="color"
                                        value={strokeColor}
                                        disabled={!strokeEnabled}
                                        onChange={(e) => setStrokeColor(e.target.value)}
                                        aria-label="لون الحدود"
                                        className="w-8 h-8 rounded border border-border-subtle disabled:opacity-40 cursor-pointer"
                                    />
                                    <span className="text-xs font-mono text-text-muted" dir="ltr">
                                        {strokeColor.toUpperCase()}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Export SVG & Rasterize 1x-4x */}
                    <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-4">
                        <h3 className="text-sm font-bold text-text-primary">التصدير والتحويل</h3>

                        <div className="grid grid-cols-2 gap-2">
                            <ToolButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                data-testid="svg-copy-btn"
                                disabled={!optimizedResult.valid}
                                onClick={handleCopySvg}
                            >
                                <Copy className="w-4 h-4" />
                                <span>نسخ الكود</span>
                            </ToolButton>
                            <ToolButton
                                type="button"
                                variant="primary"
                                size="sm"
                                data-testid="svg-download-svg"
                                disabled={!optimizedResult.valid}
                                onClick={handleDownloadSvg}
                            >
                                <Download className="w-4 h-4" />
                                <span>تحميل .svg</span>
                            </ToolButton>
                        </div>

                        <hr className="border-border-subtle" />

                        <div className="space-y-3">
                            <div className="flex items-center justify-between text-xs font-semibold text-text-muted">
                                <span>تحويل إلى صورة نقطية</span>
                                <span dir="ltr">
                                    {effectiveExportBaseW * exportScale} ×{' '}
                                    {effectiveExportBaseH * exportScale} px
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="inline-flex rounded-xl border border-border-subtle bg-surface-base p-1">
                                    {(['image/png', 'image/webp'] as const).map((fmt) => (
                                        <button
                                            key={fmt}
                                            type="button"
                                            onClick={() => setExportFormat(fmt)}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                exportFormat === fmt
                                                    ? 'bg-brand-primary text-white'
                                                    : 'text-text-muted'
                                            }`}
                                        >
                                            {fmt === 'image/png' ? 'PNG' : 'WebP'}
                                        </button>
                                    ))}
                                </div>

                                <div className="inline-flex flex-1 rounded-xl border border-border-subtle bg-surface-base p-1">
                                    {([1, 2, 3, 4] as const).map((sc) => (
                                        <button
                                            key={sc}
                                            type="button"
                                            onClick={() => setExportScale(sc)}
                                            className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                                exportScale === sc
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
                                data-testid="svg-download-raster"
                                disabled={!optimizedResult.valid || exporting}
                                onClick={handleDownloadRaster}
                            >
                                {exporting ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <FileImage className="w-4 h-4" />
                                )}
                                <span>
                                    تحميل صورة {exportFormat === 'image/png' ? 'PNG' : 'WebP'} ({exportScale}x)
                                </span>
                            </ToolButton>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}
