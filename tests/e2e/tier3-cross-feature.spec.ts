import { test, expect, ws, gotoTool, waitForToolReady } from './helpers/test-base';

test.describe('Tier 3 — Cross-Feature State Persistence, Command Palette, Theme Sync & Navigation Chains', () => {
  test('Search -> open tool -> Favorite -> visit second tool -> reload -> verify ri88_favorites & ri88_recent_tools_v1 across /tools and /', async ({
    page,
  }) => {
    await page.goto('/tools', { waitUntil: 'networkidle' });

    const searchBox = page.getByRole('searchbox', { name: /ابحث في دليل الأدوات/ });
    await searchBox.fill('زاتكا');
    const zatcaLink = page.locator('a[href="/tools/saudi-zatca-qr"]').first();
    await expect(zatcaLink).toBeVisible();
    await zatcaLink.click();
    await page.waitForURL('**/tools/saudi-zatca-qr');
    await waitForToolReady(page);

    // Toggle favorite
    const favBtn = ws(page).getByRole('button', { name: /إضافة للمفضلة|في المفضلة/ });
    await favBtn.click();
    await expect(favBtn).toHaveAttribute('aria-pressed', 'true');

    // Visit second tool so Recent Tools stores both newest-first
    await gotoTool(page, 'dev-json');

    // Verify localStorage persistence via auto-retrying poll (ToolPageClient records in useEffect)
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const favorites = JSON.parse(localStorage.getItem('ri88_favorites') || '[]') as string[];
          const recent = JSON.parse(
            localStorage.getItem('ri88_recent_tools_v1') || '[]'
          ) as Array<{ slug: string; usedAt: number }>;
          return {
            hasFav: favorites.includes('saudi-zatca-qr'),
            hasFirstRecent: recent.some((r) => r.slug === 'saudi-zatca-qr'),
            newestSlug: recent[0]?.slug ?? null,
          };
        })
      )
      .toEqual({
        hasFav: true,
        hasFirstRecent: true,
        newestSlug: 'dev-json',
      });

    // Return to /tools, reload, and verify Favorites tab & Recently Used strip
    await page.goto('/tools', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });

    const recentSection = page.locator('section[aria-labelledby="recent-tools-heading"]');
    await expect(recentSection).toBeVisible();
    await expect(recentSection.locator('a[href="/tools/dev-json"]')).toBeVisible();

    await page.getByRole('tab', { name: /المفضلة/ }).click();
    await expect(page.locator('a[href="/tools/saudi-zatca-qr"]').first()).toBeVisible();

    // Return to / and verify local state remains intact after reload
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.reload({ waitUntil: 'networkidle' });
    await expect
      .poll(() =>
        page.evaluate(
          () => JSON.parse(localStorage.getItem('ri88_favorites') || '[]') as string[]
        )
      )
      .toContain('saudi-zatca-qr');
  });

  test('Ctrl+K Command Palette searches Arabic tools (with & without Tashkeel), navigates to /tools/[slug], and Theme syncs across /, /tools, /tools/[slug], /about', async ({
    page,
  }) => {
    await page.goto('/', { waitUntil: 'networkidle' });

    // Open Command Palette via Ctrl+K (Linux/Chromium standard)
    await page.keyboard.press('Control+k');
    const paletteInput = page
      .locator('[role="dialog"] input, input[placeholder*="ابحث عن أداة"]')
      .first();
    await expect(paletteInput).toBeVisible();

    // Search with Tashkeel
    await paletteInput.fill('إِزَالَةُ التَّشْكِيلِ');
    const diaResult = page
      .locator('[role="dialog"] a[href="/tools/text-dia"], [role="dialog"] button')
      .filter({ hasText: /التشكيل/ })
      .first();
    await expect(diaResult).toBeVisible();

    // Search without Tashkeel and navigate
    await paletteInput.fill('نهاية الخدمة');
    const eosResult = page
      .locator('[role="dialog"] a[href="/tools/saudi-eos"], [role="dialog"] button')
      .filter({ hasText: /نهاية الخدمة/ })
      .first();
    await expect(eosResult).toBeVisible();
    await eosResult.click();
    await page.waitForURL('**/tools/saudi-eos');

    // Toggle theme and verify persistence across /, /tools, /tools/saudi-eos, and /about
    const html = page.locator('html');
    const initial = await html.getAttribute('data-theme');
    const targetTheme = initial === 'dark' ? 'light' : 'dark';
    await page.getByRole('button', { name: /تبديل مظهر الموقع/ }).first().click();
    await expect(html).toHaveAttribute('data-theme', targetTheme);

    for (const path of ['/', '/tools', '/tools/saudi-eos', '/about']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await expect(html, `Theme must persist on ${path}`).toHaveAttribute(
        'data-theme',
        targetTheme
      );
    }
  });

  test('Legacy /?tool=saudi-eos & /pro/tools/vat-calc redirects land cleanly, Copy Link works, and Related Tools chain navigates seamlessly', async ({
    page,
  }) => {
    // 1. Legacy query param redirect — auto-retries until ToolPageClient strips ?tool= via replaceState
    await page.goto('/?tool=saudi-eos', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/tools\/saudi-eos$/);
    await waitForToolReady(page);

    // 2. Legacy /pro/tools/:slug redirect
    await page.goto('/pro/tools/vat-calc', { waitUntil: 'networkidle' });
    await expect(page).toHaveURL(/\/tools\/vat-calc$/);
    await waitForToolReady(page);

    // 3. Copy link button works without throwing errors
    const copyBtn = ws(page).getByRole('button', { name: /نسخ الرابط|تم نسخ الرابط/ });
    await copyBtn.click();

    // 4. Related tools navigation chain
    const relatedLink = page
      .locator('section[aria-labelledby="related-tools-title"] a[href^="/tools/"]')
      .first();
    await expect(relatedLink).toBeVisible();
    const targetHref = await relatedLink.getAttribute('href');
    expect(targetHref).toMatch(/^\/tools\/[a-z0-9-]+$/);
    await relatedLink.click();
    await page.waitForURL(`**${targetHref}`);
    await waitForToolReady(page);
  });
});
