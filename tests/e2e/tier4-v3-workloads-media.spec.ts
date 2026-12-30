import type { Download, Locator, Page } from '@playwright/test';
import {
  test,
  expect,
  gotoTool,
  waitForToolReady,
  readDownloadBuffer,
  readOutputText,
  clickAndCaptureDownload,
  toggleToolCheckbox,
  generateSyntheticWebmInBrowser,
} from './helpers/test-base';
import {
  FORBIDDEN_PERSONAL_NAME_VARIANTS,
  HUB_STUDIO_ROUTES,
  LEGACY_DEPRECATED_DOMAIN,
  SURVIVING_SLUGS,
  createSyntheticWavBuffer,
  inspectPdfBuffer,
  normalizeDigits,
  verifyGif89aBuffer,
  verifyMp3Buffer,
  verifyPngBuffer,
  verifyWavBuffer,
} from './helpers/fixtures';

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

async function runLiveBrowserSmokeBatch(
  page: Page,
  guard: {
    externalRequests: string[];
    consoleErrors: string[];
    pageErrors: string[];
    serverErrors: string[];
  },
  slugs: readonly string[]
): Promise<void> {
  const hydrationWarnings: string[] = [];
  const consoleListener = (msg: { type: () => string; text: () => string }): void => {
    const type = msg.type();
    if (type === 'warning' || type === 'error') {
      const text = msg.text();
      if (/hydration|did not match|hydration failed/i.test(text)) {
        hydrationWarnings.push(`${page.url()}: ${text}`);
      }
    }
  };
  page.on('console', consoleListener);

  try {
    for (const slug of slugs) {
      const prevConsoleErrs = guard.consoleErrors.length;
      const prevPageErrs = guard.pageErrors.length;
      const prevExtReqs = guard.externalRequests.length;
      const prevServerErrs = guard.serverErrors.length;

      const res = await page.goto(`/tools/${slug}`, { waitUntil: 'load' });
      expect(res?.status(), `Failed on /tools/${slug}: HTTP ${res?.status()}`).toBe(200);

      const area = await waitForToolReady(page);
      await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

      const box = await area.boundingBox();
      expect(box && box.height > 80, `Failed on /tools/${slug}: collapsed workspace height`).toBe(
        true
      );

      const bodyText = await page.locator('body').innerText();
      expect(bodyText, `Failed on /tools/${slug}: rendered fallback text`).not.toContain(
        'الأداة المطلوبة غير متوفرة'
      );
      expect(bodyText, `Failed on /tools/${slug}: leaked legacy domain`).not.toContain(
        LEGACY_DEPRECATED_DOMAIN
      );
      for (const forbidden of FORBIDDEN_PERSONAL_NAME_VARIANTS) {
        expect(bodyText, `Failed on /tools/${slug}: leaked personal name`).not.toContain(forbidden);
      }

      expect(
        guard.consoleErrors.slice(prevConsoleErrs),
        `console.error on /tools/${slug}`
      ).toEqual([]);
      expect(guard.pageErrors.slice(prevPageErrs), `pageerror on /tools/${slug}`).toEqual([]);
      expect(
        guard.externalRequests.slice(prevExtReqs),
        `External request on /tools/${slug}`
      ).toEqual([]);
      expect(guard.serverErrors.slice(prevServerErrs), `HTTP 5xx on /tools/${slug}`).toEqual([]);
    }

    expect(
      hydrationWarnings,
      `Hydration warnings detected:\n${hydrationWarnings.join('\n')}`
    ).toEqual([]);
  } finally {
    page.off('console', consoleListener);
  }
}

