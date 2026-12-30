import DOMPurify, {
    type DOMPurify as DOMPurifyInstance,
    type WindowLike,
} from 'dompurify';

export type MermaidDiagramCategory = 'flowchart' | 'sequence' | 'er' | 'class' | 'state';
export type MermaidThemeOption = 'auto' | 'default' | 'dark' | 'forest' | 'neutral';

export interface MermaidTemplate {
    id: string;
    category: MermaidDiagramCategory;
    categoryAr: string;
    lang: 'ar' | 'en';
    titleAr: string;
    descriptionAr: string;
    code: string;
}

export interface MermaidErrorDiagnostic {
    titleAr: string;
    detail: string;
    line: number | null;
    column: number | null;
}

export const MERMAID_CATEGORY_LABELS_AR: Record<MermaidDiagramCategory, string> = {
    flowchart: 'مخطط انسيابي (Flowchart)',
    sequence: 'مخطط تسلسل (Sequence)',
    er: 'علاقات البيانات (ER)',
    class: 'مخطط الأصناف (Class)',
    state: 'مخطط الحالات (State)',
};

export const MERMAID_TEMPLATES: readonly MermaidTemplate[] = [
    // 1. Arabic Flowchart
    {
        id: 'ar-flowchart-zatca',
        category: 'flowchart',
        categoryAr: 'مخطط انسيابي',
        lang: 'ar',
        titleAr: 'مسار اعتماد الفاتورة الإلكترونية',
        descriptionAr: 'مخطط انسيابي عربي لرحلة إصدار الفاتورة والتحقق من رمز الاستجابة السريعة',
        code: `flowchart TD
    A["إنشاء مسودة الفاتورة"] --> B{"هل البيانات مكتملة؟"}
    B -->|"نعم"| C["توليد رمز QR متوافق"]
    B -->|"لا"| D["إشعار المستخدم بالنواقص"]
    D --> A
    C --> E["حفظ الفاتورة كملف PDF"]
    E --> F(["إرسال للعميل"])`,
    },
    // 2. English Flowchart
    {
        id: 'en-flowchart-deploy',
        category: 'flowchart',
        categoryAr: 'مخطط انسيابي',
        lang: 'en',
        titleAr: 'CI/CD Deployment Pipeline (EN)',
        descriptionAr: 'مسار بناء واختبار ونشر تطبيق ويب حديث',
        code: `flowchart LR
    Commit["Git Commit"] --> Lint["ESLint & TypeCheck"]
    Lint --> Tests["Unit & E2E Tests"]
    Tests --> Gate{"All Checks Passed?"}
    Gate -->|"Yes"| Build["Production Build"]
    Gate -->|"No"| Fix["Fix Issues"]
    Fix --> Commit
    Build --> Deploy(["Live Deployment"])`,
    },
    // 3. Arabic Sequence Diagram
    {
        id: 'ar-sequence-checkout',
        category: 'sequence',
        categoryAr: 'مخطط تسلسل',
        lang: 'ar',
        titleAr: 'تسلسل عملية الدفع الإلكتروني',
        descriptionAr: 'تفاعل العميل والمنصة وبوابة الدفع حتى إصدار الإيصال',
        code: `sequenceDiagram
    actor User as العميل
    participant App as منصة Ri88
    participant Pay as بوابة الدفع
    User->>App: تأكيد سلة الطلبات
    App->>Pay: إنشاء جلسة دفع مشفرة
    Pay-->>User: صفحة التحقق الآمن
    User->>Pay: إدخال رمز التحقق OTP
    Pay-->>App: إشعار نجاح العملية
    App-->>User: إصدار الفاتورة والإيصال`,
    },
    // 4. English Sequence Diagram
    {
        id: 'en-sequence-auth',
        category: 'sequence',
        categoryAr: 'مخطط تسلسل',
        lang: 'en',
        titleAr: 'API Token Authentication (EN)',
        descriptionAr: 'مخطط تسلسل للمصادقة الآمنة وتجديد الجلسات عبر API',
        code: `sequenceDiagram
    participant Client as Web Client
    participant Gateway as API Gateway
    participant Auth as Auth Service
    Client->>Gateway: POST /api/session
    Gateway->>Auth: Verify Credentials
    Auth-->>Gateway: Signed Access Token
    Gateway-->>Client: 200 OK (Session Active)
    Client->>Gateway: GET /api/workspace
    Gateway-->>Client: 200 OK (JSON Payload)`,
    },
    // 5. Arabic ER Diagram
    {
        id: 'ar-er-store',
        category: 'er',
        categoryAr: 'علاقات البيانات',
        lang: 'ar',
        titleAr: 'قاعدة بيانات متجر إلكتروني',
        descriptionAr: 'علاقات العملاء والطلبات والمنتجات والفواتير',
        code: `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ ORDER_ITEM : contains
    PRODUCT ||--o{ ORDER_ITEM : included_in
    ORDER ||--|| INVOICE : generates
    CUSTOMER {
        int id PK
        string full_name
        string city
    }
    ORDER {
        int id PK
        date created_at
        decimal total_sar
    }
    PRODUCT {
        int id PK
        string sku
        decimal unit_price
    }`,
    },
    // 6. English ER Diagram
    {
        id: 'en-er-saas',
        category: 'er',
        categoryAr: 'علاقات البيانات',
        lang: 'en',
        titleAr: 'SaaS Workspace Schema (EN)',
        descriptionAr: 'بنية جداول فرق العمل والمشاريع والمهام',
        code: `erDiagram
    WORKSPACE ||--o{ PROJECT : owns
    PROJECT ||--o{ TASK : tracks
    MEMBER ||--o{ TASK : assigned_to
    WORKSPACE {
        uuid id PK
        string slug UK
        string plan_tier
    }
    PROJECT {
        uuid id PK
        string title
        string status
    }
    TASK {
        uuid id PK
        string summary
        int priority
    }`,
    },
    // 7. Arabic Class Diagram
    {
        id: 'ar-class-invoice',
        category: 'class',
        categoryAr: 'مخطط الأصناف',
        lang: 'ar',
        titleAr: 'بنية نظام الفوترة والمحاسبة',
        descriptionAr: 'الأصناف والعلاقات البرمجية لإدارة الفواتير والضريبة',
        code: `classDiagram
    class Invoice {
        +string invoiceNo
        +Date issueDate
        +number vatRate
        +calculateTotal() number
        +exportPdf() Uint8Array
    }
    class LineItem {
        +string description
        +number quantity
        +number unitPrice
        +lineTotal() number
    }
    class TaxCalculator {
        +computeVat(amount) number
    }
    Invoice "1" *-- "1..*" LineItem : includes
    Invoice ..> TaxCalculator : uses`,
    },
    // 8. English Class Diagram
    {
        id: 'en-class-processor',
        category: 'class',
        categoryAr: 'مخطط الأصناف',
        lang: 'en',
        titleAr: 'Local Media Pipeline (EN)',
        descriptionAr: 'هيكلة فئات معالجة الوسائط المحلية داخل المتصفح',
        code: `classDiagram
    class MediaProcessor {
        <<abstract>>
        +string mimeType
        +validate(file) boolean
        +process()* Promise
    }
    class AudioEngine {
        +number sampleRate
        +trim(start, end) PcmData
        +encodeWav() Uint8Array
    }
    class GifEncoder {
        +number fps
        +number maxColors
        +encodeFrames() Uint8Array
    }
    MediaProcessor <|-- AudioEngine
    MediaProcessor <|-- GifEncoder`,
    },
    // 9. Arabic State Diagram
    {
        id: 'ar-state-order',
        category: 'state',
        categoryAr: 'مخطط الحالات',
        lang: 'ar',
        titleAr: 'دورة حياة الطلب والشحن',
        descriptionAr: 'انتقال الطلب بين حالات المراجعة والتجهيز والشحن والتسليم',
        code: `stateDiagram-v2
    [*] --> Draft : إنشاء الطلب
    Draft --> Paid : تأكيد الدفع
    Paid --> Packing : بدء التجهيز
    Packing --> Shipped : تسليم لشركة الشحن
    Shipped --> Delivered : استلام العميل
    Paid --> Cancelled : إلغاء قبل الشحن
    Delivered --> [*]
    Cancelled --> [*]`,
    },
    // 10. English State Diagram
    {
        id: 'en-state-task',
        category: 'state',
        categoryAr: 'مخطط الحالات',
        lang: 'en',
        titleAr: 'Document Review Lifecycle (EN)',
        descriptionAr: 'دورة مراجعة واعتماد المستندات التقنية',
        code: `stateDiagram-v2
    [*] --> Draft
    Draft --> InReview : Submit
    InReview --> ChangesRequested : Request Edits
    ChangesRequested --> InReview : Resubmit
    InReview --> Approved : Sign Off
    Approved --> Published : Release
    Published --> [*]`,
    },
] as const;

