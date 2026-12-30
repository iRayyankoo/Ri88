import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import * as XLSX from 'xlsx';

export const LOCAL_E2E_SESSION_SECRET =
  process.env.RI88_SESSION_SECRET ||
  'ri88-local-e2e-session-secret-0123456789abcdef';

export const LEGACY_DEPRECATED_DOMAIN = ['ri88', 'info'].join('.');

export const SECRET_TEXT_TOKEN = 'CONFIDENTIAL_SECRET_9942';
export const SECRET_TEXT_NORM_RECT = {
  x1: 0.12,
  y1: 0.28,
  x2: 0.88,
  y2: 0.44,
} as const;
export const OCR_EXPECTED_TEXT = 'HELLO 2026';
export const FORBIDDEN_PERSONAL_NAME = ['ريان', 'الضحيان'].join(' ');
export const FORBIDDEN_PERSONAL_NAME_AR_ALT = ['ريان', 'الدحيان'].join(' ');
export const FORBIDDEN_PERSONAL_NAME_EN = ['Rayyan', 'Al-Duhayyan'].join(' ');
export const FORBIDDEN_PERSONAL_NAME_VARIANTS: readonly string[] = [
  FORBIDDEN_PERSONAL_NAME,
  FORBIDDEN_PERSONAL_NAME_AR_ALT,
  FORBIDDEN_PERSONAL_NAME_EN,
] as const;

export const NEW_PDF_SLUGS: readonly string[] = [
  'pdf-sign',
  'pdf-annotate',
  'pdf-header-footer',
  'pdf-protect',
  'pdf-unlock',
  'pdf-redact',
  'pdf-metadata',
  'pdf-ocr',
  'pdf-to-word',
  'md-html-to-pdf',
  'pdf-compare',
  'pdf-nup',
  'pdf-extract-images',
  'pdf-forms',
  'pdf-bookmarks',
] as const;

export const PDF_STUDIO_SLUGS: readonly string[] = [
  'pdf-merge',
  'pdf-split',
  'pdf-compress',
  'pdf-to-img',
  'img-to-pdf',
  'pdf-page-num',
  'pdf-rotate',
  'pdf-watermark',
  'pdf-rem',
  'pdf-ord',
  'pdf-crop',
  'pdf-extract-text',
  ...NEW_PDF_SLUGS,
] as const;

export interface NewV3ToolDef {
  readonly slug: string;
  readonly studioHub: 'saudi' | 'images' | 'dev';
}

export const NEW_V3_TOOLS: readonly NewV3ToolDef[] = [
  // Saudi & Business (5) -> /tools/saudi
  { slug: 'cv-builder', studioHub: 'saudi' },
  { slug: 'saudi-quote-receipt', studioHub: 'saudi' },
  { slug: 'saudi-car-lease', studioHub: 'saudi' },
  { slug: 'saudi-inheritance', studioHub: 'saudi' },
  { slug: 'saudi-pdpl-policy', studioHub: 'saudi' },
  // Images, Design & Media (7) -> /tools/images
  { slug: 'img-bg-remove', studioHub: 'images' },
  { slug: 'img-mockup', studioHub: 'images' },
  { slug: 'img-watermark', studioHub: 'images' },
  { slug: 'img-collage', studioHub: 'images' },
  { slug: 'svg-optimizer', studioHub: 'images' },
  { slug: 'audio-trimmer', studioHub: 'images' },
  { slug: 'video-to-gif', studioHub: 'images' },
  // Developer & AI (3) -> /tools/dev
  { slug: 'ai-token-calc', studioHub: 'dev' },
  { slug: 'dev-yaml-ts', studioHub: 'dev' },
  { slug: 'dev-mermaid', studioHub: 'dev' },
] as const;

export const NEW_V3_SLUGS: readonly string[] = NEW_V3_TOOLS.map((t) => t.slug);

export interface HubStudioDef {
  readonly hub: 'pdf' | 'saudi' | 'images' | 'finance' | 'dev';
  readonly bentoHub: 'pdf' | 'saudi' | 'design' | 'finance' | 'dev';
  readonly route: string;
  readonly testId: string;
  readonly expectedToolCount: number;
  readonly sampleSlugs: readonly string[];
  readonly searchQuery: string;
  readonly expectedMatchSlug: string;
}

export const HUB_STUDIO_DEFS: readonly HubStudioDef[] = [
  {
    hub: 'pdf',
    bentoHub: 'pdf',
    route: '/tools/pdf',
    testId: 'pdf-studio-hub',
    expectedToolCount: 25,
    sampleSlugs: ['pdf-merge', 'pdf-sign', 'pdf-protect', 'pdf-redact', 'pdf-ocr'],
    searchQuery: 'توقيع',
    expectedMatchSlug: 'pdf-sign',
  },
  {
    hub: 'saudi',
    bentoHub: 'saudi',
    route: '/tools/saudi',
    testId: 'saudi-studio-hub',
    expectedToolCount: 16,
    sampleSlugs: [
      'saudi-zatca-qr',
      'saudi-eos',
      'cv-builder',
      'saudi-quote-receipt',
      'saudi-car-lease',
      'saudi-inheritance',
      'saudi-pdpl-policy',
      'bus-margin',
    ],
    searchQuery: 'ميراث',
    expectedMatchSlug: 'saudi-inheritance',
  },
  {
    hub: 'images',
    bentoHub: 'design',
    route: '/tools/images',
    testId: 'images-studio-hub',
    expectedToolCount: 26,
    sampleSlugs: [
      'img-compress',
      'img-bg-remove',
      'img-mockup',
      'img-watermark',
      'img-collage',
      'svg-optimizer',
      'audio-trimmer',
      'video-to-gif',
    ],
    searchQuery: 'كولاج',
    expectedMatchSlug: 'img-collage',
  },
  {
    hub: 'finance',
    bentoHub: 'finance',
    route: '/tools/finance',
    testId: 'finance-studio-hub',
    expectedToolCount: 32,
    sampleSlugs: [
      'net-salary',
      'vat-calc',
      'zakat',
      'saudi-mortgage',
      'loan-calc',
      'fin-fire',
      'health-bmi',
    ],
    searchQuery: 'زكاة',
    expectedMatchSlug: 'zakat',
  },
  {
    hub: 'dev',
    bentoHub: 'dev',
    route: '/tools/dev',
    testId: 'dev-studio-hub',
    expectedToolCount: 18,
    sampleSlugs: ['dev-json', 'dev-regex', 'ai-token-calc', 'dev-yaml-ts', 'dev-mermaid'],
    searchQuery: 'YAML',
    expectedMatchSlug: 'dev-yaml-ts',
  },
] as const;

export const NEW_HUB_STUDIO_ROUTES: readonly string[] = [
  '/tools/saudi',
  '/tools/images',
  '/tools/finance',
  '/tools/dev',
] as const;

export const HUB_STUDIO_ROUTES: readonly string[] = [
  '/tools/pdf',
  ...NEW_HUB_STUDIO_ROUTES,
] as const;

export const TOP_10_CALCULATOR_SLUGS: readonly string[] = [
  'saudi-eos',
  'net-salary',
  'zakat',
  'saudi-mortgage',
  'saudi-car-lease',
  'loan-calc',
  'finance-compound',
  'vat-calc',
  'saudi-vacation',
  'fin-fire',
] as const;

export const SURVIVING_SLUGS: readonly string[] = [
  // saudi (13)
  'saudi-zatca-qr',
  'saudi-eos',
  'prod-inv',
  'prod-iban',
  'saudi-tafqeet',
  'saudi-vacation',
  'saudi-events',
  'saudi-rett',
  'cv-builder',
  'saudi-quote-receipt',
  'saudi-car-lease',
  'saudi-inheritance',
  'saudi-pdpl-policy',
  // finance (21)
  'vat-calc',
  'zakat',
  'fin-gold-zakat',
  'finance-stock-zakat',
  'loan-calc',
  'net-salary',
  'saudi-mortgage',
  'savings',
  'finance-budget',
  'finance-compound',
  'finance-freelance',
  'finance-subs',
  'finance-roi',
  'fin-discount',
  'finance-breakeven',
  'finance-runway',
  'fin-comm',
  'fin-salary-hour',
  'fin-fire',
  'fin-compare-offers',
  'fin-trip-cost',
  // pdf (25)
  'pdf-merge',
  'pdf-split',
  'pdf-compress',
  'pdf-to-img',
  'img-to-pdf',
  'pdf-page-num',
  'pdf-rotate',
  'pdf-watermark',
  'pdf-rem',
  'pdf-ord',
  'pdf-crop',
  'pdf-extract-text',
  'pdf-sign',
  'pdf-annotate',
  'pdf-header-footer',
  'pdf-protect',
  'pdf-unlock',
  'pdf-redact',
  'pdf-metadata',
  'pdf-ocr',
  'pdf-to-word',
  'md-html-to-pdf',
  'pdf-compare',
  'pdf-nup',
  'pdf-extract-images',
  'pdf-forms',
  'pdf-bookmarks',
  // business (3)
  'bus-margin',
  'bus-markup',
  'bus-cagr',
  // time (8)
  'hijri',
  'diff',
  'timer',
  'timezone',
  'time-age',
  'time-add',
  'life-moon',
  'life-year',
  // health (11)
  'health-bmi',
  'health-bmr',
  'health-water',
  'health-sleep',
  'health-macros',
  'life-habits',
  'health-breath',
  'life-fasting',
  'life-pregnancy',
  'health-bodyfat',
  'health-ideal',
  // education (2)
  'edu-gpa',
  'edu-grade',
  // gaming (3)
  'game-picker',
  'game-dice',
  'game-coin',
  // image (13)
  'img-compress',
  'img-resize',
  'img-webp',
  'img-social',
  'img-border',
  'img-meta',
  'img-crop',
  'img-filter',
  'img-meme',
  'img-bg-remove',
  'img-mockup',
  'img-watermark',
  'img-collage',
  // media (4)
  'media-rec',
  'media-screen-rec',
  'audio-trimmer',
  'video-to-gif',
  // design (9)
  'design-contrast',
  'design-palette',
  'design-gradient',
  'design-shadow',
  'design-glass',
  'design-blob',
  'design-ratio',
  'design-anim',
  'svg-optimizer',
  // text (10)
  'cleaner',
  'text-dia',
  'adobe-fix',
  'utm',
  'text-punc',
  'social-fancy',
  'case',
  'hashtag',
  'text-link',
  'text-lorem',
  // content (6)
  'text-readtime',
  'social-sizes',
  'text-thread',
  'content-seo',
  'content-headline',
  'content-faq',
  // developer (18)
  'dev-json',
  'dev-sql',
  'dev-regex',
  'dev-jwt',
  'dev-hash',
  'dev-base64',
  'dev-url',
  'dev-diff',
  'dev-json-csv',
  'dev-cron',
  'dev-meta',
  'dev-colors',
  'dev-unix',
  'dev-screen',
  'tech-base64-img',
  'ai-token-calc',
  'dev-yaml-ts',
  'dev-mermaid',
  // productivity (13)
  'qr',
  'password',
  'prod-wa-link',
  'unit',
  'prod-pomodoro',
  'life-bill',
  'prod-reaction',
  'prod-morse',
  'prod-bases',
  'prod-list',
  'life-recipe',
  'fin-contract-gen',
  'prod-reading-plan',
] as const;

