import {
  test,
  expect,
  gotoTool,
  waitForToolReady,
  readDownloadBuffer,
  clickAndCaptureDownload,
  waitForCanvasReady,
  getCenteredCanvasBox,
  triggerPipelineTo,
} from './helpers/test-base';
import {
  createSyntheticPdfBuffer,
  extractPdfWithPdfJs,
  inspectPdfBuffer,
  verifyPdfPasswordProtection,
} from './helpers/fixtures';

test.describe('Tier 3 — Stirling-Style In-Memory PDF Pipeline, Studio Hub Banner & Cross-Route UX', () => {
  test('Full 6-tool Stirling Pipeline chain (pdf-merge -> pdf-page-num -> pdf-sign -> pdf-compress -> pdf-protect -> pdf-unlock) with ZERO re-upload', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const pipelinePassword = 'Pipeline#2026';

    // Step 1: pdf-merge (1-page + 2-page => 3-page PDF)
    const mergeArea = await gotoTool(page, 'pdf-merge');
    const pdf1 = await createSyntheticPdfBuffer(1, 'Pipeline Part A');
    const pdf2 = await createSyntheticPdfBuffer(2, 'Pipeline Part B');
    await mergeArea.locator('input[type="file"]').first().setInputFiles([
      { name: 'part-a.pdf', mimeType: 'application/pdf', buffer: pdf1 },
      { name: 'part-b.pdf', mimeType: 'application/pdf', buffer: pdf2 },
    ]);
    const mergeBtn = mergeArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /دمج/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة/ })
      .first();
    await expect(mergeBtn).toBeEnabled();
    const mergeDl = await clickAndCaptureDownload(page, mergeArea, mergeBtn);
    const mergeMeta = await inspectPdfBuffer(await readDownloadBuffer(mergeDl));
    expect(mergeMeta.header).toBe('%PDF-');
    expect(mergeMeta.pageCount).toBe(3);

    // Step 2: Pipeline -> pdf-page-num (ZERO re-upload)
    const pageNumArea = await triggerPipelineTo(page, mergeArea, 'pdf-page-num', /ترقيم/);
    const pageNumBtn = pageNumArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /ترقيم|إضافة الأرقام|إضافة أرقام|تطبيق|حفظ|تحميل/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|متابعة بأداة أخرى/ })
      .last();
    await expect(pageNumBtn).toBeEnabled();
    const pageNumDl = await clickAndCaptureDownload(page, pageNumArea, pageNumBtn);
    const pageNumMeta = await inspectPdfBuffer(await readDownloadBuffer(pageNumDl));
    expect(pageNumMeta.header).toBe('%PDF-');
    expect(pageNumMeta.pageCount).toBe(3);

    // Step 3: Pipeline -> pdf-sign (ZERO re-upload)
    const signArea = await triggerPipelineTo(page, pageNumArea, 'pdf-sign', /توقيع/);
    await expect
      .poll(async () => signArea.locator('canvas').count(), { timeout: 15_000 })
      .toBeGreaterThanOrEqual(1);
    const signPreviewScoped = signArea.locator('[data-testid="pdf-page-preview"] canvas');
    const signPreviewCanvas =
      (await signPreviewScoped.count()) > 0
        ? signPreviewScoped.first()
        : signArea.locator('canvas').last();
    await waitForCanvasReady(signPreviewCanvas, 100);

    const typedTabTestId = signArea.locator('[data-testid="sign-tab-typed"]');
    const typedTab =
      (await typedTabTestId.count()) > 0
        ? typedTabTestId.first()
        : signArea
            .getByRole('button', { name: /مكتوب|كتابة|نصي|مطبوع/ })
            .or(signArea.getByRole('tab', { name: /مكتوب|كتابة|نصي|مطبوع/ }))
            .first();
    await expect(typedTab).toBeVisible();
    await typedTab.click();

    const sigInputTestId = signArea.locator('[data-testid="signature-typed-input"]');
    const sigInput =
      (await sigInputTestId.count()) > 0
        ? sigInputTestId.first()
        : signArea.locator('input[type="text"], input:not([type]):not([readonly])').first();
    await expect(sigInput).toBeVisible();
    await sigInput.fill('اعتماد نهائي — Ri88');

    const addSigTestId = signArea.locator('[data-testid="sign-add-overlay-btn"]');
    const addSigBtn =
      (await addSigTestId.count()) > 0
        ? addSigTestId.first()
        : signArea
            .getByRole('button', { name: /إضافة التوقيع|إدراج التوقيع|إضافة للمستند|وضع التوقيع/ })
            .first();
    if ((await addSigBtn.count()) > 0 && (await addSigBtn.isVisible())) {
      await expect(addSigBtn).toBeEnabled({ timeout: 10_000 });
      await addSigBtn.click();
    }

    const previewBox = await getCenteredCanvasBox(signPreviewCanvas, 50, 50);
    await page.mouse.click(
      previewBox.x + previewBox.width * 0.5,
      previewBox.y + previewBox.height * 0.72
    );

    const explicitSignExport = signArea.locator('[data-testid="sign-export-btn"]');
    const signBtn =
      (await explicitSignExport.count()) > 0
        ? explicitSignExport.first()
        : signArea
            .locator('button:not([data-pipeline-target])')
            .filter({ hasText: /تطبيق التوقيع|حفظ|تصدير|تحميل.*PDF|إنشاء/ })
            .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|مسح|متابعة بأداة أخرى/ })
            .last();
    await expect(signBtn).toBeEnabled({ timeout: 10_000 });
    const signDl = await clickAndCaptureDownload(page, signArea, signBtn);
    const signMeta = await inspectPdfBuffer(await readDownloadBuffer(signDl));
    expect(signMeta.header).toBe('%PDF-');
    expect(signMeta.pageCount).toBe(3);

    // Step 4: Pipeline -> pdf-compress (ZERO re-upload)
    const compressArea = await triggerPipelineTo(page, signArea, 'pdf-compress', /ضغط/);
    const compressBtn = compressArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /ضغط|تقليل/ })
      .filter({ hasNotText: /Lossless|Rasterize|هيكلي|إعادة ضغط|اختر|اسحب|رفع|مفضلة|متابعة بأداة أخرى/ })
      .last();
    await expect(compressBtn).toBeEnabled();
    const compressDl = await clickAndCaptureDownload(page, compressArea, compressBtn);
    const compressMeta = await inspectPdfBuffer(await readDownloadBuffer(compressDl));
    expect(compressMeta.header).toBe('%PDF-');
    expect(compressMeta.pageCount).toBe(3);

    // Step 5: Pipeline -> pdf-protect (ZERO re-upload, AES-256 verified)
    const protectArea = await triggerPipelineTo(page, compressArea, 'pdf-protect', /حماية|تشفير/);
    const pwInputs = protectArea.locator('input[type="password"]');
    await expect(pwInputs.first()).toBeVisible();
    await pwInputs.first().fill(pipelinePassword);
    if ((await pwInputs.count()) >= 2 && (await pwInputs.nth(1).isVisible())) {
      await pwInputs.nth(1).fill(pipelinePassword);
    }
    const protectBtn = protectArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /حماية|تشفير|قفل|تطبيق/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|متابعة بأداة أخرى/ })
      .last();
    await expect(protectBtn).toBeEnabled();
    const protectDl = await clickAndCaptureDownload(page, protectArea, protectBtn);
    const protectedBuf = await readDownloadBuffer(protectDl);

    const encCheck = await verifyPdfPasswordProtection(protectedBuf, pipelinePassword);
    expect(encCheck.hasEncryptMarker).toBe(true);
    expect(encCheck.withoutPassword).toEqual({
      rejected: true,
      errorName: 'PasswordException',
      errorCode: 1,
    });
    expect(encCheck.withWrongPassword).toEqual({
      rejected: true,
      errorName: 'PasswordException',
      errorCode: 2,
    });
    expect(encCheck.withCorrectPassword.pageCount).toBe(3);

    // Step 6: Pipeline -> pdf-unlock (ZERO re-upload, final unencrypted 3-page PDF verified)
    const unlockArea = await triggerPipelineTo(
      page,
      protectArea,
      'pdf-unlock',
      /فك.*حماية|فك|إزالة/
    );
    const unlockPw = unlockArea
      .locator('input[type="password"]')
      .or(unlockArea.getByLabel(/كلمة المرور|كلمة السر/))
      .first();
    await expect(unlockPw).toBeVisible();
    await unlockPw.fill(pipelinePassword);
    const unlockBtn = unlockArea
      .locator('button:not([title="إزالة الملف"]):not([data-pipeline-target])')
      .filter({ hasText: /فك|إزالة|فتح|حفظ|تحميل/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|إزالة الملف|متابعة بأداة أخرى/ })
      .last();
    await expect(unlockBtn).toBeEnabled();
    const unlockDl = await clickAndCaptureDownload(page, unlockArea, unlockBtn);
    const finalBuf = await readDownloadBuffer(unlockDl);

    expect(finalBuf.includes('/Encrypt')).toBe(false);
    const finalExtracted = await extractPdfWithPdfJs(finalBuf);
    expect(finalExtracted.pageCount).toBe(3);
  });

  test('Pipeline state survives client navigation to /tools/pdf Studio Hub banner, carries into target tool, and clears cleanly', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // Stage a PDF via pdf-merge
    const mergeArea = await gotoTool(page, 'pdf-merge');
    const pdfA = await createSyntheticPdfBuffer(1, 'Hub Banner Doc A');
    const pdfB = await createSyntheticPdfBuffer(1, 'Hub Banner Doc B');
    await mergeArea.locator('input[type="file"]').first().setInputFiles([
      { name: 'hub-a.pdf', mimeType: 'application/pdf', buffer: pdfA },
      { name: 'hub-b.pdf', mimeType: 'application/pdf', buffer: pdfB },
    ]);
    const mergeBtn = mergeArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /دمج/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة/ })
      .first();
    await expect(mergeBtn).toBeEnabled();
    await clickAndCaptureDownload(page, mergeArea, mergeBtn);
    await expect(mergeArea.getByText(/متابعة بأداة أخرى/).first()).toBeVisible();

    // Client-side navigation (NOT page.goto) to /tools/pdf via pipeline hub button (if present) or breadcrumb/hub link
    const mergeHubStageBtn = mergeArea
      .locator('[data-testid="pdf-pipeline-action-bar"]')
      .locator('[data-pipeline-target="pdf"], button')
      .filter({ hasText: /استوديو\s*PDF|مركز\s*PDF/i })
      .first();
    if ((await mergeHubStageBtn.count()) > 0 && (await mergeHubStageBtn.isVisible())) {
      await mergeHubStageBtn.click();
    } else {
      const hubLink = page.locator('a[href="/tools/pdf"]').first();
      await expect(hubLink).toBeVisible();
      await hubLink.click();
    }
    await page.waitForURL('**/tools/pdf', { timeout: 20_000 });

    // Assert Studio Hub displays staged file pipeline banner (scoped to banner when present, actual .pdf filename)
    const main = page.locator('main');
    await expect(main.locator('a[href="/tools/pdf-metadata"]').first()).toBeVisible({
      timeout: 15_000,
    });
    const explicitBanner = main.locator('[data-testid="pdf-studio-pipeline-banner"]');
    const pipelineBanner = (await explicitBanner.count()) > 0 ? explicitBanner.first() : main;
    const explicitClear = pipelineBanner.locator('[data-testid="pdf-studio-pipeline-clear"]');
    const clearBtn =
      (await explicitClear.count()) > 0
        ? explicitClear.first()
        : pipelineBanner
            .locator('button:not([aria-label*="البحث"])')
            .filter({ hasText: /تفريغ|مسح|إلغاء|إزالة/ })
            .filter({ hasNotText: /البحث/ })
            .first();
    await expect(clearBtn).toBeVisible({ timeout: 15_000 });
    await expect(pipelineBanner).toContainText(/[A-Za-z0-9_\-\u0600-\u06FF]+\.pdf\b/i);

    // Carry staged file into target tool (/tools/pdf-metadata) via client link
    const metadataCard = main.locator('a[href="/tools/pdf-metadata"]').first();
    await expect(metadataCard).toBeVisible();
    await metadataCard.click();
    await page.waitForURL('**/tools/pdf-metadata', { timeout: 20_000 });
    const metaArea = await waitForToolReady(page);

    // Real auto-ingestion proof (ZERO static "صفح"/"ملف"/"جاهز" matching!)
    await expect
      .poll(
        async () => {
          const hasClear = (await metaArea.locator('button[title="إزالة الملف"]').count()) > 0;
          const hasIncomingBanner =
            (await metaArea.locator('[data-testid="pdf-pipeline-incoming-banner"]').count()) > 0;
          const text = await metaArea.innerText();
          const hasFilenameAndPages =
            /[A-Za-z0-9_\-\u0600-\u06FF]+\.pdf\b/i.test(text) &&
            /(?:^|\D)2\s*صفح(?:ة|ات)(?:\s|$|\)|•)/.test(text);
          return hasClear || hasIncomingBanner || hasFilenameAndPages;
        },
        {
          timeout: 15_000,
          message: 'Expected /tools/pdf-metadata to auto-ingest staged 2-page PDF from pipeline',
        }
      )
      .toBe(true);

    // Prove functional active state AND re-stage output (since usePipelineIncoming intentionally clears stagedFile upon consumption)
    const metaActionBtn = metaArea
      .locator('button:not([title="إزالة الملف"]):not([data-pipeline-target])')
      .filter({ hasText: /مسح|حذف جميع|تنظيف|إزالة جميع|إزالة البيانات|حفظ/i })
      .filter({ hasNotText: /إزالة الملف|اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .first();
    await expect(metaActionBtn).toBeVisible({ timeout: 15_000 });
    await expect(metaActionBtn).toBeEnabled();
    const metaDl = await clickAndCaptureDownload(page, metaArea, metaActionBtn, /تحميل|تنزيل/);
    const metaOut = await inspectPdfBuffer(await readDownloadBuffer(metaDl));
    expect(metaOut.header).toBe('%PDF-');
    expect(metaOut.pageCount).toBe(2);
    await expect(metaArea.getByText(/متابعة بأداة أخرى/).first()).toBeVisible();

    // Return to /tools/pdf via client link (or pipeline hub button) and clear the newly staged pipeline file
    const metaHubStageBtn = metaArea
      .locator('[data-testid="pdf-pipeline-action-bar"]')
      .locator('[data-pipeline-target="pdf"], button')
      .filter({ hasText: /استوديو\s*PDF|مركز\s*PDF/i })
      .first();
    if ((await metaHubStageBtn.count()) > 0 && (await metaHubStageBtn.isVisible())) {
      await metaHubStageBtn.click();
    } else {
      await page.locator('a[href="/tools/pdf"]').first().click();
    }
    await page.waitForURL('**/tools/pdf', { timeout: 20_000 });
    const hubMain = page.locator('main');
    await expect(hubMain.locator('a[href="/tools/pdf-metadata"]').first()).toBeVisible({
      timeout: 15_000,
    });
    const explicitHubBanner = hubMain.locator('[data-testid="pdf-studio-pipeline-banner"]');
    const hubBanner = (await explicitHubBanner.count()) > 0 ? explicitHubBanner.first() : hubMain;
    const explicitHubClear = hubBanner.locator('[data-testid="pdf-studio-pipeline-clear"]');
    const hubClearBtn =
      (await explicitHubClear.count()) > 0
        ? explicitHubClear.first()
        : hubBanner
            .locator('button:not([aria-label*="البحث"])')
            .filter({ hasText: /تفريغ|مسح|إلغاء|إزالة/ })
            .filter({ hasNotText: /البحث/ })
            .first();
    await expect(hubClearBtn).toBeVisible({ timeout: 15_000 });
    await hubClearBtn.click();
    await expect(hubClearBtn).toHaveCount(0);
    await expect(hubMain).not.toContainText(/[A-Za-z0-9_\-\u0600-\u06FF]+\.pdf\b/i);
  });

  test('Dark/Light theme persists across /tools/pdf and new PDF tools, with zero mobile (375x812) horizontal overflow', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    await page.goto('/tools/pdf', { waitUntil: 'networkidle' });
    const initialTheme = await page.locator('html').getAttribute('data-theme');
    const toggleBtn = page
      .locator('button[data-header-action="theme"]')
      .or(page.getByRole('button', { name: /تبديل مظهر الموقع/ }))
      .first();
    await expect(toggleBtn).toBeVisible();
    await toggleBtn.click();
    const expectedTheme = await page.locator('html').getAttribute('data-theme');
    expect(expectedTheme).not.toBe(initialTheme);

    const sampleNewTools = ['pdf-sign', 'pdf-protect', 'pdf-redact', 'pdf-to-word'] as const;
    for (const slug of sampleNewTools) {
      await gotoTool(page, slug);
      await expect(page.locator('html')).toHaveAttribute('data-theme', expectedTheme ?? '');
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    }

    // Mobile viewport (375x812) zero horizontal overflow across Studio Hub & representative new tools
    await page.setViewportSize({ width: 375, height: 812 });
    const mobileRoutes = ['/tools/pdf', '/tools/pdf-sign', '/tools/pdf-protect', '/tools/pdf-compare'];
    for (const route of mobileRoutes) {
      const res = await page.goto(route, { waitUntil: 'networkidle' });
      expect(res?.status(), `Expected HTTP 200 on ${route}`).toBe(200);
      const dims = await page.evaluate(() => ({
        s: document.documentElement.scrollWidth,
        c: document.documentElement.clientWidth,
      }));
      expect(dims.s, `Mobile horizontal overflow detected on ${route}`).toBeLessThanOrEqual(
        dims.c + 2
      );
    }
  });
});
