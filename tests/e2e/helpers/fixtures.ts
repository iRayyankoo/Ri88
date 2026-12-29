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

export const SURVIVING_SLUGS: readonly string[] = [
  // saudi (8)
  'saudi-zatca-qr',
  'saudi-eos',
  'prod-inv',
  'prod-iban',
  'saudi-tafqeet',
  'saudi-vacation',
  'saudi-events',
  'saudi-rett',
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
  // image (9)
  'img-compress',
  'img-resize',
  'img-webp',
  'img-social',
  'img-border',
  'img-meta',
  'img-crop',
  'img-filter',
  'img-meme',
  // media (2)
  'media-rec',
  'media-screen-rec',
  // design (8)
  'design-contrast',
  'design-palette',
  'design-gradient',
  'design-shadow',
  'design-glass',
  'design-blob',
  'design-ratio',
  'design-anim',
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
  // developer (15)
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

