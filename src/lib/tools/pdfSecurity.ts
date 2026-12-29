import {
    EncryptedPDFError,
    PDFArray,
    PDFDict,
    PDFDocument,
    PDFHexString,
    PDFName,
    PDFRef,
    PDFStream,
    PDFString,
} from '@cantoo/pdf-lib';
import type { PdfJsDocumentProxy } from './pdfClient';

export interface PdfProtectOptions {
    userPassword: string;
    ownerPassword?: string;
    permissions?: {
        printing?: 'highResolution' | 'lowResolution' | false;
        modifying?: boolean;
        copying?: boolean;
        annotating?: boolean;
    };
}

export interface UnlockPdfResult {
    bytes: Uint8Array;
    pageCount: number;
    alreadyUnencrypted?: boolean;
}

export interface RedactedPageRaster {
    bytes: Uint8Array;
    mime: 'image/png' | 'image/jpeg';
    widthPt: number;
    heightPt: number;
}

export interface NormalizedRedactionRect {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface PdfMetadataInfo {
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string;
    creator?: string;
    producer?: string;
    creationDate?: string;
    modificationDate?: string;
    hasXmpMetadata: boolean;
    pageCount: number;
}

export interface PdfMetadataUpdateOptions {
    scrubAll?: boolean;
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string[];
    creator?: string;
    producer?: string;
}

const ENCRYPTED_INPUT_ERROR_AR =
    'هذا الملف محمي بكلمة مرور بالفعل — يرجى فك قفله أولاً باستخدام أداة «فك قفل PDF»';

const INVALID_PDF_ERROR_AR =
    'تعذّر قراءة ملف PDF — تأكد من أن الملف سليم وغير تالف';

function isEncryptedPdfError(err: unknown): boolean {
    if (err instanceof EncryptedPDFError) return true;
    if (err instanceof Error && /is encrypted/i.test(err.message)) return true;
    return false;
}

function isPasswordFailureError(err: unknown): boolean {
    if (err instanceof EncryptedPDFError) return true;
    if (err instanceof Error && /(password|needs password|incorrect)/i.test(err.message)) {
        return true;
    }
    return false;
}

function isUint8ArrayLike(val: unknown): val is Uint8Array {
    return (
        val instanceof Uint8Array ||
        (ArrayBuffer.isView(val) && Object.prototype.toString.call(val) === '[object Uint8Array]')
    );
}

function normalizeNonEmptyPdfBytes(bytes: Uint8Array): Uint8Array {
    if (!isUint8ArrayLike(bytes) || bytes.byteLength === 0) {
        throw new Error('ملف PDF فارغ أو غير صالح');
    }
    return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
}

function assertValidLoadedPdf(doc: PDFDocument): number {
    try {
        if (!doc || !doc.catalog || typeof doc.catalog.get !== 'function') {
            throw new Error(INVALID_PDF_ERROR_AR);
        }
        const count = doc.getPageCount();
        if (!Number.isInteger(count) || count < 0) {
            throw new Error(INVALID_PDF_ERROR_AR);
        }
        doc.getPages();
        return count;
    } catch {
        throw new Error(INVALID_PDF_ERROR_AR);
    }
}

async function loadValidatedUnencryptedPdf(bytes: Uint8Array): Promise<{
    doc: PDFDocument;
    pageCount: number;
}> {
    let doc: PDFDocument;
    try {
        doc = await PDFDocument.load(bytes, { updateMetadata: false });
    } catch (err: unknown) {
        if (isEncryptedPdfError(err)) {
            throw new Error(ENCRYPTED_INPUT_ERROR_AR);
        }
        throw new Error(INVALID_PDF_ERROR_AR);
    }
    const pageCount = assertValidLoadedPdf(doc);
    return { doc, pageCount };
}

/**
 * Checks whether a byte buffer contains a valid `%PDF-` header signature within the first 1024 bytes.
 * Safe to call on encrypted PDFs without parsing their structure.
 */
export function hasPdfHeader(bytes: Uint8Array): boolean {
    if (!isUint8ArrayLike(bytes) || bytes.byteLength < 5) return false;
    const scanLen = Math.min(bytes.byteLength, 1024);
    for (let i = 0; i <= scanLen - 5; i += 1) {
        if (
            bytes[i] === 0x25 && // %
            bytes[i + 1] === 0x50 && // P
            bytes[i + 2] === 0x44 && // D
            bytes[i + 3] === 0x46 && // F
            bytes[i + 4] === 0x2d // -
        ) {
            return true;
        }
    }
    return false;
}

/**
 * Encrypts a PDF document using real ISO 32000-2 AES-256 Revision 6 encryption
 * with optional owner password and granular print/copy/modify/annotate permissions.
 */
export async function protectPdfAes256(
    bytes: Uint8Array,
    opts: PdfProtectOptions
): Promise<Uint8Array> {
    const safeBytes = normalizeNonEmptyPdfBytes(bytes);

    if (!opts || typeof opts.userPassword !== 'string' || opts.userPassword.trim().length === 0) {
        throw new Error('يرجى إدخال كلمة مرور صالحة لحماية الملف');
    }

    const { doc } = await loadValidatedUnencryptedPdf(safeBytes);

    const ownerPassword =
        typeof opts.ownerPassword === 'string' && opts.ownerPassword.length > 0
            ? opts.ownerPassword
            : undefined;

    try {
        doc.encrypt({
            userPassword: opts.userPassword,
            ownerPassword,
            permissions: opts.permissions,
            algorithm: 'AES-256',
        });
    } catch (err: unknown) {
        if (err instanceof Error && /PDF\/A/i.test(err.message)) {
            throw new Error(
                'لا يمكن تشفير مستند متوافق مع معيار PDF/A لأن هذا المعيار يمنع التشفير'
            );
        }
        throw new Error('تعذّر تطبيق التشفير AES-256 على ملف PDF');
    }

    // IMPORTANT: Keep default `useObjectStreams: true` (NEVER `false`) so `/Info` strings
    // are encrypted inside an AES-256 ObjStm instead of emitted as plaintext under `/StrF /StdCF`.
    return doc.save();
}

/**
 * Removes password protection and permission restrictions from an encrypted PDF locally
 * once the user supplies the valid user or owner password.
 */
export async function unlockPdf(
    bytes: Uint8Array,
    password: string
): Promise<UnlockPdfResult> {
    const safeBytes = normalizeNonEmptyPdfBytes(bytes);

    let probe: PDFDocument;
    try {
        probe = await PDFDocument.load(safeBytes, {
            ignoreEncryption: true,
            updateMetadata: false,
        });
    } catch {
        throw new Error(INVALID_PDF_ERROR_AR);
    }

    if (!probe.isEncrypted) {
        const pageCount = assertValidLoadedPdf(probe);
        return {
            bytes: safeBytes.slice(),
            pageCount,
            alreadyUnencrypted: true,
        };
    }

    let decrypted: PDFDocument;
    let pageCount: number;
    try {
        decrypted = await PDFDocument.load(safeBytes, {
            password,
            updateMetadata: false,
        });
        pageCount = assertValidLoadedPdf(decrypted);
    } catch (err: unknown) {
        if (isPasswordFailureError(err)) {
            if (!password) {
                throw new Error('هذا الملف محمي بكلمة مرور — يرجى إدخال كلمة المرور لفتحه');
            }
            throw new Error('كلمة المرور غير صحيحة — تعذّر فتح الملف المحمي');
        }
        throw new Error(INVALID_PDF_ERROR_AR);
    }

    // Rebuild cleanly into a brand-new PDFDocument instead of calling `decrypted.save()` directly
    // so zero stale `/XRef` `/Encrypt` entries leak into the unlocked output.
    const cleanDoc = await PDFDocument.create({ updateMetadata: false });
    if (pageCount > 0) {
        const copiedPages = await cleanDoc.copyPages(decrypted, decrypted.getPageIndices());
        for (const page of copiedPages) {
            cleanDoc.addPage(page);
        }
    }

    const unlockedBytes = await cleanDoc.save();
    return {
        bytes: unlockedBytes,
        pageCount,
    };
}

/**
 * Rebuilds a PDF document replacing ONLY redacted pages with permanently rasterized images
 * (zero original text operators, fonts, or content streams survive on redacted pages) while
 * copying all unredacted pages losslessly as vectors.
 *
 * @param originalBytes Original unencrypted PDF bytes
 * @param redactedPages Map keyed by **0-based `pageIndex`** (`0..pageCount - 1`)
 */
export async function rebuildPdfWithRedactedPages(
    originalBytes: Uint8Array,
    redactedPages: Map<number, RedactedPageRaster>
): Promise<Uint8Array> {
    const safeOriginalBytes = normalizeNonEmptyPdfBytes(originalBytes);
    const { doc: src, pageCount } = await loadValidatedUnencryptedPdf(safeOriginalBytes);

    for (const [pageIndex, entry] of redactedPages.entries()) {
        if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= pageCount) {
            throw new Error(`رقم الصفحة (${pageIndex + 1}) خارج نطاق صفحات المستند`);
        }
        if (!isUint8ArrayLike(entry.bytes) || entry.bytes.byteLength === 0) {
            throw new Error(`صورة الصفحة المعتمة (${pageIndex + 1}) فارغة أو غير صالحة`);
        }
        if (
            !Number.isFinite(entry.widthPt) ||
            entry.widthPt <= 0 ||
            !Number.isFinite(entry.heightPt) ||
            entry.heightPt <= 0
        ) {
            throw new Error(`أبعاد الصفحة المعتمة (${pageIndex + 1}) غير صالحة`);
        }
        if (entry.mime !== 'image/png' && entry.mime !== 'image/jpeg') {
            throw new Error('صيغة صورة التعتيم غير مدعومة (يُسمح بـ PNG أو JPEG فقط)');
        }
    }

