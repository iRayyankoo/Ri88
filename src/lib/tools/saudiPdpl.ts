import type { PdfDocBlock } from './pdfArabicRender';

export type PdplDocMode = 'privacy' | 'terms' | 'both';
export type PdplEntityType = 'company' | 'establishment' | 'store' | 'individual' | 'nonprofit';
export type PdplDataCategory =
    | 'identity'
    | 'contact'
    | 'account'
    | 'payment'
    | 'technical'
    | 'location'
    | 'analytics';

export type PdplLegalBasis =
    | 'consent'
    | 'contract'
    | 'legal_obligation'
    | 'legitimate_interest'
    | 'vital_interest';

export type PdplThirdParty =
    | 'mada_payment'
    | 'moyasar_tap'
    | 'shipping_smsa_aramex'
    | 'cloud_hosting'
    | 'analytics_tools'
    | 'email_sms';

export type PdplRetentionPreset =
    | 'service_duration'
    | '1_year'
    | '3_years'
    | '5_years'
    | 'statutory_10_years';

export interface PdplPolicyInput {
    docMode: PdplDocMode;
    platformName: string;
    websiteUrl: string;
    entityType: PdplEntityType;
    entityName?: string;
    crOrFreelanceNumber?: string;
    contactEmail: string;
    dpoName?: string;
    city: string;
    effectiveDateIso: string;
    collectedData: PdplDataCategory[];
    legalBases: PdplLegalBasis[];
    thirdParties: PdplThirdParty[];
    crossBorderTransfer: boolean;
    retentionPeriod: PdplRetentionPreset;
    usesCookies: boolean;
    minAge: number;
    governingJurisdiction: 'saudi';
}

export const PDPL_ENTITY_LABELS: Record<PdplEntityType, string> = {
    company: 'شركة تجارية',
    establishment: 'مؤسسة فردية',
    store: 'متجر إلكتروني',
    individual: 'ممارس حر / فرد',
    nonprofit: 'جهة غير ربحية',
};

export const PDPL_DATA_CATEGORY_LABELS: Record<PdplDataCategory, string> = {
    identity: 'بيانات الهوية والتحقق (الاسم الكامل، السجل التجاري أو رقم الهوية عند اللزوم النظامي)',
    contact: 'بيانات التواصل (البريد الإلكتروني، رقم الجوال، العنوان الوطني)',
    account: 'بيانات الحساب وتسجيل الدخول وسجل التفاعل داخل المنصة',
    payment: 'بيانات الفوترة والدفع الإلكتروني (تُعالج عبر مزودي دفع مرخصين دون تخزين أرقام البطاقات كاملة)',
    technical: 'البيانات التقنية (عنوان IP، نوع المتصفح، نظام التشغيل، وملفات الارتباط)',
    location: 'بيانات الموقع الجغرافي اللازمة لتقديم الخدمة أو التوصيل',
    analytics: 'بيانات التحليلات وقياس الأداء لتحسين تجربة المستخدم وجودة الخدمات',
};

export const PDPL_LEGAL_BASIS_LABELS: Record<PdplLegalBasis, string> = {
    consent: 'الموافقة الصريحة لصاحب البيانات الشخصية (المادة 5 من النظام)، مع إمكانية سحبها في أي وقت',
    contract: 'تنفيذ التزام تعاقدي يكون صاحب البيانات طرفاً فيه أو اتخاذ خطوات بناءً على طلبه (المادة 6)',
    legal_obligation: 'الامتثال لالتزام نظامي أو متطلب قضائي أو تنظيمي ساري المفعول في المملكة العربية السعودية',
    legitimate_interest: 'تحقيق مصلحة مشروعة لجهة التحكم بما لا يخل بحقوق صاحب البيانات ولا يشمل البيانات الحساسة (المادة 6)',
    vital_interest: 'حماية المصالح الحيوية أو الفعلية لصاحب البيانات الشخصية عند تعذر التواصل معه',
};

export const PDPL_THIRD_PARTY_LABELS: Record<PdplThirdParty, string> = {
    mada_payment: 'بوابات الدفع المحلية والبطاقات البنكية (مدى / Apple Pay / Visa / Mastercard) المرخصة من البنك المركزي السعودي',
    moyasar_tap: 'مزودو بوابات الدفع الإلكتروني (مثل ميسر / تاب / هايبر باي / STC Pay)',
    shipping_smsa_aramex: 'شركات الشحن والخدمات اللوجستية (مثل سمسا / أرامكس / سبل) لتسليم الطلبات',
    cloud_hosting: 'مزودو الاستضافة السحابية والبنية التحتية التقنية وأمن المعلومات',
    analytics_tools: 'أدوات قياس الأداء والتحليلات الإحصائية لتحسين جودة المنصة',
    email_sms: 'مزودو خدمات البريد الإلكتروني والرسائل النصية (SMS / OTP) لإرسال الإشعارات ورموز التحقق',
};

