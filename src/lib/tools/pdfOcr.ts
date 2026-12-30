"use client";

import { PDFDocument } from 'pdf-lib';
import { loadPdfJsDocument, renderPdfPageToCanvas } from './pdfClient';

export const OCR_WORKER_PATH = '/ocr/worker.min.js';
export const OCR_CORE_PATH = '/ocr';
export const OCR_LANG_PATH = '/ocr/tessdata';
export const OCR_CACHE_PATH = 'ri88-ocr-v1';

export type OcrLanguage = 'ara' | 'eng' | 'ara+eng';

export interface OcrProgress {
    stage: 'init' | 'page' | 'merge';
    pageNumber: number;
    pageIndex: number;
    totalPages: number;
    pageProgress: number; // 0..1
    overallProgress: number; // 0..1
    statusAr: string;
}

export interface PdfOcrOptions {
    lang: OcrLanguage;
    pages?: number[];
    hybridPreserveNativeText?: boolean;
    generateSearchablePdf?: boolean;
    dpi?: number;
    signal?: AbortSignal;
    onProgress?: (progress: OcrProgress) => void;
}

export type OcrConfidenceTier = 'high' | 'medium' | 'suspect';

export interface OcrWordItem {
    id: string;
    pageNumber: number;
    text: string;
    confidence: number;
    tier: OcrConfidenceTier;
}

export interface OcrPageResult {
    pageNumber: number;
    text: string;
    source: 'ocr' | 'native';
    confidence?: number;
    words?: OcrWordItem[];
}

export interface PdfOcrResult {
    text: string;
    pages: OcrPageResult[];
    searchablePdfBytes?: Uint8Array;
    ocrPageCount: number;
    nativePageCount: number;
    totalPages: number;
}

export function classifyOcrConfidence(confidence: number): OcrConfidenceTier {
    if (!Number.isFinite(confidence)) return 'suspect';
    if (confidence >= 85) return 'high';
    if (confidence >= 65) return 'medium';
    return 'suspect';
}

interface RawTesseractWord {
    text?: unknown;
    confidence?: unknown;
}

interface RawTesseractData {
    text?: unknown;
    confidence?: unknown;
    words?: RawTesseractWord[];
    blocks?: Array<{
        paragraphs?: Array<{
            lines?: Array<{
                words?: RawTesseractWord[];
            }>;
        }>;
    }>;
}

/**
 * Extracts word-level OCR items with confidence tiers from Tesseract.js v7 blocks
 * (or legacy words array), falling back gracefully to whitespace tokens with page confidence.
 */
export function extractOcrWordsFromData(data: unknown, pageNumber: number): OcrWordItem[] {
    if (!data || typeof data !== 'object') return [];
    const raw = data as RawTesseractData;
    const rawWords: RawTesseractWord[] = [];

    if (Array.isArray(raw.blocks)) {
        for (const block of raw.blocks) {
            if (!Array.isArray(block?.paragraphs)) continue;
            for (const para of block.paragraphs) {
                if (!Array.isArray(para?.lines)) continue;
                for (const line of para.lines) {
                    if (!Array.isArray(line?.words)) continue;
                    for (const w of line.words) {
                        rawWords.push(w);
                    }
                }
            }
        }
    }

    if (rawWords.length === 0 && Array.isArray(raw.words)) {
        for (const w of raw.words) {
            rawWords.push(w);
        }
    }

    const fallbackConf = typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
        ? Math.max(0, Math.min(100, Math.round(raw.confidence)))
        : 80;

    if (rawWords.length === 0 && typeof raw.text === 'string' && raw.text.trim()) {
        const tokens = raw.text.trim().split(/\s+/).filter(Boolean);
        return tokens.map((token, idx) => ({
            id: `p${pageNumber}-w${idx}`,
            pageNumber,
            text: token,
            confidence: fallbackConf,
            tier: classifyOcrConfidence(fallbackConf),
        }));
    }

    const out: OcrWordItem[] = [];
    for (const rw of rawWords) {
        const text = typeof rw?.text === 'string' ? rw.text.trim() : '';
        if (!text) continue;
        const conf =
            typeof rw.confidence === 'number' && Number.isFinite(rw.confidence)
                ? Math.max(0, Math.min(100, Math.round(rw.confidence)))
                : fallbackConf;
        out.push({
            id: `p${pageNumber}-w${out.length}`,
            pageNumber,
            text,
            confidence: conf,
            tier: classifyOcrConfidence(conf),
        });
    }
    return out;
}

