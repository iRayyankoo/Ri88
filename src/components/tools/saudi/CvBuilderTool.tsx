"use client";

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolInput, ToolTextarea } from '../ToolUi';
import {
    CV_STORAGE_KEY,
    SAMPLE_CV_AR,
    SAMPLE_CV_EN,
    computeAtsCompleteness,
    formatCvPlainText,
    getCvSectionLabels,
    parseCvDraft,
    type CvCertificationItem,
    type CvData,
    type CvEducationItem,
    type CvExperienceItem,
    type CvLang,
    type CvTemplateId,
} from '@/lib/tools/cvBuilder';
import { sanitizeExportFilename } from '@/lib/tools/calculatorExport';
import { exportCvToPdf } from './cvPdf';
import {
    Award,
    CheckCircle2,
    Copy,
    FileDown,
    Loader2,
    Plus,
    Printer,
    RotateCcw,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

// ------------------------------------------------------------------
// Hydration-safe localStorage draft store (useSyncExternalStore + memory fallback)
// Mirrors M1 FavoritesContext.tsx idiom — ZERO useEffect setState!
// ------------------------------------------------------------------
const cvListeners = new Set<() => void>();
let cachedCvRaw: string | null | undefined = undefined;
let cachedCvSnapshot: CvData = SAMPLE_CV_AR;
let hasCvMemoryFallback = false;
let cvMemoryFallback: CvData = SAMPLE_CV_AR;
let cvFailedStorageRaw: string | null | undefined = undefined;
let cvFailedStorageReadThrew = false;

function notifyCvListeners() {
    cvListeners.forEach((listener) => listener());
}

function clearCvMemoryFallback() {
    hasCvMemoryFallback = false;
    cvMemoryFallback = SAMPLE_CV_AR;
    cvFailedStorageRaw = undefined;
    cvFailedStorageReadThrew = false;
}

function getServerCvSnapshot(): CvData {
    return SAMPLE_CV_AR;
}

function getClientCvSnapshot(): CvData {
    if (typeof window === 'undefined') return SAMPLE_CV_AR;

    if (hasCvMemoryFallback) {
        try {
            const raw = window.localStorage.getItem(CV_STORAGE_KEY);
            if (!cvFailedStorageReadThrew && raw === cvFailedStorageRaw) {
                return cvMemoryFallback;
            }
            clearCvMemoryFallback();
            cachedCvRaw = raw;
            cachedCvSnapshot = parseCvDraft(raw) ?? SAMPLE_CV_AR;
            return cachedCvSnapshot;
        } catch {
            return cvMemoryFallback;
        }
    }

    try {
        const raw = window.localStorage.getItem(CV_STORAGE_KEY);
        if (raw !== cachedCvRaw) {
            cachedCvRaw = raw;
            cachedCvSnapshot = parseCvDraft(raw) ?? SAMPLE_CV_AR;
        }
        return cachedCvSnapshot;
    } catch {
        return cachedCvSnapshot;
    }
}

function commitCvDraft(next: CvData) {
    const serialized = JSON.stringify(next);
    if (typeof window !== 'undefined') {
        try {
            window.localStorage.setItem(CV_STORAGE_KEY, serialized);
            clearCvMemoryFallback();
            cachedCvRaw = serialized;
            cachedCvSnapshot = next;
        } catch {
            let currentRaw: string | null = null;
            let readThrew = false;
            try {
                currentRaw = window.localStorage.getItem(CV_STORAGE_KEY);
            } catch {
                readThrew = true;
            }
            hasCvMemoryFallback = true;
            cvMemoryFallback = next;
            cvFailedStorageRaw = currentRaw;
            cvFailedStorageReadThrew = readThrew;
            cachedCvSnapshot = next;
        }
    } else {
        cachedCvSnapshot = next;
    }
    notifyCvListeners();
}

function subscribeCvDraft(callback: () => void): () => void {
    cvListeners.add(callback);
    const onStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === CV_STORAGE_KEY) {
            clearCvMemoryFallback();
            cachedCvRaw = undefined;
            callback();
        }
    };
    if (typeof window !== 'undefined') {
        window.addEventListener('storage', onStorage);
    }
    return () => {
        cvListeners.delete(callback);
        if (typeof window !== 'undefined') {
            window.removeEventListener('storage', onStorage);
        }
    };
}

