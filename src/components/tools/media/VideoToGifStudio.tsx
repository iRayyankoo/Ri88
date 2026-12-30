"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import NextImage from 'next/image';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect } from '../ToolUi';
import {
    MAX_GIF_DURATION_SEC,
    buildVideoOutputFilename,
    clampVideoRange,
    computeFrameTimestamps,
    computeGifDimensions,
    encodeRgbaFramesToGif,
    fpsToDelayMs,
    type GifFrameInput,
} from '@/lib/tools/videoGifEngine';
import {
    createStoreZip,
    formatFileSize,
    pickSupportedVideoMime,
    type ZipEntry,
} from '@/lib/tools/media';
import {
    AlertCircle,
    Archive,
    Camera,
    Download,
    Film,
    Image as ImageIcon,
    Loader2,
    Scissors,
    ShieldCheck,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

type StudioTab = 'gif' | 'frames' | 'webm';

interface CapturedFrameItem {
    id: string;
    timeSec: number;
    filename: string;
    url: string;
    bytes: Uint8Array;
    width: number;
    height: number;
}

interface GeneratedArtifact {
    url: string;
    filename: string;
    sizeBytes: number;
    frameCount?: number;
    width?: number;
    height?: number;
}

function createAbortError(): Error {
    if (typeof DOMException !== 'undefined') {
        return new DOMException('تم إلغاء العملية', 'AbortError');
    }
    const err = new Error('تم إلغاء العملية');
    err.name = 'AbortError';
    return err;
}

async function seekVideoTo(
    video: HTMLVideoElement,
    timeSec: number,
    signal?: AbortSignal,
    timeoutMs = 2500
): Promise<void> {
    if (signal?.aborted) throw createAbortError();
    const safeTarget = Math.max(0, Number.isFinite(timeSec) ? timeSec : 0);

    if (
        !video.seeking &&
        Math.abs(video.currentTime - safeTarget) < 0.005 &&
        video.readyState >= 2
    ) {
        return;
    }

    await new Promise<void>((resolve, reject) => {
        let settled = false;
        const finish = (err?: Error) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('error', onError);
            signal?.removeEventListener('abort', onAbort);
            if (err) reject(err);
            else resolve();
        };

        const onSeeked = () => finish();
        const onError = () => finish(new Error('تعذر الانتقال إلى هذا الإطار في الفيديو'));
        const onAbort = () => finish(createAbortError());

        const timer = setTimeout(() => {
            // If frame decoded without firing seeked, continue gracefully
            finish();
        }, timeoutMs);

        video.addEventListener('seeked', onSeeked, { once: true });
        video.addEventListener('error', onError, { once: true });
        signal?.addEventListener('abort', onAbort, { once: true });

        try {
            video.currentTime = safeTarget;
        } catch {
            finish();
        }
    });
}

async function resolveFiniteVideoDuration(video: HTMLVideoElement): Promise<number> {
    if (Number.isFinite(video.duration) && video.duration > 0) {
        return video.duration;
    }

    // MediaRecorder WebM blobs often report duration === Infinity until probed
    const probed = await new Promise<number>((resolve) => {
        let settled = false;
        const done = (val: number) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            video.removeEventListener('timeupdate', onUpdate);
            video.removeEventListener('seeked', onUpdate);
            resolve(val);
        };

        const onUpdate = () => {
            const candidate =
                Number.isFinite(video.duration) && video.duration > 0
                    ? video.duration
                    : Number.isFinite(video.currentTime) && video.currentTime > 0
                        ? video.currentTime
                        : 5;
            done(candidate);
        };

        const timer = setTimeout(() => done(5), 1500);
        video.addEventListener('timeupdate', onUpdate, { once: true });
        video.addEventListener('seeked', onUpdate, { once: true });
        try {
            video.currentTime = 1e7;
        } catch {
            done(5);
        }
    });

    try {
        video.currentTime = 0;
    } catch {
        // ignore reset error
    }
    return Number.isFinite(probed) && probed > 0 ? probed : 5;
}

function downloadBlobImmediate(blob: Blob, filename: string): string {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    try {
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        return url;
    } catch (err) {
        URL.revokeObjectURL(url);
        throw err;
    } finally {
        a.remove();
    }
}

