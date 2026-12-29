// Pure-TS Arabic text processing, Presentation Forms-B reshaper, analytics, UTM & WhatsApp helpers

export const ARABIC_DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g;
export const ARABIC_DIACRITIC_SINGLE_REGEX = /^[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]$/;
export const ARABIC_TATWEEL_REGEX = /\u0640+/g;
export const ZERO_WIDTH_REGEX = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;
export const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export const PERSIAN_INDIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export const ARABIC_STOPWORDS: ReadonlySet<string> = new Set([
    'في', 'من', 'على', 'الي', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'تلك',
    'التي', 'الذي', 'الذين', 'اللواتي', 'هو', 'هي', 'هم', 'هن', 'انا', 'أنا',
    'نحن', 'انت', 'أنت', 'انتم', 'أن', 'إن', 'ان', 'كان', 'كانت', 'يكون',
    'تكون', 'ما', 'لا', 'لم', 'لن', 'قد', 'لقد', 'او', 'أو', 'ثم', 'بل',
    'لكن', 'حتى', 'اذا', 'إذا', 'اذ', 'إذ', 'كما', 'كل', 'بعض', 'غير', 'بين',
    'عند', 'منذ', 'حيث', 'بعد', 'قبل', 'امام', 'أمام', 'خلف', 'فوق', 'تحت',
    'هنا', 'هناك', 'الان', 'الآن', 'اي', 'أي', 'ايضا', 'أيضا', 'فقط', 'جدا',
    'عبر', 'نحو', 'حول', 'ضد', 'دون', 'بدون', 'له', 'لها', 'لهم', 'فيه',
    'فيها', 'منه', 'منها', 'به', 'بها', 'عليه', 'عليها', 'اليه', 'إليه',
    'اليها', 'إليها', 'و', 'ف', 'ب', 'ك', 'ل', 'تم', 'يتم', 'مثل',
    // Common English stopwords
    'the', 'and', 'for', 'that', 'with', 'this', 'from', 'are', 'was', 'were',
    'not', 'but', 'have', 'has', 'had', 'you', 'your', 'our', 'their', 'into',
]);

export interface ArabicCleanOptions {
    removeDiacritics?: boolean;
    removeTatweel?: boolean;
    normalizeAlef?: boolean;
    normalizeYa?: boolean;
    normalizeTehMarbuta?: boolean;
    removeZeroWidth?: boolean;
    collapseSpaces?: boolean;
    removeBlankLines?: boolean;
    removeDuplicateLines?: boolean;
    removeEmoji?: boolean;
    stripHtml?: boolean;
    numerals?: 'keep' | 'western' | 'arabic';
    fixPunctuation?: boolean;
}

export interface ArabicCleanStats {
    originalChars: number;
    cleanedChars: number;
    removedChars: number;
    originalLines: number;
    cleanedLines: number;
    diacriticsRemoved: number;
    tatweelRemoved: number;
    zeroWidthRemoved: number;
    duplicateLinesRemoved: number;
}

export interface ArabicCleanResult {
    output: string;
    stats: ArabicCleanStats;
}

export type ArabicCleanPresetId = 'full' | 'diacritics' | 'normalize' | 'print';

export const ARABIC_CLEAN_PRESETS: Record<
    ArabicCleanPresetId,
    { label: string; options: ArabicCleanOptions }
> = {
    full: {
        label: 'تنظيف شامل',
        options: {
            removeDiacritics: true,
            removeTatweel: true,
            normalizeAlef: false,
            normalizeYa: false,
            normalizeTehMarbuta: false,
            removeZeroWidth: true,
            collapseSpaces: true,
            removeBlankLines: true,
            removeDuplicateLines: false,
            removeEmoji: false,
            stripHtml: true,
            numerals: 'keep',
            fixPunctuation: true,
        },
    },
    diacritics: {
        label: 'إزالة التشكيل فقط',
        options: {
            removeDiacritics: true,
            removeTatweel: true,
            normalizeAlef: false,
            normalizeYa: false,
            normalizeTehMarbuta: false,
            removeZeroWidth: false,
            collapseSpaces: false,
            removeBlankLines: false,
            removeDuplicateLines: false,
            removeEmoji: false,
            stripHtml: false,
            numerals: 'keep',
            fixPunctuation: false,
        },
    },
    normalize: {
        label: 'توحيد الهمزات والياء',
        options: {
            removeDiacritics: true,
            removeTatweel: true,
            normalizeAlef: true,
            normalizeYa: true,
            normalizeTehMarbuta: false,
            removeZeroWidth: true,
            collapseSpaces: true,
            removeBlankLines: false,
            removeDuplicateLines: false,
            removeEmoji: false,
            stripHtml: false,
            numerals: 'western',
            fixPunctuation: false,
        },
    },
    print: {
        label: 'تنسيق للطباعة',
        options: {
            removeDiacritics: false,
            removeTatweel: true,
            normalizeAlef: false,
            normalizeYa: false,
            normalizeTehMarbuta: false,
            removeZeroWidth: true,
            collapseSpaces: true,
            removeBlankLines: false,
            removeDuplicateLines: false,
            removeEmoji: true,
            stripHtml: true,
            numerals: 'keep',
            fixPunctuation: true,
        },
    },
};

export function countDiacritics(input: string): number {
    if (!input) return 0;
    const matches = input.match(ARABIC_DIACRITICS_REGEX);
    return matches ? matches.length : 0;
}