    const out = await PDFDocument.create({ updateMetadata: false });

    for (let pageIndex = 0; pageIndex < pageCount; pageIndex += 1) {
        const raster = redactedPages.get(pageIndex);
        if (raster) {
            // NEVER copy the original page node/streams/fonts for a redacted page.
            const imgBytes =
                raster.bytes instanceof Uint8Array ? raster.bytes : new Uint8Array(raster.bytes);
            let embeddedImage;
            try {
                embeddedImage =
                    raster.mime === 'image/png'
                        ? await out.embedPng(imgBytes)
                        : await out.embedJpg(imgBytes);
            } catch {
                throw new Error('تعذّر تضمين صورة الصفحة المعتمة — بيانات الصورة غير صالحة');
            }
            const newPage = out.addPage([raster.widthPt, raster.heightPt]);
            newPage.drawImage(embeddedImage, {
                x: 0,
                y: 0,
                width: raster.widthPt,
                height: raster.heightPt,
            });
        } else {
            const [copiedPage] = await out.copyPages(src, [pageIndex]);
            out.addPage(copiedPage);
        }
    }

    return out.save();
}

function clamp01(value: number): number {
    if (!Number.isFinite(value)) return 0;
    if (value < 0) return 0;
    if (value > 1) return 1;
    return value;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) {
        throw new Error('تعذّر تحويل صورة الصفحة إلى بيانات ثنائية');
    }
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        out[i] = binary.charCodeAt(i);
    }
    return out;
}

