"use client";

import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
    AlertCircle,
    AlertTriangle,
    CheckCircle2,
    Download,
    Eraser,
    Eye,
    EyeOff,
    FileText,
    KeyRound,
    Loader2,
    Lock,
    Paperclip,
    Plus,
    Save,
    ShieldAlert,
    ShieldCheck,
    Tag,
    Trash2,
    Type,
    Unlock,
} from 'lucide-react';
import { toast } from 'sonner';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolInput } from '../ToolUi';
import {
    FileDropzone,
    LocalPrivacyBadge,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
    downloadUint8Array,
    formatBytes,
} from './shared';
import { PdfPagePreview } from './PdfPagePreview';
import { usePipelineIncoming, type PdfPipelineFile } from '@/context/PdfPipelineContext';
import { getPdfInfo } from '@/lib/tools/pdf';
import { loadPdfJsDocument } from '@/lib/tools/pdfClient';
import {
    inspectPdfFontsAndAttachments,
    stripPdfAttachments,
    type PdfAttachmentInfo,
    type PdfFontInfo,
} from '@/lib/tools/pdfCraft';
import {
    hasPdfHeader,
    inspectPdfMetadata,
    protectPdfAes256,
    rasterizeRedactedPage,
    rebuildPdfWithRedactedPages,
    unlockPdf,
    updateOrScrubPdfMetadata,
    type NormalizedRedactionRect,
    type PdfMetadataInfo,
    type RedactedPageRaster,
} from '@/lib/tools/pdfSecurity';

export type PdfSecurityRedactToolId =
    | 'pdf-protect'
    | 'pdf-unlock'
    | 'pdf-redact'
    | 'pdf-metadata';

function getBaseFilename(filename: string): string {
    return filename.replace(/\.pdf$/i, '').trim() || 'document';
}

function toArabicErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof Error && /[\u0600-\u06FF]/.test(err.message)) {
        return err.message;
    }
    return fallback;
}

function formatPdfLoadError(err: unknown): string {
    if (err instanceof Error) {
        if (/encrypted|محمي بكلمة مرور/i.test(err.message)) {
            return 'هذا الملف محمي بكلمة مرور بالفعل — يرجى فك قفله أولاً باستخدام أداة «فك قفل PDF»';
        }
        if (/[\u0600-\u06FF]/.test(err.message)) {
            return err.message;
        }
    }
    return 'تعذّر قراءة ملف PDF — تأكد من أن الملف سليم وغير محمي بكلمة مرور';
}

interface PasswordStrength {
    score: 0 | 1 | 2 | 3 | 4;
    label: string;
    barClass: string;
    textClass: string;
}

function evaluatePasswordStrength(password: string): PasswordStrength {
    if (!password) {
        return { score: 0, label: '', barClass: 'bg-border-subtle', textClass: 'text-text-muted' };
    }
    let points = 0;
    if (password.length >= 6) points += 1;
    if (password.length >= 10) points += 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
    if (/\d/.test(password)) points += 1;
    if (/[^A-Za-z0-9\s]/.test(password) || /[\u0600-\u06FF]/.test(password)) points += 1;

    if (password.length < 6 || points <= 1) {
        return {
            score: 1,
            label: 'ضعيفة',
            barClass: 'bg-red-500',
            textClass: 'text-red-600 dark:text-red-400',
        };
    }
    if (points === 2) {
        return {
            score: 2,
            label: 'متوسطة',
            barClass: 'bg-amber-500',
            textClass: 'text-amber-700 dark:text-amber-300',
        };
    }
    if (points === 3 || points === 4) {
        return {
            score: 3,
            label: 'قوية',
            barClass: 'bg-emerald-500',
            textClass: 'text-emerald-700 dark:text-emerald-300',
        };
    }
    return {
        score: 4,
        label: 'ممتازة',
        barClass: 'bg-brand-primary',
        textClass: 'text-brand-primary',
    };
}

function PasswordToggleInput({
    id,
    value,
    onChange,
    placeholder,
    visible,
    onToggleVisible,
    autoComplete,
    testId,
}: {
    id: string;
    value: string;
    onChange: (next: string) => void;
    placeholder: string;
    visible: boolean;
    onToggleVisible: () => void;
    autoComplete?: string;
    testId?: string;
}) {
    return (
        <div className="relative">
            <ToolInput
                id={id}
                data-testid={testId}
                type={visible ? 'text' : 'password'}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                placeholder={placeholder}
                dir="ltr"
                autoComplete={autoComplete}
                className="pl-11 font-mono"
            />
            <button
                type="button"
                onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onToggleVisible();
                }}
                aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface-raised transition-colors cursor-pointer"
            >
                {visible ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                )}
            </button>
        </div>
    );
}

/* ============================================================================
 * 1. PDF PROTECT (Real ISO 32000-2 AES-256 Revision 6)
 * ============================================================================ */

interface ProtectResultState {
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    permissionsSummary: string[];
}

