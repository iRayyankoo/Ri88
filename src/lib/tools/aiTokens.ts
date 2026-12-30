export type AiProviderId = 'google' | 'openai' | 'anthropic';

export type TokenizerFamily = 'gemini' | 'openai_o200k' | 'claude';

export interface AiModelPricing {
    id: string;
    provider: AiProviderId;
    providerAr: string;
    name: string;
    contextWindow: number;
    /** Indicative USD per 1,000,000 input tokens (user-editable) */
    inputPer1M: number;
    /** Indicative USD per 1,000,000 output tokens (user-editable) */
    outputPer1M: number;
    /** Cached input price multiplier relative to inputPer1M (e.g. 0.25 = 75% discount) */
    cachedInputMultiplier: number;
    tokenizerFamily: TokenizerFamily;
    tierAr: string;
}

export interface TextScriptStats {
    totalChars: number;
    totalGraphemes: number;
    totalWords: number;
    totalLines: number;
    arabicChars: number;
    arabicDiacriticChars: number;
    latinChars: number;
    digitChars: number;
    codeSymbolChars: number;
    whitespaceChars: number;
    emojiCount: number;
    otherChars: number;
    arabicRatio: number;
    codeLikelihood: number;
}

export interface TokenEstimateResult {
    stats: TextScriptStats;
    /** Primary balanced estimate (openai_o200k baseline) */
    primaryTokens: number;
    byTokenizer: {
        openai_o200k: number;
        claude: number;
        gemini: number;
    };
    estimatedBytesUtf8: number;
}

export interface ModelCostRow {
    model: AiModelPricing;
    estimatedInputTokens: number;
    singleRequestInputUsd: number;
    singleRequestOutputUsd: number;
    singleRequestTotalUsd: number;
    dailyUsd: number;
    monthlyUsd: number;
    monthlySar: number;
    contextUsagePct: number;
    exceedsContext: boolean;
}

export interface BudgetSimulationInput {
    inputTokensByFamily: TokenEstimateResult['byTokenizer'];
    outputTokensPerRequest: number;
    requestsPerDay: number;
    daysPerMonth?: number;
    /** Cache hit ratio in 0..1 (e.g. 0.4 for 40%) */
    cacheHitRatio?: number;
    sarPerUsd?: number;
}

export const DEFAULT_SAR_PER_USD = 3.75;

export const AI_PRICING_DISCLAIMER_AR =
    'الأسعار استرشادية وفق التسعيرات المعلنة في 2026 ويمكن تعديلها يدوياً';

export const DEFAULT_AI_MODELS: readonly AiModelPricing[] = [
    {
        id: 'gemini-3.1-pro',
        provider: 'google',
        providerAr: 'Google Gemini',
        name: 'Gemini 3.1 Pro',
        contextWindow: 1_000_000,
        inputPer1M: 1.25,
        outputPer1M: 10.0,
        cachedInputMultiplier: 0.25,
        tokenizerFamily: 'gemini',
        tierAr: 'رائد',
    },
    {
        id: 'gemini-2.5-flash',
        provider: 'google',
        providerAr: 'Google Gemini',
        name: 'Gemini 2.5 Flash',
        contextWindow: 1_000_000,
        inputPer1M: 0.3,
        outputPer1M: 2.5,
        cachedInputMultiplier: 0.25,
        tokenizerFamily: 'gemini',
        tierAr: 'متوازن',
    },
    {
        id: 'gemini-2.5-flash-lite',
        provider: 'google',
        providerAr: 'Google Gemini',
        name: 'Gemini 2.5 Flash-Lite',
        contextWindow: 1_000_000,
        inputPer1M: 0.1,
        outputPer1M: 0.4,
        cachedInputMultiplier: 0.25,
        tokenizerFamily: 'gemini',
        tierAr: 'اقتصادي',
    },
    {
        id: 'gpt-5',
        provider: 'openai',
        providerAr: 'OpenAI GPT',
        name: 'GPT-5',
        contextWindow: 400_000,
        inputPer1M: 1.25,
        outputPer1M: 10.0,
        cachedInputMultiplier: 0.1,
        tokenizerFamily: 'openai_o200k',
        tierAr: 'رائد',
    },
    {
        id: 'gpt-4.1',
        provider: 'openai',
        providerAr: 'OpenAI GPT',
        name: 'GPT-4.1',
        contextWindow: 1_000_000,
        inputPer1M: 2.0,
        outputPer1M: 8.0,
        cachedInputMultiplier: 0.25,
        tokenizerFamily: 'openai_o200k',
        tierAr: 'متقدم',
    },
    {
        id: 'gpt-4o-mini',
        provider: 'openai',
        providerAr: 'OpenAI GPT',
        name: 'GPT-4o mini',
        contextWindow: 128_000,
        inputPer1M: 0.15,
        outputPer1M: 0.6,
        cachedInputMultiplier: 0.5,
        tokenizerFamily: 'openai_o200k',
        tierAr: 'اقتصادي',
    },
    {
        id: 'claude-opus-4.6',
        provider: 'anthropic',
        providerAr: 'Anthropic Claude',
        name: 'Claude Opus 4.6',
        contextWindow: 200_000,
        inputPer1M: 15.0,
        outputPer1M: 75.0,
        cachedInputMultiplier: 0.1,
        tokenizerFamily: 'claude',
        tierAr: 'فائق',
    },
    {
        id: 'claude-sonnet-4.6',
        provider: 'anthropic',
        providerAr: 'Anthropic Claude',
        name: 'Claude Sonnet 4.6',
        contextWindow: 200_000,
        inputPer1M: 3.0,
        outputPer1M: 15.0,
        cachedInputMultiplier: 0.1,
        tokenizerFamily: 'claude',
        tierAr: 'متوازن',
    },
    {
        id: 'claude-haiku-4.5',
        provider: 'anthropic',
        providerAr: 'Anthropic Claude',
        name: 'Claude Haiku 4.5',
        contextWindow: 200_000,
        inputPer1M: 0.8,
        outputPer1M: 4.0,
        cachedInputMultiplier: 0.1,
        tokenizerFamily: 'claude',
        tierAr: 'اقتصادي',
    },
] as const;

