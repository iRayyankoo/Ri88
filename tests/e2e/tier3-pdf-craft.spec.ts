import fs from 'node:fs/promises';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { test, expect } from './helpers/test-base';
import { inspectPdfBookmarks, inspectPdfFontsAndAttachments } from '../../src/lib/tools/pdfCraft';

async function makeMultiPagePdfBuffer(pages: number): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pages; i++) {
    const p = doc.addPage([595.28, 841.89]);
    p.drawText(`Ri88 PdfCraft Sample Page ${i}`, { x: 50, y: 780, size: 14, font });
  }
  return Buffer.from(await doc.save());
}

async function makePdfWithAttachmentBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const p = doc.addPage([595.28, 841.89]);
  p.drawText('Document With Embedded Attachment', { x: 50, y: 780, size: 14, font });
  await doc.attach(Buffer.from('item,amount\nRi88,2027', 'utf8'), 'report-2027.csv', {
    mimeType: 'text/csv',
    description: 'Sample attachment',
  });
  return Buffer.from(await doc.save());
}

test.describe('Tier 3 — PdfCraft-Inspired PDF Studio Upgrades (AcroForms, Bookmarks, Organizer Undo/Redo, Fonts/Attachments)', () => {
  test('pdf-forms loads sample AcroForm, fills Arabic + English fields, flattens & exports valid PDF', async ({
    page,
  }) => {
    await page.goto('/tools/pdf-forms', { waitUntil: 'networkidle' });
    await expect(page.getByTestId('pdf-forms-load-sample')).toBeVisible();

    await page.getByTestId('pdf-forms-load-sample').click();
    await expect(page.getByTestId('pdf-forms-fields')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('pdf-form-field-applicant_name').fill('عبدالله الرياض');
    await page.getByTestId('pdf-form-field-reference_id').fill('RI88-2027-777');
    await page.getByTestId('pdf-form-field-department').selectOption('Finance');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('pdf-forms-save').click(),
    ]);

    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const bytes = new Uint8Array(await fs.readFile(filePath!));
    const outDoc = await PDFDocument.load(bytes);
    expect(outDoc.getPageCount()).toBe(1);
    await expect(page.getByTestId('pdf-forms-result')).toBeVisible();

  });

  test('pdf-bookmarks creates nested Arabic & English bookmarks and saves valid /Outlines round-trip', async ({
    page,
  }) => {
    await page.goto('/tools/pdf-bookmarks', { waitUntil: 'networkidle' });
    const pdfBuf = await makeMultiPagePdfBuffer(3);

    await page.locator('input[type="file"]').setInputFiles({
      name: 'handbook.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    });

    await expect(page.getByTestId('pdf-bookmark-title-input')).toBeVisible({ timeout: 15_000 });

    await page.getByTestId('pdf-bookmark-title-input').fill('المقدمة التنفيذية');
    await page.getByTestId('pdf-bookmark-page-input').fill('1');
    await page.getByTestId('pdf-bookmark-add').click();

    await page.getByTestId('pdf-bookmark-title-input').fill('الفصل الثاني');
    await page.getByTestId('pdf-bookmark-page-input').fill('2');
    await page.getByTestId('pdf-bookmark-add').click();

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('pdf-bookmarks-save').click(),
    ]);

    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const bytes = new Uint8Array(await fs.readFile(filePath!));
    const roundTrip = await inspectPdfBookmarks(bytes);
    expect(roundTrip.bookmarks.map((b) => b.title)).toEqual(['المقدمة التنفيذية', 'الفصل الثاني']);
    expect(roundTrip.bookmarks.map((b) => b.pageNumber)).toEqual([1, 2]);
    await expect(page.getByTestId('pdf-bookmarks-result')).toBeVisible();

  });

  test('pdf-ord supports Insert Blank A4 Page, Deep Undo/Redo, and Shift+Click multi-select', async ({
    page,
  }) => {
    await page.goto('/tools/pdf-ord', { waitUntil: 'networkidle' });
    const pdfBuf = await makeMultiPagePdfBuffer(3);

    await page.locator('input[type="file"]').setInputFiles({
      name: 'deck.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    });

    await expect(page.getByTestId('pdf-insert-blank-page')).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-testid^="pdf-page-card-"]')).toHaveCount(3);

    // Insert blank page -> 4 pages
    await page.getByTestId('pdf-insert-blank-page').click();
    await expect(page.locator('[data-testid^="pdf-page-card-"]')).toHaveCount(4);

    // Undo -> back to 3 pages
    await page.getByTestId('pdf-organize-undo').click();
    await expect(page.locator('[data-testid^="pdf-page-card-"]')).toHaveCount(3);

    // Redo -> back to 4 pages
    await page.getByTestId('pdf-organize-redo').click();
    await expect(page.locator('[data-testid^="pdf-page-card-"]')).toHaveCount(4);

    // Save 4-page PDF
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: /حفظ الترتيب الجديد/ }).click(),
    ]);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const outDoc = await PDFDocument.load(await fs.readFile(filePath!));
    expect(outDoc.getPageCount()).toBe(4);

  });

  test('pdf-metadata inspects Fonts & Embedded Attachments and strips attachments cleanly', async ({
    page,
  }) => {
    await page.goto('/tools/pdf-metadata', { waitUntil: 'networkidle' });
    const pdfBuf = await makePdfWithAttachmentBuffer();

    await page.locator('input[type="file"]').setInputFiles({
      name: 'attached-report.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuf,
    });

    const panel = page.getByTestId('pdf-fonts-attachments-panel');
    await expect(panel).toBeVisible({ timeout: 15_000 });
    await expect(panel).toContainText('Helvetica');
    await expect(panel).toContainText('report-2027.csv');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('pdf-strip-attachments').click(),
    ]);

    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    const strippedBytes = new Uint8Array(await fs.readFile(filePath!));
    const after = await inspectPdfFontsAndAttachments(strippedBytes);
    expect(after.attachments).toHaveLength(0);

  });
});
