"use client";

import React, { useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from './ToolShell';
import { ToolInput } from './ToolUi';
import {
    calculateCAGR,
    calculateMarkup,
    calculateProfitMargin,
} from '@/lib/tools/finance';

interface ToolProps {
    toolId: string;
}

function ProfitMarginCalc() {
    const [revenue, setRevenue] = useState('1000');
    const [cost, setCost] = useState('650');

    const res = useMemo(
        () => calculateProfitMargin(parseFloat(revenue), parseFloat(cost)),
        [revenue, cost]
    );

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-3">
                        <div className="p-4 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                            <div className="text-xs font-bold text-text-muted">هامش الربح الإجمالي (Gross Margin)</div>
                            <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                                {res.marginPct.toFixed(2)}%
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center">
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-xs font-bold text-text-muted">صافي الربح</div>
                                <div
                                    className={`text-lg font-black font-mono mt-1 ${
                                        res.profit >= 0 ? 'text-emerald-600' : 'text-red-600'
                                    }`}
                                >
                                    {res.profit.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-xs font-bold text-text-muted">نسبة الزيادة المقابلة (Markup)</div>
                                <div className="text-lg font-black font-mono text-text-primary mt-1">
                                    {res.impliedMarkupPct !== null ? `${res.impliedMarkupPct.toFixed(2)}%` : '—'}
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="سعر البيع / الإيرادات (ر.س)">
                    <ToolInput
                        type="number"
                        min={0}
                        step="any"
                        value={revenue}
                        onChange={(e) => setRevenue(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>
                <ToolInputRow label="التكلفة الإجمالية (ر.س)">
                    <ToolInput
                        type="number"
                        min={0}
                        step="any"
                        value={cost}
                        onChange={(e) => setCost(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

function MarkupCalc() {
    const [cost, setCost] = useState('400');
    const [markup, setMarkup] = useState('25');

    const res = useMemo(
        () => calculateMarkup(parseFloat(cost), parseFloat(markup)),
        [cost, markup]
    );

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-3">
                        <div className="p-4 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                            <div className="text-xs font-bold text-text-muted">سعر البيع المقترح</div>
                            <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                                {res.sellingPrice.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center">
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-xs font-bold text-text-muted">الربح لكل وحدة</div>
                                <div className="text-lg font-black font-mono text-emerald-600 mt-1">
                                    {res.unitProfit.toLocaleString('en-US', { minimumFractionDigits: 2 })} ر.س
                                </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-xs font-bold text-text-muted">هامش الربح المقابل (Margin)</div>
                                <div className="text-lg font-black font-mono text-text-primary mt-1">
                                    {res.impliedMarginPct.toFixed(2)}%
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="تكلفة المنتج / الخدمة (ر.س)">
                    <ToolInput
                        type="number"
                        min={0}
                        step="any"
                        value={cost}
                        onChange={(e) => setCost(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>
                <ToolInputRow label="نسبة الزيادة المستهدفة (Markup %)">
                    <ToolInput
                        type="number"
                        step="any"
                        value={markup}
                        onChange={(e) => setMarkup(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

function computeCagrSummary(s: number, e: number, y: number) {
    const res = calculateCAGR(s, e, y);
    const trajectory: Array<{ year: number; value: number }> = [];
    if (res.valid && Number.isFinite(y) && y <= 30) {
        const steps = Math.min(20, Math.ceil(y));
        const rate = res.cagrPct / 100;
        let allFinite = true;
        for (let idx = 0; idx <= steps; idx++) {
            const val = Math.round(s * Math.pow(1 + rate, idx) * 100) / 100;
            if (!Number.isFinite(val)) {
                allFinite = false;
                break;
            }
            trajectory.push({ year: idx, value: val });
        }
        if (!allFinite) {
            trajectory.length = 0;
        }
    }
    return { res, trajectory };
}

function CAGRCalc() {
    const [startVal, setStartVal] = useState('100000');
    const [endVal, setEndVal] = useState('250000');
    const [years, setYears] = useState('5');

    const s = parseFloat(startVal);
    const e = parseFloat(endVal);
    const y = parseFloat(years);

    const { res, trajectory } = useMemo(() => computeCagrSummary(s, e, y), [s, e, y]);

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                            <div className="text-xs font-bold text-text-muted">معدل النمو السنوي المركب (CAGR)</div>
                            <div
                                className={`text-4xl font-black font-mono mt-1 ${
                                    res.cagrPct >= 0 ? 'text-brand-primary' : 'text-red-600'
                                }`}
                            >
                                {res.cagrPct.toFixed(2)}%
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">النمو التراكمي الكلي</div>
                                <div className="text-base font-black font-mono text-text-primary mt-0.5">
                                    {res.cumulativeGrowthPct >= 0 ? '+' : ''}
                                    {res.cumulativeGrowthPct.toFixed(2)}%
                                </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">الفرق المطلق</div>
                                <div className="text-base font-black font-mono text-emerald-600 mt-0.5">
                                    {res.absoluteChange >= 0 ? '+' : ''}
                                    {res.absoluteChange.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                </div>
                            </div>
                        </div>

                        {trajectory.length > 0 && (
                            <div className="rounded-xl border border-border-subtle bg-surface-base overflow-hidden">
                                <div className="px-3 py-2 text-xs font-bold text-text-muted border-b border-border-subtle bg-surface-glass">
                                    المسار السنوي المتوقع
                                </div>
                                <div className="max-h-44 overflow-y-auto divide-y divide-border-subtle text-xs">
                                    {trajectory.map((pt) => (
                                        <div key={pt.year} className="px-3 py-2 flex justify-between">
                                            <span className="text-text-muted">السنة {pt.year}</span>
                                            <span className="font-mono font-bold text-text-primary">
                                                {pt.value.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="القيمة الابتدائية (البداية)">
                    <ToolInput
                        type="number"
                        min={0.01}
                        step="any"
                        value={startVal}
                        onChange={(e) => setStartVal(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>
                <ToolInputRow label="القيمة النهائية (النهاية)">
                    <ToolInput
                        type="number"
                        min={0.01}
                        step="any"
                        value={endVal}
                        onChange={(e) => setEndVal(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>
                <ToolInputRow label="عدد السنوات">
                    <ToolInput
                        type="number"
                        min={0.1}
                        step="any"
                        value={years}
                        onChange={(e) => setYears(e.target.value)}
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

export default function BusinessTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'bus-margin':
            return <ProfitMarginCalc />;
        case 'bus-markup':
            return <MarkupCalc />;
        case 'bus-cagr':
            return <CAGRCalc />;
        default:
            return null;
    }
}
