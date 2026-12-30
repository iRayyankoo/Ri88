import fs from 'node:fs/promises';
import {
  test as base,
  expect,
  type Download,
  type ElementHandle,
  type JSHandle,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import { decodeZatcaTlvSpec } from './fixtures';

const DEFAULT_PORT = 3188;
const parsedPort = Number.parseInt(process.env.E2E_PORT ?? String(DEFAULT_PORT), 10);
export const E2E_PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : DEFAULT_PORT;
const parsedMockPort = Number.parseInt(
  process.env.E2E_MOCK_PORT ?? String(E2E_PORT + 1),
  10
);
export const E2E_MOCK_PORT =
  Number.isFinite(parsedMockPort) && parsedMockPort > 0
    ? parsedMockPort
    : E2E_PORT + 1;
export const MOCK_ADMIN_ORIGIN = `http://127.0.0.1:${E2E_MOCK_PORT}`;

export interface GuardState {
  externalRequests: string[];
  consoleErrors: string[];
  pageErrors: string[];
  serverErrors: string[];
  allowServer503: boolean;
}

export interface E2EFixtures {
  guard: GuardState;
}

const ALLOWED_LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost']);

function isAdSenseOrDoubleClick(host: string): boolean {
  return (
    host === 'pagead2.googlesyndication.com' ||
    host.endsWith('.googlesyndication.com') ||
    host === 'googleads.g.doubleclick.net' ||
    host.endsWith('.doubleclick.net')
  );
}

function isGoogleFonts(host: string): boolean {
  return host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com';
}

export async function attachLocalOnlyNetworkFirewall(
  page: Page,
  guard: GuardState
): Promise<void> {
  await page.context().route('**/*', async (route: Route) => {
    const urlStr = route.request().url();
    if (
      urlStr.startsWith('data:') ||
      urlStr.startsWith('blob:') ||
      urlStr.startsWith('about:')
    ) {
      await route.continue();
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(urlStr);
    } catch {
      await route.abort('blockedbyclient');
      return;
    }

    if (ALLOWED_LOCAL_HOSTS.has(parsed.hostname)) {
      await route.continue();
      return;
    }

    if (isAdSenseOrDoubleClick(parsed.hostname)) {
      await route.fulfill({
        status: 204,
        contentType: 'application/javascript; charset=utf-8',
        body: '',
      });
      return;
    }

    if (isGoogleFonts(parsed.hostname)) {
      await route.fulfill({
        status: 200,
        contentType: 'text/css; charset=utf-8',
        body: '',
      });
      return;
    }

    guard.externalRequests.push(`${route.request().method()} ${urlStr}`);
    await route.abort('blockedbyclient');
  });

  page.on('pageerror', (err) => {
    guard.pageErrors.push(err.message || String(err));
  });

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (guard.allowServer503 && text.includes('503')) {
        return;
      }
      guard.consoleErrors.push(text);
    }
  });

  page.on('response', (res) => {
    const status = res.status();
    if (status >= 500) {
      if (guard.allowServer503 && status === 503) {
        return;
      }
      guard.serverErrors.push(`${status} ${res.url()}`);
    }
  });
}

export function ws(page: Page): Locator {
  return page.getByRole('region', { name: /مساحة عمل الأداة/ });
}

const NON_ICON_SVG_SELECTOR =
  'svg:not(button svg):not(a svg):not(.lucide):not([class*="lucide"])';

/** Wait for dynamic tool chunk (`ToolLoader`) to finish mounting inside workspace. */
export async function waitForToolReady(page: Page): Promise<Locator> {
  const area = ws(page);
  await expect(area, 'Expected tool workspace region to be visible').toBeVisible();
  await expect(
    area.getByText('جاري تحميل الأداة...'),
    'ToolLoader remained visible in tool workspace'
  ).toHaveCount(0, { timeout: 15_000 });
  return area;
}

/** Navigate to `/tools/<slug>`, assert HTTP 200, and wait for workspace + dynamic tool readiness. */
export async function gotoTool(page: Page, slug: string): Promise<Locator> {
  const res = await page.goto(`/tools/${slug}`, { waitUntil: 'networkidle' });
  expect(res?.status(), `Expected HTTP 200 on /tools/${slug}`).toBe(200);
  return waitForToolReady(page);
}

/**
 * Reads the primary rendered output element (`textarea[readonly]`, `input[readonly]`, `pre`, `output`)
 * when visible & non-empty (using `.value` for form controls), falling back cleanly to `area.innerText()`
 * without ever timing out on missing output elements.
 */
export async function readToolOutput(area: Locator): Promise<string> {
  const outEl = area.locator('textarea[readonly], input[readonly], pre, output').first();
  if ((await outEl.count()) > 0 && (await outEl.isVisible())) {
    const val = await outEl.evaluate((el) =>
      el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
        ? el.value
        : el.textContent ?? ''
    );
    if (val.trim()) return val;
  }
  return area.innerText();
}

/**
 * Reads visible workspace text PLUS `.value` of all `textarea[readonly]`/`input[readonly]`
 * and `textContent` of `pre, code, output` elements safely (zero timeout if absent).
 */
export async function readOutputText(area: Locator): Promise<string> {
  const [innerText, outputVals] = await Promise.all([
    area.innerText(),
    area
      .locator('textarea[readonly], input[readonly], pre, code, output')
      .evaluateAll((els) =>
        els
          .map((el) =>
            el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
              ? el.value
              : el.textContent ?? ''
          )
          .map((v) => v.trim())
          .filter(Boolean)
      ),
  ]);
  return [innerText, ...outputVals].filter(Boolean).join('\n');
}

/**
 * Reads visible workspace text PLUS `.value` of all non-checkbox/radio/file inputs & textareas.
 */
