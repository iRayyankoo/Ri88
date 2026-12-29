"use client";

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Star, Clock, Sparkles, Trash2 } from 'lucide-react';
import { getToolBySlug, type Tool } from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { useFavorites } from '@/context/FavoritesContext';
import { useRecentTools } from '@/context/RecentToolsContext';

const STARTER_SLUGS = [
  'saudi-zatca-qr',
  'saudi-eos',
  'pdf-merge',
  'img-compress',
  'cleaner',
  'dev-json',
] as const;

export default function FavoritesRecentBar() {
  const { favorites } = useFavorites();
  const { recentSlugs, clearRecentTools } = useRecentTools();

  const favoriteTools = useMemo(
    () =>
      favorites
        .map((slug) => getToolBySlug(slug))
        .filter((t): t is Tool => Boolean(t && !t.hidden)),
    [favorites]
  );

  const recentTools = useMemo(
    () =>
      recentSlugs
        .map((slug) => getToolBySlug(slug))
        .filter((t): t is Tool => Boolean(t && !t.hidden)),
    [recentSlugs]
  );

  const starterTools = useMemo(
    () =>
      STARTER_SLUGS.map((slug) => getToolBySlug(slug)).filter((t): t is Tool =>
        Boolean(t && !t.hidden)
      ),
    []
  );

  const hasPersonalHistory = favoriteTools.length > 0 || recentTools.length > 0;

  return (
    <section
      data-portal-section="quick-access"
      aria-label="الوصول السريع والمفضلة والمستخدمة مؤخراً"
      className="max-w-7xl mx-auto px-4 sm:px-6"
      dir="rtl"
    >
      <div className="rounded-2xl bg-surface-raised border border-border-subtle p-4 sm:p-5 space-y-4 shadow-xs">
        {hasPersonalHistory ? (
          <div className="space-y-4">
            {favoriteTools.length > 0 && (
              <div data-quick-strip="favorites" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-xs sm:text-sm font-black font-cairo text-text-primary">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400" aria-hidden="true" />
                    <span>المفضلة</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-surface-base border border-border-subtle text-[11px] font-mono text-text-muted">
                      {favoriteTools.length}
                    </span>
                  </h2>
                </div>
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                  {favoriteTools.map((tool) => (
                    <Link
                      key={tool.id}
                      href={`/tools/${tool.id}`}
                      className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/50 text-xs sm:text-sm font-bold font-cairo text-text-primary hover:text-brand-primary whitespace-nowrap transition-colors shrink-0"
                    >
                      <span className="w-7 h-7 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-4 h-4" />
                      </span>
                      <span>{tool.titleAr}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {recentTools.length > 0 && (
              <div
                data-quick-strip="recent"
                className={`space-y-2.5 ${
                  favoriteTools.length > 0 ? 'pt-3 border-t border-border-subtle/70' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-xs sm:text-sm font-black font-cairo text-text-primary">
                    <Clock className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                    <span>المستخدمة مؤخراً</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-surface-base border border-border-subtle text-[11px] font-mono text-text-muted">
                      {recentTools.length}
                    </span>
                  </h2>
                  <button
                    type="button"
                    onClick={clearRecentTools}
                    className="inline-flex items-center gap-1 text-xs font-bold font-cairo text-text-muted hover:text-brand-primary transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>مسح السجل</span>
                  </button>
                </div>
                <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
                  {recentTools.map((tool) => (
                    <Link
                      key={tool.id}
                      href={`/tools/${tool.id}`}
                      className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/50 text-xs sm:text-sm font-bold font-cairo text-text-primary hover:text-brand-primary whitespace-nowrap transition-colors shrink-0"
                    >
                      <span className="w-7 h-7 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-4 h-4" />
                      </span>
                      <span>{tool.titleAr}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div data-quick-strip="starter" className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-xs sm:text-sm font-black font-cairo text-text-primary">
                <Sparkles className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                <span>وصول سريع — الأكثر استخداماً</span>
              </h2>
              <span className="text-[11px] sm:text-xs font-cairo text-text-muted">
                احفظ أدواتك المفضلة بنجمة للوصول إليها فوراً من هنا
              </span>
            </div>
            <div className="flex items-center gap-2.5 overflow-x-auto pb-1 no-scrollbar">
              {starterTools.map((tool) => (
                <Link
                  key={tool.id}
                  href={`/tools/${tool.id}`}
                  className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/50 text-xs sm:text-sm font-bold font-cairo text-text-primary hover:text-brand-primary whitespace-nowrap transition-colors shrink-0"
                >
                  <span className="w-7 h-7 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                    <ToolIcon name={tool.icon} className="w-4 h-4" />
                  </span>
                  <span>{tool.titleAr}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
