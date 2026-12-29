export interface ZatcaTlvInput {
    sellerName: string;
    vatNumber: string;
    timestamp: string;
    invoiceTotal: string;
    vatTotal: string;
}

export interface ZatcaTlvField {
    tag: number;
    labelAr: string;
    value: string;
    byteLength: number;
}

export interface ZatcaVatValidation {
    cleaned: string;
    validLength: boolean;
    isStandardSaudi: boolean;
    error?: string;
    warning?: string;
}

export interface ZatcaEncodedResult {
    base64: string;
    hex: string;
    totalBytes: number;
    fields: ZatcaTlvField[];
}

export interface ZatcaVerificationReport {
    valid: boolean;
    fields: ZatcaTlvField[];
    hex: string;
    totalBytes: number;
    hasAllPhase1Tags: boolean;
    vatValidation?: ZatcaVatValidation;
    warnings: string[];
    errors: string[];
}

export const ZATCA_TAG_LABELS: Record<number, string> = {
    1: 'اسم المنشأة / البائع',
    2: 'الرقم الضريبي للمنشأة',
    3: 'تاريخ ووقت الفاتورة',
    4: 'إجمالي الفاتورة (شامل الضريبة)',
    5: 'مبلغ ضريبة القيمة المضافة',
    6: 'تجزئة الفاتورة (XML Hash)',
    7: 'التوقيع الرقمي (ECDSA)',
    8: 'المفتاح العام (Public Key)',
    9: 'توقيع شهادة الهيئة (CA Stamp)',
};

export function bytesToHex(bytes: Uint8Array): string {
    return Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
        .join(' ');
}

function bytesToBase64(bytes: Uint8Array): string {
    if (typeof btoa === 'function') {
        let binary = '';
        for (let i = 0; i < bytes.length; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        return btoa(binary);
    }
    return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(base64: string): Uint8Array {
    const clean = base64.replace(/\s+/g, '');
    if (!clean) {
        throw new Error('نص Base64 فارغ');
    }
    if (clean.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
        throw new Error('نص Base64 غير صالح — تأكد من نسخ الرمز بالكامل');
    }

    if (typeof atob === 'function') {
        try {
            const binary = atob(clean);
            const out = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
                out[i] = binary.charCodeAt(i);
            }
            return out;
        } catch {
            throw new Error('نص Base64 غير صالح');
        }
    }

    return new Uint8Array(Buffer.from(clean, 'base64'));
}

/**
 * Measures strict UTF-8 byte length for any string (Arabic chars = 2 bytes each).
 */
export function getUtf8ByteLength(value: string): number {
    return new TextEncoder().encode(value).length;
}

/**
 * Validates a Saudi ZATCA 15-digit VAT Registration Number.
 */
export function validateSaudiVatNumber(vatNumber: string): ZatcaVatValidation {
    const cleaned = vatNumber.replace(/\s+/g, '');
    const validLength = /^\d{15}$/.test(cleaned);
    const isStandardSaudi = /^3\d{13}3$/.test(cleaned);

    if (!validLength) {
        return {
            cleaned,
            validLength: false,
            isStandardSaudi: false,
            error: `الرقم الضريبي يجب أن يتكون من 15 رقماً بالضبط (المدخل ${cleaned.length} خانة)`,
        };
    }

    if (!isStandardSaudi) {
        return {
            cleaned,
            validLength: true,
            isStandardSaudi: false,
            warning: 'الرقم الضريبي السعودي القياسي يبدأ وينتهي بالرقم 3 (مثال: 300000000000003)',
        };
    }

    return {
        cleaned,
        validLength: true,
        isStandardSaudi: true,
    };
}

/**
 * Formats a numeric invoice/VAT amount strictly to 2 decimal places ("1150.00").
 */
export function formatZatcaAmount(value: string | number): string {
    const num = typeof value === 'number' ? value : parseFloat(String(value).replace(/,/g, '').trim());
    if (!Number.isFinite(num) || num < 0 || num >= 1e20) {
        return '0.00';
    }
    const formatted = num.toFixed(2);
    return /^\d+\.\d{2}$/.test(formatted) ? formatted : '0.00';
}

/**
 * Normalizes a Date, datetime-local string, or ISO string to ZATCA Phase 1 ISO 8601 format without milliseconds.
 */
export function formatZatcaTimestamp(input: string | Date): string {
    if (input instanceof Date) {
        if (Number.isNaN(input.getTime())) {
            throw new Error('تاريخ ووقت الفاتورة غير صالح');
        }
        return input.toISOString().replace(/\.\d{3}Z$/, 'Z');
    }

    const trimmed = input.trim();
    if (!trimmed) {
        return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    }

    // datetime-local format: YYYY-MM-DDTHH:mm or YYYY-MM-DDTHH:mm:ss
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
        return `${trimmed}:00Z`;
    }
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
        return `${trimmed}Z`;
    }

    return trimmed;
}

