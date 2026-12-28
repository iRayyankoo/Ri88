import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ThemeProvider } from '@/components/ThemeProvider';
import Ri88LiveHub, { normalizePlatforms } from './Ri88LiveHub';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MOCK_HUB_RESPONSE = {
  updatedAt: '2026-12-25T20:00:00.000Z',
  platforms: [
    {
      platform: 'ai',
      name: 'مدار التقنية',
      description: 'أخبار التقنية والذكاء الاصطناعي',
      accent: '#a73155',
      accentLight: '#a73155',
      accentDark: '#f3a4bd',
      url: 'https://ai.ri88.org/',
      total: 946,
      latest: [
        {
          title: 'إطلاق نموذج ذكاء اصطناعي جديد',
          summary: 'ملخص الخبر الأول في مدار التقنية',
          topic: 'الذكاء الاصطناعي',
          date: '2026-12-25',
          url: 'https://ai.ri88.org/read?story=1',
          image: 'https://ai.ri88.org/read/photo?id=1',
        },
        {
          title: 'تحديث أدوات المطورين',
          summary: 'ملخص الخبر الثاني',
          url: 'https://ai.ri88.org/read?story=2',
        },
      ],
    },
    {
      platform: 'marketing',
      name: 'وراء الحملة',
      description: 'أخبار التسويق والحملات الإعلانية',
      accent: '#08675d',
      accentLight: '#08675d',
      accentDark: '#72d0bd',
      url: 'https://marketing.ri88.org/',
      total: 623,
      latest: [
        {
          title: 'تحليل حملة تسويقية ناجحة',
          summary: 'قراءة معمقة لنتائج الحملة',
          topic: 'حملات',
          date: '2026-12-24',
          url: 'https://marketing.ri88.org/read?story=1',
          image: 'https://marketing.ri88.org/read/photo?id=1',
        },
      ],
    },
    {
      platform: 'cx',
      name: 'جهة العميل',
      description: 'الخدمة بعيون اللي يستخدمها',
      accent: '#65417e',
      accentLight: '#65417e',
      accentDark: '#d6b5f4',
      url: 'https://cx.ri88.org/',
      total: 464,
      latest: [
        {
          title: 'تجربة عميل متميزة في القطاع المالي',
          summary: 'كيف تحولت الرحلة الرقمية',
          topic: 'تجربة العميل',
          date: '2026-12-23',
          url: 'https://cx.ri88.org/stories/1',
        },
      ],
    },
    {
      platform: 'build',
      name: 'كيف انبنى؟',
      description: 'دراسات مشاريع رقمية وهندسة بناء',
      accent: '#245fa9',
      accentLight: '#245fa9',
      accentDark: '#9bc7ff',
      url: 'https://build.ri88.org/',
      total: 7,
      latest: [
        {
          title: 'بناء منصة حجز عالية التوافر',
          summary: 'قرارات معمارية وهندسية',
          topic: 'هندسة',
          date: '2026-12-22',
          url: 'https://build.ri88.org/studies/1',
        },
      ],
    },
    {
      platform: 'design',
      name: 'مختبر التصميم',
      description: 'أنظمة التصميم والمعاينات التفاعلية الحيّة',
      accent: '#0066d6',
      accentLight: '#0066d6',
      accentDark: '#61a7ff',
      url: 'https://design.ri88.org/home',
      total: 564,
      latest: [
        {
          title: 'نظام تصميم عصري للواجهات العربية',
          summary: 'توازن الألوان والطباعة',
          topic: 'أنظمة تصميم',
          date: '2026-12-21',
          url: 'https://design.ri88.org/home',
        },
      ],
    },
  ],
};

const LEGACY_HEXES = ['#2563eb', '#1f7a5c', '#9333ea', '#d97706', '#6366f1'];

function clearThemeCookie() {
  document.cookie = 'ri88_theme=; Path=/; Max-Age=0';
}

