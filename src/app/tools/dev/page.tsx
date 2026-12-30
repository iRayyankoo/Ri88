import React from 'react';
import type { Metadata } from 'next';
import PortalShell from '@/components/Portal/PortalShell';
import HubStudioClient from '@/components/Portal/HubStudioClient';
import { serializeJsonLd } from '@/data/tool-seo';
import { tools } from '@/data/tools';
import { DEV_STUDIO_GROUPS } from './studioGroups';

const BASE_URL = 'https://www.ri88.org';
const DEV_CATEGORIES = ['developer'] as const;
const DEV_CAT_SET = new Set<string>(DEV_CATEGORIES);

export const metadata: Metadata = {
    title: 'استوديو المطورين والـ AI — أدوات برمجة محلية 100% | Ri88',
    description:
        'استوديو المطورين في Ri88: منسّق JSON وSQL، فاحص JWT، مولّد Hash SHA-256، مختبر Regex، جداول Cron، محوّل Unix وBase64، مقارنة Diff، ووسوم Meta تعمل محلياً 100% في متصفحك.',
    alternates: {
        canonical: `${BASE_URL}/tools/dev`,
    },
    openGraph: {
        title: 'استوديو المطورين والـ AI — معالجة محلية 100% | Ri88',
        description:
            'أدوات JSON وSQL وJWT وRegex وCron وHash وBase64 تعمل بالكامل داخل متصفحك بخصوصية تامة وبصفر إرسال لأي خادم.',
        url: `${BASE_URL}/tools/dev`,
        siteName: 'Ri88',
        locale: 'ar_SA',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'استوديو المطورين والـ AI | Ri88',
        description:
            'جميع أدوات المطورين في استوديو واحد سريع ومجاني ويعمل محلياً 100% داخل متصفحك.',
    },
};

export default function DevStudioPage() {
    const studioTools = tools.filter((t) => !t.hidden && DEV_CAT_SET.has(t.cat));

    const collectionJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'استوديو المطورين والـ AI — Ri88',
        description:
            'أدوات برمجية وتقنية احترافية تعمل محلياً 100% داخل المتصفح لتنسيق البيانات والتشفير والجدولة والويب.',
        url: `${BASE_URL}/tools/dev`,
        inLanguage: 'ar',
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: studioTools.length,
            itemListElement: studioTools.map((tool, index) => ({
                '@type': 'ListItem',
                position: index + 1,
                name: tool.titleAr,
                url: `${BASE_URL}/tools/${tool.id}`,
            })),
        },
    };

    const breadcrumbJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
            {
                '@type': 'ListItem',
                position: 1,
                name: 'الرئيسية',
                item: `${BASE_URL}/`,
            },
            {
                '@type': 'ListItem',
                position: 2,
                name: 'الأدوات',
                item: `${BASE_URL}/tools`,
            },
            {
                '@type': 'ListItem',
                position: 3,
                name: 'استوديو المطورين والـ AI',
                item: `${BASE_URL}/tools/dev`,
            },
        ],
    };

    return (
        <PortalShell
            activeNav="tools"
            mainClassName="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8"
        >
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: serializeJsonLd(collectionJsonLd) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd) }}
            />
            <HubStudioClient
                studioId="dev"
                breadcrumbTitleAr="استوديو المطورين والـ AI"
                titleAr="استوديو المطورين والـ AI"
                subtitleAr="أدوات تنسيق JSON وSQL وتحويل CSV ومقارنة Diff، وفحص JWT وتوليد الهاش وBase64 وRegex وCron وUnix — تعمل بالكامل داخل متصفحك بخصوصية تامة للأكواد والرموز الحساسة."
                privacyBadgeAr="معالجة محلية 100% — أكوادك ورموزك لا تغادر جهازك"
                searchPlaceholderAr={`ابحث داخل ${studioTools.length} أداة مطورين... JSON، SQL، JWT، Regex، Cron، Base64، Hash`}
                searchAriaLabelAr="ابحث في أدوات استوديو المطورين والـ AI"
                tablistAriaLabelAr="مجموعات استوديو المطورين والـ AI"
                emptyHintAr="جرّب البحث بكلمات مثل: JSON، SQL، JWT، Regex، Cron، Base64، أو Unix."
                categories={DEV_CATEGORIES}
                groups={DEV_STUDIO_GROUPS}
            />
        </PortalShell>
    );
}
