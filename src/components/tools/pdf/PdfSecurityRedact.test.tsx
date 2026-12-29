import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PDFDocument, PDFName, StandardFonts } from '@cantoo/pdf-lib';
import { PdfPipelineProvider } from '@/context/PdfPipelineContext';
import * as pdfTools from '@/lib/tools/pdf';
import * as pdfSecurity from '@/lib/tools/pdfSecurity';
import { PdfSecurityRedact, type PdfSecurityRedactToolId } from './PdfSecurityRedact';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push: pushMock }),
}));

vi.mock('sonner', () => ({
    toast: {
        success: vi.fn(),
        error: vi.fn(),
        info: vi.fn(),
    },
}));

vi.mock('@/lib/tools/pdfClient', () => ({
    loadPdfJsDocument: vi.fn(async () => ({
        numPages: 1,
        getPage: vi.fn(async () => ({
            getViewport: ({ scale }: { scale: number }) => ({
                width: 595 * scale,
                height: 842 * scale,
            }),
            render: () => ({
                promise: Promise.resolve(),
                cancel: vi.fn(),
            }),
            cleanup: vi.fn(),
        })),
        destroy: vi.fn(async () => undefined),
    })),
}));

async function makeSamplePdfBytes(opts?: { withMetadata?: boolean }): Promise<Uint8Array> {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([595, 842]);
    page.drawText('UI Test Document', { x: 40, y: 760, size: 16, font });

    if (opts?.withMetadata) {
        doc.setTitle('Sample Confidential Report');
        doc.setAuthor('Security QA');
        doc.setSubject('Audit');
        doc.setKeywords(['security', 'qa']);
        const xmpXml =
            '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta><dc:title>XMP</dc:title></x:xmpmeta><?xpacket end="w"?>';
        const xmpStream = doc.context.stream(xmpXml, {
            Type: 'Metadata',
            Subtype: 'XML',
            Length: xmpXml.length,
        });
        const xmpRef = doc.context.register(xmpStream);
        doc.catalog.set(PDFName.of('Metadata'), xmpRef);
    }

    return doc.save();
}

function makePdfFile(bytes: Uint8Array, name: string): File {
    const copy = new Uint8Array(bytes);
    const file = new File([copy], name, { type: 'application/pdf' });
    Object.defineProperty(file, 'arrayBuffer', {
        value: async () => copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength),
    });
    return file;
}

async function flushUi(ms = 40): Promise<void> {
    await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, ms));
    });
}

async function waitForCondition(predicate: () => boolean, timeoutMs = 4000): Promise<void> {
    const start = Date.now();
    while (!predicate()) {
        if (Date.now() - start > timeoutMs) {
            throw new Error('Timed out waiting for UI condition');
        }
        await flushUi(25);
    }
}

function setNativeInputValue(input: HTMLInputElement, value: string): void {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) {
        setter.call(input, value);
    } else {
        input.value = value;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
}

