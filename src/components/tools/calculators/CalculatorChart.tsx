"use client";

import React, { useId } from 'react';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import { useTheme } from '@/components/ThemeProvider';
import type { CalculatorChartConfig } from '@/lib/tools/calculatorExport';

interface SafeTooltipEntry {
    name?: string | number;
    value?: number | string;
    color?: string;
    payload?: {
        fill?: string;
    };
}

interface CustomTooltipProps {
    active?: boolean;
    payload?: ReadonlyArray<SafeTooltipEntry>;
    label?: string | number;
    unit?: string;
    isDark: boolean;
}

function formatChartNumber(val: number | string | undefined): string {
    const n = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(n)) return String(val ?? '');
    return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function formatCompactAxis(val: number): string {
    if (!Number.isFinite(val)) return '';
    const abs = Math.abs(val);
    if (abs >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    if (abs >= 1_000) return `${(val / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
    return String(Math.round(val));
}

function CalculatorTooltip({ active, payload, label, unit, isDark }: CustomTooltipProps) {
    if (!active || !payload || payload.length === 0) return null;
    const entries = payload;

    return (
        <div
            dir="rtl"
            className="rounded-xl px-3 py-2.5 shadow-lg text-xs border min-w-[140px]"
            style={{
                backgroundColor: isDark ? '#15171e' : '#ffffff',
                borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(17,18,22,0.12)',
                color: isDark ? '#f5f5f8' : '#111216',
            }}
        >
            {label !== undefined && label !== '' && (
                <div
                    className="font-bold mb-1.5 pb-1 border-b"
                    style={{
                        borderColor: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(17,18,22,0.08)',
                    }}
                >
                    {String(label)}
                </div>
            )}
            <div className="space-y-1">
                {entries.map((entry, idx) => {
                    const swatch = entry.color ?? entry.payload?.fill ?? '#24B1B1';
                    return (
                        <div key={`${String(entry.name)}-${idx}`} className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-1.5">
                                <span
                                    className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: swatch }}
                                />
                                <span style={{ color: isDark ? '#989cae' : '#5b5f6d' }}>
                                    {String(entry.name ?? '')}
                                </span>
                            </span>
                            <span className="font-bold font-mono tabular-nums">
                                {formatChartNumber(entry.value)}
                                {unit ? ` ${unit}` : ''}
                            </span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function CalculatorChart({ chart }: { chart: CalculatorChartConfig }) {
    const { theme } = useTheme();
    const isDark = theme === 'dark';
    const rawId = useId();
    const gradPrefix = rawId.replace(/[^a-zA-Z0-9_-]/g, '');

    const axisStroke = isDark ? '#989cae' : '#5b5f6d';
    const gridStroke = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(17,18,22,0.08)';
    const surfaceBg = isDark ? '#15171e' : '#ffffff';

    if (chart.kind === 'donut') {
        const validData = chart.data
            .filter((d) => Number.isFinite(d.value) && d.value > 0)
            .map((d) => ({ name: d.name, value: d.value, fill: d.color }));

        if (validData.length === 0) {
            return (
                <div className="text-center py-8 text-xs text-text-muted" dir="rtl">
                    لا توجد قيم موجبة لعرض الرسم البياني
                </div>
            );
        }

        const total = validData.reduce((acc, item) => acc + item.value, 0);

        return (
            <div className="space-y-3" dir="rtl">
                <h4 className="text-xs font-bold text-text-primary">{chart.titleAr}</h4>
                <div className="w-full min-w-0 h-[240px]" dir="ltr">
                    <ResponsiveContainer
                        width="100%"
                        height={240}
                        minWidth={0}
                        initialDimension={{ width: 320, height: 240 }}
                    >
                        <PieChart>
                            <Pie
                                data={validData}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={56}
                                outerRadius={88}
                                paddingAngle={2}
                                stroke={surfaceBg}
                                strokeWidth={2}
                                isAnimationActive={false}
                            />
                            <Tooltip
                                content={(props) => (
                                    <CalculatorTooltip
                                        active={props.active}
                                        payload={props.payload as ReadonlyArray<SafeTooltipEntry> | undefined}
                                        label={props.label}
                                        unit={chart.unit}
                                        isDark={isDark}
                                    />
                                )}
                            />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs" dir="rtl">
                    {validData.map((item) => {
                        const pct = total > 0 ? Math.round((item.value / total) * 1000) / 10 : 0;
                        return (
                            <div key={item.name} className="flex items-center gap-1.5 text-text-muted">
                                <span
                                    className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                                    style={{ backgroundColor: item.fill }}
                                />
                                <span>{item.name}</span>
                                <span className="font-mono font-semibold text-text-primary">({pct}%)</span>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    }

    if (chart.data.length === 0 || chart.series.length === 0) {
        return (
            <div className="text-center py-8 text-xs text-text-muted" dir="rtl">
                لا توجد بيانات كافية لعرض الرسم البياني
            </div>
        );
    }

    return (
        <div className="space-y-3" dir="rtl">
            <h4 className="text-xs font-bold text-text-primary">{chart.titleAr}</h4>
            <div className="w-full min-w-0 h-[240px]" dir="ltr">
                <ResponsiveContainer
                    width="100%"
                    height={240}
                    minWidth={0}
                    initialDimension={{ width: 320, height: 240 }}
                >
                    {chart.kind === 'area' ? (
                        <AreaChart data={chart.data} margin={{ top: 8, right: 10, left: 2, bottom: 4 }}>
                            <defs>
                                {chart.series.map((s, idx) => (
                                    <linearGradient
                                        key={s.dataKey}
                                        id={`${gradPrefix}-${idx}`}
                                        x1="0"
                                        y1="0"
                                        x2="0"
                                        y2="1"
                                    >
                                        <stop offset="5%" stopColor={s.color} stopOpacity={0.38} />
                                        <stop offset="95%" stopColor={s.color} stopOpacity={0.03} />
                                    </linearGradient>
                                ))}
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                            <XAxis
                                dataKey={chart.xKey}
                                tick={{ fill: axisStroke, fontSize: 11 }}
                                axisLine={{ stroke: gridStroke }}
                                tickLine={false}
                            />
                            <YAxis
                                width={56}
                                tickFormatter={formatCompactAxis}
                                tick={{ fill: axisStroke, fontSize: 11 }}
                                axisLine={false}
                                tickLine={false}
                            />
                            <Tooltip
                                content={(props) => (
                                    <CalculatorTooltip
                                        active={props.active}
                                        payload={props.payload as ReadonlyArray<SafeTooltipEntry> | undefined}
                                        label={props.label}
                                        unit={chart.unit}
                                        isDark={isDark}
                                    />
                                )}
                            />
                            {chart.series.map((s, idx) => (
                                <Area
                                    key={s.dataKey}
                                    type="monotone"
                                    dataKey={s.dataKey}
                                    name={s.name}
                                    stroke={s.color}
                                    strokeWidth={2}
                                    fill={`url(#${gradPrefix}-${idx})`}
                                    isAnimationActive={false}
                                />
                            ))}
                        </AreaChart>
                    ) : (
                        <BarChart data={chart.data} margin={{ top: 8, right: 10, left: 2, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                            <XAxis
                                dataKey={chart.xKey}
                                tick={{ fill: axisStroke, fontSize: 11 }}
                                axisLine={{ stroke: gridStroke }}
                                tickLine={false}
                            />
                            <YAxis
                                width={56}
                                tickFormatter={formatCompactAxis}
                                tick={{ fill: axisStroke, fontSize: 11 }}
                                axisLine={false}
                                tickLine={false}
                            />
                            <Tooltip
                                content={(props) => (
                                    <CalculatorTooltip
                                        active={props.active}
                                        payload={props.payload as ReadonlyArray<SafeTooltipEntry> | undefined}
                                        label={props.label}
                                        unit={chart.unit}
                                        isDark={isDark}
                                    />
                                )}
                            />
                            {chart.series.map((s, idx) => {
                                const isStacked = chart.kind === 'stacked-bar';
                                const isTop = !isStacked || idx === chart.series.length - 1;
                                return (
                                    <Bar
                                        key={s.dataKey}
                                        dataKey={s.dataKey}
                                        name={s.name}
                                        fill={s.color}
                                        stackId={isStacked ? 'stack' : undefined}
                                        radius={isTop ? [4, 4, 0, 0] : [0, 0, 0, 0]}
                                        isAnimationActive={false}
                                    />
                                );
                            })}
                        </BarChart>
                    )}
                </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs" dir="rtl">
                {chart.series.map((s) => (
                    <div key={s.dataKey} className="flex items-center gap-1.5 text-text-muted">
                        <span
                            className="inline-block w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: s.color }}
                        />
                        <span>{s.name}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}
