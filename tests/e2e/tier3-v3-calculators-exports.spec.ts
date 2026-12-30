import type { Download, Locator, Page } from '@playwright/test';
import {
  test,
  expect,
  gotoTool,
  waitForToolReady,
  readDownloadBuffer,
  readWorkspaceTextAndInputs,
  clickAndCaptureDownload,
  waitForCanvasReady,
  waitForVisualPreviewReady,
  getCenteredCanvasBox,
  installClipboardCapture,
  readCapturedClipboard,
  assertRechartsSvgRendered,
} from './helpers/test-base';
import {
  FORBIDDEN_PERSONAL_NAME_VARIANTS,
  LEGACY_DEPRECATED_DOMAIN,
  TOP_10_CALCULATOR_SLUGS,
  createChromaSubjectPngBuffer,
  createSyntheticPngBuffer,
  inspectPdfBuffer,
  normalizeDigits,
  parseZipEntries,
  verifyPngBuffer,
} from './helpers/fixtures';

async function triggerFormatDownload(
  page: Page,
  area: Locator,
  primaryDownloadRegex: RegExp,
  formatToggleRegex: RegExp,
  timeoutMs = 25_000
): Promise<Download> {
  const directBtn = area
    .locator('button:not([role="tab"]), a[download]')
    .filter({ hasText: primaryDownloadRegex })
    .filter({ hasNotText: /نسخ/ })
    .first();
  if ((await directBtn.count()) > 0 && (await directBtn.isVisible())) {
    await expect(directBtn).toBeEnabled();
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: timeoutMs }),
      directBtn.click(),
    ]);
    return dl;
  }

  const toggleBtn = area
    .locator('button, [role="tab"], [role="radio"]')
    .filter({ hasText: formatToggleRegex })
    .filter({ hasNotText: /نسخ/ })
    .first();
  if ((await toggleBtn.count()) > 0 && (await toggleBtn.isVisible())) {
    await toggleBtn.click();
  }

  const genericDlBtn = area
    .locator('button:not([role="tab"]), a[download]')
    .filter({ hasText: /(?:تحميل|تنزيل|تصدير|حفظ)/i })
    .filter({ hasNotText: /نسخ/ })
    .first();
  await expect(genericDlBtn).toBeVisible();
  await expect(genericDlBtn).toBeEnabled();
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: timeoutMs }),
    genericDlBtn.click(),
  ]);
  return dl;
}

