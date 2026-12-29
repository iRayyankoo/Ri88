import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockAdminHub, DEFAULT_SESSION_SECRET } from './mock-admin-hub.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

const parsedAppPort = Number.parseInt(process.env.E2E_PORT || '3188', 10);
const appPort = Number.isFinite(parsedAppPort) && parsedAppPort > 0 ? parsedAppPort : 3188;
const parsedMockPort = Number.parseInt(process.env.E2E_MOCK_PORT || String(appPort + 1), 10);
const mockPort =
  Number.isFinite(parsedMockPort) && parsedMockPort > 0 ? parsedMockPort : appPort + 1;
const nextBin = path.join(REPO_ROOT, 'node_modules', '.bin', 'next');

let mockServer = null;
let nextChild = null;
let shuttingDown = false;

async function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  if (nextChild && nextChild.exitCode === null) {
    try {
      nextChild.kill('SIGTERM');
    } catch {
      // ignore
    }
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (nextChild && nextChild.exitCode === null) {
          try {
            nextChild.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
        resolve();
      }, 3000);
      nextChild.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }

  if (mockServer) {
    await new Promise((resolve) => {
      mockServer.close(() => resolve());
    });
  }

  process.exit(code);
}

process.on('SIGINT', () => {
  void shutdown(0);
});
process.on('SIGTERM', () => {
  void shutdown(0);
});

async function main() {
  mockServer = await startMockAdminHub(mockPort, {
    sessionSecret: DEFAULT_SESSION_SECRET,
  });
  console.log(`[e2e-local-server] mock-admin-hub ready at http://127.0.0.1:${mockPort}`);

  const mockOrigin = `http://127.0.0.1:${mockPort}`;
  const childEnv = {
    ...process.env,
    NODE_ENV: 'production',
    PORT: String(appPort),
    HOSTNAME: '127.0.0.1',
    RI88_CONTROL_STATE_URL: `${mockOrigin}/api/ri88-control/public.json`,
    RI88_OWNER_VERIFY_URL: `${mockOrigin}/api/ri88-control/verify-owner`,
    RI88_CONTROL_CACHE_MS: '0',
    RI88_SESSION_SECRET: DEFAULT_SESSION_SECRET,
    RI88_AI_URL: `${mockOrigin}/hub/ai`,
    RI88_MKT_URL: `${mockOrigin}/hub/marketing`,
    RI88_CX_URL: `${mockOrigin}/hub/cx`,
    RI88_BUILD_URL: `${mockOrigin}/hub/build`,
    RI88_DESIGN_URL: `${mockOrigin}/hub/design`,
    AUTH_SECRET:
      process.env.AUTH_SECRET ||
      'ri88-local-e2e-auth-secret-0123456789abcdef',
  };

  nextChild = spawn(nextBin, ['start', '-H', '127.0.0.1', '-p', String(appPort)], {
    cwd: REPO_ROOT,
    env: childEnv,
    stdio: 'inherit',
  });

  nextChild.on('error', (err) => {
    console.error('[e2e-local-server] failed to spawn next start:', err);
    void shutdown(1);
  });

  nextChild.on('exit', (code, signal) => {
    if (!shuttingDown) {
      console.error(
        `[e2e-local-server] next start exited unexpectedly (code=${code}, signal=${signal})`
      );
      void shutdown(code ?? 1);
    }
  });
}

main().catch((err) => {
  console.error('[e2e-local-server] fatal error:', err);
  void shutdown(1);
});
