/**
 * XSS-Safe SVG Optimizer, Sanitizer & Rasterization Engine for `svg-optimizer`.
 *
 * Security Invariants:
 * - Uses an isolated DOMPurify(window) instance cached in a WeakMap (never mutates global DOMPurify!).
 * - Uses default HTML5 parser mode (USE_PROFILES: { svg: true, svgFilters: true }) so viewBox is preserved.
 * - Blocks <script>, <foreignObject>, <iframe>, <object>, <embed>, SMIL <animate>/<set>, ALL on* attributes,
 *   javascript:/vbscript:/data:text/html/data:image/svg+xml URIs, external http(s):// egress on <image>/<use>/<feImage>,
 *   and dangerous CSS inside style attributes and <style> blocks.
 * - Provides a pure-TS Node/SSR fallback sanitizer (`sanitizeSvgNodeFallback`) enforcing the same rules.
 */

import DOMPurify, {
    type Config,
    type DOMPurify as DOMPurifyInstance,
    type WindowLike,
} from 'dompurify';

export interface SvgOptimizeOptions {
    sanitize?: boolean; // default: true
    removeXmlDeclaration?: boolean; // default: true
    removeComments?: boolean; // default: true
    removeMetadata?: boolean; // default: true
    removeTitleDesc?: boolean; // default: false
    removeEditorData?: boolean; // default: true
    removeEmptyContainers?: boolean; // default: true
    collapseWhitespace?: boolean; // default: true
    precision?: 1 | 2 | 3 | 4; // default: 2
}

export interface SvgDimensions {
    width: number;
    height: number;
    viewBox: { minX: number; minY: number; width: number; height: number } | null;
    aspectRatio: number;
    hasExplicitWidth: boolean;
    hasExplicitHeight: boolean;
}

export interface SvgEditOptions {
    width?: number;
    height?: number;
    fillOverride?: string | null;
    strokeOverride?: string | null;
}

export interface SvgByteMetrics {
    beforeBytes: number;
    afterBytes: number;
    savedBytes: number;
    percentSaved: number;
}

export interface SvgOptimizeResult {
    valid: boolean;
    errorAr: string | null;
    svg: string;
    metrics: SvgByteMetrics;
    dimensions: SvgDimensions;
    removedThreats: number;
}

export interface RasterizeSvgOptions {
    scale: 1 | 2 | 3 | 4;
    format: 'image/png' | 'image/webp';
    quality?: number;
    backgroundColor?: string | null;
    width?: number;
    height?: number;
}

export interface RasterizeSvgResult {
    blob: Blob;
    width: number;
    height: number;
    mimeType: 'image/png' | 'image/webp';
}

export interface SvgSamplePreset {
    id: string;
    labelAr: string;
    descriptionAr: string;
    filename: string;
    svg: string;
}

const MAX_SVG_INPUT_BYTES = 5_000_000;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const LOCAL_FRAGMENT_RE = /^#[A-Za-z_][A-Za-z0-9_.:-]*$/;
const SAFE_RASTER_DATA_URI_RE =
    /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i;

const SAFE_LOCAL_URL_FRAGMENT_RE = /^#[a-zA-Z0-9_.:-]+$/;
const VALID_TAG_NAME_RE = /^[a-zA-Z][a-zA-Z0-9:_-]*$/;
const VALID_ATTR_NAME_RE = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/;
// WHATWG HTML5 ASCII whitespace (§13.2.5.32–§13.2.5.39): TAB, LF, FF, CR, SPACE only (NOT JS /\s/)
const HTML5_ASCII_WS_RE = /[ \t\n\r\f]/;

const FORBIDDEN_SVG_TAGS = [
    'script',
    'foreignObject',
    'iframe',
    'object',
    'embed',
    'applet',
    'frame',
    'frameset',
    'audio',
    'video',
    'source',
    'track',
    'canvas',
    'portal',
    'fencedframe',
    'handler',
    'listener',
    'set',
    'animate',
    'animateMotion',
    'animateTransform',
    'animateColor',
    'discard',
    'mpath',
    'feImage',
    'textarea',
    'xmp',
    'noembed',
    'noframes',
    'noscript',
    'plaintext',
    'template',
    'meta',
    'link',
    'base',
    'math',
    'form',
    'input',
    'button',
    'select',
    'option',
    'img',
    'font',
];

const FORBIDDEN_SVG_TAGS_LOWER = new Set([
    ...FORBIDDEN_SVG_TAGS.map((t) => t.toLowerCase()),
    'body',
    'head',
    'html',
]);

const VOID_FORBIDDEN_SVG_TAGS_LOWER = new Set([
    'img',
    'source',
    'track',
    'input',
    'meta',
    'link',
    'base',
    'embed',
    'frame',
]);

/**
 * Explicit SVG + SVG Filters element allowlist matching DOMPurify's
 * `USE_PROFILES: { svg: true, svgFilters: true }` + `use`, strictly excluding all
 * forbidden tags and ALL HTML5 §13.2.6.5 foreign-content breakout tags.
 */
const ALLOWED_SVG_TAGS_LOWER = new Set([
    'svg',
    'a',
    'altglyph',
    'altglyphdef',
    'altglyphitem',
    'circle',
    'clippath',
    'defs',
    'desc',
    'ellipse',
    'filter',
    'g',
    'glyph',
    'glyphref',
    'hkern',
    'image',
    'line',
    'lineargradient',
    'marker',
    'mask',
    'metadata',
    'path',
    'pattern',
    'polygon',
    'polyline',
    'radialgradient',
    'rect',
    'stop',
    'style',
    'switch',
    'symbol',
    'text',
    'textpath',
    'title',
    'tref',
    'tspan',
    'use',
    'view',
    'vkern',
    // SVG Filter primitives (USE_PROFILES.svgFilters, minus forbidden feImage)
    'feblend',
    'fecolormatrix',
    'fecomponenttransfer',
    'fecomposite',
    'feconvolvematrix',
    'fediffuselighting',
    'fedisplacementmap',
    'fedistantlight',
    'fedropshadow',
    'feflood',
    'fefunca',
    'fefuncb',
    'fefuncg',
    'fefuncr',
    'fegaussianblur',
    'femerge',
    'femergenode',
    'femorphology',
    'feoffset',
    'fepointlight',
    'fespecularlighting',
    'fespotlight',
    'fetile',
    'feturbulence',
]);

function isAllowedSvgTagName(rawTag: string): boolean {
    if (!VALID_TAG_NAME_RE.test(rawTag)) return false;
    const lower = rawTag.toLowerCase();
    const normalized = lower.startsWith('svg:') ? lower.slice(4) : lower;
    if (normalized.includes(':')) return false;
    return ALLOWED_SVG_TAGS_LOWER.has(normalized) && !FORBIDDEN_SVG_TAGS_LOWER.has(normalized);
}

const FORBIDDEN_EGRESS_ATTRS_LOWER = new Set([
    'srcset',
    'background',
    'ping',
    'poster',
    'xml:base',
    'xlink:actuate',
    'xlink:show',
    'dynsrc',
    'lowsrc',
    'formaction',
    'autofocus',
    'action',
    'src',
    'manifest',
    'archive',
    'codebase',
    'usemap',
    'longdesc',
    'cite',
    'profile',
    'icon',
]);

const FORBIDDEN_SVG_ATTRS = [
    'onload',
    'onerror',
    'onclick',
    'onmouseover',
    'onmouseenter',
    'onmouseleave',
    'onmouseout',
    'onmousedown',
    'onmouseup',
    'onmousemove',
    'onfocus',
    'onblur',
    'onbegin',
    'onend',
    'onrepeat',
    'onactivate',
    'onfocusin',
    'onfocusout',
    'onpointerover',
    'onanimationstart',
    'ontoggle',
    'formaction',
    'srcset',
    'background',
    'ping',
    'poster',
    'xml:base',
    'xlink:actuate',
    'xlink:show',
    'dynsrc',
    'lowsrc',
    'autofocus',
];

const URL_PAINT_ATTRS = new Set([
    'fill',
    'stroke',
    'filter',
    'clip-path',
    'mask',
    'mask-image',
    'marker',
    'marker-start',
    'marker-mid',
    'marker-end',
    'cursor',
    'color-profile',
    'offset-path',
    'shape-inside',
    'shape-subtract',
    'background-image',
]);

const ALLOWED_NAMESPACED_ATTRS_LOWER = new Set([
    'xmlns:xlink',
    'xmlns:svg',
    'xlink:href',
    'xml:lang',
    'xml:space',
]);

const SVG_PURIFY_CONFIG: Config = {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['use'],
    ADD_ATTR: ['marker'],
    FORBID_TAGS: FORBIDDEN_SVG_TAGS,
    FORBID_ATTR: FORBIDDEN_SVG_ATTRS,
    ALLOW_DATA_ATTR: false,
};

const isolatedPurifiers = new WeakMap<Window, DOMPurifyInstance>();

/**
 * Exact UTF-8 byte length using TextEncoder.
 */
export function utf8ByteLength(text: string): number {
    if (!text) return 0;
    return new TextEncoder().encode(text).length;
}

const HTML5_NAMED_ENTITY_MAP = new Map<string, string>([
    ['lpar', '('],
    ['rpar', ')'],
    ['sol', '/'],
    ['bsol', '\\'],
    ['colon', ':'],
    ['semi', ';'],
    ['tab', '\t'],
    ['newline', '\n'],
    ['num', '#'],
    ['quot', '"'],
    ['apos', "'"],
    ['lt', '<'],
    ['gt', '>'],
    ['amp', '&'],
    ['nbsp', '\u00a0'],
    ['period', '.'],
    ['comma', ','],
    ['excl', '!'],
    ['quest', '?'],
    ['equals', '='],
    ['plus', '+'],
    ['ast', '*'],
    ['percnt', '%'],
    ['commat', '@'],
    ['lsqb', '['],
    ['rsqb', ']'],
    ['lcub', '{'],
    ['rcub', '}'],
    ['lowbar', '_'],
    ['hyphen', '-'],
    ['dash', '-'],
    ['tilde', '~'],
    ['grave', '`'],
    ['circ', '^'],
    ['verbar', '|'],
    ['dollar', '$'],
]);

const UNRESOLVED_HTML_ENTITY_STRICT_RE = /&(?:[a-zA-Z][a-zA-Z0-9]*|#\d+|#x[0-9a-fA-F]+);?/;
const UNRESOLVED_HTML_ENTITY_SEMI_RE = /&(?:[a-zA-Z][a-zA-Z0-9]*;|#\d+;?|#x[0-9a-fA-F]+;?)/;

/**
 * Decodes HTML5 numeric and URI/CSS/punctuation named entities in a single linear pass
 * to prevent obfuscated URI scheme and paint-attribute `url()` bypasses.
 */
function decodeBasicHtmlEntities(value: string): string {
    if (!value.includes('&')) return value;
    return value
        .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : '';
        })
        .replace(/&#([0-9]+);?/g, (_, dec: string) => {
            const code = parseInt(dec, 10);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : '';
        })
        .replace(/&([a-zA-Z][a-zA-Z0-9]*);/g, (full, name: string) => {
            const mapped = HTML5_NAMED_ENTITY_MAP.get(name.toLowerCase());
            return mapped !== undefined ? mapped : full;
        });
}

function decodeHtmlEntitiesConvergent(value: string): string {
    let cur = value;
    for (let pass = 0; pass < 4; pass++) {
        const next = decodeBasicHtmlEntities(cur);
        if (next === cur) break;
        cur = next;
    }
    return cur;
}

function isDangerousScheme(normalized: string): boolean {
    const lower = normalized.toLowerCase();
    return (
        lower.startsWith('javascript:') ||
        lower.startsWith('vbscript:') ||
        lower.startsWith('data:text/html') ||
        lower.startsWith('data:image/svg+xml') ||
        lower.startsWith('data:application/')
    );
}

/**
 * Validates href / xlink:href according to element tag security policy.
 * Rejects unresolved HTML entities fail-closed before scheme/authority checks.
 */
function isSafeSvgHref(tagNameLower: string, rawValue: string): boolean {
    const trimmed = (rawValue || '').trim();
    if (!trimmed) return false;

    const decoded = decodeHtmlEntitiesConvergent(trimmed);
    if (UNRESOLVED_HTML_ENTITY_SEMI_RE.test(decoded)) {
        return false;
    }

    const normalized = decoded.replace(/[\u0000-\u0020]+/g, '').trim();
    if (isDangerousScheme(normalized)) {
        return false;
    }

    if (tagNameLower === 'a') {
        return (
            LOCAL_FRAGMENT_RE.test(trimmed) ||
            /^https?:\/\//i.test(normalized) ||
            /^mailto:/i.test(normalized)
        );
    }

    if (tagNameLower === 'image') {
        return LOCAL_FRAGMENT_RE.test(trimmed) || SAFE_RASTER_DATA_URI_RE.test(trimmed);
    }

    // All other SVG referencing elements (<use>, <feImage>, gradients, patterns, textPath, mpath)
    // may ONLY reference local #id fragments (blocks all external network egress).
    return LOCAL_FRAGMENT_RE.test(trimmed);
}

/**
 * Decodes CSS hex escapes (`\75`, `\000072 `) and single-character escapes (`\u`) per CSS Syntax Level 3.
 */
function decodeCssEscapes(value: string): string {
    return value
        .replace(/\\([0-9a-fA-F]{1,6})[ \t\r\n\f]?/g, (_, hex: string) => {
            const code = parseInt(hex, 16);
            return Number.isFinite(code) && code > 0 && code <= 0x10ffff
                ? String.fromCodePoint(code)
                : '\uFFFD';
        })
        .replace(/\\([^\r\n\f])/g, '$1');
}

/**
 * Convergently decodes HTML entities and CSS backslash escapes so obfuscated payloads cannot bypass checks.
 */
function decodeCssAndHtml(value: string): string {
    let cur = value;
    for (let pass = 0; pass < 4; pass++) {
        const next = decodeCssEscapes(decodeBasicHtmlEntities(cur));
        if (next === cur) break;
        cur = next;
    }
    return cur;
}

/**
 * Strictly O(N) CSS comment stripper matching CSS Syntax Level 3 §4.3.2
 * (unclosed `/*` consumes to EOF fail-closed, eliminating ReDoS on repeated `/*`).
 */
function stripCssCommentsLinear(css: string): string {
    if (!css.includes('/*')) return css;
    const len = css.length;
    let out = '';
    let pos = 0;
    while (pos < len) {
        const start = css.indexOf('/*', pos);
        if (start === -1) {
            out += css.slice(pos);
            break;
        }
        out += css.slice(pos, start);
        const end = css.indexOf('*/', start + 2);
        if (end === -1) {
            break;
        }
        pos = end + 2;
    }
    return out;
}

function containsDangerousCssVector(value: string, isDecoded = false): boolean {
    if (value.includes('\\')) return true;
    if (isDecoded && UNRESOLVED_HTML_ENTITY_SEMI_RE.test(value)) {
        return true;
    }
    const compact = value.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
    return (
        compact.includes('\\') ||
        compact.includes('image-set(') ||
        compact.includes('-webkit-image-set(') ||
        compact.includes('cross-fade(') ||
        compact.includes('-webkit-cross-fade(') ||
        compact.includes('http:') ||
        compact.includes('https:') ||
        compact.includes('//') ||
        compact.includes('expression(') ||
        compact.includes('javascript:') ||
        compact.includes('vbscript:') ||
        compact.includes('data:') ||
        compact.includes('@import') ||
        compact.includes('behavior:') ||
        compact.includes('-moz-binding')
    );
}

