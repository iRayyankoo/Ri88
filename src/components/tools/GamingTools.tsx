"use client";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ToolShell, ToolInputRow } from './ToolShell';
import { ToolButton, ToolCheckbox, ToolSelect, ToolTextarea } from './ToolUi';
import { Dices, RotateCcw, Sparkles, Trophy, Undo2 } from 'lucide-react';

interface ToolProps {
    toolId: string;
}

/**
 * Cryptographically strong unbiased random integer in [0, maxExclusive) using rejection sampling.
 */
function secureRandomInt(maxExclusive: number): number {
    if (maxExclusive <= 1) return 0;
    const range = 0x100000000; // 2^32
    const limit = range - (range % maxExclusive);
    const buf = new Uint32Array(1);
    let rand = 0;
    do {
        crypto.getRandomValues(buf);
        rand = buf[0];
    } while (rand >= limit);
    return rand % maxExclusive;
}

function DiceRoller() {
    const [diceCount, setDiceCount] = useState(2);
    const [sides, setSides] = useState(6);
    const [values, setValues] = useState<number[]>([6, 4]);
    const [rolling, setRolling] = useState(false);
    const [history, setHistory] = useState<Array<{ rolls: number[]; total: number; sides: number }>>([]);
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, []);

    const roll = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        setRolling(true);
        timerRef.current = setTimeout(() => {
            const rolled = Array.from({ length: diceCount }, () => secureRandomInt(sides) + 1);
            const total = rolled.reduce((a, b) => a + b, 0);
            setValues(rolled);
            setHistory((prev) => [{ rolls: rolled, total, sides }, ...prev].slice(0, 8));
            setRolling(false);
        }, 280);
    };

    const totalSum = values.reduce((a, b) => a + b, 0);

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-3">
                        <div className="flex flex-wrap justify-center gap-3">
                            {values.map((v, idx) => (
                                <div
                                    key={idx}
                                    className={`w-16 h-16 rounded-2xl bg-surface-raised border-2 border-brand-primary/40 shadow-sm flex items-center justify-center text-2xl font-black font-mono text-text-primary transition-transform ${
                                        rolling ? 'animate-spin' : ''
                                    }`}
                                >
                                    {v}
                                </div>
                            ))}
                        </div>
                        <div>
                            <div className="text-xs font-bold text-text-muted">المجموع الكلي</div>
                            <div className="text-3xl font-black font-mono text-brand-primary">{totalSum}</div>
                        </div>
                    </div>

                    {history.length > 0 && (
                        <div className="space-y-1.5">
                            <div className="text-xs font-bold text-text-muted">آخر الرميات</div>
                            <div className="divide-y divide-border-subtle rounded-xl border border-border-subtle bg-surface-base text-xs">
                                {history.map((h, idx) => (
                                    <div key={idx} className="px-3 py-2 flex justify-between items-center">
                                        <span className="font-mono text-text-muted">
                                            {h.rolls.length}×d{h.sides}: [{h.rolls.join(', ')}]
                                        </span>
                                        <span className="font-mono font-bold text-text-primary">المجموع: {h.total}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            }
        >
            <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                    <ToolInputRow label="عدد النرد">
                        <ToolSelect
                            value={String(diceCount)}
                            onChange={(e) => {
                                const c = Number(e.target.value);
                                setDiceCount(c);
                                setValues(Array.from({ length: c }, () => 1));
                            }}
                            title="عدد النرد"
                        >
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                                <option key={n} value={n}>
                                    {n} نرد
                                </option>
                            ))}
                        </ToolSelect>
                    </ToolInputRow>

                    <ToolInputRow label="عدد الأوجه (dN)">
                        <ToolSelect
                            value={String(sides)}
                            onChange={(e) => setSides(Number(e.target.value))}
                            title="عدد الأوجه"
                        >
                            {[4, 6, 8, 10, 12, 20].map((s) => (
                                <option key={s} value={s}>
                                    d{s} ({s} أوجه)
                                </option>
                            ))}
                        </ToolSelect>
                    </ToolInputRow>
                </div>

                <ToolButton type="button" onClick={roll} disabled={rolling} className="w-full" size="lg">
                    <Dices className="w-5 h-5" />
                    <span>{rolling ? 'جاري الرمي...' : 'ارمِ النرد الآن'}</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

function CoinFlipper() {
    const [side, setSide] = useState<'heads' | 'tails'>('heads');
    const [flipping, setFlipping] = useState(false);
    const [stats, setStats] = useState({ heads: 0, tails: 0 });
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timerRef.current) clearTimeout(timerRef.current);
        };
    }, []);

    const flip = () => {
        if (timerRef.current) clearTimeout(timerRef.current);
        setFlipping(true);
        timerRef.current = setTimeout(() => {
            const next: 'heads' | 'tails' = secureRandomInt(2) === 0 ? 'heads' : 'tails';
            setSide(next);
            setStats((prev) => ({
                heads: prev.heads + (next === 'heads' ? 1 : 0),
                tails: prev.tails + (next === 'tails' ? 1 : 0),
            }));
            setFlipping(false);
        }, 320);
    };

    const total = stats.heads + stats.tails;
    const headsPct = total > 0 ? Math.round((stats.heads / total) * 100) : 0;
    const tailsPct = total > 0 ? 100 - headsPct : 0;

    return (
        <ToolShell
            results={
                <div className="space-y-4 text-center">
                    <div className="flex justify-center py-3">
                        <div
                            className={`w-32 h-32 rounded-full border-4 border-amber-500 bg-amber-500/15 flex flex-col items-center justify-center shadow-md transition-transform ${
                                flipping ? 'scale-90 animate-spin' : ''
                            }`}
                        >
                            <span className="text-2xl font-black text-text-primary">
                                {side === 'heads' ? 'وجه' : 'ظهر'}
                            </span>
                            <span className="text-xs font-bold text-amber-600 mt-1">
                                {side === 'heads' ? 'Heads' : 'Tails'}
                            </span>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">وجه</div>
                            <div className="text-lg font-black font-mono text-text-primary mt-0.5">{stats.heads}</div>
                            <div className="text-[11px] text-brand-primary font-mono">{headsPct}%</div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">ظهر</div>
                            <div className="text-lg font-black font-mono text-text-primary mt-0.5">{stats.tails}</div>
                            <div className="text-[11px] text-brand-primary font-mono">{tailsPct}%</div>
                        </div>
                        <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                            <div className="text-text-muted">الإجمالي</div>
                            <div className="text-lg font-black font-mono text-text-primary mt-0.5">{total}</div>
                            <div className="text-[11px] text-text-muted">مرة</div>
                        </div>
                    </div>
                </div>
            }
        >
            <div className="space-y-4">
                <p className="text-xs text-text-muted leading-relaxed">
                    تستخدم الأداة مولّد أرقام عشوائي مشفّر (CSPRNG — Web Crypto API) لضمان عدالة 50/50 حقيقية في كل رمية.
                </p>
                <div className="flex gap-2.5">
                    <ToolButton type="button" onClick={flip} disabled={flipping} className="flex-1" size="lg">
                        <Sparkles className="w-4 h-4" />
                        <span>{flipping ? 'جاري التقليب...' : 'اقلب العملة'}</span>
                    </ToolButton>
                    <ToolButton
                        type="button"
                        variant="secondary"
                        onClick={() => setStats({ heads: 0, tails: 0 })}
                        disabled={total === 0}
                        title="تصفير الإحصائيات"
                    >
                        <RotateCcw className="w-4 h-4" />
                    </ToolButton>
                </div>
            </div>
        </ToolShell>
    );
}

