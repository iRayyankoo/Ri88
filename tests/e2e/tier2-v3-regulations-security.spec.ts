import type { Download, Locator, Page } from '@playwright/test';
import {
  test,
  expect,
  gotoTool,
  readDownloadBuffer,
  readOutputText,
  collectErrorFeedbackTexts,
  assertErrorFeedback,
} from './helpers/test-base';
import {
  createCorruptAudioBuffer,
  createSyntheticSvgWithXss,
  normalizeDigits,
  verifyPngBuffer,
} from './helpers/fixtures';

async function selectOptionOrButton(
  area: Locator,
  matcher: RegExp,
  description: string,
  opts: { exclude?: RegExp } = {}
): Promise<void> {
  // 1. Visible, enabled interactive buttons/tabs/radios
  let candidates = area
    .locator('button, [role="tab"], [role="radio"]')
    .filter({ hasText: matcher });
  if (opts.exclude) {
    candidates = candidates.filter({ hasNotText: opts.exclude });
  }
  const count = await candidates.count();
  for (let i = 0; i < count; i += 1) {
    const el = candidates.nth(i);
    if ((await el.isVisible()) && (await el.isEnabled())) {
      await el.click();
      return;
    }
  }

  // 2. Visible <select> options
  const selects = area.locator('select');
  const selectCount = await selects.count();
  for (let s = 0; s < selectCount; s += 1) {
    const sel = selects.nth(s);
    if (!(await sel.isVisible()) || !(await sel.isEnabled())) continue;
    const optionIndex = await sel.evaluate(
      (node, { patternSrc, excludeSrc }) => {
        const re = new RegExp(patternSrc, 'i');
        const ex = excludeSrc ? new RegExp(excludeSrc, 'i') : null;
        const selectEl = node as HTMLSelectElement;
        for (let idx = 0; idx < selectEl.options.length; idx += 1) {
          const opt = selectEl.options[idx];
          if (opt.disabled) continue;
          const matchesText = re.test(opt.text) || re.test(opt.value);
          if (!matchesText) continue;
          if (ex && (ex.test(opt.text) || ex.test(opt.value))) continue;
          return idx;
        }
        return -1;
      },
      { patternSrc: matcher.source, excludeSrc: opts.exclude?.source ?? null }
    );
    if (optionIndex >= 0) {
      await sel.selectOption({ index: optionIndex });
      return;
    }
  }

  // 3. ONLY visible <label> elements that actually control an enabled radio/checkbox <input>
  let labels = area.locator('label').filter({ hasText: matcher });
  if (opts.exclude) {
    labels = labels.filter({ hasNotText: opts.exclude });
  }
  const labelCount = await labels.count();
  for (let i = 0; i < labelCount; i += 1) {
    const lbl = labels.nth(i);
    if (!(await lbl.isVisible())) continue;
    const controlsToggle = await lbl.evaluate((node) => {
      if (!(node instanceof HTMLLabelElement)) return false;
      const ctrl = node.control;
      if (ctrl instanceof HTMLInputElement && (ctrl.type === 'radio' || ctrl.type === 'checkbox')) {
        return !ctrl.disabled;
      }
      const nested = node.querySelector('input[type="radio"], input[type="checkbox"]');
      return nested instanceof HTMLInputElement && !nested.disabled;
    });
    if (controlsToggle) {
      await lbl.click();
      return;
    }
  }

  throw new Error(`Could not locate interactive button/select option for: ${description}`);
}

async function triggerFormatDownload(
  page: Page,
  area: Locator,
  primaryDownloadRegex: RegExp,
  formatToggleRegex: RegExp,
  timeoutMs = 25_000
): Promise<Download> {
  const directBtn = area
    .locator('button:not([role="tab"]), a[download]')
    .filter({ hasText: primaryDownloadRegex })
    .filter({ hasNotText: /نسخ/ })
    .first();
  if ((await directBtn.count()) > 0 && (await directBtn.isVisible())) {
    await expect(directBtn).toBeEnabled();
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: timeoutMs }),
      directBtn.click(),
    ]);
    return dl;
  }

  const toggleBtn = area
    .locator('button, [role="tab"], [role="radio"]')
    .filter({ hasText: formatToggleRegex })
    .filter({ hasNotText: /نسخ/ })
    .first();
  if ((await toggleBtn.count()) > 0 && (await toggleBtn.isVisible())) {
    await toggleBtn.click();
  }

  const genericDlBtn = area
    .locator('button:not([role="tab"]), a[download]')
    .filter({ hasText: /(?:تحميل|تنزيل|تصدير|حفظ)/i })
    .filter({ hasNotText: /نسخ/ })
    .first();
  await expect(genericDlBtn).toBeVisible();
  await expect(genericDlBtn).toBeEnabled();
  const [dl] = await Promise.all([
    page.waitForEvent('download', { timeout: timeoutMs }),
    genericDlBtn.click(),
  ]);
  return dl;
}

async function fillLabeledNumber(
  area: Locator,
  labelRegex: RegExp,
  fallbackIndex: number,
  value: string
): Promise<void> {
  const labeled = area.getByLabel(labelRegex).first();
  if ((await labeled.count()) > 0 && (await labeled.isVisible())) {
    await labeled.fill(value);
    return;
  }
  const fallback = area.locator('input[type="number"]:not([readonly])').nth(fallbackIndex);
  await expect(fallback).toBeVisible();
  await fallback.fill(value);
}