export function stripArabicDiacritics(
    input: string,
    opts?: { removeTatweel?: boolean }
): { output: string; diacriticsRemoved: number; tatweelRemoved: number } {
    if (!input) return { output: '', diacriticsRemoved: 0, tatweelRemoved: 0 };
    const diacriticsRemoved = countDiacritics(input);
    let output = input.replace(ARABIC_DIACRITICS_REGEX, '');
    let tatweelRemoved = 0;
    if (opts?.removeTatweel) {
        const tatweelMatches = output.match(/\u0640/g);
        tatweelRemoved = tatweelMatches ? tatweelMatches.length : 0;
        output = output.replace(ARABIC_TATWEEL_REGEX, '');
    }
    return { output, diacriticsRemoved, tatweelRemoved };
}

export function convertArabicNumerals(input: string, target: 'arabic' | 'western'): string {
    if (!input) return '';
    if (target === 'arabic') {
        return input
            .replace(/[۰-۹]/g, (d) => ARABIC_INDIC_DIGITS[PERSIAN_INDIC_DIGITS.indexOf(d)])
            .replace(/[0-9]/g, (d) => ARABIC_INDIC_DIGITS[d.charCodeAt(0) - 48]);
    }
    return input
        .replace(/[٠-٩]/g, (d) => String(ARABIC_INDIC_DIGITS.indexOf(d)))
        .replace(/[۰-۹]/g, (d) => String(PERSIAN_INDIC_DIGITS.indexOf(d)));
}

export function fixArabicPunctuationSafe(input: string): string {
    if (!input) return '';
    const masks: string[] = [];
    const mask = (m: string) => {
        const idx = masks.push(m) - 1;
        return `__MSK_${idx}__`;
    };

    // Mask URLs, emails, and numeric sequences with commas/decimals (e.g. 1,500.25)
    let text = input
        .replace(/https?:\/\/[^\s<>()"']+/g, mask)
        .replace(/\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g, mask)
        .replace(/[\d٠-٩۰-۹]+(?:[.,][\d٠-٩۰-۹]+)+/g, mask);

    // Protect ellipses
    text = text.replace(/\.{3,}/g, mask);

    // Replace English punctuation with Arabic equivalents
    text = text
        .replace(/,/g, '،')
        .replace(/;/g, '؛')
        .replace(/\?/g, '؟')
        .replace(/"([^"\n]+)"/g, '«$1»');

    // Clean spacing around Arabic punctuation without destroying newlines
    text = text
        .replace(/[ \t]+([،؛؟.!:»])/g, '$1')
        .replace(/([«])[ \t]+/g, '$1')
        .replace(/([،؛؟!])(?=[^\s\n»)\]}.,،؛؟!:])/g, '$1 ');

    // Restore masked segments verbatim
    return text.replace(/__MSK_(\d+)__/g, (_, i) => masks[Number(i)] ?? '');
}

export function cleanArabicText(input: string, options: ArabicCleanOptions): ArabicCleanResult {
    const originalChars = input.length;
    const originalLines = input === '' ? 0 : input.split(/\r?\n/).length;

    let text = input;
    let diacriticsRemoved = 0;
    let tatweelRemoved = 0;
    let zeroWidthRemoved = 0;
    let duplicateLinesRemoved = 0;

    if (options.stripHtml) {
        text = text
            .replace(/<[^>]*>/g, ' ')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&amp;/gi, '&')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"');
    }

    if (options.removeZeroWidth) {
        const zw = text.match(ZERO_WIDTH_REGEX);
        zeroWidthRemoved = zw ? zw.length : 0;
        text = text.replace(ZERO_WIDTH_REGEX, '');
    }

    if (options.removeDiacritics) {
        const stripped = stripArabicDiacritics(text, { removeTatweel: false });
        text = stripped.output;
        diacriticsRemoved = stripped.diacriticsRemoved;
    }

    if (options.removeTatweel) {
        const tm = text.match(/\u0640/g);
        tatweelRemoved = tm ? tm.length : 0;
        text = text.replace(ARABIC_TATWEEL_REGEX, '');
    }

    if (options.normalizeAlef) {
        text = text.replace(/[أإآٱ]/g, 'ا');
    }

    if (options.normalizeYa) {
        text = text.replace(/ى/g, 'ي');
    }

    if (options.normalizeTehMarbuta) {
        text = text.replace(/ة/g, 'ه');
    }

    if (options.removeEmoji) {
        text = text.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, '');
    }

    if (options.numerals && options.numerals !== 'keep') {
        text = convertArabicNumerals(text, options.numerals);
    }

    if (options.fixPunctuation) {
        text = fixArabicPunctuationSafe(text);
    }

    // Line-level operations preserve intentional line breaks
    let lines = text === '' ? [] : text.split(/\r?\n/);

    if (options.collapseSpaces) {
        lines = lines.map((line) => line.replace(/[ \t\u00A0]+/g, ' ').trim());
    }

    if (options.removeBlankLines) {
        lines = lines.filter((line) => line.trim().length > 0);
    }

    if (options.removeDuplicateLines) {
        const seen = new Set<string>();
        const deduped: string[] = [];
        for (const line of lines) {
            const key = line.trim();
            if (key === '') {
                deduped.push(line);
                continue;
            }
            if (seen.has(key)) {
                duplicateLinesRemoved++;
            } else {
                seen.add(key);
                deduped.push(line);
            }
        }
        lines = deduped;
    }

    const output = lines.join('\n');
    const cleanedChars = output.length;
    const cleanedLines = output === '' ? 0 : lines.length;

    return {
        output,
        stats: {
            originalChars,
            cleanedChars,
            removedChars: Math.max(0, originalChars - cleanedChars),
            originalLines,
            cleanedLines,
            diacriticsRemoved,
            tatweelRemoved,
            zeroWidthRemoved,
            duplicateLinesRemoved,
        },
    };
}