export function sanitizeNonNegative(value: number): number {
    return Number.isFinite(value) && value > 0 ? value : 0;
}

export function clampUnitRatio(value: number): number {
    if (!Number.isFinite(value)) return 0;
    if (value <= 0) return 0;
    if (value >= 1) return 1;
    return value;
}

function isArabicDiacriticCodePoint(cp: number): boolean {
    return (cp >= 0x064b && cp <= 0x065f) || cp === 0x0670;
}

function isArabicCodePoint(cp: number): boolean {
    return (
        (cp >= 0x0600 && cp <= 0x06ff) ||
        (cp >= 0x0750 && cp <= 0x077f) ||
        (cp >= 0x08a0 && cp <= 0x08ff) ||
        (cp >= 0xfb50 && cp <= 0xfdff) ||
        (cp >= 0xfe70 && cp <= 0xfeff)
    );
}

function isLatinCodePoint(cp: number): boolean {
    return (
        (cp >= 0x0041 && cp <= 0x005a) ||
        (cp >= 0x0061 && cp <= 0x007a) ||
        (cp >= 0x00c0 && cp <= 0x024f)
    );
}

function isDigitCodePoint(cp: number): boolean {
    return (
        (cp >= 0x0030 && cp <= 0x0039) ||
        (cp >= 0x0660 && cp <= 0x0669) ||
        (cp >= 0x06f0 && cp <= 0x06f9)
    );
}

function isWhitespaceCodePoint(cp: number): boolean {
    return cp === 0x20 || cp === 0x09 || cp === 0x0a || cp === 0x0d || cp === 0x0c || cp === 0x00a0;
}

function isCodeSymbolCodePoint(cp: number): boolean {
    // ASCII punctuation & operators commonly dense in JSON / JS / TS / SQL / YAML
    return (
        (cp >= 0x21 && cp <= 0x2f) ||
        (cp >= 0x3a && cp <= 0x40) ||
        (cp >= 0x5b && cp <= 0x60) ||
        (cp >= 0x7b && cp <= 0x7e)
    );
}

function isEmojiCodePoint(cp: number): boolean {
    return (
        (cp >= 0x1f300 && cp <= 0x1faff) ||
        (cp >= 0x2600 && cp <= 0x27bf) ||
        (cp >= 0x1f1e6 && cp <= 0x1f1ff) ||
        cp === 0x20e3
    );
}

let cachedGraphemeSegmenter: Intl.Segmenter | null | undefined;

