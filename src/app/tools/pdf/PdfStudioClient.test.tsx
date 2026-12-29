import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PdfPipelineProvider, usePdfPipeline } from '@/context/PdfPipelineContext';
import { searchTools } from '@/components/Portal/search';
import PdfStudioClient from './PdfStudioClient';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('PdfStudioClient staged-file CTA & Arabic search ranking regressions', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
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

    it('ranks key Arabic PDF and invoice queries accurately without inversion', () => {
        expect(searchTools('حماية pdf')[0]?.id).toBe('pdf-protect');
        expect(searchTools('قفل pdf')[0]?.id).toBe('pdf-protect');
        expect(searchTools('فك قفل pdf')[0]?.id).toBe('pdf-unlock');
        expect(searchTools('تشفير pdf')[0]?.id).toBe('pdf-protect');
        expect(searchTools('ترقيم pdf')[0]?.id).toBe('pdf-page-num');
        expect(searchTools('ترويسة pdf')[0]?.id).toBe('pdf-header-footer');
        expect(searchTools('تذييل pdf')[0]?.id).toBe('pdf-header-footer');
        expect(searchTools('فاتورة pdf')[0]?.id).toBe('prod-inv');
        expect(searchTools('فواتير pdf')[0]?.id).toBe('prod-inv');
    });

    it('shows "فتح بالملف الجاهز" only on valid pipeline receivers and not on non-receivers or sourceToolId', async () => {
        function StagedHarness() {
            const { stageFile } = usePdfPipeline();
            return (
                <>
                    <button
                        type="button"
                        data-testid="stage-signed"
                        onClick={() =>
                            stageFile({
                                bytes: new Uint8Array([37, 80, 68, 70]),
                                filename: 'signed-contract.pdf',
                                pageCount: 2,
                                sourceToolId: 'pdf-sign',
                            })
                        }
                    >
                        stage
                    </button>
                    <PdfStudioClient />
                </>
            );
        }

        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <StagedHarness />
                </PdfPipelineProvider>
            );
        });

        await act(async () => {
            (container.querySelector('[data-testid="stage-signed"]') as HTMLButtonElement).click();
        });

        const getCardText = (slug: string) =>
            container.querySelector(`a[data-studio-tool="${slug}"]`)?.textContent ?? '';

        // Non-receivers and the source tool itself must NOT claim they will open with the staged file
        expect(getCardText('img-to-pdf')).toContain('فتح الأداة محلياً');
        expect(getCardText('img-to-pdf')).not.toContain('فتح بالملف الجاهز');

        expect(getCardText('md-html-to-pdf')).toContain('فتح الأداة محلياً');
        expect(getCardText('md-html-to-pdf')).not.toContain('فتح بالملف الجاهز');

        expect(getCardText('pdf-sign')).toContain('فتح الأداة محلياً');
        expect(getCardText('pdf-sign')).not.toContain('فتح بالملف الجاهز');

        // Valid receivers MUST show "فتح بالملف الجاهز"
        expect(getCardText('pdf-compress')).toContain('فتح بالملف الجاهز');
        expect(getCardText('pdf-protect')).toContain('فتح بالملف الجاهز');
        expect(getCardText('pdf-redact')).toContain('فتح بالملف الجاهز');
    });
});