async function setHeirControl(
  area: Locator,
  testIdKey: string,
  labelRegex: RegExp,
  targetCount: number
): Promise<void> {
  const explicit = area.locator(`[data-testid="heir-${testIdKey}"]`).first();
  if ((await explicit.count()) > 0 && (await explicit.isVisible())) {
    const tag = await explicit.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'input') {
      const type = (await explicit.getAttribute('type')) ?? '';
      if (type === 'checkbox') {
        const checked = await explicit.isChecked();
        if (checked !== (targetCount > 0)) await explicit.click();
        return;
      }
      await explicit.fill(String(targetCount));
      return;
    }
    if (tag === 'button') {
      const pressed = await explicit.getAttribute('aria-pressed');
      const isActive = pressed === 'true';
      if (isActive !== (targetCount > 0)) await explicit.click();
      return;
    }
  }

  const labeledInput = area.getByLabel(labelRegex).first();
  if ((await labeledInput.count()) > 0 && (await labeledInput.isVisible())) {
    const tag = await labeledInput.evaluate((el) => el.tagName.toLowerCase());
    if (tag === 'input') {
      const type = (await labeledInput.getAttribute('type')) ?? '';
      if (type === 'checkbox') {
        const checked = await labeledInput.isChecked();
        if (checked !== (targetCount > 0)) await labeledInput.click();
        return;
      }
      await labeledInput.fill(String(targetCount));
      return;
    }
    if (tag === 'select') {
      await labeledInput.selectOption(String(targetCount));
      return;
    }
  }

  // Locate tightest visible container/row with matching Arabic heir label and control
  const rowIndex = await area.evaluate(
    (root, patternSrc) => {
      const re = new RegExp(patternSrc, 'i');
      const nodes = Array.from(root.querySelectorAll('div, li, label, fieldset'));
      let bestIdx = -1;
      let bestLen = Infinity;
      for (let i = 0; i < nodes.length; i += 1) {
        const el = nodes[i];
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const text = (el.textContent ?? '').trim();
        if (!re.test(text) || text.length > 120) continue;
        const hasControl = el.querySelector('input, button, select, [role="switch"], [role="checkbox"]');
        if (!hasControl) continue;
        if (text.length < bestLen) {
          bestLen = text.length;
          bestIdx = i;
        }
      }
      return bestIdx;
    },
    labelRegex.source
  );

  expect(rowIndex, `Could not locate heir row matching ${labelRegex}`).toBeGreaterThanOrEqual(0);
  const row = area.locator('div, li, label, fieldset').nth(rowIndex);

  const checkbox = row.locator('input[type="checkbox"], [role="checkbox"], [role="switch"]').first();
  if ((await checkbox.count()) > 0 && (await checkbox.isVisible())) {
    const current = await checkbox.evaluate((el) => {
      if (el instanceof HTMLInputElement) return el.checked;
      return el.getAttribute('aria-checked') === 'true';
    });
    if (current !== (targetCount > 0)) {
      await checkbox.click();
    }
    return;
  }

  const numInput = row.locator('input[type="number"]').first();
  if ((await numInput.count()) > 0 && (await numInput.isVisible())) {
    await numInput.fill(String(targetCount));
    return;
  }

  // Toggle button for boolean heir (e.g., الزوج / الأم / الأب / الجد)
  const toggleBtn = row.locator('button[aria-pressed]').first();
  if ((await toggleBtn.count()) > 0 && (await toggleBtn.isVisible()) && targetCount <= 1) {
    const pressed = (await toggleBtn.getAttribute('aria-pressed')) === 'true';
    if (pressed !== (targetCount > 0)) await toggleBtn.click();
    return;
  }

  // Stepper buttons (+ / -)
  const plusBtn = row
    .locator('button')
    .filter({ hasText: /^\+$|زيادة|إضافة/ })
    .or(row.locator('button[aria-label*="زيادة"], button[aria-label*="إضافة"], button[aria-label*="+"]'))
    .first();
  const minusBtn = row
    .locator('button')
    .filter({ hasText: /^[-−]$|نقص|تقليل/ })
    .or(row.locator('button[aria-label*="نقص"], button[aria-label*="تقليل"], button[aria-label*="-"]'))
    .first();

  if ((await plusBtn.count()) > 0 && (await plusBtn.isVisible())) {
    const readCount = async (): Promise<number> => {
      const normalized = normalizeDigits(await row.innerText());
      const matches = normalized.match(/\b\d+\b/g);
      return matches && matches.length > 0 ? Number.parseInt(matches[matches.length - 1], 10) : 0;
    };
    let current = await readCount();
    let safety = 0;
    while (current < targetCount && safety < 15) {
      await plusBtn.click();
      current = await readCount();
      safety += 1;
    }
    while (current > targetCount && (await minusBtn.count()) > 0 && safety < 15) {
      await minusBtn.click();
      current = await readCount();
      safety += 1;
    }
    expect(current, `Failed to adjust stepper for ${testIdKey} to ${targetCount}`).toBe(targetCount);
    return;
  }

  throw new Error(`No supported control found inside heir row for ${testIdKey}`);
}

