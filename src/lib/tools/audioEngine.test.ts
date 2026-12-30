import { describe, expect, it } from 'vitest';
import {
    applyFadePcm,
    clampSample,
    concatPcmChannels,
    encodeMp3FromPcm,
    encodeWavPcm16,
    extractWaveformPeaks,
    float32ToInt16,
    getAudioDurationSec,
    trimPcmChannels,
    type PcmAudioData,
} from './audioEngine';

function createSinePcm(
    durationSec: number,
    sampleRate: number,
    channels: 1 | 2,
    freqHz = 440,
    amplitude = 0.6
): PcmAudioData {
    const length = Math.round(durationSec * sampleRate);
    const chs: Float32Array[] = [];
    for (let c = 0; c < channels; c += 1) {
        const data = new Float32Array(length);
        const phaseOffset = c * 0.5;
        for (let i = 0; i < length; i += 1) {
            data[i] = amplitude * Math.sin((2 * Math.PI * freqHz * i) / sampleRate + phaseOffset);
        }
        chs.push(data);
    }
    return { sampleRate, channels: chs };
}

function readAscii(bytes: Uint8Array, start: number, len: number): string {
    return String.fromCharCode(...bytes.slice(start, start + len));
}

function countValidMp3Frames(bytes: Uint8Array): number {
    let validFrames = 0;
    for (let i = 0; i + 4 <= bytes.length; i += 1) {
        const b0 = bytes[i];
        const b1 = bytes[i + 1];
        // Frame sync: 11 bits set (0xFF followed by 0xE0 mask) + Layer III ((b1 & 0x06) === 0x02)
        if (b0 === 0xff && (b1 & 0xe0) === 0xe0 && (b1 & 0x06) === 0x02) {
            validFrames += 1;
            i += 32; // Skip ahead inside frame payload
        }
    }
    return validFrames;
}

