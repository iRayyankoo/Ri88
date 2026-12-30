"use client";

import React, { useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolInput } from '../ToolUi';
import { CalculatorSummaryExport } from '../calculators/CalculatorSummaryExport';
import {
    calculateSamaMaxAdminFee,
    calculateSaudiCarLease,
    type CarLeasePaymentMode,
    type CarLeaseRateType,
} from '@/lib/tools/saudiCarLease';
import { AlertTriangle, Sparkles } from 'lucide-react';

function fmtMoney(n: number): string {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function SaudiCarLeaseTool() {
    const [carPrice, setCarPrice] = useState('120000');
    const [downValue, setDownValue] = useState('10');
    const [downMode, setDownMode] = useState<CarLeasePaymentMode>('percent');
    const [balloonValue, setBalloonValue] = useState('25');
    const [balloonMode, setBalloonMode] = useState<CarLeasePaymentMode>('percent');
    const [years, setYears] = useState('5');
    const [profitRate, setProfitRate] = useState('4.5');
    const [rateType, setRateType] = useState<CarLeaseRateType>('flat');
    const [insuranceRate, setInsuranceRate] = useState('3.5');
    const [adminFees, setAdminFees] = useState('1080');

    const parsedCarPrice = parseFloat(carPrice) || 0;
    const parsedDownVal = parseFloat(downValue) || 0;
    const estimatedFinanced = Math.max(
        0,
        parsedCarPrice - (downMode === 'percent' ? (parsedCarPrice * parsedDownVal) / 100 : parsedDownVal)
    );
    const samaCapPreview = calculateSamaMaxAdminFee(estimatedFinanced);

    const res = useMemo(
        () =>
            calculateSaudiCarLease({
                carPrice: parseFloat(carPrice) || 0,
                downPaymentValue: parseFloat(downValue) || 0,
                downPaymentMode: downMode,
                balloonValue: parseFloat(balloonValue) || 0,
                balloonMode,
                years: parseFloat(years) || 0,
                annualProfitRate: parseFloat(profitRate) || 0,
                rateType,
                annualInsuranceRate: parseFloat(insuranceRate) || 0,
                adminFees: parseFloat(adminFees) || 0,
            }),
        [carPrice, downValue, downMode, balloonValue, balloonMode, years, profitRate, rateType, insuranceRate, adminFees]
    );

    const resultsPanel = res.valid ? (
        <div className="space-y-4">
            <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                <div className="text-xs font-bold text-text-muted">القسط الشهري التقديري (شامل التأمين)</div>
                <div className="text-3xl sm:text-4xl font-black font-mono text-brand-primary">
                    {fmtMoney(res.monthlyInstallment)} <span className="text-base font-cairo">ر.س</span>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-full bg-brand-primary/10 text-brand-primary border border-brand-primary/25">
                        النسبة السنوية الفعلية (APR): {res.effectiveAprPct}%
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-surface-glass text-text-muted border border-border-subtle">
                        العائد المركب (EAR): {res.effectiveEarPct}%
                    </span>
                </div>
                {res.tafqeetMonthlyAr && (
                    <div className="p-2 rounded-lg bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                        {res.tafqeetMonthlyAr}
                    </div>
                )}
            </div>

            {res.adminFeesExceedsSamaCap && (
                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">
                        تنبيه ضوابط البنك المركزي السعودي (ساما): الرسوم الإدارية المدخلة ({fmtMoney(res.adminFees)} ر.س) تتجاوز السقف النظامي البالغ {fmtMoney(res.samaMaxAdminFee)} ر.س (1% من مبلغ التمويل بحد أقصى 5,000 ر.س).
                    </span>
                </div>
            )}

            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">الدفعة الأولى ({res.downPaymentPct}%)</span>
                    <span className="font-mono font-bold text-text-primary">{fmtMoney(res.downPayment)} ر.س</span>
                </div>
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">مبلغ التمويل الصافي</span>
                    <span className="font-mono font-bold text-text-primary">{fmtMoney(res.financedAmount)} ر.س</span>
                </div>
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">الدفعة الأخيرة / التملك ({res.balloonPct}%)</span>
                    <span className="font-mono font-bold text-amber-600">{fmtMoney(res.balloonPayment)} ر.س</span>
                </div>
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">إجمالي الأرباح ({res.rateType === 'flat' ? 'ثابت' : 'متناقص'})</span>
                    <span className="font-mono font-bold text-text-primary">{fmtMoney(res.totalProfit)} ر.س</span>
                </div>
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">إجمالي التأمين الشامل ({res.months} شهراً)</span>
                    <span className="font-mono font-bold text-text-primary">{fmtMoney(res.totalInsurance)} ر.س</span>
                </div>
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">الرسوم الإدارية</span>
                    <span className="font-mono font-bold text-text-primary">{fmtMoney(res.adminFees)} ر.س</span>
                </div>
                <div className="p-3 flex justify-between">
                    <span className="text-text-muted">إجمالي التكلفة الإضافية فوق سعر الكاش</span>
                    <span className="font-mono font-bold text-red-600">+{fmtMoney(res.totalExtraCost)} ر.س</span>
                </div>
                <div className="p-3 flex justify-between">
                    <span className="font-bold text-text-primary">إجمالي المبلغ المدفوع للتملك</span>
                    <span className="font-mono font-black text-brand-primary">{fmtMoney(res.totalPaid)} ر.س</span>
                </div>
            </div>

            {res.schedule.length > 0 && (
                <div className="rounded-xl border border-border-subtle bg-surface-base overflow-hidden">
                    <div className="px-3 py-2 text-xs font-bold text-text-muted bg-surface-glass border-b border-border-subtle">
                        جدول السداد السنوي ({res.months} شهراً)
                    </div>
                    <div className="max-h-56 overflow-y-auto">
                        <table className="w-full text-[11px] text-right">
                            <thead className="sticky top-0 bg-surface-raised border-b border-border-subtle text-text-muted">
                                <tr>
                                    <th className="p-2">السنة</th>
                                    <th className="p-2">الأصل</th>
                                    <th className="p-2">الربح</th>
                                    <th className="p-2">التأمين</th>
                                    <th className="p-2">المتبقي</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border-subtle font-mono">
                                {res.schedule.map((row) => (
                                    <tr key={row.year}>
                                        <td className="p-2 font-bold text-text-primary">{row.year}</td>
                                        <td className="p-2 text-emerald-600">{fmtMoney(row.principalPaid)}</td>
                                        <td className="p-2 text-amber-600">{fmtMoney(row.profitPaid)}</td>
                                        <td className="p-2 text-indigo-500">{fmtMoney(row.insurancePaid)}</td>
                                        <td className="p-2 text-text-muted">{fmtMoney(row.remainingBalance)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <CalculatorSummaryExport
                payload={{
                    toolSlug: 'saudi-car-lease',
                    titleAr: 'تقرير التأجير التمويلي للسيارات (السعودية)',
                    subtitleAr: `${res.months} شهراً — هامش ربح ${res.rateType === 'flat' ? 'ثابت' : 'متناقص'} ${profitRate}% — APR ${res.effectiveAprPct}%`,
                    heroLabel: 'القسط الشهري الشامل للتأمين',
                    heroValue: `${fmtMoney(res.monthlyInstallment)} ر.س`,
                    tafqeetAr: res.tafqeetMonthlyAr || undefined,
                    metrics: [
                        { label: 'سعر السيارة نقداً', value: `${fmtMoney(res.carPrice)} ر.س` },
                        { label: `الدفعة الأولى (${res.downPaymentPct}%)`, value: `${fmtMoney(res.downPayment)} ر.س` },
                        { label: `الدفعة الأخيرة / البالون (${res.balloonPct}%)`, value: `${fmtMoney(res.balloonPayment)} ر.س` },
                        { label: 'مبلغ التمويل', value: `${fmtMoney(res.financedAmount)} ر.س` },
                        { label: 'إجمالي الأرباح', value: `${fmtMoney(res.totalProfit)} ر.س` },
                        { label: 'إجمالي التأمين الشامل', value: `${fmtMoney(res.totalInsurance)} ر.س` },
                        { label: 'الرسوم الإدارية', value: `${fmtMoney(res.adminFees)} ر.س` },
                        { label: 'النسبة الفعلية السنوية (APR)', value: `${res.effectiveAprPct}%`, accent: true },
                        { label: 'إجمالي التكلفة الإضافية', value: `${fmtMoney(res.totalExtraCost)} ر.س` },
                        { label: 'إجمالي المبلغ المدفوع للتملك', value: `${fmtMoney(res.totalPaid)} ر.س`, accent: true },
                    ],
                    table: {
                        titleAr: 'جدول السداد السنوي',
                        headers: ['السنة', 'الأصل (ر.س)', 'الربح (ر.س)', 'التأمين (ر.س)', 'المتبقي (ر.س)'],
                        rows: res.schedule.map((r) => [
                            String(r.year),
                            fmtMoney(r.principalPaid),
                            fmtMoney(r.profitPaid),
                            fmtMoney(r.insurancePaid),
                            fmtMoney(r.remainingBalance),
                        ]),
                    },
                    chart: {
                        kind: 'stacked-bar',
                        titleAr: 'توزيع المدفوعات السنوية (الأصل والربح والتأمين)',
                        xKey: 'year',
                        unit: 'ر.س',
                        data: res.schedule.map((r) => ({
                            year: `س${r.year}`,
                            principalPaid: r.principalPaid,
                            profitPaid: r.profitPaid,
                            insurancePaid: r.insurancePaid,
                        })),
                        series: [
                            { dataKey: 'principalPaid', name: 'سداد الأصل', color: '#10B981' },
                            { dataKey: 'profitPaid', name: 'هامش الربح', color: '#F59E0B' },
                            { dataKey: 'insurancePaid', name: 'التأمين الشامل', color: '#6366F1' },
                        ],
                    },
                    disclaimerAr:
                        'الأرقام استرشادية لمقارنة عروض التأجير التمويلي المنتهي بالتمليك؛ قد تختلف تسعيرة التأمين حسب السجل التأميني وعمر السائق.',
                    filenameBase: 'ri88-saudi-car-lease',
                }}
            />
        </div>
    ) : (
        <div
            role="alert"
            className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold"
        >
            {res.errorAr}
        </div>
    );

    return (
        <ToolShell results={resultsPanel}>
            <div className="space-y-4">
                <ToolInputRow label="سعر السيارة نقداً شامل الضريبة (ر.س)">
                    <ToolInput
                        type="number"
                        min={1}
                        dir="ltr"
                        value={carPrice}
                        onChange={(e) => setCarPrice(e.target.value)}
                    />
                </ToolInputRow>

                {/* Down Payment */}
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-text-primary">الدفعة الأولى (المقدمة)</span>
                        <div className="flex gap-1 p-0.5 rounded-lg bg-surface-raised border border-border-subtle text-[11px]">
                            <button
                                type="button"
                                onClick={() => setDownMode('percent')}
                                className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                    downMode === 'percent' ? 'bg-brand-primary text-white' : 'text-text-muted'
                                }`}
                            >
                                % نسبة
                            </button>
                            <button
                                type="button"
                                onClick={() => setDownMode('amount')}
                                className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                    downMode === 'amount' ? 'bg-brand-primary text-white' : 'text-text-muted'
                                }`}
                            >
                                ر.س مبلغ
                            </button>
                        </div>
                    </div>
                    <ToolInput
                        type="number"
                        min={0}
                        step="any"
                        dir="ltr"
                        value={downValue}
                        onChange={(e) => setDownValue(e.target.value)}
                    />
                </div>

                {/* Balloon Payment */}
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-text-primary">الدفعة الأخيرة / التملك (البالون)</span>
                        <div className="flex gap-1 p-0.5 rounded-lg bg-surface-raised border border-border-subtle text-[11px]">
                            <button
                                type="button"
                                onClick={() => setBalloonMode('percent')}
                                className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                    balloonMode === 'percent' ? 'bg-brand-primary text-white' : 'text-text-muted'
                                }`}
                            >
                                % نسبة
                            </button>
                            <button
                                type="button"
                                onClick={() => setBalloonMode('amount')}
                                className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                                    balloonMode === 'amount' ? 'bg-brand-primary text-white' : 'text-text-muted'
                                }`}
                            >
                                ر.س مبلغ
                            </button>
                        </div>
                    </div>
                    <ToolInput
                        type="number"
                        min={0}
                        step="any"
                        dir="ltr"
                        value={balloonValue}
                        onChange={(e) => setBalloonValue(e.target.value)}
                    />
                </div>

                {/* Rate Type */}
                <ToolInputRow label="طريقة احتساب هامش الربح">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            data-testid="car-lease-rate-flat"
                            onClick={() => setRateType('flat')}
                            className={`py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                rateType === 'flat'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-base text-text-muted border-border-subtle'
                            }`}
                        >
                            هامش ربح ثابت (Flat — شائع بالمعارض)
                        </button>
                        <button
                            type="button"
                            data-testid="car-lease-rate-reducing"
                            onClick={() => setRateType('reducing')}
                            className={`py-2.5 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                                rateType === 'reducing'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-base text-text-muted border-border-subtle'
                            }`}
                        >
                            هامش ربح متناقص (Reducing)
                        </button>
                    </div>
                </ToolInputRow>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <ToolInputRow label="مدة العقد (سنوات)">
                        <ToolInput
                            type="number"
                            min={0.5}
                            max={10}
                            step="0.5"
                            dir="ltr"
                            value={years}
                            onChange={(e) => setYears(e.target.value)}
                        />
                    </ToolInputRow>
                    <ToolInputRow label="هامش الربح السنوي (%)">
                        <ToolInput
                            type="number"
                            min={0}
                            max={100}
                            step="0.1"
                            dir="ltr"
                            value={profitRate}
                            onChange={(e) => setProfitRate(e.target.value)}
                        />
                    </ToolInputRow>
                    <ToolInputRow label="التأمين الشامل السنوي (%)">
                        <ToolInput
                            type="number"
                            min={0}
                            max={50}
                            step="0.1"
                            dir="ltr"
                            value={insuranceRate}
                            onChange={(e) => setInsuranceRate(e.target.value)}
                        />
                    </ToolInputRow>
                </div>

                <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="text-xs font-bold text-text-primary">الرسوم الإدارية (ر.س)</label>
                        <button
                            type="button"
                            data-testid="car-lease-sama-cap"
                            onClick={() => setAdminFees(String(samaCapPreview))}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-brand-primary/10 text-brand-primary border border-brand-primary/25 hover:bg-brand-primary/20 cursor-pointer"
                        >
                            <Sparkles className="w-3 h-3" aria-hidden="true" />
                            <span>تطبيق سقف ساما ({fmtMoney(samaCapPreview)} ر.س)</span>
                        </button>
                    </div>
                    <ToolInput
                        type="number"
                        min={0}
                        step="any"
                        dir="ltr"
                        value={adminFees}
                        onChange={(e) => setAdminFees(e.target.value)}
                    />
                </div>
            </div>
        </ToolShell>
    );
}
