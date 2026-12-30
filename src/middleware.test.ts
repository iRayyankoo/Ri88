// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest, NextResponse, type NextFetchEvent } from 'next/server';
import { __resetRi88ControlCacheForTests } from './lib/ri88-control';

const mockProMiddlewareSpy = vi.fn();
let mockProResponseCookies: string[] = [];
let mockProResponseHeaders: Array<[string, string]> = [];

vi.mock('next-auth', () => {
  return {
    default: () => ({
      auth: (handler: (req: NextRequest, event: NextFetchEvent) => Response | undefined) => {
        return (req: NextRequest, event: NextFetchEvent) => {
          mockProMiddlewareSpy(req.nextUrl.pathname);
          const res = handler(req, event);
          if (res) {
            for (const cookie of mockProResponseCookies) {
              res.headers.append('set-cookie', cookie);
            }
            for (const [k, v] of mockProResponseHeaders) {
              res.headers.append(k, v);
            }
          }
          return res;
        };
      },
    }),
  };
});

import middleware, { config } from './middleware';

const TEST_SECRET = 'ri88-middleware-secret-0123456789abcdef';
const FAKE_EVENT = {} as NextFetchEvent;

function encodeBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function signOwnerCookie(payload: Record<string, unknown>, secret = TEST_SECRET): Promise<string> {
  const payloadB64 = encodeBase64Url(JSON.stringify(payload));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigBytes = new Uint8Array(sigBuf);
  let bin = '';
  for (let i = 0; i < sigBytes.length; i += 1) {
    bin += String.fromCharCode(sigBytes[i]);
  }
  const sigB64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  return `${payloadB64}.${sigB64}`;
}