export const MERMAID_SVG_PURIFY_CONFIG = {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: [
        'script',
        'foreignObject',
        'iframe',
        'object',
        'embed',
        'audio',
        'video',
        'animate',
        'set',
        'animateTransform',
        'animateMotion',
        'animateColor',
        'discard',
        'mpath',
        'feImage',
        'use',
    ],
    FORBID_ATTR: [
        'onload',
        'onerror',
        'onclick',
        'onmouseover',
        'onmouseout',
        'onfocus',
        'onblur',
        'onmouseenter',
        'onmouseleave',
        'onanimationstart',
    ],
};

const isolatedMermaidPurifiers = new WeakMap<Window, DOMPurifyInstance>();

const FORBIDDEN_FALLBACK_TAGS = [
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
    'use',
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
    'body',
    'head',
    'html',
] as const;

const FORBIDDEN_FALLBACK_TAGS_LOWER = new Set<string>(
    FORBIDDEN_FALLBACK_TAGS.map((t) => t.toLowerCase())
);

const VOID_FORBIDDEN_FALLBACK_TAGS_LOWER = new Set<string>([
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
 * Strict safe SVG + SVG Filters allowlist matching DOMPurify's
 * `USE_PROFILES: { svg: true, svgFilters: true }` minus all forbidden tags
 * (and excluding all HTML5 foreign-content breakout tags like `<p>`, `<div>`, `<table>`, etc.).
 */
const ALLOWED_SVG_FALLBACK_TAGS = new Set<string>([
    'svg',
    'g',
    'defs',
    'symbol',
    'rect',
    'circle',
    'ellipse',
    'line',
    'polyline',
    'polygon',
    'path',
    'text',
    'tspan',
    'textpath',
    'style',
    'lineargradient',
    'radialgradient',
    'stop',
    'pattern',
    'clippath',
    'mask',
    'marker',
    'filter',
    'fegaussianblur',
    'feoffset',
    'feblend',
    'fecolormatrix',
    'fecomponenttransfer',
    'fefunca',
    'fefuncb',
    'fefuncg',
    'fefuncr',
    'fecomposite',
    'feconvolvematrix',
    'fediffuselighting',
    'fedisplacementmap',
    'fedistantlight',
    'fedropshadow',
    'feflood',
    'femerge',
    'femergenode',
    'femorphology',
    'fepointlight',
    'fespecularlighting',
    'fespotlight',
    'fetile',
    'feturbulence',
    'image',
    'a',
    'switch',
    'view',
    'metadata',
    'title',
    'desc',
    'altglyph',
    'altglyphdef',
    'altglyphitem',
    'glyph',
    'glyphref',
    'hkern',
    'vkern',
    'tref',
]);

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
    'background-image',
]);

