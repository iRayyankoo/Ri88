import { PDFDocument } from 'pdf-lib';
import {
  test,
  expect,
  gotoTool,
  readWorkspaceTextAndInputs,
  readDownloadBuffer,
  clickAndCaptureDownload,
  waitForCanvasReady,
  waitForVisualPreviewReady,
  getCenteredCanvasBox,
  toggleToolCheckbox,
} from './helpers/test-base';
import {
  LEGACY_DEPRECATED_DOMAIN,
  NEW_PDF_SLUGS,
  OCR_EXPECTED_TEXT,
  PDF_STUDIO_SLUGS,
  SECRET_TEXT_NORM_RECT,
  SECRET_TEXT_TOKEN,
  createComparePdfPair,
  createEmbeddedImagesPdfBuffer,
  createMetadataRichPdfBuffer,
  createScannedOcrPdfBuffer,
  createSecretRedactionPdfBuffer,
  createSyntheticPdfBuffer,
  extractPdfWithPdfJs,
  inspectDocxBuffer,
  inspectPdfBuffer,
  inspectPdfMetadataViaPdfLib,
  parseZipEntries,
  verifyPdfPasswordProtection,
} from './helpers/fixtures';

function isValidImageMagic(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp =
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50;
  return isJpeg || isPng || isWebp;
}