function getGraphemeSegmenter(): Intl.Segmenter | null {
    if (cachedGraphemeSegmenter !== undefined) return cachedGraphemeSegmenter;
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl && typeof Intl.Segmenter === 'function') {
        try {
            cachedGraphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
            return cachedGraphemeSegmenter;
        } catch {
            cachedGraphemeSegmenter = null;
            return null;
        }
    }
    cachedGraphemeSegmenter = null;
    return null;
}

function forEachGrapheme(text: string, visitor: (grapheme: string) => void): number {
    if (!text) return 0;
    let count = 0;
    const segmenter = getGraphemeSegmenter();
    if (segmenter) {
        for (const item of segmenter.segment(text)) {
            count += 1;
            visitor(item.segment);
        }
        return count;
    }
    for (const ch of text) {
        count += 1;
        visitor(ch);
    }
    return count;
}

function isEmojiGrapheme(grapheme: string): boolean {
    for (const ch of grapheme) {
        const cp = ch.codePointAt(0);
        if (cp !== undefined && isEmojiCodePoint(cp)) {
            return true;
        }
    }
    return false;
}

function countWordsLinear(text: string): number {
    let words = 0;
    let inWord = false;
    for (const ch of text) {
        const cp = ch.codePointAt(0) ?? 0;
        if (isWhitespaceCodePoint(cp)) {
            inWord = false;
        } else if (!inWord) {
            words += 1;
            inWord = true;
        }
    }
    return words;
}

function countUtf8Bytes(text: string): number {
    if (!text) return 0;
    if (typeof TextEncoder !== 'undefined') {
        return new TextEncoder().encode(text).length;
    }
    let bytes = 0;
    for (const ch of text) {
        const cp = ch.codePointAt(0) ?? 0;
        if (cp <= 0x7f) bytes += 1;
        else if (cp <= 0x7ff) bytes += 2;
        else if (cp <= 0xffff) bytes += 3;
        else bytes += 4;
    }
    return bytes;
}

export function analyzeTextScripts(text: string): TextScriptStats {
    if (!text) {
        return {
            totalChars: 0,
            totalGraphemes: 0,
            totalWords: 0,
            totalLines: 0,
            arabicChars: 0,
            arabicDiacriticChars: 0,
            latinChars: 0,
            digitChars: 0,
            codeSymbolChars: 0,
            whitespaceChars: 0,
            emojiCount: 0,
            otherChars: 0,
            arabicRatio: 0,
            codeLikelihood: 0,
        };
    }

    let arabicChars = 0;
    let arabicDiacriticChars = 0;
    let latinChars = 0;
    let digitChars = 0;
    let codeSymbolChars = 0;
    let whitespaceChars = 0;
    let emojiCount = 0;
    let otherChars = 0;
    let lineBreaks = 0;

    const totalGraphemes = forEachGrapheme(text, (grapheme) => {
        if (grapheme.length > 1 && isEmojiGrapheme(grapheme)) {
            emojiCount += 1;
            return;
        }
        const firstCp = grapheme.codePointAt(0) ?? 0;
        if (isEmojiCodePoint(firstCp)) {
            emojiCount += 1;
            return;
        }

        // Single or combining-mark cluster (e.g., Arabic letter + tashkeel mark)
        for (const ch of grapheme) {
            const cp = ch.codePointAt(0) ?? 0;
            if (cp === 0x0a) {
                lineBreaks += 1;
                whitespaceChars += 1;
            } else if (isWhitespaceCodePoint(cp)) {
                whitespaceChars += 1;
            } else if (isArabicDiacriticCodePoint(cp)) {
                arabicDiacriticChars += 1;
            } else if (isDigitCodePoint(cp)) {
                digitChars += 1;
            } else if (isArabicCodePoint(cp)) {
                arabicChars += 1;
            } else if (isLatinCodePoint(cp)) {
                latinChars += 1;
            } else if (isCodeSymbolCodePoint(cp)) {
                codeSymbolChars += 1;
            } else {
                otherChars += 1;
            }
        }
    });

    const nonWhitespaceCount =
        arabicChars +
        arabicDiacriticChars +
        latinChars +
        digitChars +
        codeSymbolChars +
        emojiCount +
        otherChars;

    const arabicRatio =
        nonWhitespaceCount > 0
            ? Math.min(1, (arabicChars + arabicDiacriticChars) / nonWhitespaceCount)
            : 0;

    const symbolDensity =
        nonWhitespaceCount > 0 ? codeSymbolChars / nonWhitespaceCount : 0;
    const codeLikelihood = Math.min(1, Math.max(0, symbolDensity * 4.5));

    return {
        totalChars: text.length,
        totalGraphemes,
        totalWords: countWordsLinear(text),
        totalLines: lineBreaks + 1,
        arabicChars,
        arabicDiacriticChars,
        latinChars,
        digitChars,
        codeSymbolChars,
        whitespaceChars,
        emojiCount,
        otherChars,
        arabicRatio,
        codeLikelihood,
    };
}