test.describe('Tier 2 — Saudi 2026–2027 Regulations, Fiqh Boundaries, XSS Sanitization & Negative Inputs', () => {
  test('net-salary: Legacy GOSI (9.75%) vs Progressive GOSI (2025–2028+) & 45,000 SAR wage cap', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'net-salary');
    await selectOptionOrButton(
      area,
      /(?:^|[^\u0621-\u064A])(?<!غير\s)سعودي/,
      'Saudi nationality',
      { exclude: /غير\s*سعودي|مقيم/ }
    );

    // Part A: Below cap (10,000 SAR basic, 0 housing, 0 other)
    await fillLabeledNumber(area, /الراتب الأساسي/, 0, '10000');
    await fillLabeledNumber(area, /بدل السكن/, 1, '0');
    await fillLabeledNumber(area, /بدلات أخرى/, 2, '0');

    // Legacy 9.75% -> 975 deduction, 9025 net
    await selectOptionOrButton(area, /القديم|9\.75/, 'Legacy GOSI 9.75%');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('9.75') && t.includes('975') && t.includes('9025');
      })
      .toBe(true);

    // Progressive GOSI (2025..2028+)
    await selectOptionOrButton(area, /الجديد|التصاعدي|بعد يوليو/, 'Progressive GOSI mode');

    const progressiveCases: Array<{
      year: RegExp;
      rate: string;
      deduction: string;
      net: string;
    }> = [
      { year: /2025/, rate: '10.25', deduction: '1025', net: '8975' },
      { year: /2026/, rate: '10.75', deduction: '1075', net: '8925' },
      { year: /2027/, rate: '11.25', deduction: '1125', net: '8875' },
      { year: /2028/, rate: '11.75', deduction: '1175', net: '8825' },
    ];

    for (const c of progressiveCases) {
      await selectOptionOrButton(area, c.year, `Progressive year ${c.year}`);
      await expect
        .poll(
          async () => {
            const t = normalizeDigits(await area.innerText());
            return t.includes(c.rate) && t.includes(c.deduction) && t.includes(c.net);
          },
          { message: `Expected GOSI ${c.rate}% -> deduction=${c.deduction}, net=${c.net}` }
        )
        .toBe(true);
    }

    // Part B: 45,000 SAR wage cap (50,000 SAR basic)
    await fillLabeledNumber(area, /الراتب الأساسي/, 0, '50000');
    await selectOptionOrButton(area, /2027/, 'Progressive year 2027');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return (
          t.includes('45000') &&
          t.includes('5062.5') &&
          t.includes('44937.5') &&
          /السقف|45000/.test(t)
        );
      })
      .toBe(true);
    const capped2027Text = normalizeDigits(await area.innerText());
    expect(capped2027Text).not.toContain('5625');
    expect(capped2027Text).not.toContain('NaN');

    // Switch back to Legacy 9.75% under 45,000 SAR cap -> 4387.5 deduction, 45612.5 net
    await selectOptionOrButton(area, /القديم|9\.75/, 'Legacy GOSI 9.75% capped');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('4387.5') && t.includes('45612.5');
      })
      .toBe(true);
    const cappedLegacyText = normalizeDigits(await area.innerText());
    expect(cappedLegacyText).not.toContain('4875');
    expect(cappedLegacyText).not.toContain('NaN');
  });

  test('saudi-eos: Art. 53 180-day probation (0 reward), Art. 75 notice (30/60 days) & dynamic date (no stale 2026-01-01)', async ({
    page,
    request,
  }) => {
    // SSR must not emit hardcoded stale 2026-01-01
    const ssrRes = await request.get('/tools/saudi-eos');
    expect(ssrRes.status()).toBe(200);
    const ssrHtml = await ssrRes.text();
    expect(ssrHtml).not.toContain('value="2026-01-01"');

    const area = await gotoTool(page, 'saudi-eos');
    const browserTodayIso = await page.evaluate(() => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    });

    const endDateInput = area
      .getByLabel(/تاريخ نهاية الخدمة/)
      .or(area.locator('input[type="date"]').nth(1))
      .first();
    await expect(endDateInput).toBeVisible();
    const endDateValue = await endDateInput.inputValue();
    expect(endDateValue).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(endDateValue).not.toBe('2026-01-01');
    const endYear = Number.parseInt(endDateValue.slice(0, 4), 10);
    expect(endDateValue === browserTodayIso || endYear >= 2027).toBe(true);

    // Switch to manual duration: 10,000 SAR, 0 years, 3 months, 0 days
    await selectOptionOrButton(area, /مدة يدوية|يدوياً/, 'Manual duration mode');
    await fillLabeledNumber(area, /الأجر الفعلي|الراتب/, 0, '10000');
    await fillLabeledNumber(area, /السنوات/, 1, '0');
    await fillLabeledNumber(area, /الأشهر/, 2, '3');
    await fillLabeledNumber(area, /الأيام/, 3, '0');

    // Art. 53 Probation -> 0 reward
    await selectOptionOrButton(area, /تجربة|المادة\s*53|art53_probation/i, 'Art. 53 probation');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return /\b0(?:\.00)?\b/.test(t) && /53|180|تجربة|لا يستحق/.test(t);
      })
      .toBe(true);
    const probationText = normalizeDigits(await area.innerText());
    expect(probationText).not.toContain('1250');

    // Employer termination at 3 months (<= 180 days) shows 180-day probation warning
    await selectOptionOrButton(
      area,
      /إنهاء.*صاحب العمل|المادة\s*84|art84_employer/i,
      'Art. 84 employer termination'
    );
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('180') && /تجربة|53/.test(t);
      })
      .toBe(true);

    // Art. 75 notice period guidance (30 / 60 days) at 5 years
    await fillLabeledNumber(area, /السنوات/, 1, '5');
    await fillLabeledNumber(area, /الأشهر/, 2, '0');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return /إشعار|مهلة|75/.test(t) && t.includes('30') && t.includes('60');
      })
      .toBe(true);
    expect(await area.innerText()).not.toContain('NaN');
  });

  test('saudi-vacation: Art. 151 12-week (84 days) maternity leave, annual leave & dynamic date (no stale 2026-06-01)', async ({
    page,
    request,
  }) => {
    const ssrRes = await request.get('/tools/saudi-vacation');
    expect(ssrRes.status()).toBe(200);
    const ssrHtml = await ssrRes.text();
    expect(ssrHtml).not.toContain('value="2026-06-01"');

    const area = await gotoTool(page, 'saudi-vacation');
    const browserTodayIso = await page.evaluate(() => {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    });

    const startDateInput = area.locator('input[type="date"]').first();
    await expect(startDateInput).toBeVisible();
    const startVal = await startDateInput.inputValue();
    expect(startVal).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(startVal).not.toBe('2026-06-01');
    const startYear = Number.parseInt(startVal.slice(0, 4), 10);
    expect(startVal === browserTodayIso || startYear >= 2027).toBe(true);

    // Select Art. 151 Maternity leave (12 weeks / 84 days)
    await selectOptionOrButton(area, /الوضع|الأمومة|151|maternity/i, 'Maternity leave Art. 151');
    await fillLabeledNumber(area, /الراتب الشهري|الراتب/, 0, '9000');

    const daysInput = area
      .getByLabel(/عدد أيام|أيام الإجازة/)
      .or(area.locator('input[type="number"]').nth(1))
      .first();
    if ((await daysInput.count()) > 0 && (await daysInput.isVisible())) {
      const currentDays = await daysInput.inputValue();
      if (currentDays !== '84') {
        // Confirm 84-day statutory entitlement is communicated before filling
        await expect
          .poll(async () => normalizeDigits(await area.innerText()))
          .toContain('84');
        await daysInput.fill('84');
      }
    }

    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return (
          t.includes('84') &&
          /12\s*أسبوع|أسابيع|151/.test(t) &&
          t.includes('25200') &&
          t.includes('300')
        );
      })
      .toBe(true);
    expect(await area.innerText()).not.toContain('NaN');

    // Switch back to Annual Leave (5+ years -> 30 days)
    await selectOptionOrButton(area, /سنوية|السنوية|109|annual/i, 'Annual leave');
    await selectOptionOrButton(area, /5 سنوات فأكثر|30 يوماً/, '5+ years service');
    await fillLabeledNumber(area, /الراتب الشهري|الراتب/, 0, '9000');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('9000') && t.includes('30');
      })
      .toBe(true);
  });

  test('saudi-inheritance: canonical Fiqh boundaries (Awl 6->7, Radd, Umariyyah, Hajb) & advisory disclaimer', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    const triggerCalcIfButtonExists = async (area: Locator): Promise<void> => {
      const calcBtn = area.getByRole('button', { name: /احسب|حساب|توزيع/ }).first();
      if ((await calcBtn.count()) > 0 && (await calcBtn.isVisible())) {
        await calcBtn.click();
      }
    };

    // Case 1: Awl (6 -> 7) — Deceased Female, Estate 168,000, Husband + 2 Full Sisters
    const area1 = await gotoTool(page, 'saudi-inheritance');
    await expect(area1).toContainText(/استرشادي|استرشادية|المحكمة|قضائ|شرعي|فتوى/);
    await selectOptionOrButton(area1, /أنثى|متوفاة|امرأة/, 'Deceased female');
    await fillLabeledNumber(area1, /التركة|المبلغ|قيمة/, 0, '168000');
    await setHeirControl(area1, 'husband', /(?:^|[^\u0621-\u064A])الزوج(?![\u0621-\u064A])/, 1);
    await setHeirControl(area1, 'fullSisters', /الأخوات الشقيقات|أخت شقيقة|شقيقات/, 2);
    await triggerCalcIfButtonExists(area1);

    await expect
      .poll(
        async () => {
          const t = normalizeDigits(await area1.innerText());
          return (
            /عول|العول/.test(t) &&
            t.includes('72000') &&
            (t.includes('96000') || t.includes('48000')) &&
            !t.includes('NaN')
          );
        },
        { message: 'Expected Awl (6->7): Husband 72,000 & 2 Full Sisters 96,000 (48,000 each)' }
      )
      .toBe(true);

    // Case 2: Radd — Deceased Male, Estate 168,000, Wife (1/8 = 21,000) + 1 Daughter (7/8 = 147,000)
    const area2 = await gotoTool(page, 'saudi-inheritance');
    await selectOptionOrButton(area2, /ذكر|متوفى|رجل/, 'Deceased male');
    await fillLabeledNumber(area2, /التركة|المبلغ|قيمة/, 0, '168000');
    await setHeirControl(area2, 'wives', /الزوجة|الزوجات/, 1);
    await setHeirControl(area2, 'daughters', /البنات|البنت|ابنة/, 1);
    await triggerCalcIfButtonExists(area2);

    await expect
      .poll(
        async () => {
          const t = normalizeDigits(await area2.innerText());
          return (
            /رد|الرد/.test(t) &&
            t.includes('21000') &&
            t.includes('147000') &&
            (t.includes('1/8') || t.includes('12.5')) &&
            (t.includes('7/8') || t.includes('87.5')) &&
            !t.includes('NaN')
          );
        },
        { message: 'Expected Radd: Wife 21,000 (1/8) & Daughter 147,000 (7/8)' }
      )
      .toBe(true);

    // Case 3: Al-Umariyyah 1 — Deceased Female, Estate 168,000, Husband (84,000) + Mother (28,000) + Father (56,000)
    const area3 = await gotoTool(page, 'saudi-inheritance');
    await selectOptionOrButton(area3, /أنثى|متوفاة|امرأة/, 'Deceased female (Umariyyah)');
    await fillLabeledNumber(area3, /التركة|المبلغ|قيمة/, 0, '168000');
    await setHeirControl(area3, 'husband', /(?:^|[^\u0621-\u064A])الزوج(?![\u0621-\u064A])/, 1);
    await setHeirControl(area3, 'mother', /(?:^|[^\u0621-\u064A])الأم(?![\u0621-\u064A])/, 1);
    await setHeirControl(area3, 'father', /(?:^|[^\u0621-\u064A])الأب(?![\u0621-\u064A])/, 1);
    await triggerCalcIfButtonExists(area3);

    await expect
      .poll(
        async () => {
          const t = normalizeDigits(await area3.innerText());
          return (
            t.includes('84000') &&
            t.includes('28000') &&
            t.includes('56000') &&
            /عمري|العمرية|العمريتان|ثلث الباقي/.test(t) &&
            !t.includes('NaN')
          );
        },
        { message: 'Expected Umariyyah: Husband 84,000, Mother 28,000, Father 56,000' }
      )
      .toBe(true);

    // Case 4: Hajb (Blocking) — Deceased Male, Estate 168,000, Father blocks Paternal Grandfather & Full Brother
    const area4 = await gotoTool(page, 'saudi-inheritance');
    await selectOptionOrButton(area4, /ذكر|متوفى|رجل/, 'Deceased male (Hajb)');
    await fillLabeledNumber(area4, /التركة|المبلغ|قيمة/, 0, '168000');
    await setHeirControl(area4, 'father', /(?:^|[^\u0621-\u064A])الأب(?![\u0621-\u064A])/, 1);
    await setHeirControl(area4, 'paternalGrandfather', /الجد|أب الأب/, 1);
    await setHeirControl(area4, 'fullBrothers', /الإخوة الأشقاء|أخ شقيق|أشقاء/, 1);
    await triggerCalcIfButtonExists(area4);

    await expect
      .poll(
        async () => {
          const t = normalizeDigits(await area4.innerText());
          return (
            /حجب|محجوب|يحجب/.test(t) &&
            t.includes('168000') &&
            /الأب/.test(t) &&
            /الجد|الأخ/.test(t) &&
            !t.includes('NaN')
          );
        },
        { message: 'Expected Hajb: Father takes 168,000 and blocks Grandfather & Full Brother' }
      )
      .toBe(true);
  });

  test('svg-optimizer: strict DOMPurify XSS sanitization, byte-size savings & verified SVG/PNG exports', async ({
    page,
  }) => {
    let dialogFired = false;
    page.on('dialog', async (d) => {
      dialogFired = true;
      await d.dismiss();
    });

    const area = await gotoTool(page, 'svg-optimizer');
    await page.evaluate(() => {
      const w = window as unknown as { __xssTriggered?: string };
      w.__xssTriggered = undefined;
    });

    const xssSvg = createSyntheticSvgWithXss();
    await area.locator('textarea:not([readonly])').first().fill(xssSvg);

    const optBtn = area.getByRole('button', { name: /ضغط|تحسين|تنظيف/ }).first();
    if ((await optBtn.count()) > 0 && (await optBtn.isVisible())) {
      await optBtn.click();
    }

    await page.waitForTimeout(300);

    const xssFlag = await page.evaluate(
      () => (window as unknown as { __xssTriggered?: string }).__xssTriggered
    );
    expect(xssFlag).toBeUndefined();
    expect(dialogFired).toBe(false);

    // Zero dangerous nodes inside workspace DOM
    await expect(area.locator('script')).toHaveCount(0);
    await expect(area.locator('[onload], [onerror], [onclick]')).toHaveCount(0);
    await expect(area.locator('foreignObject')).toHaveCount(0);
    await expect(
      area.locator('[href^="javascript:" i], [xlink\\:href^="javascript:" i]')
    ).toHaveCount(0);

    // Optimized output must strip XSS payloads, achieve real byte savings & preserve valid <svg> + <rect>
    const outputContainers = area.locator('textarea[readonly], pre, code');
    await expect
      .poll(async () => {
        const count = await outputContainers.count();
        if (count > 0) {
          const texts: string[] = [];
          for (let i = 0; i < count; i += 1) {
            const el = outputContainers.nth(i);
            const tag = await el.evaluate((n) => n.tagName.toLowerCase());
            texts.push(tag === 'textarea' ? await el.inputValue() : (await el.textContent()) ?? '');
          }
          return texts.join('\n');
        }
        return readOutputText(area);
      })
      .toContain('<svg');

    const sanitizedOutput = await outputContainers.evaluateAll((nodes) => {
      const candidates = nodes
        .filter(
          (n) => !(n.tagName.toLowerCase() === 'code' && n.parentElement?.tagName.toLowerCase() === 'pre')
        )
        .map((n) => (n instanceof HTMLTextAreaElement ? n.value : (n.textContent ?? '')).trim())
        .filter((txt) => txt.includes('<svg'));
      return candidates[0] ?? '';
    });
    expect(sanitizedOutput).toContain('<svg');
    expect(sanitizedOutput).toContain('<rect');
    expect(
      sanitizedOutput.length,
      `Expected svg-optimizer to shrink bloated input (${sanitizedOutput.length} vs ${xssSvg.length})`
    ).toBeLessThan(xssSvg.length);
    expect(sanitizedOutput.toLowerCase()).not.toContain('<script');
    expect(sanitizedOutput.toLowerCase()).not.toContain('onload=');
    expect(sanitizedOutput.toLowerCase()).not.toContain('onerror=');
    expect(sanitizedOutput.toLowerCase()).not.toContain('javascript:');

    // Export 1: Verified sanitized .svg download
    const svgDl = await triggerFormatDownload(
      page,
      area,
      /(?:تحميل|تنزيل|تصدير|حفظ).*(?:SVG|\.svg)/i,
      /^SVG$/i,
      25_000
    );
    const downloadedSvg = (await readDownloadBuffer(svgDl)).toString('utf8');
    expect(downloadedSvg).toContain('<svg');
    expect(downloadedSvg).toContain('<rect');
    expect(downloadedSvg.length).toBeLessThan(xssSvg.length);
    expect(downloadedSvg.toLowerCase()).not.toContain('<script');
    expect(downloadedSvg.toLowerCase()).not.toContain('onload=');
    expect(downloadedSvg.toLowerCase()).not.toContain('onerror=');
    expect(downloadedSvg.toLowerCase()).not.toContain('javascript:');

    // Export 2: Verified raster PNG download via verifyPngBuffer
    const pngDl = await triggerFormatDownload(
      page,
      area,
      /(?:تحميل|تنزيل|تصدير|حفظ).*(?:PNG|\.png)/i,
      /^PNG$/i,
      25_000
    );
    const pngMeta = verifyPngBuffer(await readDownloadBuffer(pngDl), { inspectPixels: true });
    expect(pngMeta.validSignature).toBe(true);
    expect(pngMeta.width).toBeGreaterThan(0);
    expect(pngMeta.height).toBeGreaterThan(0);
    expect(pngMeta.uniqueColorSamples).toBeGreaterThanOrEqual(2);
  });

  test('dev-mermaid: happy-path Arabic/English diagram render + SVG/PNG exports & strict XSS blocking', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    let dialogFired = false;
    page.on('dialog', async (d) => {
      dialogFired = true;
      await d.dismiss();
    });

    const area = await gotoTool(page, 'dev-mermaid');
    const editor = area.locator('textarea:not([readonly])').first();
    await expect(editor).toBeVisible();

    // Part A — Happy-Path: valid Arabic/English Mermaid flowchart renders genuine non-icon SVG with 0 error alerts
    const validDiagram = [
      'flowchart TD',
      '  Start["بداية المشروع"] --> Build["تطوير الأدوات"]',
      '  Build --> Launch["Launch 3.0"]',
    ].join('\n');
    await editor.fill(validDiagram);

    await expect
      .poll(
        async () =>
          area.evaluate((root) => {
            const svgs = Array.from(root.querySelectorAll('svg'));
            return svgs.some((svg) => {
              if (svg.closest('button') || svg.closest('a')) return false;
              if ((svg.getAttribute('class') ?? '').includes('lucide')) return false;
              const style = window.getComputedStyle(svg);
              if (style.display === 'none' || style.visibility === 'hidden') return false;
              const r = svg.getBoundingClientRect();
              if (r.width < 100 || r.height < 60) return false;
              return svg.querySelectorAll('g, path, rect, polygon').length >= 3;
            });
          }),
        { timeout: 20_000, message: 'Expected happy-path Mermaid flowchart <svg> (width>=100, height>=60)' }
      )
      .toBe(true);

    await expect(area.locator('[role="alert"]')).toHaveCount(0);

    // Happy-Path Export 1: .svg download
    const svgDl = await triggerFormatDownload(
      page,
      area,
      /(?:تحميل|تنزيل|تصدير|حفظ).*(?:SVG|\.svg)/i,
      /^SVG$/i,
      25_000
    );
    const svgText = (await readDownloadBuffer(svgDl)).toString('utf8');
    expect(svgText).toContain('<svg');
    expect(svgText).toContain('</svg>');
    expect(svgText.toLowerCase()).not.toContain('<script');

    // Happy-Path Export 2: HiDPI PNG download verified via verifyPngBuffer
    const pngDl = await triggerFormatDownload(
      page,
      area,
      /(?:تحميل|تنزيل|تصدير|حفظ).*(?:PNG|\.png)/i,
      /^PNG$/i,
      25_000
    );
    const pngMeta = verifyPngBuffer(await readDownloadBuffer(pngDl), { inspectPixels: true });
    expect(pngMeta.validSignature).toBe(true);
    expect(pngMeta.width).toBeGreaterThanOrEqual(100);
    expect(pngMeta.height).toBeGreaterThanOrEqual(60);
    expect(pngMeta.uniqueColorSamples).toBeGreaterThanOrEqual(2);

    // Part B — Strict XSS security check
    await page.evaluate(() => {
      const w = window as unknown as { __xssTriggered?: string };
      w.__xssTriggered = undefined;
    });

    const maliciousDiagram = [
      'flowchart TD',
      '  A["Safe Node<script>window.__xssTriggered=\'script\';alert(1)</script>"] --> B["<img src=x onerror=window.__xssTriggered=\'onerror\'>"]',
      '  click A "javascript:window.__xssTriggered=\'click\';alert(2)" "Blocked"',
    ].join('\n');

    await editor.fill(maliciousDiagram);

    // Wait for either rendered diagram SVG or explicit security/syntax error surface
    await expect
      .poll(
        async () =>
          area.evaluate((root) => {
            const hasLargeSvg = Array.from(root.querySelectorAll('svg')).some((svg) => {
              if (svg.closest('button') || svg.closest('a')) return false;
              if ((svg.getAttribute('class') ?? '').includes('lucide')) return false;
              const r = svg.getBoundingClientRect();
              return r.width >= 80 && r.height >= 40;
            });
            const hasAlert = root.querySelector('[role="alert"], .text-red-500, .text-rose-500') !== null;
            return hasLargeSvg || hasAlert;
          }),
        { timeout: 15_000 }
      )
      .toBe(true);

    await page.waitForTimeout(350);

    expect(
      await page.evaluate(() => (window as unknown as { __xssTriggered?: string }).__xssTriggered)
    ).toBeUndefined();
    expect(dialogFired).toBe(false);

    await expect(area.locator('script')).toHaveCount(0);
    await expect(area.locator('[onerror], [onload]')).toHaveCount(0);

    const hasJsHref = await area.evaluate((root) =>
      Array.from(root.querySelectorAll('a[href], a[xlink\\:href]')).some((a) => {
        const href = (a.getAttribute('href') ?? a.getAttribute('xlink:href') ?? '').trim().toLowerCase();
        return href.startsWith('javascript:');
      })
    );
    expect(hasJsHref).toBe(false);

    // Click node A inside rendered SVG if present and verify no script executes
    const nodeA = area.locator('svg g.node').first();
    if ((await nodeA.count()) > 0 && (await nodeA.isVisible())) {
      await nodeA.click({ force: true });
      await page.waitForTimeout(200);
      expect(
        await page.evaluate(() => (window as unknown as { __xssTriggered?: string }).__xssTriggered)
      ).toBeUndefined();
      expect(dialogFired).toBe(false);
    }
  });

  test('Invalid input rejection across saudi-car-lease, dev-yaml-ts, audio-trimmer & saudi-pdpl-policy (zero NaN, zero crash, zero console.error)', async ({
    page,
  }) => {
    test.setTimeout(90_000);

    // 1. saudi-car-lease: down + balloon >= car price, plus 0 / negative price
    const leaseArea = await gotoTool(page, 'saudi-car-lease');
    const beforeLeaseText = await leaseArea.innerText();
    await fillLabeledNumber(leaseArea, /سعر السيارة|سعر المركبة/, 0, '100000');
    const downInput = leaseArea
      .getByLabel(/الدفعة الأولى/)
      .or(leaseArea.locator('input[type="number"]').nth(1))
      .first();
    const balloonInput = leaseArea
      .getByLabel(/الدفعة الأخيرة|البالون/)
      .or(leaseArea.locator('input[type="number"]').nth(2))
      .first();
    const currentDownVal = Number.parseFloat((await downInput.inputValue()) || '0');
    if (currentDownVal <= 100) {
      await downInput.fill('60');
      await balloonInput.fill('50');
    } else {
      await downInput.fill('60000');
      await balloonInput.fill('50000');
    }
    await assertErrorFeedback(
      page,
      leaseArea,
      /تجاوز|أكبر|يساوي|100%|سعر السيارة|غير صالح|خطأ|أقل من|يجب/,
      { beforeAreaText: beforeLeaseText }
    );
    expect(await leaseArea.innerText()).not.toMatch(/\bNaN\b|\bInfinity\b/);

    await fillLabeledNumber(leaseArea, /سعر السيارة|سعر المركبة/, 0, '0');
    expect(await leaseArea.innerText()).not.toMatch(/\bNaN\b|\bInfinity\b/);
    await fillLabeledNumber(leaseArea, /سعر السيارة|سعر المركبة/, 0, '-5000');
    expect(await leaseArea.innerText()).not.toMatch(/\bNaN\b|\bInfinity\b/);

    // 2. dev-yaml-ts: malformed JSON & malformed YAML
    const yamlArea = await gotoTool(page, 'dev-yaml-ts');
    const beforeJsonErrors = await collectErrorFeedbackTexts(page, yamlArea);
    await yamlArea.locator('textarea:not([readonly])').first().fill('{"broken": [1, 2,}');
    await assertErrorFeedback(page, yamlArea, /خطأ|غير صالح|Syntax|صياغة|تعذّ?ر|JSON/i, {
      beforeErrorTexts: beforeJsonErrors,
    });
    expect(await yamlArea.innerText()).not.toContain('NaN');

    await selectOptionOrButton(yamlArea, /YAML.*JSON|YAML.*TypeScript|^YAML/i, 'YAML source mode');
    const beforeYamlErrors = await collectErrorFeedbackTexts(page, yamlArea);
    await yamlArea
      .locator('textarea:not([readonly])')
      .first()
      .fill('root:\n  - [unclosed: {bad\n\t: broken');
    await assertErrorFeedback(page, yamlArea, /خطأ|غير صالح|Syntax|صياغة|YAML|تعذّ?ر/i, {
      beforeErrorTexts: beforeYamlErrors,
    });

    // 3. audio-trimmer: corrupt non-audio file upload rejected gracefully
    const audioArea = await gotoTool(page, 'audio-trimmer');
    let unexpectedDownload = false;
    const dlHandler = (): void => {
      unexpectedDownload = true;
    };
    page.on('download', dlHandler);
    try {
      const beforeAudioErrors = await collectErrorFeedbackTexts(page, audioArea);
      await audioArea
        .locator('input[type="file"]')
        .first()
        .setInputFiles({
          name: 'corrupt.wav',
          mimeType: 'audio/wav',
          buffer: createCorruptAudioBuffer(),
        });
      await assertErrorFeedback(
        page,
        audioArea,
        /خطأ|غير صالح|تالف|تعذّ?ر|فشل|غير مدعوم|لا يمكن/i,
        { beforeErrorTexts: beforeAudioErrors }
      );
      expect(unexpectedDownload).toBe(false);
      await expect(audioArea).toBeVisible();
    } finally {
      page.off('download', dlHandler);
    }

    // 4. saudi-pdpl-policy: XSS payload in platform name safely escaped
    let pdplDialogFired = false;
    page.on('dialog', async (d) => {
      pdplDialogFired = true;
      await d.dismiss();
    });
    const pdplArea = await gotoTool(page, 'saudi-pdpl-policy');
    await page.evaluate(() => {
      const w = window as unknown as { __xssTriggered?: string };
      w.__xssTriggered = undefined;
    });
    const platformInput = pdplArea
      .getByLabel(/اسم المنصة|اسم الموقع|اسم الجهة|المنشأة|الشركة/)
      .or(pdplArea.locator('input[type="text"]:not([readonly]), input:not([type]):not([readonly])'))
      .first();
    await expect(platformInput).toBeVisible();
    await platformInput.fill(
      '<script>window.__xssTriggered="pdpl";alert(1)</script><img src=x onerror="window.__xssTriggered=\'pdpl-img\'">'
    );

    const htmlTab = pdplArea
      .getByRole('button', { name: /^HTML|كود HTML/i })
      .or(pdplArea.getByRole('tab', { name: /HTML/i }))
      .first();
    if ((await htmlTab.count()) > 0 && (await htmlTab.isVisible())) {
      await htmlTab.click();
    }
    await page.waitForTimeout(250);

    expect(
      await page.evaluate(() => (window as unknown as { __xssTriggered?: string }).__xssTriggered)
    ).toBeUndefined();
    expect(pdplDialogFired).toBe(false);
    await expect(pdplArea.locator('script')).toHaveCount(0);
    await expect(pdplArea.locator('img[onerror]')).toHaveCount(0);

    const codeNodes = pdplArea.locator('textarea[readonly], pre, code');
    let verifiedEscapedHtml = false;
    if ((await codeNodes.count()) > 0) {
      const rawCode = await codeNodes.evaluateAll((els) =>
        els.map((e) => (e instanceof HTMLTextAreaElement ? e.value : (e.textContent ?? ''))).join('\n')
      );
      expect(rawCode.length).toBeGreaterThan(20);
      expect(rawCode).not.toContain('<script>window.__xssTriggered');
      expect(rawCode.toLowerCase()).not.toContain('onerror="window.__xss');
      if (/&lt;script&gt;/i.test(rawCode)) {
        verifiedEscapedHtml = true;
      }
    }

    if (!verifiedEscapedHtml) {
      const htmlDl = await triggerFormatDownload(
        page,
        pdplArea,
        /(?:تحميل|تنزيل|تصدير|حفظ).*(?:HTML|\.html)/i,
        /^HTML$/i,
        25_000
      );
      const exportedHtml = (await readDownloadBuffer(htmlDl)).toString('utf8');
      expect(exportedHtml.toLowerCase()).toContain('<html');
      expect(exportedHtml).not.toContain('<script>window.__xssTriggered');
      expect(exportedHtml.toLowerCase()).not.toContain('onerror="window.__xss');
      expect(exportedHtml).toMatch(/&lt;script&gt;/i);
    }
  });
});
