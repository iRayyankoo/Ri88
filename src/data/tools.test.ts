import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { toast } from 'sonner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import {
    tools,
    categories,
    TOOL_CATEGORY_IDS,
    getToolBySlug,
    isToolCategoryId,
} from './tools';
import {
    CUSTOM_TOOL_SEO,
    hasCustomToolSeo,
    TOOL_SEO_MAP,
    getToolSeo,
    buildToolJsonLd,
    serializeJsonLd,
} from './tool-seo';
import { UPCOMING_V3_SEO_SLUGS } from './tool-seo-life-v3';
import { getCategoryStudioHref } from './studios';
import { IconMap, hasToolIcon } from '@/components/tools/IconMap';
import { resolveToolRouteTarget, SURVIVING_TOOL_MODULES } from '@/components/tools/ToolRouter';
import sitemap from '@/app/sitemap';
import robots from '@/app/robots';
import nextConfig from '../../next.config';
import { isAuthSessionRoute } from '@/components/auth/SessionWrapper';
import {
    FavoritesProvider,
    useFavorites,
    FAVORITES_STORAGE_KEY,
    parseFavorites,
} from '@/context/FavoritesContext';
import {
    RecentToolsProvider,
    useRecentTools,
    RECENT_TOOLS_STORAGE_KEY,
    MAX_RECENT_TOOLS,
    upsertRecentTool,
    parseRecentTools,
} from '@/context/RecentToolsContext';
import { normalizeArabicSearch } from '@/app/tools/ToolsDirectoryClient';
import {
    encodeZatcaTlv,
    decodeZatcaTlv,
    parseSaudiIBAN,
    validateSAIBAN,
} from '@/lib/tools/saudi';
import { generateQrDataUrl, generateQrSvg } from '@/lib/tools/qr';
import {
    encodeBase64Utf8,
    decodeBase64Utf8,
    computeLineDiff,
    formatSQL,
    minifySQL,
    runRegexMatches,
    hexToRgb,
    rgbToHex,
    rgbToHsl,
    hslToRgb,
} from '@/lib/tools/developer';

const REPO_ROOT = process.cwd();

const DELETED_MOCK_SLUGS = [
    // ai-tools (8)
    'ai-text', 'ai-image', 'ai-email-prof', 'ai-sentiment',
    'ai-tiktok-hook', 'ai-persona', 'ai-syllabus', 'ai-product',
    // sports (5)
    'sport-football', 'sport-basket', 'sport-motor', 'sport-combat', 'sport-world',
    // languages (4)
    'text-translate', 'text-grammar-ar', 'text-grammar-en', 'text-editor',
    // media / VideoTools (4)
    'media-gif', 'media-mp3', 'media-compress', 'media-trim',
    // pdf (1)
    'pdf-extract-imgs',
    // design (5)
    'design-mockup', 'design-codeimg', 'design-font-pair', 'design-chart', 'design-mindmap',
    // developer (6)
    'tech-ua-parser', 'dev-color-pro', 'dev-binary', 'dev-docker', 'dev-xml', 'dev-html-ent',
    // finance (5)
    'currency', 'fin-crypto', 'fin-tax-global', 'fin-rent-buy', 'fin-marketing',
    // business (4)
    'bus-burn', 'biz-runway', 'biz-card', 'biz-profit',
    // content (3)
    'caption', 'ideas', 'proof',
    // image (2)
    'img-bg', 'img-heic',
    // productivity (6)
    'speed', 'life-tip', 'life-trip', 'prod-video-summary', 'prod-username', 'life-decision',
    // social (3)
    'social-bio', 'social-hash', 'social-yt-thumb',
    // text (1)
    'text-abbrev',
    // saudi (2)
    'saudi-leave', 'saudi-holiday',
    // health (3)
    'life-timezone', 'life-habits-heat', 'health-deficit',
] as const;