// ============================================================================
// Arabic Presentation Forms-B Reshaper & BiDi Reverser (for Legacy Adobe Apps)
// ============================================================================

type FormTuple = readonly [string, string | null, string | null, string | null];

// [isolated, final, initial, medial]
const ARABIC_FORMS: Readonly<Record<string, FormTuple>> = {
    '\u0621': ['\uFE80', null, null, null], // ء
    '\u0622': ['\uFE81', '\uFE82', null, null], // آ
    '\u0623': ['\uFE83', '\uFE84', null, null], // أ
    '\u0624': ['\uFE85', '\uFE86', null, null], // ؤ
    '\u0625': ['\uFE87', '\uFE88', null, null], // إ
    '\u0626': ['\uFE89', '\uFE8A', '\uFE8B', '\uFE8C'], // ئ
    '\u0627': ['\uFE8D', '\uFE8E', null, null], // ا
    '\u0628': ['\uFE8F', '\uFE90', '\uFE91', '\uFE92'], // ب
    '\u0629': ['\uFE93', '\uFE94', null, null], // ة
    '\u062A': ['\uFE95', '\uFE96', '\uFE97', '\uFE98'], // ت
    '\u062B': ['\uFE99', '\uFE9A', '\uFE9B', '\uFE9C'], // ث
    '\u062C': ['\uFE9D', '\uFE9E', '\uFE9F', '\uFEA0'], // ج
    '\u062D': ['\uFEA1', '\uFEA2', '\uFEA3', '\uFEA4'], // ح
    '\u062E': ['\uFEA5', '\uFEA6', '\uFEA7', '\uFEA8'], // خ
    '\u062F': ['\uFEA9', '\uFEAA', null, null], // د
    '\u0630': ['\uFEAB', '\uFEAC', null, null], // ذ
    '\u0631': ['\uFEAD', '\uFEAE', null, null], // ر
    '\u0632': ['\uFEAF', '\uFEB0', null, null], // ز
    '\u0633': ['\uFEB1', '\uFEB2', '\uFEB3', '\uFEB4'], // س
    '\u0634': ['\uFEB5', '\uFEB6', '\uFEB7', '\uFEB8'], // ش
    '\u0635': ['\uFEB9', '\uFEBA', '\uFEBB', '\uFEBC'], // ص
    '\u0636': ['\uFEBD', '\uFEBE', '\uFEBF', '\uFEC0'], // ض
    '\u0637': ['\uFEC1', '\uFEC2', '\uFEC3', '\uFEC4'], // ط
    '\u0638': ['\uFEC5', '\uFEC6', '\uFEC7', '\uFEC8'], // ظ
    '\u0639': ['\uFEC9', '\uFECA', '\uFECB', '\uFECC'], // ع
    '\u063A': ['\uFECD', '\uFECE', '\uFECF', '\uFED0'], // غ
    '\u0640': ['\u0640', '\u0640', '\u0640', '\u0640'], // ـ Tatweel (dual-joining)
    '\u0641': ['\uFED1', '\uFED2', '\uFED3', '\uFED4'], // ف
    '\u0642': ['\uFED5', '\uFED6', '\uFED7', '\uFED8'], // ق
    '\u0643': ['\uFED9', '\uFEDA', '\uFEDB', '\uFEDC'], // ك
    '\u0644': ['\uFEDD', '\uFEDE', '\uFEDF', '\uFEE0'], // ل
    '\u0645': ['\uFEE1', '\uFEE2', '\uFEE3', '\uFEE4'], // م
    '\u0646': ['\uFEE5', '\uFEE6', '\uFEE7', '\uFEE8'], // ن
    '\u0647': ['\uFEE9', '\uFEEA', '\uFEEB', '\uFEEC'], // ه
    '\u0648': ['\uFEED', '\uFEEE', null, null], // و
    '\u0649': ['\uFEEF', '\uFEF0', null, null], // ى
    '\u064A': ['\uFEF1', '\uFEF2', '\uFEF3', '\uFEF4'], // ي
};

// Lam-Alef ligatures: [isolated, final]
const LAM_ALEF_LIGATURES: Readonly<Record<string, readonly [string, string]>> = {
    '\u0622': ['\uFEF5', '\uFEF6'], // لآ
    '\u0623': ['\uFEF7', '\uFEF8'], // لأ
    '\u0625': ['\uFEF9', '\uFEFA'], // لإ
    '\u0627': ['\uFEFB', '\uFEFC'], // لا
};

function canJoinLeft(ch: string | undefined): boolean {
    if (!ch) return false;
    const forms = ARABIC_FORMS[ch];
    return Boolean(forms && forms[2] !== null);
}

function canJoinRight(ch: string | undefined): boolean {
    if (!ch) return false;
    const forms = ARABIC_FORMS[ch];
    return Boolean(forms && forms[1] !== null);
}

export interface AdobeFixOptions {
    reverseForLegacy?: boolean;
    keepDiacritics?: boolean;
}

