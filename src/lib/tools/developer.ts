export {
    formatSQL,
    minifySQL,
    tokenizeSQL,
    type SqlFormatOptions,
    type SqlToken,
    type SqlTokenType,
} from './sql';

export {
    computeLineDiff,
    computeWordDiff,
    buildSideBySideRows,
    formatUnifiedDiffText,
    normalizeForDiff,
    type DiffLine,
    type DiffOptions,
    type LineDiffResult,
    type WordDiffSegment,
    type PairedDiffRow,
} from './diff';

import { computeLineDiff } from './diff';

// ============================================================================
// 1. JSON Formatter / Validator / Minifier / Stats
// ============================================================================

export type JsonIndent = 2 | 4 | '\t';

export interface JsonStats {
    rootType: 'object' | 'array' | 'string' | 'number' | 'boolean' | 'null';
    byteSize: number;
    minifiedByteSize: number;
    maxDepth: number;
    totalKeys: number;
    totalItems: number;
}

export interface JsonErrorLocation {
    message: string;
    position: number | null;
    line: number | null;
    column: number | null;
    excerpt: string | null;
}

export interface JsonProcessResult {
    valid: boolean;
    output: string;
    stats: JsonStats | null;
    error: JsonErrorLocation | null;
}

export function sortJsonValue(value: unknown): unknown {
    if (value === null || typeof value !== 'object') {
        return value;
    }

    const rootContainer: unknown = Array.isArray(value) ? new Array(value.length) : {};
    const stack: Array<{ src: unknown; dst: unknown }> = [{ src: value, dst: rootContainer }];

    while (stack.length > 0) {
        const { src, dst } = stack.pop()!;
        if (Array.isArray(src)) {
            const arrDst = dst as unknown[];
            for (let i = src.length - 1; i >= 0; i--) {
                const item = src[i];
                if (item !== null && typeof item === 'object') {
                    const child: unknown = Array.isArray(item) ? new Array(item.length) : {};
                    arrDst[i] = child;
                    stack.push({ src: item, dst: child });
                } else {
                    arrDst[i] = item;
                }
            }
        } else {
            const objSrc = src as Record<string, unknown>;
            const objDst = dst as Record<string, unknown>;
            const keys = Object.keys(objSrc).sort();
            for (let i = 0; i < keys.length; i++) {
                const key = keys[i];
                const val = objSrc[key];
                if (val !== null && typeof val === 'object') {
                    const child: unknown = Array.isArray(val) ? new Array(val.length) : {};
                    Object.defineProperty(objDst, key, {
                        value: child,
                        writable: true,
                        enumerable: true,
                        configurable: true,
                    });
                    stack.push({ src: val, dst: child });
                } else {
                    Object.defineProperty(objDst, key, {
                        value: val,
                        writable: true,
                        enumerable: true,
                        configurable: true,
                    });
                }
            }
        }
    }

    return rootContainer;
}

export function computeJsonStats(
    parsed: unknown,
    rawText: string,
    minifiedText?: string
): JsonStats {
    const encoder = new TextEncoder();
    const byteSize = encoder.encode(rawText).length;
    const minStr = minifiedText ?? JSON.stringify(parsed);
    const minifiedByteSize = encoder.encode(minStr).length;

    let rootType: JsonStats['rootType'] = 'null';
    if (parsed === null) rootType = 'null';
    else if (Array.isArray(parsed)) rootType = 'array';
    else if (typeof parsed === 'object') rootType = 'object';
    else if (typeof parsed === 'string') rootType = 'string';
    else if (typeof parsed === 'number') rootType = 'number';
    else if (typeof parsed === 'boolean') rootType = 'boolean';

    let maxDepth = 0;
    let totalKeys = 0;
    let totalItems = 0;

    // Iterative stack traversal (safe for deeply nested JSON)
    const stack: Array<{ value: unknown; depth: number }> = [{ value: parsed, depth: 0 }];
    while (stack.length > 0) {
        const current = stack.pop()!;
        const val = current.value;
        if (Array.isArray(val)) {
            const nextDepth = current.depth + 1;
            if (nextDepth > maxDepth) maxDepth = nextDepth;
            totalItems += val.length;
            for (let i = 0; i < val.length; i++) {
                stack.push({ value: val[i], depth: nextDepth });
            }
        } else if (val !== null && typeof val === 'object') {
            const nextDepth = current.depth + 1;
            if (nextDepth > maxDepth) maxDepth = nextDepth;
            const entries = Object.values(val as Record<string, unknown>);
            totalKeys += entries.length;
            for (let i = 0; i < entries.length; i++) {
                stack.push({ value: entries[i], depth: nextDepth });
            }
        }
    }

    return { rootType, byteSize, minifiedByteSize, maxDepth, totalKeys, totalItems };
}

function buildErrorExcerpt(input: string, line: number, column: number): string | null {
    const lines = input.split(/\r?\n/);
    const rawLine = lines[line - 1];
    if (rawLine === undefined) return null;

    const zeroCol = Math.max(0, column - 1);
    const maxWidth = 80;
    let start = 0;
    if (zeroCol > maxWidth - 10) {
        start = Math.max(0, zeroCol - Math.floor(maxWidth / 2));
    }
    const snippet = rawLine.slice(start, start + maxWidth);
    const caretPos = Math.max(0, Math.min(snippet.length, zeroCol - start));
    return `${snippet}\n${' '.repeat(caretPos)}^`;
}

function offsetToLineCol(input: string, pos: number): { line: number; column: number } {
    const clamped = Math.min(input.length, Math.max(0, pos));
    let line = 1;
    let column = 1;
    for (let i = 0; i < clamped; i++) {
        if (input[i] === '\n') {
            line++;
            column = 1;
        } else if (input[i] !== '\r') {
            column++;
        }
    }
    return { line, column };
}

/**
 * Lightweight recursive-descent JSON syntax scanner used when the JS runtime's
 * JSON.parse SyntaxError omits line/column/position (e.g. V8 12+ / Node 22).
 */
function locateJsonSyntaxErrorOffset(input: string): number {
    let i = 0;
    const len = input.length;

    const skipWs = () => {
        while (i < len && (input[i] === ' ' || input[i] === '\t' || input[i] === '\n' || input[i] === '\r')) {
            i++;
        }
    };

    const fail = (): never => {
        throw { offset: i };
    };

    const parseString = () => {
        if (input[i] !== '"') fail();
        i++;
        while (i < len) {
            const ch = input[i];
            if (ch === '"') {
                i++;
                return;
            }
            if (ch === '\\') {
                i++;
                if (i >= len || !'"\\/bfnrtu'.includes(input[i])) fail();
                if (input[i] === 'u') {
                    if (!/^[0-9a-fA-F]{4}$/.test(input.slice(i + 1, i + 5))) fail();
                    i += 5;
                } else {
                    i++;
                }
                continue;
            }
            if (ch.charCodeAt(0) < 0x20) fail();
            i++;
        }
        fail();
    };

    const parseNumber = () => {
        const start = i;
        if (input[i] === '-') i++;
        if (input[i] === '0') {
            i++;
        } else if (input[i] >= '1' && input[i] <= '9') {
            while (i < len && input[i] >= '0' && input[i] <= '9') i++;
        } else {
            fail();
        }
        if (input[i] === '.') {
            i++;
            if (!(input[i] >= '0' && input[i] <= '9')) fail();
            while (i < len && input[i] >= '0' && input[i] <= '9') i++;
        }
        if (input[i] === 'e' || input[i] === 'E') {
            i++;
            if (input[i] === '+' || input[i] === '-') i++;
            if (!(input[i] >= '0' && input[i] <= '9')) fail();
            while (i < len && input[i] >= '0' && input[i] <= '9') i++;
        }
        if (i === start) fail();
    };

    const parseValue = (depth: number) => {
        if (depth > 512) return;
        skipWs();
        if (i >= len) fail();
        const ch = input[i];
        if (ch === '{') {
            i++;
            skipWs();
            if (input[i] === '}') {
                i++;
                return;
            }
            while (true) {
                skipWs();
                if (input[i] !== '"') fail();
                parseString();
                skipWs();
                if (input[i] !== ':') fail();
                i++;
                parseValue(depth + 1);
                skipWs();
                if (input[i] === ',') {
                    i++;
                    continue;
                }
                if (input[i] === '}') {
                    i++;
                    return;
                }
                fail();
            }
        } else if (ch === '[') {
            i++;
            skipWs();
            if (input[i] === ']') {
                i++;
                return;
            }
            while (true) {
                parseValue(depth + 1);
                skipWs();
                if (input[i] === ',') {
                    i++;
                    continue;
                }
                if (input[i] === ']') {
                    i++;
                    return;
                }
                fail();
            }
        } else if (ch === '"') {
            parseString();
        } else if (ch === '-' || (ch >= '0' && ch <= '9')) {
            parseNumber();
        } else if (input.startsWith('true', i)) {
            i += 4;
        } else if (input.startsWith('false', i)) {
            i += 5;
        } else if (input.startsWith('null', i)) {
            i += 4;
        } else {
            fail();
        }
    };

    try {
        parseValue(0);
        skipWs();
        if (i < len) return i;
        return len;
    } catch (e: unknown) {
        if (e && typeof e === 'object' && 'offset' in e && typeof (e as { offset: unknown }).offset === 'number') {
            return (e as { offset: number }).offset;
        }
        return i;
    }
}

