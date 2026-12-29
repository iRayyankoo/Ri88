import React from 'react';
import type { Metadata } from 'next';
import ToolsDirectoryClient from './ToolsDirectoryClient';

export const metadata: Metadata = {
    title: 'دليل الأدوات المجانية — أكثر من 140 أداة عربية فورية | Ri88',
    description:
        'مجموعة متكاملة من الأدوات العربية المجانية 100% التي تعمل محلياً في متصفحك: أدوات سعودية، زاتكا، PDF، صور، نصوص، ومطورين بدون تسجيل.',
    alternates: {
        canonical: 'https://www.ri88.org/tools',
    },
    openGraph: {
        title: 'دليل الأدوات المجانية — أكثر من 140 أداة عربية فورية | Ri88',
        description:
            'أدوات عربية مجانية 100% تعمل محلياً في متصفحك بدون تسجيل دخول أو رفع ملفات.',
        url: 'https://www.ri88.org/tools',
        siteName: 'Ri88',
        locale: 'ar_SA',
        type: 'website',
    },
};

export default async function ToolsDirectoryPage({
    searchParams,
}: {
    searchParams: Promise<{ cat?: string; q?: string }>;
}) {
    const resolved = await searchParams;
    const initialCategory = typeof resolved?.cat === 'string' ? resolved.cat : 'all';
    const initialQuery = typeof resolved?.q === 'string' ? resolved.q : '';

    return <ToolsDirectoryClient initialCategory={initialCategory} initialQuery={initialQuery} />;
}