function uploadFileToDropzone(container: HTMLElement, file: File): void {
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement | null;
    if (!fileInput) {
        throw new Error('File input not found');
    }
    Object.defineProperty(fileInput, 'files', {
        configurable: true,
        value: [file],
    });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('PdfSecurityRedact UI suite (M3)', () => {
    let container: HTMLDivElement;
    let root: Root;

    beforeEach(() => {
        pushMock.mockReset();
        container = document.createElement('div');
        document.body.appendChild(container);
        root = createRoot(container);

        vi.stubGlobal(
            'ResizeObserver',
            class {
                observe() {}
                unobserve() {}
                disconnect() {}
            }
        );

        if (!URL.createObjectURL) {
            Object.defineProperty(URL, 'createObjectURL', {
                writable: true,
                value: vi.fn(() => 'blob:mock-url'),
            });
        } else {
            vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
        }
        if (!URL.revokeObjectURL) {
            Object.defineProperty(URL, 'revokeObjectURL', {
                writable: true,
                value: vi.fn(),
            });
        } else {
            vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
        }
    });

    afterEach(async () => {
        await act(async () => {
            root.unmount();
        });
        container.remove();
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    async function mountTool(toolId: PdfSecurityRedactToolId) {
        await act(async () => {
            root.render(
                <PdfPipelineProvider>
                    <PdfSecurityRedact toolId={toolId} />
                </PdfPipelineProvider>
            );
        });
    }

    it('renders all 4 M3 tools cleanly with local privacy badge', async () => {
        const ids: PdfSecurityRedactToolId[] = [
            'pdf-protect',
            'pdf-unlock',
            'pdf-redact',
            'pdf-metadata',
        ];
        for (const id of ids) {
            await mountTool(id);
            expect(container.textContent).toContain('معالجة محلية 100% داخل متصفحك');
        }
    });

    it('pdf-protect renders accessible permission checkboxes and validates empty & mismatched passwords', async () => {
        const sampleBytes = await makeSamplePdfBytes();
        await mountTool('pdf-protect');

        const checkboxes = Array.from(
            container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
        );
        expect(checkboxes).toHaveLength(4);
        expect(checkboxes[0].checked).toBe(true); // printing
        expect(checkboxes[1].checked).toBe(false); // copying
        expect(checkboxes[2].checked).toBe(false); // modifying
        expect(checkboxes[3].checked).toBe(false); // annotating

        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(sampleBytes, 'contract.pdf'));
        });
        await waitForCondition(() => container.textContent?.includes('contract.pdf') ?? false);

        // Submit with empty password -> Arabic validation alert
        const submitBtn = container.querySelector<HTMLButtonElement>(
            '[data-testid="pdf-protect-submit"]'
        );
        expect(submitBtn).not.toBeNull();
        await act(async () => {
            submitBtn?.click();
        });
        await waitForCondition(() => Boolean(container.querySelector('[role="alert"]')));
        expect(container.querySelector('[role="alert"]')?.textContent).toContain(
            'يرجى إدخال كلمة مرور صالحة'
        );

        // Enter mismatched confirmation password -> strength meter + Arabic mismatch alert
        const userPwInput = container.querySelector<HTMLInputElement>(
            '[data-testid="pdf-protect-user-password"]'
        );
        const confirmPwInput = container.querySelector<HTMLInputElement>(
            '[data-testid="pdf-protect-confirm-password"]'
        );
        expect(userPwInput).not.toBeNull();
        expect(confirmPwInput).not.toBeNull();

        await act(async () => {
            setNativeInputValue(userPwInput!, 'StrongPass#2026');
            setNativeInputValue(confirmPwInput!, 'DifferentPass#2026');
        });
        expect(
            container.querySelector('[data-testid="pdf-protect-strength-meter"]')
        ).not.toBeNull();

        await act(async () => {
            submitBtn?.click();
        });
        await waitForCondition(
            () =>
                container
                    .querySelector('[role="alert"]')
                    ?.textContent?.includes('كلمتا المرور غير متطابقتين') ?? false
        );
    });

    it('pdf-unlock accepts encrypted raw PDF bytes WITHOUT calling getPdfInfo(), shows Arabic error on wrong password, and unlocks with correct password', async () => {
        const getPdfInfoSpy = vi.spyOn(pdfTools, 'getPdfInfo');
        const plainBytes = await makeSamplePdfBytes();
        const encryptedBytes = await pdfSecurity.protectPdfAes256(plainBytes, {
            userPassword: 'UnlockMe#99',
        });

        await mountTool('pdf-unlock');

        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(encryptedBytes, 'secret.pdf'));
        });
        await waitForCondition(() => container.textContent?.includes('secret.pdf') ?? false);

        // CRITICAL invariant: pdf-unlock MUST NEVER call getPdfInfo() on upload
        expect(getPdfInfoSpy).not.toHaveBeenCalled();

        const pwInput = container.querySelector<HTMLInputElement>(
            '[data-testid="pdf-unlock-password"]'
        );
        const submitBtn = container.querySelector<HTMLButtonElement>(
            '[data-testid="pdf-unlock-submit"]'
        );
        expect(pwInput).not.toBeNull();
        expect(submitBtn).not.toBeNull();

        // Wrong password -> inline Arabic alert
        await act(async () => {
            setNativeInputValue(pwInput!, 'WrongPass#00');
        });
        await act(async () => {
            submitBtn?.click();
        });
        await waitForCondition(
            () =>
                container
                    .querySelector('[role="alert"]')
                    ?.textContent?.includes('كلمة المرور غير صحيحة') ?? false
        );

        // Correct password -> unlocked result card + pipeline bar
        await act(async () => {
            setNativeInputValue(pwInput!, 'UnlockMe#99');
        });
        await act(async () => {
            submitBtn?.click();
        });
        await waitForCondition(() =>
            Boolean(container.querySelector('[data-testid="pdf-unlock-result"]'))
        );

        expect(container.textContent).toContain('unlocked_secret.pdf');
        expect(container.querySelector('[data-testid="pdf-pipeline-action-bar"]')).not.toBeNull();
    });

    it('pdf-redact shows permanent rasterization warning and allows adding and removing redaction boxes', async () => {
        const sampleBytes = await makeSamplePdfBytes();
        await mountTool('pdf-redact');

        expect(
            container.querySelector('[data-testid="pdf-redact-raster-warning"]')?.textContent
        ).toContain('صور مسطّحة بدقة 2.5×');

        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(sampleBytes, 'private.pdf'));
        });
        await waitForCondition(() =>
            Boolean(container.querySelector('[data-testid="pdf-redact-add-box"]'))
        );

        const addBtn = container.querySelector<HTMLButtonElement>(
            '[data-testid="pdf-redact-add-box"]'
        );
        await act(async () => {
            addBtn?.click();
        });

        expect(container.querySelector('[data-testid="pdf-redact-box-list"]')).not.toBeNull();
        expect(container.textContent).toContain('مناطق التعتيم المحددة (1)');

        const deleteBtn = container.querySelector<HTMLButtonElement>(
            'button[aria-label="حذف منطقة التعتيم 1"]'
        );
        expect(deleteBtn).not.toBeNull();
        await act(async () => {
            deleteBtn?.click();
        });

        expect(container.querySelector('[data-testid="pdf-redact-box-list"]')).toBeNull();
        expect(container.textContent).toContain('مناطق التعتيم المحددة (0)');
    });

    it('pdf-metadata inspects metadata + XMP indicator and performs Scrub All with before/after verification summary', async () => {
        const richBytes = await makeSamplePdfBytes({ withMetadata: true });
        await mountTool('pdf-metadata');

        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(richBytes, 'report.pdf'));
        });
        await waitForCondition(() =>
            Boolean(container.querySelector('[data-testid="pdf-metadata-table"]'))
        );

        expect(container.textContent).toContain('Sample Confidential Report');
        expect(container.textContent).toContain('Security QA');
        expect(
            container.querySelector('[data-testid="pdf-metadata-xmp-badge"]')?.textContent
        ).toContain('موجود — سيتم حذفه عند التنظيف');

        const scrubBtn = container.querySelector<HTMLButtonElement>(
            '[data-testid="pdf-metadata-scrub-all"]'
        );
        expect(scrubBtn).not.toBeNull();
        await act(async () => {
            scrubBtn?.click();
        });

        await waitForCondition(() =>
            Boolean(container.querySelector('[data-testid="pdf-metadata-verification"]'))
        );

        const verification = container.querySelector('[data-testid="pdf-metadata-verification"]');
        expect(verification?.textContent).toContain('0 حقل ممتلئ');
        expect(verification?.textContent).toContain('XMP: محذوف (0)');
        expect(container.querySelector('[data-testid="pdf-pipeline-action-bar"]')).not.toBeNull();
    });

    it('clearing a file while pdf-protect processing is in-flight prevents ghost result rendering and unwanted download', async () => {
        const sampleBytes = await makeSamplePdfBytes();
        const createObjectUrlSpy = vi
            .spyOn(URL, 'createObjectURL')
            .mockReturnValue('blob:mock-url');

        let resolveProtect!: (bytes: Uint8Array) => void;
        const pendingProtect = new Promise<Uint8Array>((resolve) => {
            resolveProtect = resolve;
        });
        vi.spyOn(pdfSecurity, 'protectPdfAes256').mockReturnValue(pendingProtect);

        await mountTool('pdf-protect');

        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(sampleBytes, 'in-flight.pdf'));
        });
        await waitForCondition(() => container.textContent?.includes('in-flight.pdf') ?? false);

        const userPwInput = container.querySelector<HTMLInputElement>(
            '[data-testid="pdf-protect-user-password"]'
        );
        const confirmPwInput = container.querySelector<HTMLInputElement>(
            '[data-testid="pdf-protect-confirm-password"]'
        );
        const submitBtn = container.querySelector<HTMLButtonElement>(
            '[data-testid="pdf-protect-submit"]'
        );
        expect(userPwInput).not.toBeNull();
        expect(confirmPwInput).not.toBeNull();
        expect(submitBtn).not.toBeNull();

        await act(async () => {
            setNativeInputValue(userPwInput!, 'RaceGuard#2026');
            setNativeInputValue(confirmPwInput!, 'RaceGuard#2026');
        });

        await act(async () => {
            submitBtn?.click();
        });
        await flushUi(15);

        // Clear the file while protectPdfAes256 is still pending
        const clearBtn = container.querySelector<HTMLButtonElement>('button[title="إزالة الملف"]');
        expect(clearBtn).not.toBeNull();
        await act(async () => {
            clearBtn?.click();
        });

        // Now resolve the stale in-flight protection promise
        await act(async () => {
            resolveProtect(sampleBytes);
            await Promise.resolve();
        });
        await flushUi(40);

        // Ghost result must NOT appear and download must NOT have been triggered
        expect(container.querySelector('[data-testid="pdf-protect-result"]')).toBeNull();
        expect(createObjectUrlSpy).not.toHaveBeenCalled();
    });

    it('pdf-unlock shows a clean Arabic error alert (never raw English TypeError) for truncated %PDF- payloads', async () => {
        const corruptPdfBytes = Uint8Array.from(
            new TextEncoder().encode('%PDF-1.7\ncorrupted-garbage-body')
        );
        await mountTool('pdf-unlock');

        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(corruptPdfBytes, 'broken.pdf'));
        });
        await waitForCondition(() => container.textContent?.includes('broken.pdf') ?? false);

        const submitBtn = container.querySelector<HTMLButtonElement>(
            '[data-testid="pdf-unlock-submit"]'
        );
        expect(submitBtn).not.toBeNull();
        await act(async () => {
            submitBtn?.click();
        });

        await waitForCondition(() => Boolean(container.querySelector('[role="alert"]')));
        const alertText = container.querySelector('[role="alert"]')?.textContent ?? '';
        expect(alertText).toMatch(/[\u0600-\u06FF]/);
        expect(alertText).not.toContain('Cannot read properties');
        expect(alertText).not.toContain('TypeError');
    });

    it('BUG-A3: stores explicit manual redaction coordinates without silent +4% Y drift, clamps min width/height, and staggers only exact duplicates', async () => {
        const sampleBytes = await makeSamplePdfBytes();
        await mountTool('pdf-redact');

        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(sampleBytes, 'coords.pdf'));
        });
        await waitForCondition(() =>
            Boolean(container.querySelector('[data-testid="pdf-redact-add-box"]'))
        );

        const xInput = container.querySelector<HTMLInputElement>(
            'input[aria-label="الموضع الأفقي بالنسبة المئوية"]'
        )!;
        const yInput = container.querySelector<HTMLInputElement>(
            'input[aria-label="الموضع العمودي بالنسبة المئوية"]'
        )!;
        const wInput = container.querySelector<HTMLInputElement>(
            'input[aria-label="العرض بالنسبة المئوية"]'
        )!;
        const hInput = container.querySelector<HTMLInputElement>(
            'input[aria-label="الارتفاع بالنسبة المئوية"]'
        )!;
        const addBtn = container.querySelector<HTMLButtonElement>(
            '[data-testid="pdf-redact-add-box"]'
        )!;

        // 1. Add Box #1 at explicit (15%, 20%, 45x10%)
        await act(async () => {
            setNativeInputValue(xInput, '15');
            setNativeInputValue(yInput, '20');
            setNativeInputValue(wInput, '45');
            setNativeInputValue(hInput, '10');
        });
        await act(async () => {
            addBtn.click();
        });

        // 2. Add Box #2 at explicit Y=50% -> MUST be exact 50%, NOT 54%
        await act(async () => {
            setNativeInputValue(yInput, '50');
        });
        await act(async () => {
            addBtn.click();
        });

        // 3. Click Add again with unchanged coordinates (duplicate) -> staggers to 54%
        await act(async () => {
            addBtn.click();
        });

        // 4. Empty X defaults to 15%, W='1' clamps to 2% (not jumping to 45%)
        await act(async () => {
            setNativeInputValue(xInput, '');
            setNativeInputValue(yInput, '70');
            setNativeInputValue(wInput, '1');
            setNativeInputValue(hInput, '1');
        });
        await act(async () => {
            addBtn.click();
        });

        const listText = container.querySelector('[data-testid="pdf-redact-box-list"]')?.textContent ?? '';
        expect(listText).toContain('#1 (15%, 20% • 45×10%)');
        expect(listText).toContain('#2 (15%, 50% • 45×10%)');
        expect(listText).toContain('#3 (15%, 54% • 45×10%)');
        expect(listText).toContain('#4 (15%, 70% • 2×2%)');
    });

    it('BUG-A5: clears stale green success card when a subsequent submission fails in pdf-protect and pdf-unlock', async () => {
        const sampleBytes = await makeSamplePdfBytes();
        const encryptedBytes = await pdfSecurity.protectPdfAes256(sampleBytes, {
            userPassword: 'ValidPass#2026',
        });

        // Part A: pdf-unlock success -> subsequent wrong password clears result panel
        await mountTool('pdf-unlock');
        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(encryptedBytes, 'stale-check.pdf'));
        });
        await waitForCondition(() => container.textContent?.includes('stale-check.pdf') ?? false);

        const unlockPw = container.querySelector<HTMLInputElement>('[data-testid="pdf-unlock-password"]')!;
        const unlockBtn = container.querySelector<HTMLButtonElement>('[data-testid="pdf-unlock-submit"]')!;

        await act(async () => {
            setNativeInputValue(unlockPw, 'ValidPass#2026');
        });
        await act(async () => {
            unlockBtn.click();
        });
        await waitForCondition(() => Boolean(container.querySelector('[data-testid="pdf-unlock-result"]')));

        // Submit again with wrong password -> stale result must vanish alongside red alert
        await act(async () => {
            setNativeInputValue(unlockPw, 'WrongSecondPass');
        });
        await act(async () => {
            unlockBtn.click();
        });
        await waitForCondition(() => Boolean(container.querySelector('[role="alert"]')));
        await waitForCondition(() => !container.querySelector('[data-testid="pdf-unlock-result"]'));
        expect(container.querySelector('[data-testid="pdf-unlock-result"]')).toBeNull();

        // Part B: pdf-protect success -> subsequent mismatch clears result panel
        await mountTool('pdf-protect');
        await act(async () => {
            uploadFileToDropzone(container, makePdfFile(sampleBytes, 'stale-protect.pdf'));
        });
        await waitForCondition(() => container.textContent?.includes('stale-protect.pdf') ?? false);

        const pUser = container.querySelector<HTMLInputElement>('[data-testid="pdf-protect-user-password"]')!;
        const pConfirm = container.querySelector<HTMLInputElement>('[data-testid="pdf-protect-confirm-password"]')!;
        const pSubmit = container.querySelector<HTMLButtonElement>('[data-testid="pdf-protect-submit"]')!;

        await act(async () => {
            setNativeInputValue(pUser, 'FirstStrong#1');
            setNativeInputValue(pConfirm, 'FirstStrong#1');
        });
        await act(async () => {
            pSubmit.click();
        });
        await waitForCondition(() => Boolean(container.querySelector('[data-testid="pdf-protect-result"]')));

        await act(async () => {
            setNativeInputValue(pConfirm, 'Mismatch#2');
        });
        await act(async () => {
            pSubmit.click();
        });
        await waitForCondition(() => Boolean(container.querySelector('[role="alert"]')));
        await waitForCondition(() => !container.querySelector('[data-testid="pdf-protect-result"]'));
        expect(container.querySelector('[data-testid="pdf-protect-result"]')).toBeNull();
    });
});
