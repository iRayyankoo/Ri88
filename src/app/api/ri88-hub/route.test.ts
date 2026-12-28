// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { __resetRi88ControlCacheForTests } from '@/lib/ri88-control';
import { GET, revalidate } from './route';

const EXPECTED_PALETTE: Record<string, { accentLight: string; accentDark: string; url: string }> = {
  ai: { accentLight: '#a73155', accentDark: '#f3a4bd', url: 'https://ai.ri88.org/' },
  marketing: { accentLight: '#08675d', accentDark: '#72d0bd', url: 'https://marketing.ri88.org/' },
  cx: { accentLight: '#65417e', accentDark: '#d6b5f4', url: 'https://cx.ri88.org/' },
  build: { accentLight: '#245fa9', accentDark: '#9bc7ff', url: 'https://build.ri88.org/' },
  design: { accentLight: '#0066d6', accentDark: '#61a7ff', url: 'https://design.ri88.org/home' },
};

const LEGACY_HEXES = ['#2563eb', '#1f7a5c', '#9333ea', '#d97706', '#6366f1'];

describe('/api/ri88-hub GET route', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    __resetRi88ControlCacheForTests();
    delete process.env.RI88_AI_URL;
    delete process.env.RI88_MKT_URL;
    delete process.env.RI88_CX_URL;
    delete process.env.RI88_BUILD_URL;
    delete process.env.RI88_DESIGN_URL;
    delete process.env.RI88_CONTROL_STATE_URL;
  });

  afterEach(() => {
    __resetRi88ControlCacheForTests();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    process.env = { ...originalEnv };
  });

  it('exports revalidate = 300', () => {
    expect(revalidate).toBe(300);
  });

  it('returns all 5 official light/dark brand pairs, total counts, sanitized latest items, and Cache-Control header', async () => {
    const totalsByHost: Record<string, number> = {
      'ai.ri88.org': 946,
      'marketing.ri88.org': 623,
      'cx.ri88.org': 464,
      'build.ri88.org': 7,
      'design.ri88.org': 564,
    };

    const fetchMock = vi.fn(async (input: string | URL) => {
      const parsed = new URL(String(input));
      const total = totalsByHost[parsed.hostname] ?? 0;
      return new Response(
        JSON.stringify({
          // Deliberately pass stale placeholder accents to verify canonical values win
          accent: '#2563eb',
          accentLight: '#9333ea',
          accentDark: '#d97706',
          total,
          latest: [
            {
              title: `خبر أول من ${parsed.hostname}`,
              summary: 'ملخص تحريري مختصر',
              topic: 'تقنية',
              date: '2026-12-25',
              url: `https://${parsed.hostname}/read/1`,
              image: parsed.hostname === 'design.ri88.org' ? '   ' : `https://${parsed.hostname}/img/1.jpg`,
            },
            {
              title: 'رابط غير آمن يجب حذفه',
              summary: 'xss',
              url: 'javascript:alert(1)',
            },
            {
              title: `خبر ثانٍ من ${parsed.hostname}`,
              summary: 'ملخص ثانٍ',
              url: `https://${parsed.hostname}/read/2`,
              image: '/read/photo?id=2',
            },
            {
              title: 'خبر ثالث يتجاوز الحد',
              summary: 'لا يجب إرجاعه',
              url: `https://${parsed.hostname}/read/3`,
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe(
      'public, s-maxage=300, stale-while-revalidate=600'
    );

    const payload = (await response.json()) as {
      updatedAt: string;
      platforms: Array<{
        platform: string;
        accent: string;
        accentLight: string;
        accentDark: string;
        url: string;
        total?: number;
        latest: Array<{ title: string; url: string; image?: string }>;
      }>;
    };

    expect(typeof payload.updatedAt).toBe('string');
    expect(payload.platforms).toHaveLength(5);

    const serialized = JSON.stringify(payload).toLowerCase();
    for (const legacyHex of LEGACY_HEXES) {
      expect(serialized).not.toContain(legacyHex);
    }

    for (const item of payload.platforms) {
      const expected = EXPECTED_PALETTE[item.platform];
      expect(expected).toBeDefined();
      expect(item.accent).toBe(expected.accentLight);
      expect(item.accentLight).toBe(expected.accentLight);
      expect(item.accentDark).toBe(expected.accentDark);
      expect(item.url).toBe(expected.url);
      expect(item.latest).toHaveLength(2);
      expect(item.latest.every((a) => a.url.startsWith('https://'))).toBe(true);
      if (item.platform === 'design') {
        expect(item.latest[0].image).toBeUndefined();
      } else {
        expect(item.latest[0].image).toMatch(/^https:\/\//);
      }
      expect(item.latest[1].image).toMatch(/^https:\/\//);
    }

    expect(payload.platforms.find((p) => p.platform === 'ai')?.total).toBe(946);
    expect(payload.platforms.find((p) => p.platform === 'marketing')?.total).toBe(623);
    expect(payload.platforms.find((p) => p.platform === 'cx')?.total).toBe(464);
    expect(payload.platforms.find((p) => p.platform === 'build')?.total).toBe(7);
    expect(payload.platforms.find((p) => p.platform === 'design')?.total).toBe(564);
  });

  it('gracefully falls back with canonical accents and empty latest on HTTP 500, invalid JSON, and network/abort errors', async () => {
    let callIndex = 0;
    const fetchMock = vi.fn(async () => {
      callIndex += 1;
      if (callIndex === 1) {
        return new Response('Internal Server Error', { status: 500 });
      }
      if (callIndex === 2) {
        return new Response('{not-valid-json', { status: 200 });
      }
      if (callIndex === 3) {
        throw new DOMException('Aborted', 'AbortError');
      }
      if (callIndex === 4) {
        return new Response(JSON.stringify({ total: -5, latest: 'bad' }), { status: 200 });
      }
      return new Response(JSON.stringify({ total: Number.NaN, latest: [null, { title: '', url: 'https://design.ri88.org/x' }] }), {
        status: 200,
      });
    });

    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      platforms: Array<{
        platform: string;
        accent: string;
        accentLight: string;
        accentDark: string;
        total?: number;
        latest: unknown[];
      }>;
    };

    expect(payload.platforms).toHaveLength(5);
    for (const item of payload.platforms) {
      const expected = EXPECTED_PALETTE[item.platform];
      expect(item.accent).toBe(expected.accentLight);
      expect(item.accentLight).toBe(expected.accentLight);
      expect(item.accentDark).toBe(expected.accentDark);
      expect(item.total).toBeUndefined();
      expect(item.latest).toEqual([]);
    }
  });

  it('uses optional RI88_*_URL env overrides for fetching while preserving canonical public URLs', async () => {
    process.env.RI88_AI_URL = 'http://127.0.0.1:4101';
    const requestedUrls: string[] = [];

    const fetchMock = vi.fn(async (input: string | URL) => {
      requestedUrls.push(String(input));
      return new Response(JSON.stringify({ total: 12, latest: [] }), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();
    const payload = (await response.json()) as {
      platforms: Array<{ platform: string; url: string; total?: number }>;
    };

    expect(requestedUrls).toContain('http://127.0.0.1:4101/api/ri88-latest.json');
    expect(payload.platforms.find((p) => p.platform === 'ai')?.url).toBe('https://ai.ri88.org/');
    expect(payload.platforms.find((p) => p.platform === 'ai')?.total).toBe(12);
  });

  it('applies portal.cards visibility, order, name, and description overrides while locking canonical accents and URLs', async () => {
    process.env.RI88_CONTROL_STATE_URL = 'http://127.0.0.1:4199/public.json';
    const fetchMock = vi.fn(async (input: string | URL) => {
      const urlStr = String(input);
      if (urlStr === 'http://127.0.0.1:4199/public.json') {
        return new Response(
          JSON.stringify({
            version: 1,
            portal: {
              cards: {
                ai: { visible: true, order: 5, name: '   ', description: 'وصف مخصص لمدار' },
                marketing: { visible: false, order: 2, name: 'مخفي', description: 'مخفي' },
                cx: { visible: true, order: 3, name: null, description: null },
                build: { visible: true, order: 2, name: 'كيف انبنى — مطوّر', description: '' },
                design: { visible: true, order: 1, name: 'مختبر Ri88 للتصميم', description: 'معاينات حيّة' },
              },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ total: 10, latest: [] }), { status: 200 });
    });

    vi.stubGlobal('fetch', fetchMock);

    const response = await GET();
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      platforms: Array<{
        platform: string;
        name: string;
        description: string;
        accentLight: string;
        url: string;
      }>;
    };

    expect(payload.platforms.map((p) => p.platform)).toEqual(['design', 'build', 'cx', 'ai']);
    expect(payload.platforms[0].name).toBe('مختبر Ri88 للتصميم');
    expect(payload.platforms[0].description).toBe('معاينات حيّة');
    expect(payload.platforms[0].accentLight).toBe('#0066d6');
    expect(payload.platforms[0].url).toBe('https://design.ri88.org/home');

    // Whitespace name preserves canonical name while non-empty description overrides
    expect(payload.platforms[3].name).toBe('مدار التقنية');
    expect(payload.platforms[3].description).toBe('وصف مخصص لمدار');
  });

  it('rejects protocol-relative //, backslash /\\, and control-char image URLs in sanitizeImageUrl', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const u = String(input);
        if (u.includes('marketing.ri88.org')) {
          return new Response(
            JSON.stringify({
              total: 2,
              latest: [
                { title: 'CtrlChar', url: 'https://marketing.ri88.org/3', image: '/ok\nimg.png' },
                { title: 'ValidRel', url: 'https://marketing.ri88.org/4', image: '/images/valid.webp' },
              ],
            }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            total: 2,
            latest: [
              { title: 'ProtoRel', url: 'https://ai.ri88.org/1', image: '//evil.example/tracker.png' },
              { title: 'Backslash', url: 'https://ai.ri88.org/2', image: '/\\evil.example/tracker.png' },
            ],
          }),
          { status: 200 }
        );
      })
    );

    const response = await GET();
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      platforms: Array<{ platform: string; latest: Array<{ title: string; image?: string }> }>;
    };
    const aiLatest = payload.platforms.find((p) => p.platform === 'ai')?.latest ?? [];
    const mktLatest = payload.platforms.find((p) => p.platform === 'marketing')?.latest ?? [];
    expect(aiLatest).toHaveLength(2);
    expect(aiLatest[0].image).toBeUndefined();
    expect(aiLatest[1].image).toBeUndefined();
    expect(mktLatest).toHaveLength(2);
    expect(mktLatest[0].image).toBeUndefined();
    expect(mktLatest[1].image).toBe('https://marketing.ri88.org/images/valid.webp');
  });
});

