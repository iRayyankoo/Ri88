export type ImageOutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';

export interface ResizeDimensions {
    width: number;
    height: number;
}

export interface SocialPreset {
    id: string;
    platform: 'snapchat' | 'instagram' | 'x' | 'linkedin' | 'tiktok' | 'youtube' | 'custom';
    platformAr: string;
    labelAr: string;
    width: number;
    height: number;
    aspectLabel: string;
}

export const SOCIAL_CROP_PRESETS: readonly SocialPreset[] = [
    { id: 'snapchat-story', platform: 'snapchat', platformAr: 'سناب شات', labelAr: 'قصة سناب شات (Story)', width: 1080, height: 1920, aspectLabel: '9:16' },
    { id: 'instagram-post', platform: 'instagram', platformAr: 'إنستغرام', labelAr: 'منشور مربع (Post)', width: 1080, height: 1080, aspectLabel: '1:1' },
    { id: 'instagram-portrait', platform: 'instagram', platformAr: 'إنستغرام', labelAr: 'منشور طولي (Portrait)', width: 1080, height: 1350, aspectLabel: '4:5' },
    { id: 'instagram-story', platform: 'instagram', platformAr: 'إنستغرام', labelAr: 'ستوري / ريلز (Story/Reel)', width: 1080, height: 1920, aspectLabel: '9:16' },
    { id: 'x-post', platform: 'x', platformAr: 'إكس (X)', labelAr: 'صورة منشور (Post)', width: 1600, height: 900, aspectLabel: '16:9' },
    { id: 'x-header', platform: 'x', platformAr: 'إكس (X)', labelAr: 'غلاف الحساب (Header)', width: 1500, height: 500, aspectLabel: '3:1' },
    { id: 'linkedin-post', platform: 'linkedin', platformAr: 'لينكدإن', labelAr: 'منشور (Post)', width: 1200, height: 627, aspectLabel: '1.91:1' },
    { id: 'linkedin-cover', platform: 'linkedin', platformAr: 'لينكدإن', labelAr: 'غلاف الملف الشخصي (Cover)', width: 1584, height: 396, aspectLabel: '4:1' },
    { id: 'tiktok-video', platform: 'tiktok', platformAr: 'تيك توك', labelAr: 'غلاف عمودي (9:16)', width: 1080, height: 1920, aspectLabel: '9:16' },
    { id: 'youtube-thumb', platform: 'youtube', platformAr: 'يوتيوب', labelAr: 'صورة مصغرة (Thumbnail)', width: 1280, height: 720, aspectLabel: '16:9' },
] as const;

export interface DrawRect {
    dx: number;
    dy: number;
    dw: number;
    dh: number;
}

export interface ZipEntry {
    name: string;
    data: Uint8Array;
    lastModified?: Date;
}

function clamp(val: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, val));
}

export function calculateDimensions(
    originalW: number,
    originalH: number,
    targetW?: number,
    targetH?: number,
    maxWidth?: number
): ResizeDimensions {
    const safeOrigW = Number.isFinite(originalW) && originalW > 0 ? Math.round(originalW) : 1;
    const safeOrigH = Number.isFinite(originalH) && originalH > 0 ? Math.round(originalH) : 1;

    const validW = typeof targetW === 'number' && Number.isFinite(targetW) && targetW > 0 ? Math.round(targetW) : 0;
    const validH = typeof targetH === 'number' && Number.isFinite(targetH) && targetH > 0 ? Math.round(targetH) : 0;

    let width = safeOrigW;
    let height = safeOrigH;

    if (validW && validH) {
        width = validW;
        height = validH;
    } else if (validW && !validH) {
        width = validW;
        height = Math.max(1, Math.round((validW / safeOrigW) * safeOrigH));
    } else if (!validW && validH) {
        height = validH;
        width = Math.max(1, Math.round((validH / safeOrigH) * safeOrigW));
    }

    if (typeof maxWidth === 'number' && Number.isFinite(maxWidth) && maxWidth > 0 && width > maxWidth) {
        const clampedW = Math.max(1, Math.round(maxWidth));
        height = Math.max(1, Math.round((clampedW / width) * height));
        width = clampedW;
    }

    return { width: Math.max(1, width), height: Math.max(1, height) };
}

