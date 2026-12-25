"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

export type Theme = 'dark' | 'light';
export type ThemePreference = 'light' | 'dark' | 'system';
export type Accent = 'teal' | 'cobalt' | 'gold' | 'violet';

interface ThemeContextType {
    theme: Theme;
    setTheme: (theme: Theme) => void;
    toggleTheme: () => void;
    accent: Accent;
    setAccent: (accent: Accent) => void;
    themePreference: ThemePreference;
    setThemePreference: (preference: ThemePreference) => void;
}

const VALID_THEMES: readonly Theme[] = ['dark', 'light'];
const VALID_PREFERENCES: readonly ThemePreference[] = ['light', 'dark', 'system'];
const VALID_ACCENTS: readonly Accent[] = ['teal', 'cobalt', 'gold', 'violet'];

function isValidTheme(value: unknown): value is Theme {
    return typeof value === 'string' && (VALID_THEMES as readonly string[]).includes(value);
}

function isValidThemePreference(value: unknown): value is ThemePreference {
    return typeof value === 'string' && (VALID_PREFERENCES as readonly string[]).includes(value);
}

function isValidAccent(value: unknown): value is Accent {
    return typeof value === 'string' && (VALID_ACCENTS as readonly string[]).includes(value);
}

export function parseRi88ThemeCookie(cookieStr: string): ThemePreference | null {
    if (typeof cookieStr !== 'string' || !cookieStr) return null;
    const parts = cookieStr.split(';');
    for (let i = 0; i < parts.length; i++) {
        const entry = parts[i].trim();
        if (entry.indexOf('ri88_theme=') === 0) {
            const raw = entry.slice('ri88_theme='.length);
            try {
                const decoded = decodeURIComponent(raw).trim();
                if (isValidThemePreference(decoded)) return decoded;
            } catch {
                return null;
            }
            return null;
        }
    }
    return null;
}

export function buildRi88ThemeCookie(pref: ThemePreference, hostname?: string): string {
    const safePref: ThemePreference = isValidThemePreference(pref) ? pref : 'system';
    const host =
        typeof hostname === 'string'
            ? hostname
            : typeof window !== 'undefined' && window.location && typeof window.location.hostname === 'string'
                ? window.location.hostname
                : '';
    const domainAttr = host === 'ri88.info' || host.endsWith('.ri88.info') ? '; Domain=.ri88.info' : '';
    return `ri88_theme=${encodeURIComponent(safePref)}; Path=/; Max-Age=31536000; SameSite=Lax${domainAttr}`;
}

function readRi88ThemeCookie(): ThemePreference | null {
    if (typeof document === 'undefined' || typeof document.cookie !== 'string') return null;
    return parseRi88ThemeCookie(document.cookie);
}

function writeRi88ThemeCookie(pref: ThemePreference): void {
    if (typeof document === 'undefined' || typeof document.cookie !== 'string') return;
    if (!isValidThemePreference(pref)) return;
    document.cookie = buildRi88ThemeCookie(pref);
}

function safeReadStorage(key: string): string | null {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function safeWriteStorage(key: string, value: string): void {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.setItem(key, value);
    } catch {
        // Ignore storage quota or private browsing errors
    }
}

function safeRemoveStorage(key: string): void {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return;
        window.localStorage.removeItem(key);
    } catch {
        // Ignore storage errors
    }
}

function getSystemTheme(): Theme {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
}

export function resolveThemeState(): { preference: ThemePreference; resolved: Theme } {
    const cookiePref = readRi88ThemeCookie();
    if (cookiePref) {
        return {
            preference: cookiePref,
            resolved: cookiePref === 'system' ? getSystemTheme() : cookiePref,
        };
    }

    const storedTheme = safeReadStorage('theme');
    if (isValidTheme(storedTheme)) {
        return {
            preference: storedTheme,
            resolved: storedTheme,
        };
    }

    return {
        preference: 'system',
        resolved: getSystemTheme(),
    };
}