describe('Ri88LiveHub component', () => {
  let container: HTMLDivElement;
  let root: Root | null = null;

  beforeEach(() => {
    clearThemeCookie();
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-theme-preference');
    document.documentElement.classList.remove('light', 'dark');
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
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function mountHub() {
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <ThemeProvider>
          <Ri88LiveHub />
        </ThemeProvider>
      );
      await Promise.resolve();
      await Promise.resolve();
    });
  }

  it('renders all 5 platforms with official Light accents, Light SVG marks, total badges, and zero bg-surface-card', async () => {
    document.cookie = 'ri88_theme=light; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(MOCK_HUB_RESPONSE), { status: 200 }))
    );

    await mountHub();

    expect(container.textContent).toContain('إطلاق نموذج ذكاء اصطناعي جديد');

    const section = container.querySelector('section#platforms');
    expect(section).not.toBeNull();
    expect(section?.getAttribute('dir')).toBe('rtl');
    expect(container.querySelector('.bg-surface-card')).toBeNull();

    const cards = container.querySelectorAll('article[data-platform-card]');
    expect(cards).toHaveLength(5);

    const expectedLight: Record<string, { accent: string; svg: string; total: string }> = {
      ai: { accent: '#a73155', svg: '/ri88-app/assets/r8-ai.svg', total: '946 مقال' },
      marketing: { accent: '#08675d', svg: '/ri88-app/assets/r8-mkt.svg', total: '623 مقال' },
      cx: { accent: '#65417e', svg: '/ri88-app/assets/r8-cx.svg', total: '464 قصة' },
      build: { accent: '#245fa9', svg: '/ri88-app/assets/r8-build.svg', total: '7 دراسة' },
      design: { accent: '#0066d6', svg: '/ri88-app/assets/r8-lab.svg', total: '564 مصدر' },
    };

    for (const [key, expected] of Object.entries(expectedLight)) {
      const card = container.querySelector(`article[data-platform-card="${key}"]`);
      expect(card).not.toBeNull();
      expect(card?.getAttribute('data-accent')).toBe(expected.accent);
      const logo = card?.querySelector(`img[src="${expected.svg}"]`);
      expect(logo).not.toBeNull();
      expect(card?.textContent).toContain(expected.total);
    }

    const htmlLower = container.innerHTML.toLowerCase();
    for (const legacy of LEGACY_HEXES) {
      expect(htmlLower).not.toContain(legacy);
    }
  });

  it('switches to official Dark accents and r8-*-dark.svg marks when theme is dark', async () => {
    document.cookie = 'ri88_theme=dark; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(MOCK_HUB_RESPONSE), { status: 200 }))
    );

    await mountHub();

    expect(container.textContent).toContain('إطلاق نموذج ذكاء اصطناعي جديد');

    const expectedDark: Record<string, { accent: string; svg: string }> = {
      ai: { accent: '#f3a4bd', svg: '/ri88-app/assets/r8-ai-dark.svg' },
      marketing: { accent: '#72d0bd', svg: '/ri88-app/assets/r8-mkt-dark.svg' },
      cx: { accent: '#d6b5f4', svg: '/ri88-app/assets/r8-cx-dark.svg' },
      build: { accent: '#9bc7ff', svg: '/ri88-app/assets/r8-build-dark.svg' },
      design: { accent: '#61a7ff', svg: '/ri88-app/assets/r8-lab-dark.svg' },
    };

    for (const [key, expected] of Object.entries(expectedDark)) {
      const card = container.querySelector(`article[data-platform-card="${key}"]`);
      expect(card).not.toBeNull();
      expect(card?.getAttribute('data-accent')).toBe(expected.accent);
      const logo = card?.querySelector(`img[src="${expected.svg}"]`);
      expect(logo).not.toBeNull();
    }
  });

  it('renders graceful fallback descriptions and official accents when /api/ri88-hub fails', async () => {
    document.cookie = 'ri88_theme=light; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network unavailable');
      })
    );

    await mountHub();

    expect(container.textContent).toContain('أخبار التقنية والذكاء الاصطناعي');
    expect(container.querySelectorAll('article[data-platform-card]')).toHaveLength(5);
    expect(container.querySelector('a[href="/ri88-app/index.html"]')).not.toBeNull();
    expect(container.querySelector('article[data-platform-card="ai"]')?.getAttribute('data-accent')).toBe('#a73155');
  });

  it('applies portal.cards visibility, order, name, and description overrides from /api/ri88-control without changing canonical accents or URLs', async () => {
    document.cookie = 'ri88_theme=light; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url === '/api/ri88-control') {
          return new Response(
            JSON.stringify({
              ok: true,
              portal: {
                cards: {
                  ai: { visible: true, order: 4, name: '   ', description: 'وصف AI الجديد' },
                  marketing: { visible: false, order: 2, name: 'مخفي', description: 'مخفي' },
                  cx: { visible: true, order: 3, name: null, description: null },
                  build: { visible: true, order: 2, name: 'بناء مطوّر', description: '' },
                  design: { visible: true, order: 1, name: 'مختبر التصميم الحي', description: 'وصف التصميم' },
                },
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify(MOCK_HUB_RESPONSE), { status: 200 });
      })
    );

    await mountHub();

    const cards = Array.from(container.querySelectorAll('article[data-platform-card]'));
    expect(cards.map((c) => c.getAttribute('data-platform-card'))).toEqual([
      'design',
      'build',
      'cx',
      'ai',
    ]);
    expect(cards[0].textContent).toContain('مختبر التصميم الحي');
    expect(cards[0].getAttribute('data-accent')).toBe('#0066d6');
    expect(cards[1].textContent).toContain('بناء مطوّر');
    expect(cards[3].textContent).toContain('مدار التقنية');
  });

  it('renders clean empty state when all 5 portal cards are hidden', async () => {
    document.cookie = 'ri88_theme=light; Path=/';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input);
        if (url === '/api/ri88-control') {
          return new Response(
            JSON.stringify({
              ok: true,
              portal: {
                cards: {
                  ai: { visible: false, order: 1, name: null, description: null },
                  marketing: { visible: false, order: 2, name: null, description: null },
                  cx: { visible: false, order: 3, name: null, description: null },
                  build: { visible: false, order: 4, name: null, description: null },
                  design: { visible: false, order: 5, name: null, description: null },
                },
              },
            }),
            { status: 200 }
          );
        }
        return new Response(JSON.stringify({ updatedAt: '2026-12-28T00:00:00.000Z', platforms: [] }), {
          status: 200,
        });
      })
    );

    await mountHub();

    expect(container.querySelectorAll('article[data-platform-card]')).toHaveLength(0);
    expect(container.querySelector('[data-empty-platforms="true"]')).not.toBeNull();
  });

  it('normalizePlatforms falls back safely on malformed payloads and honors explicit overrides', () => {
    expect(normalizePlatforms(null)).toHaveLength(5);
    expect(normalizePlatforms([{ platform: 'unknown_key' }])).toHaveLength(5);
    expect(normalizePlatforms([])).toEqual([]);

    const overridden = normalizePlatforms(MOCK_HUB_RESPONSE.platforms, {
      ai: { visible: false },
      design: { visible: true, order: 1, name: 'تصميم مخصص', description: null },
    });
    expect(overridden).toHaveLength(4);
    expect(overridden[0].platform).toBe('design');
    expect(overridden[0].name).toBe('تصميم مخصص');
    expect(overridden[0].url).toBe('https://design.ri88.org/home');
  });

  it('ignores Object.prototype property names (toString, constructor, __proto__, valueOf) in normalizePlatforms', () => {
    const canonicalKeys = ['ai', 'marketing', 'cx', 'build', 'design'];
    for (const protoPayload of [
      [{ platform: 'toString' }],
      [{ platform: 'constructor', name: 'Injected', description: 'Bad' }],
      [{ platform: '__proto__' }],
      [{ platform: 'valueOf' }],
    ]) {
      const res = normalizePlatforms(protoPayload);
      expect(res.map((p) => p.platform)).toEqual(canonicalKeys);
      expect(res.every((p) => typeof p.url === 'string' && p.url.startsWith('https://'))).toBe(true);
    }

    const mixed = normalizePlatforms([{ platform: 'toString' }, MOCK_HUB_RESPONSE.platforms[0]]);
    expect(mixed.map((p) => p.platform)).toEqual(['ai']);
  });
});