async function canvasToImageBytes(
    canvas: HTMLCanvasElement,
    mime: 'image/png' | 'image/jpeg',
    quality: number
): Promise<Uint8Array> {
    if (typeof canvas.toBlob === 'function') {
        const blob = await new Promise<Blob | null>((resolve) => {
            canvas.toBlob((result) => resolve(result), mime, quality);
        });
        if (blob) {
            return new Uint8Array(await blob.arrayBuffer());
        }
    }
    const dataUrl = canvas.toDataURL(mime, quality);
    return dataUrlToUint8Array(dataUrl);
}

/**
 * Browser-only helper that renders a single 1-indexed PDF page at high resolution (default 2.5×),
 * paints solid opaque `#000000` redaction rectangles directly into the raster pixels, exports
 * PNG/JPEG bytes, and zeroes the canvas backing store immediately in `finally`.
 *
 * @param pdfDoc Loaded `pdfjs-dist` document proxy
 * @param pageNumber 1-based page number (`1..pdfDoc.numPages`)
 * @param rectsNorm Normalized top-left redaction rectangles in `[0..1]`
 */
export async function rasterizeRedactedPage(
    pdfDoc: PdfJsDocumentProxy,
    pageNumber: number,
    rectsNorm: NormalizedRedactionRect[],
    opts?: { scale?: number; mime?: 'image/png' | 'image/jpeg'; quality?: number }
): Promise<RedactedPageRaster> {
    if (typeof document === 'undefined') {
        throw new Error('تعمل عملية تحويل الصفحة المعتمة إلى صورة داخل المتصفح فقط');
    }

    if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > pdfDoc.numPages) {
        throw new Error(`رقم الصفحة (${pageNumber}) خارج نطاق المستند`);
    }

    const scale = opts?.scale && Number.isFinite(opts.scale) && opts.scale > 0 ? opts.scale : 2.5;
    const mime = opts?.mime ?? 'image/png';
    const quality = opts?.quality ?? 0.95;

    const page = await pdfDoc.getPage(pageNumber);
    const canvas = document.createElement('canvas');

    try {
        const baseViewport = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale });

        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));

        const ctx = canvas.getContext('2d');
        if (!ctx) {
            throw new Error('تعذّر تهيئة لوحة الرسم في المتصفح لإتمام التعتيم');
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.save();
        try {
            await page.render({
                canvasContext: ctx,
                viewport,
            }).promise;
        } finally {
            ctx.restore();
        }

        ctx.setTransform?.(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#000000';
        for (const rect of rectsNorm) {
            if (
                !Number.isFinite(rect.x) ||
                !Number.isFinite(rect.y) ||
                !Number.isFinite(rect.width) ||
                !Number.isFinite(rect.height) ||
                rect.width <= 0 ||
                rect.height <= 0
            ) {
                continue;
            }
            const x1 = clamp01(rect.x);
            const y1 = clamp01(rect.y);
            const x2 = clamp01(rect.x + rect.width);
            const y2 = clamp01(rect.y + rect.height);
            if (x2 <= x1 || y2 <= y1) continue;

            const rx = Math.max(0, Math.floor(x1 * canvas.width));
            const ry = Math.max(0, Math.floor(y1 * canvas.height));
            const rx2 = Math.min(canvas.width, Math.ceil(x2 * canvas.width));
            const ry2 = Math.min(canvas.height, Math.ceil(y2 * canvas.height));
            const rw = rx2 - rx;
            const rh = ry2 - ry;
            if (rw > 0 && rh > 0) {
                ctx.fillRect(rx, ry, rw, rh);
            }
        }

        const bytes = await canvasToImageBytes(canvas, mime, quality);
        return {
            bytes,
            mime,
            widthPt: baseViewport.width,
            heightPt: baseViewport.height,
        };
    } finally {
        canvas.width = 0;
        canvas.height = 0;
        page.cleanup();
    }
}

