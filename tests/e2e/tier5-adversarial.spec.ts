import { test, expect, gotoTool, readOutputText, readWorkspaceTextAndInputs } from './helpers/test-base';

test.describe('Tier 5 — White-Box Adversarial Hardening & Resilience Suite', () => {
  test('dev-regex blocks catastrophic ReDoS payloads instantly in both Match and Replace modes', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-regex');
    const patternInput = area.locator('input[type="text"], input:not([type])').first();
    const textInput = area.locator('textarea:not([readonly])').first();

    await expect(patternInput).toBeVisible();
    await expect(textInput).toBeVisible();

    const evilText = 'a'.repeat(35) + '!';
    const t0 = Date.now();
    await textInput.fill(evilText);
    await patternInput.fill('(a+)+$');
    await expect(area).toContainText(/ReDoS|إيقاف النمط|تكرار متداخل/i, { timeout: 2000 });
    expect(Date.now() - t0, 'ReDoS match guard must complete well under 1500ms').toBeLessThan(1500);

    // Toggle Replace mode ON and verify second catastrophic pattern also returns cleanly without hanging
    const replaceToggle = area.getByRole('button', { name: /الاستبدال|Replace/i }).first();
    await expect(replaceToggle).toBeVisible();
    await replaceToggle.click();

    const t1 = Date.now();
    await patternInput.fill('([a-zA-Z]+)*$');
    await expect(area).toContainText(/ReDoS|إيقاف النمط|تكرار متداخل/i, { timeout: 2000 });
    expect(Date.now() - t1, 'ReDoS replace guard must complete well under 1500ms').toBeLessThan(1500);
  });

  test('design-ratio stays responsive and finite when width overflows IEEE-754 double (1e309)', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'design-ratio');
    const numInputs = area.locator('input[type="number"]');
    await expect(numInputs.first()).toBeVisible();

    const t0 = Date.now();
    await numInputs.nth(0).fill('1e309');
    const elapsed = Date.now() - t0;
    expect(elapsed, 'AspectRatioCalc must never freeze on 1e309').toBeLessThan(1000);

    const text = await readOutputText(area);
    expect(text).not.toMatch(/\bNaN\b|\bInfinity\b/i);
    expect(text).toMatch(/\d+:\d+/);
  });

  test('Extreme date offsets in prod-reading-plan, time-add, and saudi-vacation never throw page errors', async ({
    page,
  }) => {
    // 1. prod-reading-plan (100,000,000 pages, 1 page/day)
    const readArea = await gotoTool(page, 'prod-reading-plan');
    const readNums = readArea.locator('input[type="number"]');
    await expect(readNums.nth(0)).toBeVisible();
    await readNums.nth(0).fill('100000000');
    await readNums.nth(1).fill('1');
    await expect(readArea).toContainText(/طويلة جداً|خارج النطاق|تتجاوز/);
    await expect(readArea).not.toContainText(/NaN|Infinity/);

    // 2. time-add (300,000 years)
    const timeArea = await gotoTool(page, 'time-add');
    const timeNums = timeArea.locator('input[type="number"]');
    await expect(timeNums.nth(3)).toBeVisible();
    await timeNums.nth(3).fill('300000');
    await expect(timeArea).toContainText(/خارج النطاق المدعوم|1 إلى 9999/);

    // 3. saudi-vacation (100,000,000 days)
    const vacArea = await gotoTool(page, 'saudi-vacation');
    const vacNums = vacArea.locator('input[type="number"]');
    await expect(vacNums.nth(1)).toBeVisible();
    await vacNums.nth(1).fill('100000000');
    await expect(vacArea).toContainText(/خارج النطاق المدعوم|راتب \/ بدل الإجازة/);
    await expect(vacArea).not.toContainText(/NaN|Infinity/);
  });

  test('dev-json-csv prevents prototype leakage, preserves mid-cell unquoted quotes, and neutralizes CSV formulas', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-json-csv');

    // 1. CSV -> JSON with unquoted mid-cell double quote (must preserve all 3 rows)
    const csvTextarea = area.locator('textarea:not([readonly])').first();
    await expect(csvTextarea).toBeVisible();
    await csvTextarea.fill('name,desc,price\nAli,15" screen,100\nSara,Normal,200\nKhalid,Good,300');
    await expect(area).toContainText(/3 صف/);
    const jsonOut = await area.locator('textarea[readonly]').first().inputValue();
    expect(jsonOut).toContain('15\\" screen');
    expect(jsonOut).toContain('Sara');
    expect(jsonOut).toContain('Khalid');

    // 2. Switch to JSON -> CSV/Excel tab
    const fromJsonTab = area.getByRole('button', { name: /JSON.*CSV/ }).first();
    await expect(fromJsonTab).toBeVisible();
    await fromJsonTab.click();

    // 2a. Prototype keys must never leak [native code] into CSV output or HTML preview table
    const jsonTextarea = area.locator('textarea:not([readonly])').first();
    await jsonTextarea.fill(
      '[{"a":1,"toString":"custom","constructor":"ctor","__proto__":{"polluted":true}},{"a":2}]'
    );
    const csvOut = await area.locator('textarea[readonly]').first().inputValue();
    expect(csvOut).not.toContain('[native code]');
    expect(csvOut).not.toContain('function toString');
    const tableText = await area.locator('table').first().innerText();
    expect(tableText).not.toContain('[native code]');
    expect(tableText).not.toContain('function toString');

    // 2b. Formula-injection neutralization enabled by default (neutralizes =CMD while keeping -100.5)
    await jsonTextarea.fill('[{"cmd":"=CMD|\' /C calc\'!A0","plus":"+1+1","neg":"-100.5"}]');
    const safeCsv = await area.locator('textarea[readonly]').first().inputValue();
    expect(safeCsv).toContain("'=CMD|");
    expect(safeCsv).toContain("'+1+1");
    expect(safeCsv).toContain(',-100.5');
    expect(safeCsv).not.toContain(",'-100.5");
  });

  test('loan-calc, bus-cagr, finance-roi, and finance-compound never render NaN or Infinity on extreme rates/terms', async ({
    page,
  }) => {
    // 1. loan-calc (amount=100000, rate=3000, years=50)
    const loanArea = await gotoTool(page, 'loan-calc');
    const loanNums = loanArea.locator('input[type="number"]');
    await loanNums.nth(0).fill('100000');
    await loanNums.nth(1).fill('3000');
    await loanNums.nth(2).fill('50');
    const loanText = await readOutputText(loanArea);
    expect(loanText).not.toMatch(/\bNaN\b|\bInfinity\b/i);
    expect(loanText).toContain('250,000.00');

    // 2. bus-cagr (years=0.0001)
    const cagrArea = await gotoTool(page, 'bus-cagr');
    const cagrNums = cagrArea.locator('input[type="number"]');
    await cagrNums.nth(0).fill('100000');
    await cagrNums.nth(1).fill('250000');
    await cagrNums.nth(2).fill('0.0001');
    const cagrText = await readOutputText(cagrArea);
    expect(cagrText).not.toMatch(/\bNaN\b|\bInfinity\b/i);
    expect(cagrText).toMatch(/يتجاوز النطاق الرياضي|خارج النطاق/);

    // 3. finance-roi (years=0.0001)
    const roiArea = await gotoTool(page, 'finance-roi');
    const roiNums = roiArea.locator('input[type="number"]');
    await roiNums.nth(0).fill('50000');
    await roiNums.nth(1).fill('72000');
    await roiNums.nth(2).fill('0.0001');
    const roiText = await readOutputText(roiArea);
    expect(roiText).not.toMatch(/\bNaN\b|\bInfinity\b/i);
    expect(roiText).toContain('خارج النطاق');

    // 4. finance-compound (rate=1000, years=100)
    const compArea = await gotoTool(page, 'finance-compound');
    const compNums = compArea.locator('input[type="number"]');
    await compNums.nth(0).fill('10000');
    await compNums.nth(1).fill('1000');
    await compNums.nth(2).fill('1000');
    await compNums.nth(3).fill('100');
    const compText = await readOutputText(compArea);
    expect(compText).not.toMatch(/\bNaN\b|\bInfinity\b/i);
    expect(compText).toMatch(/يتجاوز النطاق الرياضي|خارج النطاق/);
  });

  test('saudi-eos manual mode 1y 11m 30d resignation displays consistent duration without 2-year contradiction', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'saudi-eos');
    const manualBtn = area.getByRole('button', { name: /يدوياً/ }).first();
    await expect(manualBtn).toBeVisible();
    await manualBtn.click();

    const numInputs = area.locator('input[type="number"]');
    // 0: salary, 1: years, 2: months, 3: days
    await numInputs.nth(0).fill('10000');
    await numInputs.nth(1).fill('1');
    await numInputs.nth(2).fill('11');
    await numInputs.nth(3).fill('30');

    const reasonSelect = area.locator('select').first();
    await reasonSelect.selectOption('art85_resign');

    const text = await readWorkspaceTextAndInputs(area);
    expect(text).toContain('أقل من سنتين');
    expect(text).toContain('1 سنة و 11 شهر و 30 يوم');
    expect(text).not.toContain('2 سنة و 0 شهر');
  });

  test('Portal /tools and Ctrl+K Command Palette match Eastern Arabic and Persian numerals (ضريبة ١٥, Base٦٤, SHA-٢٥٦)', async ({
    page,
  }) => {
    await page.goto('/tools', { waitUntil: 'networkidle' });
    const searchInput = page.locator('input[type="search"], input[placeholder*="ابحث"]').first();
    await expect(searchInput).toBeVisible();

    await searchInput.fill('ضريبة ١٥');
    await expect(page.locator('a[href="/tools/vat-calc"]').first()).toBeVisible();

    await searchInput.fill('Base٦٤');
    await expect(page.locator('a[href="/tools/dev-base64"]').first()).toBeVisible();

    await searchInput.fill('SHA-٢٥٦');
    await expect(page.locator('a[href="/tools/dev-hash"]').first()).toBeVisible();

    // Also test Persian numerals inside Ctrl+K Command Palette on /
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.keyboard.press('Control+k');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const cmdInput = dialog.locator('input').first();
    await cmdInput.fill('ضريبة ۱۵');
    await expect(dialog).toContainText(/ضريبة القيمة المضافة/);
    await page.keyboard.press('Escape');
  });

  test('Corrupted localStorage payloads never crash /, /tools, /tools/life-habits, or /tools/finance-subs', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('ri88_favorites', '{corrupt-json');
        window.localStorage.setItem('ri88_recent_tools_v1', '[null, 123, {"bad":true}]');
        window.localStorage.setItem('ri88_habits_v1', '[{"id":"1","name":"broken-without-days"}]');
        window.localStorage.setItem(
          'ri88_subscriptions_v1',
          '[null, {"id":"1","name":"bad","price":"NaN","cycle":"monthly"}]'
        );
        window.localStorage.setItem('ri88_subs_v1', '[null]');
      } catch {
        // Ignore storage errors
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.locator('h1').first()).toBeVisible();

    await page.goto('/tools', { waitUntil: 'networkidle' });
    await expect(page.locator('a[href="/tools/vat-calc"]').first()).toBeVisible();

    const habitsArea = await gotoTool(page, 'life-habits');
    await expect(habitsArea).toContainText(/نسبة الالتزام الأسبوعي/);
    await expect(habitsArea).not.toContainText('NaN');

    const subsArea = await gotoTool(page, 'finance-subs');
    await expect(subsArea).toContainText(/المتوسط الشهري للاشتراكات/);
    await expect(subsArea).not.toContainText('NaN');
  });

  test('content-faq escapes <!-- <script> in JSON-LD and tech-base64-img rejects malformed Base64 padding', async ({
    page,
  }) => {
    // 1. content-faq HTML5 JSON-LD < escaping
    const faqArea = await gotoTool(page, 'content-faq');
    const answerBox = faqArea.locator('textarea:not([readonly])').first();
    await expect(answerBox).toBeVisible();
    await answerBox.fill('<!-- <script>alert(1)</script> -->');

    const preCode = await faqArea.locator('pre').first().innerText();
    const jsonOnly = preCode
      .replace(/^<script type="application\/ld\+json">\s*/, '')
      .replace(/\s*<\/script>$/, '');
    expect(jsonOnly).not.toContain('<!--');
    expect(jsonOnly).not.toContain('<script');
    expect(jsonOnly).toContain('\\u003c');

    // 2. tech-base64-img invalid Base64 padding rejection
    const b64ImgArea = await gotoTool(page, 'tech-base64-img');
    const b64Input = b64ImgArea.locator('textarea:not([readonly])').first();
    await expect(b64Input).toBeVisible();
    await b64Input.fill('data:image/png;base64,====');
    await expect(b64ImgArea).toContainText(/غير صالح/);
    await expect(b64ImgArea.locator('img[src^="data:image/"]')).toHaveCount(0);
  });

  test('dev-regex blocks Round 2 ReDoS bypasses ((a|b?a)+$, (a|A)+$/i) <1500ms and allows linear IPv4 regex', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-regex');
    const patternInput = area.locator('input[type="text"], input:not([type])').first();
    const textInput = area.locator('textarea:not([readonly])').first();
    const iFlagBtn = area.getByRole('button', { name: 'i', exact: true });

    await expect(patternInput).toBeVisible();
    await expect(textInput).toBeVisible();
    await expect(iFlagBtn).toBeVisible();

    const evilText = 'a'.repeat(28) + '!';
    await textInput.fill(evilText);

    // 1. Nullable leading atom alternation bypass: (a|b?a)+$
    const t0 = Date.now();
    await patternInput.fill('(a|b?a)+$');
    await expect(area).toContainText(/ReDoS|إيقاف النمط/i, { timeout: 2000 });
    expect(Date.now() - t0, '(a|b?a)+$ must be blocked well under 1500ms').toBeLessThan(1500);

    // 2. Case-insensitive flag bypass: enable `i` flag and test (a|A)+$
    await iFlagBtn.click();
    const t1 = Date.now();
    await patternInput.fill('(a|A)+$');
    await expect(area).toContainText(/ReDoS|إيقاف النمط/i, { timeout: 2000 });
    expect(Date.now() - t1, '(a|A)+$/i must be blocked well under 1500ms').toBeLessThan(1500);

    // 3. Everyday linear delimited regex (IPv4) must NOT suffer false-positive ReDoS rejection
    await iFlagBtn.click(); // toggle i off
    await textInput.fill('192.168.1.1');
    await patternInput.fill('^(\\d{1,3}\\.){3}\\d{1,3}$');
    await expect(area).toContainText('1 تطابق');
    await expect(area.locator('mark').first()).toHaveText('192.168.1.1');
    await expect(area).not.toContainText(/تم إيقاف النمط تلقائياً/);
  });

  test('prod-reaction ignores Infinity localStorage and life-habits preserves intentionally empty list []', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('ri88_reaction_best_ms', 'Infinity');
        window.localStorage.setItem('ri88_habits_v1', '[]');
      } catch {
        // Ignore storage errors
      }
    });

    // 1. prod-reaction must never render Infinity from corrupted localStorage
    const reactionArea = await gotoTool(page, 'prod-reaction');
    const reactionText = await readOutputText(reactionArea);
    expect(reactionText).not.toMatch(/\bInfinity\b|\bNaN\b/i);

    // 2. life-habits with '[]' must stay empty and NOT resurrect DEFAULT_HABITS
    const habitsArea = await gotoTool(page, 'life-habits');
    await expect(habitsArea).toContainText(/نسبة الالتزام الأسبوعي/);
    await expect(habitsArea.locator('button[title="حذف العادة"]')).toHaveCount(0);
    await expect(habitsArea).not.toContainText('المشي 30 دقيقة يومياً');
    await expect(habitsArea).not.toContainText('شرب 8 أكواب ماء');
  });

  test('dev-regex Round 3 blocks parenthesized ReDoS (a+)(a+)...$ <1500ms and matches dotted identifier + URL preset cleanly', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-regex');
    const patternInput = area.locator('input[type="text"], input:not([type])').first();
    const textInput = area.locator('textarea:not([readonly])').first();

    await expect(patternInput).toBeVisible();
    await expect(textInput).toBeVisible();

    // 1. Parenthesized adjacent unbounded quantifiers bypass must be blocked < 1500ms
    await textInput.fill('a'.repeat(55) + '!');
    const t0 = Date.now();
    await patternInput.fill('(a+)(a+)(a+)(a+)(a+)(a+)$');
    await expect(area).toContainText(/ReDoS|إيقاف النمط/i, { timeout: 2000 });
    expect(Date.now() - t0, '(a+)(a+)(a+)(a+)(a+)(a+)$ must be blocked <1500ms').toBeLessThan(1500);

    // 2. Provably-linear dotted identifier regex must match com.ri88.tools without false ReDoS rejection
    await textInput.fill('com.ri88.tools');
    await patternInput.fill('^[a-zA-Z_][a-zA-Z0-9_]*(?:\\.[a-zA-Z_][a-zA-Z0-9_]*)*$');
    await expect(area).toContainText('1 تطابق');
    await expect(area.locator('mark').first()).toHaveText('com.ri88.tools');
    await expect(area).not.toContainText(/تم إيقاف النمط تلقائياً/);

    // 3. Built-in URL preset #5 (روابط URL) must match cleanly without false ReDoS rejection
    const urlPresetBtn = area.getByRole('button', { name: 'روابط URL' }).first();
    await expect(urlPresetBtn).toBeVisible();
    await urlPresetBtn.click();
    await expect(area).toContainText('2 تطابق');
    await expect(area).not.toContainText(/تم إيقاف النمط تلقائياً/);
  });
});
