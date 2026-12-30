// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
    CV_STORAGE_KEY,
    SAMPLE_CV_AR,
    SAMPLE_CV_EN,
    computeAtsCompleteness,
    formatCvPlainText,
    getCvSectionLabels,
    parseCvDraft,
    type CvData,
} from './cvBuilder';

describe('cvBuilder pure engine', () => {
    it('provides complete neutral Arabic and English ATS sample resumes without personal names', () => {
        expect(CV_STORAGE_KEY).toBe('ri88_cv_builder_draft_v1');
        expect(SAMPLE_CV_AR.lang).toBe('ar');
        expect(SAMPLE_CV_EN.lang).toBe('en');
        expect(SAMPLE_CV_AR.certifications.length).toBeGreaterThan(0);
        expect(SAMPLE_CV_EN.certifications.length).toBeGreaterThan(0);

        const arScore = computeAtsCompleteness(SAMPLE_CV_AR);
        const enScore = computeAtsCompleteness(SAMPLE_CV_EN);
        expect(arScore.score).toBe(100);
        expect(arScore.tips).toHaveLength(0);
        expect(enScore.score).toBe(100);
    });

    it('parses valid drafts and safely rejects corrupted/invalid JSON without throwing', () => {
        expect(parseCvDraft(null)).toBeNull();
        expect(parseCvDraft('')).toBeNull();
        expect(parseCvDraft('{invalid json')).toBeNull();
        expect(parseCvDraft('[]')).toBeNull();
        expect(parseCvDraft('"hello"')).toBeNull();

        const roundTripped = parseCvDraft(JSON.stringify(SAMPLE_CV_AR));
        expect(roundTripped).not.toBeNull();
        expect(roundTripped?.fullName).toBe(SAMPLE_CV_AR.fullName);
        expect(roundTripped?.certifications).toHaveLength(SAMPLE_CV_AR.certifications.length);

        // Sanitizes unknown template & lang gracefully and deduplicates trimmed skills & languages
        const sanitized = parseCvDraft(
            JSON.stringify({
                lang: 'fr',
                template: 'invalid',
                fullName: 'خالد',
                skills: ['SQL', ' React ', 'React', 'React ', '', '   ', 42, null],
                languages: ['العربية', ' العربية ', 'English', 'English'],
            })
        );
        expect(sanitized?.lang).toBe('ar');
        expect(sanitized?.template).toBe('modern');
        expect(sanitized?.skills).toEqual(['SQL', 'React']);
        expect(sanitized?.languages).toEqual(['العربية', 'English']);
    });

    it('computes accurate ATS completeness scores and improvement tips for sparse resumes', () => {
        const emptyCv: CvData = {
            lang: 'ar',
            template: 'classic',
            fullName: '',
            jobTitle: '',
            email: '',
            phone: '',
            location: '',
            linkedin: '',
            website: '',
            summary: '',
            experience: [],
            education: [],
            skills: [],
            certifications: [],
            languages: [],
        };
        const report = computeAtsCompleteness(emptyCv);
        expect(report.score).toBe(0);
        expect(report.tips.length).toBeGreaterThanOrEqual(5);
    });

    it('formats clean ATS plain text in both Arabic and English', () => {
        const arText = formatCvPlainText(SAMPLE_CV_AR);
        expect(arText).toContain(SAMPLE_CV_AR.fullName);
        expect(arText).toContain(getCvSectionLabels('ar').experience);
        expect(arText).toContain(getCvSectionLabels('ar').certifications);

        const enText = formatCvPlainText(SAMPLE_CV_EN);
        expect(enText).toContain(SAMPLE_CV_EN.fullName);
        expect(enText).toContain(getCvSectionLabels('en').experience);
        expect(enText).toContain(getCvSectionLabels('en').certifications);
    });
});
