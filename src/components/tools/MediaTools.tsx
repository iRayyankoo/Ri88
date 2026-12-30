"use client";
import React, { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { ToolButton, ToolCheckbox, ToolInput } from './ToolUi';
import { ImageDropzone } from './images/ImageDropzone';
import { BatchImageStudio } from './images/BatchImageStudio';
import { SocialImageCropper } from './images/SocialImageCropper';
import {
    formatFileSize,
    getFilterString,
    pickSupportedAudioMime,
    pickSupportedVideoMime,
} from '@/lib/tools/media';
import { Download, Loader2, Mic, Monitor, ShieldCheck, Square } from 'lucide-react';
import { toast } from 'sonner';

function formatTimer(seconds: number): string {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

// ============================================================================
// 1. Image Filters (img-filter)
// ============================================================================

const FILTER_OPTIONS = [
    { id: 'none', label: 'أصلي' },
    { id: 'grayscale', label: 'أبيض وأسود' },
    { id: 'sepia', label: 'سيبيا (دافئ)' },
    { id: 'invert', label: 'عكس الألوان' },
    { id: 'brightness', label: 'سطوع' },
    { id: 'contrast', label: 'تباين' },
    { id: 'blur', label: 'ضبابية' },
    { id: 'saturate', label: 'تشبع الألوان' },
] as const;

function ImageFilters() {
    const [file, setFile] = useState<File | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [filter, setFilter] = useState<string>('grayscale');
    const [intensity, setIntensity] = useState<number>(100);

    useEffect(() => {
        return () => {
            if (previewUrl) URL.revokeObjectURL(previewUrl);
        };
    }, [previewUrl]);

    const handleFiles = useCallback(
        (files: File[]) => {
            const f = files[0];
            if (!f) return;
            if (previewUrl) URL.revokeObjectURL(previewUrl);
            setFile(f);
            setPreviewUrl(URL.createObjectURL(f));
        },
        [previewUrl]
    );

    const cssFilter = getFilterString(filter, intensity);

    const handleDownload = () => {
        if (!file || !previewUrl) return;
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.filter = cssFilter;
            ctx.drawImage(img, 0, 0);

            const targetMime =
                file.type === 'image/png' || file.type === 'image/webp' ? file.type : 'image/jpeg';
            const ext = targetMime === 'image/png' ? 'png' : targetMime === 'image/webp' ? 'webp' : 'jpg';
            canvas.toBlob(
                (blob) => {
                    if (!blob) return;
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `filtered-${filter}.${ext}`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    toast.success('تم حفظ الصورة بالفلتر');
                },
                targetMime,
                targetMime === 'image/png' ? undefined : 0.92
            );
        };
        img.src = previewUrl;
    };

    return (
        <div className="space-y-6">
            {!previewUrl ? (
                <ImageDropzone onFiles={handleFiles} title="ارفع صورة لتطبيق الفلاتر الفنية عليها فوراً" />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-7 bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-col items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={previewUrl}
                            alt="Filter preview"
                            style={{ filter: cssFilter }}
                            className="max-h-[420px] max-w-full rounded-xl object-contain transition-all"
                        />
                        <button
                            type="button"
                            onClick={() => {
                                setFile(null);
                                setPreviewUrl(null);
                            }}
                            className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                        >
                            اختيار صورة أخرى
                        </button>
                    </div>

                    <div className="lg:col-span-5 bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-5">
                        <div className="grid grid-cols-2 gap-2">
                            {FILTER_OPTIONS.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setFilter(opt.id)}
                                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                        filter === opt.id
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>

                        {filter !== 'none' && (
                            <div className="space-y-1.5">
                                <div className="flex justify-between text-xs font-bold">
                                    <span className="text-text-muted">شدة التأثير</span>
                                    <span className="font-mono text-brand-primary" dir="ltr">
                                        {intensity}%
                                    </span>
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={200}
                                    value={intensity}
                                    onChange={(e) => setIntensity(Number(e.target.value))}
                                    className="w-full accent-brand-primary cursor-pointer"
                                />
                            </div>
                        )}

                        <ToolButton onClick={handleDownload} variant="primary" className="w-full">
                            <Download className="w-4 h-4" />
                            تحميل الصورة المعدّلة
                        </ToolButton>
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 2. Voice Recorder (media-rec) — Mic Track Cleanup + MIME Negotiation
// ============================================================================

function VoiceRecorder() {
    const [recording, setRecording] = useState(false);
    const [elapsed, setElapsed] = useState(0);
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [audioExt, setAudioExt] = useState<'webm' | 'm4a' | 'ogg'>('webm');

    const recorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<number | null>(null);
    const audioUrlRef = useRef<string | null>(null);

    const stopStreamTracks = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
    }, []);

    const clearTimer = useCallback(() => {
        if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            clearTimer();
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
                try {
                    recorderRef.current.stop();
                } catch {
                    // ignore
                }
            }
            stopStreamTracks();
            if (audioUrlRef.current) {
                URL.revokeObjectURL(audioUrlRef.current);
                audioUrlRef.current = null;
            }
        };
    }, [clearTimer, stopStreamTracks]);

    const startRecording = async () => {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
            toast.error('متصفحك لا يدعم تسجيل الصوت أو أن الصفحة ليست على اتصال آمن HTTPS');
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            streamRef.current = stream;

            const negotiated = pickSupportedAudioMime();
            setAudioExt(negotiated.extension);

            const recorder = negotiated.mimeType
                ? new MediaRecorder(stream, { mimeType: negotiated.mimeType })
                : new MediaRecorder(stream);

            recorderRef.current = recorder;
            chunksRef.current = [];

            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
            };

            recorder.onstop = () => {
                clearTimer();
                stopStreamTracks();
                const blobType = negotiated.mimeType || 'audio/webm';
                const blob = new Blob(chunksRef.current, { type: blobType });
                if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
                const nextUrl = URL.createObjectURL(blob);
                audioUrlRef.current = nextUrl;
                setAudioUrl(nextUrl);
                setRecording(false);
            };

            recorder.start();
            setElapsed(0);
            setRecording(true);
            clearTimer();
            timerRef.current = window.setInterval(() => {
                setElapsed((prev) => prev + 1);
            }, 1000);
        } catch {
            stopStreamTracks();
            toast.error('تعذر الوصول إلى الميكروفون — يرجى السماح بصلاحية الصوت في المتصفح');
        }
    };

    const stopRecording = () => {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
        } else {
            clearTimer();
            stopStreamTracks();
            setRecording(false);
        }
    };

    return (
        <div className="max-w-lg mx-auto bg-surface-base border border-border-subtle rounded-2xl p-6 sm:p-8 flex flex-col items-center gap-6 text-center">
            <button
                type="button"
                onClick={recording ? stopRecording : startRecording}
                aria-label={recording ? 'إيقاف التسجيل الصوتي' : 'بدء التسجيل الصوتي'}
                className={`w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-lg cursor-pointer ${
                    recording
                        ? 'bg-red-500 text-white animate-pulse'
                        : 'bg-brand-primary text-white hover:bg-brand-primary/90'
                }`}
            >
                {recording ? <Square className="w-9 h-9 fill-current" /> : <Mic className="w-10 h-10" />}
            </button>

            <div className="space-y-1">
                <div className="text-2xl font-mono font-black text-text-primary" dir="ltr">
                    {formatTimer(elapsed)}
                </div>
                <div className="text-sm font-bold text-text-muted">
                    {recording ? 'جاري التسجيل... اضغط للإيقاف' : 'اضغط على زر الميكروفون لبدء التسجيل محلياً'}
                </div>
            </div>

            {audioUrl && (
                <div className="w-full space-y-4 pt-4 border-t border-border-subtle">
                    <audio controls src={audioUrl} className="w-full" />
                    <a
                        href={audioUrl}
                        download={`ri88-recording.${audioExt}`}
                        className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-brand-primary text-white font-bold text-sm hover:bg-brand-primary/90 transition-colors"
                    >
                        <Download className="w-4 h-4" />
                        تحميل الملف الصوتي (.{audioExt})
                    </a>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 3. Screen Recorder (media-screen-rec) — track.onended + MIME Negotiation
// ============================================================================

function ScreenRecorder() {
    const [recording, setRecording] = useState(false);
    const [elapsed, setElapsed] = useState(0);
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [videoExt, setVideoExt] = useState<'webm' | 'mp4'>('webm');

    const recorderRef = useRef<MediaRecorder | null>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<number | null>(null);
    const videoUrlRef = useRef<string | null>(null);

    const stopStreamTracks = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
    }, []);

    const clearTimer = useCallback(() => {
        if (timerRef.current !== null) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    useEffect(() => {
        return () => {
            clearTimer();
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
                try {
                    recorderRef.current.stop();
                } catch {
                    // ignore
                }
            }
            stopStreamTracks();
            if (videoUrlRef.current) {
                URL.revokeObjectURL(videoUrlRef.current);
                videoUrlRef.current = null;
            }
        };
    }, [clearTimer, stopStreamTracks]);

    const stopRecording = useCallback(() => {
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
        } else {
            clearTimer();
            stopStreamTracks();
            setRecording(false);
        }
    }, [clearTimer, stopStreamTracks]);

    const startScreenRec = async () => {
        if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) {
            toast.error('متصفحك لا يدعم تسجيل الشاشة');
            return;
        }

        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: true,
                audio: true,
            });
            streamRef.current = stream;

            const negotiated = pickSupportedVideoMime();
            setVideoExt(negotiated.extension);

            const recorder = negotiated.mimeType
                ? new MediaRecorder(stream, { mimeType: negotiated.mimeType })
                : new MediaRecorder(stream);

            recorderRef.current = recorder;
            chunksRef.current = [];

            const handleExternalStop = () => {
                stopRecording();
            };
            stream.getVideoTracks()[0]?.addEventListener('ended', handleExternalStop, { once: true });

            recorder.ondataavailable = (e) => {
                if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
            };

            recorder.onstop = () => {
                clearTimer();
                stopStreamTracks();
                const blobType = negotiated.mimeType || 'video/webm';
                const blob = new Blob(chunksRef.current, { type: blobType });
                if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
                const nextUrl = URL.createObjectURL(blob);
                videoUrlRef.current = nextUrl;
                setVideoUrl(nextUrl);
                setRecording(false);
            };

            recorder.start();
            setElapsed(0);
            setRecording(true);
            clearTimer();
            timerRef.current = window.setInterval(() => {
                setElapsed((prev) => prev + 1);
            }, 1000);
        } catch {
            stopStreamTracks();
            toast.error('تم إلغاء مشاركة الشاشة أو تعذر بدء التسجيل');
        }
    };

    return (
        <div className="max-w-2xl mx-auto bg-surface-base border border-border-subtle rounded-2xl p-6 sm:p-8 flex flex-col items-center gap-6 text-center">
            <button
                type="button"
                onClick={recording ? stopRecording : startScreenRec}
                aria-label={recording ? 'إيقاف تسجيل الشاشة' : 'بدء تسجيل الشاشة'}
                className={`w-24 h-24 rounded-full flex items-center justify-center transition-all shadow-lg cursor-pointer ${
                    recording
                        ? 'bg-red-500 text-white animate-pulse'
                        : 'bg-brand-primary text-white hover:bg-brand-primary/90'
                }`}
            >
                {recording ? <Square className="w-9 h-9 fill-current" /> : <Monitor className="w-10 h-10" />}
            </button>

            <div className="space-y-1">
                <div className="text-2xl font-mono font-black text-text-primary" dir="ltr">
                    {formatTimer(elapsed)}
                </div>
                <div className="text-sm font-bold text-text-muted">
                    {recording
                        ? 'جاري تسجيل الشاشة... يمكنك الإيقاف من هنا أو من شريط المتصفح'
                        : 'سجّل شاشتك بدون علامات مائية وبخصوصية كاملة داخل المتصفح'}
                </div>
            </div>

            {videoUrl && (
                <div className="w-full space-y-4 pt-4 border-t border-border-subtle">
                    <video
                        controls
                        src={videoUrl}
                        className="w-full rounded-xl border border-border-subtle max-h-[380px] bg-black"
                    />
                    <a
                        href={videoUrl}
                        download={`ri88-screen-recording.${videoExt}`}
                        className="inline-flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-brand-primary text-white font-bold text-sm hover:bg-brand-primary/90 transition-colors"
                    >
                        <Download className="w-4 h-4" />
                        تحميل الفيديو (.{videoExt})
                    </a>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 4. Image Metadata Stripper (img-meta)
// ============================================================================

function ImageMetaStripper() {
    const [result, setResult] = useState<{
        url: string;
        name: string;
        origSize: number;
        newSize: number;
        width: number;
        height: number;
    } | null>(null);
    const urlRef = useRef<string | null>(null);

    useEffect(() => {
        return () => {
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        };
    }, []);

    const handleFiles = useCallback((files: File[]) => {
        const file = files[0];
        if (!file) return;
        const srcUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(srcUrl);
            const canvas = document.createElement('canvas');
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            const isJpeg = file.type === 'image/jpeg' || file.type === 'image/jpg';
            const outMime = isJpeg ? 'image/jpeg' : file.type === 'image/webp' ? 'image/webp' : 'image/png';
            if (isJpeg) {
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, canvas.width, canvas.height);
            }
            ctx.drawImage(img, 0, 0);

            canvas.toBlob(
                (blob) => {
                    if (!blob) return;
                    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
                    const nextUrl = URL.createObjectURL(blob);
                    urlRef.current = nextUrl;
                    const ext = outMime === 'image/jpeg' ? 'jpg' : outMime === 'image/webp' ? 'webp' : 'png';
                    const base = file.name.replace(/\.[^.]+$/, '');
                    setResult({
                        url: nextUrl,
                        name: `${base}_clean.${ext}`,
                        origSize: file.size,
                        newSize: blob.size,
                        width: canvas.width,
                        height: canvas.height,
                    });
                    toast.success('تم حذف بيانات EXIF والموقع الجغرافي بنجاح');
                },
                outMime,
                outMime === 'image/png' ? undefined : 0.94
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(srcUrl);
            toast.error('تعذر قراءة الصورة');
        };
        img.src = srcUrl;
    }, []);

    return (
        <div className="space-y-6">
            <ImageDropzone
                onFiles={handleFiles}
                title="ارفع الصورة لتنظيف وحذف البيانات الوصفية (EXIF · GPS · بيانات الكاميرا)"
            />

            {result && (
                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-xl bg-emerald-500/20 text-emerald-600 flex items-center justify-center shrink-0">
                            <ShieldCheck className="w-6 h-6" />
                        </div>
                        <div className="space-y-0.5">
                            <div className="text-sm font-bold text-emerald-600">
                                تم تنظيف وحذف البيانات الوصفية بنجاح!
                            </div>
                            <div className="text-xs text-text-muted" dir="ltr">
                                {result.width}×{result.height} px · {formatFileSize(result.origSize)} → {formatFileSize(result.newSize)}
                            </div>
                        </div>
                    </div>
                    <a
                        href={result.url}
                        download={result.name}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-brand-primary text-white text-sm font-bold hover:bg-brand-primary/90 shrink-0"
                    >
                        <Download className="w-4 h-4" />
                        تحميل الصورة النظيفة
                    </a>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 5. Image Border & Frame (img-border)
// ============================================================================

const BORDER_PRESETS = [
    { label: 'أبيض نقي', bg: '#FFFFFF' },
    { label: 'أسود فاخر', bg: '#0F172A' },
    { label: 'تدرج Ri88', bg: 'linear-gradient(135deg, #0D9488, #2563EB)' },
    { label: 'تدرج دافئ', bg: 'linear-gradient(135deg, #F59E0B, #EC4899)' },
] as const;

function ImageBorder() {
    const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
    const [padding, setPadding] = useState<number>(48);
    const [radius, setRadius] = useState<number>(16);
    const [bgColor, setBgColor] = useState<string>('#FFFFFF');
    const [useGradient, setUseGradient] = useState<string | null>(null);
    const [shadow, setShadow] = useState<boolean>(true);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const urlRef = useRef<string | null>(null);

    useEffect(() => {
        return () => {
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        };
    }, []);

    const handleFiles = useCallback((files: File[]) => {
        const file = files[0];
        if (!file) return;
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        const url = URL.createObjectURL(file);
        urlRef.current = url;
        const img = new Image();
        img.onload = () => setImgEl(img);
        img.onerror = () => {
            if (urlRef.current === url) {
                URL.revokeObjectURL(url);
                urlRef.current = null;
            }
            setImgEl(null);
            toast.error('تعذر قراءة الصورة — يرجى التأكد من أن الملف صورة صالحة');
        };
        img.src = url;
    }, []);

    const drawFramed = useCallback(
        (canvas: HTMLCanvasElement) => {
            if (!imgEl) return;
            const safePad = Math.min(300, Math.max(0, Math.round(Number.isFinite(padding) ? padding : 0)));
            const safeRad = Math.min(64, Math.max(0, Math.round(Number.isFinite(radius) ? radius : 0)));
            const iw = imgEl.naturalWidth || imgEl.width;
            const ih = imgEl.naturalHeight || imgEl.height;

            canvas.width = iw + safePad * 2;
            canvas.height = ih + safePad * 2;
            const ctx = canvas.getContext('2d');
            if (!ctx) return;

            if (useGradient) {
                const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
                if (useGradient.includes('#0D9488')) {
                    grad.addColorStop(0, '#0D9488');
                    grad.addColorStop(1, '#2563EB');
                } else {
                    grad.addColorStop(0, '#F59E0B');
                    grad.addColorStop(1, '#EC4899');
                }
                ctx.fillStyle = grad;
            } else {
                ctx.fillStyle = bgColor;
            }
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.save();
            if (shadow) {
                ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
                ctx.shadowBlur = Math.max(16, Math.round(safePad * 0.7));
                ctx.shadowOffsetY = Math.round(safePad * 0.25);
            }

            if (safeRad > 0) {
                ctx.beginPath();
                const x = safePad;
                const y = safePad;
                const r = Math.min(safeRad, iw / 2, ih / 2);
                ctx.moveTo(x + r, y);
                ctx.lineTo(x + iw - r, y);
                ctx.quadraticCurveTo(x + iw, y, x + iw, y + r);
                ctx.lineTo(x + iw, y + ih - r);
                ctx.quadraticCurveTo(x + iw, y + ih, x + iw - r, y + ih);
                ctx.lineTo(x + r, y + ih);
                ctx.quadraticCurveTo(x, y + ih, x, y + ih - r);
                ctx.lineTo(x, y + r);
                ctx.quadraticCurveTo(x, y, x + r, y);
                ctx.closePath();
                ctx.fillStyle = '#000000';
                ctx.fill();
                ctx.shadowColor = 'transparent';
                ctx.clip();
            }

            ctx.drawImage(imgEl, safePad, safePad, iw, ih);
            ctx.restore();
        },
        [bgColor, imgEl, padding, radius, shadow, useGradient]
    );

    useEffect(() => {
        if (canvasRef.current && imgEl) {
            drawFramed(canvasRef.current);
        }
    }, [drawFramed, imgEl]);

    const downloadFramed = (fmt: 'image/png' | 'image/webp') => {
        if (!canvasRef.current) return;
        const ext = fmt === 'image/webp' ? 'webp' : 'png';
        canvasRef.current.toBlob(
            (blob) => {
                if (!blob) return;
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `ri88-framed.${ext}`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            },
            fmt,
            0.94
        );
    };

    return (
        <div className="space-y-6">
            {!imgEl ? (
                <ImageDropzone onFiles={handleFiles} title="ارفع صورة لإضافة إطار وظل ناعم وزوايا دائرية" />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-7 bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-col items-center gap-3">
                        <canvas
                            ref={canvasRef}
                            className="max-h-[420px] max-w-full rounded-xl border border-border-subtle shadow-sm"
                        />
                        <button
                            type="button"
                            onClick={() => setImgEl(null)}
                            className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                        >
                            اختيار صورة أخرى
                        </button>
                    </div>

                    <div className="lg:col-span-5 bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                        <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold">
                                <span className="text-text-muted">الهامش (px)</span>
                                <span className="font-mono text-brand-primary" dir="ltr">{padding}px</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={200}
                                value={padding}
                                onChange={(e) => setPadding(Number(e.target.value))}
                                className="w-full accent-brand-primary cursor-pointer"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold">
                                <span className="text-text-muted">تدوير الزوايا (px)</span>
                                <span className="font-mono text-brand-primary" dir="ltr">{radius}px</span>
                            </div>
                            <input
                                type="range"
                                min={0}
                                max={64}
                                value={radius}
                                onChange={(e) => setRadius(Number(e.target.value))}
                                className="w-full accent-brand-primary cursor-pointer"
                            />
                        </div>

                        <div className="space-y-2">
                            <span className="text-xs font-bold text-text-muted block">لون الإطار / الخلفية</span>
                            <div className="flex flex-wrap items-center gap-2">
                                {BORDER_PRESETS.map((p) => (
                                    <button
                                        key={p.label}
                                        type="button"
                                        onClick={() => {
                                            if (p.bg.startsWith('linear')) {
                                                setUseGradient(p.bg);
                                            } else {
                                                setUseGradient(null);
                                                setBgColor(p.bg);
                                            }
                                        }}
                                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-surface-raised border border-border-subtle text-text-primary hover:border-brand-primary/50 cursor-pointer"
                                    >
                                        {p.label}
                                    </button>
                                ))}
                                <input
                                    type="color"
                                    value={bgColor}
                                    onChange={(e) => {
                                        setUseGradient(null);
                                        setBgColor(e.target.value);
                                    }}
                                    aria-label="لون إطار مخصص"
                                    className="w-9 h-8 rounded-lg border border-border-subtle cursor-pointer"
                                />
                            </div>
                        </div>

                        <ToolCheckbox label="إضافة ظل ناعم" checked={shadow} onChange={setShadow} />

                        <div className="grid grid-cols-2 gap-2 pt-2">
                            <ToolButton onClick={() => downloadFramed('image/png')} variant="primary">
                                <Download className="w-4 h-4" />
                                تحميل PNG
                            </ToolButton>
                            <ToolButton onClick={() => downloadFramed('image/webp')} variant="secondary">
                                <Download className="w-4 h-4" />
                                تحميل WebP
                            </ToolButton>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================================
// 6. Arabic-Friendly Meme Generator (img-meme)
// ============================================================================

function wrapCanvasLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    const lines: string[] = [];
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
        const test = `${current} ${words[i]}`;
        if (ctx.measureText(test).width <= maxWidth) {
            current = test;
        } else {
            lines.push(current);
            current = words[i];
        }
    }
    lines.push(current);
    return lines;
}

function MemeGenerator() {
    const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);
    const [topText, setTopText] = useState('لما يشتغل الكود من أول مرة');
    const [bottomText, setBottomText] = useState('بدون أي خطأ في الإنتاج');
    const [fontScale, setFontScale] = useState<number>(8);
    const [textColor, setTextColor] = useState<string>('#FFFFFF');
    const [uppercaseEn, setUppercaseEn] = useState<boolean>(false);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const urlRef = useRef<string | null>(null);

    useEffect(() => {
        return () => {
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        };
    }, []);

    const handleFiles = useCallback((files: File[]) => {
        const file = files[0];
        if (!file) return;
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        const url = URL.createObjectURL(file);
        urlRef.current = url;
        const img = new Image();
        img.onload = () => setImgEl(img);
        img.onerror = () => {
            if (urlRef.current === url) {
                URL.revokeObjectURL(url);
                urlRef.current = null;
            }
            setImgEl(null);
            toast.error('تعذر قراءة الصورة — يرجى التأكد من أن الملف صورة صالحة');
        };
        img.src = url;
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !imgEl) return;
        const w = imgEl.naturalWidth || imgEl.width;
        const h = imgEl.naturalHeight || imgEl.height;
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(imgEl, 0, 0, w, h);

        const fontSize = Math.max(20, Math.round((w * fontScale) / 100));
        ctx.font = `900 ${fontSize}px "IBM Plex Sans Arabic", "Cairo", sans-serif`;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(4, Math.round(fontSize * 0.16));
        ctx.strokeStyle = '#000000';
        ctx.fillStyle = textColor;

        const maxWidth = w * 0.92;
        const lineHeight = fontSize * 1.25;

        const topStr = uppercaseEn ? topText.toUpperCase() : topText;
        const bottomStr = uppercaseEn ? bottomText.toUpperCase() : bottomText;

        if (topStr.trim()) {
            const topLines = wrapCanvasLines(ctx, topStr, maxWidth);
            ctx.textBaseline = 'top';
            topLines.forEach((line, idx) => {
                const y = Math.round(h * 0.04 + idx * lineHeight);
                ctx.strokeText(line, w / 2, y);
                ctx.fillText(line, w / 2, y);
            });
        }

        if (bottomStr.trim()) {
            const bottomLines = wrapCanvasLines(ctx, bottomStr, maxWidth);
            ctx.textBaseline = 'bottom';
            bottomLines.forEach((line, idx) => {
                const fromBottom = (bottomLines.length - 1 - idx) * lineHeight;
                const y = Math.round(h * 0.96 - fromBottom);
                ctx.strokeText(line, w / 2, y);
                ctx.fillText(line, w / 2, y);
            });
        }
    }, [bottomText, fontScale, imgEl, textColor, topText, uppercaseEn]);

    const downloadMeme = (fmt: 'image/png' | 'image/jpeg' | 'image/webp') => {
        if (!canvasRef.current) return;
        const ext = fmt === 'image/jpeg' ? 'jpg' : fmt === 'image/webp' ? 'webp' : 'png';
        canvasRef.current.toBlob(
            (blob) => {
                if (!blob) return;
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `ri88-meme.${ext}`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            },
            fmt,
            0.92
        );
    };

    return (
        <div className="space-y-6">
            {!imgEl ? (
                <ImageDropzone onFiles={handleFiles} title="ارفع صورة لكتابة الميمز بالعربية والإنجليزية" />
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-7 bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-col items-center gap-3">
                        <canvas
                            ref={canvasRef}
                            className="max-h-[440px] max-w-full rounded-xl border border-border-subtle"
                        />
                        <button
                            type="button"
                            onClick={() => setImgEl(null)}
                            className="text-xs font-bold text-brand-primary hover:underline cursor-pointer"
                        >
                            اختيار صورة أخرى
                        </button>
                    </div>

                    <div className="lg:col-span-5 bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">النص العلوي</label>
                            <ToolInput value={topText} onChange={(e) => setTopText(e.target.value)} placeholder="النص العلوي..." />
                        </div>
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">النص السفلي</label>
                            <ToolInput value={bottomText} onChange={(e) => setBottomText(e.target.value)} placeholder="النص السفلي..." />
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold">
                                <span className="text-text-muted">حجم الخط</span>
                                <span className="font-mono text-brand-primary" dir="ltr">{fontScale}%</span>
                            </div>
                            <input
                                type="range"
                                min={4}
                                max={14}
                                value={fontScale}
                                onChange={(e) => setFontScale(Number(e.target.value))}
                                className="w-full accent-brand-primary cursor-pointer"
                            />
                        </div>

                        <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-bold text-text-muted">لون النص</span>
                            <input
                                type="color"
                                value={textColor}
                                onChange={(e) => setTextColor(e.target.value)}
                                className="w-10 h-9 rounded-lg border border-border-subtle cursor-pointer"
                            />
                        </div>

                        <ToolCheckbox
                            label="تحويل الحروف الإنجليزية لكبيرة (UPPERCASE)"
                            checked={uppercaseEn}
                            onChange={setUppercaseEn}
                        />

                        <div className="grid grid-cols-3 gap-2 pt-2">
                            <ToolButton size="sm" variant="primary" onClick={() => downloadMeme('image/png')}>
                                <Download className="w-3.5 h-3.5" /> PNG
                            </ToolButton>
                            <ToolButton size="sm" variant="secondary" onClick={() => downloadMeme('image/jpeg')}>
                                <Download className="w-3.5 h-3.5" /> JPG
                            </ToolButton>
                            <ToolButton size="sm" variant="outline" onClick={() => downloadMeme('image/webp')}>
                                <Download className="w-3.5 h-3.5" /> WebP
                            </ToolButton>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

const MediaModuleLoader = () => (
    <div className="flex flex-col items-center justify-center py-20 h-full w-full" dir="rtl">
        <Loader2 className="w-10 h-10 text-brand-primary animate-spin mb-4" aria-hidden="true" />
        <p className="text-text-muted font-cairo animate-pulse">جاري تحميل الأداة...</p>
    </div>
);

const ImageStudioV3 = dynamic(
    () => import('./images/ImageStudioV3').then((m) => m.ImageStudioV3),
    { loading: () => <MediaModuleLoader /> }
);
const MediaStudioV3 = dynamic(
    () => import('./media/MediaStudioV3').then((m) => m.MediaStudioV3),
    { loading: () => <MediaModuleLoader /> }
);

// ============================================================================
// Main MediaTools Switch Barrel (Exact 17 Surviving Slugs: 11 Existing + 4 Image v3 + 2 Media v3)
// ============================================================================

export default function MediaTools({ toolId }: { toolId: string }) {
    switch (toolId) {
        case 'img-compress':
            return <BatchImageStudio mode="compress" />;
        case 'img-webp':
            return <BatchImageStudio mode="webp" />;
        case 'img-resize':
            return <BatchImageStudio mode="resize" />;
        case 'img-social':
            return <SocialImageCropper defaultMode="social" />;
        case 'img-crop':
            return <SocialImageCropper defaultMode="crop" />;
        case 'img-filter':
            return <ImageFilters />;
        case 'media-rec':
            return <VoiceRecorder />;
        case 'media-screen-rec':
            return <ScreenRecorder />;
        case 'img-meta':
            return <ImageMetaStripper />;
        case 'img-border':
            return <ImageBorder />;
        case 'img-meme':
            return <MemeGenerator />;
        case 'img-bg-remove':
            return <ImageStudioV3 toolId="img-bg-remove" />;
        case 'img-mockup':
            return <ImageStudioV3 toolId="img-mockup" />;
        case 'img-watermark':
            return <ImageStudioV3 toolId="img-watermark" />;
        case 'img-collage':
            return <ImageStudioV3 toolId="img-collage" />;
        case 'audio-trimmer':
            return <MediaStudioV3 toolId="audio-trimmer" />;
        case 'video-to-gif':
            return <MediaStudioV3 toolId="video-to-gif" />;
        default:
            return null;
    }
}
