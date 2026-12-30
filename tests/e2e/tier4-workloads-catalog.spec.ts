import {
  test,
  expect,
  gotoTool,
  waitForToolReady,
  readOutputText,
  readWorkspaceTextAndInputs,
  extractZatcaBase64Tlv,
} from './helpers/test-base';
import {
  FIFTEEN_CATEGORY_REPRESENTATIVES,
  FORBIDDEN_PERSONAL_NAME_VARIANTS,
  LEGACY_DEPRECATED_DOMAIN,
  SURVIVING_SLUGS,
  createUnsignedJwt,
  decodeZatcaTlvSpec,
  normalizeDigits,
} from './helpers/fixtures';

test.describe('Tier 4 — Real-World User Workloads & Exhaustive 159-Tool Catalog Zero-Mock Sweep', () => {
  test('Workload 1 (Saudi Freelancer / SME): VAT 15% -> ZATCA TLV QR -> Arabic Invoice -> Tafqeet & Saudi IBAN', async ({
    page,
  }) => {
    // Step 1: Calculate 15% VAT on 2,000 SAR
    const vatArea = await gotoTool(page, 'vat-calc');
    const addBtn = vatArea.getByRole('button', { name: /إضافة/ }).first();
    if ((await addBtn.count()) > 0 && (await addBtn.isVisible())) await addBtn.click();
    await vatArea
      .getByLabel(/المبلغ|سعر الوحدة|السعر/)
      .or(vatArea.locator('input[type="number"]'))
      .first()
      .fill('2000');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await vatArea.innerText());
        return t.includes('300') && t.includes('2300');
      })
      .toBe(true);

    // Step 2: Generate ZATCA TLV QR for the 2,300 SAR invoice
    const zatcaArea = await gotoTool(page, 'saudi-zatca-qr');
    await zatcaArea.getByLabel(/اسم المنشأة|البائع/).first().fill('استوديو ريان الرقمي');
    await zatcaArea.getByLabel(/الرقم الضريبي/).first().fill('310122393500003');
    await zatcaArea.getByLabel(/إجمالي الفاتورة/).first().fill('2300.00');
    await zatcaArea.getByLabel(/مبلغ ضريبة|ضريبة القيمة المضافة/).first().fill('300.00');

    let b64 = '';
    await expect
      .poll(async () => {
        const candidate = await extractZatcaBase64Tlv(zatcaArea, 'استوديو ريان الرقمي');
        if (candidate) b64 = candidate;
        return Boolean(candidate);
      })
      .toBe(true);
    const tlv = decodeZatcaTlvSpec(b64);
    expect(tlv.get(1)?.value).toBe('استوديو ريان الرقمي');
    expect(Number.parseFloat(tlv.get(4)?.value ?? '0')).toBeCloseTo(2300, 2);
    expect(Number.parseFloat(tlv.get(5)?.value ?? '0')).toBeCloseTo(300, 2);

    // Step 3: Build Arabic Tax Invoice
    const invArea = await gotoTool(page, 'prod-inv');
    const seller = invArea.getByLabel(/اسم البائع|اسم المنشأة|المنشأة/).first();
    await expect(seller).toBeVisible();
    await seller.fill('استوديو ريان الرقمي');
    await expect(invArea).toContainText('استوديو ريان الرقمي');

    // Step 4: Tafqeet wording for 2300 SAR
    const tafArea = await gotoTool(page, 'saudi-tafqeet');
    await tafArea
      .locator('input[type="number"], input[type="text"], input:not([type])')
      .first()
      .fill('2300');
    const convBtn = tafArea.getByRole('button', { name: /تحويل|تفقيط/ }).first();
    if ((await convBtn.count()) > 0 && (await convBtn.isVisible())) await convBtn.click();
    await expect(tafArea).toContainText(/ألفان|ألفين/);
    await expect(tafArea).toContainText(/ثلاثمائة|ثلاثمئة/);

    // Step 5: Verify beneficiary Saudi IBAN
    const ibanArea = await gotoTool(page, 'prod-iban');
    await ibanArea
      .locator('input[type="text"], input:not([type])')
      .first()
      .fill('SA0380000000608010167519');
    await expect(ibanArea).toContainText(/صحيح|مطابق|سليم|✓/);
  });

  test('Workload 2 (Digital Marketer): Clean Arabic campaign copy -> Reading time -> UTM & WhatsApp wa.me -> Meta Card preview', async ({
    page,
  }) => {
    // Step 1: Clean Arabic campaign copy
    const cleanArea = await gotoTool(page, 'cleaner');
    await cleanArea
      .locator('textarea:not([readonly])')
      .first()
      .fill('أطلقنا   اليوم   بوابة   أدوات   Ri88   المجانية');
    const cleanBtn = cleanArea.getByRole('button', { name: /تنظيف/ }).first();
    if ((await cleanBtn.count()) > 0 && (await cleanBtn.isVisible())) await cleanBtn.click();
    await expect
      .poll(async () => readOutputText(cleanArea))
      .toContain('أطلقنا اليوم بوابة أدوات Ri88 المجانية');

    // Step 2: Estimate reading time (exact 12 words)
    const rtArea = await gotoTool(page, 'text-readtime');
    await rtArea
      .locator('textarea:not([readonly])')
      .first()
      .fill('أطلقنا اليوم بوابة أدوات Ri88 المجانية بالكامل للمستخدم العربي في السعودية والخليج');
    await expect
      .poll(async () => normalizeDigits(await rtArea.innerText()))
      .toMatch(/\b12\b/);

    // Step 3: Build UTM campaign link
    const utmArea = await gotoTool(page, 'utm');
    await utmArea
      .getByLabel(/رابط|URL/i)
      .or(utmArea.locator('div:has(> label:has-text("رابط")) input'))
      .or(utmArea.getByPlaceholder(/^https?:\/\//i))
      .first()
      .fill('https://www.ri88.org/tools');
    await utmArea
      .getByLabel(/المصدر|Source/i)
      .or(utmArea.locator('div:has(> label:has-text("المصدر")) input'))
      .or(utmArea.getByPlaceholder(/^(snapchat|twitter|google|source)$/i))
      .first()
      .fill('snapchat');
    await utmArea
      .getByLabel(/الوسيط|الوسيلة|Medium/i)
      .or(utmArea.locator('div:has(> label:has-text("الوسيط")) input'))
      .or(utmArea.getByPlaceholder(/^(paid_social|cpc|social|medium)$/i))
      .first()
      .fill('paid_social');
    await utmArea
      .getByLabel(/الحملة|Campaign/i)
      .or(utmArea.locator('div:has(> label:has-text("الحملة")) input'))
      .or(utmArea.getByPlaceholder(/^(launch(_202[67])?|campaign|sale)$/i))
      .first()
      .fill('riyadh_q4');
    const utmBtn = utmArea.getByRole('button', { name: /بناء|توليد/ }).first();
    if ((await utmBtn.count()) > 0 && (await utmBtn.isVisible())) await utmBtn.click();
    await expect
      .poll(async () => readOutputText(utmArea))
      .toContain('utm_campaign=riyadh_q4');

    // Step 4: Build Saudi WhatsApp link
    const waArea = await gotoTool(page, 'prod-wa-link');
    await waArea
      .locator('input[type="tel"], input[type="text"], input:not([type])')
      .first()
      .fill('0501112233');
    const waMsg = waArea.locator('textarea:not([readonly])').first();
    if ((await waMsg.count()) > 0 && (await waMsg.isVisible())) {
      await waMsg.fill('أرغب بالاستفسار عن العرض');
    }
    await expect(waArea).toContainText('966501112233');

    // Step 5: Preview Google/OG/X Meta tags (resilient to sibling label layout in M3)
    const metaArea = await gotoTool(page, 'dev-meta');
    const titleInput =
      (await metaArea.getByLabel(/عنوان/).count()) > 0
        ? metaArea.getByLabel(/عنوان/).first()
        : metaArea.locator('input:not([type]), input[type="text"]').first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill('بوابة أدوات Ri88 المجانية');

    const descInput =
      (await metaArea.getByLabel(/الوصف/).count()) > 0
        ? metaArea.getByLabel(/الوصف/).first()
        : metaArea.locator('textarea:not([readonly])').first();
    await expect(descInput).toBeVisible();
    await descInput.fill('أكثر من 130 أداة عربية مجانية تعمل محلياً');

    await expect
      .poll(async () => readOutputText(metaArea))
      .toContain('og:title');
  });

  test('Workload 3 (Developer Debugging): JSON Format -> CSV to JSON -> UTF-8 JWT -> Regex -> SHA-256 & Cron', async ({
    page,
  }) => {
    // 1. Format JSON
    const jsonArea = await gotoTool(page, 'dev-json');
    await jsonArea.locator('textarea:not([readonly])').first().fill('{"env":"local","ok":true}');
    await jsonArea.getByRole('button', { name: /تنسيق/ }).first().click();
    await expect
      .poll(async () => readOutputText(jsonArea))
      .toContain('"env": "local"');

    // 2. CSV -> JSON
    const csvArea = await gotoTool(page, 'dev-json-csv');
    await csvArea.locator('textarea:not([readonly])').first().fill('id,name\n1,ريان');
    const convBtn = csvArea.getByRole('button', { name: /تحويل/ }).first();
    if ((await convBtn.count()) > 0 && (await convBtn.isVisible())) await convBtn.click();
    await expect
      .poll(async () => readOutputText(csvArea))
      .toContain('ريان');

    // 3. UTF-8 JWT Decode
    const jwtArea = await gotoTool(page, 'dev-jwt');
    const jwt = createUnsignedJwt({ role: 'مهندس', exp: Math.floor(Date.now() / 1000) + 3600 });
    await jwtArea
      .locator('textarea:not([readonly]), input:not([type]):not([readonly]), input[type="text"]:not([readonly])')
      .first()
      .fill(jwt);
    const jwtBtn = jwtArea.getByRole('button', { name: /فك التشفير|فك|تحليل/ }).first();
    if ((await jwtBtn.count()) > 0 && (await jwtBtn.isVisible())) await jwtBtn.click();
    await expect(jwtArea).toContainText('مهندس');

    // 4. Regex Match
    const regexArea = await gotoTool(page, 'dev-regex');
    await regexArea.locator('input[type="text"], input:not([type])').first().fill('05\\d{8}');
    await regexArea.locator('textarea:not([readonly])').first().fill('الرقم 0559998887');
    await expect(regexArea).toContainText('0559998887');

    // 5. SHA-256 Hash
    const hashArea = await gotoTool(page, 'dev-hash');
    await hashArea.locator('textarea:not([readonly])').first().fill('hello');
    await expect(hashArea).toContainText(
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824'
    );

    // 6. Cron schedule (checks both text and controlled <input>.value)
    const cronArea = await gotoTool(page, 'dev-cron');
    const dailyBtn = cronArea.getByRole('button', { name: /يومياً/ }).first();
    await expect(dailyBtn).toBeVisible();
    await dailyBtn.click();
    await expect
      .poll(async () => readWorkspaceTextAndInputs(cronArea))
      .toMatch(/0\s+(0|12)\s+\*\s+\*\s+\*/);
  });

  test('Workload 4 (Mobile 390x844 Discovery Journey): Homepage Light/Dark -> /tools filter -> tool usage -> Ri88LiveHub -> Policy pages', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    // Homepage in Light and Dark with zero overflow & visible Ri88LiveHub
    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('section#platforms')).toBeVisible();
    const w1 = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      c: document.documentElement.clientWidth,
    }));
    expect(w1.s).toBeLessThanOrEqual(w1.c + 2);

    await page.getByRole('button', { name: /تبديل مظهر الموقع/ }).first().click();
    const w2 = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      c: document.documentElement.clientWidth,
    }));
    expect(w2.s).toBeLessThanOrEqual(w2.c + 2);

    // /tools directory filter & open VAT calculator
    await page.goto('/tools', { waitUntil: 'networkidle' });
    await page.getByRole('searchbox', { name: /ابحث في دليل الأدوات/ }).fill('ضريبة');
    await page.locator('a[href="/tools/vat-calc"]').first().click();
    await page.waitForURL('**/tools/vat-calc');
    const vatArea = await waitForToolReady(page);
    await vatArea
      .getByLabel(/المبلغ|سعر الوحدة|السعر/)
      .or(vatArea.locator('input[type="number"]'))
      .first()
      .fill('500');
    await expect
      .poll(async () => normalizeDigits(await vatArea.innerText()))
      .toContain('575');

    // Policy pages mobile readability & zero overflow
    for (const policyRoute of ['/about', '/privacy', '/terms']) {
      const res = await page.goto(policyRoute, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);
      const dims = await page.evaluate(() => ({
        s: document.documentElement.scrollWidth,
        c: document.documentElement.clientWidth,
      }));
      expect(dims.s, `Mobile overflow on ${policyRoute}`).toBeLessThanOrEqual(dims.c + 2);
    }
  });

  test('Workload 5 (Exhaustive 159-Tool Catalog Zero-Mock Sweep + 15-Category Live Browser Verification)', async ({
    page,
    request,
  }) => {
    test.setTimeout(150_000);

    // Part A: Verify all 159 surviving slugs are in /sitemap.xml and EVERY SINGLE ONE returns HTTP 200 with workspace + JSON-LD + SSR FAQs + zero fallback errors
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(SURVIVING_SLUGS.length).toBe(159);

    for (const slug of SURVIVING_SLUGS) {
      expect(
        sitemapXml,
        `Slug "${slug}" missing from /sitemap.xml`
      ).toContain(`https://www.ri88.org/tools/${slug}`);
    }

    // Batch concurrent SSR HTTP verification across all 159 tool routes (12 at a time)
    const batchSize = 12;
    for (let i = 0; i < SURVIVING_SLUGS.length; i += batchSize) {
      const batch = SURVIVING_SLUGS.slice(i, i + batchSize);
      await Promise.all(
        batch.map(async (slug) => {
          const res = await request.get(`/tools/${slug}`);
          expect(res.status(), `/tools/${slug} did not return HTTP 200`).toBe(200);
          const html = await res.text();
          expect(html, `/tools/${slug} missing workspace landmark`).toContain('مساحة عمل الأداة');
          expect(html, `/tools/${slug} missing SoftwareApplication JSON-LD`).toContain(
            'SoftwareApplication'
          );
          expect(html, `/tools/${slug} missing FAQPage JSON-LD`).toContain('FAQPage');
          expect(html, `/tools/${slug} missing SSR FAQ <details>`).toContain('<details');
          expect(html, `/tools/${slug} rendered fallback error text`).not.toContain(
            'الأداة المطلوبة غير متوفرة'
          );
          expect(html, `/tools/${slug} leaked deprecated domain`).not.toContain(
            LEGACY_DEPRECATED_DOMAIN
          );
          for (const forbidden of FORBIDDEN_PERSONAL_NAME_VARIANTS) {
            expect(html, `/tools/${slug} leaked forbidden personal name`).not.toContain(forbidden);
          }
        })
      );
    }

    // Part B: Browser-render 1 live tool from EVERY ONE of the 15 categories / 14 modules
    for (const sample of FIFTEEN_CATEGORY_REPRESENTATIVES) {
      const res = await page.goto(`/tools/${sample.slug}`, { waitUntil: 'networkidle' });
      expect(res?.status(), `Browser visit to /tools/${sample.slug} failed`).toBe(200);
      const area = await waitForToolReady(page);
      const box = await area.boundingBox();
      expect(box, `Empty workspace bounding box on /tools/${sample.slug}`).not.toBeNull();
      if (box) {
        expect(box.height).toBeGreaterThan(80);
      }
      await expect(area).not.toContainText('الأداة المطلوبة غير متوفرة');
    }
  });
});