export const PDPL_RETENTION_LABELS: Record<PdplRetentionPreset, string> = {
    service_duration: 'طوال مدة تفعيل الحساب وتقديم الخدمة، ثم تُتلف البيانات فور انتهاء الغرض ما لم يوجد مسوغ نظامي للاحتفاظ بها',
    '1_year': 'لمدة سنة واحدة (12 شهراً) من تاريخ آخر نشاط أو انتهاء العلاقة التعاقدية',
    '3_years': 'لمدة ثلاث (3) سنوات من تاريخ انتهاء الخدمة أو إغلاق الحساب',
    '5_years': 'لمدة خمس (5) سنوات للامتثال للمتطلبات المحاسبية والتنظيمية المعمول بها في المملكة',
    statutory_10_years: 'لمدة عشر (10) سنوات للسجلات التجارية والمالية والفواتير وفق المتطلبات النظامية السارية في المملكة العربية السعودية',
};

/**
 * Escapes all HTML-significant characters to prevent XSS in generated standalone HTML documents.
 */
export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function stripAsciiControlChars(value: string): string {
    let out = '';
    for (let i = 0; i < value.length; i++) {
        const code = value.charCodeAt(i);
        if (code > 0x1f && code !== 0x7f) {
            out += value[i];
        }
    }
    return out;
}

/**
 * Sanitizes URLs for href attributes, strictly blocking javascript:, data:, vbscript:, file:,
 * control-char obfuscated schemes, and protocol-relative // URLs.
 */
export function sanitizeUrlForHtml(raw: string): string {
    const cleaned = stripAsciiControlChars(raw).trim();
    if (!cleaned) return '';
    if (cleaned.startsWith('//')) return '';
    if (/^https?:\/\//i.test(cleaned)) return cleaned;
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) return '';
    return `https://${cleaned}`;
}

interface StructuredSection {
    heading: string;
    paragraphs?: string[];
    bullets?: string[];
    ordered?: boolean;
    callout?: string;
}

interface StructuredPdplDocument {
    title: string;
    subtitle: string;
    metaLine: string;
    sections: StructuredSection[];
    disclaimer: string;
}

