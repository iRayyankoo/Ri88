import type { HubStudioGroup } from '@/data/studios';

export type DevStudioGroupId =
    | 'format-data'
    | 'ai-diagrams'
    | 'security-encode'
    | 'regex-schedule'
    | 'web-inspect';

export type DevStudioGroup = HubStudioGroup<DevStudioGroupId>;

export const DEV_STUDIO_GROUPS: readonly DevStudioGroup[] = [
    {
        id: 'format-data',
        titleAr: 'التنسيق والبيانات وYAML/TS وSQL',
        subtitleAr: 'منسّق وفاحص JSON، محوّل JSON ↔ YAML ↔ TypeScript، منسّق SQL، تحويل Excel/CSV ↔ JSON، ومقارنة الفروقات Diff',
        icon: 'braces',
        accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
        toolIds: [
            'dev-json',
            'dev-yaml-ts',
            'dev-sql',
            'dev-json-csv',
            'dev-diff',
        ],
    },
    {
        id: 'ai-diagrams',
        titleAr: 'الذكاء الاصطناعي والمخططات',
        subtitleAr: 'حاسبة رموز وتكلفة نماذج الذكاء الاصطناعي، ومحرر ومعاين رسوم Mermaid التخطيطية',
        icon: 'cpu',
        accentClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20',
        toolIds: [
            'ai-token-calc',
            'dev-mermaid',
        ],
    },
    {
        id: 'security-encode',
        titleAr: 'التشفير والترميز وJWT',
        subtitleAr: 'فاحص رموز JWT، مولّد الهاش SHA-256/512، ترميز Base64 UTF-8، وتحليل وترميز الروابط URL',
        icon: 'key',
        accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
        toolIds: [
            'dev-jwt',
            'dev-hash',
            'dev-base64',
            'dev-url',
        ],
    },
    {
        id: 'regex-schedule',
        titleAr: 'التعابير النمطية والجدولة والوقت',
        subtitleAr: 'مختبر التعابير النمطية Regex، مولّد جداول Cron، ومحول طابع الوقت Unix',
        icon: 'regex',
        accentClass: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
        toolIds: [
            'dev-regex',
            'dev-cron',
            'dev-unix',
        ],
    },
    {
        id: 'web-inspect',
        titleAr: 'الويب والوسوم والمعاينة',
        subtitleAr: 'مولّد وسوم Meta وOpenGraph، محوّل الألوان HEX/RGB/HSL، معاين صور Base64، ومعلومات الشاشة',
        icon: 'code',
        accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
        toolIds: [
            'dev-meta',
            'dev-colors',
            'tech-base64-img',
            'dev-screen',
        ],
    },
] as const;
