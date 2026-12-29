"use client";

import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';

export const RECENT_TOOLS_STORAGE_KEY = 'ri88_recent_tools_v1';
export const MAX_RECENT_TOOLS = 10;

export interface RecentToolEntry {
    slug: string;
    usedAt: number;
}

interface RecentToolsContextType {
    recentTools: RecentToolEntry[];
    recentSlugs: string[];
    recordTool: (slug: string) => void;
    clearRecentTools: () => void;
    isLoaded: boolean;
}

const RecentToolsContext = createContext<RecentToolsContextType | undefined>(undefined);

export function parseRecentTools(raw: string | null): RecentToolEntry[] {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];

        const deduped = new Map<string, RecentToolEntry>();
        for (const item of parsed) {
            if (!item || typeof item !== 'object') continue;
            const slug = typeof (item as { slug?: unknown }).slug === 'string'
                ? (item as { slug: string }).slug.trim()
                : '';
            const usedAt = typeof (item as { usedAt?: unknown }).usedAt === 'number' && Number.isFinite((item as { usedAt: number }).usedAt)
                ? (item as { usedAt: number }).usedAt
                : 0;
            if (!slug || usedAt <= 0) continue;

            const existing = deduped.get(slug);
            if (!existing || usedAt > existing.usedAt) {
                deduped.set(slug, { slug, usedAt });
            }
        }

        return Array.from(deduped.values())
            .sort((a, b) => b.usedAt - a.usedAt)
            .slice(0, MAX_RECENT_TOOLS);
    } catch {
        return [];
    }
}

export function upsertRecentTool(
    entries: RecentToolEntry[],
    slug: string,
    now: number = Date.now()
): RecentToolEntry[] {
    const trimmed = slug.trim();
    if (!trimmed) return entries.slice(0, MAX_RECENT_TOOLS);

    const filtered = entries.filter((entry) => entry.slug !== trimmed);
    return [{ slug: trimmed, usedAt: now }, ...filtered].slice(0, MAX_RECENT_TOOLS);
}

function readRecentStorage(): RecentToolEntry[] {
    if (typeof window === 'undefined') return [];
    try {
        return parseRecentTools(window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY));
    } catch {
        return [];
    }
}

function writeRecentStorage(entries: RecentToolEntry[]): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(RECENT_TOOLS_STORAGE_KEY, JSON.stringify(entries));
    } catch {
        // Ignore storage quota or private mode errors
    }
}

export function RecentToolsProvider({ children }: { children: React.ReactNode }) {
    const [recentTools, setRecentTools] = useState<RecentToolEntry[]>([]);
    const [isLoaded, setIsLoaded] = useState(false);

    useEffect(() => {
        setRecentTools(readRecentStorage());
        setIsLoaded(true);

        const handleStorage = (event: StorageEvent) => {
            if (event.key === RECENT_TOOLS_STORAGE_KEY) {
                setRecentTools(parseRecentTools(event.newValue));
            }
        };

        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);

    const recordTool = useCallback((slug: string) => {
        const trimmed = slug.trim();
        if (!trimmed) return;
        const next = upsertRecentTool(readRecentStorage(), trimmed);
        writeRecentStorage(next);
        setRecentTools(next);
    }, []);

    const clearRecentTools = useCallback(() => {
        if (typeof window !== 'undefined') {
            try {
                window.localStorage.removeItem(RECENT_TOOLS_STORAGE_KEY);
            } catch {
                // Ignore storage errors
            }
        }
        setRecentTools([]);
    }, []);

    const recentSlugs = useMemo(() => recentTools.map((entry) => entry.slug), [recentTools]);

    return (
        <RecentToolsContext.Provider value={{ recentTools, recentSlugs, recordTool, clearRecentTools, isLoaded }}>
            {children}
        </RecentToolsContext.Provider>
    );
}

export function useRecentTools() {
    const context = useContext(RecentToolsContext);
    if (!context) {
        throw new Error('useRecentTools must be used within a RecentToolsProvider');
    }
    return context;
}