export const FIFTEEN_CATEGORY_REPRESENTATIVES: readonly { category: string; slug: string }[] = [
  { category: 'saudi', slug: 'saudi-zatca-qr' },
  { category: 'finance', slug: 'vat-calc' },
  { category: 'pdf', slug: 'pdf-merge' },
  { category: 'business', slug: 'bus-margin' },
  { category: 'time', slug: 'hijri' },
  { category: 'health', slug: 'health-bmi' },
  { category: 'education', slug: 'edu-gpa' },
  { category: 'gaming', slug: 'game-dice' },
  { category: 'image', slug: 'img-compress' },
  { category: 'media', slug: 'media-rec' },
  { category: 'design', slug: 'design-contrast' },
  { category: 'text', slug: 'cleaner' },
  { category: 'content', slug: 'text-readtime' },
  { category: 'developer', slug: 'dev-json' },
  { category: 'productivity', slug: 'qr' },
] as const;

export const PURGED_MOCK_SLUGS: readonly string[] = [
  'non-existent-mock-tool',
  'ai-text',
  'ai-image',
  'speed',
  'sport-football',
  'pdf-extract-imgs',
  'currency',
  'fin-crypto',
  'text-translate',
  'img-bg',
  'dev-docker',
  'tech-ua-parser',
] as const;

export async function createSyntheticPdfBuffer(
  pageCount: number,
  prefix = 'Ri88 Synthetic Document'
): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 1; i <= pageCount; i += 1) {
    const page = doc.addPage([595, 842]);
    page.drawText(`${prefix} - Page ${i} of ${pageCount} (Local Client-Side E2E Test)`, {
      x: 50,
      y: 760,
      size: 16,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
  }
  const bytes = await doc.save();
  return Buffer.from(bytes);
}

export async function inspectPdfBuffer(buf: Buffer): Promise<{
  header: string;
  pageCount: number;
  rotations: number[];
  byteLength: number;
}> {
  const header = buf.subarray(0, 5).toString('ascii');
  const doc = await PDFDocument.load(buf);
  return {
    header,
    pageCount: doc.getPageCount(),
    rotations: doc.getPages().map((p) => ((p.getRotation().angle % 360) + 360) % 360),
    byteLength: buf.byteLength,
  };
}

export function createCorruptPdfBuffer(): Buffer {
  return Buffer.from('NOT_A_VALID_PDF_BINARY_PAYLOAD_RI88_CORRUPT', 'utf8');
}

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function createSyntheticPngBuffer(width = 160, height = 100): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * stride;
    raw[rowOff] = 0;
    for (let x = 0; x < width; x += 1) {
      const px = rowOff + 1 + x * 4;
      const right = x >= width / 2;
      const bottom = y >= height / 2;
      const [r, g, b] =
        !right && !bottom
          ? [13, 148, 136]
          : right && !bottom
            ? [37, 99, 235]
            : !right && bottom
              ? [245, 158, 11]
              : [220, 38, 38];
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function createSyntheticXlsxBuffer(): Buffer {
  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet([
    { الاسم: 'ريان', المدينة: 'الرياض', المبلغ: 1500 },
    { الاسم: 'سارة', المدينة: 'جدة', المبلغ: 2300 },
  ]);
  const ws2 = XLSX.utils.json_to_sheet([
    { المنتج: 'اشتراك سنوي', السعر: 499 },
  ]);
  XLSX.utils.book_append_sheet(wb, ws1, 'العملاء');
  XLSX.utils.book_append_sheet(wb, ws2, 'المنتجات');
  return Buffer.from(XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' }));
}

export interface ZatcaTlvField {
  tag: number;
  byteLength: number;
  value: string;
}

export function decodeZatcaTlvSpec(base64: string): Map<number, ZatcaTlvField> {
  const trimmed = base64.trim();
  if (!trimmed || !/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed) || trimmed.length % 4 === 1) {
    throw new Error('Malformed ZATCA TLV: invalid or empty base64 input');
  }
  const bytes = Buffer.from(trimmed, 'base64');
  if (bytes.length === 0) {
    throw new Error('Malformed ZATCA TLV: empty payload');
  }
  const fields = new Map<number, ZatcaTlvField>();
  let offset = 0;
  while (offset + 2 <= bytes.length) {
    const tag = bytes[offset];
    const len = bytes[offset + 1];
    offset += 2;
    if (offset + len > bytes.length) {
      throw new Error(`Malformed ZATCA TLV: tag ${tag} length ${len} exceeds buffer`);
    }
    const valBytes = bytes.subarray(offset, offset + len);
    offset += len;
    fields.set(tag, {
      tag,
      byteLength: len,
      value: valBytes.toString('utf8'),
    });
  }
  if (offset !== bytes.length) {
    throw new Error(
      `Malformed ZATCA TLV: ${bytes.length - offset} trailing unconsumed byte(s) at offset ${offset}`
    );
  }
  return fields;
}

export function createUnsignedJwt(
  payload: Record<string, unknown>,
  header: Record<string, unknown> = { alg: 'HS256', typ: 'JWT' }
): string {
  const h = Buffer.from(JSON.stringify(header), 'utf8').toString('base64url');
  const p = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${h}.${p}.ri88_e2e_test_signature`;
}

export function encodeUtf8Base64(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64');
}

export function normalizeDigits(input: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  const easternArabic = '۰۱۲۳۴۵۶۷۸۹';
  let out = '';
  for (const ch of input) {
    const idx1 = arabicIndic.indexOf(ch);
    if (idx1 !== -1) {
      out += String(idx1);
      continue;
    }
    const idx2 = easternArabic.indexOf(ch);
    if (idx2 !== -1) {
      out += String(idx2);
      continue;
    }
    out += ch;
  }
  return out.replace(/[٬,]/g, '').replace(/٫/g, '.');
}

export function mintOwnerSessionToken(
  secret = LOCAL_E2E_SESSION_SECRET,
  overrides: { exp?: number; iat?: number; ep?: number } = {}
): string {
  const now = Date.now();
  const payload = {
    sub: 'ri88-owner',
    iat: overrides.iat ?? now,
    exp: overrides.exp ?? now + 3_600_000,
    ep: overrides.ep ?? 1,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sigB64 = crypto
    .createHmac('sha256', secret)
    .update(payloadB64)
    .digest('base64url');
  return `${payloadB64}.${sigB64}`;
}

// ---------------------------------------------------------------------------
// Ri88 PDF Studio Fixture Builders & Binary Verifiers (Pure Node + pdf-lib + pdfjs-dist)
// ---------------------------------------------------------------------------

type PdfJsLegacyModule = typeof import('pdfjs-dist/legacy/build/pdf.js');
let cachedPdfJs: PdfJsLegacyModule | null = null;

async function loadPdfJsNode(): Promise<PdfJsLegacyModule> {
  if (!cachedPdfJs) {
    const mod = await import('pdfjs-dist/legacy/build/pdf.js');
    const maybeDefault = (mod as unknown as { default?: PdfJsLegacyModule }).default;
    cachedPdfJs = typeof mod.getDocument === 'function' ? mod : (maybeDefault ?? mod);
  }
  return cachedPdfJs;
}

export interface PdfJsExtractedResult {
  pageCount: number;
  pages: string[];
  fullText: string;
  permissions: number[] | null;
  info: Record<string, unknown>;
  hasXmpMetadata: boolean;
}

export async function extractPdfWithPdfJs(
  buf: Buffer | Uint8Array,
  password?: string
): Promise<PdfJsExtractedResult> {
  const pdfjs = await loadPdfJsNode();
  const task = pdfjs.getDocument({
    data: new Uint8Array(buf),
    password,
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });
  try {
    const doc = await task.promise;
    try {
      const pages: string[] = [];
      for (let i = 1; i <= doc.numPages; i += 1) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        pages.push(pageText);
      }
      const [permissions, meta] = await Promise.all([doc.getPermissions(), doc.getMetadata()]);
      return {
        pageCount: doc.numPages,
        pages,
        fullText: pages.join('\n'),
        permissions,
        info: (meta.info as Record<string, unknown>) ?? {},
        hasXmpMetadata: Boolean(meta.metadata),
      };
    } finally {
      await doc.destroy();
    }
  } finally {
    await task.destroy().catch(() => {});
  }
}

export interface PasswordErrorCheck {
  rejected: boolean;
  errorName: string | null;
  errorCode: number | null; // 1 = NEED_PASSWORD, 2 = INCORRECT_PASSWORD
}

async function checkPdfPasswordRejection(
  buf: Buffer | Uint8Array,
  password?: string
): Promise<PasswordErrorCheck> {
  const pdfjs = await loadPdfJsNode();
  const task = pdfjs.getDocument({
    data: new Uint8Array(buf),
    password,
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });
  try {
    const doc = await task.promise;
    await doc.destroy();
    return { rejected: false, errorName: null, errorCode: null };
  } catch (err: unknown) {
    const rec = err as { name?: unknown; code?: unknown };
    return {
      rejected: true,
      errorName: typeof rec?.name === 'string' ? rec.name : null,
      errorCode: typeof rec?.code === 'number' ? rec.code : null,
    };
  } finally {
    await task.destroy().catch(() => {});
  }
}

export async function verifyPdfPasswordProtection(
  buf: Buffer | Uint8Array,
  correctPassword: string,
  wrongPassword = '__WRONG_RI88_PASSWORD__'
): Promise<{
  hasEncryptMarker: boolean;
  withoutPassword: PasswordErrorCheck;
  withWrongPassword: PasswordErrorCheck;
  withCorrectPassword: PdfJsExtractedResult;
}> {
  const raw = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const withoutPassword = await checkPdfPasswordRejection(raw);
  const withWrongPassword = await checkPdfPasswordRejection(raw, wrongPassword);
  const withCorrectPassword = await extractPdfWithPdfJs(raw, correctPassword);
  return {
    hasEncryptMarker: raw.includes('/Encrypt'),
    withoutPassword,
    withWrongPassword,
    withCorrectPassword,
  };
}

export async function inspectPdfMetadataViaPdfLib(buf: Buffer): Promise<{
  title: string | undefined;
  author: string | undefined;
  subject: string | undefined;
  keywords: string | undefined;
  creator: string | undefined;
  producer: string | undefined;
  hasCreationDate: boolean;
  hasModificationDate: boolean;
  hasXmpMetadata: boolean;
  pageCount: number;
}> {
  const doc = await PDFDocument.load(buf, { updateMetadata: false });
  return {
    title: doc.getTitle(),
    author: doc.getAuthor(),
    subject: doc.getSubject(),
    keywords: doc.getKeywords(),
    creator: doc.getCreator(),
    producer: doc.getProducer(),
    hasCreationDate: Boolean(doc.getCreationDate()),
    hasModificationDate: Boolean(doc.getModificationDate()),
    hasXmpMetadata: doc.catalog.has(PDFName.of('Metadata')),
    pageCount: doc.getPageCount(),
  };
}

export function parseZipEntries(buf: Buffer): Map<string, Buffer> {
  if (buf.length < 22) {
    throw new Error('Invalid ZIP: buffer smaller than 22-byte EOCD minimum');
  }
  const minPos = Math.max(0, buf.length - 65557);
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= minPos; i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      const commentLen = buf.readUInt16LE(i + 20);
      if (i + 22 + commentLen === buf.length) {
        eocdOffset = i;
        break;
      }
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP: End of Central Directory (EOCD) signature not found');
  }
  const totalEntries = buf.readUInt16LE(eocdOffset + 10);
  const cdSize = buf.readUInt32LE(eocdOffset + 12);
  const cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const cdEnd = cdOffset + cdSize;
  if (cdEnd > eocdOffset) {
    throw new Error('Invalid ZIP: Central Directory extends past EOCD');
  }

  const entries = new Map<string, Buffer>();
  let offset = cdOffset;
  for (let i = 0; i < totalEntries; i += 1) {
    if (offset + 46 > cdEnd || buf.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error(`Invalid ZIP: bad Central Directory header at offset ${offset}`);
    }
    const method = buf.readUInt16LE(offset + 10);
    const expectedCrc = buf.readUInt32LE(offset + 16);
    const compressedSize = buf.readUInt32LE(offset + 20);
    const uncompressedSize = buf.readUInt32LE(offset + 24);
    const nameLen = buf.readUInt16LE(offset + 28);
    const extraLen = buf.readUInt16LE(offset + 30);
    const commentLen = buf.readUInt16LE(offset + 32);
    const localHeaderOffset = buf.readUInt32LE(offset + 42);
    const nextOffset = offset + 46 + nameLen + extraLen + commentLen;
    if (nextOffset > cdEnd) {
      throw new Error(
        `Invalid ZIP: Central Directory entry exceeds cdSize at offset ${offset} (${nextOffset} > ${cdEnd})`
      );
    }
    const name = buf.subarray(offset + 46, offset + 46 + nameLen).toString('utf8');
    offset = nextOffset;

    if (localHeaderOffset + 30 > cdOffset || buf.readUInt32LE(localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Invalid ZIP: bad Local File Header for "${name}"`);
    }
    const localNameLen = buf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compressedSize > cdOffset) {
      throw new Error(`Invalid ZIP: truncated data for "${name}"`);
    }
    const compressed = buf.subarray(dataStart, dataStart + compressedSize);
    const data =
      method === 0
        ? Buffer.from(compressed)
        : method === 8
          ? zlib.inflateRawSync(compressed)
          : (() => {
              throw new Error(`Unsupported ZIP compression method ${method} for "${name}"`);
            })();
    if (data.length !== uncompressedSize) {
      throw new Error(
        `ZIP size mismatch for "${name}": expected ${uncompressedSize}, got ${data.length}`
      );
    }
    const actualCrc = crc32(data);
    if (actualCrc !== expectedCrc) {
      throw new Error(
        `ZIP CRC-32 mismatch for "${name}": expected 0x${expectedCrc.toString(16).padStart(8, '0')}, got 0x${actualCrc.toString(16).padStart(8, '0')}`
      );
    }
    entries.set(name, data);
  }
  if (offset !== cdEnd) {
    throw new Error(
      `Invalid ZIP: Central Directory ended at offset ${offset}, expected ${cdEnd}`
    );
  }
  return entries;
}

