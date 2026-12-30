export const CV_STORAGE_KEY = 'ri88_cv_builder_draft_v1';

export type CvLang = 'ar' | 'en';
export type CvTemplateId = 'classic' | 'modern' | 'executive';

export interface CvExperienceItem {
    id: string;
    role: string;
    company: string;
    location: string;
    startDate: string;
    endDate: string;
    highlights: string[];
}

export interface CvEducationItem {
    id: string;
    degree: string;
    institution: string;
    graduationYear: string;
    gpa?: string;
}

export interface CvCertificationItem {
    id: string;
    name: string;
    issuer: string;
    year: string;
}

export interface CvData {
    lang: CvLang;
    template: CvTemplateId;
    fullName: string;
    jobTitle: string;
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    website: string;
    summary: string;
    experience: CvExperienceItem[];
    education: CvEducationItem[];
    skills: string[];
    certifications: CvCertificationItem[];
    languages: string[];
}

export interface CvSectionLabels {
    summary: string;
    experience: string;
    education: string;
    skills: string;
    certifications: string;
    languages: string;
    contact: string;
    gpaPrefix: string;
}

export const SAMPLE_CV_AR: CvData = {
    lang: 'ar',
    template: 'modern',
    fullName: 'أحمد العتيبي',
    jobTitle: 'مهندس برمجيات أول — تطوير تطبيقات الويب',
    email: 'ahmed.otaibi@example.com',
    phone: '+966 55 123 4567',
    location: 'الرياض، المملكة العربية السعودية',
    linkedin: 'linkedin.com/in/ahmed-otaibi',
    website: '',
    summary:
        'مهندس برمجيات بخبرة تتجاوز 6 سنوات في تصميم وتطوير منصات الويب عالية الأداء وواجهات البرمجة السحابية، مع تركيز على جودة الكود، تجربة المستخدم العربية، وتسريع زمن الاستجابة بنسبة تزيد على 40%.',
    experience: [
        {
            id: 'exp-1',
            role: 'مهندس برمجيات أول',
            company: 'شركة آفاق للحلول الرقمية',
            location: 'الرياض',
            startDate: '2023-03',
            endDate: 'الحالي',
            highlights: [
                'قيادة تطوير بوابة خدمات العملاء باستخدام React وTypeScript مما خفّض زمن التحميل بنسبة 45%.',
                'بناء منظومة اختبارات آلية متكاملة رفعت تغطية الاختبارات إلى 92% وقلّصت أعطال الإنتاج.',
                'توجيه فريق مكوّن من 4 مطورين ومراجعة التصميم المعماري للخدمات المصغرة.',
            ],
        },
        {
            id: 'exp-2',
            role: 'مطور واجهات أمامية',
            company: 'منصة نمو للتجارة الإلكترونية',
            location: 'جدة',
            startDate: '2020-06',
            endDate: '2023-02',
            highlights: [
                'تطوير صفحات السلة والدفع المتوافقة مع الجوال مما زاد معدل التحويل بنسبة 18%.',
                'بناء مكتبة مكونات عربية متجاوبة تدعم RTL وإمكانية الوصول.',
            ],
        },
    ],
    education: [
        {
            id: 'edu-1',
            degree: 'بكالوريوس علوم الحاسب',
            institution: 'جامعة الملك سعود',
            graduationYear: '2020',
            gpa: '4.62 / 5.00',
        },
    ],
    skills: [
        'TypeScript',
        'React & Next.js',
        'Node.js',
        'PostgreSQL',
        'تصميم واجهات RTL',
        'الاختبارات الآلية',
        'Git & CI/CD',
        'تحسين الأداء',
    ],
    certifications: [
        {
            id: 'cert-1',
            name: 'AWS Certified Solutions Architect — Associate',
            issuer: 'Amazon Web Services',
            year: '2025',
        },
        {
            id: 'cert-2',
            name: 'شهادة إدارة المشاريع الاحترافية (PMP) — دورة تحضيرية',
            issuer: 'معهد الإدارة العامة',
            year: '2024',
        },
    ],
    languages: ['العربية (اللغة الأم)', 'الإنجليزية (متقدم — عمل احترافي)'],
};

