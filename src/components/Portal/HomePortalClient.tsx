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
    <div className="space-y-6 sm:space-y-7" dir="rtl">
      {/* Section 1: Compact Focused Hero + Smart Live Search + ⌘K */}
      <section
        data-portal-section="hero"
        className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 sm:pt-7 pb-0"
      >
        <div className="max-w-2xl mx-auto text-center space-y-3.5">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-bold font-cairo">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{visibleTools.length} أداة عربية مجانية · تعمل محلياً بخصوصية تامة</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-black font-cairo tracking-tight text-text-primary leading-tight">
            بوابة أدوات <span className="text-brand-primary">Ri88</span> العربية
          </h1>

          <p className="text-xs sm:text-sm text-text-muted font-cairo leading-relaxed max-w-xl mx-auto">
            أدوات سعودية وPDF وصور ونصوص وبرمجة — فورية، مجانية 100%، وبدون تسجيل دخول.
          </p>

          {/* Smart Live Search + ⌘K Command Palette Trigger */}
          <div className="relative max-w-xl mx-auto pt-0.5">
            <Search
              className="w-4 h-4 sm:w-5 sm:h-5 text-text-muted absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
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
              placeholder={`ابحث في ${visibleTools.length} أداة... زاتكا، نهاية الخدمة، دمج PDF، ضغط صور، JSON`}
              aria-label="ابحث في أدوات Ri88"
              className="w-full h-12 sm:h-13 pr-11 pl-20 rounded-2xl bg-surface-raised border border-border-strong text-text-primary placeholder:text-text-muted text-sm font-cairo shadow-sm focus:border-brand-primary transition-colors"
            />

            <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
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
                className="h-8 px-2.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-mono font-bold text-text-muted hover:text-brand-primary hover:border-brand-primary/60 inline-flex items-center gap-1 transition-colors"
                dir="ltr"
              >
                ⌘K
              </button>
            </div>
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
