// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { __resetRi88ControlCacheForTests } from '@/lib/ri88-control';
import { GET } from './route';

const TEST_SECRET = 'ri88-control-api-secret-0123456789abcdef';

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

describe('/api/ri88-control GET route', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    __resetRi88ControlCacheForTests();
    process.env.RI88_CONTROL_STATE_URL = 'http://127.0.0.1:4199/public.json';
    process.env.RI88_SESSION_SECRET = TEST_SECRET;
  });

  afterEach(() => {
    __resetRi88ControlCacheForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  it('returns strictly sanitized payload with public cache header for anonymous non-maintenance traffic', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            updatedAt: '2026-12-28T09:00:00.000Z',
            sessionEpoch: 4,
            sessionRevokedBefore: 1700000000000,
            portfolio: { bio: { leadAr: 'private portfolio override' } },
            banner: {
              enabled: true,
              text: 'إعلان مهم',
              linkText: 'افتح',
              linkUrl: 'javascript:alert(1)',
              tone: 'warning',
              dismissible: true,
              targets: ['www'],
            },
            maintenance: {
              www: { enabled: false, message: '', retryAfter: 300, updatedAt: null },
            },
            portal: {
              cards: {
                ai: { visible: true, order: 2, name: 'مدار AI', description: null },
              },
            },
          }),
          { status: 200 }
        )
      )
    );

    const res = await GET(new Request('https://www.ri88.org/api/ri88-control'));
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('public, s-maxage=10, stale-while-revalidate=30');
    expect(res.headers.get('Vary')).toBe('Cookie');

    const json = (await res.json()) as Record<string, unknown>;
    expect(json.ok).toBe(true);
    expect(json.ownerBypass).toBe(false);
    expect(json).not.toHaveProperty('sessionEpoch');
    expect(json).not.toHaveProperty('sessionRevokedBefore');
    expect(json).not.toHaveProperty('portfolio');

    const banner = json.banner as Record<string, unknown>;
    expect(banner.enabled).toBe(true);
    expect(banner.linkUrl).toBe('');
    expect(banner.tone).toBe('warning');
  });

  it('sets private no-store and ownerBypass: true ONLY when maintenance is enabled and owner session is valid', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            updatedAt: '2026-12-28T09:05:00.000Z',
            sessionEpoch: 2,
            sessionRevokedBefore: 0,
            maintenance: {
              www: { enabled: true, message: 'صيانة', retryAfter: 300, updatedAt: '2026-12-28T09:05:00.000Z' },
            },
          }),
          { status: 200 }
        )
      )
    );

    const validCookie = await signOwnerCookie({
      sub: 'ri88-owner',
      email: 'rayyan@ri88.org',
      iat: Date.now() - 1000,
      exp: Date.now() + 60_000,
      ep: 2,
    });

    const ownerRes = await GET(
      new Request('https://www.ri88.org/api/ri88-control', {
        headers: { cookie: `ri88_owner_session=${validCookie}` },
      })
    );
    expect(ownerRes.headers.get('Cache-Control')).toBe('private, no-store');
    expect(ownerRes.headers.get('Vary')).toBe('Cookie');
    const ownerJson = (await ownerRes.json()) as { ownerBypass: boolean };
    expect(ownerJson.ownerBypass).toBe(true);

    // Anonymous during maintenance still gets private, no-store and ownerBypass: false
    const anonRes = await GET(new Request('https://www.ri88.org/api/ri88-control'));
    expect(anonRes.headers.get('Cache-Control')).toBe('private, no-store');
    const anonJson = (await anonRes.json()) as { ownerBypass: boolean };
    expect(anonJson.ownerBypass).toBe(false);
  });

  it('sets private no-store when ri88_owner_session cookie is present even if maintenance is disabled', async () => {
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

    const validCookie = await signOwnerCookie({
      sub: 'ri88-owner',
      iat: Date.now() - 1000,
      exp: Date.now() + 60_000,
      ep: 1,
    });

    const res = await GET(
      new Request('https://www.ri88.org/api/ri88-control', {
        headers: { cookie: `ri88_owner_session=${validCookie}` },
      })
    );
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
    const json = (await res.json()) as { ownerBypass: boolean };
    expect(json.ownerBypass).toBe(false);
  });

  it('fails open to safe defaults when control state upstream fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('upstream error', { status: 500 }))
    );

    const res = await GET(new Request('https://www.ri88.org/api/ri88-control'));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      ownerBypass: boolean;
      maintenance: { www: { enabled: boolean } };
    };
    expect(json.ok).toBe(true);
    expect(json.ownerBypass).toBe(false);
    expect(json.maintenance.www.enabled).toBe(false);
  });

  it('enforces RFC 6265 strict name & first-wins duplicate cookie parity with middleware.ts', async () => {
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
      iat: Date.now() - 1000,
      exp: Date.now() + 60_000,
      ep: 1,
    });

    const trailRes = await GET(
      new Request('https://www.ri88.org/api/ri88-control', {
        headers: { cookie: `ri88_owner_session =${validCookie}` },
      })
    );
    expect(((await trailRes.json()) as { ownerBypass: boolean }).ownerBypass).toBe(false);

    const badFirstRes = await GET(
      new Request('https://www.ri88.org/api/ri88-control', {
        headers: { cookie: `ri88_owner_session=invalid_first; ri88_owner_session=${validCookie}` },
      })
    );
    expect(((await badFirstRes.json()) as { ownerBypass: boolean }).ownerBypass).toBe(false);

    const goodFirstRes = await GET(
      new Request('https://www.ri88.org/api/ri88-control', {
        headers: { cookie: `ri88_owner_session=${validCookie}; ri88_owner_session=invalid_second` },
      })
    );
    expect(((await goodFirstRes.json()) as { ownerBypass: boolean }).ownerBypass).toBe(true);
  });
});

