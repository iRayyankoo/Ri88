"use client";

import React, { useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolCheckbox, ToolInput } from '../ToolUi';
import { CalculatorSummaryExport } from '../calculators/CalculatorSummaryExport';
import {
    calculateSaudiInheritance,
    fFormat,
    SHARIA_ADVISORY_DISCLAIMER_AR,
    type DeceasedGender,
    type HeirId,
    type InheritanceHeirsInput,
} from '@/lib/tools/saudiInheritance';
import { AlertTriangle, RotateCcw, Scale, ShieldAlert, Sparkles } from 'lucide-react';

function fmtMoney(n: number): string {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const CHART_COLORS = [
    '#14B8A6',
    '#10B981',
    '#6366F1',
    '#F59E0B',
    '#EC4899',
    '#0EA5E9',
    '#8B5CF6',
    '#EF4444',
    '#84CC16',
    '#F97316',
];

const INITIAL_HEIRS: Record<HeirId, number> = {
    husband: 0,
    wives: 0,
    father: 0,
    mother: 0,
    paternalGrandfather: 0,
    maternalGrandmother: 0,
    paternalGrandmother: 0,
    sons: 0,
    daughters: 0,
    sonsOfSon: 0,
    daughtersOfSon: 0,
    fullBrothers: 0,
    fullSisters: 0,
    paternalBrothers: 0,
    paternalSisters: 0,
    maternalBrothers: 0,
    maternalSisters: 0,
};

const SAMPLE_HEIRS: Record<HeirId, number> = {
    ...INITIAL_HEIRS,
    wives: 1,
    father: 1,
    mother: 1,
    sons: 2,
    daughters: 1,
};

export function SaudiInheritanceTool() {
    const [deceasedGender, setDeceasedGender] = useState<DeceasedGender>('male');
    const [estateValue, setEstateValue] = useState('240000');
    const [funeralExpenses, setFuneralExpenses] = useState('0');
    const [debts, setDebts] = useState('0');
    const [willAmount, setWillAmount] = useState('0');
    const [capWillAtThird, setCapWillAtThird] = useState(true);
    const [heirs, setHeirs] = useState<Record<HeirId, number>>(INITIAL_HEIRS);

    const setHeirCount = (id: HeirId, value: number, max: number) => {
        const clamped = Math.max(0, Math.min(max, Math.trunc(value) || 0));
        setHeirs((prev) => ({ ...prev, [id]: clamped }));
    };

    const handleGenderChange = (next: DeceasedGender) => {
        setDeceasedGender(next);
        setHeirs((prev) => ({
            ...prev,
            husband: next === 'female' ? prev.husband : 0,
            wives: next === 'male' ? prev.wives : 0,
        }));
    };

    const handleReset = () => {
        setDeceasedGender('male');
        setEstateValue('240000');
        setFuneralExpenses('0');
        setDebts('0');
        setWillAmount('0');
        setCapWillAtThird(true);
        setHeirs(INITIAL_HEIRS);
    };

    const handleLoadSample = () => {
        setDeceasedGender('male');
        setEstateValue('240000');
        setFuneralExpenses('0');
        setDebts('0');
        setWillAmount('0');
        setCapWillAtThird(true);
        setHeirs(SAMPLE_HEIRS);
    };

    const heirsInput = useMemo<InheritanceHeirsInput>(() => ({ ...heirs }), [heirs]);

    const res = useMemo(
        () =>
            calculateSaudiInheritance({
                estateValue: parseFloat(estateValue) || 0,
                funeralExpenses: parseFloat(funeralExpenses) || 0,
                debts: parseFloat(debts) || 0,
                willAmount: parseFloat(willAmount) || 0,
                capWillAtThird,
                deceasedGender,
                heirs: heirsInput,
            }),
        [estateValue, funeralExpenses, debts, willAmount, capWillAtThird, deceasedGender, heirsInput]
    );

    const renderCounter = (id: HeirId, label: string, max: number) => {
        const count = heirs[id];
        return (
            <div
                key={id}
                className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition-colors ${
                    count > 0
                        ? 'bg-brand-primary/8 border-brand-primary/40'
                        : 'bg-surface-raised border-border-subtle'
                }`}
            >
                <span className="font-bold text-text-primary">{label}</span>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setHeirCount(id, count - 1, max)}
                        disabled={count <= 0}
                        className="w-7 h-7 rounded-lg bg-surface-base border border-border-subtle font-bold text-text-primary disabled:opacity-40 cursor-pointer"
                        aria-label={`إنقاص ${label}`}
                    >
                        −
                    </button>
                    <span
                        data-testid={`heir-count-${id}`}
                        className="w-6 text-center font-mono font-black text-text-primary"
                    >
                        {count}
                    </span>
                    <button
                        type="button"
                        onClick={() => setHeirCount(id, count + 1, max)}
                        disabled={count >= max}
                        className="w-7 h-7 rounded-lg bg-brand-primary text-white font-bold disabled:opacity-40 cursor-pointer"
                        aria-label={`زيادة ${label}`}
                    >
                        +
                    </button>
                </div>
            </div>
        );
    };

    const renderToggle = (id: HeirId, label: string) => {
        const active = heirs[id] === 1;
        return (
            <button
                key={id}
                type="button"
                aria-pressed={active}
                data-testid={`heir-${id}`}
                onClick={() => setHeirCount(id, active ? 0 : 1, 1)}
                className={`p-2.5 rounded-xl border text-xs font-bold text-right flex items-center justify-between cursor-pointer transition-colors ${
                    active
                        ? 'bg-brand-primary text-white border-brand-primary'
                        : 'bg-surface-raised text-text-muted border-border-subtle hover:text-text-primary'
                }`}
            >
                <span>{label}</span>
                <span className="text-[11px]">{active ? 'موجود ✓' : 'غير موجود'}</span>
            </button>
        );
    };

    const disclaimerBanner = (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-text-muted leading-relaxed">
                <strong className="text-amber-700 dark:text-amber-300">تنبيه شرعي وقانوني استرشادي: </strong>
                {res.advisoryDisclaimerAr || SHARIA_ADVISORY_DISCLAIMER_AR}
            </p>
        </div>
    );

    const resultsPanel = res.valid ? (
        <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                <div className="text-xs font-bold text-text-muted">صافي التركة القابلة للقسمة</div>
                <div className="text-3xl sm:text-4xl font-black font-mono text-brand-primary">
                    {fmtMoney(res.netEstate)} <span className="text-base font-cairo">ر.س</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-brand-primary/10 text-brand-primary border border-brand-primary/25">
                        {res.caseTypeLabelAr}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-surface-glass text-text-primary border border-border-subtle font-mono">
                        أصل المسألة: {res.originalBase}
                        {res.adjustedBase !== res.originalBase ? ` ← ${res.adjustedBase}` : ''}
                    </span>
                </div>
            </div>

            {res.willWarningAr && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{res.willWarningAr}</span>
                </div>
            )}

            {res.specialCasesAr.length > 0 && (
                <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/25 text-xs space-y-1">
                    <div className="font-bold text-indigo-700 dark:text-indigo-300">قواعد شرعية خاصة مطبّقة:</div>
                    {res.specialCasesAr.map((sc, i) => (
                        <div key={i} className="text-text-primary">
                            • {sc}
                        </div>
                    ))}
                </div>
            )}

            {/* Shares Table */}
            <div className="rounded-xl border border-border-subtle bg-surface-base overflow-hidden">
                <div className="px-3 py-2 text-xs font-bold text-text-muted bg-surface-glass border-b border-border-subtle flex items-center justify-between">
                    <span>جدول أنصبة الورثة الشرعية</span>
                    <span className="font-mono">{res.shares.length} فئات وارثة</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-[11px] text-right">
                        <thead className="bg-surface-raised border-b border-border-subtle text-text-muted">
                            <tr>
                                <th className="p-2.5">الوارث</th>
                                <th className="p-2.5">العدد</th>
                                <th className="p-2.5">النصيب / الكسر</th>
                                <th className="p-2.5">النسبة</th>
                                <th className="p-2.5">نصيب الفرد</th>
                                <th className="p-2.5">إجمالي الفئة</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border-subtle">
                            {res.shares.map((s) => (
                                <tr key={s.id} className="align-top">
                                    <td className="p-2.5">
                                        <div className="font-bold text-text-primary">{s.labelAr}</div>
                                        <div className="text-[10px] text-brand-primary font-semibold">{s.basisLabelAr}</div>
                                        <div className="text-[10px] text-text-muted">{s.reasonAr}</div>
                                    </td>
                                    <td className="p-2.5 font-mono font-bold text-text-primary">{s.count}</td>
                                    <td className="p-2.5 font-mono font-bold text-brand-primary">
                                        <div>{s.groupFractionStr}</div>
                                        {s.count > 1 && (
                                            <div className="text-[10px] text-text-muted">للفرد: {s.perPersonFractionStr}</div>
                                        )}
                                    </td>
                                    <td className="p-2.5 font-mono text-text-primary">{s.groupPct}%</td>
                                    <td className="p-2.5 font-mono font-bold text-text-primary">
                                        {fmtMoney(s.perPersonAmount)} ر.س
                                    </td>
                                    <td className="p-2.5 font-mono font-black text-emerald-600">
                                        {fmtMoney(s.groupAmount)} ر.س
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {res.unallocatedNoteAr && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs space-y-1">
                    <div className="font-bold text-amber-700 dark:text-amber-300">
                        المتبقي غير الموزع: {fFormat(res.unallocatedFraction)} ({fmtMoney(res.unallocatedAmount)} ر.س)
                    </div>
                    <p className="text-text-muted leading-relaxed">{res.unallocatedNoteAr}</p>
                </div>
            )}

            {res.blockedHeirs.length > 0 && (
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle text-xs space-y-1.5">
                    <div className="font-bold text-red-600 dark:text-red-400">الورثة المحجوبون (الحجب) وسببه:</div>
                    {res.blockedHeirs.map((b) => (
                        <div key={`${b.id}-${b.blockedByAr}`} className="flex justify-between gap-2 text-text-muted">
                            <span className="font-bold text-text-primary">
                                {b.labelAr} ({b.count})
                            </span>
                            <span className="text-left">محجوب بـ: {b.blockedByAr}</span>
                        </div>
                    ))}
                </div>
            )}

            <CalculatorSummaryExport
                payload={{
                    toolSlug: 'saudi-inheritance',
                    titleAr: 'تقرير تقسيم الميراث الشرعي (الفرائض)',
                    subtitleAr: `${res.caseTypeLabelAr} — أصل المسألة: ${res.originalBase}${res.adjustedBase !== res.originalBase ? ` ← ${res.adjustedBase}` : ''}`,
                    heroLabel: 'صافي التركة الموزعة',
                    heroValue: `${fmtMoney(res.netEstate)} ر.س`,
                    metrics: [
                        { label: 'إجمالي التركة', value: `${fmtMoney(res.estateValue)} ر.س` },
                        { label: 'مؤنة التجهيز والديون', value: `${fmtMoney(res.funeralExpenses + res.debts)} ر.س` },
                        { label: 'الوصية المنفذة', value: `${fmtMoney(res.appliedWill)} ر.س` },
                        { label: 'صافي التركة للقسمة', value: `${fmtMoney(res.netEstate)} ر.س`, accent: true },
                    ],
                    table: {
                        titleAr: 'جدول أنصبة الورثة',
                        headers: ['الوارث', 'العدد', 'الكسر', 'النسبة', 'نصيب الفرد (ر.س)', 'المجموع (ر.س)'],
                        rows: res.shares.map((s) => [
                            s.labelAr,
                            String(s.count),
                            s.groupFractionStr,
                            `${s.groupPct}%`,
                            fmtMoney(s.perPersonAmount),
                            fmtMoney(s.groupAmount),
                        ]),
                    },
                    chart:
                        res.shares.length > 0
                            ? {
                                  kind: 'donut',
                                  titleAr: 'توزيع أنصبة الورثة من التركة',
                                  unit: res.netEstate > 0 ? 'ر.س' : '%',
                                  data: [
                                      ...res.shares.map((s, idx) => ({
                                          name: s.labelAr,
                                          value: res.netEstate > 0 ? s.groupAmount : s.groupPct,
                                          color: CHART_COLORS[idx % CHART_COLORS.length],
                                      })),
                                      ...(res.unallocatedAmount > 0
                                          ? [
                                                {
                                                    name: 'المتبقي (ذوو الأرحام / بيت المال)',
                                                    value: res.unallocatedAmount,
                                                    color: '#64748B',
                                                },
                                            ]
                                          : []),
                                  ].filter((d) => d.value > 0),
                              }
                            : undefined,
                    disclaimerAr: res.advisoryDisclaimerAr,
                    filenameBase: 'ri88-saudi-inheritance',
                }}
            />

            {/* Prominent Sharia Advisory Disclaimer */}
            {disclaimerBanner}
        </div>
    ) : (
        <div className="space-y-4">
            <div
                role="alert"
                className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-bold"
            >
                {res.errorAr}
            </div>
            {disclaimerBanner}
        </div>
    );

    return (
        <ToolShell results={resultsPanel}>
            <div className="space-y-5">
                {/* Gender & Reset */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-brand-primary">
                        <Scale className="w-4 h-4" aria-hidden="true" />
                        <span>جنس المتوفى وبيانات التركة</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleLoadSample}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-surface-base border border-border-subtle text-text-muted hover:text-brand-primary cursor-pointer"
                        >
                            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تحميل مثال جاهز</span>
                        </button>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-surface-base border border-border-subtle text-text-muted hover:text-brand-primary cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تصفير الكل</span>
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        data-testid="inheritance-gender-male"
                        onClick={() => handleGenderChange('male')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            deceasedGender === 'male' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        المتوفى ذكر (رجل)
                    </button>
                    <button
                        type="button"
                        data-testid="inheritance-gender-female"
                        onClick={() => handleGenderChange('female')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            deceasedGender === 'female' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        المتوفاة أنثى (امرأة)
                    </button>
                </div>

                {/* Estate & Deductions */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="إجمالي قيمة التركة (ر.س — يمكنك وضع 0 لعرض الكسور فقط)">
                            <ToolInput
                                type="number"
                                min={0}
                                step="any"
                                dir="ltr"
                                value={estateValue}
                                onChange={(e) => setEstateValue(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="مؤنة التجهيز والدفن (ر.س)">
                            <ToolInput
                                type="number"
                                min={0}
                                step="any"
                                dir="ltr"
                                value={funeralExpenses}
                                onChange={(e) => setFuneralExpenses(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="الديون المستحقة على المتوفى (ر.س)">
                            <ToolInput
                                type="number"
                                min={0}
                                step="any"
                                dir="ltr"
                                value={debts}
                                onChange={(e) => setDebts(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="مبلغ الوصية الشرعية (ر.س)">
                            <ToolInput
                                type="number"
                                min={0}
                                step="any"
                                dir="ltr"
                                value={willAmount}
                                onChange={(e) => setWillAmount(e.target.value)}
                            />
                        </ToolInputRow>
                    </div>
                    <ToolCheckbox
                        label="تقييد الوصية تلقائياً بحد الثلث الشرعي (المادتان 176 و200)"
                        checked={capWillAtThird}
                        onChange={setCapWillAtThird}
                    />
                </div>

                {/* Spouse & Parents / Grandparents */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">1. الزوجية والأصول (الأبوان والأجداد)</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {deceasedGender === 'female'
                            ? renderToggle('husband', 'الزوج')
                            : renderCounter('wives', 'الزوجات (حتى 4)', 4)}
                        {renderToggle('father', 'الأب')}
                        {renderToggle('mother', 'الأم')}
                        {renderToggle('paternalGrandfather', 'الجد (أبو الأب)')}
                        {renderToggle('maternalGrandmother', 'الجدة لأم')}
                        {renderToggle('paternalGrandmother', 'الجدة لأب')}
                    </div>
                </div>

                {/* Descendants */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">2. الفروع (الأبناء والبنات وأولاد الابن)</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {renderCounter('sons', 'الأبناء (الابن)', 20)}
                        {renderCounter('daughters', 'البنات (البنت)', 20)}
                        {renderCounter('sonsOfSon', 'أبناء الابن (ابن الابن)', 20)}
                        {renderCounter('daughtersOfSon', 'بنات الابن (بنت الابن)', 20)}
                    </div>
                </div>

                {/* Siblings */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">3. الحواشي (الإخوة والأخوات)</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {renderCounter('fullBrothers', 'الإخوة الأشقاء', 20)}
                        {renderCounter('fullSisters', 'الأخوات الشقيقات', 20)}
                        {renderCounter('paternalBrothers', 'الإخوة لأب', 20)}
                        {renderCounter('paternalSisters', 'الأخوات لأب', 20)}
                        {renderCounter('maternalBrothers', 'الإخوة لأم', 20)}
                        {renderCounter('maternalSisters', 'الأخوات لأم', 20)}
                    </div>
                </div>
            </div>
        </ToolShell>
    );
}
