"use client";
import React, { useEffect, useMemo, useState } from 'react';
import { ToolButton, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import {
    dateToUnix,
    parseUnixTimestamp,
    validateBase64ImageSrc,
} from '@/lib/tools/developer';
import { useClientNowDate, useClientTimestampLocal } from '@/lib/tools/clientDate';
import { formatFileSize } from '@/lib/tools/media';
import { Copy, Download, FileUp, Pause, Play } from 'lucide-react';
import { toast } from 'sonner';

// ============================================================================
// 1. Unix Timestamp Converter (dev-unix)
// ============================================================================

export function UnixTimestampTool() {
    const initialNowDate = useClientNowDate();
    const defaultDateLocal = useClientTimestampLocal();
    const [tickNowMs, setTickNowMs] = useState<number | null>(null);
    const nowMs = tickNowMs ?? (initialNowDate ? initialNowDate.getTime() : null);
    const [paused, setPaused] = useState(false);

    const [customUnixInput, setCustomUnixInput] = useState<string | null>(null);
    const unixInput = customUnixInput ?? (initialNowDate ? String(Math.floor(initialNowDate.getTime() / 1000)) : '');
    const [unitMode, setUnitMode] = useState<'auto' | 's' | 'ms'>('auto');

    const [customDateLocalInput, setCustomDateLocalInput] = useState<string | null>(null);
    const dateLocalInput = customDateLocalInput ?? (initialNowDate ? defaultDateLocal : '');
    const [dateZone, setDateZone] = useState<'local' | 'utc'>('local');

    useEffect(() => {
        if (paused) return;
        const timer = window.setInterval(() => setTickNowMs(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [paused]);

    const parsedUnix = useMemo(
        () => (unixInput.trim() ? parseUnixTimestamp(unixInput, unitMode) : null),
        [unitMode, unixInput]
    );

    const reverseUnix = useMemo(() => {
        if (!dateLocalInput) return null;
        try {
            const d = dateZone === 'utc' ? new Date(`${dateLocalInput}Z`) : new Date(dateLocalInput);
            if (Number.isNaN(d.getTime())) return null;
            return dateToUnix(d);
        } catch {
            return null;
        }
    }, [dateLocalInput, dateZone]);

    const formatTz = (d: Date, timeZone?: string) => {
        try {
            return new Intl.DateTimeFormat('ar-SA', {
                dateStyle: 'full',
                timeStyle: 'medium',
                ...(timeZone ? { timeZone } : {}),
            }).format(d);
        } catch {
            return d.toUTCString();
        }
    };

    const copyVal = async (val: string, label: string) => {
        try {
            await navigator.clipboard.writeText(val);
            toast.success(`تم نسخ ${label}`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const liveSec = nowMs !== null ? Math.floor(nowMs / 1000) : null;

    return (
        <div className="space-y-6">
            {/* Live Ticker */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                    <div className="text-xs font-bold text-text-muted">الوقت الحالي (Unix Timestamp الحي)</div>
                    <div className="flex flex-wrap items-baseline gap-3">
                        <span className="text-2xl sm:text-3xl font-mono font-black text-brand-primary" dir="ltr">
                            {liveSec ?? '—'}
                        </span>
                        <span className="text-xs font-mono text-text-muted" dir="ltr">
                            ({nowMs !== null ? `${nowMs} ms` : '—'})
                        </span>
                    </div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <ToolButton size="sm" variant="secondary" onClick={() => setPaused((p) => !p)}>
                        {paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                        {paused ? 'استئناف' : 'إيقاف مؤقت'}
                    </ToolButton>
                    <ToolButton
                        size="sm"
                        variant="primary"
                        disabled={liveSec === null}
                        onClick={() => liveSec !== null && copyVal(String(liveSec), 'Unix بالثواني')}
                    >
                        <Copy className="w-3.5 h-3.5" />
                        نسخ (ثواني)
                    </ToolButton>
                    <ToolButton
                        size="sm"
                        variant="outline"
                        disabled={nowMs === null}
                        onClick={() => nowMs !== null && copyVal(String(nowMs), 'Unix بالملي ثانية')}
                    >
                        نسخ (ms)
                    </ToolButton>
                </div>
            </div>

            {/* Unix -> Date */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-text-primary">1. تحويل Unix Timestamp إلى تاريخ</h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-8">
                        <ToolInput
                            value={unixInput}
                            onChange={(e) => setCustomUnixInput(e.target.value)}
                            placeholder="1700000000"
                            dir="ltr"
                            className="font-mono"
                        />
                    </div>
                    <div className="sm:col-span-4">
                        <ToolSelect
                            value={unitMode}
                            onChange={(e) => setUnitMode(e.target.value as 'auto' | 's' | 'ms')}
                            aria-label="وحدة الطابع الزمني"
                        >
                            <option value="auto">تلقائي (ثواني / ملي ثانية)</option>
                            <option value="s">ثواني (Seconds)</option>
                            <option value="ms">ملي ثانية (Milliseconds)</option>
                        </ToolSelect>
                    </div>
                </div>

                {!parsedUnix ? (
                    <p className="text-xs text-text-muted">{nowMs === null ? '—' : 'يرجى إدخال قيمة Unix Timestamp'}</p>
                ) : parsedUnix.valid ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        {[
                            { label: 'توقيت الرياض (Asia/Riyadh)', val: formatTz(parsedUnix.date, 'Asia/Riyadh') },
                            { label: 'التوقيت المحلي لجهازك', val: formatTz(parsedUnix.date) },
                            { label: 'توقيت غرينتش (ISO-8601 UTC)', val: parsedUnix.iso, ltr: true },
                            {
                                label: `الوحدة المكتشفة (${parsedUnix.unit === 'ms' ? 'ملي ثانية' : 'ثواني'})`,
                                val: `${parsedUnix.seconds} s  |  ${parsedUnix.milliseconds} ms`,
                                ltr: true,
                            },
                        ].map((row) => (
                            <div
                                key={row.label}
                                className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-1"
                            >
                                <div className="text-[11px] font-bold text-text-muted">{row.label}</div>
                                <div className="font-bold text-text-primary font-mono break-all" dir={row.ltr ? 'ltr' : 'rtl'}>
                                    {row.val}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-xs font-bold text-red-500">{parsedUnix.error}</p>
                )}
            </div>

            {/* Date -> Unix */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <h3 className="text-sm font-bold text-text-primary">2. تحويل تاريخ ووقت إلى Unix Timestamp</h3>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-8">
                        <ToolInput
                            type="datetime-local"
                            value={dateLocalInput}
                            onChange={(e) => setCustomDateLocalInput(e.target.value)}
                            dir="ltr"
                        />
                    </div>
                    <div className="sm:col-span-4">
                        <ToolSelect
                            value={dateZone}
                            onChange={(e) => setDateZone(e.target.value as 'local' | 'utc')}
                            aria-label="المنطقة الزمنية للمدخل"
                        >
                            <option value="local">التوقيت المحلي</option>
                            <option value="utc">توقيت UTC</option>
                        </ToolSelect>
                    </div>
                </div>

                {reverseUnix && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="p-3.5 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-between gap-2">
                            <div>
                                <div className="text-[11px] font-bold text-text-muted">بالثواني (Seconds)</div>
                                <div className="font-mono font-bold text-brand-primary" dir="ltr">
                                    {reverseUnix.seconds}
                                </div>
                            </div>
                            <ToolButton size="sm" variant="ghost" onClick={() => copyVal(String(reverseUnix.seconds), 'الثواني')}>
                                <Copy className="w-3.5 h-3.5" />
                            </ToolButton>
                        </div>
                        <div className="p-3.5 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-between gap-2">
                            <div>
                                <div className="text-[11px] font-bold text-text-muted">بالملي ثانية (Milliseconds)</div>
                                <div className="font-mono font-bold text-text-primary" dir="ltr">
                                    {reverseUnix.milliseconds}
                                </div>
                            </div>
                            <ToolButton size="sm" variant="ghost" onClick={() => copyVal(String(reverseUnix.milliseconds), 'الملي ثانية')}>
                                <Copy className="w-3.5 h-3.5" />
                            </ToolButton>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// ============================================================================
// 2. Screen Resolution & Device Specs Inspector (dev-screen)
// ============================================================================

function getTailwindBreakpoint(width: number): string {
    if (width >= 1536) return '2xl (>= 1536px)';
    if (width >= 1280) return 'xl (>= 1280px)';
    if (width >= 1024) return 'lg (>= 1024px)';
    if (width >= 768) return 'md (>= 768px)';
    if (width >= 640) return 'sm (>= 640px)';
    return 'xs (< 640px)';
}

export function ScreenResolutionTool() {
    const [info, setInfo] = useState({
        viewportW: 0,
        viewportH: 0,
        screenW: 0,
        screenH: 0,
        dpr: 1,
        colorDepth: 24,
        orientation: 'أفقي (Landscape)',
        touchSupport: false,
        prefersDark: false,
    });

    useEffect(() => {
        const readInfo = () => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            setInfo({
                viewportW: vw,
                viewportH: vh,
                screenW: window.screen.width,
                screenH: window.screen.height,
                dpr: window.devicePixelRatio || 1,
                colorDepth: window.screen.colorDepth || 24,
                orientation: vw >= vh ? 'أفقي (Landscape)' : 'عمودي (Portrait)',
                touchSupport: 'ontouchstart' in window || navigator.maxTouchPoints > 0,
                prefersDark: window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false,
            });
        };
        readInfo();
        window.addEventListener('resize', readInfo);
        return () => window.removeEventListener('resize', readInfo);
    }, []);

    const breakpoint = getTailwindBreakpoint(info.viewportW);

    const copySpecs = async () => {
        const summary = [
            `Viewport: ${info.viewportW} x ${info.viewportH} px`,
            `Screen: ${info.screenW} x ${info.screenH} px`,
            `Pixel Ratio (DPR): ${info.dpr}x`,
            `Tailwind Breakpoint: ${breakpoint}`,
            `Orientation: ${info.orientation}`,
            `Color Depth: ${info.colorDepth}-bit`,
            `Touch: ${info.touchSupport ? 'Yes' : 'No'}`,
        ].join('\n');
        try {
            await navigator.clipboard.writeText(summary);
            toast.success('تم نسخ مواصفات الشاشة');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const cards = [
        { label: 'دقة المتصفح الحالية (Viewport)', value: `${info.viewportW} × ${info.viewportH} px`, ltr: true },
        { label: 'دقة الشاشة الكاملة (Screen)', value: `${info.screenW} × ${info.screenH} px`, ltr: true },
        { label: 'كثافة البكسل (DPR)', value: `${info.dpr}x`, ltr: true },
        { label: 'نقطة التوقف (Tailwind CSS)', value: breakpoint, ltr: true },
        { label: 'اتجاه الشاشة', value: info.orientation, ltr: false },
        { label: 'عمق الألوان', value: `${info.colorDepth} بت`, ltr: false },
        { label: 'دعم اللمس', value: info.touchSupport ? 'مدعوم (Touch)' : 'فأرة / لوحة مفاتيح', ltr: false },
        { label: 'تفضيل النظام للثيم', value: info.prefersDark ? 'الوضع الداكن (Dark)' : 'الوضع الفاتح (Light)', ltr: false },
    ];

    return (
        <div className="space-y-5">
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="text-xs font-bold text-text-muted">أبعاد النافذة الحية (تتحدث تلقائياً عند تغيير الحجم)</div>
                    <div className="text-3xl font-mono font-black text-brand-primary mt-1" dir="ltr">
                        {info.viewportW} × {info.viewportH}
                    </div>
                </div>
                <ToolButton variant="primary" size="md" onClick={copySpecs}>
                    <Copy className="w-4 h-4" />
                    نسخ المواصفات
                </ToolButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {cards.map((c) => (
                    <div
                        key={c.label}
                        className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-1.5"
                    >
                        <div className="text-xs font-bold text-text-muted">{c.label}</div>
                        <div className="text-sm sm:text-base font-extrabold text-text-primary" dir={c.ltr ? 'ltr' : 'rtl'}>
                            {c.value}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ============================================================================
// 3. Base64 <-> Image Converter (tech-base64-img)
// ============================================================================

export function Base64ToImageTool() {
    const [b64Input, setB64Input] = useState('');
    const [imgDims, setImgDims] = useState<{ w: number; h: number } | null>(null);

    const validated = useMemo(() => validateBase64ImageSrc(b64Input), [b64Input]);

    const handleUploadImage = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) {
            toast.error('حجم الصورة يجب ألا يتجاوز 10 ميجابايت');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setB64Input(reader.result);
                toast.success('تم تحويل الصورة إلى Base64 Data URI');
            }
        };
        reader.readAsDataURL(file);
    };

    const copySnippet = async (val: string, label: string) => {
        if (!val) return;
        try {
            await navigator.clipboard.writeText(val);
            toast.success(`تم نسخ ${label}`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const downloadDecodedImage = () => {
        if (!validated.valid) return;
        const ext = validated.mime.includes('jpeg')
            ? 'jpg'
            : validated.mime.includes('webp')
              ? 'webp'
              : validated.mime.includes('gif')
                ? 'gif'
                : validated.mime.includes('svg')
                  ? 'svg'
                  : 'png';
        const a = document.createElement('a');
        a.href = validated.src;
        a.download = `ri88-decoded-image.${ext}`;
        a.click();
    };

    const rawBase64Only = validated.valid ? validated.src.split(',')[1] ?? '' : '';

    return (
        <div className="space-y-5">
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-text-muted">
                        الصق كود Base64 للصورة أو ارفع صورة لتحويلها فوراً
                    </label>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer hover:bg-brand-primary/90">
                        <FileUp className="w-3.5 h-3.5" />
                        رفع صورة → Base64
                        <input type="file" accept="image/*" onChange={handleUploadImage} className="hidden" />
                    </label>
                </div>

                <ToolTextarea
                    value={b64Input}
                    onChange={(e) => {
                        setB64Input(e.target.value);
                        setImgDims(null);
                    }}
                    placeholder="data:image/png;base64,iVBORw0KGgo..."
                    className="min-h-[120px] font-mono text-xs break-all"
                    dir="ltr"
                />

                {validated.error && <p className="text-xs font-bold text-red-500">{validated.error}</p>}
            </div>

            {validated.valid && (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-text-muted" dir="ltr">
                            <span className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-text-primary font-bold">
                                {validated.mime}
                            </span>
                            {imgDims && (
                                <span className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle">
                                    {imgDims.w} × {imgDims.h} px
                                </span>
                            )}
                            <span className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle">
                                ~{formatFileSize(validated.approxBytes)}
                            </span>
                        </div>
                        <ToolButton size="sm" variant="primary" onClick={downloadDecodedImage}>
                            <Download className="w-3.5 h-3.5" />
                            تحميل الصورة
                        </ToolButton>
                    </div>

                    <div className="p-4 rounded-xl bg-surface-raised border border-border-subtle flex items-center justify-center">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={validated.src}
                            alt="Base64 decoded preview"
                            onLoad={(e) => {
                                const img = e.currentTarget;
                                setImgDims({ w: img.naturalWidth, h: img.naturalHeight });
                            }}
                            className="max-h-72 max-w-full rounded-lg object-contain"
                        />
                    </div>

                    <div className="flex flex-wrap gap-2">
                        <ToolButton size="sm" variant="secondary" onClick={() => copySnippet(validated.src, 'Data URI')}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ Data URI
                        </ToolButton>
                        <ToolButton size="sm" variant="outline" onClick={() => copySnippet(rawBase64Only, 'Base64 الخام')}>
                            نسخ Base64 الخام
                        </ToolButton>
                        <ToolButton
                            size="sm"
                            variant="outline"
                            onClick={() => copySnippet(`<img src="${validated.src}" alt="" />`, 'وسم HTML <img>')}
                        >
                            نسخ وسم &lt;img&gt;
                        </ToolButton>
                        <ToolButton
                            size="sm"
                            variant="outline"
                            onClick={() => copySnippet(`background-image: url("${validated.src}");`, 'CSS background-image')}
                        >
                            نسخ CSS
                        </ToolButton>
                    </div>
                </div>
            )}
        </div>
    );
}
