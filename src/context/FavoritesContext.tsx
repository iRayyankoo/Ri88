"use client";

import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { toast } from 'sonner';

export const FAVORITES_STORAGE_KEY = 'ri88_favorites';

interface FavoritesContextType {
    favorites: string[];
    isFavorite: (toolId: string) => boolean;
    toggleFavorite: (toolId: string, toolTitle?: string) => Promise<boolean>;
    isLoading: boolean;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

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

function readLocalFavorites(): string[] {
    if (typeof window === 'undefined') return [];
    try {
        return parseFavorites(window.localStorage.getItem(FAVORITES_STORAGE_KEY));
    } catch {
        return [];
    }
}

function writeLocalFavorites(items: string[]): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(items));
    } catch {
        // Ignore storage quota or private mode errors
    }
}

export function FavoritesProvider({ children }: { children: React.ReactNode }) {
    const [favorites, setFavorites] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        setFavorites(readLocalFavorites());
        setIsLoading(false);

        const handleStorage = (event: StorageEvent) => {
            if (event.key === FAVORITES_STORAGE_KEY) {
                setFavorites(parseFavorites(event.newValue));
            }
        };

        window.addEventListener('storage', handleStorage);
        return () => window.removeEventListener('storage', handleStorage);
    }, []);

    const isFavorite = useCallback((toolId: string) => {
        return favorites.includes(toolId);
    }, [favorites]);

    const toggleFavorite = useCallback(async (toolId: string, toolTitle?: string): Promise<boolean> => {
        const normalizedId = toolId.trim();
        if (!normalizedId) return false;

        const current = readLocalFavorites();
        const exists = current.includes(normalizedId);
        const willBeFav = !exists;
        const next = exists
            ? current.filter((id) => id !== normalizedId)
            : [...current, normalizedId];

        writeLocalFavorites(next);
        setFavorites(next);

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