test.describe('Tier 4 — Ri88 Tools 3.0 Media/Dev/PDPL Workloads & Exhaustive 159-Tool Sweep', () => {
  test('Workload 1 (audio-trimmer): synthetic 440Hz WAV -> waveform canvas -> trim/fade -> valid RIFF WAV & valid MP3', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'audio-trimmer');

    await area
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: 'tone-440hz.wav',
        mimeType: 'audio/wav',
        buffer: createSyntheticWavBuffer({
          durationSec: 1.0,
          frequencyHz: 440,
          sampleRate: 22050,
          channels: 1,
        }),
      });

    // Waveform canvas is wide & short (~600x80-120), so verify rectangular dimensions explicitly
    const waveformCanvas = area.locator('canvas').first();
    await expect(waveformCanvas).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(
        async () =>
          waveformCanvas.evaluate((el) => {
            if (!(el instanceof HTMLCanvasElement)) return false;
            const r = el.getBoundingClientRect();
            return el.width >= 150 && el.height >= 40 && r.width >= 150 && r.height >= 40;
          }),
        { timeout: 15_000, message: 'Expected rendered waveform canvas (width>=150, height>=40)' }
      )
      .toBe(true);

    // Adjust end time / fade subtly if visible numeric input exists
    const fadeInInput = area.getByLabel(/تلاشي الدخول|Fade In/i).first();
    if ((await fadeInInput.count()) > 0 && (await fadeInInput.isVisible())) {
      await fadeInInput.fill('0.1');
    }

    // Export WAV (prefers explicit download button; falls back to format toggle + generic download)
    const wavDl = await triggerFormatDownload(
      page,
      area,
      /(?:تحميل|تنزيل|تصدير|حفظ).*WAV/i,
      /^WAV$/i,
      25_000
    );
    const wavMeta = verifyWavBuffer(await readDownloadBuffer(wavDl));
    expect(wavMeta.riffHeader).toBe('RIFF');
    expect(wavMeta.waveHeader).toBe('WAVE');
    expect(wavMeta.audioFormat).toBe(1);
    expect(wavMeta.channels).toBeGreaterThanOrEqual(1);
    expect(wavMeta.sampleRate).toBeGreaterThanOrEqual(8000);
    expect(wavMeta.bitsPerSample).toBe(16);
    expect(wavMeta.dataByteLength).toBeGreaterThan(0);
    expect(wavMeta.isNonSilent).toBe(true);

    // Export MP3 (lazy @breezystack/lamejs)
    const mp3Dl = await triggerFormatDownload(
      page,
      area,
      /(?:تحميل|تنزيل|تصدير|حفظ).*MP3/i,
      /^MP3$/i,
      35_000
    );
    const mp3Meta = verifyMp3Buffer(await readDownloadBuffer(mp3Dl));
    expect(mp3Meta.byteLength).toBeGreaterThanOrEqual(256);
    expect(mp3Meta.hasMpegFrameSync).toBe(true);
    expect(mp3Meta.validFrameCount).toBeGreaterThanOrEqual(2);
    expect(mp3Meta.layer).toBe(3);
  });

  test('Workload 2 (video-to-gif): in-browser synthetic WebM -> valid GIF89a export & PNG frame extraction', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const area = await gotoTool(page, 'video-to-gif');

    const webmBuf = await generateSyntheticWebmInBrowser(page, {
      width: 160,
      height: 120,
      fps: 15,
      durationMs: 800,
    });

    await area
      .locator('input[type="file"]')
      .first()
      .setInputFiles({
        name: 'synthetic-clip.webm',
        mimeType: 'video/webm',
        buffer: webmBuf,
      });

    // Wait for HTMLVideoElement metadata & decoded frame (readyState >= 2, videoWidth > 0)
    await expect
      .poll(
        async () =>
          area
            .locator('video')
            .first()
            .evaluate((el) => {
              if (!(el instanceof HTMLVideoElement)) return false;
              return el.readyState >= 2 && el.videoWidth > 0 && el.videoHeight > 0;
            }),
        { timeout: 15_000, message: 'Expected loaded <video> preview element' }
      )
      .toBe(true);

    // Export GIF89a (2-step or direct via download-verb-scoped fallback regex)
    const explicitGifBtn = area
      .locator('button:not([role="tab"])')
      .filter({ hasText: /(?:إنشاء|تصدير|تحميل|تنزيل).*GIF/i })
      .first();
    const gifBtn =
      (await explicitGifBtn.count()) > 0 && (await explicitGifBtn.isVisible())
        ? explicitGifBtn
        : area
            .locator('button:not([role="tab"])')
            .filter({ hasText: /تحويل.*GIF/i })
            .last();
    await expect(gifBtn).toBeVisible();
    const gifDl = await clickAndCaptureDownload(
      page,
      area,
      gifBtn,
      /(?:تحميل|تنزيل|تصدير|حفظ).*GIF/i,
      45_000
    );
    const gifMeta = verifyGif89aBuffer(await readDownloadBuffer(gifDl));
    expect(gifMeta.version).toBe('GIF89a');
    expect(gifMeta.width).toBeGreaterThan(0);
    expect(gifMeta.height).toBeGreaterThan(0);
    expect(gifMeta.frameCount).toBeGreaterThanOrEqual(1);
    expect(gifMeta.hasTrailer).toBe(true);
    expect(gifMeta.byteLength).toBeGreaterThan(200);

    // Extract PNG frame
    const framesTab = area
      .getByRole('button', { name: /لقطات|إطارات|استخراج.*إطار|استخراج.*صورة|Frames/i })
      .or(area.getByRole('tab', { name: /لقطات|إطارات|Frames/i }))
      .first();
    if ((await framesTab.count()) > 0 && (await framesTab.isVisible())) {
      await framesTab.click();
    }

    const explicitFrameBtn = area
      .locator('button:not([role="tab"])')
      .filter({ hasText: /التقاط|حفظ.*لقطة|(?:تحميل|تنزيل|تصدير).*(?:PNG|لقطة|إطار)/i })
      .first();
    const frameBtn =
      (await explicitFrameBtn.count()) > 0 && (await explicitFrameBtn.isVisible())
        ? explicitFrameBtn
        : area
            .locator('button:not([role="tab"])')
            .filter({ hasText: /استخراج|إطار.*PNG/i })
            .last();
    await expect(frameBtn).toBeVisible();
    const frameDl = await clickAndCaptureDownload(
      page,
      area,
      frameBtn,
      /(?:تحميل|تنزيل|تصدير|حفظ).*(?:PNG|لقطة|إطار)/i,
      25_000
    );
    const pngMeta = verifyPngBuffer(await readDownloadBuffer(frameDl));
    expect(pngMeta.validSignature).toBe(true);
    expect(pngMeta.width).toBeGreaterThanOrEqual(100);
    expect(pngMeta.height).toBeGreaterThanOrEqual(80);
  });

  test('Workload 3 (dev-yaml-ts): 3-way JSON <-> YAML <-> TypeScript Interfaces (readonly & optional toggles + round-trip)', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'dev-yaml-ts');

    const sampleObj = {
      userId: 42,
      fullName: 'سارة العتيبي',
      active: true,
      tags: ['saudi', 'dev'],
      profile: { city: 'الرياض' },
    };

    const inputTextarea = area.locator('textarea:not([readonly])').first();
    await expect(inputTextarea).toBeVisible();
    await inputTextarea.fill(JSON.stringify(sampleObj, null, 2));

    // Step 1: JSON -> YAML
    const yamlTargetBtn = area
      .getByRole('button', { name: /JSON.*YAML|^YAML$/i })
      .or(area.getByRole('tab', { name: /JSON.*YAML|^YAML$/i }))
      .first();
    if ((await yamlTargetBtn.count()) > 0 && (await yamlTargetBtn.isVisible())) {
      await yamlTargetBtn.click();
    }

    await expect
      .poll(async () => {
        const out = await readOutputText(area);
        return (
          out.includes('userId: 42') &&
          out.includes('سارة العتيبي') &&
          out.includes('active: true') &&
          /city:\s*["']?الرياض["']?/.test(out)
        );
      })
      .toBe(true);

    // Step 2: JSON -> TypeScript Interfaces + readonly & optional toggles
    const tsTargetBtn = area
      .getByRole('button', { name: /TypeScript|\bTS\b/i })
      .or(area.getByRole('tab', { name: /TypeScript|\bTS\b/i }))
      .first();
    await expect(tsTargetBtn).toBeVisible();
    await tsTargetBtn.click();

    await expect
      .poll(async () => {
        const out = await readOutputText(area);
        return (
          /(?:interface|type)\s+\w+/.test(out) &&
          /userId\??\s*:\s*number/.test(out) &&
          /fullName\??\s*:\s*string/.test(out) &&
          /active\??\s*:\s*boolean/.test(out)
        );
      })
      .toBe(true);

    await toggleToolCheckbox(area, /readonly|للقراءة فقط/i, true);
    await expect
      .poll(async () => readOutputText(area))
      .toMatch(/readonly\s+userId/);

    await toggleToolCheckbox(area, /optional|اختياري|\?/i, true);
    await expect
      .poll(async () => readOutputText(area))
      .toMatch(/userId\?\s*:\s*number/);

    // Step 3: YAML -> JSON Round-Trip
    const yamlToJsonBtn = area
      .getByRole('button', { name: /YAML.*JSON|YAML\s*→\s*JSON/i })
      .or(area.getByRole('tab', { name: /YAML.*JSON/i }))
      .first();
    await expect(yamlToJsonBtn).toBeVisible();
    await yamlToJsonBtn.click();

    const cleanYaml = [
      'userId: 42',
      'fullName: سارة العتيبي',
      'active: true',
      'tags:',
      '  - saudi',
      '  - dev',
      'profile:',
      '  city: الرياض',
    ].join('\n');
    await inputTextarea.fill(cleanYaml);

    await expect
      .poll(async () => {
        const readonlyNodes = area.locator('textarea[readonly], pre, code');
        const texts = await readonlyNodes.evaluateAll((els) =>
          els.map((e) => (e instanceof HTMLTextAreaElement ? e.value : (e.textContent ?? '')))
        );
        for (const candidate of texts) {
          const trimmed = candidate.trim();
          if (!trimmed.startsWith('{')) continue;
          try {
            const parsed: unknown = JSON.parse(trimmed);
            return JSON.stringify(parsed) === JSON.stringify(sampleObj);
          } catch {
            // Continue polling until debounced conversion completes
          }
        }
        return false;
      })
      .toBe(true);
  });

  test('Workload 4 (ai-token-calc): mixed Arabic/English/Code tokens, Gemini/GPT/Claude cost comparison & monthly budget', async ({
    page,
  }) => {
    const area = await gotoTool(page, 'ai-token-calc');

    const promptInput = area.locator('textarea:not([readonly])').first();
    await expect(promptInput).toBeVisible();

    const basePrompt = [
      'اكتب خطة تقنية مفصلة لتطوير منصة أدوات عربية تعمل محلياً داخل المتصفح مع مراعاة الأداء والأمان.',
      'Include TypeScript types and clean error handling:',
      'export interface TokenEstimate { tokens: number; costUsd: number; }',
    ].join('\n');

    await promptInput.fill(basePrompt);

    await expect
      .poll(async () => {
        const text = normalizeDigits(await area.innerText());
        return (
          /Gemini/i.test(text) &&
          /GPT/i.test(text) &&
          /Claude/i.test(text) &&
          /\$\s*\d|\d+\.\d+/.test(text) &&
          !text.includes('NaN')
        );
      })
      .toBe(true);

    // Extract estimated token count while excluding static pricing denominators (e.g. /1M, لكل مليون, 1,000,000)
    const readPrimaryTokenCount = async (): Promise<number> => {
      const raw = normalizeDigits(await area.innerText());
      const cleaned = raw
        .replace(
          /(?:لكل|\/|per)\s*(?:1000000|1000|1\s*[mMkK]|مليون|ألف)\s*(?:رمز|توكن|tokens?)?/gi,
          ' '
        )
        .replace(/\b1000000\s*(?:رمز|توكن|tokens?)\b/gi, ' ');
      const tokenMatch =
        cleaned.match(/(\d+)\s*(?:رمز|توكن|tokens?)/i) ??
        cleaned.match(/(?:عدد الرموز|الرموز المقدرة|الرموز|Tokens?)[^\d]{0,20}(\d+)/i);
      if (tokenMatch) return Number.parseInt(tokenMatch[1], 10);
      const nums = (cleaned.match(/\b\d+\b/g) ?? [])
        .map((n) => Number.parseInt(n, 10))
        .filter((n) => n >= 10 && n < 10_000 && n !== 1000);
      return nums[0] ?? 0;
    };

    const baseTokens = await readPrimaryTokenCount();
    expect(baseTokens).toBeGreaterThan(10);

    // Doubling prompt must strictly increase estimated token count
    await promptInput.fill(`${basePrompt}\n${basePrompt}\n${basePrompt}`);
    await expect
      .poll(async () => readPrimaryTokenCount())
      .toBeGreaterThan(baseTokens);

    // Monthly budget input dynamically updates cost (assert visible unconditionally)
    const requestsInput = area
      .getByLabel(/طلبات|Requests|يومياً|شهرياً|المحادثات/i)
      .or(area.locator('input[type="number"]:not([readonly])'))
      .first();
    await expect(requestsInput).toBeVisible();
    const beforeBudgetText = normalizeDigits(await area.innerText());
    await requestsInput.fill('5000');
    await expect
      .poll(async () => normalizeDigits(await area.innerText()))
      .not.toBe(beforeBudgetText);
    expect(await area.innerText()).not.toContain('NaN');
  });

  test('Workload 5 (saudi-pdpl-policy): Art. 4 / SDAIA / Art. 29 cross-border clause & verified .md, .html, RTL .pdf exports', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const area = await gotoTool(page, 'saudi-pdpl-policy');

    const platformInput = area
      .getByLabel(/اسم المنصة|اسم الموقع|اسم الجهة|المنصة|المنشأة/i)
      .or(area.locator('input[type="text"]:not([readonly]), input:not([type]):not([readonly])'))
      .first();
    await expect(platformInput).toBeVisible();
    await platformInput.fill('منصة أفق التجارية');

    await toggleToolCheckbox(area, /خارج المملكة|عبر الحدود|المادة\s*29|نقل.*دولي/i, true);

    await expect
      .poll(async () => {
        const text = await area.innerText();
        return (
          text.includes('منصة أفق التجارية') &&
          /المادة\s*(?:الرابعة|4)|حقوق صاحب البيانات/.test(text) &&
          /سدايا|SDAIA|الهيئة السعودية للبيانات/.test(text) &&
          /المادة\s*29|خارج المملكة|عبر الحدود/.test(text)
        );
      })
      .toBe(true);

    // Export 1: Markdown (.md)
    const mdBtn = area
      .locator('button:not([role="tab"]), a[download]')
      .filter({ hasText: /(?:تحميل|تنزيل|تصدير|حفظ).*(?:Markdown|\.md)/i })
      .filter({ hasNotText: /نسخ/ })
      .first();
    await expect(mdBtn).toBeVisible();
    const [mdDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      mdBtn.click(),
    ]);
    const mdText = (await readDownloadBuffer(mdDl)).toString('utf8');
    expect(mdText).toContain('#');
    expect(mdText).toContain('منصة أفق التجارية');
    expect(mdText).toMatch(/سدايا|SDAIA|حماية البيانات/);

    // Export 2: HTML (.html)
    const htmlBtn = area
      .locator('button:not([role="tab"]), a[download]')
      .filter({ hasText: /(?:تحميل|تنزيل|تصدير|حفظ).*(?:HTML|\.html)/i })
      .filter({ hasNotText: /نسخ/ })
      .first();
    await expect(htmlBtn).toBeVisible();
    const [htmlDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 25_000 }),
      htmlBtn.click(),
    ]);
    const htmlText = (await readDownloadBuffer(htmlDl)).toString('utf8');
    expect(htmlText.toLowerCase()).toContain('<html');
    expect(htmlText).toContain('dir="rtl"');
    expect(htmlText).toContain('منصة أفق التجارية');
    expect(htmlText.toLowerCase()).not.toContain('<script');

    // Export 3: RTL PDF (.pdf)
    const pdfBtn = area
      .locator('button:not([role="tab"]), a[download]')
      .filter({ hasText: /(?:تحميل|تنزيل|تصدير|حفظ).*(?:PDF|\.pdf)/i })
      .filter({ hasNotText: /نسخ/ })
      .first();
    await expect(pdfBtn).toBeVisible();
    const [pdfDl] = await Promise.all([
      page.waitForEvent('download', { timeout: 30_000 }),
      pdfBtn.click(),
    ]);
    const pdfMeta = await inspectPdfBuffer(await readDownloadBuffer(pdfDl));
    expect(pdfMeta.header).toBe('%PDF-');
    expect(pdfMeta.pageCount).toBeGreaterThanOrEqual(1);
    expect(pdfMeta.byteLength).toBeGreaterThan(3_000);
  });

  test('Exhaustive 159-Slug SSR + 169-URL Sitemap + 5 Hub Studios Integrity Sweep', async ({
    request,
  }) => {
    test.setTimeout(120_000);
    expect(SURVIVING_SLUGS.length).toBe(159);
    expect(new Set(SURVIVING_SLUGS).size).toBe(159);

    // Verify sitemap 169 canonical URLs
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapXml = await sitemapRes.text();
    expect(sitemapXml).not.toContain(LEGACY_DEPRECATED_DOMAIN);
    const locs = Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
    expect(locs.length).toBe(169);
    for (const loc of locs) {
      expect(loc.startsWith('https://www.ri88.org')).toBe(true);
    }
    for (const studioRoute of HUB_STUDIO_ROUTES) {
      expect(locs).toContain(`https://www.ri88.org${studioRoute}`);
      const studioRes = await request.get(studioRoute);
      expect(studioRes.status(), `Studio route ${studioRoute} failed`).toBe(200);
    }
    for (const slug of SURVIVING_SLUGS) {
      expect(locs).toContain(`https://www.ri88.org/tools/${slug}`);
    }

    // Batch concurrent SSR verification across all 159 slugs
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
          expect(html, `/tools/${slug} missing BreadcrumbList JSON-LD`).toContain('BreadcrumbList');
          expect(html, `/tools/${slug} rendered fallback text`).not.toContain(
            'الأداة المطلوبة غير متوفرة'
          );
          expect(html, `/tools/${slug} leaked legacy domain`).not.toContain(
            LEGACY_DEPRECATED_DOMAIN
          );
          for (const forbidden of FORBIDDEN_PERSONAL_NAME_VARIANTS) {
            expect(html, `/tools/${slug} leaked forbidden personal name`).not.toContain(forbidden);
          }
        })
      );
    }
  });

  test('Live Browser Render Smoke Sweep — Batch 1/3 (Slugs 1–53 of 159): 0 console/hydration errors & 0 external requests', async ({
    page,
    guard,
  }) => {
    test.setTimeout(180_000);
    await runLiveBrowserSmokeBatch(page, guard, SURVIVING_SLUGS.slice(0, 53));
  });

  test('Live Browser Render Smoke Sweep — Batch 2/3 (Slugs 54–106 of 159): 0 console/hydration errors & 0 external requests', async ({
    page,
    guard,
  }) => {
    test.setTimeout(180_000);
    await runLiveBrowserSmokeBatch(page, guard, SURVIVING_SLUGS.slice(53, 106));
  });

  test('Live Browser Render Smoke Sweep — Batch 3/3 (Slugs 107–159 of 159): 0 console/hydration errors & 0 external requests', async ({
    page,
    guard,
  }) => {
    test.setTimeout(180_000);
    await runLiveBrowserSmokeBatch(page, guard, SURVIVING_SLUGS.slice(106, 159));
  });
});