describe('M1 Catalog Integrity & Zero-Mock Purge', () => {
    it('contains exactly 161 surviving tools (27 PDF) with unique kebab-case slugs and complete metadata', () => {
        expect(tools).toHaveLength(161);
        expect(tools.filter((t) => t.cat === 'pdf')).toHaveLength(27);

        const slugSet = new Set<string>();
        for (const tool of tools) {
            expect(tool.id).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
            expect(slugSet.has(tool.id)).toBe(false);
            slugSet.add(tool.id);

            expect(tool.title.trim().length).toBeGreaterThan(0);
            expect(tool.titleAr.trim().length).toBeGreaterThan(0);
            expect(tool.desc.trim().length).toBeGreaterThan(0);
            expect(tool.descAr.trim().length).toBeGreaterThan(0);
            expect(isToolCategoryId(tool.cat)).toBe(true);
            expect(getToolBySlug(tool.id)).toEqual(tool);
        }
    });

    it('purges all 62 mock/broken/duplicate slugs and removes all 4 dead categories', () => {
        expect(DELETED_MOCK_SLUGS).toHaveLength(62);
        const activeSlugs = new Set(tools.map((t) => t.id));
        for (const deleted of DELETED_MOCK_SLUGS) {
            expect(activeSlugs.has(deleted)).toBe(false);
        }

        const catIds = new Set<string>(categories.map((c) => c.id));
        for (const deadCat of ['ai-tools', 'sports', 'languages', 'social']) {
            expect(catIds.has(deadCat)).toBe(false);
        }
    });

    it('includes flagship saudi-zatca-qr and preserves required category moves', () => {
        const zatca = getToolBySlug('saudi-zatca-qr');
        expect(zatca).toBeDefined();
        expect(zatca?.cat).toBe('saudi');
        expect(zatca?.featured).toBe(true);

        expect(getToolBySlug('prod-inv')?.cat).toBe('saudi');
        expect(getToolBySlug('prod-iban')?.cat).toBe('saudi');
        expect(getToolBySlug('fin-gold-zakat')?.cat).toBe('finance');
        expect(getToolBySlug('social-fancy')?.cat).toBe('text');
    });

    it('has 15 active non-empty tool categories plus all and favorites (17 total)', () => {
        expect(TOOL_CATEGORY_IDS).toHaveLength(15);
        expect(categories).toHaveLength(17);

        const nonMetaCategories = categories.filter((c) => c.id !== 'all' && c.id !== 'favorites');
        expect(nonMetaCategories).toHaveLength(15);

        const exportedCatSet = new Set<string>(nonMetaCategories.map((c) => c.id));
        for (const tool of tools) {
            expect(exportedCatSet.has(tool.cat)).toBe(true);
        }

        for (const cat of nonMetaCategories) {
            const count = tools.filter((t) => t.cat === cat.id).length;
            expect(count).toBeGreaterThan(0);
        }
    });

    it('resolves 100% of surviving tool icons and category icons explicitly in IconMap (zero fallback)', () => {
        for (const tool of tools) {
            expect(hasToolIcon(tool.icon)).toBe(true);
            expect(IconMap[tool.icon.toLowerCase()]).toBeDefined();
        }
        for (const cat of categories) {
            expect(hasToolIcon(cat.icon)).toBe(true);
            expect(IconMap[cat.icon.toLowerCase()]).toBeDefined();
        }
    });

    it('routes 100% of 159 surviving tools to surviving modules with explicit handlers on disk', () => {
        const moduleSet = new Set<string>(SURVIVING_TOOL_MODULES);

        // Verify cross-category overrides
        expect(resolveToolRouteTarget(getToolBySlug('dev-json-csv')!)).toBe('PdfTools');
        expect(resolveToolRouteTarget(getToolBySlug('saudi-zatca-qr')!)).toBe('SaudiTools');
        expect(resolveToolRouteTarget(getToolBySlug('prod-inv')!)).toBe('SaudiTools');
        expect(resolveToolRouteTarget(getToolBySlug('prod-iban')!)).toBe('SaudiTools');
        expect(resolveToolRouteTarget(getToolBySlug('fin-gold-zakat')!)).toBe('FinanceTools');
        expect(resolveToolRouteTarget(getToolBySlug('social-fancy')!)).toBe('TextTools');
        expect(resolveToolRouteTarget(getToolBySlug('text-thread')!)).toBe('TextTools');
        expect(resolveToolRouteTarget(getToolBySlug('text-readtime')!)).toBe('TextTools');
        expect(resolveToolRouteTarget(getToolBySlug('media-rec')!)).toBe('MediaTools');
        expect(resolveToolRouteTarget(getToolBySlug('media-screen-rec')!)).toBe('MediaTools');
        expect(resolveToolRouteTarget(getToolBySlug('cv-builder')!)).toBe('SaudiTools');
        expect(resolveToolRouteTarget(getToolBySlug('img-bg-remove')!)).toBe('MediaTools');
        expect(resolveToolRouteTarget(getToolBySlug('svg-optimizer')!)).toBe('DesignTools');
        expect(resolveToolRouteTarget(getToolBySlug('ai-token-calc')!)).toBe('DeveloperTools');
        expect(resolveToolRouteTarget(getToolBySlug('audio-trimmer')!)).toBe('MediaTools');
        expect(resolveToolRouteTarget(getToolBySlug('video-to-gif')!)).toBe('MediaTools');

        // Read each surviving module file once and verify every routed slug has an explicit handler
        const sourceCache = new Map<string, string>();
        for (const mod of SURVIVING_TOOL_MODULES) {
            const filePath = path.join(REPO_ROOT, 'src/components/tools', `${mod}.tsx`);
            expect(fs.existsSync(filePath)).toBe(true);
            sourceCache.set(mod, fs.readFileSync(filePath, 'utf8'));
        }

        for (const tool of tools) {
            const target = resolveToolRouteTarget(tool);
            expect(moduleSet.has(target)).toBe(true);
            const src = sourceCache.get(target)!;
            const hasCaseOrCheck =
                src.includes(`'${tool.id}'`) || src.includes(`"${tool.id}"`);
            expect(hasCaseOrCheck, `Expected ${target}.tsx to handle slug "${tool.id}"`).toBe(true);
        }
    });

    it('confirms deleted dead/mock files are removed while SportsDashboard and local PDF.js assets exist', () => {
        const deletedPaths = [
            'src/components/tools/AiTools.tsx',
            'src/components/tools/CodeTools.tsx',
            'src/components/tools/VideoTools.tsx',
            'src/components/tools/LanguagesTools.tsx',
            'src/components/tools/SocialTools.tsx',
            'src/app/api/ai/route.ts',
            'src/lib/services/ai.ts',
            'src/app/api/pdf/process/route.ts',
            'src/lib/tools/ai.ts',
            'src/lib/tools/languages.ts',
        ];
        for (const rel of deletedPaths) {
            expect(fs.existsSync(path.join(REPO_ROOT, rel)), `${rel} should be deleted`).toBe(false);
        }

        // SportsDashboard MUST stay intact for /pro/sports
        expect(fs.existsSync(path.join(REPO_ROOT, 'src/components/sports/SportsDashboard.tsx'))).toBe(true);

        // Local PDF.js worker, cmaps, and standard_fonts MUST exist
        expect(fs.existsSync(path.join(REPO_ROOT, 'public/pdfjs/pdf.worker.min.js'))).toBe(true);
        const cmapsDir = path.join(REPO_ROOT, 'public/pdfjs/cmaps');
        expect(fs.existsSync(cmapsDir)).toBe(true);
        const bcmaps = fs.readdirSync(cmapsDir).filter((f) => f.endsWith('.bcmap'));
        expect(bcmaps.length).toBeGreaterThanOrEqual(100);
        const stdFontsDir = path.join(REPO_ROOT, 'public/pdfjs/standard_fonts');
        expect(fs.existsSync(stdFontsDir)).toBe(true);
        const stdFontFiles = fs.readdirSync(stdFontsDir);
        expect(stdFontFiles.length).toBeGreaterThanOrEqual(14);
    });

    it('contains zero forbidden external CDN or dead-API references in src/components/tools/ and src/lib/tools/', () => {
        const forbiddenPattern = /(unpkg\.com|summarize\.tech|api\.qrserver\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|staticimgly\.com|huggingface\.co)/i;
        const dirs = [
            path.join(REPO_ROOT, 'src/components/tools'),
            path.join(REPO_ROOT, 'src/lib/tools'),
        ];

        const violations: string[] = [];
        const walk = (dir: string) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) {
                    walk(full);
                } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
                    const content = fs.readFileSync(full, 'utf8');
                    const m = content.match(forbiddenPattern);
                    if (m) {
                        violations.push(`${path.relative(REPO_ROOT, full)}: ${m[0]}`);
                    }
                }
            }
        };

        for (const d of dirs) walk(d);
        expect(violations).toEqual([]);
    });
});

