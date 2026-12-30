"use client";

import React, { useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect } from '../ToolUi';
import { useClientTodayIso } from '@/lib/tools/clientDate';
import type { PdfDocBlock } from '@/lib/tools/pdfArabicRender';
import {
    PDPL_DATA_CATEGORY_LABELS,
    PDPL_ENTITY_LABELS,
    PDPL_LEGAL_BASIS_LABELS,
    PDPL_RETENTION_LABELS,
    PDPL_THIRD_PARTY_LABELS,
    generatePdplDocBlocks,
    generatePdplPolicyHtml,
    generatePdplPolicyMarkdown,
    type PdplDataCategory,
    type PdplDocMode,
    type PdplEntityType,
    type PdplLegalBasis,
    type PdplPolicyInput,
    type PdplRetentionPreset,
    type PdplThirdParty,
} from '@/lib/tools/saudiPdpl';
import { sanitizeExportFilename } from '@/lib/tools/calculatorExport';
import { Code2, Copy, Download, FileDown, FileText, Loader2, Shield } from 'lucide-react';
import { toast } from 'sonner';

function triggerBlobDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    try {
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
    } finally {
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
}

function PdplBlockPreview({ blocks }: { blocks: PdfDocBlock[] }) {
    return (
        <div className="space-y-3 text-xs leading-relaxed text-slate-800" dir="rtl">
            {blocks.map((block, idx) => {
                switch (block.type) {
                    case 'heading':
                        return block.level === 1 ? (
                            <h2 key={idx} className="text-lg font-black text-slate-900 border-b-2 border-teal-600 pb-2">
                                {block.text}
                            </h2>
                        ) : (
                            <h3
                                key={idx}
                                className="text-sm font-black text-slate-900 border-r-4 border-teal-600 pr-2.5 pt-2"
                            >
                                {block.text}
                            </h3>
                        );
                    case 'paragraph':
                        return (
                            <p key={idx} className="text-slate-700">
                                {block.text}
                            </p>
                        );
                    case 'blockquote':
                        return (
                            <blockquote
                                key={idx}
                                className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 font-semibold"
                            >
                                {block.text}
                            </blockquote>
                        );
                    case 'list':
                        return block.ordered ? (
                            <ol key={idx} className="list-decimal list-inside space-y-1.5 text-slate-700 pr-1">
                                {block.items.map((item, i) => (
                                    <li key={i}>{item}</li>
                                ))}
                            </ol>
                        ) : (
                            <ul key={idx} className="list-disc list-inside space-y-1.5 text-slate-700 pr-1">
                                {block.items.map((item, i) => (
                                    <li key={i}>{item}</li>
                                ))}
                            </ul>
                        );
                    case 'hr':
                        return <hr key={idx} className="border-slate-200 my-2" />;
                    default:
                        return null;
                }
            })}
        </div>
    );
}