export async function readWorkspaceTextAndInputs(area: Locator): Promise<string> {
  const [innerText, inputVals] = await Promise.all([
    area.innerText(),
    area
      .locator(
        'input:not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea'
      )
      .evaluateAll((els) =>
        els
          .map((el) =>
            el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement ? el.value : ''
          )
          .map((v) => v.trim())
          .filter(Boolean)
      ),
  ]);
  return [innerText, ...inputVals].filter(Boolean).join('\n');
}

/**
 * Verifies a genuine QR visual (data/blob img, canvas, or non-button/non-link/non-Lucide SVG)
 * is rendered at >= `minSize x minSize` px, strictly excluding `<Star>`/`<Share2>` icons.
 */
export async function assertQrVisualRendered(area: Locator, minSize = 80): Promise<void> {
  const candidates = area.locator(
    `img[src^="data:image/"], img[src^="blob:"], canvas, ${NON_ICON_SVG_SELECTOR}`
  );
  await expect
    .poll(
      async () =>
        candidates.evaluateAll((els, min) => {
          return els.some((el) => {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            const rect = el.getBoundingClientRect();
            if (rect.width < min || rect.height < min) return false;
            if (el instanceof HTMLImageElement) {
              return el.complete && el.naturalWidth >= min && el.naturalHeight >= min;
            }
            if (el instanceof HTMLCanvasElement) {
              return el.width >= min && el.height >= min;
            }
            if (el instanceof SVGElement) {
              const cls = el.getAttribute('class') ?? '';
              if (
                el.closest('button') ||
                el.closest('a') ||
                el.classList.contains('lucide') ||
                cls.includes('lucide')
              ) {
                return false;
              }
              return true;
            }
            return false;
          });
        }, minSize),
      {
        message: `Expected a genuine QR visual (>= ${minSize}x${minSize}px) excluding button/Lucide icons`,
      }
    )
    .toBe(true);
}

/**
 * Verifies a genuine 1D Barcode visual is rendered (>= `minWidth` px wide with >= 5 bar primitives),
 * supporting `<img src="data:image/svg+xml,...">`, `<img src="data:image/png">`/`blob:`, `<canvas>`,
 * and inline non-icon `<svg>`, strictly excluding `<Star>` and Lucide button/link icons.
 */
export async function assertBarcodeVisualRendered(area: Locator, minWidth = 100): Promise<void> {
  const candidates = area.locator(
    `img[src^="data:image/svg+xml"], img[src^="data:image/png"], img[src^="blob:"], canvas, ${NON_ICON_SVG_SELECTOR}`
  );
  await expect
    .poll(
      async () =>
        candidates.evaluateAll((els, minW) => {
          return els.some((el) => {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            const rect = el.getBoundingClientRect();
            if (rect.width < minW || rect.height < 24) return false;
            if (el instanceof HTMLImageElement) {
              if (!el.complete || el.naturalWidth < minW) return false;
              if (el.src.startsWith('data:image/svg+xml')) {
                try {
                  const raw = el.src.includes(';base64,')
                    ? atob(el.src.split(';base64,')[1] ?? '')
                    : decodeURIComponent(el.src.slice(el.src.indexOf(',') + 1));
                  const rectMatches = raw.match(/<rect\b/gi) ?? [];
                  return /<svg\b/i.test(raw) && rectMatches.length >= 5;
                } catch {
                  return false;
                }
              }
              return true;
            }
            if (el instanceof SVGElement) {
              const cls = el.getAttribute('class') ?? '';
              if (
                el.closest('button') ||
                el.closest('a') ||
                el.classList.contains('lucide') ||
                cls.includes('lucide')
              ) {
                return false;
              }
              return el.querySelectorAll('rect, path').length >= 5;
            }
            if (el instanceof HTMLCanvasElement) {
              return el.width >= minW;
            }
            return false;
          });
        }, minWidth),
      {
        message: `Expected a genuine 1D Barcode visual (>= ${minWidth}px wide with bar primitives)`,
      }
    )
    .toBe(true);
}

/**
 * Extracts a spec-valid ZATCA Phase 1 Base64 TLV string from workspace text,
 * readonly inputs/textareas, and monospace/LTR containers, validated by `decodeZatcaTlvSpec()`.
 */
