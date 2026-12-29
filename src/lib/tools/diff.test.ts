import { describe, it, expect } from 'vitest';
import {
    buildSideBySideRows,
    computeLineDiff,
    computeWordDiff,
    formatUnifiedDiffText,
} from './diff';
import { computeLineDiff as reexportedLineDiff } from './developer';

describe('Text Diff Comparator Engine (LCS Line & Inline Word Diff)', () => {
    it('detects insertions, deletions, and identical texts accurately without cascading false diffs', () => {
        const same = computeLineDiff('سطر 1\nسطر 2', 'سطر 1\nسطر 2');
        expect(same.summary).toEqual({ added: 0, removed: 0, unchanged: 2 });

        const inserted = computeLineDiff('a\nb\nc', 'a\nX\nb\nc');
        expect(inserted.summary).toEqual({ added: 1, removed: 0, unchanged: 3 });

        const emptyToNonEmpty = computeLineDiff('', 'line 1\nline 2');
        expect(emptyToNonEmpty.summary).toEqual({ added: 2, removed: 0, unchanged: 0 });
    });

    it('preserves boolean 3rd-argument compatibility and developer.ts re-export', () => {
        const a = '  مرحبا   بك  ';
        const b = 'مرحبا بك';
        expect(computeLineDiff(a, b, true).summary).toEqual({ added: 0, removed: 0, unchanged: 1 });
        expect(reexportedLineDiff(a, b, true).summary).toEqual({ added: 0, removed: 0, unchanged: 1 });
    });

    it('supports ignoreWhitespace, ignoreCase, and ignoreTashkeel toggles accurately', () => {
        expect(computeLineDiff('Ri88', 'ri88', { ignoreCase: true }).summary.unchanged).toBe(1);
        expect(computeLineDiff('Ri88', 'ri88', { ignoreCase: false }).summary.added).toBe(1);

        expect(
            computeLineDiff('مَرْحَباً بِكُمْ', 'مرحبا بكم', { ignoreTashkeel: true }).summary.unchanged
        ).toBe(1);
    });

    it('computes inline Arabic word diff and pairs removed+added blocks into modified side-by-side rows', () => {
        const wd = computeWordDiff('أداة عربية سريعة ومجانية', 'أداة عربية متطورة ومجانية');
        expect(wd.leftSegments.some((s) => s.type === 'removed' && s.text.includes('سريعة'))).toBe(true);
        expect(wd.rightSegments.some((s) => s.type === 'added' && s.text.includes('متطورة'))).toBe(true);
        expect(wd.leftSegments.some((s) => s.type === 'same' && s.text.includes('أداة'))).toBe(true);

        const lineRes = computeLineDiff('السطر الأول\nنسخة قديمة\nنهاية', 'السطر الأول\nنسخة جديدة\nنهاية');
        const rows = buildSideBySideRows(lineRes.lines);
        expect(rows).toHaveLength(3);
        expect(rows[0].type).toBe('same');
        expect(rows[1].type).toBe('modified');
        expect(rows[1].oldLine).toBe(2);
        expect(rows[1].newLine).toBe(2);
        expect(rows[1].leftSegments).toBeDefined();
        expect(rows[1].rightSegments).toBeDefined();

        const unified = formatUnifiedDiffText(lineRes.lines);
        expect(unified).toContain('- نسخة قديمة');
        expect(unified).toContain('+ نسخة جديدة');
    });

    it('activates safe O(N) fallback without hanging when trimmed DP cells exceed 2.5M', () => {
        const bigA = Array.from({ length: 1700 }, (_, i) => `old_line_${i}`).join('\n');
        const bigB = Array.from({ length: 1700 }, (_, i) => `new_line_${i}`).join('\n');
        const start = performance.now();
        const res = computeLineDiff(bigA, bigB);
        const elapsed = performance.now() - start;

        expect(res.truncatedFallback).toBe(true);
        expect(res.summary.removed).toBe(1700);
        expect(res.summary.added).toBe(1700);
        expect(elapsed).toBeLessThan(200);
    });

    it('Tier 5: bounds cumulative word-diff DP budget in buildSideBySideRows (<400ms on 1,700 x 200-word lines)', () => {
        const lineWordsA = Array.from({ length: 200 }, (_, w) => `wordA${w}`).join(' ');
        const lineWordsB = Array.from({ length: 200 }, (_, w) => `wordB${w}`).join(' ');
        const bigA = Array.from({ length: 1700 }, (_, i) => `L${i} ${lineWordsA}`).join('\n');
        const bigB = Array.from({ length: 1700 }, (_, i) => `L${i} ${lineWordsB}`).join('\n');

        const lineDiff = computeLineDiff(bigA, bigB);
        expect(lineDiff.truncatedFallback).toBe(true);

        const t0 = performance.now();
        const rows = buildSideBySideRows(lineDiff.lines);
        const elapsed = performance.now() - t0;

        expect(rows).toHaveLength(1700);
        expect(elapsed).toBeLessThan(400);
    });
});
