"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ToolShell, ToolInputRow } from './ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect } from './ToolUi';
import { useClientNowDate, useClientTodayIso } from '@/lib/tools/clientDate';
import { formatIsoDateLocal, parseIsoDateLocal } from '@/lib/tools/hijri';
import {
    calculateBMI,
    calculateBMR,
    calculateBodyFatNavy,
    calculateHealthyWeightRange,
    calculateIdealWeight,
    calculateMacros,
    calculatePregnancyDueDate,
    calculateSleepCycles,
    calculateWakeTimesFromNow,
    calculateWaterNeed,
    formatArabicTime12h,
    type MacroGoal,
} from '@/lib/tools/health';
import { Plus, RotateCcw, Trash2, Wind } from 'lucide-react';

interface ToolProps {
    toolId: string;
}

// ------------------------------------------------------------------
// 1. BMI Calculator (health-bmi)
// ------------------------------------------------------------------
function BMICalculator() {
    const [weight, setWeight] = useState('72');
    const [height, setHeight] = useState('175');

    const res = useMemo(() => {
        const w = parseFloat(weight);
        const h = parseFloat(height);
        try {
            const bmi = calculateBMI(w, h);
            const range = calculateHealthyWeightRange(h);
            return { valid: true as const, ...bmi, range, numericBmi: parseFloat(bmi.bmi) };
        } catch (err) {
            return {
                valid: false as const,
                error: err instanceof Error ? err.message : 'يرجى إدخال الوزن والطول بقيم موجبة',
            };
        }
    }, [weight, height]);

    const markerPct = res.valid ? Math.min(100, Math.max(0, ((res.numericBmi - 12) / 28) * 100)) : 0;

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                            <div className="text-xs font-bold text-text-muted">مؤشر كتلة الجسم (BMI)</div>
                            <div className="text-4xl font-black font-mono text-brand-primary">{res.bmi}</div>
                            <div
                                className="inline-block px-3.5 py-1 rounded-full text-xs font-black text-white"
                                style={{ backgroundColor: res.color }}
                            >
                                {res.cat}
                            </div>
                        </div>

                        <div className="space-y-2">
                            <div className="relative h-3 rounded-full overflow-hidden flex">
                                <div className="bg-sky-500 flex-1" title="نحافة (<18.5)" />
                                <div className="bg-emerald-500 flex-1" title="طبيعي (18.5-24.9)" />
                                <div className="bg-amber-500 flex-1" title="وزن زائد (25-29.9)" />
                                <div className="bg-red-500 flex-1" title="سمنة (30+)" />
                                <div
                                    style={{ left: `${markerPct}%` }}
                                    className="absolute top-0 bottom-0 w-1 bg-slate-900 ring-2 ring-white"
                                />
                            </div>
                            <div className="flex justify-between text-[10px] font-bold text-text-muted">
                                <span>نحافة</span>
                                <span>طبيعي</span>
                                <span>زائد</span>
                                <span>سمنة</span>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle text-center text-xs">
                            <span className="text-text-muted">الوزن الصحي المثالي لطولك: </span>
                            <span className="font-mono font-black text-emerald-600">
                                {res.range.minKg} – {res.range.maxKg} كجم
                            </span>
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ToolInputRow label="الوزن (كجم)">
                    <ToolInput
                        type="number"
                        min={1}
                        step="0.1"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value)}
                        dir="ltr"
                    />
                </ToolInputRow>
                <ToolInputRow label="الطول (سم)">
                    <ToolInput
                        type="number"
                        min={50}
                        step="0.5"
                        value={height}
                        onChange={(e) => setHeight(e.target.value)}
                        dir="ltr"
                    />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 2. BMR & TDEE Calories Calculator (health-bmr)
