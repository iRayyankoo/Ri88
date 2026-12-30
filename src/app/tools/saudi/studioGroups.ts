import type { HubStudioGroup } from '@/data/studios';

export type SaudiStudioGroupId =
    | 'zatca-docs'
    | 'labor-regulatory'
    | 'business-pricing';

export type SaudiStudioGroup = HubStudioGroup<SaudiStudioGroupId>;

export const SAUDI_STUDIO_GROUPS: readonly SaudiStudioGroup[] = [
    {
        id: 'zatca-docs',
        titleAr: 'الفواتير وزاتكا والوثائق',
        subtitleAr: 'باركود زاتكا TLV، الفاتورة الضريبية، عروض الأسعار وسندات القبض والصرف، تفقيط الأرقام، الآيبان، السيرة الذاتية ATS، وسياسة PDPL',
        icon: 'receipt',
        accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
        toolIds: [
            'saudi-zatca-qr',
            'prod-inv',
            'saudi-quote-receipt',
            'saudi-tafqeet',
            'prod-iban',
            'cv-builder',
            'saudi-pdpl-policy',
        ],
    },
    {
        id: 'labor-regulatory',
        titleAr: 'نظام العمل والأنظمة والمواريث والعقار',
        subtitleAr: 'مكافأة نهاية الخدمة، راتب الإجازة، التأجير التمويلي للسيارات، حاسبة الميراث الشرعي، التصرفات العقارية 5%، والمناسبات السعودية',
        icon: 'flag',
        accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
        toolIds: [
            'saudi-eos',
            'saudi-vacation',
            'saudi-car-lease',
            'saudi-inheritance',
            'saudi-rett',
            'saudi-events',
        ],
    },
    {
        id: 'business-pricing',
        titleAr: 'التسعير والربحية والأعمال',
        subtitleAr: 'هامش الربح، تسعير المنتجات Markup، ومعدل النمو السنوي المركب CAGR',
        icon: 'briefcase',
        accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
        toolIds: [
            'bus-margin',
            'bus-markup',
            'bus-cagr',
        ],
    },
] as const;
