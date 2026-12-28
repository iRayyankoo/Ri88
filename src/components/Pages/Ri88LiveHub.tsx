"use client";
import React, { useEffect, useState } from 'react';
import { ArrowUpLeft, Radio, Sparkles } from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import { PORTAL_CARD_KEYS, type PortalCardOverride } from '@/lib/ri88-control';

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

interface PlatformVisualMeta {
  logoLight: string;
  logoDark: string;
  unit: string;
  domain: string;
  featured: boolean;
  gridClass: string;
}

const PLATFORM_VISUAL_META: Record<string, PlatformVisualMeta> = {
  ai: {
    logoLight: '/ri88-app/assets/r8-ai.svg',
    logoDark: '/ri88-app/assets/r8-ai-dark.svg',
    unit: 'مقال',
    domain: 'ai.ri88.org',
    featured: true,
    gridClass: 'lg:col-span-3',
  },
  marketing: {
    logoLight: '/ri88-app/assets/r8-mkt.svg',
    logoDark: '/ri88-app/assets/r8-mkt-dark.svg',
    unit: 'مقال',
    domain: 'marketing.ri88.org',
    featured: true,
    gridClass: 'lg:col-span-3',
  },
  cx: {
    logoLight: '/ri88-app/assets/r8-cx.svg',
    logoDark: '/ri88-app/assets/r8-cx-dark.svg',
    unit: 'قصة',
    domain: 'cx.ri88.org',
    featured: false,
    gridClass: 'lg:col-span-2',
  },
  build: {
    logoLight: '/ri88-app/assets/r8-build.svg',
    logoDark: '/ri88-app/assets/r8-build-dark.svg',
    unit: 'دراسة',
    domain: 'build.ri88.org',
    featured: false,
    gridClass: 'lg:col-span-2',
  },
  design: {
    logoLight: '/ri88-app/assets/r8-lab.svg',
    logoDark: '/ri88-app/assets/r8-lab-dark.svg',
    unit: 'مصدر',
    domain: 'design.ri88.org',
    featured: false,
    gridClass: 'md:col-span-2 lg:col-span-2',
  },
};

const FALLBACK_PLATFORMS: HubPlatform[] = [
  {
    platform: 'ai',
    name: 'مدار التقنية',
    description: 'أخبار التقنية والذكاء الاصطناعي',
    accent: '#a73155',
    accentLight: '#a73155',
    accentDark: '#f3a4bd',
    url: 'https://ai.ri88.org/',
    latest: [],
  },
  {
    platform: 'marketing',
    name: 'وراء الحملة',
    description: 'أخبار التسويق والحملات الإعلانية',
    accent: '#08675d',
    accentLight: '#08675d',
    accentDark: '#72d0bd',
    url: 'https://marketing.ri88.org/',
    latest: [],
  },
  {
    platform: 'cx',
    name: 'جهة العميل',
    description: 'الخدمة بعيون اللي يستخدمها',
    accent: '#65417e',
    accentLight: '#65417e',
    accentDark: '#d6b5f4',
    url: 'https://cx.ri88.org/',
    latest: [],
  },
  {
    platform: 'build',
    name: 'كيف انبنى؟',
    description: 'دراسات مشاريع رقمية وهندسة بناء',
    accent: '#245fa9',
    accentLight: '#245fa9',
    accentDark: '#9bc7ff',
    url: 'https://build.ri88.org/',
    latest: [],
  },
  {
    platform: 'design',
    name: 'مختبر التصميم',
    description: 'أنظمة التصميم والمعاينات التفاعلية الحيّة',
    accent: '#0066d6',
    accentLight: '#0066d6',
    accentDark: '#61a7ff',
    url: 'https://design.ri88.org/home',
    latest: [],
  },
];

const CANONICAL_BY_KEY: Record<string, HubPlatform> = Object.fromEntries(
  FALLBACK_PLATFORMS.map((item) => [item.platform, item])
);

