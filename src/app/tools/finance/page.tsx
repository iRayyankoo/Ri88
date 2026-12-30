import React from 'react';
import type { Metadata } from 'next';
import PortalShell from '@/components/Portal/PortalShell';
import HubStudioClient from '@/components/Portal/HubStudioClient';
import { serializeJsonLd } from '@/data/tool-seo';
import { tools } from '@/data/tools';
import { FINANCE_STUDIO_GROUPS } from './studioGroups';

const BASE_URL = 'https://www.ri88.org';
const FINANCE_CATEGORIES = ['finance', 'health'] as const;
const FINANCE_CAT_SET = new Set<string>(FINANCE_CATEGORIES);

export const metadata: Metadata = {
    title: 'استوديو المال والحاسبات والصحة — 32 أداة محلية 100% | Ri88',
    description:
        'استوديو المال والحاسبات والصحة في Ri88: حاسبة الزكاة وضريبة القيمة المضافة 15% وصافي الراتب والتأمينات والتمويل العقاري والقروض والادخار وFIRE وحاسبات الصحة واللياقة محلياً 100%.',
    alternates: {
        canonical: `${BASE_URL}/tools/finance`,
    },
    openGraph: {
        title: 'استوديو المال والحاسبات والصحة — معالجة محلية 100% | Ri88',
        description:
            'حاسبات الزكاة والضريبة والراتب والتمويل العقاري والاستثمار والصحة واللياقة تعمل محلياً 100% داخل متصفحك بخصوصية تامة.',
        url: `${BASE_URL}/tools/finance`,
        siteName: 'Ri88',
        locale: 'ar_SA',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'استوديو المال والحاسبات والصحة | Ri88',
        description:
            '32 حاسبة مالية وصحية عربية في استوديو واحد سريع ومجاني ويعمل محلياً 100% بدون تسجيل.',
    },
};

export default function FinanceStudioPage() {
    const studioTools = tools.filter((t) => !t.hidden && FINANCE_CAT_SET.has(t.cat));

    const collectionJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'استوديو المال والحاسبات — Ri88',
        description:
            '32 حاسبة مالية وصحية عربية تعمل محلياً 100% داخل المتصفح للزكاة والضريبة والرواتب والتمويل والاستثمار واللياقة.',
        url: `${BASE_URL}/tools/finance`,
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
                name: 'استوديو المال والحاسبات',
                item: `${BASE_URL}/tools/finance`,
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
                studioId="finance"
                breadcrumbTitleAr="استوديو المال والحاسبات"
                titleAr="استوديو المال والحاسبات"
                subtitleAr="حاسبات الزكاة والضريبة 15% وصافي الراتب والتأمينات والتمويل العقاري والقروض والاستثمار وFIRE إلى جانب حاسبات الصحة واللياقة — فورية ومجانية وتعمل محلياً داخل متصفحك."
                searchPlaceholderAr={`ابحث داخل ${studioTools.length} حاسبة مالية وصحية... زكاة، ضريبة، راتب، تمويل عقاري، قرض، BMI، سعرات`}
                searchAriaLabelAr="ابحث في أدوات استوديو المال والحاسبات"
                tablistAriaLabelAr="مجموعات استوديو المال والحاسبات"
                emptyHintAr="جرّب البحث بكلمات مثل: زكاة، ضريبة، راتب، تمويل، ادخار، FIRE، أو سعرات."
                categories={FINANCE_CATEGORIES}
                groups={FINANCE_STUDIO_GROUPS}
            />
        </PortalShell>
    );
}
