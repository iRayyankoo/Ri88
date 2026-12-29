import React, { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { PdfPipelineProvider, usePdfPipeline } from '@/context/PdfPipelineContext';
import { toast } from 'sonner';
import { renderStyledSignaturePng } from '@/lib/tools/pdfArabicRender';
import { PdfSignAnnotate } from './PdfSignAnnotate';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const TINY_PNG_BYTES = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
    0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f,
    0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x64,
    0xf8, 0xcf, 0x50, 0x0f, 0x00, 0x03, 0x86, 0x01, 0x80, 0x5a, 0x34, 0x7d, 0x6b, 0x00, 0x00,
    0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]);

const routerPushMock = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: routerPushMock }),
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
    },
}));

vi.mock('@/lib/tools/pdfClient', () => ({
    loadPdfJsDocument: vi.fn(async () => ({
        numPages: 2,
        getPage: async () => ({
            getViewport: ({ scale }: { scale: number }) => ({
                width: 400 * scale,
                height: 600 * scale,
            }),
            render: () => ({
                promise: Promise.resolve(),
                cancel: vi.fn(),
            }),
            cleanup: vi.fn(),
        }),
        destroy: vi.fn(async () => {}),
    })),
    normalizeImageFileToPdfInput: vi.fn(async () => ({
        bytes: TINY_PNG_BYTES,
        mime: 'image/png' as const,
        width: 120,
        height: 60,
        previewUrl: 'blob:mock-image-preview',
    })),
}));

vi.mock('@/lib/tools/pdfArabicRender', async () => {
    const actual = await vi.importActual<typeof import('@/lib/tools/pdfArabicRender')>(
        '@/lib/tools/pdfArabicRender'
    );
    return {
        ...actual,
        renderArabicTextPng: vi.fn(async () => ({
            pngBytes: TINY_PNG_BYTES,
            widthPt: 110,
            heightPt: 22,
        })),
        renderStyledSignaturePng: vi.fn(async () => ({
            pngBytes: TINY_PNG_BYTES,
            widthPt: 180,
            heightPt: 60,
        })),
        renderBadgePng: vi.fn(async () => ({
            pngBytes: TINY_PNG_BYTES,
            widthPt: 96,
            heightPt: 30,
        })),
    };
});

async function makeRealPdfBytes(pageCount = 2): Promise<Uint8Array> {
    const doc = await PDFDocument.create({ updateMetadata: false });
    for (let i = 0; i < pageCount; i++) {
        doc.addPage([400, 600]);
    }
    return doc.save({ useObjectStreams: false });
}

function PipelineStager({
    bytes,
    filename,
    sourceToolId,
}: {
    bytes: Uint8Array;
    filename: string;
    sourceToolId: string;
}) {
    const { stageFile } = usePdfPipeline();
    useEffect(() => {
        stageFile({ bytes, filename, pageCount: 2, sourceToolId });
    }, [stageFile, bytes, filename, sourceToolId]);
    return null;
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 3000): Promise<void> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
        if (predicate()) return;
        await act(async () => {
            await new Promise((resolve) => setTimeout(resolve, 25));
        });
    }
    expect(predicate()).toBe(true);
}