async function verifyCalculatorBatch(page: Page, slugs: readonly string[]): Promise<void> {
  await installClipboardCapture(page);

  for (const slug of slugs) {
    const area = await gotoTool(page, slug);

    // 1. Recharts rendered in initial theme
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    await assertRechartsSvgRendered(area, 100, 80);

    // 2. Toggle Dark <-> Light and confirm Recharts stays rendered cleanly
    const themeBtn = page
      .locator('button[data-header-action="theme"]')
      .or(page.getByRole('button', { name: /تبديل مظهر الموقع/ }))
      .first();
    await expect(themeBtn).toBeVisible();
    await themeBtn.click();
    const toggledTheme = initialTheme === 'dark' ? 'light' : 'dark';
    await expect(page.locator('html')).toHaveAttribute('data-theme', toggledTheme);
    await assertRechartsSvgRendered(area, 100, 80);

    // 3. Direct RTL PDF export (using waitForEvent to avoid sibling PNG button ambiguity)
    const pdfBtn = area.locator('[data-testid="calc-export-pdf"]').first();
    await expect(pdfBtn, `${slug} missing calc-export-pdf`).toBeVisible();
    await expect(pdfBtn).toBeEnabled();
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      pdfBtn.click(),
    ]);
    const pdfMeta = await inspectPdfBuffer(await readDownloadBuffer(pdfDownload));
    expect(pdfMeta.header, `${slug} PDF header invalid`).toBe('%PDF-');
    expect(pdfMeta.pageCount, `${slug} PDF has 0 pages`).toBeGreaterThanOrEqual(1);
    expect(pdfMeta.byteLength, `${slug} PDF unexpectedly tiny`).toBeGreaterThan(2_000);

    // 4. Direct PNG summary card export
    const pngBtn = area.locator('[data-testid="calc-export-png"]').first();
    await expect(pngBtn, `${slug} missing calc-export-png`).toBeVisible();
    await expect(pngBtn).toBeEnabled();
    const [pngDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      pngBtn.click(),
    ]);
    const pngMeta = verifyPngBuffer(await readDownloadBuffer(pngDownload), { inspectPixels: true });
    expect(pngMeta.validSignature, `${slug} PNG signature invalid`).toBe(true);
    expect(pngMeta.width, `${slug} PNG card too narrow`).toBeGreaterThanOrEqual(400);
    expect(pngMeta.height, `${slug} PNG card too short`).toBeGreaterThanOrEqual(300);
    expect(pngMeta.uniqueColorSamples, `${slug} PNG card appears blank`).toBeGreaterThanOrEqual(2);

    // 5. WhatsApp summary clipboard copy
    const beforeCount = (await readCapturedClipboard(page)).length;
    const waBtn = area.locator('[data-testid="calc-copy-whatsapp"]').first();
    await expect(waBtn, `${slug} missing calc-copy-whatsapp`).toBeVisible();
    await waBtn.click();
    await expect
      .poll(async () => (await readCapturedClipboard(page)).length, {
        message: `${slug} did not copy WhatsApp summary to clipboard`,
      })
      .toBeGreaterThan(beforeCount);

    const history = await readCapturedClipboard(page);
    const copied = history[history.length - 1] ?? '';
    expect(copied.length, `${slug} WhatsApp summary too short`).toBeGreaterThan(30);
    expect(copied, `${slug} WhatsApp summary missing Arabic copy`).toMatch(/[\u0600-\u06FF]/);
    expect(copied, `${slug} WhatsApp summary missing Ri88 attribution`).toMatch(/ri88/i);
    expect(normalizeDigits(copied), `${slug} WhatsApp summary missing digits`).toMatch(/\d/);
    expect(copied).not.toMatch(/\bNaN\b|\bundefined\b/);
    expect(copied).not.toContain(LEGACY_DEPRECATED_DOMAIN);
    for (const forbidden of FORBIDDEN_PERSONAL_NAME_VARIANTS) {
      expect(copied, `${slug} WhatsApp summary leaked personal name`).not.toContain(forbidden);
    }
  }
}

