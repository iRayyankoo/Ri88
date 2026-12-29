import {
    PDFArray,
    PDFBool,
    PDFDocument,
    PDFName,
    PDFNumber,
    PDFRawStream,
    PageSizes,
    degrees,
    rgb,
} from 'pdf-lib';
import JSZip from 'jszip';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { decode as decodeHtmlEntities } from 'html-entities';
import type { PdfDocBlock } from './pdfArabicRender';

// ==================================================================
// 1. N-Up Multi-Page Sheet Merger (Lossless Vector + Arabic RTL)
// ==================================================================

export type NupPagesPerSheet = 2 | 4 | 6 | 9;
export type NupOrientation = 'auto' | 'portrait' | 'landscape';

export interface PdfNupOptions {
    pagesPerSheet: NupPagesPerSheet;
    rtl?: boolean;
    orientation?: NupOrientation;
    marginPt?: number;
    gutterPt?: number;
    drawBorders?: boolean;
}

export interface NupSlotRect {
    slotIndex: number;
    row: number;
    colLogical: number;
    colVisual: number;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface NupSheetLayout {
    sheetWidth: number;
    sheetHeight: number;
    cols: number;
    rows: number;
    marginPt: number;
    gutterPt: number;
    slots: NupSlotRect[];
}

const A4_PORTRAIT: readonly [number, number] = PageSizes.A4; // [595.28, 841.89]
const A4_LANDSCAPE: readonly [number, number] = [PageSizes.A4[1], PageSizes.A4[0]];

function resolveNupGrid(
    pagesPerSheet: NupPagesPerSheet,
    orientation: NupOrientation
): { sheetWidth: number; sheetHeight: number; cols: number; rows: number } {
    const isLandscape =
        orientation === 'landscape' ||
        (orientation === 'auto' && (pagesPerSheet === 2 || pagesPerSheet === 6));

    const [sheetWidth, sheetHeight] = isLandscape ? A4_LANDSCAPE : A4_PORTRAIT;

    if (pagesPerSheet === 2) {
        return isLandscape
            ? { sheetWidth, sheetHeight, cols: 2, rows: 1 }
            : { sheetWidth, sheetHeight, cols: 1, rows: 2 };
    }
    if (pagesPerSheet === 4) {
        return { sheetWidth, sheetHeight, cols: 2, rows: 2 };
    }
    if (pagesPerSheet === 6) {
        return isLandscape
            ? { sheetWidth, sheetHeight, cols: 3, rows: 2 }
            : { sheetWidth, sheetHeight, cols: 2, rows: 3 };
    }
    return { sheetWidth, sheetHeight, cols: 3, rows: 3 };
}

/**
 * Computes exact PDF-space slot rectangles (origin bottom-left) for N-Up sheets,
 * ordering columns right-to-left when `rtl: true` and left-to-right otherwise.
 */
export function computeNupSlotRects(opts: PdfNupOptions): NupSheetLayout {
    const pagesPerSheet = opts.pagesPerSheet;
    if (pagesPerSheet !== 2 && pagesPerSheet !== 4 && pagesPerSheet !== 6 && pagesPerSheet !== 9) {
        throw new Error('عدد الصفحات في الورقة يجب أن يكون 2 أو 4 أو 6 أو 9');
    }

    const orientation: NupOrientation = opts.orientation ?? 'auto';
    const rtl = Boolean(opts.rtl);
    const { sheetWidth, sheetHeight, cols, rows } = resolveNupGrid(pagesPerSheet, orientation);

    const rawMargin = Number.isFinite(opts.marginPt) ? Number(opts.marginPt) : 24;
    const maxSafeMargin = Math.max(0, Math.min(sheetWidth, sheetHeight) / 2 - 40);
    const marginPt = Math.max(0, Math.min(rawMargin, maxSafeMargin));

    const rawGutter = Number.isFinite(opts.gutterPt) ? Number(opts.gutterPt) : 12;
    const availW = sheetWidth - marginPt * 2;
    const availH = sheetHeight - marginPt * 2;
    const maxSafeGutterX = cols > 1 ? Math.max(0, (availW - cols * 20) / (cols - 1)) : 0;
    const maxSafeGutterY = rows > 1 ? Math.max(0, (availH - rows * 20) / (rows - 1)) : 0;
    const maxSafeGutter =
        cols > 1 && rows > 1
            ? Math.min(maxSafeGutterX, maxSafeGutterY)
            : cols > 1
              ? maxSafeGutterX
              : maxSafeGutterY;
    const gutterPt = Math.max(0, Math.min(rawGutter, maxSafeGutter));

    const cellW = (availW - gutterPt * (cols - 1)) / cols;
    const cellH = (availH - gutterPt * (rows - 1)) / rows;

    const slots: NupSlotRect[] = [];
    for (let slotIndex = 0; slotIndex < pagesPerSheet; slotIndex++) {
        const row = Math.floor(slotIndex / cols);
        const colLogical = slotIndex % cols;
        const colVisual = rtl ? cols - 1 - colLogical : colLogical;
        const x = marginPt + colVisual * (cellW + gutterPt);
        const y = sheetHeight - marginPt - (row + 1) * cellH - row * gutterPt;
        slots.push({
            slotIndex,
            row,
            colLogical,
            colVisual,
            x,
            y,
            width: cellW,
            height: cellH,
        });
    }

    return {
        sheetWidth,
        sheetHeight,
        cols,
        rows,
        marginPt,
        gutterPt,
        slots,
    };
}

/**
 * Losslessly combines multiple PDF pages onto N-Up A4 sheets via pdf-lib `embedPage`.
 * Safely handles blank pages (no `/Contents`), CropBox bounds, and 0/90/180/270 `/Rotate`.
 */
export async function buildNupPdf(bytes: Uint8Array, opts: PdfNupOptions): Promise<Uint8Array> {
    const layout = computeNupSlotRects(opts);
    const srcDoc = await PDFDocument.load(bytes);
    const srcPages = srcDoc.getPages();
    const total = srcPages.length;

    if (total === 0) {
        throw new Error('ملف PDF لا يحتوي على صفحات');
    }

    const outDoc = await PDFDocument.create();
    const perSheet = opts.pagesPerSheet;

    for (let sheetStart = 0; sheetStart < total; sheetStart += perSheet) {
        const sheet = outDoc.addPage([layout.sheetWidth, layout.sheetHeight]);
        const countOnSheet = Math.min(perSheet, total - sheetStart);

        for (let slotIdx = 0; slotIdx < countOnSheet; slotIdx++) {
            const srcPage = srcPages[sheetStart + slotIdx];
            const rect = layout.slots[slotIdx];
            const hasContents = Boolean(srcPage.node.normalizedEntries().Contents);

            if (hasContents) {
                const cb = srcPage.getCropBox();
                const embedded =
                    cb.width > 0 && cb.height > 0
                        ? await outDoc.embedPage(srcPage, {
                              left: cb.x,
                              bottom: cb.y,
                              right: cb.x + cb.width,
                              top: cb.y + cb.height,
                          })
                        : await outDoc.embedPage(srcPage);

                const rawRot = srcPage.getRotation().angle;
                const snappedRot = ((((Math.round(rawRot / 90) * 90) % 360) + 360) % 360) as
                    | 0
                    | 90
                    | 180
                    | 270;
                const isRotated90 = snappedRot === 90 || snappedRot === 270;
                const visualW = isRotated90 ? embedded.height : embedded.width;
                const visualH = isRotated90 ? embedded.width : embedded.height;

                const scale = Math.min(
                    rect.width / Math.max(1, visualW),
                    rect.height / Math.max(1, visualH)
                );
                const drawW = visualW * scale;
                const drawH = visualH * scale;
                const vx = rect.x + (rect.width - drawW) / 2;
                const vy = rect.y + (rect.height - drawH) / 2;

                let drawX = vx;
                let drawY = vy;
                let drawAngle = 0;

                if (snappedRot === 90) {
                    drawX = vx;
                    drawY = vy + drawH;
                    drawAngle = -90;
                } else if (snappedRot === 180) {
                    drawX = vx + drawW;
                    drawY = vy + drawH;
                    drawAngle = 180;
                } else if (snappedRot === 270) {
                    drawX = vx + drawW;
                    drawY = vy;
                    drawAngle = 90;
                }

                sheet.drawPage(embedded, {
                    x: drawX,
                    y: drawY,
                    xScale: scale,
                    yScale: scale,
                    rotate: degrees(drawAngle),
                });
            }

            if (opts.drawBorders) {
                sheet.drawRectangle({
                    x: rect.x,
                    y: rect.y,
                    width: rect.width,
                    height: rect.height,
                    borderColor: rgb(0.78, 0.82, 0.88),
                    borderWidth: 0.75,
                });
            }
        }
    }

    return outDoc.save({ useObjectStreams: true });
}

// ==================================================================
// 2. Raw Embedded JPEG Image Extractor (Lossless pdf-lib Inspection)
// ==================================================================

export interface ExtractedRawImage {
    id: string;
    objectRef: string;
    width: number;
    height: number;
    mime: 'image/jpeg';
    bytes: Uint8Array;
}

function hashBytesFull(bytes: Uint8Array): string {
    let hash = 2166136261;
    for (let i = 0; i < bytes.length; i++) {
        hash ^= bytes[i];
        hash = Math.imul(hash, 16777619);
    }
    return `${bytes.length}:${(hash >>> 0).toString(16)}`;
}

function areBytesEqual(a: Uint8Array, b: Uint8Array): boolean {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return false;
    }
    return true;
}