export interface DocxInspectionResult {
  entries: Map<string, Buffer>;
  entryNames: string[];
  documentXml: string;
  hasContentTypes: boolean;
  hasRels: boolean;
  hasBidi: boolean;
  hasRtl: boolean;
  hasDrawingImage: boolean;
  mediaFiles: string[];
}

function hasEnabledOoxmlFlag(xml: string, tag: string): boolean {
  const re = new RegExp(`<${tag}(?:\\s([^>]*)|\\s*\\/?)>`, 'gi');
  for (const match of xml.matchAll(re)) {
    const attrs = match[1] ?? '';
    const valMatch = /(?:^|\s)(?:w:)?val\s*=\s*["']([^"']*)["']/i.exec(attrs);
    if (!valMatch) {
      return true;
    }
    const val = valMatch[1].trim().toLowerCase();
    if (val === '1' || val === 'true' || val === 'on') {
      return true;
    }
  }
  return false;
}

export function inspectDocxBuffer(buf: Buffer): DocxInspectionResult {
  const entries = parseZipEntries(buf);
  const entryNames = Array.from(entries.keys());
  const docEntry = entries.get('word/document.xml');
  if (!docEntry) {
    throw new Error(`Invalid DOCX: missing word/document.xml (found: ${entryNames.join(', ')})`);
  }
  const documentXml = docEntry.toString('utf8');
  return {
    entries,
    entryNames,
    documentXml,
    hasContentTypes: entries.has('[Content_Types].xml'),
    hasRels: entries.has('_rels/.rels'),
    hasBidi: hasEnabledOoxmlFlag(documentXml, 'w:bidi'),
    hasRtl: hasEnabledOoxmlFlag(documentXml, 'w:rtl'),
    hasDrawingImage: /<w:drawing\b|<a:blip\b/i.test(documentXml),
    mediaFiles: entryNames.filter((n) => n.startsWith('word/media/') && !n.endsWith('/')),
  };
}

/**
 * Creates a 2-page PDF with `SECRET_TEXT_TOKEN` centered in `SECRET_TEXT_NORM_RECT` on Page 1
 * and untouched vector text `PUBLIC_PAGE_2_UNTOUCHED` on Page 2.
 */
export async function createSecretRedactionPdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const page1 = doc.addPage([595, 842]);
  page1.drawText('PUBLIC_HEADER_RI88', {
    x: 60,
    y: 770,
    size: 16,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });
  page1.drawText(SECRET_TEXT_TOKEN, {
    x: 120,
    y: 540,
    size: 20,
    font: bold,
    color: rgb(0.05, 0.05, 0.05),
  });

  const page2 = doc.addPage([595, 842]);
  page2.drawText('PUBLIC_PAGE_2_UNTOUCHED', {
    x: 60,
    y: 700,
    size: 18,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });

  return Buffer.from(await doc.save());
}

