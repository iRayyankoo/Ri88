// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
    escapeHtml,
    generatePdplDocBlocks,
    generatePdplPolicyHtml,
    generatePdplPolicyMarkdown,
    sanitizeUrlForHtml,
    type PdplPolicyInput,
} from './saudiPdpl';

function makeInput(overrides: Partial<PdplPolicyInput> = {}): PdplPolicyInput {
    return {
        docMode: 'both',
        platformName: 'متجر آفاق الرقمي',
        websiteUrl: 'https://example.sa',
        entityType: 'store',
        entityName: 'شركة آفاق السعودية للتجارة',
        crOrFreelanceNumber: '1010554321',
        contactEmail: 'privacy@example.sa',
        dpoName: 'إدارة الخصوصية',
        city: 'الرياض',
        effectiveDateIso: '2027-01-15',
        collectedData: ['identity', 'contact', 'payment', 'analytics'],
        legalBases: ['consent', 'contract', 'legal_obligation'],
        thirdParties: ['mada_payment', 'cloud_hosting'],
        crossBorderTransfer: false,
        retentionPeriod: '3_years',
        usesCookies: true,
        minAge: 18,
        governingJurisdiction: 'saudi',
        ...overrides,
    };
}

describe('saudiPdpl pure engine & XSS escaping', () => {
    it('includes mandatory Saudi PDPL Royal Decree M/19 & M/148, SDAIA, all 7 Art. 4 rights, Art. 5-6, and Art. 29', () => {
        const md = generatePdplPolicyMarkdown(makeInput({ crossBorderTransfer: true }));
        expect(md).toContain('م/19');
        expect(md).toContain('م/148');
        expect(md).toContain('سدايا');
        expect(md).toContain('SDAIA');
        expect(md).toContain('الحق في العلم');
        expect(md).toContain('الحق في الوصول');
        expect(md).toContain('الحق في طلب الحصول');
        expect(md).toContain('الحق في طلب التصحيح');
        expect(md).toContain('الحق في طلب إتلاف');
        expect(md).toContain('الحق في سحب الموافقة');
        expect(md).toContain('الحق في التقدم بشكوى');
        expect(md).toContain('المادة (29)');
        expect(md).toContain('البنود التعاقدية القياسية');

        const localOnlyMd = generatePdplPolicyMarkdown(makeInput({ crossBorderTransfer: false }));
        expect(localOnlyMd).toContain('داخل حدود المملكة العربية السعودية');
    });

    it('supports privacy-only, terms-only, and combined modes with synchronized PdfDocBlock[] output', () => {
        const privacyOnly = generatePdplPolicyMarkdown(makeInput({ docMode: 'privacy' }));
        expect(privacyOnly).toContain('سياسة الخصوصية وحماية البيانات الشخصية');
        expect(privacyOnly).not.toContain('القسم الثاني — شروط وأحكام الاستخدام');

        const termsOnly = generatePdplPolicyMarkdown(makeInput({ docMode: 'terms' }));
        expect(termsOnly).toContain('شروط وأحكام الاستخدام');
        expect(termsOnly).not.toContain('الحق في طلب إتلاف');

        const blocks = generatePdplDocBlocks(makeInput({ docMode: 'both' }));
        expect(blocks.length).toBeGreaterThan(10);
        expect(blocks[0]).toEqual(expect.objectContaining({ type: 'heading', level: 1 }));
    });

    it('strictly escapes XSS payloads and blocks javascript:/data: URLs in generated HTML', () => {
        expect(escapeHtml('<script>alert("xss")</script>')).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
        expect(sanitizeUrlForHtml('javascript:alert(1)')).toBe('');
        expect(sanitizeUrlForHtml('JAVASCRIPT:alert(1)')).toBe('');
        expect(sanitizeUrlForHtml('data:text/html,<script>alert(1)</script>')).toBe('');
        expect(sanitizeUrlForHtml('vbscript:msgbox(1)')).toBe('');
        expect(sanitizeUrlForHtml('java\tscript:alert(1)')).toBe('');
        expect(sanitizeUrlForHtml('java\nscript:alert(1)')).toBe('');
        expect(sanitizeUrlForHtml('\u0001javascript:alert(1)')).toBe('');
        expect(sanitizeUrlForHtml('//evil.com/xss')).toBe('');
        expect(sanitizeUrlForHtml('example.sa')).toBe('https://example.sa');
        expect(sanitizeUrlForHtml('https://example.sa/privacy')).toBe('https://example.sa/privacy');

        const xssHtml = generatePdplPolicyHtml(
            makeInput({
                platformName: '<script>alert(1)</script>متجر',
                entityName: '"><img src=x onerror=alert(2)>',
                websiteUrl: 'javascript:alert(3)',
                contactEmail: 'a" onclick="alert(4)@example.sa',
                city: '<svg onload=alert(5)>',
            })
        );

        expect(xssHtml).not.toContain('<script>');
        expect(xssHtml).not.toContain('<img src=x');
        expect(xssHtml).not.toContain('<svg onload=');
        expect(xssHtml).not.toContain('href="javascript:');
        expect(xssHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
        expect(xssHtml).toContain('dir="rtl"');
        expect(xssHtml).not.toContain(['unpkg', 'com'].join('.'));
        expect(xssHtml).not.toContain(['cdn', 'jsdelivr', 'net'].join('.'));
    });
});
