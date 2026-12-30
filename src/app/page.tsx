import type { Metadata } from 'next';
import PortalShell from '@/components/Portal/PortalShell';
import HomePortalClient from '@/components/Portal/HomePortalClient';

export const metadata: Metadata = {
  title: 'Ri88 | بوابة الأدوات العربية المجانية — 159 أداة فورية في متصفحك',
  description:
    '159 أداة عربية مجانية 100% تعمل محلياً في متصفحك بدون تسجيل: أدوات سعودية وزاتكا، PDF، صور وتصميم، نصوص عربية وSEO، وأدوات مطورين.',
  alternates: {
    canonical: 'https://www.ri88.org/',
  },
  openGraph: {
    title: 'Ri88 | بوابة الأدوات العربية المجانية',
    description:
      '159 أداة عربية مجانية 100% تعمل محلياً في متصفحك بدون تسجيل أو رفع ملفات.',
    url: 'https://www.ri88.org/',
    siteName: 'Ri88',
    locale: 'ar_SA',
    type: 'website',
  },
};

export default function HomePage() {
  return (
    <PortalShell activeNav="home">
      <HomePortalClient />
    </PortalShell>
  );
}