export interface MetadataRichPdfOverrides {
  title?: string;
  author?: string;
  subject?: string;
  keywords?: string[];
  creator?: string;
  producer?: string;
  creationDate?: Date;
  modificationDate?: Date;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Creates a 2-page PDF populated with all 8 Info Dictionary fields AND an XMP `/Metadata` stream.
 */
export async function createMetadataRichPdfBuffer(
  overrides: MetadataRichPdfOverrides = {}
): Promise<Buffer> {
  const title = overrides.title ?? 'Ri88 Confidential Spec 2026';
  const author = overrides.author ?? 'Ri88 QA Auditor';
  const subject = overrides.subject ?? 'Metadata Scrubbing Verification';
  const keywords = overrides.keywords ?? ['ri88', 'metadata', 'privacy'];
  const creator = overrides.creator ?? 'Ri88 Synthetic Creator';
  const producer = overrides.producer ?? 'Ri88 Synthetic Producer';
  const creationDate = overrides.creationDate ?? new Date('2026-01-15T09:00:00Z');
  const modificationDate = overrides.modificationDate ?? new Date('2026-02-20T14:30:00Z');

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (let i = 1; i <= 2; i += 1) {
    const page = doc.addPage([595, 842]);
    page.drawText(`Ri88 Metadata Fixture - Page ${i}`, {
      x: 60,
      y: 750,
      size: 16,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
  }

  doc.setTitle(title);
  doc.setAuthor(author);
  doc.setSubject(subject);
  doc.setKeywords(keywords);
  doc.setCreator(creator);
  doc.setProducer(producer);
  doc.setCreationDate(creationDate);
  doc.setModificationDate(modificationDate);

  const xmpXml = [
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/">',
    `      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(title)}</rdf:li></rdf:Alt></dc:title>`,
    `      <dc:creator><rdf:Seq><rdf:li>${escapeXml(author)}</rdf:li></rdf:Seq></dc:creator>`,
    `      <dc:description><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(subject)}</rdf:li></rdf:Alt></dc:description>`,
    `      <xmp:CreatorTool>${escapeXml(creator)}</xmp:CreatorTool>`,
    '    </rdf:Description>',
    '  </rdf:RDF>',
    '</x:xmpmeta>',
    '<?xpacket end="w"?>',
  ].join('\n');

  const xmpStream = doc.context.stream(Buffer.from(xmpXml, 'utf8'), {
    Type: 'Metadata',
    Subtype: 'XML',
  });
  const xmpRef = doc.context.register(xmpStream);
  doc.catalog.set(PDFName.of('Metadata'), xmpRef);

  return Buffer.from(await doc.save({ updateFieldAppearances: false }));
}

/**
 * Pure-TS spec-compliant Baseline JFIF RGB JPEG builder (zero native dependencies).
 */
export function createSyntheticJpegBuffer(width = 128, height = 96): Buffer {
  const bytes: number[] = [];
  const pushU16 = (val: number): void => {
    bytes.push((val >>> 8) & 0xff, val & 0xff);
  };

  // SOI
  bytes.push(0xff, 0xd8);

  // APP0 (JFIF 1.01)
  bytes.push(
    0xff,
    0xe0,
    0x00,
    0x10,
    0x4a,
    0x46,
    0x49,
    0x46,
    0x00,
    0x01,
    0x01,
    0x00,
    0x00,
    0x01,
    0x00,
    0x01,
    0x00,
    0x00
  );

  // DQT (Table 0, 8-bit precision, uniform 16)
  bytes.push(0xff, 0xdb, 0x00, 0x43, 0x00);
  for (let i = 0; i < 64; i += 1) {
    bytes.push(16);
  }

  // SOF0 (Baseline DCT, 8-bit, 3 components 1x1 sampling)
  bytes.push(0xff, 0xc0, 0x00, 0x11, 0x08);
  pushU16(height);
  pushU16(width);
  bytes.push(
    0x03,
    0x01,
    0x11,
    0x00, // Y: id=1, 1x1, qt=0
    0x02,
    0x11,
    0x00, // Cb: id=2, 1x1, qt=0
    0x03,
    0x11,
    0x00 // Cr: id=3, 1x1, qt=0
  );

  // DHT DC Table 0: 0->00 (len2), 1->01 (len2), 2->100 (len3), 3->101 (len3)
  bytes.push(
    0xff,
    0xc4,
    0x00,
    0x17,
    0x00,
    0,
    2,
    2,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0x00,
    0x01,
    0x02,
    0x03
  );

  // DHT AC Table 0: 0x00 (EOB)->00 (len2), 0x01->01 (len2)
  bytes.push(
    0xff,
    0xc4,
    0x00,
    0x15,
    0x10,
    0,
    2,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0,
    0x00,
    0x01
  );

  // SOS (3 components using DC0/AC0)
  bytes.push(
    0xff,
    0xda,
    0x00,
    0x0c,
    0x03,
    0x01,
    0x00,
    0x02,
    0x00,
    0x03,
    0x00,
    0x00,
    0x3f,
    0x00
  );

  // Bit writer with JPEG 0xFF byte stuffing
  let bitBuf = 0;
  let bitCount = 0;
  const writeBits = (code: number, len: number): void => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bitBuf = (bitBuf << 1) | ((code >>> i) & 1);
      bitCount += 1;
      if (bitCount === 8) {
        bytes.push(bitBuf);
        if (bitBuf === 0xff) {
          bytes.push(0x00);
        }
        bitBuf = 0;
        bitCount = 0;
      }
    }
  };

  const mcuCount = Math.ceil(width / 8) * Math.ceil(height / 8);
  for (let mcu = 0; mcu < mcuCount; mcu += 1) {
    if (mcu === 0) {
      // Y: DC diff = +2 (cat 2 -> code 100, bits 10), AC EOB -> 00
      writeBits(0b100, 3);
      writeBits(0b10, 2);
      writeBits(0b00, 2);
      // Cb: DC diff = -2 (cat 2 -> code 100, bits 01), AC EOB -> 00
      writeBits(0b100, 3);
      writeBits(0b01, 2);
      writeBits(0b00, 2);
      // Cr: DC diff = +1 (cat 1 -> code 01, bits 1), AC EOB -> 00
      writeBits(0b01, 2);
      writeBits(0b1, 1);
      writeBits(0b00, 2);
    } else {
      // Y, Cb, Cr: DC diff = 0 (code 00), AC EOB (code 00)
      writeBits(0b0000, 4);
      writeBits(0b0000, 4);
      writeBits(0b0000, 4);
    }
  }

  if (bitCount > 0) {
    const pad = 8 - bitCount;
    writeBits((1 << pad) - 1, pad);
  }

  // EOI
  bytes.push(0xff, 0xd9);
  return Buffer.from(bytes);
}

/**
 * Creates a 2-page PDF embedding a real DCTDecode JPEG on Page 1 and a real PNG on Page 2.
 */
export async function createEmbeddedImagesPdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  const jpg = createSyntheticJpegBuffer(128, 96);
  const png = createSyntheticPngBuffer(160, 100);

  // Wrap in `new Uint8Array(buf)` to avoid pdf-lib JpegEmbedder pooled-Buffer byteOffset bug
  const embeddedJpg = await doc.embedJpg(new Uint8Array(jpg));
  const embeddedPng = await doc.embedPng(new Uint8Array(png));

  const page1 = doc.addPage([595, 842]);
  page1.drawImage(embeddedJpg, { x: 80, y: 520, width: 256, height: 192 });

  const page2 = doc.addPage([595, 842]);
  page2.drawImage(embeddedPng, { x: 80, y: 520, width: 320, height: 200 });

  return Buffer.from(await doc.save());
}

/**
 * Creates a pair of 2-page PDFs differing on Page 1 (both visually and textually) plus an identical copy.
 */
export async function createComparePdfPair(): Promise<{
  pdfA: Buffer;
  pdfB: Buffer;
  pdfACopy: Buffer;
}> {
  const build = async (version: 'A' | 'B'): Promise<Buffer> => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);

    const p1 = doc.addPage([595, 842]);
    p1.drawText(
      version === 'A'
        ? 'Document Version Alpha - Contract Clause 100'
        : 'Document Version Beta - Contract Clause 250',
      { x: 50, y: 740, size: 18, font, color: rgb(0.1, 0.1, 0.1) }
    );
    p1.drawText('Common Shared Paragraph Line', {
      x: 50,
      y: 680,
      size: 14,
      font,
      color: rgb(0.15, 0.15, 0.15),
    });
    p1.drawRectangle({
      x: 50,
      y: 480,
      width: 220,
      height: 140,
      color: version === 'A' ? rgb(0.1, 0.35, 0.85) : rgb(0.85, 0.15, 0.15),
    });

    const p2 = doc.addPage([595, 842]);
    p2.drawText('Page 2 Identical Baseline Content', {
      x: 50,
      y: 740,
      size: 16,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });

    return Buffer.from(await doc.save());
  };

  const pdfA = await build('A');
  const pdfB = await build('B');
  return { pdfA, pdfB, pdfACopy: Buffer.from(pdfA) };
}

const OCR_GLYPHS_7X9: Readonly<Record<string, readonly string[]>> = {
  H: [
    '1000001',
    '1000001',
    '1000001',
    '1000001',
    '1111111',
    '1000001',
    '1000001',
    '1000001',
    '1000001',
  ],
  E: [
    '1111111',
    '1000000',
    '1000000',
    '1000000',
    '1111110',
    '1000000',
    '1000000',
    '1000000',
    '1111111',
  ],
  L: [
    '1000000',
    '1000000',
    '1000000',
    '1000000',
    '1000000',
    '1000000',
    '1000000',
    '1000000',
    '1111111',
  ],
  O: [
    '0111110',
    '1100011',
    '1000001',
    '1000001',
    '1000001',
    '1000001',
    '1000001',
    '1100011',
    '0111110',
  ],
  ' ': [
    '0000000',
    '0000000',
    '0000000',
    '0000000',
    '0000000',
    '0000000',
    '0000000',
    '0000000',
    '0000000',
  ],
  '2': [
    '0111110',
    '1100011',
    '0000001',
    '0000010',
    '0001100',
    '0011000',
    '0110000',
    '1100000',
    '1111111',
  ],
  '0': [
    '0111110',
    '1100011',
    '1000001',
    '1000001',
    '1000001',
    '1000001',
    '1000001',
    '1100011',
    '0111110',
  ],
  '6': [
    '0111110',
    '1100000',
    '1000000',
    '1111110',
    '1100011',
    '1000001',
    '1000001',
    '1100011',
    '0111110',
  ],
};

