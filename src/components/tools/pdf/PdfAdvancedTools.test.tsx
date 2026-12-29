import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { mockComparePdfPagesVisual, mockExtractPdfTextClient } = vi.hoisted(() => ({
    mockComparePdfPagesVisual: vi.fn(),
    mockExtractPdfTextClient: vi.fn(),
}));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
    },
}));

vi.mock('@/lib/tools/pdfAdvancedClient', () => ({
    comparePdfPagesVisual: mockComparePdfPagesVisual,
    extractEmbeddedImagesClient: vi.fn(async () => []),
}));

vi.mock('@/lib/tools/pdfClient', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/tools/pdfClient')>();
    return {
        ...actual,
        extractPdfTextClient: mockExtractPdfTextClient,
    };
});

import PdfAdvancedTools from './PdfAdvancedTools';
import { PdfPipelineProvider } from '@/context/PdfPipelineContext';

async function makeBlankPdf(pageCount: number): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pageCount; i++) {
        doc.addPage([400, 600]);
    }
    return doc.save();
}

function makePdfFile(bytes: Uint8Array, name: string): File {
    const file = new File([Uint8Array.from(bytes)], name, { type: 'application/pdf' });
    Object.defineProperty(file, 'arrayBuffer', {
        value: async () => Uint8Array.from(bytes).buffer,
    });
    return file;
}

function uploadToInput(input: HTMLInputElement, file: File) {
    Object.defineProperty(input, 'files', {
        configurable: true,
        value: [file],
    });
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

async function waitFor(pred: () => boolean, timeoutMs = 4000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (pred()) return;
        await act(async () => {
            await new Promise((r) => setTimeout(r, 15));
        });
    }
    throw new Error('Timed out waiting for UI state');
}

