import React from 'react';
import type { Metadata } from 'next';
import PortalShell from '@/components/Portal/PortalShell';
import HubStudioClient from '@/components/Portal/HubStudioClient';
import { serializeJsonLd } from '@/data/tool-seo';
import { tools } from '@/data/tools';
import { SAUDI_STUDIO_GROUPS } from './studioGroups';

const BASE_URL = 'https://www.ri88.org';
const SAUDI_CATEGORIES = ['saudi', 'business'] as const;
const SAUDI_CAT_SET = new Set<string>(SAUDI_CATEGORIES);

export const metadata: Metadata = {
    title: 'استوديو السعودية والأعمال — أدوات زاتكا ونظام العمل والأعمال محلياً 100% | Ri88',
    description:
        'استوديو الأدوات السعودية والأعمال في Ri88: باركود زاتكا TLV، الفاتورة الضريبية، تفقيط الأرقام، مكافأة نهاية الخدمة، راتب الإجازة، ضريبة التصرفات العقارية، وحاسبات التسعير والربحية محلياً 100%.',
    alternates: {
        canonical: `${BASE_URL}/tools/saudi`,
    },
    openGraph: {
        title: 'استوديو السعودية والأعمال — معالجة محلية 100% | Ri88',
        description:
            'أدوات زاتكا والفواتير ونظام العمل السعودي والتسعير والأعمال في استوديو موحّد يعمل محلياً داخل متصفحك بخصوصية تامة.',
        url: `${BASE_URL}/tools/saudi`,
        siteName: 'Ri88',
        locale: 'ar_SA',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'استوديو السعودية والأعمال | Ri88',
        description:
            'جميع الأدوات السعودية والتجارية في استوديو واحد سريع ومجاني ويعمل محلياً 100% داخل متصفحك.',
    },
};

export default function SaudiStudioPage() {
    const studioTools = tools.filter((t) => !t.hidden && SAUDI_CAT_SET.has(t.cat));

    const collectionJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'استوديو السعودية والأعمال — Ri88',
        description:
            'أدوات سعودية وتجارية احترافية تعمل محلياً 100% داخل المتصفح لفواتير زاتكا ونظام العمل السعودي والعقار والتسعير.',
        url: `${BASE_URL}/tools/saudi`,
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
                name: 'استوديو السعودية والأعمال',
                item: `${BASE_URL}/tools/saudi`,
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
                studioId="saudi"
                breadcrumbTitleAr="استوديو السعودية والأعمال"
                titleAr="استوديو السعودية والأعمال"
                subtitleAr="أدوات الفواتير الضريبية وباركود زاتكا TLV، وحاسبات نظام العمل السعودي والعقار والمناسبات، وأدوات التسعير والربحية — سريعة ومجانية وتعمل بالكامل داخل متصفحك."
                searchPlaceholderAr={`ابحث داخل ${studioTools.length} أداة سعودية وأعمال... زاتكا، فاتورة، نهاية الخدمة، إجازة، آيبان، هامش ربح`}
                searchAriaLabelAr="ابحث في أدوات استوديو السعودية والأعمال"
                tablistAriaLabelAr="مجموعات استوديو السعودية والأعمال"
                emptyHintAr="جرّب البحث بكلمات مثل: زاتكا، نهاية الخدمة، فاتورة، إجازة، تفقيط، أو هامش الربح."
                categories={SAUDI_CATEGORIES}
                groups={SAUDI_STUDIO_GROUPS}
            />
        </PortalShell>
    );
}