function readRawInfoString(infoDict: PDFDict, key: string): string | undefined {
    const raw = infoDict.lookup(PDFName.of(key));
    if (raw instanceof PDFString || raw instanceof PDFHexString) {
        const decoded = raw.decodeText();
        return decoded.length > 0 ? decoded : undefined;
    }
    return undefined;
}

function safeReadStringField(
    getter: () => string | undefined,
    infoDict: PDFDict,
    key: string
): string | undefined {
    try {
        const value = getter();
        if (typeof value === 'string' && value.length > 0) {
            return value;
        }
        return undefined;
    } catch {
        return readRawInfoString(infoDict, key);
    }
}

function safeReadDateField(
    getter: () => Date | undefined,
    infoDict: PDFDict,
    key: string
): string | undefined {
    try {
        const date = getter();
        if (date instanceof Date && !Number.isNaN(date.getTime())) {
            return date.toISOString();
        }
        return undefined;
    } catch {
        return readRawInfoString(infoDict, key);
    }
}

/**
 * Inspects a PDF's document Info dictionary fields, timestamps, page count, and XMP `/Metadata`
 * stream presence without modifying or lazily injecting any metadata into the document.
 */
export async function inspectPdfMetadata(bytes: Uint8Array): Promise<PdfMetadataInfo> {
    const safeBytes = normalizeNonEmptyPdfBytes(bytes);
    const { doc, pageCount } = await loadValidatedUnencryptedPdf(safeBytes);

    const hasXmpMetadata = hasDeepXmpMetadata(doc);

    const infoRef = doc.context.trailerInfo.Info;
    const infoDict = infoRef ? doc.context.lookupMaybe(infoRef, PDFDict) : undefined;

    if (!infoDict) {
        return {
            hasXmpMetadata,
            pageCount,
        };
    }

    const info: PdfMetadataInfo = {
        hasXmpMetadata,
        pageCount,
    };

    const title = safeReadStringField(() => doc.getTitle(), infoDict, 'Title');
    if (title !== undefined) info.title = title;

    const author = safeReadStringField(() => doc.getAuthor(), infoDict, 'Author');
    if (author !== undefined) info.author = author;

    const subject = safeReadStringField(() => doc.getSubject(), infoDict, 'Subject');
    if (subject !== undefined) info.subject = subject;

    const keywords = safeReadStringField(() => doc.getKeywords(), infoDict, 'Keywords');
    if (keywords !== undefined) info.keywords = keywords;

    const creator = safeReadStringField(() => doc.getCreator(), infoDict, 'Creator');
    if (creator !== undefined) info.creator = creator;

    const producer = safeReadStringField(() => doc.getProducer(), infoDict, 'Producer');
    if (producer !== undefined) info.producer = producer;

    const creationDate = safeReadDateField(
        () => doc.getCreationDate(),
        infoDict,
        'CreationDate'
    );
    if (creationDate !== undefined) info.creationDate = creationDate;

    const modificationDate = safeReadDateField(
        () => doc.getModificationDate(),
        infoDict,
        'ModDate'
    );
    if (modificationDate !== undefined) info.modificationDate = modificationDate;

    return info;
}

