"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ToolShell, ToolInputRow } from './ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect } from './ToolUi';
import {
    HIJRI_MONTHS_AR,
    createLocalMiddayDate,
    getHijriMonthLength,
    getHijriYearProgress,
    gregorianIsoToHijri,
    gregorianToHijri,
    hijriToGregorian,
    parseIsoDateLocal,
} from '@/lib/tools/hijri';
import { useClientNowDate, useClientTimestampLocal, useClientTodayIso } from '@/lib/tools/clientDate';
import { Copy, Flag, Pause, Play, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';

interface ToolProps {
    toolId: string;
}

async function copyStr(text: string, msg = 'تم النسخ') {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(msg);
    } catch {
        toast.error('تعذر النسخ');
    }
}

// ------------------------------------------------------------------
// 1. Bidirectional Hijri / Gregorian Converter (hijri — Umm al-Qura)
// ------------------------------------------------------------------
function HijriConverter() {
    const [mode, setMode] = useState<'g2h' | 'h2g'>('g2h');
    const todayIso = useClientTodayIso();
    const todayInfo = useMemo(() => gregorianIsoToHijri(todayIso), [todayIso]);
    const [customGDate, setCustomGDate] = useState<string | null>(null);
    const [customHYear, setCustomHYear] = useState<number | null>(null);
    const [customHMonth, setCustomHMonth] = useState<number | null>(null);
    const [customHDay, setCustomHDay] = useState<number | null>(null);
    const gDate = customGDate ?? todayIso;
    const hYear = customHYear ?? (todayInfo?.hijriYear ?? 1448);
    const hMonth = customHMonth ?? (todayInfo?.hijriMonth ?? 7);
    const hDay = customHDay ?? (todayInfo?.hijriDay ?? 22);

    const maxHijriDays = useMemo(() => getHijriMonthLength(hYear, hMonth), [hYear, hMonth]);
    const clampedHDay = Math.min(hDay, maxHijriDays);

    const result = useMemo(() => {
        if (mode === 'g2h') {
            return gregorianIsoToHijri(gDate);
        }
        return hijriToGregorian(hYear, hMonth, clampedHDay);
    }, [mode, gDate, hYear, hMonth, clampedHDay]);

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                            <div className="text-xs font-bold text-text-muted">
                                {mode === 'g2h' ? 'التاريخ الهجري (تقويم أم القرى)' : 'التاريخ الميلادي المقابل'}
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-brand-primary">
                                {mode === 'g2h' ? result.hijriFormattedAr : result.gregorianFormattedAr}
                            </div>
                            <div className="inline-block px-3 py-1 rounded-full bg-surface-glass border border-border-subtle text-xs font-bold text-text-primary">
                                يوم {result.weekdayAr}
                            </div>
                        </div>

                        <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">الهجري الرقمي</span>
                                <span dir="ltr" className="font-mono font-bold text-text-primary">
                                    {result.hijriNumeric}
                                </span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">الميلادي الرقمي</span>
                                <span dir="ltr" className="font-mono font-bold text-text-primary">
                                    {result.gregorianIso}
                                </span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">عدد أيام شهر {result.hijriMonthNameAr}</span>
                                <span className="font-bold text-text-primary">{result.hijriMonthLength} يوماً (أم القرى)</span>
                            </div>
                        </div>

                        <ToolButton
                            type="button"
                            size="sm"
                            onClick={() =>
                                copyStr(
                                    `${result.weekdayAr}، ${result.hijriFormattedAr} الموافق ${result.gregorianFormattedAr}`,
                                    'تم نسخ التاريخ المحوّل'
                                )
                            }
                            className="w-full"
                        >
                            <Copy className="w-3.5 h-3.5" />
                            <span>نسخ التاريخ الكامل</span>
                        </ToolButton>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        التاريخ المدخل خارج النطاق المدعوم في تقويم أم القرى (1318–1500 هـ).
                    </div>
                )
            }
        >
            <div className="space-y-5">
                {todayInfo && (
                    <div className="p-3.5 rounded-xl bg-surface-glass border border-border-subtle flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                            <span className="text-text-muted font-bold">اليوم ({todayInfo.weekdayAr}): </span>
                            <span className="font-black text-brand-primary">{todayInfo.hijriFormattedAr}</span>
                            <span className="text-text-muted"> • </span>
                            <span className="font-bold text-text-primary">{todayInfo.gregorianFormattedAr}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() =>
                                copyStr(
                                    `${todayInfo.weekdayAr}، ${todayInfo.hijriFormattedAr} — ${todayInfo.gregorianFormattedAr}`,
                                    'تم نسخ تاريخ اليوم'
                                )
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-base border border-border-subtle text-text-primary font-bold hover:border-brand-primary/40 cursor-pointer"
                        >
                            <Copy className="w-3 h-3" />
                            <span>نسخ</span>
                        </button>
                    </div>
                )}

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setMode('g2h')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            mode === 'g2h' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        من ميلادي إلى هجري
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('h2g')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            mode === 'h2g' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        من هجري إلى ميلادي
                    </button>
                </div>

                {mode === 'g2h' ? (
                    <ToolInputRow label="اختر التاريخ الميلادي">
                        <ToolInput
                            type="date"
                            value={gDate}
                            onChange={(e) => setCustomGDate(e.target.value)}
                        />
                    </ToolInputRow>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <ToolInputRow label="السنة الهجرية">
                            <ToolInput
                                type="number"
                                min={1318}
                                max={1500}
                                value={hYear}
                                onChange={(e) => setCustomHYear(parseInt(e.target.value, 10) || 1448)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                        <ToolInputRow label="الشهر الهجري">
                            <ToolSelect
                                value={String(hMonth)}
                                onChange={(e) => setCustomHMonth(Number(e.target.value))}
                                title="الشهر الهجري"
                            >
                                {HIJRI_MONTHS_AR.map((mName, idx) => (
                                    <option key={mName} value={idx + 1}>
                                        {idx + 1} — {mName}
                                    </option>
                                ))}
                            </ToolSelect>
                        </ToolInputRow>
                        <ToolInputRow label={`اليوم (1–${maxHijriDays})`}>
                            <ToolSelect
                                value={String(clampedHDay)}
                                onChange={(e) => setCustomHDay(Number(e.target.value))}
                                title="اليوم الهجري"
                            >
                                {Array.from({ length: maxHijriDays }, (_, i) => i + 1).map((d) => (
                                    <option key={d} value={d}>
                                        {d}
                                    </option>
                                ))}
                            </ToolSelect>
                        </ToolInputRow>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 2. DST-Accurate World Timezone & Meeting Planner (timezone)
// ------------------------------------------------------------------
const IANA_ZONES = [
    { id: 'Asia/Riyadh', label: 'الرياض / مكة المكرمة (السعودية)' },
    { id: 'Asia/Dubai', label: 'دبي / أبوظبي (الإمارات)' },
    { id: 'Asia/Kuwait', label: 'الكويت' },
    { id: 'Africa/Cairo', label: 'القاهرة (مصر)' },
    { id: 'Asia/Amman', label: 'عمّان (الأردن)' },
    { id: 'Africa/Casablanca', label: 'الدار البيضاء (المغرب)' },
    { id: 'Europe/London', label: 'لندن (بريطانيا — DST)' },
    { id: 'Europe/Paris', label: 'باريس (فرنسا — DST)' },
    { id: 'America/New_York', label: 'نيويورك (أمريكا شرق — DST)' },
    { id: 'America/Los_Angeles', label: 'لوس أنجلوس (أمريكا غرب — DST)' },
    { id: 'Asia/Tokyo', label: 'طوكيو (اليابان)' },
    { id: 'UTC', label: 'التوقيت العالمي (UTC)' },
] as const;

function getZoneParts(utcDate: Date, timeZone: string) {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(utcDate);
    const get = (t: string) => parseInt(parts.find((p) => p.type === t)?.value ?? '0', 10);
    return {
        year: get('year'),
        month: get('month'),
        day: get('day'),
        hour: get('hour') % 24,
        minute: get('minute'),
    };
}

/**
 * Resolves a wall-clock (year, month, day, hour, minute) in an IANA timeZone to an exact UTC Date
 * via 2-pass Intl offset convergence (handles DST transitions accurately).
 */
function zonedWallClockToUtc(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    timeZone: string
): Date {
    const desiredMs = Date.UTC(year, month - 1, day, hour, minute, 0);
    let guessMs = desiredMs;
    for (let i = 0; i < 2; i++) {
        const actual = getZoneParts(new Date(guessMs), timeZone);
        const actualMs = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, 0);
        guessMs += desiredMs - actualMs;
    }
    return new Date(guessMs);
}

function formatZoneOffset(utcDate: Date, timeZone: string): string {
    try {
        const parts = new Intl.DateTimeFormat('en-US', {
            timeZone,
            timeZoneName: 'shortOffset',
        }).formatToParts(utcDate);
        return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
    } catch {
        return '';
    }
}

function TimezoneConverter() {
    const [fromZone, setFromZone] = useState<string>('Asia/Riyadh');
    const todayIso = useClientTodayIso();
    const defaultTimestamp = useClientTimestampLocal();
    const defaultMinutesOfDay = useMemo(() => {
        const timePart = defaultTimestamp.split('T')[1] ?? '12:00';
        const [h, m] = timePart.split(':').map(Number);
        if (!Number.isFinite(h) || !Number.isFinite(m)) return 12 * 60;
        return h * 60 + Math.floor(m / 15) * 15;
    }, [defaultTimestamp]);
    const [customDateStr, setCustomDateStr] = useState<string | null>(null);
    const [customMinutesOfDay, setCustomMinutesOfDay] = useState<number | null>(null);
    const dateStr = customDateStr ?? todayIso;
    const minutesOfDay = customMinutesOfDay ?? defaultMinutesOfDay;

    const hours = Math.floor(minutesOfDay / 60);
    const mins = minutesOfDay % 60;
    const timeStr = `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;

    const setNow = () => {
        const now = new Date();
        const parts = getZoneParts(now, fromZone);
        setCustomDateStr(
            `${String(parts.year).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
        );
        setCustomMinutesOfDay(parts.hour * 60 + parts.minute);
    };

    const utcMoment = useMemo(() => {
        const d = parseIsoDateLocal(dateStr) ?? new Date(2027, 0, 1, 12, 0, 0);
        return zonedWallClockToUtc(d.getFullYear(), d.getMonth() + 1, d.getDate(), hours, mins, fromZone);
    }, [dateStr, hours, mins, fromZone]);

    const sourceDayNum = useMemo(() => {
        const p = getZoneParts(utcMoment, fromZone);
        return Date.UTC(p.year, p.month - 1, p.day);
    }, [utcMoment, fromZone]);

    const convertedList = useMemo(() => {
        return IANA_ZONES.map((z) => {
            const p = getZoneParts(utcMoment, z.id);
            const period = p.hour >= 12 ? 'م' : 'ص';
            const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
            const formatted12 = `${String(h12).padStart(2, '0')}:${String(p.minute).padStart(2, '0')} ${period}`;
            const formatted24 = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
            const targetDayNum = Date.UTC(p.year, p.month - 1, p.day);
            const dayDelta = Math.round((targetDayNum - sourceDayNum) / 86_400_000);
            const isDaytime = p.hour >= 7 && p.hour < 19;
            return {
                ...z,
                formatted12,
                formatted24,
                offset: formatZoneOffset(utcMoment, z.id),
                dayShiftLabel: dayDelta > 0 ? 'اليوم التالي (+1)' : dayDelta < 0 ? 'اليوم السابق (-1)' : '',
                isDaytime,
            };
        });
    }, [utcMoment, sourceDayNum]);

    return (
        <ToolShell
            results={
                <div className="space-y-2 max-h-[500px] overflow-y-auto pr-1">
                    {convertedList.map((z) => (
                        <div
                            key={z.id}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                                z.id === fromZone
                                    ? 'bg-brand-primary/10 border-brand-primary/40'
                                    : 'bg-surface-base border-border-subtle'
                            }`}
                        >
                            <div className="min-w-0">
                                <div className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                                    <span>{z.isDaytime ? '☀️' : '🌙'}</span>
                                    <span className="truncate">{z.label}</span>
                                </div>
                                <div className="text-[11px] text-text-muted flex items-center gap-2 mt-0.5">
                                    <span dir="ltr" className="font-mono">
                                        {z.offset}
                                    </span>
                                    {z.dayShiftLabel && (
                                        <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 font-bold text-[10px]">
                                            {z.dayShiftLabel}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <div className="text-left shrink-0">
                                <div className="text-sm font-black font-mono text-brand-primary">{z.formatted12}</div>
                                <div className="text-[11px] font-mono text-text-muted">{z.formatted24}</div>
                            </div>
                        </div>
                    ))}
                </div>
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="المنطقة الزمنية المصدر (تراعي التوقيت الصيفي DST تلقائياً)">
                    <ToolSelect
                        value={fromZone}
                        onChange={(e) => setFromZone(e.target.value)}
                        title="المنطقة الزمنية المصدر"
                    >
                        {IANA_ZONES.map((z) => (
                            <option key={z.id} value={z.id}>
                                {z.label}
                            </option>
                        ))}
                    </ToolSelect>
                </ToolInputRow>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="التاريخ (لتحديد التوقيت الصيفي بدقة)">
                        <ToolInput
                            type="date"
                            value={dateStr}
                            onChange={(e) => setCustomDateStr(e.target.value)}
                        />
                    </ToolInputRow>
                    <ToolInputRow label="الوقت (24 ساعة)">
                        <ToolInput
                            type="time"
                            value={timeStr}
                            onChange={(e) => {
                                const [h, m] = e.target.value.split(':').map(Number);
                                if (Number.isFinite(h) && Number.isFinite(m)) {
                                    setCustomMinutesOfDay(h * 60 + m);
                                }
                            }}
                            dir="ltr"
                        />
                    </ToolInputRow>
                </div>

                <ToolInputRow label={`مخطط الاجتماعات (تحريك الوقت سريعاً — ${timeStr})`}>
                    <input
                        type="range"
                        min={0}
                        max={1425}
                        step={15}
                        value={minutesOfDay}
                        onChange={(e) => setCustomMinutesOfDay(Number(e.target.value))}
                        className="w-full accent-brand-primary"
                    />
                </ToolInputRow>

                <ToolButton type="button" variant="secondary" onClick={setNow} className="w-full">
                    الضبط على الوقت الحالي الآن
                </ToolButton>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 3. Dual-Mode Stopwatch & Countdown Timer (timer)
// ------------------------------------------------------------------
function playBeepSound() {
    try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        gain.gain.setValueAtTime(0.18, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.6);
    } catch {
        // Ignore audio autoplay blocks
    }
}

function formatMsDisplay(ms: number, includeCs = true): string {
    const safe = Math.max(0, ms);
    const totalSec = Math.floor(safe / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    const cs = Math.floor((safe % 1000) / 10);
    const base =
        hrs > 0
            ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
            : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    return includeCs ? `${base}.${String(cs).padStart(2, '0')}` : base;
}

function TimerTool() {
    const [mode, setMode] = useState<'stopwatch' | 'countdown'>('stopwatch');

    // Stopwatch
    const [swRunning, setSwRunning] = useState(false);
    const [swElapsed, setSwElapsed] = useState(0);
    const [laps, setLaps] = useState<Array<{ lap: number; splitMs: number; totalMs: number }>>([]);
    const swStartRef = useRef<number>(0);

    // Countdown
    const [cdHours, setCdHours] = useState('0');
    const [cdMinutes, setCdMinutes] = useState('5');
    const [cdSeconds, setCdSeconds] = useState('0');
    const [cdRunning, setCdRunning] = useState(false);
    const [cdRemaining, setCdRemaining] = useState(5 * 60 * 1000);
    const [cdTotal, setCdTotal] = useState(5 * 60 * 1000);
    const [beepEnabled, setBeepEnabled] = useState(true);
    const cdEndRef = useRef<number>(0);

    useEffect(() => {
        if (!swRunning) return;
        swStartRef.current = Date.now() - swElapsed;
        const id = setInterval(() => {
            setSwElapsed(Date.now() - swStartRef.current);
        }, 40);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [swRunning]);

    useEffect(() => {
        if (!cdRunning) return;
        cdEndRef.current = Date.now() + cdRemaining;
        const id = setInterval(() => {
            const left = Math.max(0, cdEndRef.current - Date.now());
            setCdRemaining(left);
            if (left <= 0) {
                setCdRunning(false);
                if (beepEnabled) playBeepSound();
                toast.success('انتهى الوقت المحدد للمؤقت! ⏰');
            }
        }, 100);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cdRunning, beepEnabled]);

    const applyCountdownPreset = (mins: number) => {
        setCdRunning(false);
        setCdHours('0');
        setCdMinutes(String(mins));
        setCdSeconds('0');
        setCdTotal(mins * 60 * 1000);
        setCdRemaining(mins * 60 * 1000);
    };

    const startOrPauseCountdown = () => {
        if (cdRunning) {
            setCdRunning(false);
            return;
        }
        let target = cdRemaining;
        if (target <= 0) {
            const h = Math.max(0, parseInt(cdHours, 10) || 0);
            const m = Math.max(0, parseInt(cdMinutes, 10) || 0);
            const s = Math.max(0, parseInt(cdSeconds, 10) || 0);
            target = (h * 3600 + m * 60 + s) * 1000;
            if (target <= 0) {
                toast.error('يرجى تحديد مدة أكبر من صفر');
                return;
            }
            setCdTotal(target);
            setCdRemaining(target);
        }
        setCdRunning(true);
    };

    const resetCountdown = () => {
        setCdRunning(false);
        const h = Math.max(0, parseInt(cdHours, 10) || 0);
        const m = Math.max(0, parseInt(cdMinutes, 10) || 0);
        const s = Math.max(0, parseInt(cdSeconds, 10) || 0);
        const total = (h * 3600 + m * 60 + s) * 1000;
        setCdTotal(total);
        setCdRemaining(total);
    };

    const recordLap = () => {
        const lastTotal = laps[0]?.totalMs ?? 0;
        setLaps((prev) => [
            { lap: prev.length + 1, splitMs: swElapsed - lastTotal, totalMs: swElapsed },
            ...prev,
        ]);
    };

    const cdProgress = cdTotal > 0 ? Math.min(100, Math.max(0, ((cdTotal - cdRemaining) / cdTotal) * 100)) : 0;

    return (
        <ToolShell
            results={
                mode === 'stopwatch' ? (
                    <div className="space-y-4">
                        <div className="p-6 rounded-2xl bg-surface-base border border-brand-primary/30 text-center">
                            <div dir="ltr" className="text-4xl sm:text-5xl font-black font-mono text-text-primary">
                                {formatMsDisplay(swElapsed, true)}
                            </div>
                        </div>

                        {laps.length > 0 && (
                            <div className="max-h-56 overflow-y-auto divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                                {laps.map((l) => (
                                    <div key={l.lap} className="px-3 py-2 flex justify-between font-mono">
                                        <span className="font-bold text-text-muted">لفة #{l.lap}</span>
                                        <span className="text-brand-primary">+{formatMsDisplay(l.splitMs, true)}</span>
                                        <span className="font-bold text-text-primary">{formatMsDisplay(l.totalMs, true)}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="p-6 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-3">
                            <div dir="ltr" className="text-4xl sm:text-5xl font-black font-mono text-brand-primary">
                                {formatMsDisplay(cdRemaining, false)}
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-surface-glass overflow-hidden border border-border-subtle">
                                <div
                                    style={{ width: `${cdProgress}%` }}
                                    className="h-full bg-brand-primary transition-all duration-150"
                                />
                            </div>
                        </div>
                    </div>
                )
            }
        >
            <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => {
                            setCdRunning(false);
                            setMode('stopwatch');
                        }}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            mode === 'stopwatch'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        ساعة إيقاف (Stopwatch)
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setSwRunning(false);
                            setMode('countdown');
                        }}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            mode === 'countdown'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        مؤقت تنازلي (Countdown)
                    </button>
                </div>

                {mode === 'stopwatch' ? (
                    <div className="flex flex-wrap gap-2.5">
                        <ToolButton
                            type="button"
                            onClick={() => setSwRunning((r) => !r)}
                            className="flex-1"
                            size="lg"
                        >
                            {swRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                            <span>{swRunning ? 'إيقاف مؤقت' : 'ابدأ'}</span>
                        </ToolButton>
                        <ToolButton
                            type="button"
                            variant="secondary"
                            onClick={recordLap}
                            disabled={!swRunning}
                        >
                            <Flag className="w-4 h-4" />
                            <span>لفة</span>
                        </ToolButton>
                        <ToolButton
                            type="button"
                            variant="outline"
                            onClick={() => {
                                setSwRunning(false);
                                setSwElapsed(0);
                                setLaps([]);
                            }}
                        >
                            <RotateCcw className="w-4 h-4" />
                            <span>تصفير</span>
                        </ToolButton>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-2.5">
                            <ToolInputRow label="ساعات">
                                <ToolInput
                                    type="number"
                                    min={0}
                                    value={cdHours}
                                    onChange={(e) => {
                                        setCdHours(e.target.value);
                                        const h = Math.max(0, parseInt(e.target.value, 10) || 0);
                                        const m = Math.max(0, parseInt(cdMinutes, 10) || 0);
                                        const s = Math.max(0, parseInt(cdSeconds, 10) || 0);
                                        const t = (h * 3600 + m * 60 + s) * 1000;
                                        setCdTotal(t);
                                        setCdRemaining(t);
                                    }}
                                    disabled={cdRunning}
                                    dir="ltr"
                                />
                            </ToolInputRow>
                            <ToolInputRow label="دقائق">
                                <ToolInput
                                    type="number"
                                    min={0}
                                    max={59}
                                    value={cdMinutes}
                                    onChange={(e) => {
                                        setCdMinutes(e.target.value);
                                        const h = Math.max(0, parseInt(cdHours, 10) || 0);
                                        const m = Math.max(0, parseInt(e.target.value, 10) || 0);
                                        const s = Math.max(0, parseInt(cdSeconds, 10) || 0);
                                        const t = (h * 3600 + m * 60 + s) * 1000;
                                        setCdTotal(t);
                                        setCdRemaining(t);
                                    }}
                                    disabled={cdRunning}
                                    dir="ltr"
                                />
                            </ToolInputRow>
                            <ToolInputRow label="ثوانٍ">
                                <ToolInput
                                    type="number"
                                    min={0}
                                    max={59}
                                    value={cdSeconds}
                                    onChange={(e) => {
                                        setCdSeconds(e.target.value);
                                        const h = Math.max(0, parseInt(cdHours, 10) || 0);
                                        const m = Math.max(0, parseInt(cdMinutes, 10) || 0);
                                        const s = Math.max(0, parseInt(e.target.value, 10) || 0);
                                        const t = (h * 3600 + m * 60 + s) * 1000;
                                        setCdTotal(t);
                                        setCdRemaining(t);
                                    }}
                                    disabled={cdRunning}
                                    dir="ltr"
                                />
                            </ToolInputRow>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {[1, 5, 10, 15, 25].map((m) => (
                                <button
                                    key={m}
                                    type="button"
                                    onClick={() => applyCountdownPreset(m)}
                                    className="px-3 py-1.5 rounded-lg bg-surface-base border border-border-subtle text-xs font-bold text-text-muted hover:text-brand-primary hover:border-brand-primary/40 cursor-pointer"
                                >
                                    {m} د
                                </button>
                            ))}
                        </div>

                        <ToolCheckbox
                            label="تشغيل نغمة تنبيه صوتية عند انتهاء المؤقت"
                            checked={beepEnabled}
                            onChange={setBeepEnabled}
                        />

                        <div className="flex gap-2.5">
                            <ToolButton type="button" onClick={startOrPauseCountdown} className="flex-1" size="lg">
                                {cdRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                                <span>{cdRunning ? 'إيقاف مؤقت' : 'تشغيل المؤقت'}</span>
                            </ToolButton>
                            <ToolButton type="button" variant="secondary" onClick={resetCountdown}>
                                <RotateCcw className="w-4 h-4" />
                            </ToolButton>
                        </div>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 4. Date Difference + Saudi Workdays (diff)
// ------------------------------------------------------------------
function DateDiff() {
    const [date1, setDate1] = useState('2026-01-01');
    const [date2, setDate2] = useState('2026-06-01');

    const res = useMemo(() => {
        const d1 = parseIsoDateLocal(date1);
        const d2 = parseIsoDateLocal(date2);
        if (!d1 || !d2) return null;

        const [start, end] = d1.getTime() <= d2.getTime() ? [d1, d2] : [d2, d1];
        const totalDays = Math.round((end.getTime() - start.getTime()) / 86_400_000);
        const weeks = Math.floor(totalDays / 7);
        const remDays = totalDays % 7;

        let years = end.getFullYear() - start.getFullYear();
        let months = end.getMonth() - start.getMonth();
        let days = end.getDate() - start.getDate();
        if (days < 0) {
            days += new Date(end.getFullYear(), end.getMonth(), 0).getDate();
            months -= 1;
        }
        if (months < 0) {
            months += 12;
            years -= 1;
        }

        // Count Saudi workdays (Sun=0 .. Thu=4, excluding Fri=5, Sat=6)
        let workdays = 0;
        const fullWeeks = Math.floor(totalDays / 7);
        workdays += fullWeeks * 5;
        for (let i = 0; i < totalDays % 7; i++) {
            const dow = (start.getDay() + i) % 7;
            if (dow !== 5 && dow !== 6) workdays++;
        }

        return { totalDays, weeks, remDays, years, months, days, workdays };
    }, [date1, date2]);

    return (
        <ToolShell
            results={
                res ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1">
                            <div className="text-xs font-bold text-text-muted">الفرق الإجمالي بين التاريخين</div>
                            <div className="text-3xl font-black font-mono text-brand-primary">
                                {res.totalDays.toLocaleString()} يوماً
                            </div>
                            <div className="text-xs font-bold text-text-primary pt-1">
                                {res.years} سنة و {res.months} شهر و {res.days} يوم
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">بالأسابيع</div>
                                <div className="text-base font-black text-text-primary mt-0.5">
                                    {res.weeks} أسبوع و {res.remDays} يوم
                                </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">أيام العمل السعودية (الأحد–الخميس)</div>
                                <div className="text-base font-black text-emerald-600 mt-0.5">
                                    {res.workdays.toLocaleString()} يوم عمل
                                </div>
                            </div>
                        </div>
                    </div>
                ) : null
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ToolInputRow label="التاريخ الأول">
                    <ToolInput type="date" value={date1} onChange={(e) => setDate1(e.target.value)} />
                </ToolInputRow>
                <ToolInputRow label="التاريخ الثاني">
                    <ToolInput type="date" value={date2} onChange={(e) => setDate2(e.target.value)} />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 5. Age Calculator (time-age — Gregorian + Hijri + Next Birthday)
// ------------------------------------------------------------------
function AgeCalc() {
    const [dob, setDob] = useState('1996-05-15');
    const todayIso = useClientTodayIso();

    const res = useMemo(() => {
        const birth = parseIsoDateLocal(dob);
        const now = parseIsoDateLocal(todayIso);
        if (!birth || !now) return { error: 'يرجى إدخال تاريخ ميلاد صالح' };
        if (birth.getTime() > now.getTime()) {
            return { error: 'تاريخ الميلاد لا يمكن أن يكون في المستقبل' };
        }

        let years = now.getFullYear() - birth.getFullYear();
        let months = now.getMonth() - birth.getMonth();
        let days = now.getDate() - birth.getDate();
        if (days < 0) {
            days += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
            months -= 1;
        }
        if (months < 0) {
            months += 12;
            years -= 1;
        }

        const totalDays = Math.round((now.getTime() - birth.getTime()) / 86_400_000);
        const totalWeeks = Math.floor(totalDays / 7);

        // Next birthday
        let nextBday = createLocalMiddayDate(now.getFullYear(), birth.getMonth() + 1, birth.getDate());
        if (nextBday.getTime() < now.getTime()) {
            nextBday = createLocalMiddayDate(now.getFullYear() + 1, birth.getMonth() + 1, birth.getDate());
        }
        const daysToNext = Math.round((nextBday.getTime() - now.getTime()) / 86_400_000);
        const nextBdayInfo = gregorianToHijri(
            nextBday.getFullYear(),
            nextBday.getMonth() + 1,
            nextBday.getDate()
        );

        const birthHijri = gregorianToHijri(birth.getFullYear(), birth.getMonth() + 1, birth.getDate());
        const nowHijri = gregorianToHijri(now.getFullYear(), now.getMonth() + 1, now.getDate());
        let hijriYears = nowHijri.hijriYear - birthHijri.hijriYear;
        if (
            nowHijri.hijriMonth < birthHijri.hijriMonth ||
            (nowHijri.hijriMonth === birthHijri.hijriMonth && nowHijri.hijriDay < birthHijri.hijriDay)
        ) {
            hijriYears -= 1;
        }

        return {
            error: null,
            years,
            months,
            days,
            totalDays,
            totalWeeks,
            hijriYears: Math.max(0, hijriYears),
            birthHijriStr: birthHijri.hijriFormattedAr,
            daysToNext,
            nextWeekday: nextBdayInfo.weekdayAr,
        };
    }, [dob, todayIso]);

    return (
        <ToolShell
            results={
                res.error ? (
                    <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-xs font-bold">
                        {res.error}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="grid grid-cols-3 gap-2.5 text-center">
                            <div className="p-3.5 rounded-xl bg-surface-base border border-brand-primary/30">
                                <div className="text-2xl font-black font-mono text-brand-primary">{res.years}</div>
                                <div className="text-xs font-bold text-text-muted">سنة</div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-2xl font-black font-mono text-text-primary">{res.months}</div>
                                <div className="text-xs font-bold text-text-muted">شهر</div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-2xl font-black font-mono text-text-primary">{res.days}</div>
                                <div className="text-xs font-bold text-text-muted">يوم</div>
                            </div>
                        </div>

                        <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">عمرك بالهجري (أم القرى)</span>
                                <span className="font-bold text-brand-primary">{res.hijriYears} سنة هجرية</span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">تاريخ ميلادك بالهجري</span>
                                <span className="font-bold text-text-primary">{res.birthHijriStr}</span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">المتبقي ليوم ميلادك القادم</span>
                                <span className="font-bold text-emerald-600">
                                    {res.daysToNext === 0
                                        ? 'اليوم هو يوم ميلادك! 🎉'
                                        : `${res.daysToNext} يوماً (يوم ${res.nextWeekday})`}
                                </span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">إجمالي الأيام / الأسابيع</span>
                                <span className="font-mono font-bold text-text-primary">
                                    {res.totalDays?.toLocaleString()} يوم ({res.totalWeeks?.toLocaleString()} أسبوع)
                                </span>
                            </div>
                        </div>
                    </div>
                )
            }
        >
            <ToolInputRow label="تاريخ الميلاد (الميلادي)">
                <ToolInput type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
            </ToolInputRow>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 6. Date Adder / Subtractor (time-add)
// ------------------------------------------------------------------
function DateAdder() {
    const todayIso = useClientTodayIso();
    const [customDate, setCustomDate] = useState<string | null>(null);
    const date = customDate ?? todayIso;
    const [op, setOp] = useState<'add' | 'sub'>('add');
    const [years, setYears] = useState('0');
    const [months, setMonths] = useState('0');
    const [weeks, setWeeks] = useState('0');
    const [days, setDays] = useState('30');

    const result = useMemo(() => {
        const base = parseIsoDateLocal(date);
        if (!base) return { data: null, error: null as string | null };
        const sign = op === 'add' ? 1 : -1;
        const parseNonNegInt = (raw: string) => {
            const parsed = Number.parseInt(raw, 10);
            if (!Number.isFinite(parsed) || parsed < 0) return 0;
            return parsed;
        };
        const y = parseNonNegInt(years) * sign;
        const m = parseNonNegInt(months) * sign;
        const w = parseNonNegInt(weeks) * sign;
        const d = parseNonNegInt(days) * sign;

        if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(w) || !Number.isFinite(d)) {
            return {
                data: null,
                error: 'التاريخ الناتج خارج النطاق المدعوم (يرجى إدخال مدة ضمن السنوات 1 إلى 9999)',
            };
        }

        const target = createLocalMiddayDate(
            base.getFullYear() + y,
            base.getMonth() + 1 + m,
            base.getDate() + w * 7 + d
        );
        if (!Number.isFinite(target.getTime()) || target.getFullYear() < 1 || target.getFullYear() > 9999) {
            return {
                data: null,
                error: 'التاريخ الناتج خارج النطاق المدعوم (يرجى إدخال مدة ضمن السنوات 1 إلى 9999)',
            };
        }
        try {
            return {
                data: gregorianToHijri(target.getFullYear(), target.getMonth() + 1, target.getDate()),
                error: null as string | null,
            };
        } catch {
            return {
                data: null,
                error: 'التاريخ الناتج خارج النطاق المدعوم (يرجى إدخال مدة ضمن السنوات 1 إلى 9999)',
            };
        }
    }, [date, op, years, months, weeks, days]);

    return (
        <ToolShell
            results={
                result.error ? (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold text-center">
                        {result.error}
                    </div>
                ) : result.data ? (
                    <div className="space-y-3 text-center">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 space-y-2">
                            <div className="text-xs font-bold text-text-muted">التاريخ الناتج</div>
                            <div className="text-2xl font-black text-brand-primary">
                                {result.data.weekdayAr}، {result.data.gregorianFormattedAr}
                            </div>
                            <div className="text-sm font-bold text-text-primary">{result.data.hijriFormattedAr}</div>
                            <div dir="ltr" className="text-xs font-mono text-text-muted">
                                {result.data.gregorianIso}
                            </div>
                        </div>
                    </div>
                ) : null
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="تاريخ البداية">
                    <ToolInput type="date" value={date} onChange={(e) => setCustomDate(e.target.value)} />
                </ToolInputRow>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setOp('add')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            op === 'add' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        إضافة (+)
                    </button>
                    <button
                        type="button"
                        onClick={() => setOp('sub')}
                        className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            op === 'sub' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        طرح (-)
                    </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <ToolInputRow label="أيام">
                        <ToolInput type="number" min={0} value={days} onChange={(e) => setDays(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="أسابيع">
                        <ToolInput type="number" min={0} value={weeks} onChange={(e) => setWeeks(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="أشهر">
                        <ToolInput type="number" min={0} value={months} onChange={(e) => setMonths(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="سنوات">
                        <ToolInput type="number" min={0} value={years} onChange={(e) => setYears(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 7. Accurate Mathematical SVG Moon Phase Visualizer (life-moon)
// ------------------------------------------------------------------
const SYNODIC_MONTH = 29.53058867;
const KNOWN_NEW_MOON_UTC = Date.UTC(2000, 0, 6, 18, 14, 0);

function getMoonPhaseInfo(date: Date) {
    const diffDays = (date.getTime() - KNOWN_NEW_MOON_UTC) / 86_400_000;
    const lunarAge = ((diffDays % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
    const phase = lunarAge / SYNODIC_MONTH; // 0..1
    const illumination = Math.round(((1 - Math.cos(phase * 2 * Math.PI)) / 2) * 1000) / 10;

    let nameAr = 'محاق';
    if (phase < 0.03 || phase >= 0.97) nameAr = 'محاق (قمر جديد)';
    else if (phase < 0.22) nameAr = 'هلال متزايد';
    else if (phase < 0.28) nameAr = 'تربيع أول';
    else if (phase < 0.47) nameAr = 'أحدب متزايد';
    else if (phase < 0.53) nameAr = 'بدر مكتمل';
    else if (phase < 0.72) nameAr = 'أحدب متناقص';
    else if (phase < 0.78) nameAr = 'تربيع أخير';
    else nameAr = 'هلال متناقص';

    return { phase, lunarAge: Math.round(lunarAge * 10) / 10, illumination, nameAr };
}

function MoonPhaseVisualizer() {
    const todayIso = useClientTodayIso();
    const [customDateStr, setCustomDateStr] = useState<string | null>(null);
    const dateStr = customDateStr ?? todayIso;

    const info = useMemo(() => {
        const d = parseIsoDateLocal(dateStr) ?? new Date(2027, 0, 1, 12, 0, 0);
        const moon = getMoonPhaseInfo(d);
        const hijri = gregorianToHijri(d.getFullYear(), d.getMonth() + 1, d.getDate());
        return { moon, hijri };
    }, [dateStr]);

    // SVG mathematical terminator path
    const r = 46;
    const cx = 50;
    const cy = 50;
    const p = info.moon.phase;
    const waxing = p <= 0.5;
    const cosTerm = Math.cos(p * 2 * Math.PI);
    const rx = Math.abs(cosTerm) * r;
    // Right semicircle (sweep 1) when waxing; Left semicircle (sweep 0) when waning
    const outerSweep = waxing ? 1 : 0;
    const innerSweep = waxing ? (cosTerm > 0 ? 0 : 1) : cosTerm < 0 ? 0 : 1;
    const litPath = `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;

    return (
        <ToolShell
            results={
                <div className="space-y-4 text-center">
                    <div className="w-36 h-36 mx-auto rounded-full bg-slate-900 border-2 border-border-subtle flex items-center justify-center shadow-lg">
                        <svg viewBox="0 0 100 100" className="w-32 h-32" aria-label={info.moon.nameAr}>
                            <circle cx={cx} cy={cy} r={r} fill="#1e293b" />
                            <path d={litPath} fill="#fef3c7" />
                        </svg>
                    </div>
                    <div className="space-y-1">
                        <div className="text-2xl font-black text-text-primary">{info.moon.nameAr}</div>
                        <div className="text-xs font-bold text-brand-primary">
                            نسبة الإضاءة: {info.moon.illumination}% • عمر القمر: {info.moon.lunarAge} يوم
                        </div>
                        <div className="text-xs text-text-muted pt-1">
                            {info.hijri.weekdayAr}، {info.hijri.hijriFormattedAr}
                        </div>
                    </div>
                </div>
            }
        >
            <ToolInputRow label="اختر التاريخ لعرض طور القمر">
                <ToolInput type="date" value={dateStr} onChange={(e) => setCustomDateStr(e.target.value)} />
            </ToolInputRow>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 8. Gregorian + Hijri Year Progress (life-year)
// ------------------------------------------------------------------
function YearProgressBar() {
    const now = useClientNowDate();

    const stats = useMemo(() => {
        if (!now) return null;
        const year = now.getFullYear();
        const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
        const totalDays = isLeap ? 366 : 365;
        const start = createLocalMiddayDate(year, 1, 1);
        const today = createLocalMiddayDate(year, now.getMonth() + 1, now.getDate());
        const elapsedDays = Math.round((today.getTime() - start.getTime()) / 86_400_000) + 1;
        const remainingDays = Math.max(0, totalDays - elapsedDays);
        const pct = Math.round((elapsedDays / totalDays) * 10000) / 100;

        const hijri = getHijriYearProgress(now);
        return { year, totalDays, elapsedDays, remainingDays, pct, hijri };
    }, [now]);

    return (
        <ToolShell layout="single">
            {!stats ? (
                <div className="p-6 text-center text-xs text-text-muted">جاري حساب تقدم العام...</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    {/* Gregorian Year */}
                    <div className="p-5 rounded-2xl bg-surface-base border border-border-subtle space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-xs font-bold text-text-muted">تقدم العام الميلادي</div>
                                <div className="text-2xl font-black text-text-primary">{stats.year} م</div>
                            </div>
                            <div className="text-3xl font-black font-mono text-brand-primary">
                                {stats.pct.toFixed(1)}%
                            </div>
                        </div>

                        <div className="h-3.5 rounded-full bg-surface-glass border border-border-subtle overflow-hidden">
                            <div
                                style={{ width: `${stats.pct}%` }}
                                className="h-full bg-brand-primary rounded-full transition-all"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-center text-xs">
                            <div className="p-2.5 rounded-xl bg-surface-raised border border-border-subtle">
                                <div className="text-text-muted">الأيام المنقضية</div>
                                <div className="font-mono font-black text-text-primary text-base">
                                    {stats.elapsedDays} / {stats.totalDays}
                                </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-surface-raised border border-border-subtle">
                                <div className="text-text-muted">الأيام المتبقية</div>
                                <div className="font-mono font-black text-brand-primary text-base">
                                    {stats.remainingDays} يوماً
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Hijri Umm al-Qura Year */}
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <div className="text-xs font-bold text-text-muted">تقدم العام الهجري (أم القرى)</div>
                                <div className="text-2xl font-black text-text-primary">
                                    {stats.hijri.hijriYear} هـ
                                </div>
                            </div>
                            <div className="text-3xl font-black font-mono text-emerald-600">
                                {stats.hijri.percentElapsed.toFixed(1)}%
                            </div>
                        </div>

                        <div className="h-3.5 rounded-full bg-surface-glass border border-border-subtle overflow-hidden">
                            <div
                                style={{ width: `${stats.hijri.percentElapsed}%` }}
                                className="h-full bg-emerald-600 rounded-full transition-all"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-center text-xs">
                            <div className="p-2.5 rounded-xl bg-surface-raised border border-border-subtle">
                                <div className="text-text-muted">المنقضي ({stats.hijri.hijriMonthNameAr})</div>
                                <div className="font-mono font-black text-text-primary text-base">
                                    {stats.hijri.dayOfYear} / {stats.hijri.totalDaysInYear}
                                </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-surface-raised border border-border-subtle">
                                <div className="text-text-muted">المتبقي للعام الهجري الجديد</div>
                                <div className="font-mono font-black text-emerald-600 text-base">
                                    {stats.hijri.remainingDays} يوماً
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </ToolShell>
    );
}

export default function TimeTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'hijri':
            return <HijriConverter />;
        case 'timezone':
            return <TimezoneConverter />;
        case 'timer':
            return <TimerTool />;
        case 'diff':
            return <DateDiff />;
        case 'time-age':
            return <AgeCalc />;
        case 'time-add':
            return <DateAdder />;
        case 'life-moon':
            return <MoonPhaseVisualizer />;
        case 'life-year':
            return <YearProgressBar />;
        default:
            return null;
    }
}
