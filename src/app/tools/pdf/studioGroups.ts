export type PdfStudioGroupId =
    | 'organize'
    | 'sign-edit'
    | 'security'
    | 'convert-ocr'
    | 'advanced';

export interface PdfStudioGroup {
    id: PdfStudioGroupId;
    titleAr: string;
    subtitleAr: string;
    icon: string;
    accentClass: string;
    toolIds: readonly string[];
}

/**
 * Exact 5 Arabic groups on /tools/pdf covering all 25 PDF tools (6 + 5 + 4 + 6 + 4 = 25).
 */
export const PDF_STUDIO_GROUPS: readonly PdfStudioGroup[] = [
    {
        id: 'organize',
        titleAr: 'التنظيم',
        subtitleAr: 'دمج، تقسيم، حذف، ترتيب، تدوير، وقص صفحات PDF بصرياً',
        icon: 'files',
        accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
        toolIds: [
            'pdf-merge',
            'pdf-split',
            'pdf-rem',
            'pdf-ord',
            'pdf-rotate',
            'pdf-crop',
        ],
    },
    {
        id: 'sign-edit',
        titleAr: 'التوقيع والتعديل',
        subtitleAr: 'توقيع وختم، تعبئة وتعليق عربي، ترويسة وتذييل، علامة مائية، وترقيم الصفحات',
        icon: 'file-signature',
        accentClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
        toolIds: [
            'pdf-sign',
            'pdf-annotate',
            'pdf-header-footer',
            'pdf-watermark',
            'pdf-page-num',
        ],
    },
    {
        id: 'security',
        titleAr: 'الأمان والتعتيم',
        subtitleAr: 'تشفير AES-256، فك القفل، تعتيم نهائي حقيقي، وفحص وتنظيف البيانات الوصفية',
        icon: 'lock',
        accentClass: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
        toolIds: [
            'pdf-protect',
            'pdf-unlock',
            'pdf-redact',
            'pdf-metadata',
        ],
    },
    {
        id: 'convert-ocr',
        titleAr: 'التحويل وOCR',
        subtitleAr: 'التعرف الضوئي العربي والإنجليزي، PDF إلى Word، Markdown/HTML، والصور والنصوص',
        icon: 'search-check',
        accentClass: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
        toolIds: [
            'pdf-ocr',
            'pdf-to-word',
            'md-html-to-pdf',
            'pdf-to-img',
            'img-to-pdf',
            'pdf-extract-text',
        ],
    },
    {
        id: 'advanced',
        titleAr: 'الأدوات المتقدمة',
        subtitleAr: 'ضغط الملفات، مقارنة PDF بصرياً ونصياً، تجميع N-Up، واستخراج الصور المضمنة',
        icon: 'grid',
        accentClass: 'text-amber-600 dark:text-amber-400 bg-amber-500/10 border-amber-500/20',
        toolIds: [
            'pdf-compress',
            'pdf-compare',
            'pdf-nup',
            'pdf-extract-images',
        ],
    },
] as const;

export const ALL_PDF_STUDIO_SLUGS: readonly string[] = PDF_STUDIO_GROUPS.flatMap(
    (g) => [...g.toolIds]
);
