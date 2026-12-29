import { tools, getCategoryById, type Tool, type ToolSuiteId } from '@/data/tools';
import { getToolSeo } from '@/data/tool-seo';

export interface SuiteMeta {
  id: ToolSuiteId;
  labelAr: string;
  icon: string;
  descAr: string;
}

/**
 * The 5 flagship tool suites highlighted in the Ri88 Portal hero.
 */
export const SUITE_META: readonly SuiteMeta[] = [
  {
    id: 'saudi',
    labelAr: 'السعودية وزاتكا',
    icon: 'flag',
    descAr: 'زاتكا، نهاية الخدمة، الزكاة، الفواتير، وتقويم أم القرى',
  },
  {
    id: 'pdf',
    labelAr: 'PDF والملفات',
    icon: 'file-text',
    descAr: 'دمج، تقسيم، ضغط، وExcel/CSV ↔ JSON محلياً',
  },
  {
    id: 'images',
    labelAr: 'الصور والتصميم',
    icon: 'image',
    descAr: 'ضغط الصور، مقاسات السوشيال، QR، وتباين WCAG',
  },
  {
    id: 'text-seo',
    labelAr: 'النصوص والتسويق',
    icon: 'align-left',
    descAr: 'منظف النص العربي، التشكيل، UTM، واتساب، وSEO',
  },
  {
    id: 'developer',
    labelAr: 'أدوات المطورين',
    icon: 'code',
    descAr: 'JSON، SQL، Regex، JWT، Base64، وكلمات المرور',
  },
] as const;

/**
 * Normalizes Arabic & Latin strings for forgiving, instant Arabic-aware search:
 * - Converts Eastern Arabic (٠-٩) and Persian (۰-۹) digits to Western digits (0-9)
 * - Removes Arabic Tashkeel (diacritics) and Tatweel (kashida)
 * - Normalizes Alef variants (أإآٱ -> ا), Teh Marbuta (ة -> ه), Alef Maksura (ى -> ي)
 * - Lowercases Latin text and collapses whitespace
 */
