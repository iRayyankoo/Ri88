"use client";

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    Download,
    Eraser,
    Eye,
    Loader2,
    Paintbrush,
    Pipette,
    Redo2,
    RotateCcw,
    ShieldCheck,
    Sparkles,
    Trash2,
    Undo2,
    Wand2,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ImageDropzone } from './ImageDropzone';
import { ToolButton } from '../ToolUi';
import {
    buildOutputFilename,
    calculateDimensions,
    formatFileSize,
    type ImageOutputFormat,
} from '@/lib/tools/media';
import {
    applyBrushStrokeInPlace,
    chromaKeyRemove,
    compositeWithBackground,
    computeAlphaMaskStats,
    createMaskHistory,
    featherAlphaMask,
    hexToRgb,
    magicWandFloodFill,
    pushMaskHistory,
    redoMaskHistory,
    rgbToHex,
    sampleRgbaColor,
    undoMaskHistory,
    type AlphaMaskStats,
    type BgReplacement,
    type BrushMode,
    type MaskHistoryState,
} from '@/lib/tools/bgRemove';
import type { BgRemoveAiProgress } from '@/lib/tools/bgRemoveOnnx';

type ActiveCanvasTool = BrushMode | 'wand-pick';
type BgChoiceKind = 'transparent' | 'solid' | 'gradient';
type InstantFallbackMode = 'wand' | 'chroma';

interface LoadedSourceImage {
    fileName: string;
    originalWidth: number;
    originalHeight: number;
    workWidth: number;
    workHeight: number;
    rgba: Uint8ClampedArray;
}

const GRADIENT_BG_PRESETS: ReadonlyArray<{
    id: string;
    labelAr: string;
    from: string;
    to: string;
    angleDeg: number;
}> = [
    { id: 'studio-soft', labelAr: 'استوديو ناعم', from: '#F8FAFC', to: '#CBD5E1', angleDeg: 135 },
    { id: 'sunset', labelAr: 'غروب دافئ', from: '#FF6B6B', to: '#FEC89A', angleDeg: 135 },
    { id: 'ocean', labelAr: 'محيط هادئ', from: '#0284C7', to: '#1E3A8A', angleDeg: 135 },
    { id: 'emerald', labelAr: 'زمردي', from: '#0D9488', to: '#10B981', angleDeg: 135 },
];

const SOLID_BG_SWATCHES = ['#FFFFFF', '#0F172A', '#24B1B1', '#F8FAFC', '#FEF3C7', '#E0F2FE'];
const CHROMA_SWATCHES = ['#FFFFFF', '#00FF00', '#0000FF', '#000000'];

const CHECKERBOARD_STYLE: React.CSSProperties = {
    backgroundImage:
        'linear-gradient(45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.22) 75%)',
    backgroundSize: '20px 20px',
    backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
};

async function decodeFileToRgba(file: File): Promise<LoadedSourceImage> {
    let width = 0;
    let height = 0;
    let drawSource: CanvasImageSource;
    let cleanup: () => void = () => {};

    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(file);
            width = bitmap.width;
            height = bitmap.height;
            drawSource = bitmap;
            cleanup = () => bitmap.close();
        } catch {
            // Fall through to HTMLImageElement
            const url = URL.createObjectURL(file);
            const img = await new Promise<HTMLImageElement>((resolve, reject) => {
                const el = new Image();
                el.onload = () => resolve(el);
                el.onerror = () => {
                    URL.revokeObjectURL(url);
                    reject(new Error('تعذر قراءة الصورة المختارة'));
                };
                el.src = url;
            });
            width = img.naturalWidth || img.width;
            height = img.naturalHeight || img.height;
            drawSource = img;
            cleanup = () => URL.revokeObjectURL(url);
        }
    } else {
        const url = URL.createObjectURL(file);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => {
                URL.revokeObjectURL(url);
                reject(new Error('تعذر قراءة الصورة المختارة'));
            };
            el.src = url;
        });
        width = img.naturalWidth || img.width;
        height = img.naturalHeight || img.height;
        drawSource = img;
        cleanup = () => URL.revokeObjectURL(url);
    }

    try {
        const longest = Math.max(width, height);
        const workDims =
            longest > 2048
                ? calculateDimensions(
                      width,
                      height,
                      width >= height ? 2048 : undefined,
                      height > width ? 2048 : undefined
                  )
                : { width: Math.max(1, width), height: Math.max(1, height) };

        const canvas = document.createElement('canvas');
        canvas.width = workDims.width;
        canvas.height = workDims.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة Canvas في المتصفح');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(drawSource, 0, 0, workDims.width, workDims.height);
        const imgData = ctx.getImageData(0, 0, workDims.width, workDims.height);

        return {
            fileName: file.name || 'image.png',
            originalWidth: width,
            originalHeight: height,
            workWidth: workDims.width,
            workHeight: workDims.height,
            rgba: new Uint8ClampedArray(imgData.data),
        };
    } finally {
        cleanup();
    }
}