test.describe('Tier 3 — Top 10 Calculators Recharts/Exports, Saudi Business Docs & Image 2.0 Exports', () => {
  test('Top 10 Calculators Batch A (saudi-eos, net-salary, zakat, saudi-vacation, vat-calc): Recharts Dark/Light + PDF + PNG + WhatsApp', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const batchA = ['saudi-eos', 'net-salary', 'zakat', 'saudi-vacation', 'vat-calc'] as const;
    for (const slug of batchA) {
      expect(TOP_10_CALCULATOR_SLUGS).toContain(slug);
    }
    await verifyCalculatorBatch(page, batchA);
  });

  test('Top 10 Calculators Batch B (saudi-mortgage, saudi-car-lease, loan-calc, finance-compound, fin-fire): Recharts Dark/Light + PDF + PNG + WhatsApp', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const batchB = [
      'saudi-mortgage',
      'saudi-car-lease',
      'loan-calc',
      'finance-compound',
      'fin-fire',
    ] as const;
    for (const slug of batchB) {
      expect(TOP_10_CALCULATOR_SLUGS).toContain(slug);
    }
    await verifyCalculatorBatch(page, batchB);
  });

  test('cv-builder: RTL/LTR toggle, localStorage draft persistence across reload & real A4 PDF export', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'cv-builder');

    const nameInput = area
      .getByLabel(/الاسم الكامل|الاسم|Full Name/i)
      .or(area.locator('input[type="text"]:not([readonly]), input:not([type]):not([readonly])'))
      .first();
    const titleInput = area
      .getByLabel(/المسمى الوظيفي|الوظيفة|Job Title/i)
      .or(area.locator('input[type="text"]:not([readonly]), input:not([type]):not([readonly])').nth(1))
      .first();

    await expect(nameInput).toBeVisible();
    await expect(titleInput).toBeVisible();
    await nameInput.fill('فهد السبيعي');
    await titleInput.fill('مهندس برمجيات أول');

    // Live preview reflects candidate details
    await expect(area).toContainText('فهد السبيعي');
    await expect(area).toContainText('مهندس برمجيات أول');

    // Verify draft persisted to localStorage
    await expect
      .poll(async () =>
        page.evaluate(() =>
          Object.values(window.localStorage).some(
            (v) => v.includes('فهد السبيعي') && v.includes('مهندس برمجيات أول')
          )
        )
      )
      .toBe(true);

    // Reload and verify draft restoration
    await page.reload({ waitUntil: 'networkidle' });
    const reloadedArea = await waitForToolReady(page);
    await expect
      .poll(async () => {
        const snapshot = await readWorkspaceTextAndInputs(reloadedArea);
        return snapshot.includes('فهد السبيعي') && snapshot.includes('مهندس برمجيات أول');
      })
      .toBe(true);

    // RTL <-> LTR toggle
    const ltrBtn = reloadedArea.getByRole('button', { name: /English|إنجليزي|LTR/i }).first();
    await expect(ltrBtn).toBeVisible();
    await ltrBtn.click();
    await expect(
      reloadedArea
        .locator('[dir="ltr"]')
        .filter({ hasText: /فهد السبيعي|Experience|Education|Skills|Summary|مهندس برمجيات أول/i })
        .first()
    ).toBeVisible();

    const rtlBtn = reloadedArea.getByRole('button', { name: /العربية|عربي|RTL/i }).first();
    await expect(rtlBtn).toBeVisible();
    await rtlBtn.click();
    await expect
      .poll(async () =>
        reloadedArea.evaluate((root) => {
          const ltrPreviews = Array.from(root.querySelectorAll('[dir="ltr"]')).filter((el) =>
            /فهد السبيعي|مهندس برمجيات أول/.test(el.textContent ?? '')
          );
          if (ltrPreviews.length > 0) return false;
          const previewCandidates = Array.from(root.querySelectorAll('div, section, article')).filter(
            (el) => {
              const txt = el.textContent ?? '';
              if (!txt.includes('فهد السبيعي')) return false;
              const r = el.getBoundingClientRect();
              return r.width > 100 && r.height > 40;
            }
          );
          return (
            previewCandidates.length > 0 &&
            previewCandidates.every((el) => window.getComputedStyle(el).direction === 'rtl')
          );
        })
      )
      .toBe(true);

    // Real PDF download
    const pdfBtn = reloadedArea
      .locator('[data-testid="cv-export-pdf"]')
      .or(reloadedArea.getByRole('button', { name: /تحميل.*PDF|تصدير.*PDF|حفظ.*PDF/i }))
      .first();
    await expect(pdfBtn).toBeVisible();
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      pdfBtn.click(),
    ]);
    const pdfMeta = await inspectPdfBuffer(await readDownloadBuffer(dl));
    expect(pdfMeta.header).toBe('%PDF-');
    expect(pdfMeta.pageCount).toBeGreaterThanOrEqual(1);
    expect(pdfMeta.byteLength).toBeGreaterThan(3_000);
  });

  test('saudi-quote-receipt: all 3 modes (Quotation / Receipt / Payment), live Arabic Tafqeet & official RTL PDF export', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'saudi-quote-receipt');

    // Mode 1: Quotation (عرض سعر)
    const quoteTab = area
      .getByRole('button', { name: /عرض سعر/i })
      .or(area.getByRole('tab', { name: /عرض سعر/i }))
      .first();
    await expect(quoteTab).toBeVisible();
    await quoteTab.click();
    await expect(area).toContainText(/عرض سعر/);

    // Mode 2: Receipt Voucher (سند قبض) + live Tafqeet for 4,250 SAR
    const receiptTab = area
      .getByRole('button', { name: /سند قبض/i })
      .or(area.getByRole('tab', { name: /سند قبض/i }))
      .first();
    await expect(receiptTab).toBeVisible();
    await receiptTab.click();

    const receiptAmount = area
      .getByLabel(/المبلغ/i)
      .or(area.locator('input[type="number"]:not([readonly])'))
      .first();
    await expect(receiptAmount).toBeVisible();
    await receiptAmount.fill('4250');

    await expect
      .poll(async () => {
        const text = await area.innerText();
        return (
          /أربع(?:ة)?\s+آلاف/.test(text) &&
          /مئتان|مائتان/.test(text) &&
          /خمسون/.test(text) &&
          /ريال/.test(text)
        );
      })
      .toBe(true);

    // Mode 3: Payment Voucher (سند صرف) + live Tafqeet for 1,350 SAR
    const paymentTab = area
      .getByRole('button', { name: /سند صرف/i })
      .or(area.getByRole('tab', { name: /سند صرف/i }))
      .first();
    await expect(paymentTab).toBeVisible();
    await paymentTab.click();

    const paymentAmount = area
      .getByLabel(/المبلغ/i)
      .or(area.locator('input[type="number"]:not([readonly])'))
      .first();
    await expect(paymentAmount).toBeVisible();
    await paymentAmount.fill('1350');

    await expect
      .poll(async () => {
        const text = await area.innerText();
        return (
          /ألف/.test(text) &&
          /ثلاث\s*م(?:ا)?ئة/.test(text) &&
          /خمسون/.test(text) &&
          /ريال/.test(text) &&
          /سند صرف|يصرف لأمر|المدفوع له|المستفيد/.test(text)
        );
      })
      .toBe(true);

    // Official RTL PDF export
    const dl = await triggerFormatDownload(
      page,
      area,
      /(?:تحميل|تنزيل|تصدير|حفظ).*PDF/i,
      /^PDF$/i,
      30_000
    );
    const pdfMeta = await inspectPdfBuffer(await readDownloadBuffer(dl));
    expect(pdfMeta.header).toBe('%PDF-');
    expect(pdfMeta.pageCount).toBeGreaterThanOrEqual(1);
    expect(pdfMeta.byteLength).toBeGreaterThan(3_000);
  });

  test('img-watermark: multi-image Arabic watermark processing & verified ZIP bundle download', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'img-watermark');

    await area
      .locator('input[type="file"]')
      .first()
      .setInputFiles([
        {
          name: 'photo-a.png',
          mimeType: 'image/png',
          buffer: createSyntheticPngBuffer(240, 160),
        },
        {
          name: 'photo-b.png',
          mimeType: 'image/png',
          buffer: createChromaSubjectPngBuffer(200, 200),
        },
      ]);

    const wmTextInput = area
      .getByLabel(/نص العلامة|النص|العلامة المائية/i)
      .or(area.locator('input[type="text"]:not([readonly]), input:not([type]):not([readonly])'))
      .first();
    await expect(wmTextInput).toBeVisible();
    await wmTextInput.fill('حقوق محفوظة — Ri88');

    // Prefer PNG output if a PNG format toggle exists
    const pngFmtBtn = area.getByRole('button', { name: /^PNG$/i }).first();
    if ((await pngFmtBtn.count()) > 0 && (await pngFmtBtn.isVisible())) {
      await pngFmtBtn.click();
    }

    await waitForVisualPreviewReady(area, 80);

    const zipBtn = area
      .getByRole('button', { name: /ZIP|تحميل الكل|تنزيل الكل|تصدير الكل/i })
      .first();
    await expect(zipBtn).toBeVisible();
    const dl = await clickAndCaptureDownload(
      page,
      area,
      zipBtn,
      /ZIP|تحميل الكل|تنزيل الكل/i,
      30_000
    );

    const zipBuf = await readDownloadBuffer(dl);
    expect(zipBuf.subarray(0, 2).toString('ascii')).toBe('PK');
    const entries = parseZipEntries(zipBuf);
    const imageEntries = Array.from(entries.entries()).filter(([name]) =>
      /\.(png|webp|jpe?g)$/i.test(name)
    );
    expect(imageEntries.length, 'Expected >= 2 watermarked images inside ZIP').toBeGreaterThanOrEqual(
      2
    );

    for (const [name, content] of imageEntries) {
      expect(content.length, `ZIP entry ${name} is unexpectedly small`).toBeGreaterThan(500);
      if (name.toLowerCase().endsWith('.png')) {
        const pngInfo = verifyPngBuffer(content);
        expect(pngInfo.validSignature).toBe(true);
        expect(pngInfo.width).toBeGreaterThanOrEqual(200);
        expect(pngInfo.height).toBeGreaterThanOrEqual(160);
      }
    }
  });

  test('img-bg-remove: lazy on-demand proof, Instant Chroma + manual brush + transparent RGBA PNG & AI local-only firewall', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const bgRemoveRequests: string[] = [];
    const reqListener = (req: { url: () => string }): void => {
      if (req.url().includes('/bg-remove/')) {
        bgRemoveRequests.push(req.url());
      }
    };
    page.on('request', reqListener);

    try {
      const area = await gotoTool(page, 'img-bg-remove');

      // Lazy on-demand proof: zero /bg-remove/* model/WASM fetches on initial tool load
      expect(
        bgRemoveRequests,
        'img-bg-remove must NOT fetch /bg-remove/* assets before AI mode is triggered'
      ).toEqual([]);

      // Upload high-contrast chroma subject PNG (240x240 so short edge stroke preserves opaque foreground)
      await area
        .locator('input[type="file"]')
        .first()
        .setInputFiles({
          name: 'chroma-subject.png',
          mimeType: 'image/png',
          buffer: createChromaSubjectPngBuffer(240, 240),
        });

      // Trigger Instant Magic Wand / Chroma mode
      const instantBtn = area
        .getByRole('button', { name: /فوري|سريع|العصا السحرية|كروما|Magic|Chroma/i })
        .first();
      if ((await instantBtn.count()) > 0 && (await instantBtn.isVisible())) {
        await instantBtn.click();
      }
      const applyBtn = area
        .getByRole('button', { name: /إزالة الخلفية|تطبيق|معالجة/i })
        .filter({ hasNotText: /ذكاء اصطناعي|AI/i })
        .first();
      if ((await applyBtn.count()) > 0 && (await applyBtn.isVisible()) && (await applyBtn.isEnabled())) {
        await applyBtn.click();
      }

      const previewCanvas = area.locator('canvas').first();
      await waitForCanvasReady(previewCanvas, 80);

      // Manual erase brush stroke across narrow slice of the canvas
      const eraseBtn = area.getByRole('button', { name: /مسح|ممحاة|Erase/i }).first();
      if ((await eraseBtn.count()) > 0 && (await eraseBtn.isVisible())) {
        await eraseBtn.click();
      }
      const box = await getCenteredCanvasBox(previewCanvas, 60, 60);
      await page.mouse.move(box.x + box.width * 0.34, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.5, { steps: 8 });
      await page.mouse.up();

      // Ensure transparent background mode before export
      const transparentBgBtn = area.getByRole('button', { name: /شفاف|Transparent/i }).first();
      if ((await transparentBgBtn.count()) > 0 && (await transparentBgBtn.isVisible())) {
        await transparentBgBtn.click();
      }

      // Download PNG & verify genuine RGBA transparency (corners transparent, foreground preserved)
      const pngBtn = area
        .getByRole('button', { name: /تحميل.*PNG|تنزيل.*PNG|PNG شفاف|تصدير.*PNG/i })
        .first();
      await expect(pngBtn).toBeVisible();
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 25_000 }),
        pngBtn.click(),
      ]);
      const pngInfo = verifyPngBuffer(await readDownloadBuffer(dl), { inspectPixels: true });
      expect(pngInfo.validSignature).toBe(true);
      expect(pngInfo.hasAlphaChannel).toBe(true);
      expect(pngInfo.width).toBeGreaterThanOrEqual(100);
      expect(pngInfo.height).toBeGreaterThanOrEqual(100);
      expect(
        pngInfo.cornerAlphas.filter((a) => a < 20).length,
        `Expected >= 3 transparent corners, got [${pngInfo.cornerAlphas.join(', ')}]`
      ).toBeGreaterThanOrEqual(3);
      expect(pngInfo.transparentPixelCount / pngInfo.totalPixels).toBeGreaterThan(0.2);
      expect(pngInfo.opaquePixelCount / pngInfo.totalPixels).toBeGreaterThan(0.05);

      // Verify AI local-only trigger stays strictly on 127.0.0.1 (auto guard enforces 0 external requests)
      const aiBtn = area
        .getByRole('button', { name: /ذكاء اصطناعي|AI|إزالة ذكية|تشغيل AI/i })
        .or(area.getByRole('tab', { name: /ذكاء اصطناعي|AI/i }))
        .first();
      await expect(aiBtn).toBeVisible();
      await aiBtn.click();

      // Support both 1-step AI trigger and 2-step AI mode tab + run/process button
      await page.waitForTimeout(1500);
      if (bgRemoveRequests.length === 0) {
        const aiRunBtn = area
          .locator('button:not([role="tab"])')
          .filter({ hasText: /إزالة الخلفية|تشغيل|معالجة|تطبيق|بدء/i })
          .filter({ hasNotText: /فوري|سريع|كروما|Chroma|Magic/i })
          .first();
        if (
          (await aiRunBtn.count()) > 0 &&
          (await aiRunBtn.isVisible()) &&
          (await aiRunBtn.isEnabled())
        ) {
          await aiRunBtn.click();
        }
      }

      await expect
        .poll(() => bgRemoveRequests.length, {
          timeout: 30_000,
          message: 'Expected AI mode to fetch local /bg-remove/* assets from 127.0.0.1',
        })
        .toBeGreaterThan(0);

      for (const reqUrl of bgRemoveRequests) {
        const parsed = new URL(reqUrl);
        expect(['127.0.0.1', 'localhost']).toContain(parsed.hostname);
      }

      // Wait for AI button/processing state to settle cleanly before teardown
      await expect(aiBtn).toBeEnabled({ timeout: 45_000 });
    } finally {
      page.off('request', reqListener);
    }
  });

  test('img-mockup & img-collage (Grid + Before/After comparison) produce verified multi-color PNG exports', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    // Part A: img-mockup
    const mockupArea = await gotoTool(page, 'img-mockup');
    await mockupArea
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: 'screen.png',
        mimeType: 'image/png',
        buffer: createSyntheticPngBuffer(320, 200),
      });

    const frameBtn = mockupArea.getByRole('button', { name: /macOS|متصفح|Windows|ويندوز/i }).first();
    if ((await frameBtn.count()) > 0 && (await frameBtn.isVisible())) {
      await frameBtn.click();
    }
    await waitForVisualPreviewReady(mockupArea, 100);

    const mockupDl = await triggerFormatDownload(
      page,
      mockupArea,
      /(?:تحميل|تنزيل|تصدير|حفظ).*PNG/i,
      /^PNG$/i,
      25_000
    );
    const mockupPng = verifyPngBuffer(await readDownloadBuffer(mockupDl), { inspectPixels: true });
    expect(mockupPng.validSignature).toBe(true);
    expect(mockupPng.width).toBeGreaterThanOrEqual(320);
    expect(mockupPng.height).toBeGreaterThanOrEqual(200);
    expect(mockupPng.uniqueColorSamples).toBeGreaterThanOrEqual(3);

    // Part B: img-collage Grid Mode
    const collageArea = await gotoTool(page, 'img-collage');
    const img1 = createSyntheticPngBuffer(200, 150);
    const img2 = createChromaSubjectPngBuffer(200, 150);
    await collageArea
      .locator('input[type="file"]')
      .first()
      .setInputFiles([
        { name: 'grid-1.png', mimeType: 'image/png', buffer: img1 },
        { name: 'grid-2.png', mimeType: 'image/png', buffer: img2 },
      ]);
    await waitForVisualPreviewReady(collageArea, 100);

    const gridPngBtn = collageArea
      .getByRole('button', { name: /تحميل.*PNG|تنزيل.*PNG|تصدير.*PNG|تصدير الكولاج/i })
      .first();
    await expect(gridPngBtn).toBeVisible();
    const [gridDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      gridPngBtn.click(),
    ]);
    const gridPng = verifyPngBuffer(await readDownloadBuffer(gridDl), { inspectPixels: true });
    expect(gridPng.validSignature).toBe(true);
    expect(gridPng.width).toBeGreaterThanOrEqual(200);
    expect(gridPng.height).toBeGreaterThanOrEqual(150);
    expect(gridPng.uniqueColorSamples).toBeGreaterThanOrEqual(3);

    // Part C: img-collage Before/After Comparison Mode
    const compareTab = collageArea
      .getByRole('button', { name: /قبل.*بعد|مقارنة|Before/i })
      .or(collageArea.getByRole('tab', { name: /قبل.*بعد|مقارنة|Before/i }))
      .first();
    await expect(compareTab).toBeVisible();
    await compareTab.click();

    const fileInputs = collageArea.locator('input[type="file"]');
    const fileInputCount = await fileInputs.count();
    if (fileInputCount >= 2) {
      await fileInputs.nth(0).setInputFiles({ name: 'before.png', mimeType: 'image/png', buffer: img1 });
      await fileInputs.nth(1).setInputFiles({ name: 'after.png', mimeType: 'image/png', buffer: img2 });
    } else if (fileInputCount === 1) {
      const hasSliderAlready =
        (await collageArea.locator('input[type="range"], [role="slider"]').count()) > 0;
      if (!hasSliderAlready) {
        await fileInputs.first().setInputFiles([
          { name: 'before.png', mimeType: 'image/png', buffer: img1 },
          { name: 'after.png', mimeType: 'image/png', buffer: img2 },
        ]);
      }
    }

    await expect(collageArea.locator('input[type="range"], [role="slider"]').first()).toBeVisible();

    const comparePngBtn = collageArea
      .getByRole('button', { name: /تحميل.*PNG|تنزيل.*PNG|تصدير.*PNG|تصدير المقارنة/i })
      .first();
    await expect(comparePngBtn).toBeVisible();
    const [compareDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      comparePngBtn.click(),
    ]);
    const comparePng = verifyPngBuffer(await readDownloadBuffer(compareDl), { inspectPixels: true });
    expect(comparePng.validSignature).toBe(true);
    expect(comparePng.width).toBeGreaterThanOrEqual(200);
    expect(comparePng.height).toBeGreaterThanOrEqual(150);
    expect(comparePng.uniqueColorSamples).toBeGreaterThanOrEqual(3);
  });
});
