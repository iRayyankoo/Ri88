import fs from 'node:fs/promises';
import { test, expect, gotoTool } from './helpers/test-base';
import {
  createSyntheticPdfBuffer,
  createSyntheticPngBuffer,
  createSyntheticXlsxBuffer,
  inspectPdfBuffer,
} from './helpers/fixtures';

async function readDownloadBuffer(download: { path(): Promise<string | null> }): Promise<Buffer> {
  const filePath = await download.path();
  expect(filePath, 'Expected Playwright download path to exist').toBeTruthy();
  return fs.readFile(filePath as string);
}

test.describe('Tier 1 — Suite 2: 100% Local PDF & Excel/CSV/JSON Tools', () => {
  test('pdf-merge merges 1-page + 2-page synthetic PDFs locally into a valid 3-page PDF', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-merge');

    const pdf1 = await createSyntheticPdfBuffer(1, 'Ri88 Doc A');
    const pdf2 = await createSyntheticPdfBuffer(2, 'Ri88 Doc B');

    await area.locator('input[type="file"]').first().setInputFiles([
      { name: 'doc-a.pdf', mimeType: 'application/pdf', buffer: pdf1 },
      { name: 'doc-b.pdf', mimeType: 'application/pdf', buffer: pdf2 },
    ]);

    const mergeBtn = area.getByRole('button', { name: /دمج/ }).first();
    await expect(mergeBtn).toBeEnabled();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      mergeBtn.click(),
    ]);

    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(3);
  });

  test('pdf-split extracts pages 1-2 from a 3-page synthetic PDF locally', async ({ page }) => {
    const area = await gotoTool(page, 'pdf-split');

    const pdf3 = await createSyntheticPdfBuffer(3, 'Ri88 Split Doc');
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'three-pages.pdf',
      mimeType: 'application/pdf',
      buffer: pdf3,
    });

    const rangeInput = area
      .getByLabel(/نطاق الصفحات/)
      .or(area.locator('input:not([type="file"]):not([type="checkbox"]):not([type="radio"])'))
      .first();
    await expect(rangeInput).toBeVisible();
    await rangeInput.fill('1-2');

    const splitBtn = area
      .getByRole('button', { name: /فصل|استخراج/ })
      .filter({ hasNotText: /نطاق/ })
      .first();
    await expect(splitBtn).toBeEnabled();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      splitBtn.click(),
    ]);

    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(2);
  });

  test('pdf-compress optimizes a 2-page synthetic PDF locally without network calls', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-compress');

    const pdf2 = await createSyntheticPdfBuffer(2, 'Ri88 Compress Doc');
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'compress-me.pdf',
      mimeType: 'application/pdf',
      buffer: pdf2,
    });

    const compressBtn = area
      .getByRole('button', { name: /ضغط|تقليل/ })
      .filter({ hasNotText: /Lossless|Rasterize|هيكلي|إعادة ضغط/ })
      .last();
    await expect(compressBtn).toBeEnabled();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      compressBtn.click(),
    ]);

    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(2);
  });

  test('pdf-watermark stamps Arabic RTL watermark locally without WinAnsi crash', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-watermark');

    const pdf2 = await createSyntheticPdfBuffer(2, 'Ri88 Watermark Doc');
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'watermark-me.pdf',
      mimeType: 'application/pdf',
      buffer: pdf2,
    });

    const textInput = area
      .getByLabel(/نص العلامة المائية|العلامة المائية/)
      .or(
        area.locator(
          'input:not([type="file"]):not([type="range"]):not([type="color"]):not([type="checkbox"])'
        )
      )
      .first();
    await expect(textInput).toBeVisible();
    await textInput.fill('سري للغاية — Ri88');

    const applyBtn = area
      .getByRole('button', { name: /بصمة|تطبيق العلامة|تطبيق|ختم/ })
      .filter({ hasNotText: /اختر أو اسحب/ })
      .last();
    await expect(applyBtn).toBeEnabled();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      applyBtn.click(),
    ]);

    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(2);
    await expect(area).not.toContainText('WinAnsi');
  });

  test('pdf-rotate rotates all pages of a 2-page synthetic PDF by 90 degrees', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'pdf-rotate');

    const pdf2 = await createSyntheticPdfBuffer(2, 'Ri88 Rotate Doc');
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'rotate-me.pdf',
      mimeType: 'application/pdf',
      buffer: pdf2,
    });

    // Wait for async PDF/thumbnail loading to finish before interacting with rotation controls
    const applyBtn = area
      .getByRole('button', { name: /حفظ|تحميل|تصدير|تطبيق التدوير/ })
      .last();
    await expect(applyBtn).toBeVisible();
    await expect(applyBtn).toBeEnabled();

    const angleSelect = area.locator('select').first();
    if ((await angleSelect.count()) > 0 && (await angleSelect.isVisible())) {
      await angleSelect.selectOption('90');
    } else {
      const rotAll90Btn = area
        .getByRole('button', { name: /تدوير الكل.*90|90°?\s*يمين/ })
        .filter({ hasNotText: /يسار|-90/ })
        .first();
      await expect(rotAll90Btn).toBeVisible();
      await rotAll90Btn.click();
    }

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      applyBtn.click(),
    ]);

    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(2);
    expect(meta.rotations.every((angle) => angle === 90)).toBe(true);
  });

  test('dev-json-csv converts Arabic CSV & 2-sheet .xlsx to JSON and exports UTF-8 BOM CSV', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-json-csv');

    // 1. Arabic CSV -> JSON
    const toJsonTab = area.getByRole('button', { name: /CSV.*JSON|إلى JSON/ }).first();
    if ((await toJsonTab.count()) > 0 && (await toJsonTab.isVisible())) {
      await toJsonTab.click();
    }
    const csvTextarea = area.locator('textarea:not([readonly])').first();
    await expect(csvTextarea).toBeVisible();
    await csvTextarea.fill('الاسم,المدينة,المبلغ\nخالد,الدمام,950');

    const convertBtn = area.getByRole('button', { name: /تحويل/ }).first();
    if ((await convertBtn.count()) > 0 && (await convertBtn.isVisible())) {
      await convertBtn.click();
    }

    let parsed: Array<Record<string, unknown>> = [];
    await expect
      .poll(async () => {
        const outEl = area.locator('textarea[readonly], pre').first();
        if ((await outEl.count()) === 0) return false;
        const raw = await outEl.evaluate((el) =>
          el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
            ? el.value
            : el.textContent ?? ''
        );
        try {
          const candidate = JSON.parse(raw) as Array<Record<string, unknown>>;
          if (Array.isArray(candidate) && candidate[0]?.['الاسم'] === 'خالد') {
            parsed = candidate;
            return true;
          }
          return false;
        } catch {
          return false;
        }
      })
      .toBe(true);
    expect(parsed.length).toBe(1);
    expect(parsed[0]['الاسم']).toBe('خالد');
    expect(parsed[0]['المدينة']).toBe('الدمام');

    // 2. 2-sheet Arabic .xlsx upload
    const xlsxBuf = createSyntheticXlsxBuffer();
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'arabic-sheets.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsxBuf,
    });
    await expect(area).toContainText('ريان');
    await expect(area).toContainText('الرياض');

    // 3. Switch to JSON -> CSV / Excel and download UTF-8 BOM CSV
    const toCsvTab = area.getByRole('button', { name: /JSON.*CSV|JSON.*Excel/ }).first();
    await expect(toCsvTab).toBeVisible();
    await toCsvTab.click();
    await area
      .locator('textarea:not([readonly])')
      .first()
      .fill(JSON.stringify([{ الاسم: 'ريان', المدينة: 'الرياض', المبلغ: 1500 }]));

    const csvDlBtn = area
      .getByRole('button', { name: /CSV/i })
      .filter({ hasText: /تحميل|تنزيل|تصدير|Download/i })
      .first();
    await expect(csvDlBtn).toBeVisible();
    await expect(csvDlBtn).toBeEnabled();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      csvDlBtn.click(),
    ]);
    const csvBuf = await readDownloadBuffer(download);
    // Verify UTF-8 BOM (EF BB BF) for Arabic Excel compatibility
    expect(csvBuf[0]).toBe(0xef);
    expect(csvBuf[1]).toBe(0xbb);
    expect(csvBuf[2]).toBe(0xbf);
    expect(csvBuf.toString('utf8')).toContain('ريان');
  });

  test('img-to-pdf converts a synthetic PNG locally into a valid 1-page PDF', async ({ page }) => {
    const area = await gotoTool(page, 'img-to-pdf');

    const pngBuf = createSyntheticPngBuffer(160, 100);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'ri88-page-1.png',
      mimeType: 'image/png',
      buffer: pngBuf,
    });

    const buildBtn = area
      .getByRole('button', { name: /إنشاء.*PDF|تحويل.*PDF|تصدير.*PDF/i })
      .first();
    await expect(buildBtn).toBeVisible();
    await expect(buildBtn).toBeEnabled();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      buildBtn.click(),
    ]);

    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.pdf$/);
    const dlBuf = await readDownloadBuffer(download);
    const meta = await inspectPdfBuffer(dlBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(1);
  });
});
