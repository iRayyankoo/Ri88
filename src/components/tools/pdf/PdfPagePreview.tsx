"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, FileText, Loader2, ZoomIn, ZoomOut } from 'lucide-react';
import { loadPdfJsDocument, type PdfJsDocumentProxy } from '@/lib/tools/pdfClient';
import { LocalPrivacyBadge } from './shared';

export interface PdfPagePreviewDimensions {
    widthPx: number;
    heightPx: number;
    widthPt: number;
    heightPt: number;
}

export interface PdfPagePreviewProps {
    bytes: Uint8Array | null;
    pageNumber: number;
    totalPages: number;
    onPageChange: (page: number) => void;
    renderOverlay?: (dims: PdfPagePreviewDimensions) => React.ReactNode;
    maxWidth?: number;
    password?: string;
    showPrivacyBadge?: boolean;
    className?: string;
}

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.0;
const ZOOM_STEP = 0.25;

function isRenderCancelledError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
    return name === 'RenderingCancelledException';
}

function formatPreviewError(err: unknown): string {
    if (err && typeof err === 'object') {
        const name = 'name' in err ? String((err as { name?: unknown }).name) : '';
        if (name === 'PasswordException') {
            return 'الملف محمي بكلمة مرور ولا يمكن معاينته قبل فك القفل';
        }
    }
    return 'تعذر عرض صفحة PDF — تأكد من سلامة الملف وحاول مجدداً';
}