function PdfProtectTool() {
    const uploadSeqRef = useRef(0);
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [fileName, setFileName] = useState('');
    const [pageCount, setPageCount] = useState(0);
    const [userPassword, setUserPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [ownerPassword, setOwnerPassword] = useState('');
    const [showUserPw, setShowUserPw] = useState(false);
    const [showConfirmPw, setShowConfirmPw] = useState(false);
    const [showOwnerPw, setShowOwnerPw] = useState(false);

    const [allowPrinting, setAllowPrinting] = useState(true);
    const [printQuality, setPrintQuality] = useState<'highResolution' | 'lowResolution'>(
        'highResolution'
    );
    const [allowCopying, setAllowCopying] = useState(false);
    const [allowModifying, setAllowModifying] = useState(false);
    const [allowAnnotating, setAllowAnnotating] = useState(false);

    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<ProtectResultState | null>(null);

    const loadBytes = useCallback(async (bytes: Uint8Array, name: string) => {
        const seq = ++uploadSeqRef.current;
        setProcessing(false);
        setError(null);
        setResult(null);
        try {
            const info = await getPdfInfo(bytes);
            if (seq !== uploadSeqRef.current) return;
            setFileBytes(bytes);
            setFileName(name);
            setPageCount(info.pageCount);
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = formatPdfLoadError(err);
            setFileBytes(null);
            setFileName('');
            setPageCount(0);
            setError(msg);
            toast.error(msg);
        }
    }, []);

    const handlePipelineReceive = useCallback(
        async (file: PdfPipelineFile) => {
            await loadBytes(file.bytes, file.filename);
        },
        [loadBytes]
    );

    const { incomingBanner, dismissBanner } = usePipelineIncoming(
        'pdf-protect',
        handlePipelineReceive
    );

    const handleFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        setProcessing(false);
        setError(null);
        setResult(null);
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (seq !== uploadSeqRef.current) return;
            const info = await getPdfInfo(bytes);
            if (seq !== uploadSeqRef.current) return;
            setFileBytes(bytes);
            setFileName(file.name);
            setPageCount(info.pageCount);
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = formatPdfLoadError(err);
            setFileBytes(null);
            setFileName('');
            setPageCount(0);
            setError(msg);
            toast.error(msg);
        }
    };

    const handleClear = () => {
        uploadSeqRef.current += 1;
        setProcessing(false);
        setFileBytes(null);
        setFileName('');
        setPageCount(0);
        setResult(null);
        setError(null);
    };

    const strength = useMemo(() => evaluatePasswordStrength(userPassword), [userPassword]);

    const handleProtect = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setResult(null);

        if (!fileBytes) {
            const msg = 'يرجى رفع ملف PDF أولاً قبل التشفير';
            setError(msg);
            toast.error(msg);
            return;
        }
        if (userPassword.trim().length === 0) {
            const msg = 'يرجى إدخال كلمة مرور صالحة لحماية الملف';
            setError(msg);
            toast.error(msg);
            return;
        }
        if (userPassword !== confirmPassword) {
            const msg = 'كلمتا المرور غير متطابقتين — يرجى التأكد من تطابقهما';
            setError(msg);
            toast.error(msg);
            return;
        }

        const seq = uploadSeqRef.current;
        setProcessing(true);
        try {
            const protectedBytes = await protectPdfAes256(fileBytes, {
                userPassword,
                ownerPassword: ownerPassword.length > 0 ? ownerPassword : undefined,
                permissions: {
                    printing: allowPrinting ? printQuality : false,
                    copying: allowCopying,
                    modifying: allowModifying,
                    annotating: allowAnnotating,
                },
            });
            if (seq !== uploadSeqRef.current) return;

            const outName = `protected_${getBaseFilename(fileName)}.pdf`;
            const permissionsSummary: string[] = [];
            if (allowPrinting) {
                permissionsSummary.push(
                    printQuality === 'highResolution' ? 'الطباعة (دقة عالية)' : 'الطباعة (دقة منخفضة)'
                );
            }
            if (allowCopying) permissionsSummary.push('النسخ');
            if (allowModifying) permissionsSummary.push('التعديل');
            if (allowAnnotating) permissionsSummary.push('التعليقات');

            setResult({
                bytes: protectedBytes,
                filename: outName,
                pageCount,
                permissionsSummary,
            });
            downloadUint8Array(protectedBytes, outName);
            toast.success('تم تشفير ملف PDF بنجاح باستخدام معيار AES-256');
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = toArabicErrorMessage(err, 'تعذّر تشفير الملف — يرجى المحاولة مجدداً');
            setError(msg);
            toast.error(msg);
        } finally {
            if (seq === uploadSeqRef.current) {
                setProcessing(false);
            }
        }
    };

    const resultsNode = result ? (
        <div className="space-y-4 text-center" data-testid="pdf-protect-result">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-brand-primary/10 border border-brand-primary/25 text-brand-primary text-[11px] font-bold font-mono">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>AES-256 (ISO 32000-2)</span>
                </div>
                <p className="text-sm font-black font-cairo text-text-primary break-words">
                    {result.filename}
                </p>
                <p className="text-xs text-text-muted font-cairo">
                    {result.pageCount} صفحة •{' '}
                    <span className="font-mono" dir="ltr">
                        {formatBytes(result.bytes.byteLength)}
                    </span>
                </p>
            </div>

            <div className="p-3 rounded-xl bg-surface-base border border-border-subtle text-right space-y-1.5">
                <p className="text-[11px] font-bold font-cairo text-text-muted">
                    الصلاحيات المسموحة للمستخدم:
                </p>
                {result.permissionsSummary.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                        {result.permissionsSummary.map((perm) => (
                            <span
                                key={perm}
                                className="px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold font-cairo"
                            >
                                {perm}
                            </span>
                        ))}
                    </div>
                ) : (
                    <p className="text-xs font-bold font-cairo text-amber-700 dark:text-amber-300">
                        وضع القراءة فقط — جميع صلاحيات الطباعة والنسخ والتعديل والتعليق مقيدة
                    </p>
                )}
            </div>

            <ToolButton
                type="button"
                variant="primary"
                className="w-full"
                onClick={() => downloadUint8Array(result.bytes, result.filename)}
            >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>تحميل الملف المحمي مجدداً</span>
            </ToolButton>

            <PdfPipelineActionBar
                bytes={result.bytes}
                filename={result.filename}
                pageCount={result.pageCount}
                currentToolId="pdf-protect"
                suggestedTargets={['pdf-unlock', 'pdf-metadata', 'pdf-compress', 'pdf-sign']}
            />
        </div>
    ) : null;

    return (
        <ToolShell results={resultsNode}>
            <form onSubmit={handleProtect} className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر ملف PDF لحمايته بكلمة مرور"
                    sublabel="تشفير حقيقي AES-256 محلياً داخل المتصفح"
                    onFiles={handleFiles}
                    selectedSummary={
                        fileBytes
                            ? { name: fileName, size: fileBytes.byteLength, pages: pageCount }
                            : null
                    }
                    onClear={handleClear}
                />

                <div className="space-y-4">
                    <div className="space-y-2">
                        <label
                            htmlFor="pdf-protect-user-password"
                            className="block text-xs font-bold font-cairo text-text-primary"
                        >
                            كلمة مرور فتح الملف (مطلوبة)
                        </label>
                        <PasswordToggleInput
                            id="pdf-protect-user-password"
                            testId="pdf-protect-user-password"
                            value={userPassword}
                            onChange={(val) => {
                                setUserPassword(val);
                                if (error) setError(null);
                            }}
                            placeholder="أدخل كلمة مرور قوية لفتح المستند"
                            visible={showUserPw}
                            onToggleVisible={() => setShowUserPw((v) => !v)}
                            autoComplete="new-password"
                        />

                        {userPassword.length > 0 && (
                            <div
                                className="space-y-1.5 pt-1"
                                data-testid="pdf-protect-strength-meter"
                            >
                                <div className="flex items-center justify-between text-[11px] font-bold font-cairo">
                                    <span className="text-text-muted">قوة كلمة المرور</span>
                                    <span className={strength.textClass}>{strength.label}</span>
                                </div>
                                <div className="grid grid-cols-4 gap-1.5 h-1.5">
                                    {[1, 2, 3, 4].map((segment) => (
                                        <div
                                            key={segment}
                                            className={`rounded-full transition-colors ${
                                                segment <= strength.score
                                                    ? strength.barClass
                                                    : 'bg-border-subtle'
                                            }`}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="space-y-2">
                        <label
                            htmlFor="pdf-protect-confirm-password"
                            className="block text-xs font-bold font-cairo text-text-primary"
                        >
                            تأكيد كلمة المرور
                        </label>
                        <PasswordToggleInput
                            id="pdf-protect-confirm-password"
                            testId="pdf-protect-confirm-password"
                            value={confirmPassword}
                            onChange={(val) => {
                                setConfirmPassword(val);
                                if (error) setError(null);
                            }}
                            placeholder="أعد إدخال كلمة المرور للتأكيد"
                            visible={showConfirmPw}
                            onToggleVisible={() => setShowConfirmPw((v) => !v)}
                            autoComplete="new-password"
                        />
                    </div>

                    <div className="space-y-2">
                        <label
                            htmlFor="pdf-protect-owner-password"
                            className="block text-xs font-bold font-cairo text-text-primary"
                        >
                            كلمة مرور المالك (اختياري)
                        </label>
                        <PasswordToggleInput
                            id="pdf-protect-owner-password"
                            testId="pdf-protect-owner-password"
                            value={ownerPassword}
                            onChange={setOwnerPassword}
                            placeholder="تُستخدم للتحكم بصلاحيات المستند بشكل مستقل"
                            visible={showOwnerPw}
                            onToggleVisible={() => setShowOwnerPw((v) => !v)}
                            autoComplete="new-password"
                        />
                        <p className="text-[11px] text-text-muted font-cairo">
                            في حال تركها فارغة ستُعتمد كلمة مرور فتح الملف ككلمة مرور للمالك أيضاً.
                        </p>
                    </div>
                </div>

                <fieldset className="space-y-2.5">
                    <legend className="text-xs font-bold font-cairo text-text-primary mb-1">
                        صلاحيات المستند بعد الفتح
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/40 transition-colors cursor-pointer">
                            <input
                                type="checkbox"
                                checked={allowPrinting}
                                onChange={(e) => setAllowPrinting(e.target.checked)}
                                className="w-4 h-4 rounded accent-brand-primary cursor-pointer"
                            />
                            <span className="text-xs font-bold font-cairo text-text-primary">
                                السماح بالطباعة
                            </span>
                        </label>

                        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/40 transition-colors cursor-pointer">
                            <input
                                type="checkbox"
                                checked={allowCopying}
                                onChange={(e) => setAllowCopying(e.target.checked)}
                                className="w-4 h-4 rounded accent-brand-primary cursor-pointer"
                            />
                            <span className="text-xs font-bold font-cairo text-text-primary">
                                السماح بالنسخ
                            </span>
                        </label>

                        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/40 transition-colors cursor-pointer">
                            <input
                                type="checkbox"
                                checked={allowModifying}
                                onChange={(e) => setAllowModifying(e.target.checked)}
                                className="w-4 h-4 rounded accent-brand-primary cursor-pointer"
                            />
                            <span className="text-xs font-bold font-cairo text-text-primary">
                                السماح بالتعديل
                            </span>
                        </label>

                        <label className="flex items-center gap-2.5 p-3 rounded-xl bg-surface-base border border-border-subtle hover:border-brand-primary/40 transition-colors cursor-pointer">
                            <input
                                type="checkbox"
                                checked={allowAnnotating}
                                onChange={(e) => setAllowAnnotating(e.target.checked)}
                                className="w-4 h-4 rounded accent-brand-primary cursor-pointer"
                            />
                            <span className="text-xs font-bold font-cairo text-text-primary">
                                السماح بالتعليقات
                            </span>
                        </label>
                    </div>

                    {allowPrinting && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-[11px] font-bold font-cairo text-text-muted">
                                جودة الطباعة المسموحة:
                            </span>
                            <button
                                type="button"
                                onClick={() => setPrintQuality('highResolution')}
                                className={`px-3 py-1 rounded-lg text-[11px] font-bold font-cairo border transition-colors cursor-pointer ${
                                    printQuality === 'highResolution'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/40'
                                }`}
                            >
                                دقة عالية
                            </button>
                            <button
                                type="button"
                                onClick={() => setPrintQuality('lowResolution')}
                                className={`px-3 py-1 rounded-lg text-[11px] font-bold font-cairo border transition-colors cursor-pointer ${
                                    printQuality === 'lowResolution'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/40'
                                }`}
                            >
                                دقة منخفضة
                            </button>
                        </div>
                    )}
                </fieldset>

                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold font-cairo flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>
                        تذكير: التشفير محلي 100% — احفظ كلمة المرور في مكان آمن إذ لا يمكن استعادتها عند فقدانها.
                    </span>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-bold font-cairo flex items-start gap-2"
                    >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                <ToolButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={processing || !fileBytes}
                    data-testid="pdf-protect-submit"
                >
                    {processing ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <Lock className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{processing ? 'جاري التشفير بـ AES-256...' : 'حماية وتشفير PDF الآن'}</span>
                </ToolButton>
            </form>
        </ToolShell>
    );
}

/* ============================================================================
 * 2. PDF UNLOCK (Raw Encrypted Bytes Intake — NEVER calls getPdfInfo on upload)
 * ============================================================================ */

interface UnlockResultState {
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    alreadyUnencrypted?: boolean;
}

function PdfUnlockTool() {
    const uploadSeqRef = useRef(0);
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [fileName, setFileName] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [processing, setProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<UnlockResultState | null>(null);

    const acceptRawEncryptedBytes = useCallback((bytes: Uint8Array, name: string) => {
        uploadSeqRef.current += 1;
        setProcessing(false);
        setError(null);
        setResult(null);
        if (!bytes || bytes.byteLength === 0 || !hasPdfHeader(bytes)) {
            const msg = 'الملف المحدد ليس ملف PDF صالحاً — يرجى اختيار ملف PDF صحيح';
            setFileBytes(null);
            setFileName('');
            setError(msg);
            toast.error(msg);
            return;
        }
        setFileBytes(bytes);
        setFileName(name);
    }, []);

    const handlePipelineReceive = useCallback(
        (file: PdfPipelineFile) => {
            acceptRawEncryptedBytes(file.bytes, file.filename);
        },
        [acceptRawEncryptedBytes]
    );

    const { incomingBanner, dismissBanner } = usePipelineIncoming(
        'pdf-unlock',
        handlePipelineReceive
    );

    const handleFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        setProcessing(false);
        setError(null);
        setResult(null);
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (seq !== uploadSeqRef.current) return;
            if (bytes.byteLength === 0 || !hasPdfHeader(bytes)) {
                const msg = 'الملف المحدد ليس ملف PDF صالحاً — يرجى اختيار ملف PDF صحيح';
                setFileBytes(null);
                setFileName('');
                setError(msg);
                toast.error(msg);
                return;
            }
            // Store raw bytes directly WITHOUT calling getPdfInfo() so encrypted files never fail on upload.
            setFileBytes(bytes);
            setFileName(file.name);
        } catch {
            if (seq !== uploadSeqRef.current) return;
            const msg = 'تعذّرت قراءة الملف المختار';
            setError(msg);
            toast.error(msg);
        }
    };

    const handleClear = () => {
        uploadSeqRef.current += 1;
        setProcessing(false);
        setFileBytes(null);
        setFileName('');
        setPassword('');
        setResult(null);
        setError(null);
    };

    const handleUnlock = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setResult(null);

        if (!fileBytes) {
            const msg = 'يرجى رفع ملف PDF المحمي أولاً';
            setError(msg);
            toast.error(msg);
            return;
        }

        const seq = uploadSeqRef.current;
        setProcessing(true);
        try {
            const unlocked = await unlockPdf(fileBytes, password);
            if (seq !== uploadSeqRef.current) return;
            const outName = `unlocked_${getBaseFilename(fileName)}.pdf`;
            setResult({
                bytes: unlocked.bytes,
                filename: outName,
                pageCount: unlocked.pageCount,
                alreadyUnencrypted: unlocked.alreadyUnencrypted,
            });
            downloadUint8Array(unlocked.bytes, outName);
            if (unlocked.alreadyUnencrypted) {
                toast.success('الملف غير مشفّر بالفعل — جاهز للتحميل والمتابعة');
            } else {
                toast.success('تم فك قفل ملف PDF وإزالة التشفير بنجاح');
            }
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = toArabicErrorMessage(
                err,
                'كلمة المرور غير صحيحة — تعذّر فتح الملف المحمي'
            );
            setError(msg);
            toast.error(msg);
        } finally {
            if (seq === uploadSeqRef.current) {
                setProcessing(false);
            }
        }
    };

    const resultsNode = result ? (
        <div className="space-y-4 text-center" data-testid="pdf-unlock-result">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
                <p className="text-sm font-black font-cairo text-text-primary break-words">
                    {result.filename}
                </p>
                <p className="text-xs text-text-muted font-cairo">
                    {result.pageCount} صفحة •{' '}
                    <span className="font-mono" dir="ltr">
                        {formatBytes(result.bytes.byteLength)}
                    </span>
                </p>
                {result.alreadyUnencrypted ? (
                    <p className="inline-block px-2.5 py-1 rounded-lg bg-surface-base border border-border-subtle text-[11px] font-bold font-cairo text-text-muted">
                        هذا الملف لم يكن محمياً بكلمة مرور بالفعل
                    </p>
                ) : (
                    <p className="inline-block px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] font-bold font-cairo text-emerald-700 dark:text-emerald-300">
                        تمت إزالة كلمة المرور وجميع قيود الطباعة والنسخ
                    </p>
                )}
            </div>

            <ToolButton
                type="button"
                variant="primary"
                className="w-full"
                onClick={() => downloadUint8Array(result.bytes, result.filename)}
            >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>تحميل الملف المفتوح مجدداً</span>
            </ToolButton>

            <PdfPipelineActionBar
                bytes={result.bytes}
                filename={result.filename}
                pageCount={result.pageCount}
                currentToolId="pdf-unlock"
                suggestedTargets={['pdf-redact', 'pdf-metadata', 'pdf-sign', 'pdf-compress']}
            />
        </div>
    ) : null;

    return (
        <ToolShell results={resultsNode}>
            <form onSubmit={handleUnlock} className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر ملف PDF المحمي لفك قفله"
                    sublabel="يستقبل الملفات المشفّرة مباشرة دون الحاجة لفتحها مسبقاً"
                    onFiles={handleFiles}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength } : null
                    }
                    onClear={handleClear}
                />

                <div className="space-y-2">
                    <label
                        htmlFor="pdf-unlock-password"
                        className="block text-xs font-bold font-cairo text-text-primary"
                    >
                        كلمة مرور ملف PDF
                    </label>
                    <PasswordToggleInput
                        id="pdf-unlock-password"
                        testId="pdf-unlock-password"
                        value={password}
                        onChange={(val) => {
                            setPassword(val);
                            if (error) setError(null);
                        }}
                        placeholder="أدخل كلمة مرور المستخدم أو المالك"
                        visible={showPassword}
                        onToggleVisible={() => setShowPassword((v) => !v)}
                        autoComplete="current-password"
                    />
                    <p className="text-[11px] text-text-muted font-cairo flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                            تتحقق الأداة من كلمة المرور محلياً وتزيل التشفير والقيود — لا تقوم بكسر كلمات المرور المجهولة.
                        </span>
                    </p>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-bold font-cairo flex items-start gap-2"
                    >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                <ToolButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    className="w-full"
                    disabled={processing || !fileBytes}
                    data-testid="pdf-unlock-submit"
                >
                    {processing ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    ) : (
                        <Unlock className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{processing ? 'جاري التحقق وفك القفل...' : 'فك قفل الملف الآن'}</span>
                </ToolButton>
            </form>
        </ToolShell>
    );
}

/* ============================================================================
 * 3. PDF REDACT (True Permanent 2.5x Raster Redaction)
 * ============================================================================ */

interface RedactionBox extends NormalizedRedactionRect {
    id: string;
    pageNumber: number; // 1-indexed
}

interface RedactResultState {
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
    redactedPagesCount: number;
    vectorPagesCount: number;
}

function clampUnit(value: number): number {
    if (!Number.isFinite(value)) return 0;
    return Math.min(1, Math.max(0, value));
}

function PdfRedactTool() {
    const uploadSeqRef = useRef(0);
    const boxIdSeqRef = useRef(0);
    const dragStartRef = useRef<{ x: number; y: number } | null>(null);

    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [fileName, setFileName] = useState('');
    const [pageCount, setPageCount] = useState(0);
    const [pageNumber, setPageNumber] = useState(1);

    const [boxes, setBoxes] = useState<RedactionBox[]>([]);
    const [draftRect, setDraftRect] = useState<NormalizedRedactionRect | null>(null);

    const [manualX, setManualX] = useState('15');
    const [manualY, setManualY] = useState('20');
    const [manualW, setManualW] = useState('45');
    const [manualH, setManualH] = useState('10');

    const [processing, setProcessing] = useState(false);
    const [progressText, setProgressText] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<RedactResultState | null>(null);

    const loadBytes = useCallback(async (bytes: Uint8Array, name: string) => {
        const seq = ++uploadSeqRef.current;
        setProcessing(false);
        setProgressText(null);
        setError(null);
        setResult(null);
        try {
            const info = await getPdfInfo(bytes);
            if (seq !== uploadSeqRef.current) return;
            setFileBytes(bytes);
            setFileName(name);
            setPageCount(info.pageCount);
            setPageNumber(1);
            setBoxes([]);
            setDraftRect(null);
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = formatPdfLoadError(err);
            setFileBytes(null);
            setFileName('');
            setPageCount(0);
            setBoxes([]);
            setError(msg);
            toast.error(msg);
        }
    }, []);

    const handlePipelineReceive = useCallback(
        async (file: PdfPipelineFile) => {
            await loadBytes(file.bytes, file.filename);
        },
        [loadBytes]
    );

    const { incomingBanner, dismissBanner } = usePipelineIncoming(
        'pdf-redact',
        handlePipelineReceive
    );

    const handleFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        setProcessing(false);
        setProgressText(null);
        setError(null);
        setResult(null);
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (seq !== uploadSeqRef.current) return;
            const info = await getPdfInfo(bytes);
            if (seq !== uploadSeqRef.current) return;
            setFileBytes(bytes);
            setFileName(file.name);
            setPageCount(info.pageCount);
            setPageNumber(1);
            setBoxes([]);
            setDraftRect(null);
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = formatPdfLoadError(err);
            setFileBytes(null);
            setFileName('');
            setPageCount(0);
            setBoxes([]);
            setError(msg);
            toast.error(msg);
        }
    };

    const handleClear = () => {
        uploadSeqRef.current += 1;
        setProcessing(false);
        setProgressText(null);
        setFileBytes(null);
        setFileName('');
        setPageCount(0);
        setPageNumber(1);
        setBoxes([]);
        setDraftRect(null);
        setResult(null);
        setError(null);
    };

    const currentPageBoxes = useMemo(
        () => boxes.filter((b) => b.pageNumber === pageNumber),
        [boxes, pageNumber]
    );

    const redactedPageNumbers = useMemo(() => {
        const set = new Set<number>();
        for (const box of boxes) {
            set.add(box.pageNumber);
        }
        return Array.from(set).sort((a, b) => a - b);
    }, [boxes]);

    const addBoxOnCurrentPage = (rect: NormalizedRedactionRect) => {
        if (
            !Number.isFinite(rect.x) ||
            !Number.isFinite(rect.y) ||
            !Number.isFinite(rect.width) ||
            !Number.isFinite(rect.height) ||
            rect.width <= 0 ||
            rect.height <= 0
        ) {
            return;
        }
        const x1 = clampUnit(rect.x);
        const y1 = clampUnit(rect.y);
        const x2 = clampUnit(rect.x + rect.width);
        const y2 = clampUnit(rect.y + rect.height);
        const width = x2 - x1;
        const height = y2 - y1;
        if (width < 0.01 || height < 0.01) return;

        boxIdSeqRef.current += 1;
        const newBox: RedactionBox = {
            id: `redact-${boxIdSeqRef.current}`,
            pageNumber,
            x: x1,
            y: y1,
            width,
            height,
        };
        setBoxes((prev) => [...prev, newBox]);
        setResult(null);
        setError(null);
    };

    const handleAddManualBox = () => {
        const parseOptionalPct = (raw: string, fallbackPct: number): number => {
            const trimmed = raw.trim();
            if (trimmed === '') return fallbackPct;
            const parsed = Number(trimmed);
            return Number.isFinite(parsed) ? parsed : fallbackPct;
        };

        const xPct = parseOptionalPct(manualX, 15);
        const yPct = parseOptionalPct(manualY, 20);
        const wPct = parseOptionalPct(manualW, 45);
        const hPct = parseOptionalPct(manualH, 10);

        const width = Math.min(1, Math.max(0.02, clampUnit(wPct / 100)));
        const height = Math.min(1, Math.max(0.02, clampUnit(hPct / 100)));
        const baseX = clampUnit(xPct / 100);
        const baseY = clampUnit(yPct / 100);
        const clampedX = baseX + width > 1 ? clampUnit(1 - width) : baseX;
        let clampedY = baseY + height > 1 ? clampUnit(1 - height) : baseY;

        const hasIdenticalBox = (candidateY: number) =>
            currentPageBoxes.some(
                (b) =>
                    Math.abs(b.x - clampedX) < 1e-4 &&
                    Math.abs(b.y - candidateY) < 1e-4 &&
                    Math.abs(b.width - width) < 1e-4 &&
                    Math.abs(b.height - height) < 1e-4
            );

        let staggerAttempts = 0;
        while (hasIdenticalBox(clampedY) && staggerAttempts < 10) {
            const nextY = clampedY + 0.04;
            clampedY =
                nextY + height > 1
                    ? clampUnit(nextY % Math.max(0.04, 1 - height))
                    : clampUnit(nextY);
            staggerAttempts += 1;
        }

        addBoxOnCurrentPage({ x: clampedX, y: clampedY, width, height });
    };

    const removeBox = (id: string) => {
        setBoxes((prev) => prev.filter((b) => b.id !== id));
        setResult(null);
    };

    const clearAllBoxes = () => {
        setBoxes([]);
        setResult(null);
    };

    const getNormalizedPoint = (
        e: React.PointerEvent<HTMLDivElement>
    ): { x: number; y: number } | null => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        return {
            x: clampUnit((e.clientX - rect.left) / rect.width),
            y: clampUnit((e.clientY - rect.top) / rect.height),
        };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        const pt = getNormalizedPoint(e);
        if (!pt) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragStartRef.current = pt;
        setDraftRect({ x: pt.x, y: pt.y, width: 0, height: 0 });
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        const start = dragStartRef.current;
        if (!start) return;
        const pt = getNormalizedPoint(e);
        if (!pt) return;
        setDraftRect({
            x: Math.min(start.x, pt.x),
            y: Math.min(start.y, pt.y),
            width: Math.abs(pt.x - start.x),
            height: Math.abs(pt.y - start.y),
        });
    };

    const finishDrag = (e: React.PointerEvent<HTMLDivElement>, commit: boolean) => {
        const start = dragStartRef.current;
        if (!start) return;
        dragStartRef.current = null;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture?.(e.pointerId);
        }
        if (commit) {
            const pt = getNormalizedPoint(e);
            if (pt) {
                const finalRect: NormalizedRedactionRect = {
                    x: Math.min(start.x, pt.x),
                    y: Math.min(start.y, pt.y),
                    width: Math.abs(pt.x - start.x),
                    height: Math.abs(pt.y - start.y),
                };
                if (finalRect.width >= 0.01 && finalRect.height >= 0.01) {
                    addBoxOnCurrentPage(finalRect);
                }
            }
        }
        setDraftRect(null);
    };

    const handleApplyRedaction = async () => {
        setError(null);
        setResult(null);
        if (!fileBytes) {
            const msg = 'يرجى رفع ملف PDF أولاً';
            setError(msg);
            toast.error(msg);
            return;
        }
        if (boxes.length === 0) {
            const msg = 'يرجى رسم أو إضافة منطقة تعتيم واحدة على الأقل قبل التطبيق';
            setError(msg);
            toast.error(msg);
            return;
        }

        const seq = uploadSeqRef.current;
        setProcessing(true);
        setProgressText('جاري تجهيز الصفحات للتعتيم النهائي...');
        try {
            const boxesByPage = new Map<number, NormalizedRedactionRect[]>();
            for (const box of boxes) {
                const existing = boxesByPage.get(box.pageNumber) ?? [];
                existing.push({
                    x: box.x,
                    y: box.y,
                    width: box.width,
                    height: box.height,
                });
                boxesByPage.set(box.pageNumber, existing);
            }

            const pdfDoc = await loadPdfJsDocument(fileBytes);
            const redactedMap = new Map<number, RedactedPageRaster>();

            try {
                if (seq !== uploadSeqRef.current) return;
                const targetPages = Array.from(boxesByPage.keys()).sort((a, b) => a - b);
                for (let idx = 0; idx < targetPages.length; idx += 1) {
                    if (seq !== uploadSeqRef.current) return;
                    const pNum = targetPages[idx];
                    setProgressText(
                        `جاري حرق التعتيم في الصفحة ${pNum} (${idx + 1} من ${targetPages.length})...`
                    );
                    const pageRects = boxesByPage.get(pNum) ?? [];
                    const raster = await rasterizeRedactedPage(pdfDoc, pNum, pageRects, {
                        scale: 2.5,
                        mime: 'image/png',
                    });
                    if (seq !== uploadSeqRef.current) return;
                    // rebuildPdfWithRedactedPages expects 0-based pageIndex keys
                    redactedMap.set(pNum - 1, raster);
                }
            } finally {
                await pdfDoc.destroy();
            }

            if (seq !== uploadSeqRef.current) return;
            setProgressText('جاري إعادة بناء ملف PDF النهائي...');
            const outBytes = await rebuildPdfWithRedactedPages(fileBytes, redactedMap);
            if (seq !== uploadSeqRef.current) return;
            const outName = `redacted_${getBaseFilename(fileName)}.pdf`;
            const redactedPagesCount = redactedMap.size;
            const vectorPagesCount = Math.max(0, pageCount - redactedPagesCount);

            setResult({
                bytes: outBytes,
                filename: outName,
                pageCount,
                redactedPagesCount,
                vectorPagesCount,
            });
            downloadUint8Array(outBytes, outName);
            toast.success('تم تطبيق التعتيم النهائي وحرق البيانات المحجوبة بنجاح');
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = toArabicErrorMessage(
                err,
                'تعذّر تطبيق التعتيم على الملف — حاول مجدداً'
            );
            setError(msg);
            toast.error(msg);
        } finally {
            if (seq === uploadSeqRef.current) {
                setProcessing(false);
                setProgressText(null);
            }
        }
    };

    const resultsNode = (
        <div className="space-y-4">
            <div
                className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-bold font-cairo flex items-start gap-2"
                data-testid="pdf-redact-raster-warning"
            >
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                    تعتيم حقيقي دائم: يتم تحويل الصفحات المعتمة فقط إلى صور مسطّحة بدقة 2.5× بحيث يستحيل تحديد أو نسخ أو استخراج النص المحجوب منها، بينما تبقى بقية الصفحات بصيغتها المتجهية الأصلية.
                </span>
            </div>

            {fileBytes && (
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold font-cairo text-text-primary">
                            إضافة منطقة تعتيم دقيقة (الصفحة {pageNumber})
                        </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2" dir="ltr">
                        <label className="space-y-1 text-center">
                            <span className="block text-[10px] font-bold text-text-muted">X%</span>
                            <input
                                type="number"
                                min={0}
                                max={95}
                                value={manualX}
                                onChange={(e) => setManualX(e.target.value)}
                                aria-label="الموضع الأفقي بالنسبة المئوية"
                                className="w-full h-8 px-2 rounded-lg bg-surface-raised border border-border-subtle text-xs font-mono text-text-primary text-center focus:outline-none focus:border-brand-primary"
                            />
                        </label>
                        <label className="space-y-1 text-center">
                            <span className="block text-[10px] font-bold text-text-muted">Y%</span>
                            <input
                                type="number"
                                min={0}
                                max={95}
                                value={manualY}
                                onChange={(e) => setManualY(e.target.value)}
                                aria-label="الموضع العمودي بالنسبة المئوية"
                                className="w-full h-8 px-2 rounded-lg bg-surface-raised border border-border-subtle text-xs font-mono text-text-primary text-center focus:outline-none focus:border-brand-primary"
                            />
                        </label>
                        <label className="space-y-1 text-center">
                            <span className="block text-[10px] font-bold text-text-muted">W%</span>
                            <input
                                type="number"
                                min={2}
                                max={100}
                                value={manualW}
                                onChange={(e) => setManualW(e.target.value)}
                                aria-label="العرض بالنسبة المئوية"
                                className="w-full h-8 px-2 rounded-lg bg-surface-raised border border-border-subtle text-xs font-mono text-text-primary text-center focus:outline-none focus:border-brand-primary"
                            />
                        </label>
                        <label className="space-y-1 text-center">
                            <span className="block text-[10px] font-bold text-text-muted">H%</span>
                            <input
                                type="number"
                                min={2}
                                max={100}
                                value={manualH}
                                onChange={(e) => setManualH(e.target.value)}
                                aria-label="الارتفاع بالنسبة المئوية"
                                className="w-full h-8 px-2 rounded-lg bg-surface-raised border border-border-subtle text-xs font-mono text-text-primary text-center focus:outline-none focus:border-brand-primary"
                            />
                        </label>
                    </div>
                    <ToolButton
                        type="button"
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        onClick={handleAddManualBox}
                        data-testid="pdf-redact-add-box"
                    >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>إضافة منطقة تعتيم في الصفحة الحالية</span>
                    </ToolButton>
                </div>
            )}

            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold font-cairo text-text-primary">
                        مناطق التعتيم المحددة ({boxes.length})
                    </span>
                    {boxes.length > 0 && (
                        <button
                            type="button"
                            onClick={clearAllBoxes}
                            className="inline-flex items-center gap-1 text-[11px] font-bold font-cairo text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                        >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>مسح الكل</span>
                        </button>
                    )}
                </div>

                {boxes.length === 0 ? (
                    <p className="text-xs text-text-muted font-cairo p-3 rounded-xl bg-surface-base border border-border-subtle text-center">
                        اسحب بالماوس أو اللمس فوق معاينة الصفحة لرسم صندوق تعتيم أسود، أو استخدم زر «إضافة منطقة تعتيم».
                    </p>
                ) : (
                    <ul
                        className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5"
                        data-testid="pdf-redact-box-list"
                    >
                        {boxes.map((box, index) => (
                            <li
                                key={box.id}
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-surface-base border border-border-subtle text-xs"
                            >
                                <button
                                    type="button"
                                    onClick={() => setPageNumber(box.pageNumber)}
                                    className="flex items-center gap-2 min-w-0 text-right cursor-pointer hover:text-brand-primary transition-colors"
                                >
                                    <span className="px-1.5 py-0.5 rounded bg-brand-primary/10 text-brand-primary font-bold font-cairo shrink-0">
                                        صفحة {box.pageNumber}
                                    </span>
                                    <span className="font-mono text-[11px] text-text-muted truncate" dir="ltr">
                                        #{index + 1} ({Math.round(box.x * 100)}%, {Math.round(box.y * 100)}% •{' '}
                                        {Math.round(box.width * 100)}×{Math.round(box.height * 100)}%)
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => removeBox(box.id)}
                                    aria-label={`حذف منطقة التعتيم ${index + 1}`}
                                    className="p-1 rounded-lg text-text-muted hover:text-red-500 hover:bg-red-500/10 transition-colors shrink-0 cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {boxes.length > 0 && fileBytes && (
                <p className="text-[11px] text-text-muted font-cairo">
                    سيتم تحويل {redactedPageNumbers.length} صفحة إلى صور معتمة نهائياً وإبقاء{' '}
                    {Math.max(0, pageCount - redactedPageNumbers.length)} صفحة بنصها المتجهي الأصلي.
                </p>
            )}

            <ToolButton
                type="button"
                variant="primary"
                size="lg"
                className="w-full"
                disabled={processing || !fileBytes || boxes.length === 0}
                onClick={handleApplyRedaction}
                data-testid="pdf-redact-apply"
            >
                {processing ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{processing ? progressText ?? 'جاري التعتيم...' : 'تطبيق التعتيم النهائي وحفظ PDF'}</span>
            </ToolButton>

            {result && (
                <div
                    className="pt-4 border-t border-border-subtle space-y-3 text-center"
                    data-testid="pdf-redact-result"
                >
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                        <p className="text-sm font-black font-cairo text-text-primary break-words">
                            {result.filename}
                        </p>
                        <p className="text-xs text-text-muted font-cairo">
                            تم تعتيم {result.redactedPagesCount} صفحة نهائياً •{' '}
                            {result.vectorPagesCount} صفحة متجهية دون مساس •{' '}
                            <span className="font-mono" dir="ltr">
                                {formatBytes(result.bytes.byteLength)}
                            </span>
                        </p>
                    </div>

                    <ToolButton
                        type="button"
                        variant="secondary"
                        className="w-full"
                        onClick={() => downloadUint8Array(result.bytes, result.filename)}
                    >
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>تحميل الملف المعتم مجدداً</span>
                    </ToolButton>

                    <PdfPipelineActionBar
                        bytes={result.bytes}
                        filename={result.filename}
                        pageCount={result.pageCount}
                        currentToolId="pdf-redact"
                        suggestedTargets={['pdf-protect', 'pdf-metadata', 'pdf-compress', 'pdf-sign']}
                    />
                </div>
            )}
        </div>
    );

    return (
        <ToolShell results={resultsNode}>
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر ملف PDF لتعتيم وحجب بياناته نهائياً"
                    sublabel="ارسم مستطيلات سوداء فوق معاينة الصفحات لحجب النص الحساس بشكل دائم"
                    onFiles={handleFiles}
                    selectedSummary={
                        fileBytes
                            ? { name: fileName, size: fileBytes.byteLength, pages: pageCount }
                            : null
                    }
                    onClear={handleClear}
                />

                {error && (
                    <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-bold font-cairo flex items-start gap-2"
                    >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                {fileBytes && (
                    <div className="space-y-2">
                        <p className="text-xs font-bold font-cairo text-text-muted">
                            اضغط واسحب فوق الصفحة لرسم منطقة التعتيم السوداء:
                        </p>
                        <PdfPagePreview
                            bytes={fileBytes}
                            pageNumber={pageNumber}
                            totalPages={pageCount}
                            onPageChange={setPageNumber}
                            maxWidth={600}
                            renderOverlay={() => (
                                <div
                                    data-testid="pdf-redact-draw-layer"
                                    className="relative w-full h-full cursor-crosshair touch-none"
                                    onPointerDown={handlePointerDown}
                                    onPointerMove={handlePointerMove}
                                    onPointerUp={(e) => finishDrag(e, true)}
                                    onPointerCancel={(e) => finishDrag(e, false)}
                                >
                                    {currentPageBoxes.map((box) => (
                                        <div
                                            key={box.id}
                                            style={{
                                                left: `${box.x * 100}%`,
                                                top: `${box.y * 100}%`,
                                                width: `${box.width * 100}%`,
                                                height: `${box.height * 100}%`,
                                            }}
                                            className="absolute bg-black border border-red-400/80 group"
                                        >
                                            <button
                                                type="button"
                                                aria-label="إزالة صندوق التعتيم"
                                                onPointerDown={(e) => e.stopPropagation()}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    removeBox(box.id);
                                                }}
                                                className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center shadow cursor-pointer hover:bg-red-700 transition-colors"
                                            >
                                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                            </button>
                                        </div>
                                    ))}

                                    {draftRect && (
                                        <div
                                            style={{
                                                left: `${draftRect.x * 100}%`,
                                                top: `${draftRect.y * 100}%`,
                                                width: `${draftRect.width * 100}%`,
                                                height: `${draftRect.height * 100}%`,
                                            }}
                                            className="absolute bg-black/80 border-2 border-dashed border-amber-400 pointer-events-none"
                                        />
                                    )}
                                </div>
                            )}
                        />
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

/* ============================================================================
 * 4. PDF METADATA INSPECTOR, EDITOR & ZERO-TRACE SCRUBBER
 * ============================================================================ */

interface MetadataResultState {
    bytes: Uint8Array;
    filename: string;
    mode: 'edit' | 'scrub';
    before: PdfMetadataInfo;
    after: PdfMetadataInfo;
}

function countPresentMetadataFields(info: PdfMetadataInfo): number {
    const fields = [
        info.title,
        info.author,
        info.subject,
        info.keywords,
        info.creator,
        info.producer,
        info.creationDate,
        info.modificationDate,
    ];
    return fields.filter((v) => typeof v === 'string' && v.trim().length > 0).length;
}

function PdfMetadataTool() {
    const uploadSeqRef = useRef(0);
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [fileName, setFileName] = useState('');
    const [inspected, setInspected] = useState<PdfMetadataInfo | null>(null);

    const [title, setTitle] = useState('');
    const [author, setAuthor] = useState('');
    const [subject, setSubject] = useState('');
    const [keywords, setKeywords] = useState('');
    const [creator, setCreator] = useState('');
    const [producer, setProducer] = useState('');

    const [processingMode, setProcessingMode] = useState<'edit' | 'scrub' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<MetadataResultState | null>(null);
    const [fonts, setFonts] = useState<PdfFontInfo[]>([]);
    const [attachments, setAttachments] = useState<PdfAttachmentInfo[]>([]);

    const populateFormFromInfo = (info: PdfMetadataInfo) => {
        setTitle(info.title ?? '');
        setAuthor(info.author ?? '');
        setSubject(info.subject ?? '');
        setKeywords(info.keywords ?? '');
        setCreator(info.creator ?? '');
        setProducer(info.producer ?? '');
    };

    const loadAndInspect = useCallback(async (bytes: Uint8Array, name: string) => {
        const seq = ++uploadSeqRef.current;
        setProcessingMode(null);
        setError(null);
        setResult(null);
        setFonts([]);
        setAttachments([]);
        try {
            const info = await inspectPdfMetadata(bytes);
            if (seq !== uploadSeqRef.current) return;
            const extras = await inspectPdfFontsAndAttachments(bytes).catch(() => ({
                fonts: [] as PdfFontInfo[],
                attachments: [] as PdfAttachmentInfo[],
            }));
            if (seq !== uploadSeqRef.current) return;
            setFileBytes(bytes);
            setFileName(name);
            setInspected(info);
            setFonts(extras.fonts);
            setAttachments(extras.attachments);
            populateFormFromInfo(info);
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = formatPdfLoadError(err);
            setFileBytes(null);
            setFileName('');
            setInspected(null);
            setFonts([]);
            setAttachments([]);
            setError(msg);
            toast.error(msg);
        }
    }, []);

    const handlePipelineReceive = useCallback(
        async (file: PdfPipelineFile) => {
            await loadAndInspect(file.bytes, file.filename);
        },
        [loadAndInspect]
    );

    const { incomingBanner, dismissBanner } = usePipelineIncoming(
        'pdf-metadata',
        handlePipelineReceive
    );

    const handleFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        setProcessingMode(null);
        setError(null);
        setResult(null);
        setFonts([]);
        setAttachments([]);
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (seq !== uploadSeqRef.current) return;
            const info = await inspectPdfMetadata(bytes);
            if (seq !== uploadSeqRef.current) return;
            const extras = await inspectPdfFontsAndAttachments(bytes).catch(() => ({
                fonts: [] as PdfFontInfo[],
                attachments: [] as PdfAttachmentInfo[],
            }));
            if (seq !== uploadSeqRef.current) return;
            setFileBytes(bytes);
            setFileName(file.name);
            setInspected(info);
            setFonts(extras.fonts);
            setAttachments(extras.attachments);
            populateFormFromInfo(info);
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = formatPdfLoadError(err);
            setFileBytes(null);
            setFileName('');
            setInspected(null);
            setFonts([]);
            setAttachments([]);
            setError(msg);
            toast.error(msg);
        }
    };

    const handleStripAttachments = async () => {
        if (!fileBytes || !inspected) return;
        const seq = uploadSeqRef.current;
        setProcessingMode('scrub');
        setError(null);
        try {
            const outBytes = await stripPdfAttachments(fileBytes);
            if (seq !== uploadSeqRef.current) return;
            const afterInfo = await inspectPdfMetadata(outBytes);
            const afterExtras = await inspectPdfFontsAndAttachments(outBytes).catch(() => ({
                fonts,
                attachments: [] as PdfAttachmentInfo[],
            }));
            if (seq !== uploadSeqRef.current) return;
            const outName = `no_attachments_${getBaseFilename(fileName)}.pdf`;
            setFileBytes(outBytes);
            setAttachments(afterExtras.attachments);
            setResult({
                bytes: outBytes,
                filename: outName,
                mode: 'edit',
                before: inspected,
                after: afterInfo,
            });
            downloadUint8Array(outBytes, outName);
            toast.success('تمت إزالة جميع المرفقات المضمّنة وتحميل الملف بنجاح');
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = toArabicErrorMessage(err, 'تعذّر إزالة المرفقات المضمّنة');
            setError(msg);
            toast.error(msg);
        } finally {
            if (seq === uploadSeqRef.current) {
                setProcessingMode(null);
            }
        }
    };

    const handleClear = () => {
        uploadSeqRef.current += 1;
        setProcessingMode(null);
        setFileBytes(null);
        setFileName('');
        setInspected(null);
        setFonts([]);
        setAttachments([]);
        setTitle('');
        setAuthor('');
        setSubject('');
        setKeywords('');
        setCreator('');
        setProducer('');
        setResult(null);
        setError(null);
    };

    const handleSaveMetadata = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setResult(null);
        if (!fileBytes || !inspected) {
            const msg = 'يرجى رفع ملف PDF أولاً';
            setError(msg);
            toast.error(msg);
            return;
        }

        const seq = uploadSeqRef.current;
        setProcessingMode('edit');
        try {
            const keywordList = keywords
                .split(/[,،]/)
                .map((k) => k.trim())
                .filter((k) => k.length > 0);

            const outBytes = await updateOrScrubPdfMetadata(fileBytes, {
                title,
                author,
                subject,
                keywords: keywordList,
                creator,
                producer,
            });
            if (seq !== uploadSeqRef.current) return;
            const afterInfo = await inspectPdfMetadata(outBytes);
            if (seq !== uploadSeqRef.current) return;
            const outName = `metadata_${getBaseFilename(fileName)}.pdf`;

            setResult({
                bytes: outBytes,
                filename: outName,
                mode: 'edit',
                before: inspected,
                after: afterInfo,
            });
            downloadUint8Array(outBytes, outName);
            toast.success('تم تحديث البيانات الوصفية وحفظ ملف PDF بنجاح');
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = toArabicErrorMessage(
                err,
                'تعذّر تحديث البيانات الوصفية — حاول مجدداً'
            );
            setError(msg);
            toast.error(msg);
        } finally {
            if (seq === uploadSeqRef.current) {
                setProcessingMode(null);
            }
        }
    };

    const handleScrubAll = async () => {
        setError(null);
        setResult(null);
        if (!fileBytes || !inspected) {
            const msg = 'يرجى رفع ملف PDF أولاً';
            setError(msg);
            toast.error(msg);
            return;
        }

        const seq = uploadSeqRef.current;
        setProcessingMode('scrub');
        try {
            const outBytes = await updateOrScrubPdfMetadata(fileBytes, { scrubAll: true });
            if (seq !== uploadSeqRef.current) return;
            const afterInfo = await inspectPdfMetadata(outBytes);
            if (seq !== uploadSeqRef.current) return;
            const outName = `cleaned_${getBaseFilename(fileName)}.pdf`;

            setResult({
                bytes: outBytes,
                filename: outName,
                mode: 'scrub',
                before: inspected,
                after: afterInfo,
            });
            downloadUint8Array(outBytes, outName);
            toast.success('تم مسح جميع البيانات الوصفية والتواريخ وبيانات XMP بالكامل');
        } catch (err: unknown) {
            if (seq !== uploadSeqRef.current) return;
            const msg = toArabicErrorMessage(
                err,
                'تعذّر تنظيف البيانات الوصفية — حاول مجدداً'
            );
            setError(msg);
            toast.error(msg);
        } finally {
            if (seq === uploadSeqRef.current) {
                setProcessingMode(null);
            }
        }
    };

    const metadataRows = useMemo(() => {
        if (!inspected) return [];
        return [
            { label: 'العنوان (Title)', value: inspected.title, ltr: false },
            { label: 'المؤلف (Author)', value: inspected.author, ltr: false },
            { label: 'الموضوع (Subject)', value: inspected.subject, ltr: false },
            { label: 'الكلمات المفتاحية (Keywords)', value: inspected.keywords, ltr: false },
            { label: 'برنامج الإنشاء (Creator)', value: inspected.creator, ltr: true },
            { label: 'برنامج الإنتاج (Producer)', value: inspected.producer, ltr: true },
            { label: 'تاريخ الإنشاء (CreationDate)', value: inspected.creationDate, ltr: true },
            { label: 'تاريخ التعديل (ModDate)', value: inspected.modificationDate, ltr: true },
        ];
    }, [inspected]);

    const resultsNode = result ? (
        <div className="space-y-4 text-center" data-testid="pdf-metadata-result">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1">
                <p className="text-sm font-black font-cairo text-text-primary break-words">
                    {result.filename}
                </p>
                <p className="text-xs text-text-muted font-cairo">
                    {result.after.pageCount} صفحة •{' '}
                    <span className="font-mono" dir="ltr">
                        {formatBytes(result.bytes.byteLength)}
                    </span>
                </p>
            </div>

            <div
                className="p-3.5 rounded-xl bg-surface-base border border-border-subtle text-right space-y-2"
                data-testid="pdf-metadata-verification"
            >
                <p className="text-xs font-black font-cairo text-text-primary flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" aria-hidden="true" />
                    <span>ملخص التحقق (قبل / بعد المعالجة)</span>
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-cairo">
                    <div className="p-2 rounded-lg bg-surface-raised border border-border-subtle">
                        <p className="text-text-muted font-bold">قبل المعالجة</p>
                        <p className="font-black text-text-primary mt-0.5">
                            {countPresentMetadataFields(result.before)} حقل ممتلئ
                        </p>
                        <p className="text-text-muted">
                            XMP: {result.before.hasXmpMetadata ? 'موجود' : 'غير موجود'}
                        </p>
                    </div>
                    <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                        <p className="text-emerald-700 dark:text-emerald-300 font-bold">
                            بعد المعالجة
                        </p>
                        <p className="font-black text-emerald-700 dark:text-emerald-300 mt-0.5">
                            {countPresentMetadataFields(result.after)} حقل ممتلئ
                        </p>
                        <p className="text-emerald-700 dark:text-emerald-300">
                            XMP: {result.after.hasXmpMetadata ? 'موجود' : 'محذوف (0)'}
                        </p>
                    </div>
                </div>
                {result.mode === 'scrub' && (
                    <p className="text-[11px] font-bold font-cairo text-emerald-700 dark:text-emerald-300">
                        تم التحقق بإعادة الفحص: الملف خالٍ 100% من حقول Info والتواريخ وتدفق XMP.
                    </p>
                )}
            </div>

            <ToolButton
                type="button"
                variant="primary"
                className="w-full"
                onClick={() => downloadUint8Array(result.bytes, result.filename)}
            >
                <Download className="w-4 h-4" aria-hidden="true" />
                <span>تحميل الملف مجدداً</span>
            </ToolButton>

            <PdfPipelineActionBar
                bytes={result.bytes}
                filename={result.filename}
                pageCount={result.after.pageCount}
                currentToolId="pdf-metadata"
                suggestedTargets={['pdf-protect', 'pdf-redact', 'pdf-compress', 'pdf-sign']}
            />
        </div>
    ) : null;

    return (
        <ToolShell results={resultsNode}>
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر ملف PDF لفحص أو تنظيف بياناته الوصفية"
                    sublabel="عرض فوري لحقول Info وتواريخ الإنشاء وتدفق XMP مع خيار المسح الشامل"
                    onFiles={handleFiles}
                    selectedSummary={
                        fileBytes && inspected
                            ? {
                                  name: fileName,
                                  size: fileBytes.byteLength,
                                  pages: inspected.pageCount,
                              }
                            : null
                    }
                    onClear={handleClear}
                />

                {error && (
                    <div
                        role="alert"
                        className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 text-xs font-bold font-cairo flex items-start gap-2"
                    >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                {inspected && (
                    <>
                        <div className="space-y-2.5" data-testid="pdf-metadata-table">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <h2 className="text-xs font-black font-cairo text-text-primary flex items-center gap-1.5">
                                    <Tag className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                                    <span>البيانات الوصفية الحالية في الملف</span>
                                </h2>
                                <span
                                    data-testid="pdf-metadata-xmp-badge"
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold font-cairo border ${
                                        inspected.hasXmpMetadata
                                            ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                                            : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                >
                                    <FileText className="w-3 h-3" aria-hidden="true" />
                                    <span>
                                        بيانات XMP:{' '}
                                        {inspected.hasXmpMetadata
                                            ? 'موجود — سيتم حذفه عند التنظيف'
                                            : 'غير موجود'}
                                    </span>
                                </span>
                            </div>

                            <div className="overflow-x-auto rounded-xl border border-border-subtle bg-surface-base">
                                <table className="w-full text-xs text-right border-collapse">
                                    <thead>
                                        <tr className="border-b border-border-subtle bg-surface-raised/60 text-text-muted font-cairo">
                                            <th className="py-2 px-3 font-bold">الحقل</th>
                                            <th className="py-2 px-3 font-bold">القيمة الحالية</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-border-subtle">
                                        {metadataRows.map((row) => (
                                            <tr key={row.label}>
                                                <td className="py-2 px-3 font-bold font-cairo text-text-muted whitespace-nowrap">
                                                    {row.label}
                                                </td>
                                                <td
                                                    className={`py-2 px-3 text-text-primary break-words ${
                                                        row.ltr ? 'font-mono text-[11px]' : 'font-cairo'
                                                    }`}
                                                    dir={row.ltr ? 'ltr' : undefined}
                                                >
                                                    {row.value ? (
                                                        row.value
                                                    ) : (
                                                        <span className="text-text-muted/70 font-cairo">
                                                            — فارغ —
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                        <tr>
                                            <td className="py-2 px-3 font-bold font-cairo text-text-muted whitespace-nowrap">
                                                عدد الصفحات
                                            </td>
                                            <td className="py-2 px-3 font-mono text-text-primary">
                                                {inspected.pageCount}
                                            </td>
                                        </tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <div
                            className="grid grid-cols-1 md:grid-cols-2 gap-3"
                            data-testid="pdf-fonts-attachments-panel"
                        >
                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-xs font-black font-cairo text-text-primary flex items-center gap-1.5">
                                        <Type className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                                        <span>الخطوط المستخدمة ({fonts.length})</span>
                                    </h3>
                                </div>
                                {fonts.length === 0 ? (
                                    <p className="text-[11px] text-text-muted">
                                        لم يتم العثور على خطوط نصية مسجّلة في صفحات الملف.
                                    </p>
                                ) : (
                                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                                        {fonts.map((font) => (
                                            <div
                                                key={`${font.name}-${font.subtype}`}
                                                className="px-2.5 py-1.5 rounded-lg bg-surface-raised border border-border-subtle flex items-center justify-between gap-2 text-[11px]"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-mono font-bold text-text-primary truncate" dir="ltr">
                                                        {font.name}
                                                    </p>
                                                    <p className="text-[10px] text-text-muted">
                                                        {font.subtype} • {font.pages.length} صفحة
                                                    </p>
                                                </div>
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                                        font.embedded
                                                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                    }`}
                                                >
                                                    {font.embedded ? 'مضمّن' : 'غير مضمّن'}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-xs font-black font-cairo text-text-primary flex items-center gap-1.5">
                                        <Paperclip className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                                        <span>المرفقات المضمّنة ({attachments.length})</span>
                                    </h3>
                                    {attachments.length > 0 && (
                                        <button
                                            type="button"
                                            disabled={processingMode !== null}
                                            onClick={handleStripAttachments}
                                            className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer disabled:opacity-40"
                                            data-testid="pdf-strip-attachments"
                                        >
                                            إزالة كل المرفقات
                                        </button>
                                    )}
                                </div>
                                {attachments.length === 0 ? (
                                    <p className="text-[11px] text-text-muted">
                                        لا توجد ملفات مرفقة مخفية داخل هذا المستند.
                                    </p>
                                ) : (
                                    <div className="space-y-1.5 max-h-36 overflow-y-auto">
                                        {attachments.map((att) => (
                                            <div
                                                key={att.id}
                                                className="px-2.5 py-1.5 rounded-lg bg-surface-raised border border-border-subtle flex items-center justify-between gap-2 text-[11px]"
                                            >
                                                <div className="min-w-0">
                                                    <p className="font-mono font-bold text-text-primary truncate" dir="ltr">
                                                        {att.name}
                                                    </p>
                                                    <p className="text-[10px] text-text-muted font-mono">
                                                        {formatBytes(att.size)}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        downloadUint8Array(
                                                            att.bytes,
                                                            att.name,
                                                            att.mimeType || 'application/octet-stream'
                                                        )
                                                    }
                                                    className="px-2 py-1 rounded-md bg-brand-primary/10 text-brand-primary font-bold hover:bg-brand-primary/20 cursor-pointer shrink-0 flex items-center gap-1"
                                                >
                                                    <Download className="w-3 h-3" />
                                                    <span>تحميل</span>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        <form onSubmit={handleSaveMetadata} className="space-y-4 pt-2 border-t border-border-subtle">
                            <p className="text-xs font-black font-cairo text-text-primary">
                                تعديل حقول البيانات الوصفية
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <ToolInputRow label="العنوان (Title)" id="pdf-meta-title">
                                    <ToolInput
                                        id="pdf-meta-title"
                                        value={title}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder="عنوان المستند"
                                    />
                                </ToolInputRow>

                                <ToolInputRow label="المؤلف (Author)" id="pdf-meta-author">
                                    <ToolInput
                                        id="pdf-meta-author"
                                        value={author}
                                        onChange={(e) => setAuthor(e.target.value)}
                                        placeholder="اسم المؤلف أو الجهة"
                                    />
                                </ToolInputRow>

                                <ToolInputRow label="الموضوع (Subject)" id="pdf-meta-subject">
                                    <ToolInput
                                        id="pdf-meta-subject"
                                        value={subject}
                                        onChange={(e) => setSubject(e.target.value)}
                                        placeholder="وصف مختصر لموضوع الملف"
                                    />
                                </ToolInputRow>

                                <ToolInputRow
                                    label="الكلمات المفتاحية (مفصولة بفاصلة)"
                                    id="pdf-meta-keywords"
                                >
                                    <ToolInput
                                        id="pdf-meta-keywords"
                                        value={keywords}
                                        onChange={(e) => setKeywords(e.target.value)}
                                        placeholder="تقرير، مالي، 2026"
                                    />
                                </ToolInputRow>

                                <ToolInputRow label="برنامج الإنشاء (Creator)" id="pdf-meta-creator">
                                    <ToolInput
                                        id="pdf-meta-creator"
                                        value={creator}
                                        onChange={(e) => setCreator(e.target.value)}
                                        placeholder="اسم التطبيق المنشئ"
                                    />
                                </ToolInputRow>

                                <ToolInputRow label="برنامج الإنتاج (Producer)" id="pdf-meta-producer">
                                    <ToolInput
                                        id="pdf-meta-producer"
                                        value={producer}
                                        onChange={(e) => setProducer(e.target.value)}
                                        placeholder="اسم محرك التوليد"
                                    />
                                </ToolInputRow>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <ToolButton
                                    type="submit"
                                    variant="primary"
                                    className="w-full"
                                    disabled={processingMode !== null}
                                    data-testid="pdf-metadata-save"
                                >
                                    {processingMode === 'edit' ? (
                                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                    ) : (
                                        <Save className="w-4 h-4" aria-hidden="true" />
                                    )}
                                    <span>
                                        {processingMode === 'edit'
                                            ? 'جاري الحفظ...'
                                            : 'تحديث البيانات الوصفية'}
                                    </span>
                                </ToolButton>

                                <ToolButton
                                    type="button"
                                    variant="secondary"
                                    className="w-full border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10"
                                    disabled={processingMode !== null}
                                    onClick={handleScrubAll}
                                    data-testid="pdf-metadata-scrub-all"
                                >
                                    {processingMode === 'scrub' ? (
                                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                    ) : (
                                        <Eraser className="w-4 h-4" aria-hidden="true" />
                                    )}
                                    <span>
                                        {processingMode === 'scrub'
                                            ? 'جاري المسح الشامل...'
                                            : 'مسح شامل لجميع البيانات الوصفية (Scrub All)'}
                                    </span>
                                </ToolButton>
                            </div>
                        </form>
                    </>
                )}
            </div>
        </ToolShell>
    );
}

/* ============================================================================
 * DISPATCHER
 * ============================================================================ */

export function PdfSecurityRedact({ toolId }: { toolId: PdfSecurityRedactToolId }) {
    switch (toolId) {
        case 'pdf-protect':
            return <PdfProtectTool />;
        case 'pdf-unlock':
            return <PdfUnlockTool />;
        case 'pdf-redact':
            return <PdfRedactTool />;
        case 'pdf-metadata':
            return <PdfMetadataTool />;
    }
}

export default PdfSecurityRedact;