function isSafeHttpUrl(v: unknown): v is string {
  if (typeof v !== 'string') return false;
  const trimmed = v.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeOptionalOverrideText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function buildNormalizedCard(
  canonical: HubPlatform,
  match?: Record<string, unknown>,
  override?: Partial<PortalCardOverride>
): HubPlatform {
  const name =
    sanitizeOptionalOverrideText(override?.name, 80) ??
    sanitizeOptionalOverrideText(match?.name, 80) ??
    canonical.name;
  const description =
    sanitizeOptionalOverrideText(override?.description, 240) ??
    sanitizeOptionalOverrideText(match?.description, 240) ??
    canonical.description;

  const total =
    typeof match?.total === 'number' && Number.isFinite(match.total) && match.total >= 0
      ? Math.floor(match.total)
      : undefined;
  const latest: HubArticle[] = Array.isArray(match?.latest)
    ? (match.latest as HubArticle[])
        .filter((art) => art && typeof art.title === 'string' && art.title.trim().length > 0)
        .map((art) => ({
          ...art,
          url: isSafeHttpUrl(art.url) ? art.url.trim() : canonical.url,
          image: isSafeHttpUrl(art.image) ? art.image.trim() : undefined,
        }))
    : [];

  return total !== undefined
    ? { ...canonical, name, description, total, latest }
    : { ...canonical, name, description, latest };
}

export function normalizePlatforms(
  incoming: unknown,
  cardOverrides?: Partial<Record<string, Partial<PortalCardOverride>>> | null
): HubPlatform[] {
  const byKey = new Map<string, Record<string, unknown>>();
  if (Array.isArray(incoming)) {
    for (const raw of incoming) {
      if (
        raw &&
        typeof raw === 'object' &&
        typeof (raw as Record<string, unknown>).platform === 'string'
      ) {
        const key = (raw as Record<string, unknown>).platform as string;
        if (!byKey.has(key)) {
          byKey.set(key, raw as Record<string, unknown>);
        }
      }
    }
  }

  const hasKnownCardOverride = Boolean(
    cardOverrides &&
      typeof cardOverrides === 'object' &&
      PORTAL_CARD_KEYS.some((key) => {
        const entry = Object.prototype.hasOwnProperty.call(cardOverrides, key)
          ? cardOverrides[key]
          : undefined;
        return Boolean(entry && typeof entry === 'object');
      })
  );

  if (hasKnownCardOverride && cardOverrides) {
    const decorated: Array<{ card: HubPlatform; order: number; tieBreak: number }> = [];
    for (let idx = 0; idx < FALLBACK_PLATFORMS.length; idx += 1) {
      const canonical = FALLBACK_PLATFORMS[idx];
      const match = byKey.get(canonical.platform);
      const ov = Object.prototype.hasOwnProperty.call(cardOverrides, canonical.platform)
        ? cardOverrides[canonical.platform]
        : undefined;
      const visible =
        typeof ov?.visible === 'boolean'
          ? ov.visible
          : typeof match?.visible === 'boolean'
            ? match.visible
            : true;
      if (!visible) continue;

      const order =
        typeof ov?.order === 'number' && Number.isFinite(ov.order)
          ? Math.floor(ov.order)
          : typeof match?.order === 'number' && Number.isFinite(match.order)
            ? Math.floor(match.order)
            : idx + 1;

      decorated.push({
        card: buildNormalizedCard(canonical, match, ov),
        order,
        tieBreak: idx,
      });
    }
    decorated.sort((a, b) => a.order - b.order || a.tieBreak - b.tieBreak);
    return decorated.map((entry) => entry.card);
  }

  if (!Array.isArray(incoming)) return FALLBACK_PLATFORMS;
  if (incoming.length === 0) return [];

  const seen = new Set<string>();
  const collected: Array<{ card: HubPlatform; order: number; tieBreak: number }> = [];
  let sawKnownPlatform = false;
  let hasExplicitOrder = false;

  for (let idx = 0; idx < incoming.length; idx += 1) {
    const raw = incoming[idx];
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;
    const key = typeof item.platform === 'string' ? item.platform : '';
    const canonical = Object.prototype.hasOwnProperty.call(CANONICAL_BY_KEY, key)
      ? CANONICAL_BY_KEY[key]
      : undefined;
    if (!canonical || seen.has(key)) continue;

    seen.add(key);
    sawKnownPlatform = true;
    if (item.visible === false) continue;

    const hasOrder = typeof item.order === 'number' && Number.isFinite(item.order);
    if (hasOrder) hasExplicitOrder = true;

    collected.push({
      card: buildNormalizedCard(canonical, item, undefined),
      order: hasOrder ? Math.floor(item.order as number) : idx + 1,
      tieBreak: idx,
    });
  }

  if (!sawKnownPlatform) {
    return FALLBACK_PLATFORMS;
  }

  if (hasExplicitOrder) {
    collected.sort((a, b) => a.order - b.order || a.tieBreak - b.tieBreak);
  }

  return collected.map((entry) => entry.card);
}

function getDynamicGridClass(index: number, totalCount: number): string {
  if (totalCount === 1) return 'md:col-span-2 lg:col-span-6';
  if (totalCount === 2) return 'lg:col-span-3';
  if (totalCount === 3) return 'lg:col-span-2';
  if (totalCount === 4) return 'lg:col-span-3';
  if (totalCount === 5) {
    if (index < 2) return 'lg:col-span-3';
    if (index === 4) return 'md:col-span-2 lg:col-span-2';
    return 'lg:col-span-2';
  }
  return 'lg:col-span-2';
}

function formatTotalLabel(total: number, unit: string): string {
  return `${total.toLocaleString('en-US')} ${unit}`;
}

export default function Ri88LiveHub() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const [platforms, setPlatforms] = useState<HubPlatform[]>(FALLBACK_PLATFORMS);
  const [loaded, setLoaded] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    const hubPromise = fetch('/api/ri88-hub')
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    const controlPromise = fetch('/api/ri88-control', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    Promise.all([hubPromise, controlPromise])
      .then(([hubData, controlData]) => {
        if (!active) return;
        const hasValidHubPlatforms = Array.isArray(hubData?.platforms);
        const rawCards = controlData?.portal?.cards;
        const hasValidControlCards = Boolean(
          rawCards &&
            typeof rawCards === 'object' &&
            !Array.isArray(rawCards) &&
            PORTAL_CARD_KEYS.some((key) => {
              const entry = (rawCards as Record<string, unknown>)[key];
              return Boolean(entry && typeof entry === 'object');
            })
        );

        if (hasValidHubPlatforms || hasValidControlCards) {
          setPlatforms(
            normalizePlatforms(
              hasValidHubPlatforms ? hubData.platforms : FALLBACK_PLATFORMS,
              hasValidControlCards
                ? (rawCards as Partial<Record<string, Partial<PortalCardOverride>>>)
                : null
            )
          );
        }
        setLoaded(true);
      })
      .catch(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const focusClass =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hub-accent)] [&:focus:not(:focus-visible)]:outline-none';

  return (
    <section id="platforms" className="relative z-10 py-12 sm:py-16 px-4 sm:px-8 max-w-7xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="section-tag !mb-0">
              <span className="line" />
              <span>00 / منصات Ri88 الخمس الحية</span>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary">
              <Radio size={12} className="animate-pulse" />
              <span>بث حيّ</span>
            </span>
          </div>
          <h2 className="text-2xl sm:text-4xl font-black font-cairo text-text-primary tracking-tight">
            منصات Ri88 الخمس الحية
          </h2>
          <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
            تحديث تلقائي مباشر بهوية وألوان كل منصة: مدار التقنية، وراء الحملة، جهة العميل، كيف انبنى؟، ومختبر التصميم.
          </p>
        </div>
        <a
          href="/ri88-app/index.html"
          className="btn-outline-accent text-xs py-2.5 px-4 inline-flex items-center gap-1.5 shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary [&:focus:not(:focus-visible)]:outline-none"
        >
          <span>فتح تطبيق المنظومة</span>
          <ArrowUpLeft size={14} />
        </a>
      </div>

      {loaded && platforms.length === 0 ? (
        <div
          data-empty-platforms="true"
          className="rounded-2xl border border-border-subtle bg-[var(--surface-raised)] p-8 text-center text-sm text-text-muted font-cairo"
        >
          لا توجد منصات معروضة حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4 sm:gap-5">
          {platforms.map((p, index) => {
            const canonical = Object.prototype.hasOwnProperty.call(CANONICAL_BY_KEY, p.platform)
              ? CANONICAL_BY_KEY[p.platform]
              : p;
            const activeAccent = isDark
              ? p.accentDark || canonical.accentDark
              : p.accentLight || canonical.accentLight;
            const meta = Object.prototype.hasOwnProperty.call(PLATFORM_VISUAL_META, p.platform)
              ? PLATFORM_VISUAL_META[p.platform]
              : {
                  logoLight: '/ri88-app/assets/r8-ai.svg',
                  logoDark: '/ri88-app/assets/r8-ai-dark.svg',
                  unit: 'مادة',
                  domain: 'ri88.org',
                  featured: false,
                  gridClass: 'lg:col-span-2',
                };
            const gridClass = getDynamicGridClass(index, platforms.length);
            const logoSrc = isDark ? meta.logoDark : meta.logoLight;
            const lead = p.latest[0];
            const second = p.latest[1];
            const hasValidLeadImage = Boolean(lead?.image && !brokenImages[p.platform]);

            const cardBorder = isDark ? `${activeAccent}3d` : `${activeAccent}2e`;
            const subtleBorder = isDark ? `${activeAccent}29` : `${activeAccent}22`;
            const pillBg = isDark ? `${activeAccent}24` : `${activeAccent}16`;
            const pillBorder = isDark ? `${activeAccent}42` : `${activeAccent}30`;
            const logoBg = isDark ? `${activeAccent}1f` : `${activeAccent}12`;
            const cardShadow = isDark
              ? `0 12px 30px -20px ${activeAccent}45`
              : `0 10px 26px -20px ${activeAccent}38`;

            return (
              <article
                key={p.platform}
                data-platform-card={p.platform}
                data-platform={p.platform}
                data-accent={activeAccent}
                className={`${gridClass} relative w-full min-w-0 overflow-hidden rounded-2xl border bg-[var(--surface-raised)] flex flex-col transition-all duration-200 hover:-translate-y-0.5`}
              style={
                {
                  borderColor: cardBorder,
                  boxShadow: cardShadow,
                  '--hub-accent': activeAccent,
                } as React.CSSProperties
              }
            >
              <div
                aria-hidden="true"
                className="h-[3px] w-full shrink-0"
                style={{
                  background: `linear-gradient(90deg, ${activeAccent}, ${activeAccent}88)`,
                }}
              />

              <div className="p-5 flex-1 flex flex-col gap-4 min-w-0">
                <div className="flex items-start justify-between gap-3 min-w-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-12 h-11 rounded-xl flex items-center justify-center shrink-0 p-1.5 border"
                      style={{
                        backgroundColor: logoBg,
                        borderColor: pillBorder,
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={logoSrc}
                        alt={`شعار ${p.name}`}
                        width={40}
                        height={28}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-[17px] font-extrabold font-cairo text-text-primary leading-tight truncate">
                        {p.name}
                      </h3>
                      <p className="text-[11px] font-mono text-text-muted truncate mt-0.5" dir="ltr">
                        {meta.domain}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {typeof p.total === 'number' && p.total > 0 ? (
                      <span
                        data-platform-total={p.total}
                        className="text-[11px] font-bold font-mono px-2.5 py-1 rounded-full border whitespace-nowrap"
                        style={{
                          backgroundColor: pillBg,
                          borderColor: pillBorder,
                          color: activeAccent,
                        }}
                      >
                        {formatTotalLabel(p.total, meta.unit)}
                      </span>
                    ) : null}
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`زيارة ${p.name}`}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-full border inline-flex items-center gap-1 whitespace-nowrap transition-opacity hover:opacity-85 ${focusClass}`}
                      style={{
                        backgroundColor: pillBg,
                        borderColor: pillBorder,
                        color: activeAccent,
                      }}
                    >
                      <span>زيارة</span>
                      <ArrowUpLeft size={12} />
                    </a>
                  </div>
                </div>

                {lead ? (
                  <a
                    href={lead.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`flex-1 flex flex-col gap-3 rounded-xl p-3 bg-[var(--surface-base)] border transition-colors hover:opacity-95 min-w-0 ${focusClass}`}
                    style={{ borderColor: subtleBorder }}
                  >
                    {hasValidLeadImage ? (
                      <div
                        className={`w-full ${meta.featured ? 'h-44 sm:h-48' : 'h-36'} rounded-lg overflow-hidden bg-[var(--surface-raised)] shrink-0`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={lead.image}
                          alt={lead.title}
                          loading="lazy"
                          onError={() =>
                            setBrokenImages((prev) => ({ ...prev, [p.platform]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                        />
                      </div>
                    ) : (
                      <div
                        className={`w-full ${meta.featured ? 'h-44 sm:h-48' : 'h-36'} rounded-lg p-4 flex flex-col justify-between border shrink-0`}
                        style={{
                          background: isDark
                            ? `linear-gradient(135deg, ${activeAccent}22 0%, ${activeAccent}0a 100%)`
                            : `linear-gradient(135deg, ${activeAccent}16 0%, ${activeAccent}06 100%)`,
                          borderColor: pillBorder,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full"
                            style={{
                              backgroundColor: pillBg,
                              color: activeAccent,
                            }}
                          >
                            <Sparkles size={11} />
                            <span>إصدار مميز</span>
                          </span>
                          <span className="text-[11px] font-mono text-text-muted" dir="ltr">
                            {meta.domain}
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-medium text-text-primary leading-relaxed line-clamp-2">
                          {p.description}
                        </p>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      {lead.topic ? (
                        <span
                          className="px-2.5 py-0.5 rounded-full font-bold"
                          style={{
                            backgroundColor: pillBg,
                            color: activeAccent,
                          }}
                        >
                          {lead.topic}
                        </span>
                      ) : null}
                      {lead.date ? (
                        <span className="text-text-muted font-mono" dir="ltr">
                          {lead.date}
                        </span>
                      ) : null}
                    </div>

                    <h4 className="text-sm sm:text-[15px] font-bold font-cairo text-text-primary leading-snug line-clamp-2">
                      {lead.title}
                    </h4>

                    {lead.summary ? (
                      <p className="text-xs text-text-muted leading-relaxed line-clamp-2">
                        {lead.summary}
                      </p>
                    ) : null}
                  </a>
                ) : (
                  <div
                    className="flex-1 flex flex-col justify-between gap-3 rounded-xl p-4 bg-[var(--surface-base)] border min-w-0"
                    style={{ borderColor: subtleBorder }}
                  >
                    <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                      {loaded ? p.description : 'جاري تحميل أحدث المواد...'}
                    </p>
                  </div>
                )}

                {second ? (
                  <a
                    href={second.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`mt-auto rounded-xl px-3.5 py-2.5 bg-[var(--surface-base)] border text-xs font-medium text-text-primary flex items-center justify-between gap-2 transition-opacity hover:opacity-85 min-w-0 ${focusClass}`}
                    style={{ borderColor: subtleBorder }}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: activeAccent }}
                      />
                      <span className="truncate">{second.title}</span>
                    </span>
                    <ArrowUpLeft size={13} className="shrink-0" style={{ color: activeAccent }} />
                  </a>
                ) : (
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`mt-auto rounded-xl px-3.5 py-2.5 bg-[var(--surface-base)] border text-xs font-bold flex items-center justify-between gap-2 transition-opacity hover:opacity-85 min-w-0 ${focusClass}`}
                    style={{
                      color: activeAccent,
                      borderColor: pillBorder,
                    }}
                  >
                    <span className="truncate">تصفّح {p.name}</span>
                    <ArrowUpLeft size={13} className="shrink-0" />
                  </a>
                )}
              </div>
            </article>
          );
        })}
        </div>
      )}
    </section>
  );
}
