"use client";
import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from './ToolUi';
import { QrBarcodeStudio } from './images/QrBarcodeStudio';
import { WhatsAppLinkTool } from './text/WhatsAppLinkTool';
import { useClientNowDate } from '@/lib/tools/clientDate';
import {
    calculatePasswordEntropy,
    generateBulkPasswords,
    generateBulkUuids,
} from '@/lib/tools/developer';
import {
    calculateReadingPlan,
    convertMeasurement,
    convertNumberBase,
    decodeMorse,
    encodeMorse,
    MEASUREMENT_CATEGORIES,
    processList,
    scaleRecipe,
    splitBill,
    type ListAction,
    type MeasurementCategory,
    type NumberBase,
} from '@/lib/tools/productivity';
import {
    ArrowLeftRight,
    Copy,
    Download,
    Pause,
    Play,
    Printer,
    RefreshCw,
    RotateCcw,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { toast } from 'sonner';

async function safeCopy(text: string, label = 'النص') {
    if (!text) return;
    try {
        await navigator.clipboard.writeText(text);
        toast.success(`تم نسخ ${label} بنجاح`);
    } catch {
        toast.error('تعذر النسخ إلى الحافظة');
    }
}

// ============================================================================
// 1. CSPRNG Password + UUID v4 Bulk Generator (password)
// ============================================================================

const emptySubscribe = () => () => {};
const EMPTY_STRINGS: string[] = [];
let cachedInitialPasswords: string[] | null = null;
let cachedInitialUuids: string[] | null = null;

function getInitialPasswordsSnapshot(): string[] {
    if (!cachedInitialPasswords) {
        cachedInitialPasswords = generateBulkPasswords(1, {
            length: 16,
            upper: true,
            lower: true,
            digits: true,
            symbols: true,
        });
    }
    return cachedInitialPasswords;
}

function getInitialUuidsSnapshot(): string[] {
    if (!cachedInitialUuids) {
        cachedInitialUuids = generateBulkUuids(5);
    }
    return cachedInitialUuids;
}

function PassGen() {
    const [tab, setTab] = useState<'password' | 'uuid'>('password');

    // Password state
    const [length, setLength] = useState(16);
    const [count, setCount] = useState(1);
    const [upper, setUpper] = useState(true);
    const [lower, setLower] = useState(true);
    const [digits, setDigits] = useState(true);
    const [symbols, setSymbols] = useState(true);
    const [excludeAmbiguous, setExcludeAmbiguous] = useState(false);
    const isHydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
    const defaultPasswords = useSyncExternalStore(emptySubscribe, getInitialPasswordsSnapshot, () => EMPTY_STRINGS);
    const [customPasswords, setCustomPasswords] = useState<string[] | null>(null);
    const passwords = customPasswords ?? defaultPasswords;

    // UUID state
    const [uuidCount, setUuidCount] = useState(5);
    const [uuidUpper, setUuidUpper] = useState(false);
    const [uuidNoHyphens, setUuidNoHyphens] = useState(false);
    const defaultUuids = useSyncExternalStore(emptySubscribe, getInitialUuidsSnapshot, () => EMPTY_STRINGS);
    const [customUuids, setCustomUuids] = useState<string[] | null>(null);
    const uuids = customUuids ?? defaultUuids;

    const entropy = useMemo(
        () => calculatePasswordEntropy(length, { upper, lower, digits, symbols, excludeAmbiguous }),
        [digits, excludeAmbiguous, length, lower, symbols, upper]
    );

    const regeneratePasswords = (
        overrides?: Partial<{
            length: number;
            count: number;
            upper: boolean;
            lower: boolean;
            digits: boolean;
            symbols: boolean;
            excludeAmbiguous: boolean;
        }>
    ) => {
        const opts = {
            length: overrides?.length ?? length,
            upper: overrides?.upper ?? upper,
            lower: overrides?.lower ?? lower,
            digits: overrides?.digits ?? digits,
            symbols: overrides?.symbols ?? symbols,
            excludeAmbiguous: overrides?.excludeAmbiguous ?? excludeAmbiguous,
        };
        const c = overrides?.count ?? count;
        setCustomPasswords(generateBulkPasswords(c, opts));
    };

    const regenerateUuids = (
        c = uuidCount,
        u = uuidUpper,
        nh = uuidNoHyphens
    ) => {
        setCustomUuids(generateBulkUuids(c, { uppercase: u, noHyphens: nh }));
    };

    const strengthBarClass =
        entropy.score >= 5
            ? 'bg-emerald-500'
            : entropy.score === 4
              ? 'bg-brand-primary'
              : entropy.score === 3
                ? 'bg-amber-500'
                : 'bg-red-500';

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-surface-base border border-border-subtle rounded-2xl">
                <button
                    type="button"
                    onClick={() => setTab('password')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'password'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    مولّد كلمات المرور القوية
                </button>
                <button
                    type="button"
                    onClick={() => setTab('uuid')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'uuid'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    معرفات UUID v4 الفريدة
                </button>
            </div>

            {tab === 'password' ? (
                <div className="space-y-5">
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
                            <div className="sm:col-span-8 space-y-1.5">
                                <div className="flex justify-between text-xs font-bold">
                                    <span className="text-text-muted">طول كلمة المرور</span>
                                    <span className="font-mono text-brand-primary" dir="ltr">{length}</span>
                                </div>
                                <input
                                    type="range"
                                    min={8}
                                    max={64}
                                    value={Math.min(64, length)}
                                    onChange={(e) => {
                                        const l = Number(e.target.value);
                                        setLength(l);
                                        regeneratePasswords({ length: l });
                                    }}
                                    className="w-full accent-brand-primary cursor-pointer"
                                />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                                <label className="text-xs font-bold text-text-muted block">الطول (4-128)</label>
                                <ToolInput
                                    type="number"
                                    min={4}
                                    max={128}
                                    value={length}
                                    onChange={(e) => {
                                        const l = Math.min(128, Math.max(4, Number(e.target.value) || 8));
                                        setLength(l);
                                        regeneratePasswords({ length: l });
                                    }}
                                    dir="ltr"
                                    className="text-center font-mono px-2"
                                />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                                <label className="text-xs font-bold text-text-muted block">العدد (1-20)</label>
                                <ToolInput
                                    type="number"
                                    min={1}
                                    max={20}
                                    value={count}
                                    onChange={(e) => {
                                        const c = Math.min(20, Math.max(1, Number(e.target.value) || 1));
                                        setCount(c);
                                        regeneratePasswords({ count: c });
                                    }}
                                    dir="ltr"
                                    className="text-center font-mono px-2"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            <ToolCheckbox
                                label="أحرف كبيرة (A-Z)"
                                checked={upper}
                                onChange={(v) => {
                                    setUpper(v);
                                    regeneratePasswords({ upper: v });
                                }}
                            />
                            <ToolCheckbox
                                label="أحرف صغيرة (a-z)"
                                checked={lower}
                                onChange={(v) => {
                                    setLower(v);
                                    regeneratePasswords({ lower: v });
                                }}
                            />
                            <ToolCheckbox
                                label="أرقام (0-9)"
                                checked={digits}
                                onChange={(v) => {
                                    setDigits(v);
                                    regeneratePasswords({ digits: v });
                                }}
                            />
                            <ToolCheckbox
                                label="رموز خاصة (!@#$)"
                                checked={symbols}
                                onChange={(v) => {
                                    setSymbols(v);
                                    regeneratePasswords({ symbols: v });
                                }}
                            />
                            <ToolCheckbox
                                label="استبعاد المتشابهة (0/O/1/l/I)"
                                checked={excludeAmbiguous}
                                onChange={(v) => {
                                    setExcludeAmbiguous(v);
                                    regeneratePasswords({ excludeAmbiguous: v });
                                }}
                            />
                        </div>

                        {/* Entropy & Strength Bar */}
                        <div className="space-y-2 pt-2 border-t border-border-subtle">
                            <div className="flex items-center justify-between text-xs font-bold">
                                <span className="text-text-muted">قوة التشفير العشوائي (CSPRNG):</span>
                                <span className="text-text-primary">
                                    ~{entropy.entropyBits} بت — <strong className="text-brand-primary">{entropy.labelAr}</strong>
                                </span>
                            </div>
                            <div className="grid grid-cols-5 gap-1.5 h-2">
                                {[1, 2, 3, 4, 5].map((step) => (
                                    <div
                                        key={step}
                                        className={`rounded-full transition-colors ${
                                            step <= entropy.score ? strengthBarClass : 'bg-border-subtle'
                                        }`}
                                    />
                                ))}
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <ToolButton variant="primary" onClick={() => regeneratePasswords()}>
                                <RefreshCw className="w-4 h-4" />
                                توليد جديد
                            </ToolButton>
                            {passwords.length > 1 && (
                                <ToolButton
                                    variant="secondary"
                                    onClick={() => safeCopy(passwords.filter(Boolean).join('\n'), 'جميع كلمات المرور')}
                                >
                                    <Copy className="w-4 h-4" />
                                    نسخ الكل ({passwords.length})
                                </ToolButton>
                            )}
                        </div>
                    </div>

                    {/* Generated Passwords List */}
                    <div className="space-y-2">
                        {!isHydrated ? (
                            <div className="p-4 rounded-xl bg-surface-base border border-border-subtle text-text-muted text-xs font-bold text-center">
                                جاري توليد كلمة مرور آمنة محلياً...
                            </div>
                        ) : passwords.every((p) => !p) ? (
                            <div className="p-4 rounded-xl bg-amber-500/15 text-amber-600 text-xs font-bold text-center">
                                يرجى تفعيل نوع واحد على الأقل من الأحرف لتوليد كلمة مرور
                            </div>
                        ) : (
                            passwords.map((pwd, idx) => (
                                <div
                                    key={`${pwd}-${idx}`}
                                    className="bg-surface-base border border-border-subtle rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                                >
                                    <span
                                        className="font-mono text-sm sm:text-base font-bold text-text-primary break-all"
                                        dir="ltr"
                                    >
                                        {pwd}
                                    </span>
                                    <ToolButton size="sm" variant="secondary" onClick={() => safeCopy(pwd, 'كلمة المرور')}>
                                        <Copy className="w-3.5 h-3.5" />
                                        نسخ
                                    </ToolButton>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            ) : (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-text-muted">العدد (1-50):</span>
                            <div className="w-24">
                                <ToolInput
                                    type="number"
                                    min={1}
                                    max={50}
                                    value={uuidCount}
                                    onChange={(e) => {
                                        const c = Math.min(50, Math.max(1, Number(e.target.value) || 1));
                                        setUuidCount(c);
                                        regenerateUuids(c, uuidUpper, uuidNoHyphens);
                                    }}
                                    dir="ltr"
                                />
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <ToolButton size="sm" variant="primary" onClick={() => regenerateUuids()}>
                                <RefreshCw className="w-3.5 h-3.5" />
                                توليد جديد
                            </ToolButton>
                            <ToolButton size="sm" variant="secondary" onClick={() => safeCopy(uuids.join('\n'), 'معرفات UUID')}>
                                <Copy className="w-3.5 h-3.5" />
                                نسخ الكل
                            </ToolButton>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <ToolCheckbox
                            label="أحرف كبيرة (UPPERCASE)"
                            checked={uuidUpper}
                            onChange={(v) => {
                                setUuidUpper(v);
                                regenerateUuids(uuidCount, v, uuidNoHyphens);
                            }}
                        />
                        <ToolCheckbox
                            label="إزالة الشرطات (-)"
                            checked={uuidNoHyphens}
                            onChange={(v) => {
                                setUuidNoHyphens(v);
                                regenerateUuids(uuidCount, uuidUpper, v);
                            }}
                        />
                    </div>

                    <div className="space-y-2 max-h-[380px] overflow-y-auto">
                        {uuids.map((id, idx) => (
                            <div
                                key={`${id}-${idx}`}
                                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-raised border border-border-subtle"
                            >
                                <span className="font-mono text-xs sm:text-sm text-text-primary break-all" dir="ltr">
                                    {id}
                                </span>
                                <ToolButton size="sm" variant="ghost" onClick={() => safeCopy(id, 'UUID')}>
                                    <Copy className="w-3.5 h-3.5" />
                                </ToolButton>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 2. Bidirectional 7-Category Unit Converter (unit)
// ============================================================================

function UnitConverter() {
    const [category, setCategory] = useState<MeasurementCategory>('length');
    const [fromUnit, setFromUnit] = useState('m');
    const [toUnit, setToUnit] = useState('km');
    const [valStr, setValStr] = useState('1000');

    const catSpec = MEASUREMENT_CATEGORIES[category];

    const handleCategoryChange = (nextCat: MeasurementCategory) => {
        setCategory(nextCat);
        const units = MEASUREMENT_CATEGORIES[nextCat].units;
        setFromUnit(units[0].id);
        setToUnit(units[Math.min(1, units.length - 1)].id);
    };

    const numVal = parseFloat(valStr);
    const validNum = Number.isFinite(numVal);

    const directConversion = useMemo(() => {
        if (!validNum) return { value: null as number | null, error: null as string | null };
        try {
            const res = convertMeasurement(numVal, category, fromUnit, toUnit);
            if (!Number.isFinite(res)) {
                return { value: null, error: 'القيمة الناتجة تتجاوز النطاق الرياضي المدعوم' };
            }
            return { value: res, error: null };
        } catch (err) {
            return {
                value: null,
                error: err instanceof Error ? err.message : 'القيمة الناتجة تتجاوز النطاق الرياضي المدعوم',
            };
        }
    }, [category, fromUnit, numVal, toUnit, validNum]);

    const directResult = directConversion.value;

    const allResults = useMemo(() => {
        if (!validNum) return [];
        const list: Array<{ unit: (typeof catSpec.units)[number]; value: number }> = [];
        for (const u of catSpec.units) {
            try {
                const res = convertMeasurement(numVal, category, fromUnit, u.id);
                if (Number.isFinite(res)) {
                    list.push({ unit: u, value: res });
                }
            } catch {
                // Skip overflowed units rather than rendering Infinity
            }
        }
        return list;
    }, [catSpec.units, category, fromUnit, numVal, validNum]);

    const fmtVal = (n: number) => {
        if (!Number.isFinite(n)) return 'خارج النطاق';
        return Math.abs(n) >= 1e9 || (Math.abs(n) > 0 && Math.abs(n) < 1e-5)
            ? n.toExponential(4)
            : Number(n.toFixed(6)).toString();
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap gap-2">
                {(Object.keys(MEASUREMENT_CATEGORIES) as MeasurementCategory[]).map((catKey) => (
                    <button
                        key={catKey}
                        type="button"
                        onClick={() => handleCategoryChange(catKey)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            category === catKey
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/50'
                        }`}
                    >
                        {MEASUREMENT_CATEGORIES[catKey].labelAr}
                    </button>
                ))}
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
                    <div className="sm:col-span-3 space-y-1">
                        <label className="text-xs font-bold text-text-muted block">القيمة</label>
                        <ToolInput
                            type="number"
                            value={valStr}
                            onChange={(e) => setValStr(e.target.value)}
                            dir="ltr"
                            className="font-mono"
                        />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                        <label className="text-xs font-bold text-text-muted block">من وحدة</label>
                        <ToolSelect value={fromUnit} onChange={(e) => setFromUnit(e.target.value)}>
                            {catSpec.units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.labelAr} ({u.symbol})
                                </option>
                            ))}
                        </ToolSelect>
                    </div>
                    <div className="sm:col-span-1 flex justify-center">
                        <ToolButton
                            type="button"
                            variant="secondary"
                            size="md"
                            onClick={() => {
                                setFromUnit(toUnit);
                                setToUnit(fromUnit);
                            }}
                            aria-label="تبديل الوحدتين"
                        >
                            <ArrowLeftRight className="w-4 h-4" />
                        </ToolButton>
                    </div>
                    <div className="sm:col-span-4 space-y-1">
                        <label className="text-xs font-bold text-text-muted block">إلى وحدة</label>
                        <ToolSelect value={toUnit} onChange={(e) => setToUnit(e.target.value)}>
                            {catSpec.units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.labelAr} ({u.symbol})
                                </option>
                            ))}
                        </ToolSelect>
                    </div>
                </div>

                {directConversion.error && (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-700 dark:text-amber-300">
                        {directConversion.error}
                    </div>
                )}

                {directResult !== null && (
                    <div className="p-4 rounded-xl bg-surface-raised border border-brand-primary/30 flex items-center justify-between gap-3">
                        <div className="text-lg sm:text-2xl font-mono font-black text-brand-primary" dir="ltr">
                            {fmtVal(directResult)}{' '}
                            <span className="text-sm text-text-muted">
                                {catSpec.units.find((u) => u.id === toUnit)?.symbol}
                            </span>
                        </div>
                        <ToolButton size="sm" variant="secondary" onClick={() => safeCopy(fmtVal(directResult), 'القيمة')}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ
                        </ToolButton>
                    </div>
                )}
            </div>

            {allResults.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                    {allResults.map(({ unit, value }) => (
                        <div
                            key={unit.id}
                            className="bg-surface-base border border-border-subtle rounded-2xl p-3.5 space-y-1"
                        >
                            <div className="text-xs font-bold text-text-muted">
                                {unit.labelAr} ({unit.symbol})
                            </div>
                            <div className="text-base font-mono font-extrabold text-text-primary truncate" dir="ltr">
                                {fmtVal(value)}
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 3. Pomodoro Timer (prod-pomodoro) — Fixed typo + React 19 clean useEffect
// ============================================================================

function PomodoroTimer() {
    const [workMins, setWorkMins] = useState(25);
    const [shortBreakMins, setShortBreakMins] = useState(5);
    const [longBreakMins, setLongBreakMins] = useState(15);
    const [phase, setPhase] = useState<'work' | 'short' | 'long'>('work');
    const [timeLeft, setTimeLeft] = useState(25 * 60);
    const [running, setRunning] = useState(false);
    const [sessions, setSessions] = useState(0);
    const [soundOn, setSoundOn] = useState(true);

    const playChime = () => {
        if (!soundOn || typeof window === 'undefined') return;
        try {
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(660, ctx.currentTime);
            gain.gain.setValueAtTime(0.15, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.5);
            setTimeout(() => {
                ctx.close().catch(() => {});
            }, 600);
        } catch {
            // Audio blocked or unsupported
        }
    };

    useEffect(() => {
        if (!running) return;
        const id = window.setInterval(() => {
            setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => window.clearInterval(id);
    }, [running]);

    // Handle completion cleanly outside state updater (React 19 StrictMode safe!)
    useEffect(() => {
        if (running && timeLeft === 0) {
            setRunning(false);
            playChime();
            if (phase === 'work') {
                const nextSessions = sessions + 1;
                setSessions(nextSessions);
                if (nextSessions % 4 === 0) {
                    setPhase('long');
                    setTimeLeft(longBreakMins * 60);
                    toast.success('أحسنت! أكملت 4 جلسات — حان وقت استراحة طويلة');
                } else {
                    setPhase('short');
                    setTimeLeft(shortBreakMins * 60);
                    toast.success('انتهت جلسة التركيز! حان وقت الاستراحة القصيرة');
                }
            } else {
                setPhase('work');
                setTimeLeft(workMins * 60);
                toast.info('انتهت الاستراحة — مستعد لجلسة تركيز جديدة!');
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [timeLeft, running]);

    const switchPhase = (nextPhase: 'work' | 'short' | 'long') => {
        setRunning(false);
        setPhase(nextPhase);
        const mins = nextPhase === 'work' ? workMins : nextPhase === 'short' ? shortBreakMins : longBreakMins;
        setTimeLeft(mins * 60);
    };

    const mins = Math.floor(timeLeft / 60);
    const secs = timeLeft % 60;

    return (
        <div className="max-w-xl mx-auto bg-surface-base border border-border-subtle rounded-2xl p-6 space-y-6 text-center">
            {/* Mode Buttons (fixed typo: استراحة) */}
            <div className="grid grid-cols-3 gap-2">
                {(
                    [
                        { id: 'work', label: `تركيز (${workMins}د)` },
                        { id: 'short', label: `استراحة (${shortBreakMins}د)` },
                        { id: 'long', label: `استراحة طويلة (${longBreakMins}د)` },
                    ] as const
                ).map((btn) => (
                    <button
                        key={btn.id}
                        type="button"
                        onClick={() => switchPhase(btn.id)}
                        className={`py-2.5 px-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            phase === btn.id
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-raised text-text-primary border-border-subtle'
                        }`}
                    >
                        {btn.label}
                    </button>
                ))}
            </div>

            <div className="py-4 space-y-2">
                <div
                    className={`text-6xl sm:text-7xl font-mono font-black ${
                        phase === 'work' ? 'text-brand-primary' : 'text-emerald-600'
                    }`}
                    dir="ltr"
                >
                    {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                </div>
                <div className="text-xs font-bold text-text-muted">
                    الجلسات المكتملة اليوم: <strong className="text-text-primary">{sessions}</strong>
                </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5">
                <ToolButton variant="primary" size="lg" onClick={() => setRunning((r) => !r)}>
                    {running ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                    {running ? 'إيقاف مؤقت' : 'ابدأ'}
                </ToolButton>
                <ToolButton variant="secondary" size="lg" onClick={() => switchPhase(phase)}>
                    <RotateCcw className="w-5 h-5" />
                    إعادة
                </ToolButton>
                <ToolButton
                    variant="outline"
                    size="lg"
                    onClick={() => setSoundOn((s) => !s)}
                    aria-label={soundOn ? 'كتم التنبيه الصوتي' : 'تفعيل التنبيه الصوتي'}
                >
                    {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                </ToolButton>
            </div>

            {/* Custom Durations */}
            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-border-subtle text-right">
                <div className="space-y-1">
                    <label className="text-[11px] font-bold text-text-muted block">التركيز (1-90د)</label>
                    <ToolInput
                        type="number"
                        min={1}
                        max={90}
                        value={workMins}
                        onChange={(e) => {
                            const v = Math.min(90, Math.max(1, Number(e.target.value) || 25));
                            setWorkMins(v);
                            if (phase === 'work' && !running) setTimeLeft(v * 60);
                        }}
                        dir="ltr"
                    />
                </div>
                <div className="space-y-1">
                    <label className="text-[11px] font-bold text-text-muted block">استراحة (1-30د)</label>
                    <ToolInput
                        type="number"
                        min={1}
                        max={30}
                        value={shortBreakMins}
                        onChange={(e) => {
                            const v = Math.min(30, Math.max(1, Number(e.target.value) || 5));
                            setShortBreakMins(v);
                            if (phase === 'short' && !running) setTimeLeft(v * 60);
                        }}
                        dir="ltr"
                    />
                </div>
                <div className="space-y-1">
                    <label className="text-[11px] font-bold text-text-muted block">طويلة (5-60د)</label>
                    <ToolInput
                        type="number"
                        min={5}
                        max={60}
                        value={longBreakMins}
                        onChange={(e) => {
                            const v = Math.min(60, Math.max(5, Number(e.target.value) || 15));
                            setLongBreakMins(v);
                            if (phase === 'long' && !running) setTimeLeft(v * 60);
                        }}
                        dir="ltr"
                    />
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 4. Bill Splitter (life-bill)
// ============================================================================

function BillSplitter() {
    const [amountStr, setAmountStr] = useState('340');
    const [peopleStr, setPeopleStr] = useState('4');
    const [tipPct, setTipPct] = useState(0);

    const res = useMemo(
        () => splitBill(parseFloat(amountStr), Number(peopleStr), tipPct),
        [amountStr, peopleStr, tipPct]
    );

    return (
        <div className="max-w-xl mx-auto bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">إجمالي الفاتورة (ريال)</label>
                    <ToolInput type="number" min={0} value={amountStr} onChange={(e) => setAmountStr(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">عدد الأشخاص</label>
                    <ToolInput type="number" min={1} value={peopleStr} onChange={(e) => setPeopleStr(e.target.value)} dir="ltr" />
                </div>
            </div>

            <div className="space-y-2">
                <span className="text-xs font-bold text-text-muted block">نسبة الخدمة / الإكرامية:</span>
                <div className="flex flex-wrap gap-2">
                    {[0, 5, 10, 15].map((pct) => (
                        <button
                            key={pct}
                            type="button"
                            onClick={() => setTipPct(pct)}
                            className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                tipPct === pct
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                            dir="ltr"
                        >
                            {pct}%
                        </button>
                    ))}
                </div>
            </div>

            {!res.valid ? (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                    {res.error}
                </div>
            ) : (
                <div className="p-5 rounded-2xl bg-surface-raised border border-border-subtle space-y-4">
                    <div className="text-center space-y-1">
                        <div className="text-xs font-bold text-text-muted">نصيب الفرد الواحد</div>
                        <div className="text-4xl font-mono font-black text-brand-primary" dir="ltr">
                            {res.perPerson.toFixed(2)} <span className="text-base text-text-muted">SAR</span>
                        </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-border-subtle text-center text-xs">
                        <div>
                            <div className="text-text-muted">الفاتورة</div>
                            <div className="font-mono font-bold text-text-primary">{res.subtotal}</div>
                        </div>
                        <div>
                            <div className="text-text-muted">الإكرامية</div>
                            <div className="font-mono font-bold text-text-primary">{res.tipAmount}</div>
                        </div>
                        <div>
                            <div className="text-text-muted">الإجمالي</div>
                            <div className="font-mono font-bold text-text-primary">{res.total}</div>
                        </div>
                    </div>
                    <ToolButton
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        onClick={() =>
                            safeCopy(
                                `إجمالي الفاتورة: ${res.total} ريال ÷ ${res.people} أشخاص = ${res.perPerson} ريال لكل شخص`,
                                'ملخص الفاتورة'
                            )
                        }
                    >
                        <Copy className="w-3.5 h-3.5" />
                        نسخ الملخص للمشاركة
                    </ToolButton>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 5. Reaction Time Test (prod-reaction) — Unmount Cleanup + Personal Best
// ============================================================================

const REACTION_BEST_KEY = 'ri88_reaction_best_ms';
const reactionBestListeners = new Set<() => void>();
let cachedReactionRaw: string | null | undefined = undefined;
let cachedReactionSnapshot: number | null = null;
let hasReactionMemoryFallback = false;
let reactionMemoryFallback: number | null = null;
let reactionFailedStorageRaw: string | null | undefined = undefined;
let reactionFailedStorageReadThrew = false;

function clearReactionMemoryFallback(): void {
    hasReactionMemoryFallback = false;
    reactionMemoryFallback = null;
    reactionFailedStorageRaw = undefined;
    reactionFailedStorageReadThrew = false;
}

function parseReactionBest(raw: string | null): number | null {
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 && n < 60_000 ? Math.round(n) : null;
}

function getReactionBestSnapshot(): number | null {
    if (typeof window === 'undefined') return null;
    if (hasReactionMemoryFallback) {
        try {
            const raw = window.localStorage.getItem(REACTION_BEST_KEY);
            if (!reactionFailedStorageReadThrew && raw === reactionFailedStorageRaw) {
                return reactionMemoryFallback;
            }
            clearReactionMemoryFallback();
            cachedReactionRaw = raw;
            cachedReactionSnapshot = parseReactionBest(raw);
            return cachedReactionSnapshot;
        } catch {
            return reactionMemoryFallback;
        }
    }
    try {
        const raw = window.localStorage.getItem(REACTION_BEST_KEY);
        if (raw !== cachedReactionRaw) {
            cachedReactionRaw = raw;
            cachedReactionSnapshot = parseReactionBest(raw);
        }
        return cachedReactionSnapshot;
    } catch {
        return null;
    }
}

function subscribeReactionBest(callback: () => void): () => void {
    reactionBestListeners.add(callback);
    const handleStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === REACTION_BEST_KEY) {
            clearReactionMemoryFallback();
            cachedReactionRaw = undefined;
            callback();
        }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
        reactionBestListeners.delete(callback);
        window.removeEventListener('storage', handleStorage);
    };
}

function saveReactionBest(next: number): void {
    const normalized = Number.isFinite(next) && next > 0 && next < 60_000 ? Math.round(next) : null;
    if (normalized === null) return;
    if (typeof window !== 'undefined') {
        try {
            const serialized = String(normalized);
            window.localStorage.setItem(REACTION_BEST_KEY, serialized);
            clearReactionMemoryFallback();
            cachedReactionRaw = serialized;
            cachedReactionSnapshot = normalized;
        } catch {
            try {
                reactionFailedStorageRaw = window.localStorage.getItem(REACTION_BEST_KEY);
                reactionFailedStorageReadThrew = false;
            } catch {
                reactionFailedStorageRaw = undefined;
                reactionFailedStorageReadThrew = true;
            }
            hasReactionMemoryFallback = true;
            reactionMemoryFallback = normalized;
            cachedReactionSnapshot = normalized;
        }
    }
    reactionBestListeners.forEach((listener) => listener());
}

function ReactionTime() {
    const [state, setState] = useState<'idle' | 'waiting' | 'ready' | 'early' | 'done'>('idle');
    const [lastMs, setLastMs] = useState<number | null>(null);
    const [history, setHistory] = useState<number[]>([]);
    const bestMs = useSyncExternalStore(subscribeReactionBest, getReactionBestSnapshot, () => null);

    const startRef = useRef<number>(0);
    const timeoutRef = useRef<number | null>(null);

    useEffect(() => {
        return () => {
            if (timeoutRef.current !== null) {
                window.clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
        };
    }, []);

    const startRound = () => {
        if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
        setState('waiting');
        const delay = 1500 + Math.random() * 2500;
        timeoutRef.current = window.setTimeout(() => {
            startRef.current = performance.now();
            setState('ready');
        }, delay);
    };

    const handleClick = () => {
        if (state === 'idle' || state === 'done' || state === 'early') {
            startRound();
            return;
        }
        if (state === 'waiting') {
            if (timeoutRef.current !== null) {
                window.clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
            setState('early');
            return;
        }
        if (state === 'ready') {
            const elapsed = Math.round(performance.now() - startRef.current);
            setLastMs(elapsed);
            setHistory((prev) => [elapsed, ...prev].slice(0, 5));
            const currentBest = getReactionBestSnapshot();
            if (currentBest === null || elapsed < currentBest) {
                saveReactionBest(elapsed);
            }
            setState('done');
        }
    };

    const avgMs =
        history.length > 0 ? Math.round(history.reduce((a, b) => a + b, 0) / history.length) : null;

    const surfaceClass =
        state === 'waiting'
            ? 'bg-red-600 border-red-500 text-white'
            : state === 'ready'
              ? 'bg-emerald-600 border-emerald-500 text-white'
              : 'bg-surface-base border-border-subtle hover:bg-surface-glass text-text-primary';

    return (
        <div className="space-y-4">
            <button
                type="button"
                onClick={handleClick}
                className={`w-full min-h-[240px] rounded-2xl border-2 p-6 flex flex-col items-center justify-center gap-3 text-center transition-all cursor-pointer select-none ${surfaceClass}`}
            >
                {state === 'idle' && (
                    <>
                        <div className="text-2xl font-extrabold">اضغط هنا لبدء اختبار سرعة البديهة</div>
                        <div className="text-xs text-text-muted">عندما يتحول اللون إلى الأخضر اضغط بأسرع ما يمكن</div>
                    </>
                )}
                {state === 'waiting' && (
                    <div className="text-2xl font-extrabold">انتظر اللون الأخضر... لا تضغط الآن!</div>
                )}
                {state === 'ready' && <div className="text-4xl font-black">اضغط الآن!</div>}
                {state === 'early' && (
                    <>
                        <div className="text-2xl font-extrabold text-amber-600">ضغطت مبكراً جداً!</div>
                        <div className="text-xs text-text-muted">اضغط مرة أخرى للمحاولة من جديد</div>
                    </>
                )}
                {state === 'done' && (
                    <>
                        <div className="text-5xl font-mono font-black text-brand-primary" dir="ltr">
                            {lastMs} ms
                        </div>
                        <div className="text-xs text-text-muted">اضغط هنا لمحاولة جديدة</div>
                    </>
                )}
            </button>

            <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-surface-base border border-border-subtle rounded-xl p-3">
                    <div className="text-[11px] font-bold text-text-muted">أفضل رقم شخصي</div>
                    <div className="text-lg font-mono font-black text-emerald-600" dir="ltr">
                        {bestMs !== null ? `${bestMs} ms` : '—'}
                    </div>
                </div>
                <div className="bg-surface-base border border-border-subtle rounded-xl p-3">
                    <div className="text-[11px] font-bold text-text-muted">المتوسط (آخر 5)</div>
                    <div className="text-lg font-mono font-black text-text-primary" dir="ltr">
                        {avgMs !== null ? `${avgMs} ms` : '—'}
                    </div>
                </div>
                <div className="bg-surface-base border border-border-subtle rounded-xl p-3">
                    <div className="text-[11px] font-bold text-text-muted">المحاولات</div>
                    <div className="text-lg font-mono font-black text-text-primary">{history.length}</div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 6. Bidirectional Morse Code Translator (prod-morse)
// ============================================================================

function MorseCode() {
    const [mode, setMode] = useState<'encode' | 'decode'>('encode');
    const [input, setInput] = useState('RI88 2026');
    const [playing, setPlaying] = useState(false);
    const audioCtxRef = useRef<AudioContext | null>(null);

    useEffect(() => {
        return () => {
            if (audioCtxRef.current) {
                audioCtxRef.current.close().catch(() => {});
                audioCtxRef.current = null;
            }
        };
    }, []);

    const output = useMemo(
        () => (mode === 'encode' ? encodeMorse(input) : decodeMorse(input)),
        [input, mode]
    );

    const playMorseAudio = () => {
        const morseStr = mode === 'encode' ? output : input;
        if (!morseStr.trim() || typeof window === 'undefined') return;
        try {
            if (audioCtxRef.current) {
                audioCtxRef.current.close().catch(() => {});
                audioCtxRef.current = null;
            }
            const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
            if (!AudioCtx) return;
            const ctx = new AudioCtx();
            audioCtxRef.current = ctx;
            setPlaying(true);

            const unit = 0.08;
            let t = ctx.currentTime + 0.05;
            for (const ch of morseStr) {
                if (ch === '.' || ch === '-') {
                    const dur = ch === '.' ? unit : unit * 3;
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.frequency.setValueAtTime(650, t);
                    gain.gain.setValueAtTime(0.15, t);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(t);
                    osc.stop(t + dur);
                    t += dur + unit;
                } else if (ch === '/') {
                    t += unit * 4;
                } else if (ch === ' ') {
                    t += unit * 2;
                }
            }
            window.setTimeout(() => setPlaying(false), Math.max(300, (t - ctx.currentTime) * 1000));
        } catch {
            setPlaying(false);
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={() => setMode('encode')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            mode === 'encode'
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-base text-text-primary border-border-subtle'
                        }`}
                    >
                        نص ← شيفرة مورس
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('decode')}
                        className={`px-4 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                            mode === 'decode'
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-base text-text-primary border-border-subtle'
                        }`}
                    >
                        شيفرة مورس ← نص
                    </button>
                </div>

                <div className="flex gap-2">
                    <ToolButton
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                            if (!output) return;
                            setInput(output);
                            setMode((m) => (m === 'encode' ? 'decode' : 'encode'));
                        }}
                    >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        عكس
                    </ToolButton>
                    <ToolButton size="sm" variant="outline" onClick={playMorseAudio} disabled={playing || !output}>
                        <Volume2 className="w-3.5 h-3.5" />
                        {playing ? 'جاري التشغيل...' : 'تشغيل صوتي'}
                    </ToolButton>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <ToolTextarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={mode === 'encode' ? 'اكتب نصاً إنجليزياً أو أرقاماً...' : 'أدخل شيفرة مورس مثل: .... . .-.. .-.. ---'}
                    className="min-h-[140px] font-mono"
                    dir="ltr"
                />
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-col justify-between gap-3">
                    <div className="font-mono text-base font-bold text-brand-primary break-all" dir="ltr">
                        {output || '—'}
                    </div>
                    <ToolButton size="sm" variant="primary" onClick={() => safeCopy(output, 'النتيجة')} disabled={!output}>
                        <Copy className="w-3.5 h-3.5" />
                        نسخ النتيجة
                    </ToolButton>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 7. Bidirectional BigInt Number Base Converter (prod-bases)
// ============================================================================

function NumberBases() {
    const [activeBase, setActiveBase] = useState<NumberBase>(10);
    const [rawInput, setRawInput] = useState('255');

    const result = useMemo(() => convertNumberBase(rawInput, activeBase), [activeBase, rawInput]);

    const fields: ReadonlyArray<{ base: NumberBase; label: string; key: 'decimal' | 'binary' | 'octal' | 'hex' }> = [
        { base: 10, label: 'العشري (Decimal - 10)', key: 'decimal' },
        { base: 2, label: 'الثنائي (Binary - 2)', key: 'binary' },
        { base: 8, label: 'الثماني (Octal - 8)', key: 'octal' },
        { base: 16, label: 'الست عشري (Hexadecimal - 16)', key: 'hex' },
    ];

    return (
        <div className="space-y-5">
            {result.valid && (
                <div className="flex items-center justify-between text-xs font-bold px-4 py-2.5 rounded-xl bg-surface-base border border-border-subtle">
                    <span className="text-text-muted">يدعم الأرقام الكبيرة 64-bit / 128-bit بدقة تامة (BigInt)</span>
                    <span className="font-mono text-brand-primary" dir="ltr">
                        {result.bitLength} bits
                    </span>
                </div>
            )}

            {!result.valid && rawInput.trim() && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                    {result.error}
                </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fields.map((f) => {
                    const isSource = activeBase === f.base;
                    const value = isSource ? rawInput : result.valid ? result[f.key] : '';
                    return (
                        <div
                            key={f.base}
                            className={`bg-surface-base border rounded-2xl p-4 space-y-2 ${
                                isSource ? 'border-brand-primary' : 'border-border-subtle'
                            }`}
                        >
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-bold text-text-muted">{f.label}</label>
                                <ToolButton size="sm" variant="ghost" onClick={() => safeCopy(value, f.label)} disabled={!value}>
                                    <Copy className="w-3.5 h-3.5" />
                                </ToolButton>
                            </div>
                            <ToolInput
                                value={value}
                                onChange={(e) => {
                                    setActiveBase(f.base);
                                    setRawInput(e.target.value);
                                }}
                                dir="ltr"
                                className="font-mono"
                            />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// ============================================================================
// 8. Arabic-Aware List Sorter & Cleaner (prod-list)
// ============================================================================

function ListSorter() {
    const [text, setText] = useState('الرياض\nجدة\nالدمام\nالرياض\nأبها\nتبوك');
    const [stats, setStats] = useState<{ before: number; after: number } | null>(null);

    const runAction = (action: ListAction) => {
        const res = processList(text, action);
        setText(res.output);
        setStats({ before: res.beforeCount, after: res.afterCount });
    };

    return (
        <div className="space-y-4">
            <ToolTextarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="أدخل عنصراً واحداً في كل سطر..."
                className="min-h-[200px]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                    <ToolButton size="sm" variant="secondary" onClick={() => runAction('asc')}>ترتيب أبجدي (أ-ي)</ToolButton>
                    <ToolButton size="sm" variant="secondary" onClick={() => runAction('desc')}>ترتيب تنازلي (ي-أ)</ToolButton>
                    <ToolButton size="sm" variant="secondary" onClick={() => runAction('reverse')}>عكس الترتيب</ToolButton>
                    <ToolButton size="sm" variant="secondary" onClick={() => runAction('unique')}>إزالة التكرار</ToolButton>
                    <ToolButton size="sm" variant="secondary" onClick={() => runAction('trim')}>تنظيف المسافات</ToolButton>
                    <ToolButton size="sm" variant="secondary" onClick={() => runAction('number')}>ترقيم تلقائي</ToolButton>
                </div>
                <ToolButton size="sm" variant="primary" onClick={() => safeCopy(text, 'القائمة')}>
                    <Copy className="w-3.5 h-3.5" />
                    نسخ
                </ToolButton>
            </div>

            {stats && (
                <div className="text-xs font-bold text-text-muted">
                    عدد الأسطر: {stats.before} ← <strong className="text-brand-primary">{stats.after}</strong>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 9. Recipe Scaler (life-recipe) — Arabic-Indic & Fractions
// ============================================================================

function RecipeScaler() {
    const [current, setCurrent] = useState('4');
    const [target, setTarget] = useState('8');
    const [recipe, setRecipe] = useState('٢ كوب دقيق\n1/2 كوب سكر\n1 1/2 ملعقة صغيرة فانيليا\n3 بيضات');

    const scaled = useMemo(
        () => scaleRecipe(recipe, parseFloat(current), parseFloat(target)),
        [current, recipe, target]
    );

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-bold text-text-muted block">عدد الحصص الأصلي</label>
                    <ToolInput type="number" min={1} value={current} onChange={(e) => setCurrent(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1">
                    <label className="text-xs font-bold text-text-muted block">عدد الحصص المطلوب</label>
                    <ToolInput type="number" min={1} value={target} onChange={(e) => setTarget(e.target.value)} dir="ltr" />
                </div>
            </div>

            {!scaled.valid && scaled.error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                    {scaled.error}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">المقادير الأصلية (يدعم ٠-٩ والكسور 1/2)</label>
                    <ToolTextarea value={recipe} onChange={(e) => setRecipe(e.target.value)} className="min-h-[160px]" />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">المقادير المعدّلة (×{scaled.ratio})</label>
                        <ToolButton size="sm" variant="primary" onClick={() => safeCopy(scaled.output, 'المقادير المعدّلة')}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ
                        </ToolButton>
                    </div>
                    <div className="min-h-[160px] p-4 rounded-xl bg-surface-base border border-border-subtle text-text-primary whitespace-pre-wrap leading-relaxed font-semibold">
                        {scaled.output}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 10. Reading Plan Calculator (prod-reading-plan) — Gregorian + Hijri
// ============================================================================

function ReadingPlan() {
    const [pages, setPages] = useState('300');
    const [perDay, setPerDay] = useState('20');
    const startDate = useClientNowDate();

    const plan = useMemo(
        () => (startDate ? calculateReadingPlan(parseFloat(pages), parseFloat(perDay), startDate) : null),
        [pages, perDay, startDate]
    );

    return (
        <div className="max-w-2xl mx-auto space-y-5">
            <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                    <label className="text-xs font-bold text-text-muted block">عدد صفحات الكتاب</label>
                    <ToolInput type="number" min={1} value={pages} onChange={(e) => setPages(e.target.value)} dir="ltr" />
                </div>
                <div className="space-y-1">
                    <label className="text-xs font-bold text-text-muted block">وردك اليومي (صفحة/يوم)</label>
                    <ToolInput type="number" min={1} value={perDay} onChange={(e) => setPerDay(e.target.value)} dir="ltr" />
                </div>
            </div>

            {!plan ? (
                <div className="p-5 rounded-2xl bg-surface-base border border-border-subtle text-center text-xs text-text-muted">
                    جاري حساب خطة القراءة والتواريخ...
                </div>
            ) : !plan.valid ? (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                    {plan.error}
                </div>
            ) : (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                    <div className="text-center space-y-1">
                        <div className="text-xs font-bold text-text-muted">المدة اللازمة لختم الكتاب</div>
                        <div className="text-4xl font-black text-brand-primary">
                            {plan.days} يوم <span className="text-base text-text-muted font-bold">({plan.weeks} أسبوع)</span>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-border-subtle text-xs">
                        <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-1">
                            <div className="font-bold text-text-muted">تاريخ الانتهاء المتوقع (ميلادي)</div>
                            <div className="font-bold text-text-primary">{plan.gregorianAr}</div>
                        </div>
                        {plan.hijriAr && (
                            <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-1">
                                <div className="font-bold text-text-muted">تاريخ الانتهاء المتوقع (هجري أم القرى)</div>
                                <div className="font-bold text-text-primary">{plan.hijriAr}</div>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-4 gap-2 pt-2">
                        {plan.milestones.map((m) => (
                            <div
                                key={m.label}
                                className="p-2.5 rounded-xl bg-surface-raised border border-border-subtle text-center space-y-0.5"
                            >
                                <div className="text-xs font-mono font-black text-brand-primary">{m.label}</div>
                                <div className="text-[11px] font-bold text-text-primary">ص {m.page}</div>
                                <div className="text-[10px] text-text-muted">اليوم {m.day}</div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 11. Freelance Contract Generator (fin-contract-gen) — Zero alert()!
// ============================================================================

function ContractGen() {
    const [provider, setProvider] = useState('');
    const [client, setClient] = useState('');
    const [project, setProject] = useState('');
    const [amount, setAmount] = useState('');
    const [terms, setTerms] = useState('50% دفعة مقدمة و50% عند التسليم النهائي');
    const nowDate = useClientNowDate();
    const todayLabel = useMemo(() => (nowDate ? nowDate.toLocaleDateString('ar-SA') : '—'), [nowDate]);

    const contractText = useMemo(() => {
        return `عقد تقديم خدمات عمل حر وتنفيذ مشروع

التاريخ: ${todayLabel}

الطرف الأول (مقدم الخدمة): ${provider.trim() || '[اسم مقدم الخدمة]'}
الطرف الثاني (العميل): ${client.trim() || '[اسم العميل]'}

1. نطاق العمل:
يلتزم الطرف الأول بتنفيذ وتسليم مشروع: (${project.trim() || '[اسم المشروع]'}) وفق المواصفات المتفق عليها بين الطرفين.

2. القيمة المالية وشروط الدفع:
القيمة الإجمالية المتفق عليها: ${amount.trim() || '[المبلغ]'} ريال سعودي.
آلية السداد: ${terms}.

3. الملكية والسرية:
يلتزم الطرفان بالمحافظة على سرية جميع البيانات والملفات، وتنتقل حقوق تسليم المشروع للطرف الثاني فور سداد كامل المستحقات المالية.

توقيع الطرف الأول: ___________________        توقيع الطرف الثاني: ___________________`;
    }, [amount, client, project, provider, terms, todayLabel]);

    const handleCopy = async () => {
        if (!client.trim() || !project.trim()) {
            toast.warning('يُفضل تعبئة اسم العميل واسم المشروع أولاً — تم نسخ المسودة الحالية');
        }
        await safeCopy(contractText, 'نص العقد');
    };

    const downloadTxt = () => {
        const blob = new Blob([contractText], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'freelance-contract-ri88.txt';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success('تم تحميل ملف العقد');
    };

    return (
        <div className="space-y-5">
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInput value={provider} onChange={(e) => setProvider(e.target.value)} placeholder="الطرف الأول (اسمك / مؤسستك)" />
                    <ToolInput value={client} onChange={(e) => setClient(e.target.value)} placeholder="الطرف الثاني (اسم العميل)" />
                    <ToolInput value={project} onChange={(e) => setProject(e.target.value)} placeholder="اسم ونطاق المشروع" />
                    <ToolInput value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="قيمة العقد بالريال" dir="ltr" />
                </div>

                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">شروط الدفع</label>
                    <ToolSelect value={terms} onChange={(e) => setTerms(e.target.value)}>
                        <option value="50% دفعة مقدمة و50% عند التسليم النهائي">50% دفعة مقدمة و50% عند التسليم النهائي</option>
                        <option value="100% دفعة مقدمة قبل بدء التنفيذ">100% دفعة مقدمة قبل بدء التنفيذ</option>
                        <option value="30% مقدمة و40% عند المعاينة و30% عند التسليم">30% مقدمة و40% عند المعاينة و30% عند التسليم</option>
                    </ToolSelect>
                </div>

                <div className="flex flex-wrap gap-2">
                    <ToolButton variant="primary" onClick={handleCopy}>
                        <Copy className="w-4 h-4" />
                        نسخ نص العقد
                    </ToolButton>
                    <ToolButton variant="secondary" onClick={downloadTxt}>
                        <Download className="w-4 h-4" />
                        تحميل .txt
                    </ToolButton>
                    <ToolButton variant="outline" onClick={() => window.print()}>
                        <Printer className="w-4 h-4" />
                        طباعة
                    </ToolButton>
                </div>
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-5">
                <pre className="whitespace-pre-wrap font-cairo text-sm text-text-primary leading-8">
                    {contractText}
                </pre>
            </div>
        </div>
    );
}

// ============================================================================
// Main ProductivityTools Switch Barrel (Exact 13 Surviving Slugs)
// ============================================================================

export default function ProductivityTools({ toolId }: { toolId: string }) {
    switch (toolId) {
        case 'qr':
            return <QrBarcodeStudio />;
        case 'unit':
            return <UnitConverter />;
        case 'password':
            return <PassGen />;
        case 'prod-pomodoro':
            return <PomodoroTimer />;
        case 'life-bill':
            return <BillSplitter />;
        case 'prod-wa-link':
            return <WhatsAppLinkTool />;
        case 'prod-reaction':
            return <ReactionTime />;
        case 'prod-morse':
            return <MorseCode />;
        case 'prod-bases':
            return <NumberBases />;
        case 'prod-list':
            return <ListSorter />;
        case 'life-recipe':
            return <RecipeScaler />;
        case 'prod-reading-plan':
            return <ReadingPlan />;
        case 'fin-contract-gen':
            return <ContractGen />;
        default:
            return null;
    }
}
