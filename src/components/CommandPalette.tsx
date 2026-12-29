"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Search, CornerDownLeft, Clock, Star, Sparkles, X } from 'lucide-react';
import { tools, getCategoryById, getToolBySlug, type Tool } from '@/data/tools';
import { ToolIcon } from '@/components/tools/IconMap';
import { useFavorites } from '@/context/FavoritesContext';
import { useRecentTools } from '@/context/RecentToolsContext';
import { searchTools } from '@/components/Portal/search';

export interface CommandPaletteProps {
  onSelectTool?: (tool: Tool) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

interface PaletteGroup {
  id: string;
  label: string;
  icon: 'recent' | 'favorites' | 'featured' | 'results';
  items: Tool[];
}

export default function CommandPalette({
  onSelectTool,
  open: controlledOpen,
  onOpenChange,
}: CommandPaletteProps) {
  const router = useRouter();
  const { favorites } = useFavorites();
  const { recentSlugs } = useRecentTools();

  const isControlled = controlledOpen !== undefined;
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = isControlled ? controlledOpen : internalOpen;

  const isOpenRef = useRef(isOpen);
  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  const setOpen = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      const resolved = typeof next === 'function' ? next(isOpenRef.current) : next;
      if (!isControlled) {
        setInternalOpen(resolved);
      }
      onOpenChange?.(resolved);
    },
    [isControlled, onOpenChange]
  );

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const visibleTools = useMemo(() => tools.filter((t) => !t.hidden), []);

  // Build structured groups (Recent + Favorites + Featured when empty; Ranked results when searching)
  const groups = useMemo<PaletteGroup[]>(() => {
    const trimmed = query.trim();
    if (trimmed) {
      const matched = searchTools(trimmed, visibleTools).slice(0, 30);
      if (matched.length === 0) return [];
      return [
        {
          id: 'results',
          label: `نتائج البحث (${matched.length})`,
          icon: 'results',
          items: matched,
        },
      ];
    }

    const resultGroups: PaletteGroup[] = [];
    const seen = new Set<string>();

    const recentTools = recentSlugs
      .map((slug) => getToolBySlug(slug))
      .filter((t): t is Tool => Boolean(t && !t.hidden))
      .slice(0, 4);

    if (recentTools.length > 0) {
      recentTools.forEach((t) => seen.add(t.id));
      resultGroups.push({
        id: 'recent',
        label: 'المستخدمة مؤخراً',
        icon: 'recent',
        items: recentTools,
      });
    }

    const favoriteTools = favorites
      .map((slug) => getToolBySlug(slug))
      .filter((t): t is Tool => Boolean(t && !t.hidden))
      .slice(0, 4);

    if (favoriteTools.length > 0) {
      favoriteTools.forEach((t) => seen.add(t.id));
      resultGroups.push({
        id: 'favorites',
        label: 'المفضلة',
        icon: 'favorites',
        items: favoriteTools,
      });
    }

    const featuredTools = visibleTools
      .filter((t) => t.featured && !seen.has(t.id))
      .slice(0, 8);

    const popularFallback =
      featuredTools.length > 0
        ? featuredTools
        : visibleTools.filter((t) => !seen.has(t.id)).slice(0, 8);

    if (popularFallback.length > 0) {
      resultGroups.push({
        id: 'featured',
        label: 'أدوات مميزة',
        icon: 'featured',
        items: popularFallback,
      });
    }

    return resultGroups;
  }, [query, visibleTools, recentSlugs, favorites]);

  const flattenedItems = useMemo(() => {
    const items: Array<{ key: string; groupId: string; tool: Tool }> = [];
    for (const group of groups) {
      for (const tool of group.items) {
        items.push({ key: `${group.id}:${tool.id}`, groupId: group.id, tool });
      }
    }
    return items;
  }, [groups]);

  // Global keyboard shortcuts (Cmd+K / Ctrl+K with Arabic keyboard KeyK support, Escape)
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const isKShortcut =
        (e.metaKey || e.ctrlKey) &&
        (e.key.toLowerCase() === 'k' || e.code === 'KeyK');

      if (isKShortcut) {
        e.preventDefault();
        setOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape' && isOpenRef.current) {
        e.preventDefault();
        setOpen(false);
      }
    };

    const handleCustomOpen = () => {
      setOpen(true);
    };

    document.addEventListener('keydown', handleGlobalKeyDown);
    window.addEventListener('ri88:open-command-palette', handleCustomOpen);
    return () => {
      document.removeEventListener('keydown', handleGlobalKeyDown);
      window.removeEventListener('ri88:open-command-palette', handleCustomOpen);
    };
  }, [setOpen]);

  // Reset state & focus input when opened; lock body scroll cleanly
  useEffect(() => {
    if (!isOpen) return;

    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery('');
    setActiveIndex(0);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  // Keep activeIndex in bounds when filtered list changes
  const clampedActiveIndex =
    flattenedItems.length === 0 ? 0 : Math.min(activeIndex, flattenedItems.length - 1);

  // Scroll active item into view safely (guarded for JSDOM)
  useEffect(() => {
    if (!isOpen || flattenedItems.length === 0) return;
    const el = itemRefs.current[clampedActiveIndex];
    el?.scrollIntoView?.({ block: 'nearest' });
  }, [clampedActiveIndex, isOpen, flattenedItems.length]);

  const handleSelect = useCallback(
    (tool: Tool) => {
      if (onSelectTool) {
        onSelectTool(tool);
      } else {
        router.push(`/tools/${tool.id}`);
      }
      setOpen(false);
    },
    [onSelectTool, router, setOpen]
  );

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }

    if (flattenedItems.length === 0) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter') {
        e.preventDefault();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flattenedItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flattenedItems.length) % flattenedItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const current = flattenedItems[clampedActiveIndex];
      if (current) {
        handleSelect(current.tool);
      }
    }
  };

  if (!isOpen) return null;

  let runningIndex = 0;

  return (
    <div
      data-testid="command-palette-backdrop"
      className="fixed inset-0 z-[90] flex items-start justify-center bg-black/55 backdrop-blur-sm px-4 pt-[10vh] sm:pt-[12vh]"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setOpen(false);
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="البحث السريع في أدوات Ri88"
        className="w-full max-w-xl rounded-2xl bg-surface-raised border border-border-strong text-text-primary shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Search Header */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-border-subtle">
          <Search className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="ابحث عن أداة... مثال: زاتكا، نهاية الخدمة، دمج PDF، JSON"
            aria-label="ابحث عن أداة"
            aria-controls="ri88-command-listbox"
            className="flex-1 bg-transparent border-0 text-text-primary placeholder:text-text-muted text-sm sm:text-base font-cairo focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="مسح البحث"
              className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-inset transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="إغلاق البحث السريع"
            className="px-2 py-1 rounded-lg border border-border-subtle bg-surface-base text-[11px] font-mono font-semibold text-text-muted hover:text-text-primary transition-colors"
          >
            Esc
          </button>
        </div>

        {/* Results List */}
        <div
          id="ri88-command-listbox"
          role="listbox"
          aria-label="قائمة الأدوات المطابقة"
          className="max-h-[58vh] overflow-y-auto p-2 space-y-3"
        >
          {flattenedItems.length === 0 ? (
            <div className="py-10 px-6 text-center space-y-2">
              <p className="text-sm font-bold font-cairo text-text-primary">
                لا توجد أدوات مطابقة لـ «{query}»
              </p>
              <p className="text-xs text-text-muted font-cairo">
                جرّب البحث بكلمات مثل: زاتكا، زكاة، PDF، صور، باركود، أو JSON.
              </p>
            </div>
          ) : (
            groups.map((group) => {
              const GroupIcon =
                group.icon === 'recent'
                  ? Clock
                  : group.icon === 'favorites'
                  ? Star
                  : group.icon === 'featured'
                  ? Sparkles
                  : Search;

              return (
                <div key={group.id} data-palette-group={group.id} className="space-y-1">
                  <div className="px-3 pt-1 pb-1 flex items-center gap-1.5 text-[11px] font-bold font-cairo text-text-muted">
                    <GroupIcon className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                    <span>{group.label}</span>
                  </div>

                  {group.items.map((tool) => {
                    const itemIndex = runningIndex++;
                    const isActive = itemIndex === clampedActiveIndex;
                    const catMeta = getCategoryById(tool.cat);

                    return (
                      <button
                        key={`${group.id}:${tool.id}`}
                        ref={(el) => {
                          itemRefs.current[itemIndex] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isActive}
                        data-tool-id={tool.id}
                        onClick={() => handleSelect(tool)}
                        onMouseEnter={() => setActiveIndex(itemIndex)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-right transition-colors ${
                          isActive
                            ? 'bg-brand-primary/12 text-brand-primary'
                            : 'text-text-primary hover:bg-surface-base'
                        }`}
                      >
                        <span
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                            isActive
                              ? 'bg-brand-primary/15 border-brand-primary/30 text-brand-primary'
                              : 'bg-surface-base border-border-subtle text-brand-primary'
                          }`}
                        >
                          <ToolIcon name={tool.icon} className="w-4 h-4" />
                        </span>

                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-bold font-cairo truncate">
                            {tool.titleAr}
                          </span>
                          <span className="block text-xs text-text-muted font-cairo truncate">
                            {tool.descAr}
                          </span>
                        </span>

                        {catMeta && (
                          <span className="hidden sm:inline-block text-[11px] font-bold font-cairo px-2 py-0.5 rounded-md bg-surface-base border border-border-subtle text-text-muted shrink-0">
                            {catMeta.nameAr}
                          </span>
                        )}

                        {isActive && (
                          <CornerDownLeft className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-border-subtle bg-surface-base/70 flex items-center justify-between text-[11px] font-cairo text-text-muted">
          <span>↑↓ للتنقل · Enter للفتح · Esc للإغلاق</span>
          <span className="font-mono" dir="ltr">
            ⌘K / Ctrl+K
          </span>
        </div>
      </div>
    </div>
  );
}
