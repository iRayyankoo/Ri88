import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ThemeProvider,
  useTheme,
  parseRi88ThemeCookie,
  buildRi88ThemeCookie,
  resolveThemeState,
} from './ThemeProvider';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function clearThemeCookie() {
  document.cookie = 'ri88_theme=; Path=/; Max-Age=0';
}

function createMockMatchMedia(initialDark: boolean) {
  let matches = initialDark;
  const listeners = new Set<() => void>();
  const mql = {
    get matches() {
      return matches;
    },
    media: '(prefers-color-scheme: dark)',
    onchange: null,
    addEventListener: vi.fn((event: string, cb: () => void) => {
      if (event === 'change') listeners.add(cb);
    }),
    removeEventListener: vi.fn((event: string, cb: () => void) => {
      if (event === 'change') listeners.delete(cb);
    }),
    addListener: vi.fn((cb: () => void) => listeners.add(cb)),
    removeListener: vi.fn((cb: () => void) => listeners.delete(cb)),
    dispatchEvent: vi.fn(),
  };

  return {
    matchMedia: vi.fn(() => mql),
    setDark(nextDark: boolean) {
      matches = nextDark;
      listeners.forEach((cb) => cb());
    },
  };
}

function ThemeConsumer() {
  const { theme, themePreference, accent, setTheme, toggleTheme, setAccent, setThemePreference } =
    useTheme();
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="pref">{themePreference}</span>
      <span data-testid="accent">{accent}</span>
      <button data-testid="btn-light" onClick={() => setTheme('light')}>set-light</button>
      <button data-testid="btn-dark" onClick={() => setTheme('dark')}>set-dark</button>
      <button data-testid="btn-toggle" onClick={() => toggleTheme()}>toggle</button>
      <button data-testid="btn-cobalt" onClick={() => setAccent('cobalt')}>set-cobalt</button>
      <button data-testid="btn-system" onClick={() => setThemePreference('system')}>set-system</button>
    </div>
  );
}

function extractLayoutThemeInitScript(): string {
  const layoutPath = path.resolve(process.cwd(), 'src/app/layout.tsx');
  const source = fs.readFileSync(layoutPath, 'utf8');
  const match = source.match(/id="ri88-theme-init"[\s\S]*?__html:\s*`([\s\S]*?)`/);
  if (!match) {
    throw new Error('Could not find #ri88-theme-init inline script in src/app/layout.tsx');
  }
  return match[1];
}