export async function extractZatcaBase64Tlv(
  area: Locator,
  expectedSeller?: string
): Promise<string | undefined> {
  const [combined, monoTokens] = await Promise.all([
    readOutputText(area),
    area
      .locator('code, pre, textarea[readonly], input[readonly], [class*="font-mono"], [dir="ltr"]')
      .evaluateAll((els) =>
        els
          .map((el) =>
            el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement
              ? el.value
              : el.textContent ?? ''
          )
          .map((v) => v.trim())
          .filter(Boolean)
      ),
  ]);

  const allText = [combined, ...monoTokens].join('\n');
  const tokens = Array.from(
    new Set(
      allText
        .split(/\s+/)
        .map((s) => s.trim())
        .filter((s) => /^[A-Za-z0-9+/=]{24,}$/.test(s))
    )
  );

  return tokens.find((token) => {
    try {
      const parsed = decodeZatcaTlvSpec(token);
      if (!parsed.has(1) || !parsed.has(2) || !parsed.has(4) || !parsed.has(5)) {
        return false;
      }
      if (expectedSeller && parsed.get(1)?.value !== expectedSeller) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  });
}

export async function readDownloadBuffer(download: {
  path(): Promise<string | null>;
}): Promise<Buffer> {
  const filePath = await download.path();
  expect(filePath, 'Expected Playwright download path to exist').toBeTruthy();
  return fs.readFile(filePath as string);
}

export const DEFAULT_DOWNLOAD_FALLBACK_REGEX = /تحميل|تنزيل|تحميل الكل|تنزيل الكل|تصدير.*ZIP/i;

const DOWNLOAD_BUTTON_EXCLUDE_REGEX =
  /مفضلة|نسخ الرابط|متابعة بأداة أخرى|إزالة الملف|حذف الملف|اختر|اسحب|رفع/;

const PIPELINE_BAR_SELECTOR = '[data-testid="pdf-pipeline-action-bar"], [data-pipeline-bar]';

const PIPELINE_TARGET_EXCLUDE_REGEX =
  /اختر أو اسحب|مفضلة|نسخ الرابط|تحميل|تنزيل|إزالة الملف|حذف الملف/;

const PIPELINE_BANNER_TEXT_REGEX =
  /(?:تم استلام|مستلم من|جاهز من|ملف جاهز من|تم تمرير|ملف وارد)/;

const PIPELINE_FILENAME_REGEX = /[A-Za-z0-9_\-\u0600-\u06FF]+\.pdf\b/i;

const PIPELINE_PAGE_SUMMARY_REGEX = /(?:•\s*\d+\s*صفح(?:ة|ات)|صفحة\s+\d+\s+من\s+\d+)/;

export const DEFAULT_ERROR_FEEDBACK_REGEX =
  /خطأ|غير صحيح|خاطئ|غير صالح|تالف|تعذّ?ر|فشل|فارغ|مطلوب|لا يمكن|غير مدعوم|يرجى إدخال|يرجى تحديد|يرجى رسم|لا توجد مناطق|لم يتم تحديد/i;

interface PreClickDownloadSnapshot {
  preExisting: Set<Element>;
  initialText: Map<Element, string>;
  seenDisabled: Set<Element>;
  clicked: Set<Element>;
  triggerSawDisabled: boolean;
  triggerReEnabledAt: number | null;
  observer: MutationObserver | null;
}

/**
 * Clicks a primary action button and captures a file download whether the tool
 * auto-downloads upon completion OR renders an explicit `<button>`/`<a>` Download control.
 *
 * Strictly ignores `div[role="button"]` dropzones, `<PdfPipelineActionBar>` target buttons,
 * page chrome, and stale pre-existing download buttons while processing is in flight.
 */
export async function clickAndCaptureDownload(
  page: Page,
  area: Locator,
  triggerBtn: Locator,
  fallbackDownloadRegex: RegExp = DEFAULT_DOWNLOAD_FALLBACK_REGEX,
  timeoutMs = 25_000
): Promise<Download> {
  let captured: Download | null = null;
  const onDownload = (dl: Download): void => {
    if (!captured) {
      captured = dl;
    }
  };
  page.on('download', onDownload);

  let triggerHandle: ElementHandle<SVGElement | HTMLElement> | null = null;
  let snapshotHandle: JSHandle<PreClickDownloadSnapshot> | null = null;

  try {
    const candidates = area
      .locator(
        'button:not([data-pipeline-target]):not([role="tab"]), a:not([data-pipeline-target]):not([role="tab"])'
      )
      .filter({ hasText: fallbackDownloadRegex })
      .filter({ hasNotText: DOWNLOAD_BUTTON_EXCLUDE_REGEX });

    triggerHandle = await triggerBtn.elementHandle();

    // Snapshot pre-existing matching download buttons BEFORE clicking triggerBtn
    const initialHandles = await candidates.elementHandles();
    try {
      snapshotHandle = await page.evaluateHandle(
        ({ els, orig, pipelineSel }): PreClickDownloadSnapshot => {
          const preExisting = new Set<Element>();
          const initialText = new Map<Element, string>();
          const seenDisabled = new Set<Element>();
          for (const el of els) {
            if (!(el instanceof Element)) continue;
            if (el.closest(pipelineSel)) continue;
            preExisting.add(el);
            initialText.set(el, (el.textContent ?? '').trim());
            const disabled =
              (el instanceof HTMLButtonElement && el.disabled) ||
              el.hasAttribute('disabled') ||
              el.getAttribute('aria-disabled') === 'true';
            if (disabled) {
              seenDisabled.add(el);
            }
          }
          const snap: PreClickDownloadSnapshot = {
            preExisting,
            initialText,
            seenDisabled,
            clicked: new Set<Element>(),
            triggerSawDisabled: false,
            triggerReEnabledAt: null,
            observer: null,
          };
          if (orig instanceof Element) {
            const isElementDisabled = (): boolean =>
              (orig instanceof HTMLButtonElement && orig.disabled) ||
              orig.hasAttribute('disabled') ||
              orig.getAttribute('aria-disabled') === 'true';
            const observer = new MutationObserver((mutations) => {
              const nowDisabled = isElementDisabled();
              const sawDisabledMutation = mutations.some(
                (m) =>
                  (m.attributeName === 'disabled' && (m.oldValue !== null || nowDisabled)) ||
                  (m.attributeName === 'aria-disabled' && (m.oldValue === 'true' || nowDisabled))
              );
              if (nowDisabled || sawDisabledMutation) {
                snap.triggerSawDisabled = true;
              }
              if (nowDisabled) {
                snap.triggerReEnabledAt = null;
              } else if (snap.triggerSawDisabled && snap.triggerReEnabledAt === null) {
                snap.triggerReEnabledAt = Date.now();
              }
            });
            observer.observe(orig, {
              attributes: true,
              attributeFilter: ['disabled', 'aria-disabled'],
              attributeOldValue: true,
            });
            snap.observer = observer;
          }
          return snap;
        },
        { els: initialHandles, orig: triggerHandle, pipelineSel: PIPELINE_BAR_SELECTOR }
      );
    } finally {
      await Promise.all(initialHandles.map((h) => h.dispose().catch(() => {})));
    }

    await triggerBtn.click();
    const clickedAt = Date.now();

    const deadline = Date.now() + timeoutMs;
    let triggerSawDisabled = false;
    let triggerReEnabledAt: number | null = null;

    while (Date.now() < deadline) {
      if (captured) {
        return captured;
      }

      const triggerState = await page
        .evaluate(
          ({ snap, orig }) => {
            const domDisabled =
              orig instanceof Element &&
              ((orig instanceof HTMLButtonElement && orig.disabled) ||
                orig.hasAttribute('disabled') ||
                orig.getAttribute('aria-disabled') === 'true');
            if (domDisabled) {
              snap.triggerSawDisabled = true;
              snap.triggerReEnabledAt = null;
            } else if (snap.triggerSawDisabled && snap.triggerReEnabledAt === null) {
              snap.triggerReEnabledAt = Date.now();
            }
            return {
              sawDisabled: snap.triggerSawDisabled,
              reEnabledElapsedMs:
                snap.triggerReEnabledAt !== null
                  ? Math.max(0, Date.now() - snap.triggerReEnabledAt)
                  : null,
              domDisabled,
            };
          },
          { snap: snapshotHandle, orig: triggerHandle }
        )
        .catch(() => ({ sawDisabled: false, reEnabledElapsedMs: null, domDisabled: false }));

      const locatorDisabled =
        (await triggerBtn.count().catch(() => 0)) > 0
          ? await triggerBtn.isDisabled({ timeout: 150 }).catch(() => false)
          : false;
      const triggerIsDisabled = locatorDisabled || triggerState.domDisabled;
      if (triggerIsDisabled) {
        triggerSawDisabled = true;
        triggerReEnabledAt = null;
      } else {
        if (triggerState.sawDisabled) {
          triggerSawDisabled = true;
        }
        if (triggerSawDisabled && triggerReEnabledAt === null) {
          triggerReEnabledAt = Date.now();
        }
      }

      const reEnabledSettled =
        triggerSawDisabled &&
        !triggerIsDisabled &&
        ((triggerState.reEnabledElapsedMs !== null && triggerState.reEnabledElapsedMs >= 500) ||
          (triggerReEnabledAt !== null && Date.now() - triggerReEnabledAt >= 500));

      const noDisableSettled =
        !triggerSawDisabled && !triggerIsDisabled && Date.now() - clickedAt >= 2_000;

      const allowReusedUnchangedFallback = reEnabledSettled || noDisableSettled;

      // Update disabled state tracking for pre-existing buttons and inspect live candidates
      const count = await candidates.count();
      let candidateToClick: {
        locator: Locator;
        handle: ElementHandle<SVGElement | HTMLElement>;
      } | null = null;

      for (let i = 0; i < count; i += 1) {
        if (captured) {
          return captured;
        }
        const cand = candidates.nth(i);
        const visible = await cand.isVisible().catch(() => false);
        if (!visible) continue;

        const enabled = await cand.isEnabled({ timeout: 150 }).catch(() => false);
        const candHandle = await cand.elementHandle({ timeout: 150 }).catch(() => null);
        if (!candHandle) continue;

        try {
          const decision = await page.evaluate(
            ({
              el,
              orig,
              snap,
              pipelineSel,
              isEnabledNow,
              allowUnchanged,
            }): 'click' | 'skip' => {
              if (orig && el === orig) return 'skip';
              if (el.closest(pipelineSel)) return 'skip';
              const titleOrLabel = `${el.getAttribute('title') ?? ''} ${el.getAttribute('aria-label') ?? ''}`;
              if (/إزالة الملف|حذف الملف/.test(titleOrLabel)) return 'skip';

              if (!isEnabledNow) {
                if (snap.preExisting.has(el)) {
                  snap.seenDisabled.add(el);
                }
                return 'skip';
              }

              if (snap.clicked.has(el)) return 'skip';

              const isNewNode = !snap.preExisting.has(el);
              const transitionedEnabled = snap.seenDisabled.has(el);
              const textChanged =
                snap.preExisting.has(el) &&
                (el.textContent ?? '').trim() !== (snap.initialText.get(el) ?? '');

              if (isNewNode || transitionedEnabled || textChanged || allowUnchanged) {
                return 'click';
              }
              return 'skip';
            },
            {
              el: candHandle,
              orig: triggerHandle,
              snap: snapshotHandle,
              pipelineSel: PIPELINE_BAR_SELECTOR,
              isEnabledNow: enabled,
              allowUnchanged: allowReusedUnchangedFallback,
            }
          );

          if (decision === 'click') {
            candidateToClick = { locator: cand, handle: candHandle };
            break;
          }
          await candHandle.dispose().catch(() => {});
        } catch {
          await candHandle.dispose().catch(() => {});
        }
      }

      if (candidateToClick) {
        try {
          // Give auto-download a brief settle window before clicking an explicit download button
          await page.waitForTimeout(450);
          if (captured) {
            return captured;
          }
          await page.evaluate(
            ({ el, snap }) => {
              snap.clicked.add(el);
            },
            { el: candidateToClick.handle, snap: snapshotHandle }
          );
          if (
            !captured &&
            (await candidateToClick.locator.isVisible().catch(() => false)) &&
            (await candidateToClick.locator.isEnabled({ timeout: 150 }).catch(() => false))
          ) {
            await candidateToClick.locator.click({ timeout: 2_500 }).catch(() => {});
          }
        } finally {
          await candidateToClick.handle.dispose().catch(() => {});
        }
      }

      await page.waitForTimeout(200);
    }

    if (captured) {
      return captured;
    }
    throw new Error(
      `Timed out after ${timeoutMs}ms waiting for file download (fallback regex: ${fallbackDownloadRegex})`
    );
  } finally {
    page.off('download', onDownload);
    if (triggerHandle) {
      await triggerHandle.dispose().catch(() => {});
    }
    if (snapshotHandle) {
      await page
        .evaluate((snap) => {
          snap.observer?.disconnect();
          snap.observer = null;
        }, snapshotHandle)
        .catch(() => {});
      await snapshotHandle.dispose().catch(() => {});
    }
  }
}

/**
 * Waits for a `<canvas>` locator to become visible and have rendered non-trivial dimensions.
 */
export async function waitForCanvasReady(
  locator: Locator,
  minSize = 100,
  timeoutMs = 20_000
): Promise<void> {
  await expect(locator, 'Expected canvas element to be visible').toBeVisible({
    timeout: timeoutMs,
  });
  await expect
    .poll(
      async () =>
        locator.evaluate((el, min) => {
          if (!(el instanceof HTMLCanvasElement)) return false;
          const style = window.getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return false;
          const rect = el.getBoundingClientRect();
          return (
            el.width >= min &&
            el.height >= min &&
            rect.width >= Math.min(min, 60) &&
            rect.height >= Math.min(min, 60)
          );
        }, minSize),
      {
        timeout: timeoutMs,
        message: `Expected canvas dimensions to be >= ${minSize}x${minSize}px`,
      }
    )
    .toBe(true);
}

/**
 * Waits for a visual page/diff preview rendered either via `<canvas>` or `<img src="data:image/...">` / `blob:`.
 */
export async function waitForVisualPreviewReady(
  area: Locator,
  minSize = 100,
  timeoutMs = 25_000
): Promise<void> {
  await expect
    .poll(
      async () =>
        area.evaluate((root, min) => {
          const canvases = Array.from(root.querySelectorAll('canvas'));
          for (const el of canvases) {
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            const rect = el.getBoundingClientRect();
            if (
              el.width >= min &&
              el.height >= min &&
              rect.width >= Math.min(min, 60) &&
              rect.height >= Math.min(min, 60)
            ) {
              return true;
            }
          }
          const imgs = Array.from(
            root.querySelectorAll('img[src^="data:image/"], img[src^="blob:"]')
          );
          for (const img of imgs) {
            if (!(img instanceof HTMLImageElement)) continue;
            const style = window.getComputedStyle(img);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            const rect = img.getBoundingClientRect();
            if (
              img.complete &&
              img.naturalWidth >= min &&
              img.naturalHeight >= min &&
              rect.width >= Math.min(min, 60) &&
              rect.height >= Math.min(min, 60)
            ) {
              return true;
            }
          }
          return false;
        }, minSize),
      {
        timeout: timeoutMs,
        message: `Expected visual preview (<canvas> or rendered <img>) with dimensions >= ${minSize}x${minSize}px`,
      }
    )
    .toBe(true);
}

export interface CanvasBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Centers a `<canvas>` inside the viewport synchronously before reading `boundingBox()`,
 * ensuring raw viewport `page.mouse.*` coordinates land cleanly on-screen.
 */
export async function getCenteredCanvasBox(
  canvas: Locator,
  minWidth = 50,
  minHeight = 50
): Promise<CanvasBox> {
  await expect(
    canvas,
    'Expected target <canvas> to be visible before centering and reading boundingBox()'
  ).toBeVisible();

  await canvas.evaluate((el) => {
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
  });
  await canvas.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  );

  const box = await canvas.boundingBox();
  expect(box, 'Expected non-null boundingBox() for centered <canvas>').not.toBeNull();
  const resolved = box as CanvasBox;
  expect(
    resolved.width,
    `Expected centered <canvas> width >= ${minWidth}px (got ${resolved.width})`
  ).toBeGreaterThanOrEqual(minWidth);
  expect(
    resolved.height,
    `Expected centered <canvas> height >= ${minHeight}px (got ${resolved.height})`
  ).toBeGreaterThanOrEqual(minHeight);
  return resolved;
}

