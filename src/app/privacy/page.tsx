import type { Metadata } from 'next';
import Link from 'next/link';
import { ChevronLeft, ShieldCheck, ExternalLink } from 'lucide-react';
import PortalShell from '@/components/Portal/PortalShell';

export const metadata: Metadata = {
  title: 'سياسة الخصوصية وحماية البيانات | Ri88',
  description:
    'سياسة الخصوصية لبوابة أدوات Ri88 (www.ri88.org): المعالجة المحلية داخل المتصفح، مفاتيح التخزين المحلي، ملفات الارتباط، وإفصاحات إعلانات Google AdSense.',
  alternates: {
    canonical: 'https://www.ri88.org/privacy',
  },
  openGraph: {
    title: 'سياسة الخصوصية وحماية البيانات | Ri88',
    description:
      'معالجة محلية 100% داخل متصفحك، شفافية كاملة في التخزين المحلي وملفات الارتباط، وإفصاحات Google AdSense.',
    url: 'https://www.ri88.org/privacy',
    siteName: 'Ri88',
    locale: 'ar_SA',
    type: 'website',
  },
};

export default function PrivacyPage() {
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
          سياسة الخصوصية
        </span>
      </nav>

      {/* Header */}
      <header className="rounded-3xl bg-surface-raised border border-border-subtle p-6 sm:p-8 space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-bold font-cairo">
          <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
          <span>الخصوصية والشفافية</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-black font-cairo text-text-primary tracking-tight">
          سياسة الخصوصية وحماية البيانات
        </h1>
        <p className="text-sm sm:text-base text-text-muted font-cairo leading-relaxed">
          توضح هذه السياسة كيفية التعامل مع بياناتك عند استخدام بوابة أدوات Ri88 (www.ri88.org)، بما يشمل
          مبدأ المعالجة المحلية داخل المتصفح، مفاتيح التخزين المحلي، ملفات الارتباط، وإعلانات Google AdSense.
        </p>
        <p className="text-xs font-bold font-cairo text-text-muted">
          <time dateTime="2026-12-28">آخر تحديث: 28 ديسمبر 2026</time>
        </p>
      </header>

      {/* Policy Sections */}
      <article className="space-y-5 font-cairo">
        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5">
          <h2 className="text-lg font-black text-text-primary">١. نطاق السياسة وهوية الجهة المشغّلة</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            تشمل هذه السياسة بوابة الأدوات <strong className="text-text-primary">https://www.ri88.org</strong> والمنصات
            المرتبطة ضمن نطاق <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base" dir="ltr">*.ri88.org</code>،
            وهي مبادرة رقمية عربية مستقلة ضمن منظومة Ri88. عند انتقالك عبر روابط خارجية إلى مواقع أخرى، تطبق سياسات الخصوصية
            الخاصة بتلك المواقع.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5">
          <h2 className="text-lg font-black text-text-primary">
            ٢. مبدأ المعالجة المحلية 100% (ملفاتك لا تغادر جهازك)
          </h2>
          <p className="text-sm text-text-muted leading-relaxed">
            جميع الأدوات الـ 159 في بوابة Ri88 — بما فيها أدوات PDF، ضغط وتحويل الصور، مولّد رمز QR زاتكا والفواتير،
            حاسبات نهاية الخدمة والزكاة وضريبة القيمة المضافة، تنظيف النصوص العربية، وأدوات المطورين — تعمل محلياً
            بالكامل داخل متصفحك.
          </p>
          <p className="text-sm text-text-muted leading-relaxed">
            لا يتم رفع ملفاتك أو مستنداتك أو بياناتك الحساسة إلى خوادم Ri88، ولا نطلب منك تسجيل الدخول أو إنشاء حساب
            لاستخدام أي أداة.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-3">
          <h2 className="text-lg font-black text-text-primary">٣. التخزين المحلي وملفات الارتباط (Cookies)</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            لتخصيص تجربتك محلياً دون الحاجة لحساب، نستخدم مفاتيح تخزين محدودة على جهازك فقط:
          </p>
          <ul className="space-y-2 text-sm text-text-muted leading-relaxed list-disc list-inside">
            <li>
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
                localStorage[&apos;ri88_favorites&apos;]
              </code>
              : حفظ قائمة أدواتك المفضلة محلياً على متصفحك.
            </li>
            <li>
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
                localStorage[&apos;ri88_recent_tools_v1&apos;]
              </code>
              : حفظ آخر الأدوات المستخدمة (حتى 10 أدوات) للوصول السريع، مع إمكانية المسح بضغطة زر.
            </li>
            <li>
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
                localStorage[&apos;theme&apos;]
              </code>{' '}
              و{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
                localStorage[&apos;accent&apos;]
              </code>{' '}
              وكوكي{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
                ri88_theme
              </code>{' '}
              (على النطاق{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
                .ri88.org
              </code>
              ،{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
                SameSite=Lax
              </code>
              ): لمزامنة الوضع النهاري/الليلي ولون الهوية تلقائياً عبر منصات <code dir="ltr">*.ri88.org</code> دون أي بيانات تعريف شخصية.
            </li>
          </ul>
          <p className="text-sm text-text-muted leading-relaxed">
            قد تحتفظ خوادم الاستضافة والحماية (Vercel وCloudflare) بسجلات تقنية أساسية (مثل عنوان IP ونوع المتصفح وتوقيت الطلب)
            لضمان استقرار الخدمة والحماية من الإساءة.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-3">
          <h2 className="text-lg font-black text-text-primary">٤. إعلانات Google AdSense وملفات الارتباط الإعلانية</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            تستخدم بوابة Ri88 خدمة <strong className="text-text-primary">Google AdSense</strong> (معرّف الناشر:{' '}
            <code className="font-mono text-xs px-1.5 py-0.5 rounded bg-surface-base text-text-primary" dir="ltr">
              ca-pub-3947693179011741
            </code>{' '}
            وملف التحقق{' '}
            <a href="/ads.txt" className="text-brand-primary hover:underline font-mono text-xs" dir="ltr">
              /ads.txt
            </a>
            ) لدعم تقديم جميع الأدوات مجاناً بالكامل.
          </p>
          <p className="text-sm text-text-muted leading-relaxed">
            قد تستخدم Google وشركاؤها الإعلانيون ملفات تعريف الارتباط أو معرّفات المتصفح لعرض إعلانات ملائمة بناءً على زياراتك
            السابقة لهذا الموقع أو مواقع أخرى، ولقياس الأداء ومنع الزيارات غير الصالحة. لا تتداخل الإعلانات مع مساحات إدخال
            أو نتائج الأدوات ولا تطّلع أبداً على الملفات المعالجة محلياً داخل متصفحك.
          </p>
          <ul className="space-y-2 text-sm text-text-muted leading-relaxed list-disc list-inside">
            <li>
              إدارة أو إيقاف الإعلانات المخصصة عبر{' '}
              <a
                href="https://myadcenter.google.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-primary font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>إعدادات إعلانات Google (My Ad Center)</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </li>
            <li>
              الاطلاع على{' '}
              <a
                href="https://policies.google.com/technologies/partner-sites?hl=ar"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-primary font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>كيفية استخدام Google للبيانات عند استخدام مواقع الشركاء</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </li>
            <li>
              ضبط تفضيلات شبكات الإعلانات المشاركة عبر{' '}
              <a
                href="https://optout.aboutads.info/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-primary font-bold hover:underline inline-flex items-center gap-1"
              >
                <span>AboutAds (optout.aboutads.info)</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </li>
          </ul>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-2.5">
          <h2 className="text-lg font-black text-text-primary">٥. الروابط الخارجية وأمن البيانات</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            قد تحتوي صفحات البوابة على روابط لمنصات أخرى ضمن منظومة Ri88 أو لمراجع خارجية. نحن غير مسؤولين عن ممارسات
            الخصوصية أو محتوى المواقع الخارجية، وننصح دائماً بمراجعة سياسات الخصوصية الخاصة بها.
          </p>
        </section>

        <section className="p-6 rounded-2xl bg-surface-raised border border-border-subtle space-y-3">
          <h2 className="text-lg font-black text-text-primary">٦. حقوقك والتواصل معنا</h2>
          <p className="text-sm text-text-muted leading-relaxed">
            لك كامل الحق في مسح بيانات التخزين المحلي وملفات الارتباط من إعدادات متصفحك في أي وقت، أو التواصل معنا لأي
            استفسار يتعلق بالخصوصية عبر{' '}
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
            <a
              href="/privacy.html"
              className="px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
            >
              النسخة الثابتة (privacy.html)
            </a>
            <Link
              href="/terms"
              className="px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
            >
              شروط الاستخدام
            </Link>
            <Link
              href="/about"
              className="px-3.5 py-2 rounded-xl bg-surface-base border border-border-subtle text-text-primary hover:border-brand-primary/50 hover:text-brand-primary transition-colors"
            >
              عن المنصة
            </Link>
          </div>
        </section>
      </article>
    </PortalShell>
  );
}