function buildPdplDocument(input: PdplPolicyInput): StructuredPdplDocument {
    const platformName = input.platformName.trim() || 'المنصة';
    const entityDisplay = input.entityName?.trim() || platformName;
    const entityKindAr = PDPL_ENTITY_LABELS[input.entityType];
    const city = input.city.trim() || 'الرياض';
    const email = input.contactEmail.trim() || 'privacy@example.com';
    const safeUrl = sanitizeUrlForHtml(input.websiteUrl);
    const effectiveDate = input.effectiveDateIso.trim() || '2027-01-01';
    const minAge = Number.isFinite(input.minAge) && input.minAge >= 13 && input.minAge <= 25 ? Math.round(input.minAge) : 18;
    const crNote = input.crOrFreelanceNumber?.trim()
        ? ` (رقم السجل / التوثيق: ${input.crOrFreelanceNumber.trim()})`
        : '';

    const title =
        input.docMode === 'privacy'
            ? `سياسة الخصوصية وحماية البيانات الشخصية — ${platformName}`
            : input.docMode === 'terms'
              ? `شروط وأحكام الاستخدام — ${platformName}`
              : `سياسة الخصوصية وشروط الاستخدام — ${platformName}`;

    const subtitle =
        input.docMode === 'terms'
            ? `وثيقة شروط استخدام ${platformName} وفق الأنظمة المعمول بها في المملكة العربية السعودية`
            : 'متوافقة مع نظام حماية البيانات الشخصية السعودي (PDPL — المرسوم الملكي م/19 وم/148) ولوائحه التنفيذية الصادرة عن سدايا (SDAIA)';

    const metaLine = `الجهة المشغّلة: ${entityDisplay} (${entityKindAr})${crNote} | المدينة: ${city} | تاريخ السريان: ${effectiveDate}`;

    const sections: StructuredSection[] = [];

    if (input.docMode === 'privacy' || input.docMode === 'both') {
        sections.push({
            heading: '1. التمهيد والإطار النظامي (نظام حماية البيانات الشخصية السعودي PDPL)',
            paragraphs: [
                `تلتزم "${platformName}" (المُشغّلة بواسطة ${entityDisplay} — ${entityKindAr}${crNote}${safeUrl ? ` عبر الموقع الإلكتروني ${safeUrl}` : ''}) بحماية خصوصية المستخدمين وأمن بياناتهم الشخصية وفقاً لأحكام نظام حماية البيانات الشخصية السعودي الصادر بالمرسوم الملكي رقم (م/19) وتاريخ 1443/02/09هـ، والمعدَّل بالمرسوم الملكي رقم (م/148) وتاريخ 1444/09/05هـ، ولائحته التنفيذية ولائحة نقل البيانات الشخصية خارج المملكة الصادرتين عن الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا — SDAIA).`,
                'توضح هذه السياسة أنواع البيانات الشخصية التي نجمعها، والمسوغات النظامية لمعالجتها، وكيفية حفظها وحمايتها، وحقوقكم النظامية بصفتكم أصحاب البيانات وآلية ممارستها.',
            ],
        });

        const dataBullets =
            input.collectedData.length > 0
                ? input.collectedData.map((c) => PDPL_DATA_CATEGORY_LABELS[c])
                : ['البيانات الأساسية اللازمة لتشغيل الخدمة والتواصل مع المستخدم عند الطلب فقط.'];

        sections.push({
            heading: '2. البيانات الشخصية التي يتم جمعها وطرق الجمع',
            paragraphs: [
                'نجمع الحد الأدنى فقط من البيانات الشخصية اللازمة لتحقيق الأغراض المشروعة والمحددة في هذه السياسة، وتشمل الفئات التالية:',
            ],
            bullets: dataBullets,
        });

        const basisBullets =
            input.legalBases.length > 0
                ? input.legalBases.map((b) => PDPL_LEGAL_BASIS_LABELS[b])
                : [PDPL_LEGAL_BASIS_LABELS.consent, PDPL_LEGAL_BASIS_LABELS.contract];

        sections.push({
            heading: '3. المسوغات النظامية وأغراض معالجة البيانات (المادتان 5 و6)',
            paragraphs: [
                'تستند معالجة البيانات الشخصية في المنصة إلى المسوغات النظامية المقررة في المادتين الخامسة والسادسة من نظام حماية البيانات الشخصية:',
            ],
            bullets: basisBullets,
        });

        sections.push({
            heading: '4. حقوق صاحب البيانات الشخصية (المادة 4 من نظام حماية البيانات الشخصية)',
            paragraphs: [
                'يتمتع صاحب البيانات الشخصية بجميع الحقوق المكفولة بموجب المادة الرابعة من نظام حماية البيانات الشخصية، وهي:',
            ],
            ordered: true,
            bullets: [
                'الحق في العلم: معرفة المسوغ النظامي والغرض الفعلي من جمع البيانات الشخصية وهوية جهة التحكم وسبل التواصل معها.',
                'الحق في الوصول إلى البيانات الشخصية: الاطلاع على بياناتكم الشخصية المتوفرة لدى جهة التحكم وفق الضوابط النظامية.',
                'الحق في طلب الحصول على البيانات الشخصية: طلب نسخة من بياناتكم الشخصية بصيغة مقروءة وواضحة ومطابقة لمضمون السجلات.',
                'الحق في طلب التصحيح أو الإتمام أو التحديث: طلب تصحيح أي بيانات شخصية غير دقيقة أو إتمامها أو تحديثها دون تأخير غير مبرر.',
                'الحق في طلب إتلاف البيانات الشخصية: طلب إتلاف البيانات الشخصية عند انتهاء الغرض من جمعها أو سحب الموافقة مع عدم وجود مسوغ نظامي آخر للاحتفاظ بها.',
                'الحق في سحب الموافقة: سحب موافقتكم على معالجة البيانات الشخصية في أي وقت، دون أن يؤثر ذلك على مشروعية المعالجة التي تمت قبل السحب.',
                'الحق في التقدم بشكوى إلى الجهة المختصة (سدايا — SDAIA): التقدم بشكوى إلى الهيئة السعودية للبيانات والذكاء الاصطناعي في حال عدم الرد على طلبكم أو عدم الرضا عن المعالجة خلال المدة النظامية (90 يوماً من تاريخ الواقعة أو العلم بها).',
            ],
        });

        const thirdPartyBullets =
            input.thirdParties.length > 0
                ? input.thirdParties.map((tp) => PDPL_THIRD_PARTY_LABELS[tp])
                : ['لا تتم مشاركة البيانات الشخصية مع أي أطراف خارجية إلا بموافقة صاحب البيانات أو تنفيذاً لمتطلب نظامي ملزم.'];

        sections.push({
            heading: '5. مشاركة البيانات والإفصاح لأطراف ثالثة',
            paragraphs: [
                'لا نقوم ببيع البيانات الشخصية أو المتاجرة بها مطلقاً. وقد نفصح عن الحد الأدنى اللازم من البيانات للجهات الموثوقة التالية لتشغيل الخدمة ضمن اتفاقيات سرية وحماية بيانات ملزمة:',
            ],
            bullets: thirdPartyBullets,
        });

        sections.push({
            heading: '6. نقل البيانات الشخصية خارج المملكة (المادة 29)',
            paragraphs: input.crossBorderTransfer
                ? [
                      'قد تتطلب بعض الخدمات التقنية أو السحابية نقل أو معالجة قدر محدود من البيانات الشخصية خارج حدود المملكة العربية السعودية. وتلتزم جهة التحكم بأحكام المادة (29) من نظام حماية البيانات الشخصية ولائحة نقل البيانات الشخصية خارج المملكة الصادرة عن سدايا، بحيث لا يتم النقل إلا إلى دول ذات مستوى حماية مناسب معتمد، أو بموجب البنود التعاقدية القياسية (SCCs) والضمانات الملزمة المعتمدة مع الاقتصار على الحد الأدنى اللازم من البيانات.',
                  ]
                : [
                      'تُخزَّن وتُعالَج جميع البيانات الشخصية داخل حدود المملكة العربية السعودية، ولا يتم نقل أي بيانات شخصية أو الإفصاح عنها لجهات خارج المملكة إلا في الحالات التي يجيزها نظام حماية البيانات الشخصية (المادة 29) ولوائحه التنفيذية وبضمانات الحماية المعتمدة من سدايا.',
                  ],
        });

        sections.push({
            heading: '7. مدة حفظ البيانات وإتلافها وأمن المعلومات',
            paragraphs: [
                `مدة الاحتفاظ بالبيانات: ${PDPL_RETENTION_LABELS[input.retentionPeriod]}.`,
                'نطبق ضوابط تقنية وتنظيمية وإدارية مناسبة لحماية البيانات الشخصية من الوصول غير المصرح به أو التعديل أو الإفصاح أو الإتلاف، وعند انتهاء الغرض النظامي من الاحتفاظ بالبيانات يتم إتلافها بطريقة آمنة لا يمكن معها استعادتها أو التعرف على صاحبها.',
            ],
        });

        if (input.usesCookies) {
            sections.push({
                heading: '8. ملفات الارتباط (Cookies) وتقنيات التتبع',
                paragraphs: [
                    'تستخدم المنصة ملفات ارتباط ضرورية لتشغيل الجلسة وتفضيلات الواجهة، وقد تستخدم ملفات تحليلية بعد أخذ موافقتكم. يمكنكم إدارة أو تعطيل ملفات الارتباط في أي وقت من خلال إعدادات المتصفح.',
                ],
            });
        }

        const dpoLine = input.dpoName?.trim()
            ? `مسؤول حماية البيانات الشخصية (DPO): ${input.dpoName.trim()} — البريد الإلكتروني: ${email}`
            : `البريد الإلكتروني المخصص لطلبات الخصوصية وحماية البيانات: ${email}`;

        sections.push({
            heading: input.usesCookies
                ? '9. التواصل وتقديم الشكاوى لدى سدايا (SDAIA)'
                : '8. التواصل وتقديم الشكاوى لدى سدايا (SDAIA)',
            paragraphs: [
                `لممارسة أي من حقوقكم المذكورة أعلاه أو الاستفسار عن هذه السياسة، يرجى التواصل معنا عبر: ${dpoLine}. نلتزم بالرد على طلبات أصحاب البيانات خلال مدة لا تتجاوز 30 يوماً وفق اللائحة التنفيذية.`,
                'في حال عدم استلام رد خلال المدة النظامية أو عدم رضاكم عن معالجة طلبكم، يحق لكم تصعيد الشكوى إلى الجهة المختصة: الهيئة السعودية للبيانات والذكاء الاصطناعي (سدايا — SDAIA) عبر المنصة الوطنية لحوكمة البيانات (sdaia.gov.sa).',
            ],
        });
    }

    if (input.docMode === 'terms' || input.docMode === 'both') {
        const prefix = input.docMode === 'both' ? 'القسم الثاني — شروط وأحكام الاستخدام: ' : '';

        sections.push({
            heading: `${prefix}1. قبول الشروط والأهلية النظامية`,
            paragraphs: [
                `باستخدامك لمنصة "${platformName}"${safeUrl ? ` (${safeUrl})` : ''}، فإنك تقر بموافقتك الكاملة على هذه الشروط والأحكام وبأن عمرك لا يقل عن ${minAge} عاماً وتتمتع بالأهلية النظامية لإبرام العقود وفق أنظمة المملكة العربية السعودية.`,
            ],
        });

        sections.push({
            heading: `${prefix}2. الاستخدام المقبول وحقوق الملكية الفكرية`,
            bullets: [
                `جميع العلامات التجارية والمحتوى والبرمجيات والتصاميم الخاصة بـ "${platformName}" مملوكة لـ ${entityDisplay} ومحمية بموجب أنظمة الملكية الفكرية في المملكة.`,
                'يلتزم المستخدم بعدم إساءة استخدام المنصة أو محاولة اختراقها أو تعطيل خدماتها أو استخدامها في أي نشاط مخالف للأنظمة السارية في المملكة العربية السعودية.',
                'يحق لإدارة المنصة تحديث الخدمات أو تعليق الحسابات المخالفة لهذه الشروط مع إشعار المستخدم وفق الإجراءات المعتمدة.',
            ],
        });

        sections.push({
            heading: `${prefix}3. حدود المسؤولية والقانون الواجب التطبيق والاختصاص القضائي`,
            paragraphs: [
                `تُقدَّم الخدمات في "${platformName}" وفق أعلى معايير الجودة المتاحة دون أي ضمانات ضمنية غير منصوص عليها صراحةً، ولا تتحمل الجهة المشغّلة المسؤولية عن الأضرار غير المباشرة الناتجة عن ظروف قاهرة أو سوء استخدام خارج عن إرادتها.`,
                `تخضع هذه الشروط والأحكام وتُفسَّر وفق أنظمة المملكة العربية السعودية، وتختص المحاكم المختصة في مدينة ${city} بالمملكة العربية السعودية بالنظر في أي نزاع ينشأ عنها.`,
                `للتواصل والاستفسارات النظامية: ${email}.`,
            ],
        });
    }

    const disclaimer =
        'تنويه استرشادي: هذا المستند مولّد آلياً للاستعانة به كنموذج أولي متوافق مع نظام حماية البيانات الشخصية السعودي (PDPL)، ويُنصح بمراجعته من قِبل مستشار قانوني مختص قبل الاعتماد الرسمي وفق طبيعة نشاط منشأتك.';

    return {
        title,
        subtitle,
        metaLine,
        sections,
        disclaimer,
    };
}