describe('Ri88 Edge middleware', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    __resetRi88ControlCacheForTests();
    mockProMiddlewareSpy.mockClear();
    mockProResponseCookies = [];
    mockProResponseHeaders = [];
    process.env.RI88_CONTROL_STATE_URL = 'http://127.0.0.1:4199/public.json';
    process.env.RI88_SESSION_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    __resetRi88ControlCacheForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  it('excludes APIs, ads.txt, static assets, and ri88-app in config.matcher using [.] syntax', () => {
    expect(config.matcher).toHaveLength(1);
    expect(config.matcher[0]).not.toContain('\\\\.');
    expect(config.matcher[0]).toContain('ads[.]txt$');
    expect(config.matcher[0]).toContain('api(?:/|$)');
    expect(config.matcher[0]).toContain('ri88-app(?:/|$)');
    expect(config.matcher[0]).toContain('bg-remove/');
    expect(config.matcher[0]).toContain('onnx');
    expect(config.matcher[0]).toContain('mjs');
  });

  it('passes through public routes normally when maintenance is disabled and strips spoofed x-ri88-owner-bypass header', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            sessionEpoch: 1,
            sessionRevokedBefore: 0,
            maintenance: { www: { enabled: false, message: '', retryAfter: 300 } },
          }),
          { status: 200 }
        )
      )
    );

    const req = new NextRequest('https://www.ri88.org/', {
      headers: { 'x-ri88-owner-bypass': '1' },
    });
    const res = await middleware(req, FAKE_EVENT);

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Ri88-Owner-Bypass')).toBeNull();
    expect(res.headers.get('x-middleware-request-x-ri88-owner-bypass')).toBeNull();
    expect(mockProMiddlewareSpy).not.toHaveBeenCalled();
  });

  it('returns SEO-safe 503 Maintenance HTML to non-owners when maintenance.www.enabled is true', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            sessionEpoch: 1,
            sessionRevokedBefore: 0,
            maintenance: {
              www: {
                enabled: true,
                message: 'صيانة <script>alert(1)</script> مجدولة',
                retryAfter: 420,
              },
            },
          }),
          { status: 200 }
        )
      )
    );

    const req = new NextRequest('https://www.ri88.org/', {
      headers: { cookie: 'ri88_theme=dark' },
    });
    const res = await middleware(req, FAKE_EVENT);

    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('420');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(res.headers.get('Content-Type')).toContain('text/html');

    const body = await res.text();
    expect(body).toContain('data-theme="dark"');
    expect(body).toContain('https://www.ri88.org');
    expect(body).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(body).not.toContain('<script');
    expect(mockProMiddlewareSpy).not.toHaveBeenCalled();

    // HEAD request returns empty body with 503 headers
    const headReq = new NextRequest('https://www.ri88.org/', { method: 'HEAD' });
    const headRes = await middleware(headReq, FAKE_EVENT);
    expect(headRes.status).toBe(503);
    expect(await headRes.text()).toBe('');
  });

  it('grants Owner Bypass with private no-store headers to valid ri88_owner_session during maintenance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            sessionEpoch: 2,
            sessionRevokedBefore: 0,
            maintenance: {
              www: { enabled: true, message: 'صيانة', retryAfter: 300 },
            },
          }),
          { status: 200 }
        )
      )
    );

    const validCookie = await signOwnerCookie({
      sub: 'ri88-owner',
      email: 'rayyan@ri88.org',
      iat: Date.now() - 2000,
      exp: Date.now() + 60_000,
      ep: 2,
    });

    const req = new NextRequest('https://www.ri88.org/', {
      headers: { cookie: `ri88_owner_session=${validCookie}` },
    });
    const res = await middleware(req, FAKE_EVENT);

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Ri88-Owner-Bypass')).toBe('1');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    expect(mockProMiddlewareSpy).not.toHaveBeenCalled();
  });

  it('preserves NextAuth /pro/admin redirect protection and attaches Owner Bypass headers when valid owner visits /pro/admin during maintenance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            sessionEpoch: 1,
            sessionRevokedBefore: 0,
            maintenance: {
              www: { enabled: true, message: 'صيانة', retryAfter: 300 },
            },
          }),
          { status: 200 }
        )
      )
    );

    const validCookie = await signOwnerCookie({
      sub: 'ri88-owner',
      email: 'rayyan@ri88.org',
      iat: Date.now() - 2000,
      exp: Date.now() + 60_000,
      ep: 1,
    });

    const req = new NextRequest('https://www.ri88.org/pro/admin', {
      headers: { cookie: `ri88_owner_session=${validCookie}` },
    });
    const res = await middleware(req, FAKE_EVENT);

    expect(mockProMiddlewareSpy).toHaveBeenCalledWith('/pro/admin');
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('https://www.ri88.org/auth');
    expect(res.headers.get('X-Ri88-Owner-Bypass')).toBe('1');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('strips spoofed x-ri88-owner-bypass on /pro/tools pass-through while preserving custom request headers and multi-value Set-Cookie from proAuthMiddleware', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            sessionEpoch: 1,
            sessionRevokedBefore: 0,
            maintenance: { www: { enabled: false, message: '', retryAfter: 300 } },
          }),
          { status: 200 }
        )
      )
    );

    mockProResponseCookies = [
      'authjs.session-token=tok1; Path=/; HttpOnly; SameSite=Lax',
      'authjs.csrf-token=csrf2; Path=/; HttpOnly; SameSite=Lax',
    ];
    mockProResponseHeaders = [['x-auth-trace', 'ok']];

    const req = new NextRequest('https://www.ri88.org/pro/tools', {
      headers: {
        'x-ri88-owner-bypass': '1',
        'x-custom-keep': 'yes',
      },
    });
    const res = await middleware(req, FAKE_EVENT);

    expect(mockProMiddlewareSpy).toHaveBeenCalledWith('/pro/tools');
    expect(res.status).toBe(200);
    const overrideHeaders = res.headers.get('x-middleware-override-headers');
    expect(overrideHeaders).toBeTruthy();
    const overrideList = (overrideHeaders ?? '').split(',').map((h) => h.trim().toLowerCase());
    expect(overrideList).not.toContain('x-ri88-owner-bypass');
    expect(overrideList).toContain('x-custom-keep');
    expect(res.headers.get('x-middleware-request-x-ri88-owner-bypass')).toBeNull();
    expect(res.headers.get('x-middleware-request-x-custom-keep')).toBe('yes');
    expect(res.headers.get('X-Ri88-Owner-Bypass')).toBeNull();
    expect(res.headers.get('x-auth-trace')).toBe('ok');
    expect(res.headers.getSetCookie()).toEqual(mockProResponseCookies);
  });

  it('propagates trusted x-ri88-owner-bypass request and response headers for valid owners on /pro/tools during maintenance', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            sessionEpoch: 2,
            sessionRevokedBefore: 0,
            maintenance: {
              www: { enabled: true, message: 'صيانة مجدولة', retryAfter: 300 },
            },
          }),
          { status: 200 }
        )
      )
    );

    const validCookie = await signOwnerCookie({
      sub: 'ri88-owner',
      email: 'rayyan@ri88.org',
      iat: Date.now() - 2000,
      exp: Date.now() + 60_000,
      ep: 2,
    });

    const req = new NextRequest('https://www.ri88.org/pro/tools', {
      headers: { cookie: `ri88_owner_session=${validCookie}` },
    });
    const res = await middleware(req, FAKE_EVENT);

    expect(mockProMiddlewareSpy).toHaveBeenCalledWith('/pro/tools');
    expect(res.status).toBe(200);
    const overrideHeaders = res.headers.get('x-middleware-override-headers');
    expect(overrideHeaders).toBeTruthy();
    const overrideList = (overrideHeaders ?? '').split(',').map((h) => h.trim().toLowerCase());
    expect(overrideList).toContain('x-ri88-owner-bypass');
    expect(res.headers.get('x-middleware-request-x-ri88-owner-bypass')).toBe('1');
    expect(res.headers.get('X-Ri88-Owner-Bypass')).toBe('1');
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('fails open when control plane is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('Network error');
      })
    );

    const req = new NextRequest('https://www.ri88.org/about');
    const res = await middleware(req, FAKE_EVENT);
    expect(res.status).toBe(200);
    expect(res instanceof NextResponse || res instanceof Response).toBe(true);
  });

  it('sets X-Content-Type-Options: nosniff on 503 maintenance and enforces RFC 6265 first-wins & strict cookie name parity', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            sessionEpoch: 1,
            sessionRevokedBefore: 0,
            maintenance: { www: { enabled: true, message: 'صيانة', retryAfter: 300 } },
          }),
          { status: 200 }
        )
      )
    );

    const validCookie = await signOwnerCookie({
      sub: 'ri88-owner',
      email: 'rayyan@ri88.org',
      iat: Date.now() - 2000,
      exp: Date.now() + 60_000,
      ep: 1,
    });

    // Anonymous 503 includes nosniff
    const rAnon = await middleware(new NextRequest('https://www.ri88.org/'), FAKE_EVENT);
    expect(rAnon.status).toBe(503);
    expect(rAnon.headers.get('X-Content-Type-Options')).toBe('nosniff');

    // Trailing space in cookie name MUST NOT bypass maintenance
    const rTrail = await middleware(
      new NextRequest('https://www.ri88.org/', { headers: { cookie: `ri88_owner_session =${validCookie}` } }),
      FAKE_EVENT
    );
    expect(rTrail.status).toBe(503);

    // First-wins parity with /api/ri88-control: bad; valid -> 503, valid; bad -> 200
    const rBadFirst = await middleware(
      new NextRequest('https://www.ri88.org/', {
        headers: { cookie: `ri88_owner_session=invalid_first; ri88_owner_session=${validCookie}` },
      }),
      FAKE_EVENT
    );
    expect(rBadFirst.status).toBe(503);

    const rGoodFirst = await middleware(
      new NextRequest('https://www.ri88.org/', {
        headers: { cookie: `ri88_owner_session=${validCookie}; ri88_owner_session=invalid_second` },
      }),
      FAKE_EVENT
    );
    expect(rGoodFirst.status).toBe(200);
    expect(rGoodFirst.headers.get('X-Ri88-Owner-Bypass')).toBe('1');
  });

  it('308-redirects legacy ri88.info and www.ri88.info requests to https://www.ri88.org preserving path and query', async () => {
    const rWww = await middleware(
      new NextRequest('https://www.ri88.info/tools/saudi-zatca-qr?ref=old', {
        headers: { host: 'www.ri88.info' },
      }),
      FAKE_EVENT
    );
    expect(rWww.status).toBe(308);
    expect(rWww.headers.get('location')).toBe('https://www.ri88.org/tools/saudi-zatca-qr?ref=old');

    const rApex = await middleware(
      new NextRequest('https://ri88.info/', {
        headers: { 'x-forwarded-host': 'ri88.info' },
      }),
      FAKE_EVENT
    );
    expect(rApex.status).toBe(308);
    expect(rApex.headers.get('location')).toBe('https://www.ri88.org/');
  });

  it('Tier 5: prevents open redirect on ri88.info even for unnormalized //evil.com or /\\evil.com pathnames', async () => {
    for (const maliciousPath of ['//evil.com/phish', '/\\evil.com/phish', '///evil.com/x']) {
      const req = new NextRequest('https://ri88.info/placeholder?ref=t5', {
        headers: { host: 'ri88.info' },
      });
      // Simulate an upstream proxy forwarding an unnormalized pathname directly into NextRequest.nextUrl
      Object.defineProperty(req.nextUrl, 'pathname', {
        value: maliciousPath,
        configurable: true,
      });

      const res = await middleware(req, FAKE_EVENT);
      expect(res.status).toBe(308);
      const loc = res.headers.get('location') ?? '';
      const parsed = new URL(loc);
      expect(parsed.origin).toBe('https://www.ri88.org');
      expect(parsed.hostname).toBe('www.ri88.org');
      expect(parsed.search).toBe('?ref=t5');
    }
  });
});