function setNativeInputValue(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
    const proto =
        input instanceof HTMLTextAreaElement
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('PdfSignAnnotate UI workbench', () => {
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    const originalResizeObserver = globalThis.ResizeObserver;

    let revokeSpy: ReturnType<typeof vi.fn>;
    let container: HTMLDivElement;
    let root: Root;

    beforeAll(() => {
        let blobIdx = 0;
        URL.createObjectURL = vi.fn(() => `blob:test-url-${++blobIdx}`);
        revokeSpy = vi.fn();
        URL.revokeObjectURL = revokeSpy as unknown as typeof URL.revokeObjectURL;

        HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
            save: vi.fn(),
            restore: vi.fn(),
            setTransform: vi.fn(),
            clearRect: vi.fn(),
            fillRect: vi.fn(),
            beginPath: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            quadraticCurveTo: vi.fn(),
            arc: vi.fn(),
            fill: vi.fn(),
            stroke: vi.fn(),
            scale: vi.fn(),
            translate: vi.fn(),
        })) as unknown as typeof HTMLCanvasElement.prototype.getContext;

        class MockResizeObserver {
            observe() {}
            unobserve() {}
            disconnect() {}
        }
        globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    });

    afterAll(() => {
        URL.createObjectURL = originalCreateObjectURL;
        URL.revokeObjectURL = originalRevokeObjectURL;
        HTMLCanvasElement.prototype.getContext = originalGetContext;
        globalThis.ResizeObserver = originalResizeObserver;
    });

    beforeEach(() => {
        routerPushMock.mockClear();
        revokeSpy.mockClear();
        vi.mocked(toast.error).mockClear();
        vi.mocked(toast.success).mockClear();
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

    it('renders all 3 tools cleanly with privacy badge and Arabic RTL controls', async () => {
        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PdfSignAnnotate toolId="pdf-sign" />
                </PdfPipelineProvider>
            );
        });
        expect(container.querySelector('[data-testid="pdf-sign-tool"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="sign-tab-draw"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="sign-tab-typed"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="sign-tab-upload"]')).not.toBeNull();
        expect(container.textContent).toContain('معالجة محلية 100%');

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PdfSignAnnotate toolId="pdf-annotate" />
                </PdfPipelineProvider>
            );
        });
        expect(container.querySelector('[data-testid="pdf-annotate-tool"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="annotate-tab-text"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="annotate-tab-date"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="annotate-tab-badge"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="annotate-tab-shape"]')).not.toBeNull();

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PdfSignAnnotate toolId="pdf-header-footer" />
                </PdfPipelineProvider>
            );
        });
        expect(container.querySelector('[data-testid="pdf-header-footer-tool"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="hf-header-right"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="hf-footer-center"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="hf-digits-arabic"]')).not.toBeNull();
        expect(container.querySelector('[data-testid="hf-digits-western"]')).not.toBeNull();
    }, 15_000);

    it('auto-ingests pipeline PDF in pdf-sign, places a typed Arabic signature, exports real PDF, and shows PipelineActionBar', async () => {
        const sampleBytes = await makeRealPdfBytes(2);

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager
                        bytes={sampleBytes}
                        filename="contract.pdf"
                        sourceToolId="pdf-merge"
                    />
                    <PdfSignAnnotate toolId="pdf-sign" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-pipeline-incoming-banner"]') !== null
        );
        expect(container.textContent).toContain('contract.pdf');

        // Wait until PdfPagePreview mounts the overlay container
        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-page-overlay"]') !== null
        );

        // Switch to typed signature tab, enter Arabic signature, and add it to the page
        await act(async () => {
            (container.querySelector('[data-testid="sign-tab-typed"]') as HTMLButtonElement).click();
        });

        const input = container.querySelector(
            '[data-testid="signature-typed-input"]'
        ) as HTMLInputElement;
        await act(async () => {
            setNativeInputValue(input, 'أحمد العتيبي');
        });

        await act(async () => {
            (
                container.querySelector('[data-testid="sign-add-overlay-btn"]') as HTMLButtonElement
            ).click();
        });

        await waitForCondition(
            () => container.querySelectorAll('[data-testid="placed-overlay-item"]').length === 1
        );

        // Export signed PDF and verify PipelineActionBar renders
        await act(async () => {
            (container.querySelector('[data-testid="sign-export-btn"]') as HTMLButtonElement).click();
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-pipeline-action-bar"]') !== null
        );
        expect(container.textContent).toContain('contract-signed.pdf');

        // Delete placed overlay and confirm its Object URL gets revoked
        const deleteBtn = container.querySelector(
            'button[aria-label^="حذف توقيع"]'
        ) as HTMLButtonElement;
        expect(deleteBtn).not.toBeNull();
        await act(async () => {
            deleteBtn.click();
        });
        expect(container.querySelectorAll('[data-testid="placed-overlay-item"]')).toHaveLength(0);
        expect(revokeSpy).toHaveBeenCalled();
    }, 15_000);

    it('auto-ingests pipeline PDF in pdf-annotate, adds Hijri date, checkmark, and highlight, then exports with PipelineActionBar', async () => {
        const sampleBytes = await makeRealPdfBytes(2);

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager
                        bytes={sampleBytes}
                        filename="form.pdf"
                        sourceToolId="pdf-split"
                    />
                    <PdfSignAnnotate toolId="pdf-annotate" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-page-overlay"]') !== null
        );

        // Add Hijri date stamp
        await act(async () => {
            (
                container.querySelector('[data-testid="annotate-tab-date"]') as HTMLButtonElement
            ).click();
        });
        await act(async () => {
            (
                container.querySelector(
                    '[data-testid="annotate-add-hijri-btn"]'
                ) as HTMLButtonElement
            ).click();
        });

        // Add checkmark badge
        await act(async () => {
            (
                container.querySelector('[data-testid="annotate-tab-badge"]') as HTMLButtonElement
            ).click();
        });
        await act(async () => {
            (
                container.querySelector(
                    '[data-testid="annotate-add-check-btn"]'
                ) as HTMLButtonElement
            ).click();
        });

        // Add translucent highlight rectangle
        await act(async () => {
            (
                container.querySelector('[data-testid="annotate-tab-shape"]') as HTMLButtonElement
            ).click();
        });
        await act(async () => {
            (
                container.querySelector(
                    '[data-testid="annotate-add-highlight-btn"]'
                ) as HTMLButtonElement
            ).click();
        });

        await waitForCondition(
            () => container.querySelectorAll('[data-testid="placed-overlay-item"]').length === 3
        );

        await act(async () => {
            (
                container.querySelector('[data-testid="annotate-export-btn"]') as HTMLButtonElement
            ).click();
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-pipeline-action-bar"]') !== null
        );
        expect(container.textContent).toContain('form-annotated.pdf');
    }, 15_000);

    it('auto-ingests pipeline PDF in pdf-header-footer, previews Arabic/Western digits & skipFirstPage, and exports with PipelineActionBar', async () => {
        const sampleBytes = await makeRealPdfBytes(2);

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager
                        bytes={sampleBytes}
                        filename="report.pdf"
                        sourceToolId="pdf-merge"
                    />
                    <PdfSignAnnotate toolId="pdf-header-footer" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="hf-preview-overlay"]') !== null
        );

        const getPreviewText = () =>
            container.querySelector('[data-testid="hf-preview-overlay"]')?.textContent ?? '';

        expect(getPreviewText()).toContain('صفحة ١ من ٢');

        // Toggle to Western digits
        await act(async () => {
            (
                container.querySelector('[data-testid="hf-digits-western"]') as HTMLButtonElement
            ).click();
        });
        expect(getPreviewText()).toContain('صفحة 1 من 2');

        // Toggle skipFirstPage and verify skipped notice appears on page 1
        const skipCheckbox = container.querySelector(
            '[data-testid="hf-skip-first"] input[type="checkbox"]'
        ) as HTMLInputElement;
        await act(async () => {
            skipCheckbox.click();
        });
        expect(getPreviewText()).toContain('هذه الصفحة مستثناة');

        // Export header/footer PDF
        await act(async () => {
            (container.querySelector('[data-testid="hf-export-btn"]') as HTMLButtonElement).click();
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-pipeline-action-bar"]') !== null
        );
        expect(container.textContent).toContain('report-header-footer.pdf');
    }, 15_000);

    it('updates bordered box borderOpacity via inspector slider (not a no-op)', async () => {
        const sampleBytes = await makeRealPdfBytes(1);

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager bytes={sampleBytes} filename="box.pdf" sourceToolId="pdf-merge" />
                    <PdfSignAnnotate toolId="pdf-annotate" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-page-overlay"]') !== null
        );

        await act(async () => {
            (container.querySelector('[data-testid="annotate-tab-shape"]') as HTMLButtonElement).click();
        });
        await act(async () => {
            (container.querySelector('[data-testid="annotate-add-box-btn"]') as HTMLButtonElement).click();
        });

        const borderSlider = container.querySelector(
            '[data-testid="inspector-border-opacity-slider"]'
        ) as HTMLInputElement;
        expect(borderSlider).not.toBeNull();
        expect(borderSlider.value).toBe('95');
        expect(container.textContent).toContain('شفافية الإطار (95%)');

        await act(async () => {
            setNativeInputValue(borderSlider, '40');
        });

        expect(container.textContent).toContain('شفافية الإطار (40%)');
        const overlayRectChild = container.querySelector(
            '[data-testid="placed-overlay-item"] > div'
        ) as HTMLDivElement;
        expect(overlayRectChild.style.border).toContain('0.4');
    }, 15_000);

    it('keeps 3 aligned grid columns in HeaderFooterPreviewOverlay and stacks footer-center with flex-col-reverse', async () => {
        const sampleBytes = await makeRealPdfBytes(2);

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager bytes={sampleBytes} filename="hf.pdf" sourceToolId="pdf-merge" />
                    <PdfSignAnnotate toolId="pdf-header-footer" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="hf-preview-overlay"]') !== null
        );

        // Default has headerLeft='{date}', headerRight='' -> adding headerCenter must still render 3 grid columns
        const centerInput = container.querySelector(
            '[data-testid="hf-header-center"]'
        ) as HTMLInputElement;
        await act(async () => {
            setNativeInputValue(centerInput, 'عنوان مركزي');
        });

        const headerRow = container.querySelector(
            '[data-testid="hf-preview-header-row"]'
        ) as HTMLDivElement;
        expect(headerRow).not.toBeNull();
        expect(headerRow.className).toContain('grid-cols-3');
        expect(headerRow.children).toHaveLength(3);

        // Upload a logo and place it in footer-center alongside default footerCenter text -> flex-col-reverse
        const logoInputs = container.querySelectorAll('input[type="file"]');
        const logoFileInput = logoInputs[logoInputs.length - 1] as HTMLInputElement;
        const fakeLogo = new File([TINY_PNG_BYTES], 'logo.png', { type: 'image/png' });
        await act(async () => {
            Object.defineProperty(logoFileInput, 'files', {
                value: [fakeLogo],
                configurable: true,
            });
            logoFileInput.dispatchEvent(new Event('change', { bubbles: true }));
        });

        await waitForCondition(
            () => container.querySelector('select[title="موضع الشعار"]') !== null
        );

        const placementSelect = container.querySelector(
            'select[title="موضع الشعار"]'
        ) as HTMLSelectElement;
        await act(async () => {
            placementSelect.value = 'footer-center';
            placementSelect.dispatchEvent(new Event('change', { bubbles: true }));
        });

        const footerCenterSlot = container.querySelector(
            '[data-hf-slot="footer-center"]'
        ) as HTMLDivElement;
        expect(footerCenterSlot).not.toBeNull();
        expect(footerCenterSlot.className).toContain('flex-col-reverse');
    }, 15_000);

    it('hides typed signature preview image immediately when signature-typed-input is cleared', async () => {
        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PdfSignAnnotate toolId="pdf-sign" />
                </PdfPipelineProvider>
            );
        });

        await act(async () => {
            (container.querySelector('[data-testid="sign-tab-typed"]') as HTMLButtonElement).click();
        });

        await waitForCondition(
            () => container.querySelector('img[alt="معاينة التوقيع المكتوب"]') !== null
        );

        const input = container.querySelector(
            '[data-testid="signature-typed-input"]'
        ) as HTMLInputElement;
        await act(async () => {
            setNativeInputValue(input, '');
        });

        expect(container.querySelector('img[alt="معاينة التوقيع المكتوب"]')).toBeNull();
        expect(revokeSpy).toHaveBeenCalled();
    }, 15_000);

    it('blocks pdf-header-footer export when pageRange="1" + skipFirstPage=true leaves 0 target pages and floors fractional startNumber', async () => {
        const sampleBytes = await makeRealPdfBytes(2);

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager bytes={sampleBytes} filename="range.pdf" sourceToolId="pdf-merge" />
                    <PdfSignAnnotate toolId="pdf-header-footer" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="hf-preview-overlay"]') !== null
        );

        // Switch to Western digits and test fractional startNumber="2.7" -> preview renders "2"
        await act(async () => {
            (
                container.querySelector('[data-testid="hf-digits-western"]') as HTMLButtonElement
            ).click();
        });
        const startNumInput = container.querySelector(
            '[data-testid="hf-start-number"]'
        ) as HTMLInputElement;
        await act(async () => {
            setNativeInputValue(startNumInput, '2.7');
        });
        expect(
            container.querySelector('[data-testid="hf-preview-overlay"]')?.textContent
        ).toContain('صفحة 2 من 2');
        expect(
            container.querySelector('[data-testid="hf-preview-overlay"]')?.textContent
        ).not.toContain('2.7');

        // Enter pageRange="1" + skipFirstPage=true -> 0 target pages
        const rangeInput = container.querySelector(
            '[data-testid="hf-page-range"]'
        ) as HTMLInputElement;
        await act(async () => {
            setNativeInputValue(rangeInput, '1');
        });
        const skipCheckbox = container.querySelector(
            '[data-testid="hf-skip-first"] input[type="checkbox"]'
        ) as HTMLInputElement;
        await act(async () => {
            skipCheckbox.click();
        });

        expect(container.querySelector('[data-testid="hf-zero-target-warning"]')).not.toBeNull();

        await act(async () => {
            (container.querySelector('[data-testid="hf-export-btn"]') as HTMLButtonElement).click();
        });

        expect(vi.mocked(toast.error)).toHaveBeenCalledWith(
            expect.stringContaining('لا توجد صفحات مستهدفة')
        );
        expect(vi.mocked(toast.success)).not.toHaveBeenCalled();
        expect(container.querySelector('[data-testid="pdf-pipeline-action-bar"]')).toBeNull();
    }, 15_000);

    it('rejects corrupted pipeline PDF with toast.error and does NOT render PdfPipelineIncomingBanner', async () => {
        const corruptedBytes = new Uint8Array([0, 1, 2, 3, 4, 5]);

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager
                        bytes={corruptedBytes}
                        filename="broken.pdf"
                        sourceToolId="pdf-merge"
                    />
                    <PdfSignAnnotate toolId="pdf-sign" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(() => vi.mocked(toast.error).mock.calls.length > 0);
        expect(container.querySelector('[data-testid="pdf-pipeline-incoming-banner"]')).toBeNull();
    }, 15_000);

    it('keeps xNorm + wNorm <= 1 strictly during aspect-locked width resize and resizes via keyboard handle without bubbling', async () => {
        const sampleBytes = await makeRealPdfBytes(1);
        vi.mocked(renderStyledSignaturePng).mockResolvedValueOnce({
            pngBytes: TINY_PNG_BYTES,
            widthPt: 100,
            heightPt: 225,
        });

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PipelineStager bytes={sampleBytes} filename="aspect.pdf" sourceToolId="pdf-merge" />
                    <PdfSignAnnotate toolId="pdf-sign" />
                </PdfPipelineProvider>
            );
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="pdf-page-overlay"]') !== null
        );

        await act(async () => {
            (container.querySelector('[data-testid="sign-tab-typed"]') as HTMLButtonElement).click();
        });
        await act(async () => {
            (container.querySelector('[data-testid="sign-add-overlay-btn"]') as HTMLButtonElement).click();
        });

        await waitForCondition(
            () => container.querySelector('[data-testid="placed-overlay-item"]') !== null
        );

        // Push X slider to max right edge, then push Width slider to max (95%)
        const xSlider = container.querySelector(
            '[data-testid="inspector-x-slider"]'
        ) as HTMLInputElement;
        const wSlider = container.querySelector(
            '[data-testid="inspector-width-slider"]'
        ) as HTMLInputElement;

        await act(async () => {
            setNativeInputValue(xSlider, '95');
        });
        await act(async () => {
            setNativeInputValue(wSlider, '95');
        });

        const overlayEl = container.querySelector(
            '[data-testid="placed-overlay-item"]'
        ) as HTMLDivElement;
        const leftPct = parseFloat(overlayEl.style.left);
        const topPct = parseFloat(overlayEl.style.top);
        const widthPct = parseFloat(overlayEl.style.width);
        const heightPct = parseFloat(overlayEl.style.height);
        expect(leftPct + widthPct).toBeLessThanOrEqual(100);
        expect(topPct + heightPct).toBeLessThanOrEqual(100);

        // Verify outer role is group (not nested button) and resize handle handles ArrowLeft without moving X
        expect(overlayEl.getAttribute('role')).toBe('group');
        const resizeHandle = container.querySelector(
            '[data-testid="overlay-resize-handle"]'
        ) as HTMLDivElement;
        const leftBefore = parseFloat(overlayEl.style.left);
        const widthBefore = parseFloat(overlayEl.style.width);

        await act(async () => {
            resizeHandle.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true })
            );
        });

        const leftAfter = parseFloat(overlayEl.style.left);
        const widthAfter = parseFloat(overlayEl.style.width);
        expect(leftAfter).toBeCloseTo(leftBefore, 3);
        expect(widthAfter).toBeLessThan(widthBefore);
    }, 15_000);
});
