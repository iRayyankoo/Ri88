import { NextResponse } from 'next/server';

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
  url: string;
  latest: HubArticle[];
}

const PLATFORMS: Omit<HubPlatform, 'latest'>[] = [
  { platform: 'ai', name: 'مدار التقنية', description: 'أخبار التقنية والذكاء الاصطناعي', accent: '#2563eb', url: 'https://ai.ri88.info/' },
  { platform: 'marketing', name: 'وراء الحملة', description: 'أخبار التسويق والحملات الإعلانية', accent: '#1f7a5c', url: 'https://marketing.ri88.info/' },
  { platform: 'cx', name: 'جهة العميل', description: 'الخدمة بعيون اللي يستخدمها', accent: '#9333ea', url: 'https://cx.ri88.info/' },
  { platform: 'build', name: 'كيف انبنى؟', description: 'دراسات مشاريع رقمية وهندسة بناء', accent: '#d97706', url: 'https://build.ri88.info/' },
  { platform: 'design', name: 'مختبر التصميم', description: 'أنظمة التصميم والمعاينات التفاعلية الحيّة', accent: '#6366f1', url: 'https://design.ri88.info/home' },
];

async function fetchOne(p: Omit<HubPlatform, 'latest'>): Promise<HubPlatform> {
  const endpoint = new URL('/api/ri88-latest.json', p.url).toString();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 4500);
    const res = await fetch(endpoint, { signal: ctrl.signal, next: { revalidate: 300 } });
    clearTimeout(timer);
    if (!res.ok) return { ...p, latest: [] };
    const data = await res.json();
    const latest = Array.isArray(data?.latest) ? data.latest.slice(0, 2) : [];
    return { ...p, latest };
  } catch {
    return { ...p, latest: [] };
  }
}

export async function GET() {
  const platforms = await Promise.all(PLATFORMS.map(fetchOne));
  return NextResponse.json(
    { updatedAt: new Date().toISOString(), platforms },
    { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
  );
}