// ------------------------------------------------------------------
function BMRCalculator() {
    const [gender, setGender] = useState<'m' | 'f'>('m');
    const [age, setAge] = useState('28');
    const [weight, setWeight] = useState('75');
    const [height, setHeight] = useState('175');
    const [activity, setActivity] = useState('1.55');

    const res = useMemo(() => {
        try {
            const out = calculateBMR({
                gender,
                age: parseFloat(age),
                weight: parseFloat(weight),
                height: parseFloat(height),
                activity: parseFloat(activity),
            });
            return { valid: true as const, ...out };
        } catch (err) {
            return {
                valid: false as const,
                error: err instanceof Error ? err.message : 'يرجى إدخال قيم صحيحة',
            };
        }
    }, [gender, age, weight, height, activity]);

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-3 text-center">
                            <div className="p-4 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-xs font-bold text-text-muted">معدل الأيض الأساسي (BMR)</div>
                                <div className="text-2xl font-black font-mono text-text-primary mt-1">
                                    {res.bmr.toLocaleString()}
                                </div>
                                <div className="text-[11px] text-text-muted">سعرة / يوم</div>
                            </div>
                            <div className="p-4 rounded-xl bg-surface-base border border-brand-primary/35">
                                <div className="text-xs font-bold text-text-muted">المحافظة على الوزن (TDEE)</div>
                                <div className="text-2xl font-black font-mono text-brand-primary mt-1">
                                    {res.tdee.toLocaleString()}
                                </div>
                                <div className="text-[11px] text-text-muted">سعرة / يوم</div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center text-xs">
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">تنشيف / خسارة وزن (-500)</div>
                                <div className="text-lg font-black font-mono text-emerald-600 mt-0.5">
                                    {Math.max(1200, res.tdee - 500).toLocaleString()} سعرة
                                </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">تضخيم / زيادة وزن (+300)</div>
                                <div className="text-lg font-black font-mono text-amber-600 mt-0.5">
                                    {(res.tdee + 300).toLocaleString()} سعرة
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
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setGender('m')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            gender === 'm' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        ذكر
                    </button>
                    <button
                        type="button"
                        onClick={() => setGender('f')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            gender === 'f' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        أنثى
                    </button>
                </div>

                <div className="grid grid-cols-3 gap-3">
                    <ToolInputRow label="العمر">
                        <ToolInput type="number" min={10} value={age} onChange={(e) => setAge(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الوزن (كجم)">
                        <ToolInput type="number" min={20} value={weight} onChange={(e) => setWeight(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="الطول (سم)">
                        <ToolInput type="number" min={100} value={height} onChange={(e) => setHeight(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                </div>

                <ToolInputRow label="مستوى النشاط البدني">
                    <ToolSelect value={activity} onChange={(e) => setActivity(e.target.value)} title="مستوى النشاط">
                        <option value="1.2">خامل (عمل مكتبي بدون رياضة)</option>
                        <option value="1.375">نشاط خفيف (1–3 أيام/أسبوع)</option>
                        <option value="1.55">نشاط متوسط (3–5 أيام/أسبوع)</option>
                        <option value="1.725">نشاط عالٍ (6–7 أيام/أسبوع)</option>
                        <option value="1.9">نشاط فائق (تمارين شاقة يومياً)</option>
                    </ToolSelect>
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 3. Water Intake Calculator (health-water)
// ------------------------------------------------------------------
function WaterCalculator() {
    const [weight, setWeight] = useState('70');
    const [activityMinutes, setActivityMinutes] = useState('30');
    const [hotClimate, setHotClimate] = useState(true);

    const res = useMemo(() => {
        try {
            return {
                valid: true as const,
                ...calculateWaterNeed(parseFloat(weight), {
                    activityMinutes: parseFloat(activityMinutes) || 0,
                    hotClimate,
                }),
            };
        } catch (err) {
            return { valid: false as const, error: err instanceof Error ? err.message : 'وزن غير صالح' };
        }
    }, [weight, activityMinutes, hotClimate]);

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                        <div className="text-xs font-bold text-text-muted">احتياجك اليومي الموصى به من الماء</div>
                        <div className="text-4xl font-black font-mono text-brand-primary">{res.l} لتر</div>
                        <div className="text-sm font-bold text-text-primary">
                            ما يعادل تقريباً {res.cups} كوباً (250 مل للكوب)
                        </div>
                        <div className="text-xs text-text-muted font-mono">{res.ml.toLocaleString()} مل / يوم</div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="الوزن الحالي (كجم)">
                        <ToolInput
                            type="number"
                            min={10}
                            value={weight}
                            onChange={(e) => setWeight(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="دقائق التمرين اليومي (اختياري)">
                        <ToolInput
                            type="number"
                            min={0}
                            value={activityMinutes}
                            onChange={(e) => setActivityMinutes(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                </div>

                <ToolCheckbox
                    label="طقس حار / صيف السعودية (+500 مل إضافية للترطيب)"
                    checked={hotClimate}
                    onChange={setHotClimate}
                />
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 4. Sleep Cycles Calculator (health-sleep)
// ------------------------------------------------------------------
function SleepCalculator() {
    const [mode, setMode] = useState<'wake' | 'now'>('wake');
    const [wakeTime, setWakeTime] = useState('06:30');
    const initialNowTime = useClientNowDate();
    const [customNowTime, setCustomNowTime] = useState<Date | null>(null);
    const nowTime = customNowTime ?? initialNowTime;

    const wakeResults = useMemo(() => {
        try {
            const times = calculateSleepCycles(wakeTime);
            return [
                { cycles: 6, hours: 9, time: times[0], tag: 'مثالي' },
                { cycles: 5, hours: 7.5, time: times[1], tag: 'موصى به' },
                { cycles: 4, hours: 6, time: times[2], tag: 'كافٍ' },
            ];
        } catch {
            return [];
        }
    }, [wakeTime]);

    const nowResults = useMemo(() => (nowTime ? calculateWakeTimesFromNow(nowTime) : []), [nowTime]);

    return (
        <ToolShell
            results={
                mode === 'wake' ? (
                    <div className="space-y-3">
                        <div className="text-xs font-bold text-text-muted">
                            أفضل أوقات النوم للاستيقاظ بنشاط (تشمل 15 دقيقة للغفو):
                        </div>
                        {wakeResults.map((r) => (
                            <div
                                key={r.cycles}
                                className="p-3.5 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between"
                            >
                                <div>
                                    <div className="text-xs font-bold text-text-primary">
                                        {r.cycles} دورات نوم ({r.hours} ساعة)
                                    </div>
                                    <div className="text-[11px] text-brand-primary font-bold">{r.tag}</div>
                                </div>
                                <div className="text-xl font-black font-mono text-brand-primary">{r.time}</div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="space-y-3">
                        <div className="text-xs font-bold text-text-muted">
                            إذا نمت الآن، أفضل أوقات الاستيقاظ بين دورات النوم (90 دقيقة/دورة):
                        </div>
                        {nowResults.map((r) => (
                            <div
                                key={r.cycles}
                                className="p-3.5 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between"
                            >
                                <div className="text-xs font-bold text-text-primary">
                                    {r.cycles} دورات ({r.hours} ساعة نوم)
                                </div>
                                <div className="text-xl font-black font-mono text-brand-primary">{r.time}</div>
                            </div>
                        ))}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setMode('wake')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            mode === 'wake' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        متى أنام للاستيقاظ في وقت محدد؟
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setCustomNowTime(new Date());
                            setMode('now');
                        }}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer ${
                            mode === 'now' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        سأنام الآن ← أوقات الاستيقاظ
                    </button>
                </div>

                {mode === 'wake' ? (
                    <ToolInputRow label="وقت الاستيقاظ المطلوب">
                        <ToolInput
                            type="time"
                            value={wakeTime}
                            onChange={(e) => setWakeTime(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                ) : (
                    <ToolButton
                        type="button"
                        variant="secondary"
                        onClick={() => setCustomNowTime(new Date())}
                        className="w-full"
                    >
                        تحديث الوقت الحالي الآن
                    </ToolButton>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 5. Macros Splitter (health-macros)
// ------------------------------------------------------------------
function MacrosSplitter() {
    const [calories, setCalories] = useState('2200');
    const [goal, setGoal] = useState<MacroGoal>('balance');

    const res = useMemo(() => {
        try {
            return { valid: true as const, ...calculateMacros({ calories: parseFloat(calories), goal }) };
        } catch (err) {
            return { valid: false as const, error: err instanceof Error ? err.message : 'قيمة غير صالحة' };
        }
    }, [calories, goal]);

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-3">
                        {[
                            { label: 'البروتين (Protein)', g: res.proteinGrams, pct: res.proteinPct, bar: 'bg-brand-primary' },
                            { label: 'الكربوهيدرات (Carbs)', g: res.carbsGrams, pct: res.carbsPct, bar: 'bg-emerald-600' },
                            { label: 'الدهون الصحية (Fats)', g: res.fatGrams, pct: res.fatPct, bar: 'bg-amber-500' },
                        ].map((m) => (
                            <div
                                key={m.label}
                                className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-2"
                            >
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-text-primary">{m.label}</span>
                                    <span className="font-mono font-black text-brand-primary">
                                        {m.g} جم ({m.pct}%)
                                    </span>
                                </div>
                                <div className="h-2 rounded-full bg-surface-glass overflow-hidden">
                                    <div style={{ width: `${m.pct}%` }} className={`h-full ${m.bar}`} />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="إجمالي السعرات الحرارية اليومية">
                    <ToolInput
                        type="number"
                        min={500}
                        value={calories}
                        onChange={(e) => setCalories(e.target.value)}
                        dir="ltr"
                    />
                </ToolInputRow>

                <ToolInputRow label="الهدف الغذائي">
                    <ToolSelect value={goal} onChange={(e) => setGoal(e.target.value as MacroGoal)} title="الهدف">
                        <option value="balance">محافظة متوازنة (30% بروتين / 40% كارب / 30% دهون)</option>
                        <option value="cut">تنشيف وخسارة دهون (40% بروتين / 30% كارب / 30% دهون)</option>
                        <option value="bulk">تضخيم وبناء عضل (30% بروتين / 50% كارب / 20% دهون)</option>
                        <option value="keto">نظام كيتو (25% بروتين / 5% كارب / 70% دهون)</option>
                    </ToolSelect>
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 6. Multi-Habit Weekly Tracker (life-habits — localStorage persisted)
// ------------------------------------------------------------------
interface HabitItem {
    id: string;
    name: string;
    days: boolean[];
}

const HABITS_STORAGE_KEY = 'ri88_habits_v1';
const WEEK_DAYS_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const DEFAULT_HABITS: HabitItem[] = [
    { id: 'h1', name: 'المشي 30 دقيقة يومياً', days: [true, true, false, false, false, false, false] },
    { id: 'h2', name: 'شرب 8 أكواب ماء', days: [true, false, false, false, false, false, false] },
];

function parseStoredHabits(raw: string): HabitItem[] | null {
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!Array.isArray(parsed)) return null;
        if (parsed.length === 0) return [];
        const validItems: HabitItem[] = [];
        for (const item of parsed) {
            if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
            const rec = item as Record<string, unknown>;
            const id = typeof rec.id === 'string' && rec.id.trim().length > 0 ? rec.id : null;
            const name = typeof rec.name === 'string' && rec.name.trim().length > 0 ? rec.name.trim() : null;
            const daysValid =
                Array.isArray(rec.days) &&
                rec.days.length === 7 &&
                rec.days.every((d: unknown) => typeof d === 'boolean');
            if (id && name && daysValid) {
                validItems.push({ id, name, days: rec.days as boolean[] });
            }
        }
        return validItems.length > 0 ? validItems : null;
    } catch {
        return null;
    }
}

const habitsListeners = new Set<() => void>();
let cachedHabitsRaw: string | null | undefined = undefined;
let cachedHabitsSnapshot: HabitItem[] = DEFAULT_HABITS;
let hasHabitsMemoryFallback = false;
let habitsMemoryFallback: HabitItem[] = DEFAULT_HABITS;
let habitsFailedStorageRaw: string | null | undefined = undefined;
let habitsFailedStorageReadThrew = false;

function clearHabitsMemoryFallback(): void {
    hasHabitsMemoryFallback = false;
    habitsMemoryFallback = DEFAULT_HABITS;
    habitsFailedStorageRaw = undefined;
    habitsFailedStorageReadThrew = false;
}

function getHabitsSnapshot(): HabitItem[] {
    if (typeof window === 'undefined') return DEFAULT_HABITS;
    if (hasHabitsMemoryFallback) {
        try {
            const raw = window.localStorage.getItem(HABITS_STORAGE_KEY);
            if (!habitsFailedStorageReadThrew && raw === habitsFailedStorageRaw) {
                return habitsMemoryFallback;
            }
            clearHabitsMemoryFallback();
            cachedHabitsRaw = raw;
            const validated = raw ? parseStoredHabits(raw) : null;
            cachedHabitsSnapshot = validated ?? DEFAULT_HABITS;
            return cachedHabitsSnapshot;
        } catch {
            return habitsMemoryFallback;
        }
    }
    try {
        const raw = window.localStorage.getItem(HABITS_STORAGE_KEY);
        if (raw !== cachedHabitsRaw) {
            cachedHabitsRaw = raw;
            const validated = raw ? parseStoredHabits(raw) : null;
            cachedHabitsSnapshot = validated ?? DEFAULT_HABITS;
        }
        return cachedHabitsSnapshot;
    } catch {
        return DEFAULT_HABITS;
    }
}

function subscribeHabits(callback: () => void): () => void {
    habitsListeners.add(callback);
    const handleStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === HABITS_STORAGE_KEY) {
            clearHabitsMemoryFallback();
            cachedHabitsRaw = undefined;
            callback();
        }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
        habitsListeners.delete(callback);
        window.removeEventListener('storage', handleStorage);
    };
}

function updateHabits(updater: (prev: HabitItem[]) => HabitItem[]): void {
    const next = updater(getHabitsSnapshot());
    if (typeof window !== 'undefined') {
        try {
            const serialized = JSON.stringify(next);
            window.localStorage.setItem(HABITS_STORAGE_KEY, serialized);
            clearHabitsMemoryFallback();
            cachedHabitsRaw = serialized;
            cachedHabitsSnapshot = next;
        } catch {
            try {
                habitsFailedStorageRaw = window.localStorage.getItem(HABITS_STORAGE_KEY);
                habitsFailedStorageReadThrew = false;
            } catch {
                habitsFailedStorageRaw = undefined;
                habitsFailedStorageReadThrew = true;
            }
            hasHabitsMemoryFallback = true;
            habitsMemoryFallback = next;
            cachedHabitsSnapshot = next;
        }
    }
    habitsListeners.forEach((listener) => listener());
}

function MiniHabitGrid() {
    const habits = useSyncExternalStore(subscribeHabits, getHabitsSnapshot, () => DEFAULT_HABITS);
    const [newHabitName, setNewHabitName] = useState('');

    const addHabit = () => {
        const trimmed = newHabitName.trim();
        if (!trimmed) return;
        updateHabits((prev) => [
            ...prev,
            { id: String(Date.now()), name: trimmed, days: [false, false, false, false, false, false, false] },
        ]);
        setNewHabitName('');
    };

    const toggleDay = (habitId: string, dayIdx: number) => {
        updateHabits((prev) =>
            prev.map((h) =>
                h.id === habitId
                    ? { ...h, days: h.days.map((d, i) => (i === dayIdx ? !d : d)) }
                    : h
            )
        );
    };

    const resetWeek = () => {
        updateHabits((prev) => prev.map((h) => ({ ...h, days: [false, false, false, false, false, false, false] })));
    };

    const totalSlots = habits.length * 7;
    const completedSlots = habits.reduce((sum, h) => sum + h.days.filter(Boolean).length, 0);
    const overallPct = totalSlots > 0 ? Math.round((completedSlots / totalSlots) * 100) : 0;

    return (
        <ToolShell layout="single">
            <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-surface-base border border-border-subtle">
                    <div>
                        <div className="text-xs font-bold text-text-muted">نسبة الالتزام الأسبوعي</div>
                        <div className="text-2xl font-black font-mono text-brand-primary">{overallPct}%</div>
                    </div>
                    <ToolButton type="button" size="sm" variant="secondary" onClick={resetWeek}>
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>تصفير الأسبوع</span>
                    </ToolButton>
                </div>

                <div className="flex gap-2">
                    <div className="flex-1">
                        <ToolInput
                            value={newHabitName}
                            onChange={(e) => setNewHabitName(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && addHabit()}
                            placeholder="أضف عادة جديدة (مثال: قراءة 20 صفحة)..."
                        />
                    </div>
                    <ToolButton type="button" onClick={addHabit}>
                        <Plus className="w-4 h-4" />
                        <span>إضافة</span>
                    </ToolButton>
                </div>

                <div className="space-y-3">
                    {habits.map((h) => {
                        const done = h.days.filter(Boolean).length;
                        return (
                            <div
                                key={h.id}
                                className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="font-bold text-sm text-text-primary">
                                        {h.name}{' '}
                                        <span className="text-xs font-mono text-brand-primary">({done}/7)</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => updateHabits((prev) => prev.filter((item) => item.id !== h.id))}
                                        title="حذف العادة"
                                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-500/10 cursor-pointer"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="grid grid-cols-7 gap-1.5">
                                    {WEEK_DAYS_SHORT.map((dayLabel, idx) => {
                                        const active = h.days[idx];
                                        return (
                                            <button
                                                key={dayLabel}
                                                type="button"
                                                onClick={() => toggleDay(h.id, idx)}
                                                className={`py-2 px-1 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                                    active
                                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                                        : 'bg-surface-raised text-text-muted border-border-subtle hover:border-brand-primary/40'
                                                }`}
                                            >
                                                {dayLabel}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 7. Guided Breathing Exercise (health-breath — Box 4-4-4-4 & Relax 4-7-8)
// ------------------------------------------------------------------
const BREATH_PATTERNS = {
    box: {
        name: 'تنفس الصندوق (4-4-4-4)',
        steps: [
            { label: 'شهيق عميق', seconds: 4, scale: 1.25 },
            { label: 'احبس النفس', seconds: 4, scale: 1.25 },
            { label: 'زفير هادئ', seconds: 4, scale: 0.9 },
            { label: 'استرخِ', seconds: 4, scale: 0.9 },
        ],
    },
    relax478: {
        name: 'تهدئة سريعة (4-7-8)',
        steps: [
            { label: 'شهيق من الأنف', seconds: 4, scale: 1.25 },
            { label: 'احبس النفس', seconds: 7, scale: 1.25 },
            { label: 'زفير بطيء من الفم', seconds: 8, scale: 0.88 },
        ],
    },
};

function BreathingExercise() {
    const [patternKey, setPatternKey] = useState<'box' | 'relax478'>('box');
    const [active, setActive] = useState(false);
    const [stepIdx, setStepIdx] = useState(0);
    const [secondsLeft, setSecondsLeft] = useState(4);
    const [cyclesDone, setCyclesDone] = useState(0);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const pattern = BREATH_PATTERNS[patternKey];
    const currentStep = pattern.steps[stepIdx] ?? pattern.steps[0];

    useEffect(() => {
        if (timerRef.current) clearTimeout(timerRef.current);
        if (!active) return;

        timerRef.current = setTimeout(() => {
            if (secondsLeft > 1) {
                setSecondsLeft((s) => s - 1);
            } else {
                const nextIdx = (stepIdx + 1) % pattern.steps.length;
                if (nextIdx === 0) setCyclesDone((c) => c + 1);
                setStepIdx(nextIdx);
                setSecondsLeft(pattern.steps[nextIdx].seconds);
            }
        }, 1000);

        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, [active, secondsLeft, stepIdx, pattern]);

    const switchPattern = (key: 'box' | 'relax478') => {
        if (timerRef.current) clearTimeout(timerRef.current);
        setActive(false);
        setPatternKey(key);
        setStepIdx(0);
        setSecondsLeft(BREATH_PATTERNS[key].steps[0].seconds);
    };

    const toggleActive = () => {
        if (active) {
            setActive(false);
        } else {
            setStepIdx(0);
            setSecondsLeft(pattern.steps[0].seconds);
            setActive(true);
        }
    };

    return (
        <ToolShell
            results={
                <div className="flex flex-col items-center justify-center py-6 space-y-5">
                    <div
                        style={{ transform: `scale(${active ? currentStep.scale : 1})` }}
                        className="w-40 h-40 rounded-full bg-brand-primary/15 border-4 border-brand-primary flex flex-col items-center justify-center transition-transform duration-1000 shadow-lg"
                    >
                        <div className="text-base font-black text-text-primary">
                            {active ? currentStep.label : 'جاهز للبدء'}
                        </div>
                        <div className="text-3xl font-black font-mono text-brand-primary mt-1">
                            {active ? secondsLeft : '—'}
                        </div>
                    </div>
                    <div className="text-xs font-bold text-text-muted">
                        الدورات المكتملة: <span className="font-mono text-brand-primary">{cyclesDone}</span>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => switchPattern('box')}
                        className={`py-2.5 px-2 rounded-lg text-xs font-bold cursor-pointer ${
                            patternKey === 'box' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        تنفس الصندوق (4-4-4-4)
                    </button>
                    <button
                        type="button"
                        onClick={() => switchPattern('relax478')}
                        className={`py-2.5 px-2 rounded-lg text-xs font-bold cursor-pointer ${
                            patternKey === 'relax478' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        تهدئة سريعة (4-7-8)
                    </button>
                </div>

                <ToolButton type="button" onClick={toggleActive} className="w-full" size="lg">
                    <Wind className="w-4 h-4" />
                    <span>{active ? 'إيقاف التمرين' : 'ابدأ تمرين التنفس'}</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 8. Intermittent Fasting Tracker (life-fasting)
// ------------------------------------------------------------------
function FastingTracker() {
    const [startTime, setStartTime] = useState('20:00');
    const [protocolHours, setProtocolHours] = useState('16');

    const res = useMemo(() => {
        const match = /^(\d{1,2}):(\d{2})$/.exec(startTime);
        if (!match) return null;
        const h = Number(match[1]);
        const m = Number(match[2]);
        const fastHrs = Number(protocolHours) || 16;
        const eatHrs = 24 - fastHrs;

        const endTotalMins = h * 60 + m + fastHrs * 60;
        const endH = Math.floor(endTotalMins / 60) % 24;
        const endM = endTotalMins % 60;
        const nextDay = endTotalMins >= 24 * 60;

        return {
            startAr: formatArabicTime12h(h, m),
            endAr: formatArabicTime12h(endH, endM),
            nextDay,
            fastHrs,
            eatHrs,
        };
    }, [startTime, protocolHours]);

    return (
        <ToolShell
            results={
                res ? (
                    <div className="space-y-4 text-center">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 space-y-1.5">
                            <div className="text-xs font-bold text-text-muted">موعد كسر الصيام المتقطع</div>
                            <div className="text-3xl font-black font-mono text-brand-primary">{res.endAr}</div>
                            {res.nextDay && (
                                <div className="text-xs font-bold text-amber-600">في اليوم التالي</div>
                            )}
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">فترة الصيام</div>
                                <div className="font-black text-text-primary text-base mt-0.5">{res.fastHrs} ساعة</div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">نافذة الأكل</div>
                                <div className="font-black text-emerald-600 text-base mt-0.5">{res.eatHrs} ساعات</div>
                            </div>
                        </div>
                    </div>
                ) : null
            }
        >
            <div className="space-y-4">
                <ToolInputRow label="وقت بداية الصيام (آخر وجبة)">
                    <ToolInput
                        type="time"
                        value={startTime}
                        onChange={(e) => setStartTime(e.target.value)}
                        dir="ltr"
                    />
                </ToolInputRow>

                <ToolInputRow label="نظام الصيام المتقطع">
                    <ToolSelect
                        value={protocolHours}
                        onChange={(e) => setProtocolHours(e.target.value)}
                        title="نظام الصيام"
                    >
                        <option value="14">14:10 (مبتدئ — 14 ساعة صيام)</option>
                        <option value="16">16:8 (الأكثر شيوعاً — 16 ساعة صيام)</option>
                        <option value="18">18:6 (متقدم — 18 ساعة صيام)</option>
                        <option value="20">20:4 (نظام المحارب — 20 ساعة صيام)</option>
                    </ToolSelect>
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 9. Pregnancy Due Date Calculator (life-pregnancy — renders weeks + trimester + Hijri!)
// ------------------------------------------------------------------
function PregnancyCalculator() {
    const todayIso = useClientTodayIso();
    const today = useMemo(() => parseIsoDateLocal(todayIso) ?? new Date(2027, 0, 1, 12, 0, 0), [todayIso]);
    const defaultLmp = useMemo(() => {
        const d = new Date(today.getFullYear(), today.getMonth() - 2, today.getDate(), 12, 0, 0);
        return formatIsoDateLocal(d);
    }, [today]);
    const [customLmp, setCustomLmp] = useState<string | null>(null);
    const lmp = customLmp ?? defaultLmp;

    const res = useMemo(() => {
        try {
            return {
                valid: true as const,
                ...calculatePregnancyDueDate(lmp, today),
            };
        } catch (err) {
            return { valid: false as const, error: err instanceof Error ? err.message : 'تاريخ غير صالح' };
        }
    }, [lmp, today]);

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                            <div className="text-xs font-bold text-text-muted">تاريخ الولادة المتوقع</div>
                            <div className="text-2xl font-black text-brand-primary">
                                {res.dueWeekdayAr}، {res.dueDateGregorian}
                            </div>
                            <div className="text-sm font-bold text-text-primary">{res.dueDateHijri}</div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center text-xs">
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">عمر الحمل الحالي</div>
                                <div className="text-base font-black text-text-primary mt-0.5">
                                    {res.weeks} أسبوع و {res.extraDays} أيام
                                </div>
                            </div>
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">الأيام المتبقية</div>
                                <div className="text-base font-black font-mono text-emerald-600 mt-0.5">
                                    {res.daysRemaining} يوماً
                                </div>
                            </div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-2">
                            <div className="flex justify-between text-xs font-bold">
                                <span className="text-text-primary">{res.trimesterAr}</span>
                                <span className="font-mono text-brand-primary">{res.progressPct}%</span>
                            </div>
                            <div className="h-2.5 rounded-full bg-surface-glass overflow-hidden border border-border-subtle">
                                <div
                                    style={{ width: `${res.progressPct}%` }}
                                    className="h-full bg-brand-primary rounded-full"
                                />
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
            <ToolInputRow label="تاريخ أول يوم في آخر دورة شهرية (LMP)">
                <ToolInput type="date" value={lmp} onChange={(e) => setCustomLmp(e.target.value)} />
            </ToolInputRow>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 10. US Navy Body Fat Calculator (health-bodyfat — real female hip formula!)
// ------------------------------------------------------------------
function BodyFatNavy() {
    const [gender, setGender] = useState<'m' | 'f'>('m');
    const [height, setHeight] = useState('178');
    const [neck, setNeck] = useState('39');
    const [waist, setWaist] = useState('88');
    const [hip, setHip] = useState('98');

    const res = useMemo(() => {
        try {
            const out = calculateBodyFatNavy({
                gender,
                heightCm: parseFloat(height),
                neckCm: parseFloat(neck),
                waistCm: parseFloat(waist),
                hipCm: gender === 'f' ? parseFloat(hip) : undefined,
            });
            return { valid: true as const, ...out };
        } catch (err) {
            return {
                valid: false as const,
                error: err instanceof Error ? err.message : 'يرجى التأكد من صحة القياسات',
            };
        }
    }, [gender, height, neck, waist, hip]);

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                        <div className="text-xs font-bold text-text-muted">نسبة الدهون التقديرية (معادلة US Navy)</div>
                        <div className="text-4xl font-black font-mono text-brand-primary">{res.bodyFat}%</div>
                        <div className="inline-block px-3.5 py-1 rounded-full bg-brand-primary/10 text-brand-primary border border-brand-primary/25 text-xs font-bold">
                            التصنيف (ACE): {res.categoryAr}
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-xs font-bold">
                        {res.error}
                    </div>
                )
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setGender('m')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            gender === 'm' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        ذكر
                    </button>
                    <button
                        type="button"
                        onClick={() => setGender('f')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            gender === 'f' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        أنثى
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="الطول (سم)">
                        <ToolInput type="number" min={100} value={height} onChange={(e) => setHeight(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="محيط الرقبة (سم)">
                        <ToolInput type="number" min={20} value={neck} onChange={(e) => setNeck(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    <ToolInputRow label="محيط الخصر (سم)">
                        <ToolInput type="number" min={40} value={waist} onChange={(e) => setWaist(e.target.value)} dir="ltr" />
                    </ToolInputRow>
                    {gender === 'f' && (
                        <ToolInputRow label="محيط الورك (سم)">
                            <ToolInput type="number" min={50} value={hip} onChange={(e) => setHip(e.target.value)} dir="ltr" />
                        </ToolInputRow>
                    )}
                </div>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 11. Ideal Body Weight (health-ideal — Miller, Devine, Robinson + WHO BMI)
// ------------------------------------------------------------------
function IdealWeightCalculator() {
    const [gender, setGender] = useState<'m' | 'f'>('m');
    const [height, setHeight] = useState('175');

    const res = useMemo(() => {
        try {
            return {
                valid: true as const,
                ...calculateIdealWeight({ gender, heightCm: parseFloat(height) }),
            };
        } catch (err) {
            return { valid: false as const, error: err instanceof Error ? err.message : 'طول غير صالح' };
        }
    }, [gender, height]);

    return (
        <ToolShell
            results={
                res.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1">
                            <div className="text-xs font-bold text-text-muted">الوزن المثالي (معادلة Miller)</div>
                            <div className="text-4xl font-black font-mono text-brand-primary">
                                {res.millerKg} <span className="text-base font-cairo">كجم</span>
                            </div>
                        </div>

                        <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">معادلة Devine</span>
                                <span className="font-mono font-bold text-text-primary">{res.devineKg} كجم</span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">معادلة Robinson</span>
                                <span className="font-mono font-bold text-text-primary">{res.robinsonKg} كجم</span>
                            </div>
                            <div className="p-3 flex justify-between">
                                <span className="text-text-muted">نطاق الوزن الصحي (BMI 18.5–24.9)</span>
                                <span className="font-mono font-bold text-emerald-600">
                                    {res.healthyBmiRange.minKg} – {res.healthyBmiRange.maxKg} كجم
                                </span>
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
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setGender('m')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            gender === 'm' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        ذكر
                    </button>
                    <button
                        type="button"
                        onClick={() => setGender('f')}
                        className={`py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                            gender === 'f' ? 'bg-brand-primary text-white' : 'text-text-muted'
                        }`}
                    >
                        أنثى
                    </button>
                </div>

                <ToolInputRow label="الطول (سم)">
                    <ToolInput
                        type="number"
                        min={100}
                        value={height}
                        onChange={(e) => setHeight(e.target.value)}
                        dir="ltr"
                    />
                </ToolInputRow>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// Router Switch (All 11 Surviving Health Slugs Explicitly Routed)
// ------------------------------------------------------------------
export default function HealthTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'health-bmi':
            return <BMICalculator />;
        case 'health-bmr':
            return <BMRCalculator />;
        case 'health-water':
            return <WaterCalculator />;
        case 'health-sleep':
            return <SleepCalculator />;
        case 'health-macros':
            return <MacrosSplitter />;
        case 'life-habits':
            return <MiniHabitGrid />;
        case 'health-breath':
            return <BreathingExercise />;
        case 'life-fasting':
            return <FastingTracker />;
        case 'life-pregnancy':
            return <PregnancyCalculator />;
        case 'health-bodyfat':
            return <BodyFatNavy />;
        case 'health-ideal':
            return <IdealWeightCalculator />;
        default:
            return null;
    }
}
