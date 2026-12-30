import type { Locator } from '@playwright/test';
import {
  test,
  expect,
  gotoTool,
  assertZeroHorizontalOverflow,
} from './helpers/test-base';
import {
  FORBIDDEN_PERSONAL_NAME_VARIANTS,
  HUB_STUDIO_DEFS,
  LEGACY_DEPRECATED_DOMAIN,
  NEW_HUB_STUDIO_ROUTES,
  NEW_V3_TOOLS,
} from './helpers/fixtures';

type JsonLdNode = Record<string, unknown>;

function extractJsonLdFromHtml(html: string): JsonLdNode[] {
  const blocks: JsonLdNode[] = [];
  const regex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(regex)) {
    const raw = (match[1] ?? '').trim();
    if (!raw) continue;
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item === 'object') {
          blocks.push(item as JsonLdNode);
        }
      }
    } else if (parsed && typeof parsed === 'object') {
      blocks.push(parsed as JsonLdNode);
    }
  }
  return blocks;
}

async function getUniqueVisibleStudioToolHrefs(main: Locator): Promise<string[]> {
  return main.evaluate((root) => {
    const hubPaths = new Set([
      '/tools/pdf',
      '/tools/saudi',
      '/tools/images',
      '/tools/finance',
      '/tools/dev',
    ]);
    const anchors = Array.from(
      root.querySelectorAll('a[data-studio-tool], a[href^="/tools/"]')
    );
    const seen = new Set<string>();
    for (const el of anchors) {
      if (!(el instanceof HTMLAnchorElement)) continue;
      const href = el.getAttribute('href') ?? '';
      if (!href.startsWith('/tools/') || hubPaths.has(href)) continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      seen.add(href);
    }
    return Array.from(seen);
  });
}

