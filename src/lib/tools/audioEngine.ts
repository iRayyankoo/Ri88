export interface PcmAudioData {
    sampleRate: number;
    /** 1 (mono) or 2+ Float32Array channels of equal length, samples in [-1, 1] */
    channels: Float32Array[];
}

export type FadeCurve = 'linear' | 'cosine';
export type Mp3BitrateKbps = 128 | 192 | 320;

export interface Mp3EncodeOptions {
    bitrateKbps?: Mp3BitrateKbps;
    onProgress?: (ratio: number) => void;
    yieldEveryBlocks?: number;
    signal?: AbortSignal;
}

export const MP3_SAMPLE_BLOCK_SIZE = 1152;

function createAbortError(): Error {
    if (typeof DOMException !== 'undefined') {
        return new DOMException('تم إلغاء العملية', 'AbortError');
    }
    const err = new Error('تم إلغاء العملية');
    err.name = 'AbortError';
    return err;
}

export function clampSample(sample: number): number {
    if (!Number.isFinite(sample)) return 0;
    if (sample > 1) return 1;
    if (sample < -1) return -1;
    return sample;
}

export function getAudioDurationSec(audio: PcmAudioData): number {
    if (!audio || !Number.isFinite(audio.sampleRate) || audio.sampleRate <= 0) return 0;
    const frameCount = audio.channels[0]?.length ?? 0;
    return frameCount / audio.sampleRate;
}

export function audioBufferToPcm(buffer: AudioBuffer): PcmAudioData {
    const channelCount = Math.max(1, buffer.numberOfChannels);
    const channels: Float32Array[] = [];
    for (let c = 0; c < channelCount; c += 1) {
        channels.push(new Float32Array(buffer.getChannelData(c)));
    }
    return {
        sampleRate: buffer.sampleRate,
        channels,
    };
}

export function pcmToAudioBuffer(ctx: BaseAudioContext, audio: PcmAudioData): AudioBuffer {
    const channelCount = Math.max(1, audio.channels.length);
    const frameCount = Math.max(1, audio.channels[0]?.length ?? 0);
    const safeRate = Math.max(8000, Math.min(192000, Math.round(audio.sampleRate || 44100)));
    const buffer = ctx.createBuffer(channelCount, frameCount, safeRate);
    for (let c = 0; c < channelCount; c += 1) {
        const dest = buffer.getChannelData(c);
        const src = audio.channels[c];
        if (src && src.length > 0) {
            dest.set(src.subarray(0, Math.min(src.length, frameCount)));
        }
    }
    return buffer;
}

export function float32ToInt16(channel: Float32Array): Int16Array {
    const out = new Int16Array(channel.length);
    for (let i = 0; i < channel.length; i += 1) {
        const s = clampSample(channel[i]);
        out[i] = s < 0 ? Math.max(-32768, Math.round(s * 32768)) : Math.min(32767, Math.round(s * 32767));
    }
    return out;
}

export function extractWaveformPeaks(audio: PcmAudioData, bucketCount = 180): Float32Array {
    const safeBuckets = Number.isFinite(bucketCount) ? Math.floor(bucketCount) : 0;
    if (safeBuckets <= 0) return new Float32Array(0);

    const peaks = new Float32Array(safeBuckets);
    const channelCount = audio.channels.length;
    const totalSamples = audio.channels[0]?.length ?? 0;
    if (channelCount === 0 || totalSamples === 0) {
        return peaks;
    }

    const samplesPerBucket = totalSamples / safeBuckets;
    let maxPeak = 0;

    for (let b = 0; b < safeBuckets; b += 1) {
        const start = Math.floor(b * samplesPerBucket);
        const end = Math.min(totalSamples, Math.max(start + 1, Math.floor((b + 1) * samplesPerBucket)));
        let bucketPeak = 0;

        for (let c = 0; c < channelCount; c += 1) {
            const ch = audio.channels[c];
            if (!ch) continue;
            const limit = Math.min(end, ch.length);
            for (let i = start; i < limit; i += 1) {
                const abs = Math.abs(clampSample(ch[i]));
                if (abs > bucketPeak) bucketPeak = abs;
            }
        }

        peaks[b] = bucketPeak;
        if (bucketPeak > maxPeak) maxPeak = bucketPeak;
    }

    if (maxPeak > 0) {
        for (let b = 0; b < safeBuckets; b += 1) {
            peaks[b] = Math.min(1, peaks[b] / maxPeak);
        }
    }

    return peaks;
}