interface TokenizerWeights {
    arabicCharsPerToken: number;
    diacriticTokensPerChar: number;
    latinCharsPerToken: number;
    digitCharsPerToken: number;
    codeSymbolCharsPerToken: number;
    whitespaceCharsPerToken: number;
    emojiTokensPerCluster: number;
    otherCharsPerToken: number;
}

const TOKENIZER_WEIGHTS: Record<TokenizerFamily, TokenizerWeights> = {
    openai_o200k: {
        arabicCharsPerToken: 2.05,
        diacriticTokensPerChar: 0.72,
        latinCharsPerToken: 4.05,
        digitCharsPerToken: 2.7,
        codeSymbolCharsPerToken: 2.4,
        whitespaceCharsPerToken: 6.5,
        emojiTokensPerCluster: 2.1,
        otherCharsPerToken: 1.45,
    },
    claude: {
        arabicCharsPerToken: 1.85,
        diacriticTokensPerChar: 0.8,
        latinCharsPerToken: 3.85,
        digitCharsPerToken: 2.5,
        codeSymbolCharsPerToken: 2.25,
        whitespaceCharsPerToken: 6.0,
        emojiTokensPerCluster: 2.3,
        otherCharsPerToken: 1.35,
    },
    gemini: {
        arabicCharsPerToken: 1.78,
        diacriticTokensPerChar: 0.75,
        latinCharsPerToken: 4.15,
        digitCharsPerToken: 2.6,
        codeSymbolCharsPerToken: 2.5,
        whitespaceCharsPerToken: 6.8,
        emojiTokensPerCluster: 1.9,
        otherCharsPerToken: 1.5,
    },
};

function estimateForFamily(stats: TextScriptStats, family: TokenizerFamily): number {
    const nonWs =
        stats.arabicChars +
        stats.arabicDiacriticChars +
        stats.latinChars +
        stats.digitChars +
        stats.codeSymbolChars +
        stats.emojiCount +
        stats.otherChars;

    if (nonWs === 0) return 0;

    const w = TOKENIZER_WEIGHTS[family];
    // Code-heavy Latin text splits more frequently on camelCase / snake_case / identifiers
    const effectiveLatinCpt = w.latinCharsPerToken * (1 - stats.codeLikelihood * 0.22);

    const raw =
        stats.arabicChars / w.arabicCharsPerToken +
        stats.arabicDiacriticChars * w.diacriticTokensPerChar +
        stats.latinChars / Math.max(2.2, effectiveLatinCpt) +
        stats.digitChars / w.digitCharsPerToken +
        stats.codeSymbolChars / w.codeSymbolCharsPerToken +
        stats.whitespaceChars / w.whitespaceCharsPerToken +
        stats.emojiCount * w.emojiTokensPerCluster +
        stats.otherChars / w.otherCharsPerToken;

    return Math.max(1, Math.ceil(raw));
}

export function estimateTokens(text: string): TokenEstimateResult {
    const safeText = typeof text === 'string' ? text : '';
    const stats = analyzeTextScripts(safeText);
    const estimatedBytesUtf8 = countUtf8Bytes(safeText);

    if (stats.totalChars === 0 || stats.totalWords === 0) {
        return {
            stats,
            primaryTokens: 0,
            byTokenizer: {
                openai_o200k: 0,
                claude: 0,
                gemini: 0,
            },
            estimatedBytesUtf8,
        };
    }

    const openai_o200k = estimateForFamily(stats, 'openai_o200k');
    const claude = estimateForFamily(stats, 'claude');
    const gemini = estimateForFamily(stats, 'gemini');

    return {
        stats,
        primaryTokens: openai_o200k,
        byTokenizer: {
            openai_o200k,
            claude,
            gemini,
        },
        estimatedBytesUtf8,
    };
}

const MAX_COST_QUANTITY = 1e12;
const MAX_COST_RATE_PER_1M = 1e9;
const MAX_SAFE_COST_AMOUNT = 1e15;

