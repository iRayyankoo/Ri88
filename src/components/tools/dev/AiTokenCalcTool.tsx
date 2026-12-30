"use client";

import React, { useMemo, useState } from 'react';
import { ToolButton, ToolInput, ToolTextarea } from '../ToolUi';
import {
    AI_PRICING_DISCLAIMER_AR,
    DEFAULT_AI_MODELS,
    DEFAULT_SAR_PER_USD,
    computeModelCosts,
    estimateTokens,
    formatSarSmart,
    formatUsdSmart,
    sanitizeNonNegative,
    type AiModelPricing,
    type AiProviderId,
} from '@/lib/tools/aiTokens';
import {
    AlertTriangle,
    Calculator,
    Coins,
    Cpu,
    FileCode2,
    RotateCcw,
    ShieldCheck,
    Sparkles,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

const SAMPLE_MIXED_PROMPT = `أنت مهندس برمجيات ومستشار تقني لمنصة Ri88 في الرياض.
قم بتحليل بيانات الطلب التالية وتوليد ملخص عربي موجز مع التحقق من ضريبة القيمة المضافة (15%):

{
  "platform": "Ri88",
  "city": "الرياض",
  "currency": "SAR",
  "items": [
    { "name": "خطة الأعمال السنوية", "qty": 2, "unitPrice": 1200 },
    { "name": "حزمة التكامل البرمجي", "qty": 1, "unitPrice": 850 }
  ],
  "vatRate": 0.15
}

Please also return a concise JSON validation summary with totalBeforeVat, vatAmount, and grandTotal.`;

const SAMPLE_ARABIC_PROMPT = `اكتب خطة تنفيذية واضحة لإطلاق خدمة رقمية جديدة في السوق السعودي متوافقة مع نظام حماية البيانات الشخصية (PDPL)، تتضمن:
١. تحديد أهداف الخدمة والجمهور المستهدف.
٢. سياسة جمع البيانات وحقوق المستخدمين في الوصول والتصحيح والحذف.
٣. مؤشرات الأداء الرئيسية خلال الربع الأول والثاني من الإطلاق.
٤. قائمة مراجعة تقنية لضمان المعالجة المحلية السريعة وتجربة المستخدم العربية الكاملة.`;

const SAMPLE_CODE_PROMPT = `export interface InvoiceSummary {
  readonly invoiceNo: string;
  readonly issueDate: string;
  readonly subtotalSar: number;
  readonly vatSar: number;
  readonly totalSar: number;
}

export function calculateVatSummary(subtotalSar: number, rate = 0.15): InvoiceSummary {
  const safeSubtotal = Number.isFinite(subtotalSar) ? Math.max(0, subtotalSar) : 0;
  const vatSar = Number((safeSubtotal * rate).toFixed(2));
  return {
    invoiceNo: 'INV-2027-001',
    issueDate: '2027-01-15',
    subtotalSar: safeSubtotal,
    vatSar,
    totalSar: Number((safeSubtotal + vatSar).toFixed(2)),
  };
}`;

function parseSafeNumberInput(raw: string, max?: number): number {
    if (!raw.trim()) return 0;
    const parsed = Number(raw);
    const nonNeg = sanitizeNonNegative(parsed);
    if (typeof max === 'number') {
        return Math.min(max, nonNeg);
    }
    return nonNeg;
}

export function AiTokenCalcTool() {
    const [promptText, setPromptText] = useState(SAMPLE_MIXED_PROMPT);
    const [models, setModels] = useState<AiModelPricing[]>(() =>
        DEFAULT_AI_MODELS.map((m) => ({ ...m }))
    );
    const [providerFilter, setProviderFilter] = useState<'all' | AiProviderId>('all');
    const [requestsPerDayRaw, setRequestsPerDayRaw] = useState('100');
    const [outputTokensRaw, setOutputTokensRaw] = useState('500');
    const [cacheHitPctRaw, setCacheHitPctRaw] = useState('0');

    const requestsPerDay = parseSafeNumberInput(requestsPerDayRaw);
    const outputTokensPerRequest = parseSafeNumberInput(outputTokensRaw);
    const cacheHitPct = parseSafeNumberInput(cacheHitPctRaw, 100);

    const estimate = useMemo(() => estimateTokens(promptText), [promptText]);

    const filteredModels = useMemo(
        () =>
            providerFilter === 'all'
                ? models
                : models.filter((m) => m.provider === providerFilter),
        [models, providerFilter]
    );

    const costRows = useMemo(
        () =>
            computeModelCosts(filteredModels, {
                inputTokensByFamily: estimate.byTokenizer,
                outputTokensPerRequest,
                requestsPerDay,
                daysPerMonth: 30,
                cacheHitRatio: cacheHitPct / 100,
                sarPerUsd: DEFAULT_SAR_PER_USD,
            }),
        [filteredModels, estimate.byTokenizer, outputTokensPerRequest, requestsPerDay, cacheHitPct]
    );

    const cheapestRow = useMemo(() => {
        if (costRows.length === 0) return null;
        return costRows.reduce((best, row) =>
            row.monthlyUsd < best.monthlyUsd ? row : best
        );
    }, [costRows]);

    const updateModelRate = (modelId: string, field: 'inputPer1M' | 'outputPer1M', raw: string) => {
        const value = parseSafeNumberInput(raw);
        setModels((prev) =>
            prev.map((m) => (m.id === modelId ? { ...m, [field]: value } : m))
        );
    };

    const resetPricing = () => {
        setModels(DEFAULT_AI_MODELS.map((m) => ({ ...m })));
        toast.success('تمت استعادة الأسعار الاسترشادية الافتراضية');
    };

    const arabicPct = Math.round(estimate.stats.arabicRatio * 100);
    const codePct = Math.round(estimate.stats.codeLikelihood * 100);

    return (
        <div className="space-y-6" dir="rtl">
            {/* Local Privacy & Advisory Header */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>معالجة محلية 100% — نصوصك لا تغادر متصفحك أبداً</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setPromptText(SAMPLE_MIXED_PROMPT)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/40 transition-colors cursor-pointer"
                    >
                        مثال مختلط
                    </button>
                    <button
                        type="button"
                        onClick={() => setPromptText(SAMPLE_ARABIC_PROMPT)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/40 transition-colors cursor-pointer"
                    >
                        مثال عربي
                    </button>
                    <button
                        type="button"
                        onClick={() => setPromptText(SAMPLE_CODE_PROMPT)}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/40 transition-colors cursor-pointer inline-flex items-center gap-1"
                    >
                        <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
                        مثال كود
                    </button>
                    <button
                        type="button"
                        onClick={() => setPromptText('')}
                        className="px-3 py-1.5 rounded-xl text-xs font-bold bg-surface-raised border border-border-subtle text-red-500 hover:border-red-500/40 transition-colors cursor-pointer inline-flex items-center gap-1"
                    >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        مسح
                    </button>
                </div>
            </div>

            {/* Prompt Input + Primary Token KPI Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-7 space-y-2">
                    <div className="flex items-center justify-between">
                        <label
                            htmlFor="ai-token-prompt"
                            className="text-sm font-bold text-text-primary flex items-center gap-2"
                        >
                            <Sparkles className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                            <span>النص أو البرومبت (عربي / إنجليزي / كود)</span>
                        </label>
                        <span className="text-xs font-mono text-text-muted" dir="ltr">
                            {estimate.estimatedBytesUtf8.toLocaleString('en-US')} bytes UTF-8
                        </span>
                    </div>
                    <ToolTextarea
                        id="ai-token-prompt"
                        dir="auto"
                        value={promptText}
                        onChange={(e) => setPromptText(e.target.value)}
                        placeholder="ألصق هنا النص العربي أو الإنجليزي أو الكود البرمجي لحساب الرموز والتكلفة فوراً..."
                        className="min-h-[240px] resize-y leading-relaxed"
                    />
                </div>

                {/* KPI & Multi-Tokenizer Breakdown */}
                <div className="lg:col-span-5 flex flex-col gap-4">
                    <div className="bg-gradient-to-br from-brand-primary/15 via-surface-base to-surface-raised border border-brand-primary/30 rounded-2xl p-5 space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-text-muted">
                                التقدير الأساسي للرموز (Tokens)
                            </span>
                            <Cpu className="w-5 h-5 text-brand-primary" aria-hidden="true" />
                        </div>
                        <div className="flex items-baseline gap-2.5 flex-wrap">
                            <span
                                data-testid="ai-token-primary-count"
                                className="text-4xl font-extrabold font-mono text-brand-primary tracking-tight"
                                dir="ltr"
                            >
                                {estimate.primaryTokens.toLocaleString('en-US')}
                            </span>
                            <span className="text-sm font-bold text-text-primary">
                                رمز (Tokens)
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border-subtle">
                            <div className="bg-surface-base/80 rounded-xl p-2.5 text-center border border-border-subtle">
                                <div className="text-[11px] font-bold text-text-muted">OpenAI o200k</div>
                                <div className="text-sm font-extrabold font-mono text-text-primary" dir="ltr">
                                    {estimate.byTokenizer.openai_o200k.toLocaleString('en-US')}
                                </div>
                            </div>
                            <div className="bg-surface-base/80 rounded-xl p-2.5 text-center border border-border-subtle">
                                <div className="text-[11px] font-bold text-text-muted">Claude</div>
                                <div className="text-sm font-extrabold font-mono text-text-primary" dir="ltr">
                                    {estimate.byTokenizer.claude.toLocaleString('en-US')}
                                </div>
                            </div>
                            <div className="bg-surface-base/80 rounded-xl p-2.5 text-center border border-border-subtle">
                                <div className="text-[11px] font-bold text-text-muted">Gemini</div>
                                <div className="text-sm font-extrabold font-mono text-text-primary" dir="ltr">
                                    {estimate.byTokenizer.gemini.toLocaleString('en-US')}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Text Analysis Stats */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-3 gap-3 text-center">
                        <div className="p-2 rounded-xl bg-surface-raised">
                            <div className="text-[11px] text-text-muted font-bold">الأحرف</div>
                            <div className="text-base font-extrabold font-mono text-text-primary" dir="ltr">
                                {estimate.stats.totalChars.toLocaleString('en-US')}
                            </div>
                        </div>
                        <div className="p-2 rounded-xl bg-surface-raised">
                            <div className="text-[11px] text-text-muted font-bold">الكلمات</div>
                            <div className="text-base font-extrabold font-mono text-text-primary" dir="ltr">
                                {estimate.stats.totalWords.toLocaleString('en-US')}
                            </div>
                        </div>
                        <div className="p-2 rounded-xl bg-surface-raised">
                            <div className="text-[11px] text-text-muted font-bold">الأسطر</div>
                            <div className="text-base font-extrabold font-mono text-text-primary" dir="ltr">
                                {estimate.stats.totalLines.toLocaleString('en-US')}
                            </div>
                        </div>
                        <div className="p-2 rounded-xl bg-surface-raised">
                            <div className="text-[11px] text-text-muted font-bold">نسبة العربية</div>
                            <div className="text-base font-extrabold font-mono text-brand-primary" dir="ltr">
                                {arabicPct}%
                            </div>
                        </div>
                        <div className="p-2 rounded-xl bg-surface-raised">
                            <div className="text-[11px] text-text-muted font-bold">كثافة الكود</div>
                            <div className="text-base font-extrabold font-mono text-text-primary" dir="ltr">
                                {codePct}%
                            </div>
                        </div>
                        <div className="p-2 rounded-xl bg-surface-raised">
                            <div className="text-[11px] text-text-muted font-bold">التشكيل / الرموز</div>
                            <div className="text-base font-extrabold font-mono text-text-primary" dir="ltr">
                                {(estimate.stats.arabicDiacriticChars + estimate.stats.emojiCount).toLocaleString('en-US')}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Monthly Budget Simulator Controls */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
                        <Calculator className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                        <span>محاكي الميزانية الشهرية (30 يوماً — الدولار = {DEFAULT_SAR_PER_USD} ر.س)</span>
                    </h3>
                    {cheapestRow && (
                        <span className="text-xs font-bold px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
                            الأكثر توفيراً: {cheapestRow.model.name} ({formatSarSmart(cheapestRow.monthlySar)} / شهرياً)
                        </span>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                        <label
                            htmlFor="ai-requests-per-day"
                            className="block text-xs font-bold text-text-muted"
                        >
                            عدد الطلبات اليومية (Requests/Day)
                        </label>
                        <ToolInput
                            id="ai-requests-per-day"
                            type="number"
                            min={0}
                            step={10}
                            dir="ltr"
                            value={requestsPerDayRaw}
                            onChange={(e) => setRequestsPerDayRaw(e.target.value)}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label
                            htmlFor="ai-output-tokens"
                            className="block text-xs font-bold text-text-muted"
                        >
                            متوسط رموز الرد (Output Tokens)
                        </label>
                        <ToolInput
                            id="ai-output-tokens"
                            type="number"
                            min={0}
                            step={50}
                            dir="ltr"
                            value={outputTokensRaw}
                            onChange={(e) => setOutputTokensRaw(e.target.value)}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label
                            htmlFor="ai-cache-hit-pct"
                            className="block text-xs font-bold text-text-muted"
                        >
                            نسبة التخزين المؤقت (Prompt Caching %)
                        </label>
                        <ToolInput
                            id="ai-cache-hit-pct"
                            type="number"
                            min={0}
                            max={100}
                            step={5}
                            dir="ltr"
                            value={cacheHitPctRaw}
                            onChange={(e) => setCacheHitPctRaw(e.target.value)}
                        />
                    </div>
                </div>
            </div>

            {/* Model Cost Comparison Table */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-bold text-text-primary flex items-center gap-2 ml-2">
                            <Coins className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                            <span>مقارنة تكلفة النماذج (قابل للتعديل يدوياً)</span>
                        </h3>
                        {(
                            [
                                { id: 'all', label: 'الكل (9)' },
                                { id: 'google', label: 'Gemini' },
                                { id: 'openai', label: 'OpenAI GPT' },
                                { id: 'anthropic', label: 'Claude' },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setProviderFilter(tab.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    providerFilter === tab.id
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <ToolButton variant="outline" size="sm" onClick={resetPricing}>
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>استعادة الأسعار</span>
                    </ToolButton>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                        <thead>
                            <tr className="border-b border-border-subtle text-text-muted text-xs">
                                <th className="text-right py-3 px-2 font-bold">النموذج</th>
                                <th className="text-center py-3 px-2 font-bold">المدخلات ($/1M)</th>
                                <th className="text-center py-3 px-2 font-bold">المخرجات ($/1M)</th>
                                <th className="text-center py-3 px-2 font-bold">تكلفة الطلب</th>
                                <th className="text-center py-3 px-2 font-bold">الشهري (USD)</th>
                                <th className="text-center py-3 px-2 font-bold">الشهري (ر.س)</th>
                                <th className="text-center py-3 px-2 font-bold">نافذة السياق</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle/60">
                            {costRows.map((row) => (
                                <tr
                                    key={row.model.id}
                                    className="hover:bg-surface-raised/60 transition-colors"
                                >
                                    <td className="py-3 px-2">
                                        <div className="font-bold text-text-primary" dir="ltr">
                                            {row.model.name}
                                        </div>
                                        <div className="text-[11px] text-text-muted flex items-center gap-1.5">
                                            <span>{row.model.providerAr}</span>
                                            <span>•</span>
                                            <span>{row.model.tierAr}</span>
                                        </div>
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.05}
                                            dir="ltr"
                                            aria-label={`سعر الإدخال لكل مليون رمز لنموذج ${row.model.name}`}
                                            value={row.model.inputPer1M}
                                            onChange={(e) =>
                                                updateModelRate(row.model.id, 'inputPer1M', e.target.value)
                                            }
                                            className="w-20 px-2 py-1 rounded-lg bg-surface-raised border border-border-subtle text-center font-mono text-xs text-text-primary focus:outline-none focus:border-brand-primary"
                                        />
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.1}
                                            dir="ltr"
                                            aria-label={`سعر الإخراج لكل مليون رمز لنموذج ${row.model.name}`}
                                            value={row.model.outputPer1M}
                                            onChange={(e) =>
                                                updateModelRate(row.model.id, 'outputPer1M', e.target.value)
                                            }
                                            className="w-20 px-2 py-1 rounded-lg bg-surface-raised border border-border-subtle text-center font-mono text-xs text-text-primary focus:outline-none focus:border-brand-primary"
                                        />
                                    </td>
                                    <td className="py-3 px-2 text-center font-mono text-xs text-text-primary" dir="ltr">
                                        {formatUsdSmart(row.singleRequestTotalUsd)}
                                    </td>
                                    <td className="py-3 px-2 text-center font-mono font-bold text-text-primary" dir="ltr">
                                        {formatUsdSmart(row.monthlyUsd)}
                                    </td>
                                    <td className="py-3 px-2 text-center font-mono font-bold text-brand-primary">
                                        {formatSarSmart(row.monthlySar)}
                                    </td>
                                    <td className="py-3 px-2 text-center">
                                        <div className="text-xs font-mono text-text-muted" dir="ltr">
                                            {(row.model.contextWindow / 1000).toLocaleString('en-US')}K
                                        </div>
                                        {row.exceedsContext ? (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                                <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                                                تجاوز السياق
                                            </span>
                                        ) : (
                                            <span className="text-[10px] font-mono text-text-muted" dir="ltr">
                                                {row.contextUsagePct.toFixed(2)}%
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                <p className="text-xs text-text-muted pt-2 border-t border-border-subtle">
                    * {AI_PRICING_DISCLAIMER_AR}. تقديرات الرموز تقريبية متعددة السكربتات (العربية، التشكيل، الإنجليزية، الكود والرموز التعبيرية) ولا تُرسل أي بيانات لخوادم خارجية.
                </p>
            </div>
        </div>
    );
}