export function trimPcmChannels(
    audio: PcmAudioData,
    startSec: number,
    endSec: number
): PcmAudioData {
    const sampleRate = Math.max(1, Math.round(audio.sampleRate || 44100));
    const totalSamples = audio.channels[0]?.length ?? 0;

    if (
        audio.channels.length === 0 ||
        totalSamples === 0 ||
        !Number.isFinite(startSec) ||
        !Number.isFinite(endSec)
    ) {
        return {
            sampleRate,
            channels: audio.channels.map(() => new Float32Array(0)),
        };
    }

    const startSample = Math.max(0, Math.min(totalSamples, Math.floor(Math.max(0, startSec) * sampleRate)));
    const endSample = Math.max(0, Math.min(totalSamples, Math.floor(Math.max(0, endSec) * sampleRate)));

    if (startSample >= endSample) {
        return {
            sampleRate,
            channels: audio.channels.map(() => new Float32Array(0)),
        };
    }

    const channels = audio.channels.map((ch) => {
        const clampedEnd = Math.min(endSample, ch.length);
        const clampedStart = Math.min(startSample, clampedEnd);
        return new Float32Array(ch.subarray(clampedStart, clampedEnd));
    });

    return { sampleRate, channels };
}

function fadeGain(progress: number, curve: FadeCurve): number {
    const p = Math.max(0, Math.min(1, progress));
    if (curve === 'cosine') {
        return 0.5 * (1 - Math.cos(Math.PI * p));
    }
    return p;
}

export function applyFadePcm(
    audio: PcmAudioData,
    fadeInSec: number,
    fadeOutSec: number,
    curve: FadeCurve = 'linear'
): PcmAudioData {
    const sampleRate = Math.max(1, Math.round(audio.sampleRate || 44100));
    const totalSamples = audio.channels[0]?.length ?? 0;
    const safeInSec = Number.isFinite(fadeInSec) && fadeInSec > 0 ? fadeInSec : 0;
    const safeOutSec = Number.isFinite(fadeOutSec) && fadeOutSec > 0 ? fadeOutSec : 0;

    let fadeInSamples = Math.min(totalSamples, Math.round(safeInSec * sampleRate));
    let fadeOutSamples = Math.min(totalSamples, Math.round(safeOutSec * sampleRate));

    // Guard overlap when fadeIn + fadeOut exceeds clip duration
    if (fadeInSamples + fadeOutSamples > totalSamples && totalSamples > 0) {
        const scale = totalSamples / (fadeInSamples + fadeOutSamples);
        fadeInSamples = Math.floor(fadeInSamples * scale);
        fadeOutSamples = Math.floor(fadeOutSamples * scale);
    }

    const channels = audio.channels.map((ch) => {
        const out = new Float32Array(ch);
        const len = out.length;
        if (len === 0) return out;

        if (fadeInSamples > 0) {
            const denom = Math.max(1, fadeInSamples - 1);
            const limit = Math.min(fadeInSamples, len);
            for (let i = 0; i < limit; i += 1) {
                const gain = fadeInSamples === 1 ? 0 : fadeGain(i / denom, curve);
                out[i] *= gain;
            }
        }

        if (fadeOutSamples > 0) {
            const denom = Math.max(1, fadeOutSamples - 1);
            const startIdx = Math.max(0, len - fadeOutSamples);
            for (let i = startIdx; i < len; i += 1) {
                const remaining = len - 1 - i;
                const gain = fadeOutSamples === 1 ? 0 : fadeGain(remaining / denom, curve);
                out[i] *= gain;
            }
        }

        return out;
    });

    return { sampleRate, channels };
}