function deleteInfoKey(doc: PDFDocument, key: string): void {
    const infoRef = doc.context.trailerInfo.Info;
    if (!infoRef) return;
    const infoDict = doc.context.lookupMaybe(infoRef, PDFDict);
    if (infoDict) {
        infoDict.delete(PDFName.of(key));
    }
}

function hasDeepXmpMetadata(doc: PDFDocument): boolean {
    const metadataKey = PDFName.of('Metadata');
    const typeKey = PDFName.of('Type');
    const visited = new WeakSet<object>();

    const inspectValue = (value: unknown): boolean => {
        if (!value || typeof value !== 'object') return false;
        if (visited.has(value)) return false;
        visited.add(value);

        if (value instanceof PDFStream) {
            if (value.dict.get(typeKey) === metadataKey || value.dict.get(metadataKey)) {
                return true;
            }
            return inspectValue(value.dict);
        }

        if (value instanceof PDFDict) {
            if (value.get(metadataKey) || value.get(typeKey) === metadataKey) {
                return true;
            }
            for (const [, entry] of value.entries()) {
                if (entry instanceof PDFRef) {
                    const resolved = doc.context.lookup(entry);
                    if (inspectValue(resolved)) return true;
                } else if (inspectValue(entry)) {
                    return true;
                }
            }
            return false;
        }

        if (value instanceof PDFArray) {
            for (let i = 0; i < value.size(); i += 1) {
                const entry = value.get(i);
                if (entry instanceof PDFRef) {
                    const resolved = doc.context.lookup(entry);
                    if (inspectValue(resolved)) return true;
                } else if (inspectValue(entry)) {
                    return true;
                }
            }
            return false;
        }

        return false;
    };

    if (inspectValue(doc.catalog)) return true;
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        if (inspectValue(obj)) return true;
    }
    return false;
}