/**
 * Toggles a genuine checkbox (`ToolCheckbox`, native `<input type="checkbox">`,
 * `role="checkbox"`, `role="switch"`, or `button[aria-pressed]`) matching `labelRegex`
 * and strictly verifies the resulting state change (never silently returning `true`).
 */
export async function toggleToolCheckbox(
  area: Locator,
  labelRegex: RegExp,
  desiredState?: boolean
): Promise<boolean> {
  // 1. <label> controlling an actual <input type="checkbox"> (both wrapped ToolCheckbox and htmlFor)
  const labels = area.locator('label').filter({ hasText: labelRegex });
  const labelCount = await labels.count();
  for (let i = 0; i < labelCount; i += 1) {
    const label = labels.nth(i);
    if (!(await label.isVisible().catch(() => false))) continue;

    const checkboxInfo = await label.evaluate((el) => {
      if (!(el instanceof HTMLLabelElement)) return null;
      const ctrl = el.control ?? el.querySelector('input[type="checkbox"]');
      if (ctrl instanceof HTMLInputElement && ctrl.type === 'checkbox') {
        return { checked: ctrl.checked };
      }
      return null;
    });

    if (checkboxInfo !== null) {
      const current = checkboxInfo.checked;
      if (desiredState !== undefined && current === desiredState) {
        return current;
      }
      const target = desiredState ?? !current;
      await label.click();
      await expect
        .poll(
          async () =>
            label.evaluate((el) => {
              if (!(el instanceof HTMLLabelElement)) return null;
              const ctrl = el.control ?? el.querySelector('input[type="checkbox"]');
              return ctrl instanceof HTMLInputElement && ctrl.type === 'checkbox'
                ? ctrl.checked
                : null;
            }),
          {
            message: `Expected checkbox label matching ${labelRegex} to become ${String(target)}`,
          }
        )
        .toBe(target);
      return target;
    }
  }

  // 2. Native/ARIA checkbox, switch, or aria-pressed toggle button
  const toggleLocator = area
    .locator('[role="checkbox"], [role="switch"], button[aria-pressed]')
    .filter({ hasText: labelRegex })
    .or(area.getByRole('checkbox', { name: labelRegex }))
    .or(area.getByRole('switch', { name: labelRegex }))
    .first();

  await expect(
    toggleLocator,
    `Expected a real checkbox, switch, or aria-pressed toggle matching ${labelRegex}`
  ).toBeVisible();

  const readToggleState = async (): Promise<boolean | null> =>
    toggleLocator.evaluate((el) => {
      if (el instanceof HTMLInputElement && el.type === 'checkbox') {
        return el.checked;
      }
      const ariaChecked = el.getAttribute('aria-checked');
      if (ariaChecked === 'true' || ariaChecked === 'false') {
        return ariaChecked === 'true';
      }
      const ariaPressed = el.getAttribute('aria-pressed');
      if (ariaPressed === 'true' || ariaPressed === 'false') {
        return ariaPressed === 'true';
      }
      return null;
    });

  const current = await readToggleState();
  expect(
    current,
    `Expected toggle matching ${labelRegex} to expose checked, aria-checked, or aria-pressed state`
  ).not.toBeNull();

  if (desiredState !== undefined && current === desiredState) {
    return current as boolean;
  }

  const target = desiredState ?? !(current as boolean);
  await toggleLocator.click();
  await expect
    .poll(readToggleState, {
      message: `Expected toggle matching ${labelRegex} to become ${String(target)}`,
    })
    .toBe(target);
  return target;
}

