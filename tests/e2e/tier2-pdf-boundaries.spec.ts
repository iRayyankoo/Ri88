import {
  test,
  expect,
  gotoTool,
  readDownloadBuffer,
  clickAndCaptureDownload,
  collectErrorFeedbackTexts,
  assertErrorFeedback,
  waitForCanvasReady,
  waitForVisualPreviewReady,
} from './helpers/test-base';
import {
  FORBIDDEN_PERSONAL_NAME,
  NEW_PDF_SLUGS,
  createComparePdfPair,
  createCorruptPdfBuffer,
  createSyntheticPdfBuffer,
  inspectPdfBuffer,
  parseZipEntries,
} from './helpers/fixtures';

test.describe('Tier 2 — PDF Studio Boundaries, Error Handling, XSS Sanitization & Privacy Invariants', () => {
  test('pdf-unlock rejects empty and wrong passwords with Arabic error, zero download & zero console errors', async ({
    page,
  }) => {
    const correctPassword = 'Ri88ValidPass#2026';
    const basePdf = await createSyntheticPdfBuffer(2, 'Ri88 Locked Boundary');

    // Generate genuine AES-256 encrypted PDF via pdf-protect
    const protectArea = await gotoTool(page, 'pdf-protect');
    await protectArea.locator('input[type="file"]').first().setInputFiles({
      name: 'boundary-lock.pdf',
      mimeType: 'application/pdf',
      buffer: basePdf,
    });
    const pwInputs = protectArea.locator('input[type="password"]');
    await expect(pwInputs.first()).toBeVisible();
    await pwInputs.first().fill(correctPassword);
    if ((await pwInputs.count()) >= 2 && (await pwInputs.nth(1).isVisible())) {
      await pwInputs.nth(1).fill(correctPassword);
    }
    const protectBtn = protectArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /حماية|تشفير|قفل|تطبيق/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .last();
    const encDl = await clickAndCaptureDownload(page, protectArea, protectBtn);
    const encBuf = await readDownloadBuffer(encDl);

    // Upload encrypted PDF to pdf-unlock
    const unlockArea = await gotoTool(page, 'pdf-unlock');
    await unlockArea.locator('input[type="file"]').first().setInputFiles({
      name: 'locked.pdf',
      mimeType: 'application/pdf',
      buffer: encBuf,
    });

    const pwInput = unlockArea
      .locator('input[type="password"]')
      .or(unlockArea.getByLabel(/كلمة المرور|كلمة السر/))
      .first();
    await expect(pwInput).toBeVisible();

    const unlockBtn = unlockArea
      .locator('button:not([title="إزالة الملف"]):not([data-pipeline-target])')
      .filter({ hasText: /فك|إزالة|فتح|تطبيق/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|إزالة الملف/ })
      .last();
    await expect(unlockBtn).toBeVisible();

    let unexpectedDownload = false;
    const onDl = (): void => {
      unexpectedDownload = true;
    };
    page.on('download', onDl);

    try {
      // 1. Empty password check
      await pwInput.fill('');
      await expect(unlockBtn).toBeVisible();
      if (await unlockBtn.isEnabled()) {
        const beforeEmptyPwErrors = await collectErrorFeedbackTexts(page, unlockArea);
        await unlockBtn.click();
        await assertErrorFeedback(
          page,
          unlockArea,
          /خطأ|غير صحيح|خاطئ|فارغ|فارغة|مطلوب|مطلوبة|يرجى إدخال|لا يمكن|فشل|تعذّ?ر/i,
          { beforeErrorTexts: beforeEmptyPwErrors }
        );
      } else {
        await expect(unlockBtn).toBeDisabled();
      }
      await page.waitForTimeout(300);
      expect(unexpectedDownload).toBe(false);

      // 2. Wrong password check (snapshot existing errors so we never match the earlier empty-password toast)
      await pwInput.fill('WrongPassword!999');
      await expect(unlockBtn).toBeVisible();
      await expect(unlockBtn).toBeEnabled();
      const beforeWrongPwErrors = await collectErrorFeedbackTexts(page, unlockArea);
      await unlockBtn.click();
      await assertErrorFeedback(
        page,
        unlockArea,
        /غير صحيح|غير صحيحة|خاطئ|خاطئة|خطأ|تعذّ?ر|فشل|مرفوض|لا يمكن/i,
        { beforeErrorTexts: beforeWrongPwErrors }
      );
      await page.waitForTimeout(400);
      expect(unexpectedDownload).toBe(false);
    } finally {
      page.off('download', onDl);
    }
  });

  test('pdf-protect blocks empty password submission cleanly with zero download', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-protect');
    const pdf = await createSyntheticPdfBuffer(1, 'Ri88 Empty Password Check');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'empty-pw.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    });

    const pwInput = area.locator('input[type="password"]').first();
    await expect(pwInput).toBeVisible();
    await pwInput.fill('');

    const protectBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /حماية|تشفير|قفل|تطبيق/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .last();

    let downloaded = false;
    const onDl = (): void => {
      downloaded = true;
    };
    page.on('download', onDl);

    try {
      await expect(protectBtn).toBeVisible();
      if (await protectBtn.isEnabled()) {
        const beforeEmptyErrors = await collectErrorFeedbackTexts(page, area);
        await protectBtn.click();
        await assertErrorFeedback(
          page,
          area,
          /خطأ|فارغ|فارغة|مطلوب|مطلوبة|يرجى إدخال|لا يمكن|غير صالح|فشل|تعذّ?ر/i,
          { beforeErrorTexts: beforeEmptyErrors }
        );
      } else {
        await expect(protectBtn).toBeDisabled();
      }
      await page.waitForTimeout(300);
      expect(downloaded).toBe(false);
    } finally {
      page.off('download', onDl);
    }
  });

  test('Corrupt / non-PDF uploads are rejected cleanly with Arabic error across new PDF tools', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const corrupt = createCorruptPdfBuffer();
    const targets = [
      'pdf-sign',
      'pdf-protect',
      'pdf-redact',
      'pdf-metadata',
      'pdf-nup',
      'pdf-to-word',
    ] as const;

    for (const slug of targets) {
      const area = await gotoTool(page, slug);
      let unexpectedDownload = false;
      const onDl = (): void => {
        unexpectedDownload = true;
      };
      page.on('download', onDl);
      try {
        const pdfInput = area
          .locator('input[type="file"][accept*="pdf"]')
          .or(area.locator('input[type="file"]'))
          .first();
        const beforeCorruptErrors = await collectErrorFeedbackTexts(page, area);
        await pdfInput.setInputFiles({
          name: `corrupt-${slug}.pdf`,
          mimeType: 'application/pdf',
          buffer: corrupt,
        });

        // If tool validates lazily on submit (e.g., raw-byte intake), trigger submit button
        const actionBtn = area
          .locator('button:not([title="إزالة الملف"]):not([data-pipeline-target])')
          .filter({ hasText: /حماية|تشفير|تحويل|ترتيب|تجميع|دمج|تعتيم|تطبيق|حفظ|مسح/ })
          .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|إزالة الملف/ })
          .last();
        const pwInput = area.locator('input[type="password"]').first();
        if ((await pwInput.count()) > 0 && (await pwInput.isVisible())) {
          await pwInput.fill('TestPass#123');
        }
        if (
          (await actionBtn.count()) > 0 &&
          (await actionBtn.isVisible()) &&
          (await actionBtn.isEnabled())
        ) {
          await actionBtn.click();
        }

        await assertErrorFeedback(
          page,
          area,
          /خطأ|غير صالح|غير صالحة|تالف|تالفة|تعذّ?ر|فشل|غير مدعوم|لا يمكن/i,
          { beforeErrorTexts: beforeCorruptErrors }
        );
        await page.waitForTimeout(250);
        expect(unexpectedDownload, `Corrupt upload on ${slug} must not trigger download`).toBe(
          false
        );
      } finally {
        page.off('download', onDl);
      }
    }
  });

  test('Single-page edge cases: pdf-nup (1-page PDF) and pdf-split every-N (N > pageCount) succeed cleanly', async ({
    page,
  }) => {
    // 1. pdf-nup on a 1-page PDF
    const nupArea = await gotoTool(page, 'pdf-nup');
    const pdf1 = await createSyntheticPdfBuffer(1, 'Ri88 Single Page N-Up');
    await nupArea.locator('input[type="file"]').first().setInputFiles({
      name: 'single-page.pdf',
      mimeType: 'application/pdf',
      buffer: pdf1,
    });
    const nupBtn = nupArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تجميع|دمج|ترتيب|إنشاء|تطبيق|تصدير|تحميل/i })
      .filter({
        hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|^\s*[2469]\s*صفحات|صفحات\s*\/\s*ورقة|RTL|عربي|يمين/i,
      })
      .last();
    await expect(nupBtn).toBeEnabled();
    const nupDl = await clickAndCaptureDownload(page, nupArea, nupBtn);
    const nupMeta = await inspectPdfBuffer(await readDownloadBuffer(nupDl));
    expect(nupMeta.header).toBe('%PDF-');
    expect(nupMeta.pageCount).toBe(1);

    // 2. pdf-split every-N with N=5 on a 2-page PDF
    const splitArea = await gotoTool(page, 'pdf-split');
    const pdf2 = await createSyntheticPdfBuffer(2, 'Ri88 Two Page N Greater');
    await splitArea.locator('input[type="file"]').first().setInputFiles({
      name: 'two-pages.pdf',
      mimeType: 'application/pdf',
      buffer: pdf2,
    });
    const everyNTab = splitArea
      .getByRole('button', { name: /كل\s*N|كل عدد|تقسيم كل|أجزاء|دفعات|every\s*n/i })
      .or(splitArea.getByRole('tab', { name: /كل\s*N|كل عدد|تقسيم كل|أجزاء|دفعات|every\s*n/i }))
      .filter({ hasNotText: /كل\s*صفحة|كل\s*الصفحات|صفحة مستقلة|صفحة منفصلة/ })
      .first();
    await expect(everyNTab).toBeVisible();
    await everyNTab.click();

    const chunkInput = splitArea.locator('input[type="number"]').first();
    await expect(chunkInput).toBeVisible();
    await chunkInput.fill('5');

    const splitBtn = splitArea
      .locator('button:not([data-pipeline-target]):not([role="tab"])')
      .filter({ hasText: /تقسيم|فصل/i })
      .filter({
        hasNotText: /كل\s*N|كل عدد|كل\s*صفحة|كل\s*الصفحات|نطاق|دفعات|اختر|اسحب|رفع|مفضلة|نسخ الرابط/i,
      })
      .last();
    await expect(splitBtn).toBeEnabled();
    const splitDl = await clickAndCaptureDownload(
      page,
      splitArea,
      splitBtn,
      /ZIP|تحميل الكل|تحميل/i
    );
    const dlBuf = await readDownloadBuffer(splitDl);
    if (splitDl.suggestedFilename().toLowerCase().endsWith('.zip')) {
      const entries = parseZipEntries(dlBuf);
      const pdfEntries = Array.from(entries.entries()).filter(([n]) =>
        n.toLowerCase().endsWith('.pdf')
      );
      expect(pdfEntries.length).toBe(1);
      const chunkMeta = await inspectPdfBuffer(pdfEntries[0][1]);
      expect(chunkMeta.header).toBe('%PDF-');
      expect(chunkMeta.pageCount).toBe(2);
    } else {
      const chunkMeta = await inspectPdfBuffer(dlBuf);
      expect(chunkMeta.header).toBe('%PDF-');
      expect(chunkMeta.pageCount).toBe(2);
    }
  });

  test('pdf-redact blocks submission cleanly when zero redaction regions are drawn', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-redact');
    const pdf = await createSyntheticPdfBuffer(1, 'Ri88 No Redaction Region');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'no-regions.pdf',
      mimeType: 'application/pdf',
      buffer: pdf,
    });
    await waitForCanvasReady(area.locator('canvas').first(), 100);

    const redactBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تعتيم|طمس|تطبيق|حفظ|تحميل/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط|مسح|حذف|تراجع/ })
      .last();

    let downloaded = false;
    const onDl = (): void => {
      downloaded = true;
    };
    page.on('download', onDl);

    try {
      await expect(redactBtn).toBeVisible();
      if (await redactBtn.isEnabled()) {
        const beforeRedactErrors = await collectErrorFeedbackTexts(page, area);
        await redactBtn.click();
        await assertErrorFeedback(
          page,
          area,
          /خطأ|لا توجد مناطق|لم يتم تحديد|لم تُحدد|يرجى تحديد|يرجى رسم|لا يمكن|فارغ|مطلوب|تعذّ?ر|فشل/i,
          { beforeErrorTexts: beforeRedactErrors }
        );
      } else {
        await expect(redactBtn).toBeDisabled();
      }
      await page.waitForTimeout(300);
      expect(downloaded).toBe(false);
    } finally {
      page.off('download', onDl);
    }
  });

  test('md-html-to-pdf blocks empty input and strictly sanitizes XSS script/onerror payloads', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'md-html-to-pdf');
    const editor = area.locator('textarea:not([readonly])').first();
    await expect(editor).toBeVisible();

    const exportBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تحويل|تصدير|إنشاء|تحميل.*PDF/i })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .last();

    // 1. Empty input validation
    await editor.fill('   ');
    let downloaded = false;
    const onDl = (): void => {
      downloaded = true;
    };
    page.on('download', onDl);
    try {
      await expect(exportBtn).toBeVisible();
      if (await exportBtn.isEnabled()) {
        const beforeEmptyMdErrors = await collectErrorFeedbackTexts(page, area);
        await exportBtn.click();
        await assertErrorFeedback(
          page,
          area,
          /خطأ|فارغ|فارغة|لا يوجد محتوى|لا يوجد نص|يرجى إدخال|مطلوب|مطلوبة|لا يمكن|تعذّ?ر|فشل/i,
          { beforeErrorTexts: beforeEmptyMdErrors }
        );
      } else {
        await expect(exportBtn).toBeDisabled();
      }
      await page.waitForTimeout(250);
      expect(downloaded).toBe(false);
    } finally {
      page.off('download', onDl);
    }

    // 2. XSS sanitization check
    const xssPayload =
      '# عنوان آمن للتجربة\n\n<script>window.__ri88MdXss=1</script><img src=x onerror="window.__ri88MdXss=1">\n\nنص عربي طبيعي بعد الاختبار';
    await editor.fill(xssPayload);
    await expect(area).toContainText('عنوان آمن للتجربة');
    await page.waitForTimeout(300);

    const xssHit = await page.evaluate(
      () => (window as unknown as { __ri88MdXss?: unknown }).__ri88MdXss
    );
    expect(xssHit).toBeUndefined();
    expect(await area.locator('script').count()).toBe(0);
    expect(await area.locator('img[onerror]').count()).toBe(0);
  });

  test('pdf-compare reports 0% difference / identical state for identical PDFs', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-compare');
    const { pdfA, pdfACopy } = await createComparePdfPair();

    const fileInputs = area.locator('input[type="file"]');
    await fileInputs.nth(0).setInputFiles({
      name: 'orig.pdf',
      mimeType: 'application/pdf',
      buffer: pdfA,
    });
    await fileInputs.nth(1).setInputFiles({
      name: 'copy.pdf',
      mimeType: 'application/pdf',
      buffer: pdfACopy,
    });

    const compareBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /مقارنة|قارن|بدء/i })
      .filter({ hasNotText: /بصري|نصي|جنباً|النص|فروقات|اختر|اسحب|رفع|مفضلة/ })
      .first();
    if ((await compareBtn.count()) > 0 && (await compareBtn.isVisible()) && (await compareBtn.isEnabled())) {
      await compareBtn.click();
    }

    // Wait for comparison result (rendered <canvas> or data:image <img>) before inspecting diff percentage
    await waitForVisualPreviewReady(area, 100, 25_000);

    await expect
      .poll(async () => area.innerText(), {
        timeout: 20_000,
        message: 'Expected identical-PDF indicator (0% / متطابق / لا توجد فروق)',
      })
      .toMatch(/(?:^|[^\d.])0(?:\.0+)?%|متطابق|لا توجد فروق|لا يوجد فرق|متشابه/);
  });

  test('pdf-extract-images displays clear Arabic empty state for a PDF with 0 embedded images', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-extract-images');
    const textOnlyPdf = await createSyntheticPdfBuffer(1, 'Ri88 Zero Embedded Images');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'no-images.pdf',
      mimeType: 'application/pdf',
      buffer: textOnlyPdf,
    });

    const extractBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /استخراج|فحص|عرض الصور/i })
      .filter({ hasNotText: /ZIP|تحميل|اختر|اسحب|رفع|مفضلة/ })
      .first();
    if ((await extractBtn.count()) > 0 && (await extractBtn.isVisible()) && (await extractBtn.isEnabled())) {
      await extractBtn.click();
    }

    await expect
      .poll(async () => area.innerText(), {
        timeout: 15_000,
        message: 'Expected clear Arabic empty state when PDF contains 0 embedded images',
      })
      .toMatch(/لا توجد صور|لم يتم العثور على صور|(?:^|\D)0\s*صور|بدون صور|لا يحتوي/);

    expect(await area.locator('img[src^="blob:"], img[src^="data:image/"]').count()).toBe(0);
  });

  test('pdf-split accepts Arabic-Indic page range digits (١-٣) and outputs a valid 3-page PDF', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-split');
    const pdf4 = await createSyntheticPdfBuffer(4, 'Ri88 Arabic Indic Split');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'arabic-range.pdf',
      mimeType: 'application/pdf',
      buffer: pdf4,
    });

    const rangeTab = area
      .getByRole('button', { name: /نطاق/ })
      .or(area.getByRole('tab', { name: /نطاق/ }))
      .first();
    if ((await rangeTab.count()) > 0 && (await rangeTab.isVisible())) {
      await rangeTab.click();
    }

    const rangeInput = area
      .getByLabel(/نطاق الصفحات/)
      .or(area.locator('input:not([type="file"]):not([type="checkbox"]):not([type="radio"])'))
      .first();
    await expect(rangeInput).toBeVisible();
    await rangeInput.fill('١-٣');

    const splitBtn = area
      .locator('button:not([data-pipeline-target]):not([role="tab"])')
      .filter({ hasText: /تقسيم|فصل|استخراج/i })
      .filter({
        hasNotText: /نطاق|كل\s*N|كل عدد|كل\s*صفحة|كل\s*الصفحات|دفعات|اختر|اسحب|رفع|مفضلة|نسخ الرابط/i,
      })
      .last();
    await expect(splitBtn).toBeEnabled();

    const dl = await clickAndCaptureDownload(page, area, splitBtn);
    const meta = await inspectPdfBuffer(await readDownloadBuffer(dl));
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(3);
  });

  test('Zero personal name appears across /tools/pdf Studio Hub and all 13 new PDF routes', async ({
    request,
    page,
  }) => {
    const routes = ['/tools/pdf', ...NEW_PDF_SLUGS.map((slug) => `/tools/${slug}`)];
    await Promise.all(
      routes.map(async (route) => {
        const res = await request.get(route);
        expect(res.status(), `Expected HTTP 200 on ${route}`).toBe(200);
        const html = await res.text();
        expect(html, `Forbidden personal name leaked on ${route}`).not.toContain(
          FORBIDDEN_PERSONAL_NAME
        );
      })
    );

    const hubRes = await page.goto('/tools/pdf', { waitUntil: 'networkidle' });
    expect(hubRes?.status()).toBe(200);
    await expect(page.locator('body')).not.toContainText(FORBIDDEN_PERSONAL_NAME);
  });
});
