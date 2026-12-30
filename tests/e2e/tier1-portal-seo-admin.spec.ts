import {
  test,
  expect,
  ws,
  setMockAdminState,
  resetMockAdminState,
} from './helpers/test-base';
import {
  LEGACY_DEPRECATED_DOMAIN,
  SURVIVING_SLUGS,
  mintOwnerSessionToken,
} from './helpers/fixtures';

test.describe('Tier 1 — Portal Shell, SEO, AdSense, PWA & admin.ri88.org Control Plane', () => {
  test('Homepage / renders Arabic RTL Golden Master portal with zero login/paywall walls and Ri88LiveHub below tools', async ({
    page,
  }) => {
    const res = await page.goto('/', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toMatch(/[\u0600-\u06FF]/);
    expect(bodyText).not.toContain(LEGACY_DEPRECATED_DOMAIN);

    // Public header must NOT expose login, pricing, or PRO paywall blockers
    const header = page.locator('header').first();
    await expect(header).toBeVisible();
    await expect(header.locator('a[href*="/pricing"], a[href*="/auth"], a[href*="/login"]')).toHaveCount(0);
    await expect(header).not.toContainText(/ترقية PRO|الأسعار|تسجيل الدخول/);

    // Tool cards linking to /tools/<slug> exist above Ri88LiveHub (#platforms)
    const toolLinks = page.locator('a[href^="/tools/"]');
    expect(await toolLinks.count()).toBeGreaterThanOrEqual(5);

    const hub = page.locator('section#platforms');
    await expect(hub).toBeVisible();
    const firstToolBox = await toolLinks.first().boundingBox();
    const hubBox = await hub.boundingBox();
    expect(firstToolBox).not.toBeNull();
    expect(hubBox).not.toBeNull();
    if (firstToolBox && hubBox) {
      expect(hubBox.y).toBeGreaterThan(firstToolBox.y);
    }
  });

  test('/tools public directory supports Arabic Alef/Tashkeel/Tatweel search and 15 active categories', async ({
    page,
  }) => {
    const res = await page.goto('/tools', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    const tablist = page.getByRole('tablist', { name: /تصنيفات الأدوات/ });
    await expect(tablist).toBeVisible();
    const tabs = tablist.getByRole('tab');
    // 15 active categories + all + favorites = 17 tabs
    expect(await tabs.count()).toBe(17);

    const searchBox = page.getByRole('searchbox', { name: /ابحث في دليل الأدوات/ });
    await expect(searchBox).toBeVisible();

    // Test 1: Extended Tashkeel + Alef + Teh Marbuta normalization
    await searchBox.fill('إِزَالَةُ التَّشْكِيلِ');
    await expect(page.locator('a[href="/tools/text-dia"]').first()).toBeVisible();

    // Test 2: Tatweel + Teh Marbuta normalization
    await searchBox.fill('فـــاتوره الكترونيه');
    await expect(page.locator('a[href="/tools/saudi-zatca-qr"]').first()).toBeVisible();

    // Test 3: Alef Madda normalization (ايبان -> آيبان)
    await searchBox.fill('ايبان');
    await expect(page.locator('a[href="/tools/prod-iban"]').first()).toBeVisible();

    // Test 4: Empty state & reset button
    await searchBox.fill('كلمة_غير_موجودة_اطلاقا_xyz_999');
    await expect(page.getByText(/لم نجد أدوات مطابقة لبحثك/)).toBeVisible();
    await page.getByRole('button', { name: /عرض جميع الأدوات/ }).click();
    await expect(page.locator('a[href="/tools/saudi-zatca-qr"]').first()).toBeVisible();
  });

  test('/tools/[slug] renders workspace, guide, SSR FAQ accordion, 3 JSON-LD schemas, favorite, copy-link & related tools', async ({
    page,
  }) => {
    const res = await page.goto('/tools/saudi-zatca-qr', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(ws(page)).toBeVisible();

    // Breadcrumbs
    const breadcrumbNav = page.getByRole('navigation', { name: /مسار التنقل/ });
    await expect(breadcrumbNav).toBeVisible();
    await expect(breadcrumbNav.locator('a[href="/tools"]')).toBeVisible();

    // Arabic guide & SSR FAQ accordion
    await expect(page.locator('#tool-guide-title')).toBeVisible();
    const faqSection = page.locator('section[aria-labelledby="tool-faq-title"]');
    await expect(faqSection).toBeVisible();
    const faqItems = faqSection.locator('details');
    expect(await faqItems.count()).toBeGreaterThanOrEqual(2);
    // Toggle second FAQ <details>
    const secondFaq = faqItems.nth(1);
    const initiallyOpen = (await secondFaq.getAttribute('open')) !== null;
    await secondFaq.locator('summary').click();
    const afterToggleOpen = (await secondFaq.getAttribute('open')) !== null;
    expect(afterToggleOpen).toBe(!initiallyOpen);

    // Related tools section
    const relatedSection = page.locator('section[aria-labelledby="related-tools-title"]');
    await expect(relatedSection).toBeVisible();
    expect(await relatedSection.locator('a[href^="/tools/"]').count()).toBeGreaterThanOrEqual(2);

    // JSON-LD structured data (SoftwareApplication, FAQPage, BreadcrumbList)
    const ldScripts = await page
      .locator('script[type="application/ld+json"]')
      .allTextContents();
    expect(ldScripts.length).toBeGreaterThanOrEqual(3);
    const parsedLd = ldScripts.map((txt) => JSON.parse(txt) as Record<string, unknown>);
    const types = parsedLd.map((obj) => obj['@type']);
    expect(types).toContain('SoftwareApplication');
    expect(types).toContain('FAQPage');
    expect(types).toContain('BreadcrumbList');

    const softwareApp = parsedLd.find((obj) => obj['@type'] === 'SoftwareApplication');
    expect(softwareApp?.url).toBe('https://www.ri88.org/tools/saudi-zatca-qr');
    expect(softwareApp?.isAccessibleForFree).toBe(true);

    const faqLd = parsedLd.find((obj) => obj['@type'] === 'FAQPage');
    expect(Array.isArray(faqLd?.mainEntity)).toBe(true);
    expect((faqLd?.mainEntity as unknown[]).length).toBeGreaterThanOrEqual(2);

    // Favorite toggle & Copy Link button
    const favBtn = ws(page).getByRole('button', { name: /إضافة للمفضلة|في المفضلة/ });
    await expect(favBtn).toHaveAttribute('aria-pressed', 'false');
    await favBtn.click();
    await expect(favBtn).toHaveAttribute('aria-pressed', 'true');

    const copyBtn = ws(page).getByRole('button', { name: /نسخ الرابط|تم نسخ الرابط/ });
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();
  });

  test('Legacy /pro/tools, /pro/tools/:slug, and /?tool=:slug return HTTP 308 permanent redirects', async ({
    request,
  }) => {
    const r1 = await request.get('/pro/tools', { maxRedirects: 0 });
    expect(r1.status()).toBe(308);
    expect(r1.headers()['location']).toBe('/tools');

    const r2 = await request.get('/pro/tools/saudi-eos', { maxRedirects: 0 });
    expect(r2.status()).toBe(308);
    expect(r2.headers()['location']).toBe('/tools/saudi-eos');

    const r3 = await request.get('/?tool=saudi-eos', { maxRedirects: 0 });
    expect(r3.status()).toBe(308);
    const loc3 = r3.headers()['location'] ?? '';
    expect(new URL(loc3, 'http://127.0.0.1').pathname).toBe('/tools/saudi-eos');
  });

  test('/sitemap.xml, /robots.txt, /ads.txt & raw HTML AdSense tags match SEO & Google AdSense requirements', async ({
    request,
  }) => {
    // 1. Sitemap (169 canonical https://www.ri88.org URLs, zero deprecated domain)
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).not.toContain(LEGACY_DEPRECATED_DOMAIN);
    const locs = Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
    expect(locs.length).toBe(169);
    for (const loc of locs) {
      expect(loc.startsWith('https://www.ri88.org')).toBe(true);
    }
    expect(locs).toContain('https://www.ri88.org/');
    expect(locs).toContain('https://www.ri88.org/tools');
    expect(locs).toContain('https://www.ri88.org/tools/pdf');
    expect(locs).toContain('https://www.ri88.org/tools/saudi');
    expect(locs).toContain('https://www.ri88.org/tools/images');
    expect(locs).toContain('https://www.ri88.org/tools/finance');
    expect(locs).toContain('https://www.ri88.org/tools/dev');
    expect(locs).toContain('https://www.ri88.org/about');
    expect(locs).toContain('https://www.ri88.org/privacy');
    expect(locs).toContain('https://www.ri88.org/terms');
    for (const slug of SURVIVING_SLUGS) {
      expect(locs).toContain(`https://www.ri88.org/tools/${slug}`);
    }

    // 2. robots.txt
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain('https://www.ri88.org/sitemap.xml');
    expect(robotsTxt).toContain('/pro/');
    expect(robotsTxt).toContain('/admin');
    expect(robotsTxt).not.toContain(LEGACY_DEPRECATED_DOMAIN);

    // 3. ads.txt
    const adsRes = await request.get('/ads.txt');
    expect(adsRes.status()).toBe(200);
    const adsTxt = (await adsRes.text()).trim();
    expect(adsTxt).toContain('google.com, pub-3947693179011741, DIRECT, f08c47fec0942fa0');

    // 4. Raw SSR HTML AdSense verification meta + async script
    const homeRaw = await (await request.get('/')).text();
    expect(homeRaw).toContain('name="google-adsense-account"');
    expect(homeRaw).toContain('ca-pub-3947693179011741');
    expect(homeRaw).toContain(
      'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-3947693179011741'
    );
  });

  test('Arabic RTL policy pages (/about, /privacy, /terms, /privacy.html) return HTTP 200 without login walls', async ({
    page,
  }) => {
    for (const routePath of ['/about', '/privacy', '/terms', '/privacy.html']) {
      const res = await page.goto(routePath, { waitUntil: 'networkidle' });
      expect(res?.status(), `Policy route ${routePath} should return HTTP 200`).toBe(200);
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      const text = await page.locator('body').innerText();
      expect(text, `Policy route ${routePath} must contain Arabic copy`).toMatch(/[\u0600-\u06FF]{4,}/);
      expect(text).not.toContain(LEGACY_DEPRECATED_DOMAIN);
    }
  });

  test('Installable Root PWA serves valid RTL Arabic /manifest.webmanifest and clean /sw.js (zero self-unregister)', async ({
    page,
    request,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const manifestLink = page.locator('head link[rel="manifest"]');
    await expect(manifestLink).toHaveCount(1);
    const manifestHref = (await manifestLink.getAttribute('href')) || '/manifest.webmanifest';

    const manifestRes = await request.get(manifestHref);
    expect(manifestRes.status()).toBe(200);
    const manifest = (await manifestRes.json()) as Record<string, unknown>;
    expect(manifest.lang).toBe('ar');
    expect(manifest.dir).toBe('rtl');
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('/');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect((manifest.icons as unknown[]).length).toBeGreaterThan(0);

    const swRes = await request.get('/sw.js');
    expect(swRes.status()).toBe(200);
    const swBody = await swRes.text();
    expect(swBody.length).toBeGreaterThan(40);
    expect(swBody).not.toContain('self.registration.unregister()');

    // Preserve immutable sub-PWA /ri88-app/
    const subPwaRes = await request.get('/ri88-app/index.html');
    expect(subPwaRes.status()).toBe(200);
  });

  test('admin.ri88.org APIs (/api/ri88-health, /api/ri88-control, /api/ri88-hub) & Ri88LiveHub Light/Dark accents and logos', async ({
    page,
    request,
  }) => {
    const healthRes = await request.get('/api/ri88-health');
    expect(healthRes.status()).toBe(200);
    const health = (await healthRes.json()) as Record<string, unknown>;
    expect(health.ok).toBe(true);
    expect(health.platform).toBe('www');
    expect(health.maintenance).toBe(false);

    const controlRes = await request.get('/api/ri88-control');
    expect(controlRes.status()).toBe(200);
    const control = (await controlRes.json()) as Record<string, unknown>;
    expect(control.ok).toBe(true);
    expect(control.ownerBypass).toBe(false);

    const hubRes = await request.get('/api/ri88-hub');
    expect(hubRes.status()).toBe(200);
    const hubJson = (await hubRes.json()) as {
      platforms: Array<{ platform: string; accentLight: string; accentDark: string; url: string }>;
    };
    expect(hubJson.platforms.length).toBe(5);
    expect(hubJson.platforms.map((p) => p.platform)).toEqual([
      'ai',
      'marketing',
      'cx',
      'build',
      'design',
    ]);
    for (const p of hubJson.platforms) {
      expect(p.url).toContain('ri88.org');
      expect(p.url).not.toContain(LEGACY_DEPRECATED_DOMAIN);
    }

    await page.goto('/', { waitUntil: 'networkidle' });
    const hub = page.locator('section#platforms[dir="rtl"]');
    await expect(hub).toBeVisible();
    await expect(hub.locator('a[href="/ri88-app/index.html"]')).toBeVisible();

    const cards = hub.locator('article[data-platform-card]');
    await expect(cards).toHaveCount(5);

    // Ensure official SVG logos render cleanly and zero legacy .bg-surface-card class exists
    const logoImgs = hub.locator('img[src^="/ri88-app/assets/r8-"]');
    expect(await logoImgs.count()).toBeGreaterThanOrEqual(5);
    expect(await hub.locator('.bg-surface-card').count()).toBe(0);

    // Check Light vs Dark official data-accent switching on AI card (#a73155 <-> #f3a4bd)
    const aiCard = hub.locator('article[data-platform-card="ai"]');
    const initialAccent = await aiCard.getAttribute('data-accent');
    expect(['#a73155', '#f3a4bd']).toContain(initialAccent);
    const expectedAccent = initialAccent === '#a73155' ? '#f3a4bd' : '#a73155';

    const themeBtn = page.getByRole('button', { name: /تبديل مظهر الموقع/ }).first();
    await themeBtn.click();
    await expect(aiCard).toHaveAttribute('data-accent', expectedAccent);
  });

  test('Ri88LiveHub applies admin.ri88.org portal card visibility and custom name overrides live', async ({
    page,
  }) => {
    try {
      await setMockAdminState({
        portal: {
          cards: {
            cx: { visible: false },
            ai: {
              name: 'مدار التقنية المخصّص',
              description: 'وصف مخصص من غرفة قيادة Ri88',
            },
          },
        },
      });

      await page.goto('/', { waitUntil: 'networkidle' });
      const hub = page.locator('section#platforms[dir="rtl"]');
      await expect(hub).toBeVisible();

      // Auto-retrying assertions wait for Ri88LiveHub useEffect (/api/ri88-hub + /api/ri88-control)
      await expect(hub.locator('article[data-platform-card]')).toHaveCount(4);
      await expect(hub.locator('article[data-platform-card="cx"]')).toHaveCount(0);

      const aiCard = hub.locator('article[data-platform-card="ai"]');
      await expect(aiCard).toBeVisible();
      await expect(aiCard.getByRole('heading', { level: 3 })).toHaveText('مدار التقنية المخصّص');
      await expect(aiCard).toContainText('وصف مخصص من غرفة قيادة Ri88');
    } finally {
      await resetMockAdminState();
    }
  });

  test('Ri88ControlBanner displays admin announcement banner and persists dismissal in sessionStorage', async ({
    page,
  }) => {
    try {
      await setMockAdminState({
        banner: {
          enabled: true,
          text: 'إعلان اختباري محلي من غرفة قيادة Ri88',
          linkText: 'تصفح الأدوات',
          linkUrl: '/tools',
          tone: 'info',
          dismissible: true,
          targets: ['all'],
        },
      });

      await page.goto('/tools', { waitUntil: 'networkidle' });
      const banner = page.locator('[data-ri88-banner="true"]');
      await expect(banner).toBeVisible();
      await expect(banner).toHaveAttribute('data-banner-tone', 'info');
      await expect(banner).toContainText('إعلان اختباري محلي من غرفة قيادة Ri88');

      await banner.getByRole('button', { name: /إغلاق الإعلان/ }).click();
      await expect(banner).toHaveCount(0);

      await page.reload({ waitUntil: 'networkidle' });
      await expect(page.locator('[data-ri88-banner="true"]')).toHaveCount(0);
    } finally {
      await resetMockAdminState();
    }
  });

  test('Maintenance Mode returns HTTP 503 + Retry-After for visitors and allows Owner Bypass with signed ri88_owner_session cookie', async ({
    page,
    request,
    guard,
  }) => {
    guard.allowServer503 = true;
    try {
      await setMockAdminState({
        maintenance: {
          www: {
            enabled: true,
            message: 'تحديث مجدول لبوابة الأدوات لمدة دقائق',
            retryAfter: 600,
            updatedAt: '2026-12-28T22:00:00Z',
          },
        },
      });

      // 1. Anonymous visitor gets SEO-safe HTTP 503 + Retry-After + Arabic RTL maintenance page
      const maintRes = await request.get('/tools');
      expect(maintRes.status()).toBe(503);
      expect(maintRes.headers()['retry-after']).toBe('600');
      expect(maintRes.headers()['x-robots-tag']).toContain('noindex');
      const maintHtml = await maintRes.text();
      expect(maintHtml).toContain('الموقع في وضع الصيانة المؤقت');
      expect(maintHtml).toContain('تحديث مجدول لبوابة الأدوات لمدة دقائق');
      expect(maintHtml).toContain('https://www.ri88.org');

      // 2. Owner with valid HMAC-signed ri88_owner_session cookie bypasses maintenance (HTTP 200 + X-Ri88-Owner-Bypass: 1)
      const ownerToken = mintOwnerSessionToken();
      const bypassRes = await request.get('/tools', {
        headers: {
          Cookie: `ri88_owner_session=${ownerToken}`,
        },
      });
      expect(bypassRes.status()).toBe(200);
      expect(bypassRes.headers()['x-ri88-owner-bypass']).toBe('1');

      // 3. Browser session with owner cookie renders live site + owner maintenance preview pill
      await page.context().addCookies([
        {
          name: 'ri88_owner_session',
          value: ownerToken,
          domain: '127.0.0.1',
          path: '/',
        },
      ]);
      const browserRes = await page.goto('/tools', { waitUntil: 'networkidle' });
      expect(browserRes?.status()).toBe(200);
      const bypassPill = page.locator('[data-ri88-owner-bypass="true"]');
      await expect(bypassPill).toBeVisible();
      await expect(bypassPill).toContainText('معاينة المالك');
    } finally {
      await resetMockAdminState();
    }
  });

  test('ThemeProvider Dark/Light toggle persists via ri88_theme cookie & localStorage across routes and reloads', async ({
    page,
  }) => {
    await page.goto('/tools', { waitUntil: 'networkidle' });
    const html = page.locator('html');
    const initialTheme = await html.getAttribute('data-theme');
    expect(['light', 'dark']).toContain(initialTheme);

    const expectedNext = initialTheme === 'dark' ? 'light' : 'dark';
    await page.getByRole('button', { name: /تبديل مظهر الموقع/ }).first().click();

    await expect(html).toHaveAttribute('data-theme', expectedNext);
    await expect
      .poll(() => page.evaluate(() => document.cookie))
      .toContain(`ri88_theme=${expectedNext}`);

    // Navigate to another route and reload — theme must persist cleanly
    await page.goto('/tools/dev-json', { waitUntil: 'networkidle' });
    await expect(html).toHaveAttribute('data-theme', expectedNext);
    await page.reload({ waitUntil: 'networkidle' });
    await expect(html).toHaveAttribute('data-theme', expectedNext);
  });
});
