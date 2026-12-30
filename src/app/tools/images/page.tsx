import React from 'react';
import type { Metadata } from 'next';
import PortalShell from '@/components/Portal/PortalShell';
import HubStudioClient from '@/components/Portal/HubStudioClient';
import { serializeJsonLd } from '@/data/tool-seo';
import { tools } from '@/data/tools';
import { IMAGES_STUDIO_GROUPS } from './studioGroups';

const BASE_URL = 'https://www.ri88.org';
const IMAGES_CATEGORIES = ['image', 'design', 'media'] as const;
const IMAGES_CAT_SET = new Set<string>(IMAGES_CATEGORIES);

export const metadata: Metadata = {
    title: 'استوديو الصور والتصميم والوسائط — أدوات محلية 100% | Ri88',
    description:
        'استوديو الصور والتصميم والوسائط في Ri88: ضغط الصور، تحويل WebP، مقاسات السوشيال ميديا، حذف EXIF، ألوان وتدرجات وظلال CSS، أشكال SVG، وتسجيل الصوت والشاشة محلياً 100%.',
    alternates: {
        canonical: `${BASE_URL}/tools/images`,
    },
    openGraph: {
        title: 'استوديو الصور والتصميم — معالجة محلية 100% | Ri88',
        description:
            'أدوات الصور والتصميم وCSS والـ SVG وتسجيل الوسائط تعمل محلياً 100% داخل متصفحك بدون رفع صورك أو ملفاتك.',
        url: `${BASE_URL}/tools/images`,
        siteName: 'Ri88',
        locale: 'ar_SA',
        type: 'website',
    },
    twitter: {
        card: 'summary_large_image',
        title: 'استوديو الصور والتصميم | Ri88',
        description:
            'جميع أدوات الصور والتصميم وCSS والوسائط في استوديو واحد سريع ومجاني ويعمل محلياً 100%.',
    },
};

export default function ImagesStudioPage() {
    const studioTools = tools.filter((t) => !t.hidden && IMAGES_CAT_SET.has(t.cat));

    const collectionJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'استوديو الصور والتصميم — Ri88',
        description:
            'أدوات صور وتصميم وCSS وSVG وتسجيل صوت وشاشة تعمل محلياً 100% داخل المتصفح بخصوصية تامة.',
        url: `${BASE_URL}/tools/images`,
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
                name: 'استوديو الصور والتصميم',
                item: `${BASE_URL}/tools/images`,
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
                studioId="images"
                breadcrumbTitleAr="استوديو الصور والتصميم"
                titleAr="استوديو الصور والتصميم"
                subtitleAr="أدوات ضغط وقص وتحويل الصور ومقاسات السوشيال ميديا، وأدوات الألوان وCSS والـ SVG، وتسجيل الصوت والشاشة — كل شيء يعمل محلياً داخل متصفحك بصفر رفع."
                privacyBadgeAr="معالجة محلية 100% — صورك وملفاتك لا تغادر جهازك"
                searchPlaceholderAr={`ابحث داخل ${studioTools.length} أداة صور وتصميم... ضغط، WebP، قص، ألوان، CSS، SVG، شاشة`}
                searchAriaLabelAr="ابحث في أدوات استوديو الصور والتصميم"
                tablistAriaLabelAr="مجموعات استوديو الصور والتصميم"
                emptyHintAr="جرّب البحث بكلمات مثل: ضغط، WebP، قص، ألوان، تباين، ظل، SVG، أو تسجيل."
                categories={IMAGES_CATEGORIES}
                groups={IMAGES_STUDIO_GROUPS}
            />
        </PortalShell>
    );
}
