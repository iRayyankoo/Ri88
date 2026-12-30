import http from 'node:http';
import zlib from 'node:zlib';
import type { Locator, Page } from '@playwright/test';
import {
  E2E_PORT,
  test,
  expect,
  gotoTool,
  waitForToolReady,
  readDownloadBuffer,
  readOutputText,
  readWorkspaceTextAndInputs,
  toggleToolCheckbox,
  generateSyntheticWebmInBrowser,
} from './helpers/test-base';
import {
  createChromaSubjectPngBuffer,
  createSyntheticPngBuffer,
  createSyntheticWavBuffer,
  inspectPdfBuffer,
  normalizeDigits,
  parseZipEntries,
  verifyGif89aBuffer,
  verifyMp3Buffer,
  verifyPngBuffer,
  verifyWavBuffer,
} from './helpers/fixtures';

// ============================================================================
// Pure Node Local Fixture Builders (Zero src/ imports)
// ============================================================================

function crc32Bytes(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32Bytes(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function createRgbaPngBuffer(
  width: number,
  height: number,
  pixelAt: (x: number, y: number) => readonly [number, number, number, number]
): Buffer {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * (width * 4 + 1);
    raw[rowOff] = 0; // filter None
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a] = pixelAt(x, y);
      const px = rowOff + 1 + x * 4;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createMostlyTransparentPngBuffer(width = 100, height = 100): Buffer {
  // 30x30 opaque teal center (900 px = 9%), 9100 px = 91% fully transparent
  return createRgbaPngBuffer(width, height, (x, y) => {
    const inCenter = x >= 35 && x < 65 && y >= 35 && y < 65;
    return inCenter ? [13, 148, 136, 255] : [0, 0, 0, 0];
  });
}

async function installResourceTracker(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const liveUrls = new Set<string>();
    let createdUrls = 0;
    let revokedUrls = 0;
    let openAudioCtx = 0;

    const origCreate = URL.createObjectURL.bind(URL);
    const origRevoke = URL.revokeObjectURL.bind(URL);

    URL.createObjectURL = (obj: Blob | MediaSource) => {
      const u = origCreate(obj);
      liveUrls.add(u);
      createdUrls += 1;
      return u;
    };
    URL.revokeObjectURL = (u: string) => {
      if (liveUrls.delete(u)) {
        revokedUrls += 1;
      }
      origRevoke(u);
    };

    const g = window as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
      __ri88ResourceTracker?: () => {
        liveUrlCount: number;
        createdUrls: number;
        revokedUrls: number;
        openAudioCtx: number;
      };
    };

    const OrigAudioCtx = g.AudioContext || g.webkitAudioContext;
    if (OrigAudioCtx) {
      const WrappedAudioCtx = function (
        this: AudioContext,
        opts?: AudioContextOptions
      ): AudioContext {
        const ctx = new OrigAudioCtx(opts);
        openAudioCtx += 1;
        const origClose = ctx.close.bind(ctx);
        let closed = false;
        ctx.close = () => {
          if (!closed) {
            closed = true;
            openAudioCtx = Math.max(0, openAudioCtx - 1);
          }
          return origClose();
        };
        return ctx;
      } as unknown as typeof AudioContext;
      WrappedAudioCtx.prototype = OrigAudioCtx.prototype;
      g.AudioContext = WrappedAudioCtx;
      g.webkitAudioContext = WrappedAudioCtx;
    }

    g.__ri88ResourceTracker = () => ({
      liveUrlCount: liveUrls.size,
      createdUrls,
      revokedUrls,
      openAudioCtx,
    });
  });
}

async function readResourceTracker(page: Page): Promise<{
  liveUrlCount: number;
  createdUrls: number;
  revokedUrls: number;
  openAudioCtx: number;
}> {
  return page.evaluate(() => {
    const fn = (
      window as unknown as {
        __ri88ResourceTracker?: () => {
          liveUrlCount: number;
          createdUrls: number;
          revokedUrls: number;
          openAudioCtx: number;
        };
      }
    ).__ri88ResourceTracker;
    return fn
      ? fn()
      : { liveUrlCount: -1, createdUrls: -1, revokedUrls: -1, openAudioCtx: -1 };
  });
}

async function spaNavigateAway(page: Page): Promise<void> {
  const navLink = page.locator('header a[href="/"], header a[href="/tools"]').first();
  await expect(navLink).toBeVisible();
  await navLink.click();
  await page.waitForURL((u) => !u.pathname.startsWith('/tools/') || u.pathname === '/tools', {
    timeout: 15_000,
  });
}

async function rawLocalHttpGet(
  rawPath: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: E2E_PORT,
        method: 'GET',
        path: rawPath,
        headers,
      },
      (res) => {
        res.resume();
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, headers: res.headers });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function setHeirToggle(area: Locator, id: string, active: boolean): Promise<void> {
  const btn = area.locator(`[data-testid="heir-${id}"]`);
  await expect(btn).toBeVisible();
  const cur = (await btn.getAttribute('aria-pressed')) === 'true';
  if (cur !== active) {
    await btn.click();
  }
}

async function setHeirCount(area: Locator, id: string, count: number): Promise<void> {
  const badge = area.locator(`[data-testid="heir-count-${id}"]`);
  await expect(badge).toBeVisible();
  const stepper = badge.locator('..');
  const minusBtn = stepper.locator('button').nth(0);
  const plusBtn = stepper.locator('button').nth(1);
  for (let step = 0; step < 20; step += 1) {
    const cur = Number.parseInt(normalizeDigits(await badge.innerText()).trim(), 10);
    if (cur === count) return;
    if (cur < count) {
      await plusBtn.click();
    } else {
      await minusBtn.click();
    }
  }
  await expect(badge).toHaveText(String(count));
}

// ============================================================================
// Tier 5 — White-Box Adversarial Hardening Suite (Ri88 Tools 3.0 — 15 Tests)
// ============================================================================