function applyResolvedThemeToDOM(resolved: Theme, preference: ThemePreference): void {
    if (typeof document === 'undefined' || !document.documentElement) return;
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.themePreference = preference;
    root.classList.toggle('light', resolved === 'light');
    root.classList.toggle('dark', resolved === 'dark');
    root.style.colorScheme = resolved;
}

function applyAccentToDOM(accent: Accent): void {
    if (typeof document === 'undefined' || !document.documentElement) return;
    document.documentElement.setAttribute('data-accent', accent);
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const [theme, setThemeState] = useState<Theme>('dark');
    const [themePreference, setThemePreferenceState] = useState<ThemePreference>('system');
    const [accent, setAccentState] = useState<Accent>('teal');
    const preferenceRef = useRef<ThemePreference>('system');

    useEffect(() => {
        const cookiePref = readRi88ThemeCookie();
        const storedThemeRaw = safeReadStorage('theme');
        const storedTheme = isValidTheme(storedThemeRaw) ? storedThemeRaw : null;
        const { preference, resolved } = resolveThemeState();

        const storedAccentRaw = safeReadStorage('accent');
        const resolvedAccent: Accent = isValidAccent(storedAccentRaw) ? storedAccentRaw : 'teal';

        if (cookiePref === 'light' || cookiePref === 'dark') {
            safeWriteStorage('theme', cookiePref);
        } else if (!cookiePref && storedTheme) {
            writeRi88ThemeCookie(storedTheme);
        }

        preferenceRef.current = preference;
        applyResolvedThemeToDOM(resolved, preference);
        applyAccentToDOM(resolvedAccent);

        // eslint-disable-next-line react-hooks/set-state-in-effect
        setThemeState(resolved);
        setThemePreferenceState(preference);
        setAccentState(resolvedAccent);

        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
            return;
        }

        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const onMediaChange = () => {
            if (preferenceRef.current !== 'system') return;
            const nextResolved: Theme = media.matches ? 'dark' : 'light';
            applyResolvedThemeToDOM(nextResolved, 'system');
            setThemeState(nextResolved);
        };

        if (typeof media.addEventListener === 'function') {
            media.addEventListener('change', onMediaChange);
            return () => media.removeEventListener('change', onMediaChange);
        }
        if (typeof media.addListener === 'function') {
            media.addListener(onMediaChange);
            return () => media.removeListener(onMediaChange);
        }
    }, []);

    const handleSetTheme = (newTheme: Theme) => {
        if (!isValidTheme(newTheme)) return;
        preferenceRef.current = newTheme;
        setThemeState(newTheme);
        setThemePreferenceState(newTheme);
        safeWriteStorage('theme', newTheme);
        writeRi88ThemeCookie(newTheme);
        applyResolvedThemeToDOM(newTheme, newTheme);
    };

    const handleSetThemePreference = (newPreference: ThemePreference) => {
        if (!isValidThemePreference(newPreference)) return;
        const nextResolved: Theme = newPreference === 'system' ? getSystemTheme() : newPreference;
        preferenceRef.current = newPreference;
        setThemeState(nextResolved);
        setThemePreferenceState(newPreference);
        if (newPreference === 'system') {
            safeRemoveStorage('theme');
        } else {
            safeWriteStorage('theme', newPreference);
        }
        writeRi88ThemeCookie(newPreference);
        applyResolvedThemeToDOM(nextResolved, newPreference);
    };

    const handleSetAccent = (newAccent: Accent) => {
        if (!isValidAccent(newAccent)) return;
        setAccentState(newAccent);
        safeWriteStorage('accent', newAccent);
        applyAccentToDOM(newAccent);
    };

    const toggleTheme = () => {
        const nextTheme: Theme = theme === 'dark' ? 'light' : 'dark';
        handleSetTheme(nextTheme);
    };

    return (
        <ThemeContext.Provider
            value={{
                theme,
                setTheme: handleSetTheme,
                toggleTheme,
                accent,
                setAccent: handleSetAccent,
                themePreference,
                setThemePreference: handleSetThemePreference,
            }}
        >
            {children}
        </ThemeContext.Provider>
    );
}

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (context === undefined) {
        throw new Error('useTheme must be used within a ThemeProvider');
    }
    return context;
};