/**
 * Encodes ZATCA Phase 1 Invoice TLV payload (Tags 1-5) with detailed metadata,
 * using strict TextEncoder UTF-8 byte lengths and >255 byte guards.
 */
export function encodeZatcaTlvDetailed(input: ZatcaTlvInput): ZatcaEncodedResult {
    const encoder = new TextEncoder();
    const rawEntries: Array<[number, string]> = [
        [1, input.sellerName.trim()],
        [2, input.vatNumber.replace(/\s+/g, '')],
        [3, input.timestamp.trim()],
        [4, input.invoiceTotal.trim()],
        [5, input.vatTotal.trim()],
    ];

    const chunks: Uint8Array[] = [];
    const fields: ZatcaTlvField[] = [];
    let totalLength = 0;

    for (const [tag, value] of rawEntries) {
        const valueBytes = encoder.encode(value);
        if (valueBytes.length > 255) {
            throw new Error(`الحقل رقم ${tag} يتجاوز الحد الأقصى المسموح به (255 بايت UTF-8)`);
        }

        const segment = new Uint8Array(2 + valueBytes.length);
        segment[0] = tag;
        segment[1] = valueBytes.length;
        segment.set(valueBytes, 2);
        chunks.push(segment);
        totalLength += segment.length;

        fields.push({
            tag,
            labelAr: ZATCA_TAG_LABELS[tag] || `حقل رقم ${tag}`,
            value,
            byteLength: valueBytes.length,
        });
    }

    const merged = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of chunks) {
        merged.set(chunk, offset);
        offset += chunk.length;
    }

    return {
        base64: bytesToBase64(merged),
        hex: bytesToHex(merged),
        totalBytes: merged.length,
        fields,
    };
}

/**
 * Encodes ZATCA Phase 1 Invoice TLV payload into a Base64 string using strict UTF-8 byte lengths.
 */
export function encodeZatcaTlv(input: ZatcaTlvInput): string {
    return encodeZatcaTlvDetailed(input).base64;
}

/**
 * Decodes a ZATCA TLV Base64 string back into structured UTF-8 ZatcaTlvField[].
 */
export function decodeZatcaTlv(base64: string): ZatcaTlvField[] {
    const bytes = base64ToBytes(base64);
    const decoder = new TextDecoder('utf-8', { fatal: true });
    const fields: ZatcaTlvField[] = [];

    let offset = 0;
    while (offset < bytes.length) {
        if (offset + 2 > bytes.length) {
            throw new Error('تنسيق TLV غير مكتمل أو تالف');
        }
        const tag = bytes[offset];
        const byteLength = bytes[offset + 1];
        const valueStart = offset + 2;
        const valueEnd = valueStart + byteLength;
        if (valueEnd > bytes.length) {
            throw new Error(`طول الحقل رقم ${tag} يتجاوز حجم البيانات`);
        }

        const slice = bytes.slice(valueStart, valueEnd);
        let value: string;
        if (tag >= 6 && tag <= 9) {
            // Phase 2 binary tags may be raw binary or base64/ascii; decode non-fatal or hex
            try {
                value = decoder.decode(slice);
            } catch {
                value = bytesToHex(slice);
            }
        } else {
            try {
                value = decoder.decode(slice);
            } catch {
                throw new Error(`بيانات الحقل رقم ${tag} لا تحتوي على نص UTF-8 صالح`);
            }
        }

        fields.push({
            tag,
            labelAr: ZATCA_TAG_LABELS[tag] || `حقل رقم ${tag}`,
            value,
            byteLength,
        });
        offset = valueEnd;
    }

    if (fields.length === 0) {
        throw new Error('لا توجد حقول TLV صالحة');
    }

    return fields;
}

const ZATCA_ISO8601_RE =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?(?:Z|([+-])(\d{2}):?(\d{2}))?)?$/;

function isValidZatcaIsoTimestamp(ts: string): boolean {
    const m = ZATCA_ISO8601_RE.exec(ts);
    if (!m) return false;

    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) return false;

    const checkDate = new Date(Date.UTC(year, month - 1, day));
    if (
        checkDate.getUTCFullYear() !== year ||
        checkDate.getUTCMonth() !== month - 1 ||
        checkDate.getUTCDate() !== day
    ) {
        return false;
    }

    if (m[4] !== undefined) {
        const hour = Number(m[4]);
        const minute = Number(m[5]);
        const second = m[6] !== undefined ? Number(m[6]) : 0;
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
            return false;
        }
    }

    if (m[8] !== undefined) {
        const tzH = Number(m[9]);
        const tzM = Number(m[10]);
        if (tzH < 0 || tzH > 23 || tzM < 0 || tzM > 59) {
            return false;
        }
    }

    return true;
}

