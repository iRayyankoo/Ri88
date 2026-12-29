import {
  test,
  expect,
  gotoTool,
  readToolOutput,
  readOutputText,
} from './helpers/test-base';
import { normalizeDigits } from './helpers/fixtures';

test.describe('Tier 1 — Suite 4: Arabic Text, Marketing & SEO Flagship Tools', () => {
  test('cleaner removes extra spaces, blank lines, and Arabic Tashkeel/Tatweel cleanly', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'cleaner');

    const input = area.locator('textarea:not([readonly])').first();
    await expect(input).toBeVisible();
    await input.fill('مرحبا     بكم\n\n\nفي   بوابة   Ri88   العربية');

    const cleanBtn = area.getByRole('button', { name: /تنظيف/ }).first();
    if ((await cleanBtn.count()) > 0 && (await cleanBtn.isVisible())) {
      await cleanBtn.click();
    }

    let outText = '';
    await expect
      .poll(
        async () => {
          outText = await readToolOutput(area);
          return outText;
        },
        { timeout: 10_000 }
      )
      .toContain('مرحبا بكم');

    expect(outText).toContain('في بوابة Ri88 العربية');
    expect(outText).not.toMatch(/ {2,}/);
  });

  test('text-dia strips all Arabic diacritics (Tashkeel) accurately', async ({ page }) => {
    const area = await gotoTool(page, 'text-dia');

    const input = area.locator('textarea:not([readonly])').first();
    await expect(input).toBeVisible();
    await input.fill('السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ');

    const actionBtn = area.getByRole('button', { name: /إزالة التشكيل|تنظيف/ }).first();
    if ((await actionBtn.count()) > 0 && (await actionBtn.isVisible())) {
      await actionBtn.click();
    }

    const outEl = area.locator('textarea[readonly], pre, output').first();
    let outText = '';
    await expect
      .poll(
        async () => {
          outText = await readToolOutput(area);
          return outText;
        },
        { timeout: 10_000 }
      )
      .toContain('السلام عليكم ورحمة الله');

    if ((await outEl.count()) > 0 && (await outEl.isVisible())) {
      expect(/[\u064B-\u065F\u0670]/.test(outText)).toBe(false);
    } else {
      const matchedLine =
        outText.split('\n').find((line) => line.includes('السلام عليكم ورحمة الله')) ?? '';
      expect(matchedLine).toContain('السلام عليكم ورحمة الله');
      expect(/[\u064B-\u065F\u0670]/.test(matchedLine)).toBe(false);
    }
  });

  test('text-readtime counts Arabic words, characters, and reading time in real time', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'text-readtime');

    const sample20Words =
      'بوابة أدوات ريان العربية المجانية توفر أكثر من مئة أداة سريعة تعمل محلياً داخل المتصفح دون الحاجة لأي تسجيل دخول';
    expect(sample20Words.trim().split(/\s+/).length).toBe(20);

    const textarea = area.locator('textarea:not([readonly])').first();
    await expect(textarea).toBeVisible();
    await textarea.fill(sample20Words);

    await expect
      .poll(async () => normalizeDigits(await area.innerText()), { timeout: 10_000 })
      .toMatch(/\b20\b/);
    await expect
      .poll(async () => normalizeDigits(await area.innerText()), { timeout: 10_000 })
      .toMatch(/ثانية|دقيقة|sec|min|\d+\s*s\b/i);
  });

  test('utm builds a valid campaign URL verified via native URL parser', async ({ page }) => {
    const area = await gotoTool(page, 'utm');

    await area
      .getByLabel(/رابط|URL/i)
      .or(area.locator('div:has(> label:has-text("رابط")) input'))
      .or(area.getByPlaceholder(/^https?:\/\//i))
      .first()
      .fill('https://www.ri88.org/tools');
    await area
      .getByLabel(/المصدر|Source/i)
      .or(area.locator('div:has(> label:has-text("المصدر")) input'))
      .or(area.getByPlaceholder(/^(snapchat|twitter|google|source)$/i))
      .first()
      .fill('x');
    await area
      .getByLabel(/الوسيط|الوسيلة|Medium/i)
      .or(area.locator('div:has(> label:has-text("الوسيط")) input'))
      .or(area.getByPlaceholder(/^(paid_social|cpc|social|medium)$/i))
      .first()
      .fill('social');
    await area
      .getByLabel(/الحملة|Campaign/i)
      .or(area.locator('div:has(> label:has-text("الحملة")) input'))
      .or(area.getByPlaceholder(/^(launch(_2026)?|campaign|sale)$/i))
      .first()
      .fill('launch_2026');

    const buildBtn = area.getByRole('button', { name: /بناء|توليد/ }).first();
    if ((await buildBtn.count()) > 0 && (await buildBtn.isVisible())) {
      await buildBtn.click();
    }

    let matchedUrl = '';
    await expect
      .poll(
        async () => {
          const fullText = await readOutputText(area);
          const match = fullText.match(/https:\/\/www\.ri88\.org\/tools\?[^\s"'<>]+/);
          matchedUrl = match ? match[0] : '';
          return matchedUrl;
        },
        { timeout: 10_000, message: 'Expected generated UTM URL in workspace' }
      )
      .toContain('utm_campaign=launch_2026');

    const parsed = new URL(matchedUrl);
    expect(parsed.searchParams.get('utm_source')).toBe('x');
    expect(parsed.searchParams.get('utm_medium')).toBe('social');
    expect(parsed.searchParams.get('utm_campaign')).toBe('launch_2026');
  });

  test('prod-wa-link normalizes Saudi 05 numbers to 9665 and encodes Arabic message into wa.me link', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'prod-wa-link');

    const phoneInput = area
      .locator('input[type="tel"], input[type="text"], input:not([type])')
      .first();
    await expect(phoneInput).toBeVisible();
    await phoneInput.fill('0551234567');

    const msgInput = area.locator('textarea:not([readonly])').first();
    if ((await msgInput.count()) > 0 && (await msgInput.isVisible())) {
      await msgInput.fill('السلام عليكم');
    }

    const genBtn = area.getByRole('button', { name: /توليد|إنشاء/ }).first();
    if ((await genBtn.count()) > 0 && (await genBtn.isVisible())) {
      await genBtn.click();
    }

    await expect
      .poll(
        async () => {
          const text = await readOutputText(area);
          const hrefs = await area
            .locator('a[href^="https://wa.me/"]')
            .evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href));
          const combined = `${text}\n${hrefs.join('\n')}`;
          return (
            combined.includes('https://wa.me/966551234567') &&
            combined.includes('%D8%A7%D9%84%D8%B3%D9%84%D8%A7%D9%85')
          );
        },
        { timeout: 10_000 }
      )
      .toBe(true);
  });

  test('dev-meta generates Google, OpenGraph, and X meta tags with live preview', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-meta');

    const titleInput = area
      .getByLabel(/عنوان/)
      .or(area.getByPlaceholder(/عنوان/))
      .or(area.locator('input:not([type]), input[type="text"]'))
      .first();
    await expect(titleInput).toBeVisible();
    await titleInput.fill('أدوات Ri88 السعودية');

    const descInput = area
      .getByLabel(/الوصف/)
      .or(area.getByPlaceholder(/وصف/))
      .or(area.locator('textarea:not([readonly])'))
      .first();
    await expect(descInput).toBeVisible();
    await descInput.fill('مجموعة أدوات مجانية 100% تعمل محلياً');

    const urlInput = area
      .getByLabel(/رابط|URL/i)
      .or(area.getByPlaceholder(/https?:\/\//i))
      .first();
    if ((await urlInput.count()) > 0 && (await urlInput.isVisible())) {
      await urlInput.fill('https://www.ri88.org/tools');
    }

    await expect
      .poll(async () => readOutputText(area), { timeout: 10_000 })
      .toContain('<title>أدوات Ri88 السعودية</title>');
    await expect(area).toContainText('og:title');
    await expect(area).toContainText('og:description');
    await expect(area).toContainText('twitter:card');
  });

  test('dev-diff computes accurate LCS line diff on Arabic text', async ({ page }) => {
    const area = await gotoTool(page, 'dev-diff');

    const textareas = area.locator('textarea:not([readonly])');
    await expect(textareas.nth(0)).toBeVisible();
    await expect(textareas.nth(1)).toBeVisible();
    await textareas.nth(0).fill('السطر الأول\nالسطر المحذوف\nالسطر الأخير');
    await textareas.nth(1).fill('السطر الأول\nالسطر المضاف\nالسطر الأخير\nسطر رابع');

    const diffBtn = area.getByRole('button', { name: /مقارنة|فحص/ }).first();
    if ((await diffBtn.count()) > 0 && (await diffBtn.isVisible())) {
      await diffBtn.click();
    }

    await expect(area).toContainText('السطر المحذوف');
    await expect(area).toContainText('السطر المضاف');
    await expect(area).toContainText('سطر رابع');
  });
});
