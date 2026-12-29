"use client";

import React, { useEffect, useState } from 'react';
import { Star, Share2, Check } from 'lucide-react';
import { toast } from 'sonner';
import type { Tool } from '@/data/tools';
import ToolRouter from '@/components/tools/ToolRouter';
import { useFavorites } from '@/context/FavoritesContext';
import { useRecentTools } from '@/context/RecentToolsContext';

interface ToolPageClientProps {
    tool: Tool;
}

export default function ToolPageClient({ tool }: ToolPageClientProps) {
    const { isFavorite, toggleFavorite } = useFavorites();
    const { recordTool } = useRecentTools();
    const [copied, setCopied] = useState(false);

    const fav = isFavorite(tool.id);

    // Record tool visit in localStorage recent history & strip redundant ?tool= from 308 redirect
    useEffect(() => {
        recordTool(tool.id);

        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            if (url.searchParams.has('tool')) {
                url.searchParams.delete('tool');
                const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
                window.history.replaceState(null, '', cleanUrl);
            }
        }
    }, [tool.id, recordTool]);

    const handleCopyLink = async () => {
        try {
            const url = `https://www.ri88.org/tools/${tool.id}`;
            await navigator.clipboard.writeText(url);
            setCopied(true);
            toast.success('تم نسخ رابط الأداة بنجاح');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('تعذر نسخ الرابط');
        }
    };

    return (
        <div className="space-y-6">
            {/* Quick Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2 text-xs font-bold font-cairo px-3 py-1.5 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary">
                    <span className="w-2 h-2 rounded-full bg-brand-primary" />
                    <span>تعمل محلياً في متصفحك • مجانية 100%</span>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => void toggleFavorite(tool.id, tool.titleAr)}
                        aria-pressed={fav}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold font-cairo transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${
                            fav
                                ? 'bg-amber-400/15 border-amber-400/40 text-amber-500'
                                : 'bg-surface-raised border-border-subtle text-text-muted hover:text-text-primary'
                        }`}
                    >
                        <Star className={`w-4 h-4 ${fav ? 'fill-amber-400' : ''}`} />
                        <span>{fav ? 'في المفضلة' : 'إضافة للمفضلة'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={handleCopyLink}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface-raised border border-border-subtle text-text-muted hover:text-brand-primary hover:border-brand-primary/40 text-xs font-bold font-cairo transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
                    >
                        {copied ? <Check className="w-4 h-4 text-brand-primary" /> : <Share2 className="w-4 h-4" />}
                        <span>{copied ? 'تم نسخ الرابط' : 'نسخ الرابط'}</span>
                    </button>
                </div>
            </div>

            {/* Generous Tool Workspace */}
            <div className="w-full">
                <ToolRouter tool={tool} />
            </div>
        </div>
    );
}
