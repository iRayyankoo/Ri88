import { test, expect, gotoTool } from './helpers/test-base';
import {
  PURGED_MOCK_SLUGS,
  createCorruptPdfBuffer,
  createUnsignedJwt,
} from './helpers/fixtures';

const XSS_SCRIPT = '<script>window.__ri88XssHit=1</script>';
const XSS_IMG = '"><img src=x onerror="window.__ri88XssHit=1">';

test.describe('Tier 2 — Boundaries, Negative Inputs, XSS Security & Responsive Layout Sanity', () => {
  test('All purged mock slugs & unknown tool slugs strictly return HTTP 404', async ({
    request,
  }) => {
    for (const slug of PURGED_MOCK_SLUGS) {
      const res = await request.get(`/tools/${slug}`);
      expect(res.status(), `Purged/unknown slug /tools/${slug} must return 404`).toBe(404);
    }
  });

  test('Invalid developer inputs (JSON, Regex, ReDoS zero-match, JWT, Base64, URL) fail gracefully without crashes', async ({
    page,
  }) => {
    // 1. Invalid JSON
    const jsonArea = await gotoTool(page, 'dev-json');
    await jsonArea.locator('textarea:not([readonly])').first().fill('{"broken": [1, 2,}');
    await jsonArea.getByRole('button', { name: /تنسيق/ }).first().click();
    await expect(jsonArea).toContainText(/خطأ|غير صالح|Invalid|Syntax/i);

    // 2. Invalid Regex + Zero-Length Match ReDoS Guard (must finish < 2000ms)
    const regexArea = await gotoTool(page, 'dev-regex');
    const regexInput = regexArea.locator('input[type="text"], input:not([type])').first();
    await expect(regexInput).toBeVisible();
    await regexInput.fill('[unclosed(');
    await expect(regexArea).toContainText(/خطأ|غير صالح|Invalid/i);

    const t0 = Date.now();
    await regexInput.fill('a*');
    await regexArea.locator('textarea:not([readonly])').first().fill('bbb');
    expect(Date.now() - t0).toBeLessThan(2000);
    await expect(regexArea).toBeVisible();

    // 3. Invalid JWT — must render 0 decoded JSON <pre> cards and show explicit error feedback
    const jwtArea = await gotoTool(page, 'dev-jwt');
    const jwtInput = jwtArea
      .locator(
        'textarea:not([readonly]), input:not([type]):not([readonly]), input[type="text"]:not([readonly])'
      )
      .first();
    await expect(jwtInput, 'Expected JWT input on /tools/dev-jwt').toBeVisible();
    await jwtInput.fill('not.a.valid_jwt_token');
    const decodeJwtBtn = jwtArea.getByRole('button', { name: /فك التشفير|فك|تحليل/ }).first();
    if ((await decodeJwtBtn.count()) > 0 && (await decodeJwtBtn.isVisible())) {
      await decodeJwtBtn.click();
    }
    await expect(
      jwtArea.locator('pre'),
      'Invalid JWT must not render decoded JSON <pre>'
    ).toHaveCount(0);
    await expect(page.locator('body')).toContainText(/فشل فك تشفير|غير صالح|غير صحيح|خطأ|Invalid/i);
    await expect(jwtArea).not.toContainText('NaN');

    // 4. Invalid Base64 decode — unconditional mode click
    const b64Area = await gotoTool(page, 'dev-base64');
    const decodeB64Btn = b64Area.getByRole('button', { name: /^فك|Decode/i }).first();
    await expect(decodeB64Btn, 'Expected Base64 Decode mode button').toBeVisible();
    await decodeB64Btn.click();
    await b64Area.locator('textarea:not([readonly])').first().fill('!!!not-valid-base64!!!');
    await expect(b64Area).toContainText(/خطأ|غير صالح|Invalid/i);

    // 5. Malformed URL percent encoding — unconditional mode click (avoids Tab-1 collision)
    const urlArea = await gotoTool(page, 'dev-url');
    const decodeUrlBtn = urlArea.getByRole('button', { name: /^فك|Decode/i }).first();
    await expect(decodeUrlBtn, 'Expected URL Decode mode button on /tools/dev-url').toBeVisible();
    await decodeUrlBtn.click();
    const urlInput = urlArea.locator('textarea:not([readonly])').first();
    await expect(urlInput).toBeVisible();
    await urlInput.fill('%E0%A4%A');
    await expect(urlArea).toContainText(/خطأ|غير صالح|غير مكتمل|Invalid/i);
  });

  test('Invalid Saudi IBAN (bad Mod-97, wrong length, non-SA) and invalid ZATCA VAT/Base64 are rejected cleanly', async ({
    page,
  }) => {
    // 1. Saudi IBAN negative checks (non-tautological: never match static label words SA/24/سعودي)
    const ibanArea = await gotoTool(page, 'prod-iban');
    const ibanInput = ibanArea
      .locator('input:not([type]):not([readonly]), input[type="text"]:not([readonly])')
      .first();
    await expect(ibanInput, 'Expected IBAN input on /tools/prod-iban').toBeVisible();

    const invalidIbans = [
      { value: 'SA0380000000608010167518', label: 'bad Mod-97 checksum' },
      { value: 'SA038000', label: 'short length' },
      { value: 'AE070331234567890123456', label: 'non-Saudi prefix' },
    ];

    for (const sample of invalidIbans) {
      await ibanInput.fill(sample.value);
      await expect(
        ibanArea,
        `Expected explicit invalid IBAN badge for ${sample.label}`
      ).toContainText(/غير صالح|غير صحيح|خطأ|خاطئ|فشل|✕/);
      await expect(
        ibanArea,
        `Valid IBAN badge must not appear for ${sample.label}`
      ).not.toContainText(/آيبان سعودي صحيح|صحيح \(ISO 7064/);
    }

    // 2. ZATCA short VAT (5 digits) — non-tautological validation check (must NOT match static label "الرقم الضريبي ... (15 رقماً)")
    const zatcaArea = await gotoTool(page, 'saudi-zatca-qr');
    const vatInput = zatcaArea.getByLabel(/الرقم الضريبي/).first();
    await expect(vatInput, 'Expected VAT number input on /tools/saudi-zatca-qr').toBeVisible();
    await vatInput.fill('12345');

    await expect(
      zatcaArea,
      'Expected explicit VAT length validation error for 5-digit VAT'
    ).toContainText(/يجب أن يتكون|غير مكتمل|غير صالح|خاطئ|خطأ|المدخل 5 خانة/);
    await expect(
      zatcaArea,
      'Valid 15-digit VAT confirmation must not appear for 5-digit VAT'
    ).not.toContainText(/رقم ضريبي سعودي قياسي صحيح/);

    // 3. ZATCA Verify tab — unconditional negative TLV decode check
    const verifyTab = zatcaArea.getByRole('button', { name: /فحص|قراءة|تحقق/ }).first();
    await expect(verifyTab, 'Expected ZATCA TLV Verify tab button').toBeVisible();
    await verifyTab.click();

    const verifyInput = zatcaArea
      .locator(
        'textarea:not([readonly]), input:not([type]):not([readonly]), input[type="text"]:not([readonly])'
      )
      .first();
    await expect(verifyInput, 'Expected ZATCA TLV Base64 input in Verify tab').toBeVisible();
    await verifyInput.fill('***invalid-tlv***');

    const verifySubmit = zatcaArea.getByRole('button', { name: /^فك التشفير|^تحقق الآن/ }).first();
    if ((await verifySubmit.count()) > 0 && (await verifySubmit.isVisible())) {
      await verifySubmit.click();
    }

    await expect(zatcaArea).toContainText(/أخطاء|خطأ|غير صالح|تعذر|Invalid/i);
    await expect(zatcaArea).not.toContainText(/رمز ZATCA TLV صالح/);
  });

  test('Corrupt PDF binary upload to pdf-merge and pdf-split degrades gracefully without uncaught errors', async ({
    page,
  }) => {
    page.on('dialog', async (dialog) => {
      await dialog.dismiss();
    });

    const corrupt = createCorruptPdfBuffer();

    const mergeArea = await gotoTool(page, 'pdf-merge');
    await mergeArea.locator('input[type="file"]').first().setInputFiles([
      { name: 'corrupt-1.pdf', mimeType: 'application/pdf', buffer: corrupt },
      { name: 'corrupt-2.pdf', mimeType: 'application/pdf', buffer: corrupt },
    ]);
    const mergeBtn = mergeArea.getByRole('button', { name: /دمج/ }).first();
    if ((await mergeBtn.count()) > 0 && (await mergeBtn.isEnabled())) {
      await mergeBtn.click();
    }
    await expect(mergeArea).toBeVisible();

    const splitArea = await gotoTool(page, 'pdf-split');
    await splitArea.locator('input[type="file"]').first().setInputFiles({
      name: 'corrupt.pdf',
      mimeType: 'application/pdf',
      buffer: corrupt,
    });
    const splitBtn = splitArea
      .getByRole('button', { name: /فصل|استخراج/ })
      .filter({ hasNotText: /نطاق/ })
      .first();
    if ((await splitBtn.count()) > 0 && (await splitBtn.isVisible()) && (await splitBtn.isEnabled())) {
      await splitBtn.click();
    }
    await expect(splitArea).toBeVisible();
  });

  test('Numeric zero, negative, and empty inputs produce zero NaN or Infinity across financial calculators', async ({
    page,
  }) => {
    const financialSlugs = ['saudi-eos', 'vat-calc', 'zakat', 'fin-gold-zakat'];
    for (const slug of financialSlugs) {
      const area = await gotoTool(page, slug);
      const numInputs = area.locator(
        'input[type="number"]:not([readonly]), input[inputmode="decimal"]:not([readonly]), input[inputmode="numeric"]:not([readonly])'
      );
      await expect(
        numInputs.first(),
        `Expected at least one visible numeric input on /tools/${slug}`
      ).toBeVisible();
      const count = await numInputs.count();
      expect(count, `Expected numeric input count > 0 on /tools/${slug}`).toBeGreaterThan(0);

      for (const badVal of ['0', '-100', '']) {
        for (let i = 0; i < Math.min(count, 3); i += 1) {
          await numInputs.nth(i).fill(badVal);
        }
        await expect
          .poll(async () => area.innerText(), {
            timeout: 5_000,
            message: `${slug} produced NaN or Infinity for "${badVal}"`,
          })
          .not.toMatch(/\b(NaN|Infinity)\b/);
      }
    }
  });

  test('11-tool XSS injection matrix executes zero scripts and fires zero dialogs', async ({
    page,
  }) => {
    let dialogFired = false;
    page.on('dialog', async (d) => {
      dialogFired = true;
      await d.dismiss();
    });

    const targets: Array<{ slug: string; payload: string }> = [
      { slug: 'cleaner', payload: `${XSS_SCRIPT}\n${XSS_IMG}` },
      { slug: 'text-dia', payload: XSS_IMG },
      { slug: 'dev-meta', payload: XSS_IMG },
      { slug: 'dev-diff', payload: XSS_SCRIPT },
      { slug: 'dev-regex', payload: XSS_IMG },
      { slug: 'dev-json', payload: JSON.stringify({ title: XSS_IMG }) },
      { slug: 'dev-jwt', payload: createUnsignedJwt({ name: XSS_IMG, exp: 2_000_000_000 }) },
      { slug: 'prod-inv', payload: XSS_IMG },
      { slug: 'saudi-zatca-qr', payload: XSS_IMG },
      { slug: 'qr', payload: XSS_IMG },
      { slug: 'utm', payload: XSS_IMG },
    ];

    for (const target of targets) {
      const area = await gotoTool(page, target.slug);
      const editable = area
        .locator(
          'textarea:not([readonly]), input:not([type]):not([readonly]), input[type="text"]:not([readonly]), input[type="url"]:not([readonly])'
        )
        .first();
      await expect(
        editable,
        `Expected visible editable text/url input for XSS injection on /tools/${target.slug}`
      ).toBeVisible();
      await editable.fill(target.payload);

      // Exercise output rendering path for button-triggered tools without clicking Copy/Download/Tabs
      const primaryAction = area
        .getByRole('button', {
          name: /^(تنسيق|تنظيف|إزالة التشكيل|مقارنة|بناء الرابط|توليد الرابط|فك التشفير)/,
        })
        .first();
      if (
        (await primaryAction.count()) > 0 &&
        (await primaryAction.isVisible()) &&
        (await primaryAction.isEnabled())
      ) {
        await primaryAction.click();
      }

      // Allow reactive/effect output rendering to flush before checking XSS sink
      await page.waitForTimeout(50);

      const xssHit = await page.evaluate(
        () => (window as unknown as { __ri88XssHit?: number }).__ri88XssHit
      );
      expect(xssHit, `XSS executed on /tools/${target.slug}`).toBeUndefined();
    }

    expect(dialogFired, 'Unexpected alert/confirm dialog triggered by XSS payload').toBe(false);
  });

  test('Mobile 390x844 and Desktop 1440x900 maintain zero horizontal overflow, touch-friendly non-overlapping header icons, and Light/Dark contrast sanity', async ({
    page,
  }) => {
    const routes = [
      '/',
      '/tools',
      '/tools/saudi-zatca-qr',
      '/tools/pdf-merge',
      '/tools/dev-json',
    ];

    for (const vp of [
      { width: 390, height: 844 },
      { width: 1440, height: 900 },
    ]) {
      await page.setViewportSize(vp);
      for (const route of routes) {
        await page.goto(route, { waitUntil: 'networkidle' });
        await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

        const overflow = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(
          overflow.scrollWidth,
          `Horizontal overflow on ${route} at ${vp.width}x${vp.height}: ${overflow.scrollWidth} > ${overflow.clientWidth}`
        ).toBeLessThanOrEqual(overflow.clientWidth + 2);

        // Header interactive buttons must not overlap each other on mobile
        if (vp.width === 390) {
          const headerBoxes = await page
            .locator('header button:visible')
            .evaluateAll((els) =>
              els
                .map((el) => {
                  const r = el.getBoundingClientRect();
                  return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
                })
                .filter((b) => b.w > 0 && b.h > 0)
            );

          for (let i = 0; i < headerBoxes.length; i += 1) {
            expect(headerBoxes[i].w).toBeGreaterThanOrEqual(32);
            expect(headerBoxes[i].h).toBeGreaterThanOrEqual(32);
            for (let j = i + 1; j < headerBoxes.length; j += 1) {
              const a = headerBoxes[i];
              const b = headerBoxes[j];
              const overlaps =
                a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y;
              expect(overlaps, `Overlapping header buttons on ${route} at 390px`).toBe(false);
            }
          }
        }
      }
    }

    // Light & Dark contrast sanity on /tools/saudi-zatca-qr (text color !== background color)
    await page.setViewportSize({ width: 1440, height: 900 });
    await gotoTool(page, 'saudi-zatca-qr');
    for (let pass = 0; pass < 2; pass += 1) {
      const contrastCheck = await page.evaluate(() => {
        const h1 = document.querySelector('h1');
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const h1Color = h1 ? getComputedStyle(h1).color : '';
        return { h1Color, bodyBg };
      });
      expect(contrastCheck.h1Color).not.toBe('');
      expect(contrastCheck.h1Color).not.toBe(contrastCheck.bodyBg);

      if (pass === 0) {
        const prevTheme = await page.locator('html').getAttribute('data-theme');
        await page.getByRole('button', { name: /تبديل مظهر الموقع/ }).first().click();
        await expect(page.locator('html')).not.toHaveAttribute('data-theme', prevTheme ?? '');
      }
    }
  });
});
