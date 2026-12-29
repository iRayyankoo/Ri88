import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const DEFAULT_SESSION_SECRET =
  process.env.RI88_SESSION_SECRET ||
  'ri88-local-e2e-session-secret-0123456789abcdef';

function createDefaultControlState() {
  return {
    version: 1,
    updatedAt: null,
    sessionEpoch: 1,
    sessionRevokedBefore: 0,
    banner: {
      enabled: false,
      text: '',
      linkText: '',
      linkUrl: '',
      tone: 'info',
      dismissible: true,
      targets: ['all'],
    },
    maintenance: {
      www: {
        enabled: false,
        message: '',
        retryAfter: 300,
        updatedAt: null,
      },
    },
    portal: {
      cards: {
        ai: { visible: true, order: 1, name: null, description: null },
        marketing: { visible: true, order: 2, name: null, description: null },
        cx: { visible: true, order: 3, name: null, description: null },
        build: { visible: true, order: 4, name: null, description: null },
        design: { visible: true, order: 5, name: null, description: null },
      },
    },
  };
}

const HUB_PAYLOADS = {
  ai: {
    total: 946,
    latest: [
      {
        title: 'إطلاق نماذج الذكاء الاصطناعي المحلية عالية الكفاءة',
        summary: 'ملخص تقني محلي لاختبار بطاقة مدار التقنية في بوابة Ri88.',
        topic: 'الذكاء الاصطناعي',
        date: '2026-12-28',
        url: 'https://ai.ri88.org/read/e2e-ai-1',
      },
      {
        title: 'تطورات الحوسبة السحابية ومعالجات الاستدلال',
        summary: 'مراجعة سريعة لأحدث تقنيات البنية التحتية السحابية.',
        topic: 'سحابة',
        date: '2026-12-27',
        url: 'https://ai.ri88.org/read/e2e-ai-2',
      },
    ],
  },
  marketing: {
    total: 623,
    latest: [
      {
        title: 'استراتيجيات الحملات الرقمية عالية التحويل في السوق السعودي',
        summary: 'قراءة تحليلية لأداء الحملات الإعلانية الموجهة للجمهور المحلي.',
        topic: 'حملات',
        date: '2026-12-28',
        url: 'https://marketing.ri88.org/read/e2e-mkt-1',
      },
      {
        title: 'تحسين محركات البحث للمحتوى العربي المتخصص',
        summary: 'خطوات عملية لرفع الظهور العضوي وتجربة القراءة.',
        topic: 'SEO',
        date: '2026-12-27',
        url: 'https://marketing.ri88.org/read/e2e-mkt-2',
      },
    ],
  },
  cx: {
    total: 464,
    latest: [
      {
        title: 'تحسين رحلة العميل الرقمية من أول نقطة تواصل',
        summary: 'دراسة ميدانية لتقليل الاحتكاك ورفع رضا المستفيدين.',
        topic: 'تجربة العميل',
        date: '2026-12-28',
        url: 'https://cx.ri88.org/read/e2e-cx-1',
      },
      {
        title: 'قياس جودة الخدمة الذاتية في التطبيقات المصرفية',
        summary: 'مؤشرات واضحة لسرعة الإنجاز ووضوح الواجهات العربية.',
        topic: 'المصرفية',
        date: '2026-12-27',
        url: 'https://cx.ri88.org/read/e2e-cx-2',
      },
    ],
  },
  build: {
    total: 14,
    latest: [
      {
        title: 'كيف انبنت بوابة أدوات عربية تعمل محلياً 100%',
        summary: 'تفاصيل القرارات المعمارية لتنفيذ PDF والصور داخل المتصفح.',
        topic: 'هندسة برمجيات',
        date: '2026-12-28',
        url: 'https://build.ri88.org/read/e2e-build-1',
      },
    ],
  },
  design: {
    total: 564,
    latest: [
      {
        title: 'أنظمة التصميم العربية المتوافقة مع الوضع الداكن والفاتح',
        summary: 'مقارنة تفاعلية لأفضل أنماط الواجهات وتباين الألوان WCAG.',
        topic: 'أنظمة التصميم',
        date: '2026-12-28',
        url: 'https://design.ri88.org/home',
      },
    ],
  },
};

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isSafeOwnKey(obj, key) {
  return !UNSAFE_KEYS.has(key) && Object.prototype.hasOwnProperty.call(obj, key);
}

function safeShallowMerge(target, patch) {
  const out = { ...(target && typeof target === 'object' ? target : {}) };
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return out;
  for (const key of Object.keys(patch)) {
    if (isSafeOwnKey(patch, key)) {
      out[key] = patch[key];
    }
  }
  return out;
}