const SAFE_LOCAL_URL_FRAGMENT_RE = /^#[a-zA-Z0-9_.:-]+$/;
const VALID_TAG_NAME_RE = /^[a-zA-Z][a-zA-Z0-9:_-]*$/;
const VALID_ATTR_NAME_RE = /^[a-zA-Z_:][a-zA-Z0-9_.:-]*$/;
// WHATWG HTML5 ASCII whitespace (§13.2.5.32–§13.2.5.39): TAB, LF, FF, CR, SPACE only (NOT JS /\s/)
const HTML5_ASCII_WS_RE = /[ \t\n\r\f]/;
const KEYFRAME_STOP_RE =
    /^(?:from|to|\d+(?:\.\d+)?%)(?:\s*,\s*(?:from|to|\d+(?:\.\d+)?%))*$/i;

function decodeHtmlEntitiesForSchemeCheck(value: string): string {
    let decoded = value;
    for (let i = 0; i < 4; i += 1) {
        const next = decoded
            .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
                const cp = Number.parseInt(hex, 16);
                if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return '';
                try {
                    return String.fromCodePoint(cp);
                } catch {
                    return '';
                }
            })
            .replace(/&#(\d+);?/g, (_m, dec: string) => {
                const cp = Number.parseInt(dec, 10);
                if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return '';
                try {
                    return String.fromCodePoint(cp);
                } catch {
                    return '';
                }
            })
            .replace(/&colon;?/gi, ':')
            .replace(/&tab;?/gi, '\t')
            .replace(/&newline;?/gi, '\n')
            .replace(/&lpar;?/gi, '(')
            .replace(/&rpar;?/gi, ')')
            .replace(/&sol;?/gi, '/')
            .replace(/&bsol;?/gi, '\\')
            .replace(/&ast;?/gi, '*')
            .replace(/&commat;?/gi, '@')
            .replace(/&amp;/gi, '&');
        if (next === decoded) break;
        decoded = next;
    }
    return decoded;
}

function stripControlAndWhitespace(input: string): string {
    let out = '';
    for (let i = 0; i < input.length; i += 1) {
        const code = input.charCodeAt(i);
        if (code <= 0x20 || (code >= 0x7f && code <= 0x9f)) continue;
        const ch = input[i];
        if (/\s/.test(ch)) continue;
        out += ch;
    }
    return out;
}