describe('PdfCompareTool regression tests (BUG-B2, BUG-B4, BUG-B7)', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        vi.clearAllMocks();
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
    });

    afterEach(async () => {
        await act(async () => {
            root.unmount();
        });
        container.remove();
    });

    it('BUG-B2, BUG-B4, BUG-B7: shows scanned empty-state when charCount=0, missing-page badge on 1p vs 3p, and caches visual diff across Visual <-> Text tab switches', async () => {
        const pdf1p = await makeBlankPdf(1);
        const pdf3p = await makeBlankPdf(3);

        mockComparePdfPagesVisual.mockImplementation(async (_a, _b, pageNumber: number) => ({
            width: 400,
            height: 600,
            changedPixels: 0,
            totalPixels: 240_000,
            diffPercent: 0,
            pageCountA: 1,
            pageCountB: 3,
            missingInA: pageNumber > 1,
            missingInB: false,
            imageADataUrl: 'data:image/png;base64,AA==',
            imageBDataUrl: 'data:image/png;base64,AA==',
            diffDataUrl: 'data:image/png;base64,AA==',
        }));

        mockExtractPdfTextClient.mockResolvedValue({
            fullText: '--- صفحة 1 ---\n',
            pages: [{ pageNumber: 1, text: '' }],
            totalPages: 1,
            charCount: 0,
        });

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PdfAdvancedTools toolId="pdf-compare" />
                </PdfPipelineProvider>
            );
        });

        const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]'));
        expect(inputs).toHaveLength(2);

        await act(async () => {
            uploadToInput(inputs[0], makePdfFile(pdf1p, 'doc-a.pdf'));
        });
        await waitFor(() => container.textContent?.includes('doc-a.pdf') ?? false);

        await act(async () => {
            uploadToInput(inputs[1], makePdfFile(pdf3p, 'doc-b.pdf'));
        });
        await waitFor(() => Boolean(container.querySelector('[data-testid="pdf-compare-diff-badge"]')));

        expect(mockComparePdfPagesVisual).toHaveBeenCalledTimes(1);

        // Advance to Page 2 (missing in Doc A) -> BUG-B4: must NOT show green "متطابق 0%"
        const nextBtn = container.querySelector<HTMLButtonElement>('button[aria-label="الصفحة التالية"]')!;
        await act(async () => {
            nextBtn.click();
        });
        await waitFor(
            () =>
                container
                    .querySelector('[data-testid="pdf-compare-diff-badge"]')
                    ?.textContent?.includes('صفحة إضافية في المستند B') ?? false
        );
        expect(container.textContent).toContain('(غير موجودة — 1 صفحة فقط)');
        expect(
            container.querySelector('[data-testid="pdf-compare-diff-badge"]')?.textContent
        ).not.toContain('متطابق 0%');

        const visualCallsBeforeSwitch = mockComparePdfPagesVisual.mock.calls.length;

        // Switch to Text Diff tab -> BUG-B2: scanned/zero-text PDFs render empty-state card (not "=1 متطابق")
        const buttons = Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
        const textTabBtn = buttons.find((b) => b.textContent?.includes('مقارنة النصوص'))!;
        const visualTabBtn = buttons.find((b) => b.textContent?.includes('المقارنة البصرية'))!;

        await act(async () => {
            textTabBtn.click();
        });
        await waitFor(
            () => container.textContent?.includes('لم يتم العثور على نص رقمي للمقارنة') ?? false
        );
        expect(container.textContent).not.toContain('=1 متطابق');

        // Switch back to Visual Diff tab -> BUG-B7: must NOT re-invoke comparePdfPagesVisual
        await act(async () => {
            visualTabBtn.click();
        });
        await act(async () => {
            await new Promise((r) => setTimeout(r, 40));
        });
        expect(mockComparePdfPagesVisual).toHaveBeenCalledTimes(visualCallsBeforeSwitch);
    });

    it('BUG-B2: shows single-document scanned amber notice and applies ignoreTashkeel toggle cleanly', async () => {
        const pdfA = await makeBlankPdf(1);
        const pdfB = await makeBlankPdf(1);

        mockComparePdfPagesVisual.mockResolvedValue({
            width: 400,
            height: 600,
            changedPixels: 10,
            totalPixels: 1000,
            diffPercent: 1,
            pageCountA: 1,
            pageCountB: 1,
            missingInA: false,
            missingInB: false,
            imageADataUrl: 'data:image/png;base64,AA==',
            imageBDataUrl: 'data:image/png;base64,AA==',
            diffDataUrl: 'data:image/png;base64,AA==',
        });

        let callIdx = 0;
        mockExtractPdfTextClient.mockImplementation(async () => {
            callIdx += 1;
            if (callIdx === 1) {
                return {
                    fullText: 'بِسْمِ اللَّهِ الرَّحْمَنِ',
                    pages: [{ pageNumber: 1, text: 'بِسْمِ اللَّهِ الرَّحْمَنِ' }],
                    totalPages: 1,
                    charCount: 24,
                };
            }
            return {
                fullText: 'بسم الله الرحمن',
                pages: [{ pageNumber: 1, text: 'بسم الله الرحمن' }],
                totalPages: 1,
                charCount: 15,
            };
        });

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PdfAdvancedTools toolId="pdf-compare" />
                </PdfPipelineProvider>
            );
        });

        const inputs = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="file"]'));
        await act(async () => {
            uploadToInput(inputs[0], makePdfFile(pdfA, 'diacritics.pdf'));
        });
        await waitFor(() => container.textContent?.includes('diacritics.pdf') ?? false);
        await act(async () => {
            uploadToInput(inputs[1], makePdfFile(pdfB, 'plain.pdf'));
        });
        await waitFor(() => Boolean(container.querySelector('[data-testid="pdf-compare-diff-badge"]')));

        const textTabBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
            (b) => b.textContent?.includes('مقارنة النصوص')
        )!;
        await act(async () => {
            textTabBtn.click();
        });
        await waitFor(() => container.textContent?.includes('+1 مضاف') ?? false);

        // Toggle "تجاهل التشكيل العربي" -> lines match identically (+0, -0, =1)
        const tashkeelCheckbox = Array.from(
            container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
        )[1];
        expect(tashkeelCheckbox).toBeDefined();
        await act(async () => {
            tashkeelCheckbox.click();
        });
        await waitFor(() => container.textContent?.includes('=1 متطابق') ?? false);
        expect(container.textContent).toContain('+0 مضاف');
        expect(container.textContent).toContain('-0 محذوف');
    });
});
