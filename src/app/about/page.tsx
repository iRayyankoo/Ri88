import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ChevronLeft,
  ShieldCheck,
  Sparkles,
  Smartphone,
  Globe,
  ArrowUpLeft,
  Wrench,
  Mail,
} from 'lucide-react';
import { tools, categories } from '@/data/tools';
import PortalShell from '@/components/Portal/PortalShell';

export const metadata: Metadata = {
  title: 'عن بوابة Ri88 — أكثر من 155 أداة عربية مجانية تعمل محلياً | Ri88',
  description:
    'تعرف على بوابة Ri88 للأدوات العربية المجانية: أدوات سعودية (زاتكا، نهاية الخدمة، الزكاة، الهجري)، PDF، صور، نصوص عربية، ومطورين — 100% محلياً داخل متصفحك بدون تسجيل أو رفع ملفات.',
  alternates: {
    canonical: 'https://www.ri88.org/about',
  },
  openGraph: {
    title: 'عن بوابة Ri88 — أدوات عربية مجانية 100%',
    description:
      'بوابة عربية تجمع أكثر من 155 أداة فورية تعمل محلياً في المتصفح بدون تسجيل أو اشتراك.',
    url: 'https://www.ri88.org/about',
    siteName: 'Ri88',
    locale: 'ar_SA',
    type: 'website',
  },
};

const CORE_VALUES = [
  {
    title: 'مجانية بالكامل بلا قيود',
    desc: 'جميع الأدوات متاحة مجاناً للاستخدام الشخصي والمهني، بدون اشتراكات مخفية أو جدران تسجيل دخول.',
    icon: Sparkles,
  },
  {
    title: 'خصوصية مطلقة (معالجة محلية 100%)',
    desc: 'ملفات PDF والصور والفواتير والنصوص تُعالج داخل متصفحك عبر Web APIs وCanvas وWeb Crypto دون رفعها إلى أي خادم.',
    icon: ShieldCheck,
  },
  {
    title: 'مصممة للعربية والسوق السعودي',
    desc: 'دعم عربي RTL أصلي، حاسبات نظام العمل السعودي، زاتكا (TLV QR)، تقويم أم القرى، وتنظيف وتشكيل النصوص العربية.',
    icon: Wrench,
  },
  {
    title: 'تطبيق ويب سريع (PWA)',
    desc: 'تجربة سريعة على الجوال وسطح المكتب مع وضعين نهاري وليلي متزامنين عبر منظومة ri88.org.',
    icon: Smartphone,
  },
] as const;

const FLAGSHIP_GROUPS = [
  {
    title: 'الأدوات السعودية والأعمال',
    categoryHref: '/tools/saudi',
    links: [
      { label: 'مولّد رمز QR زاتكا', href: '/tools/saudi-zatca-qr' },
      { label: 'حاسبة نهاية الخدمة', href: '/tools/saudi-eos' },
      { label: 'منشئ الفاتورة الضريبية', href: '/tools/prod-inv' },
      { label: 'محول التاريخ الهجري', href: '/tools/hijri' },
    ],
  },
  {
    title: 'ملفات PDF والجداول',
    categoryHref: '/tools/pdf',
    links: [
      { label: 'دمج ملفات PDF', href: '/tools/pdf-merge' },
      { label: 'ضغط ملفات PDF', href: '/tools/pdf-compress' },
      { label: 'تقسيم ملفات PDF', href: '/tools/pdf-split' },
      { label: 'محول Excel/CSV ↔ JSON', href: '/tools/dev-json-csv' },
    ],
  },
  {
    title: 'الصور والتصميم',
    categoryHref: '/tools/images',
    links: [
      { label: 'ضغط الصور دفعة واحدة', href: '/tools/img-compress' },
      { label: 'مقاسات السوشيال ميديا', href: '/tools/img-social' },
      { label: 'مولّد QR والباركود', href: '/tools/qr' },
      { label: 'فاحص تباين WCAG', href: '/tools/design-contrast' },
    ],
  },
  {
    title: 'المال والحاسبات والصحة',
    categoryHref: '/tools/finance',
    links: [
      { label: 'حاسبة الزكاة الشاملة', href: '/tools/zakat' },
      { label: 'ضريبة القيمة المضافة 15%', href: '/tools/vat-calc' },
      { label: 'حاسبة صافي الراتب والتأمينات', href: '/tools/net-salary' },
      { label: 'حاسبة التمويل العقاري', href: '/tools/saudi-mortgage' },
    ],
  },
  {
    title: 'النصوص العربية والتسويق وSEO',
    categoryHref: '/tools?cat=text',
    links: [
      { label: 'منظف النص العربي', href: '/tools/cleaner' },
      { label: 'مولّد روابط UTM', href: '/tools/utm' },
      { label: 'منشئ رابط واتساب', href: '/tools/prod-wa-link' },
      { label: 'مقارن النصوص (Diff)', href: '/tools/dev-diff' },
    ],
  },
  {
    title: 'أدوات المطورين',
    categoryHref: '/tools/dev',
    links: [
      { label: 'منسق وفاحص JSON', href: '/tools/dev-json' },
      { label: 'مختبر التعابير Regex', href: '/tools/dev-regex' },
      { label: 'فاحص رموز JWT', href: '/tools/dev-jwt' },
      { label: 'مولّد كلمات المرور القوية', href: '/tools/password' },
    ],
  },
] as const;

