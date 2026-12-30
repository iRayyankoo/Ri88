import type { HubStudioGroup } from '@/data/studios';

export type ImagesStudioGroupId =
    | 'optimize-resize'
    | 'creative-social'
    | 'css-colors-svg'
    | 'audio-video';

export type ImagesStudioGroup = HubStudioGroup<ImagesStudioGroupId>;

export const IMAGES_STUDIO_GROUPS: readonly ImagesStudioGroup[] = [
    {
        id: 'optimize-resize',
        titleAr: 'إزالة الخلفية والضغط والتحويل',
        subtitleAr: 'إزالة الخلفية بالذكاء الاصطناعي، ضغط الصور، تغيير الأبعاد، التحويل إلى WebP، القص الدقيق، وحذف بيانات EXIF',
        icon: 'image-minus',
        accentClass: 'text-violet-600 dark:text-violet-400 bg-violet-500/10 border-violet-500/20',
        toolIds: [
            'img-bg-remove',
            'img-compress',
            'img-resize',
            'img-webp',
            'img-crop',
            'img-meta',
        ],
    },
    {
        id: 'creative-social',
        titleAr: 'لقطات الشاشة والعلامات المائية والسوشيال',
        subtitleAr: 'استوديو Mockup، العلامة المائية الجماعية ZIP، الكولاج ومقارنة قبل/بعد، مقاسات السوشيال، الإطارات والفلاتر والميمز',
        icon: 'sparkles',
        accentClass: 'text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-500/10 border-fuchsia-500/20',
        toolIds: [
            'img-mockup',
            'img-watermark',
            'img-collage',
            'img-social',
            'img-border',
            'img-filter',
            'img-meme',
        ],
    },
    {
        id: 'css-colors-svg',
        titleAr: 'الألوان وCSS والـ SVG',
        subtitleAr: 'مضغّط ومحوّل SVG، فاحص تباين WCAG، استخراج الألوان، تدرجات وظلال وزجاج وحركات CSS، وأشكال SVG ونسبة الأبعاد',
        icon: 'palette',
        accentClass: 'text-sky-600 dark:text-sky-400 bg-sky-500/10 border-sky-500/20',
        toolIds: [
            'svg-optimizer',
            'design-contrast',
            'design-palette',
            'design-gradient',
            'design-shadow',
            'design-glass',
            'design-blob',
            'design-ratio',
            'design-anim',
        ],
    },
    {
        id: 'audio-video',
        titleAr: 'الصوت والفيديو والشاشة',
        subtitleAr: 'قص ودمج وتحويل الصوت WAV/MP3، تحويل الفيديو إلى GIF واستخراج اللقطات، وتسجيل الصوت والشاشة محلياً',
        icon: 'monitor-play',
        accentClass: 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border-rose-500/20',
        toolIds: [
            'audio-trimmer',
            'video-to-gif',
            'media-rec',
            'media-screen-rec',
        ],
    },
] as const;
