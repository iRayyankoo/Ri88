import React, { StrictMode, act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
    PdfPipelineProvider,
    usePdfPipeline,
    usePipelineIncoming,
    type PdfPipelineFile,
} from './PdfPipelineContext';
import {
    FileDropzone,
    PDF_PIPELINE_RECEIVER_SLUGS,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
} from '@/components/tools/pdf/shared';
import { sanitizeHtmlSafe } from '@/lib/tools/pdfAdvanced';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({
        push: pushMock,
    }),
}));

async function flushMicrotasks() {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 15));
    });
}

describe('PdfPipelineContext & Pipeline UI Primitives', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        pushMock.mockReset();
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

    it('returns a stable no-op fallback when usePdfPipeline is used outside PdfPipelineProvider', async () => {
        const observed: Array<ReturnType<typeof usePdfPipeline>> = [];

        function OutsideHarness({ tick }: { tick: number }) {
            const ctx = usePdfPipeline();
            observed.push(ctx);
            return (
                <div>
                    <span data-testid="tick">{tick}</span>
                    <span data-testid="staged-state">{ctx.stagedFile ? 'yes' : 'no'}</span>
                    <button
                        type="button"
                        data-testid="outside-stage-btn"
                        onClick={() =>
                            ctx.stageFile({
                                bytes: new Uint8Array([1, 2, 3]),
                                filename: 'outside.pdf',
                                sourceToolId: 'pdf-merge',
                            })
                        }
                    >
                        stage
                    </button>
                </div>
            );
        }

        await act(async () => {
            root.render(<OutsideHarness tick={1} />);
        });
        expect(container.querySelector('[data-testid="staged-state"]')?.textContent).toBe('no');

        await act(async () => {
            (container.querySelector('[data-testid="outside-stage-btn"]') as HTMLButtonElement).click();
        });
        await act(async () => {
            root.render(<OutsideHarness tick={2} />);
        });

        expect(observed.length).toBeGreaterThanOrEqual(2);
        expect(observed[0]).toBe(observed[1]);
        expect(container.querySelector('[data-testid="staged-state"]')?.textContent).toBe('no');
    });

    it('copies bytes defensively via slice() on stageFile and assigns strictly monotonic createdAt', async () => {
        const captured: Array<PdfPipelineFile | null> = [];
        const sourceBytes = new Uint8Array([37, 80, 68, 70, 45]);

        function StageHarness() {
            const { stagedFile, stageFile, clearFile } = usePdfPipeline();
            captured.push(stagedFile);
            return (
                <div>
                    <span data-testid="staged-name">{stagedFile?.filename ?? 'empty'}</span>
                    <span data-testid="staged-byte0">{stagedFile?.bytes[0] ?? -1}</span>
                    <button
                        type="button"
                        data-testid="stage-1"
                        onClick={() => {
                            stageFile({
                                bytes: sourceBytes,
                                filename: 'doc-1.pdf',
                                pageCount: 3,
                                sourceToolId: 'pdf-merge',
                            });
                            sourceBytes[0] = 99;
                        }}
                    >
                        stage-1
                    </button>
                    <button
                        type="button"
                        data-testid="stage-2"
                        onClick={() =>
                            stageFile({
                                bytes: new Uint8Array([1, 2]),
                                filename: 'doc-2.pdf',
                                sourceToolId: 'pdf-split',
                            })
                        }
                    >
                        stage-2
                    </button>
                    <button type="button" data-testid="clear-btn" onClick={clearFile}>
                        clear
                    </button>
                </div>
            );
        }

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <StageHarness />
                </PdfPipelineProvider>
            );
        });

        await act(async () => {
            (container.querySelector('[data-testid="stage-1"]') as HTMLButtonElement).click();
        });
        expect(container.querySelector('[data-testid="staged-name"]')?.textContent).toBe('doc-1.pdf');
        expect(container.querySelector('[data-testid="staged-byte0"]')?.textContent).toBe('37');

        const firstTs = captured.filter(Boolean).at(-1)!.createdAt;
        await act(async () => {
            (container.querySelector('[data-testid="stage-2"]') as HTMLButtonElement).click();
        });
        const secondTs = captured.filter(Boolean).at(-1)!.createdAt;
        expect(secondTs).toBeGreaterThan(firstTs);

        await act(async () => {
            (container.querySelector('[data-testid="clear-btn"]') as HTMLButtonElement).click();
        });
        expect(container.querySelector('[data-testid="staged-name"]')?.textContent).toBe('empty');
    });

    it('consumes staged PDF exactly once under React 19 StrictMode, skips same sourceToolId, and dismisses banner', async () => {
        const receivedFiles: PdfPipelineFile[] = [];

        function Consumer({ toolId }: { toolId: string }) {
            const { stagedFile } = usePdfPipeline();
            const { incomingBanner, dismissBanner } = usePipelineIncoming(toolId, (file) => {
                receivedFiles.push(file);
            });

            return (
                <div>
                    <span data-testid="context-has-staged">{stagedFile ? 'yes' : 'no'}</span>
                    <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />
                </div>
            );
        }

        function FlowHarness() {
            const { stageFile } = usePdfPipeline();
            const [activeTool, setActiveTool] = useState<'pdf-merge' | 'pdf-sign'>('pdf-merge');

            return (
                <div>
                    <button
                        type="button"
                        data-testid="stage-from-merge"
                        onClick={() =>
                            stageFile({
                                bytes: new Uint8Array([37, 80, 68, 70]),
                                filename: 'merged-contract.pdf',
                                pageCount: 4,
                                sourceToolId: 'pdf-merge',
                            })
                        }
                    >
                        stage-from-merge
                    </button>
                    <button type="button" data-testid="go-sign" onClick={() => setActiveTool('pdf-sign')}>
                        go-sign
                    </button>
                    <Consumer toolId={activeTool} />
                </div>
            );
        }

        await act(async () => {
            root.render(
                <StrictMode>
                    <PdfPipelineProvider>
                        <FlowHarness />
                    </PdfPipelineProvider>
                </StrictMode>
            );
        });

        await act(async () => {
            (container.querySelector('[data-testid="stage-from-merge"]') as HTMLButtonElement).click();
        });
        await flushMicrotasks();

        expect(container.querySelector('[data-testid="context-has-staged"]')?.textContent).toBe('yes');
        expect(receivedFiles).toHaveLength(0);

        await act(async () => {
            (container.querySelector('[data-testid="go-sign"]') as HTMLButtonElement).click();
        });
        await flushMicrotasks();

        const banner = container.querySelector('[data-testid="pdf-pipeline-incoming-banner"]');
        expect(banner).not.toBeNull();
        expect(banner?.textContent).toContain('merged-contract.pdf');
        expect(receivedFiles).toHaveLength(1);
        expect(receivedFiles[0].filename).toBe('merged-contract.pdf');
        expect(receivedFiles[0].pageCount).toBe(4);
        expect(receivedFiles[0].sourceToolId).toBe('pdf-merge');
        expect(Array.from(receivedFiles[0].bytes)).toEqual([37, 80, 68, 70]);
        expect(container.querySelector('[data-testid="context-has-staged"]')?.textContent).toBe('no');

        await act(async () => {
            (container.querySelector('button[aria-label="إغلاق الإشعار"]') as HTMLButtonElement).click();
        });
        expect(container.querySelector('[data-testid="pdf-pipeline-incoming-banner"]')).toBeNull();
    });

    it('stages output bytes and navigates via router.push when clicking a target in PdfPipelineActionBar', async () => {
        const snapshots: Array<PdfPipelineFile | null> = [];
        const original = new Uint8Array([10, 20, 30, 40]);

        function Inspector() {
            const { stagedFile } = usePdfPipeline();
            React.useEffect(() => {
                snapshots.push(stagedFile);
            }, [stagedFile]);
            return null;
        }

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <Inspector />
                    <PdfPipelineActionBar
                        bytes={original}
                        filename="report.pdf"
                        pageCount={2}
                        currentToolId="pdf-merge"
                        suggestedTargets={['pdf-merge', 'pdf-sign', 'pdf-protect', 'pdf-compress']}
                    />
                </PdfPipelineProvider>
            );
        });

        const bar = container.querySelector('[data-testid="pdf-pipeline-action-bar"]');
        expect(bar).not.toBeNull();
        expect(bar?.querySelector('[data-pipeline-target="pdf-merge"]')).toBeNull();
        expect(PDF_PIPELINE_RECEIVER_SLUGS).toHaveLength(23);
        expect(PDF_PIPELINE_RECEIVER_SLUGS).not.toContain('img-to-pdf');
        expect(PDF_PIPELINE_RECEIVER_SLUGS).not.toContain('md-html-to-pdf');

        const signChip = bar?.querySelector('[data-pipeline-target="pdf-sign"]') as HTMLButtonElement;
        expect(signChip).not.toBeNull();

        await act(async () => {
            signChip.click();
        });

        original[0] = 255;
        const stagedSnapshot = snapshots.at(-1) ?? null;
        expect(stagedSnapshot).not.toBeNull();
        expect(stagedSnapshot!.filename).toBe('report.pdf');
        expect(stagedSnapshot!.pageCount).toBe(2);
        expect(stagedSnapshot!.sourceToolId).toBe('pdf-merge');
        expect(stagedSnapshot!.bytes[0]).toBe(10);
        expect(pushMock).toHaveBeenCalledWith('/tools/pdf-sign');
    });

    it('stages a defensive copy of bytes and routes to /tools/pdf when clicking the Studio Hub button', async () => {
        const snapshots: Array<PdfPipelineFile | null> = [];
        const original = new Uint8Array([37, 80, 68, 70, 45]);

        function Inspector() {
            const { stagedFile } = usePdfPipeline();
            React.useEffect(() => {
                snapshots.push(stagedFile);
            }, [stagedFile]);
            return null;
        }

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <Inspector />
                    <PdfPipelineActionBar
                        bytes={original}
                        filename="merged-hub.pdf"
                        pageCount={3}
                        currentToolId="pdf-merge"
                    />
                </PdfPipelineProvider>
            );
        });

        expect(PDF_PIPELINE_RECEIVER_SLUGS).toHaveLength(23);
        expect(PDF_PIPELINE_RECEIVER_SLUGS).not.toContain('pdf');

        const hubButton = container.querySelector('[data-pipeline-target="pdf"]') as HTMLButtonElement;
        expect(hubButton).not.toBeNull();
        expect(hubButton.textContent?.trim()).toBe('استوديو PDF');

        await act(async () => {
            hubButton.click();
        });

        original[0] = 0;
        const stagedSnapshot = snapshots.at(-1) ?? null;
        expect(stagedSnapshot).not.toBeNull();
        expect(stagedSnapshot!.filename).toBe('merged-hub.pdf');
        expect(stagedSnapshot!.pageCount).toBe(3);
        expect(stagedSnapshot!.sourceToolId).toBe('pdf-merge');
        expect(stagedSnapshot!.bytes[0]).toBe(37);
        expect(pushMock).toHaveBeenCalledWith('/tools/pdf');
    });

    it('sets aria-label on FileDropzone to label only so sublabel keywords do not leak into accessible name', async () => {
        await act(async () => {
            root.render(
                <FileDropzone
                    accept="application/pdf,.pdf"
                    label="اختر أو اسحب ملف PDF لاستخراج الصور المضمّنة"
                    sublabel="يفحص الكائنات الداخلية ويستخرج الصور الأصلية مع تنزيل ZIP"
                    onFiles={() => {}}
                />
            );
        });

        const dropzoneButton = container.querySelector('[role="button"]') as HTMLElement | null;
        expect(dropzoneButton).not.toBeNull();
        expect(dropzoneButton?.getAttribute('aria-label')).toBe(
            'اختر أو اسحب ملف PDF لاستخراج الصور المضمّنة'
        );
        expect(dropzoneButton?.getAttribute('aria-label')).not.toContain('ZIP');
    });

    it('strips img and external media tags via browser DOMPurify in jsdom without leaking network sources', () => {
        const cleaned = sanitizeHtmlSafe(
            '<img src="x" onerror="alert(1)"><picture><source src="y"></picture><audio src="a"></audio><video src="v"><track kind="subtitles" src="https://evil.example/sub.vtt"></video><p>ok</p>'
        );
        expect(cleaned.toLowerCase()).not.toContain('<img');
        expect(cleaned.toLowerCase()).not.toContain('<picture');
        expect(cleaned.toLowerCase()).not.toContain('<source');
        expect(cleaned.toLowerCase()).not.toContain('<audio');
        expect(cleaned.toLowerCase()).not.toContain('<video');
        expect(cleaned.toLowerCase()).not.toContain('<track');
        expect(cleaned).toContain('<p>ok</p>');
    });

    it('BUG-A1: strips table/cell background egress, class UI-redressing, dialog, popover, download, and // hrefs via browser DOMPurify in jsdom', () => {
        const payload = [
            '<table background="https://evil.example/track.png"><tr><th background="https://evil.example/th.png">H</th><td background="https://evil.example/td.png">x</td></tr></table>',
            '<div class="fixed inset-0 z-50 bg-red-600 text-white" popover="auto">PHISHING OVERLAY</div>',
            '<dialog open>FAKE LOGIN</dialog>',
            '<a href="https://evil.example/malware.exe" download="invoice.pdf">dl</a>',
            '<a href="//evil.example/phish">phish</a>',
            '<a href="/safe/route">ok</a>',
        ].join('');

        const cleaned = sanitizeHtmlSafe(payload);
        const lower = cleaned.toLowerCase();
        expect(lower).not.toContain('background=');
        expect(lower).not.toContain('evil.example/track.png');
        expect(lower).not.toContain('evil.example/th.png');
        expect(lower).not.toContain('evil.example/td.png');
        expect(lower).not.toContain('class=');
        expect(lower).not.toContain('fixed inset-0');
        expect(lower).not.toContain('<dialog');
        expect(lower).not.toContain('popover');
        expect(lower).not.toContain('download=');
        expect(lower).not.toContain('//evil.example/phish');
        expect(cleaned).toContain('href="/safe/route"');
        expect(cleaned).toContain('href="https://evil.example/malware.exe"');
    });
});
