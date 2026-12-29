import {
  test,
  expect,
  gotoTool,
  assertQrVisualRendered,
  extractZatcaBase64Tlv,
} from './helpers/test-base';
import { decodeZatcaTlvSpec, normalizeDigits } from './helpers/fixtures';

test.describe('Tier 1 — Suite 1: Saudi & Business Flagship Tools', () => {
  test('saudi-zatca-qr generates spec-accurate UTF-8 Base64 TLV QR and verifies round-trip locally', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'saudi-zatca-qr');

    await area.getByLabel(/اسم المنشأة|البائع/).first().fill('مؤسسة ريان للتجارة');
    await area.getByLabel(/الرقم الضريبي/).first().fill('310122393500003');
    await area.getByLabel(/إجمالي الفاتورة/).first().fill('1150.00');
    await area.getByLabel(/مبلغ ضريبة|ضريبة القيمة المضافة/).first().fill('150.00');

    // Genuine local QR visual rendered (>= 80x80px, strictly excluding <Star>/Lucide icons)
    await assertQrVisualRendered(area, 80);

    // Extract Base64 TLV output (supports monospace div, code, pre, readonly inputs) and validate UTF-8 byte lengths
    let validBase64 = '';
    await expect
      .poll(
        async () => {
          const candidate = await extractZatcaBase64Tlv(area, 'مؤسسة ريان للتجارة');
          if (candidate) validBase64 = candidate;
          return Boolean(candidate);
        },
        { message: 'Expected valid ZATCA Phase 1 Base64 TLV for filled seller in workspace' }
      )
      .toBe(true);

    const tlv = decodeZatcaTlvSpec(validBase64);
    expect(tlv.get(1)?.value).toBe('مؤسسة ريان للتجارة');
    expect(tlv.get(1)?.byteLength).toBe(Buffer.byteLength('مؤسسة ريان للتجارة', 'utf8'));
    expect(tlv.get(2)?.value).toBe('310122393500003');
    expect(Number.parseFloat(tlv.get(4)?.value ?? '0')).toBeCloseTo(1150, 2);
    expect(Number.parseFloat(tlv.get(5)?.value ?? '0')).toBeCloseTo(150, 2);

    // Unconditional Verify/Decode tab round-trip check
    const verifyTab = area.getByRole('button', { name: /فحص|قراءة|تحقق/ }).first();
    await expect(verifyTab, 'Expected ZATCA Verify tab button').toBeVisible();
    await verifyTab.click();

    const decodeInput = area
      .locator(
        'textarea:not([readonly]), input:not([type]):not([readonly]), input[type="text"]:not([readonly])'
      )
      .first();
    await expect(decodeInput, 'Expected ZATCA Verify TLV input').toBeVisible();
    await decodeInput.fill(validBase64);

    const decodeBtn = area.getByRole('button', { name: /فك التشفير|فك الرمز|تحليل/ }).first();
    if ((await decodeBtn.count()) > 0 && (await decodeBtn.isVisible())) {
      await decodeBtn.click();
    }
    await expect(area).toContainText('مؤسسة ريان للتجارة');
    await expect(area).toContainText('310122393500003');
  });

  test('saudi-eos calculates Saudi Labor Law EOSB for Termination (Art. 84) and Resignation (Art. 85)', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'saudi-eos');

    // If Date Range mode is active, switch to manual duration mode
    const manualBtn = area
      .getByRole('button', { name: /مدة يدوية|المدة يدوياً|يدوياً|بالسنوات/ })
      .first();
    if ((await manualBtn.count()) > 0 && (await manualBtn.isVisible())) {
      await manualBtn.click();
    }

    await area.getByLabel(/الراتب|الأجر/).first().fill('10000');
    await area.getByLabel(/سنوات|السنوات/).first().fill('6');

    const labeledReason = area.getByLabel(/سبب/).first();
    const reasonSelect =
      (await labeledReason.count()) > 0 ? labeledReason : area.locator('select').first();
    if ((await reasonSelect.count()) > 0 && (await reasonSelect.isVisible())) {
      const options = await reasonSelect.locator('option').allTextContents();
      const termIdx = options.findIndex((o) => /إنهاء.*صاحب العمل|إنهاء|انتهاء|فصل/.test(o));
      if (termIdx >= 0) {
        await reasonSelect.selectOption({ index: termIdx });
      }
    }

    const calcBtn = area.getByRole('button', { name: /احسب/ }).first();
    if ((await calcBtn.count()) > 0 && (await calcBtn.isVisible())) {
      await calcBtn.click();
    }

    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .toContain('35000');
    expect(normalizeDigits(await area.innerText())).not.toContain('NaN');

    // Switch to Resignation (6 years -> 2/3 of 35,000 = 23,333.33)
    if ((await reasonSelect.count()) > 0 && (await reasonSelect.isVisible())) {
      const options = await reasonSelect.locator('option').allTextContents();
      const resignIdx = options.findIndex((o) => /استقالة/.test(o));
      if (resignIdx >= 0) {
        await reasonSelect.selectOption({ index: resignIdx });
      }
    } else {
      const resignBtn = area.getByRole('button', { name: /استقالة/ }).first();
      await expect(resignBtn, 'Expected resignation option button').toBeVisible();
      await resignBtn.click();
    }

    if ((await calcBtn.count()) > 0 && (await calcBtn.isVisible())) {
      await calcBtn.click();
    }

    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .toContain('23333');
    expect(normalizeDigits(await area.innerText())).not.toContain('NaN');
  });

  test('vat-calc computes Saudi 15% VAT in both Add and Extract modes', async ({ page }) => {
    const area = await gotoTool(page, 'vat-calc');

    const addBtn = area.getByRole('button', { name: /إضافة/ }).first();
    if ((await addBtn.count()) > 0 && (await addBtn.isVisible())) {
      await addBtn.click();
    }
    const addAmountInput = area
      .getByLabel(/المبلغ|سعر الوحدة|السعر/)
      .or(area.locator('input[type="number"]'))
      .first();
    await addAmountInput.fill('1000');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('150') && t.includes('1150');
      })
      .toBe(true);

    const extractBtn = area.getByRole('button', { name: /استخراج/ }).first();
    await expect(extractBtn).toBeVisible();
    await extractBtn.click();
    const extractAmountInput = area
      .getByLabel(/المبلغ|سعر الوحدة|السعر/)
      .or(area.locator('input[type="number"]'))
      .first();
    await extractAmountInput.fill('1150');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('1000') && t.includes('150');
      })
      .toBe(true);
  });

  test('zakat computes 2.5% wealth Zakat above Nisab and guards below Nisab', async ({ page }) => {
    const area = await gotoTool(page, 'zakat');

    const cashInput = area.getByLabel(/النقد|السيولة/).first();
    await expect(cashInput).toBeVisible();
    await cashInput.fill('100000');

    const debtsInput = area.getByLabel(/الديون/).first();
    if ((await debtsInput.count()) > 0 && (await debtsInput.isVisible())) {
      await debtsInput.fill('0');
    }

    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .toContain('2500');
    expect(normalizeDigits(await area.innerText())).not.toContain('NaN');

    await cashInput.fill('100');
    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .toMatch(/لم [يت]بلغ.*النصاب|لا تجب|لا زكاة|دون النصاب|\b0\.00\b/);
    const belowText = normalizeDigits(await area.innerText());
    // Ensure 2.5 SAR is NOT charged (negative lookahead avoids matching the "2.5%" rate label)
    expect(belowText).not.toMatch(/\b2\.50?(?!\d|\s*%)(?:\s*(?:ريال|ر\.س|SAR)|\s|$)/);
    expect(belowText).not.toContain('2500');
  });

  test('fin-gold-zakat applies 85g pure-gold Nisab threshold accurately', async ({ page }) => {
    const area = await gotoTool(page, 'fin-gold-zakat');

    const karat24Btn = area.getByRole('button', { name: /عيار\s*24/ }).first();
    if ((await karat24Btn.count()) > 0 && (await karat24Btn.isVisible())) {
      await karat24Btn.click();
    } else {
      const labeledKarat = area.getByLabel(/العيار/).first();
      const karatSelect =
        (await labeledKarat.count()) > 0 ? labeledKarat : area.locator('select').first();
      if ((await karatSelect.count()) > 0 && (await karatSelect.isVisible())) {
        const options = await karatSelect.locator('option').allTextContents();
        const idx24 = options.findIndex((o) => o.includes('24'));
        if (idx24 >= 0) {
          await karatSelect.selectOption({ index: idx24 });
        }
      }
    }

    const weightInput = area.getByLabel(/وزن|جرام/).first();
    const priceInput = area.getByLabel(/سعر\s*(?:ال)?جرام|السعر/).first();
    await expect(weightInput).toBeVisible();
    await expect(priceInput).toBeVisible();
    await weightInput.fill('100');
    await priceInput.fill('320');

    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .toMatch(/\b800(?:\.00)?\b|\b700(?:\.00)?\b/);
    expect(normalizeDigits(await area.innerText())).not.toContain('NaN');

    await weightInput.fill('50');
    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .toMatch(/لم [يت]بلغ.*النصاب|لا تجب|لا زكاة|دون النصاب|\b0\.00\b/);
    expect(normalizeDigits(await area.innerText())).not.toMatch(/\b400(?:\.00)?\b/);
  });

  test('hijri converts Gregorian <-> Umm al-Qura Hijri bidirectionally (2024-06-16 <-> 10 Dhu al-Hijjah 1445)', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'hijri');

    // 1. Gregorian -> Hijri
    const dateInput = area.locator('input[type="date"]').first();
    await expect(dateInput).toBeVisible();
    await dateInput.fill('2024-06-16');

    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('1445') && /ذو الحجة|الحجة/.test(t) && /\b10\b/.test(t);
      })
      .toBe(true);

    // 2. Bidirectional Hijri -> Gregorian round-trip (10 Dhu al-Hijjah 1445 -> 2024-06-16)
    const h2gBtn = area.getByRole('button', { name: /من هجري إلى ميلادي|هجري.*ميلادي/ }).first();
    await expect(h2gBtn, 'Expected Hijri -> Gregorian mode toggle button').toBeVisible();
    await h2gBtn.click();

    const hYearInput = area.getByLabel(/السنة الهجرية|السنة/).first();
    await expect(hYearInput).toBeVisible();
    await hYearInput.fill('1445');

    const labeledMonth = area.getByLabel(/الشهر الهجري|الشهر/).first();
    const monthSelect =
      (await labeledMonth.count()) > 0 ? labeledMonth : area.locator('select').nth(0);
    await expect(monthSelect).toBeVisible();
    await monthSelect.selectOption('12');

    const labeledDay = area.getByLabel(/اليوم/).first();
    const dayControl =
      (await labeledDay.count()) > 0 ? labeledDay : area.locator('select').nth(1);
    await expect(dayControl).toBeVisible();
    const dayTag = await dayControl.evaluate((el) => el.tagName.toLowerCase());
    if (dayTag === 'select') {
      await dayControl.selectOption('10');
    } else {
      await dayControl.fill('10');
    }

    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return (
          t.includes('2024-06-16') ||
          (t.includes('2024') && /يونيو/.test(t) && /\b16\b/.test(t))
        );
      })
      .toBe(true);
  });

  test('prod-inv builds Arabic Tax Invoice & Quotation with 15% VAT totals and local ZATCA QR', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'prod-inv');

    const sellerInput = area.getByLabel(/اسم البائع|اسم المنشأة|المنشأة/).first();
    await expect(sellerInput).toBeVisible();
    await sellerInput.fill('شركة الأفق الرقمي');

    const buyerInput = area.getByLabel(/اسم العميل|المشتري/).first();
    await expect(buyerInput).toBeVisible();
    await buyerInput.fill('مؤسسة النجاح');

    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('شركة الأفق الرقمي') && t.includes('مؤسسة النجاح');
      })
      .toBe(true);
    expect(normalizeDigits(await area.innerText())).not.toContain('NaN');

    // Genuine local ZATCA QR present in Tax Invoice mode (strictly excluding 16x16 <Star> icon)
    await assertQrVisualRendered(area, 72);

    // Unconditional toggle to Quotation mode
    const quoteBtn = area.getByRole('button', { name: /عرض سعر/ }).first();
    await expect(quoteBtn).toBeVisible();
    await quoteBtn.click();
    await expect(area).toContainText('عرض سعر');
  });

  test('saudi-tafqeet converts Arabic currency numbers accurately without placeholder text', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'saudi-tafqeet');

    const input = area
      .locator('input[type="number"], input[type="text"], input:not([type])')
      .first();
    await expect(input).toBeVisible();
    await input.fill('1250');

    const convertBtn = area.getByRole('button', { name: /تحويل|تفقيط/ }).first();
    if ((await convertBtn.count()) > 0 && (await convertBtn.isVisible())) {
      await convertBtn.click();
    }

    await expect
      .poll(async () => {
        const text = await area.innerText();
        return (
          /ألف/.test(text) &&
          /مئتان|مائتان/.test(text) &&
          /خمسون/.test(text) &&
          text.includes('ريال')
        );
      })
      .toBe(true);
    expect(await area.innerText()).not.toContain('راجع المكتبة الكاملة');
  });

  test('prod-iban validates Saudi IBAN via ISO 7064 Mod-97-10 and identifies SAMA bank code', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'prod-iban');

    const ibanInput = area.locator('input[type="text"], input:not([type])').first();
    await expect(ibanInput).toBeVisible();
    await ibanInput.fill('SA0380000000608010167519');

    await expect
      .poll(async () => {
        const text = await area.innerText();
        return /صحيح|مطابق|سليم|✓/.test(text) && text.includes('الراجحي') && text.includes('80');
      })
      .toBe(true);
  });
});