export function reshapeArabicPresentationForms(input: string): string {
    if (!input) return '';
    const chars = Array.from(input);
    const out: string[] = [];

    const findPrevBase = (idx: number): string | undefined => {
        for (let k = idx - 1; k >= 0; k--) {
            if (!ARABIC_DIACRITIC_SINGLE_REGEX.test(chars[k])) {
                return chars[k];
            }
        }
        return undefined;
    };

    const findNextBaseInfo = (idx: number): { char: string; index: number; marks: string[] } | null => {
        const marks: string[] = [];
        for (let k = idx + 1; k < chars.length; k++) {
            if (ARABIC_DIACRITIC_SINGLE_REGEX.test(chars[k])) {
                marks.push(chars[k]);
            } else {
                return { char: chars[k], index: k, marks };
            }
        }
        return null;
    };

    let prevJoinedLeft = false;

    for (let i = 0; i < chars.length; i++) {
        const ch = chars[i];

        if (ARABIC_DIACRITIC_SINGLE_REGEX.test(ch)) {
            out.push(ch);
            continue;
        }

        const forms = ARABIC_FORMS[ch];
        if (!forms) {
            out.push(ch);
            prevJoinedLeft = false;
            continue;
        }

        // Check mandatory Lam-Alef ligature
        if (ch === '\u0644') {
            const nextInfo = findNextBaseInfo(i);
            if (nextInfo && LAM_ALEF_LIGATURES[nextInfo.char]) {
                const ligature = LAM_ALEF_LIGATURES[nextInfo.char];
                out.push(prevJoinedLeft ? ligature[1] : ligature[0]);
                for (const m of nextInfo.marks) out.push(m);
                i = nextInfo.index;
                prevJoinedLeft = false; // Lam-Alef is right-joining only
                continue;
            }
        }

        const prevChar = findPrevBase(i);
        const nextInfo = findNextBaseInfo(i);
        const nextChar = nextInfo?.char;

        const connectPrev = prevJoinedLeft && canJoinLeft(prevChar) && canJoinRight(ch);
        const connectNext = canJoinLeft(ch) && canJoinRight(nextChar);

        let glyph = forms[0]; // isolated
        if (connectPrev && connectNext && forms[3]) {
            glyph = forms[3]; // medial
        } else if (connectPrev && forms[1]) {
            glyph = forms[1]; // final
        } else if (connectNext && forms[2]) {
            glyph = forms[2]; // initial
        }

        out.push(glyph);
        prevJoinedLeft = canJoinLeft(ch);
    }

    return out.join('');
}

const MIRROR_PAIRS: Readonly<Record<string, string>> = {
    '(': ')',
    ')': '(',
    '[': ']',
    ']': '[',
    '{': '}',
    '}': '{',
    '«': '»',
    '»': '«',
    '<': '>',
    '>': '<',
};

