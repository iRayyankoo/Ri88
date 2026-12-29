"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
    ArrowLeftRight,
    ArrowUpLeft,
    ChevronLeft,
    FileText,
    Search,
    ShieldCheck,
    Sparkles,
    Trash2,
    X,
} from 'lucide-react';
import { tools, type Tool } from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { searchTools } from '@/components/Portal/search';
import { usePdfPipeline } from '@/context/PdfPipelineContext';
import { formatBytes, PDF_PIPELINE_RECEIVER_SLUGS } from '@/components/tools/pdf/shared';
import { PDF_STUDIO_GROUPS, type PdfStudioGroupId } from './studioGroups';

const PIPELINE_RECEIVER_SET = new Set<string>(PDF_PIPELINE_RECEIVER_SLUGS);

const PIPELINE_QUICK_LAUNCH = [
    { slug: 'pdf-sign', label: 'توقيع وختم' },
    { slug: 'pdf-protect', label: 'حماية AES-256' },
    { slug: 'pdf-compress', label: 'ضغط الحجم' },
    { slug: 'pdf-split', label: 'تقسيم' },
    { slug: 'pdf-redact', label: 'تعتيم نهائي' },
    { slug: 'pdf-ocr', label: 'OCR عربي' },
] as const;

export default function PdfStudioClient() {
    const [searchQuery, setSearchQuery] = useState('');
    const [activeGroup, setActiveGroup] = useState<'all' | PdfStudioGroupId>('all');
    const { stagedFile, clearFile } = usePdfPipeline();

    const pdfToolsById = useMemo(() => {
        const map = new Map<string, Tool>();
        for (const t of tools) {
            if (!t.hidden && t.cat === 'pdf') {
                map.set(t.id, t);
            }
        }
        return map;
    }, []);

    const allPdfTools = useMemo(() => Array.from(pdfToolsById.values()), [pdfToolsById]);

    const matchedSlugSet = useMemo(() => {
        const q = searchQuery.trim();
        if (!q) return null;
        const results = searchTools(q, allPdfTools);
        return new Set(results.map((t) => t.id));
    }, [searchQuery, allPdfTools]);

    const visibleGroups = useMemo(() => {
        return PDF_STUDIO_GROUPS.filter(
            (group) => activeGroup === 'all' || group.id === activeGroup
        )
            .map((group) => {
                const items = group.toolIds
                    .map((id) => pdfToolsById.get(id))
                    .filter((t): t is Tool => Boolean(t))
                    .filter((t) => !matchedSlugSet || matchedSlugSet.has(t.id));
                return { group, items };
            })
            .filter(({ items }) => items.length > 0);
    }, [activeGroup, pdfToolsById, matchedSlugSet]);

    const totalVisibleTools = useMemo(
        () => visibleGroups.reduce((sum, entry) => sum + entry.items.length, 0),
        [visibleGroups]
    );

    return (
        <div className="space-y-8" dir="rtl" data-testid="pdf-studio-hub">
            {/* Breadcrumb */}
            <nav
                aria-label="مسار التنقل"
                className="flex flex-wrap items-center gap-1.5 text-xs font-cairo text-text-muted"
            >
                <Link href="/" className="hover:text-brand-primary transition-colors">
                    الرئيسية
                </Link>
                <ChevronLeft className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                <Link href="/tools" className="hover:text-brand-primary transition-colors">
                    الأدوات
                </Link>
                <ChevronLeft className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                <span className="font-bold text-text-primary" aria-current="page">
                    استوديو PDF الموحّد
                </span>
            </nav>

            {/* Studio Hero */}
            <section className="rounded-3xl bg-surface-raised border border-border-subtle p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2.5 max-w-3xl">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold font-cairo">
                            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>معالجة محلية 100% — ملفك لا يغادر جهازك</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black font-cairo text-text-primary tracking-tight leading-tight">
                            استوديو PDF المتكامل ({allPdfTools.length} أداة احترافية)
                        </h1>
                        <p className="text-sm sm:text-base text-text-muted font-cairo leading-relaxed">
                            كل أدوات PDF في مكان واحد: تنظيم الصفحات، التوقيع والختم العربي، حماية AES-256،
                            التعتيم النهائي، التعرف الضوئي OCR بالعربية والإنجليزية، وتحويل المستندات بسرعة فائقة وخصوصية تامة.
                        </p>
                    </div>

                    <Link
                        href="/tools"
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-base border border-border-subtle text-xs sm:text-sm font-bold font-cairo text-text-secondary hover:text-brand-primary hover:border-brand-primary/45 transition-colors shrink-0 self-start lg:self-center"
                    >
                        <span>دليل كل أدوات Ri88</span>
                        <ArrowUpLeft className="w-4 h-4" aria-hidden="true" />
                    </Link>
                </div>

                {/* Live Search Input */}
                <div className="relative max-w-2xl">
                    <Search
                        className="w-4 h-4 sm:w-5 sm:h-5 text-text-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                    />
                    <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={`ابحث داخل ${allPdfTools.length} أداة PDF... دمج، توقيع، حماية AES-256، تعتيم، OCR عربي، Word`}
                        aria-label="ابحث في أدوات استوديو PDF"
                        data-testid="pdf-studio-search"
                        className="w-full h-12 pr-11 pl-12 rounded-2xl bg-surface-base border border-border-strong text-text-primary placeholder:text-text-muted text-sm font-cairo focus:outline-none focus:border-brand-primary transition-colors"
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="مسح البحث"
                            className="w-8 h-8 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-raised inline-flex items-center justify-center absolute left-2 top-1/2 -translate-y-1/2 transition-colors cursor-pointer"
                        >
                            <X className="w-4 h-4" aria-hidden="true" />
                        </button>
                    )}
                </div>

                {/* Group Filter Tabs */}
                <div
                    role="tablist"
                    aria-label="مجموعات استوديو PDF"
                    className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeGroup === 'all'}
                        data-studio-tab="all"
                        onClick={() => setActiveGroup('all')}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold font-cairo whitespace-nowrap border transition-all shrink-0 cursor-pointer ${
                            activeGroup === 'all'
                                ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                                : 'bg-surface-base text-text-muted border-border-subtle hover:text-text-primary hover:border-brand-primary/45'
                        }`}
                    >
                        <span>الكل</span>
                        <span
                            className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono ${
                                activeGroup === 'all' ? 'bg-white/20 text-white' : 'bg-surface-raised text-text-muted'
                            }`}
                        >
                            {allPdfTools.length}
                        </span>
                    </button>

                    {PDF_STUDIO_GROUPS.map((group) => {
                        const isActive = activeGroup === group.id;
                        return (
                            <button
                                key={group.id}
                                type="button"
                                role="tab"
                                aria-selected={isActive}
                                data-studio-tab={group.id}
                                onClick={() => setActiveGroup(group.id)}
                                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold font-cairo whitespace-nowrap border transition-all shrink-0 cursor-pointer ${
                                    isActive
                                        ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                                        : 'bg-surface-base text-text-muted border-border-subtle hover:text-text-primary hover:border-brand-primary/45'
                                }`}
                            >
                                <ToolIcon name={group.icon} className="w-4 h-4" />
                                <span>{group.titleAr}</span>
                                <span
                                    className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono ${
                                        isActive ? 'bg-white/20 text-white' : 'bg-surface-raised text-text-muted'
                                    }`}
                                >
                                    {group.toolIds.length}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* Stirling-style In-Memory Pipeline Status Banner */}
            <section
                aria-label="شريط ربط الأدوات المباشر"
                data-testid="pdf-studio-pipeline-banner"
                className={`rounded-2xl border p-4 sm:p-5 transition-colors ${
                    stagedFile
                        ? 'bg-brand-primary/10 border-brand-primary/30'
                        : 'bg-surface-raised border-border-subtle'
                }`}
            >
                {stagedFile ? (
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-brand-primary text-white flex items-center justify-center shrink-0">
                                    <FileText className="w-5 h-5" aria-hidden="true" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 text-xs font-black font-cairo text-brand-primary">
                                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>ملف PDF جاهز في الذاكرة للمتابعة</span>
                                    </div>
                                    <p className="text-sm font-bold font-cairo text-text-primary truncate">
                                        {stagedFile.filename}{' '}
                                        <span className="text-xs font-mono text-text-muted font-normal">
                                            ({formatBytes(stagedFile.bytes.byteLength)}
                                            {typeof stagedFile.pageCount === 'number'
                                                ? ` • ${stagedFile.pageCount} صفحة`
                                                : ''}
                                            )
                                        </span>
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={clearFile}
                                data-testid="pdf-studio-pipeline-clear"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-bold font-cairo text-text-muted hover:text-red-600 hover:border-red-500/40 transition-colors cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تفريغ الملف</span>
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold font-cairo text-text-secondary">
                                افتح الملف مباشرة في:
                            </span>
                            {PIPELINE_QUICK_LAUNCH.filter((item) => item.slug !== stagedFile.sourceToolId).map(
                                (item) => (
                                    <Link
                                        key={item.slug}
                                        href={`/tools/${item.slug}`}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-surface-raised border border-border-subtle hover:border-brand-primary hover:text-brand-primary text-xs font-bold font-cairo text-text-primary transition-colors"
                                    >
                                        <span>{item.label}</span>
                                        <ArrowUpLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                    </Link>
                                )
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start sm:items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                                <ArrowLeftRight className="w-5 h-5" aria-hidden="true" />
                            </div>
                            <div className="space-y-0.5">
                                <h2 className="text-sm font-black font-cairo text-text-primary">
                                    ربط الأدوات المتسلسل «متابعة بأداة أخرى»
                                </h2>
                                <p className="text-xs text-text-muted font-cairo leading-relaxed">
                                    بعد الانتهاء من أي أداة PDF (مثل الدمج ← الترقيم ← التوقيع ← الضغط ← الحماية)،
                                    مرّر الملف الناتج مباشرة للأداة التالية في الذاكرة دون إعادة رفعه من جهازك.
                                </p>
                            </div>
                        </div>
                        <span className="inline-flex items-center px-3 py-1 rounded-full bg-surface-base border border-border-subtle text-[11px] font-bold font-cairo text-text-muted shrink-0 self-start sm:self-center">
                            بصفر إعادة رفع
                        </span>
                    </div>
                )}
            </section>

            {/* Grouped Tool Cards */}
            {visibleGroups.length === 0 ? (
                <div className="rounded-2xl bg-surface-raised border border-border-subtle p-10 text-center space-y-3">
                    <p className="text-base font-black font-cairo text-text-primary">
                        لم يتم العثور على أداة PDF مطابقة لـ «{searchQuery.trim()}»
                    </p>
                    <p className="text-xs text-text-muted font-cairo">
                        جرّب البحث بكلمات مثل: دمج، توقيع، حماية، تعتيم، OCR، Word، أو ضغط.
                    </p>
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery('');
                            setActiveGroup('all');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold font-cairo hover:opacity-95 transition-opacity cursor-pointer"
                    >
                        <span>عرض كل الأدوات ({allPdfTools.length})</span>
                    </button>
                </div>
            ) : (
                <div className="space-y-8">
                    {searchQuery.trim() && (
                        <p className="text-xs font-bold font-cairo text-text-muted">
                            عرض{' '}
                            <span className="font-mono text-brand-primary">{totalVisibleTools}</span>{' '}
                            أداة مطابقة للبحث
                        </p>
                    )}

                    {visibleGroups.map(({ group, items }) => (
                        <section
                            key={group.id}
                            aria-labelledby={`pdf-group-${group.id}`}
                            data-testid={`pdf-studio-group-${group.id}`}
                            className="space-y-4"
                        >
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border-subtle">
                                <div className="flex items-center gap-2.5">
                                    <div
                                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${group.accentClass}`}
                                    >
                                        <ToolIcon name={group.icon} className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <h2
                                            id={`pdf-group-${group.id}`}
                                            className="text-base sm:text-lg font-black font-cairo text-text-primary flex items-center gap-2"
                                        >
                                            <span>{group.titleAr}</span>
                                            <span className="px-2 py-0.5 rounded-full bg-surface-raised border border-border-subtle text-[11px] font-mono text-text-muted">
                                                {items.length}
                                            </span>
                                        </h2>
                                        <p className="text-xs text-text-muted font-cairo">
                                            {group.subtitleAr}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                {items.map((tool) => {
                                    const canReceiveStaged =
                                        Boolean(stagedFile) &&
                                        tool.id !== stagedFile?.sourceToolId &&
                                        PIPELINE_RECEIVER_SET.has(tool.id);

                                    return (
                                        <Link
                                            key={tool.id}
                                            href={`/tools/${tool.id}`}
                                            data-studio-tool={tool.id}
                                            className="group p-4 sm:p-5 rounded-2xl bg-surface-raised border border-border-subtle hover:border-brand-primary/50 hover:shadow-md transition-all flex flex-col justify-between gap-3"
                                        >
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex items-start gap-3 min-w-0">
                                                    <div className="w-11 h-11 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                                        <ToolIcon name={tool.icon} className="w-5 h-5" />
                                                    </div>
                                                    <div className="min-w-0 space-y-1">
                                                        <div className="flex flex-wrap items-center gap-1.5">
                                                            <h3 className="text-sm sm:text-base font-black font-cairo text-text-primary group-hover:text-brand-primary transition-colors leading-snug">
                                                                {tool.titleAr}
                                                            </h3>
                                                            {tool.status === 'new' && (
                                                                <span className="px-1.5 py-0.5 rounded-md bg-brand-primary/15 text-brand-primary text-[10px] font-black font-cairo">
                                                                    جديد
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-text-muted font-cairo leading-relaxed line-clamp-2">
                                                            {tool.descAr}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-between pt-2 border-t border-border-subtle/70 text-[11px] font-bold font-cairo text-text-muted group-hover:text-brand-primary transition-colors">
                                                <span>{canReceiveStaged ? 'فتح بالملف الجاهز' : 'فتح الأداة محلياً'}</span>
                                                <ArrowUpLeft
                                                    className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
                                                    aria-hidden="true"
                                                />
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
