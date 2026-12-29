import {
    buildUtmUrl,
    cleanArabicText,
    convertArabicNumerals,
    convertTextCase,
    extractCleanLinks,
    fixArabicForAdobe,
    fixArabicPunctuationSafe,
    generateArabicLorem,
    generateSmartHashtags,
    stripArabicDiacritics,
} from './arabic-text';

/**
 * Fix Arabic text direction & Presentation Forms-B shaping for legacy Adobe apps.
 */
export function fixArabicAdobe(input: string): string {
    return fixArabicForAdobe(input, { reverseForLegacy: true, keepDiacritics: false });
}

/**
 * Clean text based on options.
 */
export function cleanText(
    input: string,
    opts: { spaces?: boolean; lines?: boolean; emoji?: boolean; html?: boolean }
): string {
    return cleanArabicText(input, {
        collapseSpaces: opts.spaces,
        removeBlankLines: opts.lines,
        removeEmoji: opts.emoji,
        stripHtml: opts.html,
    }).output;
}

/**
 * Convert text case.
 */
export function convertCase(input: string, mode: 'upper' | 'lower' | 'title'): string {
    return convertTextCase(input, mode);
}

/**
 * Generate hashtags from text.
 */
export function generateHashtags(input: string): string {
    return generateSmartHashtags(input).join(' ');
}

/**
 * Build UTM tracking URL safely preserving existing query parameters and hash.
 */
export function buildUTM({
    url,
    source,
    medium,
    campaign,
    term,
    content,
}: {
    url: string;
    source?: string;
    medium?: string;
    campaign?: string;
    term?: string;
    content?: string;
}): string {
    return buildUtmUrl({ url, source, medium, campaign, term, content }).url;
}

/**
 * Generate Arabic Lorem Ipsum text.
 */
export function generateLoremIpsum(count: number): string {
    return generateArabicLorem(count, 'paragraphs');
}

/**
 * Extract URLs from text.
 */
export function extractLinks(input: string): string[] {
    return extractCleanLinks(input, { deduplicate: true });
}

/**
 * Remove extended Arabic Tashkeel (Diacritics).
 */
export function removeTashkeel(input: string): string {
    return stripArabicDiacritics(input).output;
}

/**
 * Convert numerals between Eastern Arabic / Persian and Western digits.
 */
export function convertNumerals(input: string, to: 'arabic' | 'english'): string {
    return convertArabicNumerals(input, to === 'arabic' ? 'arabic' : 'western');
}

/**
 * URL-safe Arabic punctuation normalization.
 */
export function fixArabicPunctuation(input: string): string {
    return fixArabicPunctuationSafe(input);
}
