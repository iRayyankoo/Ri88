import { PDFDocument } from 'pdf-lib';
import {
  test,
  expect,
  gotoTool,
  waitForToolReady,
  readDownloadBuffer,
  clickAndCaptureDownload,
  waitForCanvasReady,
  waitForVisualPreviewReady,
  getCenteredCanvasBox,
  toggleToolCheckbox,
  triggerPipelineTo,
  readWorkspaceTextAndInputs,
} from './helpers/test-base';
import {
  collectAllPdfStreamText,
  createComparePdfPair,
  createDeepXmpMetadataPdfBuffer,
  createHybridOcrPdfBuffer,
  createMismatchedComparePdfPair,
  createRotatedMultiPagePdfBuffer,
  createRotatedRedactionPdfBuffer,
  createSharedXObjectImagesPdfBuffer,
  createSyntheticPdfBuffer,
  createSyntheticPngBuffer,
  createWordEdgeCasePdfBuffer,
  extractPdfWithPdfJs,
  inspectDocxBuffer,
  inspectPdfBuffer,
  inspectPdfMetadataViaPdfLib,
  parseZipEntries,
  verifyPdfPasswordProtection,
} from './helpers/fixtures';

function isValidImageMagic(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  return isPng || isJpeg;
}

test.describe('Tier 5 — White-Box Adversarial Hardening Suite (Ri88 PDF Studio)', () => {
  test('T5-A1: pdf-protect + pdf-unlock Arabic/Unicode passwords, distinct Owner password, strict read-only permissions, same-session wrong->correct recovery, re-protect rejection & double-unlock', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const arabicUserPw = 'سرّي-عربي-٢٠٢٦!';
    const arabicOwnerPw = 'مالك-الوثيقة#99';
    const basePdf = await createSyntheticPdfBuffer(2, 'T5-A1 Arabic Crypto Payload');

    // 1. Validation: whitespace-only & mismatched confirm password block submission
    const protectArea = await gotoTool(page, 'pdf-protect');
    await protectArea.locator('input[type="file"]').first().setInputFiles({
      name: 't5-a1-source.pdf',
      mimeType: 'application/pdf',
      buffer: basePdf,
    });

    const userInput = protectArea.locator('[data-testid="pdf-protect-user-password"]');
    const confirmInput = protectArea.locator('[data-testid="pdf-protect-confirm-password"]');
    const ownerInput = protectArea.locator('[data-testid="pdf-protect-owner-password"]');
    const protectSubmit = protectArea.locator('[data-testid="pdf-protect-submit"]');

    let unexpectedDownload = false;
    const onDl = () => {
      unexpectedDownload = true;
    };
    page.on('download', onDl);

    // Whitespace-only user password
    await userInput.fill('   ');
    await confirmInput.fill('   ');
    await protectSubmit.click();
    await expect(protectArea.locator('[role="alert"]')).toBeVisible();
    expect(unexpectedDownload).toBe(false);

    // Mismatched confirm password
    await userInput.fill(arabicUserPw);
    await confirmInput.fill('كلمة-مختلفة-123');
    await protectSubmit.click();
    await expect(protectArea.locator('[role="alert"]')).toContainText(/غير متطابقتين/);
    expect(unexpectedDownload).toBe(false);
    page.off('download', onDl);

    // 2. Protect with Arabic User + distinct Arabic Owner password & ALL 4 permissions unchecked (read-only)
    await userInput.fill(arabicUserPw);
    await confirmInput.fill(arabicUserPw);
    await ownerInput.fill(arabicOwnerPw);

    await toggleToolCheckbox(protectArea, /السماح بالطباعة/, false);
    await toggleToolCheckbox(protectArea, /السماح بالنسخ/, false);
    await toggleToolCheckbox(protectArea, /السماح بالتعديل/, false);
    await toggleToolCheckbox(protectArea, /السماح بالتعليقات/, false);

    const encDl = await clickAndCaptureDownload(page, protectArea, protectSubmit);
    const encBuf = await readDownloadBuffer(encDl);

    // 3. Cryptographic verification via pdfjs-dist
    const checkUser = await verifyPdfPasswordProtection(encBuf, arabicUserPw, 'خطأ-عربي-000');
    expect(checkUser.hasEncryptMarker).toBe(true);
    expect(checkUser.withoutPassword).toEqual({
      rejected: true,
      errorName: 'PasswordException',
      errorCode: 1,
    });
    expect(checkUser.withWrongPassword).toEqual({
      rejected: true,
      errorName: 'PasswordException',
      errorCode: 2,
    });
    expect(checkUser.withCorrectPassword.pageCount).toBe(2);
    expect(checkUser.withCorrectPassword.permissions ?? []).toEqual([]);

    const checkOwner = await extractPdfWithPdfJs(encBuf, arabicOwnerPw);
    expect(checkOwner.pageCount).toBe(2);
    expect(checkOwner.fullText).toContain('T5-A1 Arabic Crypto Payload');

    // 4. Re-upload encrypted PDF to pdf-protect -> rejected with "محمي بكلمة مرور بالفعل" & 0 downloads
    let reprotectDl = false;
    const onReprotectDl = () => {
      reprotectDl = true;
    };
    page.on('download', onReprotectDl);
    await protectArea.locator('input[type="file"]').first().setInputFiles({
      name: 'already-encrypted.pdf',
      mimeType: 'application/pdf',
      buffer: encBuf,
    });
    await expect(protectArea.locator('[role="alert"]')).toContainText(/محمي بكلمة مرور بالفعل/);
    expect(reprotectDl).toBe(false);
    page.off('download', onReprotectDl);

    // 5. On pdf-unlock: wrong password -> Arabic error -> same-session recovery with OWNER password
    const unlockArea = await gotoTool(page, 'pdf-unlock');
    await unlockArea.locator('input[type="file"]').first().setInputFiles({
      name: 'locked-arabic.pdf',
      mimeType: 'application/pdf',
      buffer: encBuf,
    });

    const unlockPw = unlockArea.locator('[data-testid="pdf-unlock-password"]');
    const unlockSubmit = unlockArea.locator('[data-testid="pdf-unlock-submit"]');

    let wrongUnlockDl = false;
    const onWrongUnlock = () => {
      wrongUnlockDl = true;
    };
    page.on('download', onWrongUnlock);
    await unlockPw.fill('كلمة-خاطئة-999');
    await unlockSubmit.click();
    await expect(unlockArea.locator('[role="alert"]')).toContainText(/كلمة المرور غير صحيحة/);
    expect(wrongUnlockDl).toBe(false);
    page.off('download', onWrongUnlock);

    // Same-session recovery without re-upload using distinct OWNER password
    await unlockPw.fill(arabicOwnerPw);
    const unlockedDl = await clickAndCaptureDownload(page, unlockArea, unlockSubmit);
    const unlockedBuf = await readDownloadBuffer(unlockedDl);
    expect(unlockedBuf.includes('/Encrypt')).toBe(false);

    const unlockedExtracted = await extractPdfWithPdfJs(unlockedBuf);
    expect(unlockedExtracted.pageCount).toBe(2);
    expect(unlockedExtracted.permissions).toBeNull();
    expect(unlockedExtracted.fullText).toContain('T5-A1 Arabic Crypto Payload');

    // 6. Double-unlock: re-upload unlocked PDF -> alreadyUnencrypted indicator + valid download
    await unlockArea.locator('input[type="file"]').first().setInputFiles({
      name: 'already-unlocked.pdf',
      mimeType: 'application/pdf',
      buffer: unlockedBuf,
    });
    await unlockPw.fill('');
    const doubleDl = await clickAndCaptureDownload(page, unlockArea, unlockSubmit);
    const doubleBuf = await readDownloadBuffer(doubleDl);
    expect((await inspectPdfBuffer(doubleBuf)).header).toBe('%PDF-');
    await expect(unlockArea.locator('[data-testid="pdf-unlock-result"]')).toContainText(
      /لم يكن محمياً|غير مشفّر|غير محمي/
    );
  });

  test('T5-A2: pdf-redact rotated pages (90/180/270), selective P1 & P3 redaction preserving P2 vector text, exact manual precision boxes (zero +4% drift) & inflated stream zero-leak proof', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const rotatedPdf = await createRotatedRedactionPdfBuffer();
    const before = await extractPdfWithPdfJs(rotatedPdf);
    expect(before.pages[0]).toContain('ROT90_SECRET_ALPHA_771');
    expect(before.pages[1]).toContain('ROT180_PUBLIC_KEEP_882');
    expect(before.pages[2]).toContain('ROT270_SECRET_OMEGA_993');

    const area = await gotoTool(page, 'pdf-redact');
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'rotated-3p.pdf',
      mimeType: 'application/pdf',
      buffer: rotatedPdf,
    });

    const previewCanvas = area.locator('[data-testid="pdf-page-preview"] canvas').first();
    await waitForCanvasReady(previewCanvas, 100);
    await expect(area.locator('[data-testid="pdf-redact-draw-layer"]')).toBeVisible({
      timeout: 15_000,
    });

    // Page 1 (/Rotate 90) must render visually landscape (width > height)
    const boxP1 = await getCenteredCanvasBox(previewCanvas, 50, 50);
    expect(boxP1.width).toBeGreaterThan(boxP1.height);

    // 1. Drag overlapping redaction box on Page 1
    await page.mouse.move(boxP1.x + boxP1.width * 0.15, boxP1.y + boxP1.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(boxP1.x + boxP1.width * 0.85, boxP1.y + boxP1.height * 0.75, {
      steps: 10,
    });
    await page.mouse.up();

    // 2. Add two explicit manual precision boxes on Page 1 (Y=20% and Y=55%) -> zero +4% drift
    const xInput = area.locator('input[aria-label="الموضع الأفقي بالنسبة المئوية"]');
    const yInput = area.locator('input[aria-label="الموضع العمودي بالنسبة المئوية"]');
    const wInput = area.locator('input[aria-label="العرض بالنسبة المئوية"]');
    const hInput = area.locator('input[aria-label="الارتفاع بالنسبة المئوية"]');
    const addBoxBtn = area.locator('[data-testid="pdf-redact-add-box"]');

    await xInput.fill('10');
    await yInput.fill('20');
    await wInput.fill('50');
    await hInput.fill('12');
    await addBoxBtn.click();

    await yInput.fill('55');
    await addBoxBtn.click();

    const boxList = area.locator('[data-testid="pdf-redact-box-list"]');
    await expect(boxList).toContainText('(10%, 20% • 50×12%)');
    await expect(boxList).toContainText('(10%, 55% • 50×12%)');

    // 3. Navigate to Page 3 (/Rotate 270) and add redaction box (skipping Page 2)
    const nextBtn = area.locator('[data-testid="pdf-page-preview"] button[aria-label="الصفحة التالية"]');
    await nextBtn.click();
    await expect(area.locator('[data-testid="pdf-page-preview"]')).toContainText('صفحة 2 من 3');
    await nextBtn.click();
    await expect(area.locator('[data-testid="pdf-page-preview"]')).toContainText('صفحة 3 من 3');
    await waitForCanvasReady(previewCanvas, 100);

    const boxP3 = await getCenteredCanvasBox(previewCanvas, 50, 50);
    expect(boxP3.width).toBeGreaterThan(boxP3.height);
    await page.mouse.move(boxP3.x + boxP3.width * 0.1, boxP3.y + boxP3.height * 0.15);
    await page.mouse.down();
    await page.mouse.move(boxP3.x + boxP3.width * 0.9, boxP3.y + boxP3.height * 0.85, {
      steps: 10,
    });
    await page.mouse.up();

    // 4. Apply True Raster Redaction
    const applyBtn = area.locator('[data-testid="pdf-redact-apply"]');
    await expect(applyBtn).toBeEnabled();
    const dl = await clickAndCaptureDownload(page, area, applyBtn, undefined, 35_000);
    const outBuf = await readDownloadBuffer(dl);

    // 5. Verify output via pdfjs-dist, page dimensions/rotation, AND raw + inflated stream scan
    const after = await extractPdfWithPdfJs(outBuf);
    expect(after.pageCount).toBe(3);
    expect(after.pages[0]).toBe('');
    expect(after.pages[1]).toContain('ROT180_PUBLIC_KEEP_882');
    expect(after.pages[2]).toBe('');

    const loaded = await PDFDocument.load(outBuf, { updateMetadata: false });
    const p1Size = loaded.getPage(0).getSize();
    const p3Size = loaded.getPage(2).getSize();
    expect(p1Size.width).toBeGreaterThan(p1Size.height);
    expect(p3Size.width).toBeGreaterThan(p3Size.height);
    expect(((loaded.getPage(1).getRotation().angle % 360) + 360) % 360).toBe(180);

    const allStreams = await collectAllPdfStreamText(outBuf);
    for (const secret of ['ROT90_SECRET_ALPHA_771', 'ROT270_SECRET_OMEGA_993']) {
      const secretHex = Buffer.from(secret, 'ascii').toString('hex').toUpperCase();
      expect(allStreams).not.toContain(secret);
      expect(allStreams.toUpperCase()).not.toContain(secretHex);
    }
  });

  test('T5-A3: pdf-metadata Edit Mode with Arabic + XML special chars, deep Image XObject + Ancestor /Pages XMP scrub zero-trace & encrypted PDF rejection', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const deepRichPdf = await createDeepXmpMetadataPdfBuffer();
    const area = await gotoTool(page, 'pdf-metadata');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'deep-xmp.pdf',
      mimeType: 'application/pdf',
      buffer: deepRichPdf,
    });

    await expect(area.locator('[data-testid="pdf-metadata-xmp-badge"]')).toContainText(/موجود/);

    // 1. Edit Mode with Arabic + XML special chars
    const arabicTitle = 'تقرير <سري> & "معتمد"';
    const arabicAuthor = 'إدارة الأمن';
    const arabicKeywords = 'أمن، سرية، 2026';

    await area.locator('#pdf-meta-title').fill(arabicTitle);
    await area.locator('#pdf-meta-author').fill(arabicAuthor);
    await area.locator('#pdf-meta-keywords').fill(arabicKeywords);

    const saveBtn = area.locator('[data-testid="pdf-metadata-save"]');
    const editDl = await clickAndCaptureDownload(page, area, saveBtn);
    const editedBuf = await readDownloadBuffer(editDl);

    const editedMeta = await inspectPdfMetadataViaPdfLib(editedBuf);
    expect(editedMeta.title).toBe(arabicTitle);
    expect(editedMeta.author).toBe(arabicAuthor);
    expect(editedMeta.keywords ?? '').toContain('أمن');
    expect(editedMeta.keywords ?? '').toContain('2026');
    expect(editedMeta.hasXmpMetadata).toBe(false);

    const editedStreams = await collectAllPdfStreamText(editedBuf);
    expect(editedStreams).not.toContain('CATALOG_XMP_SECRET_112');
    expect(editedStreams).not.toContain('ANCESTOR_PAGES_XMP_SECRET_551');

    // 2. Scrub All on deep XMP PDF -> zero trace of Info, Catalog XMP, Ancestor /Pages XMP, and Image XObject XMP
    const scrubBtn = area.locator('[data-testid="pdf-metadata-scrub-all"]');
    const scrubDl = await clickAndCaptureDownload(page, area, scrubBtn);
    const scrubbedBuf = await readDownloadBuffer(scrubDl);

    const afterScrubLib = await inspectPdfMetadataViaPdfLib(scrubbedBuf);
    expect(afterScrubLib.title || '').toBe('');
    expect(afterScrubLib.author || '').toBe('');
    expect(afterScrubLib.subject || '').toBe('');
    expect(afterScrubLib.keywords || '').toBe('');
    expect(afterScrubLib.creator || '').toBe('');
    expect(afterScrubLib.producer || '').toBe('');
    expect(afterScrubLib.hasCreationDate).toBe(false);
    expect(afterScrubLib.hasModificationDate).toBe(false);
    expect(afterScrubLib.hasXmpMetadata).toBe(false);

    const afterScrubJs = await extractPdfWithPdfJs(scrubbedBuf);
    expect(afterScrubJs.hasXmpMetadata).toBe(false);
    expect(afterScrubJs.fullText).toContain('Ri88 Deep XMP Metadata Body Keep');

    const scrubbedStreams = await collectAllPdfStreamText(scrubbedBuf);
    for (const secret of [
      'Initial Secret Title',
      'Initial QA Author',
      'CATALOG_XMP_SECRET_112',
      'ANCESTOR_PAGES_XMP_SECRET_551',
      'IMAGE_XOBJECT_GPS_SECRET',
      '/Metadata',
    ]) {
      expect(scrubbedStreams, `Expected "${secret}" absent after Scrub All`).not.toContain(secret);
    }

    // 3. Produce a real AES-256 encrypted PDF via pdf-protect and upload to pdf-metadata -> Arabic rejection
    const protectArea = await gotoTool(page, 'pdf-protect');
    await protectArea.locator('input[type="file"]').first().setInputFiles({
      name: 'for-meta-reject.pdf',
      mimeType: 'application/pdf',
      buffer: await createSyntheticPdfBuffer(1, 'Encrypted Meta Reject'),
    });
    await protectArea.locator('[data-testid="pdf-protect-user-password"]').fill('MetaLock#2026');
    await protectArea.locator('[data-testid="pdf-protect-confirm-password"]').fill('MetaLock#2026');
    const encDl = await clickAndCaptureDownload(
      page,
      protectArea,
      protectArea.locator('[data-testid="pdf-protect-submit"]')
    );
    const encBuf = await readDownloadBuffer(encDl);

    const metaArea2 = await gotoTool(page, 'pdf-metadata');
    await metaArea2.locator('input[type="file"]').first().setInputFiles({
      name: 'encrypted-reject.pdf',
      mimeType: 'application/pdf',
      buffer: encBuf,
    });
    await expect(metaArea2.locator('[role="alert"]')).toContainText(/محمي بكلمة مرور بالفعل/);
  });

  test('T5-A4: md-html-to-pdf full browser XSS, external-egress firewall, Tailwind UI-redressing, dialog/popover, malformed HTML & Arabic RTL + indented code export', async ({
    page,
    guard,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'md-html-to-pdf');

    const adversarialPayload = [
      '# وثيقة اختبار الأمان — Ri88',
      '',
      'فقرة عربية سليمة للتحقق من العرض والطباعة.',
      '',
      '```python',
      'def verify_indent():',
      '    if True:',
      '        return "preserved"',
      '```',
      '',
      '<script>window.__t5Xss = 1;</script>',
      '<svg onload="window.__t5Xss = 2"><script>window.__t5Xss = 22</script></svg>',
      '<math><mi><img src="https://evil.example/mxss.png" onerror="window.__t5Xss = 3"></mi></math>',
      '<iframe srcdoc="<script>parent.__t5Xss = 4</script>"></iframe>',
      '<a href="javascript:window.__t5Xss=5">bad-js-link</a>',
      '[md-js-link](javascript:window.__t5Xss=6)',
      '<table background="https://evil.example/track.png"><tr><th background="https://evil.example/th.png">H</th><td background="https://evil.example/td.png">cell</td></tr></table>',
      '<div class="fixed inset-0 z-50 bg-red-600 text-white" popover="auto">PHISHING OVERLAY</div>',
      '<dialog open>FAKE LOGIN</dialog>',
      '<form action="https://evil.example/steal"><input type="password" name="pw"></form>',
      '<object data="https://evil.example/a.swf"></object><embed src="https://evil.example/b.swf">',
      '<a href="//evil.example/phish" download="invoice.exe">proto-rel</a>',
      '<div onanimationstart="window.__t5Xss=7" onfocus="window.__t5Xss=8">events</div>',
      '<p><b>malformed unclosed bold paragraph',
    ].join('\n');

    const editor = area.locator('textarea:not([readonly])').first();
    await expect(editor).toBeVisible();
    await editor.fill(adversarialPayload);

    await expect(area).toContainText('وثيقة اختبار الأمان — Ri88');
    await expect(area).toContainText('verify_indent');

    // Allow microtasks / potential network attempts to flush
    await page.waitForTimeout(300);

    const xssGlobal = await page.evaluate(
      () => (window as unknown as { __t5Xss?: unknown }).__t5Xss
    );
    expect(xssGlobal).toBeUndefined();
    expect(guard.externalRequests).toEqual([]);

    // Scope dangerous-DOM assertion to the live DOMPurify preview pane (prose container)
    const previewPane = area.locator('.prose').first();
    await expect(previewPane).toBeVisible();
    const dangerousCount = await previewPane
      .locator(
        'script, iframe, svg, math, style, form, input, object, embed, dialog, [background], [href^="javascript:"], [href^="//"], [download], [popover], .fixed.inset-0'
      )
      .count();
    expect(dangerousCount).toBe(0);

    const exportBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تحويل|تصدير|إنشاء|تحميل.*PDF/i })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة|نسخ الرابط/ })
      .last();
    await expect(exportBtn).toBeEnabled();
    const dl = await clickAndCaptureDownload(page, area, exportBtn, undefined, 30_000);
    const pdfBuf = await readDownloadBuffer(dl);
    const meta = await inspectPdfBuffer(pdfBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBeGreaterThanOrEqual(1);
    expect(guard.externalRequests).toEqual([]);
  });

  test('T5-A5: pdf-to-word strict XML 1.0 OOXML validation for <&>"\', blank page without /Contents, and rotated 90 deg landscape Layout-Images mode (cx > cy)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const edgePdf = await createWordEdgeCasePdfBuffer();
    const area = await gotoTool(page, 'pdf-to-word');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'word-edge-cases.pdf',
      mimeType: 'application/pdf',
      buffer: edgePdf,
    });

    const convertBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تحويل|إنشاء|بدء|تصدير/i })
      .filter({
        hasNotText: /مجدداً|اختر|اسحب|رفع|مفضلة|نسخ الرابط|قابل للتعديل|تخطيط|صور|محافظ|نسخة طبق/i,
      })
      .last();

    // Mode A: Editable RTL .docx
    const editableMode = area.getByRole('button', { name: /قابل للتعديل|نصي/i }).first();
    await editableMode.click();
    const dlA = await clickAndCaptureDownload(page, area, convertBtn, /تحميل|تنزيل/i, 30_000);
    const docxA = inspectDocxBuffer(await readDownloadBuffer(dlA));

    const requiredXmlParts = [
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml',
      'word/_rels/document.xml.rels',
      'word/styles.xml',
      'docProps/core.xml',
    ];
    for (const part of requiredXmlParts) {
      const entry = docxA.entries.get(part);
      expect(entry, `Missing OOXML part ${part}`).toBeTruthy();
      const xmlStr = entry!.toString('utf8');
      // Assert zero illegal XML 1.0 control chars
      expect(xmlStr).not.toMatch(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/);
      // Validate strict XML 1.0 well-formedness via Chromium DOMParser
      const parseErr = await page.evaluate((xml) => {
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        return doc.querySelector('parsererror')?.textContent ?? null;
      }, xmlStr);
      expect(parseErr, `XML parse error in ${part}`).toBeNull();
    }

    expect(docxA.hasBidi).toBe(true);
    expect(docxA.hasRtl).toBe(true);
    expect(docxA.documentXml).toContain('&lt;1&gt;');
    expect(docxA.documentXml).toContain('&amp;');
    expect(docxA.documentXml).toContain('&quot;Terms&quot;');
    const pageBreakMatches = docxA.documentXml.match(/<w:br\s+w:type="page"\s*\/>/g) ?? [];
    expect(pageBreakMatches.length).toBe(2);

    // Mode B: Layout-Preserved Images .docx
    const layoutMode = area.getByRole('button', { name: /تخطيط|صور|نسخة طبق/i }).first();
    await layoutMode.click();
    const dlB = await clickAndCaptureDownload(page, area, convertBtn, /تحميل|تنزيل/i, 35_000);
    const docxB = inspectDocxBuffer(await readDownloadBuffer(dlB));

    expect(docxB.mediaFiles.length).toBe(3);
    for (const mediaName of docxB.mediaFiles) {
      const mediaBuf = docxB.entries.get(mediaName)!;
      expect(isValidImageMagic(mediaBuf), `Invalid JPEG/PNG magic in ${mediaName}`).toBe(true);
    }

    const extentMatches = Array.from(
      docxB.documentXml.matchAll(/<wp:extent\s+cx="(\d+)"\s+cy="(\d+)"\s*\/>/g)
    ).map((m) => ({ cx: Number(m[1]), cy: Number(m[2]) }));
    expect(extentMatches.length).toBe(3);
    for (const ext of extentMatches) {
      expect(ext.cx).toBeGreaterThan(0);
      expect(ext.cy).toBeGreaterThan(0);
    }
    // Page 3 (/Rotate 90 landscape) MUST preserve landscape orientation (cx > cy)
    expect(extentMatches[2].cx).toBeGreaterThan(extentMatches[2].cy);
  });

  test('T5-A6: Middleware static asset exclusions (/pdfjs/*, /ocr/*), immutable Cache-Control headers, spoofed X-Ri88-Owner-Bypass stripping & zero global COEP leakage', async ({
    page,
  }) => {
    const staticAssets = [
      '/pdfjs/pdf.worker.min.js',
      '/pdfjs/standard_fonts/FoxitFixed.pfb',
      '/ocr/worker.min.js',
      '/ocr/tesseract-core-simd-lstm.wasm.js',
      '/ocr/tessdata/ara.traineddata.gz',
    ];

    for (const assetPath of staticAssets) {
      const res = await page.request.get(assetPath);
      expect(res.status(), `Expected 200 for ${assetPath}`).toBe(200);
      const headers = res.headers();
      expect(headers['cache-control'] ?? '', `Immutable cache expected on ${assetPath}`).toMatch(
        /max-age=31536000/i
      );
      expect(headers['cache-control'] ?? '').toMatch(/immutable/i);
      expect(headers['x-ri88-owner-bypass']).toBeUndefined();
    }

    // Spoofed X-Ri88-Owner-Bypass request header on /tools/pdf must not echo and must not leak COEP
    const spoofedRes = await page.request.get('/tools/pdf', {
      headers: {
        'X-Ri88-Owner-Bypass': '1',
      },
    });
    expect(spoofedRes.status()).toBe(200);
    const spoofHeaders = spoofedRes.headers();
    expect(spoofHeaders['x-ri88-owner-bypass']).toBeUndefined();
    expect((spoofHeaders['cross-origin-embedder-policy'] ?? '').toLowerCase()).not.toContain(
      'require-corp'
    );
  });

  test('T5-B1: Pipeline clear prevents auto-ingestion, pdf-split Chunk 2 -> pdf-merge (2+1=3 pages), and Back/Forward does not re-ingest', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // Part 1: Merge -> Studio Hub -> Clear -> /tools/pdf-sign has ZERO auto-ingestion
    const mergeArea1 = await gotoTool(page, 'pdf-merge');
    await mergeArea1.locator('input[type="file"]').first().setInputFiles([
      { name: 'clear-a.pdf', mimeType: 'application/pdf', buffer: await createSyntheticPdfBuffer(1, 'Clear A') },
      { name: 'clear-b.pdf', mimeType: 'application/pdf', buffer: await createSyntheticPdfBuffer(1, 'Clear B') },
    ]);
    const mergeBtn1 = mergeArea1
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /دمج/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة/ })
      .first();
    await clickAndCaptureDownload(page, mergeArea1, mergeBtn1);

    await mergeArea1.locator('[data-pipeline-target="pdf"]').first().click();
    await page.waitForURL('**/tools/pdf', { timeout: 20_000 });
    const clearBtn = page.locator('[data-testid="pdf-studio-pipeline-clear"]');
    await expect(clearBtn).toBeVisible();
    await clearBtn.click();
    await expect(clearBtn).toHaveCount(0);

    await page.locator('main a[href="/tools/pdf-sign"]').first().click();
    await page.waitForURL('**/tools/pdf-sign', { timeout: 20_000 });
    const signArea = await waitForToolReady(page);
    await expect(signArea.locator('[data-testid="pdf-pipeline-incoming-banner"]')).toHaveCount(0);
    await expect(signArea.locator('button[title="إزالة الملف"]')).toHaveCount(0);

    // Part 2: pdf-split 5p every-N=2 ([2, 2, 1]) -> Chunk 2 pipeline -> pdf-merge + 1p manual = 3p
    const splitArea = await gotoTool(page, 'pdf-split');
    await splitArea.locator('input[type="file"]').first().setInputFiles({
      name: 'five-for-chunk2.pdf',
      mimeType: 'application/pdf',
      buffer: await createSyntheticPdfBuffer(5, 'Chunk2 Split'),
    });
    const everyNTab = splitArea
      .getByRole('button', { name: /كل\s*N|كل عدد|تقسيم كل|أجزاء|دفعات/i })
      .filter({ hasNotText: /كل\s*صفحة|كل\s*الصفحات/ })
      .first();
    await everyNTab.click();
    await splitArea.locator('input[type="number"]').first().fill('2');

    const splitBtn = splitArea
      .locator('button:not([data-pipeline-target]):not([role="tab"])')
      .filter({ hasText: /تقسيم|فصل/i })
      .filter({ hasNotText: /كل\s*N|كل\s*صفحة|نطاق|اختر|اسحب|رفع/i })
      .last();
    await clickAndCaptureDownload(page, splitArea, splitBtn, /ZIP|تحميل الكل/i, 25_000);

    // Chunk 2's PdfPipelineActionBar is the 2nd bar (.nth(1))
    const chunk2Bar = splitArea.locator('[data-testid="pdf-pipeline-action-bar"]').nth(1);
    await expect(chunk2Bar).toBeVisible();
    const chunk2MergeBtn = chunk2Bar.locator('[data-pipeline-target="pdf-merge"]');
    if ((await chunk2MergeBtn.count()) > 0 && (await chunk2MergeBtn.isVisible())) {
      await chunk2MergeBtn.click();
    } else {
      await chunk2Bar.locator('select').selectOption('pdf-merge');
    }
    await page.waitForURL('**/tools/pdf-merge', { timeout: 20_000 });
    const mergeArea2 = await waitForToolReady(page);

    await expect(mergeArea2).toContainText(/part2_p3-4|2\s*صفح/);
    const mergeBtn2 = mergeArea2
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /دمج/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة/ })
      .first();
    await expect(mergeBtn2).toBeDisabled();

    // Manually add 1-page PDF -> merge -> exact 3 pages
    await mergeArea2.locator('input[type="file"]').first().setInputFiles({
      name: 'extra-1p.pdf',
      mimeType: 'application/pdf',
      buffer: await createSyntheticPdfBuffer(1, 'Extra One'),
    });
    await expect(mergeBtn2).toBeEnabled();
    const mergedDl = await clickAndCaptureDownload(page, mergeArea2, mergeBtn2);
    expect((await inspectPdfBuffer(await readDownloadBuffer(mergedDl))).pageCount).toBe(3);

    // Part 3: Browser Back -> Forward to /tools/pdf-merge does NOT re-ingest consumed file
    await page.goBack({ waitUntil: 'networkidle' });
    await page.goForward({ waitUntil: 'networkidle' });
    const mergeAreaAfterNav = await waitForToolReady(page);
    await expect(mergeAreaAfterNav.locator('[data-testid="pdf-pipeline-incoming-banner"]')).toHaveCount(0);
    await expect(mergeAreaAfterNav).not.toContainText('part2_p3-4');
  });

  test('T5-B2: Pipeline survives non-PDF detour (/tools/dev-json) and auto-ingests into pdf-compare Document A for visual + text diff', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const { pdfA, pdfB } = await createComparePdfPair();

    // Stage a 2-page PDF via pdf-merge -> Studio Hub
    const mergeArea = await gotoTool(page, 'pdf-merge');
    await mergeArea.locator('input[type="file"]').first().setInputFiles([
      { name: 'detour-1.pdf', mimeType: 'application/pdf', buffer: await createSyntheticPdfBuffer(1, 'Detour Alpha Clause 100') },
      { name: 'detour-2.pdf', mimeType: 'application/pdf', buffer: await createSyntheticPdfBuffer(1, 'Detour Shared Line') },
    ]);
    const mergeBtn = mergeArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /دمج/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة/ })
      .first();
    await clickAndCaptureDownload(page, mergeArea, mergeBtn);

    // Client-side navigation: /tools/pdf -> /tools -> /tools/dev-json (non-PDF detour) -> /tools -> /tools/pdf -> /tools/pdf-compare
    await mergeArea.locator('[data-pipeline-target="pdf"]').first().click();
    await page.waitForURL('**/tools/pdf', { timeout: 20_000 });
    await page.locator('a[href="/tools"]').first().click();
    await page.waitForURL(/\/tools$/, { timeout: 20_000 });
    await page.locator('a[href="/tools/dev-json"]').first().click();
    await page.waitForURL('**/tools/dev-json', { timeout: 20_000 });
    await waitForToolReady(page);

    // Return via client links to /tools/pdf -> /tools/pdf-compare
    await page.locator('a[href="/tools"]').first().click();
    await page.waitForURL(/\/tools$/, { timeout: 20_000 });
    await page.locator('a[href="/tools/pdf-compare"]').first().click();
    await page.waitForURL('**/tools/pdf-compare', { timeout: 20_000 });

    const compareArea = await waitForToolReady(page);
    await expect(compareArea.locator('[data-testid="pdf-pipeline-incoming-banner"]')).toBeVisible({
      timeout: 15_000,
    });
    // Document A ingested (2 pages), Document B still waiting
    await expect(compareArea).toContainText(/2\s*صفح/);

    // Manually upload differing 2-page PDF into Document B (2nd file input)
    const fileInputs = compareArea.locator('input[type="file"]');
    expect(await fileInputs.count()).toBeGreaterThanOrEqual(2);
    await fileInputs.nth(1).setInputFiles({
      name: 'manual-doc-b.pdf',
      mimeType: 'application/pdf',
      buffer: pdfB.byteLength > 0 ? pdfB : pdfA,
    });

    await waitForVisualPreviewReady(compareArea, 100, 25_000);
    await expect(compareArea.locator('[data-testid="pdf-compare-diff-badge"]')).toContainText(
      /نسبة الاختلاف/
    );

    const textTab = compareArea.getByRole('button', { name: /مقارنة النصوص/i }).first();
    await textTab.click();
    await expect
      .poll(async () => compareArea.innerText(), { timeout: 15_000 })
      .toMatch(/Detour Alpha/);
    expect(await compareArea.innerText()).toMatch(/Beta/);
  });

  test('T5-B3: pdf-sign on rotated (0/90/180/270) PDF (apply-all + slider extremes + overlay delete) + pdf-crop -> pipeline -> pdf-sign square PNG stamp', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const rotated4p = await createRotatedMultiPagePdfBuffer([0, 90, 180, 270], 'Sign Rot');
    const signArea = await gotoTool(page, 'pdf-sign');

    await signArea.locator('input[type="file"]').first().setInputFiles({
      name: 'rotated-4p.pdf',
      mimeType: 'application/pdf',
      buffer: rotated4p,
    });
    const previewCanvas = signArea.locator('[data-testid="pdf-page-preview"] canvas').first();
    await waitForCanvasReady(previewCanvas, 100);

    // Advance to Page 2 (90 deg)
    const nextBtn = signArea.locator('[data-testid="pdf-page-preview"] button[aria-label="الصفحة التالية"]');
    await nextBtn.click();
    await expect(signArea.locator('[data-testid="pdf-page-preview"]')).toContainText('صفحة 2 من 4');
    await waitForCanvasReady(previewCanvas, 100);

    // Add typed Arabic signature & wait for overlay inspector to mount before toggling apply-to-all
    await signArea.locator('[data-testid="sign-tab-typed"]').click();
    await signArea.locator('[data-testid="signature-typed-input"]').fill('توقيع مدير الإدارة');
    await expect(signArea.locator('[data-testid="sign-add-overlay-btn"]')).toBeEnabled();
    await signArea.locator('[data-testid="sign-add-overlay-btn"]').click();

    const xSlider = signArea.locator('[data-testid="inspector-x-slider"]');
    const ySlider = signArea.locator('[data-testid="inspector-y-slider"]');
    const wSlider = signArea.locator('[data-testid="inspector-width-slider"]');
    await expect(xSlider).toBeVisible({ timeout: 10_000 });
    await toggleToolCheckbox(signArea, /تطبيق هذا العنصر على جميع صفحات الملف/, true);

    // Exercise inspector X/Y/Width sliders including extremes (0% & max)
    await xSlider.fill('0');
    await ySlider.fill('0');
    await wSlider.fill('40');
    const maxX = (await xSlider.getAttribute('max')) ?? '50';
    await xSlider.fill(maxX);

    // Advance to Page 3 (180 deg), add a 2nd overlay, then delete it -> count drops 2 -> 1
    await nextBtn.click();
    await expect(signArea.locator('[data-testid="pdf-page-preview"]')).toContainText('صفحة 3 من 4');
    await signArea.locator('[data-testid="signature-typed-input"]').fill('توقيع مؤقت');
    await signArea.locator('[data-testid="sign-add-overlay-btn"]').click();

    await expect(signArea).toContainText('العناصر الموضوعة (2)');
    const deleteTempBtn = signArea.locator('button[aria-label="حذف توقيع: توقيع مؤقت"]').last();
    await expect(deleteTempBtn).toBeVisible();
    await deleteTempBtn.click();
    await expect(signArea).toContainText('العناصر الموضوعة (1)');

    const signedRotDl = await clickAndCaptureDownload(
      page,
      signArea,
      signArea.locator('[data-testid="sign-export-btn"]')
    );
    const signedRotBuf = await readDownloadBuffer(signedRotDl);
    expect((await inspectPdfBuffer(signedRotBuf)).pageCount).toBe(4);
    await expect(signArea).not.toContainText('WinAnsi');

    // Part 2: pdf-crop -> pipeline -> pdf-sign with 100x100 square PNG stamp
    const cropArea = await gotoTool(page, 'pdf-crop');
    await cropArea.locator('input[type="file"]').first().setInputFiles({
      name: 'to-crop.pdf',
      mimeType: 'application/pdf',
      buffer: await createSyntheticPdfBuffer(1, 'Crop Pipeline Target'),
    });
    const cropBtn = cropArea
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /قص الهوامش|تطبيق القص|قص/ })
      .filter({ hasNotText: /اختر|اسحب|رفع|مفضلة/ })
      .last();
    await expect(cropBtn).toBeEnabled();
    await clickAndCaptureDownload(page, cropArea, cropBtn);

    const signFromCropArea = await triggerPipelineTo(page, cropArea, 'pdf-sign', /توقيع/);
    await waitForCanvasReady(
      signFromCropArea.locator('[data-testid="pdf-page-preview"] canvas').first(),
      100
    );

    await signFromCropArea.locator('[data-testid="sign-tab-upload"]').click();
    const stampFileInput = signFromCropArea.locator('input[type="file"][accept*="image"]').first();
    await stampFileInput.setInputFiles({
      name: 'square-stamp.png',
      mimeType: 'image/png',
      buffer: createSyntheticPngBuffer(100, 100),
    });
    const addStampBtn = signFromCropArea.locator('[data-testid="sign-add-overlay-btn"]');
    await expect(addStampBtn).toBeEnabled({ timeout: 10_000 });
    await addStampBtn.click();

    const stampedDl = await clickAndCaptureDownload(
      page,
      signFromCropArea,
      signFromCropArea.locator('[data-testid="sign-export-btn"]')
    );
    const stampedMeta = await inspectPdfBuffer(await readDownloadBuffer(stampedDl));
    expect(stampedMeta.header).toBe('%PDF-');
    expect(stampedMeta.pageCount).toBe(1);
    await expect(signFromCropArea).not.toContainText('WinAnsi');
  });

  test('T5-B4: pdf-header-footer on rotated PDF (0/90/270) + empty whitespace guard + Arabic-Indic range ١-٢ + Page 3 exclusion preview', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const rotated3p = await createRotatedMultiPagePdfBuffer([0, 90, 270], 'HF Rotated');
    const area = await gotoTool(page, 'pdf-header-footer');

    await area.locator('input[type="file"][accept*="pdf"]').first().setInputFiles({
      name: 'hf-rotated-3p.pdf',
      mimeType: 'application/pdf',
      buffer: rotated3p,
    });
    await waitForCanvasReady(area.locator('[data-testid="pdf-page-preview"] canvas').first(), 100);

    // Clear all 6 header/footer fields to whitespace -> hf-export-btn MUST be disabled
    for (const tid of [
      'hf-header-right',
      'hf-header-center',
      'hf-header-left',
      'hf-footer-right',
      'hf-footer-center',
      'hf-footer-left',
    ]) {
      await area.locator(`[data-testid="${tid}"]`).fill('   ');
    }
    const exportBtn = area.locator('[data-testid="hf-export-btn"]');
    await expect(exportBtn).toBeDisabled();

    // Fill header, footer, Arabic numerals, and Arabic-Indic range ١-٢
    await area.locator('[data-testid="hf-header-right"]').fill('وثيقة رسمية');
    await area.locator('[data-testid="hf-footer-center"]').fill('صفحة {n} من {total}');
    await area.locator('[data-testid="hf-digits-arabic"]').click();
    await area.locator('[data-testid="hf-page-range"]').fill('١-٢');
    await expect(exportBtn).toBeEnabled();

    // Navigate preview to Page 3 -> verify exclusion badge visible
    const nextBtn = area.locator('[data-testid="pdf-page-preview"] button[aria-label="الصفحة التالية"]');
    await nextBtn.click();
    await expect(area.locator('[data-testid="pdf-page-preview"]')).toContainText('صفحة 2 من 3');
    await nextBtn.click();
    await expect(area.locator('[data-testid="pdf-page-preview"]')).toContainText('صفحة 3 من 3');
    await expect(area).toContainText('هذه الصفحة مستثناة من الترويسة والتذييل');

    const dl = await clickAndCaptureDownload(page, area, exportBtn, undefined, 30_000);
    const outBuf = await readDownloadBuffer(dl);
    const meta = await inspectPdfBuffer(outBuf);
    expect(meta.header).toBe('%PDF-');
    expect(meta.pageCount).toBe(3);
    expect(meta.byteLength).toBeGreaterThan(rotated3p.byteLength);
    await expect(area).not.toContainText('WinAnsi');
  });

  test('T5-B5: pdf-ocr mid-run Cancel + clean re-run + hybrid vector/scanned preservation + bilingual ara+eng + zero external requests', async ({
    page,
    guard,
  }) => {
    test.setTimeout(150_000);
    const area = await gotoTool(page, 'pdf-ocr');

    // Rasterize crisp anti-aliased sans-serif "HELLO 2026" scan PNG in browser canvas (0 vector text)
    const scannedPngB64 = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 900;
      c.height = 300;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = '#000000';
      ctx.font = 'bold 96px Arial, Helvetica, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillText('HELLO 2026', c.width / 2, c.height / 2);
      return c.toDataURL('image/png').split(',')[1] ?? '';
    });
    const hybridPdf = await createHybridOcrPdfBuffer(Buffer.from(scannedPngB64, 'base64'));

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'hybrid-ocr.pdf',
      mimeType: 'application/pdf',
      buffer: hybridPdf,
    });

    // Select bilingual ara+eng explicitly
    await area.getByRole('button', { name: /عربي \+ إنجليزي/ }).click();

    const startBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /بدء التعرف الضوئي|جاري التعرف الضوئي/ })
      .first();
    await expect(startBtn).toBeEnabled();

    // 1. Start OCR and immediately cancel mid-run
    await startBtn.click();
    const cancelBtn = area.getByRole('button', { name: /^إلغاء$/ });
    await expect(cancelBtn).toBeVisible({ timeout: 15_000 });
    await cancelBtn.click();

    // Verify clean recovery: Start button re-enables and Cancel disappears
    await expect(startBtn).toBeEnabled({ timeout: 15_000 });
    await expect(cancelBtn).toHaveCount(0);

    // 2. Immediately re-run OCR cleanly to completion
    await startBtn.click();
    await expect
      .poll(async () => (await readWorkspaceTextAndInputs(area)).toUpperCase(), {
        timeout: 100_000,
        message: 'Expected hybrid bilingual OCR to recognize HELLO 2026 & preserve native text',
      })
      .toMatch(/HELLO[\s\S]*2026/);

    await expect(area).toContainText('1 رقمية أصلية • 1 عبر OCR');

    // Download Searchable PDF & prove BOTH Page 1 vector text & Page 2 OCR layer exist
    const searchableBtn = area.getByRole('button', { name: /تحميل PDF قابل للبحث/ });
    await expect(searchableBtn).toBeVisible();
    const [pdfDownload] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      searchableBtn.click(),
    ]);
    const searchableBuf = await readDownloadBuffer(pdfDownload);
    const extracted = await extractPdfWithPdfJs(searchableBuf);
    expect(extracted.pageCount).toBe(2);
    expect(extracted.pages[0]).toContain('RI88_HYBRID_NATIVE_VECTOR_2026');
    expect(extracted.pages[1].toUpperCase()).toMatch(/HELLO/);
    expect(extracted.pages[1].toUpperCase()).toMatch(/2026/);
    expect(guard.externalRequests).toEqual([]);
  });

  test('T5-B6: pdf-compare mismatched page counts (1p Portrait vs 3p Landscape with blank P2), all 3 visual modes + onion-skin slider, missing-page badge & scanned text empty state', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const { docA, docB, blankA, blankB } = await createMismatchedComparePdfPair();
    const area = await gotoTool(page, 'pdf-compare');

    const fileInputs = area.locator('input[type="file"]');
    await fileInputs.nth(0).setInputFiles({
      name: 'portrait-1p.pdf',
      mimeType: 'application/pdf',
      buffer: docA,
    });
    await fileInputs.nth(1).setInputFiles({
      name: 'landscape-3p.pdf',
      mimeType: 'application/pdf',
      buffer: docB,
    });

    await waitForVisualPreviewReady(area, 80, 25_000);
    await expect(area).toContainText('1 / 3');

    // Switch across all 3 visual modes + onion-skin slider
    await area.getByRole('button', { name: /إبراز الفروقات/ }).click();
    await expect(area).toContainText('الفروقات البصرية مُبرَزة');
    await area.getByRole('button', { name: /منزلق الشفافية/ }).click();
    const onionSlider = area.locator('input[type="range"]').first();
    await expect(onionSlider).toBeVisible();
    await onionSlider.fill('75');
    await expect(area).toContainText('(75%)');
    await area.getByRole('button', { name: /جنباً إلى جنب/ }).click();

    // Paginate to Page 2 (blank in Doc B, missing in Doc A) -> must NOT show false green "متطابق 0%"
    const nextBtn = area.locator('button[aria-label="الصفحة التالية"]');
    await nextBtn.click();
    await expect(area).toContainText('2 / 3');
    const diffBadge = area.locator('[data-testid="pdf-compare-diff-badge"]');
    await expect(diffBadge).toContainText('صفحة إضافية في المستند B');
    await expect(diffBadge).not.toContainText('متطابق 0%');
    await expect(area).toContainText('(غير موجودة — 1 صفحة فقط)');

    // Paginate to Page 3 (content in Doc B, missing in Doc A)
    await nextBtn.click();
    await expect(area).toContainText('3 / 3');
    await expect(diffBadge).toContainText('صفحة إضافية في المستند B');

    // Upload two 0-text scanned/blank PDFs -> Text Diff tab displays empty-state message (BUG-B2)
    await fileInputs.nth(0).setInputFiles({
      name: 'blank-a.pdf',
      mimeType: 'application/pdf',
      buffer: blankA,
    });
    await fileInputs.nth(1).setInputFiles({
      name: 'blank-b.pdf',
      mimeType: 'application/pdf',
      buffer: blankB,
    });
    await area.getByRole('button', { name: /مقارنة النصوص/ }).click();
    await expect(area).toContainText('لم يتم العثور على نص رقمي للمقارنة', { timeout: 15_000 });
    await expect(area).not.toContainText('=1 متطابق');
  });

  test('T5-B7: pdf-nup odd page counts (5p mixed-rotation 0/90/180/270/0) in 2-up LTR Landscape (3 sheets) and 6-up RTL Portrait (1 sheet)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const mixed5p = await createRotatedMultiPagePdfBuffer([0, 90, 180, 270, 0], 'NUp Odd');
    const area = await gotoTool(page, 'pdf-nup');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'mixed-5p.pdf',
      mimeType: 'application/pdf',
      buffer: mixed5p,
    });

    const orientSelect = area.locator('select[title="اتجاه الورقة"]');
    const submitBtn = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /تجميع \d+ صفحات لكل ورقة/ })
      .first();

    // 1. 2-up, LTR (uncheck RTL), Landscape, no borders -> 3 sheets (width > height)
    await area.getByRole('button', { name: /^2 صفحات$/ }).click();
    await orientSelect.selectOption('landscape');
    await toggleToolCheckbox(area, /ترتيب عربي من اليمين إلى اليسار/, false);
    await toggleToolCheckbox(area, /رسم إطار خفيف/, false);
    await expect(submitBtn).toBeEnabled();

    const dl2up = await clickAndCaptureDownload(page, area, submitBtn);
    const buf2up = await readDownloadBuffer(dl2up);
    const doc2up = await PDFDocument.load(buf2up);
    expect(doc2up.getPageCount()).toBe(3);
    const size2up = doc2up.getPage(0).getSize();
    expect(size2up.width).toBeGreaterThan(size2up.height);

    // 2. 6-up, RTL, Portrait, with borders -> 1 sheet (height > width)
    await area.getByRole('button', { name: /^6 صفحات$/ }).click();
    await orientSelect.selectOption('portrait');
    await toggleToolCheckbox(area, /ترتيب عربي من اليمين إلى اليسار/, true);
    await toggleToolCheckbox(area, /رسم إطار خفيف/, true);

    const dl6up = await clickAndCaptureDownload(page, area, submitBtn);
    const buf6up = await readDownloadBuffer(dl6up);
    const doc6up = await PDFDocument.load(buf6up);
    expect(doc6up.getPageCount()).toBe(1);
    const size6up = doc6up.getPage(0).getSize();
    expect(size6up.height).toBeGreaterThan(size6up.width);
  });

  test('T5-B8: pdf-extract-images 0-image empty state -> same-session recovery with 2-page shared XObject + duplicate JPEG/PNG PDF (exact 2 deduplicated images + valid ZIP)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const textOnlyPdf = await createSyntheticPdfBuffer(1, 'Zero Embedded Images Here');
    const sharedImagesPdf = await createSharedXObjectImagesPdfBuffer();

    const area = await gotoTool(page, 'pdf-extract-images');

    // 1. 0-image PDF -> empty state
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'zero-images.pdf',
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
    await expect(area).toContainText('لم يتم العثور على صور مضمّنة', { timeout: 20_000 });

    // 2. Same-session recovery without page reload -> 5 draw calls across 2 pages deduplicate to EXACT 2 images
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'shared-xobjects.pdf',
      mimeType: 'application/pdf',
      buffer: sharedImagesPdf,
    });
    if ((await extractBtn.count()) > 0 && (await extractBtn.isVisible()) && (await extractBtn.isEnabled())) {
      await extractBtn.click();
    }

    const galleryImgs = area.locator('img[src^="blob:"], img[src^="data:image/"]');
    await expect
      .poll(async () => galleryImgs.count(), {
        timeout: 25_000,
        message: 'Expected exact 2 deduplicated extracted image previews',
      })
      .toBe(2);

    const zipBtn = area.getByRole('button', { name: /ZIP|تحميل الكل|حزمة/i }).first();
    await expect(zipBtn).toBeVisible();
    const [zipDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      zipBtn.click(),
    ]);
    const entries = parseZipEntries(await readDownloadBuffer(zipDl));
    const imageEntries = Array.from(entries.entries()).filter(
      ([name, data]) => !name.endsWith('/') && /\.(jpe?g|png)$/i.test(name) && data.length > 0
    );
    expect(imageEntries.length).toBe(2);
    for (const [name, data] of imageEntries) {
      expect(isValidImageMagic(data), `Invalid image magic for ${name}`).toBe(true);
    }
  });

  test('T5-B9: Enhanced pdf-split every-N boundaries (0, -2, 1, 4) + range edge cases (3-1, 99, overlapping 1-3, 2-4, Arabic en-dash ١–٣)', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const pdf4 = await createSyntheticPdfBuffer(4, 'T5-B9 Split Bounds');
    const area = await gotoTool(page, 'pdf-split');

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'four-pages-bounds.pdf',
      mimeType: 'application/pdf',
      buffer: pdf4,
    });

    const everyNTab = area
      .getByRole('button', { name: /كل\s*N|كل عدد|تقسيم كل|أجزاء|دفعات/i })
      .filter({ hasNotText: /كل\s*صفحة|كل\s*الصفحات/ })
      .first();
    const rangeTab = area.getByRole('button', { name: /نطاق|صفحات محددة/i }).first();
    const splitBtn = area
      .locator('button:not([data-pipeline-target]):not([role="tab"])')
      .filter({ hasText: /تقسيم كل \S+ صفحات \(|استخراج الصفحات المحددة/ })
      .last();

    // 1. every-N boundaries
    await everyNTab.click();
    const chunkInput = area.locator('input[type="number"]').first();

    await chunkInput.fill('0');
    await expect(area).toContainText('يرجى إدخال عدد صحيح أكبر من أو يساوي 1');
    await expect(splitBtn).toBeDisabled();

    await chunkInput.fill('-2');
    await expect(area).toContainText('يرجى إدخال عدد صحيح أكبر من أو يساوي 1');
    await expect(splitBtn).toBeDisabled();

    // N = 1 -> ZIP with 4 single-page PDFs [1, 1, 1, 1]
    await chunkInput.fill('1');
    await expect(splitBtn).toBeEnabled();
    const zip1 = await clickAndCaptureDownload(page, area, splitBtn, /ZIP|تحميل الكل/i, 25_000);
    const entries1 = Array.from(parseZipEntries(await readDownloadBuffer(zip1)).entries()).filter(
      ([n]) => n.toLowerCase().endsWith('.pdf')
    );
    expect(entries1.length).toBe(4);
    for (const [, data] of entries1) {
      expect((await inspectPdfBuffer(data)).pageCount).toBe(1);
    }

    // N = 4 (= pageCount) -> ZIP with 1 4-page PDF [4]
    await chunkInput.fill('4');
    await expect(splitBtn).toBeEnabled();
    const zip4 = await clickAndCaptureDownload(page, area, splitBtn, /ZIP|تحميل الكل/i, 25_000);
    const entries4 = Array.from(parseZipEntries(await readDownloadBuffer(zip4)).entries()).filter(
      ([n]) => n.toLowerCase().endsWith('.pdf')
    );
    expect(entries4.length).toBe(1);
    expect((await inspectPdfBuffer(entries4[0][1])).pageCount).toBe(4);

    // 2. Range edge cases
    await rangeTab.click();
    const rangeInput = area.locator('input[type="text"], input:not([type])').first();

    // Reversed range 3-1 -> disabled
    await rangeInput.fill('3-1');
    await expect(splitBtn).toBeDisabled();
    await expect(area).toContainText('لم يتم تحديد أي صفحة صالحة بعد');

    // Out of bounds 99 -> disabled
    await rangeInput.fill('99');
    await expect(splitBtn).toBeDisabled();

    // Overlapping ranges 1-3, 2-4 -> deduplicated 4-page PDF
    await rangeInput.fill('1-3, 2-4');
    await expect(splitBtn).toBeEnabled();
    const dlOverlap = await clickAndCaptureDownload(page, area, splitBtn);
    expect((await inspectPdfBuffer(await readDownloadBuffer(dlOverlap))).pageCount).toBe(4);

    // Arabic en-dash ١–٣ -> 3-page PDF (BUG-B3)
    await rangeInput.fill('١–٣');
    await expect(splitBtn).toBeEnabled();
    const dlEnDash = await clickAndCaptureDownload(page, area, splitBtn);
    expect((await inspectPdfBuffer(await readDownloadBuffer(dlEnDash))).pageCount).toBe(3);
  });

  test('T5-B10: /tools/pdf Studio Hub Arabic search normalization, combined group+search empty recovery & 375x812 mobile Light/Dark zero overflow', async ({
    page,
  }) => {
    const res = await page.goto('/tools/pdf', { waitUntil: 'networkidle' });
    expect(res?.status()).toBe(200);

    const hub = page.locator('[data-testid="pdf-studio-hub"]');
    await expect(hub).toBeVisible();
    const searchInput = hub.locator('[data-testid="pdf-studio-search"]');
    const toolCardLinks = () =>
      hub.locator('section a[href^="/tools/pdf-"], section a[href="/tools/img-to-pdf"], section a[href="/tools/md-html-to-pdf"]');

    const getVisibleToolHrefs = async (query: string): Promise<string[]> => {
      await searchInput.fill(query);
      return toolCardLinks().evaluateAll((els) =>
        Array.from(new Set(els.map((el) => el.getAttribute('href') ?? ''))).sort()
      );
    };

    // 1. Arabic search normalization equivalence
    const amanHamza = await getVisibleToolHrefs('أمان');
    const amanPlain = await getVisibleToolHrefs('امان');
    expect(amanHamza.length).toBeGreaterThan(0);
    expect(amanPlain).toEqual(amanHamza);

    const izalaHamza = await getVisibleToolHrefs('إزالة');
    const izalaPlain = await getVisibleToolHrefs('ازاله');
    expect(izalaHamza.length).toBeGreaterThan(0);
    expect(izalaPlain).toEqual(izalaHamza);

    const himayaTa = await getVisibleToolHrefs('حماية');
    const himayaHa = await getVisibleToolHrefs('حمايه');
    expect(himayaTa.length).toBeGreaterThan(0);
    expect(himayaHa).toEqual(himayaTa);

    const diacritizedSign = await getVisibleToolHrefs('تَوقِيع');
    expect(diacritizedSign).toContain('/tools/pdf-sign');

    const arabicIndic256 = await getVisibleToolHrefs('٢٥٦');
    expect(arabicIndic256).toContain('/tools/pdf-protect');

    await searchInput.fill('');

    // 2. Combined group tab + search empty recovery
    const securityTab = hub.locator('[data-studio-tab="security"]');
    await securityTab.click();
    await expect(securityTab).toHaveAttribute('aria-selected', 'true');
    const securityCards = await toolCardLinks().evaluateAll((els) =>
      Array.from(new Set(els.map((el) => el.getAttribute('href') ?? '')))
    );
    expect(securityCards.length).toBe(4);

    await searchInput.fill('ماركداون');
    await expect(hub).toContainText('لم يتم العثور على أداة PDF مطابقة');
    await hub.getByRole('button', { name: /عرض كل الأدوات \(25\)/ }).click();

    await expect(hub.locator('[data-studio-tab="all"]')).toHaveAttribute('aria-selected', 'true');
    const restoredCards = await toolCardLinks().evaluateAll((els) =>
      Array.from(new Set(els.map((el) => el.getAttribute('href') ?? '')))
    );
    expect(restoredCards.length).toBe(25);

    // 3. Mobile 375x812 zero horizontal overflow in Light & Dark themes with active filter + search
    await page.setViewportSize({ width: 375, height: 812 });
    await securityTab.click();
    await searchInput.fill('حماية');

    for (const mode of ['light', 'dark'] as const) {
      await page.evaluate((theme) => {
        document.documentElement.classList.toggle('dark', theme === 'dark');
        document.documentElement.style.colorScheme = theme;
      }, mode);
      const dims = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(
        dims.scrollWidth,
        `Mobile 375x812 horizontal overflow in ${mode} mode`
      ).toBeLessThanOrEqual(dims.clientWidth + 2);
    }
  });
});
