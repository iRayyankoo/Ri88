"use client";

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Star, ArrowUpLeft, RotateCcw } from 'lucide-react';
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

  const activeSuiteMeta = useMemo(
    () => (selectedSuite ? SUITE_META.find((s) => s.id === selectedSuite) ?? null : null),
    [selectedSuite]
  );

  const filteredTools = useMemo(() => {
    let base = visibleTools;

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
  }, [visibleTools, selectedSuite, activeCategory, isFavorite, searchQuery]);

  const hasActiveFilter = Boolean(searchQuery.trim() || selectedSuite || activeCategory !== 'all');

  return (
    <section
      id="tools-grid"
      data-portal-section="tools-grid"
      aria-labelledby="portal-tools-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6 space-y-6"
      dir="rtl"
    >
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h2
            id="portal-tools-heading"
            className="text-xl sm:text-2xl font-black font-cairo text-text-primary tracking-tight"
          >
            استكشف جميع الأدوات
          </h2>
          <p className="text-xs sm:text-sm text-text-muted font-cairo">
            عرض{' '}
            <span className="font-mono font-bold text-brand-primary" data-testid="tools-visible-count">
              {filteredTools.length}
            </span>{' '}
            من أصل {visibleTools.length} أداة عربية فورية
          </p>
        </div>

        <div className="flex items-center gap-3">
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
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold font-cairo text-brand-primary hover:border-brand-primary/60 transition-colors"
          >
            <span>فتح الدليل الكامل</span>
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
        className="flex items-center gap-2 overflow-x-auto pb-2 no-scrollbar"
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredTools.map((tool) => {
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
  );
}
