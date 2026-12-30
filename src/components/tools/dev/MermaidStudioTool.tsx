"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '@/components/ThemeProvider';
import { ToolButton, ToolSelect, ToolTextarea } from '../ToolUi';
import {
    MERMAID_CATEGORY_LABELS_AR,
    MERMAID_TEMPLATES,
    computePngExportLayout,
    formatMermaidErrorAr,
    prepareSvgForExport,
    sanitizeMermaidSvg,
    type MermaidDiagramCategory,
    type MermaidErrorDiagnostic,
    type MermaidThemeOption,
} from '@/lib/tools/mermaidTemplates';
import {
    AlertCircle,
    Copy,
    Download,
    Image as ImageIcon,
    Loader2,
    RotateCcw,
    ShieldCheck,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { toast } from 'sonner';

interface RenderedDiagram {
    svg: string;
    width: number;
    height: number;
    diagramType: string;
}

export function MermaidStudioTool() {
    const { theme } = useTheme();
    const [code, setCode] = useState<string>(MERMAID_TEMPLATES[0].code);
    const [activeTemplateId, setActiveTemplateId] = useState<string>(MERMAID_TEMPLATES[0].id);
    const [categoryFilter, setCategoryFilter] = useState<'all' | MermaidDiagramCategory>('all');
    const [mermaidThemeMode, setMermaidThemeMode] = useState<MermaidThemeOption>('auto');
    const [zoomPct, setZoomPct] = useState<number>(100);
    const [pngScale, setPngScale] = useState<1 | 2 | 3>(2);

    const [rendered, setRendered] = useState<RenderedDiagram | null>(null);
    const [renderError, setRenderError] = useState<MermaidErrorDiagnostic | null>(null);
    const [isRendering, setIsRendering] = useState<boolean>(true);
    const [isExportingPng, setIsExportingPng] = useState<boolean>(false);

    const renderSeqRef = useRef<number>(0);

    const resolvedMermaidTheme: 'default' | 'dark' | 'forest' | 'neutral' =
        mermaidThemeMode === 'auto'
            ? theme === 'dark'
                ? 'dark'
                : 'default'
            : mermaidThemeMode;

    const filteredTemplates = useMemo(
        () =>
            categoryFilter === 'all'
                ? MERMAID_TEMPLATES
                : MERMAID_TEMPLATES.filter((t) => t.category === categoryFilter),
        [categoryFilter]
    );

    useEffect(() => {
        const reqId = ++renderSeqRef.current;
        const trimmed = code.trim();

        const timer = setTimeout(() => {
            if (reqId !== renderSeqRef.current) return;

            if (!trimmed) {
                setRendered(null);
                setRenderError({
                    titleAr: 'يرجى إدخال كود Mermaid لمعاينة المخطط',
                    detail: 'Empty Mermaid source',
                    line: 1,
                    column: 1,
                });
                setIsRendering(false);
                return;
            }

            setIsRendering(true);

            void (async () => {
                try {
                    const mod = await import('mermaid');
                    if (reqId !== renderSeqRef.current) return;
                    const mermaid = mod.default ?? mod;

                    const strictConfig = {
                        startOnLoad: false,
                        securityLevel: 'strict' as const,
                        suppressErrorRendering: true,
                        theme: resolvedMermaidTheme,
                        darkMode: resolvedMermaidTheme === 'dark',
                        fontFamily: 'Cairo, sans-serif',
                        output: { cssVariables: false },
                        limits: {
                            maxSourceLength: 50_000,
                            maxNodes: 200,
                            maxEdges: 500,
                        },
                    };

                    mermaid.initialize(strictConfig);
                    const result = await mermaid.render(`ri88-mermaid-${reqId}`, trimmed, {
                        config: strictConfig,
                    });
                    if (reqId !== renderSeqRef.current) return;

                    const sanitized = sanitizeMermaidSvg(result.svg);
                    if (!sanitized || !sanitized.includes('<svg')) {
                        setRendered(null);
                        setRenderError({
                            titleAr: 'تعذر توليد مخطط SVG صالح',
                            detail: 'Empty SVG output after sanitization',
                            line: null,
                            column: null,
                        });
                        setIsRendering(false);
                        return;
                    }

                    setRendered({
                        svg: sanitized,
                        width: result.width,
                        height: result.height,
                        diagramType: result.diagramType,
                    });
                    setRenderError(null);
                    setIsRendering(false);
                } catch (err) {
                    if (reqId !== renderSeqRef.current) return;
                    setRenderError(formatMermaidErrorAr(err));
                    setIsRendering(false);
                }
            })();
        }, 250);

        return () => {
            clearTimeout(timer);
            renderSeqRef.current += 1;
        };
    }, [code, resolvedMermaidTheme]);

    const handleSelectTemplate = (templateId: string) => {
        const tpl = MERMAID_TEMPLATES.find((t) => t.id === templateId);
        if (!tpl) return;
        setActiveTemplateId(tpl.id);
        setCode(tpl.code);
    };

    const handleCopySvg = async () => {
        if (!rendered?.svg) return;
        const { svg } = prepareSvgForExport(rendered.svg, rendered.width, rendered.height);
        try {
            await navigator.clipboard.writeText(svg);
            toast.success('تم نسخ كود SVG المعقّم');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const handleDownloadSvg = () => {
        if (!rendered?.svg) return;
        const { svg } = prepareSvgForExport(rendered.svg, rendered.width, rendered.height);
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        let downloadTriggered = false;
        try {
            a.href = url;
            a.download = `ri88-mermaid-${activeTemplateId || 'diagram'}.svg`;
            document.body.appendChild(a);
            a.click();
            downloadTriggered = true;
            toast.success('تم تحميل المخطط بصيغة SVG');
        } catch {
            toast.error('تعذر تحميل المخطط بصيغة SVG');
        } finally {
            a.remove();
            if (downloadTriggered) {
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
                URL.revokeObjectURL(url);
            }
        }
    };

    const handleDownloadPng = async () => {
        if (!rendered?.svg || isExportingPng) return;
        setIsExportingPng(true);
        let svgUrl: string | null = null;
        try {
            const { svg, width, height } = prepareSvgForExport(
                rendered.svg,
                rendered.width,
                rendered.height
            );
            const { totalW, totalH, drawX, drawY, drawW, drawH } = computePngExportLayout(
                width,
                height,
                pngScale
            );

            const svgBlob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
            svgUrl = URL.createObjectURL(svgBlob);

            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const image = new Image();
                image.onload = () => resolve(image);
                image.onerror = () => reject(new Error('تعذر تحويل SVG إلى صورة PNG'));
                image.src = svgUrl!;
            });

            const canvas = document.createElement('canvas');
            canvas.width = totalW;
            canvas.height = totalH;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
                throw new Error('تعذر تهيئة مساحة الرسم Canvas');
            }

            ctx.fillStyle = resolvedMermaidTheme === 'dark' ? '#0f172a' : '#ffffff';
            ctx.fillRect(0, 0, totalW, totalH);
            ctx.drawImage(img, drawX, drawY, drawW, drawH);

            const pngBlob = await new Promise<Blob>((resolve, reject) => {
                canvas.toBlob(
                    (b) => (b ? resolve(b) : reject(new Error('فشل توليد ملف PNG'))),
                    'image/png'
                );
            });

            const pngUrl = URL.createObjectURL(pngBlob);
            const a = document.createElement('a');
            let downloadTriggered = false;
            try {
                a.href = pngUrl;
                a.download = `ri88-mermaid-${activeTemplateId || 'diagram'}-${pngScale}x.png`;
                document.body.appendChild(a);
                a.click();
                downloadTriggered = true;
            } finally {
                a.remove();
                if (downloadTriggered) {
                    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
                } else {
                    URL.revokeObjectURL(pngUrl);
                }
            }
            toast.success(`تم تصدير المخطط بدقة ${pngScale}x بصيغة PNG`);
        } catch {
            toast.error('تعذر تصدير المخطط إلى PNG، يمكنك تحميله بصيغة SVG');
        } finally {
            if (svgUrl) URL.revokeObjectURL(svgUrl);
            setIsExportingPng(false);
        }
    };

    const previewBgClass =
        resolvedMermaidTheme === 'dark'
            ? 'bg-slate-950 border-slate-800'
            : 'bg-white border-border-subtle';

    return (
        <div className="space-y-5" dir="rtl">
            {/* Template Gallery & Controls */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>وضع أمان صارم (Strict + DOMPurify) — معالجة محلية 100%</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <div className="w-40">
                            <ToolSelect
                                value={mermaidThemeMode}
                                onChange={(e) =>
                                    setMermaidThemeMode(e.target.value as MermaidThemeOption)
                                }
                                aria-label="سمة مخطط Mermaid"
                            >
                                <option value="auto">سمة تلقائية (متزامنة)</option>
                                <option value="default">فاتح (Default)</option>
                                <option value="dark">داكن (Dark)</option>
                                <option value="forest">غابة (Forest)</option>
                                <option value="neutral">محايد (Neutral)</option>
                            </ToolSelect>
                        </div>

                        <div className="w-28">
                            <ToolSelect
                                value={String(pngScale)}
                                onChange={(e) => {
                                    const v = Number(e.target.value);
                                    setPngScale(v === 1 ? 1 : v === 3 ? 3 : 2);
                                }}
                                aria-label="دقة تصدير PNG"
                            >
                                <option value="1">PNG 1x</option>
                                <option value="2">PNG 2x</option>
                                <option value="3">PNG 3x</option>
                            </ToolSelect>
                        </div>
                    </div>
                </div>

                {/* Category filter pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setCategoryFilter('all')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            categoryFilter === 'all'
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                        }`}
                    >
                        كل القوالب (10)
                    </button>
                    {(Object.keys(MERMAID_CATEGORY_LABELS_AR) as MermaidDiagramCategory[]).map(
                        (cat) => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setCategoryFilter(cat)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    categoryFilter === cat
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                                }`}
                            >
                                {MERMAID_CATEGORY_LABELS_AR[cat]}
                            </button>
                        )
                    )}
                </div>

                {/* Template Cards Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {filteredTemplates.map((tpl) => (
                        <button
                            key={tpl.id}
                            type="button"
                            onClick={() => handleSelectTemplate(tpl.id)}
                            className={`text-right p-2.5 rounded-xl border transition-all cursor-pointer ${
                                activeTemplateId === tpl.id
                                    ? 'bg-brand-primary/10 border-brand-primary text-text-primary shadow-sm'
                                    : 'bg-surface-raised border-border-subtle text-text-primary hover:border-brand-primary/40'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-1 mb-1">
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-brand-primary/15 text-brand-primary">
                                    {tpl.categoryAr}
                                </span>
                                <span className="text-[10px] font-mono text-text-muted">
                                    {tpl.lang === 'ar' ? 'عربي' : 'EN'}
                                </span>
                            </div>
                            <div className="text-xs font-bold line-clamp-1">{tpl.titleAr}</div>
                        </button>
                    ))}
                </div>
            </div>

            {/* Error Alert (ONLY mounted when syntax error exists!) */}
            {renderError && (
                <div
                    role="alert"
                    className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 space-y-1.5 text-red-600 dark:text-red-400"
                >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{renderError.titleAr}</span>
                    </div>
                    <p className="text-xs font-mono text-text-primary/90 break-words" dir="ltr">
                        {renderError.detail}
                    </p>
                </div>
            )}

            {/* Split Editor & Live SVG Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Editor */}
                <div className="lg:col-span-5 space-y-2">
                    <div className="flex items-center justify-between">
                        <label
                            htmlFor="mermaid-code-editor"
                            className="text-xs font-bold text-text-muted"
                        >
                            محرر كود Mermaid
                        </label>
                        <button
                            type="button"
                            onClick={() => handleSelectTemplate(activeTemplateId)}
                            className="text-xs font-bold text-brand-primary hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>إعادة القالب</span>
                        </button>
                    </div>
                    <ToolTextarea
                        id="mermaid-code-editor"
                        dir="ltr"
                        spellCheck={false}
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder="flowchart TD&#10;    A[Start] --> B[End]"
                        className="min-h-[380px] font-mono text-xs sm:text-sm leading-relaxed resize-y"
                    />
                </div>

                {/* Live Preview & Export Bar */}
                <div className="lg:col-span-7 space-y-2 flex flex-col">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => setZoomPct((z) => Math.max(50, z - 25))}
                                aria-label="تصغير المعاينة"
                                className="p-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/40 cursor-pointer"
                            >
                                <ZoomOut className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <span className="text-xs font-mono font-bold text-text-muted w-12 text-center" dir="ltr">
                                {zoomPct}%
                            </span>
                            <button
                                type="button"
                                onClick={() => setZoomPct((z) => Math.min(200, z + 25))}
                                aria-label="تكبير المعاينة"
                                className="p-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/40 cursor-pointer"
                            >
                                <ZoomIn className="w-4 h-4" aria-hidden="true" />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <ToolButton
                                variant="secondary"
                                size="sm"
                                onClick={handleCopySvg}
                                disabled={!rendered?.svg || Boolean(renderError)}
                            >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>نسخ SVG</span>
                            </ToolButton>
                            <ToolButton
                                variant="outline"
                                size="sm"
                                onClick={handleDownloadSvg}
                                disabled={!rendered?.svg || Boolean(renderError)}
                            >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تحميل SVG</span>
                            </ToolButton>
                            <ToolButton
                                variant="primary"
                                size="sm"
                                onClick={handleDownloadPng}
                                disabled={!rendered?.svg || Boolean(renderError) || isExportingPng}
                            >
                                {isExportingPng ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                ) : (
                                    <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                                <span>تحميل PNG</span>
                            </ToolButton>
                        </div>
                    </div>

                    <div
                        data-testid="mermaid-preview"
                        className={`flex-1 min-h-[380px] rounded-2xl border p-4 overflow-auto flex items-center justify-center relative ${previewBgClass}`}
                    >
                        {isRendering && !rendered && (
                            <div className="flex flex-col items-center gap-2 text-text-muted">
                                <Loader2 className="w-7 h-7 animate-spin text-brand-primary" aria-hidden="true" />
                                <span className="text-xs font-bold">جاري رسم المخطط...</span>
                            </div>
                        )}
                        {rendered?.svg && (
                            <div
                                dir="ltr"
                                className="w-full flex items-center justify-center transition-transform origin-center"
                                style={{
                                    transform: `scale(${zoomPct / 100})`,
                                }}
                                dangerouslySetInnerHTML={{ __html: rendered.svg }}
                            />
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
