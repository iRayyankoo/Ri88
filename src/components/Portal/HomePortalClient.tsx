"use client";

import React, { useMemo, useState } from 'react';
import { Search, ShieldCheck, X } from 'lucide-react';
import { tools, type ToolSuiteId } from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { usePortalCommand } from '@/components/Portal/PortalCommandContext';
import { SUITE_META } from '@/components/Portal/search';
import FavoritesRecentBar from '@/components/Portal/FavoritesRecentBar';
import CategorizedToolsGrid from '@/components/Portal/CategorizedToolsGrid';
import Ri88LiveHub from '@/components/Pages/Ri88LiveHub';

export default function HomePortalClient() {
  const { openPalette } = usePortalCommand();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSuite, setSelectedSuite] = useState<ToolSuiteId | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const visibleTools = useMemo(() => tools.filter((t) => !t.hidden), []);

  const suiteCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tool of visibleTools) {
      if (tool.suite) {
        map[tool.suite] = (map[tool.suite] ?? 0) + 1;
      }
    }
    return map;
  }, [visibleTools]);

  const handleSuiteClick = (suiteId: ToolSuiteId) => {
    if (selectedSuite === suiteId) {
      setSelectedSuite(null);
      return;
    }
    setSelectedSuite(suiteId);
    setActiveCategory('all');
    const gridEl = document.getElementById('tools-grid');
    gridEl?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const handleCategoryChange = (cat: string) => {
    setSelectedSuite(null);
    setActiveCategory(cat);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSuite(null);
    setActiveCategory('all');
  };

  return (
    <div className="space-y-8 sm:space-y-10" dir="rtl">
      {/* Section 1: Focused Hero + Smart Live Search + ⌘K + 5 Flagship Suite Pills */}
      <section
        data-portal-section="hero"
        className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-2"
      >
        <div className="max-w-3xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-bold font-cairo">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {visibleTools.length} أداة عربية مجانية 100% · تعمل محلياً في متصفحك — ملفاتك لا تغادر جهازك
            </span>
          </div>

          <h1 className="text-3xl sm:text-5xl font-black font-cairo tracking-tight text-text-primary leading-tight">
            بوابة أدوات <span className="text-brand-primary">Ri88</span> العربية
          </h1>

          <p className="text-sm sm:text-base text-text-muted font-cairo leading-relaxed max-w-2xl mx-auto">
            أدوات سعودية وزاتكا، معالجة PDF والملفات، ضغط الصور والتصميم، تنظيف النصوص العربية وSEO، وأدوات المطورين — فورية، مجانية بالكامل، وبدون تسجيل دخول.
          </p>

          {/* Smart Live Search + ⌘K Command Palette Trigger */}
          <div className="relative max-w-2xl mx-auto pt-1">
            <Search
              className="w-5 h-5 text-text-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في 131 أداة... مثل: زاتكا، نهاية الخدمة، دمج PDF، ضغط صور، JSON"
              aria-label="ابحث في أدوات Ri88"
              className="w-full h-14 pr-12 pl-24 rounded-2xl bg-surface-raised border border-border-strong text-text-primary placeholder:text-text-muted text-sm sm:text-base font-cairo shadow-sm focus:border-brand-primary transition-colors"
            />

            <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="w-8 h-8 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-base inline-flex items-center justify-center transition-colors"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                data-testid="hero-command-trigger"
                onClick={openPalette}
                aria-label="فتح لوحة البحث السريع (⌘K)"
                className="h-9 px-2.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-mono font-bold text-text-muted hover:text-brand-primary hover:border-brand-primary/60 inline-flex items-center gap-1 transition-colors"
                dir="ltr"
              >
                ⌘K
              </button>
            </div>
          </div>

          {/* 5 Flagship Suite Pills */}
          <div
            data-testid="hero-suite-pills"
            className="flex flex-wrap items-center justify-center gap-2 pt-2"
          >
            {SUITE_META.map((suite) => {
              const isSelected = selectedSuite === suite.id;
              const count = suiteCounts[suite.id] ?? 0;

              return (
                <button
                  key={suite.id}
                  type="button"
                  data-suite-pill={suite.id}
                  aria-pressed={isSelected}
                  onClick={() => handleSuiteClick(suite.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold font-cairo border transition-all ${
                    isSelected
                      ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                      : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/50 hover:text-brand-primary'
                  }`}
                >
                  <ToolIcon name={suite.icon} className="w-4 h-4" />
                  <span>{suite.labelAr}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[11px] font-mono ${
                      isSelected ? 'bg-white/20 text-white' : 'bg-surface-base text-text-muted'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 2: Favorites & Recently Used Bar */}
      <FavoritesRecentBar />

      {/* Section 3: Categorized Tools Grid */}
      <CategorizedToolsGrid
        searchQuery={searchQuery}
        selectedSuite={selectedSuite}
        activeCategory={activeCategory}
        onCategoryChange={handleCategoryChange}
        onResetFilters={handleResetFilters}
      />

      {/* Section 4: Refined Ri88 Live Platforms Hub (Preserves 100% of Ri88LiveHub.test.tsx contracts) */}
      <div className="border-t border-border-subtle/80 mt-6">
        <Ri88LiveHub />
      </div>
    </div>
  );
}
