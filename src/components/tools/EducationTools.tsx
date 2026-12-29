"use client";

import React, { useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from './ToolShell';
import { ToolButton, ToolInput, ToolSelect } from './ToolUi';
import { Plus, Trash2 } from 'lucide-react';

interface ToolProps {
    toolId: string;
}

const LETTER_GRADES_5: Record<string, number> = {
    'A+': 5.0,
    A: 4.75,
    'B+': 4.5,
    B: 4.0,
    'C+': 3.5,
    C: 3.0,
    'D+': 2.5,
    D: 2.0,
    F: 1.0,
};

const LETTER_GRADES_4: Record<string, number> = {
    'A+': 4.0,
    A: 3.75,
    'B+': 3.5,
    B: 3.0,
    'C+': 2.5,
    C: 2.0,
    'D+': 1.5,
    D: 1.0,
    F: 0.0,
};

function getArabicStanding(gpa: number, scale: 4 | 5): string {
    const ratio = gpa / scale;
    if (scale === 5) {
        if (gpa >= 4.5) return 'ممتاز';
        if (gpa >= 3.75) return 'جيد جداً';
        if (gpa >= 2.75) return 'جيد';
        if (gpa >= 2.0) return 'مقبول';
        return 'ضعيف / إنذار أكاديمي';
    }
    if (ratio >= 0.9) return 'ممتاز';
    if (ratio >= 0.75) return 'جيد جداً';
    if (ratio >= 0.625) return 'جيد';
    if (ratio >= 0.5) return 'مقبول';
    return 'ضعيف / إنذار أكاديمي';
}

function getLetterFromPct(pct: number): { letter: string; labelAr: string } {
    if (pct >= 95) return { letter: 'A+', labelAr: 'ممتاز مرتفع' };
    if (pct >= 90) return { letter: 'A', labelAr: 'ممتاز' };
    if (pct >= 85) return { letter: 'B+', labelAr: 'جيد جداً مرتفع' };
    if (pct >= 80) return { letter: 'B', labelAr: 'جيد جداً' };
    if (pct >= 75) return { letter: 'C+', labelAr: 'جيد مرتفع' };
    if (pct >= 70) return { letter: 'C', labelAr: 'جيد' };
    if (pct >= 65) return { letter: 'D+', labelAr: 'مقبول مرتفع' };
    if (pct >= 60) return { letter: 'D', labelAr: 'مقبول' };
    return { letter: 'F', labelAr: 'راسب' };
}

interface CourseRow {
    id: string;
    name: string;
    credits: string;
    letter: string;
    numeric: string;
}

function GPACalculator() {
    const [scale, setScale] = useState<5 | 4>(5);
    const [inputMode, setInputMode] = useState<'letter' | 'numeric'>('letter');
    const [prevGpa, setPrevGpa] = useState('');
    const [prevCredits, setPrevCredits] = useState('');
    const [courses, setCourses] = useState<CourseRow[]>([
        { id: '1', name: 'المقرر الأول', credits: '3', letter: 'A+', numeric: '5' },
        { id: '2', name: 'المقرر الثاني', credits: '3', letter: 'A', numeric: '4.75' },
        { id: '3', name: 'المقرر الثالث', credits: '4', letter: 'B+', numeric: '4.5' },
    ]);

    const gradeMap = scale === 5 ? LETTER_GRADES_5 : LETTER_GRADES_4;

    const addCourse = () => {
        setCourses((prev) => [
            ...prev,
            {
                id: String(Date.now()),
                name: `المقرر ${prev.length + 1}`,
                credits: '3',
                letter: 'A',
                numeric: String(scale === 5 ? 4.75 : 3.75),
            },
        ]);
    };

    const removeCourse = (id: string) => {
        setCourses((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
    };

    const updateCourse = (id: string, field: keyof CourseRow, val: string) => {
        setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: val } : c)));
    };

    const stats = useMemo(() => {
        let semPoints = 0;
        let semCredits = 0;

        for (const c of courses) {
            const cr = parseFloat(c.credits);
            if (!Number.isFinite(cr) || cr <= 0) continue;
            const rawGrade =
                inputMode === 'letter'
                    ? (gradeMap[c.letter] ?? 0)
                    : parseFloat(c.numeric);
            if (!Number.isFinite(rawGrade)) continue;
            const clampedGrade = Math.max(0, Math.min(scale, rawGrade));
            semPoints += clampedGrade * cr;
            semCredits += cr;
        }

        const semesterGpa = semCredits > 0 ? semPoints / semCredits : 0;

        const pGpa = parseFloat(prevGpa);
        const pCr = parseFloat(prevCredits);
        const hasPrev = Number.isFinite(pGpa) && Number.isFinite(pCr) && pCr > 0 && pGpa >= 0;
        const clampedPrevGpa = hasPrev ? Math.min(scale, pGpa) : 0;

        const totalCredits = semCredits + (hasPrev ? pCr : 0);
        const totalPoints = semPoints + (hasPrev ? clampedPrevGpa * pCr : 0);
        const cumulativeGpa = totalCredits > 0 ? totalPoints / totalCredits : 0;

        return {
            valid: semCredits > 0,
            semesterGpa,
            semCredits,
            hasPrev,
            cumulativeGpa,
            totalCredits,
            standing: getArabicStanding(hasPrev ? cumulativeGpa : semesterGpa, scale),
        };
    }, [courses, inputMode, gradeMap, scale, prevGpa, prevCredits]);

    return (
        <ToolShell
            results={
                stats.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-1.5">
                            <div className="text-xs font-bold text-text-muted">
                                {stats.hasPrev ? 'المعدل التراكمي الجديد' : 'المعدل الفصلي'} (من {scale}.00)
                            </div>
                            <div className="text-4xl font-black font-mono text-brand-primary">
                                {(stats.hasPrev ? stats.cumulativeGpa : stats.semesterGpa).toFixed(2)}
                            </div>
                            <div className="inline-block px-3 py-1 rounded-full text-xs font-bold bg-brand-primary/10 text-brand-primary border border-brand-primary/25">
                                التقدير: {stats.standing}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-center text-xs">
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">المعدل الفصلي</div>
                                <div className="text-lg font-black font-mono text-text-primary mt-0.5">
                                    {stats.semesterGpa.toFixed(2)}
                                </div>
                            </div>
                            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="text-text-muted">
                                    {stats.hasPrev ? 'إجمالي الساعات' : 'ساعات الفصل'}
                                </div>
                                <div className="text-lg font-black font-mono text-text-primary mt-0.5">
                                    {stats.totalCredits} ساعة
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                        يرجى إدخال عدد ساعات أكبر من صفر ودرجة صالحة لمقرر واحد على الأقل.
                    </div>
                )
            }
        >
            <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setScale(5)}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            scale === 5 ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        معدل من 5.0 (الجامعات السعودية)
                    </button>
                    <button
                        type="button"
                        onClick={() => setScale(4)}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            scale === 4 ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        معدل من 4.0 (النظام العالمي)
                    </button>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-text-muted">طريقة إدخال التقدير</span>
                    <div className="flex gap-1.5">
                        <button
                            type="button"
                            onClick={() => setInputMode('letter')}
                            className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                                inputMode === 'letter'
                                    ? 'bg-brand-primary text-white'
                                    : 'bg-surface-base border border-border-subtle text-text-muted'
                            }`}
                        >
                            رموز (A+ / B)
                        </button>
                        <button
                            type="button"
                            onClick={() => setInputMode('numeric')}
                            className={`px-3 py-1 rounded-lg font-bold cursor-pointer ${
                                inputMode === 'numeric'
                                    ? 'bg-brand-primary text-white'
                                    : 'bg-surface-base border border-border-subtle text-text-muted'
                            }`}
                        >
                            نقاط رقمية
                        </button>
                    </div>
                </div>

                {/* Previous cumulative GPA (optional) */}
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <ToolInputRow label="المعدل التراكمي السابق (اختياري)">
                        <ToolInput
                            type="number"
                            min={0}
                            max={scale}
                            step="0.01"
                            value={prevGpa}
                            onChange={(e) => setPrevGpa(e.target.value)}
                            placeholder={`مثال: ${scale === 5 ? '4.25' : '3.40'}`}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="الساعات المجتازة سابقاً (اختياري)">
                        <ToolInput
                            type="number"
                            min={0}
                            value={prevCredits}
                            onChange={(e) => setPrevCredits(e.target.value)}
                            placeholder="مثال: 60"
                            dir="ltr"
                        />
                    </ToolInputRow>
                </div>

                {/* Courses list */}
                <div className="space-y-2.5">
                    {courses.map((c) => (
                        <div
                            key={c.id}
                            className="p-3 rounded-xl bg-surface-base border border-border-subtle grid grid-cols-12 gap-2 items-end"
                        >
                            <div className="col-span-12 sm:col-span-5">
                                <span className="block text-[11px] font-bold text-text-muted mb-1">اسم المقرر</span>
                                <ToolInput
                                    value={c.name}
                                    onChange={(e) => updateCourse(c.id, 'name', e.target.value)}
                                />
                            </div>
                            <div className="col-span-5 sm:col-span-3">
                                <span className="block text-[11px] font-bold text-text-muted mb-1">الساعات</span>
                                <ToolInput
                                    type="number"
                                    min={1}
                                    max={12}
                                    value={c.credits}
                                    onChange={(e) => updateCourse(c.id, 'credits', e.target.value)}
                                    dir="ltr"
                                />
                            </div>
                            <div className="col-span-5 sm:col-span-3">
                                <span className="block text-[11px] font-bold text-text-muted mb-1">التقدير</span>
                                {inputMode === 'letter' ? (
                                    <ToolSelect
                                        value={c.letter}
                                        onChange={(e) => updateCourse(c.id, 'letter', e.target.value)}
                                        title="التقدير"
                                    >
                                        {Object.entries(gradeMap).map(([ltr, pts]) => (
                                            <option key={ltr} value={ltr}>
                                                {ltr} ({pts.toFixed(2)})
                                            </option>
                                        ))}
                                    </ToolSelect>
                                ) : (
                                    <ToolInput
                                        type="number"
                                        min={0}
                                        max={scale}
                                        step="0.01"
                                        value={c.numeric}
                                        onChange={(e) => updateCourse(c.id, 'numeric', e.target.value)}
                                        dir="ltr"
                                    />
                                )}
                            </div>
                            <div className="col-span-2 sm:col-span-1 flex justify-end">
                                <button
                                    type="button"
                                    onClick={() => removeCourse(c.id)}
                                    disabled={courses.length <= 1}
                                    title="حذف المقرر"
                                    className="p-2.5 rounded-xl text-red-600 hover:bg-red-500/10 disabled:opacity-30 cursor-pointer"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                <ToolButton type="button" variant="secondary" onClick={addCourse} className="w-full">
                    <Plus className="w-4 h-4" />
                    <span>إضافة مقرر دراسي</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

interface WeightedExam {
    id: string;
    name: string;
    score: string;
    maxScore: string;
    weight: string;
}

function GradeCalculator() {
    const [tab, setTab] = useState<'single' | 'weighted'>('single');
    const [score, setScore] = useState('88');
    const [total, setTotal] = useState('100');

    const [exams, setExams] = useState<WeightedExam[]>([
        { id: '1', name: 'أعمال السنة والواجبات', score: '18', maxScore: '20', weight: '20' },
        { id: '2', name: 'الاختبار النصفي', score: '26', maxScore: '30', weight: '30' },
        { id: '3', name: 'الاختبار النهائي', score: '44', maxScore: '50', weight: '50' },
    ]);

    const singleResult = useMemo(() => {
        const s = parseFloat(score);
        const t = parseFloat(total);
        if (!Number.isFinite(t) || t <= 0) {
            return { valid: false, error: 'الدرجة العظمى يجب أن تكون أكبر من صفر', pct: 0, letter: '', labelAr: '' };
        }
        if (!Number.isFinite(s) || s < 0) {
            return { valid: false, error: 'الدرجة المحصّلة يجب أن تكون رقماً غير سالب', pct: 0, letter: '', labelAr: '' };
        }
        const pct = Math.min(100, (s / t) * 100);
        const grade = getLetterFromPct(pct);
        return { valid: true, error: '', pct, ...grade };
    }, [score, total]);

    const weightedResult = useMemo(() => {
        let weightSum = 0;
        let weightedScore = 0;
        for (const ex of exams) {
            const s = parseFloat(ex.score);
            const m = parseFloat(ex.maxScore);
            const w = parseFloat(ex.weight);
            if (!Number.isFinite(s) || !Number.isFinite(m) || !Number.isFinite(w) || m <= 0 || w <= 0 || s < 0) {
                continue;
            }
            weightSum += w;
            weightedScore += (Math.min(s, m) / m) * w;
        }
        if (weightSum <= 0) {
            return { valid: false, error: 'يرجى إدخال تقييم واحد صالح على الأقل', pct: 0, weightSum: 0, letter: '', labelAr: '' };
        }
        const pct = (weightedScore / weightSum) * 100;
        const grade = getLetterFromPct(pct);
        return { valid: true, error: '', pct, weightSum, ...grade };
    }, [exams]);

    const activeRes = tab === 'single' ? singleResult : weightedResult;

    return (
        <ToolShell
            results={
                activeRes.valid ? (
                    <div className="space-y-4">
                        <div className="p-5 rounded-2xl bg-surface-base border border-brand-primary/30 text-center space-y-2">
                            <div className="text-xs font-bold text-text-muted">التقدير والدرجة النهائية</div>
                            <div className="text-4xl font-black font-mono text-brand-primary">
                                {activeRes.pct.toFixed(1)}%
                            </div>
                            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-primary/10 text-brand-primary border border-brand-primary/25 text-sm font-black">
                                <span>{activeRes.letter}</span>
                                <span>•</span>
                                <span>{activeRes.labelAr}</span>
                            </div>
                        </div>

                        {tab === 'weighted' && weightedResult.weightSum !== 100 && (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-600 text-xs font-bold">
                                ملاحظة: مجموع الأوزان الحالي هو {weightedResult.weightSum}% (المثالي 100%) — تم تطبيع النسبة تلقائياً.
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-xs font-bold">
                        {activeRes.error}
                    </div>
                )
            }
        >
            <div className="space-y-5">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setTab('single')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            tab === 'single' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        حساب سريع (درجة مفردة)
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('weighted')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            tab === 'weighted' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        تقييم موزون (متعدد الاختبارات)
                    </button>
                </div>

                {tab === 'single' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="الدرجة التي حصلت عليها">
                            <ToolInput
                                type="number"
                                min={0}
                                step="any"
                                value={score}
                                onChange={(e) => setScore(e.target.value)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                        <ToolInputRow label="الدرجة العظمى (الكاملة)">
                            <ToolInput
                                type="number"
                                min={1}
                                step="any"
                                value={total}
                                onChange={(e) => setTotal(e.target.value)}
                                dir="ltr"
                            />
                        </ToolInputRow>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {exams.map((ex) => (
                            <div
                                key={ex.id}
                                className="p-3 rounded-xl bg-surface-base border border-border-subtle grid grid-cols-12 gap-2 items-end"
                            >
                                <div className="col-span-12 sm:col-span-4">
                                    <span className="block text-[11px] font-bold text-text-muted mb-1">التقييم</span>
                                    <ToolInput
                                        value={ex.name}
                                        onChange={(e) =>
                                            setExams((prev) =>
                                                prev.map((item) =>
                                                    item.id === ex.id ? { ...item, name: e.target.value } : item
                                                )
                                            )
                                        }
                                    />
                                </div>
                                <div className="col-span-4 sm:col-span-2">
                                    <span className="block text-[11px] font-bold text-text-muted mb-1">درجتك</span>
                                    <ToolInput
                                        type="number"
                                        min={0}
                                        value={ex.score}
                                        onChange={(e) =>
                                            setExams((prev) =>
                                                prev.map((item) =>
                                                    item.id === ex.id ? { ...item, score: e.target.value } : item
                                                )
                                            )
                                        }
                                        dir="ltr"
                                    />
                                </div>
                                <div className="col-span-4 sm:col-span-3">
                                    <span className="block text-[11px] font-bold text-text-muted mb-1">من</span>
                                    <ToolInput
                                        type="number"
                                        min={1}
                                        value={ex.maxScore}
                                        onChange={(e) =>
                                            setExams((prev) =>
                                                prev.map((item) =>
                                                    item.id === ex.id ? { ...item, maxScore: e.target.value } : item
                                                )
                                            )
                                        }
                                        dir="ltr"
                                    />
                                </div>
                                <div className="col-span-3 sm:col-span-2">
                                    <span className="block text-[11px] font-bold text-text-muted mb-1">الوزن %</span>
                                    <ToolInput
                                        type="number"
                                        min={1}
                                        value={ex.weight}
                                        onChange={(e) =>
                                            setExams((prev) =>
                                                prev.map((item) =>
                                                    item.id === ex.id ? { ...item, weight: e.target.value } : item
                                                )
                                            )
                                        }
                                        dir="ltr"
                                    />
                                </div>
                                <div className="col-span-1 flex justify-end">
                                    <button
                                        type="button"
                                        disabled={exams.length <= 1}
                                        onClick={() => setExams((prev) => prev.filter((item) => item.id !== ex.id))}
                                        title="حذف"
                                        className="p-2 rounded-lg text-red-600 hover:bg-red-500/10 disabled:opacity-30 cursor-pointer"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                        <ToolButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() =>
                                setExams((prev) => [
                                    ...prev,
                                    { id: String(Date.now()), name: 'اختبار إضافي', score: '10', maxScore: '10', weight: '10' },
                                ])
                            }
                            className="w-full"
                        >
                            <Plus className="w-4 h-4" />
                            <span>إضافة تقييم</span>
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

export default function EducationTools({ toolId }: ToolProps) {
    switch (toolId) {
        case 'edu-gpa':
            return <GPACalculator />;
        case 'edu-grade':
            return <GradeCalculator />;
        default:
            return null;
    }
}