function clampFiniteNonNeg(value: number, max: number): number {
    if (!Number.isFinite(value) || value <= 0) return 0;
    return value > max ? max : value;
}

export function computeModelCosts(
    models: readonly AiModelPricing[],
    input: BudgetSimulationInput
): ModelCostRow[] {
    const outputTokens = clampFiniteNonNeg(input.outputTokensPerRequest, MAX_COST_QUANTITY);
    const requestsPerDay = clampFiniteNonNeg(input.requestsPerDay, MAX_COST_QUANTITY);
    const daysPerMonth =
        input.daysPerMonth !== undefined
            ? clampFiniteNonNeg(input.daysPerMonth, 3660)
            : 30;
    const cacheHitRatio = clampUnitRatio(input.cacheHitRatio ?? 0);
    const sarPerUsd =
        input.sarPerUsd !== undefined && Number.isFinite(input.sarPerUsd) && input.sarPerUsd > 0
            ? Math.min(input.sarPerUsd, 1e6)
            : DEFAULT_SAR_PER_USD;

    return models.map((model) => {
        const estimatedInputTokens = clampFiniteNonNeg(
            input.inputTokensByFamily[model.tokenizerFamily],
            MAX_COST_QUANTITY
        );
        const inputRatePer1M = clampFiniteNonNeg(model.inputPer1M, MAX_COST_RATE_PER_1M);
        const outputRatePer1M = clampFiniteNonNeg(model.outputPer1M, MAX_COST_RATE_PER_1M);
        const cacheMult = clampUnitRatio(model.cachedInputMultiplier);

        const uncachedTokens = estimatedInputTokens * (1 - cacheHitRatio);
        const cachedTokens = estimatedInputTokens * cacheHitRatio;
        const effectiveInputTokens = clampFiniteNonNeg(
            uncachedTokens + cachedTokens * cacheMult,
            MAX_COST_QUANTITY
        );

        const singleRequestInputUsd = clampFiniteNonNeg(
            (effectiveInputTokens / 1_000_000) * inputRatePer1M,
            MAX_SAFE_COST_AMOUNT
        );
        const singleRequestOutputUsd = clampFiniteNonNeg(
            (outputTokens / 1_000_000) * outputRatePer1M,
            MAX_SAFE_COST_AMOUNT
        );
        const singleRequestTotalUsd = clampFiniteNonNeg(
            singleRequestInputUsd + singleRequestOutputUsd,
            MAX_SAFE_COST_AMOUNT
        );
        const dailyUsd = clampFiniteNonNeg(
            singleRequestTotalUsd * requestsPerDay,
            MAX_SAFE_COST_AMOUNT
        );
        const monthlyUsd = clampFiniteNonNeg(dailyUsd * daysPerMonth, MAX_SAFE_COST_AMOUNT);
        const monthlySar = clampFiniteNonNeg(monthlyUsd * sarPerUsd, MAX_SAFE_COST_AMOUNT);

        const totalContextTokens = estimatedInputTokens + outputTokens;
        const safeWindow =
            Number.isFinite(model.contextWindow) && model.contextWindow > 0
                ? model.contextWindow
                : 1;
        const contextUsagePct = clampFiniteNonNeg(
            (totalContextTokens / safeWindow) * 100,
            MAX_SAFE_COST_AMOUNT
        );

        return {
            model,
            estimatedInputTokens,
            singleRequestInputUsd,
            singleRequestOutputUsd,
            singleRequestTotalUsd,
            dailyUsd,
            monthlyUsd,
            monthlySar,
            contextUsagePct,
            exceedsContext: totalContextTokens > safeWindow,
        };
    });
}

export function formatUsdSmart(amount: number): string {
    const safe = sanitizeNonNegative(amount);
    if (safe === 0) return '$0.00';
    if (safe < 0.0001) return `$${safe.toFixed(6)}`;
    if (safe < 0.01) return `$${safe.toFixed(4)}`;
    if (safe < 1000) return `$${safe.toFixed(2)}`;
    return `$${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatSarSmart(amount: number): string {
    const safe = sanitizeNonNegative(amount);
    if (safe === 0) return '0.00 ر.س';
    if (safe < 0.001) return `${safe.toFixed(5)} ر.س`;
    if (safe < 0.1) return `${safe.toFixed(4)} ر.س`;
    if (safe < 1000) return `${safe.toFixed(2)} ر.س`;
    return `${safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`;
}
