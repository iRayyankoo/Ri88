"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, Star, Clock, X, ArrowUpLeft, Sparkles } from 'lucide-react';
import { tools, categories, getCategoryById, getToolBySlug, type Tool } from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { useFavorites } from '@/context/FavoritesContext';
import { useRecentTools } from '@/context/RecentToolsContext';
import PortalShell from '@/components/Portal/PortalShell';
import { usePortalCommand } from '@/components/Portal/PortalCommandContext';
import { normalizeArabicSearch, searchTools } from '@/components/Portal/search';
import { getStudioByCategory } from '@/data/studios';

// Preserved export contract for src/data/tools.test.ts
export { normalizeArabicSearch };

interface ToolsDirectoryClientProps {
  initialCategory?: string;
  initialQuery?: string;
}

function ToolsDirectoryInner({
  initialCategory = 'all',
  initialQuery = '',
}: ToolsDirectoryClientProps) {
  const { openPalette } = usePortalCommand();
  const validCatIds = useMemo(() => new Set<string>(categories.map((c) => c.id)), []);
  const [activeCategory, setActiveCategory] = useState<string>(
    validCatIds.has(initialCategory) ? initialCategory : 'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>(initialQuery);

  const { favorites, isFavorite, toggleFavorite } = useFavorites();
  const { recentSlugs, clearRecentTools } = useRecentTools();

  const visibleTools = useMemo(() => tools.filter((t) => !t.hidden), []);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {
      all: visibleTools.length,
      favorites: favorites.filter((slug) => Boolean(getToolBySlug(slug))).length,
    };
    for (const tool of visibleTools) {
      counts[tool.cat] = (counts[tool.cat] ?? 0) + 1;
    }
    return counts;
  }, [visibleTools, favorites]);

  const activeStudio = useMemo(
    () => getStudioByCategory(activeCategory),
    [activeCategory]
  );

  const activeStudioCount = useMemo(() => {
    if (!activeStudio) return 0;
    return activeStudio.categories.reduce(
      (sum, catId) => sum + (categoryCounts[catId] ?? 0),
      0
    );
  }, [activeStudio, categoryCounts]);

  const recentToolsList = useMemo(() => {
    return recentSlugs
      .map((slug) => getToolBySlug(slug))
      .filter((t): t is Tool => Boolean(t && !t.hidden));
  }, [recentSlugs]);

  const filteredTools = useMemo(() => {
    const scoped = visibleTools.filter((tool) => {
      if (activeCategory === 'favorites' && !isFavorite(tool.id)) return false;
      if (activeCategory !== 'all' && activeCategory !== 'favorites' && tool.cat !== activeCategory) {
        return false;
      }
      return true;
    });

    if (!searchQuery.trim()) return scoped;
    return searchTools(searchQuery, scoped);
  }, [visibleTools, activeCategory, searchQuery, isFavorite]);

  const resetFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
  };

  return (
    <>
      {/* Directory Hero & Instant Search */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-bold font-cairo">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{visibleTools.length} أداة عربية مجانية 100% تعمل محلياً في متصفحك</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight font-cairo text-text-primary">
              دليل أدوات Ri88
            </h1>
            <p className="text-sm sm:text-base text-text-muted font-cairo max-w-2xl">
              أدوات سعودية، PDF، صور، نصوص عربية، ومطورين — فورية، مجانية بالكامل، وبدون تسجيل دخول أو رفع ملفات.
            </p>
          </div>

          <div className="text-xs font-bold text-text-muted font-cairo">
            عرض <span className="text-brand-primary font-mono text-sm">{filteredTools.length}</span> من أصل{' '}
            {visibleTools.length} أداة
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative max-w-2xl">
          <Search
            className="w-5 h-5 text-text-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ابحث عن أداة... مثل: زاتكا، نهاية الخدمة، دمج PDF، باركود، JSON"
            aria-label="ابحث في دليل الأدوات"
            className="w-full h-13 pr-12 pl-24 rounded-2xl bg-surface-raised border border-border-strong text-text-primary placeholder:text-text-muted text-sm sm:text-base font-cairo focus:border-brand-primary transition-colors shadow-xs"
          />
          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="مسح البحث"
                className="w-8 h-8 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-base inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={openPalette}
              aria-label="فتح البحث السريع (⌘K)"
              className="h-8 px-2.5 rounded-lg bg-surface-base border border-border-subtle text-xs font-mono font-bold text-text-muted hover:text-brand-primary hover:border-brand-primary/60 transition-colors"
              dir="ltr"
            >
              ⌘K
            </button>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div
          role="tablist"
          aria-label="تصنيفات الأدوات"
          className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar"
        >
          {categories.map((cat) => {
            const isActive = activeCategory === cat.id;
            const count = categoryCounts[cat.id] ?? 0;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveCategory(cat.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold font-cairo whitespace-nowrap border transition-all shrink-0 ${
                  isActive
                    ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                    : 'bg-surface-raised text-text-muted border-border-subtle hover:text-text-primary hover:border-brand-primary/45'
                }`}
              >
                <ToolIcon name={cat.icon} className="w-4 h-4" />
                <span>{cat.nameAr}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono ${
                    isActive ? 'bg-white/20 text-white' : 'bg-surface-base text-text-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {activeStudio && (
        <section
          aria-label={activeStudio.titleAr}
          className="p-4 sm:p-5 rounded-2xl bg-brand-primary/10 border border-brand-primary/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="space-y-0.5">
            <h2 className="text-sm sm:text-base font-black font-cairo text-text-primary">
              {activeStudio.titleAr} ({activeStudioCount} أداة في مكان واحد)
            </h2>
            <p className="text-xs text-text-muted font-cairo">
              {activeStudio.directoryBannerDescAr}
            </p>
          </div>
          <Link
            href={activeStudio.href}
            data-testid={activeStudio.directoryTestId}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-brand-primary text-white text-xs sm:text-sm font-black font-cairo hover:opacity-95 transition-opacity shrink-0"
          >
            <span>فتح {activeStudio.shortTitleAr}</span>
            <ArrowUpLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
        </section>
      )}

      {/* Recently Used Strip */}
      {recentToolsList.length > 0 && !searchQuery && activeCategory === 'all' && (
        <section aria-labelledby="recent-tools-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2
              id="recent-tools-heading"
              className="flex items-center gap-2 text-sm font-black font-cairo text-text-primary"
            >
              <Clock className="w-4 h-4 text-brand-primary" aria-hidden="true" />
              <span>المستخدمة مؤخراً</span>
            </h2>
            <button
              type="button"
              onClick={clearRecentTools}
              className="text-xs font-bold text-text-muted hover:text-brand-primary font-cairo"
            >
              مسح السجل
            </button>
          </div>
          <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {recentToolsList.map((tool) => (
              <Link
                key={tool.id}
                href={`/tools/${tool.id}`}
                className="inline-flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-surface-raised border border-border-subtle hover:border-brand-primary/50 text-xs font-bold font-cairo text-text-primary whitespace-nowrap transition-colors shrink-0"
              >
                <span className="w-7 h-7 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center">
                  <ToolIcon name={tool.icon} className="w-4 h-4" />
                </span>
                <span>{tool.titleAr}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Tools Grid */}
      <section aria-label="قائمة الأدوات">
        {filteredTools.length === 0 ? (
          <div className="p-12 rounded-2xl bg-surface-raised border border-border-subtle text-center space-y-4">
            <div className="text-lg font-black font-cairo text-text-primary">
              {activeCategory === 'favorites'
                ? 'لم تقم بإضافة أدوات إلى المفضلة بعد'
                : 'لم نجد أدوات مطابقة لبحثك'}
            </div>
            <p className="text-sm text-text-muted font-cairo">
              جرّب كلمات بحث أخرى أو استعرض جميع التصنيفات المتاحة.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="px-5 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-bold font-cairo hover:opacity-90 transition-opacity"
            >
              عرض جميع الأدوات
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredTools.map((tool) => {
              const fav = isFavorite(tool.id);
              const catMeta = getCategoryById(tool.cat);
              return (
                <article
                  key={tool.id}
                  className="group relative flex flex-col rounded-2xl bg-surface-raised border border-border-subtle hover:border-brand-primary/50 transition-all shadow-xs hover:shadow-md overflow-hidden"
                >
                  <Link
                    href={`/tools/${tool.id}`}
                    className="flex-1 flex flex-col p-5 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary"
                  >
                    <div className="flex items-start justify-between gap-3 mb-3.5">
                      <div className="w-11 h-11 rounded-xl bg-brand-primary/10 border border-brand-primary/20 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold font-cairo px-2.5 py-1 rounded-lg bg-surface-base border border-border-subtle text-text-muted ml-8">
                        {catMeta?.nameAr ?? tool.cat}
                      </span>
                    </div>

                    <h3 className="text-base font-black font-cairo text-text-primary group-hover:text-brand-primary transition-colors mb-1.5 leading-snug">
                      {tool.titleAr}
                    </h3>

                    <p className="text-xs text-text-muted font-cairo leading-relaxed line-clamp-2 flex-1">
                      {tool.descAr}
                    </p>

                    <div className="mt-4 pt-3 border-t border-border-subtle/70 flex items-center justify-between text-xs font-bold text-brand-primary font-cairo">
                      <span>فتح الأداة</span>
                      <ArrowUpLeft
                        className="w-4 h-4 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void toggleFavorite(tool.id, tool.titleAr);
                    }}
                    aria-label={
                      fav ? `إزالة ${tool.titleAr} من المفضلة` : `إضافة ${tool.titleAr} إلى المفضلة`
                    }
                    aria-pressed={fav}
                    className={`absolute top-4 left-4 w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
                      fav
                        ? 'bg-amber-400/15 border-amber-400/40 text-amber-500'
                        : 'bg-surface-base/90 border-border-subtle text-text-muted hover:text-amber-500'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${fav ? 'fill-amber-400' : ''}`} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

export default function ToolsDirectoryClient(props: ToolsDirectoryClientProps) {
  return (
    <PortalShell
      activeNav="tools"
      mainClassName="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8"
    >
      <ToolsDirectoryInner {...props} />
    </PortalShell>
  );
}