export function SaudiPdplTool() {
    const todayIso = useClientTodayIso();

    const [docMode, setDocMode] = useState<PdplDocMode>('both');
    const [platformName, setPlatformName] = useState('متجر آفاق الرقمي');
    const [websiteUrl, setWebsiteUrl] = useState('https://example.sa');
    const [entityType, setEntityType] = useState<PdplEntityType>('store');
    const [entityName, setEntityName] = useState('شركة آفاق السعودية للتجارة الإلكترونية');
    const [crOrFreelanceNumber, setCrOrFreelanceNumber] = useState('1010554321');
    const [contactEmail, setContactEmail] = useState('privacy@example.sa');
    const [dpoName, setDpoName] = useState('');
    const [city, setCity] = useState('الرياض');
    const [customDate, setCustomDate] = useState<string | null>(null);
    const [collectedData, setCollectedData] = useState<PdplDataCategory[]>([
        'identity',
        'contact',
        'account',
        'payment',
        'technical',
    ]);
    const [legalBases, setLegalBases] = useState<PdplLegalBasis[]>([
        'consent',
        'contract',
        'legal_obligation',
    ]);
    const [thirdParties, setThirdParties] = useState<PdplThirdParty[]>([
        'mada_payment',
        'shipping_smsa_aramex',
        'cloud_hosting',
    ]);
    const [crossBorderTransfer, setCrossBorderTransfer] = useState(false);
    const [retentionPeriod, setRetentionPeriod] = useState<PdplRetentionPreset>('3_years');
    const [usesCookies, setUsesCookies] = useState(true);
    const [minAge, setMinAge] = useState('18');
    const [previewTab, setPreviewTab] = useState<'rendered' | 'markdown' | 'html'>('rendered');
    const [exportingPdf, setExportingPdf] = useState(false);

    const effectiveDateIso = customDate ?? todayIso;

    const policyInput = useMemo<PdplPolicyInput>(
        () => ({
            docMode,
            platformName,
            websiteUrl,
            entityType,
            entityName,
            crOrFreelanceNumber,
            contactEmail,
            dpoName,
            city,
            effectiveDateIso,
            collectedData,
            legalBases,
            thirdParties,
            crossBorderTransfer,
            retentionPeriod,
            usesCookies,
            minAge: parseInt(minAge, 10) || 18,
            governingJurisdiction: 'saudi',
        }),
        [
            docMode,
            platformName,
            websiteUrl,
            entityType,
            entityName,
            crOrFreelanceNumber,
            contactEmail,
            dpoName,
            city,
            effectiveDateIso,
            collectedData,
            legalBases,
            thirdParties,
            crossBorderTransfer,
            retentionPeriod,
            usesCookies,
            minAge,
        ]
    );

    const blocks = useMemo(() => generatePdplDocBlocks(policyInput), [policyInput]);
    const markdown = useMemo(() => generatePdplPolicyMarkdown(policyInput), [policyInput]);
    const htmlCode = useMemo(() => generatePdplPolicyHtml(policyInput), [policyInput]);

    const toggleItem = <T extends string>(list: T[], item: T, setter: React.Dispatch<React.SetStateAction<T[]>>) => {
        setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
    };

    const handleCopy = async (text: string, label: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(`تم نسخ ${label} بنجاح`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const handleDownloadMd = () => {
        const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
        triggerBlobDownload(blob, sanitizeExportFilename(`${platformName}-pdpl-policy`, 'md'));
        toast.success('تم تحميل ملف Markdown بنجاح');
    };

    const handleDownloadHtml = () => {
        const blob = new Blob([htmlCode], { type: 'text/html;charset=utf-8' });
        triggerBlobDownload(blob, sanitizeExportFilename(`${platformName}-pdpl-policy`, 'html'));
        toast.success('تم تحميل صفحة HTML المستقلة بنجاح');
    };

    const handleDownloadPdf = async () => {
        if (exportingPdf) return;
        setExportingPdf(true);
        try {
            const { renderBlocksToA4Pages } = await import('@/lib/tools/pdfArabicRender');
            const { embedImagesToPdf } = await import('@/lib/tools/pdf');
            const pages = await renderBlocksToA4Pages(blocks, {
                dir: 'rtl',
                fontSize: 11.5,
                marginPt: 44,
                showPageNumbers: true,
            });
            const pdfBytes = await embedImagesToPdf(
                pages.map((p) => ({ bytes: p.pngBytes, mime: 'image/png' as const })),
                { pageSize: 'a4', margin: 0, orientation: 'portrait' }
            );
            const safeCopy = new Uint8Array(pdfBytes.byteLength);
            safeCopy.set(pdfBytes);
            triggerBlobDownload(
                new Blob([safeCopy], { type: 'application/pdf' }),
                sanitizeExportFilename(`${platformName}-pdpl-policy`, 'pdf')
            );
            toast.success('تم تصدير الوثيقة بصيغة PDF عربي بنجاح');
        } catch {
            toast.error('تعذر إنشاء ملف PDF للوثيقة');
        } finally {
            setExportingPdf(false);
        }
    };

    const previewPanel = (
        <div className="space-y-4">
            {/* Export Toolbar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <ToolButton
                    type="button"
                    size="sm"
                    data-testid="pdpl-export-pdf"
                    onClick={handleDownloadPdf}
                    disabled={exportingPdf}
                    className="w-full"
                >
                    {exportingPdf ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <FileDown className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>تحميل PDF عربي</span>
                </ToolButton>
                <ToolButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    data-testid="pdpl-export-html"
                    onClick={handleDownloadHtml}
                    className="w-full"
                >
                    <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>تحميل HTML آمن</span>
                </ToolButton>
                <ToolButton
                    type="button"
                    size="sm"
                    variant="secondary"
                    data-testid="pdpl-export-md"
                    onClick={handleDownloadMd}
                    className="w-full"
                >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>تحميل Markdown</span>
                </ToolButton>
            </div>

            {/* Preview Tabs */}
            <div className="flex items-center justify-between gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                <div className="flex gap-1">
                    {(
                        [
                            { id: 'rendered', label: 'معاينة الوثيقة' },
                            { id: 'markdown', label: 'Markdown' },
                            { id: 'html', label: 'HTML' },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setPreviewTab(tab.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                                previewTab === tab.id ? 'bg-brand-primary text-white' : 'text-text-muted'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <button
                    type="button"
                    onClick={() =>
                        handleCopy(
                            previewTab === 'html' ? htmlCode : markdown,
                            previewTab === 'html' ? 'كود HTML' : 'نص Markdown'
                        )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-brand-primary hover:bg-brand-primary/10 cursor-pointer"
                >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>نسخ</span>
                </button>
            </div>

            {previewTab === 'rendered' ? (
                <div className="p-5 rounded-2xl bg-white border border-slate-200 max-h-[680px] overflow-y-auto shadow-sm">
                    <PdplBlockPreview blocks={blocks} />
                </div>
            ) : (
                <pre
                    dir={previewTab === 'html' ? 'ltr' : 'rtl'}
                    className="p-4 rounded-2xl bg-surface-base border border-border-subtle text-xs font-mono text-text-primary max-h-[680px] overflow-auto whitespace-pre-wrap"
                >
                    {previewTab === 'html' ? htmlCode : markdown}
                </pre>
            )}
        </div>
    );

    return (
        <ToolShell results={previewPanel}>
            <div className="space-y-5">
                <div className="p-3 rounded-xl bg-brand-primary/10 border border-brand-primary/25 text-xs flex items-center gap-2 text-brand-primary font-bold">
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>متوافق مع نظام حماية البيانات الشخصية السعودي (PDPL — المرسوم م/19 وم/148 ولوائح سدايا SDAIA)</span>
                </div>

                {/* Document Mode */}
                <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    {(
                        [
                            { id: 'both', label: 'الخصوصية + الشروط' },
                            { id: 'privacy', label: 'سياسة الخصوصية فقط' },
                            { id: 'terms', label: 'شروط الاستخدام فقط' },
                        ] as const
                    ).map((m) => (
                        <button
                            key={m.id}
                            type="button"
                            data-testid={`pdpl-mode-${m.id}`}
                            onClick={() => setDocMode(m.id)}
                            className={`py-2 px-2 rounded-lg text-xs font-bold cursor-pointer ${
                                docMode === m.id ? 'bg-brand-primary text-white' : 'text-text-muted'
                            }`}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>

                {/* Platform & Operator Info */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>1. بيانات المنصة وجهة التحكم</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <ToolInputRow label="اسم المنصة / التطبيق / المتجر">
                            <ToolInput value={platformName} onChange={(e) => setPlatformName(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="رابط الموقع الإلكتروني">
                            <ToolInput dir="ltr" value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="نوع الجهة المشغّلة">
                            <ToolSelect
                                value={entityType}
                                onChange={(e) => setEntityType(e.target.value as PdplEntityType)}
                                title="نوع الجهة"
                            >
                                {(Object.keys(PDPL_ENTITY_LABELS) as PdplEntityType[]).map((k) => (
                                    <option key={k} value={k}>
                                        {PDPL_ENTITY_LABELS[k]}
                                    </option>
                                ))}
                            </ToolSelect>
                        </ToolInputRow>
                        <ToolInputRow label="الاسم الرسمي للجهة المشغّلة">
                            <ToolInput value={entityName} onChange={(e) => setEntityName(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="السجل التجاري / وثيقة العمل الحر (اختياري)">
                            <ToolInput
                                dir="ltr"
                                value={crOrFreelanceNumber}
                                onChange={(e) => setCrOrFreelanceNumber(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="البريد الإلكتروني لطلبات الخصوصية">
                            <ToolInput
                                type="email"
                                dir="ltr"
                                value={contactEmail}
                                onChange={(e) => setContactEmail(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="اسم مسؤول حماية البيانات DPO (اختياري)">
                            <ToolInput value={dpoName} onChange={(e) => setDpoName(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="المدينة (الاختصاص القضائي)">
                            <ToolInput value={city} onChange={(e) => setCity(e.target.value)} />
                        </ToolInputRow>
                        <ToolInputRow label="تاريخ السريان">
                            <ToolInput
                                type="date"
                                value={effectiveDateIso}
                                onChange={(e) => setCustomDate(e.target.value)}
                            />
                        </ToolInputRow>
                        <ToolInputRow label="الحد الأدنى لعمر المستخدم (سنوات)">
                            <ToolInput
                                type="number"
                                min={13}
                                max={25}
                                dir="ltr"
                                value={minAge}
                                onChange={(e) => setMinAge(e.target.value)}
                            />
                        </ToolInputRow>
                    </div>
                </div>

                {/* Collected Data Categories */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-2.5">
                    <h3 className="text-xs font-black text-brand-primary">2. البيانات الشخصية المجمّعة</h3>
                    {(Object.keys(PDPL_DATA_CATEGORY_LABELS) as PdplDataCategory[]).map((cat) => (
                        <ToolCheckbox
                            key={cat}
                            label={PDPL_DATA_CATEGORY_LABELS[cat]}
                            checked={collectedData.includes(cat)}
                            onChange={() => toggleItem(collectedData, cat, setCollectedData)}
                        />
                    ))}
                </div>

                {/* Legal Bases (Arts. 5 & 6) */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-2.5">
                    <h3 className="text-xs font-black text-brand-primary">3. المسوغات النظامية للمعالجة (المادتان 5 و6)</h3>
                    {(Object.keys(PDPL_LEGAL_BASIS_LABELS) as PdplLegalBasis[]).map((basis) => (
                        <ToolCheckbox
                            key={basis}
                            label={PDPL_LEGAL_BASIS_LABELS[basis]}
                            checked={legalBases.includes(basis)}
                            onChange={() => toggleItem(legalBases, basis, setLegalBases)}
                        />
                    ))}
                </div>

                {/* Third Parties & Retention & Art. 29 */}
                <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <h3 className="text-xs font-black text-brand-primary">4. الأطراف الثالثة ومدة الحفظ ونقل البيانات (المادة 29)</h3>
                    <div className="space-y-2">
                        {(Object.keys(PDPL_THIRD_PARTY_LABELS) as PdplThirdParty[]).map((tp) => (
                            <ToolCheckbox
                                key={tp}
                                label={PDPL_THIRD_PARTY_LABELS[tp]}
                                checked={thirdParties.includes(tp)}
                                onChange={() => toggleItem(thirdParties, tp, setThirdParties)}
                            />
                        ))}
                    </div>

                    <ToolInputRow label="مدة الاحتفاظ بالبيانات الشخصية">
                        <ToolSelect
                            value={retentionPeriod}
                            onChange={(e) => setRetentionPeriod(e.target.value as PdplRetentionPreset)}
                            title="مدة الحفظ"
                        >
                            {(Object.keys(PDPL_RETENTION_LABELS) as PdplRetentionPreset[]).map((preset) => (
                                <option key={preset} value={preset}>
                                    {PDPL_RETENTION_LABELS[preset]}
                                </option>
                            ))}
                        </ToolSelect>
                    </ToolInputRow>

                    <ToolCheckbox
                        label="قد يتم نقل أو استضافة بعض البيانات خارج المملكة (تفعيل ضوابط المادة 29 ولائحة سدايا)"
                        checked={crossBorderTransfer}
                        onChange={setCrossBorderTransfer}
                    />
                    <ToolCheckbox
                        label="تستخدم المنصة ملفات الارتباط (Cookies)"
                        checked={usesCookies}
                        onChange={setUsesCookies}
                    />
                </div>
            </div>
        </ToolShell>
    );
}