export function resampleChannelLinear(
    samples: Float32Array,
    srcRate: number,
    dstRate: number
): Float32Array {
    if (samples.length === 0) return new Float32Array(0);
    if (!Number.isFinite(srcRate) || !Number.isFinite(dstRate) || srcRate <= 0 || dstRate <= 0) {
        return new Float32Array(samples);
    }
    if (Math.round(srcRate) === Math.round(dstRate)) {
        return new Float32Array(samples);
    }

    const dstLength = Math.max(1, Math.round((samples.length * dstRate) / srcRate));
    const out = new Float32Array(dstLength);
    const ratio = srcRate / dstRate;

    for (let i = 0; i < dstLength; i += 1) {
        const pos = i * ratio;
        const lo = Math.floor(pos);
        const hi = Math.min(samples.length - 1, lo + 1);
        const frac = pos - lo;
        const s0 = samples[Math.min(lo, samples.length - 1)];
        const s1 = samples[hi];
        out[i] = s0 + (s1 - s0) * frac;
    }

    return out;
}

function normalizeClipChannels(channels: readonly Float32Array[], targetChannels: 1 | 2): Float32Array[] {
    if (channels.length === 0) {
        return targetChannels === 2 ? [new Float32Array(0), new Float32Array(0)] : [new Float32Array(0)];
    }

    if (targetChannels === 1) {
        if (channels.length === 1) return [new Float32Array(channels[0])];
        const len = channels[0].length;
        const mono = new Float32Array(len);
        const inv = 1 / channels.length;
        for (let i = 0; i < len; i += 1) {
            let sum = 0;
            for (let c = 0; c < channels.length; c += 1) {
                sum += channels[c][i] ?? 0;
            }
            mono[i] = sum * inv;
        }
        return [mono];
    }

    // Target stereo (2 channels)
    if (channels.length === 1) {
        return [new Float32Array(channels[0]), new Float32Array(channels[0])];
    }
    if (channels.length === 2) {
        return [new Float32Array(channels[0]), new Float32Array(channels[1])];
    }

    // Downmix >2 channels into balanced L/R stereo
    const len = channels[0].length;
    const left = new Float32Array(len);
    const right = new Float32Array(len);
    const extraCount = channels.length - 2;
    const centerWeight = extraCount > 0 ? 0.5 / extraCount : 0;

    for (let i = 0; i < len; i += 1) {
        let extra = 0;
        for (let c = 2; c < channels.length; c += 1) {
            extra += channels[c][i] ?? 0;
        }
        left[i] = clampSample((channels[0][i] ?? 0) + extra * centerWeight);
        right[i] = clampSample((channels[1][i] ?? 0) + extra * centerWeight);
    }
    return [left, right];
}