describe('ThemeProvider & Contract #1 cross-domain ri88_theme sync', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    clearThemeCookie();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-preference');
    document.documentElement.removeAttribute('data-accent');
    document.documentElement.classList.remove('light', 'dark');
    document.documentElement.style.colorScheme = '';
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    if (root) {
      act(() => {
        root?.unmount();
      });
      root = null;
    }
    container.remove();
    clearThemeCookie();
    window.localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function mountConsumer() {
    root = createRoot(container);
    act(() => {
      root?.render(
        <ThemeProvider>
          <ThemeConsumer />
        </ThemeProvider>
      );
    });
  }

  function byTestId(id: string): HTMLElement {
    const el = container.querySelector<HTMLElement>(`[data-testid="${id}"]`);
    if (!el) throw new Error(`Missing testid: ${id}`);
    return el;
  }

  it('parses valid ri88_theme cookies and rejects invalid, malformed, or XSS values', () => {
    expect(parseRi88ThemeCookie('foo=1; ri88_theme=light; bar=2')).toBe('light');
    expect(parseRi88ThemeCookie('ri88_theme=dark')).toBe('dark');
    expect(parseRi88ThemeCookie('ri88_theme=system')).toBe('system');
    expect(parseRi88ThemeCookie('fake_ri88_theme=light')).toBeNull();
    expect(parseRi88ThemeCookie('ri88_theme=invalid')).toBeNull();
    expect(parseRi88ThemeCookie('ri88_theme=hacked"><script>window.__xss=1</script>')).toBeNull();
    expect(parseRi88ThemeCookie('ri88_theme=%E0%A4%A')).toBeNull();
    expect(parseRi88ThemeCookie('')).toBeNull();
  });

  it('scopes buildRi88ThemeCookie Domain=.ri88.info ONLY on ri88.info and *.ri88.info', () => {
    expect(buildRi88ThemeCookie('light', 'ri88.info')).toBe(
      'ri88_theme=light; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.ri88.info'
    );
    expect(buildRi88ThemeCookie('dark', 'www.ri88.info')).toBe(
      'ri88_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.ri88.info'
    );
    expect(buildRi88ThemeCookie('system', 'ai.ri88.info')).toBe(
      'ri88_theme=system; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.ri88.info'
    );
    expect(buildRi88ThemeCookie('light', 'localhost')).toBe(
      'ri88_theme=light; Path=/; Max-Age=31536000; SameSite=Lax'
    );
    expect(buildRi88ThemeCookie('dark', '127.0.0.1')).toBe(
      'ri88_theme=dark; Path=/; Max-Age=31536000; SameSite=Lax'
    );
    expect(buildRi88ThemeCookie('light', 'evilri88.info')).toBe(
      'ri88_theme=light; Path=/; Max-Age=31536000; SameSite=Lax'
    );
  });

  it('enforces priority: ri88_theme cookie > localStorage["theme"] > system prefers-color-scheme', () => {
    const mm = createMockMatchMedia(true);
    vi.stubGlobal('matchMedia', mm.matchMedia);

    window.localStorage.setItem('theme', 'dark');
    document.cookie = 'ri88_theme=light; Path=/';
    expect(resolveThemeState()).toEqual({ preference: 'light', resolved: 'light' });

    clearThemeCookie();
    expect(resolveThemeState()).toEqual({ preference: 'dark', resolved: 'dark' });

    window.localStorage.clear();
    expect(resolveThemeState()).toEqual({ preference: 'system', resolved: 'dark' });

    document.cookie = 'ri88_theme=hacked"><script>alert(1)</script>; Path=/';
    window.localStorage.setItem('theme', 'light');
    expect(resolveThemeState()).toEqual({ preference: 'light', resolved: 'light' });
  });

  it('mirrors cookie to localStorage, backfills cookie from localStorage, and updates cookie + DOM on setTheme/toggleTheme', () => {
    const mm = createMockMatchMedia(false);
    vi.stubGlobal('matchMedia', mm.matchMedia);

    document.cookie = 'ri88_theme=light; Path=/';
    mountConsumer();

    expect(byTestId('theme').textContent).toBe('light');
    expect(byTestId('pref').textContent).toBe('light');
    expect(window.localStorage.getItem('theme')).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.themePreference).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('light');

    act(() => {
      byTestId('btn-toggle').click();
    });

    expect(byTestId('theme').textContent).toBe('dark');
    expect(byTestId('pref').textContent).toBe('dark');
    expect(window.localStorage.getItem('theme')).toBe('dark');
    expect(parseRi88ThemeCookie(document.cookie)).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('backfills ri88_theme cookie from localStorage["theme"] when cookie is absent', () => {
    const mm = createMockMatchMedia(false);
    vi.stubGlobal('matchMedia', mm.matchMedia);

    window.localStorage.setItem('theme', 'dark');
    mountConsumer();

    expect(byTestId('theme').textContent).toBe('dark');
    expect(byTestId('pref').textContent).toBe('dark');
    expect(parseRi88ThemeCookie(document.cookie)).toBe('dark');
  });

  it('reacts to OS prefers-color-scheme changes ONLY in system mode and preserves decoupled accent', () => {
    const mm = createMockMatchMedia(false);
    vi.stubGlobal('matchMedia', mm.matchMedia);

    mountConsumer();

    expect(byTestId('theme').textContent).toBe('light');
    expect(byTestId('pref').textContent).toBe('system');

    act(() => {
      mm.setDark(true);
    });
    expect(byTestId('theme').textContent).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.dataset.themePreference).toBe('system');

    // Switching accent should not alter theme or preference
    act(() => {
      byTestId('btn-cobalt').click();
    });
    expect(byTestId('accent').textContent).toBe('cobalt');
    expect(document.documentElement.getAttribute('data-accent')).toBe('cobalt');
    expect(document.documentElement.dataset.theme).toBe('dark');

    // Explicit user choice locks preference so subsequent OS changes are ignored
    act(() => {
      byTestId('btn-light').click();
    });
    expect(byTestId('theme').textContent).toBe('light');
    expect(byTestId('pref').textContent).toBe('light');

    act(() => {
      mm.setDark(true);
    });
    expect(byTestId('theme').textContent).toBe('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('executes layout.tsx #ri88-theme-init script safely in jsdom and in Node vm without document.cookie or matchMedia', () => {
    const script = extractLayoutThemeInitScript();

    // 1) Execute in jsdom with ri88_theme=light cookie
    document.cookie = 'ri88_theme=light; Path=/';
    window.localStorage.setItem('accent', 'gold');
    new Function(script)();
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.documentElement.dataset.themePreference).toBe('light');
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(document.documentElement.getAttribute('data-accent')).toBe('gold');

    // 2) Execute in isolated Node vm where document.cookie and window.matchMedia are absent
    const classes = new Set<string>();
    const attrs = new Map<string, string>();
    const fakeRoot = {
      dataset: {} as Record<string, string>,
      style: { colorScheme: '' },
      classList: {
        toggle: (cls: string, force?: boolean) => {
          if (force) classes.add(cls);
          else classes.delete(cls);
        },
      },
      setAttribute: (k: string, v: string) => attrs.set(k, v),
    };
    const sandbox = {
      document: { documentElement: fakeRoot },
      window: {},
    };
    expect(() => vm.runInNewContext(script, sandbox)).not.toThrow();
    expect(fakeRoot.dataset.theme).toBe('light');
    expect(fakeRoot.dataset.themePreference).toBe('system');
    expect(classes.has('light')).toBe(true);
    expect(fakeRoot.style.colorScheme).toBe('light');
  });
});
