"use client";

import React, { useMemo, useRef, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import {
    addPageNumbersToPdf,
    applyPngWatermarkToPdf,
    cropPdfPages,
    getPdfInfo,
    parsePageRange,
    type PageNumberPosition,
} from '@/lib/tools/pdf';
import {
    extractPdfTextClient,
    renderPdfThumbnails,
    renderTextOverlayPng,
} from '@/lib/tools/pdfClient';
import { UTF8_BOM } from '@/lib/tools/spreadsheet';
import { usePipelineIncoming } from '@/context/PdfPipelineContext';
import {
    FileDropzone,
    LocalPrivacyBadge,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
    copyToClipboard,
    downloadTextFile,
    downloadUint8Array,
    formatBytes,
} from './shared';
import {
    AlertTriangle,
    CheckCircle2,
    Copy,
    Crop,
    Download,
    FileText,
    Hash,
    Loader2,
    Stamp,
} from 'lucide-react';
import { toast } from 'sonner';

// ------------------------------------------------------------------
// 1. PDF Watermark (pdf-watermark — Zero-crash Arabic RTL Canvas PNG)
// ------------------------------------------------------------------
const SWATCHES = [
    { label: 'رمادي داكن', hex: '#334155' },
    { label: 'أحمر', hex: '#dc2626' },
    { label: 'أخضر Ri88', hex: '#0d9488' },
    { label: 'أسود', hex: '#0f172a' },
    { label: 'أزرق', hex: '#2563eb' },
];

export function PDFWatermark() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);

    const [text, setText] = useState('سري للغاية');
    const [opacity, setOpacity] = useState(0.25);
    const [angle, setAngle] = useState(45);
    const [fontSize, setFontSize] = useState(56);
    const [color, setColor] = useState('#334155');
    const [tiled, setTiled] = useState(false);

    const [processing, setProcessing] = useState(false);
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; pageCount: number } | null>(null);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        setResult(null);
        try {
            const info = await getPdfInfo(bytes);
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
        } catch {
            toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-watermark', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown
        }
    };

    const handleApply = async () => {
        if (!fileBytes) return;
        if (!text.trim()) {
            toast.error('يرجى إدخال نص العلامة المائية');
            return;
        }
        setProcessing(true);
        try {
            const rendered = await renderTextOverlayPng(text.trim(), {
                fontSize,
                color,
                fontWeight: '800',
                dpr: 2,
            });
            const scaleRatio = Math.max(0.22, Math.min(0.85, fontSize / 95));
            const outBytes = await applyPngWatermarkToPdf(fileBytes, rendered.pngBytes, {
                opacity,
                angle,
                scale: scaleRatio,
                tiled,
                logicalWidth: rendered.width,
                logicalHeight: rendered.height,
            });
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            const filename = `watermarked_${base}.pdf`;
            setResult({ bytes: outBytes, filename, pageCount });
            downloadUint8Array(outBytes, filename);
            toast.success('تمت إضافة العلامة المائية بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل تطبيق العلامة المائية');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    {/* Live Mini-Page Visual Preview */}
                    <div className="space-y-2">
                        <div className="text-xs font-bold text-text-muted">معاينة تقريبية لموضع العلامة المائية</div>
                        <div className="relative h-64 rounded-xl bg-white border border-border-subtle overflow-hidden flex items-center justify-center shadow-inner select-none">
                            {/* Fake page skeleton lines */}
                            <div className="absolute inset-6 flex flex-col gap-3 opacity-15 pointer-events-none">
                                <div className="h-3 w-2/3 bg-slate-900 rounded" />
                                <div className="h-2.5 w-full bg-slate-700 rounded" />
                                <div className="h-2.5 w-5/6 bg-slate-700 rounded" />
                                <div className="h-2.5 w-full bg-slate-700 rounded" />
                                <div className="h-2.5 w-3/4 bg-slate-700 rounded" />
                                <div className="h-2.5 w-5/6 bg-slate-700 rounded" />
                            </div>

                            {tiled ? (
                                <div className="grid grid-cols-3 grid-rows-3 w-full h-full items-center justify-items-center pointer-events-none">
                                    {Array.from({ length: 9 }).map((_, idx) => (
                                        <span
                                            key={idx}
                                            style={{
                                                color,
                                                opacity,
                                                transform: `rotate(${-angle}deg)`,
                                                fontSize: `${Math.max(10, Math.round(fontSize * 0.24))}px`,
                                            }}
                                            className="font-black whitespace-nowrap"
                                        >
                                            {text || 'علامة مائية'}
                                        </span>
                                    ))}
                                </div>
                            ) : (
                                <span
                                    style={{
                                        color,
                                        opacity,
                                        transform: `rotate(${-angle}deg)`,
                                        fontSize: `${Math.max(16, Math.round(fontSize * 0.45))}px`,
                                    }}
                                    className="font-black whitespace-nowrap pointer-events-none"
                                >
                                    {text || 'علامة مائية'}
                                </span>
                            )}
                        </div>
                    </div>

                    {result && (
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center space-y-3">
                            <div className="text-xs font-bold text-emerald-600 flex items-center justify-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>جاهز ({formatBytes(result.bytes.byteLength)})</span>
                            </div>
                            <ToolButton
                                type="button"
                                size="sm"
                                onClick={() => downloadUint8Array(result.bytes, result.filename)}
                                className="w-full"
                            >
                                <Download className="w-3.5 h-3.5" />
                                <span>تحميل الملف مجدداً</span>
                            </ToolButton>
                            <PdfPipelineActionBar
                                bytes={result.bytes}
                                filename={result.filename}
                                pageCount={result.pageCount}
                                currentToolId="pdf-watermark"
                                suggestedTargets={[
                                    'pdf-protect',
                                    'pdf-sign',
                                    'pdf-compress',
                                    'pdf-page-num',
                                    'pdf-split',
                                ]}
                            />
                        </div>
                    )}
                </div>
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لإضافة علامة مائية"
                    sublabel="يدعم النصوص العربية RTL والإنجليزية بدقة عالية دون أي تشويه"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setResult(null);
                    }}
                />

                <ToolInputRow label="نص العلامة المائية (عربي أو إنجليزي)">
                    <ToolInput
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="مثال: سري للغاية / CONFIDENTIAL"
                    />
                </ToolInputRow>

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setTiled(false)}
                        className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            !tiled ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        وسط الصفحة (Center)
                    </button>
                    <button
                        type="button"
                        onClick={() => setTiled(true)}
                        className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                            tiled ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        متكرر على الصفحة (Tiled)
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <ToolInputRow label={`الشفافية (${Math.round(opacity * 100)}%)`}>
                        <input
                            type="range"
                            min={10}
                            max={90}
                            value={Math.round(opacity * 100)}
                            onChange={(e) => setOpacity(Number(e.target.value) / 100)}
                            className="w-full accent-brand-primary"
                        />
                    </ToolInputRow>

                    <ToolInputRow label={`حجم الخط (${fontSize}px)`}>
                        <input
                            type="range"
                            min={24}
                            max={96}
                            value={fontSize}
                            onChange={(e) => setFontSize(Number(e.target.value))}
                            className="w-full accent-brand-primary"
                        />
                    </ToolInputRow>
                </div>

                <div className="space-y-2 text-right" role="group" aria-label={`زاوية الميل (${angle}°)`}>
                    <span className="block text-xs sm:text-sm font-bold text-text-primary font-cairo">
                        {`زاوية الميل (${angle}°)`}
                    </span>
                    <div className="space-y-2">
                        <input
                            type="range"
                            min={-90}
                            max={90}
                            value={angle}
                            onChange={(e) => setAngle(Number(e.target.value))}
                            aria-label={`زاوية الميل (${angle}°)`}
                            className="w-full accent-brand-primary"
                        />
                        <div className="flex gap-2">
                            {[-45, 0, 45].map((a) => (
                                <button
                                    key={a}
                                    type="button"
                                    onClick={() => setAngle(a)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold border cursor-pointer ${
                                        angle === a
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-base text-text-muted border-border-subtle'
                                    }`}
                                >
                                    {a}°
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="space-y-2 text-right" role="group" aria-label="لون العلامة المائية">
                    <span className="block text-xs sm:text-sm font-bold text-text-primary font-cairo">
                        لون العلامة المائية
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        {SWATCHES.map((s) => (
                            <button
                                key={s.hex}
                                type="button"
                                onClick={() => setColor(s.hex)}
                                title={s.label}
                                style={{ backgroundColor: s.hex }}
                                className={`w-8 h-8 rounded-lg border-2 cursor-pointer transition-transform ${
                                    color === s.hex ? 'border-brand-primary scale-110' : 'border-border-subtle'
                                }`}
                            />
                        ))}
                        <input
                            type="color"
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                            aria-label="اختيار لون مخصص"
                            className="w-9 h-8 rounded-lg border border-border-subtle bg-surface-base cursor-pointer"
                        />
                    </div>
                </div>

                <ToolButton
                    type="button"
                    onClick={handleApply}
                    disabled={!fileBytes || processing || !text.trim()}
                    className="w-full"
                >
                    {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Stamp className="w-4 h-4" />}
                    <span>{processing ? 'جاري التطبيق...' : 'تطبيق العلامة المائية وتحميل PDF'}</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 2. PDF Page Numbers (pdf-page-num)
// ------------------------------------------------------------------
const POSITION_OPTIONS: Array<{ value: PageNumberPosition; label: string }> = [
    { value: 'top-right', label: 'أعلى يمين' },
    { value: 'top-center', label: 'أعلى وسط' },
    { value: 'top-left', label: 'أعلى يسار' },
    { value: 'bottom-right', label: 'أسفل يمين' },
    { value: 'bottom-center', label: 'أسفل وسط' },
    { value: 'bottom-left', label: 'أسفل يسار' },
];

export function PDFPageNumbers() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);

    const [position, setPosition] = useState<PageNumberPosition>('bottom-center');
    const [format, setFormat] = useState('{n} / {total}');
    const [startPage, setStartPage] = useState('1');
    const [startNumber, setStartNumber] = useState('1');
    const [fontSize, setFontSize] = useState('12');

    const [processing, setProcessing] = useState(false);
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; pageCount: number } | null>(null);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        setResult(null);
        try {
            const info = await getPdfInfo(bytes);
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
        } catch {
            toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-page-num', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown
        }
    };

    const handleApply = async () => {
        if (!fileBytes) return;
        setProcessing(true);
        try {
            const parsedNum = parseInt(startNumber, 10);
            const outBytes = await addPageNumbersToPdf(fileBytes, {
                position,
                format,
                startPage: Math.max(1, parseInt(startPage, 10) || 1),
                startNumber: Number.isNaN(parsedNum) ? 1 : Math.max(0, parsedNum),
                fontSize: Math.max(8, Math.min(28, parseInt(fontSize, 10) || 12)),
                renderLabelPng: (label, size) =>
                    renderTextOverlayPng(label, {
                        fontSize: size,
                        color: '#1e293b',
                        fontWeight: '700',
                        padding: 4,
                        dpr: 2,
                    }),
            });
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            const filename = `numbered_${base}.pdf`;
            setResult({ bytes: outBytes, filename, pageCount });
            downloadUint8Array(outBytes, filename);
            toast.success('تم ترقيم صفحات PDF بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل ترقيم الصفحات');
        } finally {
            setProcessing(false);
        }
    };

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4 text-center">
                        <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="text-base font-black text-text-primary">تم ترقيم الصفحات بنجاح!</div>
                            <div className="text-xs text-text-muted mt-1">{formatBytes(result.bytes.byteLength)}</div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-4 h-4" />
                            <span>تحميل الملف المرقّم مجدداً</span>
                        </ToolButton>
                        <PdfPipelineActionBar
                            bytes={result.bytes}
                            filename={result.filename}
                            pageCount={result.pageCount}
                            currentToolId="pdf-page-num"
                            suggestedTargets={[
                                'pdf-sign',
                                'pdf-watermark',
                                'pdf-compress',
                                'pdf-protect',
                                'pdf-header-footer',
                            ]}
                        />
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لإضافة أرقام الصفحات"
                    sublabel="يدعم الترقيم العربي (صفحة 1 من 5) والإنجليزي بـ 6 مواضع"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setResult(null);
                    }}
                />

                <div className="space-y-2 text-right" role="group" aria-label="موضع الرقم في الصفحة">
                    <span className="block text-xs sm:text-sm font-bold text-text-primary font-cairo">
                        موضع الرقم في الصفحة
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                        {POSITION_OPTIONS.map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => setPosition(opt.value)}
                                className={`py-2.5 px-2 rounded-xl text-xs font-bold border cursor-pointer transition-all ${
                                    position === opt.value
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-base text-text-muted border-border-subtle hover:text-text-primary'
                                }`}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                <ToolInputRow label="صيغة الترقيم">
                    <ToolSelect value={format} onChange={(e) => setFormat(e.target.value)} title="صيغة الترقيم">
                        <option value="{n} / {total}">1 / 10</option>
                        <option value="{n}">1</option>
                        <option value="صفحة {n} من {total}">صفحة 1 من 10 (عربي)</option>
                        <option value="Page {n} of {total}">Page 1 of 10</option>
                    </ToolSelect>
                </ToolInputRow>

                <div className="grid grid-cols-3 gap-3">
                    <ToolInputRow label="البدء من صفحة">
                        <ToolInput
                            type="number"
                            min={1}
                            max={Math.max(1, pageCount)}
                            value={startPage}
                            onChange={(e) => setStartPage(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="أول رقم يظهر">
                        <ToolInput
                            type="number"
                            min={0}
                            value={startNumber}
                            onChange={(e) => setStartNumber(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="حجم الخط (pt)">
                        <ToolInput
                            type="number"
                            min={8}
                            max={24}
                            value={fontSize}
                            onChange={(e) => setFontSize(e.target.value)}
                            dir="ltr"
                        />
                    </ToolInputRow>
                </div>

                <ToolButton type="button" onClick={handleApply} disabled={!fileBytes || processing} className="w-full">
                    {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Hash className="w-4 h-4" />}
                    <span>{processing ? 'جاري الترقيم...' : 'إضافة أرقام الصفحات وتحميل PDF'}</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 3. PDF Cropper (pdf-crop — 4-side margins + bounds guard + visual overlay)
// ------------------------------------------------------------------
export function PDFCropper() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);
    const [firstPageDim, setFirstPageDim] = useState<{ width: number; height: number } | null>(null);
    const [firstThumbUrl, setFirstThumbUrl] = useState('');

    const [syncSides, setSyncSides] = useState(true);
    const [top, setTop] = useState(20);
    const [right, setRight] = useState(20);
    const [bottom, setBottom] = useState(20);
    const [left, setLeft] = useState(20);
    const [rangeStr, setRangeStr] = useState('');

    const [processing, setProcessing] = useState(false);
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; pageCount: number } | null>(null);
    const uploadSeqRef = useRef(0);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        const seq = ++uploadSeqRef.current;
        setResult(null);
        setFirstThumbUrl('');
        try {
            const info = await getPdfInfo(bytes);
            if (seq !== uploadSeqRef.current) return;
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
            if (info.pages[0]) {
                setFirstPageDim({
                    width: Math.round(info.pages[0].width),
                    height: Math.round(info.pages[0].height),
                });
            }
            renderPdfThumbnails(bytes, { maxWidth: 260, maxPages: 1 })
                .then((thumbs) => {
                    if (seq !== uploadSeqRef.current) return;
                    if (thumbs[0]) setFirstThumbUrl(thumbs[0].dataUrl);
                })
                .catch(() => {});
        } catch {
            if (seq === uploadSeqRef.current) {
                toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            }
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-crop', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown
        }
    };

    const setMarginSide = (side: 'top' | 'right' | 'bottom' | 'left', val: number) => {
        const safe = Math.max(0, Math.round(val) || 0);
        if (syncSides) {
            setTop(safe);
            setRight(safe);
            setBottom(safe);
            setLeft(safe);
        } else {
            if (side === 'top') setTop(safe);
            if (side === 'right') setRight(safe);
            if (side === 'bottom') setBottom(safe);
            if (side === 'left') setLeft(safe);
        }
    };

    const boundsError = useMemo(() => {
        if (!firstPageDim) return null;
        if (left + right >= firstPageDim.width) {
            return `مجموع الهامش الأيمن والأيسر (${left + right} pt) يجب أن يكون أقل من عرض الصفحة (${firstPageDim.width} pt)`;
        }
        if (top + bottom >= firstPageDim.height) {
            return `مجموع الهامش العلوي والسفلي (${top + bottom} pt) يجب أن يكون أقل من ارتفاع الصفحة (${firstPageDim.height} pt)`;
        }
        return null;
    }, [firstPageDim, top, right, bottom, left]);

    const handleCrop = async () => {
        if (!fileBytes || boundsError) return;
        setProcessing(true);
        try {
            const pageIndices = rangeStr.trim()
                ? parsePageRange(rangeStr, pageCount, { emptyMeansAll: false })
                : undefined;
            if (rangeStr.trim() && (!pageIndices || pageIndices.length === 0)) {
                toast.error('نطاق الصفحات غير صالح');
                return;
            }
            const outBytes = await cropPdfPages(fileBytes, { top, right, bottom, left }, pageIndices);
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            const filename = `cropped_${base}.pdf`;
            setResult({ bytes: outBytes, filename, pageCount });
            downloadUint8Array(outBytes, filename);
            toast.success('تم قص هوامش PDF بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل قص الصفحات');
        } finally {
            setProcessing(false);
        }
    };

    const overlayStyle = useMemo(() => {
        if (!firstPageDim) return null;
        return {
            top: `${Math.min(48, (top / firstPageDim.height) * 100)}%`,
            bottom: `${Math.min(48, (bottom / firstPageDim.height) * 100)}%`,
            left: `${Math.min(48, (left / firstPageDim.width) * 100)}%`,
            right: `${Math.min(48, (right / firstPageDim.width) * 100)}%`,
        };
    }, [firstPageDim, top, right, bottom, left]);

    return (
        <ToolShell
            results={
                <div className="space-y-4">
                    {firstPageDim ? (
                        <div className="space-y-2">
                            <div className="text-xs font-bold text-text-muted flex justify-between">
                                <span>معاينة إطار القص (الصفحة الأولى)</span>
                                <span className="font-mono">
                                    {firstPageDim.width} × {firstPageDim.height} pt
                                </span>
                            </div>
                            <div className="flex justify-center p-4 rounded-xl bg-surface-base border border-border-subtle">
                                <div className="relative inline-block bg-white border border-border-subtle shadow-sm overflow-hidden">
                                    {firstThumbUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={firstThumbUrl} alt="معاينة الصفحة الأولى" className="max-h-64 w-auto block" />
                                    ) : (
                                        <div className="w-40 h-56 flex items-center justify-center text-xs text-slate-400">
                                            صفحة 1
                                        </div>
                                    )}
                                    {overlayStyle && (
                                        <div
                                            style={overlayStyle}
                                            className="absolute border-2 border-dashed border-brand-primary bg-brand-primary/10 pointer-events-none transition-all"
                                        />
                                    )}
                                </div>
                            </div>
                        </div>
                    ) : null}

                    {result && (
                        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center space-y-3">
                            <div className="text-xs font-bold text-emerald-600">
                                تم قص الهوامش بنجاح ({formatBytes(result.bytes.byteLength)})
                            </div>
                            <ToolButton
                                type="button"
                                size="sm"
                                onClick={() => downloadUint8Array(result.bytes, result.filename)}
                                className="w-full"
                            >
                                <Download className="w-3.5 h-3.5" />
                                <span>تحميل الملف المقصوص مجدداً</span>
                            </ToolButton>
                            <PdfPipelineActionBar
                                bytes={result.bytes}
                                filename={result.filename}
                                pageCount={result.pageCount}
                                currentToolId="pdf-crop"
                                suggestedTargets={[
                                    'pdf-compress',
                                    'pdf-page-num',
                                    'pdf-sign',
                                    'pdf-rotate',
                                    'pdf-protect',
                                ]}
                            />
                        </div>
                    )}
                </div>
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لقص الهوامش"
                    sublabel="تحكم مستقل بالهوامش الأربعة (أعلى، يمين، أسفل، يسار) مع حماية من تجاوز الأبعاد"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        uploadSeqRef.current++;
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setFirstPageDim(null);
                        setFirstThumbUrl('');
                        setResult(null);
                    }}
                />

                <ToolCheckbox
                    label="توحيد الهوامش الأربعة بقيمة واحدة"
                    checked={syncSides}
                    onChange={(checked) => {
                        setSyncSides(checked);
                        if (checked) {
                            setRight(top);
                            setBottom(top);
                            setLeft(top);
                        }
                    }}
                />

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <ToolInputRow label="أعلى (pt)">
                        <ToolInput
                            type="number"
                            min={0}
                            value={top}
                            onChange={(e) => setMarginSide('top', Number(e.target.value))}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="يمين (pt)">
                        <ToolInput
                            type="number"
                            min={0}
                            value={right}
                            onChange={(e) => setMarginSide('right', Number(e.target.value))}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="أسفل (pt)">
                        <ToolInput
                            type="number"
                            min={0}
                            value={bottom}
                            onChange={(e) => setMarginSide('bottom', Number(e.target.value))}
                            dir="ltr"
                        />
                    </ToolInputRow>
                    <ToolInputRow label="يسار (pt)">
                        <ToolInput
                            type="number"
                            min={0}
                            value={left}
                            onChange={(e) => setMarginSide('left', Number(e.target.value))}
                            dir="ltr"
                        />
                    </ToolInputRow>
                </div>

                {boundsError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-xs font-bold">
                        {boundsError}
                    </div>
                )}

                <ToolInputRow label="نطاق الصفحات (اختياري — اتركه فارغاً لقص جميع الصفحات)">
                    <ToolInput
                        value={rangeStr}
                        onChange={(e) => setRangeStr(e.target.value)}
                        placeholder="مثال: 1-3, 5"
                        dir="ltr"
                        className="font-mono"
                    />
                </ToolInputRow>

                <ToolButton
                    type="button"
                    onClick={handleCrop}
                    disabled={!fileBytes || processing || Boolean(boundsError)}
                    className="w-full"
                >
                    {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crop className="w-4 h-4" />}
                    <span>{processing ? 'جاري القص...' : 'قص الهوامش وتحميل PDF'}</span>
                </ToolButton>
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 4. PDF Extract Text (pdf-extract-text — Local /pdfjs/ + UI Preview + Copy + UTF-8 BOM .txt)
// ------------------------------------------------------------------
export function PDFExtractText() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);

    const [mode, setMode] = useState<'all' | 'range'>('all');
    const [rangeStr, setRangeStr] = useState('1');
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [extracted, setExtracted] = useState<{ text: string; charCount: number; wordCount: number } | null>(null);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        setExtracted(null);
        try {
            const info = await getPdfInfo(bytes);
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
            setRangeStr('1');
        } catch {
            toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-extract-text', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown
        }
    };

    const handleExtract = async () => {
        if (!fileBytes) return;
        const pageIndices =
            mode === 'range' ? parsePageRange(rangeStr, pageCount, { emptyMeansAll: false }) : undefined;
        if (mode === 'range' && (!pageIndices || pageIndices.length === 0)) {
            toast.error('يرجى إدخال نطاق صفحات صالح');
            return;
        }

        setProgress({ done: 0, total: pageIndices?.length ?? pageCount });
        try {
            const res = await extractPdfTextClient(fileBytes, {
                pageIndices,
                onProgress: (done, total) => setProgress({ done, total }),
            });
            const words = res.fullText.trim() ? res.fullText.trim().split(/\s+/).length : 0;
            setExtracted({ text: res.fullText, charCount: res.charCount, wordCount: words });
            toast.success('تم استخراج النص من ملف PDF');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل استخراج النص من PDF');
        } finally {
            setProgress(null);
        }
    };

    const handleDownloadTxt = () => {
        if (!extracted) return;
        const base = fileName.replace(/\.pdf$/i, '') || 'extracted';
        downloadTextFile(UTF8_BOM + extracted.text, `${base}.txt`, 'text/plain;charset=utf-8');
        toast.success('تم تحميل ملف النص (UTF-8)');
    };

    return (
        <ToolShell
            results={
                extracted ? (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-text-primary">
                                {extracted.wordCount.toLocaleString()} كلمة • {extracted.charCount.toLocaleString()} حرف
                            </span>
                            <div className="flex gap-2">
                                <ToolButton
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => copyToClipboard(extracted.text, 'تم نسخ النص المستخرج')}
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    <span>نسخ</span>
                                </ToolButton>
                                <ToolButton type="button" size="sm" onClick={handleDownloadTxt}>
                                    <Download className="w-3.5 h-3.5" />
                                    <span>تحميل TXT</span>
                                </ToolButton>
                            </div>
                        </div>

                        {extracted.charCount < 20 && (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 text-xs flex items-start gap-2">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                    النص المستخرج قليل جداً — قد يكون هذا الملف ممسوحاً ضوئياً كصور (Scanned PDF) ولا يحتوي على طبقة نصية رقمية.
                                </span>
                            </div>
                        )}

                        <ToolTextarea
                            value={extracted.text}
                            readOnly
                            dir="auto"
                            className="min-h-[280px] text-xs leading-relaxed font-normal"
                        />
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لاستخراج النصوص"
                    sublabel="استخراج محلي كامل مع دعم الترميز العربي CMaps والنسخ المباشر"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                        setExtracted(null);
                    }}
                />

                {fileBytes && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                            <button
                                type="button"
                                onClick={() => setMode('all')}
                                className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                                    mode === 'all'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                كامل الملف ({pageCount} صفحة)
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('range')}
                                className={`py-2 px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                                    mode === 'range'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                صفحة أو نطاق محدد
                            </button>
                        </div>

                        {mode === 'range' && (
                            <ToolInputRow label={`نطاق الصفحات (من 1 إلى ${pageCount})`}>
                                <ToolInput
                                    value={rangeStr}
                                    onChange={(e) => setRangeStr(e.target.value)}
                                    placeholder="مثال: 1-3, 5"
                                    dir="ltr"
                                    className="font-mono"
                                />
                            </ToolInputRow>
                        )}

                        <ToolButton
                            type="button"
                            onClick={handleExtract}
                            disabled={Boolean(progress)}
                            className="w-full"
                        >
                            {progress ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>
                                        جاري استخراج صفحة {progress.done} من {progress.total}...
                                    </span>
                                </>
                            ) : (
                                <>
                                    <FileText className="w-4 h-4" />
                                    <span>استخراج النص الآن</span>
                                </>
                            )}
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}