const LTR_CORE_CHAR = /[A-Za-z0-9\u0660-\u0669\u06F0-\u06F9]/;
const LTR_BRIDGE_CHAR = /[.,:/\-+%_@#&=?!]/;

export function reverseBidiLineForAdobe(reshapedLine: string): string {
    if (!reshapedLine) return '';
    const chars = Array.from(reshapedLine);

    // Step 1: Group combining diacritics with their preceding base character
    const clusters: string[] = [];
    for (const ch of chars) {
        if (ARABIC_DIACRITIC_SINGLE_REGEX.test(ch) && clusters.length > 0) {
            clusters[clusters.length - 1] += ch;
        } else {
            clusters.push(ch);
        }
    }

    // Step 2: Tokenize into LTR runs vs individual RTL/neutral clusters
    const tokens: Array<{ type: 'ltr' | 'rtl'; text: string }> = [];
    let i = 0;

    while (i < clusters.length) {
        const cur = clusters[i];
        if (cur.length === 1 && LTR_CORE_CHAR.test(cur)) {
            let end = i + 1;
            while (end < clusters.length) {
                const c = clusters[end];
                if (c.length === 1 && LTR_CORE_CHAR.test(c)) {
                    end++;
                    continue;
                }
                // Bridge internal punctuation or single spaces only if followed by another LTR core char
                if (c.length === 1 && (LTR_BRIDGE_CHAR.test(c) || c === ' ')) {
                    let look = end + 1;
                    while (
                        look < clusters.length &&
                        clusters[look].length === 1 &&
                        (LTR_BRIDGE_CHAR.test(clusters[look]) || clusters[look] === ' ')
                    ) {
                        look++;
                    }
                    if (look < clusters.length && clusters[look].length === 1 && LTR_CORE_CHAR.test(clusters[look])) {
                        end = look + 1;
                        continue;
                    }
                }
                break;
            }
            tokens.push({ type: 'ltr', text: clusters.slice(i, end).join('') });
            i = end;
        } else {
            const mirrored = cur.length === 1 && MIRROR_PAIRS[cur] ? MIRROR_PAIRS[cur] : cur;
            tokens.push({ type: 'rtl', text: mirrored });
            i++;
        }
    }

    // Step 3: Reverse visual order while keeping each LTR run forward
    return tokens
        .reverse()
        .map((t) => t.text)
        .join('');
}

export function fixArabicForAdobe(input: string, options?: AdobeFixOptions): string {
    if (!input) return '';
    const reverseForLegacy = options?.reverseForLegacy ?? true;
    const keepDiacritics = options?.keepDiacritics ?? false;

    const prepared = keepDiacritics ? input : input.replace(ARABIC_DIACRITICS_REGEX, '');

    return prepared
        .split(/\r?\n/)
        .map((line) => {
            const reshaped = reshapeArabicPresentationForms(line);
            return reverseForLegacy ? reverseBidiLineForAdobe(reshaped) : reshaped;
        })
        .join('\n');
}

// ============================================================================
// Word / Char / Reading-Time Analytics
// ============================================================================

export interface TextStatsOptions {
    readingWpm?: number;
    speakingWpm?: number;
    topWordsLimit?: number;
}

export interface WordFrequencyItem {
    word: string;
    count: number;
    percentage: number;
}

export interface TextAnalyticsResult {
    words: number;
    charsWithSpaces: number;
    charsWithoutSpaces: number;
    arabicWords: number;
    latinWords: number;
    sentences: number;
    paragraphs: number;
    lines: number;
    nonEmptyLines: number;
    readingTime: { minutes: number; seconds: number; totalSeconds: number };
    speakingTime: { minutes: number; seconds: number; totalSeconds: number };
    topWords: WordFrequencyItem[];
}

function computeDuration(words: number, wpm: number) {
    if (words <= 0 || wpm <= 0) {
        return { minutes: 0, seconds: 0, totalSeconds: 0 };
    }
    const totalSeconds = Math.round((words / wpm) * 60);
    return {
        minutes: Math.floor(totalSeconds / 60),
        seconds: totalSeconds % 60,
        totalSeconds,
    };
}

export function analyzeArabicTextStats(
    input: string,
    options?: TextStatsOptions
): TextAnalyticsResult {
    const readingWpm = Math.max(40, options?.readingWpm ?? 180);
    const speakingWpm = Math.max(40, options?.speakingWpm ?? 130);
    const topWordsLimit = Math.max(1, options?.topWordsLimit ?? 8);

    if (!input || !input.trim()) {
        return {
            words: 0,
            charsWithSpaces: input ? input.length : 0,
            charsWithoutSpaces: 0,
            arabicWords: 0,
            latinWords: 0,
            sentences: 0,
            paragraphs: 0,
            lines: input === '' ? 0 : input.split(/\r?\n/).length,
            nonEmptyLines: 0,
            readingTime: { minutes: 0, seconds: 0, totalSeconds: 0 },
            speakingTime: { minutes: 0, seconds: 0, totalSeconds: 0 },
            topWords: [],
        };
    }

    const charsWithSpaces = input.length;
    const charsWithoutSpaces = input.replace(/\s+/g, '').length;
    const rawLines = input.split(/\r?\n/);
    const lines = rawLines.length;
    const nonEmptyLines = rawLines.filter((l) => l.trim().length > 0).length;

    const paragraphs = input
        .split(/\r?\n\s*\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean).length;

    const sentenceParts = input
        .replace(/\.{2,}/g, '.')
        .split(/[.؟!\n]+/)
        .map((s) => s.trim())
        .filter((s) => /[\p{L}\p{N}]/u.test(s));
    const sentences = sentenceParts.length;

    const rawTokens = input.trim().split(/\s+/).filter(Boolean);
    const words = rawTokens.length;

    let arabicWords = 0;
    let latinWords = 0;
    const freq = new Map<string, number>();

    for (const token of rawTokens) {
        if (/[\u0600-\u06FF]/.test(token)) arabicWords++;
        else if (/[A-Za-z]/.test(token)) latinWords++;

        const normalized = token
            .replace(ARABIC_DIACRITICS_REGEX, '')
            .replace(ARABIC_TATWEEL_REGEX, '')
            .replace(/[^\p{L}\p{N}]/gu, '')
            .toLowerCase();

        if (normalized.length < 2) continue;
        if (ARABIC_STOPWORDS.has(normalized)) continue;
        freq.set(normalized, (freq.get(normalized) ?? 0) + 1);
    }

    const topWords: WordFrequencyItem[] = Array.from(freq.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ar'))
        .slice(0, topWordsLimit)
        .map(([word, count]) => ({
            word,
            count,
            percentage: Number(((count / words) * 100).toFixed(1)),
        }));

    return {
        words,
        charsWithSpaces,
        charsWithoutSpaces,
        arabicWords,
        latinWords,
        sentences,
        paragraphs,
        lines,
        nonEmptyLines,
        readingTime: computeDuration(words, readingWpm),
        speakingTime: computeDuration(words, speakingWpm),
        topWords,
    };
}

// ============================================================================
// UTM Link Builder (Native URL API, preserving existing query & #hash)
// ============================================================================

export interface UtmInput {
    url: string;
    source?: string;
    medium?: string;
    campaign?: string;
    term?: string;
    content?: string;
}

export interface UtmBuildResult {
    url: string;
    error: string | null;
    paramsAdded: number;
}

export interface UtmPreset {
    id: string;
    labelAr: string;
    source: string;
    medium: string;
}

export const SAUDI_UTM_PRESETS: readonly UtmPreset[] = [
    { id: 'snapchat', labelAr: 'سناب شات', source: 'snapchat', medium: 'paid_social' },
    { id: 'instagram', labelAr: 'إنستغرام', source: 'instagram', medium: 'social' },
    { id: 'x', labelAr: 'إكس (X)', source: 'x', medium: 'social' },
    { id: 'tiktok', labelAr: 'تيك توك', source: 'tiktok', medium: 'short_video' },
    { id: 'google-ads', labelAr: 'إعلانات جوجل', source: 'google', medium: 'cpc' },
    { id: 'whatsapp', labelAr: 'واتساب', source: 'whatsapp', medium: 'messaging' },
];

function hasNonHttpScheme(raw: string): boolean {
    if (/^https?:\/\//i.test(raw)) return false;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) return true;
    if (/^(javascript|data|vbscript|file|mailto|tel|blob|about|sms|ftp|ftps|ws|wss|chrome|edge|view-source):/i.test(raw)) {
        return true;
    }
    if (/^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(raw)) {
        return true;
    }
    return false;
}

export function buildUtmUrl(input: UtmInput): UtmBuildResult {
    const raw = (input.url || '').trim();
    if (!raw) {
        return { url: '', error: null, paramsAdded: 0 };
    }

    if (hasNonHttpScheme(raw)) {
        return { url: '', error: 'يُسمح فقط بروابط http و https', paramsAdded: 0 };
    }

    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

    try {
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return { url: '', error: 'يُسمح فقط بروابط http و https', paramsAdded: 0 };
        }
        if (!parsed.hostname.includes('.') && parsed.hostname !== 'localhost') {
            return { url: '', error: 'يرجى إدخال نطاق رابط صحيح (مثل ri88.org)', paramsAdded: 0 };
        }

        const pairs: Array<[string, string | undefined]> = [
            ['utm_source', input.source],
            ['utm_medium', input.medium],
            ['utm_campaign', input.campaign],
            ['utm_term', input.term],
            ['utm_content', input.content],
        ];

        let paramsAdded = 0;
        for (const [key, val] of pairs) {
            const trimmed = val?.trim();
            if (trimmed) {
                parsed.searchParams.set(key, trimmed);
                paramsAdded++;
            }
        }

        return {
            url: parsed.toString(),
            error: null,
            paramsAdded,
        };
    } catch {
        return { url: '', error: 'صيغة الرابط غير صالحة', paramsAdded: 0 };
    }
}

// ============================================================================
// WhatsApp Link Builder (+966 Default & Saudi/GCC Normalization)
// ============================================================================

export interface CountryDialCode {
    code: string;
    iso: string;
    labelAr: string;
}

export const WHATSAPP_COUNTRY_CODES: readonly CountryDialCode[] = [
    { code: '966', iso: 'SA', labelAr: 'السعودية (+966)' },
    { code: '971', iso: 'AE', labelAr: 'الإمارات (+971)' },
    { code: '965', iso: 'KW', labelAr: 'الكويت (+965)' },
    { code: '974', iso: 'QA', labelAr: 'قطر (+974)' },
    { code: '973', iso: 'BH', labelAr: 'البحرين (+973)' },
    { code: '968', iso: 'OM', labelAr: 'عُمان (+968)' },
    { code: '20', iso: 'EG', labelAr: 'مصر (+20)' },
    { code: '962', iso: 'JO', labelAr: 'الأردن (+962)' },
    { code: '964', iso: 'IQ', labelAr: 'العراق (+964)' },
    { code: '212', iso: 'MA', labelAr: 'المغرب (+212)' },
    { code: '1', iso: 'US', labelAr: 'أمريكا / كندا (+1)' },
    { code: '44', iso: 'GB', labelAr: 'بريطانيا (+44)' },
];

export interface NormalizedPhoneResult {
    normalized: string;
    display: string;
    valid: boolean;
    error: string | null;
}

function formatDisplayPhone(digits: string): string {
    if (digits.startsWith('966') && digits.length === 12) {
        return `+966 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
    }
    return `+${digits}`;
}

export function normalizeWhatsAppPhone(
    rawPhone: string,
    countryCode = '966'
): NormalizedPhoneResult {
    const western = convertArabicNumerals(rawPhone || '', 'western').trim();
    if (!western) {
        return { normalized: '', display: '', valid: false, error: null };
    }

    const cc = convertArabicNumerals(countryCode || '966', 'western').replace(/\D/g, '') || '966';
    const hasPlus = western.startsWith('+');
    const hasDoubleZero = western.startsWith('00');
    const explicitIntl = hasPlus || hasDoubleZero;

    let digits = western.replace(/\D/g, '');
    if (hasDoubleZero) {
        digits = digits.replace(/^00+/, '');
    }

    if (!digits) {
        return { normalized: '', display: '', valid: false, error: 'يرجى إدخال رقم هاتف صحيح' };
    }

    // Strip accidental inner trunk '0' right after known country code (e.g. 9660551234567 -> 966551234567)
    if (digits.startsWith(`${cc}0`) && digits.length >= cc.length + 8) {
        digits = cc + digits.slice(cc.length + 1);
    }

    if (!explicitIntl) {
        if (cc === '966') {
            if (/^05\d{8}$/.test(digits)) {
                digits = `966${digits.slice(1)}`;
            } else if (/^5\d{8}$/.test(digits)) {
                digits = `966${digits}`;
            } else if (!digits.startsWith('966')) {
                digits = `966${digits.replace(/^0+/, '')}`;
            }
        } else if (!digits.startsWith(cc) || digits.length < cc.length + 7) {
            digits = `${cc}${digits.replace(/^0+/, '')}`;
        }
    } else if (digits.startsWith('96605') && digits.length === 13) {
        digits = `966${digits.slice(4)}`;
    }

    if (digits.length < 7 || digits.length > 15) {
        return {
            normalized: digits,
            display: formatDisplayPhone(digits),
            valid: false,
            error: 'رقم الجوال يجب أن يتراوح بين 7 و 15 خانة دولية',
        };
    }

    if (digits.startsWith('966') && (digits.length !== 12 || digits[3] !== '5')) {
        return {
            normalized: digits,
            display: formatDisplayPhone(digits),
            valid: false,
            error: 'رقم الجوال السعودي يجب أن يبدأ بـ 05 ويتكون من 10 أرقام (أو 9665XXXXXXXX)',
        };
    }

    return {
        normalized: digits,
        display: formatDisplayPhone(digits),
        valid: true,
        error: null,
    };
}

export function buildWhatsAppLink(
    rawPhone: string,
    message = '',
    countryCode = '966'
): { link: string; phone: NormalizedPhoneResult } {
    const phone = normalizeWhatsAppPhone(rawPhone, countryCode);
    if (!phone.valid || !phone.normalized) {
        return { link: '', phone };
    }
    const trimmedMsg = message.trim();
    const link = trimmedMsg
        ? `https://wa.me/${phone.normalized}?text=${encodeURIComponent(trimmedMsg)}`
        : `https://wa.me/${phone.normalized}`;
    return { link, phone };
}

// ============================================================================
// Fancy Arabic & Latin Text, Case, Hashtags, Links, Arabic Lorem, Thread Split
// ============================================================================

const ARABIC_CONNECTING_BEFORE = new Set([
    'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ',
    'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'ي', 'ئ',
]);

export function applyArabicKashida(text: string, stretch = 2): string {
    const repeat = Math.max(1, Math.min(4, Math.round(stretch)));
    const tatweel = 'ـ'.repeat(repeat);
    const chars = Array.from(text);
    const out: string[] = [];

    for (let i = 0; i < chars.length; i++) {
        const cur = chars[i];
        const next = chars[i + 1];
        out.push(cur);
        if (
            ARABIC_CONNECTING_BEFORE.has(cur) &&
            next &&
            /[\u0621-\u064A]/.test(next) &&
            !(cur === 'ل' && /[اأإآ]/.test(next))
        ) {
            out.push(tatweel);
        }
    }
    return out.join('');
}

export function mapLatinChars(text: string, upperStart: number, lowerStart: number): string {
    return Array.from(text)
        .map((c) => {
            const code = c.charCodeAt(0);
            if (code >= 65 && code <= 90) return String.fromCodePoint(upperStart + (code - 65));
            if (code >= 97 && code <= 122) return String.fromCodePoint(lowerStart + (code - 97));
            return c;
        })
        .join('');
}

export interface FancyStyleDef {
    id: string;
    name: string;
    apply: (text: string, kashidaLength?: number) => string;
}

export const FANCY_TEXT_STYLES: readonly FancyStyleDef[] = [
    { id: 'kashida', name: 'تطويل عربي أنيق (كشيدة)', apply: (t, k = 2) => applyArabicKashida(t, k) },
    { id: 'royal', name: 'إطار ملكي مزخرف', apply: (t) => `꧁༺ ${t} ༻꧂` },
    { id: 'crescent', name: 'هلال ونجوم', apply: (t) => `☾ ✧ ${t} ✧ ☽` },
    { id: 'double-frame', name: 'إطار مزدوج كلاسيكي', apply: (t) => `╔══ ${t} ══╗` },
    { id: 'guillemets', name: 'أقواس عربية فاخرة', apply: (t) => `«✦ ${t} ✦»` },
    { id: 'stars', name: 'زخرفة نجوم لامعة', apply: (t) => `★彡 ${t} 彡★` },
    { id: 'brackets', name: 'أقواس حديثة', apply: (t) => `『 ${t} 』` },
    { id: 'arabic-ornament', name: 'زخرفة عربية ناعمة', apply: (t, k = 1) => `۞ ${applyArabicKashida(t, k)} ۞` },
    { id: 'bold-serif', name: 'إنجليزي عريض (Bold)', apply: (t) => mapLatinChars(t, 0x1d400, 0x1d41a) },
    { id: 'italic', name: 'إنجليزي مائل (Italic)', apply: (t) => mapLatinChars(t, 0x1d468, 0x1d482) },
    { id: 'monospace', name: 'خط برمجي (Monospace)', apply: (t) => mapLatinChars(t, 0x1d670, 0x1d68a) },
    { id: 'spaced', name: 'أحرف متباعدة', apply: (t) => Array.from(t).join(' ') },
];

export type ExtendedCaseMode =
    | 'upper'
    | 'lower'
    | 'title'
    | 'sentence'
    | 'camel'
    | 'snake'
    | 'kebab';

export function convertTextCase(input: string, mode: ExtendedCaseMode): string {
    if (!input) return '';
    switch (mode) {
        case 'upper':
            return input.toUpperCase();
        case 'lower':
            return input.toLowerCase();
        case 'title':
            return input.replace(/\b([a-zA-Z])([a-zA-Z]*)/g, (_, first, rest) => first.toUpperCase() + rest.toLowerCase());
        case 'sentence':
            return input
                .toLowerCase()
                .replace(/(^\s*[a-zA-Z]|[.!?]\s+[a-zA-Z])/g, (m) => m.toUpperCase());
        case 'camel': {
            const words = input.trim().replace(/[^\w\s-]+/g, ' ').split(/[\s_-]+/).filter(Boolean);
            return words
                .map((w, idx) =>
                    idx === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
                )
                .join('');
        }
        case 'snake':
            return input
                .trim()
                .replace(/([a-z])([A-Z])/g, '$1_$2')
                .replace(/[\s-]+/g, '_')
                .replace(/[^\w\u0600-\u06FF_]/g, '')
                .toLowerCase();
        case 'kebab':
            return input
                .trim()
                .replace(/([a-z])([A-Z])/g, '$1-$2')
                .replace(/[\s_]+/g, '-')
                .replace(/[^\w\u0600-\u06FF-]/g, '')
                .toLowerCase();
        default:
            return input;
    }
}

export function generateSmartHashtags(
    input: string,
    opts?: { stripDiacritics?: boolean; maxCount?: number }
): string[] {
    if (!input.trim()) return [];
    const prepared = opts?.stripDiacritics !== false ? input.replace(ARABIC_DIACRITICS_REGEX, '') : input;
    const rawWords = prepared
        .replace(/[^\p{L}\p{N}\s_]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2);

    const seen = new Set<string>();
    const tags: string[] = [];
    const max = opts?.maxCount ?? 30;

    for (const w of rawWords) {
        const lower = w.toLowerCase();
        if (ARABIC_STOPWORDS.has(lower) || seen.has(lower)) continue;
        seen.add(lower);
        tags.push(`#${w}`);
        if (tags.length >= max) break;
    }
    return tags;
}

export function extractCleanLinks(
    input: string,
    opts?: { deduplicate?: boolean; domainFilter?: string }
): string[] {
    if (!input) return [];
    const regex = /https?:\/\/[^\s<>"'`]+/gi;
    const rawMatches = input.match(regex) ?? [];
    const cleaned = rawMatches
        .map((url) => url.replace(/[.,)،؛:!?\])}>]+$/g, ''))
        .filter((url) => {
            try {
                const u = new URL(url);
                if (opts?.domainFilter?.trim()) {
                    return u.hostname.toLowerCase().includes(opts.domainFilter.trim().toLowerCase());
                }
                return true;
            } catch {
                return false;
            }
        });

    if (opts?.deduplicate === false) return cleaned;
    return Array.from(new Set(cleaned));
}

