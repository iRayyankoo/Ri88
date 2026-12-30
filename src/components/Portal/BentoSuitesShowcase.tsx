"use client";

import React, { useMemo } from 'react';
import Link from 'next/link';
import { ArrowUpLeft } from 'lucide-react';
import { tools, type Tool } from '@/data/tools';
import { getStudioByHubId } from '@/data/studios';

export type BentoHubId =
  | 'saudi'
  | 'pdf'
  | 'design'
  | 'marketing'
  | 'dev'
  | 'finance'
  | 'productivity';

export interface BentoHubMeta {
  id: BentoHubId;
  titleAr: string;
  keywordsAr: string;
  descAr: string;
  imageSrc: string;
  imageAlt: string;
  categories: readonly string[];
  layoutClass: string;
  imagePositionClass: string;
  surfaceClass: string;
  titleTextClass: string;
  subTextClass: string;
  badgeClass: string;
  ringActiveClass: string;
}

export const BENTO_HUBS: readonly BentoHubMeta[] = [
  {
    id: 'saudi',
    titleAr: 'السعودية والأعمال',
    keywordsAr: 'زاتكا · نهاية الخدمة · فواتير',
    descAr: 'حاسبات نظام العمل السعودي، الفاتورة الإلكترونية ZATCA QR، والوثائق التجارية.',
    imageSrc: '/assets/bento-3d/saudi.webp?v=2',
    imageAlt: 'مجسم ثلاثي الأبعاد لفاتورة زاتكا وعملات الريال السعودي',
    categories: ['saudi', 'business'],
    layoutClass: 'sm:col-span-2 lg:col-span-1 lg:row-span-2 min-h-[250px] lg:min-h-[388px]',
    imagePositionClass:
      '-top-7 -left-3 sm:-top-8 sm:left-4 lg:-top-6 lg:left-2 w-44 h-44 sm:w-52 sm:h-52 lg:w-[272px] lg:h-[272px]',
    surfaceClass:
      'bg-gradient-to-br from-[#58D684] via-[#45C773] to-[#2CB15E] shadow-[0_18px_36px_-14px_rgba(44,177,94,0.48)] dark:from-[#154A33] dark:via-[#113D2A] dark:to-[#0C2D1F] dark:border-emerald-400/30 dark:shadow-[0_18px_40px_-14px_rgba(16,185,129,0.28)]',
    titleTextClass: 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]',
    subTextClass: 'text-white/90 dark:text-emerald-100/80',
    badgeClass: 'bg-black/15 text-white border-white/25 dark:bg-emerald-400/15 dark:text-emerald-100 dark:border-emerald-300/25',
    ringActiveClass: 'ring-4 ring-emerald-400/60 dark:ring-emerald-400/70',
  },
  {
    id: 'pdf',
    titleAr: 'PDF والملفات',
    keywordsAr: 'توقيع · حماية · OCR · دمج',
    descAr: 'استوديو PDF متكامل: دمج، تقسيم، توقيع، حماية AES-256، تعتيم، OCR عربي، وتحويل محلياً داخل متصفحك.',
    imageSrc: '/assets/bento-3d/pdf.webp?v=2',
    imageAlt: 'مجسم ثلاثي الأبعاد لصفحات PDF ومشبك ورق',
    categories: ['pdf'],
    layoutClass: 'min-h-[178px] lg:min-h-[184px]',
    imagePositionClass: '-top-7 -left-3 w-36 h-36 sm:w-40 sm:h-40',
    surfaceClass:
      'bg-gradient-to-br from-[#F77B4F] via-[#EF683D] to-[#E2532B] shadow-[0_18px_34px_-14px_rgba(239,104,61,0.46)] dark:from-[#542419] dark:via-[#431B12] dark:to-[#32130D] dark:border-orange-400/30 dark:shadow-[0_18px_36px_-14px_rgba(249,115,22,0.24)]',
    titleTextClass: 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]',
    subTextClass: 'text-white/90 dark:text-orange-100/80',
    badgeClass: 'bg-black/15 text-white border-white/25 dark:bg-orange-400/15 dark:text-orange-100 dark:border-orange-300/25',
    ringActiveClass: 'ring-4 ring-orange-400/60 dark:ring-orange-400/70',
  },
  {
    id: 'design',
    titleAr: 'الصور والتصميم',
    keywordsAr: 'ضغط · مقاسات · ألوان',
    descAr: 'ضغط وتحويل الصور، مقاسات منصات التواصل، فاحص تباين WCAG، ولوحات الألوان.',
    imageSrc: '/assets/bento-3d/design.webp?v=2',
    imageAlt: 'مجسم ثلاثي الأبعاد لعدسة كاميرا ولوحة ألوان وإطار صور',
    categories: ['image', 'design', 'media'],
    layoutClass: 'min-h-[178px] lg:min-h-[184px]',
    imagePositionClass: '-top-7 -left-3 w-36 h-36 sm:w-40 sm:h-40',
    surfaceClass:
      'bg-gradient-to-br from-[#BC96F7] via-[#A67CEE] to-[#8C5CE1] shadow-[0_18px_34px_-14px_rgba(140,92,225,0.45)] dark:from-[#37225A] dark:via-[#2B1947] dark:to-[#201237] dark:border-violet-400/30 dark:shadow-[0_18px_36px_-14px_rgba(167,139,250,0.25)]',
    titleTextClass: 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]',
    subTextClass: 'text-white/90 dark:text-violet-100/80',
    badgeClass: 'bg-black/15 text-white border-white/25 dark:bg-violet-400/15 dark:text-violet-100 dark:border-violet-300/25',
    ringActiveClass: 'ring-4 ring-violet-400/60 dark:ring-violet-400/70',
  },
  {
    id: 'marketing',
    titleAr: 'النصوص والتسويق',
    keywordsAr: 'عربي · UTM · واتساب',
    descAr: 'تنظيف النصوص العربية والتشكيل، روابط UTM وواتساب، ومعاينة بطاقات SEO.',
    imageSrc: '/assets/bento-3d/marketing.webp?v=2',
    imageAlt: 'مجسم ثلاثي الأبعاد لمكبر صوت تسويقي وفقاعات بحث ونمو',
    categories: ['text', 'content', 'social', 'languages'],
    layoutClass: 'min-h-[178px] lg:min-h-[184px]',
    imagePositionClass: '-top-7 -left-3 w-36 h-36 sm:w-40 sm:h-40',
    surfaceClass:
      'bg-gradient-to-br from-[#62B5F7] via-[#489FEF] to-[#2F88E4] shadow-[0_18px_34px_-14px_rgba(47,136,228,0.45)] dark:from-[#153A5C] dark:via-[#102E4A] dark:to-[#0C2238] dark:border-sky-400/30 dark:shadow-[0_18px_36px_-14px_rgba(56,189,248,0.25)]',
    titleTextClass: 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]',
    subTextClass: 'text-white/90 dark:text-sky-100/80',
    badgeClass: 'bg-black/15 text-white border-white/25 dark:bg-sky-400/15 dark:text-sky-100 dark:border-sky-300/25',
    ringActiveClass: 'ring-4 ring-sky-400/60 dark:ring-sky-400/70',
  },
  {
    id: 'dev',
    titleAr: 'أدوات المطورين',
    keywordsAr: 'JSON · SQL · Regex',
    descAr: 'منسّق JSON وSQL، فاحص Regex، فاكك JWT، مولّد Hash وكلمات المرور، وCron.',
    imageSrc: '/assets/bento-3d/dev.webp?v=2',
    imageAlt: 'مجسم ثلاثي الأبعاد لأقواس الكود ونافذة برمجة وترس ذهبي',
    categories: ['developer'],
    layoutClass: 'min-h-[178px] lg:min-h-[184px]',
    imagePositionClass: '-top-7 -left-3 w-36 h-36 sm:w-40 sm:h-40',
    surfaceClass:
      'bg-gradient-to-br from-[#F7D156] via-[#EFC138] to-[#E2AD1E] shadow-[0_18px_34px_-14px_rgba(226,173,30,0.45)] dark:from-[#4C3910] dark:via-[#3D2D0B] dark:to-[#2D2107] dark:border-amber-400/30 dark:shadow-[0_18px_36px_-14px_rgba(251,191,36,0.24)]',
    titleTextClass: 'text-[#1E190C] dark:text-white',
    subTextClass: 'text-[#3B2E0E]/85 dark:text-amber-100/80',
    badgeClass: 'bg-black/10 text-[#1E190C] border-black/15 dark:bg-amber-400/15 dark:text-amber-100 dark:border-amber-300/25',
    ringActiveClass: 'ring-4 ring-amber-400/70 dark:ring-amber-400/70',
  },
  {
    id: 'finance',
    titleAr: 'المال والحاسبات',
    keywordsAr: 'زكاة · ضريبة · قروض',
    descAr: 'حاسبات الزكاة، ضريبة 15%، التمويل العقاري، الادخار، الميزانية، والصحة.',
    imageSrc: '/assets/bento-3d/finance.webp?v=2',
    imageAlt: 'مجسم ثلاثي الأبعاد لآلة حاسبة وعملات ذهبية ونسبة مئوية',
    categories: ['finance', 'health'],
    layoutClass: 'min-h-[178px] lg:min-h-[184px]',
    imagePositionClass: '-top-7 -left-3 w-36 h-36 sm:w-40 sm:h-40',
    surfaceClass:
      'bg-gradient-to-br from-[#69E2CE] via-[#4CD3BE] to-[#30BEA9] shadow-[0_18px_34px_-14px_rgba(48,190,169,0.45)] dark:from-[#104540] dark:via-[#0D3834] dark:to-[#092926] dark:border-teal-400/30 dark:shadow-[0_18px_36px_-14px_rgba(45,212,191,0.24)]',
    titleTextClass: 'text-[#082B27] dark:text-white',
    subTextClass: 'text-[#0B3B35]/85 dark:text-teal-100/80',
    badgeClass: 'bg-black/10 text-[#082B27] border-black/15 dark:bg-teal-400/15 dark:text-teal-100 dark:border-teal-300/25',
    ringActiveClass: 'ring-4 ring-teal-400/70 dark:ring-teal-400/70',
  },
  {
    id: 'productivity',
    titleAr: 'الإنتاجية والوقت',
    keywordsAr: 'هجري · QR · مؤقت',
    descAr: 'محوّل التاريخ الهجري أم القرى، مولّد QR والباركود، المؤقت، التعليم، والمهام.',
    imageSrc: '/assets/bento-3d/productivity.webp?v=2',
    imageAlt: 'مجسم ثلاثي الأبعاد لمؤقت وتقويم وقائمة مهام',
    categories: ['productivity', 'time', 'education', 'gaming'],
    layoutClass: 'lg:col-span-2 min-h-[178px] lg:min-h-[184px]',
    imagePositionClass: '-top-7 -left-2 sm:left-4 lg:-top-9 lg:left-8 w-36 h-36 sm:w-44 sm:h-44 lg:w-52 lg:h-52',
    surfaceClass:
      'bg-gradient-to-br from-[#F3B06B] via-[#EA9C4E] to-[#DF8634] shadow-[0_18px_34px_-14px_rgba(223,134,52,0.45)] dark:from-[#503015] dark:via-[#402510] dark:to-[#301B0B] dark:border-amber-300/30 dark:shadow-[0_18px_36px_-14px_rgba(251,146,60,0.24)]',
    titleTextClass: 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]',
    subTextClass: 'text-white/90 dark:text-orange-100/80',
    badgeClass: 'bg-black/15 text-white border-white/25 dark:bg-orange-400/15 dark:text-orange-100 dark:border-orange-300/25',
    ringActiveClass: 'ring-4 ring-orange-300/70 dark:ring-orange-400/70',
  },
] as const;