export const SAMPLE_CV_EN: CvData = {
    lang: 'en',
    template: 'modern',
    fullName: 'Ahmed Al-Otaibi',
    jobTitle: 'Senior Software Engineer — Web Applications',
    email: 'ahmed.otaibi@example.com',
    phone: '+966 55 123 4567',
    location: 'Riyadh, Saudi Arabia',
    linkedin: 'linkedin.com/in/ahmed-otaibi',
    website: '',
    summary:
        'Senior Software Engineer with 6+ years of experience building scalable web platforms and cloud APIs, focused on TypeScript architecture, Core Web Vitals optimization, and high-reliability production systems.',
    experience: [
        {
            id: 'exp-1',
            role: 'Senior Software Engineer',
            company: 'Afaq Digital Solutions',
            location: 'Riyadh, KSA',
            startDate: '2023-03',
            endDate: 'Present',
            highlights: [
                'Led frontend architecture for the customer self-service portal in React and TypeScript, reducing LCP by 45%.',
                'Implemented end-to-end automated testing pipelines increasing coverage to 92% and cutting regression defects.',
                'Mentored 4 engineers and conducted architecture reviews for core web services.',
            ],
        },
        {
            id: 'exp-2',
            role: 'Frontend Developer',
            company: 'Numow E-Commerce Platform',
            location: 'Jeddah, KSA',
            startDate: '2020-06',
            endDate: '2023-02',
            highlights: [
                'Built mobile-first checkout flows that improved conversion rate by 18%.',
                'Authored a bilingual RTL/LTR accessible UI component library.',
            ],
        },
    ],
    education: [
        {
            id: 'edu-1',
            degree: 'B.Sc. in Computer Science',
            institution: 'King Saud University',
            graduationYear: '2020',
            gpa: '4.62 / 5.00',
        },
    ],
    skills: [
        'TypeScript',
        'React & Next.js',
        'Node.js',
        'PostgreSQL',
        'System Design',
        'Automated Testing',
        'Git & CI/CD',
        'Web Performance',
    ],
    certifications: [
        {
            id: 'cert-1',
            name: 'AWS Certified Solutions Architect — Associate',
            issuer: 'Amazon Web Services',
            year: '2025',
        },
        {
            id: 'cert-2',
            name: 'Project Management Professional Preparation',
            issuer: 'Institute of Public Administration',
            year: '2024',
        },
    ],
    languages: ['Arabic (Native)', 'English (Professional Working Proficiency)'],
};

export function getCvSectionLabels(lang: CvLang): CvSectionLabels {
    if (lang === 'en') {
        return {
            summary: 'Professional Summary',
            experience: 'Work Experience',
            education: 'Education',
            skills: 'Skills',
            certifications: 'Courses & Certifications',
            languages: 'Languages',
            contact: 'Contact',
            gpaPrefix: 'GPA:',
        };
    }
    return {
        summary: 'الملخص المهني',
        experience: 'الخبرات العملية',
        education: 'التعليم والمؤهلات',
        skills: 'المهارات',
        certifications: 'الدورات والشهادات الاحترافية',
        languages: 'اللغات',
        contact: 'بيانات التواصل',
        gpaPrefix: 'المعدل:',
    };
}

function cleanStr(value: unknown, maxLen: number): string {
    if (typeof value !== 'string') return '';
    return value.slice(0, maxLen);
}

function cleanStrArray(value: unknown, maxItems: number, maxLen: number): string[] {
    if (!Array.isArray(value)) return [];
    const out: string[] = [];
    for (const item of value) {
        if (typeof item === 'string') {
            out.push(item.slice(0, maxLen));
            if (out.length >= maxItems) break;
        }
    }
    return out;
}

function cleanUniqueTrimmedArray(value: unknown, maxItems: number, maxLen: number): string[] {
    if (!Array.isArray(value)) return [];
    const out: string[] = [];
    const seen = new Set<string>();
    for (const item of value) {
        if (typeof item === 'string') {
            const trimmed = item.trim().slice(0, maxLen).trim();
            if (trimmed && !seen.has(trimmed)) {
                seen.add(trimmed);
                out.push(trimmed);
                if (out.length >= maxItems) break;
            }
        }
    }
    return out;
}

/**
 * Safely parses and sanitizes a serialized CV draft from localStorage.
 * Returns null on corrupted JSON or non-object payloads without ever throwing.
 */
