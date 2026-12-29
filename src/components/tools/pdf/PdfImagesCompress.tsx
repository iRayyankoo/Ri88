"use client";

import React, { useEffect, useRef, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect } from '../ToolUi';
import {
    compressPdfLossless,
    embedImagesToPdf,
    getPdfInfo,
    parsePageRange,
    type EmbedImagesOptions,
} from '@/lib/tools/pdf';
import {
    normalizeImageFileToPdfInput,
    rasterizePdfToJpegPages,
    renderPdfPagesToImages,
    type RenderedPdfImage,
} from '@/lib/tools/pdfClient';
import { usePipelineIncoming } from '@/context/PdfPipelineContext';
import {
    FileDropzone,
    LocalPrivacyBadge,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
    downloadUint8Array,
    formatBytes,
} from './shared';
import {
    ArrowLeft,
    ArrowRight,
    CheckCircle2,
    Download,
    FileImage,
    Loader2,
    Minimize2,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

// ------------------------------------------------------------------
// 1. Image to PDF (img-to-pdf)
// ------------------------------------------------------------------
interface NormalizedImageItem {
    id: string;
    name: string;
    size: number;
    width: number;
    height: number;
    mime: 'image/png' | 'image/jpeg';
    bytes: Uint8Array;
    previewUrl: string;
}

export function ImageToPDF() {
    const [images, setImages] = useState<NormalizedImageItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [building, setBuilding] = useState(false);
    const [pageSize, setPageSize] = useState<NonNullable<EmbedImagesOptions['pageSize']>>('a4');
    const [orientation, setOrientation] = useState<NonNullable<EmbedImagesOptions['orientation']>>('auto');
    const [margin, setMargin] = useState<number>(24);
    const [result, setResult] = useState<{ bytes: Uint8Array; filename: string; count: number } | null>(null);

    const previewUrlsRef = useRef<string[]>([]);

    useEffect(() => {
        previewUrlsRef.current = images.map((img) => img.previewUrl);
    }, [images]);

    useEffect(() => {
        return () => {
            previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        };
    }, []);

    const handleFiles = async (files: File[]) => {
        setLoading(true);
        const added: NormalizedImageItem[] = [];
        try {
            for (const file of files) {
                try {
                    const norm = await normalizeImageFileToPdfInput(file);
                    added.push({
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                        name: file.name,
                        size: file.size,
                        width: norm.width,
                        height: norm.height,
                        mime: norm.mime,
                        bytes: norm.bytes,
                        previewUrl: norm.previewUrl,
                    });
                } catch {
                    toast.error(`تعذر قراءة الصورة "${file.name}"`);
                }
            }
            if (added.length > 0) {
                setImages((prev) => [...prev, ...added]);
                setResult(null);
                toast.success(`تمت إضافة ${added.length} صورة`);
            }
        } finally {
            setLoading(false);
        }
    };

    const moveImage = (from: number, to: number) => {
        if (to < 0 || to >= images.length) return;
        setImages((prev) => {
            const copy = [...prev];
            const [item] = copy.splice(from, 1);
            copy.splice(to, 0, item);
            return copy;
        });
        setResult(null);
    };

    const removeImage = (id: string) => {
        setImages((prev) => {
            const found = prev.find((i) => i.id === id);
            if (found) URL.revokeObjectURL(found.previewUrl);
            return prev.filter((i) => i.id !== id);
        });
        setResult(null);
    };

    const handleBuild = async () => {
        if (images.length === 0) {
            toast.error('يرجى إضافة صورة واحدة على الأقل');
            return;
        }
        setBuilding(true);
        try {
            const pdfBytes = await embedImagesToPdf(
                images.map((img) => ({ bytes: img.bytes, mime: img.mime })),
                { pageSize, orientation, margin: pageSize === 'fit' ? 0 : margin }
            );
            const filename = 'images-ri88.pdf';
            setResult({ bytes: pdfBytes, filename, count: images.length });
            downloadUint8Array(pdfBytes, filename);
            toast.success('تم تحويل الصور إلى PDF بنجاح');
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل تحويل الصور إلى PDF');
        } finally {
            setBuilding(false);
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
                            <div className="text-base font-black text-text-primary">تم إنشاء ملف PDF بنجاح!</div>
                            <div className="text-xs text-text-muted mt-1">
                                {result.count} صفحات • {formatBytes(result.bytes.byteLength)}
                            </div>
                        </div>
                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-4 h-4" />
                            <span>تحميل ملف PDF مجدداً</span>
                        </ToolButton>
                        <PdfPipelineActionBar
                            bytes={result.bytes}
                            filename={result.filename}
                            pageCount={result.count}
                            currentToolId="img-to-pdf"
                            suggestedTargets={[
                                'pdf-compress',
                                'pdf-merge',
                                'pdf-page-num',
                                'pdf-sign',
                                'pdf-protect',
                            ]}
                        />
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />

                <FileDropzone
                    accept="image/*"
                    multiple
                    label="اختر أو اسحب الصور (PNG, JPG, WebP, GIF, BMP, SVG)"
                    sublabel="يتم تحويل WebP والصور الحديثة تلقائياً بدقة عالية دون فقدان"
                    onFiles={handleFiles}
                />

                {loading && (
                    <div className="flex items-center gap-2 text-xs font-bold text-brand-primary">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري تجهيز الصور...</span>
                    </div>
                )}

                {images.length > 0 && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <ToolInputRow label="حجم الصفحة">
                                <ToolSelect
                                    value={pageSize}
                                    onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter' | 'fit')}
                                    title="حجم الصفحة"
                                >
                                    <option value="a4">A4 قياسي</option>
                                    <option value="letter">Letter أمريكي</option>
                                    <option value="fit">مناسب لحجم الصورة (Fit)</option>
                                </ToolSelect>
                            </ToolInputRow>

                            <ToolInputRow label="اتجاه الصفحة">
                                <ToolSelect
                                    value={orientation}
                                    onChange={(e) =>
                                        setOrientation(e.target.value as 'auto' | 'portrait' | 'landscape')
                                    }
                                    disabled={pageSize === 'fit'}
                                    title="اتجاه الصفحة"
                                >
                                    <option value="auto">تلقائي حسب الصورة</option>
                                    <option value="portrait">عمودي (Portrait)</option>
                                    <option value="landscape">أفقي (Landscape)</option>
                                </ToolSelect>
                            </ToolInputRow>

                            <ToolInputRow label="الهامش (نقطة)">
                                <ToolSelect
                                    value={String(margin)}
                                    onChange={(e) => setMargin(Number(e.target.value))}
                                    disabled={pageSize === 'fit'}
                                    title="الهامش"
                                >
                                    <option value="0">بدون هامش (0 pt)</option>
                                    <option value="16">ضيق (16 pt)</option>
                                    <option value="24">متوسط (24 pt)</option>
                                    <option value="40">واسع (40 pt)</option>
                                </ToolSelect>
                            </ToolInputRow>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-72 overflow-y-auto p-1">
                            {images.map((img, idx) => (
                                <div
                                    key={img.id}
                                    className="p-2 rounded-xl bg-surface-base border border-border-subtle space-y-2"
                                >
                                    <div className="h-28 rounded-lg bg-white border border-border-subtle overflow-hidden flex items-center justify-center">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={img.previewUrl}
                                            alt={img.name}
                                            className="max-h-full max-w-full object-contain"
                                        />
                                    </div>
                                    <div className="text-[11px] font-bold text-text-primary truncate">{img.name}</div>
                                    <div className="text-[10px] text-text-muted">
                                        {img.width}×{img.height} • {formatBytes(img.size)}
                                    </div>
                                    <div className="grid grid-cols-3 gap-1">
                                        <button
                                            type="button"
                                            onClick={() => moveImage(idx, idx - 1)}
                                            disabled={idx === 0}
                                            title="تقديم"
                                            className="py-1 rounded bg-surface-raised border border-border-subtle text-text-primary disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                        >
                                            <ArrowRight className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => moveImage(idx, idx + 1)}
                                            disabled={idx === images.length - 1}
                                            title="تأخير"
                                            className="py-1 rounded bg-surface-raised border border-border-subtle text-text-primary disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                        >
                                            <ArrowLeft className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeImage(img.id)}
                                            title="حذف"
                                            className="py-1 rounded bg-red-500/10 border border-red-500/25 text-red-600 flex items-center justify-center cursor-pointer"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <ToolButton type="button" onClick={handleBuild} disabled={building} className="w-full">
                            {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileImage className="w-4 h-4" />}
                            <span>{building ? 'جاري التحويل...' : `إنشاء ملف PDF من ${images.length} صورة`}</span>
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 2. PDF to Images (pdf-to-img)
// ------------------------------------------------------------------
export function PDFToImages() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);
    const [format, setFormat] = useState<'image/png' | 'image/jpeg' | 'image/webp'>('image/png');
    const [scale, setScale] = useState<number>(2);
    const [quality, setQuality] = useState<number>(0.9);
    const [rangeStr, setRangeStr] = useState('');
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [rendered, setRendered] = useState<RenderedPdfImage[]>([]);

    const previewUrlsRef = useRef<string[]>([]);

    const clearRendered = () => {
        previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        previewUrlsRef.current = [];
        setRendered([]);
    };

    useEffect(() => {
        previewUrlsRef.current = rendered.map((r) => r.previewUrl);
    }, [rendered]);

    useEffect(() => {
        return () => {
            previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
        };
    }, []);

    const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
        clearRendered();
        try {
            const info = await getPdfInfo(bytes);
            setFileName(name);
            setFileBytes(bytes);
            setPageCount(info.pageCount);
            setRangeStr('');
        } catch {
            toast.error('تعذر قراءة ملف PDF — تأكد أن الملف سليم وغير مشفّر');
            throw new Error('INVALID_PDF');
        }
    };

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-to-img', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown in loadPdfBytes
        }
    };

    const handleConvert = async () => {
        if (!fileBytes) return;
        clearRendered();
        const pageNumbers = rangeStr.trim()
            ? parsePageRange(rangeStr, pageCount, { emptyMeansAll: false }).map((i) => i + 1)
            : undefined;
        if (rangeStr.trim() && (!pageNumbers || pageNumbers.length === 0)) {
            toast.error('نطاق الصفحات المحدد غير صالح');
            return;
        }

        setProgress({ done: 0, total: pageNumbers?.length ?? pageCount });
        try {
            const imgs = await renderPdfPagesToImages(fileBytes, {
                format,
                scale,
                quality,
                pageNumbers,
                onProgress: (done, total) => setProgress({ done, total }),
            });
            setRendered(imgs);
            toast.success(`تم تحويل ${imgs.length} صفحة إلى صور بنجاح`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل تحويل PDF إلى صور');
        } finally {
            setProgress(null);
        }
    };

    const downloadAll = async () => {
        const base = fileName.replace(/\.pdf$/i, '') || 'page';
        for (const item of rendered) {
            downloadUint8Array(item.bytes, `${base}_p${item.pageNumber}.${item.extension}`, format);
            await new Promise((r) => setTimeout(r, 180));
        }
        toast.success('تم بدء تحميل جميع الصور');
    };

    return (
        <ToolShell
            results={
                rendered.length > 0 ? (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-text-primary">
                                {rendered.length} صورة جاهزة للتحميل
                            </span>
                            <ToolButton type="button" size="sm" onClick={downloadAll}>
                                <Download className="w-3.5 h-3.5" />
                                <span>تحميل الكل</span>
                            </ToolButton>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto p-1">
                            {rendered.map((item) => (
                                <div
                                    key={item.pageNumber}
                                    className="p-2.5 rounded-xl bg-surface-base border border-border-subtle space-y-2"
                                >
                                    <div className="h-36 rounded-lg bg-white border border-border-subtle overflow-hidden flex items-center justify-center">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={item.previewUrl}
                                            alt={`صفحة ${item.pageNumber}`}
                                            className="max-h-full max-w-full object-contain"
                                        />
                                    </div>
                                    <div className="flex items-center justify-between text-[11px]">
                                        <span className="font-bold text-text-primary">صفحة {item.pageNumber}</span>
                                        <span className="text-text-muted font-mono">
                                            {item.width}×{item.height} • {formatBytes(item.bytes.byteLength)}
                                        </span>
                                    </div>
                                    <ToolButton
                                        type="button"
                                        size="sm"
                                        variant="secondary"
                                        onClick={() =>
                                            downloadUint8Array(
                                                item.bytes,
                                                `${fileName.replace(/\.pdf$/i, '') || 'page'}_p${item.pageNumber}.${item.extension}`,
                                                format
                                            )
                                        }
                                        className="w-full"
                                    >
                                        <Download className="w-3.5 h-3.5" />
                                        <span>تحميل {item.extension.toUpperCase()}</span>
                                    </ToolButton>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : null
            }
        >
            <div className="space-y-5">
                <LocalPrivacyBadge />
                <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لتحويله إلى صور"
                    sublabel="يتم التصيير محلياً بصيغة PNG أو JPG أو WebP بدقة تختارها"
                    onFiles={handleUpload}
                    selectedSummary={
                        fileBytes ? { name: fileName, size: fileBytes.byteLength, pages: pageCount } : null
                    }
                    onClear={() => {
                        clearRendered();
                        setFileBytes(null);
                        setFileName('');
                        setPageCount(0);
                    }}
                />

                {fileBytes && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <ToolInputRow label="صيغة الصور">
                                <ToolSelect
                                    value={format}
                                    onChange={(e) =>
                                        setFormat(e.target.value as 'image/png' | 'image/jpeg' | 'image/webp')
                                    }
                                    title="صيغة الصور"
                                >
                                    <option value="image/png">PNG (دقة عالية بدون فقدان)</option>
                                    <option value="image/jpeg">JPG (حجم أصغر)</option>
                                    <option value="image/webp">WebP (الأفضل للويب)</option>
                                </ToolSelect>
                            </ToolInputRow>

                            <ToolInputRow label="دقة التحويل (DPI Scale)">
                                <ToolSelect
                                    value={String(scale)}
                                    onChange={(e) => setScale(Number(e.target.value))}
                                    title="دقة التحويل"
                                >
                                    <option value="1">1× (سريع — 72 DPI)</option>
                                    <option value="1.5">1.5× (متوازن — 108 DPI)</option>
                                    <option value="2">2× (عالي الدقة — 144 DPI)</option>
                                    <option value="3">3× (فائق الدقة — 216 DPI)</option>
                                </ToolSelect>
                            </ToolInputRow>
                        </div>

                        {format !== 'image/png' && (
                            <ToolInputRow label={`جودة الضغط (${Math.round(quality * 100)}%)`}>
                                <input
                                    type="range"
                                    min={60}
                                    max={100}
                                    value={Math.round(quality * 100)}
                                    onChange={(e) => setQuality(Number(e.target.value) / 100)}
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>
                        )}

                        <ToolInputRow label={`نطاق الصفحات (اختياري — اتركه فارغاً لكل الصفحات 1-${pageCount})`}>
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
                            onClick={handleConvert}
                            disabled={Boolean(progress)}
                            className="w-full"
                        >
                            {progress ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>
                                        جاري تحويل صفحة {progress.done} من {progress.total}...
                                    </span>
                                </>
                            ) : (
                                <>
                                    <FileImage className="w-4 h-4" />
                                    <span>تحويل الصفحات إلى صور</span>
                                </>
                            )}
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}

// ------------------------------------------------------------------
// 3. PDF Compressor (pdf-compress)
// ------------------------------------------------------------------
type RasterPreset = 'high' | 'medium' | 'web';

const RASTER_PRESETS: Record<RasterPreset, { label: string; desc: string; scale: number; quality: number }> = {
    high: { label: 'جودة عالية (High)', desc: 'دقة 1.5× وجودة JPEG 82%', scale: 1.5, quality: 0.82 },
    medium: { label: 'متوازن (Medium — موصى به)', desc: 'دقة 1.2× وجودة JPEG 65%', scale: 1.2, quality: 0.65 },
    web: { label: 'حجم أصغر للويب (Web)', desc: 'دقة 0.95× وجودة JPEG 48%', scale: 0.95, quality: 0.48 },
};

export function PDFCompressor() {
    const [fileName, setFileName] = useState('');
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [pageCount, setPageCount] = useState(0);
    const [mode, setMode] = useState<'lossless' | 'raster'>('lossless');
    const [stripMetadata, setStripMetadata] = useState(true);
    const [preset, setPreset] = useState<RasterPreset>('medium');
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
    const [compressing, setCompressing] = useState(false);

    const [result, setResult] = useState<{
        bytes: Uint8Array;
        filename: string;
        pageCount: number;
        originalSize: number;
        compressedSize: number;
        savedBytes: number;
        savedPercent: number;
    } | null>(null);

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

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-compress', (incoming) =>
        loadPdfBytes(incoming.bytes, incoming.filename)
    );

    const handleUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            await loadPdfBytes(bytes, file.name);
        } catch {
            // Toast already shown in loadPdfBytes
        }
    };

    const handleCompress = async () => {
        if (!fileBytes) return;
        setCompressing(true);
        setResult(null);
        try {
            const base = fileName.replace(/\.pdf$/i, '') || 'document';
            const filename = `compressed_${base}.pdf`;

            if (mode === 'lossless') {
                const res = await compressPdfLossless(fileBytes, { stripMetadata });
                setResult({ ...res, filename, pageCount });
                downloadUint8Array(res.bytes, filename);
                toast.success('تم تحسين وضغط بنية PDF بنجاح');
            } else {
                const cfg = RASTER_PRESETS[preset];
                setProgress({ done: 0, total: pageCount });
                const jpegPages = await rasterizePdfToJpegPages(fileBytes, {
                    scale: cfg.scale,
                    quality: cfg.quality,
                    onProgress: (done, total) => setProgress({ done, total }),
                });
                const compressedBytes = await embedImagesToPdf(jpegPages, { pageSize: 'fit' });
                const originalSize = fileBytes.byteLength;
                const compressedSize = compressedBytes.byteLength;
                const savedBytes = originalSize - compressedSize;
                const savedPercent =
                    originalSize > 0 ? Math.round((savedBytes / originalSize) * 1000) / 10 : 0;

                setResult({
                    bytes: compressedBytes,
                    filename,
                    pageCount: jpegPages.length,
                    originalSize,
                    compressedSize,
                    savedBytes,
                    savedPercent,
                });
                downloadUint8Array(compressedBytes, filename);
                toast.success('تم ضغط صفحات PDF بنجاح');
            }
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'فشل ضغط ملف PDF');
        } finally {
            setCompressing(false);
            setProgress(null);
        }
    };

    return (
        <ToolShell
            results={
                result ? (
                    <div className="space-y-4">
                        <div className="p-4 rounded-2xl bg-surface-base border border-border-subtle text-center space-y-2">
                            <div className="text-xs font-bold text-text-muted">نتيجة الضغط</div>
                            <div
                                className={`text-3xl font-black font-mono ${
                                    result.savedBytes > 0 ? 'text-emerald-600' : 'text-amber-600'
                                }`}
                            >
                                {result.savedBytes > 0
                                    ? `-${result.savedPercent}%`
                                    : 'الملف مضغوط مسبقاً'}
                            </div>
                            <div className="grid grid-cols-2 gap-2 pt-2 text-xs">
                                <div className="p-2.5 rounded-xl bg-surface-raised border border-border-subtle">
                                    <div className="text-text-muted">قبل الضغط</div>
                                    <div className="font-mono font-bold text-text-primary mt-0.5">
                                        {formatBytes(result.originalSize)}
                                    </div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-surface-raised border border-border-subtle">
                                    <div className="text-text-muted">بعد الضغط</div>
                                    <div className="font-mono font-bold text-brand-primary mt-0.5">
                                        {formatBytes(result.compressedSize)}
                                    </div>
                                </div>
                            </div>
                            {result.savedBytes <= 0 && mode === 'lossless' && (
                                <div className="text-[11px] text-amber-600 font-semibold pt-1">
                                    هذا الملف مضغوط هيكلياً بالفعل — جرّب وضع &quot;إعادة ضغط الصور والصفحات&quot; لتقليل الحجم أكثر.
                                </div>
                            )}
                        </div>

                        <ToolButton
                            type="button"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-4 h-4" />
                            <span>تحميل الملف المضغوط مجدداً</span>
                        </ToolButton>
                        <PdfPipelineActionBar
                            bytes={result.bytes}
                            filename={result.filename}
                            pageCount={result.pageCount}
                            currentToolId="pdf-compress"
                            suggestedTargets={[
                                'pdf-protect',
                                'pdf-sign',
                                'pdf-watermark',
                                'pdf-split',
                                'pdf-metadata',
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
                    label="اختر أو اسحب ملف PDF للضغط"
                    sublabel="ضغط هيكلي بدون فقدان أو إعادة ضغط ذكية للصور"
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

                {fileBytes && (
                    <div className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <button
                                type="button"
                                onClick={() => setMode('lossless')}
                                className={`p-3.5 rounded-xl border text-right cursor-pointer transition-all ${
                                    mode === 'lossless'
                                        ? 'border-brand-primary bg-brand-primary/10'
                                        : 'border-border-subtle bg-surface-base'
                                }`}
                            >
                                <div className="text-xs font-black text-text-primary">
                                    ضغط هيكلي بدون فقدان (Lossless)
                                </div>
                                <div className="text-[11px] text-text-muted mt-1">
                                    يحافظ على النصوص قابلة للتحديد ويضغط الكائنات ويزيل البيانات الزائدة.
                                </div>
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('raster')}
                                className={`p-3.5 rounded-xl border text-right cursor-pointer transition-all ${
                                    mode === 'raster'
                                        ? 'border-brand-primary bg-brand-primary/10'
                                        : 'border-border-subtle bg-surface-base'
                                }`}
                            >
                                <div className="text-xs font-black text-text-primary">
                                    إعادة ضغط الصور والصفحات (Rasterize)
                                </div>
                                <div className="text-[11px] text-text-muted mt-1">
                                    يقلل الحجم بقوة للملفات الممسوحة ضوئياً والملفات الثقيلة بالصور.
                                </div>
                            </button>
                        </div>

                        {mode === 'lossless' ? (
                            <ToolCheckbox
                                label="إزالة البيانات الوصفية (Metadata) غير الضرورية لتقليل الحجم"
                                checked={stripMetadata}
                                onChange={setStripMetadata}
                            />
                        ) : (
                            <div className="space-y-2 text-right" role="group" aria-label="مستوى الضغط">
                                <span className="block text-xs sm:text-sm font-bold text-text-primary font-cairo">
                                    مستوى الضغط
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                    {(Object.keys(RASTER_PRESETS) as RasterPreset[]).map((key) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => setPreset(key)}
                                            className={`p-3 rounded-xl border text-right cursor-pointer transition-all ${
                                                preset === key
                                                    ? 'border-brand-primary bg-brand-primary/10'
                                                    : 'border-border-subtle bg-surface-base'
                                            }`}
                                        >
                                            <div className="text-xs font-bold text-text-primary">
                                                {RASTER_PRESETS[key].label}
                                            </div>
                                            <div className="text-[10px] text-text-muted mt-0.5">
                                                {RASTER_PRESETS[key].desc}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <ToolButton
                            type="button"
                            onClick={handleCompress}
                            disabled={compressing}
                            className="w-full"
                        >
                            {compressing ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    <span>
                                        {progress
                                            ? `جاري ضغط صفحة ${progress.done} من ${progress.total}...`
                                            : 'جاري الضغط...'}
                                    </span>
                                </>
                            ) : (
                                <>
                                    <Minimize2 className="w-4 h-4" />
                                    <span>ضغط ملف PDF الآن</span>
                                </>
                            )}
                        </ToolButton>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}