export function concatPcmChannels(
    clips: readonly PcmAudioData[],
    gapSec = 0
): PcmAudioData {
    if (clips.length === 0) {
        return { sampleRate: 44100, channels: [new Float32Array(0)] };
    }

    const targetRate = Math.max(8000, Math.min(192000, Math.round(clips[0].sampleRate || 44100)));
    const targetChannels: 1 | 2 = clips.some((c) => c.channels.length >= 2) ? 2 : 1;
    const safeGapSec = Number.isFinite(gapSec) && gapSec > 0 ? gapSec : 0;
    const gapSamples = Math.round(safeGapSec * targetRate);

    const normalizedClips = clips.map((clip) => {
        const chs = normalizeClipChannels(clip.channels, targetChannels);
        const resampled = chs.map((ch) => resampleChannelLinear(ch, clip.sampleRate, targetRate));
        return resampled;
    });

    const totalLength =
        normalizedClips.reduce((acc, chs) => acc + (chs[0]?.length ?? 0), 0) +
        gapSamples * Math.max(0, normalizedClips.length - 1);

    const outChannels: Float32Array[] = [];
    for (let c = 0; c < targetChannels; c += 1) {
        const merged = new Float32Array(totalLength);
        let offset = 0;
        for (let idx = 0; idx < normalizedClips.length; idx += 1) {
            const seg = normalizedClips[idx][c];
            if (seg && seg.length > 0) {
                merged.set(seg, offset);
                offset += seg.length;
            }
            if (idx < normalizedClips.length - 1) {
                offset += gapSamples;
            }
        }
        outChannels.push(merged);
    }

    return {
        sampleRate: targetRate,
        channels: outChannels,
    };
}

function writeAscii(view: DataView, offset: number, str: string): void {
    for (let i = 0; i < str.length; i += 1) {
        view.setUint8(offset + i, str.charCodeAt(i));
    }
}