function isDangerousSvgUri(rawVal: string): boolean {
    const decoded = decodeHtmlEntitiesForSchemeCheck(rawVal);
    const compact = stripControlAndWhitespace(decoded).toLowerCase();
    if (/^(?:javascript|vbscript|livescript|mocha|data|file|blob):/i.test(compact)) {
        return true;
    }
    const beforeDelim = compact.split(/[/?#]/, 1)[0];
    const schemeMatch = beforeDelim.match(/^([a-z][a-z0-9+.-]*):/i);
    if (schemeMatch) {
        const scheme = schemeMatch[1].toLowerCase();
        return scheme !== 'http' && scheme !== 'https' && scheme !== 'mailto';
    }
    return false;
}

/**
 * Strictly O(N) CSS comment stripper matching CSS Syntax Level 3 §4.3.2
 * (unclosed `/*` consumes to EOF fail-closed).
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

/**
 * Decodes CSS hex escapes (`\69`, `\000069 `) and single-character escapes (`\i`)
 * per CSS Syntax Level 3 so obfuscated `@\69mport` or `u\72l(...)` cannot bypass checks.
 */
function decodeCssEscapes(value: string): string {
    if (!value.includes('\\')) return value;
    return value
        .replace(/\\([0-9a-fA-F]{1,6})[ \t\r\n\f]?/g, (_m, hex: string) => {
            const cp = Number.parseInt(hex, 16);
            if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return '\uFFFD';
            try {
                return String.fromCodePoint(cp);
            } catch {
                return '\uFFFD';
            }
        })
        .replace(/\\([^\r\n\f])/g, '$1');
}

function normalizeCssForSecurityCheck(value: string): string {
    let cur = value;
    for (let pass = 0; pass < 4; pass += 1) {
        const next = stripCssCommentsLinear(
            decodeCssEscapes(stripCssCommentsLinear(decodeHtmlEntitiesForSchemeCheck(cur)))
        );
        if (next === cur) break;
        cur = next;
    }
    return cur;
}

function hasDangerousCssVector(value: string): boolean {
    if (value.includes('\\')) return true;
    const compact = stripControlAndWhitespace(value).toLowerCase();
    return (
        compact.includes('\\') ||
        compact.includes('@import') ||
        compact.includes('javascript:') ||
        compact.includes('vbscript:') ||
        compact.includes('livescript:') ||
        compact.includes('expression(') ||
        compact.includes('behavior:') ||
        compact.includes('-moz-binding') ||
        compact.includes('image-set(') ||
        compact.includes('-webkit-image-set(') ||
        compact.includes('cross-fade(') ||
        compact.includes('-webkit-cross-fade(') ||
        compact.includes('http:') ||
        compact.includes('https:') ||
        compact.includes('//') ||
        compact.includes('data:')
    );
}

function hasOnlyLocalCssUrlRefs(value: string): boolean {
    if (value.includes('\\')) return false;
    const urlOpenRe = /url\s*\(/gi;
    let matchedCount = 0;
    while (urlOpenRe.exec(value) !== null) {
        matchedCount += 1;
        const closeIdx = value.indexOf(')', urlOpenRe.lastIndex);
        if (closeIdx === -1) return false;
        const inner = value.slice(urlOpenRe.lastIndex, closeIdx);
        if (inner.includes('(')) return false;
        const trimmed = inner.trim();
        let fragment = trimmed;
        if (
            trimmed.length >= 2 &&
            ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
                (trimmed.startsWith("'") && trimmed.endsWith("'")))
        ) {
            fragment = trimmed.slice(1, -1).trim();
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

    const compact = stripControlAndWhitespace(value).toLowerCase();
    let compactUrlCount = 0;
    let searchPos = 0;
    while (searchPos < compact.length) {
        const hit = compact.indexOf('url(', searchPos);
        if (hit === -1) break;
        compactUrlCount += 1;
        searchPos = hit + 4;
    }
    return compactUrlCount === matchedCount;
}

function isSafeSvgPaintAttrValue(rawVal: string): boolean {
    const normalized = normalizeCssForSecurityCheck(rawVal);
    if (hasDangerousCssVector(rawVal) || hasDangerousCssVector(normalized)) {
        return false;
    }
    const compact = stripControlAndWhitespace(normalized).toLowerCase();
    if (/url\s*\(/i.test(rawVal) || /url\s*\(/i.test(normalized) || compact.includes('url(')) {
        return hasOnlyLocalCssUrlRefs(rawVal) && hasOnlyLocalCssUrlRefs(normalized);
    }
    return true;
}

function splitCssDeclarationsTopLevel(css: string): string[] {
    const parts: string[] = [];
    const len = css.length;
    let start = 0;
    let parenDepth = 0;
    let quote: '"' | "'" | null = null;

    for (let i = 0; i < len; i += 1) {
        const ch = css[i];
        if (quote) {
            if (ch === '\\' && i + 1 < len) {
                i += 1;
                continue;
            }
            if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
            quote = ch;
        } else if (ch === '(') {
            parenDepth += 1;
        } else if (ch === ')') {
            if (parenDepth > 0) parenDepth -= 1;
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

function sanitizeInlineStyleAttr(rawStyle: string): string {
    if (!rawStyle || !rawStyle.trim()) return '';
    if (
        !rawStyle.includes('/*') &&
        !rawStyle.includes('\\') &&
        !rawStyle.includes('&') &&
        !rawStyle.includes('@') &&
        !rawStyle.includes('<') &&
        !rawStyle.includes('>') &&
        !hasDangerousCssVector(rawStyle) &&
        hasOnlyLocalCssUrlRefs(rawStyle)
    ) {
        return rawStyle;
    }

    const stripped = stripCssCommentsLinear(decodeHtmlEntitiesForSchemeCheck(rawStyle));
    const declarations = splitCssDeclarationsTopLevel(stripped);
    const safeParts: string[] = [];

    for (let i = 0; i < declarations.length; i += 1) {
        const decl = declarations[i].trim();
        if (!decl) continue;
        const colonIdx = decl.indexOf(':');
        if (colonIdx <= 0) continue;

        const prop = decl.slice(0, colonIdx).trim().toLowerCase();
        const val = decl.slice(colonIdx + 1).trim();
        if (!/^(?:--[a-z0-9_-]+|[a-z-]+)$/.test(prop) || !val) continue;
        if (prop === 'behavior' || prop === '-moz-binding') continue;

        const normalizedVal = normalizeCssForSecurityCheck(val);
        const normalizedCombined = normalizeCssForSecurityCheck(`${prop}:${val}`);
        if (
            val.includes('<') ||
            val.includes('>') ||
            normalizedVal.includes('<') ||
            normalizedVal.includes('>') ||
            /&lt/i.test(val) ||
            /&lt/i.test(normalizedVal) ||
            hasDangerousCssVector(val) ||
            hasDangerousCssVector(normalizedVal) ||
            hasDangerousCssVector(normalizedCombined)
        ) {
            continue;
        }

        const compactNorm = stripControlAndWhitespace(normalizedVal).toLowerCase();
        if (/url\s*\(/i.test(val) || /url\s*\(/i.test(normalizedVal) || compactNorm.includes('url(')) {
            if (!hasOnlyLocalCssUrlRefs(val) || !hasOnlyLocalCssUrlRefs(normalizedVal)) {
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

function walkCssBlocks(css: string): CssBlock[] {
    const blocks: CssBlock[] = [];
    const len = css.length;
    let i = 0;

    while (i < len) {
        while (i < len && /[\s;}]/.test(css[i])) {
            i += 1;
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
            i += 1;
        }

        if (!hitBrace) {
            // Statement at-rule (e.g., @import / @\69mport ...;) or trailing garbage: drop
            if (i < len && css[i] === ';') i += 1;
            continue;
        }

        const prelude = css.slice(preludeStart, i).trim();
        const bodyStart = i + 1;
        i += 1;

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
                depth += 1;
            } else if (ch === '}') {
                depth -= 1;
                if (depth === 0) break;
            }
            i += 1;
        }

        if (depth === 0) {
            const body = css.slice(bodyStart, i);
            i += 1;
            if (prelude) {
                blocks.push({ prelude, body });
            }
        }
    }

    return blocks;
}

function isSafeCssPrelude(prelude: string): boolean {
    if (!prelude || prelude.includes('\\') || prelude.includes(']]>') || prelude.startsWith('/')) {
        return false;
    }
    const normalized = normalizeCssForSecurityCheck(prelude);
    if (
        prelude.includes('<') ||
        normalized.includes('<') ||
        /&lt/i.test(prelude) ||
        /&lt/i.test(normalized) ||
        /<[a-zA-Z/!?]/.test(prelude) ||
        /<[a-zA-Z/!?]/.test(normalized) ||
        hasDangerousCssVector(prelude) ||
        hasDangerousCssVector(normalized)
    ) {
        return false;
    }
    const compact = stripControlAndWhitespace(normalized).toLowerCase();
    if (/url\s*\(/i.test(prelude) || /url\s*\(/i.test(normalized) || compact.includes('url(')) {
        return false;
    }
    return true;
}

function sanitizeInlineStyleBlock(css: string, depth = 0): string {
    if (!css || depth > 4) return '';
    const trimmed = css.trim();
    if (!trimmed) return '';

    // Fast path for provably clean Mermaid stylesheets (preserves exact formatting)
    if (
        depth === 0 &&
        !css.includes('/*') &&
        !css.includes('\\') &&
        !css.includes('&') &&
        !css.includes('@') &&
        !css.includes('<') &&
        !css.includes('>') &&
        !hasDangerousCssVector(css) &&
        hasOnlyLocalCssUrlRefs(css)
    ) {
        return trimmed;
    }

    const withoutCdata = css.replace(/<!\[CDATA\[/g, '').replace(/\]\]>/g, '');
    // Decode HTML-encoded `&gt;` emitted by DOMPurify <style> serialization back to `>` BEFORE
    // walkCssBlocks so valid CSS child combinators (e.g. `.node > rect`) are never split on `;`.
    // Declarations still reject `<` and `>` inside sanitizeInlineStyleAttr, and preludes reject `<`.
    const decodedCss = decodeHtmlEntitiesForSchemeCheck(
        stripCssCommentsLinear(withoutCdata)
    ).replace(/&gt;/gi, '>');
    const cleaned = stripCssCommentsLinear(decodedCss);
    const blocks = walkCssBlocks(cleaned);
    const safeRules: string[] = [];

    for (let i = 0; i < blocks.length; i += 1) {
        const { prelude, body } = blocks[i];
        if (!isSafeCssPrelude(prelude)) continue;

        if (prelude.startsWith('@')) {
            const atMatch = prelude.match(/^@([a-zA-Z-]+)/);
            const atName = (atMatch?.[1] ?? '').toLowerCase();

            if (atName === 'media' || atName === 'supports' || atName === 'layer') {
                const safeInner = sanitizeInlineStyleBlock(body, depth + 1);
                if (safeInner) {
                    safeRules.push(`${prelude}{${safeInner}}`);
                }
            } else if (atName === 'keyframes' || atName === '-webkit-keyframes') {
                const stopBlocks = walkCssBlocks(body);
                const safeStops: string[] = [];
                for (let s = 0; s < stopBlocks.length; s += 1) {
                    const stopSel = stopBlocks[s].prelude.trim();
                    if (!KEYFRAME_STOP_RE.test(stopSel)) continue;
                    const safeDecls = sanitizeInlineStyleAttr(stopBlocks[s].body);
                    if (safeDecls) {
                        safeStops.push(`${stopSel}{${safeDecls}}`);
                    }
                }
                if (safeStops.length > 0) {
                    safeRules.push(`${prelude}{${safeStops.join('')}}`);
                }
            }
            // Drop @import, @font-face, @charset, @namespace, and unknown at-rules
            continue;
        }

        const safeBody = sanitizeInlineStyleAttr(body);
        if (safeBody) {
            safeRules.push(`${prelude}{${safeBody}}`);
        }
    }

    return safeRules.join('');
}

function localTagNameLower(rawTag: string): string {
    const colonIdx = rawTag.lastIndexOf(':');
    return (colonIdx >= 0 ? rawTag.slice(colonIdx + 1) : rawTag).toLowerCase();
}

function isAllowedSvgFallbackTag(rawTag: string): boolean {
    if (!VALID_TAG_NAME_RE.test(rawTag)) return false;
    const lower = rawTag.toLowerCase();
    const normalized = lower.startsWith('svg:') ? lower.slice(4) : lower;
    if (normalized.includes(':')) return false;
    return (
        ALLOWED_SVG_FALLBACK_TAGS.has(normalized) &&
        !FORBIDDEN_FALLBACK_TAGS_LOWER.has(normalized)
    );
}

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
        while (afterDashes < len && input[afterDashes] === '-') afterDashes += 1;
        if (afterDashes >= len) return len;
        if (input[afterDashes] === '>') return afterDashes + 1;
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
    attrs: ScannedHtml5Attr[];
    isSelfClosing: boolean;
    endIdx: number;
}

/**
 * Strictly O(N) WHATWG HTML5 (§13.2.5.32–§13.2.5.40) opening-tag & attribute scanner.
 * Stray quotes inside attribute names (e.g. `title="a"b" onload="alert(1)"`) remain in
 * attribute-name state per HTML5 rather than toggling a naive balanced-quote regex, so
 * subsequent attributes (`onload`, `href`, `x:href`, `style`) are always tokenized & inspected.
 */
function scanHtml5OpenTag(input: string, ltIdx: number): ScannedHtml5Tag | null {
    const len = input.length;
    if (ltIdx + 1 >= len || !/[a-zA-Z]/.test(input[ltIdx + 1])) return null;

    // WHATWG HTML5 §13.2.5.8 (Tag name state): consumes until ASCII whitespace, `/`, `>`, or EOF.
    // Malformed tag names (e.g. `<rect<1 ...>`, `<rect\u00a0 ...>`, `<scr<script>`) are kept intact
    // here so callers can drop the entire malformed tag span via `!VALID_TAG_NAME_RE.test(open.rawTag)`.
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
    const localLower = localTagNameLower(rawTag);

    const attrs: ScannedHtml5Attr[] = [];
    let j = nameEnd;

    while (j < len) {
        // BEFORE_ATTR_NAME
        while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;
        if (j >= len) {
            return {
                found: false,
                rawTag,
                localTagLower: localLower,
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
                localTagLower: localLower,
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
                    localTagLower: localLower,
                    attrs,
                    isSelfClosing: true,
                    endIdx: j + 1,
                };
            }
            // HTML5 §13.2.5.40: stray `/` inside opening tag is ignored before next attribute name
            j += 1;
            continue;
        }

        // ATTR_NAME (§13.2.5.33): stops ONLY at HTML5 ASCII whitespace, `/`, `>`, `=`, or EOF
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

        // AFTER_ATTR_NAME
        while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;

        if (j < len && input[j] === '=') {
            j += 1;
            while (j < len && HTML5_ASCII_WS_RE.test(input[j])) j += 1;
            if (j >= len) {
                return {
                    found: false,
                    rawTag,
                    localTagLower: localLower,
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
                        localTagLower: localLower,
                        attrs,
                        isSelfClosing: false,
                        endIdx: len,
                    };
                }
                const value = input.slice(valStart, j);
                j += 1; // consume closing quote; next char re-enters BEFORE_ATTR_NAME
                attrs.push({ name: attrName, hasValue: true, value, quote });
            } else if (input[j] === '>') {
                attrs.push({ name: attrName, hasValue: true, value: '', quote: '' });
                return {
                    found: true,
                    rawTag,
                    localTagLower: localLower,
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
        localTagLower: localLower,
        attrs,
        isSelfClosing: false,
        endIdx: len,
    };
}

/**
 * Drops HTML comments (`<!--...-->`), CDATA sections (`<![CDATA[...]]>`),
 * HTML5 bogus comments (`<!...>`), processing instructions (`<?...>`),
 * and malformed closing tags (`</` followed by non-ASCII-alpha or EOF)
 * per WHATWG HTML5 §13.2.5.41–50 & XML.
 * Returns the next index to continue from (or `len` fail-closed on unclosed tokens),
 * or `-1` if `input[i]` is not one of these special tokens.
 */
function skipAndDropSpecialMarkupToken(
    input: string,
    i: number,
    seenSvgOpen: boolean
): number {
    const len = input.length;
    if (i >= len || input[i] !== '<') return -1;

    // 1. HTML comment: `<!-- ... -->` (drop completely; unclosed drops fail-closed to EOF)
    if (input.startsWith('<!--', i)) {
        return findHtmlCommentEnd(input, i);
    }

    // 2. CDATA section: `<![CDATA[ ... ]]>` (case-sensitive per HTML5 §13.2.5.42 & XML)
    if (input.startsWith('<![CDATA[', i)) {
        if (seenSvgOpen) {
            const cdataEnd = input.indexOf(']]>', i + 9);
            return cdataEnd === -1 ? len : cdataEnd + 3;
        }
        // Outside SVG foreign content, HTML5 parses `<![CDATA[` as a bogus comment ending at first `>`
        const gt = input.indexOf('>', i + 9);
        return gt === -1 ? len : gt + 1;
    }

    // 3. Any other `<!...>` (`<!DOCTYPE`, `<!ENTITY`, `<!foo`, `<![cdata[`, `<!>`):
    //    HTML5 §13.2.5.41 bogus comment ending at the FIRST `>` or EOF fail-closed
    if (i + 1 < len && input[i + 1] === '!') {
        const gt = input.indexOf('>', i + 2);
        return gt === -1 ? len : gt + 1;
    }

    // 4. Processing instruction / bogus comment `<?...>` (`<?xml ...?>`, `<?foo <!--x>`):
    //    HTML5 §13.2.5.41 bogus comment ending at the FIRST `>` or EOF fail-closed
    if (i + 1 < len && input[i + 1] === '?') {
        const gt = input.indexOf('>', i + 2);
        return gt === -1 ? len : gt + 1;
    }

    // 5. Malformed closing tag `</` NOT followed by ASCII alpha (`</123 <!--x>`, `</ ...>`, `</>` or EOF):
    //    HTML5 §13.2.5.41 bogus comment ending at the FIRST `>` or EOF fail-closed
    if (i + 1 < len && input[i + 1] === '/') {
        if (i + 2 >= len) return len;
        if (!/[a-zA-Z]/.test(input[i + 2])) {
            const gt = input.indexOf('>', i + 2);
            return gt === -1 ? len : gt + 1;
        }
    }

    return -1;
}

interface ScannedHtml5CloseTag {
    found: boolean;
    rawTag: string;
    localTagLower: string;
    endIdx: number;
}

/**
 * Strictly O(N) WHATWG HTML5 §13.2.5.7–§13.2.5.40 closing-tag scanner (`</tagName ...>`).
 * Stops tag-name scanning ONLY at HTML5 ASCII whitespace, `/`, `>`, or EOF, then scans any
 * trailing attribute-like syntax using HTML5 attribute states to find the true closing `>`.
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

        // Attribute name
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

function stripForbiddenTagsHtml5(input: string): string {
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
                FORBIDDEN_FALLBACK_TAGS_LOWER.has(close.localTagLower) ||
                !isAllowedSvgFallbackTag(close.rawTag)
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
                        FORBIDDEN_FALLBACK_TAGS_LOWER.has(innerOpen.localTagLower) &&
                        !innerOpen.isSelfClosing &&
                        !VOID_FORBIDDEN_FALLBACK_TAGS_LOWER.has(innerOpen.localTagLower)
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
            if (FORBIDDEN_FALLBACK_TAGS_LOWER.has(open.localTagLower)) {
                if (
                    open.isSelfClosing ||
                    VOID_FORBIDDEN_FALLBACK_TAGS_LOWER.has(open.localTagLower)
                ) {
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
                if (seenSvgOpen && isAllowedSvgFallbackTag(open.rawTag)) {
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
        i += 1;
    }

    return out;
}

function sanitizeStyleBlocksHtml5(input: string): string {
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
                close.localTagLower === 'style' ||
                !isAllowedSvgFallbackTag(close.rawTag)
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
                if (!closeSpan) break;

                if (seenSvgOpen && isAllowedSvgFallbackTag(open.rawTag)) {
                    const body = input.slice(open.endIdx + 1, closeSpan.start);
                    const cleanedCss = sanitizeInlineStyleBlock(body);
                    if (cleanedCss) {
                        const openHeader = input.slice(i, open.endIdx + 1);
                        out += `${openHeader}${cleanedCss}</${open.rawTag}>`;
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
        i += 1;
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
                close.localTagLower === 'desc' ||
                !isAllowedSvgFallbackTag(close.rawTag)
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
                if (!closeSpan) break;
                if (seenSvgOpen && isAllowedSvgFallbackTag(open.rawTag)) {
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
                if (seenSvgOpen && isAllowedSvgFallbackTag(open.rawTag)) {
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
        i += 1;
    }

    return out;
}

function escapeAttrVal(val: string): string {
    return val.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function sanitizeTagAttributes(svg: string): string {
    const len = svg.length;
    let out = '';
    let i = 0;
    let seenSvgOpen = false;

    while (i < len) {
        if (svg[i] !== '<') {
            const nextLt = svg.indexOf('<', i);
            const end = nextLt === -1 ? len : nextLt;
            out += svg.slice(i, end);
            i = end;
            continue;
        }

        const specialNext = skipAndDropSpecialMarkupToken(svg, i, seenSvgOpen);
        if (specialNext !== -1) {
            i = specialNext;
            continue;
        }

        const close = scanHtml5CloseTag(svg, i);
        if (close) {
            if (!close.found) {
                break;
            }
            if (isAllowedSvgFallbackTag(close.rawTag)) {
                out += `</${close.rawTag}>`;
            }
            i = close.endIdx + 1;
            continue;
        }

        const open = scanHtml5OpenTag(svg, i);
        if (!open) {
            out += svg[i];
            i += 1;
            continue;
        }

        if (!open.found) {
            // Unclosed opening tag at EOF: drop fail-closed
            break;
        }

        if (!isAllowedSvgFallbackTag(open.rawTag)) {
            // Drop malformed tags (`<rect<1>`, `<rect\u00a0>`) and non-SVG HTML tags (`<p>`, `<div>`, `<img>`, etc.)
            i = open.endIdx + 1;
            continue;
        }

        if (open.localTagLower === 'svg') {
            seenSvgOpen = true;
        }

        let styleCloseSpan: { start: number; end: number } | null = null;
        if (open.localTagLower === 'style') {
            if (open.isSelfClosing) {
                i = open.endIdx + 1;
                continue;
            }
            styleCloseSpan = findMatchingClosingTagSpan(
                svg,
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
            (open.localTagLower === 'title' || open.localTagLower === 'desc') &&
            (open.isSelfClosing || !seenSvgOpen)
        ) {
            if (open.isSelfClosing) {
                i = open.endIdx + 1;
                continue;
            }
            const closeSpan = findMatchingClosingTagSpan(
                svg,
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
        let modified = false;

        for (let a = 0; a < open.attrs.length; a += 1) {
            const attr = open.attrs[a];
            const name = attr.name;

            // Drop malformed attribute names (including stray-quote breakout names like `b"` or `b'`)
            if (!VALID_ATTR_NAME_RE.test(name)) {
                modified = true;
                continue;
            }

            const lower = name.toLowerCase();
            if (/^on/i.test(lower) || lower === 'formaction') {
                modified = true;
                continue;
            }

            if (
                lower === 'href' ||
                lower === 'xlink:href' ||
                lower.endsWith(':href') ||
                lower === 'src' ||
                lower === 'action'
            ) {
                if (isDangerousSvgUri(attr.value)) {
                    modified = true;
                    continue;
                }
                if (attr.quote !== '"' || attr.value.includes('<') || attr.value.includes('>')) {
                    modified = true;
                }
                safeAttrs.push(`${name}="${escapeAttrVal(attr.value)}"`);
                continue;
            }

            if (lower === 'style') {
                const cleanedStyle = sanitizeInlineStyleAttr(attr.value);
                if (!cleanedStyle) {
                    modified = true;
                    continue;
                }
                if (
                    cleanedStyle !== attr.value ||
                    attr.quote !== '"' ||
                    cleanedStyle.includes('<') ||
                    cleanedStyle.includes('>')
                ) {
                    modified = true;
                }
                safeAttrs.push(`style="${escapeAttrVal(cleanedStyle)}"`);
                continue;
            }

            if (URL_PAINT_ATTRS.has(lower)) {
                if (!isSafeSvgPaintAttrValue(attr.value)) {
                    modified = true;
                    continue;
                }
            }

            if (attr.hasValue) {
                if (attr.quote !== '"' || attr.value.includes('<') || attr.value.includes('>')) {
                    modified = true;
                }
                safeAttrs.push(`${name}="${escapeAttrVal(attr.value)}"`);
            } else {
                safeAttrs.push(name);
            }
        }

        if (!modified) {
            out += svg.slice(i, open.endIdx + 1);
        } else {
            const joined = safeAttrs.length > 0 ? ` ${safeAttrs.join(' ')}` : '';
            out += `<${open.rawTag}${joined}${open.isSelfClosing ? '/>' : '>'}`;
        }
        i = open.endIdx + 1;

        // Skip verbatim past sanitized <style> bodies so CSS text is never misread as HTML tags
        if (styleCloseSpan) {
            out += `${svg.slice(i, styleCloseSpan.start)}</${open.rawTag}>`;
            i = styleCloseSpan.end;
        }
    }

    return out;
}

function resolveBrowserPurify(): DOMPurifyInstance | null {
    if (typeof window === 'undefined') return null;

    const cached = isolatedMermaidPurifiers.get(window);
    if (cached) return cached;

    if (typeof DOMPurify === 'function') {
        const instance = DOMPurify(window as unknown as WindowLike);
        if (instance && instance.isSupported && typeof instance.sanitize === 'function') {
            instance.addHook('uponSanitizeElement', (node) => {
                if ((node.nodeName || '').toLowerCase() === 'style') {
                    const cleaned = sanitizeInlineStyleBlock(node.textContent ?? '');
                    if (!cleaned) {
                        node.textContent = '';
                        node.parentNode?.removeChild(node);
                    } else {
                        node.textContent = cleaned;
                    }
                }
            });

            instance.addHook('uponSanitizeAttribute', (_node, data) => {
                const attrLower = (data.attrName || '').toLowerCase();
                if (/^on/i.test(attrLower) || attrLower === 'formaction') {
                    data.keepAttr = false;
                    return;
                }
                if (
                    attrLower === 'href' ||
                    attrLower === 'xlink:href' ||
                    attrLower.endsWith(':href') ||
                    attrLower === 'src' ||
                    attrLower === 'action'
                ) {
                    if (isDangerousSvgUri(data.attrValue || '')) {
                        data.keepAttr = false;
                    }
                    return;
                }
                if (attrLower === 'style') {
                    const cleaned = sanitizeInlineStyleAttr(data.attrValue || '');
                    if (!cleaned) {
                        data.keepAttr = false;
                    } else {
                        data.attrValue = cleaned;
                    }
                    return;
                }
                if (URL_PAINT_ATTRS.has(attrLower)) {
                    if (!isSafeSvgPaintAttrValue(data.attrValue || '')) {
                        data.keepAttr = false;
                    }
                }
            });

            isolatedMermaidPurifiers.set(window, instance);
            return instance;
        }
    }

    if (typeof DOMPurify?.sanitize === 'function' && DOMPurify.isSupported) {
        return DOMPurify;
    }

    return null;
}

export function stripDangerousSvgFallback(svg: string): string {
    if (!svg || typeof svg !== 'string') return '';
    let current = svg.split('\0').join('');
    const MAX_PASSES = 8;
    let converged = false;

    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
        let next = current;
        next = stripForbiddenTagsHtml5(next);
        next = sanitizeStyleBlocksHtml5(next);
        next = sanitizeTitleDescBlocksHtml5(next);
        next = sanitizeTagAttributes(next);

        if (next === current) {
            converged = true;
            break;
        }
        current = next;
    }

    return converged ? current.trim() : '';
}

export function sanitizeMermaidSvg(dirtySvg: string): string {
    if (!dirtySvg || typeof dirtySvg !== 'string') return '';
    const purify = resolveBrowserPurify();
    const clean = purify
        ? sanitizeTagAttributes(
              sanitizeTitleDescBlocksHtml5(
                  sanitizeStyleBlocksHtml5(String(purify.sanitize(dirtySvg, MERMAID_SVG_PURIFY_CONFIG)))
              )
          )
        : stripDangerousSvgFallback(dirtySvg);

    return clean.trim();
}

export interface PngExportLayout {
    effectiveScale: number;
    totalW: number;
    totalH: number;
    drawX: number;
    drawY: number;
    drawW: number;
    drawH: number;
}

export function computePngExportLayout(
    width: number,
    height: number,
    pngScale: number,
    padding = 24,
    maxDim = 8192
): PngExportLayout {
    const safeW = Number.isFinite(width) && width > 0 ? width : 800;
    const safeH = Number.isFinite(height) && height > 0 ? height : 500;
    const safeScale = Number.isFinite(pngScale) && pngScale > 0 ? pngScale : 1;
    const safePad = Number.isFinite(padding) && padding >= 0 ? padding : 0;
    const safeMax = Number.isFinite(maxDim) && maxDim >= 1 ? maxDim : 8192;

    const baseW = safeW + safePad * 2;
    const baseH = safeH + safePad * 2;
    const effectiveScale = Math.min(safeScale, safeMax / Math.max(baseW, baseH));
    const totalW = Math.max(1, Math.min(safeMax, Math.ceil(baseW * effectiveScale)));
    const totalH = Math.max(1, Math.min(safeMax, Math.ceil(baseH * effectiveScale)));

    return {
        effectiveScale,
        totalW,
        totalH,
        drawX: safePad * effectiveScale,
        drawY: safePad * effectiveScale,
        drawW: safeW * effectiveScale,
        drawH: safeH * effectiveScale,
    };
}

function parseViewBoxDimensions(svg: string): { width: number; height: number } | null {
    const match = svg.match(/\bviewBox\s*=\s*["']\s*([-\d.]+)[,\s]+([-\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)\s*["']/i);
    if (!match) return null;
    const w = Number(match[3]);
    const h = Number(match[4]);
    if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
        return { width: Math.ceil(w), height: Math.ceil(h) };
    }
    return null;
}

export function prepareSvgForExport(
    sanitizedSvg: string,
    fallbackWidth?: number,
    fallbackHeight?: number
): { svg: string; width: number; height: number } {
    const safeSvg = sanitizeMermaidSvg(sanitizedSvg);
    const vb = parseViewBoxDimensions(safeSvg);

    const width = Math.max(
        1,
        Math.ceil(
            (typeof fallbackWidth === 'number' && Number.isFinite(fallbackWidth) && fallbackWidth > 0
                ? fallbackWidth
                : vb?.width) ?? 800
        )
    );
    const height = Math.max(
        1,
        Math.ceil(
            (typeof fallbackHeight === 'number' && Number.isFinite(fallbackHeight) && fallbackHeight > 0
                ? fallbackHeight
                : vb?.height) ?? 500
        )
    );

    const updated = safeSvg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
        let nextAttrs = attrs
            .replace(/\swidth\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
            .replace(/\sheight\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
        if (!/\bxmlns\s*=/i.test(nextAttrs)) {
            nextAttrs = ` xmlns="http://www.w3.org/2000/svg"${nextAttrs}`;
        }
        return `<svg${nextAttrs} width="${width}" height="${height}">`;
    });

    return { svg: updated, width, height };
}

export function formatMermaidErrorAr(err: unknown): MermaidErrorDiagnostic {
    const raw =
        err instanceof Error
            ? err.message
            : typeof err === 'string'
                ? err
                : 'تعذر تحليل مخطط Mermaid';

    let line: number | null = null;
    let column: number | null = null;

    const lineColMatch = raw.match(/line\s+(\d+)(?:,\s*column\s+(\d+))?/i);
    if (lineColMatch) {
        line = Number(lineColMatch[1]);
        if (lineColMatch[2]) {
            column = Number(lineColMatch[2]);
        }
    }

    const loc =
        line !== null
            ? column !== null
                ? ` (السطر ${line}، العمود ${column})`
                : ` (السطر ${line})`
            : '';

    return {
        titleAr: `خطأ في صياغة مخطط Mermaid${loc}`,
        detail: raw,
        line,
        column,
    };
}