/**
 * Extracts raw lossless JPEG (DCTDecode) images embedded inside a PDF's indirect object table.
 * Pure Node-compatible; skips image masks and multi-stage compressed streams.
 */
export async function extractRawJpegImagesFromPdf(
    bytes: Uint8Array
): Promise<ExtractedRawImage[]> {
    const pdfDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
    const results: ExtractedRawImage[] = [];
    const seenBuckets = new Map<string, Uint8Array[]>();

    const subtypeName = PDFName.of('Subtype');
    const imageName = PDFName.of('Image');
    const imageMaskName = PDFName.of('ImageMask');
    const filterName = PDFName.of('Filter');
    const dctName = PDFName.of('DCTDecode');
    const widthName = PDFName.of('Width');
    const heightName = PDFName.of('Height');

    for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
        if (!(obj instanceof PDFRawStream)) continue;

        const dict = obj.dict;
        if (dict.lookup(subtypeName) !== imageName) continue;
        if (dict.lookup(imageMaskName) === PDFBool.True) continue;

        const filter = dict.lookup(filterName);
        const isPureDct =
            filter === dctName ||
            (filter instanceof PDFArray && filter.size() === 1 && filter.lookup(0) === dctName);
        if (!isPureDct) continue;

        const raw = obj.contents;
        if (raw.length < 4 || raw[0] !== 0xff || raw[1] !== 0xd8 || raw[2] !== 0xff) {
            continue;
        }

        const fp = hashBytesFull(raw);
        const bucket = seenBuckets.get(fp);
        if (bucket) {
            if (bucket.some((existing) => areBytesEqual(existing, raw))) {
                continue;
            }
            bucket.push(raw);
        } else {
            seenBuckets.set(fp, [raw]);
        }

        const widthObj = dict.lookup(widthName);
        const heightObj = dict.lookup(heightName);
        const width = widthObj instanceof PDFNumber ? widthObj.asNumber() : 0;
        const height = heightObj instanceof PDFNumber ? heightObj.asNumber() : 0;

        results.push({
            id: `raw-jpg-${results.length + 1}`,
            objectRef: ref.toString(),
            width,
            height,
            mime: 'image/jpeg',
            bytes: raw.slice(),
        });
    }

    return results;
}

