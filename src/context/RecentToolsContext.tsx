"use client";

import React, { createContext, useContext, useCallback, useMemo, useSyncExternalStore } from 'react';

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

const EMPTY_RECENT: RecentToolEntry[] = [];
const emptySubscribe = () => () => {};
const recentListeners = new Set<() => void>();
let cachedRecentRaw: string | null | undefined = undefined;
let cachedRecentSnapshot: RecentToolEntry[] = EMPTY_RECENT;
let hasRecentMemoryFallback = false;
let recentMemoryFallback: RecentToolEntry[] = EMPTY_RECENT;
let recentFailedStorageRaw: string | null | undefined = undefined;
let recentFailedStorageReadThrew = false;

function clearRecentMemoryFallback(): void {
    hasRecentMemoryFallback = false;
    recentMemoryFallback = EMPTY_RECENT;
    recentFailedStorageRaw = undefined;
    recentFailedStorageReadThrew = false;
}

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

function getRecentSnapshot(): RecentToolEntry[] {
    if (typeof window === 'undefined') return EMPTY_RECENT;
    if (hasRecentMemoryFallback) {
        try {
            const raw = window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY);
            if (!recentFailedStorageReadThrew && raw === recentFailedStorageRaw) {
                return recentMemoryFallback;
            }
            clearRecentMemoryFallback();
            cachedRecentRaw = raw;
            cachedRecentSnapshot = parseRecentTools(raw);
            return cachedRecentSnapshot;
        } catch {
            return recentMemoryFallback;
        }
    }
    try {
        const raw = window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY);
        if (raw !== cachedRecentRaw) {
            cachedRecentRaw = raw;
            cachedRecentSnapshot = parseRecentTools(raw);
        }
        return cachedRecentSnapshot;
    } catch {
        return EMPTY_RECENT;
    }
}

function notifyRecentListeners(): void {
    recentListeners.forEach((listener) => listener());
}

function subscribeRecent(callback: () => void): () => void {
    recentListeners.add(callback);
    const handleStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === RECENT_TOOLS_STORAGE_KEY) {
            clearRecentMemoryFallback();
            cachedRecentRaw = undefined;
            callback();
        }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
        recentListeners.delete(callback);
        window.removeEventListener('storage', handleStorage);
    };
}

function activateRecentMemoryFallback(next: RecentToolEntry[]): void {
    try {
        recentFailedStorageRaw = window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY);
        recentFailedStorageReadThrew = false;
    } catch {
        recentFailedStorageRaw = undefined;
        recentFailedStorageReadThrew = true;
    }
    hasRecentMemoryFallback = true;
    recentMemoryFallback = next;
    cachedRecentSnapshot = next;
}

function commitRecentStorage(entries: RecentToolEntry[]): void {
    if (typeof window === 'undefined') return;
    try {
        const serialized = JSON.stringify(entries);
        window.localStorage.setItem(RECENT_TOOLS_STORAGE_KEY, serialized);
        clearRecentMemoryFallback();
        cachedRecentRaw = serialized;
        cachedRecentSnapshot = entries;
    } catch {
        activateRecentMemoryFallback(entries);
    }
    notifyRecentListeners();
}

function clearRecentStorage(): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.removeItem(RECENT_TOOLS_STORAGE_KEY);
        clearRecentMemoryFallback();
        cachedRecentRaw = null;
        cachedRecentSnapshot = EMPTY_RECENT;
    } catch {
        activateRecentMemoryFallback(EMPTY_RECENT);
    }
    notifyRecentListeners();
}

export function RecentToolsProvider({ children }: { children: React.ReactNode }) {
    const recentTools = useSyncExternalStore(subscribeRecent, getRecentSnapshot, () => EMPTY_RECENT);
    const isLoaded = useSyncExternalStore(emptySubscribe, () => true, () => false);

    const recordTool = useCallback((slug: string) => {
        const trimmed = slug.trim();
        if (!trimmed) return;
        const next = upsertRecentTool(getRecentSnapshot(), trimmed);
        commitRecentStorage(next);
    }, []);

    const clearRecentTools = useCallback(() => {
        clearRecentStorage();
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