export function normalizeArabicSearch(value: string): string {
  return value
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Prototype-safe Arabic regional transliteration & morphological stem equivalents
 * (keys and values are already normalized via normalizeArabicSearch).
 */
const ARABIC_TOKEN_EQUIVALENTS = new Map<string, readonly string[]>([
  ['انستقرام', ['انستغرام', 'instagram']],
  ['انستغرام', ['انستقرام', 'instagram']],
  ['تويتر', ['اكس', 'twitter']],
  ['واتساب', ['واتس', 'whatsapp']],
  ['واتس', ['واتساب', 'whatsapp']],
  ['سناب', ['سناب شات', 'snapchat']],
  ['يوتيوب', ['youtube']],
  ['اكسيل', ['اكسل', 'excel']],
  ['اكسل', ['اكسيل', 'excel']],
  ['ايبان', ['iban']],
  ['زاتكا', ['zatca']],
  ['فحص', ['فاحص', 'اختبار', 'تحقق']],
  ['فاحص', ['فحص', 'اختبار', 'تحقق']],
  ['تشفير', ['ترميز', 'encode']],
  ['ترميز', ['تشفير', 'encode']],
  ['فاتوره', ['فواتير', 'invoice']],
  ['فواتير', ['فاتوره', 'invoice']],
  ['مقاس', ['مقاسات', 'ابعاد']],
  ['مقاسات', ['مقاس', 'ابعاد']],
  ['ضغط', ['تقليل حجم', 'compress']],
  ['حساب', ['حاسبه', 'احسب']],
  ['حاسبه', ['حساب', 'احسب']],
  ['تحويل', ['محول', 'convert']],
  ['محول', ['تحويل', 'convert']],
  ['توليد', ['مولد', 'انشاء', 'generate']],
  ['مولد', ['توليد', 'صانع', 'generate']],
  ['تنسيق', ['منسق', 'تجميل', 'format']],
  ['منسق', ['تنسيق', 'تجميل', 'format']],
  ['تنظيف', ['منظف', 'ازاله']],
  ['منظف', ['تنظيف', 'ازاله']],
]);

interface NormalizedToolIndex {
  titleAr: string;
  title: string;
  id: string;
  titleAndId: string;
  keywords: string;
  catNameAr: string;
  catName: string;
  keywordsAndCat: string;
  descAr: string;
  desc: string;
  coreText: string;
  seoText: string;
  fullHaystack: string;
}

const TOOL_INDEX_CACHE = new WeakMap<Tool, NormalizedToolIndex>();

function getNormalizedToolIndex(tool: Tool): NormalizedToolIndex {
  const cached = TOOL_INDEX_CACHE.get(tool);
  if (cached) return cached;

  const catMeta = getCategoryById(tool.cat);
  const seo = getToolSeo(tool);

  const titleAr = normalizeArabicSearch(tool.titleAr);
  const title = normalizeArabicSearch(tool.title);
  const id = normalizeArabicSearch(tool.id);
  const titleAndId = `${titleAr} ${title} ${id}`;

  const keywords = normalizeArabicSearch(
    [...(tool.keywords ?? []), ...(seo.keywords ?? [])].join(' ')
  );
  const catNameAr = normalizeArabicSearch(catMeta?.nameAr ?? '');
  const catName = normalizeArabicSearch(catMeta?.name ?? '');
  const keywordsAndCat = `${keywords} ${catNameAr} ${catName}`;

  const descAr = normalizeArabicSearch(tool.descAr);
  const desc = normalizeArabicSearch(tool.desc);
  const coreText = `${titleAndId} ${keywordsAndCat} ${descAr} ${desc}`;

  const seoParts: string[] = [
    ...(seo.guideAr ?? []),
    ...(seo.featuresAr ?? []),
  ];
  for (const faq of seo.faqs ?? []) {
    seoParts.push(faq.q, faq.a);
  }
  const seoText = normalizeArabicSearch(seoParts.join(' '));
  const fullHaystack = `${coreText} ${seoText}`;

  const entry: NormalizedToolIndex = {
    titleAr,
    title,
    id,
    titleAndId,
    keywords,
    catNameAr,
    catName,
    keywordsAndCat,
    descAr,
    desc,
    coreText,
    seoText,
    fullHaystack,
  };

  TOOL_INDEX_CACHE.set(tool, entry);
  return entry;
}

function getTokenVariants(token: string): string[] {
  const variants: string[] = [token];
  const mapped = ARABIC_TOKEN_EQUIVALENTS.get(token);
  if (mapped) {
    for (const alt of mapped) {
      if (!variants.includes(alt)) variants.push(alt);
    }
  }

  // Strip Arabic definite article prefix 'ال' for stems of length >= 3 (token length >= 5)
  if (token.length >= 5 && token.startsWith('ال')) {
    const bare = token.slice(2);
    if (!variants.includes(bare)) variants.push(bare);
    const bareMapped = ARABIC_TOKEN_EQUIVALENTS.get(bare);
    if (bareMapped) {
      for (const alt of bareMapped) {
        if (!variants.includes(alt)) variants.push(alt);
      }
    }
  }

  return variants;
}

function matchesField(variants: readonly string[], field: string): boolean {
  for (let i = 0; i < variants.length; i++) {
    if (field.includes(variants[i])) return true;
  }
  return false;
}

/**
 * Searches tools using memoized, normalized multi-token matching across Arabic & English
 * titles, slugs, category names, descriptions, keywords, and SEO guides/FAQs, ranking
 * exact/prefix/title matches highest and SEO guide/FAQ matches in a lower tier.
 */
export function searchTools(query: string, list?: Tool[]): Tool[] {
  const source = list ?? tools.filter((t) => !t.hidden);
  const normalizedQuery = normalizeArabicSearch(query);
  if (!normalizedQuery) return source;

  const rawTokens = normalizedQuery.split(' ').filter(Boolean);
  if (rawTokens.length === 0) return source;

  // Deduplicate repeated tokens to keep long/adversarial queries O(1) per unique token
  const uniqueTokens = Array.from(new Set(rawTokens));
  const tokenVariantSets = uniqueTokens.map(getTokenVariants);

  const scored: Array<{ tool: Tool; score: number }> = [];

  for (const tool of source) {
    const idx = getNormalizedToolIndex(tool);

    let allMatched = true;
    for (let i = 0; i < tokenVariantSets.length; i++) {
      if (!matchesField(tokenVariantSets[i], idx.fullHaystack)) {
        allMatched = false;
        break;
      }
    }
    if (!allMatched) continue;

    let score = 20;
    if (
      idx.titleAr === normalizedQuery ||
      idx.title === normalizedQuery ||
      idx.id === normalizedQuery
    ) {
      score = 100;
    } else if (
      idx.titleAr.startsWith(normalizedQuery) ||
      idx.title.startsWith(normalizedQuery) ||
      idx.id.startsWith(normalizedQuery)
    ) {
      score = 85;
    } else if (
      idx.titleAr.includes(normalizedQuery) ||
      idx.title.includes(normalizedQuery) ||
      idx.id.includes(normalizedQuery)
    ) {
      score = 70;
    } else if (tokenVariantSets.every((v) => matchesField(v, idx.titleAndId))) {
      score = 60;
    } else if (
      tokenVariantSets.every(
        (v) => matchesField(v, idx.titleAndId) || matchesField(v, idx.keywordsAndCat)
      )
    ) {
      score = 45;
    } else if (tokenVariantSets.every((v) => matchesField(v, idx.coreText))) {
      score = 32;
    } else {
      // Matched via SEO guide/FAQ text: reward tools where additional tokens hit title/keywords directly
      let primaryHits = 0;
      for (let i = 0; i < tokenVariantSets.length; i++) {
        if (matchesField(tokenVariantSets[i], idx.titleAndId)) {
          primaryHits += 4;
        } else if (matchesField(tokenVariantSets[i], idx.keywordsAndCat)) {
          primaryHits += 2;
        }
      }
      score = 20 + Math.min(primaryHits, 10);
    }

    if (tool.featured) {
      score += 4;
    }

    scored.push({ tool, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((entry) => entry.tool);
}