function createOcrGrayscalePng(text: string): Buffer {
  const scale = 8;
  const glyphW = 7;
  const glyphH = 9;
  const gap = 2;
  const marginX = 88;
  const marginY = 120;

  const chars = Array.from(text);
  const gridW = chars.length * glyphW + Math.max(0, chars.length - 1) * gap;
  const width = gridW * scale + marginX * 2;
  const height = glyphH * scale + marginY * 2;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 0; // grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width;
  const raw = Buffer.alloc(stride * height, 255);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0; // PNG filter type 0
  }

  for (let ci = 0; ci < chars.length; ci += 1) {
    const ch = chars[ci];
    const pattern = OCR_GLYPHS_7X9[ch] ?? OCR_GLYPHS_7X9[' '];
    const originX = marginX + ci * (glyphW + gap) * scale;
    for (let gy = 0; gy < glyphH; gy += 1) {
      const row = pattern[gy];
      for (let gx = 0; gx < glyphW; gx += 1) {
        if (row[gx] !== '1') continue;
        for (let sy = 0; sy < scale; sy += 1) {
          const py = marginY + gy * scale + sy;
          const rowStart = py * stride + 1 + originX + gx * scale;
          raw.fill(0, rowStart, rowStart + scale);
        }
      }
    }
  }

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Creates a 1-page scanned image-only A4 PDF rendering `OCR_EXPECTED_TEXT` ("HELLO 2026")
 * in a crisp 880x312 high-contrast grayscale PNG with 0 PDF vector text objects.
 */
export async function createScannedOcrPdfBuffer(): Promise<Buffer> {
  const png = createOcrGrayscalePng(OCR_EXPECTED_TEXT);
  const doc = await PDFDocument.create();
  const embedded = await doc.embedPng(new Uint8Array(png));
  const page = doc.addPage([595, 842]);
  const targetWidth = 515;
  const targetHeight = (embedded.height / embedded.width) * targetWidth;
  page.drawImage(embedded, {
    x: 40,
    y: 520,
    width: targetWidth,
    height: targetHeight,
  });
  return Buffer.from(await doc.save());
}

// ---------------------------------------------------------------------------
// Tier 5 Adversarial PDF Studio Fixture Builders & Stream Verifiers (Pure Node)
// ---------------------------------------------------------------------------

export async function collectAllPdfStreamText(buf: Buffer | Uint8Array): Promise<string> {
  const raw = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
  const chunks: string[] = [raw.toString('latin1')];
  const doc = await PDFDocument.load(raw, { updateMetadata: false, ignoreEncryption: true });
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const rawBytes = obj.getContents();
    chunks.push(Buffer.from(rawBytes).toString('latin1'));
    try {
      chunks.push(zlib.inflateSync(rawBytes).toString('latin1'));
    } catch {
      // Not FlateDecode or raw binary image stream
    }
  }
  return chunks.join('\n');
}

export async function createRotatedRedactionPdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);

  const p1 = doc.addPage([595, 842]);
  p1.setRotation(degrees(90));
  p1.drawText('ROT90_SECRET_ALPHA_771', {
    x: 260,
    y: 260,
    size: 20,
    font,
    color: rgb(0.05, 0.05, 0.05),
    rotate: degrees(90),
  });

  const p2 = doc.addPage([595, 842]);
  p2.setRotation(degrees(180));
  p2.drawText('ROT180_PUBLIC_KEEP_882', {
    x: 420,
    y: 420,
    size: 20,
    font,
    color: rgb(0.05, 0.05, 0.05),
    rotate: degrees(180),
  });

  const p3 = doc.addPage([595, 842]);
  p3.setRotation(degrees(270));
  p3.drawText('ROT270_SECRET_OMEGA_993', {
    x: 260,
    y: 520,
    size: 20,
    font,
    color: rgb(0.05, 0.05, 0.05),
    rotate: degrees(270),
  });

  return Buffer.from(await doc.save());
}

export async function createDeepXmpMetadataPdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('Ri88 Deep XMP Metadata Body Keep', {
    x: 60,
    y: 760,
    size: 16,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });

  doc.setTitle('Initial Secret Title');
  doc.setAuthor('Initial QA Author');
  doc.setSubject('Initial Subject');
  doc.setKeywords(['initial', 'secret']);
  doc.setCreator('Initial Creator');
  doc.setProducer('Initial Producer');
  doc.setCreationDate(new Date('2026-01-10T08:00:00Z'));
  doc.setModificationDate(new Date('2026-02-10T10:00:00Z'));

  // 1. Catalog XMP
  const catalogXmp = doc.context.stream(
    Buffer.from(
      '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">CATALOG_XMP_SECRET_112</x:xmpmeta><?xpacket end="w"?>',
      'utf8'
    ),
    { Type: 'Metadata', Subtype: 'XML' }
  );
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(catalogXmp));

  // 2. Ancestor /Pages XMP
  const ancestorXmp = doc.context.stream(
    Buffer.from(
      '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">ANCESTOR_PAGES_XMP_SECRET_551</x:xmpmeta><?xpacket end="w"?>',
      'utf8'
    ),
    { Type: 'Metadata', Subtype: 'XML' }
  );
  const pagesRoot = doc.catalog.lookupMaybe(PDFName.of('Pages'), PDFDict);
  pagesRoot?.set(PDFName.of('Metadata'), doc.context.register(ancestorXmp));

  // 3. Embedded PNG Image XObject /Metadata (EXIF/GPS XMP)
  const png = createSyntheticPngBuffer(64, 64);
  const embeddedPng = await doc.embedPng(new Uint8Array(png));
  page.drawImage(embeddedPng, { x: 60, y: 580, width: 64, height: 64 });
  const imgObj = doc.context.lookup(embeddedPng.ref);
  if (imgObj && 'dict' in imgObj) {
    const imgXmp = doc.context.stream(
      Buffer.from(
        '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">IMAGE_XOBJECT_GPS_SECRET</x:xmpmeta><?xpacket end="w"?>',
        'utf8'
      ),
      { Type: 'Metadata', Subtype: 'XML' }
    );
    (imgObj as { dict: PDFDict }).dict.set(PDFName.of('Metadata'), doc.context.register(imgXmp));
  }

  return Buffer.from(await doc.save({ updateFieldAppearances: false }));
}

export async function createWordEdgeCasePdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);

  // Page 1: XML special chars
  const p1 = doc.addPage([595, 842]);
  p1.drawText('Clause <1> & "Terms" \'A\' > 0 - Mixed', {
    x: 50,
    y: 740,
    size: 16,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });

  // Page 2: Completely blank page (no /Contents)
  doc.addPage([595, 842]);

  // Page 3: Rotated 90 deg landscape
  const p3 = doc.addPage([595, 842]);
  p3.setRotation(degrees(90));
  p3.drawText('Landscape Page 3', {
    x: 300,
    y: 300,
    size: 18,
    font,
    color: rgb(0.1, 0.1, 0.1),
    rotate: degrees(90),
  });

  return Buffer.from(await doc.save());
}

export async function createRotatedMultiPagePdfBuffer(
  rotations: number[],
  prefix = 'Ri88 Rotated Page'
): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < rotations.length; i += 1) {
    const page = doc.addPage([595, 842]);
    const angle = rotations[i] ?? 0;
    if (angle !== 0) {
      page.setRotation(degrees(angle));
    }
    page.drawText(`${prefix} ${i + 1} (Rotate ${angle})`, {
      x: 80,
      y: 700,
      size: 16,
      font,
      color: rgb(0.1, 0.1, 0.1),
    });
  }
  return Buffer.from(await doc.save());
}

export async function createHybridOcrPdfBuffer(customScannedPng?: Buffer): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);

  // Page 1: Native digital vector text (>= 30 chars)
  const p1 = doc.addPage([595, 842]);
  p1.drawText('RI88_HYBRID_NATIVE_VECTOR_2026 — Native Digital Text Page 1', {
    x: 50,
    y: 740,
    size: 15,
    font,
    color: rgb(0.1, 0.1, 0.1),
  });

  // Page 2: Scanned image-only page ("HELLO 2026")
  const png = customScannedPng ?? createOcrGrayscalePng(OCR_EXPECTED_TEXT);
  const embedded = await doc.embedPng(new Uint8Array(png));
  const p2 = doc.addPage([595, 842]);
  const targetWidth = 515;
  const targetHeight = (embedded.height / embedded.width) * targetWidth;
  p2.drawImage(embedded, {
    x: 40,
    y: 520,
    width: targetWidth,
    height: targetHeight,
  });

  return Buffer.from(await doc.save());
}

export async function createMismatchedComparePdfPair(): Promise<{
  docA: Buffer;
  docB: Buffer;
  blankA: Buffer;
  blankB: Buffer;
}> {
  const a = await PDFDocument.create({ updateMetadata: false });
  const fontA = await a.embedFont(StandardFonts.Helvetica);
  const pa1 = a.addPage([595, 842]); // Portrait 1-page
  pa1.drawText('Portrait Document A — Page 1 Original', {
    x: 50,
    y: 740,
    size: 16,
    font: fontA,
    color: rgb(0.1, 0.2, 0.7),
  });

  const b = await PDFDocument.create({ updateMetadata: false });
  const fontB = await b.embedFont(StandardFonts.Helvetica);
  const pb1 = b.addPage([842, 595]); // Landscape Page 1
  pb1.drawText('Landscape Document B — Page 1 Modified', {
    x: 50,
    y: 500,
    size: 16,
    font: fontB,
    color: rgb(0.8, 0.1, 0.1),
  });
  b.addPage([842, 595]); // Landscape Page 2 completely blank
  const pb3 = b.addPage([842, 595]); // Landscape Page 3 content
  pb3.drawText('Landscape Document B — Page 3 Extra', {
    x: 50,
    y: 500,
    size: 16,
    font: fontB,
    color: rgb(0.1, 0.5, 0.2),
  });

  const blank1 = await PDFDocument.create({ updateMetadata: false });
  blank1.addPage([595, 842]);
  const blank2 = await PDFDocument.create({ updateMetadata: false });
  blank2.addPage([595, 842]);

  return {
    docA: Buffer.from(await a.save()),
    docB: Buffer.from(await b.save()),
    blankA: Buffer.from(await blank1.save()),
    blankB: Buffer.from(await blank2.save()),
  };
}

export async function createSharedXObjectImagesPdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  const jpg = createSyntheticJpegBuffer(128, 96);
  const png = createSyntheticPngBuffer(160, 100);

  const embeddedJpg1 = await doc.embedJpg(new Uint8Array(jpg));
  const embeddedJpgDup = await doc.embedJpg(new Uint8Array(jpg));
  const embeddedPng = await doc.embedPng(new Uint8Array(png));

  // Page 1: draw shared JPEG + shared PNG + duplicate JPEG (3 draw calls)
  const p1 = doc.addPage([595, 842]);
  p1.drawImage(embeddedJpg1, { x: 40, y: 600, width: 160, height: 120 });
  p1.drawImage(embeddedPng, { x: 240, y: 600, width: 160, height: 100 });
  p1.drawImage(embeddedJpgDup, { x: 40, y: 420, width: 160, height: 120 });

  // Page 2: reuse shared JPEG + shared PNG (2 more draw calls -> 5 total, exact 2 unique images)
  const p2 = doc.addPage([595, 842]);
  p2.drawImage(embeddedJpg1, { x: 60, y: 580, width: 160, height: 120 });
  p2.drawImage(embeddedPng, { x: 260, y: 580, width: 160, height: 100 });

  return Buffer.from(await doc.save());
}

// ============================================================================
// Ri88 Tools 3.0 — Pure-Node Synthetic Media/Image/SVG Builders & Verifiers
// ============================================================================

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function encodeRgbaPngBuffer(width: number, height: number, rgba: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // None filter
    const srcStart = y * width * 4;
    raw.set(rgba.subarray(srcStart, srcStart + width * 4), rowOff + 1);
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    PNG_SIGNATURE,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Generates an 8-bit RGBA PNG with a uniform solid chroma background border
 * and a sharply contrasting centered foreground subject + inner accent block.
 */
export function createChromaSubjectPngBuffer(
  width = 160,
  height = 160,
  options: {
    bgRgb?: [number, number, number];
    subjectRgb?: [number, number, number];
    innerRgb?: [number, number, number];
  } = {}
): Buffer {
  const [bgR, bgG, bgB] = options.bgRgb ?? [0, 230, 64];
  const [subR, subG, subB] = options.subjectRgb ?? [30, 64, 175];
  const [inR, inG, inB] = options.innerRgb ?? [220, 38, 38];

  const rgba = new Uint8Array(width * height * 4);
  const subX0 = Math.floor(width * 0.3);
  const subX1 = Math.ceil(width * 0.7);
  const subY0 = Math.floor(height * 0.3);
  const subY1 = Math.ceil(height * 0.7);
  const inX0 = Math.floor(width * 0.42);
  const inX1 = Math.ceil(width * 0.58);
  const inY0 = Math.floor(height * 0.42);
  const inY1 = Math.ceil(height * 0.58);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const inInner = x >= inX0 && x < inX1 && y >= inY0 && y < inY1;
      const inSubject = x >= subX0 && x < subX1 && y >= subY0 && y < subY1;
      if (inInner) {
        rgba[idx] = inR;
        rgba[idx + 1] = inG;
        rgba[idx + 2] = inB;
        rgba[idx + 3] = 255;
      } else if (inSubject) {
        rgba[idx] = subR;
        rgba[idx + 1] = subG;
        rgba[idx + 2] = subB;
        rgba[idx + 3] = 255;
      } else {
        rgba[idx] = bgR;
        rgba[idx + 1] = bgG;
        rgba[idx + 2] = bgB;
        rgba[idx + 3] = 255;
      }
    }
  }
  return encodeRgbaPngBuffer(width, height, rgba);
}

/**
 * Generates an 8-bit RGBA PNG with a transparent outer border (alpha = 0)
 * and an opaque centered emblem (alpha = 255) for logo watermark and alpha tests.
 */
export function createTransparentLogoPngBuffer(width = 96, height = 48): Buffer {
  const rgba = new Uint8Array(width * height * 4);
  const x0 = Math.floor(width * 0.25);
  const x1 = Math.ceil(width * 0.75);
  const y0 = Math.floor(height * 0.25);
  const y1 = Math.ceil(height * 0.75);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      if (x >= x0 && x < x1 && y >= y0 && y < y1) {
        rgba[idx] = 13;
        rgba[idx + 1] = 148;
        rgba[idx + 2] = 136;
        rgba[idx + 3] = 255;
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }
  return encodeRgbaPngBuffer(width, height, rgba);
}

/**
 * Generates a canonical 44-byte RIFF/WAVE PCM16 LE sine wave audio buffer.
 */
export function createSyntheticWavBuffer(
  options: {
    durationSec?: number;
    sampleRate?: number;
    frequencyHz?: number;
    channels?: 1 | 2;
    amplitude?: number;
  } = {}
): Buffer {
  const durationSec = options.durationSec ?? 1.0;
  const sampleRate = options.sampleRate ?? 22050;
  const frequencyHz = options.frequencyHz ?? 440;
  const channels = options.channels ?? 1;
  const amplitude = options.amplitude ?? 0.5;

  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const sampleFrames = Math.max(1, Math.round(durationSec * sampleRate));
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = sampleFrames * blockAlign;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0, 4, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 4, 'ascii');
  buf.write('fmt ', 12, 4, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(byteRate, 28);
  buf.writeUInt16LE(blockAlign, 32);
  buf.writeUInt16LE(bitsPerSample, 34);
  buf.write('data', 36, 4, 'ascii');
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < sampleFrames; i += 1) {
    const sample = Math.max(
      -32768,
      Math.min(
        32767,
        Math.round(Math.sin((2 * Math.PI * frequencyHz * i) / sampleRate) * 32767 * amplitude)
      )
    );
    for (let ch = 0; ch < channels; ch += 1) {
      buf.writeInt16LE(sample, offset);
      offset += 2;
    }
  }
  return buf;
}

export function createCorruptAudioBuffer(): Buffer {
  return Buffer.from('NOT_A_VALID_AUDIO_STREAM_RI88_CORRUPT_HEADER_0000', 'utf8');
}

/**
 * Unoptimized SVG combining valid vector geometry with bloated metadata/comments
 * and multiple active XSS attack vectors for sanitizer verification.
 */
export function createSyntheticSvgWithXss(): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!-- Bloated editor metadata comment that an optimizer should strip cleanly -->',
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 120 120" width="120" height="120" onload="window.__xssTriggered=\'svg-onload\'">',
    '  <metadata><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">Bloated SVG Metadata Block</rdf:RDF></metadata>',
    '  <desc>Verbose description block to verify optimization savings</desc>',
    '  <script>window.__xssTriggered="svg-script";alert(1);</script>',
    '  <rect x="10.000000" y="10.000000" width="100.000000" height="100.000000" rx="12.345678" fill="#0d9488" onclick="window.__xssTriggered=\'svg-onclick\'" />',
    '  <circle cx="60.123456" cy="60.123456" r="24.500000" fill="#ffffff" />',
    '  <path d="M 20.0000 20.0000 L 100.0000 100.0000" stroke="#1e40af" stroke-width="4" />',
    '  <a href="javascript:window.__xssTriggered=\'svg-href\'" xlink:href="javascript:window.__xssTriggered=\'svg-xlink\'"><text x="30" y="65">Safe Label</text></a>',
    '  <foreignObject x="0" y="0" width="50" height="50"><img src="x" onerror="window.__xssTriggered=\'svg-fo\'" /></foreignObject>',
    '</svg>',
  ].join('\n');
}

export interface PngVerificationResult {
  validSignature: boolean;
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  hasAlphaChannel: boolean;
  hasIend: boolean;
  byteLength: number;
  totalPixels: number;
  transparentPixelCount: number;
  opaquePixelCount: number;
  cornerAlphas: [number, number, number, number];
  cornerAlphaAvg: number;
  centerAlpha: number;
  uniqueColorSamples: number;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/**
 * Pure-Node PNG binary validator and optional full 5-filter scanline pixel/alpha decoder.
 * Handles multi-IDAT chunks, CRC-32 validation, and PNG filters 0..4 (None/Sub/Up/Average/Paeth).
 */
export function verifyPngBuffer(
  buf: Buffer,
  opts: { inspectPixels?: boolean } = {}
): PngVerificationResult {
  if (buf.length < 33) {
    throw new Error(`PNG buffer too short (${buf.length} bytes)`);
  }
  const validSignature = buf.subarray(0, 8).equals(PNG_SIGNATURE);
  if (!validSignature) {
    throw new Error('Invalid PNG 8-byte signature');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  let hasIhdr = false;
  let hasIend = false;
  let hasTrns = false;
  let plteData: Buffer | null = null;
  let trnsData: Buffer | null = null;
  const idatChunks: Buffer[] = [];

  while (offset + 12 <= buf.length) {
    const chunkLen = buf.readUInt32BE(offset);
    const typeBuf = buf.subarray(offset + 4, offset + 8);
    const type = typeBuf.toString('ascii');
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkLen;
    const crcEnd = dataEnd + 4;
    if (crcEnd > buf.length) {
      throw new Error(`Truncated PNG chunk "${type}" at offset ${offset}`);
    }
    const chunkData = buf.subarray(dataStart, dataEnd);
    const expectedCrc = buf.readUInt32BE(dataEnd);
    const computedCrc = crc32(Buffer.concat([typeBuf, chunkData]));
    if (expectedCrc !== computedCrc) {
      throw new Error(`PNG CRC-32 mismatch in chunk "${type}" at offset ${offset}`);
    }

    if (type === 'IHDR') {
      if (chunkLen !== 13) {
        throw new Error(`Invalid IHDR length: ${chunkLen}`);
      }
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
      interlace = chunkData[12];
      hasIhdr = true;
    } else if (type === 'PLTE') {
      plteData = chunkData;
    } else if (type === 'tRNS') {
      hasTrns = true;
      trnsData = chunkData;
    } else if (type === 'IDAT') {
      idatChunks.push(chunkData);
    } else if (type === 'IEND') {
      hasIend = true;
      break;
    }

    offset = crcEnd;
  }

  if (!hasIhdr || width <= 0 || height <= 0) {
    throw new Error('PNG missing valid IHDR dimensions');
  }
  if (!hasIend) {
    throw new Error('PNG missing IEND chunk');
  }
  if (idatChunks.length === 0) {
    throw new Error('PNG missing IDAT data');
  }

  // Always verify zlib decompression of concatenated IDAT payload even when inspectPixels is false
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));