function downloadPdfBytes(bytes: Uint8Array, filename: string) {
    const safeCopy = new Uint8Array(bytes.byteLength);
    safeCopy.set(bytes);
    const blob = new Blob([safeCopy], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    try {
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
    } finally {
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

export function CvBuilderTool() {
    const cv = useSyncExternalStore(subscribeCvDraft, getClientCvSnapshot, getServerCvSnapshot);
    const [skillDraft, setSkillDraft] = useState('');
    const [langDraft, setLangDraft] = useState('');
    const [exporting, setExporting] = useState(false);

    const updateCv = (updater: (prev: CvData) => CvData) => {
        commitCvDraft(updater(cv));
    };

    const ats = useMemo(() => computeAtsCompleteness(cv), [cv]);
    const labels = useMemo(() => getCvSectionLabels(cv.lang), [cv.lang]);
    const isRtl = cv.lang === 'ar';

    const handleLangSwitch = (nextLang: CvLang) => {
        updateCv((prev) => ({ ...prev, lang: nextLang }));
    };

    const handleLoadSample = (targetLang: CvLang) => {
        const sample = targetLang === 'en' ? SAMPLE_CV_EN : SAMPLE_CV_AR;
        commitCvDraft({ ...sample, template: cv.template });
        toast.success(targetLang === 'en' ? 'تم تحميل النموذج الإنجليزي' : 'تم تحميل النموذج العربي');
    };

    const handleReset = () => {
        commitCvDraft(cv.lang === 'en' ? SAMPLE_CV_EN : SAMPLE_CV_AR);
        toast.success('تمت إعادة تعيين السيرة الذاتية إلى النموذج الافتراضي');
    };

    const addExperience = () => {
        const item: CvExperienceItem = {
            id: `exp-${Date.now()}`,
            role: '',
            company: '',
            location: '',
            startDate: '',
            endDate: isRtl ? 'الحالي' : 'Present',
            highlights: [''],
        };
        updateCv((prev) => ({ ...prev, experience: [...prev.experience, item] }));
    };

    const updateExperience = (id: string, patch: Partial<CvExperienceItem>) => {
        updateCv((prev) => ({
            ...prev,
            experience: prev.experience.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        }));
    };

    const removeExperience = (id: string) => {
        updateCv((prev) => ({
            ...prev,
            experience: prev.experience.filter((e) => e.id !== id),
        }));
    };

    const addEducation = () => {
        const item: CvEducationItem = {
            id: `edu-${Date.now()}`,
            degree: '',
            institution: '',
            graduationYear: '',
            gpa: '',
        };
        updateCv((prev) => ({ ...prev, education: [...prev.education, item] }));
    };

    const updateEducation = (id: string, patch: Partial<CvEducationItem>) => {
        updateCv((prev) => ({
            ...prev,
            education: prev.education.map((e) => (e.id === id ? { ...e, ...patch } : e)),
        }));
    };

    const removeEducation = (id: string) => {
        updateCv((prev) => ({
            ...prev,
            education: prev.education.filter((e) => e.id !== id),
        }));
    };

    const addCertification = () => {
        const item: CvCertificationItem = {
            id: `cert-${Date.now()}`,
            name: '',
            issuer: '',
            year: '',
        };
        updateCv((prev) => ({ ...prev, certifications: [...prev.certifications, item] }));
    };

    const updateCertification = (id: string, patch: Partial<CvCertificationItem>) => {
        updateCv((prev) => ({
            ...prev,
            certifications: prev.certifications.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        }));
    };

    const removeCertification = (id: string) => {
        updateCv((prev) => ({
            ...prev,
            certifications: prev.certifications.filter((c) => c.id !== id),
        }));
    };

    const addSkillsFromInput = () => {
        const parts = skillDraft
            .split(/[,،\n]+/)
            .map((s) => s.trim())
            .filter(Boolean);
        if (parts.length === 0) return;
        updateCv((prev) => {
            const set = new Set(prev.skills);
            parts.forEach((p) => set.add(p));
            return { ...prev, skills: Array.from(set).slice(0, 40) };
        });
        setSkillDraft('');
    };

    const addLanguageFromInput = () => {
        const val = langDraft.trim();
        if (!val) return;
        updateCv((prev) => ({
            ...prev,
            languages: Array.from(new Set([...prev.languages, val])).slice(0, 12),
        }));
        setLangDraft('');
    };

    const handleExportPdf = async () => {
        if (exporting) return;
        setExporting(true);
        try {
            const bytes = await exportCvToPdf(cv);
            const filename = sanitizeExportFilename(`${cv.fullName || 'resume'}-cv`, 'pdf');
            downloadPdfBytes(bytes, filename);
            toast.success('تم تصدير السيرة الذاتية PDF بدون علامة مائية بنجاح');
        } catch {
            toast.error('تعذر إنشاء ملف PDF للسيرة الذاتية');
        } finally {
            setExporting(false);
        }
    };

    const handleCopyPlainText = async () => {
        try {
            await navigator.clipboard.writeText(formatCvPlainText(cv));
            toast.success('تم نسخ نص السيرة الذاتية المتوافق مع ATS');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const templateOptions: Array<{ id: CvTemplateId; labelAr: string; descAr: string }> = [
        { id: 'classic', labelAr: 'كلاسيكي ATS', descAr: 'رسمي أحادي اللون' },
        { id: 'modern', labelAr: 'عصري', descAr: 'لمسة فيروزية أنيقة' },
        { id: 'executive', labelAr: 'تنفيذي', descAr: 'ترويسة داكنة فاخرة' },
    ];

    const previewPanel = (
        <div className="space-y-4">
            <style>{`
                @media print {
                    body * { visibility: hidden !important; }
                    #cv-paper-preview, #cv-paper-preview * { visibility: visible !important; }
                    #cv-paper-preview {
                        position: fixed !important;
                        inset: 0 !important;
                        margin: 0 !important;
                        border: none !important;
                        box-shadow: none !important;
                        border-radius: 0 !important;
                    }
                }
            `}</style>

            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-surface-base border border-border-subtle">
                <div className="flex items-center gap-2 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                    <span className="font-bold text-text-primary">جاهزية ATS: {ats.score}%</span>
                </div>
                <span className="text-[11px] text-text-muted">يُحفظ تلقائياً محلياً داخل متصفحك</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <ToolButton
                    type="button"
                    size="sm"
                    data-testid="cv-export-pdf"
                    onClick={handleExportPdf}
                    disabled={exporting}
                    className="w-full"
                >
                    {exporting ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <FileDown className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>تحميل PDF (بدون علامة مائية)</span>
                </ToolButton>
                <ToolButton type="button" size="sm" variant="secondary" onClick={handleCopyPlainText} className="w-full">
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>نسخ نص ATS</span>
                </ToolButton>
                <ToolButton type="button" size="sm" variant="secondary" onClick={() => window.print()} className="w-full">
                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>طباعة</span>
                </ToolButton>
            </div>

            {/* Live Paper Preview */}
            <div
                id="cv-paper-preview"
                dir={isRtl ? 'rtl' : 'ltr'}
                className="rounded-2xl bg-white text-slate-900 border border-slate-200 shadow-sm overflow-hidden text-xs leading-relaxed"
            >
                {cv.template === 'modern' && <div className="h-2 bg-teal-600 w-full" />}

                {cv.template === 'executive' ? (
                    <div className="bg-slate-900 text-white px-6 py-5 space-y-1">
                        <h2 className="text-xl font-black tracking-tight">{cv.fullName || (isRtl ? 'الاسم الكامل' : 'Full Name')}</h2>
                        {cv.jobTitle && <p className="text-sm font-semibold text-teal-300">{cv.jobTitle}</p>}
                        <p className="text-[11px] text-slate-300 pt-1">
                            {[cv.location, cv.phone, cv.email, cv.linkedin, cv.website].filter(Boolean).join('  •  ')}
                        </p>
                    </div>
                ) : (
                    <div
                        className={`px-6 pt-5 pb-4 border-b-2 ${
                            cv.template === 'modern' ? 'border-teal-600' : 'border-slate-800 text-center'
                        }`}
                    >
                        <h2 className="text-xl font-black text-slate-900">
                            {cv.fullName || (isRtl ? 'الاسم الكامل' : 'Full Name')}
                        </h2>
                        {cv.jobTitle && (
                            <p
                                className={`text-sm font-bold mt-0.5 ${
                                    cv.template === 'modern' ? 'text-teal-700' : 'text-slate-600'
                                }`}
                            >
                                {cv.jobTitle}
                            </p>
                        )}
                        <p className="text-[11px] text-slate-500 mt-2">
                            {[cv.location, cv.phone, cv.email, cv.linkedin, cv.website].filter(Boolean).join('  •  ')}
                        </p>
                    </div>
                )}

                <div className="p-6 space-y-4">
                    {cv.summary.trim() && (
                        <section className="space-y-1.5">
                            <h3
                                className={`text-xs font-black pb-1 ${
                                    cv.template === 'executive'
                                        ? 'bg-slate-100 px-2.5 py-1 rounded text-slate-900'
                                        : cv.template === 'modern'
                                          ? 'text-teal-700 border-b border-teal-200'
                                          : 'text-slate-900 border-b border-slate-300'
                                }`}
                            >
                                {labels.summary}
                            </h3>
                            <p className="text-slate-700 whitespace-pre-line">{cv.summary}</p>
                        </section>
                    )}

                    {cv.experience.some((e) => e.role.trim() || e.company.trim()) && (
                        <section className="space-y-2.5">
                            <h3
                                className={`text-xs font-black pb-1 ${
                                    cv.template === 'executive'
                                        ? 'bg-slate-100 px-2.5 py-1 rounded text-slate-900'
                                        : cv.template === 'modern'
                                          ? 'text-teal-700 border-b border-teal-200'
                                          : 'text-slate-900 border-b border-slate-300'
                                }`}
                            >
                                {labels.experience}
                            </h3>
                            {cv.experience
                                .filter((e) => e.role.trim() || e.company.trim())
                                .map((exp) => (
                                    <div key={exp.id} className="space-y-1">
                                        <div className="flex items-baseline justify-between gap-2">
                                            <div className="font-bold text-slate-900">{exp.role || exp.company}</div>
                                            <div className="text-[11px] font-mono text-slate-500 shrink-0">
                                                {[exp.startDate, exp.endDate].filter(Boolean).join(' – ')}
                                            </div>
                                        </div>
                                        {(exp.company || exp.location) && (
                                            <div className="text-[11px] font-semibold text-teal-700">
                                                {[exp.company, exp.location].filter(Boolean).join(' | ')}
                                            </div>
                                        )}
                                        <ul className="list-disc list-inside space-y-0.5 text-slate-700">
                                            {exp.highlights
                                                .map((h) => h.trim())
                                                .filter(Boolean)
                                                .map((h, i) => (
                                                    <li key={i}>{h}</li>
                                                ))}
                                        </ul>
                                    </div>
                                ))}
                        </section>
                    )}

                    {cv.education.some((e) => e.degree.trim() || e.institution.trim()) && (
                        <section className="space-y-2">
                            <h3
                                className={`text-xs font-black pb-1 ${
                                    cv.template === 'executive'
                                        ? 'bg-slate-100 px-2.5 py-1 rounded text-slate-900'
                                        : cv.template === 'modern'
                                          ? 'text-teal-700 border-b border-teal-200'
                                          : 'text-slate-900 border-b border-slate-300'
                                }`}
                            >
                                {labels.education}
                            </h3>
                            {cv.education
                                .filter((e) => e.degree.trim() || e.institution.trim())
                                .map((edu) => (
                                    <div key={edu.id} className="flex items-baseline justify-between gap-2">
                                        <div>
                                            <div className="font-bold text-slate-900">{edu.degree}</div>
                                            <div className="text-[11px] text-slate-600">
                                                {[edu.institution, edu.gpa ? `${labels.gpaPrefix} ${edu.gpa}` : '']
                                                    .filter(Boolean)
                                                    .join(' • ')}
                                            </div>
                                        </div>
                                        <span className="text-[11px] font-mono text-slate-500">{edu.graduationYear}</span>
                                    </div>
                                ))}
                        </section>
                    )}

                    {cv.skills.some((s) => s.trim()) && (
                        <section className="space-y-2">
                            <h3
                                className={`text-xs font-black pb-1 ${
                                    cv.template === 'executive'
                                        ? 'bg-slate-100 px-2.5 py-1 rounded text-slate-900'
                                        : cv.template === 'modern'
                                          ? 'text-teal-700 border-b border-teal-200'
                                          : 'text-slate-900 border-b border-slate-300'
                                }`}
                            >
                                {labels.skills}
                            </h3>
                            <div className="flex flex-wrap gap-1.5">
                                {cv.skills
                                    .map((s) => s.trim())
                                    .filter(Boolean)
                                    .map((skill) => (
                                        <span
                                            key={skill}
                                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                                cv.template === 'modern'
                                                    ? 'bg-teal-50 text-teal-800 border border-teal-200'
                                                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                                            }`}
                                        >
                                            {skill}
                                        </span>
                                    ))}
                            </div>
                        </section>
                    )}

                    {cv.certifications.some((c) => c.name.trim()) && (
                        <section className="space-y-1.5">
                            <h3
                                className={`text-xs font-black pb-1 ${
                                    cv.template === 'executive'
                                        ? 'bg-slate-100 px-2.5 py-1 rounded text-slate-900'
                                        : cv.template === 'modern'
                                          ? 'text-teal-700 border-b border-teal-200'
                                          : 'text-slate-900 border-b border-slate-300'
                                }`}
                            >
                                {labels.certifications}
                            </h3>
                            <ul className="space-y-1">
                                {cv.certifications
                                    .filter((c) => c.name.trim())
                                    .map((cert) => (
                                        <li key={cert.id} className="flex items-baseline justify-between gap-2 text-slate-700">
                                            <span>
                                                <strong className="text-slate-900">{cert.name}</strong>
                                                {cert.issuer ? ` — ${cert.issuer}` : ''}
                                            </span>
                                            <span className="text-[11px] font-mono text-slate-500">{cert.year}</span>
                                        </li>
                                    ))}
                            </ul>
                        </section>
                    )}

                    {cv.languages.some((l) => l.trim()) && (
                        <section className="space-y-1.5">
                            <h3
                                className={`text-xs font-black pb-1 ${
                                    cv.template === 'executive'
                                        ? 'bg-slate-100 px-2.5 py-1 rounded text-slate-900'
                                        : cv.template === 'modern'
                                          ? 'text-teal-700 border-b border-teal-200'
                                          : 'text-slate-900 border-b border-slate-300'
                                }`}
                            >
                                {labels.languages}
                            </h3>
                            <p className="text-slate-700">{cv.languages.filter(Boolean).join('  •  ')}</p>
                        </section>
                    )}
                </div>
            </div>
        </div>
    );

    return (
        <ToolShell results={previewPanel}>
            <div className="space-y-5">
                {/* Language & Template Controls */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-surface-raised border border-border-subtle">
                            <button
                                type="button"
                                data-testid="cv-lang-ar"
                                onClick={() => handleLangSwitch('ar')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                                    cv.lang === 'ar' ? 'bg-brand-primary text-white' : 'text-text-muted'
                                }`}
                            >
                                العربية (RTL)
                            </button>
                            <button
                                type="button"
                                data-testid="cv-lang-en"
                                onClick={() => handleLangSwitch('en')}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer ${
                                    cv.lang === 'en' ? 'bg-brand-primary text-white' : 'text-text-muted'
                                }`}
                            >
                                English (LTR)
                            </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => handleLoadSample(cv.lang === 'ar' ? 'en' : 'ar')}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-surface-raised border border-border-subtle text-text-muted hover:text-brand-primary cursor-pointer"
                            >
                                {cv.lang === 'ar' ? 'تحميل نموذج إنجليزي' : 'تحميل نموذج عربي'}
                            </button>
                            <button
                                type="button"
                                onClick={handleReset}
                                className="p-1.5 rounded-lg bg-surface-raised border border-border-subtle text-text-muted hover:text-red-500 cursor-pointer"
                                title="إعادة تعيين"
                            >
                                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                        {templateOptions.map((tpl) => (
                            <button
                                key={tpl.id}
                                type="button"
                                data-testid={`cv-template-${tpl.id}`}
                                onClick={() => updateCv((prev) => ({ ...prev, template: tpl.id }))}
                                className={`p-2.5 rounded-xl border text-right cursor-pointer transition-colors ${
                                    cv.template === tpl.id
                                        ? 'bg-brand-primary/12 border-brand-primary text-brand-primary'
                                        : 'bg-surface-raised border-border-subtle text-text-muted'
                                }`}
                            >
                                <div className="text-xs font-bold">{tpl.labelAr}</div>
                                <div className="text-[10px] opacity-80">{tpl.descAr}</div>
                            </button>
                        ))}
                    </div>

                    {/* ATS Completeness Bar */}
                    <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-text-primary">اكتمال السيرة الذاتية (ATS)</span>
                            <span className="font-mono font-bold text-brand-primary">{ats.score}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-surface-raised overflow-hidden">
                            <div
                                className="h-full bg-brand-primary transition-all"
                                style={{ width: `${ats.score}%` }}
                            />
                        </div>
                        {ats.tips.length > 0 && (
                            <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                نصيحة تحسين: {ats.tips[0]}
                            </p>
                        )}
                    </div>
                </div>

                {/* Personal Info */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">1. البيانات الشخصية والتواصل</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="الاسم الكامل">
                            <ToolInput
                                value={cv.fullName}
                                onChange={(e) => updateCv((p) => ({ ...p, fullName: e.target.value }))}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="المسمى الوظيفي">
                            <ToolInput
                                value={cv.jobTitle}
                                onChange={(e) => updateCv((p) => ({ ...p, jobTitle: e.target.value }))}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="البريد الإلكتروني">
                            <ToolInput
                                type="email"
                                dir="ltr"
                                value={cv.email}
                                onChange={(e) => updateCv((p) => ({ ...p, email: e.target.value }))}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="رقم الجوال">
                            <ToolInput
                                dir="ltr"
                                value={cv.phone}
                                onChange={(e) => updateCv((p) => ({ ...p, phone: e.target.value }))}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="المدينة / الدولة">
                            <ToolInput
                                value={cv.location}
                                onChange={(e) => updateCv((p) => ({ ...p, location: e.target.value }))}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="حساب LinkedIn (اختياري)">
                            <ToolInput
                                dir="ltr"
                                value={cv.linkedin}
                                onChange={(e) => updateCv((p) => ({ ...p, linkedin: e.target.value }))}
                            />
                        </ToolInputRow>
                    </div>
                    <ToolInputRow label="الملخص المهني">
                        <ToolTextarea
                            rows={3}
                            value={cv.summary}
                            onChange={(e) => updateCv((p) => ({ ...p, summary: e.target.value }))}
                        />
                    </ToolInputRow>
                </div>

                {/* Experience */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-brand-primary">2. الخبرات العملية</h3>
                        <ToolButton type="button" size="sm" variant="secondary" onClick={addExperience}>
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>إضافة خبرة</span>
                        </ToolButton>
                    </div>
                    {cv.experience.map((exp, idx) => (
                        <div key={exp.id} className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-text-muted">خبرة #{idx + 1}</span>
                                <button
                                    type="button"
                                    onClick={() => removeExperience(exp.id)}
                                    className="text-red-500 hover:text-red-600 p-1 cursor-pointer"
                                    title="حذف الخبرة"
                                >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <ToolInput
                                    placeholder="المسمى الوظيفي"
                                    value={exp.role}
                                    onChange={(e) => updateExperience(exp.id, { role: e.target.value })}
                                />
                                <ToolInput
                                    placeholder="اسم الشركة / الجهة"
                                    value={exp.company}
                                    onChange={(e) => updateExperience(exp.id, { company: e.target.value })}
                                />
                                <ToolInput
                                    placeholder="المدينة"
                                    value={exp.location}
                                    onChange={(e) => updateExperience(exp.id, { location: e.target.value })}
                                />
                                <div className="grid grid-cols-2 gap-2">
                                    <ToolInput
                                        placeholder="من (2023-01)"
                                        value={exp.startDate}
                                        onChange={(e) => updateExperience(exp.id, { startDate: e.target.value })}
                                    />
                                    <ToolInput
                                        placeholder="إلى (الحالي)"
                                        value={exp.endDate}
                                        onChange={(e) => updateExperience(exp.id, { endDate: e.target.value })}
                                    />
                                </div>
                            </div>
                            <ToolInputRow label="أبرز الإنجازات (سطر لكل نقطة)">
                                <ToolTextarea
                                    rows={3}
                                    value={exp.highlights.join('\n')}
                                    onChange={(e) =>
                                        updateExperience(exp.id, {
                                            highlights: e.target.value.split('\n'),
                                        })
                                    }
                                />
                            </ToolInputRow>
                        </div>
                    ))}
                </div>

                {/* Education */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-brand-primary">3. التعليم والمؤهلات</h3>
                        <ToolButton type="button" size="sm" variant="secondary" onClick={addEducation}>
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>إضافة مؤهل</span>
                        </ToolButton>
                    </div>
                    {cv.education.map((edu) => (
                        <div key={edu.id} className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-2">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <ToolInput
                                    placeholder="الدرجة والتخصص"
                                    value={edu.degree}
                                    onChange={(e) => updateEducation(edu.id, { degree: e.target.value })}
                                />
                                <ToolInput
                                    placeholder="الجامعة / المعهد"
                                    value={edu.institution}
                                    onChange={(e) => updateEducation(edu.id, { institution: e.target.value })}
                                />
                                <ToolInput
                                    placeholder="سنة التخرج"
                                    value={edu.graduationYear}
                                    onChange={(e) => updateEducation(edu.id, { graduationYear: e.target.value })}
                                />
                                <div className="flex gap-2">
                                    <ToolInput
                                        placeholder="المعدل (اختياري)"
                                        value={edu.gpa ?? ''}
                                        onChange={(e) => updateEducation(edu.id, { gpa: e.target.value })}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => removeEducation(edu.id)}
                                        className="px-2.5 rounded-lg text-red-500 border border-border-subtle hover:bg-red-500/10 cursor-pointer"
                                        title="حذف"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Skills */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">4. المهارات</h3>
                    <div className="flex gap-2">
                        <ToolInput
                            placeholder="أضف مهارة أو عدة مهارات مفصولة بفاصلة..."
                            value={skillDraft}
                            onChange={(e) => setSkillDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addSkillsFromInput();
                                }
                            }}
                        />
                        <ToolButton type="button" size="sm" onClick={addSkillsFromInput}>
                            إضافة
                        </ToolButton>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {cv.skills.map((skill) => (
                            <span
                                key={skill}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-raised border border-border-subtle text-text-primary"
                            >
                                <span>{skill}</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        updateCv((p) => ({
                                            ...p,
                                            skills: p.skills.filter((s) => s !== skill),
                                        }))
                                    }
                                    className="text-text-muted hover:text-red-500 cursor-pointer"
                                    aria-label={`حذف ${skill}`}
                                >
                                    ×
                                </button>
                            </span>
                        ))}
                    </div>
                </div>

                {/* Courses & Certifications */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-black text-brand-primary flex items-center gap-1.5">
                            <Award className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>5. الدورات والشهادات الاحترافية</span>
                        </h3>
                        <ToolButton type="button" size="sm" variant="secondary" onClick={addCertification}>
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>إضافة شهادة</span>
                        </ToolButton>
                    </div>
                    {cv.certifications.map((cert) => (
                        <div key={cert.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-5">
                                <ToolInput
                                    placeholder="اسم الشهادة أو الدورة"
                                    value={cert.name}
                                    onChange={(e) => updateCertification(cert.id, { name: e.target.value })}
                                />
                            </div>
                            <div className="sm:col-span-4">
                                <ToolInput
                                    placeholder="الجهة المانحة"
                                    value={cert.issuer}
                                    onChange={(e) => updateCertification(cert.id, { issuer: e.target.value })}
                                />
                            </div>
                            <div className="sm:col-span-3 flex gap-1.5">
                                <ToolInput
                                    placeholder="السنة"
                                    value={cert.year}
                                    onChange={(e) => updateCertification(cert.id, { year: e.target.value })}
                                />
                                <button
                                    type="button"
                                    onClick={() => removeCertification(cert.id)}
                                    className="px-2 rounded-lg text-red-500 border border-border-subtle hover:bg-red-500/10 cursor-pointer"
                                    title="حذف"
                                >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>

                {/* Languages */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">6. اللغات</h3>
                    <div className="flex gap-2">
                        <ToolInput
                            placeholder="مثال: العربية (اللغة الأم)"
                            value={langDraft}
                            onChange={(e) => setLangDraft(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addLanguageFromInput();
                                }
                            }}
                        />
                        <ToolButton type="button" size="sm" onClick={addLanguageFromInput}>
                            إضافة
                        </ToolButton>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {cv.languages.map((lang) => (
                            <span
                                key={lang}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-surface-raised border border-border-subtle text-text-primary"
                            >
                                <span>{lang}</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        updateCv((p) => ({
                                            ...p,
                                            languages: p.languages.filter((l) => l !== lang),
                                        }))
                                    }
                                    className="text-text-muted hover:text-red-500 cursor-pointer"
                                >
                                    ×
                                </button>
                            </span>
                        ))}
                    </div>
                </div>
            </div>
        </ToolShell>
    );
}
