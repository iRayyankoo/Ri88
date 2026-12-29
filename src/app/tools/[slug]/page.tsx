import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ChevronLeft, ArrowRight, BookOpen, HelpCircle, ArrowUpLeft } from 'lucide-react';
import { tools, getToolBySlug, getCategoryById, getRelatedTools } from '@/data/tools';
import { getToolSeo, buildToolJsonLd, serializeJsonLd } from '@/data/tool-seo';
import { ToolIcon } from '@/components/tools/IconMap';
import PortalShell from '@/components/Portal/PortalShell';
import ToolPageClient from './ToolPageClient';

export async function generateStaticParams() {
    return tools.filter((t) => !t.hidden).map((tool) => ({ slug: tool.id }));
}

export async function generateMetadata({
    params,
}: {
    params: Promise<{ slug: string }>;
}): Promise<Metadata> {
    const { slug } = await params;
    const tool = getToolBySlug(slug);

    if (!tool || tool.hidden) {
        return {
            title: 'الأداة غير موجودة | Ri88',
            robots: { index: false, follow: false },
        };
    }

    const seo = getToolSeo(tool);
    const canonicalUrl = `https://www.ri88.org/tools/${tool.id}`;

    return {
        title: `${tool.titleAr} — أداة مجانية فورية | Ri88`,
        description: tool.descAr,
        keywords: seo.keywords,
        alternates: {
            canonical: canonicalUrl,
        },
        openGraph: {
            title: `${tool.titleAr} | Ri88`,
            description: tool.descAr,
            url: canonicalUrl,
            siteName: 'Ri88',
            locale: 'ar_SA',
            type: 'website',
        },
    };
}