/**
 * Reconstructs combined OCR text across all pages applying user word-level overrides.
 */
export function rebuildTextFromOcrWords(
    pages: OcrPageResult[],
    overrides: Record<string, string>
): string {
    return pages
        .map((page) => {
            const pageBody =
                page.words && page.words.length > 0
                    ? page.words
                          .map((w) => (w.id in overrides ? overrides[w.id] : w.text))
                          .filter((t) => t.trim().length > 0)
                          .join(' ')
                    : page.text;
            return pages.length > 1 ? `--- صفحة ${page.pageNumber} ---\n${pageBody}` : pageBody;
        })
        .join('\n\n')
        .trim();
}

const NATIVE_TEXT_MIN_LENGTH = 25;
const LOW_CONFIDENCE_RETRY_THRESHOLD = 80;

function createAbortError(): Error {
    const err = new Error('تم إلغاء عملية التعرف الضوئي (OCR)');
    err.name = 'AbortError';
    return err;
}

function getDefaultOcrDpi(): number {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
        return 165;
    }
    return 200;
}

/**
 * Separable O(W * H) sliding-window box blur on an 8-bit grayscale buffer.
 */
function boxBlurGrayscale(
    src: Uint8Array,
    width: number,
    height: number,
    radius: number
): Uint8Array {
    const r = Number.isFinite(radius) ? Math.floor(radius) : 0;
    if (r <= 0 || width <= 0 || height <= 0) return src.slice();

    const tmp = new Uint8Array(width * height);
    const out = new Uint8Array(width * height);

    for (let y = 0; y < height; y++) {
        const rowOffset = y * width;
        let sum = 0;
        let count = 0;
        const initEnd = Math.min(width - 1, r);
        for (let x = 0; x <= initEnd; x++) {
            sum += src[rowOffset + x];
            count++;
        }
        for (let x = 0; x < width; x++) {
            tmp[rowOffset + x] = Math.round(sum / count);
            const leaveX = x - r;
            if (leaveX >= 0) {
                sum -= src[rowOffset + leaveX];
                count--;
            }
            const enterX = x + r + 1;
            if (enterX < width) {
                sum += src[rowOffset + enterX];
                count++;
            }
        }
    }

    // Vertical pass — cache-friendly row-major sweep with column accumulators
    // matching exact [max(0, y - r), min(height - 1, y + r)] box window.
    const colSums = new Int32Array(width);
    const initEndY = Math.min(height - 1, r);
    let countY = initEndY + 1;
    for (let y = 0; y <= initEndY; y++) {
        const rowOffset = y * width;
        for (let x = 0; x < width; x++) {
            colSums[x] += tmp[rowOffset + x];
        }
    }

    for (let y = 0; y < height; y++) {
        const outOffset = y * width;
        for (let x = 0; x < width; x++) {
            out[outOffset + x] = Math.round(colSums[x] / countY);
        }

        if (y + 1 < height) {
            const leaveY = y - r;
            if (leaveY >= 0) {
                const leaveOffset = leaveY * width;
                for (let x = 0; x < width; x++) {
                    colSums[x] -= tmp[leaveOffset + x];
                }
                countY--;
            }
            const enterY = y + r + 1;
            if (enterY < height) {
                const enterOffset = enterY * width;
                for (let x = 0; x < width; x++) {
                    colSums[x] += tmp[enterOffset + x];
                }
                countY++;
            }
        }
    }

    return out;
}

/**
 * Standard OCR morphological smoothing & binarization for low-DPI, fax, or jagged
 * bitmap scans: validates dimensions & buffer bounds, alpha-composites non-opaque
 * pixels over white, converts RGBA to luminance, applies two separable box-blur passes
 * (Gaussian approximation) to de-jaggify staircase edges, and binarizes at `threshold`.
 */