/**
 * Decodes and performs full ZATCA Phase 1 compliance verification on a Base64 TLV payload.
 */
export function verifyZatcaTlv(base64: string): ZatcaVerificationReport {
    const errors: string[] = [];
    const warnings: string[] = [];

    let bytes: Uint8Array;
    let fields: ZatcaTlvField[];

    try {
        bytes = base64ToBytes(base64);
        fields = decodeZatcaTlv(base64);
    } catch (err) {
        return {
            valid: false,
            fields: [],
            hex: '',
            totalBytes: 0,
            hasAllPhase1Tags: false,
            warnings: [],
            errors: [err instanceof Error ? err.message : 'تعذر قراءة بيانات TLV'],
        };
    }

    const byTag = new Map<number, ZatcaTlvField>();
    const duplicatePhase1Tags = new Set<number>();
    let hasIllegalZeroTag = false;
    for (const f of fields) {
        if (f.tag === 0) {
            hasIllegalZeroTag = true;
            continue;
        }
        if (byTag.has(f.tag)) {
            if (f.tag >= 1 && f.tag <= 5) {
                duplicatePhase1Tags.add(f.tag);
            } else {
                warnings.push(`الحقل رقم ${f.tag} مكرر داخل رمز TLV`);
            }
            continue;
        }
        byTag.set(f.tag, f);
    }
    if (hasIllegalZeroTag) {
        errors.push('تم العثور على حقل غير صالح برقم وسم (Tag 0) — وسوم ZATCA المعتمدة تبدأ من 1');
    }
    for (const dupTag of duplicatePhase1Tags) {
        errors.push(`الحقل رقم ${dupTag} مكرر داخل رمز TLV — لا يُسمح بتكرار حقول المرحلة الأولى (1–5)`);
    }

    const requiredTags = [1, 2, 3, 4, 5];
    const missingTags = requiredTags.filter((t) => !byTag.has(t));
    const hasAllPhase1Tags = missingTags.length === 0;
    if (!hasAllPhase1Tags) {
        errors.push(`حقول المرحلة الأولى المطلوبة غير مكتملة (ينقص الحقل رقم: ${missingTags.join('، ')})`);
    }

    const tag1 = byTag.get(1);
    if (tag1 && !tag1.value.trim()) {
        errors.push('اسم المنشأة (الحقل 1) فارغ');
    }

    let vatValidation: ZatcaVatValidation | undefined;
    const tag2 = byTag.get(2);
    if (tag2) {
        vatValidation = validateSaudiVatNumber(tag2.value);
        if (vatValidation.error) {
            errors.push(vatValidation.error);
        } else if (vatValidation.warning) {
            warnings.push(vatValidation.warning);
        }
    }

    const tag3 = byTag.get(3);
    if (tag3) {
        const tsTrimmed = tag3.value.trim();
        if (!tsTrimmed) {
            errors.push('التاريخ والوقت (الحقل 3) فارغ');
        } else if (!isValidZatcaIsoTimestamp(tsTrimmed)) {
            errors.push('صيغة التاريخ والوقت (الحقل 3) غير صالحة ولا تطابق ISO 8601 القياسي');
        }
    }

    const strictAmountRegex = /^\d+(\.\d+)?$/;
    const tag4 = byTag.get(4);
    const tag5 = byTag.get(5);
    const tag4Val = tag4 ? tag4.value.trim() : '';
    const tag5Val = tag5 ? tag5.value.trim() : '';
    const invTotal = tag4 && strictAmountRegex.test(tag4Val) ? Number(tag4Val) : NaN;
    const vatTotal = tag5 && strictAmountRegex.test(tag5Val) ? Number(tag5Val) : NaN;

    if (tag4 && (!Number.isFinite(invTotal) || invTotal < 0)) {
        errors.push('إجمالي الفاتورة (الحقل 4) ليس رقماً صالحاً');
    }
    if (tag5 && (!Number.isFinite(vatTotal) || vatTotal < 0)) {
        errors.push('مبلغ الضريبة (الحقل 5) ليس رقماً صالحاً');
    }
    if (Number.isFinite(invTotal) && Number.isFinite(vatTotal) && vatTotal > invTotal) {
        warnings.push('مبلغ الضريبة (الحقل 5) أكبر من إجمالي الفاتورة (الحقل 4)');
    }

    return {
        valid: errors.length === 0 && hasAllPhase1Tags,
        fields,
        hex: bytesToHex(bytes),
        totalBytes: bytes.length,
        hasAllPhase1Tags,
        vatValidation,
        warnings,
        errors,
    };
}