  const hasAlphaChannel = colorType === 6 || colorType === 4 || hasTrns;
  const totalPixels = width * height;
  let transparentPixelCount = 0;
  let opaquePixelCount = 0;
  let cornerAlphas: [number, number, number, number] = [255, 255, 255, 255];
  let cornerAlphaAvg = 255;
  let centerAlpha = 255;
  let uniqueColorSamples = 0;

  if (opts.inspectPixels) {
    if (bitDepth !== 8 || interlace !== 0) {
      throw new Error(
        `inspectPixels supports 8-bit non-interlaced PNGs (got bitDepth=${bitDepth}, interlace=${interlace})`
      );
    }
    const bppByColorType: Record<number, number> = {
      0: 1, // Grayscale
      2: 3, // RGB
      3: 1, // Indexed
      4: 2, // Grayscale + Alpha
      6: 4, // RGBA
    };
    const bpp = bppByColorType[colorType];
    if (!bpp) {
      throw new Error(`Unsupported PNG colorType=${colorType}`);
    }
    if (colorType === 3 && !plteData) {
      throw new Error('Indexed PNG (colorType=3) missing required PLTE palette chunk');
    }

    const rowBytes = width * bpp;
    const expectedLen = height * (1 + rowBytes);
    if (inflated.length < expectedLen) {
      throw new Error(
        `Inflated PNG data shorter than expected (${inflated.length} < ${expectedLen})`
      );
    }

    const recon = new Uint8Array(height * rowBytes);
    for (let y = 0; y < height; y += 1) {
      const srcRowOff = y * (1 + rowBytes);
      const filterType = inflated[srcRowOff];
      const dstRowOff = y * rowBytes;
      const prevRowOff = (y - 1) * rowBytes;

      for (let i = 0; i < rowBytes; i += 1) {
        const xVal = inflated[srcRowOff + 1 + i];
        const a = i >= bpp ? recon[dstRowOff + i - bpp] : 0;
        const b = y > 0 ? recon[prevRowOff + i] : 0;
        const c = y > 0 && i >= bpp ? recon[prevRowOff + i - bpp] : 0;

        let out = 0;
        if (filterType === 0) {
          out = xVal;
        } else if (filterType === 1) {
          out = (xVal + a) & 0xff;
        } else if (filterType === 2) {
          out = (xVal + b) & 0xff;
        } else if (filterType === 3) {
          out = (xVal + ((a + b) >> 1)) & 0xff;
        } else if (filterType === 4) {
          out = (xVal + paethPredictor(a, b, c)) & 0xff;
        } else {
          throw new Error(`Unsupported PNG scanline filter type ${filterType} at row ${y}`);
        }
        recon[dstRowOff + i] = out;
      }
    }

    const readRgbaAt = (px: number, py: number): [number, number, number, number] => {
      const off = (py * width + px) * bpp;
      if (colorType === 6) {
        return [recon[off], recon[off + 1], recon[off + 2], recon[off + 3]];
      }
      if (colorType === 2) {
        return [recon[off], recon[off + 1], recon[off + 2], 255];
      }
      if (colorType === 4) {
        const g = recon[off];
        return [g, g, g, recon[off + 1]];
      }
      if (colorType === 3 && plteData) {
        const idx = recon[off];
        const r = plteData[idx * 3] ?? 0;
        const g = plteData[idx * 3 + 1] ?? 0;
        const b = plteData[idx * 3 + 2] ?? 0;
        const a = trnsData && idx < trnsData.length ? trnsData[idx] : 255;
        return [r, g, b, a];
      }
      const g = recon[off];
      return [g, g, g, 255];
    };

    const colorSet = new Set<string>();
    const sampleStepX = Math.max(1, Math.floor(width / 24));
    const sampleStepY = Math.max(1, Math.floor(height / 24));

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const [r, g, b, a] = readRgbaAt(x, y);
        if (a < 20) transparentPixelCount += 1;
        if (a > 200) opaquePixelCount += 1;
        if (x % sampleStepX === 0 && y % sampleStepY === 0 && colorSet.size < 64) {
          colorSet.add(`${r >> 4},${g >> 4},${b >> 4},${a >> 4}`);
        }
      }
    }

    const tl = readRgbaAt(0, 0)[3];
    const tr = readRgbaAt(width - 1, 0)[3];
    const bl = readRgbaAt(0, height - 1)[3];
    const br = readRgbaAt(width - 1, height - 1)[3];
    cornerAlphas = [tl, tr, bl, br];
    cornerAlphaAvg = (tl + tr + bl + br) / 4;
    centerAlpha = readRgbaAt(Math.floor(width / 2), Math.floor(height / 2))[3];
    uniqueColorSamples = colorSet.size;
  }

  return {
    validSignature,
    width,
    height,
    bitDepth,
    colorType,
    hasAlphaChannel,
    hasIend,
    byteLength: buf.length,
    totalPixels,
    transparentPixelCount,
    opaquePixelCount,
    cornerAlphas,
    cornerAlphaAvg,
    centerAlpha,
    uniqueColorSamples,
  };
}

export interface WebpVerificationResult {
  validHeader: boolean;
  chunkType: string;
  byteLength: number;
}

export function verifyWebpBuffer(buf: Buffer): WebpVerificationResult {
  if (buf.length < 16) {
    throw new Error(`WebP buffer too short (${buf.length} bytes)`);
  }
  const riff = buf.subarray(0, 4).toString('ascii');
  const webp = buf.subarray(8, 12).toString('ascii');
  const chunkType = buf.subarray(12, 16).toString('ascii');
  const validHeader =
    riff === 'RIFF' && webp === 'WEBP' && ['VP8 ', 'VP8L', 'VP8X'].includes(chunkType);
  if (!validHeader) {
    throw new Error(`Invalid WebP header: riff="${riff}", webp="${webp}", chunk="${chunkType}"`);
  }
  return { validHeader, chunkType, byteLength: buf.length };
}

export interface WavVerificationResult {
  riffHeader: string;
  waveHeader: string;
  audioFormat: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  dataByteLength: number;
  sampleFrames: number;
  durationSec: number;
  peakAmplitude: number;
  isNonSilent: boolean;
  byteLength: number;
}

/**
 * Pure-Node RIFF/WAVE chunk-walking verifier supporting optional JUNK/LIST/fact chunks
 * and PCM16 peak amplitude sampling.
 */
export function verifyWavBuffer(buf: Buffer): WavVerificationResult {
  if (buf.length < 44) {
    throw new Error(`WAV buffer too short (${buf.length} bytes)`);
  }
  const riffHeader = buf.subarray(0, 4).toString('ascii');
  const waveHeader = buf.subarray(8, 12).toString('ascii');
  if (riffHeader !== 'RIFF' || waveHeader !== 'WAVE') {
    throw new Error(`Invalid WAV container: "${riffHeader}" / "${waveHeader}"`);
  }

  let offset = 12;
  let audioFormat = 0;
  let channels = 0;
  let sampleRate = 0;
  let bitsPerSample = 0;
  let hasFmt = false;
  let dataStart = -1;
  let dataByteLength = 0;

  while (offset + 8 <= buf.length) {
    const chunkId = buf.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = buf.readUInt32LE(offset + 4);
    const bodyStart = offset + 8;

    if (chunkId === 'fmt ') {
      if (chunkSize < 16 || bodyStart + chunkSize > buf.length) {
        throw new Error(`WAV malformed/truncated fmt chunk (chunkSize=${chunkSize})`);
      }
      audioFormat = buf.readUInt16LE(bodyStart);
      channels = buf.readUInt16LE(bodyStart + 2);
      sampleRate = buf.readUInt32LE(bodyStart + 4);
      bitsPerSample = buf.readUInt16LE(bodyStart + 14);
      hasFmt = true;
    } else if (chunkId === 'data') {
      if (bodyStart + chunkSize > buf.length) {
        throw new Error(
          `WAV truncated data chunk (declared ${chunkSize} bytes, available ${Math.max(0, buf.length - bodyStart)})`
        );
      }
      dataStart = bodyStart;
      dataByteLength = chunkSize;
    }

    offset = bodyStart + chunkSize + (chunkSize & 1);
  }

  if (!hasFmt) {
    throw new Error('WAV missing fmt chunk');
  }
  if (channels <= 0 || sampleRate <= 0 || bitsPerSample <= 0) {
    throw new Error(
      `WAV invalid fmt parameters (channels=${channels}, sampleRate=${sampleRate}, bitsPerSample=${bitsPerSample})`
    );
  }
  if (dataStart < 0 || dataByteLength <= 0) {
    throw new Error('WAV missing non-empty data chunk');
  }

  const blockAlign = Math.max(1, channels * Math.max(1, Math.floor(bitsPerSample / 8)));
  const sampleFrames = Math.floor(dataByteLength / blockAlign);
  const durationSec = sampleRate > 0 ? sampleFrames / sampleRate : 0;

  let peakAmplitude = 0;
  if (audioFormat === 1 && bitsPerSample === 16) {
    const sampleCount = Math.floor(dataByteLength / 2);
    const step = Math.max(1, Math.floor(sampleCount / 4096));
    for (let i = 0; i < sampleCount; i += step) {
      const val = Math.abs(buf.readInt16LE(dataStart + i * 2));
      if (val > peakAmplitude) peakAmplitude = val;
    }
  } else if (audioFormat === 3 && bitsPerSample === 32) {
    const sampleCount = Math.floor(dataByteLength / 4);
    const step = Math.max(1, Math.floor(sampleCount / 4096));
    for (let i = 0; i < sampleCount; i += step) {
      const val = Math.round(Math.abs(buf.readFloatLE(dataStart + i * 4)) * 32767);
      if (val > peakAmplitude) peakAmplitude = val;
    }
  } else {
    peakAmplitude = 1;
  }

  return {
    riffHeader,
    waveHeader,
    audioFormat,
    channels,
    sampleRate,
    bitsPerSample,
    dataByteLength,
    sampleFrames,
    durationSec,
    peakAmplitude,
    isNonSilent: peakAmplitude > 0,
    byteLength: buf.length,
  };
}

