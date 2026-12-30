// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
    formatWhatsAppSummary,
    paginateTableRows,
    sanitizeExportFilename,
    type CalculatorExportPayload,
} from './calculatorExport';

const SAMPLE_PAYLOAD: CalculatorExportPayload = {
    toolSlug: 'saudi-eos',
    titleAr: 'تقرير مكافأة نهاية الخدمة',
    subtitleAr: 'المادة 84 من نظام العمل السعودي',
    heroLabel: 'صافي المكافأة المستحقة',
    heroValue: '25,000.00 ر.س',
    tafqeetAr: 'خمسة وعشرون ألف ريال سعودي فقط لا غير',
    metrics: [
        { label: 'الأجر الشهري', value: '10,000.00 ر.س' },
        { label: 'مدة الخدمة', value: '5 سنوات', accent: true },
    ],
    table: {
        titleAr: 'الجدول السنوي',
        headers: ['السنة', 'المبلغ'],
        rows: [
            ['1', '5,000'],
            ['2', '10,000'],
            ['3', '15,000'],
            ['4', '20,000'],
            ['5', '25,000'],
            ['6', '35,000'],
            ['7', '45,000'],
        ],
    },
    disclaimerAr: 'حساب استرشادي وفق نظام العمل السعودي.',
    filenameBase: 'ri88-saudi-eos',
};

describe('calculatorExport pure helpers', () => {
    it('sanitizes filenames cleanly and guarantees the requested extension', () => {
        expect(sanitizeExportFilename('ri88-saudi-eos', 'pdf')).toBe('ri88-saudi-eos.pdf');
        expect(sanitizeExportFilename('ri88-report.pdf', 'pdf')).toBe('ri88-report.pdf');
        expect(sanitizeExportFilename('  my / illegal : file*?name  ', 'png')).toBe('my-illegal-file-name.png');
        expect(sanitizeExportFilename('   ///   ', 'pdf')).toBe('ri88-report.pdf');
        expect(sanitizeExportFilename('تقرير الزكاة 2027', '.PDF')).toBe('تقرير-الزكاة-2027.pdf');

        // Path-traversal dot-run removal and regex-safe extension sanitization
        expect(sanitizeExportFilename('../../etc/passwd', 'pdf')).toBe('etc-passwd.pdf');
        expect(sanitizeExportFilename('..', 'pdf')).toBe('ri88-report.pdf');
        expect(sanitizeExportFilename('.', 'pdf')).toBe('ri88-report.pdf');
        expect(sanitizeExportFilename('.../..', 'png')).toBe('ri88-report.png');
        expect(() => sanitizeExportFilename('test', '[unclosed')).not.toThrow();
        expect(sanitizeExportFilename('test', '[unclosed')).toBe('test.unclosed');
        expect(sanitizeExportFilename('test', '.*')).toBe('test.pdf');
    });

    it('paginates table rows deterministically across first and continuation pages', () => {
        expect(paginateTableRows([], 5, 10)).toEqual([]);

        const rows = Array.from({ length: 12 }, (_, i) => [String(i + 1)]);
        const p1 = paginateTableRows(rows, 5, 4);
        expect(p1).toHaveLength(3);
        expect(p1[0]).toHaveLength(5);
        expect(p1[1]).toHaveLength(4);
        expect(p1[2]).toHaveLength(3);

        // Zero first-page capacity pushes all rows to continuation pages
        const p2 = paginateTableRows(rows, 0, 5);
        expect(p2).toHaveLength(3);
        expect(p2[0]).toHaveLength(5);
        expect(p2[1]).toHaveLength(5);
        expect(p2[2]).toHaveLength(2);

        // Non-finite capacities (NaN / Infinity) must never silently drop rows
        const rows10 = Array.from({ length: 10 }, (_, i) => [String(i + 1)]);
        const nanPages = paginateTableRows(rows10, Number.NaN, Number.NaN);
        expect(nanPages.flat()).toHaveLength(10);
        const infPages = paginateTableRows(rows10, Number.POSITIVE_INFINITY, Number.NaN);
        expect(infPages.flat()).toHaveLength(10);
    });

    it('formats WhatsApp summary with Arabic RTL layout, neutral www.ri88.org branding, and zero legacy/personal strings', () => {
        const msg = formatWhatsAppSummary(SAMPLE_PAYLOAD);
        expect(msg).toContain('*تقرير مكافأة نهاية الخدمة*');
        expect(msg).toContain('*صافي المكافأة المستحقة:* 25,000.00 ر.س');
        expect(msg).toContain('خمسة وعشرون ألف ريال سعودي فقط لا غير');
        expect(msg).toContain('• الأجر الشهري: 10,000.00 ر.س');
        expect(msg).toContain('+2 صفوف إضافية');
        expect(msg).toContain('https://www.ri88.org');
        expect(msg).not.toContain(['ri88', 'info'].join('.'));
        expect(msg).not.toContain(['الضح', 'يان'].join(''));
        expect(msg).not.toContain(['الدح', 'يان'].join(''));
    });
});