const GLOBAL_ERROR_SURFACE_SELECTOR = [
  '[data-sonner-toast]:not([data-type="success"]):not([data-type="loading"]):not([data-removed="true"])',
  '[role="alert"]',
  '[aria-live="assertive"]',
].join(', ');

const INLINE_ERROR_SURFACE_SELECTOR = [
  '[data-testid*="error"]',
  '[data-error]',
  '.text-red-500',
  '.text-red-600',
  '.text-red-400',
  '.text-rose-500',
  '.text-rose-600',
  '.text-destructive',
].join(', ');

function subtractMultiset(current: string[], before: string[]): string[] {
  if (before.length === 0) return current;
  const counts = new Map<string, number>();
  for (const item of before) {
    counts.set(item, (counts.get(item) ?? 0) + 1);
  }
  const delta: string[] = [];
  for (const item of current) {
    const remaining = counts.get(item) ?? 0;
    if (remaining > 0) {
      counts.set(item, remaining - 1);
    } else {
      delta.push(item);
    }
  }
  return delta;
}

/**
 * Collects visible text exclusively from genuine error/feedback surfaces:
 * active error/warning Sonner toasts, ARIA alert/assertive regions, and non-interactive
 * inline error nodes inside `area`. NEVER reads full static `area.innerText()`.
 */