const LEGACY_DOMAIN = ['ri88', 'info'].join('.');

describe('M1 Arabic SEO, JSON-LD, Sitemap, Robots & Redirects', () => {
    it('provides rich Arabic guideAr and >= 2 FAQs + valid JSON-LD for every surviving tool', () => {
        expect(Object.keys(TOOL_SEO_MAP)).toHaveLength(161);

        for (const tool of tools) {
            const seo = getToolSeo(tool);
            expect(seo.guideAr.length).toBeGreaterThanOrEqual(3);
            for (const step of seo.guideAr) {
                expect(step.trim().length).toBeGreaterThanOrEqual(20);
                expect(step).not.toContain(LEGACY_DOMAIN);
            }
            expect(seo.faqs.length).toBeGreaterThanOrEqual(2);
            for (const faq of seo.faqs) {
                expect(faq.q.trim().length).toBeGreaterThan(5);
                expect(faq.a.trim().length).toBeGreaterThan(10);
                expect(faq.a).not.toContain(LEGACY_DOMAIN);
            }

            const bundle = buildToolJsonLd(tool, seo);
            expect(bundle.softwareApplication['@type']).toBe('SoftwareApplication');
            expect(bundle.softwareApplication.url).toBe(`https://www.ri88.org/tools/${tool.id}`);
            expect((bundle.softwareApplication.offers as { price: string }).price).toBe('0');

            expect(bundle.faqPage['@type']).toBe('FAQPage');
            expect((bundle.faqPage.mainEntity as unknown[]).length).toBeGreaterThanOrEqual(2);

            expect(bundle.breadcrumbList['@type']).toBe('BreadcrumbList');
            const items = bundle.breadcrumbList.itemListElement as Array<{
                position: number;
                item: string;
            }>;
            const catCrumb = items.find((i) => i.position === 3);
            expect(catCrumb?.item).toBe(`https://www.ri88.org${getCategoryStudioHref(tool.cat)}`);
        }

        const serialized = serializeJsonLd({ text: '</script><script>alert(1)</script>' });
        expect(serialized).not.toContain('</script>');
        expect(serialized).toContain('\\u003c/script>');
    });

    it('provides 100% bespoke Arabic SEO & FAQs in CUSTOM_TOOL_SEO for all 159 active tools (zero fallback, zero duplicates or boilerplate)', () => {
        const FORBIDDEN_PERSONAL_PATTERN = new RegExp(
            [
                ['ريان', 'الض' + 'حيان'].join(' '),
                ['ريان', 'الد' + 'حيان'].join(' '),
                ['الض', 'حيان'].join(''),
                ['Rayyan', 'Al-Duha' + 'yyan'].join(' '),
                ['Al-', 'Duha', 'yyan'].join(''),
                ['Rayan', 'Aldo', 'hian'].join(''),
            ].join('|'),
            'i'
        );
        const activeSlugs = tools.map((t) => t.id);
        const activeSlugSet = new Set<string>(activeSlugs);

        expect(activeSlugs).toHaveLength(161);
        expect(Object.keys(CUSTOM_TOOL_SEO)).toHaveLength(161);
        expect(hasCustomToolSeo('non-existent-slug')).toBe(false);

        for (const slug of activeSlugs) {
            expect(hasCustomToolSeo(slug), `Missing CUSTOM_TOOL_SEO for active tool "${slug}"`).toBe(true);
        }

        for (const slug of UPCOMING_V3_SEO_SLUGS) {
            expect(activeSlugSet.has(slug), `Expected V3 slug "${slug}" to be active in tools.ts`).toBe(true);
            expect(hasCustomToolSeo(slug), `Missing CUSTOM_TOOL_SEO for V3 slug "${slug}"`).toBe(true);
            const entry = CUSTOM_TOOL_SEO[slug];
            expect(entry.featuresAr?.length ?? 0, `V3 slug "${slug}" should provide >= 3 featuresAr`).toBeGreaterThanOrEqual(3);
        }

        for (const key of Object.keys(CUSTOM_TOOL_SEO)) {
            expect(activeSlugSet.has(key), `Unexpected orphan key "${key}" in CUSTOM_TOOL_SEO`).toBe(true);
        }

        const seenSteps = new Map<string, string>();
        const seenQuestions = new Map<string, string>();
        const seenAnswers = new Map<string, string>();

        for (const [slug, entry] of Object.entries(CUSTOM_TOOL_SEO)) {
            expect(entry.guideAr.length, `${slug}: guideAr needs >= 3 steps`).toBeGreaterThanOrEqual(3);
            for (const step of entry.guideAr) {
                const clean = step.trim();
                expect(clean.length, `${slug}: guideAr step too short`).toBeGreaterThanOrEqual(20);
                expect(clean).not.toContain(LEGACY_DOMAIN);
                expect(clean).not.toMatch(FORBIDDEN_PERSONAL_PATTERN);
                expect(clean).not.toMatch(/^تساعدك أداة «.+» على /);
                expect(seenSteps.has(clean), `Duplicate guideAr step in "${slug}" and "${seenSteps.get(clean)}"`).toBe(false);
                seenSteps.set(clean, slug);
            }

            expect(entry.faqs.length, `${slug}: faqs needs >= 2 items`).toBeGreaterThanOrEqual(2);
            for (const faq of entry.faqs) {
                const q = faq.q.trim();
                const a = faq.a.trim();
                expect(q.length, `${slug}: FAQ question too short`).toBeGreaterThan(5);
                expect(a.length, `${slug}: FAQ answer too short`).toBeGreaterThan(10);
                expect(q).not.toContain(LEGACY_DOMAIN);
                expect(a).not.toContain(LEGACY_DOMAIN);
                expect(q).not.toMatch(FORBIDDEN_PERSONAL_PATTERN);
                expect(a).not.toMatch(FORBIDDEN_PERSONAL_PATTERN);
                expect(seenQuestions.has(q), `Duplicate FAQ question in "${slug}" and "${seenQuestions.get(q)}"`).toBe(false);
                expect(seenAnswers.has(a), `Duplicate FAQ answer in "${slug}" and "${seenAnswers.get(a)}"`).toBe(false);
                seenQuestions.set(q, slug);
                seenAnswers.set(a, slug);
            }

            expect(entry.keywords.length, `${slug}: keywords needs >= 3 items`).toBeGreaterThanOrEqual(3);
            for (const kw of entry.keywords) {
                expect(kw.trim().length, `${slug}: empty keyword`).toBeGreaterThan(0);
                expect(kw).not.toContain(LEGACY_DOMAIN);
                expect(kw).not.toMatch(FORBIDDEN_PERSONAL_PATTERN);
            }
        }
    });

    it('generates complete sitemap.xml on https://www.ri88.org with all 5 Hub Studios, all 159 active tools (169 total URLs), and zero legacy domain links', () => {
        const entries = sitemap();
        const urls = new Set(entries.map((e) => e.url));

        expect(entries).toHaveLength(171);
        expect(entries).toHaveLength(10 + tools.filter((t) => !t.hidden).length);
        expect(urls.has('https://www.ri88.org/')).toBe(true);
        expect(urls.has('https://www.ri88.org/tools')).toBe(true);
        expect(urls.has('https://www.ri88.org/tools/pdf')).toBe(true);
        expect(urls.has('https://www.ri88.org/tools/saudi')).toBe(true);
        expect(urls.has('https://www.ri88.org/tools/images')).toBe(true);
        expect(urls.has('https://www.ri88.org/tools/finance')).toBe(true);
        expect(urls.has('https://www.ri88.org/tools/dev')).toBe(true);
        expect(urls.has('https://www.ri88.org/about')).toBe(true);
        expect(urls.has('https://www.ri88.org/privacy')).toBe(true);
        expect(urls.has('https://www.ri88.org/terms')).toBe(true);

        for (const tool of tools) {
            expect(urls.has(`https://www.ri88.org/tools/${tool.id}`)).toBe(true);
        }

        for (const deleted of DELETED_MOCK_SLUGS) {
            expect(urls.has(`https://www.ri88.org/tools/${deleted}`)).toBe(false);
        }

        for (const entry of entries) {
            expect(entry.url.startsWith('https://www.ri88.org')).toBe(true);
            expect(entry.url).not.toContain(LEGACY_DOMAIN);
        }
    });

    it('generates clean robots.txt referencing https://www.ri88.org/sitemap.xml', () => {
        const config = robots();
        expect(config.sitemap).toBe('https://www.ri88.org/sitemap.xml');
        const rules = Array.isArray(config.rules) ? config.rules : [config.rules];
        const disallow = rules.flatMap((r) => (Array.isArray(r.disallow) ? r.disallow : r.disallow ? [r.disallow] : []));
        expect(disallow).toContain('/api/');
        expect(disallow).toContain('/admin');
        expect(disallow).toContain('/pro/');
        expect(disallow).toContain('/dashboard');
    });

    it('configures permanent 308 redirects and clean headers in next.config.ts', async () => {
        const redirects = await nextConfig.redirects!();
        expect(redirects).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ source: '/pro/tools', destination: '/tools', permanent: true }),
                expect.objectContaining({ source: '/pro/tools/:path*', destination: '/tools/:path*', permanent: true }),
                expect.objectContaining({
                    source: '/',
                    destination: '/tools/:slug',
                    permanent: true,
                    has: expect.arrayContaining([
                        expect.objectContaining({ type: 'query', key: 'tool' }),
                    ]),
                }),
            ])
        );

        const headers = await nextConfig.headers!();
        const globalRule = headers.find((h) => h.source === '/(.*)');
        expect(globalRule).toBeUndefined();
        expect(headers.some((h) => h.source === '/ri88-app/:path*')).toBe(true);
        expect(headers.some((h) => h.source === '/pdfjs/:path*')).toBe(true);
        expect(headers.some((h) => h.source === '/ocr/:path*')).toBe(true);
        expect(headers.some((h) => h.source === '/bg-remove/:path*')).toBe(true);
    });

    it('decouples public routes from NextAuth session fetching', () => {
        expect(isAuthSessionRoute('/')).toBe(false);
        expect(isAuthSessionRoute('/tools')).toBe(false);
        expect(isAuthSessionRoute('/tools/pdf')).toBe(false);
        expect(isAuthSessionRoute('/tools/saudi')).toBe(false);
        expect(isAuthSessionRoute('/tools/images')).toBe(false);
        expect(isAuthSessionRoute('/tools/finance')).toBe(false);
        expect(isAuthSessionRoute('/tools/dev')).toBe(false);
        expect(isAuthSessionRoute('/tools/saudi-zatca-qr')).toBe(false);
        expect(isAuthSessionRoute('/about')).toBe(false);
        expect(isAuthSessionRoute('/privacy')).toBe(false);
        expect(isAuthSessionRoute('/terms')).toBe(false);

        expect(isAuthSessionRoute('/pro/dashboard')).toBe(true);
        expect(isAuthSessionRoute('/auth/login')).toBe(true);
        expect(isAuthSessionRoute('/admin')).toBe(true);
    });

    it('normalizes Arabic search queries across Alef, Teh Marbuta, Alef Maksura, Tashkeel, and Tatweel', () => {
        expect(normalizeArabicSearch('إِزَالَةُ التَّشْكِيلِ')).toBe('ازاله التشكيل');
        expect(normalizeArabicSearch('أداة فـــاتورة إلكترونية')).toBe('اداه فاتوره الكترونيه');
        expect(normalizeArabicSearch('عيسى')).toBe('عيسي');
        expect(normalizeArabicSearch('  ZATCA QR  ')).toBe('zatca qr');
    });
});

