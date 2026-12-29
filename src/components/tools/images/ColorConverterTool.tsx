"use client";
import React, { useMemo, useState } from 'react';
import { ToolInput } from '../ToolUi';
import {
    cmykToRgb,
    evaluateWcagContrast,
    formatHex,
    generateHarmoniousPalette,
    hslToRgb,
    parseHex,
    rgbToCmyk,
    rgbToHsl,
    type CmykColor,
    type HslColor,
    type RgbColor,
} from '@/lib/tools/design';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';

export function ColorConverterTool() {
    const [rgb, setRgb] = useState<RgbColor>({ r: 13, g: 148, b: 136 });
    const [hexInput, setHexInput] = useState('#0D9488');
    const [copiedKey, setCopiedKey] = useState<string | null>(null);

    const hex = useMemo(() => formatHex(rgb), [rgb]);
    const hsl = useMemo(() => rgbToHsl(rgb), [rgb]);
    const cmyk = useMemo(() => rgbToCmyk(rgb), [rgb]);
    const onWhite = useMemo(() => evaluateWcagContrast(hex, '#FFFFFF'), [hex]);
    const onBlack = useMemo(() => evaluateWcagContrast(hex, '#000000'), [hex]);
    const harmonies = useMemo(() => generateHarmoniousPalette(hex, 'analogous'), [hex]);

    const applyRgb = (next: RgbColor) => {
        const clamped = {
            r: Math.min(255, Math.max(0, Math.round(next.r || 0))),
            g: Math.min(255, Math.max(0, Math.round(next.g || 0))),
            b: Math.min(255, Math.max(0, Math.round(next.b || 0))),
        };
        setRgb(clamped);
        setHexInput(formatHex(clamped));
    };

    const handleHexChange = (val: string) => {
        setHexInput(val);
        const parsed = parseHex(val);
        if (parsed) setRgb(parsed);
    };

    const handleHslChange = (patch: Partial<HslColor>) => {
        const next: HslColor = { ...hsl, ...patch };
        applyRgb(hslToRgb(next));
    };

    const handleCmykChange = (patch: Partial<CmykColor>) => {
        const next: CmykColor = { ...cmyk, ...patch };
        applyRgb(cmykToRgb(next));
    };

    const copyVal = async (key: string, text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopiedKey(key);
            toast.success(`تم نسخ ${text}`);
            setTimeout(() => setCopiedKey(null), 1500);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const formattedStrings = [
        { key: 'hex', label: 'HEX', value: hex },
        { key: 'rgb', label: 'RGB', value: `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` },
        { key: 'hsl', label: 'HSL', value: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)` },
        { key: 'cmyk', label: 'CMYK', value: `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)` },
    ];

    return (
        <div className="space-y-6">
            {/* Top Swatch & Picker */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch">
                <div
                    className="md:col-span-5 rounded-2xl border border-border-subtle p-5 flex flex-col justify-between min-h-[150px] shadow-sm"
                    style={{ backgroundColor: hex }}
                >
                    <div className="flex items-center justify-between gap-2">
                        <span
                            className="px-3 py-1 rounded-lg text-xs font-mono font-bold backdrop-blur-sm"
                            style={{
                                backgroundColor: onBlack.ratio >= onWhite.ratio ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.16)',
                                color: onBlack.ratio >= onWhite.ratio ? '#000000' : '#FFFFFF',
                            }}
                            dir="ltr"
                        >
                            {hex}
                        </span>
                        <input
                            type="color"
                            value={hex}
                            onChange={(e) => handleHexChange(e.target.value)}
                            aria-label="اختيار اللون"
                            className="w-10 h-10 rounded-xl border-2 border-white/60 cursor-pointer bg-transparent"
                        />
                    </div>
                    <div
                        className="text-sm font-bold"
                        style={{ color: onBlack.ratio >= onWhite.ratio ? '#000000' : '#FFFFFF' }}
                    >
                        معاينة النص على اللون المختار
                    </div>
                </div>

                {/* WCAG Contrast Cards vs White & Black */}
                <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                        { label: 'التباين على خلفية بيضاء (#FFFFFF)', bg: '#FFFFFF', res: onWhite },
                        { label: 'التباين على خلفية سوداء (#000000)', bg: '#000000', res: onBlack },
                    ].map((card) => (
                        <div
                            key={card.bg}
                            className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-col justify-between gap-3"
                        >
                            <div className="text-xs font-bold text-text-muted">{card.label}</div>
                            <div className="flex items-baseline justify-between">
                                <span className="text-2xl font-black font-mono text-text-primary" dir="ltr">
                                    {card.res.ratio}:1
                                </span>
                                <div className="flex gap-1.5" dir="ltr">
                                    <span
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                            card.res.aaNormal
                                                ? 'bg-emerald-500/15 text-emerald-600'
                                                : 'bg-red-500/15 text-red-500'
                                        }`}
                                    >
                                        AA {card.res.aaNormal ? '✓' : '✗'}
                                    </span>
                                    <span
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                            card.res.aaaNormal
                                                ? 'bg-emerald-500/15 text-emerald-600'
                                                : 'bg-red-500/15 text-red-500'
                                        }`}
                                    >
                                        AAA {card.res.aaaNormal ? '✓' : '✗'}
                                    </span>
                                </div>
                            </div>
                            <div
                                className="rounded-xl px-3 py-2 text-xs font-bold text-center border border-border-subtle"
                                style={{ backgroundColor: card.bg, color: hex }}
                            >
                                نص تجريبي — Sample Text
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Bidirectional Inputs: HEX / RGB / HSL / CMYK */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* HEX + RGB */}
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">HEX</label>
                        <ToolInput
                            value={hexInput}
                            onChange={(e) => handleHexChange(e.target.value)}
                            dir="ltr"
                            className="font-mono uppercase"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">RGB (0 – 255)</label>
                        <div className="grid grid-cols-3 gap-2">
                            {(['r', 'g', 'b'] as const).map((ch) => (
                                <div key={ch} className="space-y-1">
                                    <span className="text-[11px] font-mono text-text-muted uppercase block text-center">
                                        {ch}
                                    </span>
                                    <ToolInput
                                        type="number"
                                        min={0}
                                        max={255}
                                        value={rgb[ch]}
                                        onChange={(e) => applyRgb({ ...rgb, [ch]: Number(e.target.value) })}
                                        dir="ltr"
                                        className="text-center font-mono px-2"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* HSL + CMYK */}
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">HSL (H° / S% / L%)</label>
                        <div className="grid grid-cols-3 gap-2">
                            <ToolInput
                                type="number"
                                min={0}
                                max={360}
                                value={hsl.h}
                                onChange={(e) => handleHslChange({ h: Number(e.target.value) })}
                                aria-label="Hue"
                                dir="ltr"
                                className="text-center font-mono px-2"
                            />
                            <ToolInput
                                type="number"
                                min={0}
                                max={100}
                                value={hsl.s}
                                onChange={(e) => handleHslChange({ s: Number(e.target.value) })}
                                aria-label="Saturation"
                                dir="ltr"
                                className="text-center font-mono px-2"
                            />
                            <ToolInput
                                type="number"
                                min={0}
                                max={100}
                                value={hsl.l}
                                onChange={(e) => handleHslChange({ l: Number(e.target.value) })}
                                aria-label="Lightness"
                                dir="ltr"
                                className="text-center font-mono px-2"
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">CMYK (C / M / Y / K %)</label>
                        <div className="grid grid-cols-4 gap-2">
                            {(['c', 'm', 'y', 'k'] as const).map((ch) => (
                                <div key={ch} className="space-y-1">
                                    <span className="text-[11px] font-mono text-text-muted uppercase block text-center">
                                        {ch}
                                    </span>
                                    <ToolInput
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={cmyk[ch]}
                                        onChange={(e) => handleCmykChange({ [ch]: Number(e.target.value) })}
                                        aria-label={ch.toUpperCase()}
                                        dir="ltr"
                                        className="text-center font-mono px-1.5"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Copyable CSS Codes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {formattedStrings.map((row) => (
                    <button
                        key={row.key}
                        type="button"
                        onClick={() => copyVal(row.key, row.value)}
                        className="flex items-center justify-between gap-2 bg-surface-base border border-border-subtle hover:border-brand-primary/50 rounded-xl px-4 py-3 text-left transition-all cursor-pointer"
                        dir="ltr"
                    >
                        <div className="min-w-0">
                            <span className="text-[10px] font-bold text-text-muted block">{row.label}</span>
                            <span className="text-xs sm:text-sm font-mono font-bold text-text-primary truncate block">
                                {row.value}
                            </span>
                        </div>
                        {copiedKey === row.key ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        ) : (
                            <Copy className="w-4 h-4 text-text-muted shrink-0" />
                        )}
                    </button>
                ))}
            </div>

            {/* Quick 5-Color Harmony Swatch Strip */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                <div className="text-xs font-bold text-text-muted">درجات متناسقة سريعة (اضغط لاختيار اللون أو نسخه)</div>
                <div className="grid grid-cols-5 gap-2">
                    {harmonies.map((swatch, idx) => (
                        <button
                            key={`${swatch}-${idx}`}
                            type="button"
                            onClick={() => {
                                handleHexChange(swatch);
                                copyVal(`harm-${idx}`, swatch);
                            }}
                            className="group rounded-xl overflow-hidden border border-border-subtle hover:scale-[1.02] transition-transform cursor-pointer"
                        >
                            <div className="h-12 w-full" style={{ backgroundColor: swatch }} />
                            <div className="py-1.5 bg-surface-raised text-[11px] font-mono font-bold text-text-primary text-center" dir="ltr">
                                {swatch}
                            </div>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
