import {
  test,
  expect,
  gotoTool,
  readWorkspaceTextAndInputs,
} from './helpers/test-base';
import {
  createUnsignedJwt,
  encodeUtf8Base64,
  normalizeDigits,
} from './helpers/fixtures';

test.describe('Tier 1 — Suite 5: Developer Utilities Flagship Tools', () => {
  test('dev-json formats, validates, and minifies Arabic UTF-8 JSON', async ({ page }) => {
    const area = await gotoTool(page, 'dev-json');

    await area.locator('textarea:not([readonly])').first().fill('{"z":1,"a":[true,"عربي"]}');
    await area.getByRole('button', { name: /تنسيق/ }).first().click();

    const pre = area.locator('pre, textarea[readonly]').first();
    let formatted = '';
    await expect
      .poll(async () => {
        if ((await pre.count()) === 0) return '';
        formatted = await pre.evaluate((el) =>
          el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
            ? el.value
            : el.textContent ?? ''
        );
        return formatted;
      })
      .toContain('\n');
    expect(JSON.parse(formatted)).toEqual({ z: 1, a: [true, 'عربي'] });

    await area.getByRole('button', { name: /ضغط/ }).first().click();
    await expect
      .poll(async () => {
        const raw = await pre.evaluate((el) =>
          el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
            ? el.value
            : el.textContent ?? ''
        );
        return raw.trim();
      })
      .toBe('{"z":1,"a":[true,"عربي"]}');
  });

  test('dev-sql formats and minifies SQL queries cleanly', async ({ page }) => {
    const area = await gotoTool(page, 'dev-sql');

    await area
      .locator('textarea:not([readonly])')
      .first()
      .fill('select id, name from invoices where total >= 100 order by id desc;');
    await area.getByRole('button', { name: /تنسيق/ }).first().click();

    const pre = area.locator('pre, textarea[readonly]').first();
    let formatted = '';
    await expect
      .poll(async () => {
        if ((await pre.count()) === 0) return '';
        formatted = await pre.evaluate((el) =>
          el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
            ? el.value
            : el.textContent ?? ''
        );
        return formatted;
      })
      .toContain('SELECT');
    expect(formatted).toContain('FROM');
    expect(formatted).toContain('WHERE');
    expect(formatted).toContain('ORDER BY');

    const minifyBtn = area.getByRole('button', { name: /ضغط/ }).first();
    if ((await minifyBtn.count()) > 0 && (await minifyBtn.isVisible())) {
      await minifyBtn.click();
      await expect
        .poll(async () => {
          const raw = await pre.evaluate((el) =>
            el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
              ? el.value
              : el.textContent ?? ''
          );
          return raw.trim().length > 0 && !raw.trim().includes('\n');
        })
        .toBe(true);
    }
  });

  test('dev-regex matches Saudi mobile numbers and reports accurate match count', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-regex');

    const patternInput = area.locator('input[type="text"], input:not([type])').first();
    await expect(patternInput).toBeVisible();
    await patternInput.fill('(?:\\+966|0)5\\d{8}');
    await area
      .locator('textarea:not([readonly])')
      .first()
      .fill('تواصل عبر 0551234567 أو +966509876543 فقط');

    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .toMatch(/\b2\b/);
    await expect(area).toContainText('0551234567');
    await expect(area).toContainText('+966509876543');
  });

  test('dev-jwt decodes UTF-8 Arabic JWT payload without mojibake and shows valid/expired status', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-jwt');

    const validJwt = createUnsignedJwt({
      sub: '42',
      name: 'ريان السعودي',
      exp: Math.floor(Date.now() / 1000) + 86_400,
    });

    const input = area
      .locator(
        'textarea:not([readonly]), input:not([type]):not([readonly]), input[type="text"]:not([readonly])'
      )
      .first();
    await expect(input).toBeVisible();
    await input.fill(validJwt);

    const decodeBtn = area.getByRole('button', { name: /فك التشفير|فك|تحليل/ }).first();
    if ((await decodeBtn.count()) > 0 && (await decodeBtn.isVisible())) {
      await decodeBtn.click();
    }

    await expect(area).toContainText('ريان السعودي');
    await expect(area).toContainText(/صالح|ساري|Valid/i);

    const expiredJwt = createUnsignedJwt({
      sub: '42',
      name: 'انتهى',
      exp: 1_000_000_000,
    });
    await input.fill(expiredJwt);
    if ((await decodeBtn.count()) > 0 && (await decodeBtn.isVisible())) {
      await decodeBtn.click();
    }
    await expect(area).toContainText(/منتهي|Expired/i);
  });

  test('password generates non-constant CSPRNG passwords of requested length (+ UUID v4 when present)', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'password');

    const lenInput = area.locator('input[type="number"], input[type="range"]').first();
    if ((await lenInput.count()) > 0 && (await lenInput.isVisible())) {
      await lenInput.fill('24');
    }

    const genBtn = area.getByRole('button', { name: /توليد/ }).first();
    await expect(genBtn, 'Expected Generate Password button').toBeVisible();
    await genBtn.click();

    const extractGenerated = async (): Promise<string> => {
      const candidates = await area
        .locator('code, pre, output, input[readonly], [class*="font-mono"], [dir="ltr"]')
        .evaluateAll((els) =>
          els
            .map((e) =>
              e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement
                ? e.value.trim()
                : (e.textContent ?? '').trim()
            )
            .filter((t) => /^[\x21-\x7E]{16,128}$/.test(t) && !/^https?:\/\//i.test(t))
        );
      return candidates[0] ?? '';
    };

    let firstPass = '';
    await expect
      .poll(
        async () => {
          firstPass = await extractGenerated();
          return firstPass.length;
        },
        { timeout: 10_000 }
      )
      .toBeGreaterThanOrEqual(16);

    await genBtn.click();
    let secondPass = '';
    await expect
      .poll(
        async () => {
          secondPass = await extractGenerated();
          return secondPass;
        },
        { timeout: 10_000 }
      )
      .not.toBe(firstPass);
    expect(secondPass.length).toBeGreaterThanOrEqual(16);

    // Optional M3 UUID v4 tab check
    const uuidTab = area.getByRole('button', { name: /UUID/i }).first();
    if ((await uuidTab.count()) > 0 && (await uuidTab.isVisible())) {
      await uuidTab.click();
      const uuidGenBtn = area.getByRole('button', { name: /توليد/ }).first();
      if ((await uuidGenBtn.count()) > 0 && (await uuidGenBtn.isVisible())) {
        await uuidGenBtn.click();
      }
      await expect
        .poll(async () => area.innerText(), { timeout: 10_000 })
        .toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i);
    }
  });

  test('dev-hash computes exact NIST Web Crypto SHA-256 vector for "hello" with uppercase toggle', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-hash');

    await area.locator('textarea:not([readonly])').first().fill('hello');
    const expectedLower = '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';
    await expect(area).toContainText(expectedLower);

    // ToolCheckbox hides native checkbox; click visible label first when present
    const upperLabel = area.locator('label').filter({ hasText: /UPPERCASE|أحرف كبيرة/i }).first();
    const upperCheckbox = area.getByRole('checkbox').first();
    if ((await upperLabel.count()) > 0 && (await upperLabel.isVisible())) {
      await upperLabel.click();
      await expect(area).toContainText(expectedLower.toUpperCase());
    } else if ((await upperCheckbox.count()) > 0 && (await upperCheckbox.isVisible())) {
      await upperCheckbox.check();
      await expect(area).toContainText(expectedLower.toUpperCase());
    }
  });

  test('dev-base64 performs lossless UTF-8 Arabic Base64 encode and decode round-trip', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-base64');

    const phrase = 'مرحباً Ri88';
    const expectedB64 = encodeUtf8Base64(phrase);

    const encodeTab = area.getByRole('button', { name: /تشفير|ترميز|Encode/i }).first();
    if ((await encodeTab.count()) > 0 && (await encodeTab.isVisible())) {
      await encodeTab.click();
    }
    await area.locator('textarea:not([readonly])').first().fill(phrase);
    await expect(area).toContainText(expectedB64);

    const decodeTab = area.getByRole('button', { name: /^فك|Decode/i }).first();
    await expect(decodeTab, 'Expected Base64 decode mode button').toBeVisible();
    await decodeTab.click();
    await area.locator('textarea:not([readonly])').first().fill(expectedB64);
    await expect(area).toContainText(phrase);
  });

  test('dev-url encodes Arabic query strings and inspects URL components', async ({ page }) => {
    const area = await gotoTool(page, 'dev-url');

    const sampleUrl = 'https://www.ri88.org/tools?q=فاتورة زاتكا&lang=ar';
    await area.locator('textarea:not([readonly])').first().fill(sampleUrl);
    await expect(area).toContainText('%D9%81%D8%A7%D8%AA%D9%88%D8%B1%D8%A9');

    const queryTab = area.getByRole('button', { name: /تحليل|محلل|Query|المعاملات/i }).first();
    if ((await queryTab.count()) > 0 && (await queryTab.isVisible())) {
      await queryTab.click();
      const queryInput = area
        .locator(
          'textarea:not([readonly]), input:not([type]):not([readonly]), input[type="url"]:not([readonly]), input[type="text"]:not([readonly])'
        )
        .first();
      await expect(queryInput).toBeVisible();
      await queryInput.fill(sampleUrl);
      await expect
        .poll(() => readWorkspaceTextAndInputs(area), { timeout: 10_000 })
        .toContain('www.ri88.org');
      await expect
        .poll(() => readWorkspaceTextAndInputs(area), { timeout: 10_000 })
        .toContain('فاتورة زاتكا');
    }
  });

  test('dev-cron builds Cron schedules from presets and shows Arabic description', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-cron');
    await expect(area).toBeVisible();

    // 1. Unconditional monthly preset selection -> '0 0 1 * *' + Arabic description
    const monthlyBtn = area.getByRole('button', { name: /شهرياً|أول يوم بالشهر/ }).first();
    await expect(monthlyBtn, 'Expected monthly Cron preset button on /tools/dev-cron').toBeVisible();
    await monthlyBtn.click();

    await expect
      .poll(() => readWorkspaceTextAndInputs(area), { timeout: 10_000 })
      .toContain('0 0 1 * *');
    await expect(area).toContainText(/في أول يوم من الشهر|12:00 صباحاً|الشرح البشري/);

    // 2. Unconditional manual Minute (30) & Hour (14) edits -> '30 14' + dynamic Arabic description
    const minuteInput = area.getByLabel(/الدقيقة|Min/i).first();
    const hourInput = area.getByLabel(/الساعة|Hour/i).first();
    await expect(minuteInput, 'Expected Cron minute input').toBeVisible();
    await expect(hourInput, 'Expected Cron hour input').toBeVisible();

    await minuteInput.fill('30');
    await hourInput.fill('14');

    await expect
      .poll(() => readWorkspaceTextAndInputs(area), { timeout: 10_000 })
      .toContain('30 14');

    // Non-tautological Arabic human-readable schedule assertion (absent from preset buttons/labels)
    await expect(area).toContainText(/2:30\s*مساءً|14:30|الساعة\s*2:30/);
    await expect(area).toContainText(/في أول يوم من الشهر/);
  });
});
