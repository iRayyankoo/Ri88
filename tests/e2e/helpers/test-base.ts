import { test as base, expect, type Locator, type Page, type Route } from '@playwright/test';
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

export { expect };
