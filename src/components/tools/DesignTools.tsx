"use client";
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect } from './ToolUi';
import { ImageDropzone } from './images/ImageDropzone';
import {
    evaluateWcagContrast,
    exportPaletteCss,
    exportPaletteJson,
    exportPaletteTailwind,
    formatHex,
    generateBlobPath,
    generateGradientCSS,
    generateHarmoniousPalette,
    generateShadowCSS,
    parseHex,
    quantizeColors,
    rgbToCmyk,
    rgbToHsl,
    suggestAccessibleForeground,
    type HarmonyScheme,
} from '@/lib/tools/design';
import dynamic from 'next/dynamic';
import { ArrowLeftRight, Check, Copy, Download, Loader2, RefreshCw, Sparkles, X } from 'lucide-react';
import { toast } from 'sonner';

async function copyToClipboard(text: string, label = 'الكود') {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(`تم نسخ ${label}`);
    } catch {
        toast.error('تعذر النسخ إلى الحافظة');
    }
}

// ============================================================================
// 1. WCAG 2.1 Color Contrast Checker (design-contrast)
// ============================================================================

function ContrastChecker() {
    const [fg, setFg] = useState('#0F172A');
    const [bg, setBg] = useState('#F8FAFC');

    const wcag = useMemo(() => evaluateWcagContrast(fg, bg), [bg, fg]);
    const suggestions = useMemo(() => suggestAccessibleForeground(fg, bg), [bg, fg]);

    const fgRgb = useMemo(() => parseHex(fg) ?? { r: 15, g: 23, b: 42 }, [fg]);
    const fgHsl = useMemo(() => rgbToHsl(fgRgb), [fgRgb]);
    const fgCmyk = useMemo(() => rgbToCmyk(fgRgb), [fgRgb]);

    const swapColors = () => {
        setFg(bg);
        setBg(fg);
    };

    const badges = [
        { label: 'AA نص عادي (4.5:1)', pass: wcag.aaNormal },
        { label: 'AA نص كبير (3:1)', pass: wcag.aaLarge },
        { label: 'AAA نص عادي (7:1)', pass: wcag.aaaNormal },
        { label: 'AAA نص كبير (4.5:1)', pass: wcag.aaaLarge },
    ];

    return (
        <div className="space-y-6">
            {/* Color Pickers + Swap */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-end">
                    <div className="md:col-span-5 space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">لون النص (Foreground)</label>
                        <div className="flex items-center gap-2">
                            <input
                                type="color"
                                value={parseHex(fg) ? formatHex(parseHex(fg)!) : '#0F172A'}
                                onChange={(e) => setFg(e.target.value.toUpperCase())}
                                aria-label="لون النص"
                                className="w-12 h-11 rounded-xl border border-border-subtle cursor-pointer bg-transparent shrink-0"
                            />
                            <div className="flex-1">
                                <ToolInput
                                    value={fg}
                                    onChange={(e) => setFg(e.target.value)}
                                    dir="ltr"
                                    className="font-mono uppercase"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="md:col-span-1 flex justify-center">
                        <ToolButton
                            type="button"
                            variant="secondary"
                            size="md"
                            onClick={swapColors}
                            aria-label="عكس اللونين"
                            title="عكس اللونين"
                        >
                            <ArrowLeftRight className="w-4 h-4" />
                        </ToolButton>
                    </div>

                    <div className="md:col-span-5 space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">لون الخلفية (Background)</label>
                        <div className="flex items-center gap-2">
                            <input
                                type="color"
                                value={parseHex(bg) ? formatHex(parseHex(bg)!) : '#FFFFFF'}
                                onChange={(e) => setBg(e.target.value.toUpperCase())}
                                aria-label="لون الخلفية"
                                className="w-12 h-11 rounded-xl border border-border-subtle cursor-pointer bg-transparent shrink-0"
                            />
                            <div className="flex-1">
                                <ToolInput
                                    value={bg}
                                    onChange={(e) => setBg(e.target.value)}
                                    dir="ltr"
                                    className="font-mono uppercase"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Quick Color Space Chips */}
                <div className="flex flex-wrap gap-2 pt-2 border-t border-border-subtle text-xs font-mono" dir="ltr">
                    {[
                        `RGB(${fgRgb.r}, ${fgRgb.g}, ${fgRgb.b})`,
                        `HSL(${fgHsl.h}°, ${fgHsl.s}%, ${fgHsl.l}%)`,
                        `CMYK(${fgCmyk.c}%, ${fgCmyk.m}%, ${fgCmyk.y}%, ${fgCmyk.k}%)`,
                    ].map((chip) => (
                        <button
                            key={chip}
                            type="button"
                            onClick={() => copyToClipboard(chip, chip)}
                            className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-text-muted hover:text-text-primary cursor-pointer"
                        >
                            {chip}
                        </button>
                    ))}
                </div>
            </div>

            {/* Ratio + 4 WCAG 2.1 Badges */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-4 bg-surface-base border border-border-subtle rounded-2xl p-5 flex flex-col items-center justify-center text-center gap-2">
                    <span className="text-xs font-bold text-text-muted">نسبة التباين (WCAG 2.1)</span>
                    <div
                        className={`text-4xl font-mono font-black ${
                            wcag.aaaNormal
                                ? 'text-emerald-600'
                                : wcag.aaNormal
                                  ? 'text-brand-primary'
                                  : wcag.aaLarge
                                    ? 'text-amber-600'
                                    : 'text-red-500'
                        }`}
                        dir="ltr"
                    >
                        {wcag.ratio}:1
                    </div>
                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-surface-raised border border-border-subtle text-text-primary">
                        التقييم: {wcag.level}
                    </span>
                </div>

                <div className="lg:col-span-8 grid grid-cols-2 gap-3">
                    {badges.map((b) => (
                        <div
                            key={b.label}
                            className={`rounded-2xl p-4 border flex items-center justify-between gap-2 ${
                                b.pass
                                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
                                    : 'bg-red-500/10 border-red-500/30 text-red-500'
                            }`}
                        >
                            <span className="text-xs sm:text-sm font-bold">{b.label}</span>
                            <span className="w-7 h-7 rounded-full flex items-center justify-center bg-surface-raised shrink-0">
                                {b.pass ? <Check className="w-4 h-4" /> : <X className="w-4 h-4" />}
                            </span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Auto-Accessible Shade Suggestions */}
            {suggestions.length > 0 && (
                <div className="bg-surface-base border border-brand-primary/30 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-brand-primary">
                        <Sparkles className="w-4 h-4" />
                        <span>اقتراحات تلقائية لأقرب درجة لون متوافقة مع WCAG (اضغط للتطبيق فوراً):</span>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                        {suggestions.map((s) => (
                            <button
                                key={`${s.target}-${s.hex}`}
                                type="button"
                                onClick={() => setFg(s.hex)}
                                className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-surface-raised border border-border-subtle hover:border-brand-primary text-xs font-bold text-text-primary cursor-pointer"
                            >
                                <span
                                    className="w-5 h-5 rounded-md border border-border-subtle shrink-0"
                                    style={{ backgroundColor: s.hex }}
                                />
                                <span>
                                    تعديل تلقائي لـ {s.target}:{' '}
                                    <strong className="font-mono" dir="ltr">
                                        {s.hex}
                                    </strong>{' '}
                                    ({s.ratio}:1)
                                </span>
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Live Arabic & English Preview Card */}
            <div
                className="rounded-2xl border border-border-subtle p-6 sm:p-8 space-y-4 transition-colors"
                style={{ backgroundColor: parseHex(bg) ? formatHex(parseHex(bg)!) : '#FFFFFF', color: parseHex(fg) ? formatHex(parseHex(fg)!) : '#0F172A' }}
            >
                <h3 className="text-2xl font-extrabold">عنوان عربي كبير — Large Heading Preview</h3>
                <p className="text-base leading-relaxed">
                    نص عادي لاختبار سهولة القراءة والتباين البصري في الواجهات العربية الحديثة — Normal body copy readability check for WCAG 2.1 compliance.
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                    <span
                        className="px-4 py-1.5 rounded-xl text-xs font-bold border-2"
                        style={{ borderColor: parseHex(fg) ? formatHex(parseHex(fg)!) : '#0F172A' }}
                    >
                        عنصر واجهة وحدود (3:1 UI Component)
                    </span>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 2. Real Canvas Image Palette Extractor & Harmony Generator (design-palette)
// ============================================================================

const HARMONY_OPTIONS: ReadonlyArray<{ id: HarmonyScheme; label: string }> = [
    { id: 'complementary', label: 'مكمّلة (Complementary)' },
    { id: 'analogous', label: 'متجاورة (Analogous)' },
    { id: 'triadic', label: 'ثلاثية (Triadic)' },
    { id: 'split-complementary', label: 'مكمّلة منقسمة (Split)' },
    { id: 'monochromatic', label: 'أحادية اللون (Monochromatic)' },
];

function ColorPaletteExtractor() {
    const [tab, setTab] = useState<'image' | 'harmony'>('image');
    const [count, setCount] = useState<5 | 6 | 8>(6);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [extractedColors, setExtractedColors] = useState<string[]>([]);

    const [baseHex, setBaseHex] = useState('#0D9488');
    const [scheme, setScheme] = useState<HarmonyScheme>('analogous');
    const [exportFormat, setExportFormat] = useState<'css' | 'tailwind' | 'json'>('css');

    useEffect(() => {
        return () => {
            if (imagePreview) URL.revokeObjectURL(imagePreview);
        };
    }, [imagePreview]);

    const extractFromFile = useCallback(
        (file: File, targetCount: number) => {
            const url = URL.createObjectURL(file);
            setImagePreview(url);
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const size = 150;
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                if (!ctx) return;
                ctx.drawImage(img, 0, 0, size, size);
                const imgData = ctx.getImageData(0, 0, size, size).data;
                const palette = quantizeColors(imgData, targetCount);
                setExtractedColors(palette);
                toast.success(`تم استخراج ${palette.length} ألوان سائدة من الصورة`);
            };
            img.onerror = () => toast.error('تعذر تحليل الصورة');
            img.src = url;
        },
        []
    );

    const [lastFile, setLastFile] = useState<File | null>(null);

    const handleImageFiles = useCallback(
        (files: File[]) => {
            const f = files[0];
            if (!f) return;
            setLastFile(f);
            extractFromFile(f, count);
        },
        [count, extractFromFile]
    );

    const harmonyColors = useMemo(
        () => generateHarmoniousPalette(baseHex, scheme),
        [baseHex, scheme]
    );

    const activeColors = tab === 'image' ? extractedColors : harmonyColors;

    const exportCode = useMemo(() => {
        if (activeColors.length === 0) return '';
        if (exportFormat === 'tailwind') return exportPaletteTailwind(activeColors, 'ri88');
        if (exportFormat === 'json') return exportPaletteJson(activeColors);
        return exportPaletteCss(activeColors, 'palette');
    }, [activeColors, exportFormat]);

    const downloadExport = () => {
        if (!exportCode) return;
        const ext = exportFormat === 'json' ? 'json' : 'css';
        const blob = new Blob([exportCode], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ri88-palette.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <div className="space-y-6">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-surface-base border border-border-subtle rounded-2xl">
                <button
                    type="button"
                    onClick={() => setTab('image')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'image'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    استخراج الألوان من صورة (Canvas)
                </button>
                <button
                    type="button"
                    onClick={() => setTab('harmony')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'harmony'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    توليد لوحة ألوان متناسقة (Harmony)
                </button>
            </div>

            {tab === 'image' ? (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-base border border-border-subtle rounded-2xl p-3.5">
                        <span className="text-xs font-bold text-text-muted">عدد الألوان المستخرجة:</span>
                        <div className="flex gap-2">
                            {([5, 6, 8] as const).map((n) => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => {
                                        setCount(n);
                                        if (lastFile) extractFromFile(lastFile, n);
                                    }}
                                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                        count === n
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-raised text-text-primary border-border-subtle'
                                    }`}
                                >
                                    {n} ألوان
                                </button>
                            ))}
                        </div>
                    </div>

                    <ImageDropzone
                        compact={Boolean(imagePreview)}
                        onFiles={handleImageFiles}
                        title="ارفع أي صورة لاستخراج لوحة ألوانها الحقيقية عبر Canvas محلياً"
                    />

                    {imagePreview && (
                        <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex justify-center">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={imagePreview}
                                alt="Uploaded for palette extraction"
                                className="max-h-56 rounded-xl object-contain"
                            />
                        </div>
                    )}
                </div>
            ) : (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-2">
                            <input
                                type="color"
                                value={parseHex(baseHex) ? formatHex(parseHex(baseHex)!) : '#0D9488'}
                                onChange={(e) => setBaseHex(e.target.value.toUpperCase())}
                                aria-label="اللون الأساسي"
                                className="w-12 h-11 rounded-xl border border-border-subtle cursor-pointer bg-transparent"
                            />
                            <div className="w-36">
                                <ToolInput
                                    value={baseHex}
                                    onChange={(e) => setBaseHex(e.target.value)}
                                    dir="ltr"
                                    className="font-mono uppercase"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2 flex-1">
                            {HARMONY_OPTIONS.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setScheme(opt.id)}
                                    className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                        scheme === opt.id
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-raised text-text-primary border-border-subtle'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* Swatches Display + Export Panel */}
            {activeColors.length > 0 && (
                <div className="space-y-5">
                    {/* Continuous Color Bar */}
                    <div className="h-12 rounded-2xl overflow-hidden flex border border-border-subtle shadow-sm">
                        {activeColors.map((hex, i) => (
                            <div key={`${hex}-${i}`} className="flex-1" style={{ backgroundColor: hex }} />
                        ))}
                    </div>

                    {/* Interactive Swatch Cards */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                        {activeColors.map((hex, idx) => {
                            const rgb = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
                            const hsl = rgbToHsl(rgb);
                            return (
                                <button
                                    key={`${hex}-${idx}`}
                                    type="button"
                                    onClick={() => copyToClipboard(hex, hex)}
                                    className="group bg-surface-base border border-border-subtle hover:border-brand-primary rounded-2xl overflow-hidden text-left transition-all cursor-pointer"
                                    dir="ltr"
                                >
                                    <div className="h-20 w-full" style={{ backgroundColor: hex }} />
                                    <div className="p-2.5 space-y-0.5">
                                        <div className="text-xs font-mono font-bold text-text-primary flex items-center justify-between">
                                            <span>{hex}</span>
                                            <Copy className="w-3 h-3 text-text-muted group-hover:text-brand-primary" />
                                        </div>
                                        <div className="text-[10px] font-mono text-text-muted">
                                            rgb({rgb.r},{rgb.g},{rgb.b})
                                        </div>
                                        <div className="text-[10px] font-mono text-text-muted">
                                            hsl({hsl.h},{hsl.s}%,{hsl.l}%)
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Export Code Panel */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-surface-raised border-b border-border-subtle">
                            <div className="flex gap-1.5">
                                {(
                                    [
                                        { id: 'css', label: 'CSS Variables' },
                                        { id: 'tailwind', label: 'Tailwind v4' },
                                        { id: 'json', label: 'JSON' },
                                    ] as const
                                ).map((fmt) => (
                                    <button
                                        key={fmt.id}
                                        type="button"
                                        onClick={() => setExportFormat(fmt.id)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                            exportFormat === fmt.id
                                                ? 'bg-brand-primary text-white'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        {fmt.label}
                                    </button>
                                ))}
                            </div>
                            <div className="flex gap-2">
                                <ToolButton size="sm" variant="primary" onClick={() => copyToClipboard(exportCode, 'كود الألوان')}>
                                    <Copy className="w-3.5 h-3.5" />
                                    نسخ
                                </ToolButton>
                                <ToolButton size="sm" variant="secondary" onClick={downloadExport}>
                                    <Download className="w-3.5 h-3.5" />
                                    تحميل
                                </ToolButton>
                            </div>
                        </div>
                        <pre className="p-4 text-xs font-mono text-text-primary overflow-x-auto" dir="ltr">
                            {exportCode}
                        </pre>
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 3. CSS Gradient Generator (design-gradient)
// ============================================================================

const GRADIENT_PRESETS = [
    { label: 'Ri88 تيل', c1: '#0D9488', c2: '#2563EB', deg: 135 },
    { label: 'غروب دافئ', c1: '#F59E0B', c2: '#EC4899', deg: 120 },
    { label: 'ليل عميق', c1: '#1E293B', c2: '#4F46E5', deg: 160 },
    { label: 'زمردي نقي', c1: '#10B981', c2: '#06B6D4', deg: 90 },
];

function GradientGen() {
    const [c1, setC1] = useState('#0D9488');
    const [c2, setC2] = useState('#2563EB');
    const [useThird, setUseThird] = useState(false);
    const [c3, setC3] = useState('#7C3AED');
    const [deg, setDeg] = useState(135);
    const [type, setType] = useState<'linear' | 'radial' | 'conic'>('linear');

    const grad = generateGradientCSS(deg, c1, c2, useThird ? c3 : undefined, type);
    const cssRule = `background: ${grad};`;

    return (
        <div className="space-y-5">
            <div
                className="h-52 rounded-2xl border border-border-subtle shadow-sm transition-all"
                style={{ background: grad }}
            />

            <div className="flex flex-wrap gap-2">
                {GRADIENT_PRESETS.map((p) => (
                    <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                            setC1(p.c1);
                            setC2(p.c2);
                            setDeg(p.deg);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary cursor-pointer"
                    >
                        {p.label}
                    </button>
                ))}
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-text-muted block">نوع التدرج</label>
                        <ToolSelect
                            value={type}
                            onChange={(e) => setType(e.target.value as 'linear' | 'radial' | 'conic')}
                        >
                            <option value="linear">خطي (Linear)</option>
                            <option value="radial">دائري (Radial)</option>
                            <option value="conic">مخروطي (Conic)</option>
                        </ToolSelect>
                    </div>

                    {type !== 'radial' && (
                        <div className="space-y-1 sm:col-span-2">
                            <div className="flex justify-between text-xs font-bold">
                                <span className="text-text-muted">الزاوية</span>
                                <span className="font-mono text-brand-primary" dir="ltr">{deg}°</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={360}
                                value={deg}
                                onChange={(e) => setDeg(Number(e.target.value))}
                                className="w-full accent-brand-primary cursor-pointer"
                            />
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-4">
                    {[
                        { label: 'اللون 1', val: c1, set: setC1 },
                        { label: 'اللون 2', val: c2, set: setC2 },
                        ...(useThird ? [{ label: 'اللون 3', val: c3, set: setC3 }] : []),
                    ].map((item) => (
                        <label key={item.label} className="flex items-center gap-2 bg-surface-raised border border-border-subtle rounded-xl px-3 py-2 cursor-pointer">
                            <input
                                type="color"
                                value={item.val}
                                onChange={(e) => item.set(e.target.value.toUpperCase())}
                                className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                            />
                            <span className="text-xs font-bold text-text-primary">{item.label}</span>
                        </label>
                    ))}
                    <ToolCheckbox label="إضافة لون ثالث" checked={useThird} onChange={setUseThird} />
                </div>

                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-raised border border-border-subtle">
                    <code className="text-xs font-mono text-text-primary break-all" dir="ltr">
                        {cssRule}
                    </code>
                    <ToolButton size="sm" variant="primary" onClick={() => copyToClipboard(cssRule, 'كود التدرج')}>
                        <Copy className="w-3.5 h-3.5" />
                        نسخ
                    </ToolButton>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 4. CSS Box Shadow Generator (design-shadow)
// ============================================================================

function ShadowGen() {
    const [x, setX] = useState(0);
    const [y, setY] = useState(14);
    const [blur, setBlur] = useState(32);
    const [spread, setSpread] = useState(-4);
    const [color, setColor] = useState('#0F172A');
    const [opacity, setOpacity] = useState(0.22);
    const [inset, setInset] = useState(false);

    const shadow = generateShadowCSS(x, y, blur, spread, color, opacity, inset);
    const cssRule = `box-shadow: ${shadow};`;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                {[
                    { label: 'الإزاحة الأفقية (X)', val: x, set: setX, min: -60, max: 60 },
                    { label: 'الإزاحة العمودية (Y)', val: y, set: setY, min: -60, max: 60 },
                    { label: 'التمويه (Blur)', val: blur, set: setBlur, min: 0, max: 120 },
                    { label: 'الانتشار (Spread)', val: spread, set: setSpread, min: -40, max: 60 },
                ].map((ctrl) => (
                    <div key={ctrl.label} className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                            <span className="text-text-muted">{ctrl.label}</span>
                            <span className="font-mono text-brand-primary" dir="ltr">{ctrl.val}px</span>
                        </div>
                        <input
                            type="range"
                            min={ctrl.min}
                            max={ctrl.max}
                            value={ctrl.val}
                            onChange={(e) => ctrl.set(Number(e.target.value))}
                            className="w-full accent-brand-primary cursor-pointer"
                        />
                    </div>
                ))}

                <div className="space-y-1">
                    <div className="flex justify-between text-xs font-bold">
                        <span className="text-text-muted">الشفافية (Opacity)</span>
                        <span className="font-mono text-brand-primary" dir="ltr">{Math.round(opacity * 100)}%</span>
                    </div>
                    <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={opacity}
                        onChange={(e) => setOpacity(Number(e.target.value))}
                        className="w-full accent-brand-primary cursor-pointer"
                    />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-text-muted">
                        <span>لون الظل:</span>
                        <input
                            type="color"
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                            className="w-9 h-8 rounded border border-border-subtle cursor-pointer"
                        />
                    </label>
                    <ToolCheckbox label="ظل داخلي (inset)" checked={inset} onChange={setInset} />
                </div>
            </div>

            <div className="lg:col-span-6 space-y-4">
                <div className="bg-surface-base border border-border-subtle rounded-2xl h-64 flex items-center justify-center p-6">
                    <div
                        className="w-36 h-36 rounded-2xl bg-surface-raised border border-border-subtle flex items-center justify-center text-xs font-bold text-text-primary transition-all"
                        style={{ boxShadow: shadow }}
                    >
                        معاينة الظل
                    </div>
                </div>

                <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                    <code className="text-xs font-mono text-text-primary break-all" dir="ltr">
                        {cssRule}
                    </code>
                    <ToolButton size="sm" variant="primary" onClick={() => copyToClipboard(cssRule, 'كود الظل')}>
                        <Copy className="w-3.5 h-3.5" />
                        نسخ
                    </ToolButton>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 5. Glassmorphism Generator (design-glass)
// ============================================================================

function GlassGen() {
    const [blur, setBlur] = useState(16);
    const [opacity, setOpacity] = useState(0.2);
    const [tint, setTint] = useState('#FFFFFF');
    const [stageDark, setStageDark] = useState(true);

    const rgb = parseHex(tint) ?? { r: 255, g: 255, b: 255 };
    const css = `background: rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${opacity});\nbackdrop-filter: blur(${blur}px);\n-webkit-backdrop-filter: blur(${blur}px);\nborder: 1px solid rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.25);`;

    return (
        <div className="space-y-5">
            <div
                className="relative h-64 rounded-2xl overflow-hidden flex items-center justify-center p-6 border border-border-subtle"
                style={{
                    background: stageDark
                        ? 'linear-gradient(135deg, #0F172A, #0D9488, #1D4ED8)'
                        : 'linear-gradient(135deg, #E0F2FE, #CCFBF1, #FEF3C7)',
                }}
            >
                <div
                    className="w-72 p-6 rounded-2xl text-center font-bold shadow-lg"
                    style={{
                        background: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${opacity})`,
                        backdropFilter: `blur(${blur}px)`,
                        WebkitBackdropFilter: `blur(${blur}px)`,
                        border: `1px solid rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.28)`,
                        color: stageDark ? '#FFFFFF' : '#0F172A',
                    }}
                >
                    بطاقة زجاجية (Glassmorphism)
                </div>
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                            <span className="text-text-muted">الضبابية (Blur)</span>
                            <span className="font-mono text-brand-primary" dir="ltr">{blur}px</span>
                        </div>
                        <input
                            type="range"
                            min={0}
                            max={40}
                            value={blur}
                            onChange={(e) => setBlur(Number(e.target.value))}
                            className="w-full accent-brand-primary cursor-pointer"
                        />
                    </div>
                    <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                            <span className="text-text-muted">الشفافية (Opacity)</span>
                            <span className="font-mono text-brand-primary" dir="ltr">{Math.round(opacity * 100)}%</span>
                        </div>
                        <input
                            type="range"
                            min={0.04}
                            max={0.8}
                            step={0.02}
                            value={opacity}
                            onChange={(e) => setOpacity(Number(e.target.value))}
                            className="w-full accent-brand-primary cursor-pointer"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="flex items-center gap-2 text-xs font-bold text-text-muted">
                        <span>لون الزجاج:</span>
                        <input
                            type="color"
                            value={tint}
                            onChange={(e) => setTint(e.target.value)}
                            className="w-9 h-8 rounded border border-border-subtle cursor-pointer"
                        />
                    </label>
                    <ToolCheckbox label="خلفية معاينة داكنة" checked={stageDark} onChange={setStageDark} />
                </div>

                <div className="flex items-start justify-between gap-3 p-3.5 rounded-xl bg-surface-raised border border-border-subtle">
                    <pre className="text-xs font-mono text-text-primary whitespace-pre-wrap break-all" dir="ltr">
                        {css}
                    </pre>
                    <ToolButton size="sm" variant="primary" onClick={() => copyToClipboard(css, 'كود Glassmorphism')}>
                        <Copy className="w-3.5 h-3.5" />
                        نسخ
                    </ToolButton>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 6. Deterministic SVG Blob Generator (design-blob)
// ============================================================================

function BlobGen() {
    const [complexity, setComplexity] = useState(7);
    const [seed, setSeed] = useState(42);
    const [fillMode, setFillMode] = useState<'solid' | 'gradient'>('gradient');
    const [color1, setColor1] = useState('#0D9488');
    const [color2, setColor2] = useState('#2563EB');

    // Pure deterministic path (zero Math.random during render!)
    const pathD = useMemo(() => generateBlobPath(complexity, seed), [complexity, seed]);

    const svgCode = useMemo(() => {
        if (fillMode === 'gradient') {
            return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">\n  <defs>\n    <linearGradient id="blobGrad" x1="0%" y1="0%" x2="100%" y2="100%">\n      <stop offset="0%" stop-color="${color1}" />\n      <stop offset="100%" stop-color="${color2}" />\n    </linearGradient>\n  </defs>\n  <path fill="url(#blobGrad)" d="${pathD}" />\n</svg>`;
        }
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">\n  <path fill="${color1}" d="${pathD}" />\n</svg>`;
    }, [color1, color2, fillMode, pathD]);

    const downloadSvg = () => {
        const blob = new Blob([svgCode], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ri88-blob-${seed}.svg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success('تم تحميل ملف SVG');
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 bg-surface-base border border-border-subtle rounded-2xl p-6 flex items-center justify-center min-h-[280px]">
                <svg viewBox="0 0 200 200" className="w-60 h-60 drop-shadow-md">
                    {fillMode === 'gradient' && (
                        <defs>
                            <linearGradient id="previewBlobGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                                <stop offset="0%" stopColor={color1} />
                                <stop offset="100%" stopColor={color2} />
                            </linearGradient>
                        </defs>
                    )}
                    <path fill={fillMode === 'gradient' ? 'url(#previewBlobGrad)' : color1} d={pathD} />
                </svg>
            </div>

            <div className="lg:col-span-6 bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                        <span className="text-text-muted">عدد المنحنيات (التعقيد)</span>
                        <span className="font-mono text-brand-primary">{complexity}</span>
                    </div>
                    <input
                        type="range"
                        min={4}
                        max={14}
                        value={complexity}
                        onChange={(e) => setComplexity(Number(e.target.value))}
                        className="w-full accent-brand-primary cursor-pointer"
                    />
                </div>

                <div className="grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={() => setFillMode('gradient')}
                        className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            fillMode === 'gradient'
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-raised text-text-primary border-border-subtle'
                        }`}
                    >
                        تدرج لوني
                    </button>
                    <button
                        type="button"
                        onClick={() => setFillMode('solid')}
                        className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            fillMode === 'solid'
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-raised text-text-primary border-border-subtle'
                        }`}
                    >
                        لون موحد
                    </button>
                </div>

                <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-xs font-bold text-text-muted">
                        <span>اللون 1:</span>
                        <input type="color" value={color1} onChange={(e) => setColor1(e.target.value)} className="w-9 h-8 rounded cursor-pointer border border-border-subtle" />
                    </label>
                    {fillMode === 'gradient' && (
                        <label className="flex items-center gap-2 text-xs font-bold text-text-muted">
                            <span>اللون 2:</span>
                            <input type="color" value={color2} onChange={(e) => setColor2(e.target.value)} className="w-9 h-8 rounded cursor-pointer border border-border-subtle" />
                        </label>
                    )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                    <ToolButton
                        variant="secondary"
                        onClick={() => setSeed(Math.floor(Math.random() * 100000) + 1)}
                    >
                        <RefreshCw className="w-4 h-4" />
                        شكل جديد
                    </ToolButton>
                    <ToolButton variant="primary" onClick={() => copyToClipboard(svgCode, 'كود SVG')}>
                        <Copy className="w-4 h-4" />
                        نسخ SVG
                    </ToolButton>
                    <ToolButton variant="outline" onClick={downloadSvg}>
                        <Download className="w-4 h-4" />
                        تحميل .svg
                    </ToolButton>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 7. Aspect Ratio Calculator (design-ratio)
// ============================================================================

function safeGcd(a: number, b: number): number {
    if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
    let x = Math.abs(Math.round(a));
    let y = Math.abs(Math.round(b));
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 1;
    if (x === 0) return y || 1;
    if (y === 0) return x || 1;
    let guard = 0;
    while (y !== 0 && guard < 1000) {
        const t = y;
        y = x % y;
        x = t;
        if (!Number.isFinite(y)) return 1;
        guard++;
    }
    return x || 1;
}

const MAX_RATIO_DIM = 1_000_000_000;

function parseFiniteDim(raw: string): number {
    const parsed = parseFloat(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 1;
    return Math.min(MAX_RATIO_DIM, Math.max(1, Math.round(parsed)));
}

const RATIO_PRESETS = [
    { label: '16:9 (فيديو / يوتيوب)', w: 1920, h: 1080 },
    { label: '9:16 (سناب / ستوري)', w: 1080, h: 1920 },
    { label: '4:5 (إنستغرام طولي)', w: 1080, h: 1350 },
    { label: '1:1 (مربع)', w: 1080, h: 1080 },
    { label: '21:9 (سينمائي)', w: 2560, h: 1080 },
];

function AspectRatioCalc() {
    const [w, setW] = useState('1920');
    const [h, setH] = useState('1080');
    const [scaleW, setScaleW] = useState('1280');

    const wn = parseFiniteDim(w);
    const hn = parseFiniteDim(h);
    const scaleWn = parseFiniteDim(scaleW);
    const divisor = safeGcd(wn, hn);
    const rw = wn / divisor;
    const rh = hn / divisor;

    const rawScaledH = (scaleWn * hn) / wn;
    const scaledH = Number.isFinite(rawScaledH) ? Math.max(1, Math.round(rawScaledH)) : 1;

    return (
        <div className="space-y-5 max-w-2xl mx-auto">
            <div className="flex flex-wrap gap-2">
                {RATIO_PRESETS.map((p) => (
                    <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                            setW(String(p.w));
                            setH(String(p.h));
                        }}
                        className="px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary cursor-pointer"
                    >
                        {p.label}
                    </button>
                ))}
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">العرض (Width)</label>
                        <ToolInput type="number" min={1} value={w} onChange={(e) => setW(e.target.value)} dir="ltr" />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">الارتفاع (Height)</label>
                        <ToolInput type="number" min={1} value={h} onChange={(e) => setH(e.target.value)} dir="ltr" />
                    </div>
                </div>

                <div className="p-5 rounded-2xl bg-surface-raised border border-border-subtle text-center space-y-1">
                    <div className="text-xs font-bold text-text-muted">نسبة الأبعاد القياسية</div>
                    <div className="text-4xl font-mono font-black text-brand-primary" dir="ltr">
                        {rw}:{rh}
                    </div>
                    <div className="text-xs font-mono text-text-muted" dir="ltr">
                        ({(wn / hn).toFixed(3)})
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-border-subtle items-end">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">احسب الارتفاع لعرض جديد (px)</label>
                        <ToolInput type="number" min={1} value={scaleW} onChange={(e) => setScaleW(e.target.value)} dir="ltr" />
                    </div>
                    <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle text-center">
                        <div className="text-[11px] font-bold text-text-muted">الارتفاع المتناسب</div>
                        <div className="text-lg font-mono font-bold text-text-primary" dir="ltr">
                            {scaledH} px
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 8. CSS Animation Generator (design-anim) — Real @keyframes Preview
// ============================================================================

const ANIMATIONS = [
    { id: 'fade', label: 'تلاشي (Fade)' },
    { id: 'slide', label: 'انزلاق (Slide)' },
    { id: 'bounce', label: 'ارتداد (Bounce)' },
    { id: 'spin', label: 'دوران (Spin)' },
    { id: 'pulse', label: 'نبض (Pulse)' },
    { id: 'zoom', label: 'تكبير (Zoom)' },
] as const;

const PREVIEW_KEYFRAMES_CSS = `
@keyframes ri88-preview-fade { 0% { opacity: 0; } 100% { opacity: 1; } }
@keyframes ri88-preview-slide { 0% { transform: translateY(22px); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
@keyframes ri88-preview-bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-20px); } }
@keyframes ri88-preview-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
@keyframes ri88-preview-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
@keyframes ri88-preview-zoom { 0% { transform: scale(0.6); opacity: 0; } 100% { transform: scale(1); opacity: 1; } }
`;

function AnimationGen() {
    const [anim, setAnim] = useState<(typeof ANIMATIONS)[number]['id']>('bounce');
    const [duration, setDuration] = useState(1.2);
    const [timing, setTiming] = useState('ease-in-out');
    const [infinite, setInfinite] = useState(true);
    const [replayKey, setReplayKey] = useState(0);

    const iterationStr = infinite ? 'infinite' : '1';
    const exportedCss = `/* CSS Animation */\n.animated-box {\n  animation: ri88-${anim} ${duration}s ${timing} ${iterationStr};\n}\n\n${
        anim === 'fade'
            ? '@keyframes ri88-fade { from { opacity: 0; } to { opacity: 1; } }'
            : anim === 'slide'
              ? '@keyframes ri88-slide { from { transform: translateY(22px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }'
              : anim === 'bounce'
                ? '@keyframes ri88-bounce { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-20px); } }'
                : anim === 'spin'
                  ? '@keyframes ri88-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }'
                  : anim === 'pulse'
                    ? '@keyframes ri88-pulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }'
                    : '@keyframes ri88-zoom { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }'
    }`;

    return (
        <div className="space-y-5">
            <style>{PREVIEW_KEYFRAMES_CSS}</style>

            <div className="bg-surface-base border border-border-subtle rounded-2xl h-52 flex items-center justify-center">
                <div
                    key={`${anim}-${replayKey}-${duration}-${timing}-${infinite}`}
                    className="w-24 h-24 rounded-2xl bg-brand-primary text-white font-bold flex items-center justify-center shadow-lg"
                    style={{
                        animation: `ri88-preview-${anim} ${duration}s ${timing} ${iterationStr}`,
                    }}
                >
                    Ri88
                </div>
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {ANIMATIONS.map((a) => (
                        <button
                            key={a.id}
                            type="button"
                            onClick={() => setAnim(a.id)}
                            className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                anim === a.id
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                        >
                            {a.label}
                        </button>
                    ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                    <div className="space-y-1">
                        <div className="flex justify-between text-xs font-bold">
                            <span className="text-text-muted">المدة (Duration)</span>
                            <span className="font-mono text-brand-primary" dir="ltr">{duration}s</span>
                        </div>
                        <input
                            type="range"
                            min={0.2}
                            max={4}
                            step={0.1}
                            value={duration}
                            onChange={(e) => setDuration(Number(e.target.value))}
                            className="w-full accent-brand-primary cursor-pointer"
                        />
                    </div>
                    <div className="space-y-1">
                        <label className="text-xs font-bold text-text-muted block">منحنى الحركة (Timing)</label>
                        <ToolSelect value={timing} onChange={(e) => setTiming(e.target.value)}>
                            <option value="ease">ease</option>
                            <option value="ease-in-out">ease-in-out</option>
                            <option value="ease-out">ease-out</option>
                            <option value="linear">linear</option>
                        </ToolSelect>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <ToolCheckbox label="تكرار مستمر (infinite)" checked={infinite} onChange={setInfinite} />
                    <div className="flex gap-2">
                        <ToolButton size="sm" variant="secondary" onClick={() => setReplayKey((k) => k + 1)}>
                            <RefreshCw className="w-3.5 h-3.5" />
                            إعادة التشغيل
                        </ToolButton>
                        <ToolButton size="sm" variant="primary" onClick={() => copyToClipboard(exportedCss, 'كود CSS Animation')}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ الكود
                        </ToolButton>
                    </div>
                </div>

                <pre className="p-4 rounded-xl bg-surface-raised border border-border-subtle text-xs font-mono text-text-primary overflow-x-auto" dir="ltr">
                    {exportedCss}
                </pre>
            </div>
        </div>
    );
}

// ============================================================================
// Main DesignTools Switch Barrel (8 Existing Slugs + svg-optimizer)
// ============================================================================

const DesignModuleLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full" dir="rtl">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" aria-hidden="true" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

const SvgOptimizerStudio = dynamic(
    () => import('./images/SvgOptimizerStudio').then((m) => m.SvgOptimizerStudio),
    { loading: () => <DesignModuleLoader /> }
);

export default function DesignTools({ toolId }: { toolId: string }) {
    switch (toolId) {
        case 'design-contrast':
            return <ContrastChecker />;
        case 'design-palette':
            return <ColorPaletteExtractor />;
        case 'design-gradient':
            return <GradientGen />;
        case 'design-shadow':
            return <ShadowGen />;
        case 'design-glass':
            return <GlassGen />;
        case 'design-blob':
            return <BlobGen />;
        case 'design-ratio':
            return <AspectRatioCalc />;
        case 'design-anim':
            return <AnimationGen />;
        case 'svg-optimizer':
            return <SvgOptimizerStudio />;
        default:
            return null;
    }
}