test.describe('Tier 1 — Ri88 PDF Studio Hub, SEO & All 13 New + Enhanced PDF Tools', () => {
  test('/tools/pdf Studio Hub renders all 25 tools in 5 groups, live Arabic search, JSON-LD, Dark/Light, responsive 0 overflow & homepage Bento link', async ({
    page,
  }) => {
    const res = await page.goto('/tools/pdf', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('h1').first()).toBeVisible();

    // Privacy badge
    await expect(
      page.getByText(/معالجة محلية\s*100%.*(متصفح|جهاز|خادم)/).first()
    ).toBeVisible();

    // All 5 Arabic groups
    await expect(page.getByText(/التنظيم/).first()).toBeVisible();
    await expect(page.getByText(/التوقيع والتعديل/).first()).toBeVisible();
    await expect(page.getByText(/الأمان والتعتيم/).first()).toBeVisible();
    await expect(page.getByText(/التحويل.*OCR|OCR.*التحويل/i).first()).toBeVisible();
    await expect(page.getByText(/الأدوات المتقدمة/).first()).toBeVisible();

    // All 25 PDF tool links present
    expect(PDF_STUDIO_SLUGS.length).toBe(25);
    for (const slug of PDF_STUDIO_SLUGS) {
      await expect(
        page.locator(`a[href="/tools/${slug}"]`).first(),
        `Expected /tools/pdf to link to /tools/${slug}`
      ).toBeVisible();
    }

    // Live Arabic search & clear (scoped to main)
    const main = page.locator('main');
    const searchInput = main
      .locator('[data-testid="pdf-studio-search"], input[type="search"], input[placeholder*="ابحث"]')
      .first();
    await expect(searchInput).toBeVisible();
    await searchInput.fill('تشفير');
    await expect(main.locator('a[href="/tools/pdf-protect"]').first()).toBeVisible();
    const filteredCount = await main
      .locator('a[href^="/tools/pdf-"], a[href="/tools/img-to-pdf"], a[href="/tools/md-html-to-pdf"]')
      .count();
    expect(filteredCount).toBeGreaterThanOrEqual(1);
    expect(filteredCount).toBeLessThan(25);

    await searchInput.fill('');
    await expect(main.locator('a[href="/tools/pdf-merge"]').first()).toBeVisible();
    await expect(main.locator('a[href="/tools/md-html-to-pdf"]').first()).toBeVisible();

    // JSON-LD structured data
    const jsonLdScripts = page.locator('script[type="application/ld+json"]');
    const scriptCount = await jsonLdScripts.count();
    expect(scriptCount).toBeGreaterThanOrEqual(1);
    const jsonLdContents = await jsonLdScripts.evaluateAll((els) =>
      els.map((el) => el.textContent ?? '')
    );
    for (const raw of jsonLdContents) {
      expect(() => JSON.parse(raw)).not.toThrow();
    }
    expect(jsonLdContents.join('\n')).toContain('https://www.ri88.org/tools/pdf');

    // Dark / Light toggle
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    const themeToggle = page
      .locator('button[data-header-action="theme"]')
      .or(page.getByRole('button', { name: /تبديل مظهر الموقع/ }))
      .first();
    await expect(themeToggle).toBeVisible();
    await themeToggle.click();
    const toggledTheme = await page.locator('html').getAttribute('data-theme');
    expect(toggledTheme).not.toBe(initialTheme);

    // Desktop (1440x900) zero horizontal overflow
    await page.setViewportSize({ width: 1440, height: 900 });
    const desktopDims = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      c: document.documentElement.clientWidth,
    }));
    expect(desktopDims.s).toBeLessThanOrEqual(desktopDims.c + 2);

    // Mobile (375x812) zero horizontal overflow
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileDims = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      c: document.documentElement.clientWidth,
    }));
    expect(mobileDims.s).toBeLessThanOrEqual(mobileDims.c + 2);

    // Homepage PDF Bento card area link to /tools/pdf
    await page.setViewportSize({ width: 1440, height: 900 });
    const homeRes = await page.goto('/', { waitUntil: 'networkidle' });
    expect(homeRes?.status()).toBe(200);
    const pdfBentoCard = page.locator('button[data-bento-card="pdf"]').first();
    await expect(pdfBentoCard).toBeVisible();

    const directHubLink = page.locator('a[href="/tools/pdf"]').first();
    if ((await directHubLink.count()) > 0 && (await directHubLink.isVisible())) {
      await directHubLink.click();
    } else {
      await pdfBentoCard.click();
      const drawer = page.locator('[data-testid="hub-tools-drawer"]');
      await expect(drawer).toBeVisible();
      const drawerStudioLink = drawer.locator('a[href="/tools/pdf"]');
      const drawerHubLink =
        (await drawerStudioLink.count()) > 0
          ? drawerStudioLink.first()
          : page.locator('a[href="/tools/pdf"]').first();
      await expect(drawerHubLink).toBeVisible();
      await drawerHubLink.click();
    }
    await page.waitForURL('**/tools/pdf', { timeout: 20_000 });
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('All 13 new PDF tool routes satisfy SEO/SSR contract (HTTP 200, Arabic H1, workspace, FAQ <details>, 3 JSON-LD schemas)', async ({
    request,
    page,
  }) => {
    expect(NEW_PDF_SLUGS.length).toBe(13);

    await Promise.all(
      NEW_PDF_SLUGS.map(async (slug) => {
        const res = await request.get(`/tools/${slug}`);
        expect(res.status(), `Expected HTTP 200 on /tools/${slug}`).toBe(200);
        const html = await res.text();
        expect(html, `/tools/${slug} missing workspace landmark`).toContain('مساحة عمل الأداة');
        expect(html, `/tools/${slug} missing Arabic H1`).toMatch(/<h1[^>]*>[\s\S]*[\u0600-\u06FF]/);
        expect(html, `/tools/${slug} missing FAQ <details>`).toContain('<details');
        expect(html, `/tools/${slug} missing SoftwareApplication JSON-LD`).toContain(
          'SoftwareApplication'
        );
        expect(html, `/tools/${slug} missing FAQPage JSON-LD`).toContain('FAQPage');
        expect(html, `/tools/${slug} missing BreadcrumbList JSON-LD`).toContain('BreadcrumbList');
        expect(html, `/tools/${slug} leaked deprecated domain`).not.toContain(
          LEGACY_DEPRECATED_DOMAIN
        );
      })
    );

    // Live browser verification of JSON-LD count & FAQ accordion on representative new route
    const area = await gotoTool(page, 'pdf-sign');
    await expect(area).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(3);
    await expect(page.locator('details').first()).toBeVisible();
  });

  test('pdf-sign applies typed Arabic & freehand canvas signatures on live preview with zero WinAnsi errors', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-sign');
    const originalPdf = await createSyntheticPdfBuffer(2, 'Ri88 Sign Contract');

    const pdfInput = area
      .locator('input[type="file"][accept*="pdf"]')
      .or(area.locator('input[type="file"]'))
      .first();
    await pdfInput.setInputFiles({
      name: 'contract-to-sign.pdf',
      mimeType: 'application/pdf',
      buffer: originalPdf,
    });

    // Wait for live PDF page preview canvas (DOM-order independent)
    await expect
      .poll(async () => area.locator('canvas').count(), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(1);
    const previewScoped = area.locator('[data-testid="pdf-page-preview"] canvas');
    const previewCanvas =
      (await previewScoped.count()) > 0 ? previewScoped.first() : area.locator('canvas').last();
    await waitForCanvasReady(previewCanvas, 100);

    // 1. Typed Arabic signature (required)
    const typedTabTestId = area.locator('[data-testid="sign-tab-typed"]');
    const typedTab =
      (await typedTabTestId.count()) > 0
        ? typedTabTestId.first()
        : area
            .getByRole('button', { name: /مكتوب|كتابة|نصي|مطبوع/ })
            .or(area.getByRole('tab', { name: /مكتوب|كتابة|نصي|مطبوع/ }))
            .first();
    await expect(typedTab, 'Expected typed Arabic signature tab/button to be visible').toBeVisible();
    await typedTab.click();

    const sigInputTestId = area.locator('[data-testid="signature-typed-input"]');
    const sigTextInput =
      (await sigInputTestId.count()) > 0
        ? sigInputTestId.first()
        : area.locator('input[type="text"], input:not([type]):not([readonly])').first();
    await expect(sigTextInput, 'Expected Arabic signature text input to be visible').toBeVisible();
    await sigTextInput.fill('مؤسسة النور التجارية');

    const placeBtnTestId = area.locator('[data-testid="sign-add-overlay-btn"]');
    const placeBtn =
      (await placeBtnTestId.count()) > 0
        ? placeBtnTestId.first()
        : area
            .getByRole('button', { name: /إضافة التوقيع|إدراج التوقيع|إضافة للمستند|وضع التوقيع/ })
            .first();
    if ((await placeBtn.count()) > 0 && (await placeBtn.isVisible())) {
      await expect(placeBtn).toBeEnabled({ timeout: 10_000 });
      await placeBtn.click();
    }

    // 2. Freehand draw signature on drawing pad (required)
    const drawTabTestId = area.locator('[data-testid="sign-tab-draw"]');
    const drawTab =
      (await drawTabTestId.count()) > 0
        ? drawTabTestId.first()
        : area
            .getByRole('button', { name: /رسم|يدوي/ })
            .or(area.getByRole('tab', { name: /رسم|يدوي/ }))
            .first();
    await expect(drawTab, 'Expected freehand draw signature tab/button to be visible').toBeVisible();
    await drawTab.click();

    await expect
      .poll(async () => area.locator('canvas').count(), {
        timeout: 10_000,
        message: 'Expected both PDF preview canvas and freehand drawing pad canvas to be mounted',
      })
      .toBeGreaterThanOrEqual(2);

    // Identify drawing pad canvas distinctly from previewCanvas (DOM-order independent)
    const explicitDrawPad = area.locator('[data-testid="signature-draw-canvas"]');
    let padCanvas = explicitDrawPad.first();
    if ((await explicitDrawPad.count()) === 0) {
      const previewHandle = await previewCanvas.elementHandle();
      let padIndex = -1;
      const canvasCount = await area.locator('canvas').count();
      for (let i = 0; i < canvasCount; i += 1) {
        const h = await area.locator('canvas').nth(i).elementHandle();
        const isSame =
          previewHandle !== null &&
          h !== null &&
          (await h.evaluate((a, b) => a === b, previewHandle));
        await h?.dispose();
        if (!isSame) {
          padIndex = i;
          break;
        }
      }
      await previewHandle?.dispose();
      expect(padIndex, 'Expected a distinct freehand drawing pad canvas').toBeGreaterThanOrEqual(0);
      padCanvas = area.locator('canvas').nth(padIndex);
    }

    await waitForCanvasReady(padCanvas, 80);
    const padBox = await getCenteredCanvasBox(padCanvas, 50, 50);
    await page.mouse.move(padBox.x + padBox.width * 0.2, padBox.y + padBox.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(padBox.x + padBox.width * 0.75, padBox.y + padBox.height * 0.4, {
      steps: 8,
    });
    await page.mouse.up();
    const drawAddBtnTestId = area.locator('[data-testid="sign-add-overlay-btn"]');
    const drawAddBtn =
      (await drawAddBtnTestId.count()) > 0
        ? drawAddBtnTestId.first()
        : area
            .getByRole('button', { name: /إضافة التوقيع|إدراج التوقيع|إضافة للمستند|وضع التوقيع/ })
            .first();
    if ((await drawAddBtn.count()) > 0 && (await drawAddBtn.isVisible())) {
      await expect(drawAddBtn).toBeEnabled({ timeout: 10_000 });
      await drawAddBtn.click();
    }

    // Place on preview canvas (centered in viewport first)
    const previewBox = await getCenteredCanvasBox(previewCanvas, 50, 50);
    await page.mouse.click(
      previewBox.x + previewBox.width * 0.55,
      previewBox.y + previewBox.height * 0.72
    );

    const explicitSignExport = area.locator('[data-testid="sign-export-btn"]');
    const submitBtn =
      (await explicitSignExport.count()) > 0
        ? explicitSignExport.first()
        : area
            .locator('button:not([data-pipeline-target])')
            .filter({ hasText: /تطبيق التوقيع|حفظ|تصدير|تحميل.*PDF|إنشاء/ })
            .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|مسح/ })
            .last();
    await expect(submitBtn).toBeEnabled({ timeout: 10_000 });

    const download = await clickAndCaptureDownload(page, area, submitBtn);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(2);
    expect(meta.byteLength).toBeGreaterThan(originalPdf.byteLength);
    await expect(area).not.toContainText('WinAnsi');
  });

  test('pdf-annotate adds Arabic text, Hijri date & checkmark/highlight on live preview with zero WinAnsi errors', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-annotate');
    const originalPdf = await createSyntheticPdfBuffer(2, 'Ri88 Annotate Doc');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'annotate-me.pdf',
      mimeType: 'application/pdf',
      buffer: originalPdf,
    });

    await expect
      .poll(async () => area.locator('canvas').count(), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(1);
    const previewScoped = area.locator('[data-testid="pdf-page-preview"] canvas');
    const previewCanvas =
      (await previewScoped.count()) > 0 ? previewScoped.first() : area.locator('canvas').first();
    await waitForCanvasReady(previewCanvas, 100);

    const clickPreviewAt = async (rx: number, ry: number): Promise<void> => {
      const box = await getCenteredCanvasBox(previewCanvas, 50, 50);
      await page.mouse.click(box.x + box.width * rx, box.y + box.height * ry);
    };

    // 1. Arabic RTL text annotation (required)
    const textTabTestId = area.locator('[data-testid="annotate-tab-text"]');
    const textToolBtn =
      (await textTabTestId.count()) > 0
        ? textTabTestId.first()
        : area.getByRole('button', { name: /نص|إضافة نص/ }).first();
    await expect(textToolBtn, 'Expected Arabic text annotation tool button').toBeVisible();
    await textToolBtn.click();

    const textInputTestId = area.locator('[data-testid="annotate-text-input"]');
    const textInput =
      (await textInputTestId.count()) > 0
        ? textInputTestId.first()
        : area.locator('textarea:not([readonly]), input[type="text"], input:not([type])').first();
    await expect(textInput, 'Expected Arabic annotation text input').toBeVisible();
    await textInput.fill('معتمد للمراجعة النهائية — شركة أفق');

    const addTextBtn = area
      .getByRole('button', { name: /إضافة النص للصفحة|إضافة النص/ })
      .first();
    if ((await addTextBtn.count()) > 0 && (await addTextBtn.isVisible())) {
      await expect(addTextBtn).toBeEnabled({ timeout: 10_000 });
      await addTextBtn.click();
    }
    await clickPreviewAt(0.5, 0.3);

    // 2. Hijri date badge (required)
    const dateTabTestId = area.locator('[data-testid="annotate-tab-date"]');
    const dateBtn =
      (await dateTabTestId.count()) > 0
        ? dateTabTestId.first()
        : area.getByRole('button', { name: /تاريخ|هجري/ }).first();
    await expect(dateBtn, 'Expected Hijri date annotation button').toBeVisible();
    await dateBtn.click();

    const addHijriTestId = area.locator('[data-testid="annotate-add-hijri-btn"]');
    const addHijriBtn =
      (await addHijriTestId.count()) > 0
        ? addHijriTestId.first()
        : area.getByRole('button', { name: /إضافة التاريخ الهجري|التاريخ الهجري/ }).first();
    if ((await addHijriBtn.count()) > 0 && (await addHijriBtn.isVisible())) {
      await expect(addHijriBtn).toBeEnabled({ timeout: 10_000 });
      await addHijriBtn.click();
    }
    await clickPreviewAt(0.35, 0.45);

    // 3. Checkmark or highlight (required)
    const badgeTabTestId = area.locator('[data-testid="annotate-tab-badge"]');
    const markBtn =
      (await badgeTabTestId.count()) > 0
        ? badgeTabTestId.first()
        : area.getByRole('button', { name: /علامات|صح|علامة|✓|تمييز|تظليل|مربع/ }).first();
    await expect(markBtn, 'Expected checkmark/highlight annotation button').toBeVisible();
    await markBtn.click();

    const addCheckTestId = area.locator('[data-testid="annotate-add-check-btn"]');
    const addCheckBtn =
      (await addCheckTestId.count()) > 0
        ? addCheckTestId.first()
        : area.getByRole('button', { name: /إضافة علامة صح|علامة صح/ }).first();
    if ((await addCheckBtn.count()) > 0 && (await addCheckBtn.isVisible())) {
      await expect(addCheckBtn).toBeEnabled({ timeout: 10_000 });
      await addCheckBtn.click();
    }
    await clickPreviewAt(0.65, 0.58);

    const explicitAnnotateExport = area.locator('[data-testid="annotate-export-btn"]');
    const saveBtn =
      (await explicitAnnotateExport.count()) > 0
        ? explicitAnnotateExport.first()
        : area
            .locator('button:not([data-pipeline-target])')
            .filter({ hasText: /حفظ|تطبيق|تصدير|تحميل/ })
            .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|مسح/ })
            .last();
    await expect(saveBtn).toBeEnabled({ timeout: 10_000 });

    const download = await clickAndCaptureDownload(page, area, saveBtn);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(2);
    expect(meta.byteLength).toBeGreaterThan(originalPdf.byteLength);
    await expect(area).not.toContainText('WinAnsi');
  });

  test('pdf-header-footer stamps Arabic header & {n}/{total} footer onto a 2-page PDF with zero WinAnsi errors', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-header-footer');
    const originalPdf = await createSyntheticPdfBuffer(2, 'Ri88 HeaderFooter Doc');

    const pdfInput = area
      .locator('input[type="file"][accept*="pdf"]')
      .or(area.locator('input[type="file"]'))
      .first();
    await pdfInput.setInputFiles({
      name: 'report-hf.pdf',
      mimeType: 'application/pdf',
      buffer: originalPdf,
    });

    const headerTestId = area.locator('[data-testid="hf-header-right"]');
    const headerLabeled = area.getByLabel(/رأس|ترويسة|علوي|أعلى/i).first();
    const headerInput =
      (await headerTestId.count()) > 0
        ? headerTestId.first()
        : (await headerLabeled.count()) > 0
          ? headerLabeled
          : area.locator('input[type="text"], input:not([type])').first();
    await expect(headerInput).toBeVisible();
    await headerInput.fill('تقرير رسمي — Ri88');

    const footerTestId = area.locator('[data-testid="hf-footer-center"]');
    const footerLabeled = area.getByLabel(/تذييل|سفلي|أسفل/i).first();
    const footerInput =
      (await footerTestId.count()) > 0
        ? footerTestId.first()
        : (await footerLabeled.count()) > 0
          ? footerLabeled
          : area.locator('input[type="text"], input:not([type])').nth(1);
    await expect(footerInput, 'Expected footer text input to be visible').toBeVisible();
    await footerInput.fill('صفحة {n} من {total}');

    const applyBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تطبيق|إضافة|حفظ|تصدير|تحميل/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|شعار/ })
      .last();
    await expect(applyBtn).toBeEnabled();

    const download = await clickAndCaptureDownload(page, area, applyBtn);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(2);
    expect(meta.byteLength).toBeGreaterThan(originalPdf.byteLength);
    await expect(area).not.toContainText('WinAnsi');
  });

  test('pdf-protect (AES-256) + pdf-unlock round-trip proves genuine password enforcement and clean decryption', async ({
    page,
  }) => {
    const password = 'Ri88Aes256#2026';
    const originalPdf = await createSyntheticPdfBuffer(2, 'Ri88 Protected Payload');

    // Step 1: Protect with AES-256
    const protectArea = await gotoTool(page, 'pdf-protect');
    await protectArea.locator('input[type="file"]').first().setInputFiles({
      name: 'sensitive.pdf',
      mimeType: 'application/pdf',
      buffer: originalPdf,
    });

    const pwInputs = protectArea.locator('input[type="password"]');
    await expect(pwInputs.first()).toBeVisible();
    await pwInputs.first().fill(password);
    if ((await pwInputs.count()) >= 2 && (await pwInputs.nth(1).isVisible())) {
      await pwInputs.nth(1).fill(password);
    }

    // Require permission checkbox control visible & toggle it
    const permRegex = /طباعة|نسخ|تعديل|صلاحيات/;
    const permLabel = protectArea.locator('label').filter({ hasText: permRegex }).first();
    await expect(permLabel, 'Expected PDF permission checkbox to be visible').toBeVisible();
    await toggleToolCheckbox(protectArea, permRegex);

    const protectBtn = protectArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /حماية|تشفير|قفل|تطبيق/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .last();
    await expect(protectBtn).toBeEnabled();

    const encDownload = await clickAndCaptureDownload(page, protectArea, protectBtn);
    expect(encDownload.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const encBuf = await readDownloadBuffer(encDownload);

    // Cryptographic verification via pdfjs-dist
    const verification = await verifyPdfPasswordProtection(encBuf, password);
    expect(verification.hasEncryptMarker).toBe(true);
    expect(verification.withoutPassword).toEqual({
      rejected: true,
      errorName: 'PasswordException',
      errorCode: 1,
    });
    expect(verification.withWrongPassword).toEqual({
      rejected: true,
      errorName: 'PasswordException',
      errorCode: 2,
    });
    expect(verification.withCorrectPassword.pageCount).toBe(2);

    // Step 2: Unlock encrypted PDF with correct password
    const unlockArea = await gotoTool(page, 'pdf-unlock');
    await unlockArea.locator('input[type="file"]').first().setInputFiles({
      name: 'sensitive-protected.pdf',
      mimeType: 'application/pdf',
      buffer: encBuf,
    });

    const unlockPw = unlockArea
      .locator('input[type="password"]')
      .or(unlockArea.getByLabel(/كلمة المرور|كلمة السر/))
      .first();
    await expect(unlockPw).toBeVisible();
    await unlockPw.fill(password);

    const unlockBtn = unlockArea
      .locator('button:not([title="إزالة الملف"]):not([data-pipeline-target])')
      .filter({ hasText: /فك|إزالة|فتح|حفظ|تحميل/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|إزالة الملف/ })
      .last();
    await expect(unlockBtn).toBeEnabled();

    const unlockedDownload = await clickAndCaptureDownload(page, unlockArea, unlockBtn);
    expect(unlockedDownload.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const unlockedBuf = await readDownloadBuffer(unlockedDownload);

    expect(unlockedBuf.includes('/Encrypt')).toBe(false);
    const extracted = await extractPdfWithPdfJs(unlockedBuf);
    expect(extracted.pageCount).toBe(2);
    expect(extracted.fullText).toContain('Ri88 Protected Payload');
  });

  test('pdf-redact performs True Raster Redaction: secret token is 0% extractable while Page 2 stays intact', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-redact');
    const secretPdf = await createSecretRedactionPdfBuffer();

    // Sanity check fixture contains secret before redaction
    const before = await extractPdfWithPdfJs(secretPdf);
    expect(before.pages[0]).toContain(SECRET_TEXT_TOKEN);
    expect(before.pages[1]).toContain('PUBLIC_PAGE_2_UNTOUCHED');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'secret-doc.pdf',
      mimeType: 'application/pdf',
      buffer: secretPdf,
    });

    await expect
      .poll(async () => area.locator('canvas').count(), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(1);
    const previewScoped = area.locator('[data-testid="pdf-page-preview"] canvas');
    const previewCanvas =
      (await previewScoped.count()) > 0 ? previewScoped.first() : area.locator('canvas').first();
    await waitForCanvasReady(previewCanvas, 100);
    if ((await area.locator('[data-testid="pdf-page-preview"]').count()) > 0) {
      await expect(area.locator('[data-testid="pdf-redact-draw-layer"]')).toBeVisible({
        timeout: 15_000,
      });
    }
    const box = await getCenteredCanvasBox(previewCanvas, 50, 50);

    const startX = box.x + box.width * SECRET_TEXT_NORM_RECT.x1;
    const startY = box.y + box.height * SECRET_TEXT_NORM_RECT.y1;
    const endX = box.x + box.width * SECRET_TEXT_NORM_RECT.x2;
    const endY = box.y + box.height * SECRET_TEXT_NORM_RECT.y2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(endX, endY, { steps: 12 });
    await page.mouse.up();

    const redactBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تعتيم|طمس|تطبيق|حفظ|تحميل/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|مسح|حذف|تراجع/ })
      .last();
    await expect(redactBtn).toBeEnabled();

    const download = await clickAndCaptureDownload(page, area, redactBtn, undefined, 30_000);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const redactedBuf = await readDownloadBuffer(download);

    // True Raster Redaction proof: 0% extractable text & absent from raw bytes
    const after = await extractPdfWithPdfJs(redactedBuf);
    expect(after.pageCount).toBe(2);
    expect(after.fullText).not.toContain(SECRET_TEXT_TOKEN);
    expect(after.pages[0]).not.toContain(SECRET_TEXT_TOKEN);
    expect(redactedBuf.toString('latin1')).not.toContain(SECRET_TEXT_TOKEN);
    expect(after.pages[1]).toContain('PUBLIC_PAGE_2_UNTOUCHED');
  });

  test('pdf-metadata inspects all metadata fields and completely scrubs all 8 Info fields + XMP /Metadata stream', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-metadata');
    const richPdf = await createMetadataRichPdfBuffer();

    const beforeMeta = await inspectPdfMetadataViaPdfLib(richPdf);
    expect(beforeMeta.title).toBe('Ri88 Confidential Spec 2026');
    expect(beforeMeta.hasXmpMetadata).toBe(true);

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'metadata-rich.pdf',
      mimeType: 'application/pdf',
      buffer: richPdf,
    });

    // Verify inspected metadata appears in workspace/inputs
    await expect
      .poll(async () => readWorkspaceTextAndInputs(area))
      .toContain('Ri88 Confidential Spec 2026');
    await expect
      .poll(async () => readWorkspaceTextAndInputs(area))
      .toContain('Ri88 QA Auditor');

    const scrubBtn = area
      .locator('button:not([title="إزالة الملف"]):not([data-pipeline-target])')
      .filter({ hasText: /مسح|حذف جميع|تنظيف|إزالة جميع|إزالة البيانات/i })
      .filter({ hasNotText: /إزالة الملف|اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .first();
    await expect(scrubBtn).toBeVisible();
    await expect(scrubBtn).toBeEnabled();

    const download = await clickAndCaptureDownload(page, area, scrubBtn, /تحميل|تنزيل/);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const scrubbedBuf = await readDownloadBuffer(download);

    const afterMeta = await inspectPdfMetadataViaPdfLib(scrubbedBuf);
    expect(afterMeta.pageCount).toBe(2);
    expect(afterMeta.title || '').toBe('');
    expect(afterMeta.author || '').toBe('');
    expect(afterMeta.subject || '').toBe('');
    expect(afterMeta.keywords || '').toBe('');
    expect(afterMeta.creator || '').toBe('');
    expect(afterMeta.producer || '').toBe('');
    expect(afterMeta.hasCreationDate).toBe(false);
    expect(afterMeta.hasModificationDate).toBe(false);
    expect(afterMeta.hasXmpMetadata).toBe(false);

    const pdfjsAfter = await extractPdfWithPdfJs(scrubbedBuf);
    expect(pdfjsAfter.pageCount).toBe(2);
    expect(pdfjsAfter.hasXmpMetadata).toBe(false);
  });

  test('pdf-ocr executes 100% local OCR (zero external CDN) and exports TXT + Searchable PDF', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const scannedPdf = await createScannedOcrPdfBuffer();
    const beforeOcr = await extractPdfWithPdfJs(scannedPdf);
    expect(beforeOcr.fullText).toBe('');

    const area = await gotoTool(page, 'pdf-ocr');
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'scanned-hello.pdf',
      mimeType: 'application/pdf',
      buffer: scannedPdf,
    });

    // Prefer English or bilingual mode for "HELLO 2026"
    const langSelect = area.locator('select').first();
    if ((await langSelect.count()) > 0 && (await langSelect.isVisible())) {
      const options = await langSelect.locator('option').evaluateAll((els) =>
        els.map((el) => ({
          value: (el as HTMLOptionElement).value,
          text: (el.textContent ?? '').trim(),
        }))
      );
      const engOpt = options.find((o) => /^eng$/i.test(o.value) || /إنجليزي|English/i.test(o.text));
      if (engOpt) {
        await langSelect.selectOption(engOpt.value);
      }
    } else {
      const engBtn = area.getByRole('button', { name: /إنجليزي|English|\beng\b/i }).first();
      if ((await engBtn.count()) > 0 && (await engBtn.isVisible())) {
        await engBtn.click();
      }
    }

    const startBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /بدء|تشغيل|استخراج|تعرّ?ف|OCR/i })
      .filter({ hasNotText: /رفع|اختر|اسحب|مفضلة|نسخ الرابط/ })
      .first();
    await expect(startBtn).toBeEnabled();
    await startBtn.click();

    // Wait for local OCR recognition to produce text
    await expect
      .poll(async () => (await readWorkspaceTextAndInputs(area)).toUpperCase(), {
        timeout: 75_000,
        message: `Expected local OCR output to recognize "${OCR_EXPECTED_TEXT}"`,
      })
      .toMatch(/HELLO[\s\S]*2026/);

    // 1. Export TXT
    const txtBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /TXT|تحميل النص|تصدير نص/i })
      .first();
    await expect(txtBtn).toBeVisible();
    const [txtDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 20_000 }),
      txtBtn.click(),
    ]);
    expect(txtDownload.suggestedFilename().toLowerCase()).toMatch(/\.txt$/);
    const txtContent = (await readDownloadBuffer(txtDownload)).toString('utf8').toUpperCase();
    expect(txtContent).toMatch(/HELLO/);
    expect(txtContent).toMatch(/2026/);

    // 2. Export Searchable PDF and verify invisible text layer via pdfjs-dist
    const searchableBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /قابل للبحث|Searchable|تحميل PDF|تصدير PDF/i })
      .first();
    await expect(searchableBtn).toBeVisible();
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 45_000 }),
      searchableBtn.click(),
    ]);
    expect(pdfDownload.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const searchableBuf = await readDownloadBuffer(pdfDownload);
    const searchableMeta = await inspectPdfBuffer(searchableBuf);
    expect(searchableMeta.header).toBe('%PDF-');
    expect(searchableMeta.pageCount).toBe(1);

    const extracted = await extractPdfWithPdfJs(searchableBuf);
    expect(extracted.fullText.toUpperCase()).toMatch(/HELLO/);
    expect(extracted.fullText.toUpperCase()).toMatch(/2026/);
  });

  test('pdf-to-word exports both Editable RTL .docx (<w:bidi/> + <w:rtl/>) and Layout-Preserved Image .docx (word/media/)', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-to-word');
    const sourcePdf = await createSyntheticPdfBuffer(2, 'Ri88 Word Conversion');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'word-source.pdf',
      mimeType: 'application/pdf',
      buffer: sourcePdf,
    });

    // Transparent privacy note visible
    await expect(
      area.getByText(/محلي|متصفح|لا يغادر|خصوصية|لا تُرفع/).first()
    ).toBeVisible();

    // Mode A: Editable Arabic RTL .docx
    const editableMode = area
      .getByRole('button', { name: /قابل للتعديل|نصي|تحرير/i })
      .or(area.getByRole('tab', { name: /قابل للتعديل|نصي|تحرير/i }))
      .or(area.locator('label').filter({ hasText: /قابل للتعديل|نصي|تحرير/i }))
      .first();
    await expect(editableMode, 'Expected Editable RTL DOCX mode control').toBeVisible();
    await editableMode.click();

    const convertBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تحويل|إنشاء|بدء|تصدير/i })
      .filter({
        hasNotText: /مجدداً|اختر|اسحب|رفع|مفضلة|نسخ الرابط|قابل للتعديل|تخطيط|صور|محافظ|نسخة طبق/i,
      })
      .last();
    await expect(convertBtn).toBeEnabled();

    const dlA = await clickAndCaptureDownload(page, area, convertBtn, /تحميل|تنزيل/i, 30_000);
    expect(dlA.suggestedFilename().toLowerCase()).toMatch(/\.docx$/);
    const docxA = inspectDocxBuffer(await readDownloadBuffer(dlA));
    expect(docxA.hasContentTypes).toBe(true);
    expect(docxA.hasRels).toBe(true);
    expect(docxA.hasBidi).toBe(true);
    expect(docxA.hasRtl).toBe(true);
    expect(docxA.documentXml).toContain('Ri88 Word Conversion');

    // Mode B: Layout-Preserved Image-per-Page .docx
    const layoutMode = area
      .getByRole('button', { name: /تخطيط|صور|محافظ|نسخة طبق/i })
      .or(area.getByRole('tab', { name: /تخطيط|صور|محافظ|نسخة طبق/i }))
      .or(area.locator('label').filter({ hasText: /تخطيط|صور|محافظ|نسخة طبق/i }))
      .first();
    await expect(layoutMode).toBeVisible();
    await layoutMode.click();

    const dlB = await clickAndCaptureDownload(page, area, convertBtn, /تحميل|تنزيل/i, 35_000);
    expect(dlB.suggestedFilename().toLowerCase()).toMatch(/\.docx$/);
    const docxB = inspectDocxBuffer(await readDownloadBuffer(dlB));
    expect(docxB.hasContentTypes).toBe(true);
    expect(docxB.hasRels).toBe(true);
    expect(docxB.hasDrawingImage).toBe(true);
    expect(docxB.mediaFiles.length).toBeGreaterThanOrEqual(2);
  });

  test('md-html-to-pdf renders live Arabic RTL preview and exports a clean multi-page A4 PDF', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'md-html-to-pdf');

    const sections = Array.from({ length: 14 }, (_, idx) => {
      const n = idx + 1;
      return [
        `## البند رقم ${n}: التزامات الجودة والخصوصية`,
        `تلتزم الجهة المنفذة بتقديم خدمات التحول الرقمي وفق أعلى معايير أمن المعلومات المحلية داخل المتصفح دون إرسال أي مستندات إلى خوادم خارجية، مع مراجعة دورية لكل مرحلة من مراحل التنفيذ (${n}).`,
        `- التحقق من سلامة التنسيق العربي واتجاه القراءة من اليمين إلى اليسار.`,
        `- توثيق جميع المخرجات بصيغة PDF عالية الدقة ومناسبة للطباعة الرسمية.`,
      ].join('\n\n');
    }).join('\n\n');

    const markdownDoc = `# عقد تقديم خدمات تقنية — Ri88\n\n${sections}`;

    const editor = area.locator('textarea:not([readonly])').first();
    await expect(editor).toBeVisible();
    await editor.fill(markdownDoc);

    // Live preview renders Arabic heading
    await expect(area).toContainText('عقد تقديم خدمات تقنية — Ri88');

    const exportBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تحويل|تصدير|إنشاء|تحميل.*PDF/i })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .last();
    await expect(exportBtn).toBeEnabled();

    const download = await clickAndCaptureDownload(page, area, exportBtn, undefined, 30_000);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const pdfBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(pdfBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBeGreaterThanOrEqual(2);

    const loaded = await PDFDocument.load(pdfBuf);
    const { width, height } = loaded.getPage(0).getSize();
    expect(Math.round(Math.min(width, height))).toBeGreaterThanOrEqual(580);
    expect(Math.round(Math.max(width, height))).toBeGreaterThanOrEqual(820);
    await expect(area).not.toContainText('WinAnsi');
  });

  test('pdf-compare displays visual diff canvas and text diff tokens for differing PDFs', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-compare');
    const { pdfA, pdfB } = await createComparePdfPair();

    const fileInputs = area.locator('input[type="file"]');
    expect(await fileInputs.count()).toBeGreaterThanOrEqual(2);
    await fileInputs.nth(0).setInputFiles({
      name: 'version-a.pdf',
      mimeType: 'application/pdf',
      buffer: pdfA,
    });
    await fileInputs.nth(1).setInputFiles({
      name: 'version-b.pdf',
      mimeType: 'application/pdf',
      buffer: pdfB,
    });

    const compareBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /مقارنة|قارن|بدء/i })
      .filter({ hasNotText: /بصري|نصي|جنباً|النص|فروقات|اختر|اسحب|رفع|مفضلة/ })
      .first();
    if ((await compareBtn.count()) > 0 && (await compareBtn.isVisible()) && (await compareBtn.isEnabled())) {
      await compareBtn.click();
    }

    // Visual diff preview (rendered <canvas> or data:image <img>)
    await waitForVisualPreviewReady(area, 100, 25_000);

    // Switch to text diff tab if separate
    const textTab = area
      .getByRole('button', { name: /نصي|فروقات النص|مقارنة النص/i })
      .or(area.getByRole('tab', { name: /نصي|فروقات النص|مقارنة النص/i }))
      .first();
    if ((await textTab.count()) > 0 && (await textTab.isVisible())) {
      await textTab.click();
    }

    await expect
      .poll(async () => area.innerText(), {
        timeout: 15_000,
        message: 'Expected text diff to contain differing tokens Alpha, Beta, and 250',
      })
      .toMatch(/Alpha/);
    const diffText = await area.innerText();
    expect(diffText).toMatch(/Beta/);
    expect(diffText).toMatch(/\b250\b/);
  });

  test('pdf-nup arranges a 4-page PDF into 1 A4 sheet with 4-per-sheet & Arabic RTL order', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-nup');
    const pdf4 = await createSyntheticPdfBuffer(4, 'Ri88 N-Up Page');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'four-pages.pdf',
      mimeType: 'application/pdf',
      buffer: pdf4,
    });

    // Select 4 pages per sheet (required)
    const fourBtn = area
      .getByRole('button', { name: /^4$|4\s*صفحات|2×2|2x2/i })
      .first();
    if ((await fourBtn.count()) > 0 && (await fourBtn.isVisible())) {
      await fourBtn.click();
    } else {
      const sel = area.locator('select').first();
      await expect(sel, 'Expected 4-per-sheet button or <select> control').toBeVisible();
      await sel.selectOption('4');
    }

    // Enable Arabic RTL reading order (required)
    const rtlLabel = area.locator('label').filter({ hasText: /عربي|يمين|RTL/i }).first();
    if ((await rtlLabel.count()) > 0 && (await rtlLabel.isVisible())) {
      await toggleToolCheckbox(area, /عربي|يمين|RTL/i, true);
    } else {
      const rtlBtn = area.getByRole('button', { name: /عربي|يمين|RTL/i }).first();
      await expect(rtlBtn, 'Expected Arabic RTL reading order toggle control').toBeVisible();
      await rtlBtn.click();
    }

    const submitBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تجميع|دمج|ترتيب|إنشاء|تطبيق|تصدير|تحميل/i })
      .filter({
        hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|^\s*[2469]\s*صفحات|صفحات\s*\/\s*ورقة|RTL|عربي|يمين/i,
      })
      .last();
    await expect(submitBtn).toBeEnabled();

    const download = await clickAndCaptureDownload(page, area, submitBtn);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(1);

    const loaded = await PDFDocument.load(dlBuf);
    const { width, height } = loaded.getPage(0).getSize();
    const shortSide = Math.min(width, height);
    const longSide = Math.max(width, height);
    expect(Math.abs(shortSide - 595)).toBeLessThanOrEqual(10);
    expect(Math.abs(longSide - 842)).toBeLessThanOrEqual(10);
  });

  test('pdf-extract-images extracts >= 2 embedded images into preview gallery & valid ZIP bundle', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-extract-images');
    const embeddedPdf = await createEmbeddedImagesPdfBuffer();

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'with-embedded-images.pdf',
      mimeType: 'application/pdf',
      buffer: embeddedPdf,
    });

    const extractBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /استخراج|فحص|عرض الصور/i })
      .filter({ hasNotText: /ZIP|تحميل|اختر|اسحب|رفع|مفضلة/ })
      .first();
    if ((await extractBtn.count()) > 0 && (await extractBtn.isVisible()) && (await extractBtn.isEnabled())) {
      await extractBtn.click();
    }

    // Wait for extracted gallery previews (>= 2 images)
    const galleryImgs = area.locator('img[src^="blob:"], img[src^="data:image/"]');
    await expect
      .poll(async () => galleryImgs.count(), {
        timeout: 20_000,
        message: 'Expected >= 2 extracted image previews in gallery',
      })
      .toBeGreaterThanOrEqual(2);

    const zipBtn = area.getByRole('button', { name: /ZIP|تحميل الكل|حزمة/i }).first();
    await expect(zipBtn).toBeVisible();
    const [zipDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      zipBtn.click(),
    ]);
    expect(zipDownload.suggestedFilename().toLowerCase()).toMatch(/\.zip$/);

    const entries = parseZipEntries(await readDownloadBuffer(zipDownload));
    const imageEntries = Array.from(entries.entries()).filter(
      ([name, data]) => !name.endsWith('/') && /\.(jpe?g|png|webp)$/i.test(name) && data.length > 0
    );
    expect(imageEntries.length).toBeGreaterThanOrEqual(2);
    for (const [name, data] of imageEntries) {
      expect(isValidImageMagic(data), `Invalid image header for ZIP entry ${name}`).toBe(true);
    }
  });

  test('Enhanced pdf-split ("Split every N pages") splits a 5-page PDF with N=2 into [2, 2, 1] PDF chunks', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-split');
    const pdf5 = await createSyntheticPdfBuffer(5, 'Ri88 EveryN Split');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'five-pages.pdf',
      mimeType: 'application/pdf',
      buffer: pdf5,
    });

    const everyNTab = area
      .getByRole('button', { name: /كل\s*N|كل عدد|تقسيم كل|أجزاء|دفعات|every\s*n/i })
      .or(area.getByRole('tab', { name: /كل\s*N|كل عدد|تقسيم كل|أجزاء|دفعات|every\s*n/i }))
      .filter({ hasNotText: /كل\s*صفحة|كل\s*الصفحات|صفحة مستقلة|صفحة منفصلة/ })
      .first();
    await expect(everyNTab).toBeVisible();
    await everyNTab.click();

    const chunkInput = area.locator('input[type="number"]').first();
    await expect(chunkInput).toBeVisible();
    await chunkInput.fill('2');

    const splitBtn = area
      .locator('button:not([data-pipeline-target]):not([role="tab"])')
      .filter({ hasText: /تقسيم|فصل/i })
      .filter({
        hasNotText: /كل\s*N|كل عدد|كل\s*صفحة|كل\s*الصفحات|نطاق|دفعات|اختر|اسحب|رفع|مفضلة|نسخ الرابط/i,
      })
      .last();
    await expect(splitBtn).toBeEnabled();

    const zipDownload = await clickAndCaptureDownload(
      page,
      area,
      splitBtn,
      /ZIP|تحميل الكل/i,
      25_000
    );
    expect(zipDownload.suggestedFilename().toLowerCase()).toMatch(/\.zip$/);

    const entries = parseZipEntries(await readDownloadBuffer(zipDownload));
    const pdfEntries = Array.from(entries.entries())
      .filter(([name]) => name.toLowerCase().endsWith('.pdf'))
      .sort(([a], [b]) => a.localeCompare(b));

    expect(pdfEntries.length).toBe(3);
    const pageCounts: number[] = [];
    for (const [, data] of pdfEntries) {
      const meta = await inspectPdfBuffer(data);
      expect(meta.header).toBe('%PDF-');
      pageCounts.push(meta.pageCount);
    }
    expect(pageCounts).toEqual([2, 2, 1]);
  });
});