export async function collectErrorFeedbackTexts(
  page: Page,
  area: Locator
): Promise<string[]> {
  const [globalTexts, inlineTexts] = await Promise.all([
    page
      .locator(GLOBAL_ERROR_SURFACE_SELECTOR)
      .evaluateAll((els) =>
        els
          .filter((el) => {
            const style = window.getComputedStyle(el);
            if (
              style.display === 'none' ||
              style.visibility === 'hidden' ||
              Number.parseFloat(style.opacity || '1') <= 0
            ) {
              return false;
            }
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          })
          .map((el) => (el.textContent ?? '').trim())
          .filter(Boolean)
      )
      .catch(() => [] as string[]),
    area
      .locator(INLINE_ERROR_SURFACE_SELECTOR)
      .evaluateAll((els) =>
        els
          .filter((el) => {
            if (el.closest('button, a')) return false;
            const style = window.getComputedStyle(el);
            if (
              style.display === 'none' ||
              style.visibility === 'hidden' ||
              Number.parseFloat(style.opacity || '1') <= 0
            ) {
              return false;
            }
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          })
          .map((el) => (el.textContent ?? '').trim())
          .filter(Boolean)
      )
      .catch(() => [] as string[]),
  ]);

  return [...globalTexts, ...inlineTexts];
}

export interface AssertErrorFeedbackOptions {
  /** Pre-action snapshot from `collectErrorFeedbackTexts(page, area)` to match only newly rendered errors. */
  beforeErrorTexts?: string[];
  /** Optional pre-action `area.innerText()` snapshot to also include strictly newly-added lines in `area`. */
  beforeAreaText?: string;
  timeoutMs?: number;
}

/**
 * Verifies unambiguous Arabic error feedback appears in genuine error/feedback surfaces
 * (or strictly newly-added delta lines if `opts.beforeAreaText` is supplied).
 * NEVER matches against static workspace `area.innerText()`.
 */
export async function assertErrorFeedback(
  page: Page,
  area: Locator,
  expectedRegex: RegExp = DEFAULT_ERROR_FEEDBACK_REGEX,
  opts: AssertErrorFeedbackOptions = {}
): Promise<void> {
  const beforeErrors = opts.beforeErrorTexts ?? [];
  const beforeAreaLines =
    opts.beforeAreaText !== undefined
      ? opts.beforeAreaText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
      : null;

  await expect
    .poll(
      async () => {
        const currentErrors = await collectErrorFeedbackTexts(page, area);
        const activeErrors = subtractMultiset(currentErrors, beforeErrors);

        if (beforeAreaLines !== null) {
          const afterAreaText = await area.innerText().catch(() => '');
          const afterAreaLines = afterAreaText
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean);
          const addedLines = subtractMultiset(afterAreaLines, beforeAreaLines);
          return [...activeErrors, ...addedLines].join('\n');
        }

        return activeErrors.join('\n');
      },
      {
        timeout: opts.timeoutMs ?? 12_000,
        message: `Expected visible Arabic error feedback on genuine error surfaces matching ${expectedRegex}`,
      }
    )
    .toMatch(expectedRegex);
}

/**
 * Triggers the Stirling-style «متابعة بأداة أخرى» pipeline action bar to hand off the
 * staged in-memory PDF to `targetSlug` via Next.js client navigation with zero re-upload,
 * then strictly verifies non-vacuous auto-load inside the destination tool.
 */
