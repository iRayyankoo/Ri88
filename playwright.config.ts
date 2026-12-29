import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const DEFAULT_PORT = 3188;
const parsedPort = Number.parseInt(process.env.E2E_PORT ?? String(DEFAULT_PORT), 10);
const E2E_PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : DEFAULT_PORT;
const parsedMockPort = Number.parseInt(
  process.env.E2E_MOCK_PORT ?? String(E2E_PORT + 1),
  10
);
const E2E_MOCK_PORT =
  Number.isFinite(parsedMockPort) && parsedMockPort > 0
    ? parsedMockPort
    : E2E_PORT + 1;

function resolveSafeLocalBaseUrl(): string {
  const raw = process.env.E2E_BASE_URL?.trim();
  if (!raw) {
    return `http://127.0.0.1:${E2E_PORT}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid E2E_BASE_URL: "${raw}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(
      `SAFETY VIOLATION: E2E_BASE_URL must use http: or https: protocol (got "${parsed.protocol}").`
    );
  }
  if (parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
    throw new Error(
      `SAFETY VIOLATION: E2E_BASE_URL must target 127.0.0.1 or localhost only (got "${parsed.hostname}"). Never run Playwright against live domains.`
    );
  }
  return parsed.origin;
}

function resolveChromiumExecutable(): string | undefined {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE,
    '/opt/ms-playwright/chromium-1255/chrome-linux64/chrome',
    process.env.CHROME_EXECUTABLE,
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ];
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

const baseURL = resolveSafeLocalBaseUrl();
const executablePath = resolveChromiumExecutable();
const useExternalServer = process.env.E2E_EXTERNAL_SERVER === '1';

export default defineConfig({
  testDir: './tests/e2e',
  testMatch: /.*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
  ],
  outputDir: 'test-results',
  use: {
    baseURL,
    locale: 'ar-SA',
    timezoneId: 'Asia/Riyadh',
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
    actionTimeout: 15_000,
    navigationTimeout: 25_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
      ],
    },
  },
  projects: [
    {
      name: 'desktop',
      use: {
        viewport: { width: 1440, height: 900 },
      },
    },
  ],
  webServer: useExternalServer
    ? undefined
    : {
        command: `node tests/e2e/helpers/local-server.mjs`,
        url: `http://127.0.0.1:${E2E_PORT}/api/ri88-health`,
        reuseExistingServer: false,
        timeout: 60_000,
        env: {
          ...process.env,
          E2E_PORT: String(E2E_PORT),
          E2E_MOCK_PORT: String(E2E_MOCK_PORT),
        },
      },
});
