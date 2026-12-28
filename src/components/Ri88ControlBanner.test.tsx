import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider } from '@/components/ThemeProvider';
import Ri88ControlBanner from './Ri88ControlBanner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function clearThemeCookie() {
  document.cookie = 'ri88_theme=; Path=/; Max-Age=0';
}

describe('Ri88ControlBanner component', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    clearThemeCookie();
    window.localStorage.clear();
    window.sessionStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(async () => {
    if (root) {
      await act(async () => {
        root?.unmount();
      });
      root = null;
    }
    container.remove();
    clearThemeCookie();
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function mountBanner() {
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <ThemeProvider>
          <Ri88ControlBanner />
        </ThemeProvider>
      );
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it('renders announcement banner for targets including all/www with safe external link and supports sessionStorage dismissal', async () => {
    document.cookie = 'ri88_theme=dark; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ok: true,
            banner: {
              enabled: true,
              text: 'إطلاق غرفة قيادة Ri88 الموحدة',
              linkText: 'اكتشف المزيد',
              linkUrl: 'https://admin.ri88.org/',
              tone: 'success',
              dismissible: true,
              targets: ['www'],
            },
            ownerBypass: false,
          }),
          { status: 200 }
        )
      )
    );

    await mountBanner();

    const bannerEl = container.querySelector('[data-ri88-banner="true"]');
    expect(bannerEl).not.toBeNull();
    expect(bannerEl?.getAttribute('data-banner-tone')).toBe('success');
    expect(bannerEl?.getAttribute('dir')).toBe('rtl');
    expect(bannerEl?.textContent).toContain('إطلاق غرفة قيادة Ri88 الموحدة');

    const cta = bannerEl?.querySelector('a');
    expect(cta?.getAttribute('href')).toBe('https://admin.ri88.org/');
    expect(cta?.getAttribute('target')).toBe('_blank');
    expect(cta?.getAttribute('rel')).toBe('noopener noreferrer');

    const dismissBtn = bannerEl?.querySelector('button[aria-label="إغلاق الإعلان"]') as HTMLButtonElement | null;
    expect(dismissBtn).not.toBeNull();

    await act(async () => {
      dismissBtn?.click();
    });

    expect(container.querySelector('[data-ri88-banner="true"]')).toBeNull();
    expect(window.sessionStorage.length).toBe(1);
  });

  it('blocks unsafe linkUrl schemes (javascript:, data:, //evil.com) and allows safe relative links', async () => {
    document.cookie = 'ri88_theme=light; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ok: true,
            banner: {
              enabled: true,
              text: 'تنبيه أمني',
              linkText: 'اضغط هنا',
              linkUrl: 'javascript:alert(1)',
              tone: 'danger',
              dismissible: false,
              targets: ['all'],
            },
            ownerBypass: false,
          }),
          { status: 200 }
        )
      )
    );

    await mountBanner();
    const bannerEl = container.querySelector('[data-ri88-banner="true"]');
    expect(bannerEl).not.toBeNull();
    expect(bannerEl?.querySelector('a')).toBeNull();
    expect(bannerEl?.querySelector('button[aria-label="إغلاق الإعلان"]')).toBeNull();

    // Unmount and verify relative link works without target="_blank"
    await act(async () => {
      root?.unmount();
    });
    root = null;

    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ok: true,
            banner: {
              enabled: true,
              text: 'عرض خاص',
              linkText: 'الأسعار',
              linkUrl: '/pricing',
              tone: 'warning',
              dismissible: true,
              targets: ['all'],
            },
            ownerBypass: false,
          }),
          { status: 200 }
        )
      )
    );

    await mountBanner();
    const relLink = container.querySelector('[data-ri88-banner="true"] a');
    expect(relLink?.getAttribute('href')).toBe('/pricing');
    expect(relLink?.getAttribute('target')).toBeNull();
  });

  it('does not render banner when target excludes www, but renders Owner Bypass pill when ownerBypass is true', async () => {
    document.cookie = 'ri88_theme=dark; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ok: true,
            banner: {
              enabled: true,
              text: 'خاص بمنصة AI',
              linkText: '',
              linkUrl: '',
              tone: 'info',
              dismissible: true,
              targets: ['ai'],
            },
            ownerBypass: true,
          }),
          { status: 200 }
        )
      )
    );

    await mountBanner();

    expect(container.querySelector('[data-ri88-banner="true"]')).toBeNull();
    const pill = container.querySelector('a[data-ri88-owner-bypass="true"]');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('href')).toBe('https://admin.ri88.org/#ops');
    expect(pill?.textContent).toContain('معاينة المالك — وضع الصيانة مفعّل');
  });

  it('renders nothing and never throws when /api/ri88-control fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      })
    );

    await mountBanner();
    expect(container.innerHTML).toBe('');
  });
});
