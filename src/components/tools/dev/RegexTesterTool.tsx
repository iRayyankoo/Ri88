"use client";
import React, { useMemo, useState } from 'react';
import { ToolButton, ToolInput, ToolTextarea } from '../ToolUi';
import { formatRegexLiteral, runRegexMatches, runRegexReplace } from '@/lib/tools/developer';
import { AlertCircle, AlertTriangle, Copy } from 'lucide-react';
import { toast } from 'sonner';

export const REGEX_PRESETS: ReadonlyArray<{
    label: string;
    pattern: string;
    flags: string;
    sample: string;
    replacement: string;
}> = [
    {
        label: 'جوال سعودي',
        pattern: '(?:\\+966|0)(5\\d{8})',
        flags: 'g',
        sample: 'أرقام التواصل: 0551234567 أو +966509876543 (غير صالح: 0412345678)',
        replacement: '+966$1',
    },
    {
        label: 'آيبان سعودي',
        pattern: '(SA\\d{2})(\\d{2})(\\d{18})',
        flags: 'g',
        sample: 'الحساب البنكي: SA0380000000608010167519',
        replacement: '$1 $2 $3',
    },
    {
        label: 'بريد إلكتروني',
        pattern: '([\\w.+-]+)@([\\w-]+\\.[\\w.-]+)',
        flags: 'g',
        sample: 'للدعم: support@ri88.org أو rayyan@ri88.org',
        replacement: '[محجوب]@$2',
    },
    {
        label: 'أرقام عربية/إنجليزية',
        pattern: '[\\u0660-\\u06690-9]+',
        flags: 'gu',
        sample: 'الطلب رقم ١٢٣٤ بقيمة 5678 ريال في عام ٢٠٢٦',
        replacement: '#$&',
    },
    {
        label: 'روابط URL',
        pattern: '(https?):\\/\\/([^\\s/]+)(\\/[^\\s]*)?',
        flags: 'g',
        sample: 'تصفح https://www.ri88.org/tools و https://admin.ri88.org',
        replacement: '$2$3',
    },
];

const ALL_FLAGS = [
    { flag: 'g', desc: 'بحث شامل (global)' },
    { flag: 'i', desc: 'تجاهل حالة الأحرف' },
    { flag: 'm', desc: 'متعدد الأسطر' },
    { flag: 's', desc: 'النقطة تشمل الأسطر الجديدة (dotAll)' },
    { flag: 'u', desc: 'دعم يونيكود الكامل' },
] as const;

