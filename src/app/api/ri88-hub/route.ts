import { NextResponse } from 'next/server';
import { applyPortalCardOverrides, getRi88ControlState } from '@/lib/ri88-control';

export const revalidate = 300;

interface HubArticle {
  title: string;
  summary: string;
  topic?: string;
  date?: string;
  url: string;
  image?: string;
}

interface HubPlatform {
  platform: string;
  name: string;
  description: string;
  accent: string;
  accentLight: string;
  accentDark: string;
  url: string;
  total?: number;
  latest: HubArticle[];
}

interface PlatformSeed extends Omit<HubPlatform, 'latest' | 'total'> {
  envKey: string;
}

const PLATFORMS: PlatformSeed[] = [
  {
    platform: 'ai',
    name: 'مدار التقنية',
    description: 'أخبار التقنية والذكاء الاصطناعي',
    accent: '#a73155',
    accentLight: '#a73155',
    accentDark: '#f3a4bd',
    url: 'https://ai.ri88.org/',
    envKey: 'RI88_AI_URL',
  },
  {
    platform: 'marketing',
    name: 'وراء الحملة',
    description: 'أخبار التسويق والحملات الإعلانية',
    accent: '#08675d',
    accentLight: '#08675d',
    accentDark: '#72d0bd',
    url: 'https://marketing.ri88.org/',
    envKey: 'RI88_MKT_URL',
  },
  {
    platform: 'cx',
    name: 'جهة العميل',
    description: 'الخدمة بعيون اللي يستخدمها',
    accent: '#65417e',
    accentLight: '#65417e',
    accentDark: '#d6b5f4',
    url: 'https://cx.ri88.org/',
    envKey: 'RI88_CX_URL',
  },
  {
    platform: 'build',
    name: 'كيف انبنى؟',
    description: 'دراسات مشاريع رقمية وهندسة بناء',
    accent: '#245fa9',
    accentLight: '#245fa9',
    accentDark: '#9bc7ff',
    url: 'https://build.ri88.org/',
    envKey: 'RI88_BUILD_URL',
  },
  {
    platform: 'design',
    name: 'مختبر التصميم',
    description: 'أنظمة التصميم والمعاينات التفاعلية الحيّة',
    accent: '#0066d6',
    accentLight: '#0066d6',
    accentDark: '#61a7ff',
    url: 'https://design.ri88.org/home',
    envKey: 'RI88_DESIGN_URL',
  },
];

function isSafeHttpUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeImageUrl(value: unknown, baseUrl: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return undefined;
  if (isSafeHttpUrl(trimmed)) return trimmed;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\')) {
    try {
      const resolved = new URL(trimmed, baseUrl);
      if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
        return resolved.toString();
      }
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function sanitizeArticle(raw: unknown, baseUrl: string): HubArticle | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Record<string, unknown>;
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  const url = typeof item.url === 'string' ? item.url.trim() : '';
  if (!title || !isSafeHttpUrl(url)) return null;

  const summary = typeof item.summary === 'string' ? item.summary.trim() : '';
  const topic = typeof item.topic === 'string' && item.topic.trim() ? item.topic.trim() : undefined;
  const date = typeof item.date === 'string' && item.date.trim() ? item.date.trim() : undefined;
  const image = sanitizeImageUrl(item.image, baseUrl);

  const article: HubArticle = { title, summary, url };
  if (topic) article.topic = topic;
  if (date) article.date = date;
  if (image) article.image = image;
  return article;
}

async function fetchOne(seed: PlatformSeed): Promise<HubPlatform> {
  const { envKey, ...canonical } = seed;
  const envOverride = process.env[envKey]?.trim();
  const fetchBase = envOverride && isSafeHttpUrl(envOverride) ? envOverride : canonical.url;
  const endpoint = new URL('/api/ri88-latest.json', fetchBase).toString();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);

  try {
    const res = await fetch(endpoint, { signal: ctrl.signal, next: { revalidate: 300 } });
    if (!res.ok) return { ...canonical, latest: [] };
    const data = (await res.json()) as Record<string, unknown> | null;
    const total =
      typeof data?.total === 'number' && Number.isFinite(data.total) && data.total >= 0
        ? Math.floor(data.total)
        : undefined;
    const latest = Array.isArray(data?.latest)
      ? data.latest
          .map((entry) => sanitizeArticle(entry, canonical.url))
          .filter((entry): entry is HubArticle => entry !== null)
          .slice(0, 2)
      : [];
    return total !== undefined
      ? { ...canonical, total, latest }
      : { ...canonical, latest };
  } catch {
    return { ...canonical, latest: [] };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET() {
  // Start the 5 platform fetches BEFORE getRi88ControlState() so sequential fetch mocks
  // in route.test.ts preserve exact 1..5 call alignment.
  const platformsPromise = Promise.all(PLATFORMS.map(fetchOne));
  const controlPromise = getRi88ControlState();
  const [fetched, control] = await Promise.all([platformsPromise, controlPromise]);
  const platforms = applyPortalCardOverrides(fetched, control.portal?.cards);
  return NextResponse.json(
    { updatedAt: new Date().toISOString(), platforms },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
  );
}
