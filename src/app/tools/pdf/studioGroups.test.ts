import { describe, expect, it } from 'vitest';
import { tools } from '@/data/tools';
import { ALL_PDF_STUDIO_SLUGS, PDF_STUDIO_GROUPS } from './studioGroups';

describe('PDF Studio Hub (/tools/pdf) 5-Group Taxonomy', () => {
    it('defines exactly 5 Arabic groups with the expected sizes (6 + 5 + 4 + 6 + 4 = 25)', () => {
        expect(PDF_STUDIO_GROUPS).toHaveLength(5);
        expect(PDF_STUDIO_GROUPS.map((g) => g.id)).toEqual([
            'organize',
            'sign-edit',
            'security',
            'convert-ocr',
            'advanced',
        ]);
        expect(PDF_STUDIO_GROUPS.map((g) => g.toolIds.length)).toEqual([6, 5, 4, 6, 4]);
        expect(ALL_PDF_STUDIO_SLUGS).toHaveLength(25);
    });

    it('covers all 25 catalog PDF tools with zero duplicates and zero missing slugs', () => {
        const catalogPdfSlugs = tools
            .filter((t) => !t.hidden && t.cat === 'pdf')
            .map((t) => t.id);

        expect(catalogPdfSlugs).toHaveLength(25);

        const groupSlugSet = new Set(ALL_PDF_STUDIO_SLUGS);
        expect(groupSlugSet.size).toBe(25);

        for (const slug of catalogPdfSlugs) {
            expect(groupSlugSet.has(slug), `Missing PDF tool "${slug}" in PDF_STUDIO_GROUPS`).toBe(true);
        }

        const catalogSet = new Set(catalogPdfSlugs);
        for (const slug of ALL_PDF_STUDIO_SLUGS) {
            expect(catalogSet.has(slug), `Unknown or non-PDF tool "${slug}" in PDF_STUDIO_GROUPS`).toBe(true);
        }
    });
});
