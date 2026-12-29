// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { buildFaqSchemaJsonLd } from './content';

describe('Content & SEO Helpers (src/lib/tools/content.ts)', () => {
    it('Tier 5: escapes all < characters in buildFaqSchemaJsonLd to prevent HTML5 <!-- <script> double-escape hazards', () => {
        const payload = '<!-- <script>alert(1)</script> -->';
        const snippet = buildFaqSchemaJsonLd([{ q: 'سؤال اختبار', a: payload }]);

        expect(snippet.startsWith('<script type="application/ld+json">\n')).toBe(true);
        expect(snippet.endsWith('\n</script>')).toBe(true);

        const jsonBody = snippet
            .replace(/^<script type="application\/ld\+json">\n/, '')
            .replace(/\n<\/script>$/, '');

        expect(jsonBody).not.toContain('<!--');
        expect(jsonBody).not.toContain('<script');
        expect(jsonBody).not.toContain('</script');
        expect(jsonBody).not.toContain('<');
        expect(jsonBody).toContain('\\u003c');

        const parsed = JSON.parse(jsonBody);
        expect(parsed['@type']).toBe('FAQPage');
        expect(parsed.mainEntity[0].acceptedAnswer.text).toBe(payload);
    });
});