export function getJsonErrorLocation(input: string, err: unknown): JsonErrorLocation {
    const message = err instanceof Error ? err.message : 'صيغة JSON غير صالحة';
    let position: number | null = null;
    let line: number | null = null;
    let column: number | null = null;

    const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
    if (lineColMatch) {
        line = Math.max(1, Number(lineColMatch[1]));
        column = Math.max(1, Number(lineColMatch[2]));
        const lines = input.split(/\r?\n/);
        let offset = 0;
        for (let i = 0; i < Math.min(line - 1, lines.length); i++) {
            offset += lines[i].length + 1;
        }
        position = offset + (column - 1);
    } else {
        const posMatch = message.match(/position\s+(\d+)/i);
        if (posMatch) {
            position = Math.min(input.length, Math.max(0, Number(posMatch[1])));
            const lc = offsetToLineCol(input, position);
            line = lc.line;
            column = lc.column;
        } else if (/unexpected end of json/i.test(message)) {
            const lines = input.split(/\r?\n/);
            line = Math.max(1, lines.length);
            column = (lines[lines.length - 1]?.length ?? 0) + 1;
            position = input.length;
        } else {
            position = locateJsonSyntaxErrorOffset(input);
            const lc = offsetToLineCol(input, position);
            line = lc.line;
            column = lc.column;
        }
    }

    const excerpt = line !== null && column !== null ? buildErrorExcerpt(input, line, column) : null;
    return { message, position, line, column, excerpt };
}

export function formatJSON(
    input: string,
    mode: 'fmt' | 'min' | 'val',
    indent: number | '\t' = 2,
    sortKeys = false
) {
    try {
        const parsed = JSON.parse(input);
        const obj = sortKeys ? sortJsonValue(parsed) : parsed;
        if (mode === 'val') return { valid: true, output: '' };
        if (mode === 'fmt') return { valid: true, output: JSON.stringify(obj, null, indent) };
        if (mode === 'min') return { valid: true, output: JSON.stringify(obj) };
        return { valid: false, output: '' };
    } catch (e: unknown) {
        throw new Error(e instanceof Error ? e.message : 'Invalid JSON');
    }
}

export function processJSON(
    input: string,
    mode: 'fmt' | 'min' | 'val',
    indent: JsonIndent = 2,
    sortKeys = false
): JsonProcessResult {
    if (!input || !input.trim()) {
        return {
            valid: false,
            output: '',
            stats: null,
            error: {
                message: 'يرجى إدخال كود JSON للتحقق منه',
                position: 0,
                line: 1,
                column: 1,
                excerpt: null,
            },
        };
    }

    try {
        const parsed = JSON.parse(input);
        const target = sortKeys ? sortJsonValue(parsed) : parsed;
        const minified = JSON.stringify(target);
        const output =
            mode === 'val'
                ? JSON.stringify(target, null, indent)
                : mode === 'min'
                  ? minified
                  : JSON.stringify(target, null, indent);
        const stats = computeJsonStats(target, input, minified);
        return { valid: true, output, stats, error: null };
    } catch (e: unknown) {
        return {
            valid: false,
            output: '',
            stats: null,
            error: getJsonErrorLocation(input, e),
        };
    }
}

// ============================================================================
// 2. UTF-8 & Binary Base64 / Base64URL
// ============================================================================

export function encodeBytesToBase64(bytes: Uint8Array, urlSafe = false): string {
    let b64: string;
    if (typeof btoa === 'function') {
        const CHUNK = 8192;
        const chunks: string[] = [];
        for (let i = 0; i < bytes.length; i += CHUNK) {
            const slice = bytes.subarray(i, i + CHUNK);
            let binary = '';
            for (let j = 0; j < slice.length; j++) {
                binary += String.fromCharCode(slice[j]);
            }
            chunks.push(binary);
        }
        b64 = btoa(chunks.join(''));
    } else {
        b64 = Buffer.from(bytes).toString('base64');
    }
    return urlSafe ? b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '') : b64;
}

export function decodeBase64ToBytes(input: string): Uint8Array {
    const normalized = input.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    if (normalized.length === 0) return new Uint8Array(0);
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(normalized)) {
        throw new Error('نص Base64 غير صالح');
    }
    if (normalized.includes('=') && normalized.length % 4 !== 0) {
        throw new Error('نص Base64 غير صالح');
    }
    const dataPart = normalized.replace(/=+$/, '');
    if (dataPart.length === 0 || dataPart.length % 4 === 1) {
        throw new Error('نص Base64 غير صالح');
    }
    const padLength = normalized.length % 4 === 0 ? 0 : 4 - (normalized.length % 4);
    const padded = normalized + '='.repeat(padLength);

    if (typeof atob === 'function') {
        try {
            const binary = atob(padded);
            const bytes = new Uint8Array(binary.length);
            for (let i = 0; i < binary.length; i++) {
                bytes[i] = binary.charCodeAt(i);
            }
            return bytes;
        } catch {
            throw new Error('نص Base64 غير صالح');
        }
    }
    return new Uint8Array(Buffer.from(padded, 'base64'));
}

export function encodeBase64Utf8(input: string, urlSafe = false): string {
    return encodeBytesToBase64(new TextEncoder().encode(input), urlSafe);
}