export function PdfPagePreview({
    bytes,
    pageNumber,
    totalPages,
    onPageChange,
    renderOverlay,
    maxWidth = 640,
    password,
    showPrivacyBadge = false,
    className = '',
}: PdfPagePreviewProps) {
    const stageContainerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const activeDocRef = useRef<PdfJsDocumentProxy | null>(null);
    const activeRenderTaskRef = useRef<import('pdfjs-dist').RenderTask | null>(null);

    const setCanvasRef = useCallback((el: HTMLCanvasElement | null) => {
        const prev = canvasRef.current;
        if (prev && prev !== el) {
            prev.width = 0;
            prev.height = 0;
        }
        canvasRef.current = el;
    }, []);

    const hasBytes = Boolean(bytes && bytes.length > 0);

    const [pdfDoc, setPdfDoc] = useState<PdfJsDocumentProxy | null>(null);
    const [docLoading, setDocLoading] = useState(false);
    const [pageRendering, setPageRendering] = useState(false);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [dims, setDims] = useState<PdfPagePreviewDimensions | null>(null);
    const [zoom, setZoom] = useState<number>(1);
    const [containerWidth, setContainerWidth] = useState<number>(maxWidth);

    // Measure available horizontal space so mobile viewports never overflow
    useEffect(() => {
        const el = stageContainerRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return;

        const updateWidth = () => {
            const inner = Math.max(220, Math.floor(el.clientWidth - 24));
            setContainerWidth((prev) => (Math.abs(prev - inner) >= 2 ? inner : prev));
        };

        updateWidth();
        const observer = new ResizeObserver(updateWidth);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    // Effect 1: Load & cache PDFDocumentProxy whenever bytes or password changes
    useEffect(() => {
        let cancelled = false;
        let loadedDoc: PdfJsDocumentProxy | null = null;

        // Synchronously invalidate prior active doc ref before microtask runs
        // so Effect 2 in the same commit never touches a destroyed document.
        activeDocRef.current = null;

        void Promise.resolve().then(async () => {
            if (cancelled) return;

            if (!hasBytes || !bytes) {
                setPdfDoc(null);
                setDims(null);
                setErrorMessage(null);
                setDocLoading(false);
                return;
            }

            setPdfDoc(null);
            setDocLoading(true);
            setErrorMessage(null);

            try {
                const doc = await loadPdfJsDocument(bytes, password !== undefined ? { password } : undefined);
                if (cancelled) {
                    void doc.destroy();
                    return;
                }
                loadedDoc = doc;
                activeDocRef.current = doc;
                setErrorMessage(null);
                setPdfDoc(doc);
                setDocLoading(false);
            } catch (err) {
                if (cancelled) return;
                activeDocRef.current = null;
                setPdfDoc(null);
                setDims(null);
                setErrorMessage(formatPreviewError(err));
                setDocLoading(false);
            }
        });

        return () => {
            cancelled = true;
            activeDocRef.current = null;
            if (activeRenderTaskRef.current) {
                try {
                    activeRenderTaskRef.current.cancel();
                } catch {
                    // ignore cancellation cleanup error
                }
                activeRenderTaskRef.current = null;
            }
            if (loadedDoc) {
                void loadedDoc.destroy();
            }
        };
    }, [bytes, hasBytes, password]);

    const effectiveTotalPages = hasBytes ? (pdfDoc?.numPages ?? totalPages) : 0;
    const safePageNumber =
        effectiveTotalPages > 0
            ? Math.max(1, Math.min(effectiveTotalPages, Math.floor(pageNumber) || 1))
            : 1;

    // Effect 2: Render active page to HiDPI canvas with RenderTask cancellation
    useEffect(() => {
        if (!pdfDoc || activeDocRef.current !== pdfDoc) return;

        let cancelled = false;
        let currentRenderTask: import('pdfjs-dist').RenderTask | null = null;
        const canvas = canvasRef.current;

        void Promise.resolve().then(async () => {
            if (cancelled || !canvas || !pdfDoc || activeDocRef.current !== pdfDoc) return;

            if (activeRenderTaskRef.current) {
                try {
                    activeRenderTaskRef.current.cancel();
                } catch {
                    // ignore
                }
                activeRenderTaskRef.current = null;
            }

            setPageRendering(true);
            setErrorMessage(null);

            let page: import('pdfjs-dist').PDFPageProxy | null = null;
            try {
                page = await pdfDoc.getPage(safePageNumber);
                if (cancelled || activeDocRef.current !== pdfDoc) return;

                const baseViewport = page.getViewport({ scale: 1 });
                const widthPt = Math.max(1, baseViewport.width);
                const heightPt = Math.max(1, baseViewport.height);
                const availableWidth = Math.max(200, Math.min(maxWidth, containerWidth));
                const fitScale = availableWidth / widthPt;
                const cssScale = fitScale * zoom;

                const widthPx = Math.max(1, Math.round(widthPt * cssScale));
                const heightPx = Math.max(1, Math.round(heightPt * cssScale));
                const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2.5);

                canvas.width = Math.max(1, Math.round(widthPx * dpr));
                canvas.height = Math.max(1, Math.round(heightPx * dpr));
                canvas.style.width = `${widthPx}px`;
                canvas.style.height = `${heightPx}px`;

                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    throw new Error('تعذر تهيئة سياق الرسم للمعاينة');
                }

                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                const renderViewport = page.getViewport({ scale: cssScale * dpr });
                const renderTask = page.render({
                    canvasContext: ctx,
                    viewport: renderViewport,
                });
                currentRenderTask = renderTask;
                activeRenderTaskRef.current = renderTask;

                await renderTask.promise;
                if (cancelled || activeDocRef.current !== pdfDoc) return;

                setDims({ widthPx, heightPx, widthPt, heightPt });
                setPageRendering(false);
            } catch (err) {
                if (cancelled || activeDocRef.current !== pdfDoc || isRenderCancelledError(err)) return;
                setErrorMessage(formatPreviewError(err));
                setPageRendering(false);
            } finally {
                if (currentRenderTask && activeRenderTaskRef.current === currentRenderTask) {
                    activeRenderTaskRef.current = null;
                }
                if (page) {
                    try {
                        page.cleanup();
                    } catch {
                        // ignore cleanup errors
                    }
                }
            }
        });

        return () => {
            cancelled = true;
            if (currentRenderTask) {
                try {
                    currentRenderTask.cancel();
                } catch {
                    // ignore
                }
                if (activeRenderTaskRef.current === currentRenderTask) {
                    activeRenderTaskRef.current = null;
                }
            } else if (activeRenderTaskRef.current) {
                try {
                    activeRenderTaskRef.current.cancel();
                } catch {
                    // ignore
                }
                activeRenderTaskRef.current = null;
            }
        };
    }, [pdfDoc, safePageNumber, maxWidth, containerWidth, zoom]);

    const isLoading = docLoading || pageRendering;
    const canPrev = safePageNumber > 1;
    const canNext = effectiveTotalPages > 0 && safePageNumber < effectiveTotalPages;

    return (
        <div
            className={`rounded-2xl bg-surface-raised border border-border-subtle shadow-sm overflow-hidden ${className}`}
            dir="rtl"
            data-testid="pdf-page-preview"
        >
            {/* Controls Bar */}
            <div className="px-3.5 py-2.5 border-b border-border-subtle bg-surface-base/70 flex flex-wrap items-center justify-between gap-2">
                {/* RTL Page Switcher: ChevronRight = Previous, ChevronLeft = Next */}
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => canPrev && onPageChange(safePageNumber - 1)}
                        disabled={!canPrev || !hasBytes}
                        aria-label="الصفحة السابقة"
                        className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary hover:border-brand-primary/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <span
                        className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold font-cairo text-text-primary"
                        aria-live="polite"
                    >
                        {effectiveTotalPages > 0 ? `صفحة ${safePageNumber} من ${effectiveTotalPages}` : 'لا توجد صفحات'}
                    </span>
                    <button
                        type="button"
                        onClick={() => canNext && onPageChange(safePageNumber + 1)}
                        disabled={!canNext || !hasBytes}
                        aria-label="الصفحة التالية"
                        className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary hover:border-brand-primary/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>

                {/* Zoom Controls */}
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setZoom((z) => Math.max(MIN_ZOOM, Math.round((z - ZOOM_STEP) * 100) / 100))}
                        disabled={!hasBytes || zoom <= MIN_ZOOM}
                        aria-label="تصغير المعاينة"
                        className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary hover:border-brand-primary/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                        <ZoomOut className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setZoom(1)}
                        disabled={!hasBytes}
                        title="إعادة التكبير للملاءمة"
                        className="px-2.5 py-1 rounded-lg border border-border-subtle bg-surface-raised text-xs font-mono font-bold text-text-secondary hover:border-brand-primary/50 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                        {Math.round(zoom * 100)}%
                    </button>
                    <button
                        type="button"
                        onClick={() => setZoom((z) => Math.min(MAX_ZOOM, Math.round((z + ZOOM_STEP) * 100) / 100))}
                        disabled={!hasBytes || zoom >= MAX_ZOOM}
                        aria-label="تكبير المعاينة"
                        className="p-1.5 rounded-lg border border-border-subtle bg-surface-raised text-text-primary hover:border-brand-primary/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                        <ZoomIn className="w-4 h-4" aria-hidden="true" />
                    </button>
                </div>
            </div>

            {/* Stage */}
            <div
                ref={stageContainerRef}
                className="relative p-3 sm:p-4 bg-surface-inset/50 overflow-auto min-h-[260px] flex flex-col items-center justify-center"
            >
                {!hasBytes ? (
                    <div className="w-full max-w-md py-12 px-6 rounded-2xl border-2 border-dashed border-border-strong text-center space-y-2">
                        <div className="w-11 h-11 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto">
                            <FileText className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <p className="text-sm font-bold font-cairo text-text-primary">
                            ارفع ملف PDF لمعاينة الصفحات
                        </p>
                        <p className="text-xs text-text-muted font-cairo">
                            تُعرض الصفحات محلياً داخل متصفحك بدقة عالية
                        </p>
                    </div>
                ) : (
                    <>
                        {errorMessage && (
                            <div
                                role="alert"
                                className="w-full max-w-md p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 flex items-start gap-2.5 text-xs font-bold font-cairo"
                            >
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{errorMessage}</span>
                            </div>
                        )}
                        <div
                            className={`relative inline-block bg-white shadow-md border border-border-subtle select-none ${
                                errorMessage ? 'hidden' : ''
                            }`}
                            dir="ltr"
                            style={
                                dims
                                    ? { width: dims.widthPx, height: dims.heightPx }
                                    : { minWidth: 220, minHeight: 280 }
                            }
                        >
                            <canvas ref={setCanvasRef} className="block max-w-none" />

                            {dims && (
                                <div
                                    className="absolute inset-0"
                                    data-testid="pdf-page-overlay"
                                >
                                    {renderOverlay?.(dims)}
                                </div>
                            )}

                            {isLoading && (
                                <div
                                    className="absolute inset-0 bg-surface-base/65 backdrop-blur-[1px] flex flex-col items-center justify-center gap-2 z-20"
                                    dir="rtl"
                                >
                                    <Loader2 className="w-6 h-6 text-brand-primary animate-spin" aria-hidden="true" />
                                    <span className="text-xs font-bold font-cairo text-text-primary">
                                        جاري تحميل المعاينة...
                                    </span>
                                </div>
                            )}
                        </div>
                    </>
                )}

                {showPrivacyBadge && (
                    <div className="mt-3">
                        <LocalPrivacyBadge />
                    </div>
                )}
            </div>
        </div>
    );
}