export interface Mp3VerificationResult {
  hasId3Header: boolean;
  hasMpegFrameSync: boolean;
  validFrameCount: number;
  mpegVersion: number;
  layer: number;
  bitrateKbps: number;
  sampleRate: number;
  byteLength: number;
}

const MPEG1_L3_BITRATES = [
  0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0,
];
const MPEG2_L3_BITRATES = [
  0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0,
];
const MPEG_SAMPLE_RATES: Record<number, readonly number[]> = {
  3: [44100, 48000, 32000], // MPEG 1
  2: [22050, 24000, 16000], // MPEG 2
  0: [11025, 12000, 8000], // MPEG 2.5
};

/**
 * Pure-Node MPEG Layer III frame walker. Skips optional ID3v2 header and verifies
 * consecutive MPEG Layer III frames by exact frame length computation.
 */
export function verifyMp3Buffer(buf: Buffer): Mp3VerificationResult {
  if (buf.length < 128) {
    throw new Error(`MP3 buffer too short (${buf.length} bytes)`);
  }

  let scanStart = 0;
  const hasId3Header = buf.subarray(0, 3).toString('ascii') === 'ID3';
  if (hasId3Header && buf.length >= 10) {
    const flags = buf[5];
    const tagSize =
      ((buf[6] & 0x7f) << 21) |
      ((buf[7] & 0x7f) << 14) |
      ((buf[8] & 0x7f) << 7) |
      (buf[9] & 0x7f);
    scanStart = 10 + tagSize + ((flags & 0x10) !== 0 ? 10 : 0);
  }

  const parseFrameHeader = (
    off: number
  ): { version: number; layer: number; bitrateKbps: number; sampleRate: number; frameLen: number } | null => {
    if (off + 4 > buf.length) return null;
    const b0 = buf[off];
    const b1 = buf[off + 1];
    const b2 = buf[off + 2];
    if (b0 !== 0xff || (b1 & 0xe0) !== 0xe0) return null;

    const versionBits = (b1 >> 3) & 0x03;
    const layerBits = (b1 >> 1) & 0x03;
    const bitrateIdx = (b2 >> 4) & 0x0f;
    const sampleRateIdx = (b2 >> 2) & 0x03;
    const padding = (b2 >> 1) & 0x01;

    if (versionBits === 1 || layerBits !== 1) return null; // Layer III only
    if (bitrateIdx === 0 || bitrateIdx === 15 || sampleRateIdx === 3) return null;

    const bitrateKbps =
      versionBits === 3 ? MPEG1_L3_BITRATES[bitrateIdx] : MPEG2_L3_BITRATES[bitrateIdx];
    const rates = MPEG_SAMPLE_RATES[versionBits];
    if (!rates || bitrateKbps <= 0) return null;
    const sampleRate = rates[sampleRateIdx];
    const coef = versionBits === 3 ? 144000 : 72000;
    const frameLen = Math.floor((coef * bitrateKbps) / sampleRate) + padding;
    if (frameLen < 24 || off + frameLen > buf.length) return null;

    const mpegVersion = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 2.5;
    return { version: mpegVersion, layer: 3, bitrateKbps, sampleRate, frameLen };
  };

  let bestCount = 0;
  let bestMeta: { version: number; layer: number; bitrateKbps: number; sampleRate: number } = {
    version: 0,
    layer: 0,
    bitrateKbps: 0,
    sampleRate: 0,
  };

  const maxSearchEnd = Math.min(buf.length - 4, scanStart + 4096);
  for (let pos = scanStart; pos <= maxSearchEnd; pos += 1) {
    const first = parseFrameHeader(pos);
    if (!first) continue;

    let count = 1;
    let cursor = pos + first.frameLen;
    while (cursor + 4 <= buf.length && count < 64) {
      const next = parseFrameHeader(cursor);
      if (!next) break;
      count += 1;
      cursor += next.frameLen;
    }

    if (count > bestCount) {
      bestCount = count;
      bestMeta = {
        version: first.version,
        layer: first.layer,
        bitrateKbps: first.bitrateKbps,
        sampleRate: first.sampleRate,
      };
      if (bestCount >= 4) break;
    }
  }

  return {
    hasId3Header,
    hasMpegFrameSync: bestCount >= 1,
    validFrameCount: bestCount,
    mpegVersion: bestMeta.version,
    layer: bestMeta.layer,
    bitrateKbps: bestMeta.bitrateKbps,
    sampleRate: bestMeta.sampleRate,
    byteLength: buf.length,
  };
}

export interface GifVerificationResult {
  version: string;
  width: number;
  height: number;
  frameCount: number;
  hasNetscapeLoop: boolean;
  hasTrailer: boolean;
  byteLength: number;
}

/**
 * Pure-Node GIF89a block parser verifying Logical Screen Descriptor, Global/Local
 * Color Tables, NETSCAPE2.0 looping extension, Image Descriptors (frameCount), and 0x3B Trailer.
 */
export function verifyGif89aBuffer(buf: Buffer): GifVerificationResult {
  if (buf.length < 14) {
    throw new Error(`GIF buffer too short (${buf.length} bytes)`);
  }
  const version = buf.subarray(0, 6).toString('ascii');
  if (version !== 'GIF89a' && version !== 'GIF87a') {
    throw new Error(`Invalid GIF version header: "${version}"`);
  }

  const width = buf.readUInt16LE(6);
  const height = buf.readUInt16LE(8);
  const packed = buf[10];
  let offset = 13;

  if ((packed & 0x80) !== 0) {
    const gctEntries = 1 << ((packed & 0x07) + 1);
    offset += gctEntries * 3;
    if (offset > buf.length) {
      throw new Error('Truncated GIF Global Color Table');
    }
  }

  let frameCount = 0;
  let hasNetscapeLoop = false;
  let hasTrailer = false;

  const skipSubBlocks = (): void => {
    while (true) {
      if (offset >= buf.length) {
        throw new Error('Truncated GIF sub-block: missing 0x00 terminator');
      }
      const subLen = buf[offset];
      offset += 1;
      if (subLen === 0) break;
      if (offset + subLen > buf.length) {
        throw new Error(`Truncated GIF sub-block payload (need ${subLen} bytes at offset ${offset})`);
      }
      offset += subLen;
    }
  };

  while (offset < buf.length) {
    const introducer = buf[offset];
    offset += 1;

    if (introducer === 0x3b) {
      hasTrailer = true;
      break;
    }

    if (introducer === 0x21) {
      if (offset >= buf.length) {
        throw new Error('Truncated GIF extension block');
      }
      const extLabel = buf[offset];
      offset += 1;
      if (extLabel === 0xff) {
        if (offset >= buf.length) {
          throw new Error('Truncated GIF Application Extension');
        }
        const blockSize = buf[offset];
        if (offset + 1 + blockSize > buf.length) {
          throw new Error('Truncated GIF Application Extension identifier');
        }
        const appId = buf.subarray(offset + 1, offset + 1 + blockSize).toString('ascii');
        skipSubBlocks();
        if (blockSize >= 11 && appId.startsWith('NETSCAPE2.0')) {
          hasNetscapeLoop = true;
        }
      } else {
        skipSubBlocks();
      }
    } else if (introducer === 0x2c) {
      if (offset + 9 > buf.length) {
        throw new Error('Truncated GIF Image Descriptor');
      }
      const imgPacked = buf[offset + 8];
      offset += 9;
      if ((imgPacked & 0x80) !== 0) {
        const lctEntries = 1 << ((imgPacked & 0x07) + 1);
        const lctBytes = lctEntries * 3;
        if (offset + lctBytes > buf.length) {
          throw new Error('Truncated GIF Local Color Table');
        }
        offset += lctBytes;
      }
      // LZW minimum code size byte + image data sub-blocks
      if (offset >= buf.length) {
        throw new Error('Truncated GIF LZW minimum code size byte');
      }
      offset += 1;
      skipSubBlocks();
      frameCount += 1;
    } else {
      break;
    }
  }

  return {
    version,
    width,
    height,
    frameCount,
    hasNetscapeLoop,
    hasTrailer,
    byteLength: buf.length,
  };
}


