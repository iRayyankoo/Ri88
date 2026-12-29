import { describe, it, expect } from 'vitest';
import {
    analyzeArabicTextStats,
    ARABIC_CLEAN_PRESETS,
    buildUtmUrl,
    buildWhatsAppLink,
    cleanArabicText,
    convertArabicNumerals,
    fixArabicForAdobe,
    fixArabicPunctuationSafe,
    normalizeWhatsAppPhone,
    reshapeArabicPresentationForms,
    stripArabicDiacritics,
} from './arabic-text';
import {
    analyzeHeadline,
    analyzeSeoKeywords,
    buildFaqSchemaJsonLd,
} from './content';
import { escapeHtmlAttribute, generateMetaTagsHtml } from './developer';

describe('Suite 4 — Arabic Text, Presentation Forms-B, Analytics, UTM, WhatsApp & SEO Content', () => {
    describe('Extended Diacritics, Tatweel & Arabic Cleaner', () => {
        it('strips standard Harakat, superscript Alef, extended & Quranic marks and reports exact counts', () => {
            const input = 'بِسْمِ اللَّـهِ الرَّحْمَـٰنِ الرَّحِيمِ ۖ';
            const res = stripArabicDiacritics(input, { removeTatweel: true });
            expect(res.diacriticsRemoved).toBeGreaterThanOrEqual(10);
            expect(res.tatweelRemoved).toBe(2);
            expect(res.output).not.toMatch(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/);
        });

        it('normalizes Alef, Ya, Teh Marbuta, strips zero-width chars, collapses spaces, removes duplicates & converts numerals', () => {
            const raw = '  أحمد\u200B  إبراهيم   على  مدرسة  \n\n  أحمد إبراهيم على مدرسة \n  السعر ١٥٠ و ۲۰\n<p>مرحبا</p>';
            const cleaned = cleanArabicText(raw, {
                normalizeAlef: true,
                normalizeYa: true,
                normalizeTehMarbuta: true,
                removeZeroWidth: true,
                collapseSpaces: true,
                removeBlankLines: true,
                removeDuplicateLines: true,
                stripHtml: true,
                numerals: 'western',
            });

            expect(cleaned.output).toContain('احمد ابراهيم علي مدرسه');
            expect(cleaned.output).toContain('السعر 150 و 20');
            expect(cleaned.output).toContain('مرحبا');
            expect(cleaned.output).not.toContain('<p>');
            expect(cleaned.stats.zeroWidthRemoved).toBe(1);
            expect(cleaned.stats.duplicateLinesRemoved).toBe(1);

            expect(convertArabicNumerals('2026', 'arabic')).toBe('٢٠٢٦');
            expect(convertArabicNumerals('٠١٢٣٤٥٦٧٨٩ و ۰۱۲۳۴۵۶۷۸۹', 'western')).toBe('0123456789 و 0123456789');

            // Presets work deterministically
            const presetRes = cleanArabicText('اَللَّهُمَّ   بَارِكْ', ARABIC_CLEAN_PRESETS.diacritics.options);
            expect(presetRes.output).toBe('اللهم   بارك');
        });

        it('preserves Arabic hamzas in ARABIC_CLEAN_PRESETS.full while normalizing Alef & Ya in ARABIC_CLEAN_PRESETS.normalize', () => {
            const sample = 'أَطْلَقْنَا   اليَوْمَ   بَوَّابَةَ   أَدَوَاتٍ   ـ   Ri88   المَجَّانِيَّةَ   عَلَى   الإنترنت';
            const fullCleaned = cleanArabicText(sample, ARABIC_CLEAN_PRESETS.full.options);
            expect(fullCleaned.output).toContain('أطلقنا اليوم بوابة أدوات');
            expect(fullCleaned.output).toContain('على الإنترنت');
            expect(fullCleaned.output).not.toMatch(/[\u064B-\u065F\u0640]/);

            const normalized = cleanArabicText('أطلقنا   أدوات   على   مستوى   إقليمي', ARABIC_CLEAN_PRESETS.normalize.options);
            expect(normalized.output).toBe('اطلقنا ادوات علي مستوي اقليمي');
        });

        it('fixes Arabic punctuation while preserving URLs and numeric commas/decimals verbatim', () => {
            const input = 'زوروا https://www.ri88.org/tools?q=test&a=1 , السعر 1,500.25 ريال? "ممتاز"!';
            const fixed = fixArabicPunctuationSafe(input);
            expect(fixed).toContain('https://www.ri88.org/tools?q=test&a=1');
            expect(fixed).toContain('1,500.25');
            expect(fixed).toContain('،');
            expect(fixed).toContain('؟');
            expect(fixed).toContain('«ممتاز»');

            // Quoted URL must convert outer quotes to «...» while keeping the URL verbatim
            const quotedUrl = fixArabicPunctuationSafe('الرابط "https://www.ri88.org/tools?x=1,2&y=3" مهم');
            expect(quotedUrl).toBe('الرابط «https://www.ri88.org/tools?x=1,2&y=3» مهم');
        });
    });

    describe('Arabic Presentation Forms-B Reshaper & BiDi Reverser (adobe-fix)', () => {
        it('reshapes connected glyphs and reverses visually for legacy Adobe apps', () => {
            // "مرحبا": م initial (\uFEE3), ر final (\uFEAE), ح initial (\uFEA3), ب medial (\uFE92), ا final (\uFE8E)
            const shaped = reshapeArabicPresentationForms('مرحبا');
            expect(shaped).toBe('\uFEE3\uFEAE\uFEA3\uFE92\uFE8E');

            const adobe = fixArabicForAdobe('مرحبا');
            expect(adobe).toBe('\uFE8E\uFE92\uFEA3\uFEAE\uFEE3');
        });

        it('forms mandatory isolated and final Lam-Alef ligatures', () => {
            expect(reshapeArabicPresentationForms('لا')).toBe('\uFEFB');
            expect(reshapeArabicPresentationForms('لأ')).toBe('\uFEF7');
            expect(reshapeArabicPresentationForms('لإ')).toBe('\uFEF9');
            expect(reshapeArabicPresentationForms('لآ')).toBe('\uFEF5');
            // In "سلام", س is dual-joining so لا uses final ligature \uFEFC
            expect(reshapeArabicPresentationForms('سلام')).toContain('\uFEFC');
        });

        it('keeps English phrases and numbers forward (BiDi-safe) and preserves multi-line order', () => {
            const mixedNum = fixArabicForAdobe('سعر المنتج 150 ريال');
            expect(mixedNum).toContain('150');
            expect(mixedNum).not.toContain('051');

            const mixedEn = fixArabicForAdobe('مرحبا Adobe Photoshop 2026');
            expect(mixedEn).toContain('Adobe Photoshop 2026');
            expect(mixedEn).not.toContain('ebodA');

            const multiLine = fixArabicForAdobe('السطر الأول\nالسطر الثاني');
            const lines = multiLine.split('\n');
            expect(lines).toHaveLength(2);
            expect(lines[0]).toBe(fixArabicForAdobe('السطر الأول'));
            expect(lines[1]).toBe(fixArabicForAdobe('السطر الثاني'));

            // Arabic-Indic & Persian numerals must NOT be reversed in BiDi output
            const arabicIndic = fixArabicForAdobe('سنة ٢٠٢٦');
            expect(arabicIndic).toContain('٢٠٢٦');
            expect(arabicIndic).not.toContain('٦٢٠٢');

            const persianDigits = fixArabicForAdobe('رؤية ۲۰۳۰');
            expect(persianDigits).toContain('۲۰۳۰');
            expect(persianDigits).not.toContain('۰۳۰۲');
        });
    });

    describe('Word / Char / Reading-Time Counter', () => {
        it('counts words, chars, sentences, paragraphs, filters Arabic stopwords, and prevents 0m 60s bug', () => {
            const sample = 'في هذا اليوم، بوابة ريان تقدم أداة عربية مجانية! هل تحب ريان؟\n\nريان سريعة ومجانية...';
            const stats = analyzeArabicTextStats(sample);
            expect(stats.words).toBeGreaterThan(10);
            expect(stats.sentences).toBe(3);
            expect(stats.paragraphs).toBe(2);
            expect(stats.topWords.some((w) => w.word === 'في' || w.word === 'هذا')).toBe(false);
            expect(stats.topWords[0].word).toBe('ريان');

            // 199 words at 200 WPM = 59.7s -> rounds to 60s -> MUST be { minutes: 1, seconds: 0 }, NOT { minutes: 0, seconds: 60 }!
            const words199 = Array.from({ length: 199 }, () => 'كلمة').join(' ');
            const timing = analyzeArabicTextStats(words199, { readingWpm: 200 });
            expect(timing.readingTime.minutes).toBe(1);
            expect(timing.readingTime.seconds).toBe(0);
        });
    });

    describe('UTM & WhatsApp Link Builders', () => {
        it('preserves existing query parameters and #hash in UTM URLs and blocks javascript: URLs', () => {
            const res = buildUtmUrl({
                url: 'ri88.org/tools?ref=home&id=42#section',
                source: 'snapchat',
                medium: 'paid_social',
                campaign: 'launch',
                term: 'ar',
                content: 'card1',
            });
            expect(res.error).toBeNull();
            expect(res.url).toContain('https://ri88.org/tools?');
            expect(res.url).toContain('ref=home');
            expect(res.url).toContain('id=42');
            expect(res.url).toContain('utm_source=snapchat');
            expect(res.url).toContain('utm_term=ar');
            expect(res.url).toContain('utm_content=card1');
            expect(res.url.endsWith('#section')).toBe(true);
            expect((res.url.match(/\?/g) ?? []).length).toBe(1);

            const xss = buildUtmUrl({ url: 'javascript:alert(1)', source: 'x' });
            expect(xss.error).not.toBeNull();
            expect(xss.url).toBe('');

            // Reject ALL explicit non-HTTP(S) schemes (mailto, ftp, file, tel, javascript:123, data, vbscript)
            for (const bad of [
                'mailto:user@example.com',
                'ftp://example.com/file',
                'file:///etc/passwd',
                'tel:+966551234567',
                'javascript:123',
                'data:text/html,<h1>x</h1>',
                'vbscript:msgbox(1)',
            ]) {
                const rejected = buildUtmUrl({ url: bad, source: 'x' });
                expect(rejected.error, `Expected "${bad}" to be rejected`).not.toBeNull();
                expect(rejected.url).toBe('');
            }

            // Still allow bare hosts with numeric ports
            const localPort = buildUtmUrl({ url: 'localhost:3000/tools', source: 'x' });
            expect(localPort.error).toBeNull();
            expect(localPort.url).toBe('https://localhost:3000/tools?utm_source=x');
        });

        it('normalizes Saudi, Arabic-Indic, +966, 00966, accidental 96605, and GCC phone numbers', () => {
            expect(normalizeWhatsAppPhone('0551234567', '966').normalized).toBe('966551234567');
            expect(normalizeWhatsAppPhone('551234567', '966').normalized).toBe('966551234567');
            expect(normalizeWhatsAppPhone('٠٥٥١٢٣٤٥٦٧', '966').normalized).toBe('966551234567');
            expect(normalizeWhatsAppPhone('+٩٦٦ ٥٥ ١٢٣ ٤٥٦٧', '966').normalized).toBe('966551234567');
            expect(normalizeWhatsAppPhone('00966551234567', '966').normalized).toBe('966551234567');
            expect(normalizeWhatsAppPhone('9660551234567', '966').normalized).toBe('966551234567');
            expect(normalizeWhatsAppPhone('0501234567', '971').normalized).toBe('971501234567');

            const wa = buildWhatsAppLink('0551234567', 'مرحباً بكم', '966');
            expect(wa.phone.valid).toBe(true);
            expect(wa.link).toBe(`https://wa.me/966551234567?text=${encodeURIComponent('مرحباً بكم')}`);
        });
    });

    describe('SEO Content, Headline Regression & Meta HTML Escaping', () => {
        it('detects both Western and Arabic-Indic numbers in headlines (regression for /\\\\d+/g bug)', () => {
            const western = analyzeHeadline('5 طرق سحرية لزيادة مبيعاتك في 2026');
            expect(western.hasNumbers).toBe(true);
            expect(western.score).toBeGreaterThanOrEqual(70);

            const arabicDigits = analyzeHeadline('٥ طرق سحرية لزيادة مبيعاتك اليوم');
            expect(arabicDigits.hasNumbers).toBe(true);
        });

        it('extracts SEO 1-grams and 2-grams while excluding Arabic stopwords', () => {
            const text = 'أدوات سيو عربية تساعدك في تحسين محركات البحث. أدوات سيو عربية مجانية وسريعة.';
            const seo = analyzeSeoKeywords(text);
            expect(seo.topKeywords.some((k) => k.phrase === 'في')).toBe(false);
            expect(seo.topBigrams.some((b) => b.phrase === 'أدوات سيو')).toBe(true);
        });

        it('escapes HTML attributes safely and excludes blob:/javascript: images from generated Meta HTML', () => {
            expect(escapeHtmlAttribute(`"عنوان" & <script>'x'</script>`)).toBe(
                '&quot;عنوان&quot; &amp; &lt;script&gt;&#39;x&#39;&lt;/script&gt;'
            );

            const html = generateMetaTagsHtml({
                title: 'اختبار "XSS" <tag>',
                description: 'وصف آمن',
                imageUrl: 'blob:http://localhost:3000/abc-123',
            });
            expect(html).toContain('&quot;XSS&quot; &lt;tag&gt;');
            expect(html).not.toContain('blob:');
            expect(html).not.toContain('og:image');

            const faqHtml = buildFaqSchemaJsonLd([{ q: 'سؤال؟', a: '</script><script>alert(1)</script>' }]);
            expect(faqHtml).not.toContain('</script><script>');
        });
    });
});