const ARABIC_LOREM_PARAGRAPHS: readonly string[] = [
    'هذا النص هو مثال لنص عربي احترافي يمكن استبداله في نفس المساحة أثناء تصميم واجهات المستخدم والمواقع الإلكترونية، حيث يساعد المصممين والمطورين على معاينة تناسق الخطوط والمسافات واتجاه القراءة من اليمين إلى اليسار بوضوح تام.',
    'تعتمد تجربة المستخدم الحديثة على وضوح التسلسل البصري وتوازن الألوان وسرعة الوصول إلى المعلومات دون تشتيت، مما يجعل اختيار الخط العربي المناسب وضبط ارتفاع السطر عنصرين أساسيين لنجاح أي منتج رقمي.',
    'في عالم التقنية والمنصات الرقمية السعودية والعربية، تبرز الحاجة الدائمة إلى أدوات سريعة ومجانية تعمل مباشرة داخل المتصفح لحماية خصوصية البيانات وتوفير الوقت والجهد في المهام اليومية.',
    'يساهم التخطيط الجيد للمحتوى وتقسيم الفقرات والعناوين الفرعية في رفع قابلية القراءة وتحسين ظهور الصفحات في محركات البحث، مع الحفاظ على أسلوب عربي سلس ومباشر يناسب مختلف الأجهزة والشاشات.',
    'عند اختبار قوالب النشر والبطاقات التفاعلية، يُنصح باستخدام نصوص متفاوتة الطول تشمل عناوين قصيرة وفقرات متوسطة لضمان استقرار التصميم على شاشات الجوال والحاسوب دون انكسار أو تداخل في العناصر.',
];

