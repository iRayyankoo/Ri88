"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Star, ArrowUpLeft, RotateCcw, ChevronDown, ChevronUp, LayoutGrid } from 'lucide-react';
import {
  tools,
  categories,
  getCategoryById,
  getToolBySlug,
  type ToolSuiteId,
} from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { useFavorites } from '@/context/FavoritesContext';
import { SUITE_META, searchTools } from '@/components/Portal/search';

const INITIAL_VISIBLE_COUNT = 12;
const EXPAND_STEP = 12;

/**
 * Curated flagship tools displayed first on the homepage (3 balanced desktop rows)
 * spanning all 5 core suites so visitors reach Ri88LiveHub without endless scrolling.
 */
const FEATURED_HOME_SLUGS = [
  'saudi-zatca-qr',
  'saudi-eos',
  'vat-calc',
  'zakat',
  'hijri',
  'pdf-merge',
  'pdf-compress',
  'img-to-pdf',
  'img-compress',
  'img-social',
  'cleaner',
  'dev-json',
] as const;

export interface CategorizedToolsGridProps {
  searchQuery: string;
  selectedSuite: ToolSuiteId | null;
  activeCategory: string;
  onCategoryChange: (cat: string) => void;
  onResetFilters: () => void;
}

export default function CategorizedToolsGrid({
  searchQuery,
  selectedSuite,
  activeCategory,
  onCategoryChange,
  onResetFilters,
}: CategorizedToolsGridProps) {
  const { favorites, isFavorite, toggleFavorite } = useFavorites();
  const [visibleLimit, setVisibleLimit] = useState<number>(INITIAL_VISIBLE_COUNT);

  const visibleTools = useMemo(() => tools.filter((t) => !t.hidden), []);

  const curatedAllTools = useMemo(() => {
    const featuredSet = new Set<string>(FEATURED_HOME_SLUGS);
    const featured = FEATURED_HOME_SLUGS.map((slug) =>
      visibleTools.find((t) => t.id === slug)
    ).filter((t): t is (typeof visibleTools)[number] => Boolean(t));
    const rest = visibleTools.filter((t) => !featuredSet.has(t.id));
    return [...featured, ...rest];
  }, [visibleTools]);

  // Reset pagination whenever filters or search change so the page stays compact
  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_COUNT);
  }, [searchQuery, selectedSuite, activeCategory]);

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

  const activeSuiteMeta = useMemo(
    () => (selectedSuite ? SUITE_META.find((s) => s.id === selectedSuite) ?? null : null),
    [selectedSuite]
  );

  const filteredTools = useMemo(() => {
    let base = !selectedSuite && activeCategory === 'all' ? curatedAllTools : visibleTools;

    if (selectedSuite) {
      base = base.filter((tool) => tool.suite === selectedSuite);
    } else if (activeCategory === 'favorites') {
      base = base.filter((tool) => isFavorite(tool.id));
    } else if (activeCategory !== 'all') {
      base = base.filter((tool) => tool.cat === activeCategory);
    }

    if (searchQuery.trim()) {
      return searchTools(searchQuery, base);
    }
    return base;
  }, [curatedAllTools, visibleTools, selectedSuite, activeCategory, isFavorite, searchQuery]);

  const hasActiveFilter = Boolean(searchQuery.trim() || selectedSuite || activeCategory !== 'all');
  const displayedTools = useMemo(
    () => filteredTools.slice(0, visibleLimit),
    [filteredTools, visibleLimit]
  );
  const remainingCount = Math.max(0, filteredTools.length - displayedTools.length);
  const isExpanded = visibleLimit > INITIAL_VISIBLE_COUNT && filteredTools.length > INITIAL_VISIBLE_COUNT;

  return (
    <section
      id="tools-grid"
      data-portal-section="tools-grid"
      aria-labelledby="portal-tools-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 space-y-5"
      dir="rtl"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2
            id="portal-tools-heading"
            className="text-xl sm:text-2xl font-black font-cairo text-text-primary tracking-tight"
          >
            {hasActiveFilter ? 'نتائج التصفية' : 'أبرز الأدوات المختارة'}
          </h2>
          <p className="text-xs sm:text-sm text-text-muted font-cairo">
            {remainingCount > 0 ? (
              <>
                عرض{' '}
                <span className="font-mono font-bold text-text-primary" data-testid="tools-rendered-count">
                  {displayedTools.length}
                </span>{' '}
                من أصل{' '}
                <span className="font-mono font-bold text-brand-primary" data-testid="tools-visible-count">
                  {filteredTools.length}
                </span>{' '}
                أداة عربية فورية
              </>
            ) : (
              <>
                عرض{' '}
                <span className="font-mono font-bold text-brand-primary" data-testid="tools-visible-count">
                  {filteredTools.length}
                </span>{' '}
                من أصل {visibleTools.length} أداة عربية فورية
              </>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold font-cairo text-text-muted hover:text-brand-primary hover:border-brand-primary/50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>إعادة التصفية</span>
            </button>
          )}
          <Link
            href="/tools"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-primary/10 border border-brand-primary/25 text-xs font-bold font-cairo text-brand-primary hover:bg-brand-primary hover:text-white transition-colors"
          >
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            <span>الدليل الكامل ({visibleTools.length})</span>
            <ArrowUpLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Active Suite Banner */}
      {activeSuiteMeta && (
        <div
          data-testid="active-suite-banner"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl bg-brand-primary/10 border border-brand-primary/25 text-xs sm:text-sm font-cairo"
        >
          <div className="flex items-center gap-2.5 text-text-primary">
            <span className="w-8 h-8 rounded-xl bg-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0">
              <ToolIcon name={activeSuiteMeta.icon} className="w-4 h-4" />
            </span>
            <div>
              <span className="font-black text-brand-primary">مجموعة {activeSuiteMeta.labelAr}</span>
              <span className="text-text-muted mr-2 hidden sm:inline">
                — {activeSuiteMeta.descAr}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="px-3 py-1.5 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary/50 transition-colors"
          >
            عرض الكل
          </button>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div
        role="tablist"
        aria-label="تصنيفات الأدوات"
        className="flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar"
      >
        {categories.map((cat) => {
          const isActive = !selectedSuite && activeCategory === cat.id;
          const count = categoryCounts[cat.id] ?? 0;

          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              data-category-tab={cat.id}
              aria-selected={isActive}
              onClick={() => onCategoryChange(cat.id)}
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

      {/* Cards Grid */}
      {filteredTools.length === 0 ? (
        <div className="p-10 sm:p-12 rounded-2xl bg-surface-raised border border-border-subtle text-center space-y-4">
          <div className="text-base sm:text-lg font-black font-cairo text-text-primary">
            {activeCategory === 'favorites'
              ? 'لم تقم بإضافة أدوات إلى المفضلة بعد'
              : 'لم نجد أدوات مطابقة لبحثك'}
          </div>
          <p className="text-xs sm:text-sm text-text-muted font-cairo">
            جرّب كلمات بحث أخرى أو استعرض جميع التصنيفات المتاحة.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="px-5 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-bold font-cairo hover:opacity-90 transition-opacity"
          >
            عرض جميع الأدوات
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {displayedTools.map((tool) => {
              const fav = isFavorite(tool.id);
              const catMeta = getCategoryById(tool.cat);

              return (
                <article
                  key={tool.id}
                  data-tool-card={tool.id}
                  className="group relative flex flex-col rounded-2xl bg-surface-raised border border-border-subtle hover:border-brand-primary/50 transition-all shadow-xs hover:shadow-md overflow-hidden"
                >
                  <Link
                    href={`/tools/${tool.id}`}
                    className="flex-1 flex flex-col p-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary"
                  >
                    <div className="flex items-start justify-between gap-2.5 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold font-cairo px-2 py-0.5 rounded-lg bg-surface-base border border-border-subtle text-text-muted ml-8">
                        {catMeta?.nameAr ?? tool.cat}
                      </span>
                    </div>

                    <h3 className="text-[15px] font-black font-cairo text-text-primary group-hover:text-brand-primary transition-colors mb-1 leading-snug">
                      {tool.titleAr}
                    </h3>

                    <p className="text-xs text-text-muted font-cairo leading-relaxed line-clamp-2 flex-1">
                      {tool.descAr}
                    </p>

                    <div className="mt-3 pt-2.5 border-t border-border-subtle/70 flex items-center justify-between text-xs font-bold text-brand-primary font-cairo">
                      <span>فتح الأداة</span>
                      <ArrowUpLeft
                        className="w-4 h-4 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
                        aria-hidden="true"
                      />
                    </div>
                  </Link>

                  <button
                    type="button"
                    data-favorite-toggle={tool.id}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void toggleFavorite(tool.id, tool.titleAr);
                    }}
                    aria-label={
                      fav ? `إزالة ${tool.titleAr} من المفضلة` : `إضافة ${tool.titleAr} إلى المفضلة`
                    }
                    aria-pressed={fav}
                    className={`absolute top-3.5 left-3.5 w-8 h-8 rounded-lg border flex items-center justify-center transition-colors ${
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

          {/* Compact Expand / Browse Full Directory Bar */}
          {(remainingCount > 0 || isExpanded) && (
            <div
              data-testid="tools-grid-pagination"
              className="flex flex-wrap items-center justify-center gap-3 pt-2"
            >
              {remainingCount > 0 && (
                <button
                  type="button"
                  data-testid="tools-load-more"
                  onClick={() => setVisibleLimit((prev) => prev + EXPAND_STEP)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-surface-raised border border-border-strong text-xs sm:text-sm font-bold font-cairo text-text-primary hover:border-brand-primary/60 hover:text-brand-primary transition-colors"
                >
                  <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  <span>
                    عرض المزيد (+{Math.min(EXPAND_STEP, remainingCount)} من {remainingCount} متبقية)
                  </span>
                </button>
              )}

              {isExpanded && (
                <button
                  type="button"
                  data-testid="tools-collapse"
                  onClick={() => setVisibleLimit(INITIAL_VISIBLE_COUNT)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-base border border-border-subtle text-xs sm:text-sm font-bold font-cairo text-text-muted hover:text-text-primary transition-colors"
                >
                  <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  <span>عرض مختصر</span>
                </button>
              )}

              <Link
                href="/tools"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary text-white text-xs sm:text-sm font-bold font-cairo hover:opacity-90 transition-opacity shadow-xs"
              >
                <span>تصفح الدليل الكامل ({visibleTools.length} أداة)</span>
                <ArrowUpLeft className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          )}
        </>
      )}
    </section>
  );
}
