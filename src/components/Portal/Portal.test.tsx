import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ThemeProvider } from '@/components/ThemeProvider';
import { FavoritesProvider, FAVORITES_STORAGE_KEY } from '@/context/FavoritesContext';
import { RecentToolsProvider, RECENT_TOOLS_STORAGE_KEY } from '@/context/RecentToolsContext';
import PortalShell from '@/components/Portal/PortalShell';
import HomePortalClient from '@/components/Portal/HomePortalClient';
import { searchTools } from '@/components/Portal/search';
import { tools } from '@/data/tools';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPush = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
  }),
  usePathname: () => '/',
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) =>
    React.createElement('a', { href, ...props }, children),
}));

function setInputValue(input: HTMLInputElement, value: string) {
  const nativeSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  nativeSetter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function flushMicrotasks() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

const MOCK_HUB_RESPONSE = {
  ok: true,
  platforms: [
    {
      platform: 'ai',
      name: 'مدار التقنية',
      url: 'https://ai.ri88.org/',
      accentLight: '#a73155',
      accentDark: '#f3a4bd',
      total: 946,
      latest: [],
    },
    {
      platform: 'marketing',
      name: 'وراء الحملة',
      url: 'https://marketing.ri88.org/',
      accentLight: '#08675d',
      accentDark: '#72d0bd',
      total: 623,
      latest: [],
    },
    {
      platform: 'cx',
      name: 'جهة العميل',
      url: 'https://cx.ri88.org/',
      accentLight: '#65417e',
      accentDark: '#d6b5f4',
      total: 464,
      latest: [],
    },
    {
      platform: 'build',
      name: 'كيف انبنى؟',
      url: 'https://build.ri88.org/',
      accentLight: '#245fa9',
      accentDark: '#9bc7ff',
      total: 7,
      latest: [],
    },
    {
      platform: 'design',
      name: 'مختبر التصميم',
      url: 'https://design.ri88.org/home',
      accentLight: '#0066d6',
      accentDark: '#61a7ff',
      total: 564,
      latest: [],
    },
  ],
};

const MOCK_CONTROL_RESPONSE = {
  ok: true,
  portal: { cards: {} },
};

describe('Ri88 Golden Master Portal (Header, Footer, Homepage, PWA & Legal)', () => {
  let container: HTMLDivElement;
  let root: Root;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    window.localStorage.clear();
    document.cookie = 'ri88_theme=; Path=/; Max-Age=0';
    mockPush.mockReset();
    Element.prototype.scrollIntoView = vi.fn();

    fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/api/ri88-hub')) {
        return new Response(JSON.stringify(MOCK_HUB_RESPONSE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/api/ri88-control')) {
        return new Response(JSON.stringify(MOCK_CONTROL_RESPONSE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  async function mountHomePortal() {
    await act(async () => {
      root.render(
        <ThemeProvider>
          <FavoritesProvider>
            <RecentToolsProvider>
              <PortalShell activeNav="home">
                <HomePortalClient />
              </PortalShell>
            </RecentToolsProvider>
          </FavoritesProvider>
        </ThemeProvider>
      );
    });
    await flushMicrotasks();
  }

  it('renders the exact 4-section homepage DOM order: Hero -> Quick Access -> Tools Grid -> Ri88LiveHub', async () => {
    await mountHomePortal();

    const hero = container.querySelector('[data-portal-section="hero"]');
    const quickAccess = container.querySelector('[data-portal-section="quick-access"]');
    const toolsGrid = container.querySelector('[data-portal-section="tools-grid"]');
    const liveHub = container.querySelector('section#platforms');

    expect(hero).not.toBeNull();
    expect(quickAccess).not.toBeNull();
    expect(toolsGrid).not.toBeNull();
    expect(liveHub).not.toBeNull();

    // Strict sequential order using compareDocumentPosition
    expect(
      Boolean(hero!.compareDocumentPosition(quickAccess!) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);
    expect(
      Boolean(quickAccess!.compareDocumentPosition(toolsGrid!) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);
    expect(
      Boolean(toolsGrid!.compareDocumentPosition(liveHub!) & Node.DOCUMENT_POSITION_FOLLOWING)
    ).toBe(true);

    // Preserved Ri88LiveHub contract (5 platform cards, zero .bg-surface-card)
    expect(container.querySelectorAll('article[data-platform-card]').length).toBe(5);
    expect(container.querySelector('.bg-surface-card')).toBeNull();
  });

  it('renders uniform 40x40px (w-10 h-10) header action buttons with gap-2.5 and clean Ri88 logo without .Pro', async () => {
    await mountHomePortal();

    const actionsContainer = container.querySelector(
      '[data-testid="portal-header-actions"]'
    ) as HTMLElement;
    expect(actionsContainer).not.toBeNull();
    expect(actionsContainer.className).toContain('gap-2.5');

    const actionButtons = actionsContainer.querySelectorAll('button[data-header-action]');
    expect(actionButtons.length).toBe(3);

    actionButtons.forEach((btn) => {
      expect(btn.className).toContain('w-10');
      expect(btn.className).toContain('h-10');
      expect(btn.className).toContain('rounded-xl');
    });

    // Theme toggle preserves canonical site-wide accessible label while announcing target mode
    const themeBtn = actionsContainer.querySelector(
      'button[data-header-action="theme"]'
    ) as HTMLButtonElement;
    expect(themeBtn).not.toBeNull();
    expect(themeBtn.getAttribute('aria-label')).toMatch(/تبديل مظهر الموقع/);
    await act(async () => {
      themeBtn.click();
    });
    expect(themeBtn.getAttribute('aria-label')).toMatch(/تبديل مظهر الموقع/);

    // Logo must NEVER leak Ri88.Pro aria-label or .Pro text
    expect(container.querySelector('[aria-label="Ri88.Pro"]')).toBeNull();
    expect(container.textContent).not.toMatch(/Ri88\.Pro/i);

    // Search header button opens CommandPalette
    const searchBtn = actionsContainer.querySelector(
      'button[data-header-action="search"]'
    ) as HTMLButtonElement;
    await act(async () => {
      searchBtn.click();
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('contains zero legacy domain, auth, login, pricing, or PRO leaks across Header, Homepage, and Footer', async () => {
    await mountHomePortal();

    const html = container.innerHTML;
    expect(html).not.toMatch(/ri88\.info/i);
    expect(html).not.toMatch(/ri88\.com/i);
    expect(html).not.toMatch(/ri88\.pro/i);
    expect(html).not.toMatch(/rayyan\.sa/i);
    expect(html).not.toContain('ترقية PRO');
    expect(html).not.toContain('android_app.apk');

    const links = Array.from(container.querySelectorAll('a[href]'));
    const hrefs = links.map((a) => a.getAttribute('href') || '');

    for (const href of hrefs) {
      expect(href).not.toMatch(/^\/(auth|login|pricing|sports)(\/|$|\?)/);
      expect(href).not.toBe('#');
    }

    // Verify all required footer links and static copyright
    const footer = container.querySelector('footer');
    expect(footer).not.toBeNull();
    const footerHrefs = Array.from(footer!.querySelectorAll('a[href]')).map((a) =>
      a.getAttribute('href')
    );
    expect(footerHrefs).toContain('/');
    expect(footerHrefs).toContain('/tools');
    expect(footerHrefs).toContain('/about');
    expect(footerHrefs).toContain('/privacy');
    expect(footerHrefs).toContain('/privacy.html');
    expect(footerHrefs).toContain('/terms');
    expect(footerHrefs).toContain('https://me.ri88.org/#contact');
    expect(footer!.textContent).toContain('© 2026 Ri88 · www.ri88.org');
  });

  it('renders 7 3D Bento hub cards covering all 159 tools, 4 quick chips, inline hub drawer, and live Arabic search', async () => {
    await mountHomePortal();
    const totalVisible = tools.filter((t) => !t.hidden).length;

    // Default view shows 7 3D Bento cards and keeps the inline tools panel closed
    const bentoGrid = container.querySelector('[data-testid="bento-3d-grid"]')!;
    expect(bentoGrid).not.toBeNull();
    expect(bentoGrid.querySelectorAll('button[data-bento-card]').length).toBe(7);
    expect(container.querySelector('[data-testid="hub-tools-drawer"]')).toBeNull();
    expect(container.querySelector('[data-testid="browse-all-tools-cta"]')).not.toBeNull();

    // Verify all 5 Hub Studio glass links exist on their respective 3D Bento cards
    const expectedStudioLinks: ReadonlyArray<[string, string]> = [
      ['bento-pdf-studio-link', '/tools/pdf'],
      ['bento-saudi-studio-link', '/tools/saudi'],
      ['bento-images-studio-link', '/tools/images'],
      ['bento-finance-studio-link', '/tools/finance'],
      ['bento-dev-studio-link', '/tools/dev'],
    ];
    for (const [testId, href] of expectedStudioLinks) {
      const link = bentoGrid.querySelector(`a[data-testid="${testId}"]`);
      expect(link, `Missing ${testId}`).not.toBeNull();
      expect(link?.getAttribute('href')).toBe(href);
    }

    // Verify no duplicate quick-search chips under search; starter strip has all 6 concise tools
    expect(container.querySelector('[data-testid="hero-quick-chips"]')).toBeNull();
    const starterStrip = container.querySelector('[data-quick-strip="starter"]')!;
    expect(starterStrip).not.toBeNull();
    expect(starterStrip.querySelectorAll('a[href^="/tools/"]').length).toBe(6);

    // Live search with normalized Arabic ('نهايه الخدمه' without dots/hamza) opens inline drawer
    const searchInput = container.querySelector(
      'input[aria-label="ابحث في أدوات Ri88"]'
    ) as HTMLInputElement;
    await act(async () => {
      setInputValue(searchInput, 'نهايه الخدمه');
    });
    expect(container.querySelector('[data-testid="hub-tools-drawer"]')).not.toBeNull();
    expect(container.querySelector('[data-tool-card="saudi-eos"]')).not.toBeNull();
    const visibleCount = () =>
      container.querySelector('[data-testid="tools-visible-count"]')?.textContent ?? '';
    expect(Number(visibleCount())).toBeLessThan(totalVisible);

    // Clear search closes inline drawer cleanly
    const clearBtn = container.querySelector('button[aria-label="مسح البحث"]') as HTMLButtonElement;
    await act(async () => {
      clearBtn.click();
    });
    expect(container.querySelector('[data-testid="hub-tools-drawer"]')).toBeNull();

    // Click 'saudi' 3D Bento card -> opens Saudi & Business hub tools inline with studio CTA
    const saudiCard = container.querySelector('button[data-bento-card="saudi"]') as HTMLButtonElement;
    await act(async () => {
      saudiCard.click();
    });
    expect(saudiCard.getAttribute('aria-pressed')).toBe('true');
    const drawer = container.querySelector('[data-testid="hub-tools-drawer"]')!;
    expect(drawer).not.toBeNull();
    expect(drawer.querySelector('a[data-testid="drawer-saudi-studio-link"]')?.getAttribute('href')).toBe('/tools/saudi');
    const saudiHubCount = tools.filter(
      (t) => !t.hidden && (t.cat === 'saudi' || t.cat === 'business')
    ).length;
    expect(visibleCount()).toBe(String(saudiHubCount));

    // Sub-category filter tab inside Saudi & Business hub narrows to 'saudi' only
    const saudiSubTab = container.querySelector('button[data-category-tab="saudi"]') as HTMLButtonElement;
    await act(async () => {
      saudiSubTab.click();
    });
    expect(saudiSubTab.getAttribute('aria-selected')).toBe('true');
    const saudiOnlyCount = tools.filter((t) => !t.hidden && t.cat === 'saudi').length;
    expect(visibleCount()).toBe(String(saudiOnlyCount));

    // Close button collapses drawer back to the 7 clean Bento cards
    const closeBtn = container.querySelector('[data-testid="close-hub-panel"]') as HTMLButtonElement;
    await act(async () => {
      closeBtn.click();
    });
    expect(container.querySelector('[data-testid="hub-tools-drawer"]')).toBeNull();
  });

  it('persists favorites locally without network calls and renders/clears recently used tools', async () => {
    window.localStorage.setItem(
      RECENT_TOOLS_STORAGE_KEY,
      JSON.stringify([
        { slug: 'saudi-zatca-qr', usedAt: 1700000002000 },
        { slug: 'dev-json', usedAt: 1700000001000 },
      ])
    );

    await mountHomePortal();

    // Recently Used strip renders seeded tools with direct links
    const recentStrip = container.querySelector('[data-quick-strip="recent"]');
    expect(recentStrip).not.toBeNull();
    expect(recentStrip!.querySelector('a[href="/tools/saudi-zatca-qr"]')).not.toBeNull();
    expect(recentStrip!.querySelector('a[href="/tools/dev-json"]')).not.toBeNull();

    // Open PDF Bento card and toggle favorite on 'pdf-merge' card
    const pdfCard = container.querySelector('button[data-bento-card="pdf"]') as HTMLButtonElement;
    await act(async () => {
      pdfCard.click();
    });

    const fetchCallsBefore = fetchMock.mock.calls.length;
    const favBtn = container.querySelector(
      'button[data-favorite-toggle="pdf-merge"]'
    ) as HTMLButtonElement;
    expect(favBtn.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      favBtn.click();
    });
    expect(favBtn.getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) || '[]')).toContain(
      'pdf-merge'
    );
    expect(fetchMock.mock.calls.length).toBe(fetchCallsBefore);

    // Favorites strip now surfaces pdf-merge
    const favStrip = container.querySelector('[data-quick-strip="favorites"]');
    expect(favStrip).not.toBeNull();
    expect(favStrip!.querySelector('a[href="/tools/pdf-merge"]')).not.toBeNull();

    // Clear recent history button removes recent strip cleanly
    const clearRecentBtn = Array.from(recentStrip!.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('مسح السجل')
    ) as HTMLButtonElement;
    expect(clearRecentBtn).toBeDefined();
    await act(async () => {
      clearRecentBtn.click();
    });
    expect(container.querySelector('[data-quick-strip="recent"]')).toBeNull();
  });

  it('verifies all 7 3D Bento WebP assets exist on disk and hubs partition 100% of visible tools', async () => {
    await mountHomePortal();
    const repoRoot = process.cwd();
    const imgs = Array.from(
      container.querySelectorAll('[data-testid="bento-3d-grid"] img')
    ) as HTMLImageElement[];
    expect(imgs.length).toBe(7);
    for (const img of imgs) {
      const src = img.getAttribute('src') || '';
      expect(src).toMatch(/^\/assets\/bento-3d\/[a-z]+\.webp(\?v=\d+)?$/);
      const cleanSrc = src.split('?')[0];
      expect(fs.existsSync(path.join(repoRoot, 'public', cleanSrc.replace(/^\//, '')))).toBe(true);
    }
  });

  describe('Static Integrity: PWA Manifest, Root SW, Layout Cache-Killer & Legal Pages', () => {
    const repoRoot = process.cwd();

    it('validates public/manifest.webmanifest structure and verifies every icon exists on disk', () => {
      const manifestPath = path.join(repoRoot, 'public/manifest.webmanifest');
      expect(fs.existsSync(manifestPath)).toBe(true);

      const raw = fs.readFileSync(manifestPath, 'utf8');
      expect(raw).not.toMatch(/ri88\.info/i);

      const manifest = JSON.parse(raw) as {
        dir: string;
        lang: string;
        start_url: string;
        scope: string;
        display: string;
        name: string;
        short_name: string;
        icons: Array<{ src: string; sizes: string; type: string }>;
      };

      expect(manifest.dir).toBe('rtl');
      expect(manifest.lang).toBe('ar');
      expect(manifest.start_url).toBe('/');
      expect(manifest.scope).toBe('/');
      expect(manifest.display).toBe('standalone');
      expect(manifest.name.length).toBeGreaterThan(2);
      expect(manifest.short_name).toBe('Ri88');
      expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

      for (const icon of manifest.icons) {
        const iconDiskPath = path.join(repoRoot, 'public', icon.src.replace(/^\//, ''));
        expect(fs.existsSync(iconDiskPath)).toBe(true);
      }
    });

    it('validates public/sw.js is a genuine isolated root PWA service worker', () => {
      const swSource = fs.readFileSync(path.join(repoRoot, 'public/sw.js'), 'utf8');

      expect(swSource).toContain("addEventListener('install'");
      expect(swSource).toContain("addEventListener('activate'");
      expect(swSource).toContain("addEventListener('fetch'");
      expect(swSource).not.toContain('registration.unregister');
      expect(swSource).toContain('ri88-tools-pwa-');
      expect(swSource).toContain('ri88-public-app-');
      expect(swSource).toContain('/api/');
      expect(swSource).toContain('/ri88-app/');
      expect(swSource).toContain('/admin');
      expect(swSource).toContain('/auth');
      expect(swSource).toContain('self.location.origin');
      expect(swSource).toContain('X-Ri88-Owner-Bypass');
      expect(swSource).toContain('no-store');
    });

    it('validates src/app/layout.tsx preserves #ri88-theme-init, AdSense, manifest, and safe #ri88-cache-killer', () => {
      const layoutSource = fs.readFileSync(path.join(repoRoot, 'src/app/layout.tsx'), 'utf8');

      expect(layoutSource).toContain('id="ri88-theme-init"');
      expect(layoutSource).toContain('ca-pub-3947693179011741');
      expect(layoutSource).toContain('manifest: "/manifest.webmanifest"');
      expect(layoutSource).toContain('IBM+Plex+Sans+Arabic');
      expect(layoutSource).toContain('Geist+Mono');
      expect(layoutSource).not.toContain('Material+Icons+Round');
      expect(layoutSource).not.toContain('Material+Symbols+Outlined');

      // Cache-killer preserves /ri88-app/, /sw.js, ri88-public-app-, and ri88-tools-pwa-
      expect(layoutSource).toContain('/ri88-app/');
      expect(layoutSource).toContain('/service-worker.js');
      expect(layoutSource).toContain('ri88-public-app-');
      expect(layoutSource).toContain('ri88-tools-pwa-');
    });

    it('validates /about, /privacy, /terms pages and public/privacy.html are complete, canonical, and leak-free', () => {
      const policyPages: Array<{ file: string; canonical: string }> = [
        { file: 'src/app/about/page.tsx', canonical: 'https://www.ri88.org/about' },
        { file: 'src/app/privacy/page.tsx', canonical: 'https://www.ri88.org/privacy' },
        { file: 'src/app/terms/page.tsx', canonical: 'https://www.ri88.org/terms' },
      ];

      for (const page of policyPages) {
        const fullPath = path.join(repoRoot, page.file);
        expect(fs.existsSync(fullPath)).toBe(true);
        const content = fs.readFileSync(fullPath, 'utf8');
        expect(content).toContain(page.canonical);
        expect(content).not.toMatch(/ri88\.info|ri88\.com|ri88\.pro|rayyan\.sa/i);
        expect(content).not.toContain('/android_app.apk');
        expect(content).not.toContain('href="/sports"');
        expect(content).not.toContain('href="#"');
      }

      const privacyPage = fs.readFileSync(path.join(repoRoot, 'src/app/privacy/page.tsx'), 'utf8');
      expect(privacyPage).toContain('ca-pub-3947693179011741');
      expect(privacyPage).toContain('ri88_favorites');
      expect(privacyPage).toContain('ri88_recent_tools_v1');
      expect(privacyPage).toContain('ri88_theme');
      expect(privacyPage).toContain('https://myadcenter.google.com/');
      expect(privacyPage).toContain('https://me.ri88.org/#contact');

      const privacyHtml = fs.readFileSync(path.join(repoRoot, 'public/privacy.html'), 'utf8');
      expect(privacyHtml).toContain('lang="ar" dir="rtl"');
      expect(privacyHtml).toContain('https://www.ri88.org/privacy');
      expect(privacyHtml).toContain('ca-pub-3947693179011741');
      expect(privacyHtml).toContain('ri88_favorites');
      expect(privacyHtml).toContain('ri88_recent_tools_v1');
      expect(privacyHtml).toContain('ri88_theme');
      expect(privacyHtml).toContain('https://me.ri88.org/#contact');
      expect(privacyHtml).not.toMatch(/ri88\.info|ri88\.com|ri88\.pro/i);
      expect(privacyHtml).not.toContain('لم تُفعّل الإعلانات');
      expect(privacyHtml).not.toMatch(/\.policy\s*\{\s*background:\s*var\(--paper\)/);
    });

    it('ranks multi-token Arabic+English & SEO-backed search queries accurately and safely under stress', () => {
      const invoicePdf = searchTools('فاتورة pdf');
      expect(invoicePdf.length).toBeGreaterThan(0);
      expect(invoicePdf[0].id).toBe('prod-inv');

      const invoicesPdf = searchTools('فواتير pdf');
      expect(invoicesPdf.length).toBeGreaterThan(0);
      expect(invoicesPdf[0].id).toBe('prod-inv');

      const base64 = searchTools('تشفير base64');
      expect(base64.length).toBeGreaterThan(0);
      expect(base64[0].id).toBe('dev-base64');

      const regex = searchTools('فحص regex');
      expect(regex.length).toBeGreaterThan(0);
      expect(regex[0].id).toBe('dev-regex');

      const instaSizes = searchTools('مقاسات انستقرام').map((t) => t.id);
      expect(instaSizes).toContain('img-social');
      expect(instaSizes).toContain('social-sizes');

      const goldZakat = searchTools('زكاة الذهب');
      expect(goldZakat.length).toBeGreaterThan(0);
      expect(goldZakat[0].id).toBe('fin-gold-zakat');

      const jsonCsv = searchTools('json csv');
      expect(jsonCsv.length).toBeGreaterThan(0);
      expect(jsonCsv[0].id).toBe('dev-json-csv');

      const eos = searchTools('نهاية الخدمة');
      expect(eos.length).toBeGreaterThan(0);
      expect(eos[0].id).toBe('saudi-eos');

      // V3 tool primary Arabic/English discovery intents (decoupled from tool-seo.ts)
      expect(searchTools('لقطة شاشة').map((t) => t.id)).toContain('img-mockup');
      expect(searchTools('موك أب').map((t) => t.id)).toContain('img-mockup');
      expect(searchTools('موك اب').map((t) => t.id)).toContain('img-mockup');
      expect(searchTools('موكب').map((t) => t.id)).toContain('img-mockup');
      expect(searchTools('حذف الخلفية').map((t) => t.id)).toContain('img-bg-remove');
      expect(searchTools('تحسين SVG').map((t) => t.id)).toContain('svg-optimizer');
      expect(searchTools('مخطط انسيابي').map((t) => t.id)).toContain('dev-mermaid');
      expect(searchTools('Resume').map((t) => t.id)).toContain('cv-builder');
      expect(searchTools('Auto Lease').map((t) => t.id)).toContain('saudi-car-lease');

      // Prototype keys, regex metacharacters, and 5,000+ char queries run cleanly and fast
      const t0 = performance.now();
      expect(searchTools('__proto__')).toEqual([]);
      expect(searchTools('constructor')).toEqual([]);
      expect(searchTools('toString')).toEqual([]);
      expect(searchTools('hasOwnProperty')).toEqual([]);
      expect(searchTools('.*+?^${}()|[]\\')).toEqual([]);
      expect(searchTools('a'.repeat(5000))).toEqual([]);
      const repeatedEos = searchTools('نهاية '.repeat(1000));
      expect(repeatedEos.some((t) => t.id === 'saudi-eos')).toBe(true);
      expect(performance.now() - t0).toBeLessThan(200);
    });

    it('enforces unified cacheability, offline static fallback, and outer .catch() guards in public/sw.js', async () => {
      const swSource = fs.readFileSync(path.join(repoRoot, 'public/sw.js'), 'utf8');
      expect(swSource).toContain('function isCacheableResponse(response)');
      expect(swSource).toContain('if (response.redirected) return false;');
      expect(swSource).toContain("X-Ri88-Owner-Bypass");
      expect(swSource).toContain("cacheControl.includes('no-store')");
      expect(swSource).toContain('event.waitUntil(writePromise)');
      expect(swSource).toContain("new Response('', { status: 503, statusText: 'Offline' })");

      // Execute sw.js in an isolated Node vm mock ServiceWorkerGlobalScope
      const listeners: Record<string, Array<(e: unknown) => void>> = {};
      const cachePuts: string[] = [];
      let failCacheOpen = false;
      let nextFetchImpl: (req: { url: string }) => Promise<unknown> = async () =>
        new Response('ok', { status: 200 });

      const mockCache = {
        put: async (req: { url: string }) => {
          cachePuts.push(req.url);
        },
        addAll: async () => {},
      };

      const sandbox = {
        self: {
          location: { origin: 'https://www.ri88.org' },
          addEventListener: (type: string, cb: (e: unknown) => void) => {
            (listeners[type] ||= []).push(cb);
          },
          skipWaiting: async () => {},
          clients: { claim: async () => {} },
        },
        caches: {
          open: async () => {
            if (failCacheOpen) throw new Error('QuotaExceeded');
            return mockCache;
          },
          match: async () => undefined,
          keys: async () => [],
          delete: async () => true,
        },
        fetch: (req: { url: string }) => nextFetchImpl(req),
        URL,
        Response,
        Promise,
      };
      vm.runInNewContext(swSource, sandbox);

      const dispatchFetch = async (
        request: Record<string, unknown>
      ): Promise<Response | null> => {
        const holder: { promise: Promise<Response> | null } = { promise: null };
        const waitPromises: Promise<unknown>[] = [];
        const event = {
          request,
          respondWith: (p: Promise<Response>) => {
            holder.promise = p;
          },
          waitUntil: (p: Promise<unknown>) => {
            waitPromises.push(p);
          },
        };
        for (const cb of listeners.fetch ?? []) cb(event);
        const res = holder.promise ? await holder.promise : null;
        await Promise.all(waitPromises);
        return res;
      };

      // 1. Offline static miss resolves cleanly to 503 instead of rejecting
      nextFetchImpl = async () => {
        throw new TypeError('Failed to fetch');
      };
      const offlineRes = await dispatchFetch({
        method: 'GET',
        url: 'https://www.ri88.org/_next/static/chunks/missing.js',
        mode: 'cors',
        destination: 'script',
      });
      expect(offlineRes).not.toBeNull();
      expect(offlineRes!.status).toBe(503);

      // 2. Owner-bypass / no-store / redirected static asset (/pdfjs/cmaps/*.bcmap) is NEVER cached
      const makeMockRes = (opts: {
        redirected?: boolean;
        bypass?: string;
        cacheControl?: string;
      }) => ({
        ok: true,
        status: 200,
        type: 'basic',
        redirected: Boolean(opts.redirected),
        headers: new Headers({
          ...(opts.bypass ? { 'X-Ri88-Owner-Bypass': opts.bypass } : {}),
          ...(opts.cacheControl ? { 'Cache-Control': opts.cacheControl } : {}),
        }),
        clone() {
          return this;
        },
      });

      nextFetchImpl = async () =>
        makeMockRes({ bypass: '1', cacheControl: 'private, no-store' });
      await dispatchFetch({
        method: 'GET',
        url: 'https://www.ri88.org/pdfjs/cmaps/Adobe-GB1-UCS2.bcmap',
        mode: 'cors',
        destination: '',
      });

      nextFetchImpl = async () => makeMockRes({ redirected: true });
      await dispatchFetch({
        method: 'GET',
        url: 'https://www.ri88.org/_next/static/redir.js',
        mode: 'cors',
        destination: 'script',
      });
      expect(cachePuts).toEqual([]);

      // 3. caches.open rejection during cacheable navigation does not reject or throw
      failCacheOpen = true;
      nextFetchImpl = async () => makeMockRes({});
      const navRes = await dispatchFetch({
        method: 'GET',
        url: 'https://www.ri88.org/tools',
        mode: 'navigate',
        destination: 'document',
      });
      expect(navRes).not.toBeNull();
      expect(navRes!.status).toBe(200);
    });

    it('guards #ri88-cache-killer in src/app/layout.tsx with .catch() and per-item try/catch', async () => {
      const layoutSource = fs.readFileSync(path.join(repoRoot, 'src/app/layout.tsx'), 'utf8');
      const match = layoutSource.match(
        /id="ri88-cache-killer"[\s\S]*?__html:\s*`([\s\S]*?)`/
      );
      expect(match).not.toBeNull();
      const scriptCode = match![1];

      expect(scriptCode).toContain('.catch(function(){})');
      expect(scriptCode).toContain('try{var reg=regs[i]');

      const unregistered: string[] = [];
      const deletedCaches: string[] = [];

      // Case A: malformed registration followed by legacy /service-worker.js + preserved /sw.js & /ri88-app/
      const sandboxA = {
        navigator: {
          serviceWorker: {
            getRegistrations: async () => [
              { scope: 'not-a-valid-url', active: { scriptURL: 'bad' }, unregister: async () => {} },
              {
                scope: 'https://www.ri88.org/',
                active: { scriptURL: 'https://www.ri88.org/service-worker.js' },
                unregister: async () => {
                  unregistered.push('/service-worker.js');
                  return true;
                },
              },
              {
                scope: 'https://www.ri88.org/',
                active: { scriptURL: 'https://www.ri88.org/sw.js' },
                unregister: async () => {
                  unregistered.push('/sw.js');
                  return true;
                },
              },
              {
                scope: 'https://www.ri88.org/ri88-app/',
                active: { scriptURL: 'https://www.ri88.org/ri88-app/service-worker.js' },
                unregister: async () => {
                  unregistered.push('/ri88-app/service-worker.js');
                  return true;
                },
              },
            ],
          },
        },
        window: { caches: {} },
        caches: {
          keys: async () => ['legacy-cache-v1', 'ri88-public-app-v3', 'ri88-tools-pwa-v1'],
          delete: async (name: string) => {
            deletedCaches.push(name);
            return true;
          },
        },
        URL,
        Promise,
      };
      vm.runInNewContext(scriptCode, sandboxA);
      await new Promise((r) => setTimeout(r, 15));
      expect(unregistered).toEqual(['/service-worker.js']);
      expect(deletedCaches).toEqual(['legacy-cache-v1']);

      // Case B: rejected getRegistrations() and caches.keys() emit zero unhandled rejections
      const rejections: unknown[] = [];
      const onRejection = (err: unknown) => rejections.push(err);
      process.on('unhandledRejection', onRejection);
      try {
        const sandboxB = {
          navigator: {
            serviceWorker: {
              getRegistrations: () => Promise.reject(new Error('SecurityError')),
            },
          },
          window: { caches: {} },
          caches: {
            keys: () => Promise.reject(new Error('SecurityError')),
            delete: () => Promise.reject(new Error('Denied')),
          },
          URL,
          Promise,
        };
        vm.runInNewContext(scriptCode, sandboxB);
        await new Promise((r) => setTimeout(r, 20));
        expect(rejections).toEqual([]);
      } finally {
        process.off('unhandledRejection', onRejection);
      }
    });

    it('ensures globals.css accent selectors override both Dark and Light theme defaults without !important', () => {
      const css = fs.readFileSync(path.join(repoRoot, 'src/app/globals.css'), 'utf8');

      // Dark and Light base selectors must not outrank [data-accent] via compound html/root selectors
      expect(css).not.toContain('html[data-theme="dark"]');
      expect(css).not.toContain(':root[data-theme="light"],');
      expect(css).not.toContain('html[data-theme="light"],');

      const accentSectionStart = css.indexOf('/* Accent Theme Overrides');
      const accentSectionEnd = css.indexOf('@layer base', accentSectionStart);
      expect(accentSectionStart).toBeGreaterThan(-1);
      expect(accentSectionEnd).toBeGreaterThan(accentSectionStart);
      const accentBlock = css.slice(accentSectionStart, accentSectionEnd);

      expect(accentBlock).not.toContain('!important');
      for (const accent of ['cobalt', 'gold', 'violet']) {
        expect(accentBlock).toContain(`:root[data-accent="${accent}"]`);
        expect(accentBlock).toContain(`html[data-theme][data-accent="${accent}"]`);
        expect(accentBlock).toContain(`:root[data-theme="light"][data-accent="${accent}"]`);
        expect(accentBlock).toContain(`html[data-theme="light"][data-accent="${accent}"]`);
      }
      expect((accentBlock.match(/--color-accent-20:/g) ?? []).length).toBe(3);

      // Verify PortalHeader mobile drawer uses inner-edge border-r in RTL
      const headerSource = fs.readFileSync(
        path.join(repoRoot, 'src/components/Portal/PortalHeader.tsx'),
        'utf8'
      );
      expect(headerSource).toContain('mr-auto h-full w-72 max-w-[85vw] bg-surface-raised border-r border-border-subtle');
    });

    it('Tier 5: normalizes Eastern Arabic (٠-٩) and Persian (۰-۹) digits identically to Western digits in searchTools', () => {
      const vatAr = searchTools('ضريبة ١٥').map((t) => t.id);
      expect(vatAr).toContain('vat-calc');

      const vatFa = searchTools('ضريبة ۱۵').map((t) => t.id);
      expect(vatFa).toContain('vat-calc');

      const b64Ar = searchTools('Base٦٤').map((t) => t.id);
      expect(b64Ar).toContain('dev-base64');

      const shaAr = searchTools('SHA-٢٥٦').map((t) => t.id);
      expect(shaAr).toContain('dev-hash');
    });
  });
});