function NamePicker() {
    const [input, setInput] = useState('أحمد\nسارة\nخالد\nنورة\nريان');
    const [winnerCount, setWinnerCount] = useState(1);
    const [removeAfterPick, setRemoveAfterPick] = useState(false);
    const [currentWinners, setCurrentWinners] = useState<string[]>([]);
    const [pastWinners, setPastWinners] = useState<string[]>([]);

    const validNames = useMemo(
        () =>
            input
                .split(/\r?\n/)
                .map((n) => n.trim())
                .filter(Boolean),
        [input]
    );

    const pick = () => {
        if (validNames.length === 0) return;
        const pool = [...validNames];
        // CSPRNG Fisher-Yates shuffle
        for (let i = pool.length - 1; i > 0; i--) {
            const j = secureRandomInt(i + 1);
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const count = Math.min(winnerCount, pool.length);
        const picked = pool.slice(0, count);
        setCurrentWinners(picked);
        setPastWinners((prev) => [...picked, ...prev]);

        if (removeAfterPick) {
            const pickedCopy = [...picked];
            const remaining = validNames.filter((name) => {
                const idx = pickedCopy.indexOf(name);
                if (idx >= 0) {
                    pickedCopy.splice(idx, 1);
                    return false;
                }
                return true;
            });
            setInput(remaining.join('\n'));
        }
    };

    const restoreWinners = () => {
        if (pastWinners.length === 0) return;
        const combined = [...validNames, ...pastWinners];
        setInput(combined.join('\n'));
        setPastWinners([]);
    };

    return (
        <ToolShell
            results={
                currentWinners.length > 0 ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/35 text-center space-y-3">
                            <div className="w-11 h-11 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto">
                                <Trophy className="w-6 h-6" />
                            </div>
                            <div className="text-xs font-bold text-text-muted">
                                {currentWinners.length === 1 ? 'الفائز المختار' : `الفائزون المختارون (${currentWinners.length})`}
                            </div>
                            <div className="space-y-2">
                                {currentWinners.map((w, idx) => (
                                    <div
                                        key={`${w}-${idx}`}
                                        className="text-2xl font-black text-brand-primary"
                                    >
                                        {w}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {pastWinners.length > 0 && (
                            <div className="space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-text-muted">سجل الفائزين ({pastWinners.length})</span>
                                    <button
                                        type="button"
                                        onClick={restoreWinners}
                                        className="inline-flex items-center gap-1 text-brand-primary font-bold hover:underline cursor-pointer"
                                    >
                                        <Undo2 className="w-3.5 h-3.5" />
                                        <span>إعادة للقائمة</span>
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {pastWinners.map((w, i) => (
                                        <span
                                            key={`${w}-${i}`}
                                            className="px-2.5 py-1 rounded-lg bg-surface-base border border-border-subtle text-xs font-bold text-text-primary"
                                        >
                                            {w}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                ) : null
            }
        >
            <div className="space-y-4">
                <ToolInputRow label={`قائمة الأسماء (اسم واحد في كل سطر — ${validNames.length} اسم)`}>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        rows={6}
                        placeholder="أدخل الأسماء هنا، كل اسم في سطر..."
                    />
                </ToolInputRow>

                <ToolInputRow label="عدد الفائزين في كل سحب">
                    <ToolSelect
                        value={String(winnerCount)}
                        onChange={(e) => setWinnerCount(Number(e.target.value))}
                        title="عدد الفائزين"
                    >
                        {[1, 2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>
                                {n} {n === 1 ? 'فائز' : 'فائزين'}
                            </option>
                        ))}
                    </ToolSelect>
                </ToolInputRow>

                <ToolCheckbox
                    label="إزالة الفائز تلقائياً من القائمة بعد الاختيار (لعدم التكرار)"
                    checked={removeAfterPick}
                    onChange={setRemoveAfterPick}
                />

                <ToolButton
                    type="button"
                    onClick={pick}
                    disabled={validNames.length < 1}
                    className="w-full"
                    size="lg"
                >
                    <Trophy className="w-4 h-4" />
                    <span>سحب عشوائي الآن</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

export default function GamingTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'game-dice':
            return <DiceRoller />;
        case 'game-coin':
            return <CoinFlipper />;
        case 'game-picker':
            return <NamePicker />;
        default:
            return null;
    }
}