export function parseCvDraft(raw: string | null): CvData | null {
    if (!raw || typeof raw !== 'string') return null;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
        const obj = parsed as Record<string, unknown>;

        const lang: CvLang = obj.lang === 'en' ? 'en' : 'ar';
        const template: CvTemplateId =
            obj.template === 'classic' || obj.template === 'modern' || obj.template === 'executive'
                ? obj.template
                : 'modern';

        const experience: CvExperienceItem[] = Array.isArray(obj.experience)
            ? obj.experience
                  .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object' && !Array.isArray(e)))
                  .slice(0, 20)
                  .map((e, idx) => ({
                      id: cleanStr(e.id, 64) || `exp-${idx + 1}`,
                      role: cleanStr(e.role, 160),
                      company: cleanStr(e.company, 160),
                      location: cleanStr(e.location, 120),
                      startDate: cleanStr(e.startDate, 40),
                      endDate: cleanStr(e.endDate, 40),
                      highlights: cleanStrArray(e.highlights, 12, 400),
                  }))
            : [];

        const education: CvEducationItem[] = Array.isArray(obj.education)
            ? obj.education
                  .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object' && !Array.isArray(e)))
                  .slice(0, 12)
                  .map((e, idx) => ({
                      id: cleanStr(e.id, 64) || `edu-${idx + 1}`,
                      degree: cleanStr(e.degree, 180),
                      institution: cleanStr(e.institution, 180),
                      graduationYear: cleanStr(e.graduationYear, 32),
                      gpa: cleanStr(e.gpa, 40) || undefined,
                  }))
            : [];

        const certifications: CvCertificationItem[] = Array.isArray(obj.certifications)
            ? obj.certifications
                  .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object' && !Array.isArray(c)))
                  .slice(0, 20)
                  .map((c, idx) => ({
                      id: cleanStr(c.id, 64) || `cert-${idx + 1}`,
                      name: cleanStr(c.name, 200),
                      issuer: cleanStr(c.issuer, 160),
                      year: cleanStr(c.year, 32),
                  }))
            : [];

        return {
            lang,
            template,
            fullName: cleanStr(obj.fullName, 160),
            jobTitle: cleanStr(obj.jobTitle, 180),
            email: cleanStr(obj.email, 160),
            phone: cleanStr(obj.phone, 60),
            location: cleanStr(obj.location, 160),
            linkedin: cleanStr(obj.linkedin, 200),
            website: cleanStr(obj.website, 200),
            summary: cleanStr(obj.summary, 2000),
            experience,
            education,
            skills: cleanUniqueTrimmedArray(obj.skills, 40, 80),
            certifications,
            languages: cleanUniqueTrimmedArray(obj.languages, 12, 80),
        };
    } catch {
        return null;
    }
}

export interface AtsCompletenessReport {
    score: number;
    tips: string[];
}

/**
 * Deterministic 0..100 ATS completeness score with actionable Arabic tips.
 */
export function computeAtsCompleteness(cv: CvData): AtsCompletenessReport {
    let score = 0;
    const tips: string[] = [];

    const hasName = cv.fullName.trim().length >= 2;
    const hasTitle = cv.jobTitle.trim().length >= 2;
    if (hasName && hasTitle) {
        score += 15;
    } else {
        if (hasName || hasTitle) score += 7;
        tips.push('أكمل الاسم الكامل والمسمى الوظيفي المستهدف بوضوح في أعلى السيرة.');
    }

    const contactParts = [cv.email.trim(), cv.phone.trim(), cv.location.trim()].filter(Boolean).length;
    if (contactParts === 3) {
        score += 15;
    } else {
        score += contactParts * 5;
        tips.push('أضف بيانات التواصل الأساسية (البريد الإلكتروني، الجوال، والمدينة).');
    }

    const summaryLen = cv.summary.trim().length;
    if (summaryLen >= 40) {
        score += 15;
    } else {
        if (summaryLen > 0) score += 7;
        tips.push('اكتب ملخصاً مهنياً مركزاً (40 حرفاً فأكثر) يبرز خبراتك وإنجازاتك.');
    }

    const filledExp = cv.experience.filter(
        (e) => e.role.trim().length > 0 && e.company.trim().length > 0
    );
    const hasHighlights = filledExp.some((e) => e.highlights.some((h) => h.trim().length >= 10));
    const hasQuantified = filledExp.some((e) => e.highlights.some((h) => /\d/.test(h)));
    if (filledExp.length > 0 && hasHighlights && hasQuantified) {
        score += 25;
    } else if (filledExp.length > 0 && hasHighlights) {
        score += 18;
        tips.push('أضف أرقاماً ونسب إنجاز داخل نقاط الخبرة العملية لتعزيز قبول ATS.');
    } else if (filledExp.length > 0) {
        score += 10;
        tips.push('أضف نقاط إنجازات واضحة تحت كل خبرة عملية.');
    } else {
        tips.push('أضف خبرة عملية واحدة على الأقل مع المسمى الوظيفي والجهة.');
    }

    const filledEdu = cv.education.filter(
        (e) => e.degree.trim().length > 0 && e.institution.trim().length > 0
    );
    if (filledEdu.length > 0) {
        score += 10;
    } else {
        tips.push('أضف المؤهل العلمي واسم الجامعة أو الجهة التعليمية.');
    }

    const cleanSkills = cv.skills.map((s) => s.trim()).filter(Boolean);
    if (cleanSkills.length >= 4) {
        score += 10;
    } else {
        score += Math.min(8, cleanSkills.length * 2);
        tips.push('أضف 4 مهارات مهنية وتقنية على الأقل مطابقة للوظيفة المستهدفة.');
    }

    const filledCerts = cv.certifications.filter((c) => c.name.trim().length > 0);
    const cleanLangs = cv.languages.map((l) => l.trim()).filter(Boolean);
    if (filledCerts.length > 0 && cleanLangs.length > 0) {
        score += 10;
    } else if (filledCerts.length > 0 || cleanLangs.length > 0) {
        score += 6;
        tips.push('أكمل قسم الشهادات والدورات واللغات لرفع اكتمال السيرة الذاتية.');
    } else {
        tips.push('أضف شهاداتك أو دوراتك التدريبية واللغات التي تتقنها.');
    }

    return { score: Math.min(100, score), tips };
}

