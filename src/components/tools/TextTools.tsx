"use client";
import React, { useEffect, useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from './ToolUi';
import {
    analyzeArabicTextStats,
    ARABIC_CLEAN_PRESETS,
    buildUtmUrl,
    cleanArabicText,
    convertTextCase,
    extractCleanLinks,
    FANCY_TEXT_STYLES,
    fixArabicForAdobe,
    fixArabicPunctuationSafe,
    generateArabicLorem,
    generateSmartHashtags,
    SAUDI_UTM_PRESETS,
    splitIntoThread,
    stripArabicDiacritics,
    type ArabicCleanOptions,
    type ArabicCleanPresetId,
    type ExtendedCaseMode,
    type ThreadNumberingMode,
} from '@/lib/tools/arabic-text';
import { generateQrDataUrl } from '@/lib/tools/qr';
import { ArrowDownUp, Copy, Download, ExternalLink, Trash2 } from 'lucide-react';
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
// 1. Arabic Adobe Reshaper & BiDi Reverser (adobe-fix)
// ============================================================================

function AdobeFixer() {
    const [input, setInput] = useState('مرحباً بك في Adobe Photoshop 2026 — بوابة Ri88');
    const [reverseForLegacy, setReverseForLegacy] = useState(true);
    const [keepDiacritics, setKeepDiacritics] = useState(false);

    const output = useMemo(
        () => fixArabicForAdobe(input, { reverseForLegacy, keepDiacritics }),
        [input, keepDiacritics, reverseForLegacy]
    );

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToolCheckbox
                    label="عكس بصري لبرامج أدوبي القديمة (مع حماية الإنجليزية والأرقام)"
                    checked={reverseForLegacy}
                    onChange={setReverseForLegacy}
                />
                <ToolCheckbox
                    label="الإبقاء على الحركات والتشكيل"
                    checked={keepDiacritics}
                    onChange={setKeepDiacritics}
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">النص العربي الأصلي</label>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="اكتب النص العربي هنا (مثال: سلام عليكم 2026)..."
                        className="min-h-[160px]"
                    />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">
                            النص الجاهز للصق في Photoshop / Premiere (Presentation Forms-B)
                        </label>
                        <ToolButton size="sm" variant="primary" onClick={() => safeCopy(output, 'النص المعدّل')} disabled={!output}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ
                        </ToolButton>
                    </div>
                    <div
                        className="min-h-[160px] p-4 rounded-xl bg-surface-base border border-border-subtle text-text-primary whitespace-pre-wrap break-words font-semibold select-all"
                        dir="ltr"
                    >
                        {output || '—'}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 2. Comprehensive Arabic Text Cleaner (cleaner)
// ============================================================================

function TextCleaner() {
    const [input, setInput] = useState(
        'بِسْمِ اللَّـهِ الرَّحْمَـٰنِ الرَّحِيمِ\n\nأَهْلاً   بِكُمْ  في  بَوّابَةِ Ri88  —  السعر: 1,500 ريال في ٢٠٢٦!\nأَهْلاً   بِكُمْ  في  بَوّابَةِ Ri88  —  السعر: 1,500 ريال في ٢٠٢٦!'
    );
    const [options, setOptions] = useState<ArabicCleanOptions>(ARABIC_CLEAN_PRESETS.full.options);

    const result = useMemo(() => cleanArabicText(input, options), [input, options]);

    const applyPreset = (id: ArabicCleanPresetId) => {
        setOptions({ ...ARABIC_CLEAN_PRESETS[id].options });
    };

    const toggleOpt = (key: keyof Omit<ArabicCleanOptions, 'numerals'>, val: boolean) => {
        setOptions((prev) => ({ ...prev, [key]: val }));
    };

    return (
        <div className="space-y-5">
            {/* One-Click Presets */}
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-text-muted">قوالب سريعة:</span>
                {(Object.keys(ARABIC_CLEAN_PRESETS) as ArabicCleanPresetId[]).map((id) => (
                    <button
                        key={id}
                        type="button"
                        onClick={() => applyPreset(id)}
                        className="px-3.5 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary hover:text-brand-primary cursor-pointer"
                    >
                        {ARABIC_CLEAN_PRESETS[id].label}
                    </button>
                ))}
            </div>

            {/* Granular Toggles */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    <ToolCheckbox label="إزالة التشكيل والحركات (الموسّع)" checked={Boolean(options.removeDiacritics)} onChange={(v) => toggleOpt('removeDiacritics', v)} />
                    <ToolCheckbox label="إزالة التطويل / الكشيدة (ـ)" checked={Boolean(options.removeTatweel)} onChange={(v) => toggleOpt('removeTatweel', v)} />
                    <ToolCheckbox label="توحيد الألف (أ إ آ ٱ ← ا)" checked={Boolean(options.normalizeAlef)} onChange={(v) => toggleOpt('normalizeAlef', v)} />
                    <ToolCheckbox label="توحيد الألف المقصورة (ى ← ي)" checked={Boolean(options.normalizeYa)} onChange={(v) => toggleOpt('normalizeYa', v)} />
                    <ToolCheckbox label="تحويل التاء المربوطة (ة ← ه)" checked={Boolean(options.normalizeTehMarbuta)} onChange={(v) => toggleOpt('normalizeTehMarbuta', v)} />
                    <ToolCheckbox label="حذف الرموز المخفية (Zero-Width)" checked={Boolean(options.removeZeroWidth)} onChange={(v) => toggleOpt('removeZeroWidth', v)} />
                    <ToolCheckbox label="إزالة المسافات الزائدة" checked={Boolean(options.collapseSpaces)} onChange={(v) => toggleOpt('collapseSpaces', v)} />
                    <ToolCheckbox label="حذف الأسطر الفارغة" checked={Boolean(options.removeBlankLines)} onChange={(v) => toggleOpt('removeBlankLines', v)} />
                    <ToolCheckbox label="حذف الأسطر المكررة" checked={Boolean(options.removeDuplicateLines)} onChange={(v) => toggleOpt('removeDuplicateLines', v)} />
                    <ToolCheckbox label="تنسيق علامات الترقيم العربية" checked={Boolean(options.fixPunctuation)} onChange={(v) => toggleOpt('fixPunctuation', v)} />
                    <ToolCheckbox label="إزالة وسوم HTML" checked={Boolean(options.stripHtml)} onChange={(v) => toggleOpt('stripHtml', v)} />
                    <ToolCheckbox label="إزالة الإيموجي (Emoji)" checked={Boolean(options.removeEmoji)} onChange={(v) => toggleOpt('removeEmoji', v)} />
                </div>

                {/* Numerals Segmented Control */}
                <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-border-subtle">
                    <span className="text-xs font-bold text-text-muted">تحويل الأرقام:</span>
                    <div className="flex flex-wrap gap-2">
                        {(
                            [
                                { id: 'keep', label: 'إبقاء كما هي' },
                                { id: 'western', label: 'إنجليزية (0-9)' },
                                { id: 'arabic', label: 'عربية مشرقية (٠-٩)' },
                            ] as const
                        ).map((opt) => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setOptions((prev) => ({ ...prev, numerals: opt.id }))}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                    (options.numerals ?? 'keep') === opt.id
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Stats Bar */}
            <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-text-primary">
                    الحروف: {result.stats.originalChars} ← {result.stats.cleanedChars}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600">
                    حركات محذوفة: {result.stats.diacriticsRemoved}
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-text-muted">
                    أسطر: {result.stats.originalLines} ← {result.stats.cleanedLines}
                </span>
                {result.stats.duplicateLinesRemoved > 0 && (
                    <span className="px-3 py-1.5 rounded-xl bg-brand-primary/15 text-brand-primary">
                        مكررات محذوفة: {result.stats.duplicateLinesRemoved}
                    </span>
                )}
            </div>

            {/* Input & Live Output */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">النص الأصلي</label>
                        <button
                            type="button"
                            onClick={() => setInput('')}
                            className="text-xs font-bold text-text-muted hover:text-red-500 flex items-center gap-1 cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            مسح
                        </button>
                    </div>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="الصق النص العربي هنا لتنظيفه فوراً..."
                        className="min-h-[200px]"
                    />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-text-muted">النص النظيف (مباشر)</label>
                        <div className="flex gap-1.5">
                            <ToolButton
                                size="sm"
                                variant="secondary"
                                onClick={() => setInput(result.output)}
                                disabled={!result.output}
                            >
                                <ArrowDownUp className="w-3.5 h-3.5" />
                                استبدال المدخل
                            </ToolButton>
                            <ToolButton
                                size="sm"
                                variant="primary"
                                onClick={() => safeCopy(result.output, 'النص النظيف')}
                                disabled={!result.output}
                            >
                                <Copy className="w-3.5 h-3.5" />
                                نسخ
                            </ToolButton>
                        </div>
                    </div>
                    <div className="min-h-[200px] p-4 rounded-xl bg-surface-base border border-border-subtle text-text-primary whitespace-pre-wrap break-words leading-relaxed">
                        {result.output || <span className="text-text-muted">—</span>}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 3. Dedicated Diacritics / Tashkeel Remover (text-dia)
// ============================================================================

function RemoveTashkeel() {
    const [input, setInput] = useState('اَللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ');
    const [removeTatweel, setRemoveTatweel] = useState(true);
    const [normalizeAlef, setNormalizeAlef] = useState(false);

    const processed = useMemo(() => {
        const stripped = stripArabicDiacritics(input, { removeTatweel });
        const output = normalizeAlef ? stripped.output.replace(/[أإآٱ]/g, 'ا') : stripped.output;
        return { ...stripped, output };
    }, [input, normalizeAlef, removeTatweel]);

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ToolCheckbox label="إزالة التطويل (الكشيدة ـ)" checked={removeTatweel} onChange={setRemoveTatweel} />
                <ToolCheckbox label="توحيد الهمزات (أ إ آ ← ا)" checked={normalizeAlef} onChange={setNormalizeAlef} />
            </div>

            <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600">
                    تمت إزالة {processed.diacriticsRemoved} حركة تشكيل
                </span>
                <span className="px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-text-muted">
                    الحروف: {input.length} ← {processed.output.length}
                </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">النص المشكّل</label>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="أدخل النص العربي المشكّل هنا..."
                        className="min-h-[170px]"
                    />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">النص بدون تشكيل</label>
                        <ToolButton
                            size="sm"
                            variant="primary"
                            onClick={() => safeCopy(processed.output, 'النص')}
                            disabled={!processed.output}
                        >
                            <Copy className="w-3.5 h-3.5" />
                            نسخ
                        </ToolButton>
                    </div>
                    <div className="min-h-[170px] p-4 rounded-xl bg-surface-base border border-border-subtle text-text-primary whitespace-pre-wrap break-words leading-relaxed">
                        {processed.output || '—'}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 4. URL-Safe Arabic Punctuation Fixer (text-punc)
// ============================================================================

function ArabicPunctuation() {
    const [input, setInput] = useState(
        'هل جربت موقع "Ri88" اليوم? يمكنك زيارة https://www.ri88.org/tools?q=arabic , والسعر 1,500 ريال فقط!'
    );

    const output = useMemo(() => fixArabicPunctuationSafe(input), [input]);

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">النص قبل التصحيح</label>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="أدخل النص لتصحيح علامات الترقيم العربية دون إتلاف الروابط والأرقام..."
                        className="min-h-[170px]"
                    />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">النص بعد تصحيح الترقيم</label>
                        <ToolButton
                            size="sm"
                            variant="primary"
                            onClick={() => safeCopy(output, 'النص المصحح')}
                            disabled={!output}
                        >
                            <Copy className="w-3.5 h-3.5" />
                            نسخ
                        </ToolButton>
                    </div>
                    <div className="min-h-[170px] p-4 rounded-xl bg-surface-base border border-border-subtle text-text-primary whitespace-pre-wrap break-words leading-relaxed">
                        {output || '—'}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 5. Word / Char / Reading-Time Counter (text-readtime)
// ============================================================================

function ReadTimeEstimator() {
    const [text, setText] = useState(
        'تُعد بوابة Ri88 منصة عربية مجانية بالكامل تقدم أدوات ذكية وسريعة تعمل مباشرة داخل المتصفح. يمكنك تحليل النصوص العربية بدقة عالية ومعرفة عدد الكلمات والحروف ووقت القراءة والتحدث المقدر فوراً!'
    );
    const [readingWpm, setReadingWpm] = useState(180);
    const [speakingWpm, setSpeakingWpm] = useState(130);

    const stats = useMemo(
        () => analyzeArabicTextStats(text, { readingWpm, speakingWpm, topWordsLimit: 8 }),
        [readingWpm, speakingWpm, text]
    );

    const formatArTime = (t: { minutes: number; seconds: number }) => {
        if (t.minutes === 0 && t.seconds === 0) return '0 ثانية';
        if (t.minutes === 0) return `${t.seconds} ثانية`;
        if (t.seconds === 0) return `${t.minutes} دقيقة`;
        return `${t.minutes} د ${t.seconds} ث`;
    };

    return (
        <div className="space-y-5">
            <ToolTextarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="اكتب أو الصق النص العربي أو الإنجليزي هنا لحساب الكلمات ووقت القراءة..."
                className="min-h-[170px]"
            />

            {/* WPM Presets */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-text-muted">سرعة القراءة (كلمة/دقيقة):</span>
                    {[150, 180, 200, 250].map((wpm) => (
                        <button
                            key={wpm}
                            type="button"
                            onClick={() => setReadingWpm(wpm)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                                readingWpm === wpm
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                        >
                            {wpm}
                        </button>
                    ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-text-muted">سرعة التحدث:</span>
                    {[110, 130, 160].map((wpm) => (
                        <button
                            key={wpm}
                            type="button"
                            onClick={() => setSpeakingWpm(wpm)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                                speakingWpm === wpm
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                        >
                            {wpm}
                        </button>
                    ))}
                </div>
            </div>

            {/* Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                    { label: 'وقت القراءة الصامتة', value: formatArTime(stats.readingTime), accent: true },
                    { label: 'وقت الإلقاء والتحدث', value: formatArTime(stats.speakingTime), accent: true },
                    { label: 'عدد الكلمات', value: stats.words },
                    { label: 'الحروف (مع المسافات)', value: stats.charsWithSpaces },
                    { label: 'الحروف (بدون مسافات)', value: stats.charsWithoutSpaces },
                    { label: 'الجمل', value: stats.sentences },
                    { label: 'الفقرات', value: stats.paragraphs },
                    { label: 'الأسطر', value: stats.lines },
                ].map((card) => (
                    <div
                        key={card.label}
                        className="bg-surface-base border border-border-subtle rounded-2xl p-4 text-center space-y-1"
                    >
                        <div className="text-xs font-bold text-text-muted">{card.label}</div>
                        <div
                            className={`text-xl sm:text-2xl font-black ${
                                card.accent ? 'text-brand-primary' : 'text-text-primary'
                            }`}
                        >
                            {card.value}
                        </div>
                    </div>
                ))}
            </div>

            {/* Top Repeated Words (excluding Arabic stopwords) */}
            {stats.topWords.length > 0 && (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-bold text-text-muted">
                        أكثر الكلمات تكراراً (بعد استبعاد حروف الجر والكلمات الشائعة)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {stats.topWords.map((item) => (
                            <div
                                key={item.word}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-surface-raised border border-border-subtle text-xs"
                            >
                                <span className="font-bold text-text-primary">{item.word}</span>
                                <div className="flex items-center gap-2 font-mono" dir="ltr">
                                    <span className="text-text-muted">{item.count}×</span>
                                    <span className="px-2 py-0.5 rounded-md bg-brand-primary/15 text-brand-primary font-bold">
                                        {item.percentage}%
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 6. UTM Link Builder (utm) — Native URL + Saudi Presets + Local QR
// ============================================================================

function UTMBuilder() {
    const [url, setUrl] = useState('https://www.ri88.org/tools?ref=portal#top');
    const [source, setSource] = useState('snapchat');
    const [medium, setMedium] = useState('paid_social');
    const [campaign, setCampaign] = useState('ramadan_2027');
    const [term, setTerm] = useState('');
    const [content, setContent] = useState('');
    const [qrState, setQrState] = useState<{ key: string; url: string }>({ key: '', url: '' });

    const built = useMemo(
        () => buildUtmUrl({ url, source, medium, campaign, term, content }),
        [campaign, content, medium, source, term, url]
    );

    const qrTargetUrl = built.url && !built.error ? built.url : '';
    const qrDataUrl = qrTargetUrl && qrState.key === qrTargetUrl ? qrState.url : '';

    useEffect(() => {
        if (!qrTargetUrl) return;
        let cancelled = false;
        generateQrDataUrl(qrTargetUrl, { width: 240, margin: 2, dark: '#0F172A', light: '#FFFFFF' })
            .then((img) => {
                if (!cancelled) setQrState({ key: qrTargetUrl, url: img });
            })
            .catch(() => {
                if (!cancelled) setQrState({ key: qrTargetUrl, url: '' });
            });
        return () => {
            cancelled = true;
        };
    }, [qrTargetUrl]);

    return (
        <div className="space-y-5">
            {/* Saudi / GCC Presets */}
            <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-text-muted">قوالب حملات جاهزة:</span>
                {SAUDI_UTM_PRESETS.map((p) => (
                    <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                            setSource(p.source);
                            setMedium(p.medium);
                        }}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            source === p.source && medium === p.medium
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/50'
                        }`}
                    >
                        {p.labelAr}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">رابط الصفحة الأساسي (يحفظ المعاملات والمرساة #)</label>
                        <ToolInput value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.ri88.org" dir="ltr" />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-text-muted block">المصدر (utm_source)</label>
                            <ToolInput value={source} onChange={(e) => setSource(e.target.value)} placeholder="snapchat" dir="ltr" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-text-muted block">الوسيط (utm_medium)</label>
                            <ToolInput value={medium} onChange={(e) => setMedium(e.target.value)} placeholder="paid_social" dir="ltr" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-text-muted block">اسم الحملة (utm_campaign)</label>
                            <ToolInput value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="launch_2026" dir="ltr" />
                        </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-text-muted block">الكلمة المفتاحية (utm_term — اختياري)</label>
                            <ToolInput value={term} onChange={(e) => setTerm(e.target.value)} placeholder="saudi_tools" dir="ltr" />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-bold text-text-muted block">نسخة الإعلان (utm_content — اختياري)</label>
                            <ToolInput value={content} onChange={(e) => setContent(e.target.value)} placeholder="banner_a" dir="ltr" />
                        </div>
                    </div>

                    {built.error ? (
                        <p className="text-xs font-bold text-red-500">{built.error}</p>
                    ) : built.url ? (
                        <div className="space-y-3 pt-3 border-t border-border-subtle">
                            <div className="p-3.5 rounded-xl bg-surface-raised border border-border-subtle font-mono text-xs text-brand-primary break-all" dir="ltr">
                                {built.url}
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <ToolButton variant="primary" size="md" onClick={() => safeCopy(built.url, 'رابط UTM')}>
                                    <Copy className="w-4 h-4" />
                                    نسخ الرابط
                                </ToolButton>
                                <ToolButton
                                    variant="secondary"
                                    size="md"
                                    onClick={() => window.open(built.url, '_blank', 'noopener,noreferrer')}
                                >
                                    <ExternalLink className="w-4 h-4" />
                                    اختبار الرابط
                                </ToolButton>
                            </div>
                        </div>
                    ) : null}
                </div>

                {/* Local QR Card */}
                <div className="lg:col-span-4 bg-surface-base border border-border-subtle rounded-2xl p-5 flex flex-col items-center gap-3">
                    <span className="text-xs font-bold text-text-muted">رمز QR لرابط الحملة (محلي 100%)</span>
                    {qrDataUrl ? (
                        <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={qrDataUrl}
                                alt="UTM QR Code"
                                className="w-44 h-44 rounded-xl border border-border-subtle bg-white p-1.5"
                            />
                            <a
                                href={qrDataUrl}
                                download={`utm-${source || 'link'}.png`}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary"
                            >
                                <Download className="w-3.5 h-3.5" />
                                تحميل QR (PNG)
                            </a>
                        </>
                    ) : (
                        <p className="text-xs text-text-muted py-10">أدخل رابطاً صالحاً لعرض رمز QR</p>
                    )}
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 7. Fancy Arabic & Latin Text Decorator (social-fancy)
// ============================================================================

function FancyText() {
    const [text, setText] = useState('بوابة Ri88 العربية');
    const [kashidaLen, setKashidaLen] = useState(2);

    return (
        <div className="space-y-5">
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                <ToolInput
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="اكتب اسمك أو نصك بالعربية أو الإنجليزية للزخرفة..."
                />
                <div className="flex items-center gap-4">
                    <span className="text-xs font-bold text-text-muted shrink-0">طول الكشيدة العربية:</span>
                    <input
                        type="range"
                        min={1}
                        max={3}
                        value={kashidaLen}
                        onChange={(e) => setKashidaLen(Number(e.target.value))}
                        className="flex-1 max-w-xs accent-brand-primary cursor-pointer"
                    />
                    <span className="text-xs font-mono font-bold text-brand-primary">{kashidaLen}</span>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {FANCY_TEXT_STYLES.map((style) => {
                    const out = text.trim() ? style.apply(text, kashidaLen) : '';
                    return (
                        <div
                            key={style.id}
                            className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex items-center justify-between gap-3"
                        >
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="text-[11px] font-bold text-text-muted">{style.name}</div>
                                <div className="text-base font-bold text-text-primary break-words" dir="auto">
                                    {out || '—'}
                                </div>
                            </div>
                            <ToolButton size="sm" variant="secondary" onClick={() => safeCopy(out, style.name)} disabled={!out}>
                                <Copy className="w-3.5 h-3.5" />
                                نسخ
                            </ToolButton>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

// ============================================================================
// 8. Non-Destructive Case Converter (case)
// ============================================================================

const CASE_MODES: ReadonlyArray<{ id: ExtendedCaseMode; label: string }> = [
    { id: 'upper', label: 'UPPERCASE' },
    { id: 'lower', label: 'lowercase' },
    { id: 'title', label: 'Title Case' },
    { id: 'sentence', label: 'Sentence case' },
    { id: 'camel', label: 'camelCase' },
    { id: 'snake', label: 'snake_case' },
    { id: 'kebab', label: 'kebab-case' },
];

function CaseConverter() {
    const [input, setInput] = useState('Ri88 Arabic Tools Portal 2026');
    const [mode, setMode] = useState<ExtendedCaseMode>('title');

    const output = useMemo(() => convertTextCase(input, mode), [input, mode]);

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap gap-2" dir="ltr">
                {CASE_MODES.map((m) => (
                    <button
                        key={m.id}
                        type="button"
                        onClick={() => setMode(m.id)}
                        className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold border cursor-pointer ${
                            mode === m.id
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/50'
                        }`}
                    >
                        {m.label}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-muted block">النص الأصلي</label>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        className="min-h-[150px]"
                        dir="auto"
                    />
                </div>
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">النتيجة ({mode})</label>
                        <ToolButton size="sm" variant="primary" onClick={() => safeCopy(output, 'النص المحوّل')} disabled={!output}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ
                        </ToolButton>
                    </div>
                    <div
                        className="min-h-[150px] p-4 rounded-xl bg-surface-base border border-border-subtle text-text-primary font-mono text-sm whitespace-pre-wrap break-words"
                        dir="auto"
                    >
                        {output || '—'}
                    </div>
                </div>
            </div>
        </div>
    );
}

// ============================================================================
// 9. Smart Hashtag Generator (hashtag)
// ============================================================================

function HashtagGen() {
    const [input, setInput] = useState('تطوير المواقع والتصميم الرقمي والأدوات العربية المجانية في السعودية');
    const [stripDia, setStripDia] = useState(true);

    const tags = useMemo(
        () => generateSmartHashtags(input, { stripDiacritics: stripDia }),
        [input, stripDia]
    );

    return (
        <div className="space-y-5">
            <ToolTextarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="اكتب موضوع منشورك أو مقالك لاستخراج هاشتاقات ذكية بدون كلمات شائعة..."
                className="min-h-[120px]"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
                <ToolCheckbox label="إزالة التشكيل من الهاشتاقات" checked={stripDia} onChange={setStripDia} />
                <ToolButton
                    variant="primary"
                    size="sm"
                    onClick={() => safeCopy(tags.join(' '), 'جميع الهاشتاقات')}
                    disabled={tags.length === 0}
                >
                    <Copy className="w-3.5 h-3.5" />
                    نسخ الكل ({tags.length})
                </ToolButton>
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap gap-2 min-h-[90px]">
                {tags.length === 0 ? (
                    <span className="text-xs text-text-muted">ستظهر الهاشتاقات المستخرجة هنا...</span>
                ) : (
                    tags.map((tag) => (
                        <button
                            key={tag}
                            type="button"
                            onClick={() => safeCopy(tag, tag)}
                            className="px-3 py-1.5 rounded-xl bg-brand-primary/10 text-brand-primary border border-brand-primary/25 text-xs font-bold hover:bg-brand-primary hover:text-white transition-colors cursor-pointer"
                        >
                            {tag}
                        </button>
                    ))
                )}
            </div>
        </div>
    );
}

// ============================================================================
// 10. Link Extractor (text-link)
// ============================================================================

function LinkExtractor() {
    const [input, setInput] = useState(
        'تفقد البوابة https://www.ri88.org/tools، وكذلك https://admin.ri88.org و https://www.ri88.org/tools.'
    );
    const [deduplicate, setDeduplicate] = useState(true);
    const [domainFilter, setDomainFilter] = useState('');

    const links = useMemo(
        () => extractCleanLinks(input, { deduplicate, domainFilter }),
        [deduplicate, domainFilter, input]
    );

    const exportFile = (ext: 'txt' | 'csv') => {
        if (links.length === 0) return;
        const content = ext === 'csv' ? `url\n${links.map((l) => `"${l.replace(/"/g, '""')}"`).join('\n')}` : links.join('\n');
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `extracted-links.${ext}`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    return (
        <div className="space-y-5">
            <ToolTextarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="الصق النص الذي يحتوي على روابط لاستخراجها وتنظيفها تلقائياً..."
                className="min-h-[140px]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <ToolCheckbox label="حذف الروابط المكررة تلقائياً" checked={deduplicate} onChange={setDeduplicate} />
                <ToolInput
                    value={domainFilter}
                    onChange={(e) => setDomainFilter(e.target.value)}
                    placeholder="تصفية حسب النطاق (مثال: ri88.org)"
                    dir="ltr"
                />
            </div>

            <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-surface-raised border-b border-border-subtle">
                    <span className="text-xs font-bold text-text-primary">الروابط المستخرجة ({links.length})</span>
                    <div className="flex gap-2">
                        <ToolButton size="sm" variant="primary" onClick={() => safeCopy(links.join('\n'), 'الروابط')} disabled={links.length === 0}>
                            <Copy className="w-3.5 h-3.5" />
                            نسخ الكل
                        </ToolButton>
                        <ToolButton size="sm" variant="secondary" onClick={() => exportFile('txt')} disabled={links.length === 0}>
                            TXT
                        </ToolButton>
                        <ToolButton size="sm" variant="outline" onClick={() => exportFile('csv')} disabled={links.length === 0}>
                            CSV
                        </ToolButton>
                    </div>
                </div>

                {links.length === 0 ? (
                    <div className="p-6 text-center text-xs text-text-muted">لم يتم العثور على روابط مطابقة</div>
                ) : (
                    <div className="divide-y divide-border-subtle">
                        {links.map((link, idx) => (
                            <div key={`${link}-${idx}`} className="px-4 py-2.5 flex items-center justify-between gap-2">
                                <span className="font-mono text-xs text-brand-primary break-all" dir="ltr">
                                    {link}
                                </span>
                                <ToolButton size="sm" variant="ghost" onClick={() => safeCopy(link, 'الرابط')}>
                                    <Copy className="w-3.5 h-3.5" />
                                </ToolButton>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

// ============================================================================
// 11. Arabic Lorem Ipsum Generator (text-lorem)
// ============================================================================

function LoremIpsum() {
    const [count, setCount] = useState(3);
    const [unit, setUnit] = useState<'paragraphs' | 'sentences' | 'words'>('paragraphs');

    const output = useMemo(() => generateArabicLorem(count, unit), [count, unit]);

    return (
        <div className="space-y-5">
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                    <div className="w-36">
                        <ToolSelect
                            value={unit}
                            onChange={(e) => setUnit(e.target.value as 'paragraphs' | 'sentences' | 'words')}
                            aria-label="نوع النص الافتراضي"
                        >
                            <option value="paragraphs">فقرات</option>
                            <option value="sentences">جمل</option>
                            <option value="words">كلمات</option>
                        </ToolSelect>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-text-muted">العدد:</span>
                        <div className="w-24">
                            <ToolInput
                                type="number"
                                min={1}
                                max={unit === 'words' ? 200 : 20}
                                value={count}
                                onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
                                dir="ltr"
                            />
                        </div>
                    </div>
                </div>
                <ToolButton variant="primary" size="md" onClick={() => safeCopy(output, 'النص الافتراضي')}>
                    <Copy className="w-4 h-4" />
                    نسخ النص
                </ToolButton>
            </div>

            <div className="p-5 rounded-2xl bg-surface-base border border-border-subtle text-text-primary leading-8 whitespace-pre-wrap">
                {output}
            </div>
        </div>
    );
}

// ============================================================================
// 12. Paragraph-Aware Thread Maker (text-thread)
// ============================================================================

function ThreadMaker() {
    const [input, setInput] = useState(
        'أطلقنا تحديثاً شاملاً لبوابة Ri88 للأدوات العربية المجانية بالكامل.\n\nتعمل جميع الأدوات داخل متصفحك مباشرة دون الحاجة لتسجيل الدخول أو رفع ملفاتك لأي خادم خارجي، مع دعم كامل للغة العربية والوضعين الفاتح والداكن.'
    );
    const [maxChars, setMaxChars] = useState<280 | 500>(280);
    const [numbering, setNumbering] = useState<ThreadNumberingMode>('slash');

    const tweets = useMemo(
        () => splitIntoThread(input, { maxChars, numbering }),
        [input, maxChars, numbering]
    );

    return (
        <div className="space-y-5">
            <ToolTextarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="اكتب مقالك أو سلسلتك هنا (افصل الفقرات بسطر فارغ للحفاظ على تقسيم منظم)..."
                className="min-h-[160px]"
            />

            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setMaxChars(280)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            maxChars === 280
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-raised text-text-primary border-border-subtle'
                        }`}
                    >
                        إكس X (280 حرفاً)
                    </button>
                    <button
                        type="button"
                        onClick={() => setMaxChars(500)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                            maxChars === 500
                                ? 'bg-brand-primary text-white border-brand-primary'
                                : 'bg-surface-raised text-text-primary border-border-subtle'
                        }`}
                    >
                        ثريدز Threads (500 حرف)
                    </button>
                </div>

                <div className="flex items-center gap-2">
                    <div className="w-36">
                        <ToolSelect
                            value={numbering}
                            onChange={(e) => setNumbering(e.target.value as ThreadNumberingMode)}
                            aria-label="تنسيق الترقيم"
                        >
                            <option value="slash">ترقيم 1/5</option>
                            <option value="parens">ترقيم (1/5)</option>
                            <option value="none">بدون ترقيم</option>
                        </ToolSelect>
                    </div>
                    <ToolButton
                        size="sm"
                        variant="primary"
                        onClick={() => safeCopy(tweets.join('\n\n---\n\n'), 'السلسلة كاملة')}
                        disabled={tweets.length === 0}
                    >
                        <Copy className="w-3.5 h-3.5" />
                        نسخ الكل ({tweets.length})
                    </ToolButton>
                </div>
            </div>

            <div className="space-y-3">
                {tweets.map((tweet, idx) => (
                    <div
                        key={idx}
                        className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-2.5"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-brand-primary">
                                تغريدة #{idx + 1}
                            </span>
                            <div className="flex items-center gap-2">
                                <span
                                    className={`text-xs font-mono font-bold ${
                                        tweet.length > maxChars ? 'text-red-500' : 'text-text-muted'
                                    }`}
                                    dir="ltr"
                                >
                                    {tweet.length} / {maxChars}
                                </span>
                                <ToolButton size="sm" variant="secondary" onClick={() => safeCopy(tweet, `التغريدة ${idx + 1}`)}>
                                    <Copy className="w-3.5 h-3.5" />
                                    نسخ
                                </ToolButton>
                            </div>
                        </div>
                        <p className="text-sm text-text-primary whitespace-pre-wrap leading-relaxed">
                            {tweet}
                        </p>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ============================================================================
// Main TextTools Switch Barrel (Exact 12 Surviving Slugs)
// ============================================================================

export default function TextTools({ toolId }: { toolId: string }) {
    switch (toolId) {
        case 'adobe-fix':
            return <AdobeFixer />;
        case 'cleaner':
            return <TextCleaner />;
        case 'case':
            return <CaseConverter />;
        case 'hashtag':
            return <HashtagGen />;
        case 'utm':
            return <UTMBuilder />;
        case 'text-lorem':
            return <LoremIpsum />;
        case 'social-fancy':
            return <FancyText />;
        case 'text-link':
            return <LinkExtractor />;
        case 'text-dia':
            return <RemoveTashkeel />;
        case 'text-punc':
            return <ArabicPunctuation />;
        case 'text-thread':
            return <ThreadMaker />;
        case 'text-readtime':
            return <ReadTimeEstimator />;
        default:
            return null;
    }
}