function stripAllMetadataFromContext(
    doc: PDFDocument,
    opts: { stripPieceInfo: boolean }
): void {
    const metadataKey = PDFName.of('Metadata');
    const pieceInfoKey = PDFName.of('PieceInfo');
    const typeKey = PDFName.of('Type');
    const visited = new WeakSet<object>();
    const refsToDelete = new Set<PDFRef>();

    const walkAndStrip = (value: unknown): void => {
        if (!value || typeof value !== 'object') return;
        if (visited.has(value)) return;
        visited.add(value);

        if (value instanceof PDFStream) {
            walkAndStrip(value.dict);
            return;
        }

        if (value instanceof PDFDict) {
            const meta = value.get(metadataKey);
            if (meta) {
                value.delete(metadataKey);
                if (meta instanceof PDFRef) refsToDelete.add(meta);
            }
            if (opts.stripPieceInfo) {
                const piece = value.get(pieceInfoKey);
                if (piece) {
                    value.delete(pieceInfoKey);
                    if (piece instanceof PDFRef) refsToDelete.add(piece);
                }
            }
            for (const [, entry] of value.entries()) {
                if (entry instanceof PDFDict || entry instanceof PDFArray || entry instanceof PDFStream) {
                    walkAndStrip(entry);
                }
            }
            return;
        }

        if (value instanceof PDFArray) {
            for (let i = 0; i < value.size(); i += 1) {
                const entry = value.get(i);
                if (entry instanceof PDFDict || entry instanceof PDFArray || entry instanceof PDFStream) {
                    walkAndStrip(entry);
                }
            }
        }
    };

    walkAndStrip(doc.catalog);
    for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
        if (obj instanceof PDFStream && obj.dict.get(typeKey) === metadataKey) {
            refsToDelete.add(ref);
            continue;
        }
        walkAndStrip(obj);
    }

    for (const ref of refsToDelete) {
        doc.context.delete(ref);
    }
}

function stripMetadataAndPieceInfoFromPageTree(
    src: PDFDocument,
    opts?: { stripPieceInfo?: boolean; deleteMetadataRefs?: boolean }
): void {
    const stripPieceInfo = opts?.stripPieceInfo ?? true;
    const deleteMetadataRefs = opts?.deleteMetadataRefs ?? false;
    const metadataKey = PDFName.of('Metadata');
    const pieceInfoKey = PDFName.of('PieceInfo');
    const parentKey = PDFName.of('Parent');
    const kidsKey = PDFName.of('Kids');
    const walked = new Set<PDFDict>();
    const metaRefsToDelete = new Set<PDFRef>();

    const stripNode = (dict: PDFDict) => {
        const meta = dict.get(metadataKey);
        if (meta) {
            dict.delete(metadataKey);
            if (deleteMetadataRefs && meta instanceof PDFRef) {
                metaRefsToDelete.add(meta);
            }
        }
        if (stripPieceInfo) {
            dict.delete(pieceInfoKey);
        }
    };

    for (const srcPage of src.getPages()) {
        stripNode(srcPage.node);
        const seenAncestors = new Set<PDFDict>([srcPage.node]);
        let parent = srcPage.node.lookupMaybe(parentKey, PDFDict);
        while (parent && !seenAncestors.has(parent)) {
            seenAncestors.add(parent);
            stripNode(parent);
            parent = parent.lookupMaybe(parentKey, PDFDict);
        }
    }

    const pagesRoot = src.catalog.lookupMaybe(PDFName.of('Pages'), PDFDict);
    if (pagesRoot) {
        const stack: PDFDict[] = [pagesRoot];
        while (stack.length > 0) {
            const node = stack.pop();
            if (!node || walked.has(node)) continue;
            walked.add(node);
            stripNode(node);
            const kids = node.lookupMaybe(kidsKey, PDFArray);
            if (kids) {
                for (let i = 0; i < kids.size(); i += 1) {
                    const child = kids.lookupMaybe(i, PDFDict);
                    if (child && !walked.has(child)) {
                        stack.push(child);
                    }
                }
            }
        }
    }

    for (const ref of metaRefsToDelete) {
        src.context.delete(ref);
    }
}

/**
 * Either completely scrubs ALL metadata (`scrubAll: true` — zero `/Info`, zero `/Metadata` XMP,
 * zero timestamps, zero `pdf-lib` producer markers, zero page/XObject `/Metadata` or `/PieceInfo`),
 * OR updates individual Info fields while stripping stale XMP metadata streams.
 */
