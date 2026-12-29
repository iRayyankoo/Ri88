import {
    ARABIC_DIACRITICS_REGEX,
    ARABIC_STOPWORDS,
    ARABIC_TATWEEL_REGEX,
    analyzeArabicTextStats,
} from './arabic-text';

export interface SocialPlatformSizeItem {
    type: string;
    typeAr: string;
    size: string;
    aspect: string;
    presetId?: string;
}

export interface SocialPlatformSpec {
    id: string;
    name: string;
    nameAr: string;
    data: SocialPlatformSizeItem[];
}

export const SOCIAL_PLATFORMS: readonly SocialPlatformSpec[] = [
    {
        id: 'snapchat',
        name: 'Snapchat',
        nameAr: 'سناب شات',
        data: [
            {
                type: 'Story / Ad',
                typeAr: 'قصة / إعلان (Story)',
                size: '1080 × 1920 px',
                aspect: '9:16',
                presetId: 'snapchat-story',
            },
        ],
    },
    {
        id: 'instagram',
        name: 'Instagram',
        nameAr: 'إنستغرام',
        data: [
            {
                type: 'Post (Square)',
                typeAr: 'منشور مربع (Post)',
                size: '1080 × 1080 px',
                aspect: '1:1',
                presetId: 'instagram-post',
            },
            {
                type: 'Post (Portrait)',
                typeAr: 'منشور طولي (Portrait)',
                size: '1080 × 1350 px',
                aspect: '4:5',
                presetId: 'instagram-portrait',
            },
            {
                type: 'Story / Reel',
                typeAr: 'ستوري / ريلز (Story/Reel)',
                size: '1080 × 1920 px',
                aspect: '9:16',
                presetId: 'instagram-story',
            },
        ],
    },
    {
        id: 'x',
        name: 'X (Twitter)',
        nameAr: 'إكس (X)',
        data: [
            {
                type: 'Post Image',
                typeAr: 'صورة منشور (Post)',
                size: '1600 × 900 px',
                aspect: '16:9',
                presetId: 'x-post',
            },
            {
                type: 'Header',
                typeAr: 'غلاف الحساب (Header)',
                size: '1500 × 500 px',
                aspect: '3:1',
                presetId: 'x-header',
            },
        ],
    },
    {
        id: 'linkedin',
        name: 'LinkedIn',
        nameAr: 'لينكدإن',
        data: [
            {
                type: 'Post',
                typeAr: 'منشور (Post)',
                size: '1200 × 627 px',
                aspect: '1.91:1',
                presetId: 'linkedin-post',
            },
            {
                type: 'Cover',
                typeAr: 'غلاف الملف الشخصي (Cover)',
                size: '1584 × 396 px',
                aspect: '4:1',
                presetId: 'linkedin-cover',
            },
        ],
    },
    {
        id: 'tiktok',
        name: 'TikTok',
        nameAr: 'تيك توك',
        data: [
            {
                type: 'Video / Cover',
                typeAr: 'غلاف وفيديو عمودي',
                size: '1080 × 1920 px',
                aspect: '9:16',
                presetId: 'tiktok-video',
            },
        ],
    },
    {
        id: 'youtube',
        name: 'YouTube',
        nameAr: 'يوتيوب',
        data: [
            {
                type: 'Thumbnail',
                typeAr: 'صورة مصغرة (Thumbnail)',
                size: '1280 × 720 px',
                aspect: '16:9',
                presetId: 'youtube-thumb',
            },
            {
                type: 'Channel Banner',
                typeAr: 'غلاف القناة (Banner)',
                size: '2560 × 1440 px',
                aspect: '16:9',
            },
        ],
    },
];

export interface SeoKeywordItem {
    phrase: string;
    count: number;
    density: number;
}

export interface SeoAnalysisResult {
    wordCount: number;
    charCount: number;
    readingTimeMinutes: number;
    topKeywords: SeoKeywordItem[];
    topBigrams: SeoKeywordItem[];
}

export function analyzeSeoKeywords(
    text: string,
    opts?: { ignoreStopwords?: boolean }
): SeoAnalysisResult {
    const ignoreStopwords = opts?.ignoreStopwords ?? true;
    const stats = analyzeArabicTextStats(text);

    if (!text.trim()) {
        return {
            wordCount: 0,
            charCount: 0,
            readingTimeMinutes: 0,
            topKeywords: [],
            topBigrams: [],
        };
    }

    const cleanedTokens = text
        .replace(ARABIC_DIACRITICS_REGEX, '')
        .replace(ARABIC_TATWEEL_REGEX, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2);

    const total = Math.max(1, stats.words);
    const unigramMap = new Map<string, number>();
    const filteredTokens: string[] = [];

    for (const token of cleanedTokens) {
        if (ignoreStopwords && ARABIC_STOPWORDS.has(token)) continue;
        filteredTokens.push(token);
        unigramMap.set(token, (unigramMap.get(token) ?? 0) + 1);
    }

    const bigramMap = new Map<string, number>();
    for (let i = 0; i + 1 < cleanedTokens.length; i++) {
        const w1 = cleanedTokens[i];
        const w2 = cleanedTokens[i + 1];
        if (ignoreStopwords && (ARABIC_STOPWORDS.has(w1) || ARABIC_STOPWORDS.has(w2))) continue;
        const phrase = `${w1} ${w2}`;
        bigramMap.set(phrase, (bigramMap.get(phrase) ?? 0) + 1);
    }

    const toItems = (map: Map<string, number>, limit: number, minCount = 1): SeoKeywordItem[] =>
        Array.from(map.entries())
            .filter(([, count]) => count >= minCount)
            .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
            .slice(0, limit)
            .map(([phrase, count]) => ({
                phrase,
                count,
                density: Number(((count / total) * 100).toFixed(1)),
            }));

    return {
        wordCount: stats.words,
        charCount: stats.charsWithSpaces,
        readingTimeMinutes: Math.max(1, Math.ceil(stats.words / 180)),
        topKeywords: toItems(unigramMap, 12, 1),
        topBigrams: toItems(bigramMap, 8, 2),
    };
}