/**
 * Generates clean Arabic Markdown for PDPL Privacy Policy and/or Terms of Use.
 */
export function generatePdplPolicyMarkdown(input: PdplPolicyInput): string {
    const doc = buildPdplDocument(input);
    const lines: string[] = [];

    lines.push(`# ${doc.title}`);
    lines.push('');
    lines.push(`> ${doc.subtitle}`);
    lines.push('');
    lines.push(`**${doc.metaLine}**`);
    lines.push('');
    lines.push('---');
    lines.push('');

    for (const sec of doc.sections) {
        lines.push(`## ${sec.heading}`);
        lines.push('');
        if (sec.paragraphs) {
            for (const p of sec.paragraphs) {
                lines.push(p);
                lines.push('');
            }
        }
        if (sec.bullets && sec.bullets.length > 0) {
            sec.bullets.forEach((b, idx) => {
                lines.push(sec.ordered ? `${idx + 1}. ${b}` : `- ${b}`);
            });
            lines.push('');
        }
    }

    lines.push('---');
    lines.push('');
    lines.push(`> ${doc.disclaimer}`);
    return lines.join('\n').trim();
}

/**
 * Generates a standalone, print-ready, XSS-escaped Arabic RTL HTML document (ZERO external CDNs).
 */
export function generatePdplPolicyHtml(input: PdplPolicyInput): string {
    const doc = buildPdplDocument(input);
    const safeUrl = sanitizeUrlForHtml(input.websiteUrl);
    const safeEmail = input.contactEmail.trim() || 'privacy@example.com';

    const sectionsHtml = doc.sections
        .map((sec) => {
            const pHtml = (sec.paragraphs ?? [])
                .map((p) => `        <p>${escapeHtml(p)}</p>`)
                .join('\n');
            const listTag = sec.ordered ? 'ol' : 'ul';
            const bHtml =
                sec.bullets && sec.bullets.length > 0
                    ? `        <${listTag}>\n${sec.bullets.map((b) => `            <li>${escapeHtml(b)}</li>`).join('\n')}\n        </${listTag}>`
                    : '';
            return `    <section>\n        <h2>${escapeHtml(sec.heading)}</h2>\n${pHtml}${pHtml && bHtml ? '\n' : ''}${bHtml}\n    </section>`;
        })
        .join('\n');

    const urlLinkHtml = safeUrl
        ? `<p class="meta-link">الموقع الإلكتروني: <a href="${escapeHtml(safeUrl)}" rel="noopener noreferrer">${escapeHtml(safeUrl)}</a></p>`
        : '';

    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(doc.title)}</title>
    <style>
        body { font-family: "IBM Plex Sans Arabic", "Cairo", "Segoe UI", Tahoma, Arial, sans-serif; line-height: 1.85; color: #0f172a; background: #f8fafc; margin: 0; padding: 24px; }
        main { max-width: 860px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 36px 40px; }
        header { border-bottom: 2px solid #0d9488; padding-bottom: 18px; margin-bottom: 24px; }
        h1 { font-size: 1.75rem; margin: 0 0 8px; color: #0f172a; }
        .subtitle { color: #0f766e; font-weight: 600; margin: 0 0 8px; }
        .meta, .meta-link { color: #475569; font-size: 0.92rem; margin: 4px 0 0; }
        section { margin-bottom: 22px; }
        h2 { font-size: 1.18rem; color: #0f172a; border-right: 4px solid #0d9488; padding-right: 12px; margin: 0 0 10px; }
        p { margin: 0 0 10px; color: #334155; }
        ul, ol { margin: 8px 0 12px; padding-right: 24px; color: #334155; }
        li { margin-bottom: 6px; }
        a { color: #0d9488; }
        footer { margin-top: 28px; padding: 14px 18px; background: #fffbeb; border: 1px solid #fde68a; border-radius: 10px; color: #92400e; font-size: 0.88rem; }
        @media print { body { background: #ffffff; padding: 0; } main { border: none; padding: 0; } }
    </style>
</head>
<body>
<main>
    <header>
        <h1>${escapeHtml(doc.title)}</h1>
        <p class="subtitle">${escapeHtml(doc.subtitle)}</p>
        <p class="meta">${escapeHtml(doc.metaLine)}</p>
        ${urlLinkHtml}
        <p class="meta-link">بريد التواصل: <a href="mailto:${escapeHtml(safeEmail)}">${escapeHtml(safeEmail)}</a></p>
    </header>
${sectionsHtml}
    <footer>${escapeHtml(doc.disclaimer)}</footer>
</main>
</body>
</html>`;
}

/**
 * Generates structured PdfDocBlock[] for both pure JSX preview (zero dangerouslySetInnerHTML)
 * and crisp multi-page A4 Arabic RTL PDF via renderBlocksToA4Pages + embedImagesToPdf.
 */
export function generatePdplDocBlocks(input: PdplPolicyInput): PdfDocBlock[] {
    const doc = buildPdplDocument(input);
    const blocks: PdfDocBlock[] = [
        { type: 'heading', level: 1, text: doc.title },
        { type: 'blockquote', text: doc.subtitle },
        { type: 'paragraph', text: doc.metaLine },
        { type: 'hr' },
    ];

    for (const sec of doc.sections) {
        blocks.push({ type: 'heading', level: 2, text: sec.heading });
        if (sec.paragraphs) {
            for (const p of sec.paragraphs) {
                blocks.push({ type: 'paragraph', text: p });
            }
        }
        if (sec.bullets && sec.bullets.length > 0) {
            blocks.push({
                type: 'list',
                ordered: Boolean(sec.ordered),
                items: sec.bullets,
            });
        }
    }

    blocks.push({ type: 'hr' });
    blocks.push({ type: 'blockquote', text: doc.disclaimer });
    return blocks;
}