/**
 * Formats the CV into clean, ATS-parsable plain text matching cv.lang.
 */
export function formatCvPlainText(cv: CvData): string {
    const labels = getCvSectionLabels(cv.lang);
    const lines: string[] = [];

    if (cv.fullName.trim()) lines.push(cv.fullName.trim());
    if (cv.jobTitle.trim()) lines.push(cv.jobTitle.trim());

    const contacts = [cv.location, cv.phone, cv.email, cv.linkedin, cv.website]
        .map((c) => c.trim())
        .filter(Boolean);
    if (contacts.length > 0) {
        lines.push(contacts.join(' | '));
    }

    if (cv.summary.trim()) {
        lines.push('');
        lines.push(labels.summary);
        lines.push('---');
        lines.push(cv.summary.trim());
    }

    const validExp = cv.experience.filter((e) => e.role.trim() || e.company.trim());
    if (validExp.length > 0) {
        lines.push('');
        lines.push(labels.experience);
        lines.push('---');
        for (const exp of validExp) {
            const period = [exp.startDate.trim(), exp.endDate.trim()].filter(Boolean).join(' - ');
            const header = [exp.role.trim(), exp.company.trim(), exp.location.trim()].filter(Boolean).join(' | ');
            lines.push(period ? `${header} (${period})` : header);
            for (const h of exp.highlights) {
                if (h.trim()) lines.push(`• ${h.trim()}`);
            }
            lines.push('');
        }
    }

    const validEdu = cv.education.filter((e) => e.degree.trim() || e.institution.trim());
    if (validEdu.length > 0) {
        lines.push(labels.education);
        lines.push('---');
        for (const edu of validEdu) {
            const parts = [edu.degree.trim(), edu.institution.trim(), edu.graduationYear.trim()].filter(Boolean);
            const gpaPart = edu.gpa?.trim() ? ` | ${labels.gpaPrefix} ${edu.gpa.trim()}` : '';
            lines.push(`${parts.join(' — ')}${gpaPart}`);
        }
        lines.push('');
    }

    const validSkills = cv.skills.map((s) => s.trim()).filter(Boolean);
    if (validSkills.length > 0) {
        lines.push(labels.skills);
        lines.push('---');
        lines.push(validSkills.join(' • '));
        lines.push('');
    }

    const validCerts = cv.certifications.filter((c) => c.name.trim());
    if (validCerts.length > 0) {
        lines.push(labels.certifications);
        lines.push('---');
        for (const cert of validCerts) {
            const parts = [cert.name.trim(), cert.issuer.trim(), cert.year.trim()].filter(Boolean);
            lines.push(`• ${parts.join(' — ')}`);
        }
        lines.push('');
    }

    const validLangs = cv.languages.map((l) => l.trim()).filter(Boolean);
    if (validLangs.length > 0) {
        lines.push(labels.languages);
        lines.push('---');
        lines.push(validLangs.join(' • '));
    }

    return lines.join('\n').trim();
}