// ==================================================================
// 3. Dual-Mode Local OOXML (.docx) Builder via JSZip
// ==================================================================

const ARABIC_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/**
 * Escapes XML special characters and strips illegal XML 1.0 control characters,
 * non-characters (U+FFFE/U+FFFF), and unmatched UTF-16 lone surrogates.
 */
export function escapeXml(str: string): string {
    return str
        .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\uFFFE\uFFFF]/g, '')
        .replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, (m) =>
            m.length === 2 ? m : ''
        )
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function buildCorePropsXml(title: string): string {
    const isoNow = new Date().toISOString();
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${escapeXml(title)}</dc:title>
  <dc:creator>Ri88 PDF Studio</dc:creator>
  <cp:lastModifiedBy>Ri88 PDF Studio</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${isoNow}</dcterms:modified>
</cp:coreProperties>`;
}

const ROOT_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

const WORD_STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="IBM Plex Sans Arabic"/>
        <w:sz w:val="24"/>
        <w:szCs w:val="24"/>
        <w:lang w:val="en-US" w:bidi="ar-SA"/>
      </w:rPr>
    </w:rPrDefault>
    <w:pPrDefault>
      <w:pPr>
        <w:spacing w:after="120" w:line="276" w:lineRule="auto"/>
      </w:pPr>
    </w:pPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
  </w:style>
</w:styles>`;

export interface DocxTextPageInput {
    pageNumber: number;
    text: string;
}

/**
 * Mode A: Builds a genuine editable OOXML `.docx` document with Arabic RTL (`w:bidi`, `w:rtl`)
 * paragraph & run formatting and explicit page breaks between PDF pages.
 */
export async function buildDocxFromTextPages(
    pages: DocxTextPageInput[],
    opts?: { title?: string; rtl?: boolean }
): Promise<Uint8Array> {
    if (!pages.length) {
        throw new Error('لا توجد صفحات نصية لتحويلها إلى مستند Word');
    }

    const title = opts?.title?.trim() || 'Ri88 PDF Export';
    const hasAnyArabic = pages.some((p) => ARABIC_CHAR_RE.test(p.text));
    const docRtl = opts?.rtl ?? hasAnyArabic;

    const bodyParts: string[] = [];

    pages.forEach((page, pageIdx) => {
        const rawLines = page.text.replace(/\r\n?/g, '\n').split('\n');
        const nonEmptyOrSpacer = rawLines.length > 0 ? rawLines : [''];

        for (const rawLine of nonEmptyOrSpacer) {
            const trimmed = rawLine.trim();
            const lineRtl =
                opts?.rtl !== undefined
                    ? opts.rtl
                    : trimmed.length > 0
                      ? ARABIC_CHAR_RE.test(trimmed)
                      : docRtl;

            if (!trimmed) {
                bodyParts.push(
                    lineRtl
                        ? '<w:p><w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr></w:p>'
                        : '<w:p/>'
                );
                continue;
            }

            const escaped = escapeXml(rawLine);
            if (lineRtl) {
                bodyParts.push(
                    `<w:p>` +
                        `<w:pPr><w:bidi/><w:jc w:val="right"/></w:pPr>` +
                        `<w:r>` +
                        `<w:rPr><w:rFonts w:cs="IBM Plex Sans Arabic" w:ascii="Arial" w:hAnsi="Arial"/><w:rtl/><w:lang w:bidi="ar-SA"/></w:rPr>` +
                        `<w:t xml:space="preserve">${escaped}</w:t>` +
                        `</w:r>` +
                        `</w:p>`
                );
            } else {
                bodyParts.push(
                    `<w:p>` +
                        `<w:pPr><w:jc w:val="left"/></w:pPr>` +
                        `<w:r>` +
                        `<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="IBM Plex Sans Arabic"/></w:rPr>` +
                        `<w:t xml:space="preserve">${escaped}</w:t>` +
                        `</w:r>` +
                        `</w:p>`
                );
            }
        }

        if (pageIdx < pages.length - 1) {
            bodyParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        }
    });

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
      ${docRtl ? '<w:bidi/>' : ''}
    </w:sectPr>
  </w:body>
</w:document>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

    const zip = new JSZip();
    zip.file('[Content_Types].xml', contentTypesXml);
    zip.file('_rels/.rels', ROOT_RELS_XML);
    zip.file('word/document.xml', documentXml);
    zip.file('word/_rels/document.xml.rels', docRelsXml);
    zip.file('word/styles.xml', WORD_STYLES_XML);
    zip.file('docProps/core.xml', buildCorePropsXml(title));

    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export interface DocxImagePageInput {
    bytes: Uint8Array;
    mime: 'image/jpeg' | 'image/png';
    widthPt: number;
    heightPt: number;
}

const EMU_PER_PT = 12700;
const A4_PRINTABLE_W_PT = 520;
const A4_PRINTABLE_H_PT = 760;
const A4_PRINTABLE_W_EMU = Math.round(A4_PRINTABLE_W_PT * EMU_PER_PT);
const A4_PRINTABLE_H_EMU = Math.round(A4_PRINTABLE_H_PT * EMU_PER_PT);
const MAX_IMAGE_PT = 100_000;

/**
 * Mode B: Builds a layout-preserving OOXML `.docx` document embedding each rendered PDF page
 * as a crisp full-page image with accurate EMU scaling and page breaks.
 */
export async function buildDocxFromImages(
    images: DocxImagePageInput[],
    opts?: { title?: string }
): Promise<Uint8Array> {
    if (!images.length) {
        throw new Error('لا توجد صور صفحات لتحويلها إلى مستند Word');
    }

    const title = opts?.title?.trim() || 'Ri88 PDF Layout Export';
    const zip = new JSZip();
    const relEntries: string[] = [
        `<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>`,
    ];
    const bodyParts: string[] = [];

    images.forEach((img, index) => {
        const num = index + 1;
        const ext = img.mime === 'image/png' ? 'png' : 'jpg';
        const mediaFilename = `page_${num}.${ext}`;
        const relId = `rIdImg${num}`;

        zip.file(`word/media/${mediaFilename}`, img.bytes);
        relEntries.push(
            `<Relationship Id="${relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${mediaFilename}"/>`
        );

        const safeW =
            Number.isFinite(img.widthPt) && img.widthPt > 0
                ? Math.min(img.widthPt, MAX_IMAGE_PT)
                : 595.28;
        const safeH =
            Number.isFinite(img.heightPt) && img.heightPt > 0
                ? Math.min(img.heightPt, MAX_IMAGE_PT)
                : 841.89;

        const scale = Math.min(1, A4_PRINTABLE_W_PT / safeW, A4_PRINTABLE_H_PT / safeH);
        const cx = Math.min(
            A4_PRINTABLE_W_EMU,
            Math.max(12700, Math.round(safeW * scale * EMU_PER_PT))
        );
        const cy = Math.min(
            A4_PRINTABLE_H_EMU,
            Math.max(12700, Math.round(safeH * scale * EMU_PER_PT))
        );

        const docPrId = num * 2 - 1;
        const cNvPrId = num * 2;

        bodyParts.push(
            `<w:p>` +
                `<w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="0"/></w:pPr>` +
                `<w:r>` +
                `<w:drawing>` +
                `<wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">` +
                `<wp:extent cx="${cx}" cy="${cy}"/>` +
                `<wp:effectExtent l="0" t="0" r="0" b="0"/>` +
                `<wp:docPr id="${docPrId}" name="Page ${num}"/>` +
                `<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>` +
                `<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
                `<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
                `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">` +
                `<pic:nvPicPr><pic:cNvPr id="${cNvPrId}" name="${mediaFilename}"/><pic:cNvPicPr/></pic:nvPicPr>` +
                `<pic:blipFill><a:blip r:embed="${relId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
                `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
                `</pic:pic>` +
                `</a:graphicData>` +
                `</a:graphic>` +
                `</wp:inline>` +
                `</w:drawing>` +
                `</w:r>` +
                `</w:p>`
        );

        if (index < images.length - 1) {
            bodyParts.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
        }
    });

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${bodyParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567"/>
    </w:sectPr>
  </w:body>
</w:document>`;

    const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="jpg" ContentType="image/jpeg"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

    const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${relEntries.join('\n  ')}
</Relationships>`;

    zip.file('[Content_Types].xml', contentTypesXml);
    zip.file('_rels/.rels', ROOT_RELS_XML);
    zip.file('word/document.xml', documentXml);
    zip.file('word/_rels/document.xml.rels', docRelsXml);
    zip.file('word/styles.xml', WORD_STYLES_XML);
    zip.file('docProps/core.xml', buildCorePropsXml(title));

    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

// ==================================================================
// 4. Markdown / HTML Sanitizer & PdfDocBlock Converter
// ==================================================================

const NODE_ALLOWED_TAGS = new Set([
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'div',
    'section',
    'article',
    'main',
    'header',
    'footer',
    'br',
    'hr',
    'ul',
    'ol',
    'li',
    'blockquote',
    'pre',
    'code',
    'table',
    'thead',
    'tbody',
    'tfoot',
    'tr',
    'th',
    'td',
    'strong',
    'b',
    'em',
    'i',
    'u',
    's',
    'del',
    'mark',
    'a',
    'span',
    'sub',
    'sup',
]);

const PURIFY_CONFIG = {
    ALLOWED_TAGS: Array.from(NODE_ALLOWED_TAGS),
    ALLOWED_ATTR: ['href'],
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#|(?:\/(?!\/)))/i,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
};

function toAsciiLower(str: string): string {
    return str.replace(/[A-Z]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 32));
}

function isSafeHref(rawHref: string): boolean {
    const cleaned = toAsciiLower(decodeHtmlEntities(rawHref).replace(/[\x00-\x20]+/g, ''));
    return (
        cleaned.startsWith('http://') ||
        cleaned.startsWith('https://') ||
        cleaned.startsWith('mailto:') ||
        cleaned.startsWith('#') ||
        (cleaned.startsWith('/') && !cleaned.startsWith('//'))
    );
}

const DANGEROUS_CONTAINER_TAGS = new Set([
    'script',
    'style',
    'iframe',
    'object',
    'embed',
    'applet',
    'noscript',
    'template',
    'svg',
    'math',
]);

function isAsciiLetter(code: number): boolean {
    return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function isTagNameChar(code: number): boolean {
    return (
        isAsciiLetter(code) ||
        (code >= 48 && code <= 57) ||
        code === 45 || // '-'
        code === 58 // ':' (namespaced tags like <svg:script>)
    );
}

function isHtmlWhitespace(code: number): boolean {
    return code === 32 || code === 9 || code === 10 || code === 13 || code === 12;
}

function isDangerousContainerTag(tagName: string): boolean {
    if (DANGEROUS_CONTAINER_TAGS.has(tagName)) return true;
    const colonIdx = tagName.indexOf(':');
    if (colonIdx !== -1) {
        const prefix = tagName.slice(0, colonIdx);
        const local = tagName.slice(colonIdx + 1);
        if (DANGEROUS_CONTAINER_TAGS.has(prefix) || DANGEROUS_CONTAINER_TAGS.has(local)) {
            return true;
        }
    }
    return false;
}

function findDangerousContainerEnd(lower: string, tagName: string, fromIdx: number): number {
    const len = lower.length;
    const closeNeedle = `</${tagName}`;
    let searchPos = fromIdx;

    while (searchPos < len) {
        const closeIdx = lower.indexOf(closeNeedle, searchPos);
        if (closeIdx === -1) {
            return len;
        }
        const afterNameIdx = closeIdx + closeNeedle.length;
        if (afterNameIdx >= len) {
            return len;
        }
        const afterCode = lower.charCodeAt(afterNameIdx);
        if (afterCode === 62 || afterCode === 47 || isHtmlWhitespace(afterCode)) {
            const closeGt = lower.indexOf('>', afterNameIdx);
            return closeGt === -1 ? len : closeGt + 1;
        }
        searchPos = afterNameIdx;
    }

    return len;
}

function extractSafeHrefFromRawAttrs(rawAttrs: string): string | null {
    const len = rawAttrs.length;
    let i = 0;

    while (i < len) {
        while (i < len) {
            const c = rawAttrs.charCodeAt(i);
            if (isHtmlWhitespace(c) || c === 47) {
                i++;
            } else {
                break;
            }
        }
        if (i >= len) break;

        const nameStart = i;
        while (i < len) {
            const c = rawAttrs.charCodeAt(i);
            if (isHtmlWhitespace(c) || c === 61 || c === 47) {
                break;
            }
            i++;
        }
        const attrName = toAsciiLower(rawAttrs.slice(nameStart, i));

        while (i < len && isHtmlWhitespace(rawAttrs.charCodeAt(i))) {
            i++;
        }

        let attrValue = '';
        if (i < len && rawAttrs.charCodeAt(i) === 61) {
            i++;
            while (i < len && isHtmlWhitespace(rawAttrs.charCodeAt(i))) {
                i++;
            }
            if (i < len) {
                const quoteCode = rawAttrs.charCodeAt(i);
                if (quoteCode === 34 || quoteCode === 39) {
                    i++;
                    const valStart = i;
                    while (i < len && rawAttrs.charCodeAt(i) !== quoteCode) {
                        i++;
                    }
                    attrValue = rawAttrs.slice(valStart, i);
                    if (i < len) i++;
                } else {
                    const valStart = i;
                    while (i < len && !isHtmlWhitespace(rawAttrs.charCodeAt(i))) {
                        i++;
                    }
                    attrValue = rawAttrs.slice(valStart, i);
                }
            }
        }

        if (attrName === 'href') {
            const decoded = decodeHtmlEntities(attrValue)
                .replace(/[\x00-\x1f\x7f]+/g, '')
                .trim();
            return decoded && isSafeHref(decoded) ? decoded : null;
        }
    }

    return null;
}

function scanSanitizeHtmlPass(input: string): string {
    const len = input.length;
    const lower = toAsciiLower(input);
    const out: string[] = [];
    let i = 0;

    while (i < len) {
        const lt = input.indexOf('<', i);
        if (lt === -1) {
            out.push(input.slice(i));
            break;
        }
        if (lt > i) {
            out.push(input.slice(i, lt));
            i = lt;
        }

        if (i + 1 >= len) {
            out.push('<');
            break;
        }

        // 1. HTML comments: <!-- ... --> (including HTML5 short forms <!--> and <!--->)
        if (input.startsWith('<!--', i)) {
            if (i + 4 < len && input.charCodeAt(i + 4) === 62) {
                i += 5;
                continue;
            }
            if (i + 5 < len && input.charCodeAt(i + 4) === 45 && input.charCodeAt(i + 5) === 62) {
                i += 6;
                continue;
            }
            let searchPos = i + 4;
            let commentEnd = len;
            while (searchPos < len) {
                const dashIdx = input.indexOf('--', searchPos);
                if (dashIdx === -1) {
                    commentEnd = len;
                    break;
                }
                let k = dashIdx + 2;
                while (k < len && input.charCodeAt(k) === 45) {
                    k++;
                }
                if (k < len && input.charCodeAt(k) === 62) {
                    commentEnd = k + 1;
                    break;
                }
                if (
                    k + 1 < len &&
                    input.charCodeAt(k) === 33 &&
                    input.charCodeAt(k + 1) === 62
                ) {
                    commentEnd = k + 2;
                    break;
                }
                searchPos = k;
            }
            i = commentEnd;
            continue;
        }

        // 2. CDATA sections: <![CDATA[ ... ]]>
        if (lower.startsWith('<![cdata[', i)) {
            const end = input.indexOf(']]>', i + 9);
            if (end === -1) {
                i = len;
                break;
            }
            i = end + 3;
            continue;
        }

        const nextCode = input.charCodeAt(i + 1);

        // 3. Declarations & processing instructions: <! ... > or <? ... >
        if (nextCode === 33 || nextCode === 63) {
            const gt = input.indexOf('>', i + 2);
            if (gt === -1) {
                i = len;
                break;
            }
            i = gt + 1;
            continue;
        }

        // 4. Strict HTML5 tag-name start: optional '/' followed by ASCII letter [a-zA-Z]
        const isClosing = nextCode === 47;
        const nameStart = isClosing ? i + 2 : i + 1;
        if (nameStart >= len || !isAsciiLetter(input.charCodeAt(nameStart))) {
            // Preserve literal '<' (e.g., '<100', '<3', 'a < b')
            out.push('<');
            i += 1;
            continue;
        }

        let nameEnd = nameStart + 1;
        while (nameEnd < len && isTagNameChar(input.charCodeAt(nameEnd))) {
            nameEnd++;
        }
        const tagName = lower.slice(nameStart, nameEnd);
        const afterNameCode = nameEnd < len ? input.charCodeAt(nameEnd) : -1;
        const validTagBoundary =
            afterNameCode === 62 || afterNameCode === 47 || isHtmlWhitespace(afterNameCode);

        // Linear HTML5 quote-aware attribute scan (0 = BEFORE_NAME, 1 = IN_NAME, 2 = AFTER_NAME, 3 = AFTER_EQUALS, 4 = IN_UNQUOTED_VALUE)
        let j = nameEnd;
        let quote = 0;
        let attrState = 0;
        let closed = false;
        let interruptedByTag = false;

        while (j < len) {
            const code = input.charCodeAt(j);
            if (quote !== 0) {
                if (code === quote) {
                    quote = 0;
                    attrState = 0;
                }
                j++;
                continue;
            }

            if (code === 62) {
                closed = true;
                break;
            }

            if (code === 60) {
                const afterLt = j + 1 < len ? input.charCodeAt(j + 1) : -1;
                if (
                    isAsciiLetter(afterLt) ||
                    afterLt === 47 ||
                    afterLt === 33 ||
                    afterLt === 63
                ) {
                    interruptedByTag = true;
                    break;
                }
            }

            if (isHtmlWhitespace(code)) {
                if (attrState === 1) {
                    attrState = 2;
                } else if (attrState === 4) {
                    attrState = 0;
                }
                j++;
                continue;
            }

            if (attrState === 3) {
                if (code === 34 || code === 39) {
                    quote = code;
                } else {
                    attrState = 4;
                }
                j++;
                continue;
            }

            if (attrState === 0) {
                if (code !== 47) {
                    attrState = 1;
                }
            } else if (attrState === 1 || attrState === 2) {
                if (code === 61) {
                    attrState = 3;
                } else if (attrState === 2) {
                    attrState = code === 47 ? 0 : 1;
                }
            }

            j++;
        }

        if (interruptedByTag) {
            // Drop unclosed tag fragment cleanly and resume scanning at the interrupting tag
            i = j;
            continue;
        }

        if (!closed) {
            // Unclosed tag reaching EOF (including unclosed quoted attributes) -> drop to EOF
            i = len;
            break;
        }

        const rawAttrs = input.slice(nameEnd, j);
        const tagEnd = j + 1;

        // 5. Dangerous container tags: strip tag and entire body up to matching closing tag (or EOF)
        if (isDangerousContainerTag(tagName)) {
            i = isClosing ? tagEnd : findDangerousContainerEnd(lower, tagName, tagEnd);
            continue;
        }

        // 6. Enforce strict allowlist (and valid HTML5 tag-name delimiter)
        if (!validTagBoundary || !NODE_ALLOWED_TAGS.has(tagName)) {
            i = tagEnd;
            continue;
        }

        if (isClosing) {
            if (tagName !== 'br' && tagName !== 'hr') {
                out.push(`</${tagName}>`);
            }
            i = tagEnd;
            continue;
        }

        if (tagName === 'a' && rawAttrs) {
            const safeHref = extractSafeHrefFromRawAttrs(rawAttrs);
            if (safeHref) {
                out.push(`<a href="${escapeXml(safeHref)}">`);
                i = tagEnd;
                continue;
            }
        }

        out.push(`<${tagName}>`);
        i = tagEnd;
    }

    return out.join('');
}

function sanitizeHtmlNodeFallback(dirtyHtml: string): string {
    let html = dirtyHtml.replace(/\u0000/g, '');
    for (let pass = 0; pass < 8; pass++) {
        const next = scanSanitizeHtmlPass(html);
        if (next === html) {
            return html;
        }
        html = next;
    }
    // Deeply nested mutation did not converge within 8 linear passes -> neutralize remaining '<'
    return html.replace(/</g, '&lt;');
}

function resolveBrowserPurify(): typeof DOMPurify | null {
    if (typeof window === 'undefined') return null;
    if (typeof DOMPurify?.sanitize === 'function' && DOMPurify.isSupported) {
        return DOMPurify;
    }
    if (typeof DOMPurify === 'function') {
        const instance = (DOMPurify as unknown as (w: Window) => typeof DOMPurify)(window);
        if (typeof instance?.sanitize === 'function' && instance.isSupported) {
            return instance;
        }
    }
    return null;
}

/**
 * Sanitizes HTML safely across BOTH browser (real DOMPurify) and pure Node/SSR
 * (strict iterative allowlist fallback — zero jsdom import in src/).
 */
export function sanitizeHtmlSafe(dirtyHtml: string): string {
    if (!dirtyHtml) return '';
    const purify = resolveBrowserPurify();
    if (purify) {
        return purify.sanitize(dirtyHtml, PURIFY_CONFIG);
    }
    return sanitizeHtmlNodeFallback(dirtyHtml);
}

const LEADING_HTML_BLOCK_RE =
    /^<(?:!doctype|html|head|body|div|section|article|main|header|footer|h[1-6]|p|ul|ol|table|blockquote|pre|hr|script|style|img|iframe|svg|math|object|embed|form)\b/i;

export type MarkupInputMode = 'markdown' | 'html' | 'auto';

/**
 * Parses Markdown (when appropriate) and returns strictly sanitized HTML ready for preview.
 */
export function renderSanitizedHtmlPreview(
    input: string,
    mode: MarkupInputMode = 'auto'
): string {
    const trimmed = input.trim();
    if (!trimmed) return '';

    const treatAsHtml =
        mode === 'html' || (mode === 'auto' && LEADING_HTML_BLOCK_RE.test(trimmed));

    const rawHtml = treatAsHtml
        ? input
        : (marked.parse(input, { async: false, gfm: true }) as string);

    return sanitizeHtmlSafe(rawHtml);
}

// Lightweight deterministic HTML tree parser for sanitized HTML -> PdfDocBlock[]
interface HtmlElementNode {
    type: 'element';
    tag: string;
    children: HtmlNode[];
}
interface HtmlTextNode {
    type: 'text';
    text: string;
}
type HtmlNode = HtmlElementNode | HtmlTextNode;

const VOID_HTML_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'col', 'area', 'base']);
const MAX_HTML_NESTING_DEPTH = 256;

function parseSanitizedHtmlTree(html: string): HtmlNode[] {
    const root: HtmlElementNode = { type: 'element', tag: 'root', children: [] };
    const stack: HtmlElementNode[] = [root];
    const tokenRe =
        /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)(?=[/\s>])((?:[^<>"']|"[^"]*"|'[^']*')*)>|([^<]+)|(<)/g;

    let match: RegExpExecArray | null;
    while ((match = tokenRe.exec(html)) !== null) {
        const [, slash, rawTag, rawAttrs, rawText, literalLt] = match;
        if (rawText !== undefined || literalLt !== undefined) {
            stack[stack.length - 1].children.push({
                type: 'text',
                text: rawText ?? literalLt,
            });
            continue;
        }
        const tag = toAsciiLower(rawTag);
        if (slash) {
            for (let i = stack.length - 1; i >= 1; i--) {
                if (stack[i].tag === tag) {
                    stack.length = i;
                    break;
                }
            }
            continue;
        }
        const selfClosing = VOID_HTML_TAGS.has(tag) || rawAttrs.trimEnd().endsWith('/');
        if (!selfClosing && stack.length >= MAX_HTML_NESTING_DEPTH) {
            // Cap nesting depth so pathological inputs never overflow recursive tree walks;
            // descendant text and void tags still attach to the current top node.
            continue;
        }
        const el: HtmlElementNode = { type: 'element', tag, children: [] };
        stack[stack.length - 1].children.push(el);
        if (!selfClosing) {
            stack.push(el);
        }
    }

    return root.children;
}

function extractInlineText(nodes: HtmlNode[], preserveNewlines = false): string {
    let out = '';
    for (const node of nodes) {
        if (node.type === 'text') {
            out += decodeHtmlEntities(node.text);
        } else if (node.tag === 'br') {
            out += '\n';
        } else {
            out += extractInlineText(node.children, preserveNewlines);
        }
    }
    if (preserveNewlines) {
        return out.replace(/\r\n?/g, '\n');
    }
    return out
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line.replace(/[ \t\u00A0]+/g, ' ').trim())
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

function flattenListItems(listEl: HtmlElementNode, depth = 0): string[] {
    const items: string[] = [];
    for (const child of listEl.children) {
        if (child.type !== 'element' || child.tag !== 'li') continue;

        const inlineParts: HtmlNode[] = [];
        const nestedLists: HtmlElementNode[] = [];

        for (const grand of child.children) {
            if (grand.type === 'element' && (grand.tag === 'ul' || grand.tag === 'ol')) {
                nestedLists.push(grand);
            } else {
                inlineParts.push(grand);
            }
        }

        const itemText = extractInlineText(inlineParts).replace(/\n+/g, ' ').trim();
        if (itemText) {
            const prefix = depth > 0 ? `${'  '.repeat(depth)}– ` : '';
            items.push(`${prefix}${itemText}`);
        }
        for (const sub of nestedLists) {
            items.push(...flattenListItems(sub, depth + 1));
        }
    }
    return items;
}

function extractTableBlock(tableEl: HtmlElementNode): PdfDocBlock | null {
    const headers: string[] = [];
    const rows: string[][] = [];

    const collectRows = (node: HtmlElementNode, inThead: boolean) => {
        for (const child of node.children) {
            if (child.type !== 'element') continue;
            if (child.tag === 'thead') {
                collectRows(child, true);
            } else if (child.tag === 'tbody' || child.tag === 'tfoot') {
                collectRows(child, false);
            } else if (child.tag === 'tr') {
                const cells = child.children.filter(
                    (c): c is HtmlElementNode =>
                        c.type === 'element' && (c.tag === 'th' || c.tag === 'td')
                );
                if (cells.length === 0) continue;
                const values = cells.map((cell) =>
                    extractInlineText(cell.children).replace(/\n+/g, ' ').trim()
                );
                const isHeaderRow =
                    headers.length === 0 &&
                    rows.length === 0 &&
                    (inThead || cells.every((c) => c.tag === 'th'));
                if (isHeaderRow) {
                    headers.push(...values);
                } else {
                    rows.push(values);
                }
            }
        }
    };

    collectRows(tableEl, false);
    if (headers.length === 0 && rows.length === 0) return null;
    return { type: 'table', headers, rows };
}

function extractBlockquoteText(bqEl: HtmlElementNode): string {
    const segments: string[] = [];
    for (const child of bqEl.children) {
        if (child.type === 'text') {
            const t = extractInlineText([child]);
            if (t) segments.push(t);
        } else if (child.tag === 'p' || child.tag === 'div' || child.tag === 'blockquote') {
            const t = extractInlineText(child.children);
            if (t) segments.push(t);
        } else if (child.tag === 'ul' || child.tag === 'ol') {
            segments.push(...flattenListItems(child));
        } else {
            const t = extractInlineText([child]);
            if (t) segments.push(t);
        }
    }
    return segments.join('\n').trim();
}

const CONTAINER_TAGS = new Set([
    'div',
    'section',
    'article',
    'main',
    'header',
    'footer',
    'html',
    'body',
]);

const BLOCK_TAGS = new Set([
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'p',
    'ul',
    'ol',
    'blockquote',
    'pre',
    'table',
    'hr',
    ...CONTAINER_TAGS,
]);

function walkNodesToBlocks(nodes: HtmlNode[], out: PdfDocBlock[]): void {
    let inlineBuffer: HtmlNode[] = [];

    const flushInline = () => {
        if (inlineBuffer.length === 0) return;
        const text = extractInlineText(inlineBuffer);
        inlineBuffer = [];
        if (text) {
            out.push({ type: 'paragraph', text });
        }
    };

    for (const node of nodes) {
        if (node.type === 'text') {
            inlineBuffer.push(node);
            continue;
        }

        const tag = node.tag;
        if (!BLOCK_TAGS.has(tag)) {
            inlineBuffer.push(node);
            continue;
        }

        flushInline();

        if (tag === 'hr') {
            out.push({ type: 'hr' });
            continue;
        }

        if (/^h[1-6]$/.test(tag)) {
            const rawDepth = parseInt(tag.slice(1), 10);
            const level = Math.min(4, Math.max(1, rawDepth)) as 1 | 2 | 3 | 4;
            const text = extractInlineText(node.children).replace(/\n+/g, ' ').trim();
            if (text) {
                out.push({ type: 'heading', level, text });
            }
            continue;
        }

        if (tag === 'p') {
            const text = extractInlineText(node.children);
            if (text) {
                out.push({ type: 'paragraph', text });
            }
            continue;
        }

        if (tag === 'ul' || tag === 'ol') {
            const items = flattenListItems(node);
            if (items.length > 0) {
                out.push({ type: 'list', ordered: tag === 'ol', items });
            }
            continue;
        }

        if (tag === 'blockquote') {
            const text = extractBlockquoteText(node);
            if (text) {
                out.push({ type: 'blockquote', text });
            }
            continue;
        }

        if (tag === 'pre') {
            const rawCode = extractInlineText(node.children, true)
                .replace(/^\n+|\n+$/g, '');
            if (rawCode.trim()) {
                out.push({ type: 'code', text: rawCode });
            }
            continue;
        }

        if (tag === 'table') {
            const tbl = extractTableBlock(node);
            if (tbl) out.push(tbl);
            continue;
        }

        if (CONTAINER_TAGS.has(tag)) {
            walkNodesToBlocks(node.children, out);
        }
    }

    flushInline();
}

/**
 * Converts already-sanitized HTML (e.g. from browser DOMPurify or Node fallback)
 * directly into `PdfDocBlock[]` using the quote-aware HTML tree parser.
 */
export function sanitizedHtmlToDocBlocks(cleanHtml: string): PdfDocBlock[] {
    if (!cleanHtml || !cleanHtml.trim()) return [];
    const tree = parseSanitizedHtmlTree(cleanHtml);
    const blocks: PdfDocBlock[] = [];
    walkNodesToBlocks(tree, blocks);
    return blocks;
}

/**
 * Converts Markdown, HTML, or plain Arabic/English text into sanitized `PdfDocBlock[]`
 * compatible with `renderBlocksToA4Pages()` in `src/lib/tools/pdfArabicRender.ts`.
 */
export function markdownOrHtmlToDocBlocks(
    input: string,
    mode: MarkupInputMode = 'auto'
): PdfDocBlock[] {
    if (!input || !input.trim()) return [];
    const cleanHtml = renderSanitizedHtmlPreview(input, mode);
    return sanitizedHtmlToDocBlocks(cleanHtml);
}

// ==================================================================
// 5. Pure RGBA Visual Pixel Diff Engine (for pdf-compare)
// ==================================================================

export interface RgbaPixelDiffResult {
    diffBuffer: Uint8ClampedArray;
    width: number;
    height: number;
    changedPixels: number;
    totalPixels: number;
    diffPercent: number;
}

/**
 * Compares two same-dimension RGBA buffers pixel-by-pixel, producing a visual diff buffer
 * highlighting differences in vivid magenta-red `(235, 35, 95, 255)` over muted grayscale context.
 */
export function computeRgbaPixelDiff(
    bufA: Uint8ClampedArray | Uint8Array,
    bufB: Uint8ClampedArray | Uint8Array,
    width: number,
    height: number,
    threshold = 18
): RgbaPixelDiffResult {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) {
        throw new Error('أبعاد الصورة للمقارنة غير صالحة');
    }

    const totalPixels = width * height;
    const expectedLen = totalPixels * 4;
    if (bufA.length < expectedLen || bufB.length < expectedLen) {
        throw new Error('حجم بيانات البكسل لا يتطابق مع أبعاد الصفحة');
    }

    const safeThreshold = Number.isFinite(threshold) ? Math.max(0, threshold) : 18;
    const diffBuffer = new Uint8ClampedArray(expectedLen);
    let changedPixels = 0;

    for (let i = 0; i < expectedLen; i += 4) {
        const rA = bufA[i];
        const gA = bufA[i + 1];
        const bA = bufA[i + 2];
        const aA = bufA[i + 3];

        const rB = bufB[i];
        const gB = bufB[i + 1];
        const bB = bufB[i + 2];
        const aB = bufB[i + 3];

        const differs =
            Math.abs(rA - rB) > safeThreshold ||
            Math.abs(gA - gB) > safeThreshold ||
            Math.abs(bA - bB) > safeThreshold ||
            Math.abs(aA - aB) > safeThreshold;

        if (differs) {
            changedPixels++;
            diffBuffer[i] = 235;
            diffBuffer[i + 1] = 35;
            diffBuffer[i + 2] = 95;
            diffBuffer[i + 3] = 255;
        } else {
            const gray = Math.round(0.299 * rA + 0.587 * gA + 0.114 * bA);
            const muted = Math.round(gray * 0.35 + 165);
            diffBuffer[i] = muted;
            diffBuffer[i + 1] = muted;
            diffBuffer[i + 2] = muted;
            diffBuffer[i + 3] = 255;
        }
    }

    const diffPercent = Math.round((changedPixels / totalPixels) * 10000) / 100;

    return {
        diffBuffer,
        width,
        height,
        changedPixels,
        totalPixels,
        diffPercent,
    };
}