describe('M1 Local Favorites & Recently Used Persistence (Zero Network Calls)', () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    it('persists Favorites locally in localStorage without calling fetch', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');

        function Harness() {
            const { favorites, isFavorite, toggleFavorite } = useFavorites();
            return React.createElement(
                'div',
                null,
                React.createElement('span', { 'data-testid': 'fav-list' }, favorites.join(',')),
                React.createElement('span', { 'data-testid': 'is-zatca' }, String(isFavorite('saudi-zatca-qr'))),
                React.createElement(
                    'button',
                    { type: 'button', onClick: () => void toggleFavorite('saudi-zatca-qr', 'ZATCA') },
                    'toggle'
                )
            );
        }

        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);

        await act(async () => {
            root.render(React.createElement(FavoritesProvider, null, React.createElement(Harness)));
        });

        const toggleBtn = container.querySelector('button')!;
        await act(async () => {
            toggleBtn.click();
        });

        expect(container.querySelector('[data-testid="is-zatca"]')?.textContent).toBe('true');
        expect(parseFavorites(window.localStorage.getItem(FAVORITES_STORAGE_KEY))).toEqual(['saudi-zatca-qr']);

        await act(async () => {
            toggleBtn.click();
        });

        expect(container.querySelector('[data-testid="is-zatca"]')?.textContent).toBe('false');
        expect(parseFavorites(window.localStorage.getItem(FAVORITES_STORAGE_KEY))).toEqual([]);
        expect(fetchSpy).not.toHaveBeenCalled();

        await act(async () => {
            root.unmount();
        });
        container.remove();
        fetchSpy.mockRestore();
    });

    it('returns true + toast.success on add and false + toast.info on remove under React 19 batching', async () => {
        const successSpy = vi.spyOn(toast, 'success').mockImplementation(() => 's1');
        const infoSpy = vi.spyOn(toast, 'info').mockImplementation(() => 'i1');
        const results: boolean[] = [];

        function Harness() {
            const { favorites, toggleFavorite } = useFavorites();
            return React.createElement(
                'div',
                null,
                React.createElement('span', { 'data-testid': 'fav-state' }, favorites.join(',')),
                React.createElement(
                    'button',
                    {
                        type: 'button',
                        onClick: async () => {
                            const added = await toggleFavorite('saudi-zatca-qr', 'باركود زاتكا');
                            results.push(added);
                        },
                    },
                    'toggle'
                )
            );
        }

        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);

        await act(async () => {
            root.render(React.createElement(FavoritesProvider, null, React.createElement(Harness)));
        });

        const btn = container.querySelector('button')!;
        await act(async () => {
            btn.click();
        });
        expect(results).toEqual([true]);
        expect(successSpy).toHaveBeenCalledTimes(1);
        expect(infoSpy).not.toHaveBeenCalled();
        expect(parseFavorites(window.localStorage.getItem(FAVORITES_STORAGE_KEY))).toEqual(['saudi-zatca-qr']);
        expect(container.querySelector('[data-testid="fav-state"]')?.textContent).toBe('saudi-zatca-qr');

        await act(async () => {
            btn.click();
        });
        expect(results).toEqual([true, false]);
        expect(infoSpy).toHaveBeenCalledTimes(1);
        expect(parseFavorites(window.localStorage.getItem(FAVORITES_STORAGE_KEY))).toEqual([]);
        expect(container.querySelector('[data-testid="fav-state"]')?.textContent).toBe('');

        await act(async () => {
            root.unmount();
        });
        container.remove();
        successSpy.mockRestore();
        infoSpy.mockRestore();
    });

    it('preserves pre-seeded localStorage history when a child records a tool in mount useEffect (no race)', async () => {
        window.localStorage.setItem(
            RECENT_TOOLS_STORAGE_KEY,
            JSON.stringify([{ slug: 'pdf-merge', usedAt: 1000 }])
        );

        function ChildCallingRecordToolInUseEffect({ slug }: { slug: string }) {
            const { recentSlugs, recordTool } = useRecentTools();
            React.useEffect(() => {
                recordTool(slug);
            }, [recordTool, slug]);
            return React.createElement('span', { 'data-testid': 'mounted-recent' }, recentSlugs.join(','));
        }

        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);

        await act(async () => {
            root.render(
                React.createElement(
                    RecentToolsProvider,
                    null,
                    React.createElement(ChildCallingRecordToolInUseEffect, { slug: 'saudi-zatca-qr' })
                )
            );
        });

        expect(container.querySelector('[data-testid="mounted-recent"]')?.textContent).toBe('saudi-zatca-qr,pdf-merge');
        const stored = parseRecentTools(window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY));
        expect(stored.map((e) => e.slug)).toEqual(['saudi-zatca-qr', 'pdf-merge']);

        await act(async () => {
            root.unmount();
        });
        container.remove();
    });

    it('persists RecentTools deduplicated newest-first and capped at 10 items', async () => {
        let list = upsertRecentTool([], 't1', 100);
        for (let i = 2; i <= 12; i++) {
            list = upsertRecentTool(list, `t${i}`, 100 + i);
        }
        expect(list).toHaveLength(MAX_RECENT_TOOLS);
        expect(list[0].slug).toBe('t12');
        expect(list[list.length - 1].slug).toBe('t3');

        // Re-visiting an existing slug moves it to index 0 without duplicating
        list = upsertRecentTool(list, 't5', 999);
        expect(list).toHaveLength(MAX_RECENT_TOOLS);
        expect(list[0].slug).toBe('t5');
        expect(list.filter((e) => e.slug === 't5')).toHaveLength(1);

        function Harness() {
            const { recentSlugs, recordTool, clearRecentTools } = useRecentTools();
            return React.createElement(
                'div',
                null,
                React.createElement('span', { 'data-testid': 'recent-list' }, recentSlugs.join(',')),
                React.createElement('button', { type: 'button', 'data-btn': 'rec-1', onClick: () => recordTool('saudi-zatca-qr') }, 'rec-1'),
                React.createElement('button', { type: 'button', 'data-btn': 'rec-2', onClick: () => recordTool('pdf-merge') }, 'rec-2'),
                React.createElement('button', { type: 'button', 'data-btn': 'rec-1-again', onClick: () => recordTool('saudi-zatca-qr') }, 'rec-1-again'),
                React.createElement('button', { type: 'button', 'data-btn': 'clear', onClick: () => clearRecentTools() }, 'clear')
            );
        }

        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);

        await act(async () => {
            root.render(React.createElement(RecentToolsProvider, null, React.createElement(Harness)));
        });

        await act(async () => {
            (container.querySelector('[data-btn="rec-1"]') as HTMLButtonElement).click();
        });
        await act(async () => {
            (container.querySelector('[data-btn="rec-2"]') as HTMLButtonElement).click();
        });
        await act(async () => {
            (container.querySelector('[data-btn="rec-1-again"]') as HTMLButtonElement).click();
        });

        expect(container.querySelector('[data-testid="recent-list"]')?.textContent).toBe('saudi-zatca-qr,pdf-merge');

        const stored = parseRecentTools(window.localStorage.getItem(RECENT_TOOLS_STORAGE_KEY));
        expect(stored.map((e) => e.slug)).toEqual(['saudi-zatca-qr', 'pdf-merge']);

        await act(async () => {
            (container.querySelector('[data-btn="clear"]') as HTMLButtonElement).click();
        });
        expect(container.querySelector('[data-testid="recent-list"]')?.textContent).toBe('');

        await act(async () => {
            root.unmount();
        });
        container.remove();
    });
});

