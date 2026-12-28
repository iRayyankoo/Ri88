// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  __resetRi88ControlCacheForTests,
  applyPortalCardOverrides,
  extractOwnerSessionCookie,
  getRi88ControlState,
  isBannerActiveForPlatform,
  parseRi88ThemePreference,
  renderMaintenanceHtml,
  sanitizeBannerTone,
  sanitizeControlLinkUrl,
  sanitizePortalCards,
  verifyRi88OwnerCookie,
} from './ri88-control';

const TEST_SECRET = 'ri88-test-session-secret-0123456789abcdef';

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function signOwnerCookie(
  payload: Record<string, unknown>,
  secret = TEST_SECRET
): Promise<string> {
  const payloadB64 = encodeBase64Url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(payloadB64)
  );
  const sigBytes = new Uint8Array(sigBuf);
  let bin = '';
  for (let i = 0; i < sigBytes.length; i += 1) {
    bin += String.fromCharCode(sigBytes[i]);
  }
  const sigB64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `${payloadB64}.${sigB64}`;
}

describe('ri88-control Edge library', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    __resetRi88ControlCacheForTests();
    delete process.env.RI88_CONTROL_STATE_URL;
    delete process.env.RI88_OWNER_VERIFY_URL;
    delete process.env.RI88_SESSION_SECRET;
    delete process.env.RI88_CONTROL_CACHE_MS;
  });

  afterEach(() => {
    __resetRi88ControlCacheForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  describe('URL, tone, theme, and portal card sanitizers', () => {
    it('allows only https/http/safe relative URLs and blocks dangerous schemes', () => {
      expect(sanitizeControlLinkUrl('https://admin.ri88.org/#ops')).toBe('https://admin.ri88.org/#ops');
      expect(sanitizeControlLinkUrl('http://127.0.0.1:3000/status')).toBe('http://127.0.0.1:3000/status');
      expect(sanitizeControlLinkUrl('/pricing')).toBe('/pricing');
      expect(sanitizeControlLinkUrl('javascript:alert(1)')).toBe('');
      expect(sanitizeControlLinkUrl('JAVASCRIPT:alert(1)')).toBe('');
      expect(sanitizeControlLinkUrl('data:text/html,<script>alert(1)</script>')).toBe('');
      expect(sanitizeControlLinkUrl('vbscript:msgbox(1)')).toBe('');
      expect(sanitizeControlLinkUrl('//evil.example/phish')).toBe('');
      expect(sanitizeControlLinkUrl('/\\evil.example')).toBe('');
      expect(sanitizeControlLinkUrl('https://ri88.org/\nnewline')).toBe('');
      expect(sanitizeControlLinkUrl(null)).toBe('');
    });

    it('sanitizes banner tone and theme preferences safely', () => {
      expect(sanitizeBannerTone('warning')).toBe('warning');
      expect(sanitizeBannerTone('danger')).toBe('danger');
      expect(sanitizeBannerTone('unknown')).toBe('info');

      expect(parseRi88ThemePreference('dark')).toBe('dark');
      expect(parseRi88ThemePreference('light')).toBe('light');
      expect(parseRi88ThemePreference('system')).toBe('system');
      expect(parseRi88ThemePreference('<script>alert(1)</script>')).toBe('system');
      expect(parseRi88ThemePreference(undefined)).toBe('system');
    });

    it('evaluates banner target activation accurately', () => {
      expect(
        isBannerActiveForPlatform(
          { enabled: true, text: 'إعلان', linkText: '', linkUrl: '', tone: 'info', dismissible: true, targets: ['all'] },
          'www'
        )
      ).toBe(true);
      expect(
        isBannerActiveForPlatform(
          { enabled: true, text: 'إعلان', linkText: '', linkUrl: '', tone: 'info', dismissible: true, targets: ['ai'] },
          'www'
        )
      ).toBe(false);
      expect(
        isBannerActiveForPlatform(
          { enabled: true, text: '   ', linkText: '', linkUrl: '', tone: 'info', dismissible: true, targets: ['www'] },
          'www'
        )
      ).toBe(false);
    });

    it('sanitizes and applies portal card overrides without clobbering defaults on whitespace', () => {
      const cards = sanitizePortalCards({
        ai: { visible: false, order: 5, name: '   ', description: null },
        design: { visible: true, order: 1, name: 'مختبر التصميم المحدّث', description: 'وصف مخصص' },
      });
      expect(cards.ai).toEqual({ visible: false, order: 5, name: null, description: null });
      expect(cards.design).toEqual({
        visible: true,
        order: 1,
        name: 'مختبر التصميم المحدّث',
        description: 'وصف مخصص',
      });

      const applied = applyPortalCardOverrides(
        [
          { platform: 'ai', name: 'مدار التقنية', description: 'وصف AI' },
          { platform: 'design', name: 'مختبر التصميم', description: 'وصف التصميم' },
        ],
        cards
      );
      expect(applied).toHaveLength(1);
      expect(applied[0].platform).toBe('design');
      expect(applied[0].name).toBe('مختبر التصميم المحدّث');
      expect(applied[0].description).toBe('وصف مخصص');
    });

    it('guards applyPortalCardOverrides against Object.prototype property fallback for prototype-named platform keys', () => {
      const cards = sanitizePortalCards({});
      const applied = applyPortalCardOverrides(
        [
          { platform: 'constructor', name: 'SafeName', description: 'SafeDesc' },
          { platform: 'toString', name: 'SafeToStr', description: 'SafeDesc2' },
        ],
        cards
      );
      expect(applied).toEqual([
        { platform: 'constructor', name: 'SafeName', description: 'SafeDesc' },
        { platform: 'toString', name: 'SafeToStr', description: 'SafeDesc2' },
      ]);
    });
  });

  describe('getRi88ControlState caching and fail-open behavior', () => {
    it('fetches, normalizes, and caches control state keyed by URL', async () => {
      process.env.RI88_CONTROL_STATE_URL = 'http://127.0.0.1:4199/public.json';
      const fetchMock = vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            updatedAt: '2026-12-28T10:00:00.000Z',
            sessionEpoch: 2,
            sessionRevokedBefore: 1700000000000,
            banner: {
              enabled: true,
              text: 'تحديث جديد',
              linkText: 'اقرأ المزيد',
              linkUrl: 'javascript:alert(1)',
              tone: 'warning',
              targets: ['www'],
            },
            maintenance: {
              www: { enabled: true, message: 'صيانة مجدولة', retryAfter: 600 },
            },
          }),
          { status: 200 }
        )
      );
      vi.stubGlobal('fetch', fetchMock);

      const first = await getRi88ControlState();
      const second = await getRi88ControlState();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(first.maintenance.www.enabled).toBe(true);
      expect(first.maintenance.www.retryAfter).toBe(600);
      expect(first.banner.linkUrl).toBe('');
      expect(first.sessionEpoch).toBe(2);
      expect(second).toEqual(first);

      // Switching URL bypasses previous URL's cache key
      process.env.RI88_CONTROL_STATE_URL = 'http://127.0.0.1:4200/public.json';
      await getRi88ControlState();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it('fails open to default state on non-200, network error, or malformed JSON', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 503 })));
      const errState = await getRi88ControlState({ bypassCache: true });
      expect(errState.maintenance.www.enabled).toBe(false);
      expect(errState.banner.enabled).toBe(false);

      vi.stubGlobal('fetch', vi.fn(async () => {
        throw new DOMException('Aborted', 'AbortError');
      }));
      const abortState = await getRi88ControlState({ bypassCache: true });
      expect(abortState.maintenance.www.enabled).toBe(false);
    });

    it('ignores __proto__, constructor, and prototype keys inside upstream maintenance map', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          new Response(
            '{"version":1,"maintenance":{"__proto__":{"enabled":true},"constructor":{"enabled":true},"prototype":{"enabled":true},"www":{"enabled":false},"ai":{"enabled":true}}}',
            { status: 200 }
          )
        )
      );

      const state = await getRi88ControlState({ bypassCache: true });
      expect(Object.getPrototypeOf(state.maintenance)).toBe(Object.prototype);
      expect(state.maintenance.www.enabled).toBe(false);
      expect(state.maintenance.ai?.enabled).toBe(true);
      expect(Object.prototype.hasOwnProperty.call(state.maintenance, '__proto__')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(state.maintenance, 'constructor')).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(state.maintenance, 'prototype')).toBe(false);
      expect('enabled' in state.maintenance).toBe(false);
    });
  });

  describe('verifyRi88OwnerCookie (local HMAC & remote fallback)', () => {
    it('verifies valid local HMAC cookie and enforces expiry, revocation, epoch, and strict 2-part format', async () => {
      process.env.RI88_SESSION_SECRET = TEST_SECRET;
      const now = Date.now();
      const validToken = await signOwnerCookie({
        sub: 'ri88-owner',
        email: 'rayyan@ri88.org',
        iat: now - 5000,
        exp: now + 60_000,
        ep: 2,
        mfa: true,
      });

      expect(
        await verifyRi88OwnerCookie(validToken, { sessionEpoch: 2, sessionRevokedBefore: now - 10_000 })
      ).toBe(true);

      // Emergency Lock epoch bump immediately invalidates old epoch token
      expect(
        await verifyRi88OwnerCookie(validToken, { sessionEpoch: 3, sessionRevokedBefore: 0 })
      ).toBe(false);

      // Revocation timestamp invalidates older iat
      expect(
        await verifyRi88OwnerCookie(validToken, { sessionEpoch: 2, sessionRevokedBefore: now })
      ).toBe(false);

      // Extra 3rd segment rejected strictly
      expect(
        await verifyRi88OwnerCookie(`${validToken}.extra`, { sessionEpoch: 2, sessionRevokedBefore: 0 })
      ).toBe(false);

      // Tampered signature rejected
      const tampered = `${validToken.slice(0, -1)}${validToken.endsWith('a') ? 'b' : 'a'}`;
      expect(
        await verifyRi88OwnerCookie(tampered, { sessionEpoch: 2, sessionRevokedBefore: 0 })
      ).toBe(false);

      // Expired token rejected
      const expiredToken = await signOwnerCookie({
        sub: 'ri88-owner',
        iat: now - 120_000,
        exp: now - 1000,
        ep: 1,
      });
      expect(
        await verifyRi88OwnerCookie(expiredToken, { sessionEpoch: 1, sessionRevokedBefore: 0 })
      ).toBe(false);

      // Pre-M1 token without ep passes while sessionEpoch === 1, fails once sessionEpoch > 1
      const legacyToken = await signOwnerCookie({
        sub: 'ri88-owner',
        iat: now - 1000,
        exp: now + 60_000,
      });
      expect(
        await verifyRi88OwnerCookie(legacyToken, { sessionEpoch: 1, sessionRevokedBefore: 0 })
      ).toBe(true);
      expect(
        await verifyRi88OwnerCookie(legacyToken, { sessionEpoch: 2, sessionRevokedBefore: 0 })
      ).toBe(false);
    });

    it('uses remote verify-owner fallback without Origin header when RI88_SESSION_SECRET is unset, skipping junk/expired cookies', async () => {
      process.env.RI88_OWNER_VERIFY_URL = 'http://127.0.0.1:4199/verify-owner';
      const fetchMock = vi.fn(async (_url: string | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        expect(headers.get('origin')).toBeNull();
        return new Response(JSON.stringify({ owner: true }), { status: 200 });
      });
      vi.stubGlobal('fetch', fetchMock);

      // Junk & expired tokens make ZERO network calls
      expect(await verifyRi88OwnerCookie('not-a-token', { sessionEpoch: 1, sessionRevokedBefore: 0 })).toBe(false);
      const expired = await signOwnerCookie({ sub: 'ri88-owner', iat: 100, exp: Date.now() - 1000, ep: 1 });
      expect(await verifyRi88OwnerCookie(expired, { sessionEpoch: 1, sessionRevokedBefore: 0 })).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(0);

      // Valid-shaped cookie triggers remote verify and caches for same epoch
      const token = await signOwnerCookie({
        sub: 'ri88-owner',
        iat: Date.now() - 1000,
        exp: Date.now() + 60_000,
        ep: 1,
      });
      expect(await verifyRi88OwnerCookie(token, { sessionEpoch: 1, sessionRevokedBefore: 0 })).toBe(true);
      expect(await verifyRi88OwnerCookie(token, { sessionEpoch: 1, sessionRevokedBefore: 0 })).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // Epoch bump invalidates token immediately before network
      expect(await verifyRi88OwnerCookie(token, { sessionEpoch: 2, sessionRevokedBefore: 0 })).toBe(false);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('fails closed on remote verify-owner errors and does not cache failures', async () => {
      process.env.RI88_OWNER_VERIFY_URL = 'http://127.0.0.1:4199/verify-owner';
      const token = await signOwnerCookie({
        sub: 'ri88-owner',
        iat: Date.now() - 1000,
        exp: Date.now() + 60_000,
        ep: 1,
      });

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('error', { status: 500 }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ owner: true }), { status: 200 }));
      vi.stubGlobal('fetch', fetchMock);

      expect(await verifyRi88OwnerCookie(token, { sessionEpoch: 1, sessionRevokedBefore: 0 })).toBe(false);
      expect(await verifyRi88OwnerCookie(token, { sessionEpoch: 1, sessionRevokedBefore: 0 })).toBe(true);
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('renderMaintenanceHtml', () => {
    it('escapes custom message, syncs dark/light/system theme, has no inline script, and links to www.ri88.org', () => {
      const html = renderMaintenanceHtml({
        message: 'تحديث <script>alert("xss")</script> & تحسينات',
        theme: 'dark',
        retryAfter: 600,
      });

      expect(html).toContain('lang="ar" dir="rtl" data-theme="dark"');
      expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
      expect(html).toContain('href="https://www.ri88.org"');
      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; تحسينات');
      expect(html).not.toContain('<script');

      const lightHtml = renderMaintenanceHtml({ theme: 'light' });
      expect(lightHtml).toContain('data-theme="light"');
      const systemHtml = renderMaintenanceHtml({ theme: 'system' });
      expect(systemHtml).toContain('prefers-color-scheme:dark');
    });
  });

  describe('Tier-5 hardening: banner tone parity & RFC 6265 cookie extraction', () => {
    it('normalizes warn/urgent and mixed-case banner tones consistently with satellite workers', () => {
      expect(sanitizeBannerTone('warn')).toBe('warning');
      expect(sanitizeBannerTone('WARNING')).toBe('warning');
      expect(sanitizeBannerTone('  urgent  ')).toBe('danger');
      expect(sanitizeBannerTone('DANGER')).toBe('danger');
      expect(sanitizeBannerTone('Success')).toBe('success');
      expect(sanitizeBannerTone('unknown')).toBe('info');
    });

    it('rejects trailing whitespace/control chars in cookie names and enforces first-wins precedence', () => {
      expect(extractOwnerSessionCookie('ri88_owner_session =tok1')).toBe('');
      expect(extractOwnerSessionCookie('ri88_owner_session\t=tok1')).toBe('');
      expect(extractOwnerSessionCookie('ri88_owner_session=first; ri88_owner_session=second')).toBe('first');
      expect(extractOwnerSessionCookie('ri88_owner_session =bad; ri88_owner_session=good')).toBe('good');
    });
  });
});