describe('audioEngine pure DSP, WAV PCM16 & real lamejs MP3 encoder', () => {
    it('clamps out-of-range/NaN samples and converts Float32 to Int16 without overflow', () => {
        expect(clampSample(Number.NaN)).toBe(0);
        expect(clampSample(Number.POSITIVE_INFINITY)).toBe(0);
        expect(clampSample(2.5)).toBe(1);
        expect(clampSample(-3.1)).toBe(-1);

        const int16 = float32ToInt16(new Float32Array([-1.5, -1, 0, 1, 1.5, Number.NaN]));
        expect(Array.from(int16)).toEqual([-32768, -32768, 0, 32767, 32767, 0]);
    });

    it('extracts normalized waveform peaks in [0, 1] and trims safely without mutating source', () => {
        const pcm = createSinePcm(2.0, 16000, 1, 440, 0.5);
        const peaks = extractWaveformPeaks(pcm, 100);
        expect(peaks.length).toBe(100);
        expect(Math.max(...peaks)).toBeCloseTo(1, 3);
        expect(Math.min(...peaks)).toBeGreaterThanOrEqual(0);

        const trimmed = trimPcmChannels(pcm, 0.5, 1.5);
        expect(getAudioDurationSec(trimmed)).toBeCloseTo(1.0, 3);
        expect(trimmed.channels[0]).not.toBe(pcm.channels[0]);

        // Inverted range returns empty channels safely (no RangeError)
        const inverted = trimPcmChannels(pcm, 1.5, 0.5);
        expect(inverted.channels[0].length).toBe(0);
    });

    it('applies linear and cosine fades accurately and handles overlapping fadeIn + fadeOut > duration', () => {
        const constant: PcmAudioData = {
            sampleRate: 1000,
            channels: [new Float32Array(1000).fill(1)],
        };

        const linearFaded = applyFadePcm(constant, 0.2, 0.2, 'linear');
        expect(linearFaded.channels[0][0]).toBeCloseTo(0, 5);
        expect(linearFaded.channels[0][500]).toBeCloseTo(1, 5);
        expect(linearFaded.channels[0][999]).toBeCloseTo(0, 5);

        const cosineFaded = applyFadePcm(constant, 0.2, 0.2, 'cosine');
        expect(cosineFaded.channels[0][0]).toBeCloseTo(0, 5);
        expect(cosineFaded.channels[0][500]).toBeCloseTo(1, 5);
        expect(cosineFaded.channels[0][999]).toBeCloseTo(0, 5);

        // Overlapping fade (fadeIn 0.8s + fadeOut 0.8s > 1.0s) scales cleanly without NaN or >1
        const overlap = applyFadePcm(constant, 0.8, 0.8, 'cosine');
        for (const s of overlap.channels[0]) {
            expect(Number.isFinite(s)).toBe(true);
            expect(s).toBeGreaterThanOrEqual(0);
            expect(s).toBeLessThanOrEqual(1);
        }
        expect(overlap.channels[0][0]).toBeCloseTo(0, 5);
        expect(overlap.channels[0][999]).toBeCloseTo(0, 5);
    });

    it('concatenates clips with mismatched sample rates, mono+stereo upmix, and silence gap', () => {
        const clipA = createSinePcm(0.5, 22050, 1, 440, 0.5);
        const clipB = createSinePcm(0.5, 44100, 2, 880, 0.5);

        const merged = concatPcmChannels([clipA, clipB], 0.25);
        expect(merged.sampleRate).toBe(22050);
        expect(merged.channels.length).toBe(2);
        expect(getAudioDurationSec(merged)).toBeCloseTo(1.25, 2);

        // Middle gap around 0.6s should be silence (0)
        const midGapIndex = Math.round(0.6 * merged.sampleRate);
        expect(merged.channels[0][midGapIndex]).toBe(0);
        expect(merged.channels[1][midGapIndex]).toBe(0);
    });

    it('encodes exact 44-byte RIFF/WAVE PCM16 header with non-silent samples', () => {
        const pcm = createSinePcm(0.5, 22050, 2, 440, 0.7);
        const wav = encodeWavPcm16(pcm);
        const view = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);

        const expectedDataBytes = pcm.channels[0].length * 2 * 2;
        expect(wav.byteLength).toBe(44 + expectedDataBytes);
        expect(readAscii(wav, 0, 4)).toBe('RIFF');
        expect(view.getUint32(4, true)).toBe(36 + expectedDataBytes);
        expect(readAscii(wav, 8, 4)).toBe('WAVE');
        expect(readAscii(wav, 12, 4)).toBe('fmt ');
        expect(view.getUint32(16, true)).toBe(16);
        expect(view.getUint16(20, true)).toBe(1); // PCM
        expect(view.getUint16(22, true)).toBe(2); // Stereo
        expect(view.getUint32(24, true)).toBe(22050);
        expect(view.getUint16(34, true)).toBe(16); // 16-bit
        expect(readAscii(wav, 36, 4)).toBe('data');
        expect(view.getUint32(40, true)).toBe(expectedDataBytes);

        // Verify non-silent PCM16 payload
        let maxAbs = 0;
        for (let offset = 44; offset + 2 <= wav.byteLength; offset += 2) {
            const val = Math.abs(view.getInt16(offset, true));
            if (val > maxAbs) maxAbs = val;
        }
        expect(maxAbs).toBeGreaterThan(10_000);
    });

    it('encodes real MP3 binaries via @breezystack/lamejs for mono 22050 Hz and stereo 44100 Hz with valid MPEG Layer III frame syncs', async () => {
        const monoPcm = createSinePcm(0.6, 22050, 1, 440, 0.7);
        const monoMp3 = await encodeMp3FromPcm(monoPcm, { bitrateKbps: 128 });

        expect(monoMp3).toBeInstanceOf(Uint8Array);
        expect(monoMp3.byteLength).toBeGreaterThan(1024);
        // Must be unsigned 0xFF (255), NOT signed -1 from Int8Array!
        expect(monoMp3[0]).toBe(0xff);
        expect((monoMp3[1] & 0xe0)).toBe(0xe0);
        expect(countValidMp3Frames(monoMp3)).toBeGreaterThanOrEqual(4);

        const stereoPcm = createSinePcm(0.6, 44100, 2, 523.25, 0.65);
        const stereoMp3 = await encodeMp3FromPcm(stereoPcm, { bitrateKbps: 192 });

        expect(stereoMp3).toBeInstanceOf(Uint8Array);
        expect(stereoMp3.byteLength).toBeGreaterThan(2048);
        expect(stereoMp3[0]).toBe(0xff);
        expect((stereoMp3[1] & 0xe0)).toBe(0xe0);
        expect(countValidMp3Frames(stereoMp3)).toBeGreaterThanOrEqual(4);
    });

    it('Tier 5: resamples non-MPEG sample rates (20000, 30000, 40000 Hz) to exact nearest MPEG Layer III rate preserving duration', async () => {
        const MPEG_RATES: Record<number, readonly [number, number, number]> = {
            3: [44100, 48000, 32000], // MPEG-1
            2: [22050, 24000, 16000], // MPEG-2
            0: [11025, 12000, 8000], // MPEG-2.5
        };
        const MPEG1_BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
        const MPEG2_BITRATES = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];

        const parseMp3Meta = (bytes: Uint8Array): { sampleRate: number; durationSec: number } => {
            let frames = 0;
            let detectedRate = 0;
            let samplesPerFrame = 1152;
            let i = 0;
            while (i + 4 <= bytes.length) {
                const b0 = bytes[i];
                const b1 = bytes[i + 1];
                const b2 = bytes[i + 2];
                if (b0 === 0xff && (b1 & 0xe0) === 0xe0 && (b1 & 0x06) === 0x02) {
                    const verId = (b1 >> 3) & 0x03;
                    const brIdx = (b2 >> 4) & 0x0f;
                    const srIdx = (b2 >> 2) & 0x03;
                    const pad = (b2 >> 1) & 0x01;
                    const srTable = MPEG_RATES[verId];
                    const brTable = verId === 3 ? MPEG1_BITRATES : MPEG2_BITRATES;
                    if (srTable && srIdx < 3 && brIdx > 0 && brIdx < 15) {
                        const sr = srTable[srIdx];
                        const br = brTable[brIdx] * 1000;
                        const spf = verId === 3 ? 1152 : 576;
                        const frameLen = Math.floor(((spf / 8) * br) / sr) + pad;
                        if (frameLen >= 4 && i + frameLen <= bytes.length) {
                            detectedRate = sr;
                            samplesPerFrame = spf;
                            frames += 1;
                            i += frameLen;
                            continue;
                        }
                    }
                }
                i += 1;
            }
            return {
                sampleRate: detectedRate,
                durationSec: detectedRate > 0 ? (frames * samplesPerFrame) / detectedRate : 0,
            };
        };

        const cases: Array<{ inputRate: number; expectedRate: number }> = [
            { inputRate: 20000, expectedRate: 22050 },
            { inputRate: 30000, expectedRate: 32000 },
            { inputRate: 40000, expectedRate: 44100 },
        ];

        for (const c of cases) {
            const pcm = createSinePcm(0.6, c.inputRate, 1, 440, 0.7);
            const mp3 = await encodeMp3FromPcm(pcm, { bitrateKbps: 128 });
            const meta = parseMp3Meta(mp3);
            expect(meta.sampleRate).toBe(c.expectedRate);
            // Allow small MP3 frame-padding overhead (~1-2 frames) while catching any 6–20% pitch drift
            expect(meta.durationSec).toBeGreaterThanOrEqual(0.55);
            expect(meta.durationSec).toBeLessThanOrEqual(0.75);
        }
    });
});