export async function triggerPipelineTo(
  page: Page,
  area: Locator,
  targetSlug: string,
  targetLabelRegex: RegExp
): Promise<Locator> {
  const pipelineHeading = area.getByText(/متابعة بأداة أخرى/).first();
  await expect(
    pipelineHeading,
    `Expected «متابعة بأداة أخرى» pipeline bar before navigating to ${targetSlug}`
  ).toBeVisible({ timeout: 20_000 });

  const tryClickTarget = async (scope: Locator): Promise<boolean> => {
    const byAttr = scope
      .locator(`a[href="/tools/${targetSlug}"], [data-pipeline-target="${targetSlug}"]`)
      .first();
    if ((await byAttr.count()) > 0 && (await byAttr.isVisible().catch(() => false))) {
      await byAttr.click();
      return true;
    }

    const byBtn = scope
      .locator(
        'button:not([title*="إزالة الملف"]):not([title*="حذف الملف"]):not([aria-label*="إزالة الملف"]):not([aria-label*="حذف الملف"]), a'
      )
      .filter({ hasText: targetLabelRegex })
      .filter({ hasNotText: PIPELINE_TARGET_EXCLUDE_REGEX })
      .first();
    if ((await byBtn.count()) > 0 && (await byBtn.isVisible().catch(() => false))) {
      await byBtn.click();
      return true;
    }
    return false;
  };

  // Prefer explicit pipeline bar container; fallback requires interactive descendants so it NEVER selects the empty heading <div>
  const explicitBar = area.locator(PIPELINE_BAR_SELECTOR).last();
  const pipelineContainer =
    (await explicitBar.count()) > 0
      ? explicitBar
      : area
          .locator('div, section, aside')
          .filter({ hasText: /متابعة بأداة أخرى/ })
          .filter({ has: page.locator('button, a, select') })
          .last();

  let clicked = await tryClickTarget(pipelineContainer);

  if (!clicked) {
    // Check for a <select> containing <option value="targetSlug"> inside pipelineContainer (then area)
    const selectInBar = pipelineContainer
      .locator('select')
      .filter({ has: page.locator(`option[value="${targetSlug}"]`) })
      .first();
    const selectInArea = area
      .locator('select')
      .filter({ has: page.locator(`option[value="${targetSlug}"]`) })
      .first();
    const selectEl = (await selectInBar.count()) > 0 ? selectInBar : selectInArea;

    if ((await selectEl.count()) > 0) {
      await selectEl.selectOption(targetSlug);
      // PdfPipelineActionBar triggers router.push immediately onChange; only click an explicit Go button if still on old URL
      if (!page.url().includes(`/tools/${targetSlug}`)) {
        const goBtn = pipelineContainer
          .locator('button:not([data-pipeline-target])')
          .filter({ hasText: /متابعة|انتقال|فتح|تطبيق/ })
          .filter({ hasNotText: PIPELINE_TARGET_EXCLUDE_REGEX })
          .first();
        if ((await goBtn.count().catch(() => 0)) > 0 && (await goBtn.isVisible().catch(() => false))) {
          await goBtn.click().catch(() => {});
        }
      }
      clicked = true;
    }
  }

  if (!clicked) {
    // Check for an overflow / "more tools" toggle inside the pipeline bar (then area)
    const moreInBar = pipelineContainer
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /المزيد|كل الأدوات|أداة أخرى|أدوات أخرى|عرض الكل/ })
      .filter({ hasNotText: PIPELINE_TARGET_EXCLUDE_REGEX })
      .first();
    const moreInArea = area
      .locator('button:not([data-pipeline-target])')
      .filter({ hasText: /المزيد|كل الأدوات|أداة أخرى|أدوات أخرى|عرض الكل/ })
      .filter({ hasNotText: PIPELINE_TARGET_EXCLUDE_REGEX })
      .first();
    const moreBtn = (await moreInBar.count()) > 0 ? moreInBar : moreInArea;

    if ((await moreBtn.count()) > 0 && (await moreBtn.isVisible().catch(() => false))) {
      await moreBtn.click();
      clicked = (await tryClickTarget(pipelineContainer)) || (await tryClickTarget(area));
    }
  }

  if (!clicked) {
    clicked = await tryClickTarget(area);
  }

  expect(
    clicked,
    `Could not locate pipeline target "${targetSlug}" (${targetLabelRegex}) inside «متابعة بأداة أخرى»`
  ).toBe(true);

  await page.waitForURL(`**/tools/${targetSlug}`, { timeout: 25_000 });
  const nextArea = await waitForToolReady(page);

  // Strictly verify staged PDF auto-loaded in the target tool with ZERO re-upload (no bare صفح/صفحات/ملف/متابعة)
  await expect
    .poll(
      async () => {
        const hasIncomingBannerEl = await nextArea
          .locator('[data-testid="pdf-pipeline-incoming-banner"]')
          .isVisible()
          .catch(() => false);
        if (hasIncomingBannerEl) return true;

        const hasClearFileBtn =
          (await nextArea.locator('button[title="إزالة الملف"]').count().catch(() => 0)) > 0;
        if (hasClearFileBtn) return true;

        const text = await nextArea.innerText().catch(() => '');
        return (
          PIPELINE_BANNER_TEXT_REGEX.test(text) ||
          PIPELINE_FILENAME_REGEX.test(text) ||
          PIPELINE_PAGE_SUMMARY_REGEX.test(text)
        );
      },
      {
        timeout: 15_000,
        message: `Expected staged PDF to auto-load inside /tools/${targetSlug} without manual re-upload`,
      }
    )
    .toBe(true);

  return nextArea;
}

