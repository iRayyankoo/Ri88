import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import type { OcrProgress } from './pdfOcr';

const { mockLoadPdfJsDocument, mockRenderPdfPageToCanvas, mockCreateWorker } = vi.hoisted(() => ({
    mockLoadPdfJsDocument: vi.fn(),
    mockRenderPdfPageToCanvas: vi.fn(),
    mockCreateWorker: vi.fn(),
}));

vi.mock('./pdfClient', () => ({
    loadPdfJsDocument: mockLoadPdfJsDocument,
    renderPdfPageToCanvas: mockRenderPdfPageToCanvas,
}));

vi.mock('tesseract.js', () => ({
    createWorker: mockCreateWorker,
    OEM: { LSTM_ONLY: 1 },
}));

import { runPdfOcr } from './pdfOcr';

describe('runPdfOcr subset progress labels (BUG-B6)', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('formats subset page progress as "صفحة <pageNum> (<idx> من <total>)" instead of "صفحة 3 من 2"', async () => {
        const doc = await PDFDocument.create();
        for (let i = 0; i < 5; i++) {
            doc.addPage([400, 600]);
        }
        const pdfBytes = await doc.save();

        const makeCanvas = () => {
            const c = document.createElement('canvas');
            c.width = 40;
            c.height = 40;
            c.toBlob = (cb: BlobCallback) => cb(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
            return c;
        };

        mockRenderPdfPageToCanvas.mockImplementation(async () => makeCanvas());
        mockLoadPdfJsDocument.mockResolvedValue({
            numPages: 5,
            getPage: vi.fn(async () => ({
                getTextContent: vi.fn(async () => ({ items: [] })),
                getViewport: () => ({ width: 400, height: 600 }),
                cleanup: vi.fn(),
            })),
            destroy: vi.fn(async () => undefined),
        });

        let loggerFn: ((msg: { status?: string; progress?: number }) => void) | undefined;
        mockCreateWorker.mockImplementation(
            async (_lang: string, _oem: number, opts?: { logger?: (msg: { status?: string; progress?: number }) => void }) => {
                loggerFn = opts?.logger;
                return {
                    setParameters: vi.fn(async () => undefined),
                    recognize: vi.fn(async () => {
                        loggerFn?.({ status: 'recognizing text', progress: 0.5 });
                        return {
                            data: {
                                text: 'SAMPLE OCR TEXT',
                                confidence: 92,
                            },
                        };
                    }),
                    terminate: vi.fn(async () => undefined),
                };
            }
        );

        const updates: OcrProgress[] = [];
        const res = await runPdfOcr(pdfBytes, {
            lang: 'eng',
            pages: [3, 4],
            generateSearchablePdf: false,
            hybridPreserveNativeText: false,
            onProgress: (u) => updates.push(u),
        });

        expect(res.pages.map((p) => p.pageNumber)).toEqual([3, 4]);
        const statuses = updates.map((u) => u.statusAr);
        expect(statuses).toContain('جاري التعرف على النص في صفحة 3 (1 من 2)...');
        expect(statuses).toContain('اكتمل التعرف الضوئي لصفحة 3 (1 من 2)');
        expect(statuses).toContain('جاري التعرف على النص في صفحة 4 (2 من 2)...');
        expect(statuses).toContain('اكتمل التعرف الضوئي لصفحة 4 (2 من 2)');
        for (const status of statuses) {
            expect(status).not.toMatch(/صفحة 3 من 2|صفحة 4 من 2/);
        }
    });
});
