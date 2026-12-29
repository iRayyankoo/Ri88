"use client";

import React, { useMemo } from 'react';
import Link from 'next/link';
import { Star, Clock, Sparkles, Trash2 } from 'lucide-react';
import { getToolBySlug, type Tool } from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { useFavorites } from '@/context/FavoritesContext';
import { useRecentTools } from '@/context/RecentToolsContext';

const STARTER_ITEMS = [
  { slug: 'saudi-zatca-qr', shortLabel: 'فاتورة زاتكا QR' },
  { slug: 'saudi-eos', shortLabel: 'نهاية الخدمة' },
  { slug: 'pdf-merge', shortLabel: 'دمج PDF' },
  { slug: 'img-compress', shortLabel: 'ضغط الصور' },
  { slug: 'cleaner', shortLabel: 'تنظيف النص العربي' },
  { slug: 'dev-json', shortLabel: 'منسّق JSON' },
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

  const starterTools = useMemo(() => {
    const list: Array<{ tool: Tool; shortLabel: string }> = [];
    for (const item of STARTER_ITEMS) {
      const tool = getToolBySlug(item.slug);
      if (tool && !tool.hidden) {
        list.push({ tool, shortLabel: item.shortLabel });
      }
    }
    return list;
  }, []);

  const hasPersonalHistory = favoriteTools.length > 0 || recentTools.length > 0;

  return (
    <section
      data-portal-section="quick-access"
      aria-label="الوصول السريع والمفضلة والمستخدمة مؤخراً"
      className="max-w-7xl mx-auto px-4 sm:px-6"
      dir="rtl"
    >
      <div className="rounded-2xl bg-surface-raised/85 border border-border-subtle px-4 py-3.5 sm:px-5 sm:py-4 space-y-3 shadow-xs">
        {hasPersonalHistory ? (
          <div className="space-y-3">
            {favoriteTools.length > 0 && (
              <div data-quick-strip="favorites" className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-2 text-xs sm:text-sm font-black font-cairo text-text-primary">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400" aria-hidden="true" />
                    <span>المفضلة</span>
                    <span className="px-1.5 py-0.5 rounded-md bg-surface-base border border-border-subtle text-[11px] font-mono text-text-muted">
                      {favoriteTools.length}
                    </span>
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {favoriteTools.map((tool) => (
                    <Link
                      key={tool.id}
                      href={`/tools/${tool.id}`}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/50 text-xs font-bold font-cairo text-text-primary hover:text-brand-primary transition-colors"
                    >
                      <span className="w-6 h-6 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-3.5 h-3.5" />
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
                className={`space-y-2 ${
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
                <div className="flex flex-wrap items-center gap-2">
                  {recentTools.map((tool) => (
                    <Link
                      key={tool.id}
                      href={`/tools/${tool.id}`}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/50 text-xs font-bold font-cairo text-text-primary hover:text-brand-primary transition-colors"
                    >
                      <span className="w-6 h-6 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-3.5 h-3.5" />
                      </span>
                      <span>{tool.titleAr}</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div data-quick-strip="starter" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center justify-between lg:justify-start gap-2 shrink-0">
              <h2 className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-black font-cairo text-text-primary">
                <Sparkles className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                <span>الأكثر استخداماً</span>
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {starterTools.map(({ tool, shortLabel }) => (
                <Link
                  key={tool.id}
                  href={`/tools/${tool.id}`}
                  title={tool.titleAr}
                  className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/50 text-xs font-bold font-cairo text-text-primary hover:text-brand-primary transition-colors"
                >
                  <span className="w-6 h-6 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                    <ToolIcon name={tool.icon} className="w-3.5 h-3.5" />
                  </span>
                  <span>{shortLabel}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