export function decodeBase64Utf8(input: string): string {
    const bytes = decodeBase64ToBytes(input);
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export function decodeBase64UrlUtf8(input: string): string {
    return decodeBase64Utf8(input);
}

export function convertBase64(input: string, mode: 'encode' | 'decode', urlSafe = false) {
    return mode === 'encode' ? encodeBase64Utf8(input, urlSafe) : decodeBase64Utf8(input);
}

// ============================================================================
// 3. URL Encoder / Decoder & Query Params Parser/Builder
// ============================================================================

export function encodeUrl(input: string, mode: 'encode' | 'decode', fullUri = false) {
    if (mode === 'encode') {
        return fullUri ? encodeURI(input) : encodeURIComponent(input);
    }
    return fullUri ? decodeURI(input) : decodeURIComponent(input);
}

export interface UrlQueryParam {
    key: string;
    value: string;
}

export type ParsedUrlDetails =
    | {
          valid: true;
          protocol: string;
          origin: string;
          host: string;
          pathname: string;
          hash: string;
          baseWithoutQuery: string;
          params: UrlQueryParam[];
      }
    | { valid: false; error: string };

function hasNonHttpScheme(raw: string): boolean {
    if (/^https?:\/\//i.test(raw)) return false;
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(raw)) return true;
    if (/^(javascript|data|vbscript|file|mailto|tel|blob|about|sms|ftp|ftps|ws|wss|chrome|edge|view-source):/i.test(raw)) {
        return true;
    }
    if (/^[a-z][a-z0-9+.-]*:(?!\d+(?:[/?#]|$))/i.test(raw)) {
        return true;
    }
    return false;
}

export function parseUrlDetails(raw: string): ParsedUrlDetails {
    const trimmed = (raw || '').trim();
    if (!trimmed) return { valid: false, error: 'يرجى إدخال رابط URL للتحليل' };
    if (hasNonHttpScheme(trimmed)) {
        return { valid: false, error: 'يدعم المحلل روابط http و https فقط' };
    }
    try {
        const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
        const parsed = new URL(candidate);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return { valid: false, error: 'يدعم المحلل روابط http و https فقط' };
        }
        const params: UrlQueryParam[] = [];
        parsed.searchParams.forEach((value, key) => {
            params.push({ key, value });
        });
        return {
            valid: true,
            protocol: parsed.protocol,
            origin: parsed.origin,
            host: parsed.host,
            pathname: parsed.pathname,
            hash: parsed.hash,
            baseWithoutQuery: `${parsed.origin}${parsed.pathname}`,
            params,
        };
    } catch {
        return { valid: false, error: 'صيغة الرابط غير صالحة' };
    }
}

export function buildUrlWithParams(
    baseUrl: string,
    params: UrlQueryParam[],
    hash = ''
): string {
    const trimmed = (baseUrl || '').trim();
    if (!trimmed) return '';
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    parsed.search = '';
    for (const p of params) {
        const k = p.key.trim();
        if (k) parsed.searchParams.append(k, p.value);
    }
    const cleanHash = hash.trim();
    if (cleanHash) {
        parsed.hash = cleanHash.startsWith('#') ? cleanHash : `#${cleanHash}`;
    } else {
        parsed.hash = '';
    }
    return parsed.toString();
}

// ============================================================================
// 4. Meta Tags & OpenGraph / X Card Generator (HTML-Escaped)
// ============================================================================

export interface MetaTagsOptions {
    title: string;
    description: string;
    url?: string;
    siteName?: string;
    imageUrl?: string;
    twitterCard?: 'summary_large_image' | 'summary';
    twitterHandle?: string;
    locale?: string;
    robots?: 'index, follow' | 'noindex, nofollow';
}

export function escapeHtmlAttribute(value: string): string {
    return (value || '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function generateMetaTagsHtml(opts: MetaTagsOptions): string {
    const title = escapeHtmlAttribute(opts.title.trim());
    const description = escapeHtmlAttribute(opts.description.trim());
    const rawUrl = opts.url?.trim() ?? '';
    const url = /^https?:\/\//i.test(rawUrl) ? escapeHtmlAttribute(rawUrl) : '';
    const siteName = opts.siteName?.trim() ? escapeHtmlAttribute(opts.siteName.trim()) : '';
    const rawImg = opts.imageUrl?.trim() ?? '';
    const safeImageUrl = /^https?:\/\//i.test(rawImg) ? escapeHtmlAttribute(rawImg) : '';
    const twitterCard = opts.twitterCard === 'summary' ? 'summary' : 'summary_large_image';
    const twitterHandle = opts.twitterHandle?.trim()
        ? escapeHtmlAttribute(
              opts.twitterHandle.trim().startsWith('@')
                  ? opts.twitterHandle.trim()
                  : `@${opts.twitterHandle.trim()}`
          )
        : '';
    const locale = escapeHtmlAttribute(opts.locale?.trim() || 'ar_SA');
    const robots = opts.robots === 'noindex, nofollow' ? 'noindex, nofollow' : 'index, follow';

    const lines: string[] = [
        '<!-- Primary Meta Tags -->',
        `<title>${title}</title>`,
        `<meta name="title" content="${title}" />`,
        `<meta name="description" content="${description}" />`,
        `<meta name="robots" content="${robots}" />`,
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    ];

    if (url) {
        lines.push(`<link rel="canonical" href="${url}" />`);
    }

    lines.push('', '<!-- Open Graph / Facebook / WhatsApp / LinkedIn -->');
    lines.push('<meta property="og:type" content="website" />');
    lines.push(`<meta property="og:locale" content="${locale}" />`);
    if (url) lines.push(`<meta property="og:url" content="${url}" />`);
    if (siteName) lines.push(`<meta property="og:site_name" content="${siteName}" />`);
    lines.push(`<meta property="og:title" content="${title}" />`);
    lines.push(`<meta property="og:description" content="${description}" />`);
    if (safeImageUrl) lines.push(`<meta property="og:image" content="${safeImageUrl}" />`);

    lines.push('', '<!-- X (Twitter) -->');
    lines.push(`<meta name="twitter:card" content="${twitterCard}" />`);
    if (url) lines.push(`<meta name="twitter:url" content="${url}" />`);
    lines.push(`<meta name="twitter:title" content="${title}" />`);
    lines.push(`<meta name="twitter:description" content="${description}" />`);
    if (safeImageUrl) lines.push(`<meta name="twitter:image" content="${safeImageUrl}" />`);
    if (twitterHandle) lines.push(`<meta name="twitter:site" content="${twitterHandle}" />`);

    return lines.join('\n');
}

export function generateMetaTags(title: string, desc: string): string {
    return generateMetaTagsHtml({ title, description: desc });
}

// ============================================================================
// 5. Safe RegExp Engine (Zero-Length Guard + Max Iterations + Replace)
// ============================================================================

export interface RegexMatchItem {
    index: number;
    match: string;
    groups: string[];
    namedGroups?: Record<string, string>;
}

export interface RegexRunResult {
    matches: RegexMatchItem[];
    truncated: boolean;
    error: string | null;
}

export interface RegexReplaceResult {
    output: string;
    replacements: number;
    error: string | null;
}

const MAX_REGEX_MATCHES = 1000;
const MAX_REGEX_ITERATIONS = 5000;

function sanitizeRegexFlags(flags: string): string {
    return Array.from(new Set(flags.split('').filter((f) => 'gimsu'.includes(f)))).join('');
}

function buildMatchItem(match: RegExpExecArray): RegexMatchItem {
    const item: RegexMatchItem = {
        index: match.index,
        match: match[0],
        groups: match.slice(1).map((g) => g ?? ''),
    };
    if (match.groups && Object.keys(match.groups).length > 0) {
        const cleanNamed: Record<string, string> = {};
        for (const [k, v] of Object.entries(match.groups)) {
            cleanNamed[k] = v ?? '';
        }
        item.namedGroups = cleanNamed;
    }
    return item;
}

const MAX_REGEX_PATTERN_LENGTH = 2000;
const REDOS_ERROR_AR =
    'تم إيقاف النمط تلقائياً (حماية ReDoS): يحتوي على تكرار متداخل أو تفرّع متداخل قد يسبب تجميد المتصفح';

interface AtomCharSignature {
    any: boolean;
    chars: Set<number>;
    nonAscii: boolean;
}

function makeAnySignature(): AtomCharSignature {
    return { any: true, chars: new Set(), nonAscii: true };
}

function foldAsciiCase(sig: AtomCharSignature, ignoreCase: boolean): AtomCharSignature {
    if (!ignoreCase || sig.any) return sig;
    const folded = new Set<number>(sig.chars);
    for (const c of sig.chars) {
        if (c >= 65 && c <= 90) folded.add(c + 32);
        else if (c >= 97 && c <= 122) folded.add(c - 32);
    }
    return { any: false, chars: folded, nonAscii: sig.nonAscii };
}

function makeSingleCharSignature(code: number, ignoreCase = false): AtomCharSignature {
    const base: AtomCharSignature = {
        any: false,
        chars: code < 128 ? new Set([code]) : new Set(),
        nonAscii: code >= 128,
    };
    return foldAsciiCase(base, ignoreCase);
}

function addRangeToSig(sig: AtomCharSignature, from: number, to: number): void {
    const hi = Math.min(to, 127);
    for (let c = Math.max(0, from); c <= hi; c++) {
        sig.chars.add(c);
    }
    if (to >= 128) sig.nonAscii = true;
}

function makeShorthandSignature(ch: string, ignoreCase = false): AtomCharSignature {
    const sig: AtomCharSignature = { any: false, chars: new Set(), nonAscii: false };
    if (ch === 'd') {
        addRangeToSig(sig, 48, 57);
        return sig;
    }
    if (ch === 'w') {
        addRangeToSig(sig, 48, 57);
        addRangeToSig(sig, 65, 90);
        addRangeToSig(sig, 97, 122);
        sig.chars.add(95);
        return sig;
    }
    if (ch === 's') {
        for (const c of [9, 10, 11, 12, 13, 32]) sig.chars.add(c);
        return sig;
    }
    if (ch === 'D' || ch === 'W' || ch === 'S') {
        const pos = makeShorthandSignature(ch.toLowerCase());
        sig.nonAscii = true;
        for (let c = 0; c < 128; c++) {
            if (!pos.chars.has(c)) sig.chars.add(c);
        }
        return sig;
    }
    return makeSingleCharSignature(ch.charCodeAt(0), ignoreCase);
}

function readClassCharCode(pattern: string, startIdx: number): { code: number; nextIdx: number } {
    if (pattern[startIdx] === '\\' && startIdx + 1 < pattern.length) {
        const esc = pattern[startIdx + 1];
        let nextIdx = startIdx + 2;
        if (esc === 'n') return { code: 10, nextIdx };
        if (esc === 'r') return { code: 13, nextIdx };
        if (esc === 't') return { code: 9, nextIdx };
        if (esc === 'u') {
            if (pattern[nextIdx] === '{') {
                const closeBrace = pattern.indexOf('}', nextIdx + 1);
                if (closeBrace !== -1) {
                    const hex = pattern.slice(nextIdx + 1, closeBrace);
                    const cp = /^[0-9a-fA-F]+$/.test(hex) ? parseInt(hex, 16) : 128;
                    return { code: cp, nextIdx: closeBrace + 1 };
                }
            } else if (/^[0-9a-fA-F]{4}/.test(pattern.slice(nextIdx, nextIdx + 4))) {
                const cp = parseInt(pattern.slice(nextIdx, nextIdx + 4), 16);
                nextIdx += 4;
                return { code: cp, nextIdx };
            }
        }
        if (esc === 'x' && /^[0-9a-fA-F]{2}/.test(pattern.slice(nextIdx, nextIdx + 2))) {
            const cp = parseInt(pattern.slice(nextIdx, nextIdx + 2), 16);
            nextIdx += 2;
            return { code: cp, nextIdx };
        }
        return { code: esc.charCodeAt(0), nextIdx };
    }
    return { code: pattern.charCodeAt(startIdx), nextIdx: startIdx + 1 };
}

function parseCharClassSignature(
    pattern: string,
    startIdx: number,
    ignoreCase = false
): { sig: AtomCharSignature; endIdx: number } {
    let i = startIdx + 1;
    let negated = false;
    if (i < pattern.length && pattern[i] === '^') {
        negated = true;
        i++;
    }
    const sig: AtomCharSignature = { any: false, chars: new Set(), nonAscii: false };

    while (i < pattern.length && pattern[i] !== ']') {
        if (pattern[i] === '\\' && i + 1 < pattern.length) {
            const esc = pattern[i + 1];
            if (esc === 'p' || esc === 'P') {
                i += 2;
                if (pattern[i] === '{') {
                    const closeBrace = pattern.indexOf('}', i + 1);
                    if (closeBrace !== -1) i = closeBrace + 1;
                }
                sig.any = true;
                sig.nonAscii = true;
                continue;
            }
            if ('dDwWsS'.includes(esc)) {
                i += 2;
                const sub = makeShorthandSignature(esc);
                for (const c of sub.chars) sig.chars.add(c);
                if (sub.nonAscii) sig.nonAscii = true;
                continue;
            }
        }

        const startAtom = readClassCharCode(pattern, i);
        const code = startAtom.code;
        i = startAtom.nextIdx;

        if (pattern[i] === '-' && i + 1 < pattern.length && pattern[i + 1] !== ']') {
            i++; // consume '-'
            const endAtom = readClassCharCode(pattern, i);
            i = endAtom.nextIdx;
            if (endAtom.code >= code) {
                addRangeToSig(sig, code, endAtom.code);
            }
        } else {
            if (code < 128) sig.chars.add(code);
            else sig.nonAscii = true;
        }
    }

    const endIdx = i < pattern.length ? i + 1 : pattern.length;
    if (sig.any) {
        return { sig: makeAnySignature(), endIdx };
    }

    const foldedPos = foldAsciiCase(sig, ignoreCase);
    if (!negated) {
        return { sig: foldedPos, endIdx };
    }
    const inv: AtomCharSignature = { any: false, chars: new Set(), nonAscii: true };
    for (let c = 0; c < 128; c++) {
        if (!foldedPos.chars.has(c)) inv.chars.add(c);
    }
    return { sig: inv, endIdx };
}

function signaturesOverlap(a: AtomCharSignature | null, b: AtomCharSignature | null): boolean {
    if (!a || !b) return false;
    if (a.any || b.any) return true;
    if (a.nonAscii && b.nonAscii) return true;
    for (const c of a.chars) {
        if (b.chars.has(c)) return true;
    }
    return false;
}

function mergeSignatures(a: AtomCharSignature | null, b: AtomCharSignature | null): AtomCharSignature | null {
    if (!a) return b;
    if (!b) return a;
    if (a.any || b.any) return makeAnySignature();
    const merged: AtomCharSignature = {
        any: false,
        chars: new Set(a.chars),
        nonAscii: a.nonAscii || b.nonAscii,
    };
    for (const c of b.chars) merged.chars.add(c);
    return merged;
}

function readQuantifier(
    pattern: string,
    idx: number
): { endIdx: number; isRepeating: boolean; isUnbounded: boolean; isVariable: boolean; isNullable: boolean } | null {
    if (idx >= pattern.length) return null;
    const ch = pattern[idx];
    let endIdx = idx;
    let isRepeating = false;
    let isUnbounded = false;
    let isVariable = false;
    let isNullable = false;

    if (ch === '+') {
        endIdx = idx + 1;
        isRepeating = true;
        isUnbounded = true;
        isVariable = true;
        isNullable = false;
    } else if (ch === '*') {
        endIdx = idx + 1;
        isRepeating = true;
        isUnbounded = true;
        isVariable = true;
        isNullable = true;
    } else if (ch === '?') {
        endIdx = idx + 1;
        isRepeating = false;
        isUnbounded = false;
        isVariable = true;
        isNullable = true;
    } else if (ch === '{') {
        const m = /^\{(\d+)(?:,(\d*))?\}/.exec(pattern.slice(idx));
        if (!m) return null;
        endIdx = idx + m[0].length;
        const min = parseInt(m[1], 10);
        isNullable = min === 0;
        if (m[2] === undefined) {
            isRepeating = min >= 2;
            isUnbounded = false;
            isVariable = false;
        } else if (m[2] === '') {
            isRepeating = true;
            isUnbounded = true;
            isVariable = true;
        } else {
            const max = parseInt(m[2], 10);
            isRepeating = max >= 2;
            isUnbounded = max > 20;
            isVariable = max > min;
        }
    } else {
        return null;
    }

    // Consume lazy modifier (?) if present
    if (endIdx < pattern.length && pattern[endIdx] === '?') {
        endIdx++;
    }
    return { endIdx, isRepeating, isUnbounded, isVariable, isNullable };
}

/**
 * Static catastrophic-backtracking (ReDoS) detector covering:
 * 1. Ambiguous nested/repeating quantifiers (e.g., (a+)+, ([a-zA-Z]+)*, (a+){2,}, (a*)*, (aa?)+, ((?:a)?a)+)
 *    while allowing provably linear delimited repeating groups with a mandatory disjoint separator
 *    (e.g., IPv4 (\d{1,3}\.){3}, domain ([a-zA-Z0-9-]+\.)+, CSV (,\d+)*, URL paths (\/[^\s/]+)+).
 * 2. Overlapping quantified alternations — including leading nullable atoms, case-insensitive `i` flag,
 *    and Unicode property escapes `\p{...}` / `\P{...}` inside character classes.
 * 3. Quantified backreferences (e.g., (\w+)\1+) and nullable-only repeating groups.
 * 4. Adjacent overlapping unbounded quantifiers (comparing prev LAST sig vs next FIRST sig).
 */
export function detectCatastrophicRegex(pattern: string, flags = ''): string | null {
    if (pattern.length > MAX_REGEX_PATTERN_LENGTH) {
        return `النمط طويل جداً (الحد الأقصى ${MAX_REGEX_PATTERN_LENGTH} حرف) لتفادي تجميد المتصفح (حماية ReDoS)`;
    }

    const ignoreCase = flags.includes('i');

    interface GroupAtom {
        firstSig: AtomCharSignature | null;
        lastSig: AtomCharSignature | null;
        allSig: AtomCharSignature | null;
        startsWithUnboundedSig: AtomCharSignature | null;
        endsWithUnboundedSig: AtomCharSignature | null;
        nullable: boolean;
        isVariable: boolean;
        isFixedDelimiterCandidate: boolean;
    }

    interface GroupFrame {
        isLookaround: boolean;
        hasInnerVariableQuantifier: boolean;
        hasInternalAmbiguity: boolean;
        hasBackref: boolean;
        branches: GroupAtom[][];
        currentBranch: GroupAtom[];
        prevAtomUnboundedLastSig: AtomCharSignature | null;
    }

    const createFrame = (isLookaround = false): GroupFrame => ({
        isLookaround,
        hasInnerVariableQuantifier: false,
        hasInternalAmbiguity: false,
        hasBackref: false,
        branches: [],
        currentBranch: [],
        prevAtomUnboundedLastSig: null,
    });

    const analyzeBranch = (atoms: GroupAtom[]) => {
        const isNullable = atoms.every((a) => a.nullable);

        let firstSig: AtomCharSignature | null = null;
        for (let k = 0; k < atoms.length; k++) {
            firstSig = mergeSignatures(firstSig, atoms[k].firstSig);
            if (!atoms[k].nullable) break;
        }

        let lastSig: AtomCharSignature | null = null;
        for (let k = atoms.length - 1; k >= 0; k--) {
            lastSig = mergeSignatures(lastSig, atoms[k].lastSig);
            if (!atoms[k].nullable) break;
        }

        let startsWithUnboundedSig: AtomCharSignature | null = null;
        for (let k = 0; k < atoms.length; k++) {
            startsWithUnboundedSig = mergeSignatures(startsWithUnboundedSig, atoms[k].startsWithUnboundedSig);
            if (!atoms[k].nullable) break;
        }

        let endsWithUnboundedSig: AtomCharSignature | null = null;
        for (let k = atoms.length - 1; k >= 0; k--) {
            endsWithUnboundedSig = mergeSignatures(endsWithUnboundedSig, atoms[k].endsWithUnboundedSig);
            if (!atoms[k].nullable) break;
        }

        let allSig: AtomCharSignature | null = null;
        for (const a of atoms) {
            allSig = mergeSignatures(allSig, a.allSig);
        }

        // Check non-cyclic variable-to-variable overlap (skipping nullable atoms and
        // non-nullable fixed atoms that overlap BOTH variable atoms, e.g., a+a?, a+b?a+, a+aa+).
        // Fixed-prefix + variable-tail (e.g. [a-zA-Z_][a-zA-Z0-9_]*) is linear inside a
        // strictly-delimited repeating group and is tracked separately below.
        let hasAdjacentVariablePairOverlap = false;
        for (let k = 0; k < atoms.length && !hasAdjacentVariablePairOverlap; k++) {
            if (!atoms[k].isVariable) continue;
            for (let j = k + 1; j < atoms.length; j++) {
                if (atoms[j].isVariable && signaturesOverlap(atoms[k].allSig, atoms[j].allSig)) {
                    let blocked = false;
                    for (let mid = k + 1; mid < j; mid++) {
                        if (
                            !atoms[mid].nullable &&
                            !(
                                signaturesOverlap(atoms[mid].allSig, atoms[k].allSig) &&
                                signaturesOverlap(atoms[mid].allSig, atoms[j].allSig)
                            )
                        ) {
                            blocked = true;
                            break;
                        }
                    }
                    if (!blocked) {
                        hasAdjacentVariablePairOverlap = true;
                        break;
                    }
                }
                if (!atoms[j].nullable && !signaturesOverlap(atoms[k].allSig, atoms[j].allSig)) {
                    break;
                }
            }
        }

        // Check any variable-vs-fixed or variable-vs-variable overlap (exponential when no disjoint delimiter exists,
        // e.g., (aa?)+$, ((?:a)?a)+$, (aa+)+$)
        let hasAdjacentVariableOverlap = hasAdjacentVariablePairOverlap;
        for (let k = 0; k < atoms.length && !hasAdjacentVariableOverlap; k++) {
            if (!atoms[k].isVariable) continue;
            for (let j = k + 1; j < atoms.length; j++) {
                if (signaturesOverlap(atoms[k].allSig, atoms[j].allSig)) {
                    hasAdjacentVariableOverlap = true;
                    break;
                }
                if (!atoms[j].nullable) break;
            }
            for (let j = k - 1; j >= 0 && !hasAdjacentVariableOverlap; j--) {
                if (signaturesOverlap(atoms[k].allSig, atoms[j].allSig)) {
                    hasAdjacentVariableOverlap = true;
                    break;
                }
                if (!atoms[j].nullable) break;
            }
        }

        return {
            isNullable,
            firstSig,
            lastSig,
            startsWithUnboundedSig,
            endsWithUnboundedSig,
            allSig,
            hasAdjacentVariablePairOverlap,
            hasAdjacentVariableOverlap,
        };
    };

    const hasLinearDisjointDelimiter = (atoms: GroupAtom[]): boolean => {
        const m = atoms.length;
        if (m < 2) return false;

        // Verify cyclic adjacency (wrap-around across iterations) has zero variable-to-variable overlap
        // (skipping nullable atoms and non-nullable fixed atoms that overlap BOTH variable atoms).
        // Still catches (a+,a+)+$, (a?,a+)+$, (a+a?,)+$, (aa+,a+a)+$ while allowing fixed-prefix
        // tokens like (?:\.[a-zA-Z_][a-zA-Z0-9_]*)* and ([a-z][a-z0-9_]*=[^&]+&)+.
        for (let k = 0; k < m; k++) {
            if (!atoms[k].isVariable) continue;
            for (let step = 1; step < m; step++) {
                const j = (k + step) % m;
                if (atoms[j].isVariable && signaturesOverlap(atoms[k].allSig, atoms[j].allSig)) {
                    let blocked = false;
                    for (let midStep = 1; midStep < step; midStep++) {
                        const mid = (k + midStep) % m;
                        if (
                            !atoms[mid].nullable &&
                            !(
                                signaturesOverlap(atoms[mid].allSig, atoms[k].allSig) &&
                                signaturesOverlap(atoms[mid].allSig, atoms[j].allSig)
                            )
                        ) {
                            blocked = true;
                            break;
                        }
                    }
                    if (!blocked) return false;
                }
                if (!atoms[j].nullable && !signaturesOverlap(atoms[k].allSig, atoms[j].allSig)) {
                    break;
                }
            }
        }

        // Require at least one mandatory non-variable delimiter strictly disjoint from all other atoms
        for (let d = 0; d < m; d++) {
            const candidate = atoms[d];
            if (!candidate.isFixedDelimiterCandidate || !candidate.allSig) continue;
            let othersSig: AtomCharSignature | null = null;
            for (let j = 0; j < m; j++) {
                if (j === d) continue;
                othersSig = mergeSignatures(othersSig, atoms[j].allSig);
            }
            if (!signaturesOverlap(candidate.allSig, othersSig)) {
                return true;
            }
        }
        return false;
    };

    const recordConsumingAtom = (
        frame: GroupFrame,
        sig: AtomCharSignature,
        q: ReturnType<typeof readQuantifier>,
        isBackref = false
    ): string | null => {
        if (isBackref) {
            frame.hasBackref = true;
            if (q && q.isRepeating) return REDOS_ERROR_AR;
        }
        const atomNullable = q ? q.isNullable : false;
        const atomIsVariable = q ? q.isVariable : false;
        const unboundedSig = q && q.isUnbounded ? sig : null;
        if (atomIsVariable) {
            frame.hasInnerVariableQuantifier = true;
        }

        frame.currentBranch.push({
            firstSig: sig,
            lastSig: sig,
            allSig: sig,
            startsWithUnboundedSig: unboundedSig,
            endsWithUnboundedSig: unboundedSig,
            nullable: atomNullable,
            isVariable: atomIsVariable,
            isFixedDelimiterCandidate: !isBackref && !atomNullable && !atomIsVariable,
        });

        if (unboundedSig) {
            if (signaturesOverlap(frame.prevAtomUnboundedLastSig, unboundedSig)) {
                return REDOS_ERROR_AR;
            }
            frame.prevAtomUnboundedLastSig = atomNullable
                ? mergeSignatures(frame.prevAtomUnboundedLastSig, unboundedSig)
                : unboundedSig;
        } else if (!atomNullable) {
            frame.prevAtomUnboundedLastSig = null;
        }
        return null;
    };

    const stack: GroupFrame[] = [createFrame(false)];
    let i = 0;

    while (i < pattern.length) {
        const frame = stack[stack.length - 1];
        const ch = pattern[i];

        if (ch === '\\') {
            if (i + 1 >= pattern.length) break;
            const next = pattern[i + 1];
            let sig: AtomCharSignature | null = null;
            let isBackref = false;

            if (next >= '1' && next <= '9') {
                isBackref = true;
                sig = makeAnySignature();
                i += 2;
            } else if (next === 'k' && pattern[i + 2] === '<') {
                const closeAngle = pattern.indexOf('>', i + 3);
                if (closeAngle !== -1) {
                    isBackref = true;
                    sig = makeAnySignature();
                    i = closeAngle + 1;
                } else {
                    sig = makeSingleCharSignature(next.charCodeAt(0), ignoreCase);
                    i += 2;
                }
            } else if (next === 'b') {
                frame.prevAtomUnboundedLastSig = null;
                i += 2;
                continue;
            } else if (next === 'B') {
                // \B matches between identical adjacent word/non-word chars (e.g., a+\Ba+$),
                // so it must NOT reset prevAtomUnboundedLastSig.
                i += 2;
                continue;
            } else if ('dDwWsS'.includes(next)) {
                sig = makeShorthandSignature(next, ignoreCase);
                i += 2;
            } else if (next === 'p' || next === 'P') {
                const closeBrace = pattern.indexOf('}', i + 2);
                sig = makeAnySignature();
                i = closeBrace !== -1 ? closeBrace + 1 : i + 2;
            } else if (next === 'u') {
                if (pattern[i + 2] === '{') {
                    const closeBrace = pattern.indexOf('}', i + 3);
                    const hex = closeBrace !== -1 ? pattern.slice(i + 3, closeBrace) : '';
                    const cp = /^[0-9a-fA-F]+$/.test(hex) ? parseInt(hex, 16) : 128;
                    sig = makeSingleCharSignature(cp, ignoreCase);
                    i = closeBrace !== -1 ? closeBrace + 1 : i + 2;
                } else if (/^[0-9a-fA-F]{4}/.test(pattern.slice(i + 2, i + 6))) {
                    sig = makeSingleCharSignature(parseInt(pattern.slice(i + 2, i + 6), 16), ignoreCase);
                    i += 6;
                } else {
                    sig = makeSingleCharSignature(next.charCodeAt(0), ignoreCase);
                    i += 2;
                }
            } else if (next === 'x' && /^[0-9a-fA-F]{2}/.test(pattern.slice(i + 2, i + 4))) {
                sig = makeSingleCharSignature(parseInt(pattern.slice(i + 2, i + 4), 16), ignoreCase);
                i += 4;
            } else {
                const code = next === 'n' ? 10 : next === 'r' ? 13 : next === 't' ? 9 : next.charCodeAt(0);
                sig = makeSingleCharSignature(code, ignoreCase);
                i += 2;
            }

            const q = readQuantifier(pattern, i);
            if (q) i = q.endIdx;
            if (sig) {
                const err = recordConsumingAtom(frame, sig, q, isBackref);
                if (err) return err;
            }
            continue;
        }

        if (ch === '[') {
            const { sig, endIdx } = parseCharClassSignature(pattern, i, ignoreCase);
            i = endIdx;
            const q = readQuantifier(pattern, i);
            if (q) i = q.endIdx;
            const err = recordConsumingAtom(frame, sig, q, false);
            if (err) return err;
            continue;
        }

        if (ch === '(') {
            let isLookaround = false;
            i++;
            if (pattern[i] === '?') {
                if (pattern[i + 1] === ':') {
                    i += 2;
                } else if (pattern[i + 1] === '=' || pattern[i + 1] === '!') {
                    isLookaround = true;
                    i += 2;
                } else if (pattern[i + 1] === '<') {
                    if (pattern[i + 2] === '=' || pattern[i + 2] === '!') {
                        isLookaround = true;
                        i += 3;
                    } else {
                        const endName = pattern.indexOf('>', i + 2);
                        if (endName !== -1) i = endName + 1;
                    }
                }
            }
            stack.push(createFrame(isLookaround));
            continue;
        }

        if (ch === '|') {
            frame.branches.push(frame.currentBranch);
            frame.currentBranch = [];
            frame.prevAtomUnboundedLastSig = null;
            i++;
            continue;
        }

        if (ch === ')') {
            i++;
            if (stack.length <= 1) continue;
            const closed = stack.pop()!;
            closed.branches.push(closed.currentBranch);

            const branchResults = closed.branches.map(analyzeBranch);
            const anyBranchNullable = branchResults.some((b) => b.isNullable);

            let groupFirstSig: AtomCharSignature | null = null;
            let groupLastSig: AtomCharSignature | null = null;
            let groupAllSig: AtomCharSignature | null = null;
            let groupStartsWithUnboundedSig: AtomCharSignature | null = null;
            let groupEndsWithUnboundedSig: AtomCharSignature | null = null;
            for (const br of branchResults) {
                groupFirstSig = mergeSignatures(groupFirstSig, br.firstSig);
                groupLastSig = mergeSignatures(groupLastSig, br.lastSig);
                groupAllSig = mergeSignatures(groupAllSig, br.allSig);
                groupStartsWithUnboundedSig = mergeSignatures(
                    groupStartsWithUnboundedSig,
                    br.startsWithUnboundedSig
                );
                groupEndsWithUnboundedSig = mergeSignatures(
                    groupEndsWithUnboundedSig,
                    br.endsWithUnboundedSig
                );
            }

            let branchesOverlap = false;
            for (let a = 0; a < branchResults.length && !branchesOverlap; a++) {
                for (let b = a + 1; b < branchResults.length; b++) {
                    if (signaturesOverlap(branchResults[a].firstSig, branchResults[b].firstSig)) {
                        branchesOverlap = true;
                        break;
                    }
                }
            }

            // True structural internal ambiguity (propagates to enclosing groups):
            // nested alternation overlap or two-variable sliding overlap (e.g., (a|aa), (a+a?), (a+b?a+), (a+aa+)).
            const structuralInternalAmbiguity =
                closed.hasInternalAmbiguity ||
                branchesOverlap ||
                branchResults.some((b) => b.hasAdjacentVariablePairOverlap);

            const q = readQuantifier(pattern, i);
            if (q) i = q.endIdx;

            if (q && q.isRepeating) {
                // Rule 3: Backreference inside a repeating group
                if (closed.hasBackref) {
                    return REDOS_ERROR_AR;
                }
                // Nullable-only branch inside a repeating group (e.g., (a?)+, (a*)*, (a|b?)+)
                if (anyBranchNullable) {
                    return REDOS_ERROR_AR;
                }
                if (closed.branches.length >= 2) {
                    // Rule 2: Overlapping or variable-quantified alternation inside repeating group
                    if (
                        branchesOverlap ||
                        closed.hasInnerVariableQuantifier ||
                        structuralInternalAmbiguity ||
                        branchResults.some((b) => b.hasAdjacentVariableOverlap)
                    ) {
                        return REDOS_ERROR_AR;
                    }
                } else {
                    // Single-branch repeating group:
                    // Unconditionally reject structural internal ambiguity (nested overlapping alternations
                    // or variable-to-variable overlap like ((a|aa),)+$, (a+a?,)+$, (a+b?a+,)+$)
                    if (structuralInternalAmbiguity) {
                        return REDOS_ERROR_AR;
                    }
                    // Rule 1: Nested variable quantifier — allow ONLY when anchored by a mandatory disjoint delimiter
                    // with zero cyclic variable-to-variable overlap (allows fixed-prefix+variable-tail tokens
                    // like (?:\.[a-zA-Z_][a-zA-Z0-9_]*)* while still blocking (aa?)+$, ((?:a)?a)+$, (aa+)+$, (a+,a+)+$)
                    if (closed.hasInnerVariableQuantifier && !hasLinearDisjointDelimiter(closed.branches[0])) {
                        return REDOS_ERROR_AR;
                    }
                }
            }

            const parent = stack[stack.length - 1];
            const atomNullable = closed.isLookaround || anyBranchNullable || (q ? q.isNullable : false);
            const atomIsVariable =
                closed.hasInnerVariableQuantifier ||
                Boolean(q && q.isVariable) ||
                (!closed.isLookaround && anyBranchNullable && groupAllSig !== null);

            if (closed.hasBackref) parent.hasBackref = true;
            if (atomIsVariable) parent.hasInnerVariableQuantifier = true;
            if (structuralInternalAmbiguity) parent.hasInternalAmbiguity = true;

            if (closed.isLookaround) {
                parent.currentBranch.push({
                    firstSig: null,
                    lastSig: null,
                    allSig: null,
                    startsWithUnboundedSig: null,
                    endsWithUnboundedSig: null,
                    nullable: true,
                    isVariable: false,
                    isFixedDelimiterCandidate: false,
                });
            } else {
                const leadUnbounded = q && q.isUnbounded ? groupFirstSig : groupStartsWithUnboundedSig;
                const trailUnbounded = q && q.isUnbounded ? groupLastSig : groupEndsWithUnboundedSig;

                parent.currentBranch.push({
                    firstSig: groupFirstSig,
                    lastSig: groupLastSig,
                    allSig: groupAllSig,
                    startsWithUnboundedSig: leadUnbounded,
                    endsWithUnboundedSig: trailUnbounded,
                    nullable: atomNullable,
                    isVariable: atomIsVariable,
                    isFixedDelimiterCandidate: false,
                });

                // Rule 4 (including parenthesized unbounded quantifiers like (a+)(a+)$, (?:a+b?)a+$)
                if (leadUnbounded && signaturesOverlap(parent.prevAtomUnboundedLastSig, leadUnbounded)) {
                    return REDOS_ERROR_AR;
                }
                if (trailUnbounded) {
                    parent.prevAtomUnboundedLastSig = atomNullable
                        ? mergeSignatures(parent.prevAtomUnboundedLastSig, trailUnbounded)
                        : trailUnbounded;
                } else if (!atomNullable) {
                    parent.prevAtomUnboundedLastSig = null;
                }
            }
            continue;
        }

        if (ch === '^' || ch === '$') {
            frame.prevAtomUnboundedLastSig = null;
            i++;
            continue;
        }

        // Literal character or '.'
        const sig = ch === '.' ? makeAnySignature() : makeSingleCharSignature(ch.charCodeAt(0), ignoreCase);
        i++;
        const q = readQuantifier(pattern, i);
        if (q) i = q.endIdx;
        const err = recordConsumingAtom(frame, sig, q, false);
        if (err) return err;
    }

    return null;
}

function expandRegexReplacement(
    template: string,
    matched: string,
    offset: number,
    fullStr: string,
    captures: Array<string | undefined>,
    namedGroups?: Record<string, string | undefined>
): string {
    let out = '';
    for (let i = 0; i < template.length; i++) {
        if (template[i] !== '$' || i + 1 >= template.length) {
            out += template[i];
            continue;
        }
        const next = template[i + 1];
        if (next === '$') {
            out += '$';
            i++;
        } else if (next === '&') {
            out += matched;
            i++;
        } else if (next === '`') {
            out += fullStr.slice(0, offset);
            i++;
        } else if (next === "'") {
            out += fullStr.slice(offset + matched.length);
            i++;
        } else if (next === '<' && namedGroups) {
            const closeIdx = template.indexOf('>', i + 2);
            if (closeIdx !== -1) {
                const groupName = template.slice(i + 2, closeIdx);
                out += namedGroups[groupName] ?? '';
                i = closeIdx;
            } else {
                out += '$';
            }
        } else if (next >= '0' && next <= '9') {
            const twoDigits = template.slice(i + 1, i + 3);
            if (/^\d{2}$/.test(twoDigits)) {
                const idx2 = parseInt(twoDigits, 10);
                if (idx2 >= 1 && idx2 <= captures.length) {
                    out += captures[idx2 - 1] ?? '';
                    i += 2;
                    continue;
                }
            }
            const idx1 = parseInt(next, 10);
            if (idx1 >= 1 && idx1 <= captures.length) {
                out += captures[idx1 - 1] ?? '';
                i++;
            } else {
                out += '$';
            }
        } else {
            out += '$';
        }
    }
    return out;
}

export function runRegexMatches(pattern: string, flags: string, text: string): RegexRunResult {
    if (!pattern) {
        return { matches: [], truncated: false, error: null };
    }
    const cleanFlags = sanitizeRegexFlags(flags);
    const redosErr = detectCatastrophicRegex(pattern, cleanFlags);
    if (redosErr) {
        return { matches: [], truncated: false, error: redosErr };
    }
    try {
        const re = new RegExp(pattern, cleanFlags);
        const matches: RegexMatchItem[] = [];
        let truncated = false;

        if (cleanFlags.includes('g')) {
            let match: RegExpExecArray | null;
            let iterations = 0;
            while ((match = re.exec(text)) !== null) {
                iterations++;
                matches.push(buildMatchItem(match));
                if (matches.length >= MAX_REGEX_MATCHES || iterations >= MAX_REGEX_ITERATIONS) {
                    truncated = true;
                    break;
                }
                if (match[0].length === 0) {
                    const cp = cleanFlags.includes('u') ? text.codePointAt(re.lastIndex) : undefined;
                    re.lastIndex += cp !== undefined && cp > 0xffff ? 2 : 1;
                    if (re.lastIndex > text.length) break;
                }
            }
        } else {
            const match = re.exec(text);
            if (match) {
                matches.push(buildMatchItem(match));
            }
        }

        return { matches, truncated, error: null };
    } catch (e: unknown) {
        return {
            matches: [],
            truncated: false,
            error: e instanceof Error ? e.message : 'تعبير نمطي غير صالح',
        };
    }
}

export function runRegexReplace(
    pattern: string,
    flags: string,
    text: string,
    replacement: string
): RegexReplaceResult {
    if (!pattern) {
        return { output: text, replacements: 0, error: null };
    }
    const cleanFlags = sanitizeRegexFlags(flags);
    const redosErr = detectCatastrophicRegex(pattern, cleanFlags);
    if (redosErr) {
        return { output: text, replacements: 0, error: redosErr };
    }
    try {
        const re = new RegExp(pattern, cleanFlags);
        let replacements = 0;

        // Single-pass guarded replacement (never runs the regex twice)
        const output = text.replace(re, (matched: string, ...args: unknown[]) => {
            if (replacements >= MAX_REGEX_ITERATIONS) {
                return matched;
            }
            replacements++;
            const lastArg = args[args.length - 1];
            const hasNamed = lastArg !== null && typeof lastArg === 'object';
            const namedGroups = hasNamed ? (lastArg as Record<string, string | undefined>) : undefined;
            const fullStrIdx = hasNamed ? args.length - 2 : args.length - 1;
            const offsetIdx = fullStrIdx - 1;
            const offset = typeof args[offsetIdx] === 'number' ? (args[offsetIdx] as number) : 0;
            const fullStr = typeof args[fullStrIdx] === 'string' ? (args[fullStrIdx] as string) : text;
            const captures = args.slice(0, offsetIdx) as Array<string | undefined>;
            return expandRegexReplacement(replacement, matched, offset, fullStr, captures, namedGroups);
        });

        return { output, replacements, error: null };
    } catch (e: unknown) {
        return {
            output: text,
            replacements: 0,
            error: e instanceof Error ? e.message : 'تعبير نمطي غير صالح',
        };
    }
}

export function formatRegexLiteral(pattern: string, flags: string): string {
    const cleanFlags = sanitizeRegexFlags(flags);
    const escaped = pattern.replace(/(^|[^\\])\//g, '$1\\/');
    return `/${escaped}/${cleanFlags}`;
}

export function testRegex(pattern: string, text: string) {
    const res = runRegexMatches(pattern, '', text);
    return { match: res.matches.length > 0, error: res.error };
}

export function diffText(t1: string, t2: string) {
    if (t1 === t2) return { identical: true, diffLines: 0 };
    const { summary } = computeLineDiff(t1, t2);
    return { identical: summary.added === 0 && summary.removed === 0, diffLines: summary.added + summary.removed };
}

// ============================================================================
// 6. JWT Decoder (UTF-8 Base64URL + Temporal Claims + Security Checks)
// ============================================================================

export type JwtTemporalStatus = 'valid' | 'expired' | 'not-yet-valid' | 'no-expiry';

export interface JwtClaimTime {
    raw: number;
    iso: string;
    localAr: string;
}

export type DecodedJwtResult =
    | {
          valid: true;
          parts: [string, string, string];
          header: Record<string, unknown>;
          payload: Record<string, unknown>;
          signature: string;
          alg: string | null;
          isAlgNone: boolean;
          status: JwtTemporalStatus;
          timestamps: {
              iat: JwtClaimTime | null;
              nbf: JwtClaimTime | null;
              exp: JwtClaimTime | null;
          };
      }
    | {
          valid: false;
          error: string;
      };

function formatJwtClaimTime(raw: unknown): JwtClaimTime | null {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
    const d = new Date(raw * 1000);
    if (Number.isNaN(d.getTime())) return null;
    let localAr = d.toISOString();
    try {
        localAr = new Intl.DateTimeFormat('ar-SA', {
            dateStyle: 'medium',
            timeStyle: 'medium',
        }).format(d);
    } catch {
        localAr = d.toUTCString();
    }
    return { raw, iso: d.toISOString(), localAr };
}

export function decodeJwt(token: string, nowMs = Date.now()): DecodedJwtResult {
    const trimmed = (token || '').trim();
    if (!trimmed) {
        return { valid: false, error: 'يرجى لصق رمز JWT لفك تشفيره' };
    }

    const parts = trimmed.split('.');
    if (parts.length !== 3 || !parts[0] || !parts[1]) {
        return { valid: false, error: 'تنسيق JWT غير صالح — يجب أن يتكون من 3 أجزاء مفصولة بنقطة (.)' };
    }

    try {
        const headerRaw = decodeBase64UrlUtf8(parts[0]);
        const payloadRaw = decodeBase64UrlUtf8(parts[1]);
        const headerParsed: unknown = JSON.parse(headerRaw);
        const payloadParsed: unknown = JSON.parse(payloadRaw);

        if (
            typeof headerParsed !== 'object' ||
            headerParsed === null ||
            Array.isArray(headerParsed)
        ) {
            return { valid: false, error: 'ترويسة JWT (Header) يجب أن تكون كائن JSON صالحاً' };
        }
        if (
            typeof payloadParsed !== 'object' ||
            payloadParsed === null ||
            Array.isArray(payloadParsed)
        ) {
            return { valid: false, error: 'محتوى JWT (Payload) يجب أن يكون كائن JSON صالحاً' };
        }

        const header = headerParsed as Record<string, unknown>;
        const payload = payloadParsed as Record<string, unknown>;
        const alg = typeof header.alg === 'string' ? header.alg : null;
        const isAlgNone = alg !== null && alg.toLowerCase() === 'none';

        const iat = formatJwtClaimTime(payload.iat);
        const nbf = formatJwtClaimTime(payload.nbf);
        const exp = formatJwtClaimTime(payload.exp);

        let status: JwtTemporalStatus = 'no-expiry';
        if (nbf && nowMs < nbf.raw * 1000) {
            status = 'not-yet-valid';
        } else if (exp && nowMs >= exp.raw * 1000) {
            status = 'expired';
        } else if (exp) {
            status = 'valid';
        }

        return {
            valid: true,
            parts: [parts[0], parts[1], parts[2]],
            header,
            payload,
            signature: parts[2],
            alg,
            isAlgNone,
            status,
            timestamps: { iat, nbf, exp },
        };
    } catch {
        return { valid: false, error: 'فشل فك تشفير JWT — تحقق من سلامة Base64URL وصيغة JSON' };
    }
}

export function parseJWT(token: string) {
    const decoded = decodeJwt(token);
    if (!decoded.valid) {
        throw new Error(decoded.error);
    }
    return {
        header: JSON.stringify(decoded.header, null, 2),
        payload: JSON.stringify(decoded.payload, null, 2),
    };
}

// ============================================================================
// 7. CSPRNG Password, UUID v4 & Web Crypto Hashing / HMAC
// ============================================================================

export interface PasswordOptions {
    length: number;
    upper: boolean;
    lower: boolean;
    digits: boolean;
    symbols: boolean;
    excludeAmbiguous?: boolean;
}

export type PasswordStrengthLevel = 'very-weak' | 'weak' | 'fair' | 'strong' | 'very-strong';

export interface PasswordEntropyInfo {
    poolSize: number;
    entropyBits: number;
    level: PasswordStrengthLevel;
    labelAr: string;
    score: 1 | 2 | 3 | 4 | 5;
}

const UPPER_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER_CHARS = 'abcdefghijklmnopqrstuvwxyz';
const DIGIT_CHARS = '0123456789';
const SYMBOL_CHARS = '!@#$%^&*()_+-=[]{}|;:,.<>?';
const AMBIGUOUS_SET = new Set(['0', 'O', 'o', '1', 'l', 'I', '|']);

function filterAmbiguous(chars: string, exclude: boolean): string {
    if (!exclude) return chars;
    return chars
        .split('')
        .filter((c) => !AMBIGUOUS_SET.has(c))
        .join('');
}

function getEnabledCharsets(options: Omit<PasswordOptions, 'length'>): string[] {
    const exclude = Boolean(options.excludeAmbiguous);
    const sets: string[] = [];
    if (options.upper) sets.push(filterAmbiguous(UPPER_CHARS, exclude));
    if (options.lower) sets.push(filterAmbiguous(LOWER_CHARS, exclude));
    if (options.digits) sets.push(filterAmbiguous(DIGIT_CHARS, exclude));
    if (options.symbols) sets.push(filterAmbiguous(SYMBOL_CHARS, exclude));
    return sets.filter((s) => s.length > 0);
}

/**
 * Unbiased cryptographically secure random integer in [0, maxExclusive) using rejection sampling.
 */
export function secureRandomInt(maxExclusive: number): number {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > 0x1_0000_0000) {
        throw new RangeError('maxExclusive must be a positive integer <= 2^32');
    }
    if (maxExclusive === 1) return 0;

    const range = 0x1_0000_0000;
    const limit = range - (range % maxExclusive);
    const buf = new Uint32Array(1);
    while (true) {
        globalThis.crypto.getRandomValues(buf);
        const val = buf[0];
        if (val < limit) {
            return val % maxExclusive;
        }
    }
}

export function generateSecurePassword(options: PasswordOptions): string {
    const sets = getEnabledCharsets(options);
    if (sets.length === 0) return '';

    const length = Math.min(128, Math.max(4, Math.round(options.length || 16)));
    const combinedPool = sets.join('');
    const result: string[] = [];

    // Guarantee at least one char from each enabled charset when length permits
    if (length >= sets.length) {
        for (const set of sets) {
            result.push(set[secureRandomInt(set.length)]);
        }
    }

    while (result.length < length) {
        result.push(combinedPool[secureRandomInt(combinedPool.length)]);
    }

    // Cryptographic Fisher-Yates shuffle
    for (let i = result.length - 1; i > 0; i--) {
        const j = secureRandomInt(i + 1);
        const tmp = result[i];
        result[i] = result[j];
        result[j] = tmp;
    }

    return result.join('');
}

export function generateBulkPasswords(count: number, options: PasswordOptions): string[] {
    const safeCount = Math.min(20, Math.max(1, Math.round(count || 1)));
    const out: string[] = [];
    for (let i = 0; i < safeCount; i++) {
        out.push(generateSecurePassword(options));
    }
    return out;
}

export function calculatePasswordEntropy(
    length: number,
    options: Omit<PasswordOptions, 'length'>
): PasswordEntropyInfo {
    const sets = getEnabledCharsets(options);
    const poolSize = sets.reduce((sum, s) => sum + s.length, 0);
    const safeLen = Math.max(0, Math.round(length || 0));
    const entropyBits = poolSize > 1 && safeLen > 0 ? Number((safeLen * Math.log2(poolSize)).toFixed(1)) : 0;

    if (entropyBits < 36) {
        return { poolSize, entropyBits, level: 'very-weak', labelAr: 'ضعيفة جداً', score: 1 };
    }
    if (entropyBits < 52) {
        return { poolSize, entropyBits, level: 'weak', labelAr: 'ضعيفة', score: 2 };
    }
    if (entropyBits < 72) {
        return { poolSize, entropyBits, level: 'fair', labelAr: 'متوسطة', score: 3 };
    }
    if (entropyBits < 96) {
        return { poolSize, entropyBits, level: 'strong', labelAr: 'قوية', score: 4 };
    }
    return { poolSize, entropyBits, level: 'very-strong', labelAr: 'قوية جداً', score: 5 };
}

export function generateUuidV4(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return globalThis.crypto.randomUUID();
    }
    const bytes = new Uint8Array(16);
    globalThis.crypto.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function generateBulkUuids(
    count: number,
    opts?: { uppercase?: boolean; noHyphens?: boolean }
): string[] {
    const safeCount = Math.min(50, Math.max(1, Math.round(count || 1)));
    const out: string[] = [];
    for (let i = 0; i < safeCount; i++) {
        let id = generateUuidV4();
        if (opts?.noHyphens) id = id.replace(/-/g, '');
        if (opts?.uppercase) id = id.toUpperCase();
        out.push(id);
    }
    return out;
}

export type HashAlgorithm = 'SHA-256' | 'SHA-512' | 'SHA-384' | 'SHA-1';

export function bytesToHex(bytes: Uint8Array, uppercase = false): string {
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return uppercase ? hex.toUpperCase() : hex;
}

function toSafeArrayBuffer(bytes: Uint8Array): ArrayBuffer {
    const copy = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(copy).set(bytes);
    return copy;
}

export async function digestBytesHex(
    data: Uint8Array,
    algorithm: HashAlgorithm,
    uppercase = false
): Promise<string> {
    const digest = await globalThis.crypto.subtle.digest(algorithm, toSafeArrayBuffer(data));
    return bytesToHex(new Uint8Array(digest), uppercase);
}

export async function computeAllHashes(
    data: Uint8Array | string,
    uppercase = false
): Promise<Record<HashAlgorithm, string>> {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const [sha256, sha512, sha384, sha1] = await Promise.all([
        digestBytesHex(bytes, 'SHA-256', uppercase),
        digestBytesHex(bytes, 'SHA-512', uppercase),
        digestBytesHex(bytes, 'SHA-384', uppercase),
        digestBytesHex(bytes, 'SHA-1', uppercase),
    ]);
    return {
        'SHA-256': sha256,
        'SHA-512': sha512,
        'SHA-384': sha384,
        'SHA-1': sha1,
    };
}

export async function computeHmacHex(
    message: string,
    secret: string,
    algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256',
    uppercase = false
): Promise<string> {
    if (!secret) {
        throw new Error('يرجى إدخال المفتاح السري');
    }
    const encoder = new TextEncoder();
    const keyBytes = encoder.encode(secret);
    const msgBytes = encoder.encode(message);

    const cryptoKey = await globalThis.crypto.subtle.importKey(
        'raw',
        toSafeArrayBuffer(keyBytes),
        { name: 'HMAC', hash: { name: algorithm } },
        false,
        ['sign']
    );
    const sig = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, toSafeArrayBuffer(msgBytes));
    return bytesToHex(new Uint8Array(sig), uppercase);
}

export async function computeHmacBase64(
    message: string,
    secret: string,
    algorithm: 'SHA-256' | 'SHA-384' | 'SHA-512' = 'SHA-256'
): Promise<string> {
    if (!secret) {
        throw new Error('يرجى إدخال المفتاح السري');
    }
    const encoder = new TextEncoder();
    const keyBytes = encoder.encode(secret);
    const msgBytes = encoder.encode(message);

    const cryptoKey = await globalThis.crypto.subtle.importKey(
        'raw',
        toSafeArrayBuffer(keyBytes),
        { name: 'HMAC', hash: { name: algorithm } },
        false,
        ['sign']
    );
    const sig = await globalThis.crypto.subtle.sign('HMAC', cryptoKey, toSafeArrayBuffer(msgBytes));
    return encodeBytesToBase64(new Uint8Array(sig), false);
}

// ============================================================================
// 8. Unix Timestamp & Base64 Image Validator
// ============================================================================

export type ParsedUnixResult =
    | {
          valid: true;
          unit: 's' | 'ms';
          seconds: number;
          milliseconds: number;
          date: Date;
          iso: string;
      }
    | { valid: false; error: string };

export function parseUnixTimestamp(
    raw: string,
    mode: 'auto' | 's' | 'ms' = 'auto'
): ParsedUnixResult {
    const trimmed = (raw || '').trim();
    if (!trimmed) return { valid: false, error: 'يرجى إدخال قيمة Unix Timestamp' };
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
        return { valid: false, error: 'قيمة رقمية غير صالحة' };
    }

    const unit: 's' | 'ms' =
        mode === 'auto' ? (Math.abs(num) >= 1e11 ? 'ms' : 's') : mode;
    const milliseconds = unit === 'ms' ? Math.trunc(num) : Math.trunc(num * 1000);
    const seconds = Math.trunc(milliseconds / 1000);
    const date = new Date(milliseconds);

    if (Number.isNaN(date.getTime())) {
        return { valid: false, error: 'الطابع الزمني خارج النطاق المسموح للتواريخ' };
    }

    return {
        valid: true,
        unit,
        seconds,
        milliseconds,
        date,
        iso: date.toISOString(),
    };
}

export function dateToUnix(date: Date): { seconds: number; milliseconds: number; iso: string } {
    const ms = date.getTime();
    if (Number.isNaN(ms)) {
        throw new Error('تاريخ غير صالح');
    }
    return {
        seconds: Math.floor(ms / 1000),
        milliseconds: ms,
        iso: date.toISOString(),
    };
}

export function validateBase64ImageSrc(input: string): {
    valid: boolean;
    src: string;
    mime: string;
    approxBytes: number;
    error?: string;
} {
    const trimmed = (input || '').trim();
    if (!trimmed) {
        return { valid: false, src: '', mime: '', approxBytes: 0 };
    }

    if (/^(javascript|vbscript|file|http|https):/i.test(trimmed)) {
        return {
            valid: false,
            src: '',
            mime: '',
            approxBytes: 0,
            error: 'يُسمح فقط بنص Base64 أو data:image/... صالح',
        };
    }

    const validateStrictBase64 = (rawB64: string): { ok: true; clean: string; bytes: number } | { ok: false } => {
        const clean = rawB64.replace(/\s+/g, '');
        if (!clean || clean.length % 4 === 1) return { ok: false };
        if (!/^[A-Za-z0-9+/]+={0,2}$/.test(clean)) return { ok: false };
        if (clean.includes('=') && clean.length % 4 !== 0) return { ok: false };
        try {
            const decoded = decodeBase64ToBytes(clean);
            if (decoded.length === 0) return { ok: false };
            return { ok: true, clean, bytes: decoded.length };
        } catch {
            return { ok: false };
        }
    };

    const dataUriMatch = trimmed.match(
        /^data:(image\/(?:png|jpeg|jpg|webp|gif|svg\+xml));base64,([A-Za-z0-9+/=\s]+)$/i
    );
    if (dataUriMatch) {
        const mime = dataUriMatch[1].toLowerCase();
        const checked = validateStrictBase64(dataUriMatch[2]);
        if (!checked.ok) {
            return {
                valid: false,
                src: '',
                mime: '',
                approxBytes: 0,
                error: 'كود Base64 غير صالح — تحقق من صحة الترميز والحشو (=)',
            };
        }
        return { valid: true, src: `data:${mime};base64,${checked.clean}`, mime, approxBytes: checked.bytes };
    }

    if (/^data:/i.test(trimmed)) {
        return {
            valid: false,
            src: '',
            mime: '',
            approxBytes: 0,
            error: 'نوع Data URI غير مدعوم — يُسمح فقط بصور PNG / JPEG / WebP / GIF / SVG',
        };
    }

    const cleanRaw = trimmed.replace(/\s+/g, '');
    if (cleanRaw.length >= 8) {
        const checked = validateStrictBase64(cleanRaw);
        if (checked.ok) {
            return {
                valid: true,
                src: `data:image/png;base64,${checked.clean}`,
                mime: 'image/png',
                approxBytes: checked.bytes,
            };
        }
    }

    return {
        valid: false,
        src: '',
        mime: '',
        approxBytes: 0,
        error: 'كود Base64 غير صالح',
    };
}

// ============================================================================
// 9. Color Helpers (Preserved M1 Contract Exports)
// ============================================================================

export interface RgbColor {
    r: number;
    g: number;
    b: number;
}

export interface HslColor {
    h: number;
    s: number;
    l: number;
}

function clamp(val: number, min: number, max: number): number {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
}

export function hexToRgb(hex: string): RgbColor | null {
    const clean = hex.trim().replace(/^#/, '');
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
        return {
            r: parseInt(clean[0] + clean[0], 16),
            g: parseInt(clean[1] + clean[1], 16),
            b: parseInt(clean[2] + clean[2], 16),
        };
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
        return {
            r: parseInt(clean.slice(0, 2), 16),
            g: parseInt(clean.slice(2, 4), 16),
            b: parseInt(clean.slice(4, 6), 16),
        };
    }
    return null;
}

export function rgbToHex({ r, g, b }: RgbColor): string {
    const toHex = (n: number) => clamp(Math.round(Number.isFinite(n) ? n : 0), 0, 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RgbColor): HslColor {
    const rn = clamp(r, 0, 255) / 255;
    const gn = clamp(g, 0, 255) / 255;
    const bn = clamp(b, 0, 255) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;
    let h = 0;
    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

    if (d !== 0) {
        if (max === rn) h = ((gn - bn) / d) % 6;
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h = Math.round(h * 60);
        if (h < 0) h += 360;
    }

    return {
        h: Math.round(h),
        s: Math.round(s * 100),
        l: Math.round(l * 100),
    };
}

export function hslToRgb({ h, s, l }: HslColor): RgbColor {
    const safeH = Number.isFinite(h) ? h : 0;
    const hn = ((safeH % 360) + 360) % 360;
    const sn = clamp(s, 0, 100) / 100;
    const ln = clamp(l, 0, 100) / 100;

    const c = (1 - Math.abs(2 * ln - 1)) * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = ln - c / 2;

    let rp = 0;
    let gp = 0;
    let bp = 0;

    if (hn < 60) { rp = c; gp = x; }
    else if (hn < 120) { rp = x; gp = c; }
    else if (hn < 180) { gp = c; bp = x; }
    else if (hn < 240) { gp = x; bp = c; }
    else if (hn < 300) { rp = x; bp = c; }
    else { rp = c; bp = x; }

    return {
        r: Math.round((rp + m) * 255),
        g: Math.round((gp + m) * 255),
        b: Math.round((bp + m) * 255),
    };
}

function relativeLuminance({ r, g, b }: RgbColor): number {
    const toLin = (v: number) => {
        const s = clamp(v, 0, 255) / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function contrastRatio(c1: RgbColor, c2: RgbColor): number {
    const l1 = relativeLuminance(c1);
    const l2 = relativeLuminance(c2);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}