export function preprocessRgbaForOcr(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    radius = 3,
    threshold = 180
): Uint8ClampedArray {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 0 || height < 0) {
        throw new Error('Invalid image dimensions for OCR preprocessing');
    }
    if (width === 0 || height === 0) {
        return new Uint8ClampedArray(0);
    }

    const pixelCount = width * height;
    if (rgba.length < pixelCount * 4) {
        throw new Error('RGBA buffer is shorter than width * height * 4');
    }

    const safeRadius = Number.isFinite(radius) ? Math.max(0, Math.floor(radius)) : 0;
    const safeThreshold = Number.isFinite(threshold) ? threshold : 180;

    const gray = new Uint8Array(pixelCount);
    for (let i = 0; i < pixelCount; i++) {
        const off = i * 4;
        const a = rgba[off + 3];
        const rawLum = 0.299 * rgba[off] + 0.587 * rgba[off + 1] + 0.114 * rgba[off + 2];
        gray[i] = a === 255 ? Math.round(rawLum) : Math.round(255 - (255 - rawLum) * (a / 255));
    }
    const pass1 = boxBlurGrayscale(gray, width, height, safeRadius);
    const pass2 = boxBlurGrayscale(pass1, width, height, safeRadius);

    const out = new Uint8ClampedArray(pixelCount * 4);
    for (let i = 0; i < pixelCount; i++) {
        const v = pass2[i] < safeThreshold ? 0 : 255;
        const off = i * 4;
        out[off] = v;
        out[off + 1] = v;
        out[off + 2] = v;
        out[off + 3] = 255;
    }
    return out;
}

function createPreprocessedOcrCanvas(
    source: HTMLCanvasElement,
    dpi: number
): HTMLCanvasElement | null {
    if (source.width <= 0 || source.height <= 0) return null;
    const radius = Math.max(1, Math.min(4, Math.round((dpi / 200) * 3)));
    const outCanvas = document.createElement('canvas');
    outCanvas.width = source.width;
    outCanvas.height = source.height;
    const srcCtx = source.getContext('2d', { willReadFrequently: true });
    const outCtx = outCanvas.getContext('2d');
    if (!srcCtx || !outCtx) return outCanvas;

    const imgData = srcCtx.getImageData(0, 0, source.width, source.height);
    const processed = preprocessRgbaForOcr(imgData.data, source.width, source.height, radius, 180);
    const outImg = outCtx.createImageData(source.width, source.height);
    outImg.data.set(processed);
    outCtx.putImageData(outImg, 0, 0);
    return outCanvas;
}

async function extractSinglePageNativeText(
    pdfDoc: import('pdfjs-dist').PDFDocumentProxy,
    pageNumber: number
): Promise<string> {
    const page = await pdfDoc.getPage(pageNumber);
    try {
        const content = await page.getTextContent();
        let line = '';
        const lines: string[] = [];

        for (const item of content.items) {
            if (!('str' in item)) continue;
            const str = item.str;
            const hasEOL = 'hasEOL' in item && Boolean(item.hasEOL);
            if (str) {
                line += line && !line.endsWith(' ') && !str.startsWith(' ') ? ` ${str}` : str;
            }
            if (hasEOL) {
                lines.push(line.trimEnd());
                line = '';
            }
        }
        if (line.trim()) {
            lines.push(line.trimEnd());
        }
        return lines.join('\n').trim();
    } finally {
        page.cleanup();
    }
}

/**
 * Runs 100% client-side local OCR on a PDF using strictly lazy-loaded `tesseract.js`
 * and self-hosted assets under `/ocr/` and `/ocr/tessdata/`.
 * Supports Arabic, English, Bilingual (`ara+eng`), Hybrid native-text preservation,
 * Searchable PDF export, live progress, and immediate AbortSignal cancellation.
 */
