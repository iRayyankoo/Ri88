"use client";
import React, { useEffect, useMemo, useState } from 'react';
import { ToolButton, ToolInput } from '../ToolUi';
import {
    describeCronArabic,
    getNextCronRuns,
    parseCronExpression,
} from '@/lib/tools/cron';
import { AlertCircle, CalendarClock, Copy } from 'lucide-react';
import { toast } from 'sonner';

const CRON_PRESETS: ReadonlyArray<{ label: string; expr: string }> = [
    { label: 'كل دقيقة', expr: '* * * * *' },
    { label: 'كل 15 دقيقة', expr: '*/15 * * * *' },
    { label: 'كل ساعة', expr: '0 * * * *' },
    { label: 'يومياً منتصف الليل (12 ص)', expr: '0 0 * * *' },
    { label: 'يومياً 12 ظهراً', expr: '0 12 * * *' },
    { label: 'أيام العمل السعودية (الأحد–الخميس 9 ص)', expr: '0 9 * * 0-4' },
    { label: 'أول يوم بالشهر', expr: '0 0 1 * *' },
];

const FIELD_META = [
    { label: 'الدقيقة', hint: '0-59' },
    { label: 'الساعة', hint: '0-23' },
    { label: 'يوم الشهر', hint: '1-31' },
    { label: 'الشهر', hint: '1-12' },
    { label: 'يوم الأسبوع', hint: '0-7' },
] as const;

export function CronTool() {
    const [expression, setExpression] = useState('0 9 * * 0-4');
    const [nowDate, setNowDate] = useState<Date | null>(null);

    useEffect(() => {
        setNowDate(new Date());
    }, []);

    const fields = useMemo(() => {
        const split = expression.trim().split(/\s+/);
        return [0, 1, 2, 3, 4].map((i) => split[i] ?? '*');
    }, [expression]);

    const updateField = (idx: number, val: string) => {
        const next = [...fields];
        next[idx] = val.trim() || '*';
        setExpression(next.join(' '));
    };

    const parsed = useMemo(() => parseCronExpression(expression), [expression]);
    const arabicDesc = useMemo(() => describeCronArabic(expression), [expression]);
    const nextRuns = useMemo(() => {
        if (!parsed.valid || nowDate === null) return [];
        return getNextCronRuns(expression, 5, nowDate);
    }, [expression, nowDate, parsed.valid]);

    const formatRunAr = (d: Date) => {
        try {
            return new Intl.DateTimeFormat('ar-SA', {
                weekday: 'long',
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
            }).format(d);
        } catch {
            return d.toLocaleString();
        }
    };

    const copyExpr = async () => {
        try {
            await navigator.clipboard.writeText(expression.trim());
            toast.success('تم نسخ تعبير Cron');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    return (
        <div className="space-y-5">
            {/* Quick Presets */}
            <div className="flex flex-wrap gap-2">
                {CRON_PRESETS.map((p) => (
                    <button
                        key={p.expr}
                        type="button"
                        onClick={() => setExpression(p.expr)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                            expression.trim() === p.expr
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/50'
                        }`}
                    >
                        {p.label}
                    </button>
                ))}
            </div>

            {/* Expression Input + 5-Field Grid */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                    <div className="flex-1 space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">
                            تعبير Cron الكامل (5 حقول قياسية)
                        </label>
                        <ToolInput
                            value={expression}
                            onChange={(e) => setExpression(e.target.value)}
                            placeholder="0 9 * * 0-4"
                            dir="ltr"
                            className="font-mono text-center text-base sm:text-lg tracking-widest"
                        />
                    </div>
                    <ToolButton onClick={copyExpr} variant="primary" size="md">
                        <Copy className="w-4 h-4" />
                        نسخ التعبير
                    </ToolButton>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5" dir="ltr">
                    {FIELD_META.map((meta, idx) => (
                        <div key={meta.label} className="space-y-1 text-center">
                            <span className="text-xs font-bold text-text-primary block" dir="rtl">
                                {meta.label}
                            </span>
                            <ToolInput
                                value={fields[idx]}
                                onChange={(e) => updateField(idx, e.target.value)}
                                aria-label={meta.label}
                                className="text-center font-mono px-2"
                            />
                            <span className="text-[11px] font-mono text-text-muted block">{meta.hint}</span>
                        </div>
                    ))}
                </div>
            </div>

            {/* Validation Error OR Arabic Explanation + Next 5 Runs */}
            {!parsed.valid ? (
                <div className="flex items-center gap-2.5 p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs sm:text-sm font-bold text-red-500">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{parsed.error}</span>
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Arabic Human-Readable Description */}
                    <div className="bg-brand-primary/10 border border-brand-primary/30 rounded-2xl p-4 sm:p-5 space-y-1.5">
                        <div className="text-xs font-bold text-brand-primary">الشرح البشري للجدولة</div>
                        <div className="text-base sm:text-lg font-extrabold text-text-primary leading-relaxed">
                            {arabicDesc}
                        </div>
                    </div>

                    {/* Next 5 Scheduled Runs */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                        <div className="flex items-center gap-2 px-4 py-3 bg-surface-raised border-b border-border-subtle text-xs font-bold text-text-primary">
                            <CalendarClock className="w-4 h-4 text-brand-primary" />
                            <span>أقرب 5 مواعيد تشغيل قادمة (بتوقيت جهازك المحلي)</span>
                        </div>

                        {nowDate === null ? (
                            <div className="p-5 text-xs text-text-muted">
                                جاري حساب المواعيد القادمة بتوقيت جهازك...
                            </div>
                        ) : nextRuns.length === 0 ? (
                            <div className="p-5 text-xs font-bold text-amber-600">
                                لا توجد مواعيد تشغيل قادمة مطابقة لهذا التاريخ في التقويم (مثلاً: 31 فبراير غير موجود في التقويم).
                            </div>
                        ) : (
                            <div className="divide-y divide-border-subtle">
                                {nextRuns.map((run, idx) => (
                                    <div
                                        key={run.toISOString()}
                                        className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs sm:text-sm"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <span className="w-6 h-6 rounded-lg bg-brand-primary/15 text-brand-primary font-mono font-bold text-xs flex items-center justify-center shrink-0">
                                                {idx + 1}
                                            </span>
                                            <span className="font-bold text-text-primary">{formatRunAr(run)}</span>
                                        </div>
                                        <span className="font-mono text-xs text-text-muted" dir="ltr">
                                            {run.toISOString()}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