function canvasToBlobAsync(
    canvas: HTMLCanvasElement,
    format: ImageOutputFormat,
    quality?: number
): Promise<Blob> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (!blob) {
                    reject(new Error('تعذر إنشاء ملف الصورة للتنزيل'));
                    return;
                }
                resolve(blob);
            },
            format,
            format === 'image/png' ? undefined : quality
        );
    });
}

export function BgRemoverStudio() {
    const [sourceImage, setSourceImage] = useState<LoadedSourceImage | null>(null);
    const [activeTool, setActiveTool] = useState<ActiveCanvasTool>('erase');
    const [instantMode, setInstantMode] = useState<InstantFallbackMode>('wand');
    const [chromaHex, setChromaHex] = useState('#FFFFFF');
    const [tolerance, setTolerance] = useState(28);
    const [featherPx, setFeatherPx] = useState(1);
    const [brushRadius, setBrushRadius] = useState(28);
    const [brushHardness, setBrushHardness] = useState(65);
    const [showOriginal, setShowOriginal] = useState(false);

    // Background replacement state
    const [bgKind, setBgKind] = useState<BgChoiceKind>('transparent');
    const [solidBgHex, setSolidBgHex] = useState('#FFFFFF');
    const [gradientPresetId, setGradientPresetId] = useState<string>(GRADIENT_BG_PRESETS[0].id);
    const [exportFormat, setExportFormat] = useState<'image/png' | 'image/webp'>('image/png');
    const [exporting, setExporting] = useState(false);

    // AI runner state
    const [aiRunning, setAiRunning] = useState(false);
    const [aiReady, setAiReady] = useState(false);
    const [aiProgress, setAiProgress] = useState<BgRemoveAiProgress | null>(null);
    const [aiError, setAiError] = useState<string | null>(null);

    // History UI mirror (actual Uint8ClampedArray snapshots live in refs for 60fps painting)
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);
    const [maskStats, setMaskStats] = useState<AlphaMaskStats | null>(null);
    const [cursorPreview, setCursorPreview] = useState<{
        visible: boolean;
        x: number;
        y: number;
        diameterPx: number;
    }>({ visible: false, x: 0, y: 0, diameterPx: 28 });

    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const maskRef = useRef<Uint8ClampedArray | null>(null);
    const historyRef = useRef<MaskHistoryState | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const loadSeqRef = useRef(0);
    const drawingRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
        active: false,
        lastX: 0,
        lastY: 0,
    });

    const getBgReplacement = useCallback((): BgReplacement => {
        if (bgKind === 'transparent') return { kind: 'transparent' };
        if (bgKind === 'solid') return { kind: 'solid', color: hexToRgb(solidBgHex) };
        const preset =
            GRADIENT_BG_PRESETS.find((g) => g.id === gradientPresetId) ?? GRADIENT_BG_PRESETS[0];
        return {
            kind: 'gradient',
            from: hexToRgb(preset.from),
            to: hexToRgb(preset.to),
            angleDeg: preset.angleDeg,
        };
    }, [bgKind, gradientPresetId, solidBgHex]);

    const syncHistoryUi = useCallback(() => {
        const h = historyRef.current;
        setCanUndo(Boolean(h && h.index > 0));
        setCanRedo(Boolean(h && h.index < h.snapshots.length - 1));
        if (maskRef.current) {
            setMaskStats(computeAlphaMaskStats(maskRef.current));
        }
    }, []);

    const drawToCanvas = useCallback(
        (img: LoadedSourceImage, mask: Uint8ClampedArray, originalOnly: boolean) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            if (canvas.width !== img.workWidth || canvas.height !== img.workHeight) {
                canvas.width = img.workWidth;
                canvas.height = img.workHeight;
            }
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            if (originalOnly) {
                const copy = new Uint8ClampedArray(img.rgba);
                ctx.putImageData(new ImageData(copy, img.workWidth, img.workHeight), 0, 0);
                return;
            }

            const composited = compositeWithBackground(
                img.rgba,
                mask,
                img.workWidth,
                img.workHeight,
                getBgReplacement()
            );
            ctx.putImageData(
                new ImageData(new Uint8ClampedArray(composited), img.workWidth, img.workHeight),
                0,
                0
            );
        },
        [getBgReplacement]
    );

    // Re-draw canvas whenever display background or original toggle changes (DOM side effect only, no setState)
    useEffect(() => {
        if (sourceImage && maskRef.current) {
            drawToCanvas(sourceImage, maskRef.current, showOriginal);
        }
    }, [sourceImage, showOriginal, drawToCanvas]);

    // Abort any running AI inference on unmount
    useEffect(() => {
        return () => {
            abortRef.current?.abort();
        };
    }, []);

    const commitNewMask = useCallback(
        (nextMask: Uint8ClampedArray, img: LoadedSourceImage) => {
            maskRef.current = nextMask;
            if (historyRef.current) {
                historyRef.current = pushMaskHistory(historyRef.current, nextMask);
            } else {
                historyRef.current = createMaskHistory(nextMask, 15);
            }
            drawToCanvas(img, nextMask, showOriginal);
            syncHistoryUi();
        },
        [drawToCanvas, showOriginal, syncHistoryUi]
    );

    const handleFiles = useCallback(
        async (files: File[]) => {
            const file = files[0];
            if (!file) return;
            const seq = ++loadSeqRef.current;
            abortRef.current?.abort();
            setAiRunning(false);
            setAiError(null);
            setAiProgress(null);

            try {
                const decoded = await decodeFileToRgba(file);
                if (loadSeqRef.current !== seq) return;
                const pixelCount = decoded.workWidth * decoded.workHeight;
                const initialMask = new Uint8ClampedArray(pixelCount);
                for (let i = 0; i < pixelCount; i++) {
                    initialMask[i] = decoded.rgba[i * 4 + 3];
                }
                maskRef.current = initialMask;
                historyRef.current = createMaskHistory(initialMask, 15);
                setSourceImage(decoded);
                setShowOriginal(false);
                setCanUndo(false);
                setCanRedo(false);
                setMaskStats(computeAlphaMaskStats(initialMask));
                toast.success(
                    `تم تحميل الصورة (${decoded.originalWidth}×${decoded.originalHeight})`
                );
            } catch (err) {
                if (loadSeqRef.current !== seq) return;
                toast.error(err instanceof Error ? err.message : 'تعذر تحميل الصورة');
            }
        },
        []
    );

    const handleUndo = useCallback(() => {
        if (!sourceImage || !historyRef.current) return;
        const { state, mask } = undoMaskHistory(historyRef.current);
        if (!mask) return;
        historyRef.current = state;
        maskRef.current = mask;
        drawToCanvas(sourceImage, mask, showOriginal);
        syncHistoryUi();
    }, [drawToCanvas, showOriginal, sourceImage, syncHistoryUi]);

    const handleRedo = useCallback(() => {
        if (!sourceImage || !historyRef.current) return;
        const { state, mask } = redoMaskHistory(historyRef.current);
        if (!mask) return;
        historyRef.current = state;
        maskRef.current = mask;
        drawToCanvas(sourceImage, mask, showOriginal);
        syncHistoryUi();
    }, [drawToCanvas, showOriginal, sourceImage, syncHistoryUi]);

    const handleResetMask = useCallback(() => {
        if (!sourceImage) return;
        const pixelCount = sourceImage.workWidth * sourceImage.workHeight;
        const restored = new Uint8ClampedArray(pixelCount);
        for (let i = 0; i < pixelCount; i++) {
            restored[i] = sourceImage.rgba[i * 4 + 3];
        }
        commitNewMask(restored, sourceImage);
        toast.success('تمت استعادة الصورة الأصلية');
    }, [commitNewMask, sourceImage]);

    // Keyboard shortcuts Ctrl+Z / Ctrl+Y
    useEffect(() => {
        if (!sourceImage) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (!(e.ctrlKey || e.metaKey)) return;
            const key = e.key.toLowerCase();
            if (key === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
            } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
                e.preventDefault();
                handleRedo();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [sourceImage, handleUndo, handleRedo]);

    // Strictly Lazy On-Demand AI Background Removal (never loaded until user clicks!)
    const handleRunAi = useCallback(async () => {
        if (!sourceImage || aiRunning) return;
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setAiRunning(true);
        setAiError(null);
        setAiProgress({
            stage: 'loading-runtime',
            progress: 0.05,
            statusAr: 'جاري تحميل محرك الذكاء الاصطناعي المحلي...',
        });

        try {
            const onnxMod = await import('@/lib/tools/bgRemoveOnnx');
            const aiMask = await onnxMod.runAiBackgroundRemoval(
                sourceImage.rgba,
                sourceImage.workWidth,
                sourceImage.workHeight,
                {
                    signal: controller.signal,
                    featherRadius: featherPx,
                    onProgress: (p) => setAiProgress(p),
                }
            );
            setAiReady(onnxMod.isBgRemoveModelReady());
            setShowOriginal(false);
            commitNewMask(aiMask, sourceImage);
            toast.success('تمت إزالة الخلفية بالذكاء الاصطناعي محلياً بنجاح');
        } catch (err) {
            const message =
                err instanceof Error ? err.message : 'تعذر تشغيل محرك الذكاء الاصطناعي المحلي';
            if (err instanceof Error && err.name === 'AbortError') {
                toast.info(message);
            } else {
                setAiError(message);
                toast.error(message);
            }
        } finally {
            if (abortRef.current === controller) {
                setAiRunning(false);
                abortRef.current = null;
            }
        }
    }, [aiRunning, commitNewMask, featherPx, sourceImage]);

    const handleCancelAi = useCallback(() => {
        abortRef.current?.abort();
    }, []);

    // Instant 0-MB Smart Fallback (4-corner Magic Wand or Chroma Key)
    const handleRunInstantSmart = useCallback(() => {
        if (!sourceImage) return;
        setAiError(null);
        setShowOriginal(false);

        let nextMask: Uint8ClampedArray;
        if (instantMode === 'chroma') {
            nextMask = chromaKeyRemove(
                sourceImage.rgba,
                sourceImage.workWidth,
                sourceImage.workHeight,
                {
                    targetColor: hexToRgb(chromaHex),
                    tolerance,
                    softness: 12,
                }
            );
        } else {
            nextMask = magicWandFloodFill(
                sourceImage.rgba,
                sourceImage.workWidth,
                sourceImage.workHeight,
                {
                    tolerance,
                    softness: 10,
                }
            );
        }

        if (featherPx > 0) {
            nextMask = featherAlphaMask(
                nextMask,
                sourceImage.workWidth,
                sourceImage.workHeight,
                featherPx
            );
        }

        commitNewMask(nextMask, sourceImage);
        toast.success(
            instantMode === 'chroma'
                ? 'تم عزل اللون المختار فوراً (0 MB)'
                : 'تم العزل الفوري الذكي من الحواف (0 MB)'
        );
    }, [chromaHex, commitNewMask, featherPx, instantMode, sourceImage, tolerance]);

    const handleApplyFeatherNow = useCallback(() => {
        if (!sourceImage || !maskRef.current) return;
        if (featherPx <= 0) {
            toast.info('اختر قيمة تنعيم أكبر من 0 بكسل');
            return;
        }
        const feathered = featherAlphaMask(
            maskRef.current,
            sourceImage.workWidth,
            sourceImage.workHeight,
            featherPx
        );
        commitNewMask(feathered, sourceImage);
        toast.success(`تم تنعيم الحواف بمقدار ${featherPx}px`);
    }, [commitNewMask, featherPx, sourceImage]);

    // Canvas pointer interactions (Brush & Click-to-Sample Magic Wand)
    const getCanvasCoords = (
        e: React.PointerEvent<HTMLCanvasElement>
    ): { x: number; y: number; localX: number; localY: number; scale: number } | null => {
        const canvas = canvasRef.current;
        if (!canvas || !sourceImage) return null;
        const rect = canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return null;
        const localX = e.clientX - rect.left;
        const localY = e.clientY - rect.top;
        const scale = rect.width / sourceImage.workWidth;
        return {
            x: (localX / rect.width) * sourceImage.workWidth,
            y: (localY / rect.height) * sourceImage.workHeight,
            localX,
            localY,
            scale,
        };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!sourceImage || !maskRef.current || showOriginal || aiRunning) return;
        const pt = getCanvasCoords(e);
        if (!pt) return;

        if (activeTool === 'wand-pick') {
            const sampled = sampleRgbaColor(
                sourceImage.rgba,
                sourceImage.workWidth,
                sourceImage.workHeight,
                pt.x,
                pt.y
            );
            setChromaHex(rgbToHex(sampled));

            let nextMask = magicWandFloodFill(
                sourceImage.rgba,
                sourceImage.workWidth,
                sourceImage.workHeight,
                {
                    tolerance,
                    softness: 10,
                    seeds: [{ x: Math.round(pt.x), y: Math.round(pt.y) }],
                    baseMask: maskRef.current,
                }
            );
            if (featherPx > 0) {
                nextMask = featherAlphaMask(
                    nextMask,
                    sourceImage.workWidth,
                    sourceImage.workHeight,
                    featherPx
                );
            }
            commitNewMask(nextMask, sourceImage);
            toast.success('تم مسح المنطقة المتصلة باللون المحدد');
            return;
        }

        e.currentTarget.setPointerCapture(e.pointerId);
        drawingRef.current = { active: true, lastX: pt.x, lastY: pt.y };

        applyBrushStrokeInPlace(maskRef.current, sourceImage.workWidth, sourceImage.workHeight, {
            mode: activeTool,
            fromX: pt.x,
            fromY: pt.y,
            toX: pt.x,
            toY: pt.y,
            radius: brushRadius,
            hardness: brushHardness / 100,
            strength: 1,
        });
        drawToCanvas(sourceImage, maskRef.current, false);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const pt = getCanvasCoords(e);
        if (!pt || !sourceImage) return;

        if (activeTool !== 'wand-pick' && !showOriginal) {
            setCursorPreview({
                visible: true,
                x: pt.localX,
                y: pt.localY,
                diameterPx: Math.max(8, brushRadius * 2 * pt.scale),
            });
        } else if (cursorPreview.visible) {
            setCursorPreview((prev) => ({ ...prev, visible: false }));
        }

        if (!drawingRef.current.active || !maskRef.current || activeTool === 'wand-pick') return;

        applyBrushStrokeInPlace(maskRef.current, sourceImage.workWidth, sourceImage.workHeight, {
            mode: activeTool,
            fromX: drawingRef.current.lastX,
            fromY: drawingRef.current.lastY,
            toX: pt.x,
            toY: pt.y,
            radius: brushRadius,
            hardness: brushHardness / 100,
            strength: 1,
        });
        drawingRef.current.lastX = pt.x;
        drawingRef.current.lastY = pt.y;
        drawToCanvas(sourceImage, maskRef.current, false);
    };

    const finishBrushStroke = () => {
        if (!drawingRef.current.active || !sourceImage || !maskRef.current) return;
        drawingRef.current.active = false;
        if (historyRef.current) {
            historyRef.current = pushMaskHistory(historyRef.current, maskRef.current);
        }
        syncHistoryUi();
    };

    const handleExport = async () => {
        if (!sourceImage || !maskRef.current || exporting) return;
        setExporting(true);
        try {
            const offscreen = document.createElement('canvas');
            offscreen.width = sourceImage.workWidth;
            offscreen.height = sourceImage.workHeight;
            const ctx = offscreen.getContext('2d');
            if (!ctx) throw new Error('تعذر تهيئة Canvas للتصدير');

            const composited = compositeWithBackground(
                sourceImage.rgba,
                maskRef.current,
                sourceImage.workWidth,
                sourceImage.workHeight,
                getBgReplacement()
            );
            ctx.putImageData(
                new ImageData(
                    new Uint8ClampedArray(composited),
                    sourceImage.workWidth,
                    sourceImage.workHeight
                ),
                0,
                0
            );

            const blob = await canvasToBlobAsync(offscreen, exportFormat, 0.94);
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            try {
                link.href = url;
                link.download = buildOutputFilename(sourceImage.fileName, exportFormat, 'nobg');
                document.body.appendChild(link);
                link.click();
            } finally {
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            }
            toast.success(`تم تنزيل الصورة (${formatFileSize(blob.size)})`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'تعذر تصدير الصورة');
        } finally {
            setExporting(false);
        }
    };

    const handleClearImage = () => {
        loadSeqRef.current += 1;
        abortRef.current?.abort();
        setAiRunning(false);
        setAiError(null);
        setAiProgress(null);
        setSourceImage(null);
        maskRef.current = null;
        historyRef.current = null;
        setMaskStats(null);
        setCanUndo(false);
        setCanRedo(false);
    };

    const transparentPct = maskStats
        ? Math.round((maskStats.transparentPixels / Math.max(1, maskStats.totalPixels)) * 100)
        : 0;

    return (
        <div className="space-y-6" dir="rtl">
            {/* Privacy Banner */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-emerald-700 dark:text-emerald-300">
                <div className="flex items-center gap-2.5 text-sm font-bold">
                    <ShieldCheck className="w-5 h-5 shrink-0" />
                    <span>معالجة محلية 100% داخل متصفحك — صورتك لا تُرفع لأي خادم خارجي</span>
                </div>
                <span className="text-xs font-semibold opacity-85">
                    {aiReady
                        ? 'نموذج الذكاء الاصطناعي جاهز بالذاكرة (تشغيل فوري)'
                        : 'النموذج الذكي يُحمّل عند الطلب فقط • وضع فوري 0 MB متاح دائماً'}
                </span>
            </div>

            {!sourceImage ? (
                <ImageDropzone
                    multiple={false}
                    maxSizeMB={25}
                    onFiles={handleFiles}
                    title="اسحب وأفلت الصورة لإزالة خلفيتها، أو اضغط للاختيار"
                    subtitle="يدعم PNG و JPG و WebP حتى 25MB — يمكنك أيضاً اللصق مباشرة بـ Ctrl+V"
                />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Right Controls Sidebar (RTL Primary) */}
                    <div className="lg:col-span-4 space-y-5">
                        {/* Section A: Automatic Removal (AI On-Demand + Instant 0-MB Fallback) */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-4">
                            <div className="flex items-center justify-between">
                                <h3 className="font-bold text-text-primary text-sm flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-brand-primary" />
                                    <span>محرك العزل التلقائي</span>
                                </h3>
                                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary">
                                    محلي 100%
                                </span>
                            </div>

                            <div className="space-y-2.5">
                                <ToolButton
                                    type="button"
                                    variant="iridescent"
                                    size="md"
                                    className="w-full"
                                    data-testid="bg-remove-ai-btn"
                                    disabled={aiRunning}
                                    onClick={handleRunAi}
                                >
                                    {aiRunning ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            <span>جاري العزل بالذكاء الاصطناعي...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Sparkles className="w-4 h-4" />
                                            <span>
                                                {aiReady
                                                    ? 'تشغيل الذكاء الاصطناعي (AI) فوراً'
                                                    : 'إزالة الخلفية بالذكاء الاصطناعي (AI محلي)'}
                                            </span>
                                        </>
                                    )}
                                </ToolButton>

                                {!aiRunning && (
                                    <p className="text-[11px] text-text-muted leading-relaxed">
                                        يُحمّل نموذج U²-Net المحلي (~19 MB إجمالاً) مرة واحدة عند الطلب فقط ويُحفظ داخل المتصفح.
                                    </p>
                                )}

                                {aiRunning && aiProgress && (
                                    <div className="rounded-xl border border-border-subtle bg-surface-base p-3 space-y-2">
                                        <div className="flex items-center justify-between text-xs font-semibold text-text-primary">
                                            <span>{aiProgress.statusAr}</span>
                                            <span dir="ltr">{Math.round(aiProgress.progress * 100)}%</span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-surface-inset overflow-hidden">
                                            <div
                                                className="h-full bg-brand-primary transition-all duration-200"
                                                style={{
                                                    width: `${Math.max(5, Math.round(aiProgress.progress * 100))}%`,
                                                }}
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={handleCancelAi}
                                            className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" />
                                            <span>إلغاء العملية</span>
                                        </button>
                                    </div>
                                )}

                                {aiError && (
                                    <div
                                        role="alert"
                                        className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 leading-relaxed"
                                    >
                                        {aiError}
                                    </div>
                                )}
                            </div>

                            <hr className="border-border-subtle" />

                            {/* Instant 0-MB Smart Fallback */}
                            <div className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                                        <Wand2 className="w-3.5 h-3.5 text-brand-primary" />
                                        <span>الوضع الفوري الذكي (0 MB — بدون تحميل)</span>
                                    </span>
                                </div>

                                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                                    <button
                                        type="button"
                                        onClick={() => setInstantMode('wand')}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                            instantMode === 'wand'
                                                ? 'bg-brand-primary text-white shadow-sm'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        العصا السحرية
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setInstantMode('chroma')}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                            instantMode === 'chroma'
                                                ? 'bg-brand-primary text-white shadow-sm'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        إزالة لون (Chroma)
                                    </button>
                                </div>

                                {instantMode === 'chroma' && (
                                    <div className="flex flex-wrap items-center gap-2">
                                        <label className="text-xs font-semibold text-text-muted">
                                            اللون:
                                        </label>
                                        <input
                                            type="color"
                                            value={chromaHex}
                                            onChange={(e) => setChromaHex(e.target.value)}
                                            aria-label="اختيار لون الخلفية للإزالة"
                                            className="w-8 h-8 rounded-lg border border-border-subtle cursor-pointer bg-transparent"
                                        />
                                        {CHROMA_SWATCHES.map((swatch) => (
                                            <button
                                                key={swatch}
                                                type="button"
                                                aria-label={`لون ${swatch}`}
                                                onClick={() => setChromaHex(swatch)}
                                                className={`w-6 h-6 rounded-md border cursor-pointer ${
                                                    chromaHex.toUpperCase() === swatch
                                                        ? 'ring-2 ring-brand-primary border-white'
                                                        : 'border-border-strong'
                                                }`}
                                                style={{ backgroundColor: swatch }}
                                            />
                                        ))}
                                    </div>
                                )}

                                <div className="space-y-1.5">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>حساسية اللون (Tolerance)</span>
                                        <span dir="ltr">{tolerance}%</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={100}
                                        value={tolerance}
                                        onChange={(e) => setTolerance(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <div className="flex justify-between text-xs font-semibold text-text-muted">
                                        <span>تنعيم الحواف (Feather)</span>
                                        <span dir="ltr">{featherPx} px</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="range"
                                            min={0}
                                            max={8}
                                            value={featherPx}
                                            onChange={(e) => setFeatherPx(Number(e.target.value))}
                                            className="flex-1 accent-brand-primary cursor-pointer"
                                        />
                                        <button
                                            type="button"
                                            onClick={handleApplyFeatherNow}
                                            className="px-2.5 py-1 rounded-lg border border-border-subtle bg-surface-base text-[11px] font-bold text-text-primary hover:border-brand-primary cursor-pointer"
                                        >
                                            تنعيم الآن
                                        </button>
                                    </div>
                                </div>

                                <ToolButton
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    className="w-full"
                                    data-testid="bg-remove-instant-btn"
                                    disabled={aiRunning}
                                    onClick={handleRunInstantSmart}
                                >
                                    <Wand2 className="w-4 h-4" />
                                    <span>
                                        {instantMode === 'chroma'
                                            ? 'تطبيق إزالة اللون المختار فوراً'
                                            : 'تطبيق إزالة الخلفية الفورية (من الحواف)'}
                                    </span>
                                </ToolButton>
                            </div>
                        </section>

                        {/* Section B: Manual Refinement Brush */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-3.5">
                            <div className="flex items-center justify-between">
                                <h3 className="font-bold text-text-primary text-sm flex items-center gap-2">
                                    <Paintbrush className="w-4 h-4 text-brand-primary" />
                                    <span>الصقل اليدوي (الفرشاة)</span>
                                </h3>
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={handleUndo}
                                        disabled={!canUndo}
                                        title="تراجع (Ctrl+Z)"
                                        aria-label="تراجع"
                                        className="p-1.5 rounded-lg border border-border-subtle bg-surface-base text-text-primary disabled:opacity-35 hover:border-brand-primary cursor-pointer"
                                    >
                                        <Undo2 className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleRedo}
                                        disabled={!canRedo}
                                        title="إعادة (Ctrl+Y)"
                                        aria-label="إعادة"
                                        className="p-1.5 rounded-lg border border-border-subtle bg-surface-base text-text-primary disabled:opacity-35 hover:border-brand-primary cursor-pointer"
                                    >
                                        <Redo2 className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleResetMask}
                                        title="استعادة الأصل"
                                        aria-label="استعادة الأصل"
                                        className="p-1.5 rounded-lg border border-border-subtle bg-surface-base text-text-primary hover:border-brand-primary cursor-pointer"
                                    >
                                        <RotateCcw className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                {(
                                    [
                                        { id: 'erase', label: 'فرشاة مسح', icon: Eraser },
                                        { id: 'restore', label: 'استرجاع', icon: Paintbrush },
                                        { id: 'feather', label: 'تنعيم الحواف', icon: Sparkles },
                                        { id: 'wand-pick', label: 'نقر على الخلفية', icon: Pipette },
                                    ] as const
                                ).map(({ id, label, icon: Icon }) => (
                                    <button
                                        key={id}
                                        type="button"
                                        onClick={() => setActiveTool(id)}
                                        className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                            activeTool === id
                                                ? 'bg-brand-primary text-white border-brand-primary shadow-sm'
                                                : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/50'
                                        }`}
                                    >
                                        <Icon className="w-3.5 h-3.5" />
                                        <span>{label}</span>
                                    </button>
                                ))}
                            </div>

                            {activeTool !== 'wand-pick' ? (
                                <div className="space-y-3">
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-xs font-semibold text-text-muted">
                                            <span>حجم الفرشاة</span>
                                            <span dir="ltr">{brushRadius} px</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={5}
                                            max={120}
                                            value={brushRadius}
                                            onChange={(e) => setBrushRadius(Number(e.target.value))}
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-xs font-semibold text-text-muted">
                                            <span>صلابة الحافة</span>
                                            <span dir="ltr">{brushHardness}%</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={0}
                                            max={100}
                                            value={brushHardness}
                                            onChange={(e) =>
                                                setBrushHardness(Number(e.target.value))
                                            }
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>
                                </div>
                            ) : (
                                <p className="text-xs text-text-muted leading-relaxed">
                                    اضغط مباشرة على أي جزء من الخلفية في الصورة لعزل المنطقة المتصلة به فوراً.
                                </p>
                            )}
                        </section>

                        {/* Section C: Background Replacement & Export */}
                        <section className="rounded-2xl border border-border-subtle bg-surface-raised p-4 space-y-4">
                            <h3 className="font-bold text-text-primary text-sm">
                                الخلفية الجديدة والتصدير
                            </h3>

                            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface-base border border-border-subtle">
                                {(
                                    [
                                        { id: 'transparent', label: 'شفاف' },
                                        { id: 'solid', label: 'لون موحد' },
                                        { id: 'gradient', label: 'تدرج لوني' },
                                    ] as const
                                ).map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setBgKind(tab.id)}
                                        className={`px-2 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                            bgKind === tab.id
                                                ? 'bg-brand-primary text-white shadow-sm'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            {bgKind === 'solid' && (
                                <div className="flex flex-wrap items-center gap-2">
                                    <input
                                        type="color"
                                        value={solidBgHex}
                                        onChange={(e) => setSolidBgHex(e.target.value)}
                                        aria-label="اختيار لون خلفية مخصص"
                                        className="w-9 h-9 rounded-lg border border-border-subtle cursor-pointer bg-transparent"
                                    />
                                    {SOLID_BG_SWATCHES.map((hex) => (
                                        <button
                                            key={hex}
                                            type="button"
                                            aria-label={`خلفية ${hex}`}
                                            onClick={() => setSolidBgHex(hex)}
                                            className={`w-7 h-7 rounded-lg border cursor-pointer ${
                                                solidBgHex.toUpperCase() === hex
                                                    ? 'ring-2 ring-brand-primary border-white'
                                                    : 'border-border-strong'
                                            }`}
                                            style={{ backgroundColor: hex }}
                                        />
                                    ))}
                                </div>
                            )}

                            {bgKind === 'gradient' && (
                                <div className="grid grid-cols-2 gap-2">
                                    {GRADIENT_BG_PRESETS.map((g) => (
                                        <button
                                            key={g.id}
                                            type="button"
                                            onClick={() => setGradientPresetId(g.id)}
                                            className={`flex items-center gap-2 p-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                                gradientPresetId === g.id
                                                    ? 'border-brand-primary bg-brand-primary/10 text-text-primary'
                                                    : 'border-border-subtle bg-surface-base text-text-muted'
                                            }`}
                                        >
                                            <span
                                                className="w-5 h-5 rounded-md shrink-0 border border-black/10"
                                                style={{
                                                    background: `linear-gradient(${g.angleDeg}deg, ${g.from}, ${g.to})`,
                                                }}
                                            />
                                            <span className="truncate">{g.labelAr}</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setExportFormat('image/png')}
                                    className={`flex-1 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                        exportFormat === 'image/png'
                                            ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                            : 'border-border-subtle bg-surface-base text-text-muted'
                                    }`}
                                >
                                    PNG
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setExportFormat('image/webp')}
                                    className={`flex-1 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                                        exportFormat === 'image/webp'
                                            ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                                            : 'border-border-subtle bg-surface-base text-text-muted'
                                    }`}
                                >
                                    WebP
                                </button>
                            </div>

                            <ToolButton
                                type="button"
                                variant="primary"
                                size="md"
                                className="w-full"
                                data-testid="bg-remove-download-btn"
                                disabled={exporting || aiRunning}
                                onClick={handleExport}
                            >
                                {exporting ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Download className="w-4 h-4" />
                                )}
                                <span>
                                    تحميل الصورة ({exportFormat === 'image/png' ? 'PNG' : 'WebP'})
                                </span>
                            </ToolButton>
                        </section>
                    </div>

                    {/* Main Interactive Refinement Canvas */}
                    <div className="lg:col-span-8 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border-subtle bg-surface-raised px-4 py-2.5">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-text-muted">
                                <span
                                    className="px-2.5 py-1 rounded-lg bg-surface-base border border-border-subtle text-text-primary font-bold"
                                    dir="ltr"
                                >
                                    {sourceImage.workWidth} × {sourceImage.workHeight} px
                                </span>
                                <span className="px-2.5 py-1 rounded-lg bg-brand-primary/10 text-brand-primary font-bold">
                                    نسبة الخلفية المُزالة: {transparentPct}%
                                </span>
                            </div>

                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    data-testid="bg-remove-compare-toggle"
                                    onClick={() => setShowOriginal((prev) => !prev)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                        showOriginal
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary'
                                    }`}
                                >
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>{showOriginal ? 'عرض النتيجة' : 'معاينة قبل / بعد'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleClearImage}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border-subtle bg-surface-base text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>تغيير الصورة</span>
                                </button>
                            </div>
                        </div>

                        <div
                            className="relative flex items-center justify-center rounded-2xl border border-border-subtle bg-surface-base p-4 min-h-[380px] max-h-[620px] overflow-hidden"
                            style={CHECKERBOARD_STYLE}
                        >
                            <div className="relative inline-block max-w-full max-h-[560px]">
                                <canvas
                                    ref={canvasRef}
                                    data-testid="bg-remove-canvas"
                                    onPointerDown={handlePointerDown}
                                    onPointerMove={handlePointerMove}
                                    onPointerUp={finishBrushStroke}
                                    onPointerCancel={finishBrushStroke}
                                    onPointerLeave={() => {
                                        setCursorPreview((prev) => ({ ...prev, visible: false }));
                                    }}
                                    className={`block max-w-full max-h-[560px] w-auto h-auto rounded-xl shadow-md touch-none select-none ${
                                        showOriginal
                                            ? 'cursor-default'
                                            : activeTool === 'wand-pick'
                                              ? 'cursor-crosshair'
                                              : 'cursor-none'
                                    }`}
                                />

                                {cursorPreview.visible && !showOriginal && activeTool !== 'wand-pick' && (
                                    <div
                                        aria-hidden="true"
                                        className="pointer-events-none absolute rounded-full border-2 border-brand-primary shadow-[0_0_0_1px_rgba(255,255,255,0.85)]"
                                        style={{
                                            width: cursorPreview.diameterPx,
                                            height: cursorPreview.diameterPx,
                                            left: cursorPreview.x - cursorPreview.diameterPx / 2,
                                            top: cursorPreview.y - cursorPreview.diameterPx / 2,
                                        }}
                                    />
                                )}
                            </div>
                        </div>

                        <ImageDropzone
                            multiple={false}
                            compact
                            maxSizeMB={25}
                            onFiles={handleFiles}
                            title="استبدال الصورة بأخرى أو اللصق عبر Ctrl+V"
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
