import { getToolBySlug, type ToolCategoryId } from '@/data/tools';

export type HubStudioId = 'pdf' | 'saudi' | 'images' | 'finance' | 'dev';
export type StudioBentoHubId = 'pdf' | 'saudi' | 'design' | 'finance' | 'dev';

export interface HubStudioGroup<TId extends string = string> {
    id: TId;
    titleAr: string;
    subtitleAr: string;
    icon: string;
    accentClass: string;
    toolIds: readonly string[];
}

export interface HubStudioMeta {
    id: HubStudioId;
    bentoHubId: StudioBentoHubId;
    href: `/tools/${HubStudioId}`;
    titleAr: string;
    shortTitleAr: string;
    drawerCtaAr: string;
    directoryBannerDescAr: string;
    categories: readonly ToolCategoryId[];
    /** Light-mode & dark-mode WCAG AA/AAA safe classes for Bento glass pill */
    bentoPillClass: string;
    bentoTestId: `bento-${HubStudioId}-studio-link`;
    drawerTestId: `drawer-${HubStudioId}-studio-link`;
    directoryTestId: `directory-${HubStudioId}-studio-link`;
    hubTestId: `${HubStudioId}-studio-hub`;
}

export const HUB_STUDIOS: readonly HubStudioMeta[] = [
    {
        id: 'pdf',
        bentoHubId: 'pdf',
        href: '/tools/pdf',
        titleAr: 'استوديو PDF الموحّد',
        shortTitleAr: 'استوديو PDF',
        drawerCtaAr: 'فتح استوديو PDF الموحّد',
        directoryBannerDescAr:
            'تصفّح أدوات PDF مقسّمة إلى 5 مجموعات ذكية مع شريط ربط الأدوات المباشر ومعالجة محلية 100%.',
        categories: ['pdf'],
        bentoPillClass:
            'bg-black/30 hover:bg-black/45 text-white border border-white/30 focus-visible:outline-white',
        bentoTestId: 'bento-pdf-studio-link',
        drawerTestId: 'drawer-pdf-studio-link',
        directoryTestId: 'directory-pdf-studio-link',
        hubTestId: 'pdf-studio-hub',
    },
    {
        id: 'saudi',
        bentoHubId: 'saudi',
        href: '/tools/saudi',
        titleAr: 'استوديو السعودية والأعمال',
        shortTitleAr: 'استوديو السعودية',
        drawerCtaAr: 'فتح استوديو السعودية والأعمال',
        directoryBannerDescAr:
            'أدوات زاتكا والفواتير ونظام العمل السعودي والتسعير والأعمال في استوديو موحّد يعمل محلياً 100%.',
        categories: ['saudi', 'business'],
        bentoPillClass:
            'bg-black/40 hover:bg-black/55 text-white border border-white/30 dark:bg-black/30 dark:hover:bg-black/45 dark:border-white/30 focus-visible:outline-[#052E16] dark:focus-visible:outline-white',
        bentoTestId: 'bento-saudi-studio-link',
        drawerTestId: 'drawer-saudi-studio-link',
        directoryTestId: 'directory-saudi-studio-link',
        hubTestId: 'saudi-studio-hub',
    },
    {
        id: 'images',
        bentoHubId: 'design',
        href: '/tools/images',
        titleAr: 'استوديو الصور والتصميم',
        shortTitleAr: 'استوديو الصور',
        drawerCtaAr: 'فتح استوديو الصور والتصميم',
        directoryBannerDescAr:
            'ضغط الصور ومقاسات السوشيال وألوان CSS وSVG وأدوات الصوت والفيديو المحلية في استوديو واحد.',
        categories: ['image', 'design', 'media'],
        bentoPillClass:
            'bg-black/30 hover:bg-black/45 text-white border border-white/30 focus-visible:outline-white',
        bentoTestId: 'bento-images-studio-link',
        drawerTestId: 'drawer-images-studio-link',
        directoryTestId: 'directory-images-studio-link',
        hubTestId: 'images-studio-hub',
    },
    {
        id: 'finance',
        bentoHubId: 'finance',
        href: '/tools/finance',
        titleAr: 'استوديو المال والحاسبات',
        shortTitleAr: 'استوديو المال',
        drawerCtaAr: 'فتح استوديو المال والحاسبات',
        directoryBannerDescAr:
            'حاسبات الزكاة والضريبة وصافي الراتب والتمويل العقاري والاستثمار والصحة منظمة في 5 مجموعات.',
        categories: ['finance', 'health'],
        bentoPillClass:
            'bg-black/65 hover:bg-black/80 text-white border border-black/15 dark:bg-black/30 dark:hover:bg-black/45 dark:border-white/30 focus-visible:outline-[#082B27] dark:focus-visible:outline-white',
        bentoTestId: 'bento-finance-studio-link',
        drawerTestId: 'drawer-finance-studio-link',
        directoryTestId: 'directory-finance-studio-link',
        hubTestId: 'finance-studio-hub',
    },
    {
        id: 'dev',
        bentoHubId: 'dev',
        href: '/tools/dev',
        titleAr: 'استوديو المطورين والـ AI',
        shortTitleAr: 'استوديو المطورين',
        drawerCtaAr: 'فتح استوديو المطورين والـ AI',
        directoryBannerDescAr:
            'أدوات JSON وSQL وJWT وRegex وCron وBase64 والويب في استوديو مطورين سريع ومحلي 100%.',
        categories: ['developer'],
        bentoPillClass:
            'bg-black/65 hover:bg-black/80 text-white border border-black/15 dark:bg-black/30 dark:hover:bg-black/45 dark:border-white/30 focus-visible:outline-[#1E190C] dark:focus-visible:outline-white',
        bentoTestId: 'bento-dev-studio-link',
        drawerTestId: 'drawer-dev-studio-link',
        directoryTestId: 'directory-dev-studio-link',
        hubTestId: 'dev-studio-hub',
    },
] as const;

const STUDIO_BY_ID = new Map<string, HubStudioMeta>(
    HUB_STUDIOS.map((studio) => [studio.id, studio])
);

const STUDIO_BY_HUB_ID = new Map<string, HubStudioMeta>();
const STUDIO_BY_CATEGORY = new Map<string, HubStudioMeta>();

for (const studio of HUB_STUDIOS) {
    STUDIO_BY_HUB_ID.set(studio.id, studio);
    STUDIO_BY_HUB_ID.set(studio.bentoHubId, studio);
    for (const cat of studio.categories) {
        STUDIO_BY_CATEGORY.set(cat, studio);
    }
}

export function getStudioById(id: string): HubStudioMeta | undefined {
    return STUDIO_BY_ID.get(id);
}

export function getStudioByHubId(hubId: string | null | undefined): HubStudioMeta | undefined {
    if (!hubId) return undefined;
    return STUDIO_BY_HUB_ID.get(hubId);
}

export function getStudioByCategory(categoryId: string): HubStudioMeta | undefined {
    return STUDIO_BY_CATEGORY.get(categoryId);
}

export function getStudioBySlug(slug: string): HubStudioMeta | undefined {
    const tool = getToolBySlug(slug);
    if (!tool) return undefined;
    return getStudioByCategory(tool.cat);
}

export function getCategoryStudioHref(categoryId: string): string {
    const studio = getStudioByCategory(categoryId);
    return studio ? studio.href : `/tools?cat=${categoryId}`;
}