export default async function ToolDetailPage({
    params,
}: {
    params: Promise<{ slug: string }>;
}) {
    const { slug } = await params;
    const tool = getToolBySlug(slug);

    if (!tool || tool.hidden) {
        notFound();
    }

    const category = getCategoryById(tool.cat);
    const categoryHref = category
        ? category.id === 'pdf'
            ? '/tools/pdf'
            : `/tools?cat=${category.id}`
        : '/tools';
    const seo = getToolSeo(tool);
    const relatedTools = getRelatedTools(tool, 6);
    const jsonLd = buildToolJsonLd(tool, seo);

    return (
        <PortalShell
            activeNav="tools"
            mainClassName="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10"
        >
            {/* Structured Data (XSS-safe JSON-LD) */}
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd.softwareApplication) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd.faqPage) }}
            />
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd.breadcrumbList) }}
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
                {/* Breadcrumbs */}
                <nav aria-label="مسار التنقل" className="flex flex-wrap items-center gap-1.5 text-xs font-cairo text-text-muted">
                    <Link href="/" className="hover:text-brand-primary">الرئيسية</Link>
                    <ChevronLeft className="w-3.5 h-3.5 opacity-60" />
                    <Link href="/tools" className="hover:text-brand-primary">الأدوات</Link>
                    {category && (
                        <>
                            <ChevronLeft className="w-3.5 h-3.5 opacity-60" />
                            <Link href={categoryHref} className="hover:text-brand-primary">
                                {category.nameAr}
                            </Link>
                        </>
                    )}
                    <ChevronLeft className="w-3.5 h-3.5 opacity-60" />
                    <span className="font-bold text-text-primary" aria-current="page">
                        {tool.titleAr}
                    </span>
                </nav>

                <Link
                    href="/tools"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold font-cairo text-text-muted hover:text-brand-primary hover:border-brand-primary/40 transition-colors shrink-0"
                >
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>كل الأدوات</span>
                </Link>
            </div>

                {/* Tool Header */}
                <section className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 border border-brand-primary/20 text-brand-primary flex items-center justify-center shrink-0">
                        <ToolIcon name={tool.icon} className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl sm:text-3xl font-black font-cairo text-text-primary leading-tight">
                                {tool.titleAr}
                            </h1>
                            {category && (
                                <Link
                                    href={categoryHref}
                                    className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold font-cairo text-text-muted hover:text-brand-primary"
                                >
                                    {category.nameAr}
                                </Link>
                            )}
                        </div>
                        <p className="text-sm sm:text-base text-text-muted font-cairo leading-relaxed max-w-3xl">
                            {tool.descAr}
                        </p>
                    </div>
                </section>

                {/* Interactive Tool Workspace */}
                <section aria-label="مساحة عمل الأداة">
                    <ToolPageClient tool={tool} />
                </section>

                {/* Rich Arabic Guide */}
                <section
                    aria-labelledby="tool-guide-title"
                    className="p-6 sm:p-8 rounded-2xl bg-surface-raised border border-border-subtle space-y-4"
                >
                    <div className="flex items-center gap-2.5">
                        <BookOpen className="w-5 h-5 text-brand-primary" />
                        <h2 id="tool-guide-title" className="text-lg sm:text-xl font-black font-cairo text-text-primary">
                            شرح وطريقة استخدام {tool.titleAr}
                        </h2>
                    </div>
                    <ol className="space-y-3 list-decimal list-inside text-sm sm:text-base text-text-muted font-cairo leading-relaxed">
                        {seo.guideAr.map((paragraph, index) => (
                            <li key={index} className="text-text-primary/90">
                                {paragraph}
                            </li>
                        ))}
                    </ol>
                </section>

                {/* SSR FAQ Accordion */}
                <section
                    aria-labelledby="tool-faq-title"
                    className="p-6 sm:p-8 rounded-2xl bg-surface-raised border border-border-subtle space-y-4"
                >
                    <div className="flex items-center gap-2.5">
                        <HelpCircle className="w-5 h-5 text-brand-primary" />
                        <h2 id="tool-faq-title" className="text-lg sm:text-xl font-black font-cairo text-text-primary">
                            الأسئلة الشائعة حول {tool.titleAr}
                        </h2>
                    </div>
                    <div className="space-y-3">
                        {seo.faqs.map((faq, index) => (
                            <details
                                key={index}
                                open={index === 0}
                                className="group rounded-xl bg-surface-base border border-border-subtle p-4"
                            >
                                <summary className="cursor-pointer list-none font-bold text-sm sm:text-base font-cairo text-text-primary flex items-center justify-between gap-3">
                                    <span>{faq.q}</span>
                                    <ChevronLeft className="w-4 h-4 text-text-muted transition-transform group-open:-rotate-90 shrink-0" />
                                </summary>
                                <p className="mt-3 pt-3 border-t border-border-subtle/70 text-sm text-text-muted font-cairo leading-relaxed">
                                    {faq.a}
                                </p>
                            </details>
                        ))}
                    </div>
                </section>

                {/* Related Tools */}
                {relatedTools.length > 0 && (
                    <section aria-labelledby="related-tools-title" className="space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 id="related-tools-title" className="text-lg sm:text-xl font-black font-cairo text-text-primary">
                                أدوات ذات صلة
                            </h2>
                            <Link href="/tools" className="text-xs font-bold font-cairo text-brand-primary hover:underline">
                                تصفح جميع الأدوات
                            </Link>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {relatedTools.map((rel) => (
                                <Link
                                    key={rel.id}
                                    href={`/tools/${rel.id}`}
                                    className="group p-4 rounded-2xl bg-surface-raised border border-border-subtle hover:border-brand-primary/50 transition-all flex items-start gap-3.5"
                                >
                                    <div className="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 text-brand-primary flex items-center justify-center shrink-0">
                                        <ToolIcon name={rel.icon} className="w-5 h-5" />
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-black font-cairo text-text-primary group-hover:text-brand-primary truncate">
                                                {rel.titleAr}
                                            </h3>
                                            <ArrowUpLeft className="w-3.5 h-3.5 text-text-muted group-hover:text-brand-primary shrink-0" />
                                        </div>
                                        <p className="text-xs text-text-muted font-cairo line-clamp-2 mt-1">
                                            {rel.descAr}
                                        </p>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </section>
                )}
        </PortalShell>
    );
}