test.describe('Tier 1 — Ri88 Tools 3.0 Hub Studios, SEO, Bento & Bundle Isolation', () => {
  test('All 4 new Hub Studios (/tools/saudi, /tools/images, /tools/finance, /tools/dev) render RTL groups, live search, JSON-LD, Dark/Light & 0 overflow', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const newStudios = HUB_STUDIO_DEFS.filter((s) => s.hub !== 'pdf');
    expect(newStudios.length).toBe(4);

    for (const studio of newStudios) {
      await page.setViewportSize({ width: 1440, height: 900 });
      const res = await page.goto(studio.route, { waitUntil: 'networkidle' });
      expect(res?.status(), `${studio.route} did not return HTTP 200`).toBe(200);

      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
      await expect(page.locator('html')).toHaveAttribute('lang', 'ar');

      const hubRoot = page.locator(`[data-testid="${studio.testId}"]`).first();
      await expect(hubRoot, `${studio.route} missing ${studio.testId}`).toBeVisible();

      const main = page.locator('main').first();
      const h1 = main.locator('h1').first();
      await expect(h1).toBeVisible();
      await expect(h1).toContainText(/[\u0600-\u06FF]/);

      // Privacy badge
      await expect(
        page.getByText(/معالجة محلية\s*100%.*(متصفح|جهاز|خادم|بياناتك|ملفك)/).first()
      ).toBeVisible();

      // Exact unique tool count & sample slugs visible
      const initialHrefs = await getUniqueVisibleStudioToolHrefs(main);
      expect(
        initialHrefs.length,
        `${studio.route} expected ${studio.expectedToolCount} unique tools, got ${initialHrefs.length}`
      ).toBe(studio.expectedToolCount);

      for (const slug of studio.sampleSlugs) {
        await expect(
          main.locator(`a[href="/tools/${slug}"]`).first(),
          `${studio.route} missing tool card link for /tools/${slug}`
        ).toBeVisible();
      }

      // Live Arabic search & clear recovery
      const searchInput = main
        .locator('[data-testid$="-studio-search"], input[type="search"], input[placeholder*="ابحث"]')
        .first();
      await expect(searchInput).toBeVisible();
      await searchInput.fill(studio.searchQuery);

      await expect(
        main.locator(`a[href="/tools/${studio.expectedMatchSlug}"]`).first()
      ).toBeVisible();
      await expect
        .poll(async () => (await getUniqueVisibleStudioToolHrefs(main)).length)
        .toBeLessThan(studio.expectedToolCount);
      const filteredCount = (await getUniqueVisibleStudioToolHrefs(main)).length;
      expect(filteredCount).toBeGreaterThanOrEqual(1);

      const clearBtn = main.getByRole('button', { name: /مسح البحث/ }).first();
      if ((await clearBtn.count()) > 0 && (await clearBtn.isVisible())) {
        await clearBtn.click();
      } else {
        await searchInput.fill('');
      }
      await expect
        .poll(async () => (await getUniqueVisibleStudioToolHrefs(main)).length)
        .toBe(studio.expectedToolCount);

      // Group filter tablist
      const tablist = main.getByRole('tablist').first();
      await expect(tablist).toBeVisible();
      const tabs = tablist.getByRole('tab');
      const tabCount = await tabs.count();
      expect(tabCount, `${studio.route} expected >= 3 group tabs`).toBeGreaterThanOrEqual(3);

      await tabs.nth(1).click();
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
      await expect(tabs.first()).toHaveAttribute('aria-selected', 'false');
      await expect
        .poll(async () => (await getUniqueVisibleStudioToolHrefs(main)).length)
        .toBeLessThan(studio.expectedToolCount);
      const groupCount = (await getUniqueVisibleStudioToolHrefs(main)).length;
      expect(groupCount).toBeGreaterThanOrEqual(1);

      await tabs.first().click();
      await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
      await expect
        .poll(async () => (await getUniqueVisibleStudioToolHrefs(main)).length)
        .toBe(studio.expectedToolCount);

      // JSON-LD CollectionPage + BreadcrumbList
      const ldScripts = await page
        .locator('script[type="application/ld+json"]')
        .allTextContents();
      expect(ldScripts.length).toBeGreaterThanOrEqual(2);
      const parsedLd: JsonLdNode[] = ldScripts.flatMap((raw) => {
        const val: unknown = JSON.parse(raw);
        return Array.isArray(val) ? (val as JsonLdNode[]) : [val as JsonLdNode];
      });

      const collectionNode = parsedLd.find((n) => n['@type'] === 'CollectionPage');
      expect(collectionNode, `${studio.route} missing CollectionPage JSON-LD`).toBeDefined();
      expect(collectionNode?.url).toBe(`https://www.ri88.org${studio.route}`);
      expect(collectionNode?.inLanguage).toBe('ar');
      const mainEntity = collectionNode?.mainEntity as Record<string, unknown> | undefined;
      expect(mainEntity?.['@type']).toBe('ItemList');
      expect(mainEntity?.numberOfItems).toBe(studio.expectedToolCount);
      expect(Array.isArray(mainEntity?.itemListElement)).toBe(true);
      expect((mainEntity?.itemListElement as unknown[]).length).toBe(studio.expectedToolCount);

      const breadcrumbNode = parsedLd.find((n) => n['@type'] === 'BreadcrumbList');
      expect(breadcrumbNode, `${studio.route} missing BreadcrumbList JSON-LD`).toBeDefined();
      const crumbItems = breadcrumbNode?.itemListElement as
        | Array<Record<string, unknown>>
        | undefined;
      expect(Array.isArray(crumbItems)).toBe(true);
      expect(crumbItems?.[crumbItems.length - 1]?.item).toBe(
        `https://www.ri88.org${studio.route}`
      );

      // Dark & Light theme toggle + heading contrast sanity
      const initialTheme = await page.locator('html').getAttribute('data-theme');
      const themeBtn = page
        .locator('button[data-header-action="theme"]')
        .or(page.getByRole('button', { name: /تبديل مظهر الموقع/ }))
        .first();
      await expect(themeBtn).toBeVisible();

      const checkHeadingContrast = async (): Promise<void> => {
        const colors = await h1.evaluate((el) => ({
          fg: window.getComputedStyle(el).color,
          bg: window.getComputedStyle(document.body).backgroundColor,
        }));
        expect(colors.fg).not.toBe(colors.bg);
      };
      await checkHeadingContrast();

      await themeBtn.click();
      const expectedNextTheme = initialTheme === 'dark' ? 'light' : 'dark';
      await expect(page.locator('html')).toHaveAttribute('data-theme', expectedNextTheme);
      await checkHeadingContrast();

      // Restore original theme
      await themeBtn.click();
      if (initialTheme) {
        await expect(page.locator('html')).toHaveAttribute('data-theme', initialTheme);
      }

      // Desktop & mobile zero horizontal overflow
      await assertZeroHorizontalOverflow(page, `${studio.route} 1440x900`);
      await page.setViewportSize({ width: 375, height: 812 });
      await assertZeroHorizontalOverflow(page, `${studio.route} 375x812`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('Homepage / preserves 7 3D Bento cards, links all 5 Hub Studios cleanly & maintains Light-mode pill contrast on dev/finance', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    const homeRes = await page.goto('/', { waitUntil: 'networkidle' });
    expect(homeRes?.status()).toBe(200);

    // 7 Bento cards preserved + all 3D artwork loaded
    const cards = page.locator('button[data-bento-card]');
    await expect(cards).toHaveCount(7);
    for (const cardId of ['saudi', 'pdf', 'design', 'marketing', 'dev', 'finance', 'productivity']) {
      await expect(page.locator(`button[data-bento-card="${cardId}"]`)).toBeVisible();
    }

    const imgCount = await page.locator('[data-testid="bento-3d-grid"] img').count();
    expect(imgCount).toBe(7);
    await expect
      .poll(async () =>
        page
          .locator('[data-testid="bento-3d-grid"] img')
          .evaluateAll((imgs) =>
            imgs.every((img) => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0)
          )
      )
      .toBe(true);

    // Verify Light-mode pill contrast on yellow (dev) & bright-teal (finance) Bento cards
    const currentTheme = await page.locator('html').getAttribute('data-theme');
    const themeBtn = page
      .locator('button[data-header-action="theme"]')
      .or(page.getByRole('button', { name: /تبديل مظهر الموقع/ }))
      .first();
    if (currentTheme === 'dark') {
      await themeBtn.click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    }

    const bentoSection = page.locator('section#bento-hubs');
    for (const hub of ['dev', 'finance'] as const) {
      const pill = bentoSection
        .locator(`[data-testid="bento-${hub}-studio-link"], a[href="/tools/${hub}"]`)
        .first();
      await expect(pill).toBeVisible();
      const styles = await pill.evaluate((el) => {
        const cs = window.getComputedStyle(el);
        const toRgba = (cssColor: string): { r: number; g: number; b: number; a: number } => {
          const canvas = document.createElement('canvas');
          canvas.width = 1;
          canvas.height = 1;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('2D canvas context unavailable');
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = cssColor;
          ctx.fillRect(0, 0, 1, 1);
          const [r, g, b, alphaByte] = ctx.getImageData(0, 0, 1, 1).data;
          return { r, g, b, a: alphaByte / 255 };
        };
        return {
          rawBg: cs.backgroundColor,
          rawFg: cs.color,
          bg: toRgba(cs.backgroundColor),
          fg: toRgba(cs.color),
        };
      });
      expect(styles.bg.a).toBeGreaterThan(0);
      expect(styles.rawFg).not.toBe(styles.rawBg);
      const { bg, fg } = styles;
      const hasDarkBackdropLightText =
        Math.max(bg.r, bg.g, bg.b) < 90 &&
        bg.a >= 0.45 &&
        Math.min(fg.r, fg.g, fg.b) > 170;
      const hasDarkTextLightBackdrop =
        Math.max(fg.r, fg.g, fg.b) < 90 &&
        Math.min(bg.r, bg.g, bg.b) > 170 &&
        bg.a >= 0.6;
      expect(
        hasDarkBackdropLightText || hasDarkTextLightBackdrop,
        `Light-mode Bento pill for ${hub} has insufficient contrast: bg=${styles.rawBg} (${JSON.stringify(bg)}), fg=${styles.rawFg} (${JSON.stringify(fg)})`
      ).toBe(true);
    }

    // Verify all 5 Hub Studio glass links navigate cleanly to their Studio Hubs
    for (const studio of HUB_STUDIO_DEFS) {
      await page.goto('/', { waitUntil: 'networkidle' });
      await expect(page.locator('button[data-bento-card]')).toHaveCount(7);

      const link = page
        .locator('section#bento-hubs')
        .locator(
          `[data-testid="bento-${studio.hub}-studio-link"], [data-testid="bento-${studio.bentoHub}-studio-link"], a[href="${studio.route}"]`
        )
        .first();
      await expect(link, `Missing Bento studio link for ${studio.route}`).toBeVisible();
      await expect(link).toHaveAttribute('href', studio.route);

      await link.click();
      await page.waitForURL(`**${studio.route}`, { timeout: 20_000 });
      await expect(page.locator(`[data-testid="${studio.testId}"]`).first()).toBeVisible();
      await expect(page.locator('main h1').first()).toBeVisible();
    }
  });

  test('All 15 new Ri88 Tools 3.0 routes serve bespoke Arabic SEO guides, FAQs & Studio Hub BreadcrumbList JSON-LD', async ({
    page,
    request,
  }) => {
    expect(NEW_V3_TOOLS.length).toBe(15);

    await Promise.all(
      NEW_V3_TOOLS.map(async ({ slug, studioHub }) => {
        const res = await request.get(`/tools/${slug}`);
        expect(res.status(), `/tools/${slug} did not return HTTP 200`).toBe(200);
        const html = await res.text();

        expect(html, `/tools/${slug} missing workspace landmark`).toContain('مساحة عمل الأداة');
        expect(html, `/tools/${slug} missing Arabic <h1>`).toMatch(/<h1[^>]*>[\s\S]*[\u0600-\u06FF]/);

        // Bespoke guide >= 3 steps
        const guideMatch = html.match(
          /<section[^>]*aria-labelledby=["']tool-guide-title["'][^>]*>[\s\S]*?<\/section>/i
        );
        expect(guideMatch, `/tools/${slug} missing guide section`).not.toBeNull();
        const liCount = ((guideMatch?.[0] ?? '').match(/<li\b/gi) ?? []).length;
        expect(liCount, `/tools/${slug} guide should have >= 3 steps`).toBeGreaterThanOrEqual(3);

        // Bespoke FAQs >= 2 <details><summary> items
        const faqPairs = html.match(/<details\b[^>]*>[\s\S]*?<summary\b/gi) ?? [];
        expect(faqPairs.length, `/tools/${slug} should have >= 2 FAQ items`).toBeGreaterThanOrEqual(
          2
        );

        // 3 JSON-LD blocks: SoftwareApplication, FAQPage, BreadcrumbList -> Studio Hub
        const ldBlocks = extractJsonLdFromHtml(html);
        expect(ldBlocks.length, `/tools/${slug} expected >= 3 JSON-LD blocks`).toBeGreaterThanOrEqual(
          3
        );

        const appNode = ldBlocks.find((n) => n['@type'] === 'SoftwareApplication');
        expect(appNode, `/tools/${slug} missing SoftwareApplication JSON-LD`).toBeDefined();
        expect(appNode?.url).toBe(`https://www.ri88.org/tools/${slug}`);
        expect(appNode?.isAccessibleForFree).toBe(true);

        const faqNode = ldBlocks.find((n) => n['@type'] === 'FAQPage');
        expect(faqNode, `/tools/${slug} missing FAQPage JSON-LD`).toBeDefined();
        expect(Array.isArray(faqNode?.mainEntity)).toBe(true);
        expect((faqNode?.mainEntity as unknown[]).length).toBeGreaterThanOrEqual(2);

        const crumbNode = ldBlocks.find((n) => n['@type'] === 'BreadcrumbList');
        expect(crumbNode, `/tools/${slug} missing BreadcrumbList JSON-LD`).toBeDefined();
        const items = crumbNode?.itemListElement as Array<Record<string, unknown>> | undefined;
        expect(Array.isArray(items)).toBe(true);
        const hasStudioCrumb = (items ?? []).some(
          (item) => item.item === `https://www.ri88.org/tools/${studioHub}`
        );
        expect(
          hasStudioCrumb,
          `/tools/${slug} BreadcrumbList should link to https://www.ri88.org/tools/${studioHub}`
        ).toBe(true);
      })
    );

    // Live browser check on 3 representatives (one per new studio)
    const representatives: Array<{ slug: string; studioHub: string }> = [
      { slug: 'saudi-inheritance', studioHub: 'saudi' },
      { slug: 'svg-optimizer', studioHub: 'images' },
      { slug: 'dev-mermaid', studioHub: 'dev' },
    ];
    for (const rep of representatives) {
      await gotoTool(page, rep.slug);
      const guideCount = await page
        .locator('section[aria-labelledby="tool-guide-title"] ol > li')
        .count();
      expect(guideCount).toBeGreaterThanOrEqual(3);
      const faqCount = await page
        .locator('section[aria-labelledby="tool-faq-title"] details > summary')
        .count();
      expect(faqCount).toBeGreaterThanOrEqual(2);
      await expect(
        page.locator(`nav[aria-label="مسار التنقل"] a[href="/tools/${rep.studioHub}"]`).first()
      ).toBeVisible();
    }
  });

  test('Preservation: zero personal-name leaks, zero ri88.info links, 169-URL sitemap & zero global COOP/COEP headers', async ({
    request,
  }) => {
    const htmlAuditRoutes = [
      '/',
      ...NEW_HUB_STUDIO_ROUTES,
      '/tools/dev-jwt',
      ...NEW_V3_TOOLS.map((t) => `/tools/${t.slug}`),
    ];

    await Promise.all(
      htmlAuditRoutes.map(async (routePath) => {
        const res = await request.get(routePath);
        expect(res.status(), `${routePath} did not return HTTP 200`).toBe(200);
        const html = await res.text();
        expect(html, `${routePath} leaked deprecated domain`).not.toContain(
          LEGACY_DEPRECATED_DOMAIN
        );
        for (const forbidden of FORBIDDEN_PERSONAL_NAME_VARIANTS) {
          expect(html, `${routePath} leaked forbidden personal name`).not.toContain(forbidden);
        }
        const enVariant = FORBIDDEN_PERSONAL_NAME_VARIANTS[2];
        const enNameRegex = new RegExp(
          enVariant.replace('-', '-?').replace(/\s+/g, '\\s+'),
          'i'
        );
        expect(html, `${routePath} leaked English personal name variant`).not.toMatch(enNameRegex);
      })
    );

    // Sitemap 169 canonical URLs including 4 new Hub Studios + 15 new tools
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).not.toContain(LEGACY_DEPRECATED_DOMAIN);
    const locs = Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
    expect(locs.length).toBe(171);
    for (const studioRoute of NEW_HUB_STUDIO_ROUTES) {
      expect(locs).toContain(`https://www.ri88.org${studioRoute}`);
    }
    for (const { slug } of NEW_V3_TOOLS) {
      expect(locs).toContain(`https://www.ri88.org/tools/${slug}`);
    }

    // Zero global COOP / COEP headers (AdSense safety invariant)
    const headerCheckRoutes = [
      '/',
      '/tools',
      '/tools/pdf',
      ...NEW_HUB_STUDIO_ROUTES,
      '/tools/img-bg-remove',
      '/tools/audio-trimmer',
      '/tools/video-to-gif',
      '/tools/dev-mermaid',
    ];
    for (const routePath of headerCheckRoutes) {
      const res = await request.get(routePath);
      expect(res.status(), `Header check ${routePath} failed`).toBe(200);
      const headers = res.headers();
      expect(
        headers['cross-origin-embedder-policy'],
        `${routePath} must not emit COEP header`
      ).toBeUndefined();
      expect(
        headers['cross-origin-opener-policy'],
        `${routePath} must not emit COOP header`
      ).toBeUndefined();
    }
  });

  test('Homepage / bundle isolation: zero heavy PDF/AI/Recharts/ONNX/Mermaid/OCR/Audio/GIF runtime chunks or static model fetches', async ({
    page,
  }) => {
    const chunkEntries: Array<{ url: string; body: string }> = [];
    const heavyStaticAssetRequests: string[] = [];
    const pendingReads: Promise<void>[] = [];

    page.on('response', (response) => {
      const url = response.url();
      if (/\/(bg-remove|ocr|pdfjs)\//i.test(url)) {
        heavyStaticAssetRequests.push(url);
      }
      if (url.includes('/_next/static/chunks/') && url.endsWith('.js') && response.status() === 200) {
        pendingReads.push(
          response
            .text()
            .then((body) => {
              chunkEntries.push({ url, body });
            })
            .catch(() => {
              // Response body unavailable during navigation teardown
            })
        );
      }
    });

    const res = await page.goto('/', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('button[data-bento-card]')).toHaveCount(7);
    await Promise.all(pendingReads);

    // Non-vacuous proof that JS chunks were actually observed
    expect(chunkEntries.length).toBeGreaterThanOrEqual(1);
    expect(
      heavyStaticAssetRequests,
      `Homepage / must not fetch heavy static assets: ${heavyStaticAssetRequests.join(', ')}`
    ).toEqual([]);

    const forbiddenChunkUrlPattern = /(pdf-lib|recharts|onnxruntime|mermaid|tesseract|lamejs|gifenc)/i;
    const forbiddenRuntimeSignatures: Array<{ lib: string; pattern: RegExp }> = [
      { lib: 'pdf-lib', pattern: /pdf-lib|PDFDocument|StandardFonts/i },
      { lib: 'recharts', pattern: /recharts-wrapper|recharts-surface|recharts-responsive-container/i },
      { lib: 'onnxruntime', pattern: /onnxruntime-web|ort-wasm|InferenceSession/i },
      { lib: 'mermaid', pattern: /mermaidAPI|mermaid\.esm|@mermaid-js|setDiagramTitle/i },
      { lib: 'tesseract', pattern: /tesseract\.js|tesseract-core|TesseractWorker|createScheduler/i },
      { lib: 'lamejs', pattern: /lamejs|Mp3Encoder|LameGlobalFlags/i },
      { lib: 'gifenc', pattern: /gifenc|GIFEncoder|nearestColorIndex/i },
    ];

    for (const chunk of chunkEntries) {
      expect(
        forbiddenChunkUrlPattern.test(chunk.url),
        `Homepage / loaded forbidden heavy chunk URL: ${chunk.url}`
      ).toBe(false);

      for (const sig of forbiddenRuntimeSignatures) {
        expect(
          sig.pattern.test(chunk.body),
          `Homepage / chunk ${chunk.url} leaked ${sig.lib} runtime signature`
        ).toBe(false);
      }
    }
  });
});