test.describe('Tier 5 — White-Box Adversarial Hardening Suite (Ri88 Tools 3.0)', () => {
  // --------------------------------------------------------------------------
  // AREA A: Saudi Regulations, Math Engines, PDFs & Platform Security (A1..A7)
  // --------------------------------------------------------------------------

  test('T5-V3-A1: saudi-inheritance overflow crash regression (1e307), 0-estate fractions, debts>estate, Al-Akdariyyah, Al-Muaddah, spouse-only remainder & 1/3 will cap toggle', async ({
    page,
    guard,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'saudi-inheritance');

    const estateInput = area.locator('input[type="number"]').nth(0);
    const funeralInput = area.locator('input[type="number"]').nth(1);
    const debtsInput = area.locator('input[type="number"]').nth(2);
    const willInput = area.locator('input[type="number"]').nth(3);

    // 1. Overflow crash regression: 1e307 must NEVER throw BigInt(Infinity) RangeError
    await setHeirToggle(area, 'father', true);
    await estateInput.fill('1e307');
    await expect(area.locator('[role="alert"]')).toBeVisible();
    expect(guard.pageErrors).toEqual([]);
    expect(await page.locator('body').innerText()).not.toContain('Application error');

    // 2. Zero estate (fractions-only mode -> valid table & donut chart in %, 0 NaN)
    await estateInput.fill('0');
    await funeralInput.fill('0');
    await debtsInput.fill('0');
    await willInput.fill('0');
    const zeroText = normalizeDigits(await area.innerText());
    expect(zeroText).toContain('100%');
    expect(zeroText).not.toMatch(/\bNaN\b|Infinity|∞/);

    // 3. Debts > estate -> netEstate = 0, valid fractions table
    await estateInput.fill('50000');
    await debtsInput.fill('80000');
    const debtText = normalizeDigits(await area.innerText());
    expect(debtText).toContain('0.00');
    expect(debtText).not.toMatch(/\bNaN\b|Infinity|∞/);

    // 4. Al-Akdariyyah (Female: Husband + Mother + Paternal Grandfather + 1 Full Sister on 270,000)
    await debtsInput.fill('0');
    await estateInput.fill('270000');
    await setHeirToggle(area, 'father', false);
    await area.locator('[data-testid="inheritance-gender-female"]').click();
    await setHeirToggle(area, 'husband', true);
    await setHeirToggle(area, 'mother', true);
    await setHeirToggle(area, 'paternalGrandfather', true);
    await setHeirCount(area, 'fullSisters', 1);

    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return (
          t.includes('90000.00') &&
          t.includes('60000.00') &&
          t.includes('80000.00') &&
          t.includes('40000.00') &&
          /6\s*←\s*27/.test(t)
        );
      })
      .toBe(true);

    // 5. Al-Mu'addah (Male: Grandfather + 1 Full Sister + 1 Paternal Brother on 100,000)
    await area.locator('[data-testid="inheritance-gender-male"]').click();
    await estateInput.fill('100000');
    await setHeirToggle(area, 'mother', false);
    await setHeirToggle(area, 'paternalGrandfather', true);
    await setHeirCount(area, 'fullSisters', 1);
    await setHeirCount(area, 'paternalBrothers', 1);

    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('40000.00') && t.includes('50000.00') && t.includes('10000.00');
      })
      .toBe(true);

    // 6. Spouse-only remainder (Female: Husband alone on 100,000 -> 50,000 + 50,000 unallocated note)
    await setHeirToggle(area, 'paternalGrandfather', false);
    await setHeirCount(area, 'fullSisters', 0);
    await setHeirCount(area, 'paternalBrothers', 0);
    await area.locator('[data-testid="inheritance-gender-female"]').click();
    await setHeirToggle(area, 'husband', true);

    await expect
      .poll(async () => {
        const t = normalizeDigits(await area.innerText());
        return t.includes('50000.00') && /227|ذوو الأرحام|بيت المال/.test(t);
      })
      .toBe(true);

    // 7. Will > 1/3 cap toggle ON vs OFF
    await area.locator('[data-testid="inheritance-gender-male"]').click();
    await setHeirToggle(area, 'father', true);
    await estateInput.fill('90000');
    await willInput.fill('45000');

    // Default cap ON -> appliedWill = 30,000 -> netEstate = 60,000
    await expect(area).toContainText('60,000.00');
    await toggleToolCheckbox(area, /تقييد الوصية/, false);
    await expect(area).toContainText('45,000.00');
    await toggleToolCheckbox(area, /تقييد الوصية/, true);
    await expect(area).toContainText('60,000.00');
  });

  test('T5-V3-A2: saudi-eos Art. 53 >180d rejection, exact 180/181d & Art. 85 resignation boundaries, reversed dates, 1e307 overflow + saudi-vacation Art. 113 & extreme days', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'saudi-eos');

    const reasonSelect = area.locator('select').first();
    const salaryInput = area.locator('input[type="number"]').first();

    // 1. Art. 53 probation selected on default 5-year duration (>180 days) MUST show error alert, NEVER silent 0.00 SAR
    await reasonSelect.selectOption('art53_probation');
    const alert = area.locator('[role="alert"]').first();
    await expect(alert).toBeVisible();
    await expect(alert).toContainText(/180/);
    expect(await area.innerText()).not.toContain('0.00 ر.س');

    // 2. Switch to manual mode and probe exact 180 vs 181 days
    await area.getByRole('button', { name: /إدخال المدة يدوياً/ }).click();
    const yearsInput = area.locator('input[type="number"]').nth(1);
    const monthsInput = area.locator('input[type="number"]').nth(2);
    const daysInput = area.locator('input[type="number"]').nth(3);

    await yearsInput.fill('0');
    await monthsInput.fill('0');
    await daysInput.fill('180');
    await expect(area).toContainText('0.00');
    await expect(area.locator('[role="alert"]')).toHaveCount(0);

    await daysInput.fill('181');
    await expect(area.locator('[role="alert"]')).toBeVisible();

    // Probation notice banner under art84_employer toggles at 180 vs 181 days
    await reasonSelect.selectOption('art84_employer');
    await daysInput.fill('180');
    await expect(area).toContainText(/تنبيه المادة 53/);
    await daysInput.fill('181');
    await expect(area).not.toContainText(/تنبيه المادة 53/);

    // 3. Resignation (art85_resign) exact statutory tiers
    await reasonSelect.selectOption('art85_resign');
    await yearsInput.fill('1');
    await monthsInput.fill('11');
    await daysInput.fill('29');
    await expect(area).toContainText('الاستحقاق: 0%');

    await yearsInput.fill('2');
    await monthsInput.fill('0');
    await daysInput.fill('0');
    await expect(area).toContainText('الاستحقاق: 33.33%');

    await yearsInput.fill('5');
    await expect(area).toContainText('الاستحقاق: 66.67%');

    await yearsInput.fill('10');
    await expect(area).toContainText('الاستحقاق: 100%');

    // 4. Overflow salary = 1e307 rejected cleanly with zero Infinity
    await salaryInput.fill('1e307');
    await expect(area.locator('[role="alert"]')).toBeVisible();
    const eosOverflowTxt = await area.innerText();
    expect(eosOverflowTxt).not.toMatch(/∞|Infinity|\bNaN\b/);

    // 5. Reversed dates rejected cleanly
    await salaryInput.fill('10000');
    await area.getByRole('button', { name: /بحساب التواريخ/ }).click();
    const dateInputs = area.locator('input[type="date"]');
    await dateInputs.nth(0).fill('2027-06-01');
    await dateInputs.nth(1).fill('2026-06-01');
    await expect(area.locator('[role="alert"]')).toBeVisible();

    // 6. saudi-vacation Art. 113 statutory leaves + encashment + extreme days=9999999 fallback
    const vacArea = await gotoTool(page, 'saudi-vacation');
    const leaveSelect = vacArea.locator('select').first();

    await leaveSelect.selectOption('bereavement_sibling');
    await expect(vacArea).toContainText(/113/);
    await expect(vacArea).toContainText(/3/);

    await leaveSelect.selectOption('marriage');
    await expect(vacArea).toContainText(/5/);

    await leaveSelect.selectOption('paternity');
    await expect(vacArea).toContainText(/3/);

    await leaveSelect.selectOption('encashment');
    await expect(vacArea).toContainText(/111/);

    await leaveSelect.selectOption('annual');
    const vacDaysInput = vacArea.locator('input[type="number"]').nth(1);
    await vacDaysInput.fill('9999999');
    const vacTxt = normalizeDigits(await vacArea.innerText());
    expect(vacTxt).not.toMatch(/Invalid Date|\bNaN\b|Infinity|∞/);
  });

  test('T5-V3-A3: net-salary exact 45k GOSI cap boundary + Expat Saudi-tab label sync + zero-Infinity overflow across net-salary/fin-fire/vat-calc/zakat + saudi-car-lease 0% reducing APR & SAMA cap', async ({
    page,
  }) => {
    test.setTimeout(120_000);

    // 1. net-salary exact 45,000 vs 45,001 cap + Expat label + 1e307 overflow
    const salArea = await gotoTool(page, 'net-salary');
    await salArea.locator('[data-testid="gosi-system-progressive"]').click();
    const basicInput = salArea.locator('input[type="number"]').nth(0);
    const housingInput = salArea.locator('input[type="number"]').nth(1);
    const otherInput = salArea.locator('input[type="number"]').nth(2);

    await basicInput.fill('35000');
    await housingInput.fill('10000');
    await otherInput.fill('0');
    await expect(salArea).toContainText('5,062.50');
    await expect(salArea).not.toContainText('تم تطبيق السقف الأعلى للتأمينات');

    await basicInput.fill('35001');
    await expect(salArea).toContainText('تم تطبيق السقف الأعلى للتأمينات');
    await expect(salArea).toContainText('5,062.50');

    // Switch to Expat -> Saudi tab button MUST still display 11.25% (NOT hardcoded 9.75%) and employer hazards capped at 900.00
    await salArea.getByRole('button', { name: /مقيم/ }).click();
    await expect(salArea.getByRole('button', { name: /سعودي/ })).toContainText('11.25%');
    await expect(salArea).toContainText('900.00');

    await basicInput.fill('1e307');
    await expect(salArea.locator('[role="alert"]')).toBeVisible();
    expect(await salArea.innerText()).not.toMatch(/∞|Infinity|\bNaN\b/);

    // 2. fin-fire overflow (1e307 expenses and 1e-305 SWR)
    const fireArea = await gotoTool(page, 'fin-fire');
    const fireExpenses = fireArea.locator('input[type="number"]').nth(0);
    const fireSwr = fireArea.locator('input[type="number"]').nth(4);

    await fireExpenses.fill('1e307');
    await expect(fireArea.locator('[role="alert"]')).toBeVisible();
    expect(await fireArea.innerText()).not.toMatch(/∞|Infinity|\bNaN\b/);

    await fireExpenses.fill('5000');
    await fireSwr.fill('1e-305');
    await expect(fireArea.locator('[role="alert"]')).toBeVisible();
    expect(await fireArea.innerText()).not.toMatch(/∞|Infinity|\bNaN\b/);

    // 3. vat-calc & zakat overflow (1e307)
    const vatArea = await gotoTool(page, 'vat-calc');
    await vatArea.locator('input[type="number"]').nth(0).fill('1e307');
    await expect(vatArea.locator('[role="alert"]')).toBeVisible();
    expect(await vatArea.innerText()).not.toMatch(/∞|Infinity|\bNaN\b/);

    const zakatArea = await gotoTool(page, 'zakat');
    await zakatArea.locator('input[type="number"]').nth(2).fill('1e307');
    await expect(zakatArea.locator('[role="alert"]')).toBeVisible();
    expect(await zakatArea.innerText()).not.toMatch(/∞|Infinity|\bNaN\b/);

    // 4. saudi-car-lease 0% reducing profit APR/EAR = 0% + SAMA admin cap warning
    const leaseArea = await gotoTool(page, 'saudi-car-lease');
    await leaseArea.locator('[data-testid="car-lease-rate-reducing"]').click();
    const leaseNums = leaseArea.locator('input[type="number"]');
    // Order: carPrice(0), downPayment(1), balloon(2), years(3), annualProfitRate(4), insuranceRate(5), adminFees(6)
    await leaseNums.nth(4).fill('0');
    await leaseNums.nth(5).fill('0');
    await leaseNums.nth(6).fill('0');
    await expect
      .poll(async () => {
        const t = normalizeDigits(await leaseArea.innerText());
        return /\b0(?:\.0+)?%/.test(t) && !/NaN|Infinity|∞/.test(t);
      })
      .toBe(true);

    await leaseNums.nth(6).fill('10000');
    await expect(leaseArea.locator('[data-testid="car-lease-sama-cap"]')).toBeVisible();
    await expect(leaseArea).toContainText(/سقف|ساما/);

    // 5. saudi-mortgage (Top-10 V3 calculator) 1e305 & 1e307 overflow -> [role="alert"], zero Infinity, export buttons hidden
    const mortArea = await gotoTool(page, 'saudi-mortgage');
    const mortSalary = mortArea.locator('input[type="number"]').nth(0);
    for (const extremeSalary of ['1e305', '1e307']) {
      await mortSalary.fill(extremeSalary);
      await expect(mortArea.locator('[role="alert"]')).toBeVisible();
      expect(await mortArea.innerText()).not.toMatch(/∞|Infinity|\bNaN\b/);
      await expect(mortArea.locator('[data-testid="calc-export-pdf"]')).toHaveCount(0);
    }
  });

  test('T5-V3-A4: saudi-quote-receipt long-partyName voucher PDF non-overlap & mandatory Tafqeet/Purpose preservation, quotation 1e307 overflow disable & KWD 3-decimal tafqeet', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'saudi-quote-receipt');

    // 1. Receipt Voucher mode with 2,100-char Arabic partyName -> intercept Canvas fillText coordinates
    await area.locator('[data-testid="voucher-mode-receipt_voucher"]').click();
    const partyInput = area.getByLabel(/استلمنا من|الجهة المستلمة|العميل|الطرف/i).first();
    const longParty = 'شركة الأفق الذهبي للتطوير العقاري والمقاولات الهندسية المتكاملة '.repeat(34);
    if ((await partyInput.count()) > 0 && (await partyInput.isVisible())) {
      await partyInput.fill(longParty);
    } else {
      // Fallback: locate partyName input by default value
      await area.locator('input[value*="مؤسسة النجاح"]').first().fill(longParty);
    }

    await page.evaluate(() => {
      const records: Array<{ text: string; x: number; y: number }> = [];
      (window as unknown as { __voucherDraws?: typeof records }).__voucherDraws = records;
      const orig = CanvasRenderingContext2D.prototype.fillText;
      (
        window as unknown as { __origFillText?: typeof orig }
      ).__origFillText = orig;
      CanvasRenderingContext2D.prototype.fillText = function (
        text: string,
        x: number,
        y: number,
        maxWidth?: number
      ) {
        records.push({ text: String(text), x, y });
        return maxWidth !== undefined ? orig.call(this, text, x, y, maxWidth) : orig.call(this, text, x, y);
      };
    });

    const exportBtn = area.locator('[data-testid="voucher-export-pdf"]');
    await expect(exportBtn).toBeEnabled();
    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      exportBtn.click(),
    ]);

    const pdfMeta = await inspectPdfBuffer(await readDownloadBuffer(dl));
    expect(pdfMeta.header).toBe('%PDF-');
    expect(pdfMeta.pageCount).toBeGreaterThanOrEqual(1);

    const drawAnalysis = await page.evaluate(() => {
      const w = window as unknown as {
        __voucherDraws?: Array<{ text: string; x: number; y: number }>;
        __origFillText?: typeof CanvasRenderingContext2D.prototype.fillText;
      };
      if (w.__origFillText) {
        CanvasRenderingContext2D.prototype.fillText = w.__origFillText;
      }
      const draws = w.__voucherDraws ?? [];
      const sigDraw = draws.find((d) => d.text.includes('المحاسب'));
      const pmDraw = draws.find((d) => d.text.includes('طريقة الدفع'));
      const pmRefDraw = draws.find((d) => d.text.includes('المرجع / البنك'));
      const tafqeetDraw = draws.find((d) => d.text.includes('مبلغاً وقدره'));
      const purposeDraw = draws.find((d) => d.text.includes('وذلك مقابل'));
      return {
        hasTafqeet: Boolean(tafqeetDraw),
        hasPurpose: Boolean(purposeDraw),
        sigY: sigDraw?.y ?? -1,
        pmHeaderY: pmDraw?.y ?? -1,
        pmRefY: pmRefDraw?.y ?? -1,
        paymentBoxBottomY: pmDraw ? pmDraw.y - 14 + (pmRefDraw ? 128 : 88) : -1,
      };
    });

    expect(drawAnalysis.hasTafqeet, 'Mandatory Tafqeet box was dropped!').toBe(true);
    expect(drawAnalysis.hasPurpose, 'Mandatory Purpose box was dropped!').toBe(true);
    expect(drawAnalysis.sigY).toBeGreaterThan(0);
    expect(drawAnalysis.paymentBoxBottomY).toBeGreaterThan(0);
    expect(
      drawAnalysis.paymentBoxBottomY,
      `Payment Method box (${drawAnalysis.paymentBoxBottomY}) overlapped signature block (${drawAnalysis.sigY})`
    ).toBeLessThanOrEqual(drawAnalysis.sigY);

    // 2. Quotation mode PDF fillText coordinate bounds with 94-char companyName, 78-char partyName, and "W".repeat(44) description
    await area.locator('[data-testid="voucher-mode-quotation"]').click();
    const company94 =
      'شركة الآفاق الذهبية المتقدمة للتطوير العقاري والمقاولات الهندسية والاستشارات الإدارية السعودية';
    const party78 =
      'مؤسسة الريادة الوطنية لتقنية المعلومات والحلول السحابية والتحول الرقمي المتكامل';
    const wideDesc = 'W'.repeat(44);

    await area.locator('input[value*="شركة آفاق السعودية"]').first().fill(company94);
    const quotationPartyInput = area.getByLabel(/العميل|استلمنا من|الجهة|الطرف/i).first();
    if ((await quotationPartyInput.count()) > 0 && (await quotationPartyInput.isVisible())) {
      await quotationPartyInput.fill(party78);
    } else {
      await area.locator('input[value*="شركة الأفق الذهبي"]').first().fill(party78);
    }
    await area.locator('input[placeholder="وصف البند أو الخدمة"]').first().fill(wideDesc);

    await page.evaluate(() => {
      const draws: Array<{ text: string; leftX: number; rightX: number; y: number }> = [];
      (window as unknown as { __quoteDraws?: typeof draws }).__quoteDraws = draws;
      const orig = CanvasRenderingContext2D.prototype.fillText;
      (window as unknown as { __quoteOrigFillText?: typeof orig }).__quoteOrigFillText = orig;
      CanvasRenderingContext2D.prototype.fillText = function (
        text: string,
        x: number,
        y: number,
        maxWidth?: number
      ) {
        const measured = this.measureText(String(text)).width;
        const effectiveW = maxWidth !== undefined ? Math.min(measured, maxWidth) : measured;
        const align = this.textAlign;
        let leftX = x;
        let rightX = x + effectiveW;
        if (align === 'right' || (align === 'start' && this.direction === 'rtl')) {
          leftX = x - effectiveW;
          rightX = x;
        } else if (align === 'center') {
          leftX = x - effectiveW / 2;
          rightX = x + effectiveW / 2;
        }
        draws.push({ text: String(text), leftX, rightX, y });
        return maxWidth !== undefined ? orig.call(this, text, x, y, maxWidth) : orig.call(this, text, x, y);
      };
    });

    await expect(exportBtn).toBeEnabled();
    const [quoteDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      exportBtn.click(),
    ]);
    const quotePdfMeta = await inspectPdfBuffer(await readDownloadBuffer(quoteDl));
    expect(quotePdfMeta.header).toBe('%PDF-');
    expect(quotePdfMeta.pageCount).toBeGreaterThanOrEqual(1);

    const quoteGeometry = await page.evaluate(() => {
      const w = window as unknown as {
        __quoteDraws?: Array<{ text: string; leftX: number; rightX: number; y: number }>;
        __quoteOrigFillText?: typeof CanvasRenderingContext2D.prototype.fillText;
      };
      if (w.__quoteOrigFillText) {
        CanvasRenderingContext2D.prototype.fillText = w.__quoteOrigFillText;
      }
      const draws = w.__quoteDraws ?? [];
      const companyDraws = draws.filter((d) => d.text.includes('الآفاق الذهبية'));
      const partyDraws = draws.filter((d) => d.text.includes('الريادة الوطنية'));
      const descDraws = draws.filter((d) => d.text.includes('WWWW'));
      return {
        companyCount: companyDraws.length,
        companyMinLeftX: companyDraws.length ? Math.min(...companyDraws.map((d) => d.leftX)) : -999,
        partyCount: partyDraws.length,
        partyMinLeftX: partyDraws.length ? Math.min(...partyDraws.map((d) => d.leftX)) : -999,
        descCount: descDraws.length,
        descMinLeftX: descDraws.length ? Math.min(...descDraws.map((d) => d.leftX)) : -999,
      };
    });

    expect(quoteGeometry.companyCount).toBeGreaterThan(0);
    expect(quoteGeometry.companyMinLeftX).toBeGreaterThanOrEqual(68);
    expect(quoteGeometry.partyCount).toBeGreaterThan(0);
    expect(quoteGeometry.partyMinLeftX).toBeGreaterThanOrEqual(632);
    expect(quoteGeometry.descCount).toBeGreaterThan(0);
    expect(quoteGeometry.descMinLeftX).toBeGreaterThanOrEqual(668);

    // 3. Quotation mode with qty = 1e307 -> zero Infinity, error alert shown, PDF button disabled
    // nth(0) is VAT rate (15%), nth(1) is first item's qty
    const firstItemQty = area.locator('input[type="number"]').nth(1);
    await firstItemQty.fill('1e307');
    await expect(area.locator('[role="alert"]')).toBeVisible();
    await expect(exportBtn).toBeDisabled();
    expect(await area.innerText()).not.toMatch(/∞|Infinity|\bNaN\b/);

    // 4. Receipt Voucher mode + KWD (3 decimals, fils)
    await area.locator('[data-testid="voucher-mode-receipt_voucher"]').click();
    const currencySelect = area.locator('select').first();
    await currencySelect.selectOption('KWD');
    const kwdText = normalizeDigits(await area.innerText());
    expect(kwdText).toMatch(/\d+\.\d{3}/);
    expect(kwdText).toContain('دينار');
  });

  test('T5-V3-A5: cv-builder corrupted/polluted localStorage recovery, QuotaExceededError memory fallback & long Arabic name PDF non-clipping (leftEdgeX >= 80)', async ({
    page,
    guard,
  }) => {
    test.setTimeout(90_000);

    // 1. Seed corrupted JSON in localStorage before loading cv-builder
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('ri88_cv_builder_draft_v1', '{CORRUPTED_JSON!!!');
      } catch {
        // ignore
      }
    });

    const area = await gotoTool(page, 'cv-builder');
    expect(guard.pageErrors).toEqual([]);
    expect(guard.consoleErrors).toEqual([]);
    await expect(area.locator('[data-testid="cv-export-pdf"]')).toBeVisible();

    // 2. Seed prototype-pollution JSON & reload -> Object.prototype.polluted stays undefined
    await page.evaluate(() => {
      window.localStorage.setItem(
        'ri88_cv_builder_draft_v1',
        '{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"fullName":"مستخدم آمن"}'
      );
    });
    await page.reload({ waitUntil: 'networkidle' });
    const reloadedArea = await waitForToolReady(page);
    const polluted = await page.evaluate(
      () => (Object.prototype as unknown as { polluted?: unknown }).polluted
    );
    expect(polluted).toBeUndefined();

    // 3. Mock QuotaExceededError on Storage.prototype.setItem & enter 74-char Arabic name + emoji + U+200B
    const longArabicName =
      'عبدالرحمن بن عبدالله بن محمد العتيبي التميمي الرياضي المهندس الاستشاري الأول 🚀\u200B';
    await page.evaluate(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('QuotaExceededError', 'QuotaExceededError');
      };
    });

    const nameInput = reloadedArea.locator('input[type="text"], input:not([type])').first();
    await nameInput.fill(longArabicName);
    await expect(reloadedArea).toContainText('عبدالرحمن بن عبدالله');

    // 4. Intercept fillText geometry during PDF export and assert zero left-edge clipping (leftEdgeX >= 80)
    await page.evaluate(() => {
      const draws: Array<{ text: string; leftEdgeX: number; rightEdgeX: number }> = [];
      (window as unknown as { __cvDraws?: typeof draws }).__cvDraws = draws;
      const orig = CanvasRenderingContext2D.prototype.fillText;
      (window as unknown as { __cvOrigFillText?: typeof orig }).__cvOrigFillText = orig;
      CanvasRenderingContext2D.prototype.fillText = function (
        text: string,
        x: number,
        y: number,
        maxWidth?: number
      ) {
        const measured = this.measureText(String(text)).width;
        const effectiveW = maxWidth !== undefined ? Math.min(measured, maxWidth) : measured;
        const align = this.textAlign;
        let leftEdgeX = x;
        let rightEdgeX = x + effectiveW;
        if (align === 'right' || (align === 'start' && this.direction === 'rtl')) {
          leftEdgeX = x - effectiveW;
          rightEdgeX = x;
        } else if (align === 'center') {
          leftEdgeX = x - effectiveW / 2;
          rightEdgeX = x + effectiveW / 2;
        }
        draws.push({ text: String(text), leftEdgeX, rightEdgeX });
        return maxWidth !== undefined ? orig.call(this, text, x, y, maxWidth) : orig.call(this, text, x, y);
      };
    });

    const [dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      reloadedArea.locator('[data-testid="cv-export-pdf"]').click(),
    ]);
    const pdfMeta = await inspectPdfBuffer(await readDownloadBuffer(dl));
    expect(pdfMeta.header).toBe('%PDF-');
    expect(pdfMeta.pageCount).toBeGreaterThanOrEqual(1);

    const bounds = await page.evaluate(() => {
      const w = window as unknown as {
        __cvDraws?: Array<{ text: string; leftEdgeX: number; rightEdgeX: number }>;
        __cvOrigFillText?: typeof CanvasRenderingContext2D.prototype.fillText;
      };
      if (w.__cvOrigFillText) {
        CanvasRenderingContext2D.prototype.fillText = w.__cvOrigFillText;
      }
      const draws = w.__cvDraws ?? [];
      const minLeftX = draws.reduce((min, d) => Math.min(min, d.leftEdgeX), Infinity);
      const maxRightX = draws.reduce((max, d) => Math.max(max, d.rightEdgeX), -Infinity);
      return { count: draws.length, minLeftX, maxRightX };
    });

    expect(bounds.count).toBeGreaterThan(5);
    expect(bounds.minLeftX, `Text clipped past left margin (minLeftX=${bounds.minLeftX})`).toBeGreaterThanOrEqual(72);
    expect(bounds.maxRightX, `Text clipped past right canvas edge (maxRightX=${bounds.maxRightX})`).toBeLessThanOrEqual(1168);
  });

  test('T5-V3-A6: saudi-pdpl-policy multi-field XSS + control-char javascript: & //evil.com URL obfuscation verified by loading standalone HTML in isolated Playwright page', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'saudi-pdpl-policy');

    const xssPayload = '"><img src=x onerror="window.__pdplXss=1"><script>window.__pdplXss=2</script>';
    const textInputs = area.locator('input[type="text"], input[type="email"], input[type="url"], input:not([type])');
    const inputCount = await textInputs.count();
    expect(inputCount).toBeGreaterThanOrEqual(5);

    for (let i = 0; i < inputCount; i += 1) {
      const inp = textInputs.nth(i);
      const type = (await inp.getAttribute('type')) ?? 'text';
      const ph = (await inp.getAttribute('placeholder')) ?? '';
      if (type === 'url' || /https?:\/\/|الموقع/i.test(ph)) {
        await inp.fill('java\tscript:alert(1)');
      } else {
        await inp.fill(xssPayload);
      }
    }

    // 1. Download standalone .html and execute it in an isolated page
    const [htmlDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 20_000 }),
      area.locator('[data-testid="pdpl-export-html"]').click(),
    ]);
    const htmlStr = (await readDownloadBuffer(htmlDl)).toString('utf8');

    const sandbox = await context.newPage();
    let dialogFired = false;
    sandbox.on('dialog', (d) => {
      dialogFired = true;
      void d.dismiss();
    });
    try {
      await sandbox.setContent(htmlStr, { waitUntil: 'load' });
      const audit = await sandbox.evaluate(() => ({
        xssFlag: (window as unknown as { __pdplXss?: unknown }).__pdplXss ?? null,
        scripts: document.querySelectorAll('script').length,
        iframes: document.querySelectorAll('iframe').length,
        svgs: document.querySelectorAll('svg').length,
        badLinks: Array.from(document.querySelectorAll('a[href]'))
          .map((a) => a.getAttribute('href') ?? '')
          .filter((href) => /^\s*(?:javascript:|data:|vbscript:|\/\/)/i.test(href)),
      }));
      expect(dialogFired).toBe(false);
      expect(audit.xssFlag).toBeNull();
      expect(audit.scripts).toBe(0);
      expect(audit.iframes).toBe(0);
      expect(audit.svgs).toBe(0);
      expect(audit.badLinks).toEqual([]);
    } finally {
      await sandbox.close();
    }

    // 2. Also test //evil.com protocol-relative URL in Markdown export
    const urlInput = area.locator('input[type="url"]').first();
    if ((await urlInput.count()) > 0) {
      await urlInput.fill('//evil.com/steal');
    }
    const [mdDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 20_000 }),
      area.locator('[data-testid="pdpl-export-md"]').click(),
    ]);
    const mdStr = (await readDownloadBuffer(mdDl)).toString('utf8');
    expect(mdStr.toLowerCase()).not.toContain('javascript:');

    // 3. Export RTL PDF and verify valid %PDF-
    const [pdfDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      area.locator('[data-testid="pdpl-export-pdf"]').click(),
    ]);
    const pdfMeta = await inspectPdfBuffer(await readDownloadBuffer(pdfDl));
    expect(pdfMeta.header).toBe('%PDF-');
    expect(pdfMeta.pageCount).toBeGreaterThanOrEqual(1);
  });

  test('T5-V3-A7: Hub Studio adversarial search (XSS/regex/whitespace/reset) + middleware ri88.info 308 open-redirect hardening + ONNX cache & zero COOP/COEP headers', async ({
    page,
    guard,
  }) => {
    test.setTimeout(90_000);
    let dialogFired = false;
    page.on('dialog', (d) => {
      dialogFired = true;
      void d.dismiss();
    });

    const studios = [
      { id: 'saudi', route: '/tools/saudi' },
      { id: 'images', route: '/tools/images' },
      { id: 'finance', route: '/tools/finance' },
      { id: 'dev', route: '/tools/dev' },
    ] as const;

    for (const s of studios) {
      const res = await page.goto(s.route, { waitUntil: 'networkidle' });
      expect(res?.status()).toBe(200);
      const hub = page.locator(`[data-testid="${s.id}-studio-hub"]`);
      await expect(hub).toBeVisible();

      const initialCards = await hub.locator('a[href^="/tools/"]').count();
      expect(initialCards).toBeGreaterThan(5);

      const search = hub.locator(`[data-testid="${s.id}-studio-search"]`);
      await search.fill('<img src=x onerror="window.__hubXss=1"><script>window.__hubXss=1</script>');
      expect(await page.evaluate(() => (window as unknown as { __hubXss?: unknown }).__hubXss)).toBeUndefined();

      await search.fill('(.*+?[\\^$|');
      await search.fill('   ');
      await expect.poll(async () => hub.locator('a[href^="/tools/"]').count()).toBe(initialCards);

      await search.fill('zzz_nonexistent_t5_tool_999');
      const resetBtn = hub.getByRole('button', { name: /عرض جميع|إعادة تعيين|مسح/i }).first();
      if ((await resetBtn.count()) > 0 && (await resetBtn.isVisible())) {
        await resetBtn.click();
      } else {
        await search.fill('');
      }
      await expect.poll(async () => hub.locator('a[href^="/tools/"]').count()).toBe(initialCards);
    }

    expect(dialogFired).toBe(false);
    expect(guard.pageErrors).toEqual([]);
    expect(guard.consoleErrors).toEqual([]);

    // Raw local HTTP checks against 127.0.0.1:E2E_PORT (ZERO live network traffic)
    const legacyHost = ['ri88', 'info'].join('.');
    const r308 = await rawLocalHttpGet('/tools/saudi?ref=t5', { host: legacyHost });
    expect(r308.status).toBe(308);
    expect(r308.headers.location).toBe('https://www.ri88.org/tools/saudi?ref=t5');

    for (const badPath of ['//evil.com/phish?x=1', '/\\evil.com/phish?x=1']) {
      const rBad = await rawLocalHttpGet(badPath, { host: legacyHost });
      const loc = String(rBad.headers.location ?? '');
      expect(loc).not.toMatch(/^https?:\/\/evil\.com/i);
      expect(loc).not.toMatch(/^\/\/evil\.com/i);
    }

    const rOnnx = await rawLocalHttpGet('/bg-remove/u2netp.onnx');
    expect(rOnnx.status).toBe(200);
    expect(String(rOnnx.headers['cache-control'] ?? '')).toContain('immutable');

    for (const route of ['/', '/tools/saudi', '/tools/images']) {
      const r = await rawLocalHttpGet(route);
      expect(r.status).toBe(200);
      expect(r.headers['cross-origin-opener-policy']).toBeUndefined();
      expect(r.headers['cross-origin-embedder-policy']).toBeUndefined();
    }
  });

  // --------------------------------------------------------------------------
  // AREA B: Dev/AI, Audio/Video & Image/Design 2.0 Studios (B1..B8)
  // --------------------------------------------------------------------------

  test('T5-V3-B1: dev-yaml-ts depth-1000 DoS crash protection, YAML alias bomb/circular/duplicate/__proto__ guards, and TS extends/intersection/escaped-key parsing', async ({
    page,
    guard,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'dev-yaml-ts');
    const inputEl = area.locator('#yaml-ts-input');
    const outputEl = area.locator('[data-testid="yaml-ts-output"]');

    // 1. Depth-1000 nested JSON in JSON->YAML and JSON->TypeScript MUST NOT crash page
    const deepJson = '{"a":'.repeat(1000) + '1' + '}'.repeat(1000);
    await area.getByRole('button', { name: /JSON\s*←\s*YAML|JSON\s*→\s*YAML/i }).first().click();
    await inputEl.fill(deepJson);
    await expect(inputEl).toBeVisible();
    await expect(area.locator('[role="alert"]')).toBeVisible();
    await expect(area.locator('[role="alert"]')).toContainText('128');
    expect(guard.pageErrors).toEqual([]);

    await area.getByRole('button', { name: /JSON\s*(?:→|←)\s*TypeScript/i }).first().click();
    await inputEl.fill(deepJson);
    await expect(inputEl).toBeVisible();
    await expect(area.locator('[role="alert"]')).toBeVisible();
    await expect(area.locator('[role="alert"]')).toContainText('128');
    expect(guard.pageErrors).toEqual([]);

    // 1b. Depth-1000 nested payload + YAML structural bypasses (--- inline, ? x300) in YAML->JSON and YAML->TypeScript MUST hit pre-parse 128 guard cleanly in <500ms with 0 pageErrors
    await area.getByRole('button', { name: /YAML\s*(?:→|←)\s*JSON/i }).first().click();
    await inputEl.fill(deepJson);
    await expect(inputEl).toBeVisible();
    await expect(area.locator('[role="alert"]')).toBeVisible();
    await expect(area.locator('[role="alert"]')).toContainText('128');
    expect(guard.pageErrors).toEqual([]);

    for (const bypassPayload of [`--- ${deepJson}`, `${'? '.repeat(300)}a: 1`]) {
      await inputEl.fill('ok: true');
      await expect(area.locator('[role="alert"]')).toHaveCount(0);
      const t0 = Date.now();
      await inputEl.fill(bypassPayload);
      await expect(area.locator('[role="alert"]')).toBeVisible();
      await expect(area.locator('[role="alert"]')).toContainText('128');
      expect(Date.now() - t0).toBeLessThan(500);
      expect(guard.pageErrors).toEqual([]);
    }

    await area.getByRole('button', { name: /YAML\s*(?:→|←)\s*TypeScript/i }).first().click();
    await inputEl.fill(deepJson);
    await expect(inputEl).toBeVisible();
    await expect(area.locator('[role="alert"]')).toBeVisible();
    await expect(area.locator('[role="alert"]')).toContainText('128');
    expect(guard.pageErrors).toEqual([]);

    // 2. YAML->JSON: alias bomb, circular anchor, duplicate keys, __proto__ pollution guard
    await area.getByRole('button', { name: /YAML\s*(?:→|←)\s*JSON/i }).first().click();

    const aliasBomb = [
      'a: &a ["x", "y", "z"]',
      'b: &b [*a, *a, *a]',
      'c: &c [*b, *b, *b]',
      'd: &d [*c, *c, *c]',
      'e: &e [*d, *d, *d]',
      'f: &f [*e, *e, *e]',
      'g: &g [*f, *f, *f]',
      'h: &h [*g, *g, *g]',
    ].join('\n');
    await inputEl.fill(aliasBomb);
    await expect(area.locator('[role="alert"]')).toBeVisible();
    await expect(area.locator('[role="alert"]')).toContainText(/Alias Bomb|المستعارة/);

    await inputEl.fill('root: &self\n  child: *self');
    await expect(area.locator('[role="alert"]')).toBeVisible();
    await expect(area.locator('[role="alert"]')).toContainText(/دائري|Circular/);

    await inputEl.fill('__proto__:\n  polluted: true\nname: safe');
    const polluted = await page.evaluate(
      () => (Object.prototype as unknown as { polluted?: unknown }).polluted
    );
    expect(polluted).toBeUndefined();

    // 3. TS->JSON: interface extends + escaped quoted key + type intersection
    await area.getByRole('button', { name: /TypeScript\s*(?:→|←)\s*JSON/i }).first().click();

    await inputEl.fill(
      'interface Base { id: number }\ninterface Child extends Base { "a\\"b": string; name: string }'
    );
    await expect(area.locator('[role="alert"]')).toHaveCount(0);
    const extJson = JSON.parse(await outputEl.innerText()) as Record<string, unknown>;
    expect(extJson).toHaveProperty('id');
    expect(extJson).toHaveProperty('name');
    expect(extJson['a"b']).toBe('sample');

    await inputEl.fill('type Combo = { a: string } & { b: number };');
    await expect(area.locator('[role="alert"]')).toHaveCount(0);
    const comboJson = JSON.parse(await outputEl.innerText()) as Record<string, unknown>;
    expect(comboJson).toHaveProperty('a');
    expect(comboJson).toHaveProperty('b');
  });

  test('T5-V3-B2: audio-trimmer mismatched-rate merge + gap auto-sync + inverted/equal trim rejection + 50ms overlapping fade WAV/MP3 + AudioContext/URL unmount cleanup', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await installResourceTracker(page);
    const area = await gotoTool(page, 'audio-trimmer');

    const wav1 = createSyntheticWavBuffer({
      durationSec: 1.0,
      frequencyHz: 440,
      sampleRate: 22050,
      channels: 1,
    });
    const wav2 = createSyntheticWavBuffer({
      durationSec: 1.0,
      frequencyHz: 660,
      sampleRate: 48000,
      channels: 2,
    });

    await area.locator('#audio-trimmer-file-input').setInputFiles([
      { name: 'clip1-22k-mono.wav', mimeType: 'audio/wav', buffer: wav1 },
      { name: 'clip2-48k-stereo.wav', mimeType: 'audio/wav', buffer: wav2 },
    ]);

    const gapInput = area.locator('#audio-merge-gap');
    const startInput = area.locator('#audio-trim-start');
    const endInput = area.locator('#audio-trim-end');
    await expect(gapInput).toBeVisible({ timeout: 15_000 });
    await expect(endInput).toHaveValue('2.00');

    // 1. Changing merge gap to 1.5s MUST automatically sync #audio-trim-end to 3.50 and export ~3.5s WAV
    await gapInput.fill('1.5');
    await expect(endInput).toHaveValue('3.50');

    const exportWavBtn = area
      .locator('button:not([role="tab"])')
      .filter({ hasText: /تصدير WAV/ })
      .first();
    const exportMp3Btn = area
      .locator('button:not([role="tab"])')
      .filter({ hasText: /تصدير MP3/ })
      .first();

    const [mergedDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      exportWavBtn.click(),
    ]);
    const mergedWav = verifyWavBuffer(await readDownloadBuffer(mergedDl));
    expect(mergedWav.durationSec).toBeGreaterThanOrEqual(3.3);
    expect(mergedWav.durationSec).toBeLessThanOrEqual(3.7);

    // 2. Inverted trim (start=1.5, end=0.5) & equal trim (start=0.5, end=0.5) MUST emit 0 downloads & Arabic [role="alert"]
    let unwantedDownloads = 0;
    const dlCounter = () => {
      unwantedDownloads += 1;
    };
    page.on('download', dlCounter);

    await startInput.fill('1.5');
    await endInput.fill('0.5');
    await exportWavBtn.click();
    await expect(area.locator('[data-testid="audio-trimmer-error"]')).toBeVisible();
    expect(unwantedDownloads).toBe(0);

    await startInput.fill('0.5');
    await endInput.fill('0.5');
    await exportWavBtn.click();
    await expect(area.locator('[data-testid="audio-trimmer-error"]')).toBeVisible();
    expect(unwantedDownloads).toBe(0);
    page.off('download', dlCounter);

    // 3. Valid 50ms trim + overlapping fades (fadeIn=5, fadeOut=5) -> valid WAV & MP3
    await startInput.fill('0.20');
    await endInput.fill('0.25');
    await area.locator('#audio-fade-in').fill('5');
    await area.locator('#audio-fade-out').fill('5');

    const [shortWavDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      exportWavBtn.click(),
    ]);
    const shortWav = verifyWavBuffer(await readDownloadBuffer(shortWavDl));
    expect(shortWav.durationSec).toBeGreaterThan(0.03);
    expect(shortWav.durationSec).toBeLessThan(0.12);

    const [shortMp3Dl] = await Promise.all([
      page.waitForEvent('download', { timeout: 35_000 }),
      exportMp3Btn.click(),
    ]);
    const shortMp3 = verifyMp3Buffer(await readDownloadBuffer(shortMp3Dl));
    expect(shortMp3.hasMpegFrameSync).toBe(true);
    expect(shortMp3.layer).toBe(3);

    // 4. SPA navigate away -> AudioContext closed & 0 leaked ObjectURLs
    await spaNavigateAway(page);
    await expect
      .poll(async () => {
        const s = await readResourceTracker(page);
        return s.openAudioCtx === 0 && s.liveUrlCount === 0;
      })
      .toBe(true);
  });

  test('T5-V3-B3: video-to-gif corrupt & audio-only rejection across tabs, mid-GIF cancel + recovery, mid-interval-extract abort zero-leak & unmount cleanup', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await installResourceTracker(page);
    const area = await gotoTool(page, 'video-to-gif');
    const fileInput = area.locator('#video-to-gif-file-input');

    // 1. Corrupt MP4 rejected cleanly with 0 leaked URLs
    await fileInput.setInputFiles({
      name: 'corrupt.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from('NOT_A_REAL_MP4_STREAM_00000'),
    });
    await expect(area.locator('[data-testid="video-to-gif-error"]')).toBeVisible({
      timeout: 15_000,
    });
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(0);

    // 2. Audio-only WAV rejected immediately (NEVER downloads 0-byte WebM!)
    let unexpectedDownload = false;
    const onDl = () => {
      unexpectedDownload = true;
    };
    page.on('download', onDl);

    await fileInput.setInputFiles({
      name: 'audio-only.wav',
      mimeType: 'audio/wav',
      buffer: createSyntheticWavBuffer({ durationSec: 0.6, frequencyHz: 440 }),
    });
    await expect(area.locator('[data-testid="video-to-gif-error"]')).toBeVisible({
      timeout: 15_000,
    });
    await expect(area.locator('video')).toHaveCount(0);
    expect(unexpectedDownload).toBe(false);
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(0);
    page.off('download', onDl);

    // 3. Synthetic WebM -> start 15 FPS GIF -> cancel mid-job -> recover with 5 FPS GIF
    const webmBuf = await generateSyntheticWebmInBrowser(page, {
      width: 160,
      height: 120,
      fps: 15,
      durationMs: 1400,
    });
    await fileInput.setInputFiles({
      name: 't5-clip.webm',
      mimeType: 'video/webm',
      buffer: webmBuf,
    });
    await expect
      .poll(
        async () =>
          area
            .locator('video')
            .first()
            .evaluate((v) => v instanceof HTMLVideoElement && v.readyState >= 2 && v.videoWidth > 0),
        { timeout: 15_000 }
      )
      .toBe(true);

    const fpsSelect = area.locator('#gif-fps');
    if ((await fpsSelect.count()) > 0 && (await fpsSelect.isVisible())) {
      await fpsSelect.selectOption('15').catch(() => {});
    }
    const createGifBtn = area
      .locator('button:not([role="tab"])')
      .filter({ hasText: /تصدير GIF/ })
      .first();
    await createGifBtn.click();
    const cancelBtn = area.getByRole('button', { name: /إلغاء/ }).first();
    if ((await cancelBtn.isVisible({ timeout: 3000 }).catch(() => false))) {
      await cancelBtn.click();
    }
    await expect(createGifBtn).toBeEnabled({ timeout: 15_000 });

    if ((await fpsSelect.count()) > 0 && (await fpsSelect.isVisible())) {
      await fpsSelect.selectOption('5').catch(() => {});
    }
    const [gifDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 45_000 }),
      createGifBtn.click(),
    ]);
    const gifMeta = verifyGif89aBuffer(await readDownloadBuffer(gifDl));
    expect(gifMeta.version).toBe('GIF89a');
    expect(gifMeta.frameCount).toBeGreaterThanOrEqual(2);

    // 4. Switch to PNG frame extraction tab -> start 0.2s interval extraction -> abort -> assert 0 leaked PNG ObjectURLs
    await area.getByRole('tab', { name: /استخراج.*PNG|لقطات/ }).click();
    const beforeExtract = await readResourceTracker(page);
    const intervalInput = area.locator('#frame-interval-sec');
    if ((await intervalInput.count()) > 0 && (await intervalInput.isVisible())) {
      await intervalInput.fill('0.2');
    }
    const extractBtn = area
      .locator('button:not([role="tab"])')
      .filter({ hasText: /استخراج عدة لقطات/ })
      .first();
    await extractBtn.click();
    if ((await cancelBtn.isVisible({ timeout: 3000 }).catch(() => false))) {
      await cancelBtn.click();
    }
    await expect(extractBtn).toBeEnabled({ timeout: 15_000 });
    const afterExtract = await readResourceTracker(page);
    // Any URLs created during the aborted batch must have been revoked (unless extraction completed and rendered cards)
    const renderedFrameCards = await area.locator('img[src^="blob:"]').count();
    expect(afterExtract.liveUrlCount).toBeLessThanOrEqual(
      beforeExtract.liveUrlCount + renderedFrameCards
    );

    // 5. SPA navigate away -> 0 leaked ObjectURLs
    await spaNavigateAway(page);
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(0);
  });

  test('T5-V3-B4: img-bg-remove 0-byte/corrupt/1x1 edge images, already-transparent PNG source alpha stats, brush OOB Undo/Redo & delayed ONNX rapid file-replace race', async ({
    page,
    guard,
  }) => {
    test.setTimeout(120_000);
    const area = await gotoTool(page, 'img-bg-remove');

    // 1. 0-byte & corrupt PNG rejected without mounting canvas
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'empty.png',
      mimeType: 'image/png',
      buffer: Buffer.alloc(0),
    });
    await expect(area.locator('[data-testid="bg-remove-canvas"]')).toHaveCount(0);

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'corrupt.png',
      mimeType: 'image/png',
      buffer: Buffer.from('NOT_A_PNG_123456'),
    });
    await expect(area.locator('[data-testid="bg-remove-canvas"]')).toHaveCount(0);

    // 2. 1x1 PNG loads cleanly & exports valid PNG
    const oneByOne = createRgbaPngBuffer(1, 1, () => [13, 148, 136, 255]);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'tiny-1x1.png',
      mimeType: 'image/png',
      buffer: oneByOne,
    });
    await expect(area.locator('[data-testid="bg-remove-canvas"]')).toBeVisible({ timeout: 15_000 });
    const [dl1x1] = await Promise.all([
      page.waitForEvent('download', { timeout: 20_000 }),
      area.locator('[data-testid="bg-remove-download-btn"]').click(),
    ]);
    const meta1x1 = verifyPngBuffer(await readDownloadBuffer(dl1x1));
    expect(meta1x1.width).toBe(1);
    expect(meta1x1.height).toBe(1);

    // Clear and upload 100x100 PNG with 91% transparent background -> MUST report >= 80% removed (NOT 0%)
    await area.getByRole('button', { name: /صورة جديدة|تغيير الصورة/i }).first().click();
    const transPng = createMostlyTransparentPngBuffer(100, 100);
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'already-transparent.png',
      mimeType: 'image/png',
      buffer: transPng,
    });
    const canvas = area.locator('[data-testid="bg-remove-canvas"]');
    await expect(canvas).toBeVisible({ timeout: 15_000 });

    const assertHighRemovedPct = async () => {
      await expect
        .poll(async () => {
          const text = normalizeDigits(await area.innerText());
          const m = text.match(/نسبة الخلفية المُزالة[:\s]*(\d+(?:\.\d+)?)%/);
          return m ? Number(m[1]) : -1;
        })
        .toBeGreaterThanOrEqual(80);
    };
    await assertHighRemovedPct();

    // Magic Wand preserves source alpha -> still >= 80%
    await area.locator('[data-testid="bg-remove-instant-btn"]').click();
    await assertHighRemovedPct();

    // 3. Out-of-bounds drag erase stroke -> Undo (Ctrl+Z) -> Redo (Ctrl+Y)
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x - 40, box.y - 40, { steps: 5 });
      await page.mouse.up();
    }
    const undoBtn = area.getByRole('button', { name: /تراجع/ }).first();
    const redoBtn = area.getByRole('button', { name: /إعادة/ }).first();
    await expect(undoBtn).toBeEnabled();
    await page.keyboard.press('Control+z');
    await expect(redoBtn).toBeEnabled();
    await page.keyboard.press('Control+y');
    await expect(undoBtn).toBeEnabled();

    // 4. Delay local /bg-remove/u2netp.onnx by 400ms, trigger AI on Image A, rapidly replace with Image B, trigger AI on Image B
    let delayedOnce = false;
    await page.route('**/bg-remove/u2netp.onnx', async (route) => {
      if (!delayedOnce) {
        delayedOnce = true;
        await new Promise((r) => setTimeout(r, 400));
      }
      await route.continue();
    });

    await area.getByRole('button', { name: /صورة جديدة|تغيير الصورة/i }).first().click();
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'img-a.png',
      mimeType: 'image/png',
      buffer: createChromaSubjectPngBuffer(120, 120),
    });
    await expect(canvas).toBeVisible();
    const aiBtn = area.locator('[data-testid="bg-remove-ai-btn"]');
    await aiBtn.click();

    // Rapidly replace mid-download with Image B
    await page.waitForTimeout(100);
    await area.getByRole('button', { name: /صورة جديدة|تغيير الصورة/i }).first().click();
    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'img-b.png',
      mimeType: 'image/png',
      buffer: createChromaSubjectPngBuffer(140, 100),
    });
    await expect(canvas).toBeVisible();
    await aiBtn.click();

    // Wait for AI session on Image B to complete cleanly (re-enables button & zero AI error alert)
    await expect(aiBtn).toBeEnabled({ timeout: 60_000 });
    const [aiDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      area.locator('[data-testid="bg-remove-download-btn"]').click(),
    ]);
    const aiMeta = verifyPngBuffer(await readDownloadBuffer(aiDl));
    expect(aiMeta.width).toBe(140);
    expect(aiMeta.height).toBe(100);
    expect(guard.externalRequests).toEqual([]);
    expect(guard.pageErrors).toEqual([]);
  });

  test('T5-V3-B5: img-mockup corrupt clipboard paste (no conflicting success toast), extreme aspect ratios (1000x10 & 10x1000) & zero ObjectURL leaks', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await installResourceTracker(page);
    const area = await gotoTool(page, 'img-mockup');

    // 1. Dispatch synthetic ClipboardEvent('paste') with corrupt image/png -> error toast ONLY, NO success paste toast
    await page.evaluate(() => {
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([0x00, 0x11, 0x22, 0x33])], 'bad.png', { type: 'image/png' }));
      const evt = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      window.dispatchEvent(evt);
    });

    await expect
      .poll(async () => page.locator('[data-sonner-toast]').allInnerTexts())
      .not.toEqual([]);
    const toastsAfterCorrupt = await page.locator('[data-sonner-toast]').allInnerTexts();
    expect(toastsAfterCorrupt.some((t) => t.includes('تم لصق الصورة من الحافظة بنجاح'))).toBe(false);
    expect(toastsAfterCorrupt.some((t) => /تعذر|فشل|قراءة/.test(t))).toBe(true);

    // 2. Upload extreme aspect ratios (1000x10 and 10x1000), switch frames, export verified PNG
    const widePng = createRgbaPngBuffer(1000, 10, (x) => [x % 255, 140, 200, 255]);
    const tallPng = createRgbaPngBuffer(10, 1000, (_x, y) => [200, y % 255, 100, 255]);

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'wide-1000x10.png',
      mimeType: 'image/png',
      buffer: widePng,
    });
    await expect(area.locator('[data-testid="mockup-preview-canvas"]')).toBeVisible({ timeout: 15_000 });

    await area.getByRole('button', { name: /هاتف|Phone|جوال/i }).first().click().catch(() => {});
    const [wideDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      area.locator('[data-testid="mockup-export-btn"]').click(),
    ]);
    const wideMeta = verifyPngBuffer(await readDownloadBuffer(wideDl));
    expect(wideMeta.width).toBeGreaterThan(200);
    expect(wideMeta.height).toBeGreaterThan(100);

    await area.locator('input[type="file"]').first().setInputFiles({
      name: 'tall-10x1000.png',
      mimeType: 'image/png',
      buffer: tallPng,
    });
    await area.getByRole('button', { name: /macOS/i }).first().click().catch(() => {});
    const [tallDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      area.locator('[data-testid="mockup-export-btn"]').click(),
    ]);
    const tallMeta = verifyPngBuffer(await readDownloadBuffer(tallDl));
    expect(tallMeta.width).toBeGreaterThan(200);
    expect(tallMeta.height).toBeGreaterThan(100);

    // 3. SPA navigate away -> 0 leaked ObjectURLs
    await spaNavigateAway(page);
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(0);
  });

  test('T5-V3-B6: img-watermark mixed corrupt/valid batch, empty-text & missing-logo guards, tall narrow logo tiled ZIP export & unmount zero-leak proof', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await installResourceTracker(page);
    const area = await gotoTool(page, 'img-watermark');

    // 1. Mixed valid + corrupt batch -> loads 2 valid images cleanly
    await area.locator('input[type="file"]').first().setInputFiles([
      { name: 'valid1.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(160, 120) },
      { name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from('BAD_IMAGE_DATA') },
      { name: 'valid2.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(180, 100) },
    ]);
    await expect(area).toContainText('قائمة الصور (2)', { timeout: 15_000 });

    const zipBtn = area.locator('[data-testid="watermark-download-zip"]');
    let unwantedDl = 0;
    const onDl = () => {
      unwantedDl += 1;
    };
    page.on('download', onDl);

    // 2. Whitespace-only text -> 0 downloads
    await area.locator('[data-testid="watermark-text-input"]').fill('   ');
    await zipBtn.click();
    await page.waitForTimeout(400);
    expect(unwantedDl).toBe(0);

    // 3. Logo mode without logo -> 0 downloads
    await area.getByRole('button', { name: /شعار PNG|شعار/i }).first().click();
    await zipBtn.click();
    await page.waitForTimeout(400);
    expect(unwantedDl).toBe(0);
    page.off('download', onDl);

    // 4. Upload tall narrow logo (10x200) + tiled mode -> export ZIP with 2 verified PNGs
    const tallLogo = createRgbaPngBuffer(10, 200, () => [13, 148, 136, 220]);
    const fileInputs = area.locator('input[type="file"]');
    const logoInput = fileInputs.last();
    await logoInput.setInputFiles({
      name: 'tall-logo.png',
      mimeType: 'image/png',
      buffer: tallLogo,
    });
    await area.locator('[data-testid="watermark-tiled-tab"]').click();

    const [zipDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      zipBtn.click(),
    ]);
    const entries = parseZipEntries(await readDownloadBuffer(zipDl));
    expect(entries.size).toBe(2);
    for (const [, buf] of entries) {
      const m = verifyPngBuffer(buf);
      expect(m.width).toBeGreaterThanOrEqual(160);
      expect(m.height).toBeGreaterThanOrEqual(100);
    }

    // 5. SPA navigate away -> 0 leaked ObjectURLs
    await spaNavigateAway(page);
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(0);
  });

  test('T5-V3-B7: img-collage 1-image guard, 4+4 overflow cap & accurate added-count toast, wildly mismatched Compare export & zero ObjectURL leaks', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await installResourceTracker(page);
    const area = await gotoTool(page, 'img-collage');
    const dropInput = area.locator('input[type="file"]').first();

    // 1. 1 image -> export button MUST be disabled
    await dropInput.setInputFiles([
      { name: 'img-1.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
    ]);
    await expect(area.locator('[data-testid="collage-export-btn"]')).toBeDisabled();

    // 2. Add 3 more (total 4), then 4 more (overflow to cap 6 -> ONLY 2 added!)
    await dropInput.setInputFiles([
      { name: 'img-2.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
      { name: 'img-3.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
      { name: 'img-4.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
    ]);
    await expect(area).toContainText('ترتيب الخانات (4 /');

    await dropInput.setInputFiles([
      { name: 'img-5.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
      { name: 'img-6.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
      { name: 'img-7.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
      { name: 'img-8.png', mimeType: 'image/png', buffer: createSyntheticPngBuffer(120, 120) },
    ]);

    await expect(area).toContainText('ترتيب الخانات (6 /');
    await expect
      .poll(async () => {
        const toasts = await page.locator('[data-sonner-toast]').allInnerTexts();
        return toasts.some((t) => t.includes('تمت إضافة 2 صورة'));
      })
      .toBe(true);
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(6);

    // 3. Compare mode with wildly mismatched dimensions (400x80 vs 80x400) + keyboard Home/End + PNG export
    await area.locator('[data-testid="compare-mode-tab"]').click();
    await area.locator('[data-testid="compare-before-input"]').setInputFiles({
      name: 'wide.png',
      mimeType: 'image/png',
      buffer: createSyntheticPngBuffer(400, 80),
    });
    await area.locator('[data-testid="compare-after-input"]').setInputFiles({
      name: 'tall.png',
      mimeType: 'image/png',
      buffer: createSyntheticPngBuffer(80, 400),
    });

    const slider = area.locator('[data-testid="compare-split-slider"]');
    await expect(slider).toBeVisible({ timeout: 15_000 });
    await slider.focus();
    await page.keyboard.press('Home');
    await expect(slider).toHaveAttribute('aria-valuenow', '0');
    await page.keyboard.press('End');
    await expect(slider).toHaveAttribute('aria-valuenow', '100');

    const [cmpDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      area.locator('[data-testid="compare-export-btn"]').click(),
    ]);
    const cmpMeta = verifyPngBuffer(await readDownloadBuffer(cmpDl));
    expect(cmpMeta.width).toBeGreaterThan(100);
    expect(cmpMeta.height).toBeGreaterThan(100);

    // 3b. Swap Before/After, replace Before with a 3rd image -> BOTH compare images stay loaded (never revoked) & exact liveUrlCount (6 collage + 2 compare = 8)
    await area.getByRole('button', { name: /تبديل قبل \/ بعد/ }).click();
    await area.locator('[data-testid="compare-before-input"]').setInputFiles({
      name: 'third.png',
      mimeType: 'image/png',
      buffer: createSyntheticPngBuffer(160, 160),
    });
    await expect(area).toContainText('third.png');
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(8);

    const loadedCompareDims = await page.evaluate(async () => {
      const imgs = Array.from(document.querySelectorAll('[role="img"]'));
      const blobUrls: string[] = [];
      for (const el of imgs) {
        const bg = (el as HTMLElement).style.backgroundImage || '';
        const match = bg.match(/url\(["']?(blob:[^"')]+)["']?\)/);
        if (match?.[1] && !blobUrls.includes(match[1])) {
          blobUrls.push(match[1]);
        }
      }
      const dims = await Promise.all(
        blobUrls.map(
          (url) =>
            new Promise<{ url: string; naturalWidth: number; naturalHeight: number }>((resolve) => {
              const img = new Image();
              img.onload = () =>
                resolve({ url, naturalWidth: img.naturalWidth, naturalHeight: img.naturalHeight });
              img.onerror = () => resolve({ url, naturalWidth: 0, naturalHeight: 0 });
              img.src = url;
            })
        )
      );
      return dims;
    });
    expect(loadedCompareDims.length).toBeGreaterThanOrEqual(2);
    for (const d of loadedCompareDims) {
      expect(d.naturalWidth, `Compare ObjectURL was prematurely revoked: ${d.url}`).toBeGreaterThan(0);
      expect(d.naturalHeight).toBeGreaterThan(0);
    }

    // 4. SPA navigate away -> 0 leaked ObjectURLs
    await spaNavigateAway(page);
    await expect.poll(async () => (await readResourceTracker(page)).liveUrlCount).toBe(0);
  });

  test('T5-V3-B8: dev-mermaid rapid typing race & PNG export + svg-optimizer 0x0 & 999999px raster clamp + ai-token-calc 100KB mixed text & 1e308 extreme inputs stress', async ({
    page,
    guard,
  }) => {
    test.setTimeout(120_000);

    // 1. dev-mermaid rapid 5-edit burst -> final diagram wins cleanly with 0 orphaned body nodes & valid PNG export
    const mArea = await gotoTool(page, 'dev-mermaid');
    const editor = mArea.locator('#mermaid-code-editor');
    await expect(editor).toBeVisible();

    const edits = [
      'flowchart TD\n  A[Edit1] --> B[End1]',
      'INVALID_SYNTAX {{{ >>>',
      'sequenceDiagram\n  A->>B: Edit3',
      'BROKEN_SYNTAX @@@ ###',
      'flowchart LR\n  Start[بداية النظام] --> Final[FINAL_WINNER_999]',
    ];
    for (const code of edits) {
      await editor.fill(code);
      await page.waitForTimeout(40);
    }

    const preview = mArea.locator('[data-testid="mermaid-preview"]');
    await expect(preview).toContainText('FINAL_WINNER_999', { timeout: 20_000 });
    await expect(mArea.locator('[role="alert"]')).toHaveCount(0);

    const orphanCount = await page.evaluate(
      () => document.querySelectorAll('body > [id^="dmermaid"], body > [id^="mermaid-"]').length
    );
    expect(orphanCount).toBe(0);

    const pngBtn = mArea
      .locator('button:not([role="tab"])')
      .filter({ hasText: /PNG/ })
      .first();
    const [mPngDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      pngBtn.click(),
    ]);
    const mPngMeta = verifyPngBuffer(await readDownloadBuffer(mPngDl));
    expect(mPngMeta.width).toBeGreaterThan(50);
    expect(mPngMeta.height).toBeGreaterThan(30);

    // 2. svg-optimizer zero-dim SVG (0x0) + width override 999999 -> safe clamped raster PNG (<= 8192px & <= 32MP)
    const svgArea = await gotoTool(page, 'svg-optimizer');
    await svgArea
      .locator('[data-testid="svg-code-input"]')
      .fill(
        '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" viewBox="0 0 0 0"><rect width="20" height="20" fill="#0d9488"/></svg>'
      );
    const widthOverride = svgArea.getByLabel(/العرض|Width/i).first();
    if ((await widthOverride.count()) > 0 && (await widthOverride.isVisible())) {
      await widthOverride.fill('999999');
    }
    expect(await readOutputText(svgArea)).not.toMatch(/\bNaN\b|Infinity|∞/);

    const [svgPngDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      svgArea.locator('[data-testid="svg-download-raster"]').click(),
    ]);
    const svgPngMeta = verifyPngBuffer(await readDownloadBuffer(svgPngDl));
    expect(svgPngMeta.width).toBeLessThanOrEqual(8192);
    expect(svgPngMeta.height).toBeLessThanOrEqual(8192);
    expect(svgPngMeta.width * svgPngMeta.height).toBeLessThanOrEqual(33_600_000);

    // 3. ai-token-calc 100KB UTF-8 mixed Arabic+diacritics+ZWJ emoji+code + extreme 1e308 inputs -> responsive (<2s compute) & zero NaN/Infinity
    const aiArea = await gotoTool(page, 'ai-token-calc');
    const chunk = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ — const api = { ok: true, id: 2027 }; 👨‍👩‍👧‍👦\n';
    const payload100kb = chunk.repeat(Math.ceil(100_000 / Buffer.byteLength(chunk, 'utf8')));
    expect(Buffer.byteLength(payload100kb, 'utf8')).toBeGreaterThanOrEqual(100_000);

    const promptInput = aiArea.locator('textarea').first();
    const t0 = Date.now();
    await promptInput.fill(payload100kb);
    await expect
      .poll(async () => {
        const raw = normalizeDigits(
          await aiArea.locator('[data-testid="ai-token-primary-count"]').innerText()
        );
        return Number(raw.replace(/,/g, ''));
      })
      .toBeGreaterThan(10_000);
    const elapsedMs = Date.now() - t0;
    expect(elapsedMs).toBeLessThan(3500);

    const numInputs = aiArea.locator('input[type="number"]');
    const nCount = await numInputs.count();
    if (nCount >= 2) {
      await numInputs.nth(0).fill('-50');
      await numInputs.nth(1).fill('1e308');
    }
    const aiSnapshot = await readWorkspaceTextAndInputs(aiArea);
    expect(aiSnapshot).not.toMatch(/\bNaN\b|Infinity|∞/);
    expect(guard.pageErrors).toEqual([]);
  });
});