export function calculateSavings(
    originalBytes: number,
    compressedBytes: number
): { savedBytes: number; percentSaved: number; grew: boolean } {
    const orig = Number.isFinite(originalBytes) && originalBytes > 0 ? originalBytes : 0;
    const comp = Number.isFinite(compressedBytes) && compressedBytes >= 0 ? compressedBytes : 0;
    if (orig === 0) {
        return { savedBytes: 0, percentSaved: 0, grew: false };
    }
    const diff = orig - comp;
    const pct = Math.round((Math.abs(diff) / orig) * 100);
    return {
        savedBytes: diff,
        percentSaved: pct,
        grew: diff < 0,
    };
}

export function getExtensionForFormat(format: ImageOutputFormat): 'webp' | 'jpg' | 'png' {
    if (format === 'image/jpeg') return 'jpg';
    if (format === 'image/png') return 'png';
    return 'webp';
}

export function buildOutputFilename(
    originalName: string,
    format: ImageOutputFormat,
    prefix?: string
): string {
    const ext = getExtensionForFormat(format);
    const trimmed = (originalName || 'image').trim();
    const lastDot = trimmed.lastIndexOf('.');
    const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
    const safeBase = base.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'image';
    const pre = prefix ? `${prefix}_` : '';
    return `${pre}${safeBase}.${ext}`;
}

export function formatFileSize(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(sizes.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export function getFilterString(filterName: string, intensity = 100): string {
    const pct = clamp(Number.isFinite(intensity) ? intensity : 100, 0, 200);
    switch (filterName) {
        case 'grayscale':
            return `grayscale(${clamp(pct, 0, 100)}%)`;
        case 'sepia':
            return `sepia(${clamp(pct, 0, 100)}%)`;
        case 'invert':
            return `invert(${clamp(pct, 0, 100)}%)`;
        case 'brightness':
            return `brightness(${Math.round(50 + pct)}%)`;
        case 'contrast':
            return `contrast(${Math.round(50 + pct * 1.25)}%)`;
        case 'blur':
            return `blur(${Number(((pct / 100) * 5).toFixed(1))}px)`;
        case 'saturate':
            return `saturate(${Math.round(pct * 1.5)}%)`;
        default:
            return 'none';
    }
}

export function computeCoverDrawRect(
    imgW: number,
    imgH: number,
    targetW: number,
    targetH: number,
    zoom = 1,
    offsetX = 0,
    offsetY = 0
): DrawRect {
    const sw = Math.max(1, Number.isFinite(imgW) ? imgW : 1);
    const sh = Math.max(1, Number.isFinite(imgH) ? imgH : 1);
    const tw = Math.max(1, Number.isFinite(targetW) ? targetW : 1);
    const th = Math.max(1, Number.isFinite(targetH) ? targetH : 1);

    const safeZoom = clamp(Number.isFinite(zoom) ? zoom : 1, 1, 4);
    const safeOffsetX = clamp(Number.isFinite(offsetX) ? offsetX : 0, -1, 1);
    const safeOffsetY = clamp(Number.isFinite(offsetY) ? offsetY : 0, -1, 1);

    const baseScale = Math.max(tw / sw, th / sh);
    const scale = baseScale * safeZoom;
    const dw = sw * scale;
    const dh = sh * scale;

    const maxPanX = Math.max(0, (dw - tw) / 2);
    const maxPanY = Math.max(0, (dh - th) / 2);

    const dx = (tw - dw) / 2 + safeOffsetX * maxPanX;
    const dy = (th - dh) / 2 + safeOffsetY * maxPanY;

    return { dx, dy, dw, dh };
}

export function computeContainDrawRect(
    imgW: number,
    imgH: number,
    targetW: number,
    targetH: number,
    paddingRatio = 0
): DrawRect {
    const sw = Math.max(1, Number.isFinite(imgW) ? imgW : 1);
    const sh = Math.max(1, Number.isFinite(imgH) ? imgH : 1);
    const tw = Math.max(1, Number.isFinite(targetW) ? targetW : 1);
    const th = Math.max(1, Number.isFinite(targetH) ? targetH : 1);
    const pad = clamp(Number.isFinite(paddingRatio) ? paddingRatio : 0, 0, 0.25);

    const availW = tw * (1 - pad * 2);
    const availH = th * (1 - pad * 2);
    const scale = Math.min(availW / sw, availH / sh);

    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (tw - dw) / 2;
    const dy = (th - dh) / 2;

    return { dx, dy, dw, dh };
}

export function pickSupportedAudioMime(
    isTypeSupported?: (mime: string) => boolean
): { mimeType: string; extension: 'webm' | 'm4a' | 'ogg' } {
    const check =
        isTypeSupported ??
        ((mime: string) =>
            typeof MediaRecorder !== 'undefined' &&
            typeof MediaRecorder.isTypeSupported === 'function' &&
            MediaRecorder.isTypeSupported(mime));

    const candidates: Array<{ mimeType: string; extension: 'webm' | 'm4a' | 'ogg' }> = [
        { mimeType: 'audio/webm;codecs=opus', extension: 'webm' },
        { mimeType: 'audio/webm', extension: 'webm' },
        { mimeType: 'audio/mp4', extension: 'm4a' },
        { mimeType: 'audio/ogg;codecs=opus', extension: 'ogg' },
    ];

    for (const candidate of candidates) {
        try {
            if (check(candidate.mimeType)) return candidate;
        } catch {
            // Continue fallback chain
        }
    }
    return { mimeType: '', extension: 'webm' };
}

export function pickSupportedVideoMime(
    isTypeSupported?: (mime: string) => boolean
): { mimeType: string; extension: 'webm' | 'mp4' } {
    const check =
        isTypeSupported ??
        ((mime: string) =>
            typeof MediaRecorder !== 'undefined' &&
            typeof MediaRecorder.isTypeSupported === 'function' &&
            MediaRecorder.isTypeSupported(mime));

    const candidates: Array<{ mimeType: string; extension: 'webm' | 'mp4' }> = [
        { mimeType: 'video/webm;codecs=vp9,opus', extension: 'webm' },
        { mimeType: 'video/webm;codecs=vp8,opus', extension: 'webm' },
        { mimeType: 'video/webm', extension: 'webm' },
        { mimeType: 'video/mp4', extension: 'mp4' },
    ];

    for (const candidate of candidates) {
        try {
            if (check(candidate.mimeType)) return candidate;
        } catch {
            // Continue fallback chain
        }
    }
    return { mimeType: '', extension: 'webm' };
}

// IEEE 802.3 CRC-32 lookup table (polynomial 0xEDB88320)
const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
        let c = i;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[i] = c >>> 0;
    }
    return table;
})();