export function getBentoHubById(hubId: BentoHubId | null): BentoHubMeta | null {
  if (!hubId) return null;
  return BENTO_HUBS.find((h) => h.id === hubId) ?? null;
}

export function getToolsForBentoHub(hubId: BentoHubId, list: readonly Tool[] = tools): Tool[] {
  const hub = getBentoHubById(hubId);
  if (!hub) return [];
  const catSet = new Set(hub.categories);
  return list.filter((t) => !t.hidden && catSet.has(t.cat));
}

export interface BentoSuitesShowcaseProps {
  selectedHub: BentoHubId | null;
  onSelectHub: (hubId: BentoHubId) => void;
}

export default function BentoSuitesShowcase({
  selectedHub,
  onSelectHub,
}: BentoSuitesShowcaseProps) {
  const visibleTools = useMemo(() => tools.filter((t) => !t.hidden), []);

  const hubCounts = useMemo(() => {
    const map: Record<BentoHubId, number> = {
      saudi: 0,
      pdf: 0,
      design: 0,
      marketing: 0,
      dev: 0,
      finance: 0,
      productivity: 0,
    };
    for (const hub of BENTO_HUBS) {
      map[hub.id] = getToolsForBentoHub(hub.id, visibleTools).length;
    }
    return map;
  }, [visibleTools]);

  return (
    <section
      id="bento-hubs"
      data-portal-section="bento-hubs"
      aria-labelledby="bento-hubs-heading"
      className="max-w-7xl mx-auto px-4 sm:px-6"
      dir="rtl"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 mb-2">
        <div className="space-y-1">
          <h2
            id="bento-hubs-heading"
            className="text-xl sm:text-2xl font-black font-cairo text-text-primary tracking-tight"
          >
            اختر قسم الأدوات
          </h2>
          <p className="text-xs sm:text-sm text-text-muted font-cairo">
            اضغط على أي بطاقة لعرض أدواتها فوراً — جميع الـ{' '}
            <span className="font-mono font-bold text-brand-primary">{visibleTools.length}</span>{' '}
            أداة منظّمة في 7 أقسام رئيسية
          </p>
        </div>
      </div>

      {/* Asymmetric 3x3 Pop-Out 3D Bento Grid (Zero Orphan Gaps on Mobile, Tablet & Desktop) */}
      <div
        data-testid="bento-3d-grid"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-5 gap-y-8 pt-7"
      >
        {BENTO_HUBS.map((hub) => {
          const isSelected = selectedHub === hub.id;
          const count = hubCounts[hub.id];
          const studio = getStudioByHubId(hub.id);
          const hasStudio = Boolean(studio);

          const cardButton = (
            <button
              key={hasStudio ? undefined : hub.id}
              type="button"
              data-bento-card={hub.id}
              aria-pressed={isSelected}
              onClick={() => onSelectHub(hub.id)}
              className={`group relative overflow-visible text-right rounded-[28px] border border-white/30 transition-all duration-300 ease-out ${
                hasStudio ? 'w-full h-full' : `hover:-translate-y-1.5 ${hub.layoutClass}`
              } focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-primary cursor-pointer flex flex-col justify-between p-5 sm:p-6 ${hub.surfaceClass} ${
                isSelected ? hub.ringActiveClass : ''
              }`}
            >
              {/* Soft inner highlight sheen */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[28px] bg-gradient-to-tr from-black/10 via-transparent to-white/25 dark:from-black/25 dark:to-white/10"
              />

              {/* Pop-out 3D Clay Illustration (breaks cleanly out of top-left border!) */}
              <img
                src={hub.imageSrc}
                alt={hub.imageAlt}
                width={256}
                height={256}
                loading={hub.id === 'saudi' ? 'eager' : 'lazy'}
                decoding="async"
                className={`pointer-events-none select-none absolute z-10 object-contain drop-shadow-[0_18px_20px_rgba(0,0,0,0.22)] transition-transform duration-300 ease-out group-hover:-translate-y-2.5 group-hover:scale-105 group-hover:-rotate-2 ${hub.imagePositionClass}`}
              />

              {/* Top-right tool count pill */}
              <div className="relative z-10 flex items-center justify-start">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black font-cairo border backdrop-blur-xs ${hub.badgeClass}`}
                >
                  <span className="font-mono">{count}</span>
                  <span>أداة</span>
                </span>
              </div>

              {/* Bottom-right crisp title + 3-word highlight */}
              <div className="relative z-10 mt-auto pt-12 sm:pt-14 max-w-[68%] sm:max-w-[66%] space-y-1.5">
                <h3
                  className={`text-xl sm:text-2xl font-black font-cairo leading-tight tracking-tight ${hub.titleTextClass}`}
                >
                  {hub.titleAr}
                </h3>
                <p className={`text-xs sm:text-[13px] font-bold font-cairo leading-snug ${hub.subTextClass}`}>
                  {hub.keywordsAr}
                </p>
                <div
                  className={`inline-flex items-center gap-1 pt-1 text-[11px] font-black font-cairo opacity-85 group-hover:opacity-100 transition-opacity ${hub.titleTextClass}`}
                >
                  <span>{isSelected ? 'معروض بالأسفل' : 'استعراض الأدوات'}</span>
                  <ArrowUpLeft
                    className="w-3.5 h-3.5 transition-transform group-hover:-translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </button>
          );

          if (!studio) {
            return cardButton;
          }

          return (
            <div
              key={hub.id}
              className={`group relative ${hub.layoutClass} transition-transform duration-300 ease-out hover:-translate-y-1.5`}
            >
              {cardButton}
              <Link
                href={studio.href}
                data-testid={studio.bentoTestId}
                className={`absolute bottom-4 left-4 sm:bottom-5 sm:left-5 z-20 inline-flex items-center gap-1 px-3 py-1.5 rounded-full backdrop-blur-xs text-[11px] font-black font-cairo transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${studio.bentoPillClass}`}
              >
                <span>افتح الاستوديو</span>
                <ArrowUpLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