function deepMergeControlState(base, patch) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return base;
  const next = structuredClone(base);
  if (typeof patch.version === 'number') next.version = patch.version;
  if (patch.updatedAt !== undefined) next.updatedAt = patch.updatedAt;
  if (typeof patch.sessionEpoch === 'number') next.sessionEpoch = patch.sessionEpoch;
  if (typeof patch.sessionRevokedBefore === 'number') {
    next.sessionRevokedBefore = patch.sessionRevokedBefore;
  }
  if (patch.banner && typeof patch.banner === 'object' && !Array.isArray(patch.banner)) {
    next.banner = safeShallowMerge(next.banner, patch.banner);
  }
  if (
    patch.maintenance &&
    typeof patch.maintenance === 'object' &&
    !Array.isArray(patch.maintenance)
  ) {
    for (const key of Object.keys(patch.maintenance)) {
      if (!isSafeOwnKey(patch.maintenance, key)) continue;
      const val = patch.maintenance[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        next.maintenance[key] = safeShallowMerge(next.maintenance[key], val);
      }
    }
  }
  if (
    patch.portal &&
    typeof patch.portal === 'object' &&
    !Array.isArray(patch.portal) &&
    patch.portal.cards &&
    typeof patch.portal.cards === 'object' &&
    !Array.isArray(patch.portal.cards)
  ) {
    for (const key of Object.keys(patch.portal.cards)) {
      if (
        !isSafeOwnKey(patch.portal.cards, key) ||
        !Object.prototype.hasOwnProperty.call(next.portal.cards, key)
      ) {
        continue;
      }
      const val = patch.portal.cards[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        next.portal.cards[key] = safeShallowMerge(next.portal.cards[key], val);
      }
    }
  }
  return next;
}

function verifyOwnerToken(rawToken, secret, state) {
  if (typeof rawToken !== 'string') return false;
  const token = rawToken.trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return false;
  try {
    const payloadStr = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const payload = JSON.parse(payloadStr);
    if (!payload || payload.sub !== 'ri88-owner') return false;
    if (typeof payload.exp !== 'number' || payload.exp <= Date.now()) return false;
    if (state.sessionRevokedBefore > 0 && (typeof payload.iat !== 'number' || payload.iat < state.sessionRevokedBefore)) {
      return false;
    }
    if (state.sessionEpoch > 1 && payload.ep !== state.sessionEpoch) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest('base64url');
    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function extractCookie(cookieHeader, name) {
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim() === name) {
      return part.slice(idx + 1).trim();
    }
  }
  return '';
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8').trim();
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

export function createMockAdminHubServer(opts = {}) {
  const sessionSecret = opts.sessionSecret || DEFAULT_SESSION_SECRET;
  let controlState = createDefaultControlState();
  let hubCounter = 0;
  const hubKeys = ['ai', 'marketing', 'cx', 'build', 'design'];

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    if (pathname === '/__test/health') {
      return sendJson(res, 200, { ok: true, service: 'mock-admin-hub' });
    }

    if (pathname === '/__test/state' && method === 'GET') {
      return sendJson(res, 200, controlState);
    }

    if (pathname === '/__test/state' && method === 'POST') {
      const patch = await readJsonBody(req);
      controlState = deepMergeControlState(controlState, patch);
      return sendJson(res, 200, { ok: true, state: controlState });
    }

    if (pathname === '/__test/reset' && method === 'POST') {
      controlState = createDefaultControlState();
      hubCounter = 0;
      return sendJson(res, 200, { ok: true, state: controlState });
    }

    if (pathname === '/api/ri88-control/public.json' && method === 'GET') {
      return sendJson(res, 200, controlState);
    }

    if (pathname === '/api/ri88-control/verify-owner') {
      let token = extractCookie(req.headers.cookie, 'ri88_owner_session');
      if (method === 'POST') {
        const body = await readJsonBody(req);
        if (typeof body.token === 'string' && body.token.trim()) {
          token = body.token.trim();
        }
      }
      const owner = verifyOwnerToken(token, sessionSecret, controlState);
      return sendJson(res, 200, { ok: true, owner });
    }

    const hubMatch = /^\/hub\/(ai|marketing|cx|build|design)\/api\/ri88-latest\.json$/.exec(pathname);
    if (hubMatch && method === 'GET') {
      const key = hubMatch[1];
      return sendJson(res, 200, HUB_PAYLOADS[key]);
    }

    // Note: new URL('/api/ri88-latest.json', 'http://127.0.0.1:<port>/hub/<key>')
    // resolves to '/api/ri88-latest.json' due to leading slash in route.ts.
    if (pathname === '/api/ri88-latest.json' && method === 'GET') {
      const key = hubKeys[hubCounter % hubKeys.length];
      hubCounter += 1;
      return sendJson(res, 200, HUB_PAYLOADS[key]);
    }

    return sendJson(res, 404, { ok: false, error: 'Not found' });
  });

  return server;
}

export async function startMockAdminHub(port, opts = {}) {
  const server = createMockAdminHubServer(opts);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });
  return server;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const parsedPort = Number.parseInt(process.env.E2E_MOCK_PORT || '3189', 10);
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3189;
  startMockAdminHub(port)
    .then(() => {
      console.log(`[mock-admin-hub] listening on http://127.0.0.1:${port}`);
    })
    .catch((err) => {
      console.error('[mock-admin-hub] failed to start:', err);
      process.exit(1);
    });
}
