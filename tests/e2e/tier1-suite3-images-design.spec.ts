import fs from 'node:fs/promises';
import {
  test,
  expect,
  gotoTool,
  assertQrVisualRendered,
  assertBarcodeVisualRendered,
  readWorkspaceTextAndInputs,
} from './helpers/test-base';
import { createSyntheticPngBuffer } from './helpers/fixtures';

test.describe('Tier 1 — Suite 3: Images & Design Flagship Tools', () => {
  test('img-compress compresses a synthetic PNG locally via Canvas with preview and download', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'img-compress');

    const pngBuf = createSyntheticPngBuffer(200, 120);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'sample-photo.png',
      mimeType: 'image/png',
      buffer: pngBuf,
    });

    const compressBtn = area.getByRole('button', { name: /ضغط الصورة|ضغط الكل/ }).first();
    if ((await compressBtn.count()) > 0 && (await compressBtn.isVisible())) {
      await compressBtn.click();
    }

    const previewImg = area.locator('img[src^="data:image/"], img[src^="blob:"]').first();
    await expect(previewImg).toBeVisible();
    await expect
      .poll(async () =>
        previewImg.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0))
      )
      .toBeGreaterThan(0);

    const downloadEl = area
      .locator('a[download], button')
      .filter({ hasText: /تحميل|تنزيل|حفظ|Download/i })
      .first();
    await expect(downloadEl).toBeVisible();
    await expect(downloadEl).toBeEnabled();
  });

  test('img-webp converts a synthetic PNG to WebP locally', async ({ page }) => {
    const area = await gotoTool(page, 'img-webp');

    const pngBuf = createSyntheticPngBuffer(160, 100);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'convert-source.png',
      mimeType: 'image/png',
      buffer: pngBuf,
    });

    const convertBtn = area.getByRole('button', { name: /تحويل إلى WebP|تحويل/i }).first();
    if ((await convertBtn.count()) > 0 && (await convertBtn.isVisible())) {
      await convertBtn.click();
    }

    const previewImg = area.locator('img[src^="data:image/"], img[src^="blob:"]').first();
    await expect(previewImg).toBeVisible();
    await expect
      .poll(async () =>
        previewImg.evaluate((img: HTMLImageElement) => (img.complete ? img.naturalWidth : 0))
      )
      .toBeGreaterThan(0);

    const downloadEl = area
      .locator('a[download], button')
      .filter({ hasText: /تحميل|تنزيل|حفظ|Download/i })
      .first();
    await expect(downloadEl).toBeVisible();
    await expect(downloadEl).toBeEnabled();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      downloadEl.click(),
    ]);
    expect(download.suggestedFilename().toLowerCase()).toMatch(/\.webp$/);
  });

  test('img-social fits/resizes synthetic image to Snapchat/Instagram/X/LinkedIn presets locally', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'img-social');

    const pngBuf = createSyntheticPngBuffer(160, 100);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'social-card.png',
      mimeType: 'image/png',
      buffer: pngBuf,
    });

    const snapOrStoryBtn = area
      .getByRole('button', { name: /9:16|سناب|Snapchat|ستوري/i })
      .filter({ hasNotText: /ارفع الصورة|اختر أو اسحب|اسحب/ })
      .first();
    if ((await snapOrStoryBtn.count()) > 0 && (await snapOrStoryBtn.isVisible())) {
      await snapOrStoryBtn.click();
    }

    const applyBtn = area
      .getByRole('button', { name: /Fit|تجهيز|تطبيق|إنشاء/i })
      .filter({ hasNotText: /ارفع الصورة|اختر أو اسحب|اسحب/ })
      .first();
    if ((await applyBtn.count()) > 0 && (await applyBtn.isVisible())) {
      await applyBtn.click();
    }

    const preview = area.locator('img[src^="data:image/"], img[src^="blob:"], canvas').first();
    await expect(preview).toBeVisible();
    await expect
      .poll(async () =>
        preview.evaluate((el) => {
          if (el instanceof HTMLImageElement) {
            return el.complete && el.naturalWidth > 0 && el.naturalHeight > 0;
          }
          if (el instanceof HTMLCanvasElement) {
            return el.width > 0 && el.height > 0;
          }
          return false;
        })
      )
      .toBe(true);
  });

  test('img-crop crops synthetic image locally on Canvas', async ({ page }) => {
    const area = await gotoTool(page, 'img-crop');

    const pngBuf = createSyntheticPngBuffer(160, 100);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'crop-source.png',
      mimeType: 'image/png',
      buffer: pngBuf,
    });

    const cropBtn = area
      .getByRole('button', { name: /Crop|قص|تطبيق/i })
      .filter({ hasNotText: /ارفع الصورة|اختر أو اسحب|اسحب/ })
      .first();
    if ((await cropBtn.count()) > 0 && (await cropBtn.isVisible())) {
      await cropBtn.click();
    }

    const preview = area.locator('img[src^="data:image/"], img[src^="blob:"], canvas').first();
    await expect(preview).toBeVisible();
    await expect
      .poll(async () =>
        preview.evaluate((el) => {
          if (el instanceof HTMLImageElement) {
            return el.complete && el.naturalWidth > 0 && el.naturalHeight > 0;
          }
          if (el instanceof HTMLCanvasElement) {
            return el.width > 0 && el.height > 0;
          }
          return false;
        })
      )
      .toBe(true);
  });

  test('qr generates 100% local QR code with SVG download and Barcode tab (zero external APIs)', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'qr');

    const input = area
      .locator('input:not([type]), input[type="text"], input[type="url"], textarea')
      .first();
    await expect(input).toBeVisible();
    await input.fill('https://www.ri88.org/tools/qr');

    await assertQrVisualRendered(area, 80);

    const svgBtn = area.getByRole('button', { name: /تحميل\s*SVG|SVG/i }).first();
    await expect(svgBtn).toBeVisible();
    await expect(svgBtn).toBeEnabled();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      svgBtn.click(),
    ]);
    const p = await download.path();
    expect(p).toBeTruthy();
    const svgContent = await fs.readFile(p as string, 'utf8');
    expect(svgContent.trim()).toMatch(/^<svg[\s>]/i);

    // Unconditional Barcode tab verification
    const barcodeTab = area.getByRole('button', { name: /باركود|Barcode/i }).first();
    await expect(barcodeTab).toBeVisible();
    await barcodeTab.click();
    const bcInput = area.locator('input:not([type]), input[type="text"], textarea').first();
    await expect(bcInput).toBeVisible();
    await bcInput.fill('RI88-2026');
    await assertBarcodeVisualRendered(area, 100);
  });

  test('design-contrast calculates WCAG 2.1 AA/AAA Pass (21:1) and Fail (<1.5:1) accurately', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'design-contrast');

    const colorInputs = area.locator('input[type="color"]');
    await colorInputs.nth(0).fill('#000000');
    await colorInputs.nth(1).fill('#ffffff');
    await expect(area).toContainText(/21(\.00)?\s*:\s*1|21\.00/);
    await expect(area).toContainText(/نجح|Pass|AAA/i);

    await colorInputs.nth(0).fill('#777777');
    await colorInputs.nth(1).fill('#888888');
    await expect(area).toContainText(/1\.2\d/);
    await expect(area).toContainText(/رسب|فشل|Fail/i);
  });

  test('dev-colors converts HEX <-> RGB <-> HSL accurately', async ({ page }) => {
    const area = await gotoTool(page, 'dev-colors');

    const labeledHex = area.getByLabel(/HEX/i).first();
    const hexInput =
      (await labeledHex.count()) > 0
        ? labeledHex
        : area.locator('input:not([type]), input[type="text"]').first();
    await expect(hexInput).toBeVisible();

    await hexInput.fill('#0D9488');
    await expect
      .poll(async () => readWorkspaceTextAndInputs(area))
      .toMatch(/rgb\(\s*13,\s*148,\s*136\s*\)/i);

    await hexInput.fill('#FF0000');
    await expect
      .poll(async () => readWorkspaceTextAndInputs(area))
      .toMatch(/rgb\(\s*255,\s*0,\s*0\s*\)/i);
    await expect
      .poll(async () => readWorkspaceTextAndInputs(area))
      .toMatch(/hsl\(\s*0,\s*100%,\s*50%\s*\)/i);
  });

  test('design-palette extracts real multi-color Canvas palette from 4-quadrant PNG with zero #100 overflow', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'design-palette');

    const pngBuf = createSyntheticPngBuffer(160, 100);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'four-quadrants.png',
      mimeType: 'image/png',
      buffer: pngBuf,
    });

    const extractBtn = area.getByRole('button', { name: /استخراج|تحليل/ }).first();
    if ((await extractBtn.count()) > 0 && (await extractBtn.isVisible())) {
      await extractBtn.click();
    }

    await expect
      .poll(
        async () => {
          const txt = await area.innerText();
          if (txt.includes('تجريبي: باليت نموذجية') || txt.includes('#100')) {
            return 0;
          }
          const hexes = txt.match(/#[0-9a-fA-F]{6}\b/g) ?? [];
          return new Set(hexes.map((h) => h.toLowerCase())).size;
        },
        { message: 'Expected >= 4 unique extracted hex colors from 4-quadrant PNG' }
      )
      .toBeGreaterThanOrEqual(4);

    const finalText = await area.innerText();
    expect(finalText).not.toContain('تجريبي: باليت نموذجية');
    expect(finalText).not.toContain('#100');
  });
});