export interface HeadlineAnalysisResult {
    score: number;
    charCount: number;
    wordCount: number;
    hasNumbers: boolean;
    hasQuestion: boolean;
    powerWordsFound: string[];
    serpPreview: string;
    feedback: Array<{ ok: boolean; text: string }>;
}

const ARABIC_POWER_WORDS = [
    'دليل', 'أسرار', 'اسرار', 'مجاني', 'مجانية', 'فوري', 'فورية', 'أفضل', 'افضل',
    'كيف', 'خطوات', 'شامل', 'سريع', 'سريعة', 'مضمون', 'تحديث', 'مقارنة', 'احترافي',
    'بسهولة', 'مجاناً', 'سحرية', 'أساسية', 'جديد', 'حصري', 'كامل',
    'guide', 'free', 'best', 'how', 'tips', 'ultimate', 'fast', 'top',
];

export function analyzeHeadline(headline: string): HeadlineAnalysisResult {
    const trimmed = (headline || '').trim();
    const charCount = trimmed.length;
    const words = trimmed ? trimmed.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;

    if (!trimmed) {
        return {
            score: 0,
            charCount: 0,
            wordCount: 0,
            hasNumbers: false,
            hasQuestion: false,
            powerWordsFound: [],
            serpPreview: '',
            feedback: [],
        };
    }

    let score = 40;
    const feedback: Array<{ ok: boolean; text: string }> = [];

    // Word count check
    if (wordCount >= 6 && wordCount <= 12) {
        score += 20;
        feedback.push({ ok: true, text: `طول العنوان مثالي (${wordCount} كلمات)` });
    } else if (wordCount < 6) {
        feedback.push({ ok: false, text: 'العنوان قصير نسبياً — يُفضل 6 إلى 12 كلمة' });
    } else {
        score += 5;
        feedback.push({ ok: false, text: 'العنوان طويل نسبياً — حاول اختصاره لتجنب الاقتطاع' });
    }

    // Character length for Google SERP (<= 60 chars)
    if (charCount >= 35 && charCount <= 60) {
        score += 15;
        feedback.push({ ok: true, text: `متوافق مع نتائج بحث جوجل (${charCount} / 60 حرف)` });
    } else if (charCount > 60) {
        feedback.push({ ok: false, text: `سيتعرض العنوان للاقتطاع في جوجل (${charCount} / 60 حرف)` });
    } else {
        score += 5;
        feedback.push({ ok: false, text: 'يمكنك إضافة تفاصيل أوضح حتى 60 حرفاً' });
    }

    // Numbers check — FIXED regex supporting Western (0-9), Arabic-Indic (٠-٩), and Persian (۰-۹) digits!
    const hasNumbers = /[\d\u0660-\u0669\u06F0-\u06F9]+/.test(trimmed);
    if (hasNumbers) {
        score += 15;
        feedback.push({ ok: true, text: 'يحتوي على أرقام جاذبة للنقرات (+15 نقطة)' });
    } else {
        feedback.push({ ok: false, text: 'إضافة رقم (مثل: 5 خطوات أو 2026) ترفع نسبة النقر CTR' });
    }

    // Power words check
    const normalizedLower = trimmed
        .replace(ARABIC_DIACRITICS_REGEX, '')
        .toLowerCase();
    const powerWordsFound = ARABIC_POWER_WORDS.filter((pw) => normalizedLower.includes(pw));
    if (powerWordsFound.length > 0) {
        score += 15;
        feedback.push({
            ok: true,
            text: `يحتوي على كلمات محفّزة قوية (${powerWordsFound.slice(0, 3).join('، ')})`,
        });
    } else {
        feedback.push({ ok: false, text: 'استخدم كلمات محفّزة مثل: دليل، أفضل، كيف، خطوات، مجاني' });
    }

    // Question mark curiosity bonus
    const hasQuestion = /[؟?]/.test(trimmed);
    if (hasQuestion) {
        score += 5;
        feedback.push({ ok: true, text: 'صيغة السؤال تثير فضول القارئ' });
    }

    const serpPreview = charCount > 60 ? `${trimmed.slice(0, 57)}...` : trimmed;

    return {
        score: Math.min(100, score),
        charCount,
        wordCount,
        hasNumbers,
        hasQuestion,
        powerWordsFound,
        serpPreview,
        feedback,
    };
}

export function buildFaqSchemaJsonLd(faqs: Array<{ q: string; a: string }>): string {
    const valid = faqs
        .map((item) => ({ q: item.q.trim(), a: item.a.trim() }))
        .filter((item) => item.q.length > 0 && item.a.length > 0);

    const schema = {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: valid.map((f) => ({
            '@type': 'Question',
            name: f.q,
            acceptedAnswer: {
                '@type': 'Answer',
                text: f.a,
            },
        })),
    };

    const json = JSON.stringify(schema, null, 2).replace(/</g, '\\u003c');
    return `<script type="application/ld+json">\n${json}\n</script>`;
}