export function encodeWavPcm16(audio: PcmAudioData): Uint8Array {
    const numChannels = Math.max(1, audio.channels.length);
    const numSamples = audio.channels[0]?.length ?? 0;
    const safeSampleRate = Math.max(8000, Math.min(192000, Math.round(audio.sampleRate || 44100)));
    const bitsPerSample = 16;
    const bytesPerSample = bitsPerSample / 8;
    const blockAlign = numChannels * bytesPerSample;
    const byteRate = safeSampleRate * blockAlign;
    const subchunk2Size = numSamples * blockAlign;
    const chunkSize = 36 + subchunk2Size;

    const buffer = new ArrayBuffer(44 + subchunk2Size);
    const view = new DataView(buffer);

    writeAscii(view, 0, 'RIFF');
    view.setUint32(4, chunkSize, true);
    writeAscii(view, 8, 'WAVE');
    writeAscii(view, 12, 'fmt ');
    view.setUint32(16, 16, true); // PCM Subchunk1Size
    view.setUint16(20, 1, true); // AudioFormat = PCM
    view.setUint16(22, numChannels, true);
    view.setUint32(24, safeSampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeAscii(view, 36, 'data');
    view.setUint32(40, subchunk2Size, true);

    const int16Channels = audio.channels.map((ch) => float32ToInt16(ch));
    let byteOffset = 44;
    for (let i = 0; i < numSamples; i += 1) {
        for (let c = 0; c < numChannels; c += 1) {
            const sample = int16Channels[c]?.[i] ?? 0;
            view.setInt16(byteOffset, sample, true);
            byteOffset += 2;
        }
    }

    return new Uint8Array(buffer);
}

function toUnsignedChunk(raw: ArrayBufferView): Uint8Array {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
}

export async function encodeMp3FromPcm(
    audio: PcmAudioData,
    options?: Mp3EncodeOptions
): Promise<Uint8Array> {
    if (options?.signal?.aborted) {
        throw createAbortError();
    }

    const totalSamples = audio.channels[0]?.length ?? 0;
    if (audio.channels.length === 0 || totalSamples === 0) {
        throw new Error('المقطع الصوتي فارغ ولا يمكن ترميزه إلى MP3');
    }

    const bitrateKbps: Mp3BitrateKbps = options?.bitrateKbps ?? 192;
    const yieldEveryBlocks = Math.max(1, options?.yieldEveryBlocks ?? 12);

    // Snap sample rate to the nearest valid MPEG Layer III sample rate so non-MPEG rates
    // (e.g., 20000/30000/40000 Hz) are resampled cleanly without pitch/speed drift.
    const MPEG_LAYER3_RATES = [8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000] as const;
    const rawRate = Math.round(audio.sampleRate || 44100);
    let targetRate = 44100;
    if (Number.isFinite(rawRate) && rawRate > 0) {
        targetRate = MPEG_LAYER3_RATES[0];
        let bestDiff = Math.abs(rawRate - targetRate);
        for (let idx = 1; idx < MPEG_LAYER3_RATES.length; idx += 1) {
            const candidate = MPEG_LAYER3_RATES[idx];
            const diff = Math.abs(rawRate - candidate);
            if (diff < bestDiff) {
                bestDiff = diff;
                targetRate = candidate;
            }
        }
    }
    const targetChannels: 1 | 2 = audio.channels.length >= 2 ? 2 : 1;

    const normalized = normalizeClipChannels(audio.channels, targetChannels).map((ch) =>
        rawRate === targetRate ? ch : resampleChannelLinear(ch, rawRate, targetRate)
    );

    const leftInt16 = float32ToInt16(normalized[0]);
    const rightInt16 = targetChannels === 2 ? float32ToInt16(normalized[1]) : undefined;

    const lame = await import('@breezystack/lamejs');
    if (options?.signal?.aborted) {
        throw createAbortError();
    }

    const encoder = new lame.Mp3Encoder(targetChannels, targetRate, bitrateKbps);
    const mp3Chunks: Uint8Array[] = [];
    let totalBytes = 0;

    const sampleCount = leftInt16.length;
    const totalBlocks = Math.max(1, Math.ceil(sampleCount / MP3_SAMPLE_BLOCK_SIZE));
    let blockIndex = 0;

    for (let i = 0; i < sampleCount; i += MP3_SAMPLE_BLOCK_SIZE) {
        if (options?.signal?.aborted) {
            throw createAbortError();
        }

        const end = Math.min(sampleCount, i + MP3_SAMPLE_BLOCK_SIZE);
        const leftSlice = leftInt16.subarray(i, end);
        const encodedRaw =
            targetChannels === 2 && rightInt16
                ? encoder.encodeBuffer(leftSlice, rightInt16.subarray(i, end))
                : encoder.encodeBuffer(leftSlice);

        if (encodedRaw.length > 0) {
            const unsigned = toUnsignedChunk(encodedRaw);
            const copy = new Uint8Array(unsigned.byteLength);
            copy.set(unsigned);
            mp3Chunks.push(copy);
            totalBytes += copy.byteLength;
        }

        blockIndex += 1;
        if (options?.onProgress) {
            options.onProgress(Math.min(0.95, blockIndex / totalBlocks));
        }

        if (blockIndex % yieldEveryBlocks === 0) {
            await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
    }

    if (options?.signal?.aborted) {
        throw createAbortError();
    }

    const flushedRaw = encoder.flush();
    if (flushedRaw.length > 0) {
        const unsignedFlush = toUnsignedChunk(flushedRaw);
        const copy = new Uint8Array(unsignedFlush.byteLength);
        copy.set(unsignedFlush);
        mp3Chunks.push(copy);
        totalBytes += copy.byteLength;
    }

    const output = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of mp3Chunks) {
        output.set(chunk, offset);
        offset += chunk.byteLength;
    }

    options?.onProgress?.(1);
    return output;
}

export function formatAudioTime(seconds: number): string {
    const safe = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
    const mins = Math.floor(safe / 60);
    const secs = safe - mins * 60;
    const mm = String(mins).padStart(2, '0');
    const ss = secs.toFixed(1).padStart(4, '0');
    return `${mm}:${ss}`;
}

export function buildMediaFilename(originalName: string, ext: string, suffix?: string): string {
    const trimmed = (originalName || 'media').trim();
    const lastDot = trimmed.lastIndexOf('.');
    const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
    const safeBase = base.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'media';
    const cleanExt = ext.replace(/^\.+/, '').trim() || 'bin';
    const cleanSuffix = suffix ? `_${suffix}` : '';
    return `${safeBase}${cleanSuffix}.${cleanExt}`;
}