export function VideoToGifStudio() {
    const [activeTab, setActiveTab] = useState<StudioTab>('gif');
    const [videoFile, setVideoFile] = useState<File | null>(null);
    const [videoUrl, setVideoUrl] = useState<string | null>(null);
    const [videoDuration, setVideoDuration] = useState<number>(0);
    const [videoDims, setVideoDims] = useState<{ width: number; height: number }>({
        width: 0,
        height: 0,
    });

    const [startSecRaw, setStartSecRaw] = useState('0');
    const [endSecRaw, setEndSecRaw] = useState('5');
    const [fps, setFps] = useState<number>(10);
    const [targetWidth, setTargetWidth] = useState<number>(480);
    const [maxColors, setMaxColors] = useState<number>(128);
    const [loopForever, setLoopForever] = useState<boolean>(true);
    const [frameIntervalRaw, setFrameIntervalRaw] = useState('1');

    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    const [isProcessing, setIsProcessing] = useState(false);
    const [progressPct, setProgressPct] = useState(0);
    const [progressLabel, setProgressLabel] = useState('');

    const [gifResult, setGifResult] = useState<GeneratedArtifact | null>(null);
    const [webmResult, setWebmResult] = useState<GeneratedArtifact | null>(null);
    const [capturedFrames, setCapturedFrames] = useState<CapturedFrameItem[]>([]);

    const videoRef = useRef<HTMLVideoElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const activeRecorderRef = useRef<MediaRecorder | null>(null);
    const activeStreamRef = useRef<MediaStream | null>(null);

    const videoUrlRef = useRef<string | null>(null);
    const gifUrlRef = useRef<string | null>(null);
    const webmUrlRef = useRef<string | null>(null);
    const frameUrlsRef = useRef<string[]>([]);

    const mediaRecorderSupport = useMemo(() => {
        if (typeof window === 'undefined') {
            return { supported: true, mimeType: 'video/webm', extension: 'webm' as const };
        }
        const hasRecorder = typeof MediaRecorder !== 'undefined';
        const hasCapture =
            typeof HTMLCanvasElement !== 'undefined' &&
            typeof HTMLCanvasElement.prototype.captureStream === 'function';
        if (!hasRecorder || !hasCapture) {
            return { supported: false, mimeType: '', extension: 'webm' as const };
        }
        const picked = pickSupportedVideoMime();
        return {
            supported: true,
            mimeType: picked.mimeType,
            extension: picked.extension,
        };
    }, []);

    const revokeGeneratedResources = useCallback(() => {
        if (gifUrlRef.current) {
            URL.revokeObjectURL(gifUrlRef.current);
            gifUrlRef.current = null;
        }
        if (webmUrlRef.current) {
            URL.revokeObjectURL(webmUrlRef.current);
            webmUrlRef.current = null;
        }
        for (const u of frameUrlsRef.current) {
            URL.revokeObjectURL(u);
        }
        frameUrlsRef.current = [];
        setGifResult(null);
        setWebmResult(null);
        setCapturedFrames([]);
    }, []);

    const stopActiveJobs = useCallback(() => {
        abortRef.current?.abort();
        abortRef.current = null;
        if (activeRecorderRef.current && activeRecorderRef.current.state !== 'inactive') {
            try {
                activeRecorderRef.current.stop();
            } catch {
                // ignore
            }
        }
        activeRecorderRef.current = null;
        if (activeStreamRef.current) {
            for (const track of activeStreamRef.current.getTracks()) {
                track.stop();
            }
            activeStreamRef.current = null;
        }
    }, []);

    // Full cleanup on unmount
    useEffect(() => {
        return () => {
            stopActiveJobs();
            if (videoUrlRef.current) {
                URL.revokeObjectURL(videoUrlRef.current);
                videoUrlRef.current = null;
            }
            if (gifUrlRef.current) URL.revokeObjectURL(gifUrlRef.current);
            if (webmUrlRef.current) URL.revokeObjectURL(webmUrlRef.current);
            for (const u of frameUrlsRef.current) {
                URL.revokeObjectURL(u);
            }
        };
    }, [stopActiveJobs]);

    const handleFileSelected = (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        const file = fileList[0];

        stopActiveJobs();
        revokeGeneratedResources();
        setErrorMessage(null);

        if (videoUrlRef.current) {
            URL.revokeObjectURL(videoUrlRef.current);
            videoUrlRef.current = null;
        }

        const nextUrl = URL.createObjectURL(file);
        videoUrlRef.current = nextUrl;
        setVideoFile(file);
        setVideoUrl(nextUrl);
        setVideoDuration(0);
        setVideoDims({ width: 0, height: 0 });
        setStartSecRaw('0');
        setEndSecRaw('5');
    };

    const handleVideoLoadedMetadata = async () => {
        const video = videoRef.current;
        const currentUrl = videoUrlRef.current;
        if (!video || !currentUrl) return;

        const w = video.videoWidth || 0;
        const h = video.videoHeight || 0;
        if (w <= 0 || h <= 0) {
            stopActiveJobs();
            revokeGeneratedResources();
            if (videoUrlRef.current) {
                URL.revokeObjectURL(videoUrlRef.current);
                videoUrlRef.current = null;
            }
            setVideoFile(null);
            setVideoUrl(null);
            setVideoDuration(0);
            setVideoDims({ width: 0, height: 0 });
            if (fileInputRef.current) fileInputRef.current.value = '';
            const msg =
                'هذا الملف لا يحتوي على مسار فيديو مرئي — استخدم أداة قص الصوت بدلاً من ذلك.';
            setErrorMessage(msg);
            toast.error(msg);
            return;
        }
        setVideoDims({ width: w, height: h });

        const finiteDuration = await resolveFiniteVideoDuration(video);
        if (videoUrlRef.current !== currentUrl) return;

        setVideoDuration(finiteDuration);
        setStartSecRaw('0');
        setEndSecRaw(Math.min(finiteDuration, MAX_GIF_DURATION_SEC).toFixed(2));
    };

    const handleVideoError = () => {
        stopActiveJobs();
        revokeGeneratedResources();
        if (videoUrlRef.current) {
            URL.revokeObjectURL(videoUrlRef.current);
            videoUrlRef.current = null;
        }
        setVideoFile(null);
        setVideoUrl(null);
        setVideoDuration(0);
        setVideoDims({ width: 0, height: 0 });

        const msg =
            'تعذر تشغيل ملف الفيديو — تأكد أن الملف سليم وبصيغة MP4 أو WebM أو MOV مدعومة في المتصفح.';
        setErrorMessage(msg);
        toast.error(msg);
    };

    const handleClearVideo = () => {
        stopActiveJobs();
        revokeGeneratedResources();
        if (videoUrlRef.current) {
            URL.revokeObjectURL(videoUrlRef.current);
            videoUrlRef.current = null;
        }
        setVideoFile(null);
        setVideoUrl(null);
        setVideoDuration(0);
        setVideoDims({ width: 0, height: 0 });
        setErrorMessage(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const effectiveGifRange = useMemo(
        () =>
            clampVideoRange(
                Number(startSecRaw),
                Number(endSecRaw),
                videoDuration > 0 ? videoDuration : 5,
                MAX_GIF_DURATION_SEC
            ),
        [startSecRaw, endSecRaw, videoDuration]
    );

    const effectiveGifDims = useMemo(
        () =>
            computeGifDimensions(
                videoDims.width || 480,
                videoDims.height || 270,
                targetWidth
            ),
        [videoDims.width, videoDims.height, targetWidth]
    );

    const handleExportGif = async () => {
        const video = videoRef.current;
        if (!video || !videoFile || isProcessing) return;
        if (video.videoWidth === 0 || video.videoHeight === 0) {
            const msg = 'الفيديو غير جاهز بعد — يرجى الانتظار لحظة حتى تكتمل المعاينة.';
            setErrorMessage(msg);
            toast.error(msg);
            return;
        }

        setErrorMessage(null);
        const controller = new AbortController();
        abortRef.current = controller;
        setIsProcessing(true);
        setProgressPct(0);
        setProgressLabel('جاري التقاط إطارات الفيديو...');

        try {
            video.pause();
            const duration =
                Number.isFinite(video.duration) && video.duration > 0
                    ? video.duration
                    : videoDuration > 0
                        ? videoDuration
                        : 5;
            const range = clampVideoRange(
                Number(startSecRaw),
                Number(endSecRaw),
                duration,
                MAX_GIF_DURATION_SEC
            );
            const timestamps = computeFrameTimestamps(range.startSec, range.endSec, fps);
            const dims = computeGifDimensions(video.videoWidth, video.videoHeight, targetWidth);

            const canvas = document.createElement('canvas');
            canvas.width = dims.width;
            canvas.height = dims.height;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) throw new Error('تعذر تهيئة Canvas لالتقاط الإطارات');

            const frames: GifFrameInput[] = [];
            const delayMs = fpsToDelayMs(fps);
            let lastActualTime = -1;

            for (let i = 0; i < timestamps.length; i += 1) {
                if (controller.signal.aborted) throw createAbortError();
                const ts = timestamps[i];
                await seekVideoTo(video, ts, controller.signal, 2000);

                if (i > 0 && video.ended && Math.abs(video.currentTime - lastActualTime) < 0.002) {
                    break;
                }
                lastActualTime = video.currentTime;

                ctx.drawImage(video, 0, 0, dims.width, dims.height);
                const imgData = ctx.getImageData(0, 0, dims.width, dims.height);
                frames.push({
                    rgba: new Uint8Array(imgData.data.buffer.slice(0)),
                    width: dims.width,
                    height: dims.height,
                    delayMs,
                });

                setProgressPct(Math.round(((i + 1) / timestamps.length) * 60));
            }

            if (frames.length === 0) {
                throw new Error('لم يتم التقاط أي إطار صالح من الفيديو');
            }

            setProgressLabel('جاري ترميز ملف GIF89a محلياً...');
            const gifBytes = await encodeRgbaFramesToGif(frames, {
                fps,
                maxColors,
                repeat: loopForever ? 0 : -1,
                signal: controller.signal,
                onProgress: (ratio) => setProgressPct(60 + Math.round(ratio * 40)),
            });

            const gifBlob = new Blob([gifBytes.slice().buffer], { type: 'image/gif' });
            const filename = buildVideoOutputFilename(videoFile.name, 'gif', `${dims.width}w`);

            const url = downloadBlobImmediate(gifBlob, filename);
            if (gifUrlRef.current) URL.revokeObjectURL(gifUrlRef.current);
            gifUrlRef.current = url;
            setGifResult({
                url,
                filename,
                sizeBytes: gifBlob.size,
                frameCount: frames.length,
                width: dims.width,
                height: dims.height,
            });
            toast.success(`تم إنشاء وتحميل ملف GIF بنجاح (${frames.length} إطار)`);
        } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') {
                toast.info('تم إلغاء إنشاء GIF');
            } else {
                const msg =
                    err instanceof Error ? err.message : 'تعذر تحويل الفيديو إلى GIF.';
                setErrorMessage(msg);
                toast.error(msg);
            }
        } finally {
            if (abortRef.current === controller) {
                setIsProcessing(false);
                setProgressLabel('');
                abortRef.current = null;
            }
        }
    };

    const captureCurrentVideoFrameAsPng = async (
        video: HTMLVideoElement,
        baseName: string,
        timeSec: number
    ): Promise<CapturedFrameItem> => {
        const w = video.videoWidth;
        const h = video.videoHeight;
        if (w <= 0 || h <= 0) {
            throw new Error('أبعاد الفيديو غير متاحة لالتقاط اللقطة');
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة Canvas للالتقاط');
        ctx.drawImage(video, 0, 0, w, h);

        const pngBlob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
                (b) => (b ? resolve(b) : reject(new Error('فشل توليد لقطة PNG'))),
                'image/png'
            );
        });
        const bytes = new Uint8Array(await pngBlob.arrayBuffer());
        const suffix = `frame_${timeSec.toFixed(2).replace('.', '_')}s`;
        const filename = buildVideoOutputFilename(baseName, 'png', suffix);
        const url = URL.createObjectURL(pngBlob);
        frameUrlsRef.current.push(url);

        return {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            timeSec,
            filename,
            url,
            bytes,
            width: w,
            height: h,
        };
    };

    const handleCaptureSingleFrame = async () => {
        const video = videoRef.current;
        if (!video || !videoFile || isProcessing) return;
        setErrorMessage(null);

        try {
            video.pause();
            const item = await captureCurrentVideoFrameAsPng(
                video,
                videoFile.name,
                video.currentTime || 0
            );
            setCapturedFrames((prev) => [item, ...prev]);

            const a = document.createElement('a');
            try {
                a.href = item.url;
                a.download = item.filename;
                document.body.appendChild(a);
                a.click();
            } finally {
                a.remove();
            }

            toast.success(`تم التقاط وتحميل لقطة PNG (${item.width}×${item.height})`);
        } catch (err) {
            const msg = err instanceof Error ? err.message : 'تعذر التقاط لقطة PNG من الفيديو.';
            setErrorMessage(msg);
            toast.error(msg);
        }
    };

    const handleExtractIntervalFrames = async () => {
        const video = videoRef.current;
        if (!video || !videoFile || isProcessing) return;
        setErrorMessage(null);

        const interval = Math.max(0.2, Number(frameIntervalRaw) || 1);
        const duration =
            Number.isFinite(video.duration) && video.duration > 0
                ? video.duration
                : videoDuration > 0
                    ? videoDuration
                    : 5;
        const range = clampVideoRange(Number(startSecRaw), Number(endSecRaw), duration, 60);

        const controller = new AbortController();
        abortRef.current = controller;
        setIsProcessing(true);
        setProgressPct(0);
        setProgressLabel('جاري استخراج اللقطات...');

        const extracted: CapturedFrameItem[] = [];
        try {
            video.pause();
            const times: number[] = [];
            for (let t = range.startSec; t <= range.endSec + 0.001 && times.length < 30; t += interval) {
                times.push(Number(Math.min(range.endSec, t).toFixed(3)));
            }
            if (times.length === 0) times.push(range.startSec);

            for (let i = 0; i < times.length; i += 1) {
                if (controller.signal.aborted) throw createAbortError();
                await seekVideoTo(video, times[i], controller.signal, 2000);
                if (controller.signal.aborted) throw createAbortError();
                const item = await captureCurrentVideoFrameAsPng(video, videoFile.name, times[i]);
                extracted.push(item);
                setProgressPct(Math.round(((i + 1) / times.length) * 100));
            }

            if (controller.signal.aborted) throw createAbortError();
            setCapturedFrames((prev) => [...extracted, ...prev]);
            toast.success(`تم استخراج ${extracted.length} لقطات PNG بنجاح`);
        } catch (err) {
            if (extracted.length > 0) {
                const leakedUrls = new Set(extracted.map((item) => item.url));
                for (const url of leakedUrls) {
                    URL.revokeObjectURL(url);
                }
                frameUrlsRef.current = frameUrlsRef.current.filter((u) => !leakedUrls.has(u));
            }
            if (err instanceof Error && err.name === 'AbortError') {
                toast.info('تم إلغاء استخراج اللقطات');
            } else {
                const msg = err instanceof Error ? err.message : 'تعذر استخراج اللقطات.';
                setErrorMessage(msg);
                toast.error(msg);
            }
        } finally {
            if (abortRef.current === controller) {
                setIsProcessing(false);
                setProgressLabel('');
                abortRef.current = null;
            }
        }
    };

    const handleDownloadFramesZip = () => {
        if (capturedFrames.length === 0 || !videoFile) return;
        try {
            const entries: ZipEntry[] = capturedFrames.map((f) => ({
                name: f.filename,
                data: f.bytes,
            }));
            const zipBytes = createStoreZip(entries);
            const blob = new Blob([zipBytes.slice().buffer], { type: 'application/zip' });
            const filename = buildVideoOutputFilename(videoFile.name, 'zip', 'frames');
            const url = downloadBlobImmediate(blob, filename);
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            toast.success(`تم تحميل حزمة ZIP تحتوي على ${capturedFrames.length} لقطات`);
        } catch {
            toast.error('تعذر تحميل حزمة اللقطات بصيغة ZIP');
        }
    };

    const handleTrimWebm = async () => {
        const video = videoRef.current;
        if (!video || !videoFile || isProcessing || !mediaRecorderSupport.supported) return;
        if (video.videoWidth === 0 || video.videoHeight === 0) {
            const msg =
                'هذا الملف لا يحتوي على مسار فيديو مرئي — يرجى اختيار ملف فيديو صالح قبل القص.';
            setErrorMessage(msg);
            toast.error(msg);
            return;
        }
        setErrorMessage(null);

        const controller = new AbortController();
        abortRef.current = controller;
        setIsProcessing(true);
        setProgressPct(0);
        setProgressLabel('جاري قص وتسجيل المقطع بصيغة WebM...');

        try {
            const duration =
                Number.isFinite(video.duration) && video.duration > 0
                    ? video.duration
                    : videoDuration > 0
                        ? videoDuration
                        : 5;
            const range = clampVideoRange(Number(startSecRaw), Number(endSecRaw), duration, 60);
            const dims = computeGifDimensions(
                video.videoWidth,
                video.videoHeight,
                Math.min(1280, video.videoWidth)
            );

            const canvas = document.createElement('canvas');
            canvas.width = dims.width;
            canvas.height = dims.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('تعذر تهيئة Canvas للقص');

            video.pause();
            await seekVideoTo(video, range.startSec, controller.signal, 2500);

            const stream = canvas.captureStream(24);
            activeStreamRef.current = stream;

            const recorderOptions: MediaRecorderOptions = mediaRecorderSupport.mimeType
                ? { mimeType: mediaRecorderSupport.mimeType }
                : {};
            const recorder = new MediaRecorder(stream, recorderOptions);
            activeRecorderRef.current = recorder;

            const chunks: Blob[] = [];
            recorder.ondataavailable = (ev) => {
                if (ev.data && ev.data.size > 0) chunks.push(ev.data);
            };

            const stoppedPromise = new Promise<Blob>((resolve, reject) => {
                recorder.onstop = () => {
                    const mime = mediaRecorderSupport.mimeType || 'video/webm';
                    resolve(new Blob(chunks, { type: mime }));
                };
                recorder.onerror = () => reject(new Error('حدث خطأ أثناء تسجيل الفيديو المقصوص'));
            });
            // Prevent unhandledrejection if aborted or failed before awaiting stoppedPromise;
            // awaiting stoppedPromise below still propagates the original rejection on normal flow.
            stoppedPromise.catch(() => {});

            recorder.start(200);
            await video.play();

            await new Promise<void>((resolve, reject) => {
                let rafId = 0;
                const stopLoop = (err?: Error) => {
                    cancelAnimationFrame(rafId);
                    video.pause();
                    controller.signal.removeEventListener('abort', onAbort);
                    if (err) reject(err);
                    else resolve();
                };
                const onAbort = () => stopLoop(createAbortError());
                controller.signal.addEventListener('abort', onAbort, { once: true });

                const drawFrame = () => {
                    if (controller.signal.aborted) {
                        stopLoop(createAbortError());
                        return;
                    }
                    ctx.drawImage(video, 0, 0, dims.width, dims.height);
                    const pct =
                        range.durationSec > 0
                            ? Math.min(100, Math.round(((video.currentTime - range.startSec) / range.durationSec) * 100))
                            : 100;
                    setProgressPct(Math.max(0, pct));

                    if (video.ended || video.currentTime >= range.endSec) {
                        stopLoop();
                        return;
                    }
                    rafId = requestAnimationFrame(drawFrame);
                };
                rafId = requestAnimationFrame(drawFrame);
            });

            if (recorder.state !== 'inactive') {
                recorder.stop();
            }
            const webmBlob = await stoppedPromise;
            if (webmBlob.size === 0) {
                throw new Error('تعذر توليد ملف فيديو مقصوص صالح.');
            }
            const filename = buildVideoOutputFilename(
                videoFile.name,
                mediaRecorderSupport.extension,
                'trimmed'
            );

            const url = downloadBlobImmediate(webmBlob, filename);
            if (webmUrlRef.current) URL.revokeObjectURL(webmUrlRef.current);
            webmUrlRef.current = url;
            setWebmResult({
                url,
                filename,
                sizeBytes: webmBlob.size,
                width: dims.width,
                height: dims.height,
            });
            toast.success('تم قص وتصدير الفيديو بنجاح');
        } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') {
                toast.info('تم إلغاء قص الفيديو');
            } else {
                const msg = err instanceof Error ? err.message : 'تعذر قص الفيديو إلى WebM.';
                setErrorMessage(msg);
                toast.error(msg);
            }
        } finally {
            if (activeRecorderRef.current && activeRecorderRef.current.state !== 'inactive') {
                try {
                    activeRecorderRef.current.stop();
                } catch {
                    // Already stopped or inactive
                }
            }
            activeRecorderRef.current = null;
            if (activeStreamRef.current) {
                for (const track of activeStreamRef.current.getTracks()) track.stop();
                activeStreamRef.current = null;
            }
            if (abortRef.current === controller) {
                setIsProcessing(false);
                setProgressLabel('');
                abortRef.current = null;
            }
        }
    };

    return (
        <div className="space-y-5" dir="rtl">
            {/* Privacy Banner */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>معالجة فيديو محلية 100% — بدون رفع للخادم وبدون FFmpeg</span>
                </div>
                {videoFile && (
                    <ToolButton variant="ghost" size="sm" onClick={handleClearVideo} disabled={isProcessing}>
                        <Trash2 className="w-3.5 h-3.5 text-red-500" aria-hidden="true" />
                        <span className="text-red-500">إزالة الفيديو</span>
                    </ToolButton>
                )}
            </div>

            {/* Persistent File Upload Dropzone */}
            <div
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(false);
                    handleFileSelected(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all ${
                    isDraggingOver
                        ? 'border-brand-primary bg-brand-primary/10'
                        : 'border-border-subtle bg-surface-base hover:border-brand-primary/40'
                }`}
            >
                <input
                    ref={fileInputRef}
                    id="video-to-gif-file-input"
                    type="file"
                    accept="video/*,.mp4,.webm,.mov,.mkv,.ogv"
                    onChange={(e) => {
                        handleFileSelected(e.target.files);
                        e.target.value = '';
                    }}
                    className="sr-only"
                />
                <div className="flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
                        <Upload className="w-6 h-6" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-text-primary">
                            {videoFile
                                ? `الملف الحالي: ${videoFile.name} (${formatFileSize(videoFile.size)})`
                                : 'اسحب ملف الفيديو هنا أو اختر من جهازك'}
                        </p>
                        <p className="text-xs text-text-muted">
                            يدعم MP4، WebM، MOV — للتحويل إلى GIF89a أو استخراج لقطات PNG أو قص WebM
                        </p>
                    </div>
                    <ToolButton
                        variant={videoFile ? 'secondary' : 'primary'}
                        size="sm"
                        disabled={isProcessing}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        <Film className="w-4 h-4" aria-hidden="true" />
                        <span>{videoFile ? 'اختيار فيديو آخر' : 'اختيار ملف فيديو'}</span>
                    </ToolButton>
                </div>
            </div>

            {/* Error Alert Surface */}
            {errorMessage && (
                <div
                    role="alert"
                    data-testid="video-to-gif-error"
                    className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-center gap-3 text-xs sm:text-sm font-bold text-red-600 dark:text-red-400"
                >
                    <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                </div>
            )}

            {/* Video Preview + 3-Tab Studio */}
            {videoUrl && (
                <div className="space-y-5">
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                            <span className="font-bold text-text-primary">معاينة الفيديو</span>
                            <div className="flex items-center gap-3 font-mono" dir="ltr">
                                {videoDims.width > 0 && (
                                    <span>
                                        {videoDims.width}×{videoDims.height}
                                    </span>
                                )}
                                {videoDuration > 0 && <span>{videoDuration.toFixed(2)}s</span>}
                            </div>
                        </div>
                        <video
                            ref={videoRef}
                            src={videoUrl}
                            preload="auto"
                            muted
                            playsInline
                            controls
                            onLoadedMetadata={() => void handleVideoLoadedMetadata()}
                            onError={handleVideoError}
                            className="w-full max-h-[360px] rounded-xl bg-black block"
                        />
                    </div>

                    {/* 3 Studio Tabs */}
                    <div
                        role="tablist"
                        aria-label="أوضاع معالجة الفيديو"
                        className="flex flex-wrap items-center gap-2 bg-surface-base border border-border-subtle rounded-2xl p-2"
                    >
                        {(
                            [
                                { id: 'gif', label: 'تحويل إلى GIF', icon: Film },
                                { id: 'frames', label: 'استخراج لقطات PNG', icon: Camera },
                                { id: 'webm', label: 'قص فيديو WebM', icon: Scissors },
                            ] as const
                        ).map((tab) => {
                            const Icon = tab.icon;
                            const active = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex-1 min-w-[150px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                                        active
                                            ? 'bg-brand-primary text-white shadow-sm'
                                            : 'text-text-primary hover:bg-surface-raised'
                                    }`}
                                >
                                    <Icon className="w-4 h-4" aria-hidden="true" />
                                    <span>{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Shared Progress Bar when Processing */}
                    {isProcessing && (
                        <div className="bg-surface-base border border-brand-primary/30 rounded-2xl p-4 space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-xs font-bold">
                                <span className="text-brand-primary flex items-center gap-2">
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                    <span>{progressLabel || 'جاري المعالجة...'}</span>
                                </span>
                                <div className="flex items-center gap-2">
                                    <span className="font-mono text-text-primary" dir="ltr">
                                        {progressPct}%
                                    </span>
                                    <ToolButton
                                        variant="outline"
                                        size="sm"
                                        onClick={() => abortRef.current?.abort()}
                                    >
                                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>إلغاء</span>
                                    </ToolButton>
                                </div>
                            </div>
                            <div className="w-full h-2 rounded-full bg-surface-raised overflow-hidden">
                                <div
                                    className="h-full bg-brand-primary transition-all duration-150"
                                    style={{ width: `${progressPct}%` }}
                                />
                            </div>
                        </div>
                    )}

                    {/* TAB 1: Convert to GIF */}
                    {activeTab === 'gif' && (
                        <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="gif-start-sec"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        بداية المقطع (ثانية)
                                    </label>
                                    <ToolInput
                                        id="gif-start-sec"
                                        type="number"
                                        min={0}
                                        step={0.1}
                                        dir="ltr"
                                        value={startSecRaw}
                                        onChange={(e) => setStartSecRaw(e.target.value)}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="gif-end-sec"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        نهاية المقطع (حد أقصى 15ث)
                                    </label>
                                    <ToolInput
                                        id="gif-end-sec"
                                        type="number"
                                        min={0.1}
                                        step={0.1}
                                        dir="ltr"
                                        value={endSecRaw}
                                        onChange={(e) => setEndSecRaw(e.target.value)}
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="gif-fps"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        الإطارات بالثانية (FPS)
                                    </label>
                                    <ToolSelect
                                        id="gif-fps"
                                        value={String(fps)}
                                        onChange={(e) => setFps(Number(e.target.value) || 10)}
                                        aria-label="معدل الإطارات في الثانية"
                                    >
                                        <option value="5">5 FPS (خفيف)</option>
                                        <option value="8">8 FPS</option>
                                        <option value="10">10 FPS (متوازن)</option>
                                        <option value="12">12 FPS</option>
                                        <option value="15">15 FPS (سلس)</option>
                                    </ToolSelect>
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="gif-width"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        عرض GIF (بكسل)
                                    </label>
                                    <ToolSelect
                                        id="gif-width"
                                        value={String(targetWidth)}
                                        onChange={(e) => setTargetWidth(Number(e.target.value) || 480)}
                                        aria-label="عرض صورة GIF"
                                    >
                                        <option value="320">320 px</option>
                                        <option value="480">480 px (موصى به)</option>
                                        <option value="640">640 px</option>
                                        <option value="800">800 px (عالي)</option>
                                    </ToolSelect>
                                </div>

                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="gif-colors"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        عدد الألوان
                                    </label>
                                    <ToolSelect
                                        id="gif-colors"
                                        value={String(maxColors)}
                                        onChange={(e) => setMaxColors(Number(e.target.value) || 128)}
                                        aria-label="الحد الأقصى لألوان GIF"
                                    >
                                        <option value="64">64 لون (أصغر حجم)</option>
                                        <option value="128">128 لون (متوازن)</option>
                                        <option value="256">256 لون (أعلى دقة)</option>
                                    </ToolSelect>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border-subtle">
                                <div className="flex flex-wrap items-center gap-4">
                                    <ToolCheckbox
                                        label="تكرار مستمر (Loop Forever)"
                                        checked={loopForever}
                                        onChange={setLoopForever}
                                    />
                                    <span className="text-xs font-mono text-text-muted" dir="ltr">
                                        {effectiveGifDims.width}×{effectiveGifDims.height} •{' '}
                                        {effectiveGifRange.durationSec.toFixed(1)}s @ {fps} FPS
                                    </span>
                                </div>

                                <ToolButton
                                    variant="primary"
                                    size="lg"
                                    onClick={() => void handleExportGif()}
                                    disabled={isProcessing}
                                >
                                    <Download className="w-4 h-4" aria-hidden="true" />
                                    <span>تصدير GIF</span>
                                </ToolButton>
                            </div>

                            {gifResult && (
                                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                        <span>
                                            تم إنشاء GIF ({gifResult.width}×{gifResult.height} — {gifResult.frameCount} إطار)
                                        </span>
                                        <div className="flex items-center gap-3">
                                            <span className="font-mono" dir="ltr">
                                                {formatFileSize(gifResult.sizeBytes)}
                                            </span>
                                            <a
                                                href={gifResult.url}
                                                download={gifResult.filename}
                                                className="underline hover:opacity-80"
                                            >
                                                إعادة التحميل
                                            </a>
                                        </div>
                                    </div>
                                    <NextImage
                                        src={gifResult.url}
                                        alt="معاينة GIF الناتج"
                                        width={gifResult.width ?? 480}
                                        height={gifResult.height ?? 270}
                                        unoptimized
                                        className="max-h-72 w-auto h-auto rounded-xl border border-border-subtle mx-auto block"
                                    />
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 2: Extract PNG Frames */}
                    {activeTab === 'frames' && (
                        <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                            <div className="flex flex-wrap items-end justify-between gap-4">
                                <div className="flex flex-wrap items-center gap-3">
                                    <ToolButton
                                        variant="primary"
                                        size="lg"
                                        onClick={() => void handleCaptureSingleFrame()}
                                        disabled={isProcessing}
                                    >
                                        <Camera className="w-4 h-4" aria-hidden="true" />
                                        <span>التقاط وتحميل لقطة PNG</span>
                                    </ToolButton>

                                    <div className="flex items-end gap-2">
                                        <div className="w-36 space-y-1">
                                            <label
                                                htmlFor="frame-interval-sec"
                                                className="block text-[11px] font-bold text-text-muted"
                                            >
                                                الفاصل الزمني (ثانية)
                                            </label>
                                            <ToolInput
                                                id="frame-interval-sec"
                                                type="number"
                                                min={0.2}
                                                step={0.5}
                                                dir="ltr"
                                                value={frameIntervalRaw}
                                                onChange={(e) => setFrameIntervalRaw(e.target.value)}
                                            />
                                        </div>
                                        <ToolButton
                                            variant="secondary"
                                            size="md"
                                            onClick={() => void handleExtractIntervalFrames()}
                                            disabled={isProcessing}
                                        >
                                            <ImageIcon className="w-4 h-4" aria-hidden="true" />
                                            <span>استخراج عدة لقطات</span>
                                        </ToolButton>
                                    </div>
                                </div>

                                {capturedFrames.length > 0 && (
                                    <ToolButton
                                        variant="iridescent"
                                        size="md"
                                        onClick={handleDownloadFramesZip}
                                    >
                                        <Archive className="w-4 h-4" aria-hidden="true" />
                                        <span>تحميل الكل كـ ZIP ({capturedFrames.length})</span>
                                    </ToolButton>
                                )}
                            </div>

                            {capturedFrames.length > 0 && (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2 border-t border-border-subtle">
                                    {capturedFrames.map((frame) => (
                                        <div
                                            key={frame.id}
                                            className="rounded-xl overflow-hidden border border-border-subtle bg-surface-raised flex flex-col"
                                        >
                                            <NextImage
                                                src={frame.url}
                                                alt={`لقطة عند ${frame.timeSec.toFixed(2)} ثانية`}
                                                width={frame.width}
                                                height={frame.height}
                                                unoptimized
                                                className="w-full h-28 object-cover bg-black"
                                            />
                                            <div className="p-2 flex items-center justify-between gap-1 text-[11px]">
                                                <span className="font-mono text-text-muted" dir="ltr">
                                                    {frame.timeSec.toFixed(2)}s
                                                </span>
                                                <a
                                                    href={frame.url}
                                                    download={frame.filename}
                                                    className="font-bold text-brand-primary hover:underline"
                                                >
                                                    PNG
                                                </a>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* TAB 3: Trim WebM Video */}
                    {activeTab === 'webm' && (
                        <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                            {!mediaRecorderSupport.supported && (
                                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-700 dark:text-amber-300">
                                    المتصفح الحالي لا يدعم MediaRecorder لقص الفيديو إلى WebM؛ يمكنك استخدام تحويل GIF أو استخراج اللقطات PNG.
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="webm-start-sec"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        بداية القص (ثانية)
                                    </label>
                                    <ToolInput
                                        id="webm-start-sec"
                                        type="number"
                                        min={0}
                                        step={0.1}
                                        dir="ltr"
                                        value={startSecRaw}
                                        onChange={(e) => setStartSecRaw(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="webm-end-sec"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        نهاية القص (ثانية)
                                    </label>
                                    <ToolInput
                                        id="webm-end-sec"
                                        type="number"
                                        min={0.1}
                                        step={0.1}
                                        dir="ltr"
                                        value={endSecRaw}
                                        onChange={(e) => setEndSecRaw(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <span className="text-xs text-text-muted">
                                    يتم القص محلياً عبر Canvas و MediaRecorder بدون إعادة رفع الفيديو
                                </span>
                                <ToolButton
                                    variant="primary"
                                    size="lg"
                                    onClick={() => void handleTrimWebm()}
                                    disabled={isProcessing || !mediaRecorderSupport.supported}
                                >
                                    <Scissors className="w-4 h-4" aria-hidden="true" />
                                    <span>قص وتصدير WebM</span>
                                </ToolButton>
                            </div>

                            {webmResult && (
                                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                        <span>الفيديو المقصوص: {webmResult.filename}</span>
                                        <div className="flex items-center gap-3">
                                            <span className="font-mono" dir="ltr">
                                                {formatFileSize(webmResult.sizeBytes)}
                                            </span>
                                            <a
                                                href={webmResult.url}
                                                download={webmResult.filename}
                                                className="underline hover:opacity-80"
                                            >
                                                إعادة التحميل
                                            </a>
                                        </div>
                                    </div>
                                    <video
                                        src={webmResult.url}
                                        controls
                                        playsInline
                                        className="w-full max-h-64 rounded-xl bg-black"
                                    />
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