export function crc32(bytes: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
        crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function toDosTimeDate(date: Date): { dosTime: number; dosDate: number } {
    const year = Math.max(1980, Math.min(2107, date.getFullYear()));
    const month = date.getMonth() + 1;
    const day = date.getDate();
    const hours = date.getHours();
    const minutes = date.getMinutes();
    const seconds = Math.floor(date.getSeconds() / 2);

    const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
    const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
    return { dosTime, dosDate };
}

function deduplicateZipNames(entries: ZipEntry[]): Array<{ name: string; data: Uint8Array; lastModified: Date }> {
    const used = new Set<string>();
    return entries.map((entry, idx) => {
        const cleaned = (entry.name || '')
            .replace(/\\/g, '/')
            .split('/')
            .filter((seg) => seg !== '' && seg !== '.' && seg !== '..')
            .join('/');
        const rawName = cleaned || `file_${idx + 1}`;
        let candidate = rawName;
        if (used.has(candidate.toLowerCase())) {
            const dot = rawName.lastIndexOf('.');
            const base = dot > 0 ? rawName.slice(0, dot) : rawName;
            const ext = dot > 0 ? rawName.slice(dot) : '';
            let counter = 2;
            while (used.has(`${base} (${counter})${ext}`.toLowerCase())) {
                counter++;
            }
            candidate = `${base} (${counter})${ext}`;
        }
        used.add(candidate.toLowerCase());
        return {
            name: candidate,
            data: entry.data,
            lastModified: entry.lastModified ?? new Date(),
        };
    });
}

/**
 * Pure-TS Store-Only ZIP Archive Generator (PKWARE APPNOTE 6.3.x, Method 0, UTF-8 Flag 0x0800).
 */
export function createStoreZip(entries: ZipEntry[]): Uint8Array {
    const encoder = new TextEncoder();
    const normalized = deduplicateZipNames(entries);

    interface PreparedEntry {
        nameBytes: Uint8Array;
        data: Uint8Array;
        crc: number;
        dosTime: number;
        dosDate: number;
        localOffset: number;
    }

    const prepared: PreparedEntry[] = [];
    let localTotalSize = 0;
    let centralDirSize = 0;

    for (const item of normalized) {
        const nameBytes = encoder.encode(item.name);
        const { dosTime, dosDate } = toDosTimeDate(item.lastModified);
        const entryCrc = crc32(item.data);

        prepared.push({
            nameBytes,
            data: item.data,
            crc: entryCrc,
            dosTime,
            dosDate,
            localOffset: localTotalSize,
        });

        localTotalSize += 30 + nameBytes.length + item.data.length;
        centralDirSize += 46 + nameBytes.length;
    }

    const totalSize = localTotalSize + centralDirSize + 22;
    const output = new Uint8Array(totalSize);
    const view = new DataView(output.buffer);

    let offset = 0;

    // 1. Local File Headers + File Data
    for (const item of prepared) {
        view.setUint32(offset, 0x04034b50, true); // Local file header signature
        view.setUint16(offset + 4, 20, true); // Version needed (2.0)
        view.setUint16(offset + 6, 0x0800, true); // General purpose bit flag (UTF-8)
        view.setUint16(offset + 8, 0, true); // Compression method: Store (0)
        view.setUint16(offset + 10, item.dosTime, true);
        view.setUint16(offset + 12, item.dosDate, true);
        view.setUint32(offset + 14, item.crc, true);
        view.setUint32(offset + 18, item.data.length, true); // Compressed size
        view.setUint32(offset + 22, item.data.length, true); // Uncompressed size
        view.setUint16(offset + 26, item.nameBytes.length, true);
        view.setUint16(offset + 28, 0, true); // Extra field length
        offset += 30;

        output.set(item.nameBytes, offset);
        offset += item.nameBytes.length;

        output.set(item.data, offset);
        offset += item.data.length;
    }

    const centralDirOffset = offset;

    // 2. Central Directory File Headers
    for (const item of prepared) {
        view.setUint32(offset, 0x02014b50, true); // Central directory header signature
        view.setUint16(offset + 4, 20, true); // Version made by
        view.setUint16(offset + 6, 20, true); // Version needed
        view.setUint16(offset + 8, 0x0800, true); // UTF-8 flag
        view.setUint16(offset + 10, 0, true); // Method: Store
        view.setUint16(offset + 12, item.dosTime, true);
        view.setUint16(offset + 14, item.dosDate, true);
        view.setUint32(offset + 16, item.crc, true);
        view.setUint32(offset + 20, item.data.length, true);
        view.setUint32(offset + 24, item.data.length, true);
        view.setUint16(offset + 28, item.nameBytes.length, true);
        view.setUint16(offset + 30, 0, true); // Extra length
        view.setUint16(offset + 32, 0, true); // Comment length
        view.setUint16(offset + 34, 0, true); // Disk number start
        view.setUint16(offset + 36, 0, true); // Internal file attributes
        view.setUint32(offset + 38, 0, true); // External file attributes
        view.setUint32(offset + 42, item.localOffset, true);
        offset += 46;

        output.set(item.nameBytes, offset);
        offset += item.nameBytes.length;
    }

    // 3. End of Central Directory Record (EOCD)
    view.setUint32(offset, 0x06054b50, true); // EOCD signature
    view.setUint16(offset + 4, 0, true); // Disk number
    view.setUint16(offset + 6, 0, true); // Disk with central dir
    view.setUint16(offset + 8, prepared.length, true); // Entries on disk
    view.setUint16(offset + 10, prepared.length, true); // Total entries
    view.setUint32(offset + 12, centralDirSize, true); // Central dir size
    view.setUint32(offset + 16, centralDirOffset, true); // Central dir offset
    view.setUint16(offset + 20, 0, true); // ZIP file comment length

    return output;
}