export function generateArabicLorem(
    count: number,
    unit: 'paragraphs' | 'sentences' | 'words' = 'paragraphs'
): string {
    const safeCount = Math.max(1, Math.min(500, Math.round(count || 1)));
    if (unit === 'paragraphs') {
        const out: string[] = [];
        for (let i = 0; i < safeCount; i++) {
            out.push(ARABIC_LOREM_PARAGRAPHS[i % ARABIC_LOREM_PARAGRAPHS.length]);
        }
        return out.join('\n\n');
    }
    if (unit === 'sentences') {
        const allSentences = ARABIC_LOREM_PARAGRAPHS.flatMap((p) =>
            p.split(/[،.]/).map((s) => s.trim()).filter((s) => s.length > 10)
        );
        const out: string[] = [];
        for (let i = 0; i < safeCount; i++) {
            out.push(`${allSentences[i % allSentences.length]}.`);
        }
        return out.join(' ');
    }
    const allWords = ARABIC_LOREM_PARAGRAPHS.join(' ').split(/\s+/).filter(Boolean);
    const out: string[] = [];
    for (let i = 0; i < safeCount; i++) {
        out.push(allWords[i % allWords.length]);
    }
    return out.join(' ');
}

export type ThreadNumberingMode = 'slash' | 'parens' | 'none';