export async function updateOrScrubPdfMetadata(
    bytes: Uint8Array,
    opts: PdfMetadataUpdateOptions
): Promise<Uint8Array> {
    const safeBytes = normalizeNonEmptyPdfBytes(bytes);
    const { doc: src } = await loadValidatedUnencryptedPdf(safeBytes);

    if (opts.scrubAll) {
        // Detach ALL `/Metadata` and `/PieceInfo` entries across catalog, page tree, and every
        // indirect/inline resource dict or Image/Form XObject BEFORE calling `cleanDoc.copyPages()`
        // so ZERO nested XMP/EXIF/GPS streams or private metadata ever get cloned into `cleanDoc`.
        stripMetadataAndPieceInfoFromPageTree(src, { stripPieceInfo: true, deleteMetadataRefs: true });
        stripAllMetadataFromContext(src, { stripPieceInfo: true });

        // Rebuild cleanly into a fresh document so zero orphaned `/Info` or XMP `/Metadata`
        // indirect objects remain serialized inside the raw PDF bytes.
        const cleanDoc = await PDFDocument.create({ updateMetadata: false });
        const pageIndices = src.getPageIndices();
        if (pageIndices.length > 0) {
            const copiedPages = await cleanDoc.copyPages(src, pageIndices);
            for (const page of copiedPages) {
                const pageMeta = page.node.get(PDFName.of('Metadata'));
                if (pageMeta) {
                    page.node.delete(PDFName.of('Metadata'));
                    if (pageMeta instanceof PDFRef) {
                        cleanDoc.context.delete(pageMeta);
                    }
                }
                const pieceInfo = page.node.get(PDFName.of('PieceInfo'));
                if (pieceInfo) {
                    page.node.delete(PDFName.of('PieceInfo'));
                    if (pieceInfo instanceof PDFRef) {
                        cleanDoc.context.delete(pieceInfo);
                    }
                }
                cleanDoc.addPage(page);
            }
        }
        return cleanDoc.save();
    }

    // Edit mode: strip stale catalog, leaf page, and ancestor `/Pages` XMP `/Metadata` so PDF
    // viewers do not show outdated XMP properties overriding edited `/Info` dictionary values.
    const catalogMeta = src.catalog.get(PDFName.of('Metadata'));
    if (catalogMeta) {
        src.catalog.delete(PDFName.of('Metadata'));
        if (catalogMeta instanceof PDFRef) {
            src.context.delete(catalogMeta);
        }
    }
    stripMetadataAndPieceInfoFromPageTree(src, { stripPieceInfo: false, deleteMetadataRefs: true });

    if (opts.title !== undefined) {
        const trimmed = opts.title.trim();
        if (trimmed.length === 0) {
            deleteInfoKey(src, 'Title');
        } else {
            src.setTitle(trimmed);
        }
    }

    if (opts.author !== undefined) {
        const trimmed = opts.author.trim();
        if (trimmed.length === 0) {
            deleteInfoKey(src, 'Author');
        } else {
            src.setAuthor(trimmed);
        }
    }

    if (opts.subject !== undefined) {
        const trimmed = opts.subject.trim();
        if (trimmed.length === 0) {
            deleteInfoKey(src, 'Subject');
        } else {
            src.setSubject(trimmed);
        }
    }

    if (opts.keywords !== undefined) {
        const cleaned = opts.keywords.map((k) => k.trim()).filter((k) => k.length > 0);
        if (cleaned.length === 0) {
            deleteInfoKey(src, 'Keywords');
        } else {
            src.setKeywords(cleaned);
        }
    }

    if (opts.creator !== undefined) {
        const trimmed = opts.creator.trim();
        if (trimmed.length === 0) {
            deleteInfoKey(src, 'Creator');
        } else {
            src.setCreator(trimmed);
        }
    }

    if (opts.producer !== undefined) {
        const trimmed = opts.producer.trim();
        if (trimmed.length === 0) {
            deleteInfoKey(src, 'Producer');
        } else {
            src.setProducer(trimmed);
        }
    }

    // If every Info key was removed, clean up the empty `/Info` dictionary and trailer pointer.
    const finalInfoRef = src.context.trailerInfo.Info;
    if (finalInfoRef) {
        const finalInfoDict = src.context.lookupMaybe(finalInfoRef, PDFDict);
        if (!finalInfoDict || finalInfoDict.entries().length === 0) {
            if (finalInfoRef instanceof PDFRef) {
                src.context.delete(finalInfoRef);
            }
            delete src.context.trailerInfo.Info;
        }
    }

    return src.save();
}