const ECOSYSTEM_PLATFORMS = [
  { name: 'مدار التقنية', desc: 'أخبار وتقارير الذكاء الاصطناعي والتقنية', url: 'https://ai.ri88.org/' },
  { name: 'وراء الحملة', desc: 'دراسات وتحليلات التسويق والحملات الإبداعية', url: 'https://marketing.ri88.org/' },
  { name: 'جهة العميل', desc: 'قصص وتجارب تجربة العميل والتحول الخدمي', url: 'https://cx.ri88.org/' },
  { name: 'كيف انبنى؟', desc: 'دراسات هندسة البرمجيات وقرارات البناء التقني', url: 'https://build.ri88.org/' },
  { name: 'مختبر التصميم', desc: 'موسوعة أنظمة التصميم والمصادر والمعاينات التفاعلية', url: 'https://design.ri88.org/home' },
  { name: 'التواصل المباشر', desc: 'ملف الأعمال وقنوات التواصل', url: 'https://me.ri88.org/' },
] as const;

export default function AboutPage() {
  const totalTools = tools.filter((t) => !t.hidden).length;
  const activeCategoriesCount = categories.filter((c) => c.id !== 'all' && c.id !== 'favorites').length;

  return (
    <PortalShell
      activeNav="about"
      mainClassName="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-10"
    >
      {/* Breadcrumbs */}
      <nav aria-label="مسار التنقل" className="flex items-center gap-1.5 text-xs font-cairo text-text-muted">
        <Link href="/" className="hover:text-brand-primary">
          الرئيسية
        </Link>
        <ChevronLeft className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
        <span className="font-bold text-text-primary" aria-current="page">
          عن المنصة
        </span>
      </nav>

      {/* Hero */}
      <section className="rounded-3xl bg-surface-raised border border-border-subtle p-6 sm:p-10 space-y-5 shadow-xs">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-bold font-cairo">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>مبادرة رقمية سعودية مجانية 100%</span>
        </div>

        <h1 className="text-2xl sm:text-4xl font-black font-cairo text-text-primary tracking-tight leading-tight">
          عن بوابة أدوات Ri88
        </h1>

        <p className="text-sm sm:text-base text-text-muted font-cairo leading-relaxed max-w-3xl">
          تجمع بوابة <strong className="text-text-primary">Ri88 (www.ri88.org)</strong>{' '}
          <span className="font-mono font-bold text-brand-primary">{totalTools}</span> أداة عربية يومية موزعة على{' '}
          <span className="font-mono font-bold text-brand-primary">{activeCategoriesCount}</span> تصنيفاً عملياً — صُممت
          لتعمل فوراً ومحلياً داخل متصفحك بسرعة عالية وواجهة عربية نظيفة دون تسجيل دخول أو رفع ملفات.
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link
            href="/tools"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-bold font-cairo hover:opacity-95 transition-opacity"
          >
            <span>تصفح جميع الأدوات</span>
            <ArrowUpLeft className="w-4 h-4" aria-hidden="true" />
          </Link>
          <a
            href="https://me.ri88.org/#contact"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary text-sm font-bold font-cairo transition-colors"
          >
            <Mail className="w-4 h-4" aria-hidden="true" />
            <span>تواصل معنا</span>
          </a>
        </div>
      </section>

      {/* Mission & Core Values */}
      <section aria-labelledby="values-heading" className="space-y-4">
        <h2 id="values-heading" className="text-xl sm:text-2xl font-black font-cairo text-text-primary">
          رسالتنا والمبادئ الأساسية
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {CORE_VALUES.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="p-5 sm:p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5"
              >
                <div className="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 text-brand-primary flex items-center justify-center">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-base font-black font-cairo text-text-primary">{item.title}</h3>
                <p className="text-xs sm:text-sm text-text-muted font-cairo leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Flagship Tool Suites */}
      <section aria-labelledby="suites-heading" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="suites-heading" className="text-xl sm:text-2xl font-black font-cairo text-text-primary">
            الاستوديوهات والمجموعات الرئيسية
          </h2>
          <Link href="/tools" className="text-xs font-bold font-cairo text-brand-primary hover:underline">
            عرض الكل ({totalTools})
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FLAGSHIP_GROUPS.map((group) => (
            <div
              key={group.title}
              className="p-5 rounded-2xl bg-surface-raised border border-border-subtle space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-black font-cairo text-text-primary">
                  {group.title}
                </h3>
                <Link
                  href={group.categoryHref}
                  className="text-xs font-bold font-cairo text-brand-primary hover:underline shrink-0"
                >
                  المزيد
                </Link>
              </div>
              <ul className="space-y-1.5 text-xs sm:text-sm font-cairo">
                {group.links.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="text-text-muted hover:text-brand-primary transition-colors inline-flex items-center gap-1"
                    >
                      <span>• {item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Ri88 Ecosystem */}
      <section aria-labelledby="ecosystem-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Globe className="w-5 h-5 text-brand-primary" aria-hidden="true" />
          <h2 id="ecosystem-heading" className="text-xl sm:text-2xl font-black font-cairo text-text-primary">
            منظومة Ri88 الرقمية
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {ECOSYSTEM_PLATFORMS.map((platform) => (
            <a
              key={platform.url}
              href={platform.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group p-4 rounded-2xl bg-surface-raised border border-border-subtle hover:border-brand-primary/50 transition-colors space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black font-cairo text-text-primary group-hover:text-brand-primary transition-colors">
                  {platform.name}
                </h3>
                <ArrowUpLeft
                  className="w-4 h-4 text-text-muted group-hover:text-brand-primary shrink-0"
                  aria-hidden="true"
                />
              </div>
              <p className="text-xs text-text-muted font-cairo leading-relaxed">{platform.desc}</p>
            </a>
          ))}
        </div>
      </section>

      {/* Legal & Contact Footer Card */}
      <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-black font-cairo text-text-primary">الشفافية والسياسات</h2>
          <p className="text-xs sm:text-sm text-text-muted font-cairo">
            اطّلع على سياسة الخصوصية وشروط الاستخدام أو تواصل معنا لأي اقتراح أو ملاحظة.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold font-cairo">
          <Link
            href="/privacy"
            className="px-4 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
          >
            سياسة الخصوصية
          </Link>
          <Link
            href="/terms"
            className="px-4 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
          >
            الشروط والأحكام
          </Link>
          <a
            href="https://me.ri88.org/#contact"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-brand-primary text-white hover:opacity-95 transition-opacity"
          >
            تواصل معنا
          </a>
        </div>
      </section>
    </PortalShell>
  );
}