describe('M1 Genuine Client-Side Logic Verification (ZATCA TLV, Saudi IBAN, Local QR, Developer Utils)', () => {
    it('encodes & decodes ZATCA Phase 1 TLV with exact UTF-8 byte lengths for Arabic seller names', () => {
        const sellerAr = 'شركة ريان للتقنية';
        const expectedUtf8Bytes = new TextEncoder().encode(sellerAr).length;
        expect(expectedUtf8Bytes).toBeGreaterThan(sellerAr.length); // Multi-byte UTF-8 proof!

        const base64 = encodeZatcaTlv({
            sellerName: sellerAr,
            vatNumber: '300000000000003',
            timestamp: '2026-12-28T15:30:00Z',
            invoiceTotal: '1150.00',
            vatTotal: '150.00',
        });

        const rawBytes = Uint8Array.from(Buffer.from(base64, 'base64'));
        expect(rawBytes[0]).toBe(1); // Tag 1
        expect(rawBytes[1]).toBe(expectedUtf8Bytes); // Strict UTF-8 byte length, NOT UTF-16 .length!

        const decoded = decodeZatcaTlv(base64);
        expect(decoded).toHaveLength(5);
        expect(decoded[0]).toMatchObject({ tag: 1, value: sellerAr, byteLength: expectedUtf8Bytes });
        expect(decoded[1]).toMatchObject({ tag: 2, value: '300000000000003' });
        expect(decoded[2]).toMatchObject({ tag: 3, value: '2026-12-28T15:30:00Z' });
        expect(decoded[3]).toMatchObject({ tag: 4, value: '1150.00' });
        expect(decoded[4]).toMatchObject({ tag: 5, value: '150.00' });
    });

    it('validates Saudi IBAN using ISO 7064 Mod-97-10 checksum and identifies SAMA bank', () => {
        const valid = parseSaudiIBAN('SA03 8000 0000 6080 1016 7519');
        expect(valid.valid).toBe(true);
        expect(valid.bankCode).toBe('80');
        expect(valid.bankName).toContain('الراجحي');
        expect(validateSAIBAN('SA0380000000608010167519')).toBe(true);

        // Wrong check digits (length 24, starts with SA, fails Mod-97-10)
        const badChecksum = parseSaudiIBAN('SA0080000000608010167519');
        expect(badChecksum.valid).toBe(false);
        expect(badChecksum.reason).toContain('Mod-97');

        // Fake all-zero IBAN must be rejected
        expect(validateSAIBAN('SA0000000000000000000000')).toBe(false);
        expect(validateSAIBAN('AE070331234567890123456')).toBe(false);
    });

    it('generates QR SVG and DataURL 100% locally via qrcode without network calls', async () => {
        const svg = await generateQrSvg('https://www.ri88.org/tools/saudi-zatca-qr');
        expect(svg).toContain('<svg');
        expect(svg).toContain('</svg>');

        const dataUrl = await generateQrDataUrl('https://www.ri88.org');
        expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);
    });

    it('handles UTF-8 Base64, LCS Diff, SQL Formatter, safe Regex, and Color conversions accurately', () => {
        // UTF-8 Arabic Base64 round-trip
        const arabic = 'بوابة Ri88 للأدوات السعودية 🚀';
        expect(decodeBase64Utf8(encodeBase64Utf8(arabic))).toBe(arabic);
        expect(decodeBase64Utf8(encodeBase64Utf8(arabic, true))).toBe(arabic);

        // LCS Diff detects insertion without cascading false diffs
        const diff = computeLineDiff('a\nb\nc', 'a\nINSERTED\nb\nc');
        expect(diff.summary).toEqual({ added: 1, removed: 0, unchanged: 3 });

        // SQL formatter preserves string literals verbatim
        const formattedSql = formatSQL("select name from users where note = 'select from where' and active = 1");
        expect(formattedSql).toContain("'select from where'");
        expect(formattedSql).toContain('SELECT');
        expect(formattedSql).toContain('WHERE');
        expect(minifySQL(formattedSql)).toContain("'select from where'");

        // Safe Regex guards zero-length infinite loops
        const regexRes = runRegexMatches('a*', 'g', 'aba');
        expect(regexRes.error).toBeNull();
        expect(regexRes.matches.length).toBeGreaterThan(0);
        expect(regexRes.matches.length).toBeLessThan(20);

        // Color round-trip
        const rgb = hexToRgb('#0D9488');
        expect(rgb).toEqual({ r: 13, g: 148, b: 136 });
        expect(rgbToHex(rgb!)).toBe('#0D9488');
        const hsl = rgbToHsl(rgb!);
        expect(hsl).toEqual({ h: 175, s: 84, l: 32 });
        const backRgb = hslToRgb(hsl);
        expect(Math.abs(backRgb.r - rgb!.r)).toBeLessThanOrEqual(3);
        expect(Math.abs(backRgb.g - rgb!.g)).toBeLessThanOrEqual(3);
        expect(Math.abs(backRgb.b - rgb!.b)).toBeLessThanOrEqual(3);
    });

    it('handles Unicode u-flag surrogate pairs in runRegexMatches without oscillating', () => {
        const res = runRegexMatches('a*', 'gu', '🚀a🚀');
        expect(res.error).toBeNull();
        expect(res.truncated).toBe(false);
        expect(res.matches).toEqual([
            { index: 0, match: '', groups: [] },
            { index: 2, match: 'a', groups: [] },
            { index: 3, match: '', groups: [] },
            { index: 5, match: '', groups: [] },
        ]);
        const indices = res.matches.map((m) => m.index);
        expect(new Set(indices).size).toBe(indices.length);
    });

    it('keeps compound SQL clauses intact and preserves line breaks after -- comments', () => {
        const joined = formatSQL(
            'SELECT u.id, o.total FROM users u LEFT JOIN orders o ON u.id = o.user_id INNER JOIN items i ON o.id = i.order_id RIGHT JOIN shops s ON i.shop_id = s.id'
        );
        expect(joined).toContain('LEFT JOIN orders o');
        expect(joined).toContain('INNER JOIN items i');
        expect(joined).toContain('RIGHT JOIN shops s');
        expect(joined).not.toMatch(/LEFT\s*\n\s*JOIN/);
        expect(joined).not.toMatch(/INNER\s*\n\s*JOIN/);
        expect(joined).not.toMatch(/RIGHT\s*\n\s*JOIN/);

        const del = formatSQL('DELETE FROM sessions WHERE expired = 1');
        expect(del).toContain('DELETE FROM sessions');
        expect(del).not.toMatch(/DELETE\s*\n\s*FROM/);

        const commented = formatSQL('SELECT id -- user id\n, name FROM users');
        const lines = commented.split('\n');
        const commentLine = lines.find((l) => l.includes('-- user id')) ?? '';
        expect(commentLine.endsWith('-- user id')).toBe(true);
        expect(commentLine).not.toContain(',');
        expect(lines.some((l) => l.trim() === ', name')).toBe(true);

        const withLiterals = formatSQL(
            "SELECT 'FROM WHERE JOIN' AS txt, id FROM users WHERE status = 'active' -- comment"
        );
        expect(withLiterals).toContain("'FROM WHERE JOIN'");
        expect(withLiterals).toContain("'active'");
        expect(withLiterals).toContain('-- comment');
    });

    it('decodes multiline and whitespace-wrapped Base64 UTF-8 losslessly', () => {
        const arabic = 'مرحباً 🚀 Ri88 — بوابة الأدوات المجانية ١٢٣٤٥٦٧٨٩٠';
        const encoded = encodeBase64Utf8(arabic);
        const wrapped = `${encoded.slice(0, 12)}\n  ${encoded.slice(12, 28)}\r\n${encoded.slice(28)}  `;
        expect(decodeBase64Utf8(wrapped)).toBe(arabic);
    });
});
