"use client";
import React, { useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolTextarea } from '../ToolUi';
import {
    buildSideBySideRows,
    computeLineDiff,
    formatUnifiedDiffText,
    type WordDiffSegment,
} from '@/lib/tools/diff';
import { AlertTriangle, ArrowLeftRight, Copy, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type ViewMode = 'side-by-side' | 'unified';

function renderWordSegments(segments: WordDiffSegment[], side: 'left' | 'right') {
    return segments.map((seg, idx) => {
        if (seg.type === 'removed' && side === 'left') {
            return (
                <mark
                    key={idx}
                    className="bg-red-500/25 text-red-600 rounded px-0.5 line-through"
                >
                    {seg.text}
                </mark>
            );
        }
        if (seg.type === 'added' && side === 'right') {
            return (
                <mark
                    key={idx}
                    className="bg-emerald-500/25 text-emerald-600 rounded px-0.5 font-bold"
                >
                    {seg.text}
                </mark>
            );
        }
        return <span key={idx}>{seg.text}</span>;
    });
}

export function TextDiffTool() {
    const [leftText, setLeftText] = useState(
        'مرحباً بكم في بوابة Ri88 للأدوات العربية.\nهذه الأداة تقارن النصوص سطراً بسطر.\nالسعر القديم: 100 ريال.'
    );
    const [rightText, setRightText] = useState(
        'مرحباً بكم في بوابة Ri88 للأدوات العربية المجانية.\nهذه الأداة تقارن النصوص سطراً بسطر وكلمة بكلمة.\nتعمل محلياً داخل المتصفح 100%.\nالسعر الجديد: 0 ريال (مجاني).'
    );
    const [viewMode, setViewMode] = useState<ViewMode>('side-by-side');
    const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
    const [ignoreCase, setIgnoreCase] = useState(false);
    const [ignoreTashkeel, setIgnoreTashkeel] = useState(false);

    const diffOptions = useMemo(
        () => ({ ignoreWhitespace, ignoreCase, ignoreTashkeel }),
        [ignoreCase, ignoreTashkeel, ignoreWhitespace]
    );

    const diffResult = useMemo(
        () => computeLineDiff(leftText, rightText, diffOptions),
        [diffOptions, leftText, rightText]
    );

    const sideRows = useMemo(
        () => (viewMode === 'side-by-side' ? buildSideBySideRows(diffResult.lines, diffOptions) : []),
        [diffOptions, diffResult.lines, viewMode]
    );

    const swapTexts = () => {
        setLeftText(rightText);
        setRightText(leftText);
    };

    const copyUnified = async () => {
        try {
            await navigator.clipboard.writeText(formatUnifiedDiffText(diffResult.lines));
            toast.success('تم نسخ ملخص الفروقات بنجاح');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    return (
        <div className="space-y-5">
            {/* Input Editors */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">النص الأصلي (القديم)</label>
                    <ToolTextarea
                        value={leftText}
                        onChange={(e) => setLeftText(e.target.value)}
                        placeholder="الصق النص الأصلي هنا..."
                        className="min-h-[160px]"
                        dir="auto"
                    />
                </div>
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">النص المعدّل (الجديد)</label>
                    <ToolTextarea
                        value={rightText}
                        onChange={(e) => setRightText(e.target.value)}
                        placeholder="الصق النص المعدّل هنا..."
                        className="min-h-[160px]"
                        dir="auto"
                    />
                </div>
            </div>

            {/* Controls & Toggles */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setViewMode('side-by-side')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                viewMode === 'side-by-side'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                        >
                            جنباً إلى جنب (Side-by-Side)
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('unified')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                viewMode === 'unified'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                        >
                            عرض موحّد (Unified)
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <ToolButton size="sm" variant="secondary" onClick={swapTexts}>
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            تبديل
                        </ToolButton>
                        <ToolButton size="sm" variant="primary" onClick={copyUnified}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ الفروقات
                        </ToolButton>
                        <ToolButton
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                setLeftText('');
                                setRightText('');
                            }}
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            مسح
                        </ToolButton>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <ToolCheckbox
                        label="تجاهل المسافات الزائدة"
                        checked={ignoreWhitespace}
                        onChange={setIgnoreWhitespace}
                    />
                    <ToolCheckbox
                        label="تجاهل حالة الأحرف (A/a)"
                        checked={ignoreCase}
                        onChange={setIgnoreCase}
                    />
                    <ToolCheckbox
                        label="تجاهل التشكيل والتطويل"
                        checked={ignoreTashkeel}
                        onChange={setIgnoreTashkeel}
                    />
                </div>
            </div>

            {/* Summary Bar */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600">
                    +{diffResult.summary.added} مضاف
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-red-500/15 text-red-500">
                    -{diffResult.summary.removed} محذوف
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-text-muted">
                    {diffResult.summary.unchanged} سطر مطابق
                </span>
            </div>

            {diffResult.truncatedFallback && (
                <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>تم استخدام المقارنة السريعة تلقائياً لحجم النص الكبير للحفاظ على سرعة المتصفح.</span>
                </div>
            )}

            {/* Diff Result Display */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                {diffResult.lines.length === 0 ? (
                    <div className="p-8 text-center text-xs text-text-muted font-bold">
                        أدخل نصين للمقارنة وعرض الفروقات فوراً
                    </div>
                ) : viewMode === 'unified' ? (
                    <div className="divide-y divide-border-subtle font-mono text-xs sm:text-sm overflow-x-auto">
                        {diffResult.lines.map((item, idx) => (
                            <div
                                key={idx}
                                className={`flex items-start gap-3 px-3 py-1.5 ${
                                    item.type === 'added'
                                        ? 'bg-emerald-500/10 text-emerald-600'
                                        : item.type === 'removed'
                                          ? 'bg-red-500/10 text-red-500'
                                          : 'text-text-primary'
                                }`}
                            >
                                <span className="w-8 text-center text-[11px] text-text-muted select-none shrink-0" dir="ltr">
                                    {item.oldLine ?? ''}
                                </span>
                                <span className="w-8 text-center text-[11px] text-text-muted select-none shrink-0" dir="ltr">
                                    {item.newLine ?? ''}
                                </span>
                                <span className="w-4 font-bold select-none shrink-0" dir="ltr">
                                    {item.type === 'added' ? '+' : item.type === 'removed' ? '-' : ' '}
                                </span>
                                <span className="whitespace-pre-wrap break-words flex-1 font-cairo" dir="auto">
                                    {item.line || ' '}
                                </span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="divide-y divide-border-subtle text-xs sm:text-sm overflow-x-auto">
                        <div className="hidden md:grid md:grid-cols-2 bg-surface-raised border-b border-border-subtle text-xs font-bold text-text-muted">
                            <div className="px-3 py-2 border-l border-border-subtle">الأصل (القديم)</div>
                            <div className="px-3 py-2">المعدّل (الجديد)</div>
                        </div>
                        {sideRows.map((row, idx) => (
                            <div key={idx} className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0">
                                {/* Left (Old) */}
                                <div
                                    className={`flex items-start gap-2.5 px-3 py-1.5 md:border-l border-border-subtle ${
                                        row.type === 'removed' || row.type === 'modified'
                                            ? 'bg-red-500/10 text-text-primary'
                                            : row.type === 'added'
                                              ? 'bg-surface-raised/60 text-text-muted'
                                              : 'text-text-primary'
                                    }`}
                                >
                                    <span className="w-7 text-[11px] font-mono text-text-muted select-none shrink-0" dir="ltr">
                                        {row.oldLine ?? ''}
                                    </span>
                                    <div className="whitespace-pre-wrap break-words flex-1" dir="auto">
                                        {row.leftSegments
                                            ? renderWordSegments(row.leftSegments, 'left')
                                            : row.left ?? ''}
                                    </div>
                                </div>

                                {/* Right (New) */}
                                <div
                                    className={`flex items-start gap-2.5 px-3 py-1.5 ${
                                        row.type === 'added' || row.type === 'modified'
                                            ? 'bg-emerald-500/10 text-text-primary'
                                            : row.type === 'removed'
                                              ? 'bg-surface-raised/60 text-text-muted'
                                              : 'text-text-primary'
                                    }`}
                                >
                                    <span className="w-7 text-[11px] font-mono text-text-muted select-none shrink-0" dir="ltr">
                                        {row.newLine ?? ''}
                                    </span>
                                    <div className="whitespace-pre-wrap break-words flex-1" dir="auto">
                                        {row.rightSegments
                                            ? renderWordSegments(row.rightSegments, 'right')
                                            : row.right ?? ''}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