/**
 * Strictly O(N) check ensuring every `url(...)` inside a paint/filter attribute or CSS value
 * targets ONLY a local `#id` fragment. Rejects unclosed `url(`, nested `(`, and unresolved HTML entities fail-closed.
 */
function hasOnlyLocalUrlRefs(value: string): boolean {
    if (value.includes('\\')) return false;
    const decoded = decodeCssAndHtml(value);
    if (UNRESOLVED_HTML_ENTITY_STRICT_RE.test(decoded)) {
        return false;
    }
    if (containsDangerousCssVector(value, false) || containsDangerousCssVector(decoded, true)) {
        return false;
    }

    const urlOpenRe = /url\s*\(/gi;
    let matchedCount = 0;
    while (urlOpenRe.exec(decoded) !== null) {
        matchedCount++;
        const closeIdx = decoded.indexOf(')', urlOpenRe.lastIndex);
        if (closeIdx === -1) {
            return false;
        }
        const inner = decoded.slice(urlOpenRe.lastIndex, closeIdx);
        if (inner.includes('(')) {
            return false;
        }
        const trimmedInner = inner.trim();
        let fragment = trimmedInner;
        if (
            trimmedInner.length >= 2 &&
            ((trimmedInner.startsWith('"') && trimmedInner.endsWith('"')) ||
                (trimmedInner.startsWith("'") && trimmedInner.endsWith("'")))
        ) {
            fragment = trimmedInner.slice(1, -1).trim();
        }
        if (
            fragment.includes('"') ||
            fragment.includes("'") ||
            !SAFE_LOCAL_URL_FRAGMENT_RE.test(fragment)
        ) {
            return false;
        }
        urlOpenRe.lastIndex = closeIdx + 1;
    }

    // Verify no whitespace/control-char obfuscated `u\0rl(` exists beyond the validated `url(...)` calls
    const compact = decoded.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
    let compactUrlCount = 0;
    let searchPos = 0;
    while (searchPos < compact.length) {
        const hit = compact.indexOf('url(', searchPos);
        if (hit === -1) break;
        compactUrlCount++;
        searchPos = hit + 4;
    }
    return compactUrlCount === matchedCount;
}

/**
 * Strictly O(N) quote- & parenthesis-aware top-level CSS declaration splitter matching
 * CSS Syntax Level 3 §5.4.6 so `;` inside `url(...)` or quoted strings cannot split declarations.
 */
function splitCssDeclarationsTopLevel(css: string): string[] {
    const parts: string[] = [];
    const len = css.length;
    let start = 0;
    let parenDepth = 0;
    let quote: '"' | "'" | null = null;

    for (let i = 0; i < len; i++) {
        const ch = css[i];
        if (quote) {
            if (ch === '\\' && i + 1 < len) {
                i++;
                continue;
            }
            if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (ch === '(') {
            parenDepth++;
        } else if (ch === ')') {
            if (parenDepth > 0) parenDepth--;
        } else if (ch === ';' && parenDepth === 0) {
            parts.push(css.slice(start, i));
            start = i + 1;
        }
    }

    if (start < len) {
        parts.push(css.slice(start));
    }
    return parts;
}

/**
 * Sanitizes an inline CSS declaration list (style="...") removing dangerous directives,
 * HTML-entity semicolon-split bypasses, backslash-escape obfuscation, image-set()/cross-fade(),
 * external URLs, and non-local url().
 */
function sanitizeCssDeclarationList(styleText: string): string {
    if (!styleText) return '';
    const decodedRaw = decodeHtmlEntitiesConvergent(styleText);
    if (UNRESOLVED_HTML_ENTITY_STRICT_RE.test(decodedRaw)) {
        return '';
    }
    const cleanedComments = decodeHtmlEntitiesConvergent(stripCssCommentsLinear(decodedRaw));
    if (UNRESOLVED_HTML_ENTITY_STRICT_RE.test(cleanedComments)) {
        return '';
    }
    const declarations = splitCssDeclarationsTopLevel(cleanedComments);
    const safeParts: string[] = [];

    for (let i = 0; i < declarations.length; i++) {
        const decl = declarations[i].trim();
        if (!decl) continue;
        const colonIdx = decl.indexOf(':');
        if (colonIdx <= 0) continue;

        const prop = decl.slice(0, colonIdx).trim().toLowerCase();
        const val = decl.slice(colonIdx + 1).trim();
        if (!/^[a-z-]+$/.test(prop) || !val) continue;

        if (prop === 'behavior' || prop === '-moz-binding') {
            continue;
        }

        const combined = `${prop}:${val}`;
        const decodedVal = decodeCssAndHtml(val);
        const decodedCombined = decodeCssAndHtml(combined);
        if (
            val.includes('<') ||
            val.includes('>') ||
            decodedVal.includes('<') ||
            decodedVal.includes('>') ||
            /&lt/i.test(val) ||
            /&lt/i.test(decodedVal) ||
            UNRESOLVED_HTML_ENTITY_STRICT_RE.test(decodedVal) ||
            containsDangerousCssVector(combined, false) ||
            containsDangerousCssVector(decodedCombined, true) ||
            containsDangerousCssVector(val, false) ||
            containsDangerousCssVector(decodedVal, true)
        ) {
            continue;
        }

        const compactDecoded = decodedVal.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
        if (
            /url\s*\(/i.test(val) ||
            /url\s*\(/i.test(decodedVal) ||
            compactDecoded.includes('url(')
        ) {
            if (!hasOnlyLocalUrlRefs(val) || !hasOnlyLocalUrlRefs(decodedVal)) {
                continue;
            }
        }

        safeParts.push(`${prop}:${val}`);
    }

    return safeParts.join(';');
}

interface CssBlock {
    prelude: string;
    body: string;
}

/**
 * Lightweight brace-depth CSS block walker supporting nested conditional at-rules (@media, @supports, @layer)
 * and @keyframes without corrupting nested braces or quoted strings.
 */
function walkCssBlocks(css: string): CssBlock[] {
    const blocks: CssBlock[] = [];
    const len = css.length;
    let i = 0;

    while (i < len) {
        while (i < len && (/[\s;}]/.test(css[i]))) {
            i++;
        }
        if (i >= len) break;

        const preludeStart = i;
        let quote: '"' | "'" | null = null;
        let hitBrace = false;

        while (i < len) {
            const ch = css[i];
            if (quote) {
                if (ch === '\\' && i + 1 < len) {
                    i += 2;
                    continue;
                }
                if (ch === quote) quote = null;
            } else if (ch === '"' || ch === "'") {
                quote = ch;
            } else if (ch === '{') {
                hitBrace = true;
                break;
            } else if (ch === ';') {
                break;
            }
            i++;
        }

        if (!hitBrace) {
            // Statement at-rule (e.g., @import ...;) or trailing garbage: skip
            if (i < len && css[i] === ';') i++;
            continue;
        }

        const prelude = css.slice(preludeStart, i).trim();
        const bodyStart = i + 1;
        i++; // consume '{'

        let depth = 1;
        quote = null;
        while (i < len && depth > 0) {
            const ch = css[i];
            if (quote) {
                if (ch === '\\' && i + 1 < len) {
                    i += 2;
                    continue;
                }
                if (ch === quote) quote = null;
            } else if (ch === '"' || ch === "'") {
                quote = ch;
            } else if (ch === '{') {
                depth++;
            } else if (ch === '}') {
                depth--;
                if (depth === 0) break;
            }
            i++;
        }

        if (depth === 0) {
            const body = css.slice(bodyStart, i);
            i++; // consume matching '}'
            if (prelude) {
                blocks.push({ prelude, body });
            }
        }
    }

    return blocks;
}

const KEYFRAME_STOP_RE =
    /^(?:from|to|\d+(?:\.\d+)?%)(?:\s*,\s*(?:from|to|\d+(?:\.\d+)?%))*$/i;

function isSafeCssPrelude(prelude: string): boolean {
    if (!prelude || prelude.includes('\\') || prelude.includes(']]>') || prelude.startsWith('/')) {
        return false;
    }
    const decoded = decodeCssAndHtml(prelude);
    if (
        UNRESOLVED_HTML_ENTITY_STRICT_RE.test(decoded) ||
        prelude.includes('<') ||
        decoded.includes('<') ||
        /&lt/i.test(prelude) ||
        /&lt/i.test(decoded) ||
        /<[a-zA-Z/!?]/.test(prelude) ||
        /<[a-zA-Z/!?]/.test(decoded) ||
        containsDangerousCssVector(prelude, false) ||
        containsDangerousCssVector(decoded, true)
    ) {
        return false;
    }
    const compact = decoded.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
    if (/url\s*\(/i.test(prelude) || /url\s*\(/i.test(decoded) || compact.includes('url(')) {
        return false;
    }
    return true;
}

/**
 * Sanitizes an SVG <style> stylesheet block using a brace-depth block walker:
 * - Convergently decodes HTML entities fail-closed before comment stripping & rule parsing.
 * - Drops dangerous at-rules (@import, @charset, @namespace, @font-face).
 * - Recursively preserves @media, @supports, @layer while sanitizing inner rules.
 * - Preserves @keyframes / @-webkit-keyframes while sanitizing stop declarations.
 */
function sanitizeCssStylesheet(cssText: string, depth = 0): string {
    if (!cssText || depth > 4) return '';
    const withoutCdata = cssText.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '');
    const decodedCss = decodeHtmlEntitiesConvergent(withoutCdata);
    if (UNRESOLVED_HTML_ENTITY_STRICT_RE.test(decodedCss)) {
        return '';
    }
    const cleaned = decodeHtmlEntitiesConvergent(stripCssCommentsLinear(decodedCss));
    if (UNRESOLVED_HTML_ENTITY_STRICT_RE.test(cleaned)) {
        return '';
    }
    const blocks = walkCssBlocks(cleaned);
    const safeRules: string[] = [];

    for (let i = 0; i < blocks.length; i++) {
        const { prelude, body } = blocks[i];
        if (!isSafeCssPrelude(prelude)) continue;

        if (prelude.startsWith('@')) {
            const atMatch = prelude.match(/^@([a-zA-Z-]+)/);
            const atName = (atMatch?.[1] ?? '').toLowerCase();

            if (atName === 'media' || atName === 'supports' || atName === 'layer') {
                const safeInner = sanitizeCssStylesheet(body, depth + 1);
                if (safeInner) {
                    safeRules.push(`${prelude}{${safeInner}}`);
                }
            } else if (atName === 'keyframes' || atName === '-webkit-keyframes') {
                const stopBlocks = walkCssBlocks(body);
                const safeStops: string[] = [];
                for (let s = 0; s < stopBlocks.length; s++) {
                    const stopSel = stopBlocks[s].prelude.trim();
                    if (!KEYFRAME_STOP_RE.test(stopSel)) continue;
                    const safeDecls = sanitizeCssDeclarationList(stopBlocks[s].body);
                    if (safeDecls) {
                        safeStops.push(`${stopSel}{${safeDecls}}`);
                    }
                }
                if (safeStops.length > 0) {
                    safeRules.push(`${prelude}{${safeStops.join('')}}`);
                }
            }
            // Drop @font-face, @import, @charset, @namespace, and unknown at-rules
            continue;
        }

        const safeBody = sanitizeCssDeclarationList(body);
        if (safeBody) {
            safeRules.push(`${prelude}{${safeBody}}`);
        }
    }

    return safeRules.join('');
}

function getIsolatedSvgPurifier(win: Window): DOMPurifyInstance | null {
    const cached = isolatedPurifiers.get(win);
    if (cached) return cached;

    if (typeof DOMPurify !== 'function') return null;
    const purifier = DOMPurify(win as unknown as WindowLike);
    if (!purifier || !purifier.isSupported || typeof purifier.sanitize !== 'function') {
        return null;
    }

    purifier.addHook('uponSanitizeAttribute', (node, data) => {
        const attrName = (data.attrName || '').toLowerCase();
        if (/^on/i.test(attrName) || FORBIDDEN_EGRESS_ATTRS_LOWER.has(attrName)) {
            data.keepAttr = false;
            return;
        }

        if (attrName.includes(':')) {
            if (!ALLOWED_NAMESPACED_ATTRS_LOWER.has(attrName)) {
                data.keepAttr = false;
                return;
            }
            if (
                attrName === 'xmlns:xlink' &&
                (data.attrValue || '').trim() !== 'http://www.w3.org/1999/xlink'
            ) {
                data.keepAttr = false;
                return;
            }
            if (
                attrName === 'xmlns:svg' &&
                (data.attrValue || '').trim() !== 'http://www.w3.org/2000/svg'
            ) {
                data.keepAttr = false;
                return;
            }
        }

        if (attrName === 'href' || attrName === 'xlink:href') {
            const tagName = (node.tagName || '').toLowerCase();
            if (!isSafeSvgHref(tagName, data.attrValue || '')) {
                data.keepAttr = false;
            }
            return;
        }

        if (attrName === 'style') {
            const cleaned = sanitizeCssDeclarationList(data.attrValue || '');
            if (!cleaned) {
                data.keepAttr = false;
            } else {
                data.attrValue = cleaned;
            }
            return;
        }

        if (URL_PAINT_ATTRS.has(attrName)) {
            if (!hasOnlyLocalUrlRefs(data.attrValue || '')) {
                data.keepAttr = false;
            }
        }
    });

    purifier.addHook('uponSanitizeElement', (node) => {
        if ((node.nodeName || '').toLowerCase() === 'style') {
            node.textContent = sanitizeCssStylesheet(node.textContent ?? '');
        }
    });

    isolatedPurifiers.set(win, purifier);
    return purifier;
}

function countThreatIndicators(svg: string): number {
    let count = 0;
    const patterns: RegExp[] = [
        /<(?:[a-z0-9_-]+:)?(?:script|foreignObject|iframe|object|embed|animate|set|animateTransform|animateMotion|animateColor|discard|handler|listener|applet)\b/gi,
        /\bon[a-z]{2,}\s*=/gi,
        /(?:javascript|vbscript)\s*:/gi,
        /data\s*:\s*(?:text\/html|image\/svg\+xml|application\/)/gi,
        /<(?:image|feImage|use)\b(?:"[^"]*"|'[^']*'|[^<>"'])*(?:xlink:)?href\s*=\s*(?:"(?:https?:|\/\/)|'(?:https?:|\/\/))/gi,
        /@import\b/gi,
        /expression\s*\(/gi,
    ];
    for (let i = 0; i < patterns.length; i++) {
        const matches = svg.match(patterns[i]);
        if (matches) count += matches.length;
    }
    return count;
}

function localTagNameLower(rawTag: string): string {
    const colonIdx = rawTag.lastIndexOf(':');
    return (colonIdx >= 0 ? rawTag.slice(colonIdx + 1) : rawTag).toLowerCase();
}

function isTagNameChar(ch: string): boolean {
    return /[a-zA-Z0-9:_-]/.test(ch);
}

interface ScannedTagEnd {
    found: boolean;
    endIdx: number; // index of '>'
    isSelfClosing: boolean;
    attrEndIdx: number; // index before trailing '/' if self-closing, else endIdx
}

/**
 * Quote-aware tag end scanner: skips `>` inside `"..."` and `'...'` attribute values
 * and detects unquoted trailing `/` for self-closing tags.
 */
function findTagEndQuoteAware(input: string, startIdx: number): ScannedTagEnd {
    const len = input.length;
    let j = startIdx;
    let quote: '"' | "'" | null = null;
    let lastUnquotedNonWs = '';
    let lastUnquotedNonWsIdx = -1;

    while (j < len) {
        const ch = input[j];
        if (quote) {
            if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
            quote = ch;
            lastUnquotedNonWs = ch;
            lastUnquotedNonWsIdx = j;
        } else if (ch === '>') {
            const isSelfClosing = lastUnquotedNonWs === '/';
            return {
                found: true,
                endIdx: j,
                isSelfClosing,
                attrEndIdx: isSelfClosing ? lastUnquotedNonWsIdx : j,
            };
        } else if (!/\s/.test(ch)) {
            lastUnquotedNonWs = ch;
            lastUnquotedNonWsIdx = j;
        }
        j++;
    }

    return { found: false, endIdx: len, isSelfClosing: false, attrEndIdx: len };
}

/**
 * HTML5 Tokenizer (§13.2.5.42–50) spec-compliant comment end finder.
 * Assumes `input.startsWith('<!--', startIdx)` and returns the exclusive end index of the comment:
 * - Abrupt empty comments: `<!-->` -> `startIdx + 5`, `<!--->` -> `startIdx + 6`.
 * - Normal / bang closing: earliest `--+>` or `--+!>` starting at or after `startIdx + 4`.
 * - Note: `<!--!>` and `<!---!>` do NOT close early (no `--` before `!`).
 * - Unclosed comment: returns `input.length`.
 * Runs in a single linear pass (strictly O(comment length), never re-scans to EOF on normal comments).
 */
function findHtmlCommentEnd(input: string, startIdx: number): number {
    const len = input.length;
    const bodyStart = startIdx + 4;
    if (bodyStart >= len) return len;
    if (input[bodyStart] === '>') return bodyStart + 1;
    if (input[bodyStart] === '-' && bodyStart + 1 < len && input[bodyStart + 1] === '>') {
        return bodyStart + 2;
    }

    let pos = bodyStart;
    while (pos < len) {
        const dd = input.indexOf('--', pos);
        if (dd === -1) return len;
        let afterDashes = dd + 2;
        while (afterDashes < len && input[afterDashes] === '-') {
            afterDashes++;
        }
        if (afterDashes >= len) return len;
        if (input[afterDashes] === '>') {
            return afterDashes + 1;
        }
        if (
            input[afterDashes] === '!' &&
            afterDashes + 1 < len &&
            input[afterDashes + 1] === '>'
        ) {
            return afterDashes + 2;
        }
        pos = afterDashes;
    }
    return len;
}

interface ScannedHtml5Attr {
    name: string;
    hasValue: boolean;
    value: string;
    quote: '"' | "'" | '';
}

interface ScannedHtml5Tag {
    found: boolean;
    rawTag: string;
    localTagLower: string;
    nameEnd: number;
    attrEndIdx: number;
    attrs: ScannedHtml5Attr[];
    isSelfClosing: boolean;
    endIdx: number;
}

/**
 * Strictly O(N) WHATWG HTML5 (§13.2.5.8 & §13.2.5.32–§13.2.5.40) opening-tag & attribute scanner.
 * Consumes tag names strictly up to HTML5 ASCII whitespace (`[\t\n\f\r ]`), `/`, `>`, or EOF so
 * malformed tag names (`<rect<1>`, `<rect!>`, `<rect\u00a0>`, `<a<1>`, `<style<1>`) are kept intact
 * and rejected cleanly by `!VALID_TAG_NAME_RE.test(open.rawTag)`.
 */
function scanHtml5OpenTag(input: string, ltIdx: number): ScannedHtml5Tag | null {
    const len = input.length;
    if (ltIdx + 1 >= len || !/[a-zA-Z]/.test(input[ltIdx + 1])) return null;

    let nameEnd = ltIdx + 1;
    while (
        nameEnd < len &&
        !HTML5_ASCII_WS_RE.test(input[nameEnd]) &&
        input[nameEnd] !== '>' &&
        input[nameEnd] !== '/'
    ) {
        nameEnd += 1;
    }
    const rawTag = input.slice(ltIdx + 1, nameEnd);
    const localTagLower = localTagNameLower(rawTag);

    const attrs: ScannedHtml5Attr[] = [];
    let j = nameEnd;

    while (j < len) {
        while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;
        if (j >= len) {
            return {
                found: false,
                rawTag,
                localTagLower,
                nameEnd,
                attrEndIdx: len,
                attrs,
                isSelfClosing: false,
                endIdx: len,
            };
        }

        const ch = input[j];
        if (ch === '>') {
            return {
                found: true,
                rawTag,
                localTagLower,
                nameEnd,
                attrEndIdx: j,
                attrs,
                isSelfClosing: false,
                endIdx: j,
            };
        }
        if (ch === '/') {
            if (j + 1 < len && input[j + 1] === '>') {
                return {
                    found: true,
                    rawTag,
                    localTagLower,
                    nameEnd,
                    attrEndIdx: j,
                    attrs,
                    isSelfClosing: true,
                    endIdx: j + 1,
                };
            }
            j += 1;
            continue;
        }

        const attrNameStart = j;
        while (
            j < len &&
            !HTML5_ASCII_WS_RE.test(input[j]) &&
            input[j] !== '/' &&
            input[j] !== '>' &&
            input[j] !== '='
        ) {
            j += 1;
        }
        const attrName = input.slice(attrNameStart, j);

        while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;

        if (j < len && input[j] === '=') {
            j += 1;
            while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;
            if (j >= len) {
                return {
                    found: false,
                    rawTag,
                    localTagLower,
                    nameEnd,
                    attrEndIdx: len,
                    attrs,
                    isSelfClosing: false,
                    endIdx: len,
                };
            }

            if (input[j] === '"' || input[j] === "'") {
                const quote = input[j] as '"' | "'";
                j += 1;
                const valStart = j;
                while (j < len && input[j] !== quote) j += 1;
                if (j >= len) {
                    return {
                        found: false,
                        rawTag,
                        localTagLower,
                        nameEnd,
                        attrEndIdx: len,
                        attrs,
                        isSelfClosing: false,
                        endIdx: len,
                    };
                }
                const value = input.slice(valStart, j);
                j += 1;
                attrs.push({ name: attrName, hasValue: true, value, quote });
            } else if (input[j] === '>') {
                attrs.push({ name: attrName, hasValue: true, value: '', quote: '' });
                return {
                    found: true,
                    rawTag,
                    localTagLower,
                    nameEnd,
                    attrEndIdx: j,
                    attrs,
                    isSelfClosing: false,
                    endIdx: j,
                };
            } else {
                const valStart = j;
                while (j < len && !HTML5_ASCII_WS_RE.test(input[j]) && input[j] !== '>') j += 1;
                const value = input.slice(valStart, j);
                attrs.push({ name: attrName, hasValue: true, value, quote: '' });
            }
        } else {
            attrs.push({ name: attrName, hasValue: false, value: '', quote: '' });
        }
    }

    return {
        found: false,
        rawTag,
        localTagLower,
        nameEnd,
        attrEndIdx: len,
        attrs,
        isSelfClosing: false,
        endIdx: len,
    };
}

interface ScannedHtml5CloseTag {
    found: boolean;
    rawTag: string;
    localTagLower: string;
    endIdx: number;
}

/**
 * Strictly O(N) WHATWG HTML5 §13.2.5.7–§13.2.5.40 closing-tag scanner (`</tagName ...>`).
 */
function scanHtml5CloseTag(input: string, ltIdx: number): ScannedHtml5CloseTag | null {
    const len = input.length;
    if (
        ltIdx + 2 >= len ||
        input[ltIdx] !== '<' ||
        input[ltIdx + 1] !== '/' ||
        !/[a-zA-Z]/.test(input[ltIdx + 2])
    ) {
        return null;
    }

    let nameEnd = ltIdx + 2;
    while (
        nameEnd < len &&
        !HTML5_ASCII_WS_RE.test(input[nameEnd]) &&
        input[nameEnd] !== '>' &&
        input[nameEnd] !== '/'
    ) {
        nameEnd += 1;
    }
    const rawTag = input.slice(ltIdx + 2, nameEnd);
    const localTagLower = localTagNameLower(rawTag);

    let j = nameEnd;
    while (j < len) {
        while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;
        if (j >= len) {
            return { found: false, rawTag, localTagLower, endIdx: len };
        }
        const ch = input[j];
        if (ch === '>') {
            return { found: true, rawTag, localTagLower, endIdx: j };
        }
        if (ch === '/') {
            if (j + 1 < len && input[j + 1] === '>') {
                return { found: true, rawTag, localTagLower, endIdx: j + 1 };
            }
            j += 1;
            continue;
        }

        while (
            j < len &&
            !HTML5_ASCII_WS_RE.test(input[j]) &&
            input[j] !== '/' &&
            input[j] !== '>' &&
            input[j] !== '='
        ) {
            j += 1;
        }
        while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;
        if (j < len && input[j] === '=') {
            j += 1;
            while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;
            if (j >= len) {
                return { found: false, rawTag, localTagLower, endIdx: len };
            }
            if (input[j] === '"' || input[j] === "'") {
                const quote = input[j];
                j += 1;
                while (j < len && input[j] !== quote) j += 1;
                if (j >= len) {
                    return { found: false, rawTag, localTagLower, endIdx: len };
                }
                j += 1;
            } else if (input[j] === '>') {
                return { found: true, rawTag, localTagLower, endIdx: j };
            } else {
                while (j < len && !HTML5_ASCII_WS_RE.test(input[j]) && input[j] !== '>') j += 1;
            }
        }
    }

    return { found: false, rawTag, localTagLower, endIdx: len };
}

/**
 * Drops HTML comments (`<!--...-->`), CDATA sections (`<![CDATA[...]]>`),
 * HTML5 bogus comments (`<!...>`), processing instructions (`<?...>`),
 * and malformed closing tags (`</` followed by non-ASCII-alpha or EOF)
 * per WHATWG HTML5 §13.2.5.41–50 & XML.
 */
function skipAndDropSpecialMarkupToken(
    input: string,
    i: number,
    seenSvgOpen: boolean
): number {
    const len = input.length;
    if (i >= len || input[i] !== '<') return -1;

    if (input.startsWith('<!--', i)) {
        return findHtmlCommentEnd(input, i);
    }

    if (input.startsWith('<![CDATA[', i)) {
        if (seenSvgOpen) {
            const cdataEnd = input.indexOf(']]>', i + 9);
            return cdataEnd === -1 ? len : cdataEnd + 3;
        }
        const gt = input.indexOf('>', i + 9);
        return gt === -1 ? len : gt + 1;
    }

    if (i + 1 < len && input[i + 1] === '!') {
        const gt = input.indexOf('>', i + 2);
        return gt === -1 ? len : gt + 1;
    }

    if (i + 1 < len && input[i + 1] === '?') {
        const gt = input.indexOf('>', i + 2);
        return gt === -1 ? len : gt + 1;
    }

    if (i + 1 < len && input[i + 1] === '/') {
        if (i + 2 >= len) return len;
        if (!/[a-zA-Z]/.test(input[i + 2])) {
            const gt = input.indexOf('>', i + 2);
            return gt === -1 ? len : gt + 1;
        }
    }

    return -1;
}

interface CdataScanResult {
    end: number;
    isBogus: boolean;
    foundEnd: boolean;
    nextHasCdataClose: boolean;
}

/**
 * HTML5 §13.2.5.41 compliant `<![CDATA[` scanner (strictly O(N) via caller-maintained `hasCdataClose`):
 * - Outside SVG foreign content (before `<svg>`), `<![CDATA[` is always a bogus comment ending at the first `>`.
 * - Inside SVG foreign content, terminates at `]]>` when present; if no `]]>` exists in the document,
 *   sets `nextHasCdataClose = false` and falls back to the first `>` so subsequent markup is never skipped.
 */
function scanCdataOrBogusComment(
    input: string,
    startIdx: number,
    inSvgForeignContent: boolean,
    hasCdataClose: boolean
): CdataScanResult {
    const len = input.length;
    if (inSvgForeignContent && hasCdataClose) {
        const cdataEnd = input.indexOf(']]>', startIdx + 9);
        if (cdataEnd !== -1) {
            return {
                end: cdataEnd + 3,
                isBogus: false,
                foundEnd: true,
                nextHasCdataClose: true,
            };
        }
        hasCdataClose = false;
    }
    const gtEnd = input.indexOf('>', startIdx + 9);
    if (gtEnd !== -1) {
        return {
            end: gtEnd + 1,
            isBogus: true,
            foundEnd: true,
            nextHasCdataClose: hasCdataClose,
        };
    }
    return {
        end: len,
        isBogus: true,
        foundEnd: false,
        nextHasCdataClose: hasCdataClose,
    };
}

/**
 * Quote-aware, CDATA-preserving, strictly O(N) HTML/XML comment stripper backed by
 * `findHtmlCommentEnd` and `findTagEndQuoteAware`. Never deletes `<!--`/`-->` inside
 * quoted attribute values, `<![CDATA[...]]>`, or `<style>` bodies.
 */
function stripHtmlCommentsQuoteAware(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            i = findHtmlCommentEnd(input, i);
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const tagLower = localTagNameLower(rawTag);
                if (tagLower === 'svg') {
                    seenSvgOpen = true;
                }
                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;

                if (!scan.isSelfClosing && tagLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        if (i + 1 < len && input[i + 1] === '/' && i + 2 < len && /[a-zA-Z]/.test(input[i + 2])) {
            let nameEnd = i + 2;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

const DTD_DECL_PREFIXES = ['<!entity', '<!element', '<!attlist', '<!notation'] as const;

interface DtdSubsetScanResult {
    closed: boolean;
    endIdx: number;
    scannedTo: number;
}

/**
 * Strictly O(N) validator/scanner for an XML `<!DOCTYPE ... [ ... ]>` internal DTD subset.
 * Accepts ONLY valid DTD internal-subset tokens: whitespace, HTML comments (`<!--...-->`),
 * XML PIs (`<?...?>`), parameter entities (`%name;`), and DTD markup declarations
 * (`<!ENTITY`, `<!ELEMENT`, `<!ATTLIST`, `<!NOTATION`). Aborts immediately on `>`, element tags,
 * or any unexpected token so malformed `<!DOCTYPE svg [>` can never swallow subsequent SVG tags.
 */
function scanDtdInternalSubset(input: string, startIdx: number): DtdSubsetScanResult {
    const len = input.length;
    let k = startIdx;

    while (k < len) {
        while (k < len && /\s/.test(input[k])) k++;
        if (k >= len) {
            return { closed: false, endIdx: len, scannedTo: k };
        }

        const ch = input[k];
        if (ch === ']') {
            k++;
            while (k < len && /\s/.test(input[k])) k++;
            if (k < len && input[k] === '>') {
                return { closed: true, endIdx: k + 1, scannedTo: k + 1 };
            }
            return { closed: false, endIdx: len, scannedTo: k };
        }

        if (ch === '%') {
            let p = k + 1;
            if (p < len && /[a-zA-Z_]/.test(input[p])) {
                p++;
                while (p < len && /[a-zA-Z0-9_.:-]/.test(input[p])) p++;
                if (p < len && input[p] === ';') {
                    k = p + 1;
                    continue;
                }
            }
            return { closed: false, endIdx: len, scannedTo: p };
        }

        if (input.startsWith('<!--', k)) {
            const commentEnd = findHtmlCommentEnd(input, k);
            if (
                commentEnd >= len ||
                commentEnd - k < 7 ||
                !input.endsWith('-->', commentEnd)
            ) {
                return { closed: false, endIdx: len, scannedTo: commentEnd };
            }
            const commentBody = input.slice(k + 4, Math.max(k + 4, commentEnd - 1));
            if (commentBody.includes('>') || commentBody.includes('<')) {
                return { closed: false, endIdx: len, scannedTo: commentEnd };
            }
            k = commentEnd;
            continue;
        }

        if (input.startsWith('<?', k)) {
            const gtEnd = input.indexOf('>', k + 2);
            if (
                gtEnd === -1 ||
                gtEnd <= k + 2 ||
                input[gtEnd - 1] !== '?' ||
                input.slice(k + 2, gtEnd - 1).includes('<')
            ) {
                return { closed: false, endIdx: len, scannedTo: gtEnd === -1 ? len : gtEnd + 1 };
            }
            k = gtEnd + 1;
            continue;
        }

        if (input.startsWith('<!', k)) {
            let matchedLen = 0;
            for (let p = 0; p < DTD_DECL_PREFIXES.length; p++) {
                const prefix = DTD_DECL_PREFIXES[p];
                if (
                    k + prefix.length < len &&
                    input.slice(k, k + prefix.length).toLowerCase() === prefix &&
                    /\s/.test(input[k + prefix.length])
                ) {
                    matchedLen = prefix.length;
                    break;
                }
            }
            if (matchedLen === 0) {
                return { closed: false, endIdx: len, scannedTo: k };
            }

            let d = k + matchedLen;
            let declQuote: '"' | "'" | null = null;
            let declClosed = false;
            while (d < len) {
                const dc = input[d];
                if (dc === '<') {
                    // Reject '<' even inside quotes so HTML5 DOCTYPE '>' termination cannot cross into a tag
                    return { closed: false, endIdx: len, scannedTo: d };
                }
                if (declQuote) {
                    if (dc === declQuote) declQuote = null;
                } else if (dc === '"' || dc === "'") {
                    declQuote = dc;
                } else if (dc === '>') {
                    declClosed = true;
                    d++;
                    break;
                }
                d++;
            }
            if (!declClosed) {
                return { closed: false, endIdx: len, scannedTo: d };
            }
            k = d;
            continue;
        }

        return { closed: false, endIdx: len, scannedTo: k };
    }

    return { closed: false, endIdx: len, scannedTo: k };
}

/**
 * Quote-aware, CDATA/comment-preserving, strictly O(N) stripper for XML processing instructions
 * (`<?...?>`), `<!DOCTYPE ...>` (including valid `[...]` internal subsets), and optionally
 * `<!ENTITY ...>` and bogus `<![CDATA[...>` comments.
 * Never deletes declarations inside quoted attribute values and never scans past HTML5 bogus
 * `<?foo>` or malformed `<!DOCTYPE svg [>` into subsequent tags.
 */
function stripXmlDeclarationsQuoteAware(input: string, includeEntity = false): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;
    let abortedSubsetHighWater = -1;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            if (!includeEntity) {
                out += input.slice(i, end);
            }
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            if (includeEntity) {
                if (seenSvgOpen) {
                    const cdataEnd = input.indexOf(']]>', i + 9);
                    if (cdataEnd === -1) break;
                    i = cdataEnd + 3;
                    continue;
                }
                const gtEnd = input.indexOf('>', i + 9);
                if (gtEnd === -1) break;
                i = gtEnd + 1;
                continue;
            }
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (input.startsWith('<?', i)) {
            const gtEnd = input.indexOf('>', i + 2);
            if (gtEnd === -1) {
                if (includeEntity) {
                    break;
                }
                out += input.slice(i);
                break;
            }
            if ((gtEnd > i + 2 && input[gtEnd - 1] === '?') || includeEntity) {
                i = gtEnd + 1;
                continue;
            }
            out += input.slice(i, gtEnd + 1);
            i = gtEnd + 1;
            continue;
        }

        const isDoctype =
            i + 9 <= len &&
            input.slice(i, i + 9).toLowerCase() === '<!doctype' &&
            (i + 9 === len || input[i + 9] === '>' || /\s/.test(input[i + 9]));
        const isEntity =
            includeEntity &&
            i + 8 <= len &&
            input.slice(i, i + 8).toLowerCase() === '<!entity' &&
            (i + 8 === len || input[i + 8] === '>' || /\s/.test(input[i + 8]));

        if (isDoctype) {
            let j = i + 9;
            let quote: '"' | "'" | null = null;
            let handled = false;

            while (j < len) {
                const ch = input[j];
                if (ch === '>') {
                    // Per HTML5 §13.2.5.59, '>' terminates a DOCTYPE header immediately
                    i = j + 1;
                    handled = true;
                    break;
                }
                if (quote) {
                    if (ch === quote) quote = null;
                } else if (ch === '"' || ch === "'") {
                    quote = ch;
                } else if (ch === '[') {
                    if (!seenSvgOpen && i >= abortedSubsetHighWater) {
                        const subset = scanDtdInternalSubset(input, j + 1);
                        if (subset.closed) {
                            i = subset.endIdx;
                            handled = true;
                            break;
                        }
                        abortedSubsetHighWater = Math.max(abortedSubsetHighWater, subset.scannedTo);
                    }
                    // Malformed/unclosed internal subset (or DOCTYPE after <svg>): terminate at first '>' matching HTML5
                    const firstGt = input.indexOf('>', j + 1);
                    if (firstGt !== -1) {
                        i = firstGt + 1;
                        handled = true;
                    }
                    break;
                }
                j++;
            }

            if (handled) {
                continue;
            }
            if (includeEntity) {
                break;
            }
            out += input.slice(i);
            break;
        }

        if (isEntity) {
            const gtEnd = input.indexOf('>', i + 8);
            if (gtEnd !== -1) {
                i = gtEnd + 1;
                continue;
            }
            break;
        }

        // Strip any other unrecognized `<!...>` bogus comments (e.g., `<!foo>`, `<!>`) in sanitization mode
        if (includeEntity && i + 1 < len && input[i + 1] === '!') {
            const gtEnd = input.indexOf('>', i + 2);
            if (gtEnd !== -1) {
                i = gtEnd + 1;
                continue;
            }
            break;
        }

        if (includeEntity && i + 1 < len && input[i + 1] === '/') {
            if (i + 2 >= len) break;
            if (!/[a-zA-Z]/.test(input[i + 2])) {
                const gtEnd = input.indexOf('>', i + 2);
                if (gtEnd === -1) break;
                i = gtEnd + 1;
                continue;
            }
            let closeNameEnd = i + 2;
            while (
                closeNameEnd < len &&
                !HTML5_ASCII_WS_RE.test(input[closeNameEnd]) &&
                input[closeNameEnd] !== '>' &&
                input[closeNameEnd] !== '/'
            ) {
                closeNameEnd += 1;
            }
            const rawCloseTag = input.slice(i + 2, closeNameEnd);
            const nestedLt = rawCloseTag.indexOf('<');
            if (nestedLt !== -1) {
                // Strictly O(N): drop malformed prefix (`</scr` in `</scr</script>`) and rescan from nested `<`
                i = i + 2 + nestedLt;
                continue;
            }
            const close = scanHtml5CloseTag(input, i);
            if (close) {
                if (!close.found) break;
                if (VALID_TAG_NAME_RE.test(close.rawTag)) {
                    out += `</${close.rawTag}>`;
                }
                i = close.endIdx + 1;
                continue;
            }
        }

        if (includeEntity) {
            const open = scanHtml5OpenTag(input, i);
            if (open) {
                if (!open.found) break;
                if (VALID_TAG_NAME_RE.test(open.rawTag) && open.localTagLower === 'svg') {
                    seenSvgOpen = true;
                }
                if (VALID_TAG_NAME_RE.test(open.rawTag) && open.localTagLower === 'style') {
                    if (open.isSelfClosing) {
                        i = open.endIdx + 1;
                        continue;
                    }
                    const closeSpan = findMatchingClosingTagSpan(
                        input,
                        open.endIdx + 1,
                        open.rawTag.toLowerCase()
                    );
                    if (!closeSpan) {
                        break;
                    }
                    if (seenSvgOpen && isAllowedSvgTagName(open.rawTag)) {
                        out += `${input.slice(i, closeSpan.start)}</${open.rawTag}>`;
                    }
                    i = closeSpan.end;
                    continue;
                }
                out += input.slice(i, open.endIdx + 1);
                i = open.endIdx + 1;
                continue;
            }
        } else if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const tagLower = localTagNameLower(rawTag);
                if (tagLower === 'svg') {
                    seenSvgOpen = true;
                }
                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;

                if (!scan.isSelfClosing && tagLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        if (!includeEntity && i + 1 < len && input[i + 1] === '/' && i + 2 < len && /[a-zA-Z]/.test(input[i + 2])) {
            let nameEnd = i + 2;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Finds the start index (`</...`) and exclusive end index (`...>` + 1) of a matching closing tag
 * like `</script foo="bar">` or `</svg:style/x>` (strictly HTML5 ASCII whitespace & quote-aware).
 */
function findMatchingClosingTagSpan(
    input: string,
    searchFrom: number,
    targetExactLower: string
): { start: number; end: number } | null {
    const len = input.length;
    let i = searchFrom;
    while (i < len) {
        const lt = input.indexOf('</', i);
        if (lt === -1) return null;
        if (lt + 2 < len && /[a-zA-Z]/.test(input[lt + 2])) {
            let nameEnd = lt + 2;
            while (
                nameEnd < len &&
                !HTML5_ASCII_WS_RE.test(input[nameEnd]) &&
                input[nameEnd] !== '>' &&
                input[nameEnd] !== '/'
            ) {
                nameEnd += 1;
            }
            const rawTag = input.slice(lt + 2, nameEnd);
            if (VALID_TAG_NAME_RE.test(rawTag) && rawTag.toLowerCase() === targetExactLower) {
                const close = scanHtml5CloseTag(input, lt);
                return { start: lt, end: close && close.found ? close.endIdx + 1 : len };
            }
        }
        i = lt + 2;
    }
    return null;
}

/**
 * Finds the end index (exclusive) of a matching closing tag like `</script foo="bar">`.
 */
function findMatchingClosingTagEnd(
    input: string,
    searchFrom: number,
    targetExactLower: string
): number {
    const span = findMatchingClosingTagSpan(input, searchFrom, targetExactLower);
    return span ? span.end : -1;
}

/**
 * Strictly O(N) HTML5 single pass dropping comments/CDATA/bogus-comments/PIs/malformed closing tags,
 * malformed `<tag<X` opening tags, paired forbidden blocks (`<script>...</script>`, `<xmp>...</xmp>`, etc.),
 * void/self-closing forbidden tags (`<img ...>`, `<animateColor/>`), and unclosed trailing forbidden tags.
 */
function stripForbiddenTagsOnce(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        const specialNext = skipAndDropSpecialMarkupToken(input, i, seenSvgOpen);
        if (specialNext !== -1) {
            i = specialNext;
            continue;
        }

        const close = scanHtml5CloseTag(input, i);
        if (close) {
            if (!close.found) {
                break;
            }
            if (
                !VALID_TAG_NAME_RE.test(close.rawTag) ||
                FORBIDDEN_SVG_TAGS_LOWER.has(close.localTagLower)
            ) {
                i = close.endIdx + 1;
                continue;
            }
            out += `</${close.rawTag}>`;
            i = close.endIdx + 1;
            continue;
        }

        const open = scanHtml5OpenTag(input, i);
        if (open) {
            if (!open.found) {
                break;
            }
            if (!VALID_TAG_NAME_RE.test(open.rawTag)) {
                // Strictly O(N): only the last `<` inside `open.rawTag` can start a valid nested tag name
                // (e.g. `<scr<script>ipt>alert(2)</scr</script>ipt>`). Strip through its closing tag or EOF.
                const lastLt = open.rawTag.lastIndexOf('<');
                if (lastLt !== -1) {
                    const innerOpen = scanHtml5OpenTag(input, i + 1 + lastLt);
                    if (
                        innerOpen &&
                        innerOpen.found &&
                        VALID_TAG_NAME_RE.test(innerOpen.rawTag) &&
                        FORBIDDEN_SVG_TAGS_LOWER.has(innerOpen.localTagLower) &&
                        !innerOpen.isSelfClosing &&
                        !VOID_FORBIDDEN_SVG_TAGS_LOWER.has(innerOpen.localTagLower)
                    ) {
                        const closeSpan = findMatchingClosingTagSpan(
                            input,
                            innerOpen.endIdx + 1,
                            innerOpen.rawTag.toLowerCase()
                        );
                        if (closeSpan) {
                            i = Math.max(open.endIdx + 1, closeSpan.end);
                            continue;
                        }
                        break;
                    }
                }
                i = open.endIdx + 1;
                continue;
            }
            if (FORBIDDEN_SVG_TAGS_LOWER.has(open.localTagLower)) {
                if (open.isSelfClosing || VOID_FORBIDDEN_SVG_TAGS_LOWER.has(open.localTagLower)) {
                    i = open.endIdx + 1;
                    continue;
                }
                const closeSpan = findMatchingClosingTagSpan(
                    input,
                    open.endIdx + 1,
                    open.rawTag.toLowerCase()
                );
                if (closeSpan) {
                    i = closeSpan.end;
                    continue;
                }
                // Unclosed container/RCDATA/RAWTEXT/script forbidden tag: drop through EOF fail-closed
                break;
            }
            if (open.localTagLower === 'svg') {
                seenSvgOpen = true;
            }
            if (open.localTagLower === 'style') {
                if (open.isSelfClosing) {
                    i = open.endIdx + 1;
                    continue;
                }
                const closeSpan = findMatchingClosingTagSpan(
                    input,
                    open.endIdx + 1,
                    open.rawTag.toLowerCase()
                );
                if (!closeSpan) {
                    break;
                }
                if (seenSvgOpen && isAllowedSvgTagName(open.rawTag)) {
                    out += `${input.slice(i, closeSpan.start)}</${open.rawTag}>`;
                }
                i = closeSpan.end;
                continue;
            }
            out += input.slice(i, open.endIdx + 1);
            i = open.endIdx + 1;
            continue;
        }

        out += input[i];
        i++;
    }

    return out;
}

function escapeAttrValue(val: string): string {
    return val.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

interface ParsedTagAttr {
    name: string;
    hasValue: boolean;
    value: string;
    quote: '"' | "'" | '';
    start: number;
    end: number;
}

/**
 * Tokenizes attributes inside a tag's raw attribute slice (`rawAttrs`) quote-aware.
 */
function parseTagAttributesQuoteAware(rawAttrs: string): ParsedTagAttr[] {
    const attrs: ParsedTagAttr[] = [];
    const len = rawAttrs.length;
    let k = 0;

    while (k < len) {
        while (k < len && /[\s/]/.test(rawAttrs[k])) k++;
        if (k >= len) break;

        const start = k;
        while (k < len && !/[\s=/>"']/.test(rawAttrs[k])) k++;
        const name = rawAttrs.slice(start, k);
        if (!name) {
            k++;
            continue;
        }

        while (k < len && /\s/.test(rawAttrs[k])) k++;

        let hasValue = false;
        let value = '';
        let quote: '"' | "'" | '' = '';

        if (k < len && rawAttrs[k] === '=') {
            hasValue = true;
            k++;
            while (k < len && /\s/.test(rawAttrs[k])) k++;
            if (k < len && (rawAttrs[k] === '"' || rawAttrs[k] === "'")) {
                quote = rawAttrs[k] as '"' | "'";
                k++;
                const valStart = k;
                while (k < len && rawAttrs[k] !== quote) k++;
                value = rawAttrs.slice(valStart, k);
                if (k < len && rawAttrs[k] === quote) k++;
            } else {
                const valStart = k;
                while (k < len && !/[\s>]/.test(rawAttrs[k])) k++;
                value = rawAttrs.slice(valStart, k);
            }
        }

        attrs.push({ name, hasValue, value, quote, start, end: k });
    }

    return attrs;
}

/**
 * Escapes literal `<` and `>` inside quoted attribute values on ALL opening tags (preserving XML
 * comments, CDATA, and `<style>` CSS bodies verbatim). Because HTML5 `innerHTML` serialization
 * (used by DOMPurify) emits unescaped `<` and `>` inside double-quoted attribute values, encoding
 * them as `&lt;` / `&gt;` preserves 100% identical decoded attribute values while making
 * attribute-boundary breakout structurally impossible.
 */
function escapeAngleBracketsInTagAttributes(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const tagLower = localTagNameLower(rawTag);
                if (tagLower === 'svg') {
                    seenSvgOpen = true;
                }

                out += input.slice(i, nameEnd);
                let quote: '"' | "'" | null = null;
                for (let k = nameEnd; k < scan.endIdx; k++) {
                    const ch = input[k];
                    if (quote) {
                        if (ch === quote) {
                            quote = null;
                            out += ch;
                        } else if (ch === '<') {
                            out += '&lt;';
                        } else if (ch === '>') {
                            out += '&gt;';
                        } else {
                            out += ch;
                        }
                    } else {
                        if (ch === '"' || ch === "'") {
                            quote = ch;
                        }
                        out += ch;
                    }
                }
                out += '>';
                i = scan.endIdx + 1;

                if (!scan.isSelfClosing && tagLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        if (i + 1 < len && input[i + 1] === '/' && i + 2 < len && /[a-zA-Z]/.test(input[i + 2])) {
            let nameEnd = i + 2;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Quote-aware `<style>` and namespaced `<prefix:style>` block sanitizer:
 * - Handles paired `<style ...>...</style>` and `<svg:style ...>...</svg:style>` (including slash-separated closing tags).
 * - Sanitizes CSS bodies via `sanitizeCssStylesheet` and normalizes to `<style...>` (or drops when empty).
 * - Drops self-closing `<style/>` and unclosed `<style>...` / `<svg:style>...` fail-closed.
 * - Advances past non-style opening tags quote-aware so `<style>` inside quoted attribute values is never misinterpreted.
 */
function sanitizeStyleBlocksQuoteAware(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        const specialNext = skipAndDropSpecialMarkupToken(input, i, seenSvgOpen);
        if (specialNext !== -1) {
            i = specialNext;
            continue;
        }

        const close = scanHtml5CloseTag(input, i);
        if (close) {
            if (!close.found) {
                break;
            }
            if (!VALID_TAG_NAME_RE.test(close.rawTag) || close.localTagLower === 'style') {
                i = close.endIdx + 1;
                continue;
            }
            out += `</${close.rawTag}>`;
            i = close.endIdx + 1;
            continue;
        }

        const open = scanHtml5OpenTag(input, i);
        if (open) {
            if (!open.found) {
                break;
            }
            if (!VALID_TAG_NAME_RE.test(open.rawTag)) {
                i = open.endIdx + 1;
                continue;
            }
            if (open.localTagLower === 'svg') {
                seenSvgOpen = true;
            }
            if (open.localTagLower === 'style') {
                if (open.isSelfClosing) {
                    // Drop self-closing `<style/>` (HTML5 parses it as unclosed <style>)
                    i = open.endIdx + 1;
                    continue;
                }

                const closeSpan = findMatchingClosingTagSpan(
                    input,
                    open.endIdx + 1,
                    open.rawTag.toLowerCase()
                );
                if (!closeSpan) {
                    // Unclosed `<style>` / `<svg:style>` block: drop fail-closed to EOF
                    break;
                }

                if (seenSvgOpen && isAllowedSvgTagName(open.rawTag)) {
                    const rawAttrs = input.slice(open.nameEnd, open.attrEndIdx);
                    const body = input.slice(open.endIdx + 1, closeSpan.start);
                    const cleaned = sanitizeCssStylesheet(body);
                    if (cleaned) {
                        out += `<style${rawAttrs}>${cleaned}</style>`;
                    }
                }
                i = closeSpan.end;
                continue;
            }

            out += input.slice(i, open.endIdx + 1);
            i = open.endIdx + 1;
            continue;
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Enforces plain-text-only content inside SVG HTML integration points (`<title>` and `<desc>`).
 * Per WHATWG HTML5 §13.2.6.5, nested markup inside `<title>`/`<desc>` re-enters HTML namespace
 * (enabling RCDATA/RAWTEXT breakouts such as `<desc><title><!--</title><img onerror=1>`).
 * Preserves legitimate plain-text `<title>`/`<desc>` while dropping any block containing `<`
 * or left unclosed at EOF fail-closed.
 */
function sanitizeTitleDescBlocksHtml5(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        const specialNext = skipAndDropSpecialMarkupToken(input, i, seenSvgOpen);
        if (specialNext !== -1) {
            i = specialNext;
            continue;
        }

        const close = scanHtml5CloseTag(input, i);
        if (close) {
            if (!close.found) {
                break;
            }
            if (
                !VALID_TAG_NAME_RE.test(close.rawTag) ||
                close.localTagLower === 'title' ||
                close.localTagLower === 'desc'
            ) {
                i = close.endIdx + 1;
                continue;
            }
            out += `</${close.rawTag}>`;
            i = close.endIdx + 1;
            continue;
        }

        const open = scanHtml5OpenTag(input, i);
        if (open) {
            if (!open.found) {
                break;
            }
            if (!VALID_TAG_NAME_RE.test(open.rawTag)) {
                i = open.endIdx + 1;
                continue;
            }
            if (open.localTagLower === 'svg') {
                seenSvgOpen = true;
            }
            if (open.localTagLower === 'style') {
                if (open.isSelfClosing) {
                    i = open.endIdx + 1;
                    continue;
                }
                const closeSpan = findMatchingClosingTagSpan(
                    input,
                    open.endIdx + 1,
                    open.rawTag.toLowerCase()
                );
                if (!closeSpan) {
                    break;
                }
                if (seenSvgOpen && isAllowedSvgTagName(open.rawTag)) {
                    out += `${input.slice(i, closeSpan.start)}</${open.rawTag}>`;
                }
                i = closeSpan.end;
                continue;
            }
            if (open.localTagLower === 'title' || open.localTagLower === 'desc') {
                if (open.isSelfClosing) {
                    // Drop self-closing <title/> / <desc/> everywhere (outside <svg> HTML5 opens RCDATA <title>)
                    i = open.endIdx + 1;
                    continue;
                }
                const closeSpan = findMatchingClosingTagSpan(
                    input,
                    open.endIdx + 1,
                    open.rawTag.toLowerCase()
                );
                if (!closeSpan) {
                    break;
                }
                if (seenSvgOpen && isAllowedSvgTagName(open.rawTag)) {
                    const body = input.slice(open.endIdx + 1, closeSpan.start);
                    if (!body.includes('<')) {
                        out += `${input.slice(i, open.endIdx + 1)}${body}</${open.rawTag}>`;
                    }
                }
                i = closeSpan.end;
                continue;
            }

            out += input.slice(i, open.endIdx + 1);
            i = open.endIdx + 1;
            continue;
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Walks every opening SVG/XML tag quote-aware (skipping comments, CDATA, and `<style>` bodies)
 * and transforms or drops real tag attributes without ever mutating text inside attribute values.
 */
function transformTagAttributesQuoteAware(
    input: string,
    visitor: (tagLower: string, attrName: string, attrValue: string) => string | null | undefined
): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }

                const tagLower = localTagNameLower(rawTag);
                if (tagLower === 'svg') {
                    seenSvgOpen = true;
                }
                const rawAttrs = input.slice(nameEnd, scan.attrEndIdx);
                const parsed = parseTagAttributesQuoteAware(rawAttrs);

                const keptParts: string[] = [];
                let changed = false;

                for (let a = 0; a < parsed.length; a++) {
                    const attr = parsed[a];
                    const res = visitor(tagLower, attr.name, attr.value);
                    if (res === undefined) {
                        keptParts.push(rawAttrs.slice(attr.start, attr.end));
                    } else if (res === null) {
                        changed = true;
                    } else {
                        changed = true;
                        keptParts.push(`${attr.name}="${escapeAttrValue(res)}"`);
                    }
                }

                if (changed) {
                    const attrJoin = keptParts.length > 0 ? ` ${keptParts.join(' ')}` : '';
                    const selfClose = scan.isSelfClosing ? '/' : '';
                    out += `<${rawTag}${attrJoin}${selfClose}>`;
                } else {
                    out += input.slice(i, scan.endIdx + 1);
                }
                i = scan.endIdx + 1;

                if (!scan.isSelfClosing && tagLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        if (i + 1 < len && input[i + 1] === '/' && i + 2 < len && /[a-zA-Z]/.test(input[i + 2])) {
            let nameEnd = i + 2;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Quote-aware tag & attribute scanner for Pure-Node SSR fallback sanitization:
 * - Enforces an explicit SVG + SVG Filters element allowlist (`ALLOWED_SVG_TAGS_LOWER`),
 *   stripping all non-SVG HTML5 foreign-content breakout elements (`img`, `table`, `body`, `picture`, `source`, etc.).
 * - Properly skips `>` inside `"..."` and `'...'` attribute values and accepts `/` attribute separators.
 * - Strips all `on*`, `data-*`, external-egress attributes (`srcset`, `background`, `ping`, `poster`,
 *   `xml:base`, `xlink:actuate`, `xlink:show`, `dynsrc`, `lowsrc`, `formaction`, `autofocus`, `src`, `action`),
 *   unsafe `href`/`xlink:href`, dangerous CSS, and non-local `url()`.
 */
function sanitizeTagsQuoteAware(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        const specialNext = skipAndDropSpecialMarkupToken(input, i, seenSvgOpen);
        if (specialNext !== -1) {
            i = specialNext;
            continue;
        }

        // Closing tag: `</tagName ...>`
        const close = scanHtml5CloseTag(input, i);
        if (close) {
            if (!close.found) {
                break;
            }
            if (isAllowedSvgTagName(close.rawTag)) {
                out += `</${close.rawTag}>`;
            }
            i = close.endIdx + 1;
            continue;
        }

        // Opening tag: `<tagName...>` (strict WHATWG HTML5 §13.2.5.8 tag-name & attribute state)
        const open = scanHtml5OpenTag(input, i);
        if (open) {
            if (!open.found) {
                // Unclosed opening tag at EOF: drop fail-closed
                break;
            }

            if (!isAllowedSvgTagName(open.rawTag)) {
                // Drops malformed tags (`<rect<1>`, `<rect!>`, `<rect\u00a0>`, `<a<1>`, `<img<1>`, `<style<1>`)
                // and all non-SVG HTML foreign-content breakout tags (`<p>`, `<div>`, `<table>`, `<img>`, etc.)
                i = open.endIdx + 1;
                continue;
            }

            const tagLower = open.localTagLower;
            if (tagLower === 'svg') {
                seenSvgOpen = true;
            }

            let styleCloseSpan: { start: number; end: number } | null = null;
            if (tagLower === 'style') {
                if (open.isSelfClosing) {
                    i = open.endIdx + 1;
                    continue;
                }
                styleCloseSpan = findMatchingClosingTagSpan(
                    input,
                    open.endIdx + 1,
                    open.rawTag.toLowerCase()
                );
                if (!styleCloseSpan) {
                    break;
                }
                if (!seenSvgOpen) {
                    i = styleCloseSpan.end;
                    continue;
                }
            }
            if (
                (tagLower === 'title' || tagLower === 'desc') &&
                (open.isSelfClosing || !seenSvgOpen)
            ) {
                if (open.isSelfClosing) {
                    i = open.endIdx + 1;
                    continue;
                }
                const closeSpan = findMatchingClosingTagSpan(
                    input,
                    open.endIdx + 1,
                    open.rawTag.toLowerCase()
                );
                if (!closeSpan) {
                    break;
                }
                i = closeSpan.end;
                continue;
            }

            const safeAttrs: string[] = [];

            for (let a = 0; a < open.attrs.length; a++) {
                const attr = open.attrs[a];
                const attrName = attr.name;
                const attrVal = attr.value;

                if (!VALID_ATTR_NAME_RE.test(attrName)) {
                    continue;
                }
                const attrLower = attrName.toLowerCase();

                // Drop all event handlers, data-* attributes, and external-egress attributes
                if (
                    /^on/i.test(attrLower) ||
                    attrLower.startsWith('data-') ||
                    FORBIDDEN_EGRESS_ATTRS_LOWER.has(attrLower)
                ) {
                    continue;
                }

                // Enforce strict allowlist on namespaced attributes (blocks xmlns:x, x:href, x:actuate, x:show, etc.)
                if (attrLower.includes(':')) {
                    if (!ALLOWED_NAMESPACED_ATTRS_LOWER.has(attrLower)) {
                        continue;
                    }
                    if (
                        attrLower === 'xmlns:xlink' &&
                        attrVal.trim() !== 'http://www.w3.org/1999/xlink'
                    ) {
                        continue;
                    }
                    if (
                        attrLower === 'xmlns:svg' &&
                        attrVal.trim() !== 'http://www.w3.org/2000/svg'
                    ) {
                        continue;
                    }
                }

                if (attrLower === 'href' || attrLower === 'xlink:href') {
                    if (isSafeSvgHref(tagLower, attrVal)) {
                        safeAttrs.push(`${attrName}="${escapeAttrValue(attrVal)}"`);
                    }
                    continue;
                }

                if (attrLower === 'style') {
                    const cleanedStyle = sanitizeCssDeclarationList(attrVal);
                    if (cleanedStyle) {
                        safeAttrs.push(`style="${escapeAttrValue(cleanedStyle)}"`);
                    }
                    continue;
                }

                if (URL_PAINT_ATTRS.has(attrLower)) {
                    if (hasOnlyLocalUrlRefs(attrVal)) {
                        safeAttrs.push(`${attrName}="${escapeAttrValue(attrVal)}"`);
                    }
                    continue;
                }

                safeAttrs.push(`${attrName}="${escapeAttrValue(attrVal)}"`);
            }

            const attrJoin = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
            const selfClose = open.isSelfClosing ? '/' : '';
            out += `<${open.rawTag}${attrJoin}${selfClose}>`;
            i = open.endIdx + 1;

            if (styleCloseSpan) {
                out += `${input.slice(i, styleCloseSpan.start)}</${open.rawTag}>`;
                i = styleCloseSpan.end;
            }
            continue;
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Pure-TS Node/SSR fallback sanitizer enforcing the exact same XSS & egress rules
 * with WHATWG HTML5 tag/attribute scanning and up to 8 convergence passes (fail-closed if unconverged).
 */
export function sanitizeSvgNodeFallback(dirtySvg: string): string {
    if (typeof dirtySvg !== 'string' || !dirtySvg.trim()) return '';
    let current = dirtySvg.replace(/\u0000/g, '');

    const MAX_PASSES = 8;
    let converged = false;

    for (let pass = 0; pass < MAX_PASSES; pass++) {
        let next = current;

        // 1. Strip XML declarations, DOCTYPE/ENTITY, comments, CDATA, bogus comments, PIs & malformed closing tags
        next = stripXmlDeclarationsQuoteAware(next, true);

        // 2. Strip forbidden container/void/orphan/unclosed tags and malformed `<tag<X` opening tags
        next = stripForbiddenTagsOnce(next);

        // 3. Sanitize paired, namespaced (<svg:style>), self-closing, and unclosed <style> blocks
        next = sanitizeStyleBlocksQuoteAware(next);

        // 4. Enforce plain-text-only content inside SVG HTML integration points (<title>, <desc>)
        next = sanitizeTitleDescBlocksHtml5(next);

        // 5. Enforce SVG allowlist and inspect/sanitize attributes on every tag (HTML5 tag/attr state)
        next = sanitizeTagsQuoteAware(next);

        if (next === current) {
            converged = true;
            break;
        }
        current = next;
    }

    return converged ? escapeAngleBracketsInTagAttributes(current.trim()) : '';
}

/**
 * Strictly sanitizes an SVG string against XSS and external network egress.
 * Uses an isolated DOMPurify(window) instance in browser/jsdom environments and falls back
 * to `sanitizeSvgNodeFallback` in pure Node/SSR environments.
 */
export function sanitizeSvg(dirtySvg: string): string {
    if (typeof dirtySvg !== 'string' || !dirtySvg.trim()) return '';
    let cleaned = dirtySvg.replace(/\u0000/g, '');
    let converged = false;
    for (let pass = 0; pass < 8; pass++) {
        let next = stripXmlDeclarationsQuoteAware(cleaned, true);
        next = stripForbiddenTagsOnce(next);
        next = sanitizeStyleBlocksQuoteAware(next);
        next = sanitizeTitleDescBlocksHtml5(next);
        if (next === cleaned) {
            converged = true;
            break;
        }
        cleaned = next;
    }
    if (!converged || !cleaned.trim()) return '';

    if (typeof window !== 'undefined') {
        const purifier = getIsolatedSvgPurifier(window);
        if (purifier) {
            try {
                const purified = purifier.sanitize(cleaned, SVG_PURIFY_CONFIG);
                const serialized =
                    typeof purified === 'string' ? purified.trim() : String(purified).trim();
                return escapeAngleBracketsInTagAttributes(sanitizeStyleBlocksQuoteAware(serialized));
            } catch {
                // Fall back to strictly O(N) iterative sanitizer if JSDOM/DOM parser overflows on pathological nesting
                return sanitizeSvgNodeFallback(cleaned);
            }
        }
    }

    return sanitizeSvgNodeFallback(cleaned);
}

/**
 * Recursively scopes CSS selector rules inside a sanitized stylesheet using a brace-depth block walker:
 * - Preserves @media, @supports, @layer wrappers while scoping their inner selector rules.
 * - Preserves @keyframes / @-webkit-keyframes without prefixing `from`/`to`/`%` stops.
 */
function scopeCssBlocks(cssText: string, scopePrefix: string, depth = 0): string {
    if (!cssText || depth > 4) return '';
    const cleaned = stripCssCommentsLinear(cssText);
    const blocks = walkCssBlocks(cleaned);
    const out: string[] = [];

    for (let i = 0; i < blocks.length; i++) {
        const { prelude, body } = blocks[i];
        if (!prelude) continue;

        if (prelude.startsWith('@')) {
            const atMatch = prelude.match(/^@([a-zA-Z-]+)/);
            const atName = (atMatch?.[1] ?? '').toLowerCase();

            if (atName === 'media' || atName === 'supports' || atName === 'layer') {
                const scopedInner = scopeCssBlocks(body, scopePrefix, depth + 1);
                if (scopedInner) {
                    out.push(`${prelude}{${scopedInner}}`);
                }
            } else if (atName === 'keyframes' || atName === '-webkit-keyframes') {
                const trimmedBody = body.trim();
                if (trimmedBody) {
                    out.push(`${prelude}{${trimmedBody}}`);
                }
            }
            continue;
        }

        const selectors = prelude
            .split(',')
            .map((sel) => sel.trim())
            .filter(
                (sel) =>
                    Boolean(sel) &&
                    !/data-svg-preview-scope/i.test(sel) &&
                    !/^[~+>]/.test(sel)
            )
            .map((sel) => `${scopePrefix} ${sel}`);
        if (selectors.length > 0) {
            out.push(`${selectors.join(', ')}{${body.trim()}}`);
        }
    }

    return out.join('');
}

/**
 * Quote-aware, strictly O(N) `<style>` / `<svg:style>` block scoper for preview isolation.
 */
function scopeStyleBlocksQuoteAware(input: string, scopePrefix: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const openEnd = findTagEndQuoteAware(input, nameEnd);
                if (!openEnd.found) {
                    out += input.slice(i);
                    break;
                }
                const tagLower = localTagNameLower(rawTag);
                if (tagLower === 'svg') {
                    seenSvgOpen = true;
                }
                if (tagLower === 'style') {
                    if (openEnd.isSelfClosing) {
                        i = openEnd.endIdx + 1;
                        continue;
                    }
                    const closeSpan = findMatchingClosingTagSpan(
                        input,
                        openEnd.endIdx + 1,
                        rawTag.toLowerCase()
                    );
                    if (!closeSpan) {
                        break;
                    }
                    if (seenSvgOpen) {
                        const rawAttrs = input.slice(nameEnd, openEnd.attrEndIdx);
                        const cssBody = input.slice(openEnd.endIdx + 1, closeSpan.start);
                        const scoped = scopeCssBlocks(cssBody, scopePrefix);
                        if (scoped) {
                            out += `<style${rawAttrs}>${scoped}</style>`;
                        }
                    }
                    i = closeSpan.end;
                    continue;
                }
                out += input.slice(i, openEnd.endIdx + 1);
                i = openEnd.endIdx + 1;
                continue;
            }
        }

        if (i + 1 < len && input[i + 1] === '/' && i + 2 < len && /[a-zA-Z]/.test(input[i + 2])) {
            let nameEnd = i + 2;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Defense-in-depth preview preparation: unconditionally runs `sanitizeSvg` first, then scopes
 * every CSS selector inside <style> blocks to `[data-svg-preview-scope="ri88-svg"]` while preserving
 * `@media`/`@supports`/`@layer` wrappers and `@keyframes` stops.
 */
export function scopeSvgStylesForPreview(
    svgInput: string,
    scopeAttr = 'data-svg-preview-scope="ri88-svg"'
): string {
    if (!svgInput) return '';
    const sanitized = sanitizeSvg(svgInput);
    if (!sanitized) return '';
    const scopePrefix = `[${scopeAttr}]`;
    return scopeStyleBlocksQuoteAware(sanitized, scopePrefix);
}

function parseSvgLengthPx(raw: string | undefined): number | null {
    if (!raw) return null;
    const match = raw.trim().match(/^([0-9]+(?:\.[0-9]+)?|\.[0-9]+)\s*(px|pt|cm|mm|in)?$/i);
    if (!match) return null;
    const val = Number(match[1]);
    if (!Number.isFinite(val) || val <= 0) return null;
    const unit = (match[2] || 'px').toLowerCase();
    switch (unit) {
        case 'pt':
            return val * (4 / 3);
        case 'cm':
            return val * 37.7952755906;
        case 'mm':
            return val * 3.77952755906;
        case 'in':
            return val * 96;
        case 'px':
        default:
            return val;
    }
}

interface RootSvgTagSpan {
    tagStart: number;
    attrsStart: number;
    attrsEnd: number;
    tagEnd: number;
    isSelfClosing: boolean;
    rawTagName: string;
}

/**
 * Quote-aware locator for the root `<svg ...>` (or `<svg .../>`) opening tag.
 */
function findRootSvgOpenTagSpan(svg: string): RootSvgTagSpan | null {
    const len = svg.length;
    let i = 0;
    while (i < len) {
        const lt = svg.indexOf('<', i);
        if (lt === -1) return null;

        if (svg.startsWith('<!--', lt)) {
            i = findHtmlCommentEnd(svg, lt);
            continue;
        }
        if (svg.startsWith('<![CDATA[', lt)) {
            // Before the root <svg> tag, HTML5 §13.2.5.41 always parses <![CDATA[ as a bogus comment ending at '>'
            const gtEnd = svg.indexOf('>', lt + 9);
            if (gtEnd === -1) return null;
            i = gtEnd + 1;
            continue;
        }

        if (lt + 1 < len && /[a-zA-Z]/.test(svg[lt + 1])) {
            let nameEnd = lt + 1;
            while (nameEnd < len && isTagNameChar(svg[nameEnd])) nameEnd++;
            const rawTagName = svg.slice(lt + 1, nameEnd);
            const boundary = nameEnd < len ? svg[nameEnd] : '';
            if (
                localTagNameLower(rawTagName) === 'svg' &&
                (boundary === '>' || boundary === '/' || /\s/.test(boundary))
            ) {
                const scan = findTagEndQuoteAware(svg, nameEnd);
                if (!scan.found) return null;
                return {
                    tagStart: lt,
                    attrsStart: nameEnd,
                    attrsEnd: scan.attrEndIdx,
                    tagEnd: scan.endIdx,
                    isSelfClosing: scan.isSelfClosing,
                    rawTagName,
                };
            }
        }
        i = lt + 1;
    }
    return null;
}

function getRootSvgOpenTag(svg: string): string | null {
    const span = findRootSvgOpenTagSpan(svg);
    return span ? svg.slice(span.attrsStart, span.attrsEnd) : null;
}

function readAttrFromTag(tagAttrs: string, attrName: string): string | undefined {
    const targetLower = attrName.toLowerCase();
    const parsed = parseTagAttributesQuoteAware(tagAttrs);
    for (let i = 0; i < parsed.length; i++) {
        if (parsed[i].name.toLowerCase() === targetLower && parsed[i].hasValue) {
            return parsed[i].value;
        }
    }
    return undefined;
}

function clampDim(val: number): number {
    return Math.max(1, Math.min(8192, Number(val.toFixed(2))));
}

/**
 * Extracts dimensions, viewBox, and aspectRatio strictly from the root <svg> tag.
 */
export function extractSvgDimensions(svg: string): SvgDimensions {
    const defaultDims: SvgDimensions = {
        width: 256,
        height: 256,
        viewBox: null,
        aspectRatio: 1,
        hasExplicitWidth: false,
        hasExplicitHeight: false,
    };

    const rootAttrs = getRootSvgOpenTag(svg);
    if (rootAttrs === null) return defaultDims;

    let viewBox: SvgDimensions['viewBox'] = null;
    const vbRaw = readAttrFromTag(rootAttrs, 'viewBox');
    if (vbRaw) {
        const parts = vbRaw
            .trim()
            .split(/[\s,]+/)
            .map(Number);
        if (
            parts.length === 4 &&
            parts.every((n) => Number.isFinite(n)) &&
            parts[2] > 0 &&
            parts[3] > 0
        ) {
            viewBox = { minX: parts[0], minY: parts[1], width: parts[2], height: parts[3] };
        }
    }

    const explicitW = parseSvgLengthPx(readAttrFromTag(rootAttrs, 'width'));
    const explicitH = parseSvgLengthPx(readAttrFromTag(rootAttrs, 'height'));

    let width: number;
    let height: number;

    if (explicitW !== null && explicitH !== null) {
        width = explicitW;
        height = explicitH;
    } else if (explicitW !== null && viewBox) {
        width = explicitW;
        height = explicitW * (viewBox.height / viewBox.width);
    } else if (explicitH !== null && viewBox) {
        height = explicitH;
        width = explicitH * (viewBox.width / viewBox.height);
    } else if (viewBox) {
        width = viewBox.width;
        height = viewBox.height;
    } else if (explicitW !== null) {
        width = explicitW;
        height = explicitW;
    } else if (explicitH !== null) {
        width = explicitH;
        height = explicitH;
    } else {
        width = 256;
        height = 256;
    }

    const clampedW = clampDim(width);
    const clampedH = clampDim(height);

    return {
        width: clampedW,
        height: clampedH,
        viewBox,
        aspectRatio: clampedW / clampedH,
        hasExplicitWidth: explicitW !== null,
        hasExplicitHeight: explicitH !== null,
    };
}

function formatRoundedNumber(raw: string, precision: number): string {
    const n = Number(raw);
    if (!Number.isFinite(n)) return raw;
    const rounded = Number(n.toFixed(precision));
    const normalized = Object.is(rounded, -0) ? 0 : rounded;
    return String(normalized);
}

/**
 * Rounds floating-point numbers inside path `d` attributes while preserving adjacent
 * decimal token boundaries (e.g. `1.00.5` -> `1 0.5`, `0.123.999` -> `0.12 1`, never merged)
 * and integer arc flags.
 */
function roundPathDataNumbers(dVal: string, precision: number): string {
    return dVal.replace(
        /-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/gi,
        (match: string, offset: number, full: string) => {
            if (!match.includes('.')) return match;
            const formatted = formatRoundedNumber(match, precision);
            const prevChar = offset > 0 ? full[offset - 1] : '';
            const nextChar = full[offset + match.length] ?? '';
            const nextNextChar = full[offset + match.length + 1] ?? '';

            const prefix =
                (match.startsWith('.') || match.startsWith('-')) &&
                /[0-9.]/.test(prevChar) &&
                /^[0-9]/.test(formatted)
                    ? ' '
                    : '';
            const suffix =
                !formatted.includes('.') && nextChar === '.' && !/[0-9]/.test(nextNextChar)
                    ? ' '
                    : '';
            return `${prefix}${formatted}${suffix}`;
        }
    );
}

function roundGenericNumberList(val: string, precision: number): string {
    return val.replace(/-?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/gi, (match: string) =>
        match.includes('.') ? formatRoundedNumber(match, precision) : match
    );
}

const NUMERIC_GEOM_ATTR_SET = new Set([
    'x',
    'y',
    'cx',
    'cy',
    'r',
    'rx',
    'ry',
    'width',
    'height',
    'x1',
    'y1',
    'x2',
    'y2',
    'dx',
    'dy',
    'stroke-width',
    'stroke-dashoffset',
    'opacity',
    'fill-opacity',
    'stroke-opacity',
    'stop-opacity',
    'font-size',
    'transform',
]);

const SELF_CLOSING_LEAF_TAG_SET = new Set([
    'path',
    'circle',
    'rect',
    'line',
    'ellipse',
    'polygon',
    'polyline',
    'stop',
    'use',
    'image',
    'fegaussianblur',
    'feoffset',
    'fecolormatrix',
    'feblend',
    'fecomposite',
    'feflood',
    'fedropshadow',
]);

const EMPTY_CONTAINER_TAG_SET = new Set(['g', 'defs', 'switch']);
const EDITOR_XMLNS_ATTR_RE = /^xmlns:(?:inkscape|sodipodi|sketch|dc|cc|rdf|serif|vectornator)$/i;
const EDITOR_PREFIXED_ATTR_RE = /^(?:inkscape|sodipodi|sketch|serif):[A-Za-z0-9_-]+$/i;

/**
 * Single-pass O(N) quote/comment/CDATA-aware indexer of all closing tag spans (`</tag...>`)
 * keyed by `localTagNameLower(rawCloseName)`. Eliminates quadratic per-tag EOF scans on
 * unbounded tag families such as distinct unclosed `<inkscape:a0>..<inkscape:aN>`.
 */
function indexClosingTagSpansQuoteAware(
    input: string
): Map<string, Array<{ start: number; end: number }>> {
    const map = new Map<string, Array<{ start: number; end: number }>>();
    const len = input.length;
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        const lt = input.indexOf('<', i);
        if (lt === -1) break;
        i = lt;

        if (input.startsWith('<!--', i)) {
            i = findHtmlCommentEnd(input, i);
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) break;
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && input[i + 1] === '/' && i + 2 < len && /[a-zA-Z]/.test(input[i + 2])) {
            let nameEnd = i + 2;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawCloseName = input.slice(i + 2, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                const end = scan.found ? scan.endIdx + 1 : len;
                const key = localTagNameLower(rawCloseName);
                let list = map.get(key);
                if (!list) {
                    list = [];
                    map.set(key, list);
                }
                list.push({ start: i, end });
                i = end;
                continue;
            }
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) break;
                if (localTagNameLower(rawTag) === 'svg') {
                    seenSvgOpen = true;
                }
                i = scan.endIdx + 1;
                continue;
            }
        }

        i++;
    }

    return map;
}

/**
 * Quote-aware, strictly O(N) element stripper for metadata, title/desc, and editor-specific elements.
 * Lazily builds one O(N) closing-tag index on the first non-self-closing matching element and advances
 * per-tag cursors monotonically.
 */
function stripElementsByTagPredicateQuoteAware(
    input: string,
    shouldStrip: (rawTagLower: string) => boolean
): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;
    let closingSpansByTag: Map<string, Array<{ start: number; end: number }>> | null = null;
    const closingCursors = new Map<string, number>();

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const rawTagLower = rawTag.toLowerCase();
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const localLower = localTagNameLower(rawTag);
                if (localLower === 'svg') {
                    seenSvgOpen = true;
                }

                if (shouldStrip(rawTagLower)) {
                    if (scan.isSelfClosing) {
                        i = scan.endIdx + 1;
                        continue;
                    }
                    if (closingSpansByTag === null) {
                        closingSpansByTag = indexClosingTagSpansQuoteAware(input);
                    }
                    const spans = closingSpansByTag.get(localLower);
                    if (spans && spans.length > 0) {
                        let cursor = closingCursors.get(localLower) ?? 0;
                        const minStart = scan.endIdx + 1;
                        while (cursor < spans.length && spans[cursor].start < minStart) {
                            cursor++;
                        }
                        if (cursor < spans.length) {
                            i = spans[cursor].end;
                            closingCursors.set(localLower, cursor + 1);
                            continue;
                        }
                        closingCursors.set(localLower, cursor);
                    }
                    // Unclosed orphan matched tag (e.g. unclosed <inkscape:aN>): strip the opening tag itself
                    i = scan.endIdx + 1;
                    continue;
                }

                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                if (!scan.isSelfClosing && localLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Quote-aware `<text>...</text>` block protector using a collision-free NUL sentinel.
 */
function protectTextBlocksQuoteAware(
    input: string,
    textSentinel: string
): { output: string; textBlocks: string[] } {
    const textBlocks: string[] = [];
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;
    let hasClosingText = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const localLower = localTagNameLower(rawTag);
                if (localLower === 'svg') {
                    seenSvgOpen = true;
                }

                if (hasClosingText && !scan.isSelfClosing && rawTag.toLowerCase() === 'text') {
                    const closeSpan = findMatchingClosingTagSpan(input, scan.endIdx + 1, 'text');
                    if (closeSpan) {
                        const token = `${textSentinel}${textBlocks.length}\u0000`;
                        textBlocks.push(input.slice(i, closeSpan.end));
                        out += token;
                        i = closeSpan.end;
                        continue;
                    }
                    hasClosingText = false;
                }

                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                if (!scan.isSelfClosing && localLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return { output: out, textBlocks };
}

/**
 * Quote-aware single-pass remover of empty `<g>`, `<defs>`, and `<switch>` containers without `id`.
 */
function removeEmptyContainersOnceQuoteAware(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const rawTagLower = rawTag.toLowerCase();
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const localLower = localTagNameLower(rawTag);
                if (localLower === 'svg') {
                    seenSvgOpen = true;
                }

                if (EMPTY_CONTAINER_TAG_SET.has(rawTagLower)) {
                    const rawAttrs = input.slice(nameEnd, scan.attrEndIdx);
                    const attrs = parseTagAttributesQuoteAware(rawAttrs);
                    const hasId = attrs.some((a) => a.name.toLowerCase() === 'id');
                    if (!hasId) {
                        if (scan.isSelfClosing) {
                            i = scan.endIdx + 1;
                            continue;
                        }
                        let afterWs = scan.endIdx + 1;
                        while (afterWs < len && /\s/.test(input[afterWs])) afterWs++;
                        if (input.startsWith('</', afterWs)) {
                            let closeNameEnd = afterWs + 2;
                            while (closeNameEnd < len && isTagNameChar(input[closeNameEnd])) {
                                closeNameEnd++;
                            }
                            const closeTag = input.slice(afterWs + 2, closeNameEnd).toLowerCase();
                            if (closeTag === rawTagLower) {
                                let closeWs = closeNameEnd;
                                while (closeWs < len && /\s/.test(input[closeWs])) closeWs++;
                                if (closeWs < len && input[closeWs] === '>') {
                                    i = closeWs + 1;
                                    continue;
                                }
                            }
                        }
                    }
                }

                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                if (!scan.isSelfClosing && localLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Quote-aware self-closing compaction for empty SVG leaf tags (e.g. `<rect ...></rect>` -> `<rect .../>`).
 */
function compactEmptyLeafTagsQuoteAware(input: string): string {
    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const rawTagLower = rawTag.toLowerCase();
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const localLower = localTagNameLower(rawTag);
                if (localLower === 'svg') {
                    seenSvgOpen = true;
                }

                if (!scan.isSelfClosing && SELF_CLOSING_LEAF_TAG_SET.has(rawTagLower)) {
                    let afterWs = scan.endIdx + 1;
                    while (afterWs < len && /\s/.test(input[afterWs])) afterWs++;
                    if (input.startsWith('</', afterWs)) {
                        let closeNameEnd = afterWs + 2;
                        while (closeNameEnd < len && isTagNameChar(input[closeNameEnd])) {
                            closeNameEnd++;
                        }
                        const closeTag = input.slice(afterWs + 2, closeNameEnd).toLowerCase();
                        if (closeTag === rawTagLower) {
                            let closeWs = closeNameEnd;
                            while (closeWs < len && /\s/.test(input[closeWs])) closeWs++;
                            if (closeWs < len && input[closeWs] === '>') {
                                const attrsSlice = input.slice(nameEnd, scan.attrEndIdx).trimEnd();
                                out += `<${rawTag}${attrsSlice}/>`;
                                i = closeWs + 1;
                                continue;
                            }
                        }
                    }
                }

                out += input.slice(i, scan.endIdx + 1);
                i = scan.endIdx + 1;
                if (!scan.isSelfClosing && localLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

function normalizeSingleTagWhitespace(tag: string): string {
    let result = '';
    let inQuote: '"' | "'" | null = null;
    let lastWasSpace = false;
    for (let i = 0; i < tag.length; i++) {
        const ch = tag[i];
        if (inQuote) {
            result += ch;
            if (ch === inQuote) inQuote = null;
            lastWasSpace = false;
        } else if (ch === '"' || ch === "'") {
            inQuote = ch;
            result += ch;
            lastWasSpace = false;
        } else if (/\s/.test(ch)) {
            if (!lastWasSpace) {
                result += ' ';
                lastWasSpace = true;
            }
        } else {
            result += ch;
            lastWasSpace = false;
        }
    }
    const closeTok = result.endsWith('/>') ? '/>' : result.endsWith('>') ? '>' : '';
    return closeTok ? `${result.slice(0, -closeTok.length).trimEnd()}${closeTok}` : result;
}

/**
 * Quote-aware, strictly O(N) whitespace normalizer:
 * - Drops pure inter-tag whitespace and whitespace adjacent to protected `<text>` sentinels
 *   via linear split/trim (zero `\s+` regex backtracking).
 * - Collapses whitespace runs inside tags ONLY outside quoted attribute values (never truncates at
 *   quoted `>` and never strips spaces inside attribute values like `id=">   <"`).
 * - Preserves `<style>` CSS bodies, comments, and CDATA verbatim.
 */
function collapseSvgWhitespaceQuoteAware(input: string, textSentinel: string): string {
    const escapedSentinel = textSentinel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const sentinelCaptureRe = new RegExp(`(${escapedSentinel}\\d+\\u0000)`, 'g');

    const len = input.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;
    let hasCdataClose = true;

    while (i < len) {
        if (input[i] !== '<') {
            const nextLt = input.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            const rawText = input.slice(i, end);
            if (rawText.trim().length > 0) {
                if (rawText.includes(textSentinel)) {
                    const parts = rawText.split(sentinelCaptureRe);
                    for (let p = 0; p < parts.length; p += 2) {
                        let seg = parts[p];
                        if (p > 0) {
                            seg = seg.trimStart();
                        }
                        if (p + 1 < parts.length) {
                            seg = seg.trimEnd();
                        }
                        parts[p] = seg;
                    }
                    out += parts.join('');
                } else {
                    out += rawText;
                }
            }
            i = end;
            continue;
        }

        if (input.startsWith('<!--', i)) {
            const end = findHtmlCommentEnd(input, i);
            out += input.slice(i, end);
            i = end;
            continue;
        }

        if (input.startsWith('<![CDATA[', i)) {
            const cdata = scanCdataOrBogusComment(input, i, seenSvgOpen, hasCdataClose);
            hasCdataClose = cdata.nextHasCdataClose;
            if (!cdata.foundEnd) {
                out += input.slice(i);
                break;
            }
            out += input.slice(i, cdata.end);
            i = cdata.end;
            continue;
        }

        if (i + 1 < len && /[a-zA-Z]/.test(input[i + 1])) {
            let nameEnd = i + 1;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const rawTag = input.slice(i + 1, nameEnd);
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                const localLower = localTagNameLower(rawTag);
                if (localLower === 'svg') {
                    seenSvgOpen = true;
                }
                out += normalizeSingleTagWhitespace(input.slice(i, scan.endIdx + 1));
                i = scan.endIdx + 1;

                if (!scan.isSelfClosing && localLower === 'style') {
                    const closeEnd = findMatchingClosingTagEnd(input, i, rawTag.toLowerCase());
                    if (closeEnd !== -1) {
                        out += input.slice(i, closeEnd);
                        i = closeEnd;
                    } else {
                        out += input.slice(i);
                        break;
                    }
                }
                continue;
            }
        }

        if (i + 1 < len && input[i + 1] === '/' && i + 2 < len && /[a-zA-Z]/.test(input[i + 2])) {
            let nameEnd = i + 2;
            while (nameEnd < len && isTagNameChar(input[nameEnd])) nameEnd++;
            const boundary = nameEnd < len ? input[nameEnd] : '';
            if (boundary === '>' || boundary === '/' || /\s/.test(boundary)) {
                const scan = findTagEndQuoteAware(input, nameEnd);
                if (!scan.found) {
                    out += input.slice(i);
                    break;
                }
                out += normalizeSingleTagWhitespace(input.slice(i, scan.endIdx + 1));
                i = scan.endIdx + 1;
                continue;
            }
        }

        out += input[i];
        i++;
    }

    return out;
}

/**
 * Pure-TS SVG Optimizer + Strict XSS Sanitizer with exact UTF-8 byte savings.
 */
export function optimizeSvg(
    rawInput: string,
    options?: SvgOptimizeOptions
): SvgOptimizeResult {
    const zeroMetrics: SvgByteMetrics = {
        beforeBytes: 0,
        afterBytes: 0,
        savedBytes: 0,
        percentSaved: 0,
    };
    const defaultDims: SvgDimensions = {
        width: 256,
        height: 256,
        viewBox: null,
        aspectRatio: 1,
        hasExplicitWidth: false,
        hasExplicitHeight: false,
    };

    if (typeof rawInput !== 'string' || !rawInput.trim()) {
        return {
            valid: false,
            errorAr: 'يرجى إدخال كود SVG أو رفع ملف .svg للبدء.',
            svg: '',
            metrics: zeroMetrics,
            dimensions: defaultDims,
            removedThreats: 0,
        };
    }

    const beforeBytes = utf8ByteLength(rawInput);
    if (beforeBytes > MAX_SVG_INPUT_BYTES) {
        return {
            valid: false,
            errorAr: 'حجم ملف SVG يتجاوز الحد المسموح (5 ميجابايت).',
            svg: '',
            metrics: { ...zeroMetrics, beforeBytes },
            dimensions: defaultDims,
            removedThreats: 0,
        };
    }

    if (!/<svg\b/i.test(rawInput)) {
        return {
            valid: false,
            errorAr: 'النص المُدخل لا يحتوي على عنصر <svg> صالح.',
            svg: '',
            metrics: { ...zeroMetrics, beforeBytes },
            dimensions: defaultDims,
            removedThreats: 0,
        };
    }

    const opts: Required<SvgOptimizeOptions> = {
        sanitize: options?.sanitize !== false,
        removeXmlDeclaration: options?.removeXmlDeclaration !== false,
        removeComments: options?.removeComments !== false,
        removeMetadata: options?.removeMetadata !== false,
        removeTitleDesc: options?.removeTitleDesc === true,
        removeEditorData: options?.removeEditorData !== false,
        removeEmptyContainers: options?.removeEmptyContainers !== false,
        collapseWhitespace: options?.collapseWhitespace !== false,
        precision: (options?.precision && [1, 2, 3, 4].includes(options.precision)
            ? options.precision
            : 2) as 1 | 2 | 3 | 4,
    };

    const threatsBefore = countThreatIndicators(rawInput);
    let svg = rawInput.replace(/\u0000/g, '');

    // 1. Pre-sanitize structural stripping (quote-aware, strictly O(N))
    if (opts.removeXmlDeclaration) {
        svg = stripXmlDeclarationsQuoteAware(svg, false);
    }
    if (opts.removeComments) {
        svg = stripHtmlCommentsQuoteAware(svg);
    }
    if (opts.removeMetadata) {
        svg = stripElementsByTagPredicateQuoteAware(svg, (tagLower) => tagLower === 'metadata');
    }
    if (opts.removeTitleDesc) {
        svg = stripElementsByTagPredicateQuoteAware(
            svg,
            (tagLower) => tagLower === 'title' || tagLower === 'desc'
        );
    }
    if (opts.removeEditorData) {
        svg = stripElementsByTagPredicateQuoteAware(
            svg,
            (tagLower) => tagLower === 'sodipodi:namedview' || tagLower.startsWith('inkscape:')
        );
        svg = transformTagAttributesQuoteAware(svg, (_tagLower, attrName) => {
            if (
                EDITOR_XMLNS_ATTR_RE.test(attrName) ||
                EDITOR_PREFIXED_ATTR_RE.test(attrName) ||
                attrName.toLowerCase() === 'data-name'
            ) {
                return null;
            }
            return undefined;
        });
    }

    // 2. Strict XSS sanitization (also encodes `<` and `>` inside quoted attribute values)
    if (opts.sanitize) {
        svg = sanitizeSvg(svg);
    }

    if (!/<svg\b/i.test(svg)) {
        return {
            valid: false,
            errorAr: 'لم يتبقَّ عنصر <svg> صالح بعد التعقيم الأمني.',
            svg: '',
            metrics: { ...zeroMetrics, beforeBytes },
            dimensions: defaultDims,
            removedThreats: threatsBefore,
        };
    }

    // 3. Protect <text>...</text> blocks during structural optimization using a collision-free NUL sentinel
    let textSentinel = '\u0000RI88_TXT_';
    while (svg.includes(textSentinel)) {
        textSentinel += 'X';
    }
    const protectedText = protectTextBlocksQuoteAware(svg, textSentinel);
    svg = protectedText.output;
    const textBlocks = protectedText.textBlocks;

    // 4. Iterative empty container removal (quote-aware; preserves containers with id)
    if (opts.removeEmptyContainers) {
        for (let iter = 0; iter < 10; iter++) {
            const next = removeEmptyContainersOnceQuoteAware(svg);
            if (next === svg) break;
            svg = next;
        }
    }

    // 5. Numeric precision rounding (quote-aware: only mutates real geometry attributes, never text inside other attrs)
    svg = transformTagAttributesQuoteAware(svg, (_tagLower, attrName, attrVal) => {
        const lower = attrName.toLowerCase();
        if (lower === 'd') {
            const next = roundPathDataNumbers(attrVal, opts.precision);
            return next === attrVal ? undefined : next;
        }
        if (lower === 'points' || lower === 'viewbox') {
            const next = roundGenericNumberList(attrVal, opts.precision);
            return next === attrVal ? undefined : next;
        }
        if (NUMERIC_GEOM_ATTR_SET.has(lower)) {
            const next = roundGenericNumberList(attrVal, opts.precision);
            return next === attrVal ? undefined : next;
        }
        return undefined;
    });

    // 6. Self-closing compaction for empty SVG leaf tags (quote-aware: <circle ...></circle> -> <circle .../>)
    svg = compactEmptyLeafTagsQuoteAware(svg);

    // 7. Whitespace collapsing outside <text> blocks (quote-aware: preserves spaces inside attribute values)
    if (opts.collapseWhitespace) {
        svg = collapseSvgWhitespaceQuoteAware(svg, textSentinel);
    }

    // 8. Restore protected <text>...</text> blocks verbatim via single-pass callback replacer (preserves $&, $', $$)
    if (textBlocks.length > 0) {
        const escapedSentinel = textSentinel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const restoreRe = new RegExp(`${escapedSentinel}(\\d+)\\u0000`, 'g');
        svg = svg.replace(restoreRe, (_full, idxStr: string) => textBlocks[Number(idxStr)] ?? '');
    }

    svg = svg.trim();

    // 9. Final defense-in-depth attribute angle-bracket escaping when sanitize is enabled
    if (opts.sanitize) {
        svg = escapeAngleBracketsInTagAttributes(svg);
    }

    const afterBytes = utf8ByteLength(svg);
    const savedBytes = beforeBytes - afterBytes;
    const percentSaved =
        beforeBytes > 0 ? Number(((savedBytes / beforeBytes) * 100).toFixed(1)) : 0;
    const threatsAfter = countThreatIndicators(svg);

    return {
        valid: true,
        errorAr: null,
        svg,
        metrics: {
            beforeBytes,
            afterBytes,
            savedBytes,
            percentSaved,
        },
        dimensions: extractSvgDimensions(svg),
        removedThreats: Math.max(0, threatsBefore - threatsAfter),
    };
}

function upsertRootSvgAttr(svg: string, attrName: string, value: string): string {
    const span = findRootSvgOpenTagSpan(svg);
    if (!span) return svg;

    const rawAttrs = svg.slice(span.attrsStart, span.attrsEnd);
    const parsed = parseTagAttributesQuoteAware(rawAttrs);
    const targetLower = attrName.toLowerCase();
    const safeVal = escapeAttrValue(value);

    const rebuiltParts: string[] = [];
    let replaced = false;

    for (let i = 0; i < parsed.length; i++) {
        const attr = parsed[i];
        if (!replaced && attr.name.toLowerCase() === targetLower) {
            rebuiltParts.push(`${attr.name}="${safeVal}"`);
            replaced = true;
        } else {
            rebuiltParts.push(rawAttrs.slice(attr.start, attr.end));
        }
    }

    if (!replaced) {
        rebuiltParts.push(`${attrName}="${safeVal}"`);
    }

    const attrStr = rebuiltParts.length > 0 ? ` ${rebuiltParts.join(' ')}` : '';
    const closeToken = span.isSelfClosing ? '/>' : '>';
    return `${svg.slice(0, span.tagStart)}<${span.rawTagName}${attrStr}${closeToken}${svg.slice(span.tagEnd + 1)}`;
}

/**
 * Applies validated dimension and fill/stroke hex color overrides to an SVG string (quote-aware).
 */
export function applySvgEdits(svg: string, edits: SvgEditOptions): string {
    if (!svg || !findRootSvgOpenTagSpan(svg)) return svg;
    let out = svg;

    // 1. Dimension override (synthesizes viewBox first if missing so artwork scales rather than clips)
    const hasW = typeof edits.width === 'number' && Number.isFinite(edits.width) && edits.width > 0;
    const hasH = typeof edits.height === 'number' && Number.isFinite(edits.height) && edits.height > 0;
    if (hasW || hasH) {
        const dims = extractSvgDimensions(out);
        if (!dims.viewBox) {
            out = upsertRootSvgAttr(out, 'viewBox', `0 0 ${dims.width} ${dims.height}`);
        }
        const nextW = hasW ? Math.round(clampDim(edits.width!)) : Math.round(dims.width);
        const nextH = hasH ? Math.round(clampDim(edits.height!)) : Math.round(dims.height);
        out = upsertRootSvgAttr(out, 'width', String(nextW));
        out = upsertRootSvgAttr(out, 'height', String(nextH));
    }

    // 2. Fill hex override (quote-aware; strict hex validation; preserves none, transparent, url(#...))
    if (edits.fillOverride && HEX_COLOR_RE.test(edits.fillOverride.trim())) {
        const hex = edits.fillOverride.trim();
        out = transformTagAttributesQuoteAware(out, (_tagLower, attrName, attrVal) => {
            if (attrName.toLowerCase() !== 'fill') return undefined;
            const val = attrVal.trim().toLowerCase();
            if (!val || val === 'none' || val === 'transparent' || val.startsWith('url(')) {
                return undefined;
            }
            return hex;
        });
        const rootAttrs = getRootSvgOpenTag(out) ?? '';
        const rootFill = (readAttrFromTag(rootAttrs, 'fill') ?? '').trim().toLowerCase();
        if (rootFill !== 'none') {
            out = upsertRootSvgAttr(out, 'fill', hex);
        }
    }

    // 3. Stroke hex override (quote-aware)
    if (edits.strokeOverride && HEX_COLOR_RE.test(edits.strokeOverride.trim())) {
        const hex = edits.strokeOverride.trim();
        let replacedAny = false;
        out = transformTagAttributesQuoteAware(out, (_tagLower, attrName, attrVal) => {
            if (attrName.toLowerCase() !== 'stroke') return undefined;
            const val = attrVal.trim().toLowerCase();
            if (!val || val === 'none' || val === 'transparent' || val.startsWith('url(')) {
                return undefined;
            }
            replacedAny = true;
            return hex;
        });
        if (!replacedAny) {
            out = upsertRootSvgAttr(out, 'stroke', hex);
        }
    }

    return escapeAngleBracketsInTagAttributes(out);
}

/**
 * Unconditionally sanitizes SVG, guarantees xmlns + viewBox, and injects explicit target dimensions
 * so browser rasterization renders crisp vector output at 1x..4x scale.
 */
export function prepareSvgForRasterization(
    svgInput: string,
    targetW: number,
    targetH: number
): string {
    const sanitized = sanitizeSvg(svgInput);
    if (!sanitized || !findRootSvgOpenTagSpan(sanitized)) {
        throw new Error('كود SVG غير صالح للتحويل إلى صورة');
    }

    const dims = extractSvgDimensions(sanitized);
    const resolvedW = Number.isFinite(targetW) && targetW > 0 ? targetW : dims.width;
    const resolvedH = Number.isFinite(targetH) && targetH > 0 ? targetH : dims.height;
    const safeW = Math.max(1, Math.min(8192, Math.round(resolvedW)));
    const safeH = Math.max(1, Math.min(8192, Math.round(resolvedH)));

    let out = sanitized;
    const rootAttrs = getRootSvgOpenTag(out) ?? '';
    if (!readAttrFromTag(rootAttrs, 'xmlns')) {
        out = upsertRootSvgAttr(out, 'xmlns', 'http://www.w3.org/2000/svg');
    }
    if (!dims.viewBox) {
        out = upsertRootSvgAttr(out, 'viewBox', `0 0 ${dims.width} ${dims.height}`);
    }
    out = upsertRootSvgAttr(out, 'width', String(safeW));
    out = upsertRootSvgAttr(out, 'height', String(safeH));

    return escapeAngleBracketsInTagAttributes(out);
}

const MAX_RASTER_PIXELS = 33_554_432; // 32 MP safe canvas OOM cap

/**
 * Rasterizes a sanitized SVG string to a PNG or WebP Blob at 1x–4x resolution using browser Canvas.
 */
export async function rasterizeSvgToBlob(
    svgInput: string,
    options: RasterizeSvgOptions
): Promise<RasterizeSvgResult> {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
        throw new Error('التحويل إلى PNG/WebP متاح داخل المتصفح فقط');
    }

    const sanitized = sanitizeSvg(svgInput);
    if (!sanitized || !/<svg\b/i.test(sanitized)) {
        throw new Error('كود SVG غير صالح للتحويل إلى صورة');
    }

    const dims = extractSvgDimensions(sanitized);
    const baseW =
        typeof options.width === 'number' && Number.isFinite(options.width) && options.width > 0
            ? options.width
            : dims.width;
    const baseH =
        typeof options.height === 'number' && Number.isFinite(options.height) && options.height > 0
            ? options.height
            : dims.height;

    const scale = [1, 2, 3, 4].includes(options.scale) ? options.scale : 1;
    let targetW = Math.max(1, Math.round(baseW * scale));
    let targetH = Math.max(1, Math.round(baseH * scale));

    // Clamp longest edge to 8192px
    const maxEdge = Math.max(targetW, targetH);
    if (maxEdge > 8192) {
        const factor = 8192 / maxEdge;
        targetW = Math.max(1, Math.round(targetW * factor));
        targetH = Math.max(1, Math.round(targetH * factor));
    }

    // Clamp total pixel budget to 32 MP
    if (targetW * targetH > MAX_RASTER_PIXELS) {
        const factor = Math.sqrt(MAX_RASTER_PIXELS / (targetW * targetH));
        targetW = Math.max(1, Math.round(targetW * factor));
        targetH = Math.max(1, Math.round(targetH * factor));
    }

    const prepared = prepareSvgForRasterization(sanitized, targetW, targetH);
    const svgBlob = new Blob([prepared], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(svgBlob);

    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const image = new Image();
            image.decoding = 'async';
            image.onload = () => resolve(image);
            image.onerror = () => reject(new Error('تعذر قراءة ملف SVG لتحويله إلى صورة'));
            image.src = objectUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('تعذر تهيئة لوحة الرسم Canvas داخل المتصفح');
        }

        if (options.backgroundColor) {
            ctx.fillStyle = options.backgroundColor;
            ctx.fillRect(0, 0, targetW, targetH);
        }

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const mimeType: 'image/png' | 'image/webp' =
            options.format === 'image/webp' ? 'image/webp' : 'image/png';
        const quality =
            mimeType === 'image/webp'
                ? Math.max(0.1, Math.min(1, options.quality ?? 0.92))
                : undefined;

        const blob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(
                (result) => {
                    if (!result) {
                        reject(new Error('تعذر إنشاء ملف الصورة الناتج'));
                        return;
                    }
                    resolve(result);
                },
                mimeType,
                quality
            );
        });

        return {
            blob,
            width: targetW,
            height: targetH,
            mimeType: blob.type === 'image/webp' ? 'image/webp' : 'image/png',
        };
    } finally {
        URL.revokeObjectURL(objectUrl);
    }
}

export const SVG_SAMPLE_PRESETS: readonly SvgSamplePreset[] = [
    {
        id: 'ri88-badge',
        labelAr: 'شعار هندسي متدرج',
        descriptionAr: 'ملف SVG يحتوي على تعليقات وبيانات محرر وأرقام عالية الدقة لاختبار التوفير',
        filename: 'ri88-badge.svg',
        svg: `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!-- Created with Vector Studio Editor - Metadata & Redundant Precision Sample -->
<svg
    xmlns="http://www.w3.org/2000/svg"
    xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
    xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
    width="240.0000"
    height="240.0000"
    viewBox="0.0000 0.0000 240.0000 240.0000"
    inkscape:version="1.3.2"
    data-name="Layer 1">
    <metadata>
        <rdf:RDF>Vector studio metadata block that bloats SVG files unnecessarily</rdf:RDF>
    </metadata>
    <sodipodi:namedview pagecolor="#ffffff" bordercolor="#666666" inkscape:zoom="1.5" />
    <defs>
        <linearGradient id="ri88TealGrad" x1="0.0000%" y1="0.0000%" x2="100.0000%" y2="100.0000%">
            <stop offset="0.0000%" stop-color="#0D9488" />
            <stop offset="50.0000%" stop-color="#24B1B1" />
            <stop offset="100.0000%" stop-color="#0284C7" />
        </linearGradient>
    </defs>
    <!-- Empty nested groups from editor export -->
    <g>
        <g></g>
    </g>
    <g inkscape:label="BadgeGroup" data-name="MainBadge">
        <rect x="16.0000" y="16.0000" width="208.0000" height="208.0000" rx="44.5000" fill="url(#ri88TealGrad)" />
        <path
            d="M 68.123456 126.987654 L 104.456789 162.345678 L 174.876543 84.123456"
            fill="none"
            stroke="#FFFFFF"
            stroke-width="18.0000"
            stroke-linecap="round"
            stroke-linejoin="round" />
        <circle cx="176.2500" cy="64.7500" r="10.5000" fill="#FDE68A" opacity="0.9500" />
    </g>
</svg>`,
    },
    {
        id: 'arabic-icon',
        labelAr: 'بطاقة عربية متجهية',
        descriptionAr: 'نموذج يحتوي على نص عربي داخل <text> مع الحفاظ التام على المسافات',
        filename: 'ri88-arabic-card.svg',
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160">
    <!-- Arabic Vector Badge -->
    <defs>
        <linearGradient id="cardBg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0F172A" />
            <stop offset="100%" stop-color="#1E293B" />
        </linearGradient>
    </defs>
    <rect x="8.000" y="8.000" width="304.000" height="144.000" rx="24.000" fill="url(#cardBg)" stroke="#24B1B1" stroke-width="3.000" />
    <circle cx="268.500" cy="80.000" r="24.000" fill="#0D9488" />
    <text x="228" y="74" text-anchor="end" fill="#FFFFFF" font-family="sans-serif" font-size="24" font-weight="700">بوابة <tspan fill="#24B1B1">Ri88</tspan></text>
    <text x="228" y="106" text-anchor="end" fill="#94A3B8" font-family="sans-serif" font-size="14">أدوات عربية سريعة ومحلية</text>
</svg>`,
    },
    {
        id: 'geometric-pattern',
        labelAr: 'زخرفة هندسية',
        descriptionAr: 'أيقونة هندسية متعددة المسارات لاختبار تغيير الألوان والتصدير بدقة 4x',
        filename: 'geometric-star.svg',
        svg: `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <rect x="12.0000" y="12.0000" width="216.0000" height="216.0000" rx="28.0000" fill="#F8FAFC" stroke="#0D9488" stroke-width="4.0000" />
    <polygon points="120.000,32.500 144.250,95.750 207.500,120.000 144.250,144.250 120.000,207.500 95.750,144.250 32.500,120.000 95.750,95.750" fill="#0D9488" opacity="0.1800" stroke="#0D9488" stroke-width="3.5000" />
    <rect x="76.0000" y="76.0000" width="88.0000" height="88.0000" transform="rotate(45.0000 120.0000 120.0000)" fill="none" stroke="#0284C7" stroke-width="4.0000" />
    <circle cx="120.0000" cy="120.0000" r="22.5000" fill="#0D9488" />
</svg>`,
    },
] as const;
