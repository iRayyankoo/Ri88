import React from 'react';
import type { Metadata } from 'next';
import PortalShell from '@/components/Portal/PortalShell';
import { serializeJsonLd } from '@/data/tool-seo';
import { tools } from '@/data/tools';
import PdfStudioClient from './PdfStudioClient';

const BASE_URL = 'https://www.ri88.org';

export const metadata: Metadata = {
    title: 'استوديو PDF المتكامل (25 أداة مجانية محلية 100%) | Ri88',
    description:
        'استوديو PDF عربي متكامل يضم 25 أداة تعمل محلياً 100% داخل متصفحك: دمج، تقسيم، توقيع وختم، حماية AES-256، فك القفل، تعتيم نهائي، OCR عربي وإنجليزي، وتحويل إلى Word بدون رفع ملفاتك.',
    alternates: {
        canonical: `${BASE_URL}/tools/pdf`,
    },
    openGraph: {
        title: 'استوديو PDF المتكامل — 25 أداة محلية 100% | Ri88',
        description:
            'دمج، تقسيم، توقيع، حماية AES-256، تعتيم نهائي، OCR عربي، وتحويل PDF إلى Word داخل متصفحك بخصوصية تامة وبصفر رفع.',
        url: `${BASE_URL}/tools/pdf`,
        siteName: 'Ri88',
        locale: 'ar_SA',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'استوديو PDF المتكامل (25 أداة محلية 100%) | Ri88',
        description:
            'جميع أدوات PDF العربية في استوديو واحد مع شريط ربط الأدوات المباشر ومعالجة محلية 100% داخل متصفحك.',
    },
};

export default function PdfStudioPage() {
    const pdfTools = tools.filter((t) => !t.hidden && t.cat === 'pdf');

    const collectionJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'استوديو PDF المتكامل — Ri88',
        description:
            '25 أداة PDF احترافية تعمل محلياً 100% داخل المتصفح لتنظيم وتوقيع وحماية وتعتيم وتحويل مستندات PDF.',
        url: `${BASE_URL}/tools/pdf`,
        inLanguage: 'ar',
        mainEntity: {
            '@type': 'ItemList',
            numberOfItems: pdfTools.length,
            itemListElement: pdfTools.map((tool, index) => ({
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
                name: 'استوديو PDF',
                item: `${BASE_URL}/tools/pdf`,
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
            <PdfStudioClient />
        </PortalShell>
    );
}
