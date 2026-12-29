"use client";

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, ShieldCheck, X, ArrowUpLeft, LayoutGrid } from 'lucide-react';
import { tools } from '@/data/tools';
import { usePortalCommand } from '@/components/Portal/PortalCommandContext';
import FavoritesRecentBar from '@/components/Portal/FavoritesRecentBar';
import BentoSuitesShowcase, { type BentoHubId } from '@/components/Portal/BentoSuitesShowcase';
import CategorizedToolsGrid from '@/components/Portal/CategorizedToolsGrid';
import Ri88LiveHub from '@/components/Pages/Ri88LiveHub';

const QUICK_SEARCH_CHIPS = [
  { label: 'زاتكا QR', query: 'زاتكا' },
  { label: 'دمج PDF', query: 'دمج PDF' },
  { label: 'ضغط صور', query: 'ضغط الصور' },
  { label: 'JSON', query: 'JSON' },
] as const;

export default function HomePortalClient() {
  const { openPalette } = usePortalCommand();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHub, setSelectedHub] = useState<BentoHubId | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const visibleTools = useMemo(() => tools.filter((t) => !t.hidden), []);

  const handleSelectHub = (hubId: BentoHubId) => {
    if (selectedHub === hubId) {
      setSelectedHub(null);
      setActiveCategory('all');
      return;
    }
    setSelectedHub(hubId);
    setActiveCategory('all');
    setSearchQuery('');
    requestAnimationFrame(() => {
      const panelEl = document.getElementById('hub-tools-panel');
      panelEl?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleQuickChip = (query: string) => {
    setSelectedHub(null);
    setActiveCategory('all');
    setSearchQuery(query);
    requestAnimationFrame(() => {
      const panelEl = document.getElementById('hub-tools-panel');
      panelEl?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleCategoryChange = (cat: string) => {
    setActiveCategory(cat);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedHub(null);
    setActiveCategory('all');
  };

  const showToolsPanel = Boolean(searchQuery.trim() || selectedHub || activeCategory !== 'all');

  return (
    <div className="space-y-8 sm:space-y-10" dir="rtl">
      {/* Section 1: Focused Hero + Smart Live Search + ⌘K + 4 Quick Search Chips */}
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
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (e.target.value.trim()) {
                  setSelectedHub(null);
                  setActiveCategory('all');
                }
              }}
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

          {/* 4 Lightweight Quick Search Chips */}
          <div
            data-testid="hero-quick-chips"
            className="flex flex-wrap items-center justify-center gap-2 pt-1"
          >
            <span className="text-xs font-cairo text-text-muted ml-1">بحث سريع:</span>
            {QUICK_SEARCH_CHIPS.map((chip) => {
              const isActive = searchQuery.trim() === chip.query;
              return (
                <button
                  key={chip.label}
                  type="button"
                  data-quick-chip={chip.label}
                  onClick={() => handleQuickChip(chip.query)}
                  className={`inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold font-cairo border transition-colors ${
                    isActive
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-surface-raised text-text-muted border-border-subtle hover:text-brand-primary hover:border-brand-primary/50'
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section 2: Favorites & Recently Used Bar */}
      <FavoritesRecentBar />

      {/* Section 3: 7-Card 3D Pop-Out Bento Showcase + Inline Expandable Tools Panel */}
      <div id="tools-grid" data-portal-section="tools-grid" className="space-y-8">
        <BentoSuitesShowcase selectedHub={selectedHub} onSelectHub={handleSelectHub} />

        {showToolsPanel ? (
          <div id="hub-tools-panel">
            <CategorizedToolsGrid
              searchQuery={searchQuery}
              selectedHub={selectedHub}
              activeCategory={activeCategory}
              onCategoryChange={handleCategoryChange}
              onResetFilters={handleResetFilters}
            />
          </div>
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex justify-center">
            <Link
              href="/tools"
              data-testid="browse-all-tools-cta"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-surface-raised border border-border-strong text-xs sm:text-sm font-bold font-cairo text-text-primary hover:border-brand-primary hover:text-brand-primary transition-colors shadow-xs"
            >
              <LayoutGrid className="w-4 h-4 text-brand-primary" aria-hidden="true" />
              <span>أو استعرض الدليل الكامل ({visibleTools.length} أداة في صفحة واحدة)</span>
              <ArrowUpLeft className="w-4 h-4 text-brand-primary" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>

      {/* Section 4: Refined Ri88 Live Platforms Hub (Preserves 100% of Ri88LiveHub.test.tsx contracts) */}
      <div className="border-t border-border-subtle/80 mt-6">
        <Ri88LiveHub />
      </div>
    </div>
  );
}
