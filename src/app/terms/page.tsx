import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft, FileText, AlertTriangle } from 'lucide-react';
import PortalShell from '@/components/Portal/PortalShell';

export const metadata: Metadata = {
  title: 'شروط الاستخدام وإخلاء المسؤولية | Ri88',
  description:
    'شروط استخدام بوابة أدوات Ri88 المجانية (www.ri88.org)، حدود الاستخدام المقبول، الملكية الفكرية، وإخلاء المسؤولية المهنية للحاسبات المالية والقانونية والصحية.',
  alternates: {
    canonical: 'https://www.ri88.org/terms',
  },
  openGraph: {
    title: 'شروط الاستخدام وإخلاء المسؤولية | Ri88',
    description:
      'ضوابط الاستخدام المجاني والمقبول وإخلاء المسؤولية المهنية لبوابة أدوات Ri88.',
    url: 'https://www.ri88.org/terms',
    siteName: 'Ri88',
    locale: 'ar_SA',
    type: 'website',
  },
};

export default function TermsPage() {
  return (
    <PortalShell
      activeNav="legal"
      mainClassName="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8"
    >
      {/* Breadcrumbs */}
      <nav aria-label="مسار التنقل" className="flex items-center gap-1.5 text-xs font-cairo text-text-muted">
        <Link href="/" className="hover:text-brand-primary">
          الرئيسية
        </Link>
        <ChevronLeft className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
        <span className="font-bold text-text-primary" aria-current="page">
          الشروط والأحكام
        </span>
      </nav>

      {/* Header */}
      <header className="rounded-3xl bg-surface-raised border border-border-subtle p-6 sm:p-8 space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-bold font-cairo">
          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
          <span>الشروط والأحكام</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-black font-cairo text-text-primary tracking-tight">
          شروط الاستخدام وإخلاء المسؤولية
        </h1>
        <p className="text-sm sm:text-base text-text-muted font-cairo leading-relaxed">
          تحكم هذه الشروط استخدامك لبوابة أدوات Ri88 المجانية (www.ri88.org) وجميع الأدوات والحاسبات المتاحة عبرها.
        </p>
        <p className="text-xs font-bold font-cairo text-text-muted">
          <time dateTime="2026-12-28">آخر تحديث: 28 ديسمبر 2026</time>
        </p>
      </header>

      {/* Terms Sections */}
      <article className="space-y-5 font-cairo">
        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5">
          <h2 className="text-lg font-black text-text-primary">١. القبول والنطاق</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            باستخدامك لبوابة <strong className="text-text-primary">https://www.ri88.org</strong> أو أي من أدواتها
            المجانية، فإنك توافق على الالتزام بهذه الشروط والأحكام وبسياسة الخصوصية المرتبطة بها.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5">
          <h2 className="text-lg font-black text-text-primary">٢. الاستخدام المجاني والمقبول</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            جميع الأدوات في بوابة Ri88 متاحة مجاناً بالكامل للاستخدام الشخصي والتجاري المشروع دون اشتراك. يُحظر إساءة
            استخدام الخدمة، أو محاولة تعطيل البنية التحتية، أو إرسال طلبات آلية مفرطة، أو استخدام الأدوات في أي نشاط
            مخالف للأنظمة المعمول بها.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5">
          <h2 className="text-lg font-black text-text-primary">
            ٣. المعالجة المحلية ومسؤولية النسخ الاحتياطي
          </h2>
          <p className="text-sm text-text-muted leading-relaxed">
            لأن جميع الأدوات تعمل محلياً داخل متصفحك ولا تحتفظ خوادمنا بنسخ من ملفاتك أو مدخلاتك، فإنك تتحمل كامل
            المسؤولية عن حفظ مخرجاتك والاحتفاظ بنسخ احتياطية آمنة من ملفاتك الأصلية قبل معالجتها أو تعديلها.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-amber-500/30 space-y-3">
          <div className="flex items-center gap-2 text-amber-500">
            <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-black text-text-primary">
              ٤. إخلاء المسؤولية المهنية (الحاسبات المالية والقانونية والصحية)
            </h2>
          </div>
          <p className="text-sm text-text-muted leading-relaxed">
            تُقدَّم جميع الأدوات «كما هي» (<span dir="ltr">As Is</span>) دون أي ضمانات صريحة أو ضمنية، وذلك لأغراض
            المساعدة والتقدير والإنتاجية اليومية.
          </p>
          <p className="text-sm text-text-muted leading-relaxed">
            نتائج حاسبات نظام العمل السعودي (نهاية الخدمة والإجازات)، وحاسبات الزكاة وضريبة القيمة المضافة (15%)،
            وفواتير ورموز QR زاتكا، والحاسبات الصحية (مثل مؤشر كتلة الجسم والسعرات والحمل) هي نتائج إرشادية فقط ولا
            تُعد استشارة قانونية أو محاسبية أو شرعية أو طبية رسمية. يُنصح دائماً بالتحقق لدى الجهات الرسمية المختصة
            (مثل وزارة الموارد البشرية والتنمية الاجتماعية، هيئة الزكاة والضريبة والجمارك ZATCA، أو الطبيب المختص)
            عند اتخاذ قرارات رسمية أو ملزمة.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5">
          <h2 className="text-lg font-black text-text-primary">٥. الملكية الفكرية والإعلانات</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            حقوق العلامة التجارية وتصميم الواجهة البرمجية لبوابة Ri88 محفوظة للجهة المشغّلة. في المقابل، تبقى جميع
            الملفات والمخرجات التي تُنشئها أو تعالجها عبر الأدوات (مثل ملفات PDF والصور والفواتير والنصوص) ملكاً خالصاً
            لك. قد تعرض البوابة إعلانات عبر Google AdSense لدعم استمرارية التشغيل المجاني.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-3">
          <h2 className="text-lg font-black text-text-primary">٦. التعديلات والتواصل</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            نحتفظ بحق تحديث هذه الشروط عند الحاجة مع تحديث التاريخ الظاهر أعلى الصفحة. لأي استفسار أو ملاحظة، تواصل
            معنا عبر{' '}
            <a
              href="https://me.ri88.org/#contact"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-primary font-bold hover:underline"
            >
              صفحة التواصل المباشر (me.ri88.org)
            </a>
            .
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3 text-xs font-bold">
            <Link
              href="/privacy"
              className="px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
            >
              سياسة الخصوصية
            </Link>
            <Link
              href="/about"
              className="px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
            >
              عن المنصة
            </Link>
            <Link
              href="/tools"
              className="px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
            >
              دليل الأدوات
            </Link>
          </div>
        </section>
      </article>
    </PortalShell>
  );
}