export function splitIntoThread(
    input: string,
    opts?: { maxChars?: number; numbering?: ThreadNumberingMode }
): string[] {
    if (!input.trim()) return [];
    const maxChars = Math.max(60, Math.min(1000, opts?.maxChars ?? 280));
    const numbering = opts?.numbering ?? 'slash';
    const reserve = numbering === 'none' ? 0 : 10;
    const limit = Math.max(40, maxChars - reserve);

    const paragraphs = input
        .split(/\r?\n\s*\r?\n/)
        .map((p) => p.trim())
        .filter(Boolean);

    const chunks: string[] = [];

    for (const para of paragraphs) {
        if (para.length <= limit) {
            chunks.push(para);
            continue;
        }
        const words = para.split(/\s+/).filter(Boolean);
        let current = '';
        for (const word of words) {
            if (!current) {
                current = word;
            } else if (current.length + 1 + word.length <= limit) {
                current += ` ${word}`;
            } else {
                chunks.push(current);
                current = word;
            }
        }
        if (current) chunks.push(current);
    }

    const total = chunks.length;
    if (numbering === 'none' || total <= 1) return chunks;
    return chunks.map((chunk, idx) => {
        const suffix = numbering === 'parens' ? ` (${idx + 1}/${total})` : ` ${idx + 1}/${total}`;
        return `${chunk}${suffix}`;
    });
}
