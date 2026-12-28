// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { __resetRi88ControlCacheForTests } from '@/lib/ri88-control';
import { GET } from './route';

describe('/api/ri88-health GET route', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    __resetRi88ControlCacheForTests();
    process.env.RI88_CONTROL_STATE_URL = 'http://127.0.0.1:4199/public.json';
  });

  afterEach(() => {
    __resetRi88ControlCacheForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  it('returns 200 with maintenance status and no-store cache header', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            version: 1,
            updatedAt: '2026-12-28T09:10:00.000Z',
            maintenance: { www: { enabled: true, message: 'صيانة', retryAfter: 300 } },
          }),
          { status: 200 }
        )
      )
    );

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      ok: true,
      platform: 'www',
      maintenance: true,
      updatedAt: '2026-12-28T09:10:00.000Z',
    });
  });

  it('fails open with maintenance: false when control state is unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('timeout');
      })
    );

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.json()).toEqual({
      ok: true,
      platform: 'www',
      maintenance: false,
      updatedAt: null,
    });
  });
});