export function RegexTesterTool() {
    const [pattern, setPattern] = useState(REGEX_PRESETS[0].pattern);
    const [flags, setFlags] = useState<string[]>(['g']);
    const [text, setText] = useState(REGEX_PRESETS[0].sample);
    const [replacement, setReplacement] = useState(REGEX_PRESETS[0].replacement);
    const [showReplace, setShowReplace] = useState(false);

    const flagsStr = flags.join('');

    const matchResult = useMemo(
        () => runRegexMatches(pattern, flagsStr, text),
        [flagsStr, pattern, text]
    );

    const replaceResult = useMemo(
        () => (showReplace ? runRegexReplace(pattern, flagsStr, text, replacement) : null),
        [flagsStr, pattern, replacement, showReplace, text]
    );

    const toggleFlag = (f: string) => {
        setFlags((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
    };

    const highlightedNodes = useMemo(() => {
        if (!text) return null;
        if (matchResult.error || matchResult.matches.length === 0) {
            return <span>{text}</span>;
        }
        const nodes: React.ReactNode[] = [];
        let cursor = 0;

        matchResult.matches.forEach((m, idx) => {
            if (m.index < cursor) return;
            if (m.index > cursor) {
                nodes.push(<span key={`t-${idx}`}>{text.slice(cursor, m.index)}</span>);
            }
            if (m.match.length === 0) {
                nodes.push(
                    <span
                        key={`z-${idx}`}
                        className="inline-block w-0.5 h-4 align-middle bg-amber-500 mx-0.5"
                        title={`تطابق صفري عند الموضع ${m.index}`}
                    />
                );
            } else {
                nodes.push(
                    <mark
                        key={`m-${idx}`}
                        className="bg-brand-primary/20 text-brand-primary border-b-2 border-brand-primary rounded px-0.5 font-bold"
                    >
                        {m.match}
                    </mark>
                );
            }
            cursor = m.index + m.match.length;
        });

        if (cursor < text.length) {
            nodes.push(<span key="tail">{text.slice(cursor)}</span>);
        }
        return nodes;
    }, [matchResult.error, matchResult.matches, text]);

    const copyText = async (val: string, label: string) => {
        try {
            await navigator.clipboard.writeText(val);
            toast.success(`تم نسخ ${label}`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    return (
        <div className="space-y-5">
            {/* Presets */}
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-text-muted">أنماط سعودية وعربية جاهزة:</span>
                {REGEX_PRESETS.map((p) => (
                    <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                            setPattern(p.pattern);
                            setFlags(p.flags.split(''));
                            setText(p.sample);
                            setReplacement(p.replacement);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary/50 cursor-pointer"
                    >
                        {p.label}
                    </button>
                ))}
            </div>

            {/* Pattern + Flags */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1 space-y-1">
                        <label className="text-xs font-bold text-text-muted block">التعبير النمطي (Pattern)</label>
                        <ToolInput
                            value={pattern}
                            onChange={(e) => setPattern(e.target.value)}
                            placeholder="اكتب تعبير Regex..."
                            dir="ltr"
                            className="font-mono"
                        />
                    </div>
                    <div className="flex items-end gap-2">
                        <ToolButton
                            size="md"
                            variant="secondary"
                            onClick={() => copyText(formatRegexLiteral(pattern, flagsStr), 'تعبير Regex')}
                            disabled={!pattern}
                        >
                            <Copy className="w-4 h-4" />
                            نسخ الصيغة
                        </ToolButton>
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-1.5" dir="ltr">
                        {ALL_FLAGS.map((item) => {
                            const active = flags.includes(item.flag);
                            return (
                                <button
                                    key={item.flag}
                                    type="button"
                                    title={item.desc}
                                    onClick={() => toggleFlag(item.flag)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition-all cursor-pointer ${
                                        active
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-raised text-text-muted border-border-subtle hover:text-text-primary'
                                    }`}
                                >
                                    {item.flag}
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() => setShowReplace((prev) => !prev)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            showReplace
                                ? 'bg-brand-primary/15 text-brand-primary border-brand-primary/40'
                                : 'bg-surface-raised text-text-muted border-border-subtle'
                        }`}
                    >
                        {showReplace ? 'إخفاء الاستبدال (Replace)' : 'تفعيل معاينة الاستبدال (Replace)'}
                    </button>
                </div>

                {matchResult.error && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span dir="ltr">{matchResult.error}</span>
                    </div>
                )}

                {matchResult.truncated && (
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs font-bold text-amber-600">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>تم إيقاف البحث عند الحد الآمن لمنع تجمّد المتصفح (حماية ReDoS / التطابقات اللانهائية).</span>
                    </div>
                )}
            </div>

            {/* Test Text & Highlighted Preview */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">نص الاختبار</label>
                    <ToolTextarea
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="أدخل النص المراد فحصه..."
                        className="min-h-[160px]"
                        dir="auto"
                    />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-text-muted">المعاينة مع التظليل الحي</span>
                        <span className="px-2.5 py-0.5 rounded-lg bg-brand-primary/15 text-brand-primary">
                            {matchResult.matches.length} تطابق
                        </span>
                    </div>
                    <div
                        className="min-h-[160px] p-4 rounded-xl bg-surface-base border border-border-subtle text-sm text-text-primary whitespace-pre-wrap break-words leading-relaxed"
                        dir="auto"
                    >
                        {highlightedNodes || <span className="text-text-muted">—</span>}
                    </div>
                </div>
            </div>

            {/* Replace Preview */}
            {showReplace && (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                        <div className="flex-1 space-y-1">
                            <label className="text-xs font-bold text-text-muted block">
                                نص الاستبدال (يدعم $1 و $2 و $& و $&lt;name&gt;)
                            </label>
                            <ToolInput
                                value={replacement}
                                onChange={(e) => setReplacement(e.target.value)}
                                dir="ltr"
                                className="font-mono"
                            />
                        </div>
                        <ToolButton
                            size="md"
                            variant="primary"
                            onClick={() => copyText(replaceResult?.output ?? '', 'نتيجة الاستبدال')}
                            disabled={!replaceResult || Boolean(replaceResult.error)}
                        >
                            <Copy className="w-4 h-4" />
                            نسخ النتيجة ({replaceResult?.replacements ?? 0})
                        </ToolButton>
                    </div>
                    <div
                        className="p-3.5 rounded-xl bg-surface-raised border border-border-subtle text-sm text-text-primary whitespace-pre-wrap break-words"
                        dir="auto"
                    >
                        {replaceResult?.output ?? ''}
                    </div>
                </div>
            )}

            {/* Capture Groups Table */}
            {matchResult.matches.length > 0 && (
                <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                    <div className="px-4 py-3 bg-surface-raised border-b border-border-subtle text-xs font-bold text-text-primary">
                        جدول التطابقات ومجموعات الالتقاط (Capture Groups)
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs text-right">
                            <thead className="bg-surface-raised/60 text-text-muted border-b border-border-subtle">
                                <tr>
                                    <th className="py-2 px-3">#</th>
                                    <th className="py-2 px-3">الموضع</th>
                                    <th className="py-2 px-3">النص المطابق ($&amp;)</th>
                                    <th className="py-2 px-3">مجموعات الالتقاط ($1, $2...)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border-subtle">
                                {matchResult.matches.slice(0, 50).map((m, idx) => (
                                    <tr key={idx}>
                                        <td className="py-2 px-3 font-mono text-text-muted">{idx + 1}</td>
                                        <td className="py-2 px-3 font-mono text-text-muted" dir="ltr">
                                            {m.index}
                                        </td>
                                        <td className="py-2 px-3 font-mono font-bold text-brand-primary" dir="auto">
                                            {m.match || '(صفري)'}
                                        </td>
                                        <td className="py-2 px-3 font-mono text-text-primary" dir="ltr">
                                            {m.groups.length > 0
                                                ? m.groups.map((g, gi) => `$${gi + 1}: "${g}"`).join('  |  ')
                                                : '—'}
                                            {m.namedGroups && (
                                                <div className="text-[11px] text-emerald-600 mt-0.5">
                                                    {Object.entries(m.namedGroups)
                                                        .map(([k, v]) => `${k}="${v}"`)
                                                        .join(', ')}
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
