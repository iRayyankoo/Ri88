"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolButton, ToolInput, ToolSelect } from '../ToolUi';
import {
    applyFadePcm,
    audioBufferToPcm,
    buildMediaFilename,
    concatPcmChannels,
    encodeMp3FromPcm,
    encodeWavPcm16,
    extractWaveformPeaks,
    formatAudioTime,
    getAudioDurationSec,
    pcmToAudioBuffer,
    trimPcmChannels,
    type FadeCurve,
    type Mp3BitrateKbps,
    type PcmAudioData,
} from '@/lib/tools/audioEngine';
import { formatFileSize } from '@/lib/tools/media';
import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    Download,
    Loader2,
    Music,
    Pause,
    Play,
    Plus,
    Scissors,
    ShieldCheck,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { toast } from 'sonner';

interface AudioClipItem {
    id: string;
    name: string;
    sizeBytes: number;
    pcm: PcmAudioData;
    durationSec: number;
}

interface ExportPreview {
    url: string;
    filename: string;
    sizeBytes: number;
    format: 'WAV' | 'MP3';
}

function getAudioContextConstructor(): (new () => AudioContext) | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
        AudioContext?: new () => AudioContext;
        webkitAudioContext?: new () => AudioContext;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function triggerBlobDownload(blob: Blob, filename: string): string {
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

function computeClipsTotalDurationSec(nextClips: AudioClipItem[], gapSec: number): number {
    if (nextClips.length === 0) return 0;
    if (nextClips.length === 1) return nextClips[0].durationSec;
    return getAudioDurationSec(
        concatPcmChannels(
            nextClips.map((c) => c.pcm),
            gapSec
        )
    );
}

export function AudioTrimmerStudio() {
    const [clips, setClips] = useState<AudioClipItem[]>([]);
    const [gapSecRaw, setGapSecRaw] = useState('0');
    const [startSecRaw, setStartSecRaw] = useState('0');
    const [endSecRaw, setEndSecRaw] = useState('0');
    const [fadeInRaw, setFadeInRaw] = useState('0');
    const [fadeOutRaw, setFadeOutRaw] = useState('0');
    const [fadeCurve, setFadeCurve] = useState<FadeCurve>('cosine');
    const [mp3Bitrate, setMp3Bitrate] = useState<Mp3BitrateKbps>(192);

    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [isDecoding, setIsDecoding] = useState(false);
    const [isPlaying, setIsPlaying] = useState(false);
    const [playheadSec, setPlayheadSec] = useState<number>(0);

    const [isExportingMp3, setIsExportingMp3] = useState(false);
    const [mp3ProgressPct, setMp3ProgressPct] = useState(0);
    const [exportPreview, setExportPreview] = useState<ExportPreview | null>(null);
    const [isDraggingOver, setIsDraggingOver] = useState(false);

    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const dragModeRef = useRef<'none' | 'start' | 'end' | 'scrub'>('none');

    const audioCtxRef = useRef<AudioContext | null>(null);
    const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
    const rafRef = useRef<number | null>(null);
    const mp3AbortRef = useRef<AbortController | null>(null);
    const previewUrlRef = useRef<string | null>(null);
    const clipsRef = useRef<AudioClipItem[]>([]);

    const gapSec = useMemo(() => {
        const parsed = Number(gapSecRaw);
        return Number.isFinite(parsed) && parsed > 0 ? Math.min(10, parsed) : 0;
    }, [gapSecRaw]);

    const mergedPcm = useMemo<PcmAudioData | null>(() => {
        if (clips.length === 0) return null;
        if (clips.length === 1) return clips[0].pcm;
        return concatPcmChannels(
            clips.map((c) => c.pcm),
            gapSec
        );
    }, [clips, gapSec]);

    const totalDurationSec = useMemo(
        () => (mergedPcm ? getAudioDurationSec(mergedPcm) : 0),
        [mergedPcm]
    );

    const startSec = useMemo(() => {
        const v = Number(startSecRaw);
        if (!Number.isFinite(v) || v < 0) return 0;
        return Math.min(v, totalDurationSec);
    }, [startSecRaw, totalDurationSec]);

    const endSec = useMemo(() => {
        const v = Number(endSecRaw);
        if (!Number.isFinite(v) || v <= 0) return totalDurationSec;
        return Math.min(Math.max(v, startSec), totalDurationSec);
    }, [endSecRaw, startSec, totalDurationSec]);

    const fadeInSec = useMemo(() => {
        const v = Number(fadeInRaw);
        return Number.isFinite(v) && v > 0 ? v : 0;
    }, [fadeInRaw]);

    const fadeOutSec = useMemo(() => {
        const v = Number(fadeOutRaw);
        return Number.isFinite(v) && v > 0 ? v : 0;
    }, [fadeOutRaw]);

    const peaks = useMemo(
        () => (mergedPcm ? extractWaveformPeaks(mergedPcm, 180) : new Float32Array(0)),
        [mergedPcm]
    );

    const stopPlayback = useCallback(() => {
        if (rafRef.current !== null) {
            cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
        if (activeSourceRef.current) {
            try {
                activeSourceRef.current.onended = null;
                activeSourceRef.current.stop();
                activeSourceRef.current.disconnect();
            } catch {
                // Already stopped
            }
            activeSourceRef.current = null;
        }
        setIsPlaying(false);
    }, []);

    const getOrCreateAudioContext = useCallback((): AudioContext => {
        if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
            return audioCtxRef.current;
        }
        const Ctor = getAudioContextConstructor();
        if (!Ctor) {
            throw new Error('المتصفح الحالي لا يدعم WebAudio API');
        }
        const ctx = new Ctor();
        audioCtxRef.current = ctx;
        return ctx;
    }, []);

    // Cleanup all WebAudio & URL resources on unmount
    useEffect(() => {
        return () => {
            mp3AbortRef.current?.abort();
            if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
            if (activeSourceRef.current) {
                try {
                    activeSourceRef.current.stop();
                    activeSourceRef.current.disconnect();
                } catch {
                    // ignore
                }
            }
            if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
                void audioCtxRef.current.close().catch(() => {});
            }
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
            }
        };
    }, []);

    // Draw interactive waveform canvas whenever peaks/trim/playhead update
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !mergedPcm || totalDurationSec <= 0) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const w = canvas.width;
        const h = canvas.height;
        const midY = h / 2;

        ctx.clearRect(0, 0, w, h);

        // Background
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);

        const startRatio = Math.max(0, Math.min(1, startSec / totalDurationSec));
        const endRatio = Math.max(startRatio, Math.min(1, endSec / totalDurationSec));
        const startX = startRatio * w;
        const endX = endRatio * w;

        // Selected region highlight
        ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
        ctx.fillRect(startX, 0, Math.max(1, endX - startX), h);

        // Center baseline
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(w, midY);
        ctx.stroke();

        // Peaks bars
        const barCount = peaks.length;
        if (barCount > 0) {
            const barWidth = w / barCount;
            for (let i = 0; i < barCount; i += 1) {
                const x = i * barWidth;
                const centerNorm = (i + 0.5) / barCount;
                const insideSelection = centerNorm >= startRatio && centerNorm <= endRatio;
                const amp = Math.max(0.04, peaks[i]) * (h * 0.42);

                ctx.fillStyle = insideSelection ? '#10b981' : 'rgba(148, 163, 184, 0.35)';
                ctx.fillRect(
                    x + 0.5,
                    midY - amp,
                    Math.max(1.5, barWidth - 1.2),
                    amp * 2
                );
            }
        }

        // Dim excluded sides
        ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
        if (startX > 0) ctx.fillRect(0, 0, startX, h);
        if (endX < w) ctx.fillRect(endX, 0, w - endX, h);

        // Start & End trim handles
        ctx.fillStyle = '#34d399';
        ctx.fillRect(Math.max(0, startX - 2), 0, 4, h);
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(Math.min(w - 4, endX - 2), 0, 4, h);

        // Playhead line
        if (playheadSec >= 0 && playheadSec <= totalDurationSec) {
            const px = (playheadSec / totalDurationSec) * w;
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(px, 0);
            ctx.lineTo(px, h);
            ctx.stroke();
        }
    }, [mergedPcm, peaks, startSec, endSec, totalDurationSec, playheadSec]);

    const commitClipList = (next: AudioClipItem[]) => {
        clipsRef.current = next;
        const nextTotal = computeClipsTotalDurationSec(next, gapSec);
        setClips(next);
        setStartSecRaw('0');
        setEndSecRaw(nextTotal.toFixed(2));
        setPlayheadSec(0);
    };

    const handleFilesSelected = async (fileList: FileList | null) => {
        if (!fileList || fileList.length === 0) return;
        stopPlayback();
        setErrorMessage(null);
        setIsDecoding(true);

        const decodedItems: AudioClipItem[] = [];
        let failedCount = 0;

        try {
            const ctx = getOrCreateAudioContext();
            const files = Array.from(fileList);

            for (const file of files) {
                try {
                    const arrayBuf = await file.arrayBuffer();
                    if (arrayBuf.byteLength === 0) {
                        failedCount += 1;
                        continue;
                    }
                    const audioBuffer = await ctx.decodeAudioData(arrayBuf.slice(0));
                    const pcm = audioBufferToPcm(audioBuffer);
                    const dur = getAudioDurationSec(pcm);
                    if (dur <= 0) {
                        failedCount += 1;
                        continue;
                    }
                    decodedItems.push({
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                        name: file.name,
                        sizeBytes: file.size,
                        pcm,
                        durationSec: dur,
                    });
                } catch {
                    failedCount += 1;
                }
            }
        } catch {
            failedCount = fileList.length;
        } finally {
            setIsDecoding(false);
        }

        if (decodedItems.length === 0) {
            const msg =
                'تعذر فك تشفير الملف الصوتي — الملف تالف أو بصيغة غير مدعومة (يدعم WAV و MP3 و OGG و M4A و WebM).';
            setErrorMessage(msg);
            toast.error(msg);
            return;
        }

        const next = [...clipsRef.current, ...decodedItems];
        commitClipList(next);

        if (failedCount > 0) {
            const warnMsg = `تم تحميل ${decodedItems.length} مقطع وتعذر فك تشفير ${failedCount} ملف غير صالح.`;
            setErrorMessage(warnMsg);
            toast.error(warnMsg);
        } else {
            toast.success(
                decodedItems.length === 1
                    ? `تم تحميل المقطع الصوتي: ${decodedItems[0].name}`
                    : `تم تحميل ${decodedItems.length} مقاطع صوتية للدمج`
            );
        }
    };

    const buildProcessedPcm = (): PcmAudioData | null => {
        if (!mergedPcm) return null;
        const rawStart = startSecRaw.trim() === '' ? Number.NaN : Number(startSecRaw);
        const rawEnd = endSecRaw.trim() === '' ? Number.NaN : Number(endSecRaw);
        if (
            !Number.isFinite(rawStart) ||
            !Number.isFinite(rawEnd) ||
            rawStart < 0 ||
            rawEnd <= rawStart ||
            rawStart >= totalDurationSec
        ) {
            const msg = 'نطاق القص غير صالح — يرجى التأكد من أن وقت النهاية أكبر من وقت البداية.';
            setErrorMessage(msg);
            toast.error(msg);
            return null;
        }
        const effectiveStart = Math.max(0, Math.min(rawStart, totalDurationSec));
        const effectiveEnd = Math.max(0, Math.min(rawEnd, totalDurationSec));
        if (effectiveEnd <= effectiveStart) {
            const msg = 'نطاق القص غير صالح — يرجى التأكد من أن وقت النهاية أكبر من وقت البداية.';
            setErrorMessage(msg);
            toast.error(msg);
            return null;
        }
        const trimmed = trimPcmChannels(mergedPcm, effectiveStart, effectiveEnd);
        if ((trimmed.channels[0]?.length ?? 0) === 0) {
            const msg = 'نطاق القص غير صالح — يرجى التأكد من أن وقت النهاية أكبر من وقت البداية.';
            setErrorMessage(msg);
            toast.error(msg);
            return null;
        }
        setErrorMessage(null);
        return applyFadePcm(trimmed, fadeInSec, fadeOutSec, fadeCurve);
    };

    const handleTogglePlayback = async () => {
        if (isPlaying) {
            stopPlayback();
            return;
        }
        const processed = buildProcessedPcm();
        if (!processed) return;

        try {
            const ctx = getOrCreateAudioContext();
            if (ctx.state === 'suspended') {
                await ctx.resume();
            }
            stopPlayback();

            const audioBuffer = pcmToAudioBuffer(ctx, processed);
            const source = ctx.createBufferSource();
            source.buffer = audioBuffer;
            source.connect(ctx.destination);

            const startedAt = ctx.currentTime;
            const clipStart = startSec;
            const clipDuration = audioBuffer.duration;

            source.onended = () => {
                setIsPlaying(false);
                setPlayheadSec(clipStart);
                if (rafRef.current !== null) {
                    cancelAnimationFrame(rafRef.current);
                    rafRef.current = null;
                }
            };

            activeSourceRef.current = source;
            source.start(0);
            setIsPlaying(true);

            const tick = () => {
                const elapsed = ctx.currentTime - startedAt;
                if (elapsed >= clipDuration) {
                    setPlayheadSec(clipStart + clipDuration);
                    return;
                }
                setPlayheadSec(clipStart + elapsed);
                rafRef.current = requestAnimationFrame(tick);
            };
            rafRef.current = requestAnimationFrame(tick);
        } catch {
            const msg = 'تعذر تشغيل معاينة الصوت في المتصفح الحالي.';
            setErrorMessage(msg);
            toast.error(msg);
        }
    };

    const updatePreviewResult = (blob: Blob, filename: string, format: 'WAV' | 'MP3') => {
        const url = triggerBlobDownload(blob, filename);
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
        }
        previewUrlRef.current = url;
        setExportPreview({
            url,
            filename,
            sizeBytes: blob.size,
            format,
        });
    };

    const handleExportWav = () => {
        setErrorMessage(null);
        const processed = buildProcessedPcm();
        if (!processed) return;

        try {
            const wavBytes = encodeWavPcm16(processed);
            const blob = new Blob([wavBytes.slice().buffer], { type: 'audio/wav' });
            const baseName = clips.length > 1 ? 'merged-audio.wav' : clips[0]?.name ?? 'audio.wav';
            const filename = buildMediaFilename(baseName, 'wav', 'ri88');
            updatePreviewResult(blob, filename, 'WAV');
            toast.success('تم تصدير وتحميل ملف WAV بجودة PCM 16-bit');
        } catch {
            const msg = 'فشل تصدير ملف WAV.';
            setErrorMessage(msg);
            toast.error(msg);
        }
    };

    const handleExportMp3 = async () => {
        if (isExportingMp3) return;
        setErrorMessage(null);
        const processed = buildProcessedPcm();
        if (!processed) return;

        const controller = new AbortController();
        mp3AbortRef.current = controller;
        setIsExportingMp3(true);
        setMp3ProgressPct(0);

        try {
            const mp3Bytes = await encodeMp3FromPcm(processed, {
                bitrateKbps: mp3Bitrate,
                signal: controller.signal,
                onProgress: (ratio) => setMp3ProgressPct(Math.round(ratio * 100)),
            });

            const blob = new Blob([mp3Bytes.slice().buffer], { type: 'audio/mpeg' });
            const baseName = clips.length > 1 ? 'merged-audio.mp3' : clips[0]?.name ?? 'audio.mp3';
            const filename = buildMediaFilename(baseName, 'mp3', `${mp3Bitrate}k`);
            updatePreviewResult(blob, filename, 'MP3');
            toast.success(`تم ترميز وتحميل ملف MP3 بمعدل ${mp3Bitrate} kbps`);
        } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') {
                toast.info('تم إلغاء تصدير MP3');
            } else {
                const msg = 'تعذر ترميز الصوت إلى صيغة MP3.';
                setErrorMessage(msg);
                toast.error(msg);
            }
        } finally {
            setIsExportingMp3(false);
            mp3AbortRef.current = null;
        }
    };

    const handleCancelMp3 = () => {
        mp3AbortRef.current?.abort();
    };

    const updateClipList = (updater: (prev: AudioClipItem[]) => AudioClipItem[]) => {
        stopPlayback();
        const next = updater(clipsRef.current);
        commitClipList(next);
    };

    const moveClip = (index: number, delta: -1 | 1) => {
        const target = index + delta;
        if (target < 0 || target >= clips.length) return;
        updateClipList((prev) => {
            const copy = [...prev];
            const [item] = copy.splice(index, 1);
            copy.splice(target, 0, item);
            return copy;
        });
    };

    const removeClip = (id: string) => {
        updateClipList((prev) => prev.filter((c) => c.id !== id));
    };

    const clearAll = () => {
        stopPlayback();
        mp3AbortRef.current?.abort();
        clipsRef.current = [];
        setClips([]);
        setStartSecRaw('0');
        setEndSecRaw('0');
        setFadeInRaw('0');
        setFadeOutRaw('0');
        setErrorMessage(null);
        setPlayheadSec(0);
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }
        setExportPreview(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const timeFromPointerEvent = (e: React.PointerEvent<HTMLCanvasElement>): number => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width <= 0 || totalDurationSec <= 0) return 0;
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        return ratio * totalDurationSec;
    };

    const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (totalDurationSec <= 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const t = timeFromPointerEvent(e);
        const threshold = Math.max(0.15, totalDurationSec * 0.03);

        if (Math.abs(t - startSec) <= threshold) {
            dragModeRef.current = 'start';
        } else if (Math.abs(t - endSec) <= threshold) {
            dragModeRef.current = 'end';
        } else {
            dragModeRef.current = 'scrub';
            setPlayheadSec(t);
        }
    };

    const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (dragModeRef.current === 'none' || totalDurationSec <= 0) return;
        const t = timeFromPointerEvent(e);
        if (dragModeRef.current === 'start') {
            const clamped = Math.max(0, Math.min(t, Math.max(0, endSec - 0.05)));
            setStartSecRaw(clamped.toFixed(2));
        } else if (dragModeRef.current === 'end') {
            const clamped = Math.min(totalDurationSec, Math.max(t, Math.min(totalDurationSec, startSec + 0.05)));
            setEndSecRaw(clamped.toFixed(2));
        } else {
            setPlayheadSec(t);
        }
    };

    const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
        dragModeRef.current = 'none';
    };

    const selectedSpanSec = Math.max(0, endSec - startSec);

    return (
        <div className="space-y-5" dir="rtl">
            {/* Privacy Banner */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>معالجة صوتية محلية 100% عبر WebAudio API — ملفك لا يغادر جهازك</span>
                </div>
                {clips.length > 0 && (
                    <ToolButton variant="ghost" size="sm" onClick={clearAll}>
                        <Trash2 className="w-3.5 h-3.5 text-red-500" aria-hidden="true" />
                        <span className="text-red-500">إعادة تعيين الكل</span>
                    </ToolButton>
                )}
            </div>

            {/* Persistent File Upload Dropzone (always mounted in DOM) */}
            <div
                onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(true);
                }}
                onDragLeave={() => setIsDraggingOver(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(false);
                    void handleFilesSelected(e.dataTransfer.files);
                }}
                className={`border-2 border-dashed rounded-2xl p-6 text-center transition-all ${
                    isDraggingOver
                        ? 'border-brand-primary bg-brand-primary/10'
                        : 'border-border-subtle bg-surface-base hover:border-brand-primary/40'
                }`}
            >
                <input
                    ref={fileInputRef}
                    id="audio-trimmer-file-input"
                    type="file"
                    accept="audio/*,.mp3,.wav,.ogg,.m4a,.webm,.flac,.aac"
                    multiple
                    onChange={(e) => {
                        void handleFilesSelected(e.target.files);
                        e.target.value = '';
                    }}
                    className="sr-only"
                />
                <div className="flex flex-col items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
                        {isDecoding ? (
                            <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                        ) : (
                            <Upload className="w-6 h-6" aria-hidden="true" />
                        )}
                    </div>
                    <div className="space-y-1">
                        <p className="text-sm font-bold text-text-primary">
                            {clips.length === 0
                                ? 'اسحب ملفات الصوت هنا أو اختر من جهازك'
                                : 'أضف مقاطع صوتية إضافية للدمج المتسلسل'}
                        </p>
                        <p className="text-xs text-text-muted">
                            يدعم MP3، WAV، OGG، M4A، WebM، FLAC — يمكنك رفع أكثر من ملف لدمجها معاً
                        </p>
                    </div>
                    <ToolButton
                        variant={clips.length === 0 ? 'primary' : 'secondary'}
                        size="sm"
                        disabled={isDecoding}
                        onClick={() => fileInputRef.current?.click()}
                    >
                        {clips.length === 0 ? (
                            <Music className="w-4 h-4" aria-hidden="true" />
                        ) : (
                            <Plus className="w-4 h-4" aria-hidden="true" />
                        )}
                        <span>{clips.length === 0 ? 'اختيار ملف صوتي' : 'إضافة مقطع آخر للدمج'}</span>
                    </ToolButton>
                </div>
            </div>

            {/* Error Alert Surface (ONLY rendered on error) */}
            {errorMessage && (
                <div
                    role="alert"
                    data-testid="audio-trimmer-error"
                    className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 flex items-center gap-3 text-xs sm:text-sm font-bold text-red-600 dark:text-red-400"
                >
                    <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>{errorMessage}</span>
                </div>
            )}

            {/* Loaded Audio Workbench */}
            {mergedPcm && totalDurationSec > 0 && (
                <div className="space-y-5">
                    {/* Interactive Waveform Canvas */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-sm font-bold text-text-primary">
                                <Scissors className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                                <span>الموجة الصوتية التفاعلية (اسحب حدود البداية والنهاية)</span>
                            </div>
                            <div className="flex items-center gap-3 text-xs font-mono text-text-muted" dir="ltr">
                                <span>Total: {formatAudioTime(totalDurationSec)}</span>
                                <span className="text-brand-primary font-bold">
                                    Selected: {formatAudioTime(selectedSpanSec)}
                                </span>
                                <span>{mergedPcm.sampleRate} Hz</span>
                                <span>{mergedPcm.channels.length} ch</span>
                            </div>
                        </div>

                        <canvas
                            ref={canvasRef}
                            width={720}
                            height={140}
                            onPointerDown={handleCanvasPointerDown}
                            onPointerMove={handleCanvasPointerMove}
                            onPointerUp={handleCanvasPointerUp}
                            onPointerCancel={handleCanvasPointerUp}
                            className="w-full h-32 rounded-xl border border-border-subtle cursor-ew-resize touch-none block"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <ToolButton
                                variant="secondary"
                                size="sm"
                                onClick={() => void handleTogglePlayback()}
                            >
                                {isPlaying ? (
                                    <>
                                        <Pause className="w-4 h-4" aria-hidden="true" />
                                        <span>إيقاف المعاينة</span>
                                    </>
                                ) : (
                                    <>
                                        <Play className="w-4 h-4" aria-hidden="true" />
                                        <span>تشغيل المعاينة</span>
                                    </>
                                )}
                            </ToolButton>

                            <span className="text-xs font-mono text-text-muted" dir="ltr">
                                Playhead: {formatAudioTime(playheadSec)}
                            </span>
                        </div>
                    </div>

                    {/* Trim & Fade Controls */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="space-y-1.5">
                                <label
                                    htmlFor="audio-trim-start"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    بداية القص (ثانية)
                                </label>
                                <ToolInput
                                    id="audio-trim-start"
                                    type="number"
                                    min={0}
                                    max={totalDurationSec}
                                    step={0.1}
                                    dir="ltr"
                                    value={startSecRaw}
                                    onChange={(e) => setStartSecRaw(e.target.value)}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="audio-trim-end"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    نهاية القص (ثانية)
                                </label>
                                <ToolInput
                                    id="audio-trim-end"
                                    type="number"
                                    min={0}
                                    max={totalDurationSec}
                                    step={0.1}
                                    dir="ltr"
                                    value={endSecRaw}
                                    onChange={(e) => setEndSecRaw(e.target.value)}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="audio-fade-in"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    تلاشي الدخول (Fade In - ثانية)
                                </label>
                                <ToolInput
                                    id="audio-fade-in"
                                    type="number"
                                    min={0}
                                    max={selectedSpanSec}
                                    step={0.1}
                                    dir="ltr"
                                    value={fadeInRaw}
                                    onChange={(e) => setFadeInRaw(e.target.value)}
                                />
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="audio-fade-out"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    تلاشي الخروج (Fade Out - ثانية)
                                </label>
                                <ToolInput
                                    id="audio-fade-out"
                                    type="number"
                                    min={0}
                                    max={selectedSpanSec}
                                    step={0.1}
                                    dir="ltr"
                                    value={fadeOutRaw}
                                    onChange={(e) => setFadeOutRaw(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-border-subtle">
                            <div className="space-y-1.5">
                                <label
                                    htmlFor="audio-fade-curve"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    منحنى التلاشي (Fade Curve)
                                </label>
                                <ToolSelect
                                    id="audio-fade-curve"
                                    value={fadeCurve}
                                    onChange={(e) =>
                                        setFadeCurve(e.target.value === 'linear' ? 'linear' : 'cosine')
                                    }
                                    aria-label="منحنى التلاشي الصوتي"
                                >
                                    <option value="cosine">ناعم طبيعي (Cosine)</option>
                                    <option value="linear">خطي مباشر (Linear)</option>
                                </ToolSelect>
                            </div>

                            <div className="space-y-1.5">
                                <label
                                    htmlFor="audio-mp3-bitrate"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    جودة تصدير MP3
                                </label>
                                <ToolSelect
                                    id="audio-mp3-bitrate"
                                    value={String(mp3Bitrate)}
                                    onChange={(e) => {
                                        const v = Number(e.target.value);
                                        setMp3Bitrate(v === 128 ? 128 : v === 320 ? 320 : 192);
                                    }}
                                    aria-label="معدل البت لتصدير MP3"
                                >
                                    <option value="128">128 kbps (حجم أصغر)</option>
                                    <option value="192">192 kbps (متوازن)</option>
                                    <option value="320">320 kbps (أعلى جودة)</option>
                                </ToolSelect>
                            </div>

                            {clips.length > 1 && (
                                <div className="space-y-1.5">
                                    <label
                                        htmlFor="audio-merge-gap"
                                        className="block text-xs font-bold text-text-muted"
                                    >
                                        فاصل الصمت بين المقاطع (ثانية)
                                    </label>
                                    <ToolInput
                                        id="audio-merge-gap"
                                        type="number"
                                        min={0}
                                        max={10}
                                        step={0.1}
                                        dir="ltr"
                                        value={gapSecRaw}
                                        onChange={(e) => {
                                            const nextRaw = e.target.value;
                                            const prevTotal = computeClipsTotalDurationSec(
                                                clipsRef.current,
                                                gapSec
                                            );
                                            const parsedNext = Number(nextRaw);
                                            const nextGap =
                                                Number.isFinite(parsedNext) && parsedNext > 0
                                                    ? Math.min(10, parsedNext)
                                                    : 0;
                                            const nextTotal = computeClipsTotalDurationSec(
                                                clipsRef.current,
                                                nextGap
                                            );
                                            const curEnd = Number(endSecRaw);
                                            setGapSecRaw(nextRaw);
                                            if (
                                                clipsRef.current.length > 1 &&
                                                (!Number.isFinite(curEnd) ||
                                                    Math.abs(curEnd - prevTotal) <= 0.02)
                                            ) {
                                                setEndSecRaw(nextTotal.toFixed(2));
                                            }
                                        }}
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Multi-Clip Queue */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-bold text-text-primary">
                                المقاطع المحمّلة ({clips.length})
                            </h3>
                            <span className="text-xs text-text-muted">
                                يتم دمج المقاطع بالترتيب التالي قبل القص والتصدير
                            </span>
                        </div>
                        <div className="space-y-2">
                            {clips.map((clip, idx) => (
                                <div
                                    key={clip.id}
                                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-surface-raised border border-border-subtle"
                                >
                                    <div className="min-w-0 flex items-center gap-2.5">
                                        <span className="w-6 h-6 rounded-lg bg-brand-primary/15 text-brand-primary text-xs font-bold flex items-center justify-center shrink-0">
                                            {idx + 1}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="text-xs sm:text-sm font-bold text-text-primary truncate">
                                                {clip.name}
                                            </div>
                                            <div className="text-[11px] font-mono text-text-muted" dir="ltr">
                                                {formatAudioTime(clip.durationSec)} • {formatFileSize(clip.sizeBytes)} •{' '}
                                                {clip.pcm.sampleRate} Hz
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            disabled={idx === 0}
                                            onClick={() => moveClip(idx, -1)}
                                            aria-label="تحريك المقطع لأعلى"
                                            className="p-1.5 rounded-lg border border-border-subtle text-text-primary disabled:opacity-30 hover:border-brand-primary/40 cursor-pointer"
                                        >
                                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={idx === clips.length - 1}
                                            onClick={() => moveClip(idx, 1)}
                                            aria-label="تحريك المقطع لأسفل"
                                            className="p-1.5 rounded-lg border border-border-subtle text-text-primary disabled:opacity-30 hover:border-brand-primary/40 cursor-pointer"
                                        >
                                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => removeClip(clip.id)}
                                            aria-label={`حذف ${clip.name}`}
                                            className="p-1.5 rounded-lg border border-border-subtle text-red-500 hover:border-red-500/40 cursor-pointer"
                                        >
                                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Direct Export Actions */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-5 space-y-4">
                        <div className="flex flex-wrap items-center gap-3">
                            <ToolButton
                                variant="primary"
                                size="lg"
                                onClick={handleExportWav}
                                disabled={isExportingMp3}
                            >
                                <Download className="w-4 h-4" aria-hidden="true" />
                                <span>تصدير WAV</span>
                            </ToolButton>

                            <ToolButton
                                variant="iridescent"
                                size="lg"
                                onClick={() => void handleExportMp3()}
                                disabled={isExportingMp3}
                            >
                                {isExportingMp3 ? (
                                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                ) : (
                                    <Download className="w-4 h-4" aria-hidden="true" />
                                )}
                                <span>تصدير MP3</span>
                            </ToolButton>

                            {isExportingMp3 && (
                                <ToolButton variant="outline" size="md" onClick={handleCancelMp3}>
                                    <X className="w-4 h-4" aria-hidden="true" />
                                    <span>إلغاء ({mp3ProgressPct}%)</span>
                                </ToolButton>
                            )}
                        </div>

                        {isExportingMp3 && (
                            <div className="space-y-1.5">
                                <div className="flex justify-between text-xs font-bold text-text-muted">
                                    <span>جاري ترميز MP3 محلياً...</span>
                                    <span className="font-mono" dir="ltr">
                                        {mp3ProgressPct}%
                                    </span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-surface-raised overflow-hidden">
                                    <div
                                        className="h-full bg-brand-primary transition-all duration-150"
                                        style={{ width: `${mp3ProgressPct}%` }}
                                    />
                                </div>
                            </div>
                        )}

                        {exportPreview && (
                            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                                    <span>
                                        آخر ملف مُصدّر ({exportPreview.format}): {exportPreview.filename}
                                    </span>
                                    <span className="font-mono" dir="ltr">
                                        {formatFileSize(exportPreview.sizeBytes)}
                                    </span>
                                </div>
                                <audio controls src={exportPreview.url} className="w-full h-10" />
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
