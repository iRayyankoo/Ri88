"use client";

import React, { createContext, useContext, useCallback, useSyncExternalStore } from 'react';
import { toast } from 'sonner';

export const FAVORITES_STORAGE_KEY = 'ri88_favorites';

interface FavoritesContextType {
    favorites: string[];
    isFavorite: (toolId: string) => boolean;
    toggleFavorite: (toolId: string, toolTitle?: string) => Promise<boolean>;
    isLoading: boolean;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

const EMPTY_FAVORITES: string[] = [];
const emptySubscribe = () => () => {};
const favoritesListeners = new Set<() => void>();
let cachedFavRaw: string | null | undefined = undefined;
let cachedFavSnapshot: string[] = EMPTY_FAVORITES;
let hasFavMemoryFallback = false;
let favMemoryFallback: string[] = EMPTY_FAVORITES;
let favFailedStorageRaw: string | null | undefined = undefined;
let favFailedStorageReadThrew = false;

function clearFavMemoryFallback(): void {
    hasFavMemoryFallback = false;
    favMemoryFallback = EMPTY_FAVORITES;
    favFailedStorageRaw = undefined;
    favFailedStorageReadThrew = false;
}

export function parseFavorites(raw: string | null): string[] {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const seen = new Set<string>();
        const result: string[] = [];
        for (const item of parsed) {
            if (typeof item === 'string') {
                const trimmed = item.trim();
                if (trimmed && !seen.has(trimmed)) {
                    seen.add(trimmed);
                    result.push(trimmed);
                }
            }
        }
        return result;
    } catch {
        return [];
    }
}

function getFavoritesSnapshot(): string[] {
    if (typeof window === 'undefined') return EMPTY_FAVORITES;
    if (hasFavMemoryFallback) {
        try {
            const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
            if (!favFailedStorageReadThrew && raw === favFailedStorageRaw) {
                return favMemoryFallback;
            }
            clearFavMemoryFallback();
            cachedFavRaw = raw;
            cachedFavSnapshot = parseFavorites(raw);
            return cachedFavSnapshot;
        } catch {
            return favMemoryFallback;
        }
    }
    try {
        const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
        if (raw !== cachedFavRaw) {
            cachedFavRaw = raw;
            cachedFavSnapshot = parseFavorites(raw);
        }
        return cachedFavSnapshot;
    } catch {
        return EMPTY_FAVORITES;
    }
}

function notifyFavoritesListeners(): void {
    favoritesListeners.forEach((listener) => listener());
}

function subscribeFavorites(callback: () => void): () => void {
    favoritesListeners.add(callback);
    const handleStorage = (event: StorageEvent) => {
        if (event.key === null || event.key === FAVORITES_STORAGE_KEY) {
            clearFavMemoryFallback();
            cachedFavRaw = undefined;
            callback();
        }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
        favoritesListeners.delete(callback);
        window.removeEventListener('storage', handleStorage);
    };
}

function commitLocalFavorites(items: string[]): void {
    if (typeof window === 'undefined') return;
    try {
        const serialized = JSON.stringify(items);
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, serialized);
        clearFavMemoryFallback();
        cachedFavRaw = serialized;
        cachedFavSnapshot = items;
    } catch {
        try {
            favFailedStorageRaw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
            favFailedStorageReadThrew = false;
        } catch {
            favFailedStorageRaw = undefined;
            favFailedStorageReadThrew = true;
        }
        hasFavMemoryFallback = true;
        favMemoryFallback = items;
        cachedFavSnapshot = items;
    }
    notifyFavoritesListeners();
}

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
    const favorites = useSyncExternalStore(subscribeFavorites, getFavoritesSnapshot, () => EMPTY_FAVORITES);
    const isLoading = useSyncExternalStore(emptySubscribe, () => false, () => true);

    const isFavorite = useCallback((toolId: string) => {
        return favorites.includes(toolId);
    }, [favorites]);

    const toggleFavorite = useCallback(async (toolId: string, toolTitle?: string): Promise<boolean> => {
        const normalizedId = toolId.trim();
        if (!normalizedId) return false;

        const current = getFavoritesSnapshot();
        const exists = current.includes(normalizedId);
        const willBeFav = !exists;
        const next = exists
            ? current.filter((id) => id !== normalizedId)
            : [...current, normalizedId];

        commitLocalFavorites(next);

        const name = toolTitle ? `"${toolTitle}"` : 'الأداة';
        if (willBeFav) {
            toast.success(`تمت إضافة ${name} إلى المفضلة ⭐`);
        } else {
            toast.info(`تمت إزالة ${name} من المفضلة`);
        }

        return willBeFav;
    }, []);

    return (
        <FavoritesContext.Provider value={{ favorites, isFavorite, toggleFavorite, isLoading }}>
            {children}
        </FavoritesContext.Provider>
    );
}

export const useFavorites = () => {
    const context = useContext(FavoritesContext);
    if (!context) {
        throw new Error('useFavorites must be used within a FavoritesProvider');
    }
    return context;
};
