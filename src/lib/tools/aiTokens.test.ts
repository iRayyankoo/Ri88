import { describe, expect, it } from 'vitest';
import {
    DEFAULT_AI_MODELS,
    DEFAULT_SAR_PER_USD,
    analyzeTextScripts,
    computeModelCosts,
    estimateTokens,
    formatSarSmart,
    formatUsdSmart,
} from './aiTokens';

describe('aiTokens engine', () => {
    it('returns zero tokens and safe zero stats for empty or whitespace-only inputs', () => {
        for (const input of ['', '   ', '\n\t\r  ']) {
            const res = estimateTokens(input);
            expect(res.primaryTokens).toBe(0);
            expect(res.byTokenizer.openai_o200k).toBe(0);
            expect(res.byTokenizer.claude).toBe(0);
            expect(res.byTokenizer.gemini).toBe(0);
            expect(res.stats.arabicRatio).toBe(0);
            expect(res.stats.codeLikelihood).toBe(0);
            expect(Number.isNaN(res.primaryTokens)).toBe(false);
        }
    });

    it('detects Arabic Unicode blocks, diacritics (tashkeel), presentation forms, and increases tokens with diacritics', () => {
        const plainArabic = 'مرحبا بكم في منصة الأدوات العربية الحديثة';
        const vocalizedArabic = 'مَرْحَبًا بِكُمْ فِي مَنَصَّةِ الأَدَوَاتِ العَرَبِيَّةِ الحَدِيثَةِ';
        const presentationForms = '\uFE8D\uFE91\uFE97\uFB50\u0750\u08A0';

        const plainStats = analyzeTextScripts(plainArabic);
        const vocalizedStats = analyzeTextScripts(vocalizedArabic);
        const presStats = analyzeTextScripts(presentationForms);

        expect(plainStats.arabicRatio).toBeGreaterThan(0.95);
        expect(vocalizedStats.arabicDiacriticChars).toBeGreaterThan(10);
        expect(presStats.arabicChars).toBeGreaterThanOrEqual(6);

        const plainEst = estimateTokens(plainArabic);
        const vocalizedEst = estimateTokens(vocalizedArabic);
        expect(vocalizedEst.primaryTokens).toBeGreaterThan(plainEst.primaryTokens);
    });

    it('estimates higher tokens per character for Arabic than English prose of equal length', () => {
        const english =
            'The quick brown fox jumps over the lazy dog while building modern software tools for everyone.';
        const arabic =
            'تعمل المنصة المحلية على معالجة النصوص والملفات داخل المتصفح بسرعة عالية وخصوصية تامة للجميع.';

        const enEst = estimateTokens(english);
        const arEst = estimateTokens(arabic);

        const enTokensPerChar = enEst.primaryTokens / english.length;
        const arTokensPerChar = arEst.primaryTokens / arabic.length;
        expect(arTokensPerChar).toBeGreaterThan(enTokensPerChar);
    });

    it('handles surrogate-pair and ZWJ emojis safely without splitting code units', () => {
        const emojiText = '🚀 🇸🇦 👨‍👩‍👧‍👦';
        const stats = analyzeTextScripts(emojiText);
        expect(stats.emojiCount).toBe(3);

        const est = estimateTokens(emojiText);
        expect(est.primaryTokens).toBeGreaterThanOrEqual(6);
    });

    it('detects code density and preserves strict monotonicity on repeated prompts', () => {
        const snippet = `const cfg = { id: 1, items: [1, 2, 3], active: true };\nfunction run(x: number) { return x * 2; }`;
        const one = estimateTokens(snippet);
        const two = estimateTokens(`${snippet}\n${snippet}`);
        const three = estimateTokens(`${snippet}\n${snippet}\n${snippet}`);

        expect(one.stats.codeLikelihood).toBeGreaterThan(0.35);
        expect(two.primaryTokens).toBeGreaterThan(one.primaryTokens);
        expect(three.primaryTokens).toBeGreaterThan(two.primaryTokens);
    });

    it('includes Gemini, OpenAI GPT, and Anthropic Claude models with accurate USD and SAR (x3.75) math', () => {
        const providers = new Set(DEFAULT_AI_MODELS.map((m) => m.provider));
        expect(providers.has('google')).toBe(true);
        expect(providers.has('openai')).toBe(true);
        expect(providers.has('anthropic')).toBe(true);
        expect(DEFAULT_AI_MODELS.length).toBeGreaterThanOrEqual(9);

        const rows = computeModelCosts(DEFAULT_AI_MODELS, {
            inputTokensByFamily: { openai_o200k: 1000, claude: 1000, gemini: 1000 },
            outputTokensPerRequest: 1000,
            requestsPerDay: 100,
            daysPerMonth: 30,
            cacheHitRatio: 0,
        });

        for (const row of rows) {
            expect(row.monthlySar).toBeCloseTo(row.monthlyUsd * DEFAULT_SAR_PER_USD, 8);
            expect(row.dailyUsd).toBeCloseTo(row.singleRequestTotalUsd * 100, 10);
            expect(row.monthlyUsd).toBeCloseTo(row.dailyUsd * 30, 10);
        }
    });

    it('clamps NaN, Infinity, negative numbers, and cacheHitRatio outside [0, 1] safely', () => {
        const rowsNoCache = computeModelCosts(DEFAULT_AI_MODELS, {
            inputTokensByFamily: { openai_o200k: 10_000, claude: 10_000, gemini: 10_000 },
            outputTokensPerRequest: 0,
            requestsPerDay: 10,
            cacheHitRatio: -5,
        });
        const rowsFullCache = computeModelCosts(DEFAULT_AI_MODELS, {
            inputTokensByFamily: { openai_o200k: 10_000, claude: 10_000, gemini: 10_000 },
            outputTokensPerRequest: 0,
            requestsPerDay: 10,
            cacheHitRatio: 2.5,
        });

        expect(rowsFullCache[0].monthlyUsd).toBeLessThan(rowsNoCache[0].monthlyUsd);

        const weirdRows = computeModelCosts(
            [
                {
                    ...DEFAULT_AI_MODELS[0],
                    inputPer1M: Number.NaN,
                    outputPer1M: -50,
                },
            ],
            {
                inputTokensByFamily: {
                    openai_o200k: Number.POSITIVE_INFINITY,
                    claude: -10,
                    gemini: Number.NaN,
                },
                outputTokensPerRequest: Number.NaN,
                requestsPerDay: -100,
                cacheHitRatio: Number.NaN,
            }
        );

        expect(weirdRows[0].singleRequestTotalUsd).toBe(0);
        expect(weirdRows[0].monthlyUsd).toBe(0);
        expect(weirdRows[0].monthlySar).toBe(0);
        expect(formatUsdSmart(Number.NaN)).toBe('$0.00');
        expect(formatSarSmart(-10)).toBe('0.00 ر.س');
    });

    it('classifies Arabic+ZWJ typography as Arabic (not emoji) while accurately counting real emojis including keycaps', () => {
        const arabicZwj = analyzeTextScripts('ب\u200dم\u200d');
        expect(arabicZwj.arabicChars).toBe(2);
        expect(arabicZwj.emojiCount).toBe(0);
        expect(arabicZwj.arabicRatio).toBeGreaterThan(0);

        const formatCharsOnly = analyzeTextScripts('\u200d\ufe0f');
        expect(formatCharsOnly.emojiCount).toBe(0);

        const realEmojis = analyzeTextScripts('🚀 🇸🇦 👨‍👩‍👧‍👦 ❤️ 1️⃣');
        expect(realEmojis.emojiCount).toBe(5);
    });

    it('never emits Infinity or NaN when extreme finite values overflow IEEE-754 multiplication in computeModelCosts', () => {
        const rows = computeModelCosts(
            [
                {
                    ...DEFAULT_AI_MODELS[0],
                    inputPer1M: 1e308,
                    outputPer1M: 1e308,
                    contextWindow: Number.POSITIVE_INFINITY,
                },
            ],
            {
                inputTokensByFamily: {
                    openai_o200k: 1e308,
                    claude: 1e308,
                    gemini: 1e308,
                },
                outputTokensPerRequest: 1e308,
                requestsPerDay: 1e308,
                daysPerMonth: 30,
                sarPerUsd: 3.75,
            }
        );

        const row = rows[0];
        const numericFields = [
            row.singleRequestInputUsd,
            row.singleRequestOutputUsd,
            row.singleRequestTotalUsd,
            row.dailyUsd,
            row.monthlyUsd,
            row.monthlySar,
            row.contextUsagePct,
        ];
        for (const value of numericFields) {
            expect(Number.isFinite(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(0);
        }
    });
});