export async function runPdfOcr(
    bytes: Uint8Array,
    opts: PdfOcrOptions
): Promise<PdfOcrResult> {
    if (typeof window === 'undefined') {
        throw new Error('التعرف الضوئي (OCR) متاح فقط داخل المتصفح');
    }

    const {
        lang,
        hybridPreserveNativeText = true,
        generateSearchablePdf = true,
        signal,
        onProgress,
    } = opts;

    if (signal?.aborted) {
        throw createAbortError();
    }

    const dpi =
        opts.dpi !== undefined && Number.isFinite(opts.dpi) && opts.dpi >= 72
            ? Math.min(350, Math.round(opts.dpi))
            : getDefaultOcrDpi();
    const scale = dpi / 72;

    const pdfDoc = await loadPdfJsDocument(bytes);
    if (signal?.aborted) {
        await pdfDoc.destroy().catch(() => {});
        throw createAbortError();
    }
    const totalDocPages = pdfDoc.numPages;

    const targetPages =
        opts.pages && opts.pages.length > 0
            ? Array.from(
                  new Set(
                      opts.pages
                          .map((p) => Math.floor(p))
                          .filter((p) => p >= 1 && p <= totalDocPages)
                  )
              ).sort((a, b) => a - b)
            : Array.from({ length: totalDocPages }, (_, i) => i + 1);

    if (targetPages.length === 0) {
        await pdfDoc.destroy();
        throw new Error('لم يتم العثور على صفحات صالحة للتعرف الضوئي');
    }

    interface TesseractWorkerHandle {
        setParameters: (params: Record<string, string>) => Promise<unknown>;
        recognize: (
            image: HTMLCanvasElement,
            options?: { pdfTitle?: string },
            output?: { text?: boolean; blocks?: boolean; pdf?: boolean }
        ) => Promise<{
            data: {
                text?: string;
                confidence?: number;
                pdf?: number[] | Uint8Array | null;
                words?: RawTesseractWord[];
                blocks?: RawTesseractData['blocks'];
            };
        }>;
        terminate: () => Promise<unknown>;
    }

    // Dynamically typed worker handle (no top-level tesseract.js import!)
    let activeWorker: TesseractWorkerHandle | null = null;
    let disposed = false;

    let rejectWorkerError: ((err: Error) => void) | null = null;
    const workerErrorPromise = new Promise<never>((_resolve, reject) => {
        rejectWorkerError = reject;
    });
    workerErrorPromise.catch(() => {});

    let rejectAbort: ((err: Error) => void) | null = null;
    const abortPromise = new Promise<never>((_resolve, reject) => {
        rejectAbort = reject;
    });
    abortPromise.catch(() => {});

    const handleAbort = () => {
        disposed = true;
        if (activeWorker) {
            void activeWorker.terminate().catch(() => {});
        }
        rejectAbort?.(createAbortError());
    };

    if (signal) {
        signal.addEventListener('abort', handleAbort, { once: true });
    }

    const raceWithGuards = <T>(promise: Promise<T>): Promise<T> =>
        Promise.race([promise, workerErrorPromise, abortPromise]);

    let currentPageIdx = 0;
    let currentPageNum = targetPages[0];

    const ensureWorker = async () => {
        if (activeWorker) return activeWorker;
        if (disposed || signal?.aborted) throw createAbortError();

        onProgress?.({
            stage: 'init',
            pageNumber: currentPageNum,
            pageIndex: currentPageIdx,
            totalPages: targetPages.length,
            pageProgress: 0,
            overallProgress: currentPageIdx / targetPages.length,
            statusAr: 'جاري تحميل محرك OCR وبيانات اللغة محلياً...',
        });

        const { createWorker, OEM } = await import('tesseract.js');
        if (disposed || signal?.aborted) throw createAbortError();

        const createPromise = createWorker(lang, OEM.LSTM_ONLY, {
            workerPath: OCR_WORKER_PATH,
            corePath: OCR_CORE_PATH,
            langPath: OCR_LANG_PATH,
            gzip: true,
            cacheMethod: 'write',
            cachePath: OCR_CACHE_PATH,
            workerBlobURL: false,
            logger: (msg: { status?: string; progress?: number }) => {
                if (disposed || signal?.aborted) return;
                const p = typeof msg.progress === 'number' ? Math.max(0, Math.min(1, msg.progress)) : 0;
                if (msg.status === 'recognizing text') {
                    onProgress?.({
                        stage: 'page',
                        pageNumber: currentPageNum,
                        pageIndex: currentPageIdx,
                        totalPages: targetPages.length,
                        pageProgress: p,
                        overallProgress: (currentPageIdx + p) / targetPages.length,
                        statusAr: `جاري التعرف على النص في صفحة ${currentPageNum} (${currentPageIdx + 1} من ${targetPages.length})...`,
                    });
                } else if (
                    msg.status === 'loading language traineddata' ||
                    msg.status === 'initializing tesseract' ||
                    msg.status === 'loading tesseract core'
                ) {
                    onProgress?.({
                        stage: 'init',
                        pageNumber: currentPageNum,
                        pageIndex: currentPageIdx,
                        totalPages: targetPages.length,
                        pageProgress: p,
                        overallProgress: currentPageIdx / targetPages.length,
                        statusAr: 'جاري تجهيز ملفات اللغة المحلية (تُحفظ للعمل دون إنترنت)...',
                    });
                }
            },
            errorHandler: (err: unknown) => {
                const message =
                    err instanceof Error
                        ? err.message
                        : typeof err === 'string'
                          ? err
                          : 'تعذر تشغيل محرك التعرف الضوئي المحلي';
                rejectWorkerError?.(new Error(message));
            },
        });

        void createPromise
            .then((w) => {
                if (disposed || signal?.aborted) {
                    void (w as unknown as TesseractWorkerHandle).terminate().catch(() => {});
                }
            })
            .catch(() => {});

        const worker = (await raceWithGuards(createPromise)) as unknown as TesseractWorkerHandle;
        if (disposed || signal?.aborted) {
            void worker.terminate().catch(() => {});
            throw createAbortError();
        }
        activeWorker = worker;

        const params: Record<string, string> = {
            user_defined_dpi: String(Math.round(dpi)),
        };
        if (lang === 'ara' || lang === 'ara+eng') {
            params.preserve_interword_spaces = '0';
        }
        await raceWithGuards(worker.setParameters(params));

        return worker;
    };

    try {
        const pageResults: OcrPageResult[] = [];
        let ocrPageCount = 0;
        let nativePageCount = 0;

        const outDoc = generateSearchablePdf ? await PDFDocument.create() : null;
        const srcPdfLibDoc =
            generateSearchablePdf && hybridPreserveNativeText
                ? await PDFDocument.load(bytes)
                : null;
        if (disposed || signal?.aborted) throw createAbortError();

        for (let i = 0; i < targetPages.length; i++) {
            if (disposed || signal?.aborted) throw createAbortError();

            const pageNumber = targetPages[i];
            currentPageIdx = i;
            currentPageNum = pageNumber;

            if (hybridPreserveNativeText) {
                const nativeText = await extractSinglePageNativeText(pdfDoc, pageNumber);
                if (disposed || signal?.aborted) throw createAbortError();
                if (nativeText.trim().length >= NATIVE_TEXT_MIN_LENGTH) {
                    nativePageCount++;
                    pageResults.push({
                        pageNumber,
                        text: nativeText,
                        source: 'native',
                    });

                    if (outDoc && srcPdfLibDoc) {
                        const [copied] = await outDoc.copyPages(srcPdfLibDoc, [pageNumber - 1]);
                        if (disposed || signal?.aborted) throw createAbortError();
                        outDoc.addPage(copied);
                    }

                    onProgress?.({
                        stage: 'page',
                        pageNumber,
                        pageIndex: i,
                        totalPages: targetPages.length,
                        pageProgress: 1,
                        overallProgress: (i + 1) / targetPages.length,
                        statusAr: `تم الاحتفاظ بالنص الرقمي الأصلي لصفحة ${pageNumber} (وضع هجين)`,
                    });
                    continue;
                }
            }

            const worker = await ensureWorker();
            if (disposed || signal?.aborted) throw createAbortError();

            onProgress?.({
                stage: 'page',
                pageNumber,
                pageIndex: i,
                totalPages: targetPages.length,
                pageProgress: 0.05,
                overallProgress: (i + 0.05) / targetPages.length,
                statusAr: `جاري تصوير صفحة ${pageNumber} للتعرف الضوئي...`,
            });

            const canvas = await renderPdfPageToCanvas(pdfDoc, pageNumber, { scale });
            try {
                if (disposed || signal?.aborted) throw createAbortError();

                let recognition = await raceWithGuards(
                    worker.recognize(
                        canvas,
                        { pdfTitle: 'Ri88 OCR Document' },
                        { text: true, blocks: true, pdf: generateSearchablePdf }
                    )
                );
                if (disposed || signal?.aborted) throw createAbortError();

                const rawConfidence =
                    typeof recognition.data.confidence === 'number'
                        ? recognition.data.confidence
                        : 100;
                if (rawConfidence < LOW_CONFIDENCE_RETRY_THRESHOLD) {
                    const smoothedCanvas = createPreprocessedOcrCanvas(canvas, dpi);
                    if (smoothedCanvas) {
                        try {
                            const retryRecognition = await raceWithGuards(
                                worker.recognize(
                                    smoothedCanvas,
                                    { pdfTitle: 'Ri88 OCR Document' },
                                    { text: true, blocks: true, pdf: generateSearchablePdf }
                                )
                            );
                            if (disposed || signal?.aborted) throw createAbortError();

                            const retryConfidence =
                                typeof retryRecognition.data.confidence === 'number'
                                    ? retryRecognition.data.confidence
                                    : 0;
                            const retryText = (retryRecognition.data.text ?? '').trim();
                            if (retryText.length > 0 && retryConfidence > rawConfidence) {
                                recognition = retryRecognition;
                            }
                        } finally {
                            smoothedCanvas.width = 0;
                            smoothedCanvas.height = 0;
                        }
                    }
                }

                const recognizedText = (recognition.data.text ?? '').trim();
                const finalConfidence =
                    typeof recognition.data.confidence === 'number' &&
                    Number.isFinite(recognition.data.confidence)
                        ? Math.max(0, Math.min(100, Math.round(recognition.data.confidence)))
                        : undefined;
                const words = extractOcrWordsFromData(recognition.data, pageNumber);
                ocrPageCount++;
                pageResults.push({
                    pageNumber,
                    text: recognizedText,
                    source: 'ocr',
                    confidence: finalConfidence,
                    words,
                });

                if (outDoc && recognition.data.pdf) {
                    const rawPdf = recognition.data.pdf;
                    const pagePdfBytes =
                        rawPdf instanceof Uint8Array ? rawPdf : new Uint8Array(rawPdf);
                    const ocrPageDoc = await PDFDocument.load(pagePdfBytes);
                    if (disposed || signal?.aborted) throw createAbortError();
                    const copiedPages = await outDoc.copyPages(
                        ocrPageDoc,
                        ocrPageDoc.getPageIndices()
                    );
                    if (disposed || signal?.aborted) throw createAbortError();
                    for (const copied of copiedPages) {
                        outDoc.addPage(copied);
                    }
                }
            } finally {
                canvas.width = 0;
                canvas.height = 0;
            }

            if (disposed || signal?.aborted) throw createAbortError();

            onProgress?.({
                stage: 'page',
                pageNumber,
                pageIndex: i,
                totalPages: targetPages.length,
                pageProgress: 1,
                overallProgress: (i + 1) / targetPages.length,
                statusAr: `اكتمل التعرف الضوئي لصفحة ${pageNumber} (${i + 1} من ${targetPages.length})`,
            });
        }

        if (disposed || signal?.aborted) throw createAbortError();

        let searchablePdfBytes: Uint8Array | undefined;
        if (outDoc && outDoc.getPageCount() > 0) {
            onProgress?.({
                stage: 'merge',
                pageNumber: targetPages[targetPages.length - 1],
                pageIndex: targetPages.length - 1,
                totalPages: targetPages.length,
                pageProgress: 1,
                overallProgress: 0.98,
                statusAr: 'جاري تجميع ملف PDF القابل للبحث...',
            });
            searchablePdfBytes = await outDoc.save({ useObjectStreams: true });
            if (disposed || signal?.aborted) throw createAbortError();
        }

        const combinedText = pageResults
            .map((p) =>
                pageResults.length > 1 ? `--- صفحة ${p.pageNumber} ---\n${p.text}` : p.text
            )
            .join('\n\n')
            .trim();

        return {
            text: combinedText,
            pages: pageResults,
            searchablePdfBytes,
            ocrPageCount,
            nativePageCount,
            totalPages: targetPages.length,
        };
    } finally {
        disposed = true;
        if (signal) {
            signal.removeEventListener('abort', handleAbort);
        }
        if (activeWorker) {
            try {
                await activeWorker.terminate();
            } catch {
                // Ignore terminate errors after abort
            }
        }
        try {
            await pdfDoc.destroy();
        } catch {
            // Ignore destroy errors
        }
    }
}
