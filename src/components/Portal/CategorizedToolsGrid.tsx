"use client";

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Star, ArrowUpLeft, X, LayoutGrid } from 'lucide-react';
import { tools, getCategoryById } from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { useFavorites } from '@/context/FavoritesContext';
import { searchTools } from '@/components/Portal/search';
import {
  getBentoHubById,
  getToolsForBentoHub,
  type BentoHubId,
} from '@/components/Portal/BentoSuitesShowcase';
import { getStudioByHubId } from '@/data/studios';

export interface CategorizedToolsGridProps {
  searchQuery: string;
  selectedHub: BentoHubId | null;
  activeCategory: string;
  onCategoryChange: (cat: string) => void;
  onResetFilters: () => void;
}

export default function CategorizedToolsGrid({
  searchQuery,
  selectedHub,
  activeCategory,
  onCategoryChange,
  onResetFilters,
}: CategorizedToolsGridProps) {
  const { isFavorite, toggleFavorite } = useFavorites();

  const visibleTools = useMemo(() => tools.filter((t) => !t.hidden), []);
  const activeHubMeta = useMemo(() => getBentoHubById(selectedHub), [selectedHub]);
  const activeStudio = useMemo(() => getStudioByHubId(selectedHub), [selectedHub]);

  const hubBaseTools = useMemo(() => {
    if (selectedHub) {
      return getToolsForBentoHub(selectedHub, visibleTools);
    }
    return visibleTools;
  }, [selectedHub, visibleTools]);

  const hubSubCategories = useMemo(() => {
    if (!activeHubMeta || activeHubMeta.categories.length <= 1) return [];
    const list: Array<{ id: string; nameAr: string; icon: string; count: number }> = [];
    for (const catId of activeHubMeta.categories) {
      const meta = getCategoryById(catId);
      const count = hubBaseTools.filter((t) => t.cat === catId).length;
      if (meta && count > 0) {
        list.push({ id: catId, nameAr: meta.nameAr, icon: meta.icon, count });
      }
    }
    return list;
  }, [activeHubMeta, hubBaseTools]);

  const filteredTools = useMemo(() => {
    let base = hubBaseTools;

    if (activeCategory !== 'all') {
      base = base.filter((tool) => tool.cat === activeCategory);
    }

    if (searchQuery.trim()) {
      return searchTools(searchQuery, base);
    }
    return base;
  }, [hubBaseTools, activeCategory, searchQuery]);

  return (
    <section
      aria-labelledby="portal-tools-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6"
      dir="rtl"
    >
      <div
        data-testid="hub-tools-drawer"
        className="rounded-3xl bg-surface-raised/70 border border-border-strong p-5 sm:p-6 space-y-5 shadow-sm"
      >
        {/* Panel Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border-subtle">
          <div className="flex items-center gap-3.5">
            {activeHubMeta && (
              <img
                src={activeHubMeta.imageSrc}
                alt=""
                aria-hidden="true"
                width={52}
                height={52}
                className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0 drop-shadow-sm"
              />
            )}
            <div className="space-y-0.5">
              <h2
                id="portal-tools-heading"
                className="text-lg sm:text-2xl font-black font-cairo text-text-primary tracking-tight"
              >
                {activeHubMeta
                  ? activeHubMeta.titleAr
                  : searchQuery.trim()
                    ? `نتائج البحث عن «${searchQuery.trim()}»`
                    : 'الأدوات'}
              </h2>
              <p className="text-xs sm:text-sm text-text-muted font-cairo">
                {activeHubMeta ? activeHubMeta.descAr + ' · ' : ''}
                <span
                  className="font-mono font-bold text-brand-primary"
                  data-testid="tools-visible-count"
                >
                  {filteredTools.length}
                </span>{' '}
                أداة متاحة
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {activeStudio && (
              <Link
                href={activeStudio.href}
                data-testid={activeStudio.drawerTestId}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-primary text-white text-xs font-black font-cairo hover:opacity-95 transition-opacity shadow-xs"
              >
                <span>{activeStudio.drawerCtaAr} ({hubBaseTools.length})</span>
                <ArrowUpLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            )}
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-primary/10 border border-brand-primary/25 text-xs font-bold font-cairo text-brand-primary hover:bg-brand-primary hover:text-white transition-colors"
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>الدليل الكامل ({visibleTools.length})</span>
              <ArrowUpLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
            <button
              type="button"
              data-testid="close-hub-panel"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle text-xs font-bold font-cairo text-text-muted hover:text-text-primary hover:border-border-strong transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>إغلاق والعودة للكروت</span>
            </button>
          </div>
        </div>

        {/* Sub-category filter pills inside multi-category hubs */}
        {hubSubCategories.length > 1 && (
          <div
            role="tablist"
            aria-label="تصنيفات القسم الفرعية"
            className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar"
          >
            <button
              type="button"
              role="tab"
              data-category-tab="all"
              aria-selected={activeCategory === 'all'}
              onClick={() => onCategoryChange('all')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold font-cairo whitespace-nowrap border transition-colors shrink-0 ${
                activeCategory === 'all'
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-surface-base text-text-muted border-border-subtle hover:text-text-primary'
              }`}
            >
              <span>كل أدوات القسم</span>
              <span className="font-mono text-[11px] opacity-80">{hubBaseTools.length}</span>
            </button>
            {hubSubCategories.map((sub) => {
              const isActive = activeCategory === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  role="tab"
                  data-category-tab={sub.id}
                  aria-selected={isActive}
                  onClick={() => onCategoryChange(sub.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold font-cairo whitespace-nowrap border transition-colors shrink-0 ${
                    isActive
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-surface-base text-text-muted border-border-subtle hover:text-text-primary'
                  }`}
                >
                  <ToolIcon name={sub.icon} className="w-3.5 h-3.5" />
                  <span>{sub.nameAr}</span>
                  <span className="font-mono text-[11px] opacity-80">{sub.count}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Cards Grid */}
        {filteredTools.length === 0 ? (
          <div className="p-8 sm:p-10 rounded-2xl bg-surface-base border border-border-subtle text-center space-y-3">
            <div className="text-base font-black font-cairo text-text-primary">
              لم نجد أدوات مطابقة لبحثك
            </div>
            <p className="text-xs sm:text-sm text-text-muted font-cairo">
              جرّب كلمات بحث أخرى أو اختر أحد الأقسام الـ 7 بالأعلى.
            </p>
            <button
              type="button"
              onClick={onResetFilters}
              className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs sm:text-sm font-bold font-cairo hover:opacity-90 transition-opacity"
            >
              العودة للكروت
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
            {filteredTools.map((tool) => {
              const fav = isFavorite(tool.id);
              const catMeta = getCategoryById(tool.cat);

              return (
                <article
                  key={tool.id}
                  data-tool-card={tool.id}
                  className="group relative flex flex-col rounded-2xl bg-surface-base border border-border-subtle hover:border-brand-primary/50 transition-all shadow-xs hover:shadow-md overflow-hidden"
                >
                  <Link
                    href={`/tools/${tool.id}`}
                    className="flex-1 flex flex-col p-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary"
                  >
                    <div className="flex items-start justify-between gap-2.5 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-5 h-5" />
                      </div>
                      <span className="text-[11px] font-bold font-cairo px-2 py-0.5 rounded-lg bg-surface-raised border border-border-subtle text-text-muted ml-8">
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
                        : 'bg-surface-raised/90 border-border-subtle text-text-muted hover:text-amber-500'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${fav ? 'fill-amber-400' : ''}`} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
