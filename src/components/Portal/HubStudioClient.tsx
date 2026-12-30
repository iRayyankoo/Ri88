"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpLeft, ChevronLeft, Search, ShieldCheck, X } from 'lucide-react';
import { tools, type Tool, type ToolCategoryId } from '@/data/tools';
import type { HubStudioGroup, HubStudioId } from '@/data/studios';
import { ToolIcon } from '@/components/tools/IconMap';
import { searchTools } from '@/components/Portal/search';

export interface HubStudioClientProps {
    studioId: Exclude<HubStudioId, 'pdf'>;
    breadcrumbTitleAr: string;
    titleAr: string;
    subtitleAr: string;
    privacyBadgeAr?: string;
    searchPlaceholderAr: string;
    searchAriaLabelAr: string;
    tablistAriaLabelAr: string;
    emptyHintAr: string;
    categories: readonly ToolCategoryId[];
    groups: readonly HubStudioGroup[];
}

export default function HubStudioClient({
    studioId,
    breadcrumbTitleAr,
    titleAr,
    subtitleAr,
    privacyBadgeAr = 'معالجة محلية 100% — بياناتك لا تغادر جهازك',
    searchPlaceholderAr,
    searchAriaLabelAr,
    tablistAriaLabelAr,
    emptyHintAr,
    categories,
    groups,
}: HubStudioClientProps) {
    const [searchQuery, setSearchQuery] = useState('');
    const [activeGroup, setActiveGroup] = useState<string>('all');

    const studioToolsById = useMemo(() => {
        const catSet = new Set<string>(categories);
        const map = new Map<string, Tool>();
        for (const t of tools) {
            if (!t.hidden && catSet.has(t.cat)) {
                map.set(t.id, t);
            }
        }
        return map;
    }, [categories]);

    const allStudioTools = useMemo(() => Array.from(studioToolsById.values()), [studioToolsById]);

    const matchedSlugSet = useMemo(() => {
        const q = searchQuery.trim();
        if (!q) return null;
        const results = searchTools(q, allStudioTools);
        return new Set(results.map((t) => t.id));
    }, [searchQuery, allStudioTools]);

    const visibleGroups = useMemo(() => {
        return groups
            .filter((group) => activeGroup === 'all' || group.id === activeGroup)
            .map((group) => {
                const items = group.toolIds
                    .map((id) => studioToolsById.get(id))
                    .filter((t): t is Tool => Boolean(t))
                    .filter((t) => !matchedSlugSet || matchedSlugSet.has(t.id));
                return { group, items };
            })
            .filter(({ items }) => items.length > 0);
    }, [activeGroup, groups, studioToolsById, matchedSlugSet]);

    const totalVisibleTools = useMemo(
        () => visibleGroups.reduce((sum, entry) => sum + entry.items.length, 0),
        [visibleGroups]
    );

    return (
        <div className="space-y-8" dir="rtl" data-testid={`${studioId}-studio-hub`}>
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
                    {breadcrumbTitleAr}
                </span>
            </nav>

            {/* Studio Hero */}
            <section className="rounded-3xl bg-surface-raised border border-border-subtle p-6 sm:p-8 shadow-sm space-y-6">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-2.5 max-w-3xl">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold font-cairo">
                            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{privacyBadgeAr}</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black font-cairo text-text-primary tracking-tight leading-tight">
                            {titleAr} ({allStudioTools.length} أداة احترافية)
                        </h1>
                        <p className="text-sm sm:text-base text-text-muted font-cairo leading-relaxed">
                            {subtitleAr}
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
                        placeholder={searchPlaceholderAr}
                        aria-label={searchAriaLabelAr}
                        data-testid={`${studioId}-studio-search`}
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
                    aria-label={tablistAriaLabelAr}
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
                            {allStudioTools.length}
                        </span>
                    </button>

                    {groups.map((group) => {
                        const isActive = activeGroup === group.id;
                        const activeGroupCount = group.toolIds.filter((id) => studioToolsById.has(id)).length;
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
                                    {activeGroupCount}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </section>

            {/* Grouped Tool Cards */}
            {visibleGroups.length === 0 ? (
                <div className="rounded-2xl bg-surface-raised border border-border-subtle p-10 text-center space-y-3">
                    <p className="text-base font-black font-cairo text-text-primary">
                        لم يتم العثور على أداة مطابقة لـ «{searchQuery.trim()}»
                    </p>
                    <p className="text-xs text-text-muted font-cairo">
                        {emptyHintAr}
                    </p>
                    <button
                        type="button"
                        onClick={() => {
                            setSearchQuery('');
                            setActiveGroup('all');
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold font-cairo hover:opacity-95 transition-opacity cursor-pointer"
                    >
                        <span>عرض كل الأدوات ({allStudioTools.length})</span>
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
                            aria-labelledby={`${studioId}-group-${group.id}`}
                            data-testid={`${studioId}-studio-group-${group.id}`}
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
                                            id={`${studioId}-group-${group.id}`}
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
                                {items.map((tool) => (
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
                                            <span>فتح الأداة محلياً</span>
                                            <ArrowUpLeft
                                                className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
                                                aria-hidden="true"
                                            />
                                        </div>
                                    </Link>
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}
        </div>
    );
}