export async function setMockAdminState(patch: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${MOCK_ADMIN_ORIGIN}/__test/state`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    throw new Error(`Failed to set mock admin state: HTTP ${res.status}`);
  }
}

export async function resetMockAdminState(): Promise<void> {
  const res = await fetch(`${MOCK_ADMIN_ORIGIN}/__test/reset`, {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(`Failed to reset mock admin state: HTTP ${res.status}`);
  }
}

export const test = base.extend<E2EFixtures>({
  guard: [
    async ({ page }, use) => {
      const guard: GuardState = {
        externalRequests: [],
        consoleErrors: [],
        pageErrors: [],
        serverErrors: [],
        allowServer503: false,
      };

      await attachLocalOnlyNetworkFirewall(page, guard);
      await use(guard);

      expect(
        guard.externalRequests,
        `Unexpected external network requests detected:\n${guard.externalRequests.join('\n')}`
      ).toEqual([]);
      expect(
        guard.pageErrors,
        `Uncaught pageerror(s) detected:\n${guard.pageErrors.join('\n')}`
      ).toEqual([]);
      expect(
        guard.consoleErrors,
        `console.error(s) detected:\n${guard.consoleErrors.join('\n')}`
      ).toEqual([]);
      expect(
        guard.serverErrors,
        `HTTP 5xx response(s) detected:\n${guard.serverErrors.join('\n')}`
      ).toEqual([]);
    },
    { auto: true },
  ],
});

export async function installClipboardCapture(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const win = window as unknown as { __ri88ClipboardHistory?: string[] };
    win.__ri88ClipboardHistory = [];
    const record = (text: string): void => {
      win.__ri88ClipboardHistory?.push(String(text));
    };
    const stub = {
      writeText: async (text: string): Promise<void> => {
        record(text);
      },
      readText: async (): Promise<string> => {
        const list = win.__ri88ClipboardHistory ?? [];
        return list.length > 0 ? list[list.length - 1] : '';
      },
    };
    try {
      Object.defineProperty(navigator, 'clipboard', {
        value: stub,
        configurable: true,
      });
    } catch {
      if (navigator.clipboard) {
        navigator.clipboard.writeText = stub.writeText;
      }
    }
    const origExecCommand = document.execCommand?.bind(document);
    if (origExecCommand) {
      document.execCommand = (cmd: string, showUI?: boolean, value?: string): boolean => {
        if (cmd.toLowerCase() === 'copy') {
          const active = document.activeElement;
          const sel = window.getSelection()?.toString() ?? '';
          const val =
            active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement
              ? active.value
              : sel;
          if (val) record(val);
        }
        return origExecCommand(cmd, showUI, value);
      };
    }
  });
}

export async function readCapturedClipboard(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const win = window as unknown as { __ri88ClipboardHistory?: string[] };
    return [...(win.__ri88ClipboardHistory ?? [])];
  });
}

export async function assertRechartsSvgRendered(
  area: Locator,
  minWidth = 100,
  minHeight = 80,
  timeoutMs = 15_000
): Promise<void> {
  await expect
    .poll(
      async () =>
        area.evaluate(
          (root, { minW, minH }) => {
            const svgs = Array.from(
              root.querySelectorAll(
                'svg.recharts-surface, .recharts-wrapper svg, .recharts-responsive-container svg'
              )
            );
            return svgs.some((el) => {
              if (!(el instanceof SVGElement)) return false;
              if (el.closest('button') || el.closest('a')) return false;
              const cls = el.getAttribute('class') ?? '';
              if (cls.includes('lucide')) return false;
              const style = window.getComputedStyle(el);
              if (style.display === 'none' || style.visibility === 'hidden') return false;
              const rect = el.getBoundingClientRect();
              if (rect.width <= minW || rect.height <= minH) return false;
              return el.querySelectorAll('path, rect, circle, polygon, line').length >= 1;
            });
          },
          { minW: minWidth, minH: minHeight }
        ),
      {
        timeout: timeoutMs,
        message: `Expected rendered Recharts <svg> with width > ${minWidth}px and height > ${minHeight}px`,
      }
    )
    .toBe(true);
}

export async function generateSyntheticWebmInBrowser(
  page: Page,
  opts: { width?: number; height?: number; fps?: number; durationMs?: number } = {}
): Promise<Buffer> {
  const width = opts.width ?? 160;
  const height = opts.height ?? 120;
  const fps = opts.fps ?? 15;
  const durationMs = opts.durationMs ?? 800;

  const bytes = await page.evaluate(
    async ({ w, h, frameRate, durMs }) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('2D canvas context unavailable');

      const mimeCandidates = [
        'video/webm;codecs=vp8',
        'video/webm;codecs=vp9',
        'video/webm',
      ];
      const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
      const stream = canvas.captureStream(frameRate);
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 250_000 })
        : new MediaRecorder(stream);

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
        recorder.onerror = () => reject(new Error('MediaRecorder failed'));
      });

      let frame = 0;
      const drawFrame = (): void => {
        ctx.fillStyle = frame % 2 === 0 ? '#0D9488' : '#1E40AF';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#F59E0B';
        const x = (frame * 12) % Math.max(1, w - 40);
        ctx.fillRect(x, Math.floor(h / 3), 40, 40);
        frame += 1;
      };

      drawFrame();
      recorder.start(100);
      const intervalId = window.setInterval(drawFrame, Math.round(1000 / frameRate));
      await new Promise((r) => window.setTimeout(r, durMs));
      window.clearInterval(intervalId);
      recorder.stop();
      for (const track of stream.getTracks()) track.stop();

      const blob = await done;
      const arr = new Uint8Array(await blob.arrayBuffer());
      return Array.from(arr);
    },
    { w: width, h: height, frameRate: fps, durMs: durationMs }
  );

  const buf = Buffer.from(bytes);
  expect(buf.length, 'Expected non-empty synthetic WebM video buffer').toBeGreaterThan(500);
  expect(buf.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))).toBe(true);
  return buf;
}

export async function assertZeroHorizontalOverflow(page: Page, label?: string): Promise<void> {
  const dims = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(
    dims.scrollWidth,
    `Horizontal overflow${label ? ` (${label})` : ''}: scrollWidth=${dims.scrollWidth} > clientWidth=${dims.clientWidth}`
  ).toBeLessThanOrEqual(dims.clientWidth + 2);
}

export { expect };

