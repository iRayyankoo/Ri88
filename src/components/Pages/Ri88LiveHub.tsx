"use client";
import React, { useEffect, useState } from 'react';
import { ArrowUpLeft, Radio } from 'lucide-react';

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

const FALLBACK_PLATFORMS: HubPlatform[] = [
  { platform: 'ai', name: 'مدار التقنية', description: 'أخبار التقنية والذكاء الاصطناعي', accent: '#2563eb', url: 'https://ai.ri88.info/', latest: [] },
  { platform: 'marketing', name: 'وراء الحملة', description: 'أخبار التسويق والحملات الإعلانية', accent: '#1f7a5c', url: 'https://marketing.ri88.info/', latest: [] },
  { platform: 'cx', name: 'جهة العميل', description: 'الخدمة بعيون اللي يستخدمها', accent: '#9333ea', url: 'https://cx.ri88.info/', latest: [] },
  { platform: 'build', name: 'كيف انبنى؟', description: 'دراسات مشاريع رقمية وهندسة بناء', accent: '#d97706', url: 'https://build.ri88.info/', latest: [] },
  { platform: 'design', name: 'مختبر التصميم', description: 'أنظمة التصميم والمعاينات التفاعلية الحيّة', accent: '#6366f1', url: 'https://design.ri88.info/home', latest: [] },
];

export default function Ri88LiveHub() {
  const [platforms, setPlatforms] = useState<HubPlatform[]>(FALLBACK_PLATFORMS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/ri88-hub')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && Array.isArray(d?.platforms) && d.platforms.length) {
          setPlatforms(d.platforms);
          setLoaded(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return (
    <section id="platforms" className="relative z-10 py-10 sm:py-16 px-4 sm:px-8 max-w-7xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-7">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold px-3 py-1 rounded-full bg-brand-primary/10 text-brand-primary mb-2.5">
            <Radio size={13} className="animate-pulse" />
            <span>منظومة منصات Ri88 · بث حيّ</span>
          </div>
          <h2 className="text-xl sm:text-3xl font-black font-cairo text-text-primary">
            أحدث ما نُشر عبر المنصات الخمس
          </h2>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            تحديث تلقائي مباشر من مدار التقنية، وراء الحملة، جهة العميل، كيف انبنى؟، ومختبر التصميم.
          </p>
        </div>
        <a
          href="/ri88-app/index.html"
          className="btn-outline-accent text-xs py-2 px-4 inline-flex items-center gap-1.5"
        >
          <span>فتح تطبيق المنظومة</span>
          <ArrowUpLeft size={14} />
        </a>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {platforms.map((p) => {
          const lead = p.latest[0];
          const second = p.latest[1];
          return (
            <div
              key={p.platform}
              className="group rounded-2xl border border-border-subtle bg-surface-card/80 backdrop-blur-md p-5 flex flex-col justify-between gap-4 hover:border-brand-primary/40 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.accent, boxShadow: `0 0 12px ${p.accent}` }}
                    />
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-base font-extrabold text-text-primary hover:underline"
                    >
                      {p.name}
                    </a>
                  </div>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-text-muted hover:text-text-primary inline-flex items-center gap-1"
                  >
                    <span>زيارة</span>
                    <ArrowUpLeft size={12} />
                  </a>
                </div>

                {lead ? (
                  <a
                    href={lead.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block space-y-2.5 group/card"
                  >
                    {lead.image ? (
                      <div className="w-full h-36 rounded-xl overflow-hidden bg-surface-base border border-border-subtle">
                        <img
                          src={lead.image}
                          alt={lead.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover/card:scale-105 transition-transform duration-300"
                        />
                      </div>
                    ) : null}
                    <div className="flex items-center gap-2 text-[11px] text-text-muted">
                      {lead.topic ? (
                        <span
                          className="px-2 py-0.5 rounded-full font-semibold"
                          style={{ backgroundColor: `${p.accent}1f`, color: p.accent }}
                        >
                          {lead.topic}
                        </span>
                      ) : null}
                      {lead.date ? <span dir="ltr">{lead.date}</span> : null}
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-text-primary leading-snug group-hover/card:text-brand-primary transition-colors line-clamp-2">
                      {lead.title}
                    </h3>
                    {lead.summary ? (
                      <p className="text-xs text-text-muted leading-relaxed line-clamp-2">
                        {lead.summary}
                      </p>
                    ) : null}
                  </a>
                ) : (
                  <p className="text-xs text-text-muted leading-relaxed">
                    {loaded ? p.description : 'جاري تحميل أحدث المواد...'}
                  </p>
                )}
              </div>

              {second ? (
                <a
                  href={second.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pt-3 border-t border-border-subtle text-xs text-text-muted hover:text-text-primary flex items-center justify-between gap-2"
                >
                  <span className="truncate">{second.title}</span>
                  <ArrowUpLeft size={12} className="shrink-0" />
                </a>
              ) : (
                <a
                  href={p.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="pt-3 border-t border-border-subtle text-xs font-semibold flex items-center justify-between"
                  style={{ color: p.accent }}
                >
                  <span>تصفّح {p.name}</span>
                  <ArrowUpLeft size={13} />
                </a>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
