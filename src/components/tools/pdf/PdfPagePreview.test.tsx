import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfPagePreview } from './PdfPagePreview';
import type { PdfJsDocumentProxy } from '@/lib/tools/pdfClient';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const loadPdfJsDocumentMock = vi.fn();

vi.mock('@/lib/tools/pdfClient', () => ({
    loadPdfJsDocument: (...args: unknown[]) => loadPdfJsDocumentMock(...args),
}));

async function flushMicrotasks(ms = 20) {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
    });
}

function createFakeCanvasContext(): CanvasRenderingContext2D {
    return {
        fillStyle: '#ffffff',
        fillRect: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        scale: vi.fn(),
        clearRect: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
}

function createMockPdfDoc(opts: {
    numPages: number;
    onGetPage?: (pageNum: number) => Promise<unknown>;
    onRender?: (pageNum: number) => { promise: Promise<void>; cancel: ReturnType<typeof vi.fn> };
}) {
    let destroyed = false;
    const destroy = vi.fn(async () => {
        destroyed = true;
    });
    const getPage = vi.fn(async (pageNum: number) => {
        if (destroyed) {
            const err = new Error('Transport destroyed');
            err.name = 'InvalidPDFException';
            throw err;
        }
        if (opts.onGetPage) {
            return opts.onGetPage(pageNum);
        }
        return {
            getViewport: ({ scale }: { scale: number }) => ({
                width: 595 * scale,
                height: 842 * scale,
            }),
            render: () =>
                opts.onRender
                    ? opts.onRender(pageNum)
                    : {
                          promise: Promise.resolve(),
                          cancel: vi.fn(),
                      },
            cleanup: vi.fn(),
        };
    });

    const doc = {
        numPages: opts.numPages,
        getPage,
        destroy,
    } as unknown as PdfJsDocumentProxy;

    return { doc, getPage, destroy };
}

describe('PdfPagePreview regression suite', () => {
    let container: HTMLDivElement;
    let root: Root;
    let getContextSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        loadPdfJsDocumentMock.mockReset();
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);
        getContextSpy = vi
            .spyOn(HTMLCanvasElement.prototype, 'getContext')
            .mockImplementation(() => createFakeCanvasContext());
    });

    afterEach(async () => {
        await act(async () => {
            root.unmount();
        });
        container.remove();
        getContextSpy.mockRestore();
    });

    it('replaces PDF A (page 2) with valid PDF B (page 1) without stuck error state and preserves RTL shell / LTR paper', async () => {
        const bytesA = new Uint8Array([37, 80, 68, 70, 45, 49]);
        const bytesB = new Uint8Array([37, 80, 68, 70, 45, 50]);

        const mockA = createMockPdfDoc({ numPages: 2 });
        const mockB = createMockPdfDoc({ numPages: 1 });

        let resolveDocB!: (doc: PdfJsDocumentProxy) => void;
        const docBPromise = new Promise<PdfJsDocumentProxy>((resolve) => {
            resolveDocB = resolve;
        });

        loadPdfJsDocumentMock.mockImplementation((bytes: Uint8Array) => {
            if (bytes === bytesA) return Promise.resolve(mockA.doc);
            return docBPromise;
        });

        await act(async () => {
            root.render(
                <PdfPagePreview
                    bytes={bytesA}
                    pageNumber={2}
                    totalPages={2}
                    onPageChange={vi.fn()}
                />
            );
        });
        await flushMicrotasks();

        expect(mockA.getPage).toHaveBeenCalledWith(2);
        const outer = container.querySelector('[data-testid="pdf-page-preview"]');
        expect(outer?.getAttribute('dir')).toBe('rtl');
        const canvas = container.querySelector('canvas');
        expect(canvas).not.toBeNull();
        expect(canvas?.parentElement?.getAttribute('dir')).toBe('ltr');

        // Replace PDF A (page 2) -> PDF B (page 1) in a single commit while docB is still pending
        await act(async () => {
            root.render(
                <PdfPagePreview
                    bytes={bytesB}
                    pageNumber={1}
                    totalPages={1}
                    onPageChange={vi.fn()}
                />
            );
        });
        await flushMicrotasks();

        // docA was destroyed and must NOT have errored into a stuck alert
        expect(mockA.destroy).toHaveBeenCalledTimes(1);
        expect(container.querySelector('[role="alert"]')).toBeNull();

        // Resolve docB and verify clean render of page 1 with no error alert
        await act(async () => {
            resolveDocB(mockB.doc);
        });
        await flushMicrotasks();

        expect(mockB.getPage).toHaveBeenCalledWith(1);
        expect(container.querySelector('[role="alert"]')).toBeNull();
        const canvasAfter = container.querySelector('canvas');
        expect(canvasAfter).not.toBeNull();
        expect(canvasAfter?.parentElement?.className).not.toContain('hidden');
        expect(canvasAfter!.width).toBeGreaterThan(0);
    });

    it('does not let an async RenderTask.cancel() finally block clobber a newer render task', async () => {
        const bytes = new Uint8Array([37, 80, 68, 70, 45, 51]);

        let rejectRender1!: (err: Error) => void;
        const cancel1 = vi.fn();
        const cancel2 = vi.fn();
        const cancel3 = vi.fn();

        const render1Promise = new Promise<void>((_, reject) => {
            rejectRender1 = reject;
        });
        const render2Promise = new Promise<void>(() => {
            // stays pending until page 3 switch
        });

        const mockDoc = createMockPdfDoc({
            numPages: 3,
            onRender: (pageNum) => {
                if (pageNum === 1) return { promise: render1Promise, cancel: cancel1 };
                if (pageNum === 2) return { promise: render2Promise, cancel: cancel2 };
                return { promise: Promise.resolve(), cancel: cancel3 };
            },
        });
        loadPdfJsDocumentMock.mockResolvedValue(mockDoc.doc);

        // Start render 1 (pending)
        await act(async () => {
            root.render(
                <PdfPagePreview bytes={bytes} pageNumber={1} totalPages={3} onPageChange={vi.fn()} />
            );
        });
        await flushMicrotasks();

        // Switch to page 2 -> cancels render 1, starts render 2
        await act(async () => {
            root.render(
                <PdfPagePreview bytes={bytes} pageNumber={2} totalPages={3} onPageChange={vi.fn()} />
            );
        });
        await flushMicrotasks();
        expect(cancel1).toHaveBeenCalledTimes(1);

        // Now render 1 asynchronously rejects with RenderingCancelledException AFTER render 2 started
        const cancelledErr = new Error('Rendering cancelled');
        cancelledErr.name = 'RenderingCancelledException';
        await act(async () => {
            rejectRender1(cancelledErr);
        });
        await flushMicrotasks();

        // Switch to page 3 -> render 2 MUST still be cancelled (not clobbered by render 1's finally)
        await act(async () => {
            root.render(
                <PdfPagePreview bytes={bytes} pageNumber={3} totalPages={3} onPageChange={vi.fn()} />
            );
        });
        await flushMicrotasks();

        expect(cancel2).toHaveBeenCalledTimes(1);
        expect(container.querySelector('[role="alert"]')).toBeNull();
    });

    it('releases GPU canvas backing store (width=0, height=0) on unmount even when initially mounted with bytes={null}', async () => {
        const bytes = new Uint8Array([37, 80, 68, 70, 45, 52]);
        const mockDoc = createMockPdfDoc({ numPages: 1 });
        loadPdfJsDocumentMock.mockResolvedValue(mockDoc.doc);

        // Initially mount with bytes={null} (default state before upload)
        await act(async () => {
            root.render(
                <PdfPagePreview bytes={null} pageNumber={1} totalPages={0} onPageChange={vi.fn()} />
            );
        });
        expect(container.querySelector('canvas')).toBeNull();

        // Load a PDF so canvas mounts and allocates backing store
        await act(async () => {
            root.render(
                <PdfPagePreview bytes={bytes} pageNumber={1} totalPages={1} onPageChange={vi.fn()} />
            );
        });
        await flushMicrotasks();

        const canvas = container.querySelector('canvas') as HTMLCanvasElement;
        expect(canvas).not.toBeNull();
        expect(canvas.width).toBeGreaterThan(0);
        expect(canvas.height).toBeGreaterThan(0);

        // Unmount component and verify backing store was explicitly zeroed
        await act(async () => {
            root.unmount();
        });
        expect(canvas.width).toBe(0);
        expect(canvas.height).toBe(0);

        // Recreate root for afterEach cleanup
        root = createRoot(container);
    });

    it('treats empty new Uint8Array(0) identically to null by showing upload prompt and disabling controls', async () => {
        await act(async () => {
            root.render(
                <PdfPagePreview
                    bytes={new Uint8Array(0)}
                    pageNumber={1}
                    totalPages={3}
                    onPageChange={vi.fn()}
                />
            );
        });
        await flushMicrotasks();

        expect(loadPdfJsDocumentMock).not.toHaveBeenCalled();
        expect(container.querySelector('canvas')).toBeNull();
        expect(container.textContent).toContain('ارفع ملف PDF لمعاينة الصفحات');

        const buttons = Array.from(container.querySelectorAll('button'));
        expect(buttons.length).toBeGreaterThanOrEqual(5);
        for (const btn of buttons) {
            expect(btn.disabled).toBe(true);
        }
    });
});
