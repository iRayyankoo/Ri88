"use client";
import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ToolButton, ToolCheckbox, ToolInput, ToolTextarea } from './ToolUi';
import {
    analyzeHeadline,
    analyzeSeoKeywords,
    buildFaqSchemaJsonLd,
    SOCIAL_PLATFORMS,
} from '@/lib/tools/content';
import { Check, Copy, Crop, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';

// ============================================================================
// 1. Social Media Sizes Cheat Sheet (social-sizes)
// ============================================================================

function SocialSizes() {
    const copySize = async (val: string) => {
        try {
            await navigator.clipboard.writeText(val);
            toast.success(`تم نسخ المقاس: ${val}`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SOCIAL_PLATFORMS.map((platform) => (
                    <div
                        key={platform.id}
                        className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-3"
                    >
                        <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
                            <h3 className="text-base font-extrabold text-text-primary">{platform.nameAr}</h3>
                            <span className="text-xs font-mono text-text-muted" dir="ltr">
                                {platform.name}
                            </span>
                        </div>

                        <div className="space-y-2.5">
                            {platform.data.map((item) => (
                                <div
                                    key={`${platform.id}-${item.type}`}
                                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-raised border border-border-subtle"
                                >
                                    <div className="min-w-0">
                                        <div className="text-xs font-bold text-text-primary">{item.typeAr}</div>
                                        <div className="flex items-center gap-2 mt-0.5" dir="ltr">
                                            <span className="text-xs font-mono font-bold text-brand-primary">
                                                {item.size}
                                            </span>
                                            <span className="text-[11px] font-mono text-text-muted">
                                                ({item.aspect})
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => copySize(item.size)}
                                            aria-label={`نسخ مقاس ${item.typeAr}`}
                                            className="p-2 rounded-lg bg-surface-base border border-border-subtle text-text-muted hover:text-brand-primary hover:border-brand-primary/50 cursor-pointer"
                                        >
                                            <Copy className="w-3.5 h-3.5" />
                                        </button>
                                        {item.presetId && (
                                            <Link
                                                href={`/tools/img-social?preset=${item.presetId}`}
                                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-white text-[11px] font-bold transition-colors"
                                            >
                                                <Crop className="w-3 h-3" />
                                                قص بهذا المقاس
                                            </Link>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ============================================================================
// 2. SEO Keyword & Bigram Analyzer (content-seo)
// ============================================================================

function SEOAnalyzer() {
    const [text, setText] = useState('');
    const [ignoreStopwords, setIgnoreStopwords] = useState(true);

    const analysis = useMemo(
        () => analyzeSeoKeywords(text, { ignoreStopwords }),
        [ignoreStopwords, text]
    );

    return (
        <div className="space-y-5">
            <div className="space-y-3">
                <ToolTextarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="الصق مقالك أو نص الصفحة هنا لتحليل كثافة الكلمات المفتاحية (أحادية وثنائية)..."
                    className="min-h-[180px]"
                />
                <ToolCheckbox
                    label="استبعاد الكلمات الشائعة العربية والإنجليزية (Stopwords: في، من، على، هذا...)"
                    checked={ignoreStopwords}
                    onChange={setIgnoreStopwords}
                />
            </div>

            <div className="grid grid-cols-3 gap-3">
                {[
                    { label: 'عدد الكلمات', value: analysis.wordCount },
                    { label: 'عدد الحروف', value: analysis.charCount },
                    { label: 'وقت القراءة (دقيقة)', value: analysis.readingTimeMinutes },
                ].map((stat) => (
                    <div
                        key={stat.label}
                        className="bg-surface-base border border-border-subtle rounded-2xl p-4 text-center"
                    >
                        <div className="text-xs font-bold text-text-muted">{stat.label}</div>
                        <div className="text-2xl font-mono font-black text-text-primary mt-1">{stat.value}</div>
                    </div>
                ))}
            </div>

            {analysis.topKeywords.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <h4 className="text-xs font-bold text-text-muted">أكثر الكلمات تكراراً (1-Gram)</h4>
                        <div className="space-y-2">
                            {analysis.topKeywords.map((kw) => (
                                <div
                                    key={kw.phrase}
                                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-raised border border-border-subtle text-xs"
                                >
                                    <span className="font-bold text-text-primary">{kw.phrase}</span>
                                    <div className="flex items-center gap-2 font-mono" dir="ltr">
                                        <span className="text-text-muted">{kw.count}×</span>
                                        <span className="px-2 py-0.5 rounded-md bg-brand-primary/15 text-brand-primary font-bold">
                                            {kw.density}%
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <h4 className="text-xs font-bold text-text-muted">العبارات الثنائية المتكررة (2-Gram)</h4>
                        {analysis.topBigrams.length === 0 ? (
                            <p className="text-xs text-text-muted py-4">
                                لا توجد عبارات ثنائية متكررة مرتين فأكثر حتى الآن.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {analysis.topBigrams.map((bg) => (
                                    <div
                                        key={bg.phrase}
                                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-raised border border-border-subtle text-xs"
                                    >
                                        <span className="font-bold text-text-primary">{bg.phrase}</span>
                                        <div className="flex items-center gap-2 font-mono" dir="ltr">
                                            <span className="text-text-muted">{bg.count}×</span>
                                            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-600 font-bold">
                                                {bg.density}%
                                            </span>
                                        </div>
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

// ============================================================================
// 3. Arabic Headline Analyzer (content-headline)
// ============================================================================

function HeadlineAnalyzer() {
    const [headline, setHeadline] = useState('5 خطوات عملية لتحسين ظهور موقعك في نتائج بحث جوجل 2026');

    const result = useMemo(() => analyzeHeadline(headline), [headline]);

    const scoreColor =
        result.score >= 75
            ? 'text-emerald-600'
            : result.score >= 50
              ? 'text-amber-600'
              : 'text-red-500';

    return (
        <div className="space-y-5">
            <div className="space-y-1.5">
                <label className="text-xs font-bold text-text-muted block">اكتب عنوان المقال أو الفيديو للتقييم الفوري</label>
                <ToolInput
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="مثال: 7 أدوات عربية مجانية لتسريع عملك اليومي..."
                />
            </div>

            {headline.trim() && (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                        <div className="md:col-span-4 bg-surface-base border border-border-subtle rounded-2xl p-5 text-center flex flex-col items-center justify-center">
                            <span className="text-xs font-bold text-text-muted">قوة العنوان</span>
                            <div className={`text-5xl font-mono font-black mt-1 ${scoreColor}`} dir="ltr">
                                {result.score}
                                <span className="text-lg text-text-muted">/100</span>
                            </div>
                            <div className="text-xs text-text-muted mt-2">
                                {result.wordCount} كلمة · {result.charCount} حرف
                            </div>
                        </div>

                        <div className="md:col-span-8 bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-2.5">
                            <div className="text-xs font-bold text-text-muted">تفاصيل التقييم والتوصيات</div>
                            {result.feedback.map((item, idx) => (
                                <div key={idx} className="flex items-start gap-2 text-xs sm:text-sm">
                                    <span
                                        className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                            item.ok
                                                ? 'bg-emerald-500/15 text-emerald-600'
                                                : 'bg-amber-500/15 text-amber-600'
                                        }`}
                                    >
                                        {item.ok ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                                    </span>
                                    <span className="font-bold text-text-primary">{item.text}</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-1.5">
                        <div className="text-xs font-bold text-text-muted">معاينة اقتطاع جوجل (60 حرفاً)</div>
                        <div className="text-base font-bold text-brand-primary">{result.serpPreview}</div>
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 4. FAQ Schema JSON-LD Generator (content-faq)
// ============================================================================

function FAQSchemaGen() {
    const [faqs, setFaqs] = useState<Array<{ q: string; a: string }>>([
        {
            q: 'هل أدوات Ri88 مجانية وتعمل بدون تسجيل؟',
            a: 'نعم، جميع الأدوات مجانية 100% وتعمل مباشرة داخل متصفحك دون رفع ملفاتك إلى أي خادم.',
        },
    ]);

    const schemaCode = useMemo(() => buildFaqSchemaJsonLd(faqs), [faqs]);

    const addFaq = () => setFaqs((prev) => [...prev, { q: '', a: '' }]);
    const removeFaq = (idx: number) => {
        if (faqs.length <= 1) return;
        setFaqs((prev) => prev.filter((_, i) => i !== idx));
    };
    const updateFaq = (idx: number, field: 'q' | 'a', value: string) => {
        setFaqs((prev) => prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)));
    };

    const copySchema = async () => {
        try {
            await navigator.clipboard.writeText(schemaCode);
            toast.success('تم نسخ كود JSON-LD بنجاح');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    return (
        <div className="space-y-5">
            <div className="space-y-3">
                {faqs.map((faq, idx) => (
                    <div
                        key={idx}
                        className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3"
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-text-muted">السؤال #{idx + 1}</span>
                            <button
                                type="button"
                                onClick={() => removeFaq(idx)}
                                disabled={faqs.length === 1}
                                aria-label="حذف السؤال"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold text-red-500 hover:bg-red-500/10 disabled:opacity-30 opacity-100 sm:opacity-75 sm:hover:opacity-100 cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                حذف
                            </button>
                        </div>
                        <ToolInput
                            value={faq.q}
                            onChange={(e) => updateFaq(idx, 'q', e.target.value)}
                            placeholder="اكتب السؤال الشائع..."
                        />
                        <ToolTextarea
                            value={faq.a}
                            onChange={(e) => updateFaq(idx, 'a', e.target.value)}
                            placeholder="اكتب الإجابة الواضحة..."
                            className="min-h-[80px]"
                        />
                    </div>
                ))}

                <ToolButton type="button" variant="secondary" onClick={addFaq}>
                    <Plus className="w-4 h-4" />
                    إضافة سؤال جديد
                </ToolButton>
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 bg-surface-raised border-b border-border-subtle">
                    <span className="text-xs font-bold text-text-primary">كود FAQPage JSON-LD الجاهز</span>
                    <ToolButton size="sm" variant="primary" onClick={copySchema}>
                        <Copy className="w-3.5 h-3.5" />
                        نسخ الكود
                    </ToolButton>
                </div>
                <pre className="p-4 text-xs font-mono text-emerald-600 overflow-x-auto" dir="ltr">
                    {schemaCode}
                </pre>
            </div>
        </div>
    );
}

// ============================================================================
// Main ContentTools Switch Barrel (Exact 4 Surviving Slugs)
// ============================================================================

export default function ContentTools({ toolId }: { toolId: string }) {
    switch (toolId) {
        case 'social-sizes':
            return <SocialSizes />;
        case 'content-seo':
            return <SEOAnalyzer />;
        case 'content-headline':
            return <HeadlineAnalyzer />;
        case 'content-faq':
            return <FAQSchemaGen />;
        default:
            return null;
    }
}
