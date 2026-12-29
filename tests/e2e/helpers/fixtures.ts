import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as XLSX from 'xlsx';

export const LOCAL_E2E_SESSION_SECRET =
  process.env.RI88_SESSION_SECRET ||
  'ri88-local-e2e-session-secret-0123456789abcdef';

export const LEGACY_DEPRECATED_DOMAIN = ['ri88', 'info'].join('.');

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
  // pdf (12)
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
  'pdf-protect',
  'pdf-unlock',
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
