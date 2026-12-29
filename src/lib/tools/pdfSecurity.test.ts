// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { runInNewContext } from 'node:vm';
import { deflateSync, inflateSync } from 'node:zlib';
import {
    EncryptedPDFError,
    PDFDict,
    PDFDocument as CantooPDFDocument,
    PDFName,
    PDFRawStream,
    PDFString,
    StandardFonts,
} from '@cantoo/pdf-lib';
import { PDFDocument as VanillaPDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.js';
import type { PdfJsDocumentProxy } from './pdfClient';
import {
    hasPdfHeader,
    inspectPdfMetadata,
    protectPdfAes256,
    rasterizeRedactedPage,
    rebuildPdfWithRedactedPages,
    unlockPdf,
    updateOrScrubPdfMetadata,
} from './pdfSecurity';

function crc32(buf: Uint8Array): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
        crc ^= buf[i];
        for (let b = 0; b < 8; b += 1) {
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
        }
    }
    return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array {
    const out = new Uint8Array(12 + data.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, data.length, false);
    for (let i = 0; i < 4; i += 1) {
        out[4 + i] = type.charCodeAt(i);
    }
    out.set(data, 8);
    const crc = crc32(out.subarray(4, 8 + data.length));
    view.setUint32(8 + data.length, crc, false);
    return out;
}

/**
 * Generates a genuine valid opaque black RGB PNG image using Node's `zlib.deflateSync` + CRC32.
 */
function createSolidBlackPng(width: number, height: number): Uint8Array {
    const signature = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const ihdrData = new Uint8Array(13);
    const ihdrView = new DataView(ihdrData.buffer);
    ihdrView.setUint32(0, width, false);
    ihdrView.setUint32(4, height, false);
    ihdrData[8] = 8; // bit depth
    ihdrData[9] = 2; // color type RGB
    ihdrData[10] = 0;
    ihdrData[11] = 0;
    ihdrData[12] = 0;

    // Each scanline starts with filter byte 0 followed by width * 3 zero bytes (black RGB)
    const rawScanlines = new Uint8Array(height * (1 + width * 3));
    const compressed = new Uint8Array(deflateSync(rawScanlines));

    const ihdr = makePngChunk('IHDR', ihdrData);
    const idat = makePngChunk('IDAT', compressed);
    const iend = makePngChunk('IEND', new Uint8Array(0));

    const png = new Uint8Array(signature.length + ihdr.length + idat.length + iend.length);
    let offset = 0;
    for (const part of [signature, ihdr, idat, iend]) {
        png.set(part, offset);
        offset += part.length;
    }
    return png;
}

/**
 * Genuine valid 1x1 black baseline JFIF JPEG (SOI, APP0, DQT, SOF0, DHT, SOS, EOI).
 */
function createValid1x1BlackJpeg(): Uint8Array {
    return Uint8Array.from([
        0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00,
        0x48, 0x00, 0x48, 0x00, 0x00, 0xff, 0xdb, 0x00, 0x43, 0x00, 0x03, 0x02, 0x02, 0x02, 0x02,
        0x02, 0x03, 0x02, 0x02, 0x02, 0x03, 0x03, 0x03, 0x03, 0x04, 0x06, 0x04, 0x04, 0x04, 0x04,
        0x04, 0x08, 0x06, 0x06, 0x05, 0x06, 0x09, 0x08, 0x0a, 0x0a, 0x09, 0x08, 0x09, 0x09, 0x0a,
        0x0c, 0x0f, 0x0c, 0x0a, 0x0b, 0x0e, 0x0b, 0x09, 0x09, 0x0d, 0x11, 0x0d, 0x0e, 0x0f, 0x10,
        0x10, 0x11, 0x10, 0x0a, 0x0c, 0x12, 0x13, 0x12, 0x10, 0x13, 0x0f, 0x10, 0x10, 0x10, 0xff,
        0xc0, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xff, 0xc4, 0x00,
        0x14, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x09, 0xff, 0xc4, 0x00, 0x14, 0x10, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xda, 0x00, 0x08,
        0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x37, 0xff, 0xd9,
    ]);
}

async function createSamplePdf(pagesText: string[]): Promise<Uint8Array> {
    const doc = await CantooPDFDocument.create({ updateMetadata: false });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    for (const line of pagesText) {
        const page = doc.addPage([595, 842]);
        page.drawText(line, { x: 50, y: 760, size: 18, font });
    }
    return doc.save();
}

async function openWithPdfJs(bytes: Uint8Array, password?: string) {
    const task = pdfjsLib.getDocument({
        data: bytes.slice(),
        ...(password !== undefined ? { password } : {}),
        useSystemFonts: true,
        verbosity: pdfjsLib.VerbosityLevel.ERRORS,
    });
    return task.promise;
}

async function expectPdfJsPasswordError(
    bytes: Uint8Array,
    expectedCode: number,
    password?: string
) {
    const task = pdfjsLib.getDocument({
        data: bytes.slice(),
        ...(password !== undefined ? { password } : {}),
        useSystemFonts: true,
        verbosity: pdfjsLib.VerbosityLevel.ERRORS,
    });
    let opened = false;
    try {
        const doc = await task.promise;
        opened = true;
        await doc.destroy();
    } catch (err: unknown) {
        const pdfErr = err as { name?: string; code?: number };
        expect(pdfErr.name).toBe('PasswordException');
        expect(pdfErr.code).toBe(expectedCode);
        return;
    }
    if (opened) {
        throw new Error('Expected PasswordException from pdfjs-dist but PDF opened');
    }
}

async function extractPdfJsPageText(
    doc: pdfjsLib.PDFDocumentProxy,
    pageNumber: number
): Promise<string> {
    const page = await doc.getPage(pageNumber);
    try {
        const content = await page.getTextContent();
        return content.items
            .map((item) => ('str' in item ? item.str : ''))
            .join(' ')
            .trim();
    } finally {
        page.cleanup();
    }
}

async function collectAllInflatedStreamText(pdfBytes: Uint8Array): Promise<string> {
    const doc = await CantooPDFDocument.load(pdfBytes, { updateMetadata: false });
    const chunks: string[] = [];
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        if (obj instanceof PDFRawStream) {
            const raw = obj.contents;
            chunks.push(Buffer.from(raw).toString('latin1'));
            try {
                const inflated = inflateSync(raw);
                chunks.push(inflated.toString('latin1'));
                chunks.push(inflated.toString('utf8'));
            } catch {
                // Non-FlateDecode stream (e.g., DCTDecode JPEG or uncompressed stream)
            }
        }
    }
    return chunks.join('\n');
}

describe('pdfSecurity — Real AES-256 Encryption, Unlock, True Raster Redaction & Zero-Trace Metadata', () => {
    describe('hasPdfHeader', () => {
        it('validates %PDF- header bytes and rejects non-PDF buffers', async () => {
            const pdf = await createSamplePdf(['Header Check']);
            expect(hasPdfHeader(pdf)).toBe(true);
            expect(hasPdfHeader(new TextEncoder().encode('not a pdf document'))).toBe(false);
            expect(hasPdfHeader(new Uint8Array(0))).toBe(false);
        });
    });

    describe('protectPdfAes256', () => {
        it('emits real ISO 32000-2 AES-256 Revision 6 markers and rejects empty & wrong passwords across pdfjs-dist, @cantoo/pdf-lib, and vanilla pdf-lib', async () => {
            const original = await createSamplePdf(['CONFIDENTIAL_AES256_PAGE_1', 'PAGE_2_CONTENT']);
            const encrypted = await protectPdfAes256(original, {
                userPassword: 'UserPass#2026',
                ownerPassword: 'OwnerPass#2026',
                permissions: {
                    printing: 'highResolution',
                    copying: false,
                    modifying: false,
                    annotating: false,
                },
            });

            // 1. Raw PDF bytes prove AES-256 Revision 6 (/V 5, /R 6, /AESV3)
            const rawAscii = Buffer.from(encrypted).toString('latin1');
            expect(rawAscii).toContain('/Encrypt');
            expect(rawAscii).toContain('/V 5');
            expect(rawAscii).toContain('/R 6');
            expect(rawAscii).toContain('/AESV3');

            // 2. Rejects empty password in pdfjs-dist (NEED_PASSWORD === 1)
            await expectPdfJsPasswordError(encrypted, pdfjsLib.PasswordResponses.NEED_PASSWORD);

            // 3. Rejects wrong password in pdfjs-dist (INCORRECT_PASSWORD === 2)
            await expectPdfJsPasswordError(
                encrypted,
                pdfjsLib.PasswordResponses.INCORRECT_PASSWORD,
                'WrongPassword!'
            );

            // 4. Rejects no-password load in @cantoo/pdf-lib with EncryptedPDFError
            await expect(
                CantooPDFDocument.load(encrypted, { updateMetadata: false })
            ).rejects.toThrow(EncryptedPDFError);

            // 5. Rejects wrong password in @cantoo/pdf-lib
            await expect(
                CantooPDFDocument.load(encrypted, {
                    password: 'WrongPassword!',
                    updateMetadata: false,
                })
            ).rejects.toThrow(/password/i);

            // 6. Rejects no-password load in vanilla pdf-lib
            await expect(
                VanillaPDFDocument.load(encrypted, { updateMetadata: false })
            ).rejects.toThrow(/encrypted/i);

            // 7. Opens cleanly with userPassword in pdfjs-dist with exact pages and text
            const userDoc = await openWithPdfJs(encrypted, 'UserPass#2026');
            try {
                expect(userDoc.numPages).toBe(2);
                expect(await extractPdfJsPageText(userDoc, 1)).toContain(
                    'CONFIDENTIAL_AES256_PAGE_1'
                );
                expect(await extractPdfJsPageText(userDoc, 2)).toContain('PAGE_2_CONTENT');
            } finally {
                await userDoc.destroy();
            }

            // 8. Opens cleanly with distinct ownerPassword in pdfjs-dist
            const ownerDoc = await openWithPdfJs(encrypted, 'OwnerPass#2026');
            try {
                expect(ownerDoc.numPages).toBe(2);
                expect(await extractPdfJsPageText(ownerDoc, 1)).toContain(
                    'CONFIDENTIAL_AES256_PAGE_1'
                );
            } finally {
                await ownerDoc.destroy();
            }
        }, 20_000);

        it('supports Unicode / Arabic passwords cleanly across encryption and pdfjs-dist decryption', async () => {
            const original = await createSamplePdf(['ARABIC_PASSWORD_PROOF']);
            const arabicPassword = 'سرّي-١٢٣!';
            const encrypted = await protectPdfAes256(original, {
                userPassword: arabicPassword,
            });

            await expectPdfJsPasswordError(
                encrypted,
                pdfjsLib.PasswordResponses.INCORRECT_PASSWORD,
                'سرّي-٩٩٩'
            );

            const doc = await openWithPdfJs(encrypted, arabicPassword);
            try {
                expect(doc.numPages).toBe(1);
                expect(await extractPdfJsPageText(doc, 1)).toContain('ARABIC_PASSWORD_PROOF');
            } finally {
                await doc.destroy();
            }
        });

        it('enforces exact PDF permission bitmasks verified via pdfjs-dist getPermissions()', async () => {
            const original = await createSamplePdf(['PERMISSIONS_TEST']);
            const { PRINT, PRINT_HIGH_QUALITY, COPY, MODIFY_CONTENTS, MODIFY_ANNOTATIONS } =
                pdfjsLib.PermissionFlag;

            const cases: Array<{
                name: string;
                permissions: Parameters<typeof protectPdfAes256>[1]['permissions'];
                expected: number[];
            }> = [
                {
                    name: 'all disabled',
                    permissions: {
                        printing: false,
                        copying: false,
                        modifying: false,
                        annotating: false,
                    },
                    expected: [],
                },
                {
                    name: 'lowResolution printing only',
                    permissions: {
                        printing: 'lowResolution',
                        copying: false,
                        modifying: false,
                        annotating: false,
                    },
                    expected: [PRINT],
                },
                {
                    name: 'highResolution printing only',
                    permissions: {
                        printing: 'highResolution',
                        copying: false,
                        modifying: false,
                        annotating: false,
                    },
                    expected: [PRINT, PRINT_HIGH_QUALITY],
                },
                {
                    name: 'copying only',
                    permissions: {
                        printing: false,
                        copying: true,
                        modifying: false,
                        annotating: false,
                    },
                    expected: [COPY],
                },
                {
                    name: 'modifying + annotating',
                    permissions: {
                        printing: false,
                        copying: false,
                        modifying: true,
                        annotating: true,
                    },
                    expected: [MODIFY_CONTENTS, MODIFY_ANNOTATIONS],
                },
                {
                    name: 'all enabled',
                    permissions: {
                        printing: 'highResolution',
                        copying: true,
                        modifying: true,
                        annotating: true,
                    },
                    expected: [
                        PRINT,
                        MODIFY_CONTENTS,
                        COPY,
                        MODIFY_ANNOTATIONS,
                        PRINT_HIGH_QUALITY,
                    ],
                },
            ];

            for (const testCase of cases) {
                const encrypted = await protectPdfAes256(original, {
                    userPassword: 'PermUser123',
                    ownerPassword: 'PermOwner456',
                    permissions: testCase.permissions,
                });
                const doc = await openWithPdfJs(encrypted, 'PermUser123');
                try {
                    const granted = (await doc.getPermissions()) ?? [];
                    expect(
                        [...granted].sort((a, b) => a - b),
                        `mismatch for ${testCase.name}`
                    ).toEqual([...testCase.expected].sort((a, b) => a - b));
                } finally {
                    await doc.destroy();
                }
            }
        }, 20_000);

        it('rejects empty/whitespace userPassword and already-encrypted input PDFs with descriptive Arabic errors', async () => {
            const original = await createSamplePdf(['VALIDATION_CHECK']);

            await expect(
                protectPdfAes256(original, { userPassword: '' })
            ).rejects.toThrow(/كلمة مرور/);
            await expect(
                protectPdfAes256(original, { userPassword: '   ' })
            ).rejects.toThrow(/كلمة مرور/);

            const alreadyEncrypted = await protectPdfAes256(original, {
                userPassword: 'FirstPassword1!',
            });
            await expect(
                protectPdfAes256(alreadyEncrypted, { userPassword: 'SecondPassword2!' })
            ).rejects.toThrow(/محمي بكلمة مرور بالفعل/);
        });
    });

    describe('unlockPdf', () => {
        it('unlocks AES-256 PDF with userPassword AND ownerPassword into a 100% unencrypted PDF with zero /Encrypt markers', async () => {
            const original = await createSamplePdf(['UNLOCK_VERIFY_PAGE_1', 'UNLOCK_VERIFY_PAGE_2']);
            const encrypted = await protectPdfAes256(original, {
                userPassword: 'MyUserSecret!1',
                ownerPassword: 'MyOwnerSecret!2',
                permissions: { printing: false, copying: false, modifying: false, annotating: false },
            });

            for (const validPassword of ['MyUserSecret!1', 'MyOwnerSecret!2']) {
                const unlocked = await unlockPdf(encrypted, validPassword);
                expect(unlocked.pageCount).toBe(2);
                expect(unlocked.alreadyUnencrypted).toBeUndefined();

                // Zero /Encrypt references remain in raw output bytes
                const rawAscii = Buffer.from(unlocked.bytes).toString('latin1');
                expect(rawAscii).not.toContain('/Encrypt');

                // Loads cleanly with ZERO password in @cantoo/pdf-lib
                const cantooDoc = await CantooPDFDocument.load(unlocked.bytes, {
                    updateMetadata: false,
                });
                expect(cantooDoc.isEncrypted).toBe(false);
                expect(cantooDoc.getPageCount()).toBe(2);

                // Loads cleanly with ZERO password in vanilla pdf-lib
                const vanillaDoc = await VanillaPDFDocument.load(unlocked.bytes, {
                    updateMetadata: false,
                });
                expect(vanillaDoc.isEncrypted).toBe(false);
                expect(vanillaDoc.getPageCount()).toBe(2);

                // Loads cleanly with ZERO password in pdfjs-dist and preserves exact text
                const jsDoc = await openWithPdfJs(unlocked.bytes);
                try {
                    expect(jsDoc.numPages).toBe(2);
                    expect(await jsDoc.getPermissions()).toBeNull();
                    expect(await extractPdfJsPageText(jsDoc, 1)).toContain('UNLOCK_VERIFY_PAGE_1');
                    expect(await extractPdfJsPageText(jsDoc, 2)).toContain('UNLOCK_VERIFY_PAGE_2');
                } finally {
                    await jsDoc.destroy();
                }
            }
        });

        it('rejects wrong password and empty password with clear Arabic errors', async () => {
            const original = await createSamplePdf(['LOCKED_DOC']);
            const encrypted = await protectPdfAes256(original, {
                userPassword: 'CorrectPassword#9',
            });

            await expect(unlockPdf(encrypted, '')).rejects.toThrow(/يرجى إدخال كلمة المرور/);
            await expect(unlockPdf(encrypted, 'WrongPassword#0')).rejects.toThrow(
                /كلمة المرور غير صحيحة/
            );
        });

        it('handles already-unencrypted PDFs gracefully with alreadyUnencrypted flag', async () => {
            const original = await createSamplePdf(['ALREADY_OPEN_DOC']);
            const res = await unlockPdf(original, '');
            expect(res.alreadyUnencrypted).toBe(true);
            expect(res.pageCount).toBe(1);
            expect(res.bytes.byteLength).toBe(original.byteLength);
        });
    });

    describe('rebuildPdfWithRedactedPages (True Raster Redaction)', () => {
        it('permanently removes redacted page text from pdfjs extraction, raw bytes, inflated streams, and page fonts while keeping untouched page vector text intact', async () => {
            const original = await createSamplePdf(['TOP_SECRET_SSN_9942', 'PUBLIC_PAGE_2_TEXT']);
            const blackPng = createSolidBlackPng(32, 32);

            const redactedMap = new Map([
                [
                    0, // 0-based pageIndex for page 1
                    {
                        bytes: blackPng,
                        mime: 'image/png' as const,
                        widthPt: 595,
                        heightPt: 842,
                    },
                ],
            ]);

            const redactedPdf = await rebuildPdfWithRedactedPages(original, redactedMap);

            // 1. Cross-verify extracted text with pdfjs-dist
            const jsDoc = await openWithPdfJs(redactedPdf);
            try {
                expect(jsDoc.numPages).toBe(2);
                const page1Text = await extractPdfJsPageText(jsDoc, 1);
                const page2Text = await extractPdfJsPageText(jsDoc, 2);

                expect(page1Text).toBe('');
                expect(page1Text).not.toContain('TOP_SECRET_SSN_9942');
                expect(page2Text).toContain('PUBLIC_PAGE_2_TEXT');
            } finally {
                await jsDoc.destroy();
            }

            // 2. Verify secret text (both ASCII and hex-encoded PDF string) is 100% ABSENT
            // from raw PDF bytes AND every inflated PDFRawStream, while untouched page 2 remains present
            const secretHex = Buffer.from('TOP_SECRET_SSN_9942', 'ascii')
                .toString('hex')
                .toUpperCase();
            const publicHex = Buffer.from('PUBLIC_PAGE_2_TEXT', 'ascii')
                .toString('hex')
                .toUpperCase();

            const rawAscii = Buffer.from(redactedPdf).toString('latin1');
            expect(rawAscii).not.toContain('TOP_SECRET_SSN_9942');
            expect(rawAscii.toUpperCase()).not.toContain(secretHex);

            const inflatedText = await collectAllInflatedStreamText(redactedPdf);
            expect(inflatedText).not.toContain('TOP_SECRET_SSN_9942');
            expect(inflatedText.toUpperCase()).not.toContain(secretHex);
            expect(
                inflatedText.includes('PUBLIC_PAGE_2_TEXT') ||
                    inflatedText.toUpperCase().includes(publicHex)
            ).toBe(true);

            // 3. Verify Page 1 has ZERO /Font entries in its /Resources dictionary
            const inspectedDoc = await CantooPDFDocument.load(redactedPdf, {
                updateMetadata: false,
            });
            const page1Resources = inspectedDoc
                .getPage(0)
                .node.lookupMaybe(PDFName.of('Resources'), PDFDict);
            const page1Fonts = page1Resources?.lookupMaybe(PDFName.of('Font'), PDFDict);
            expect(page1Fonts?.entries().length ?? 0).toBe(0);
        });

        it('supports JPEG raster input and rejects out-of-range page indices', async () => {
            const original = await createSamplePdf(['SECRET_JPEG_PAGE', 'SAFE_PAGE']);
            const jpegBytes = createValid1x1BlackJpeg();

            const out = await rebuildPdfWithRedactedPages(
                original,
                new Map([
                    [
                        0,
                        {
                            bytes: jpegBytes,
                            mime: 'image/jpeg',
                            widthPt: 595,
                            heightPt: 842,
                        },
                    ],
                ])
            );

            const jsDoc = await openWithPdfJs(out);
            try {
                expect(jsDoc.numPages).toBe(2);
                expect(await extractPdfJsPageText(jsDoc, 1)).toBe('');
                expect(await extractPdfJsPageText(jsDoc, 2)).toContain('SAFE_PAGE');
            } finally {
                await jsDoc.destroy();
            }

            await expect(
                rebuildPdfWithRedactedPages(
                    original,
                    new Map([
                        [
                            5,
                            {
                                bytes: jpegBytes,
                                mime: 'image/jpeg',
                                widthPt: 595,
                                heightPt: 842,
                            },
                        ],
                    ])
                )
            ).rejects.toThrow(/خارج نطاق/);
        });
    });

    describe('inspectPdfMetadata & updateOrScrubPdfMetadata', () => {
        async function createMetadataRichPdf(): Promise<Uint8Array> {
            const doc = await CantooPDFDocument.create({ updateMetadata: false });
            const font = await doc.embedFont(StandardFonts.Helvetica);
            const page = doc.addPage([595, 842]);
            page.drawText('METADATA_BODY_TEXT', { x: 50, y: 760, size: 16, font });

            doc.setTitle('Confidential Financial Report');
            doc.setAuthor('Internal Audit Team');
            doc.setSubject('Quarterly Balance Sheet');
            doc.setKeywords(['finance', 'confidential', 'audit']);
            doc.setCreator('Custom ERP Exporter');
            doc.setProducer('Legacy PDF Engine 4.2');
            doc.setCreationDate(new Date('2025-03-10T09:30:00.000Z'));
            doc.setModificationDate(new Date('2025-04-15T14:45:00.000Z'));

            // Embed a genuine XMP /Metadata XML stream in catalog
            const xmpXml = [
                '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>',
                '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
                '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
                '<rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/">',
                '<dc:description>XMP_CONFIDENTIAL_MARKER_8821</dc:description>',
                '</rdf:Description>',
                '</rdf:RDF>',
                '</x:xmpmeta>',
                '<?xpacket end="w"?>',
            ].join('');
            const xmpBytes = new TextEncoder().encode(xmpXml);
            const xmpStream = doc.context.stream(xmpBytes, {
                Type: 'Metadata',
                Subtype: 'XML',
                Length: xmpBytes.length,
            });
            const xmpRef = doc.context.register(xmpStream);
            doc.catalog.set(PDFName.of('Metadata'), xmpRef);

            return doc.save();
        }

        it('inspects all Info fields, timestamps, pageCount, and XMP stream presence', async () => {
            const richPdf = await createMetadataRichPdf();
            const info = await inspectPdfMetadata(richPdf);

            expect(info.title).toBe('Confidential Financial Report');
            expect(info.author).toBe('Internal Audit Team');
            expect(info.subject).toBe('Quarterly Balance Sheet');
            expect(info.keywords).toContain('finance');
            expect(info.keywords).toContain('audit');
            expect(info.creator).toBe('Custom ERP Exporter');
            expect(info.producer).toBe('Legacy PDF Engine 4.2');
            expect(info.creationDate).toBe('2025-03-10T09:30:00.000Z');
            expect(info.modificationDate).toBe('2025-04-15T14:45:00.000Z');
            expect(info.hasXmpMetadata).toBe(true);
            expect(info.pageCount).toBe(1);
        });

        it('scrubs ALL metadata fields, timestamps, XMP stream, /Info dict, and pdf-lib markers with zero trace in raw bytes and inflated streams', async () => {
            const richPdf = await createMetadataRichPdf();
            const scrubbed = await updateOrScrubPdfMetadata(richPdf, { scrubAll: true });

            // 1. Re-inspect with inspectPdfMetadata
            const after = await inspectPdfMetadata(scrubbed);
            expect(after.title).toBeUndefined();
            expect(after.author).toBeUndefined();
            expect(after.subject).toBeUndefined();
            expect(after.keywords).toBeUndefined();
            expect(after.creator).toBeUndefined();
            expect(after.producer).toBeUndefined();
            expect(after.creationDate).toBeUndefined();
            expect(after.modificationDate).toBeUndefined();
            expect(after.hasXmpMetadata).toBe(false);
            expect(after.pageCount).toBe(1);

            // 2. Cross-verify with pdfjs-dist getMetadata() and preserved page content
            const jsDoc = await openWithPdfJs(scrubbed);
            try {
                const pdfJsMeta = await jsDoc.getMetadata();
                expect(pdfJsMeta.metadata).toBeNull();
                const infoObj = pdfJsMeta.info as Record<string, unknown>;
                expect(infoObj.Title).toBeUndefined();
                expect(infoObj.Author).toBeUndefined();
                expect(infoObj.Subject).toBeUndefined();
                expect(infoObj.Keywords).toBeUndefined();
                expect(infoObj.Creator).toBeUndefined();
                expect(infoObj.Producer).toBeUndefined();
                expect(infoObj.CreationDate).toBeUndefined();
                expect(infoObj.ModDate).toBeUndefined();
                expect(await extractPdfJsPageText(jsDoc, 1)).toContain('METADATA_BODY_TEXT');
            } finally {
                await jsDoc.destroy();
            }

            // 3. Scan BOTH raw output PDF bytes AND all inflated PDF streams for zero trace
            const combined =
                Buffer.from(scrubbed).toString('latin1') +
                '\n' +
                (await collectAllInflatedStreamText(scrubbed));

            const forbiddenTraces = [
                'Confidential Financial Report',
                'Internal Audit Team',
                'Quarterly Balance Sheet',
                'Custom ERP Exporter',
                'Legacy PDF Engine 4.2',
                'XMP_CONFIDENTIAL_MARKER_8821',
                '/Info',
                '/Metadata',
                '/CreationDate',
                '/ModDate',
                'pdf-lib',
            ];
            for (const marker of forbiddenTraces) {
                expect(combined, `expected "${marker}" to be completely absent`).not.toContain(
                    marker
                );
            }
        });

        it('updates individual Info fields cleanly while removing stale XMP metadata stream', async () => {
            const richPdf = await createMetadataRichPdf();
            const updated = await updateOrScrubPdfMetadata(richPdf, {
                title: 'New Title',
                author: 'Updated Author',
                subject: '',
                keywords: ['k1', 'k2'],
            });

            const after = await inspectPdfMetadata(updated);
            expect(after.title).toBe('New Title');
            expect(after.author).toBe('Updated Author');
            expect(after.subject).toBeUndefined();
            expect(after.keywords).toContain('k1');
            expect(after.keywords).toContain('k2');
            expect(after.hasXmpMetadata).toBe(false);
            expect(after.pageCount).toBe(1);

            const combined =
                Buffer.from(updated).toString('latin1') +
                '\n' +
                (await collectAllInflatedStreamText(updated));
            expect(combined).not.toContain('XMP_CONFIDENTIAL_MARKER_8821');
        });

        it('scrubAll strips nested indirect /PieceInfo streams, inline /PieceInfo indirect streams, and ancestor /Pages /PieceInfo with zero residual bytes', async () => {
            // Case A: Indirect /PieceInfo -> indirect AppData dict -> indirect private stream
            const indirectDoc = await CantooPDFDocument.create({ updateMetadata: false });
            const fontA = await indirectDoc.embedFont(StandardFonts.Helvetica);
            const pageA = indirectDoc.addPage([595, 842]);
            pageA.drawText('BODY_TEXT_INDIRECT_CASE', { x: 50, y: 760, size: 16, font: fontA });

            const privateStreamRefA = indirectDoc.context.register(
                indirectDoc.context.stream('PIECEINFO_NESTED_SECRET_999', {})
            );
            const appDataRefA = indirectDoc.context.register(
                indirectDoc.context.obj({
                    LastModified: PDFString.of('D:20260101000000Z'),
                    Private: privateStreamRefA,
                })
            );
            const pieceInfoRefA = indirectDoc.context.register(
                indirectDoc.context.obj({ Illustrator: appDataRefA })
            );
            pageA.node.set(PDFName.of('PieceInfo'), pieceInfoRefA);

            const pagesRootA = indirectDoc.catalog.lookupMaybe(PDFName.of('Pages'), PDFDict);
            const parentStreamRefA = indirectDoc.context.register(
                indirectDoc.context.stream('PAGES_NODE_PIECEINFO_SECRET_777', {})
            );
            pagesRootA?.set(
                PDFName.of('PieceInfo'),
                indirectDoc.context.obj({ InDesign: indirectDoc.context.obj({ Private: parentStreamRefA }) })
            );

            const scrubbedA = await updateOrScrubPdfMetadata(await indirectDoc.save(), {
                scrubAll: true,
            });
            const combinedA =
                Buffer.from(scrubbedA).toString('latin1') +
                '\n' +
                (await collectAllInflatedStreamText(scrubbedA));
            expect(combinedA).not.toContain('PIECEINFO_NESTED_SECRET_999');
            expect(combinedA).not.toContain('PAGES_NODE_PIECEINFO_SECRET_777');
            expect(combinedA).not.toContain('/PieceInfo');

            const jsDocA = await openWithPdfJs(scrubbedA);
            try {
                expect(await extractPdfJsPageText(jsDocA, 1)).toContain('BODY_TEXT_INDIRECT_CASE');
            } finally {
                await jsDocA.destroy();
            }

            // Case B: Inline /PieceInfo dict -> nested indirect private stream
            const inlineDoc = await CantooPDFDocument.create({ updateMetadata: false });
            const fontB = await inlineDoc.embedFont(StandardFonts.Helvetica);
            const pageB = inlineDoc.addPage([595, 842]);
            pageB.drawText('BODY_TEXT_INLINE_CASE', { x: 50, y: 760, size: 16, font: fontB });

            const privateStreamRefB = inlineDoc.context.register(
                inlineDoc.context.stream('INLINE_PIECEINFO_CHILD_SECRET_555', {})
            );
            pageB.node.set(
                PDFName.of('PieceInfo'),
                inlineDoc.context.obj({
                    Photoshop: inlineDoc.context.obj({ Private: privateStreamRefB }),
                })
            );

            const scrubbedB = await updateOrScrubPdfMetadata(await inlineDoc.save(), {
                scrubAll: true,
            });
            const combinedB =
                Buffer.from(scrubbedB).toString('latin1') +
                '\n' +
                (await collectAllInflatedStreamText(scrubbedB));
            expect(combinedB).not.toContain('INLINE_PIECEINFO_CHILD_SECRET_555');
            expect(combinedB).not.toContain('/PieceInfo');

            const jsDocB = await openWithPdfJs(scrubbedB);
            try {
                expect(await extractPdfJsPageText(jsDocB, 1)).toContain('BODY_TEXT_INLINE_CASE');
            } finally {
                await jsDocB.destroy();
            }
        });

        it('BUG-A2: detects and scrubs Image XObject /Metadata, Form XObject /Metadata, and Ancestor /Pages /Metadata', async () => {
            const doc = await CantooPDFDocument.create({ updateMetadata: false });
            const font = await doc.embedFont(StandardFonts.Helvetica);
            const page = doc.addPage([595, 842]);
            page.drawText('DEEP_XMP_BODY_KEEP', { x: 50, y: 760, size: 16, font });

            // 1. Embed PNG Image XObject and attach EXIF/GPS /Metadata stream directly to it
            const pngImg = await doc.embedPng(createSolidBlackPng(8, 8));
            page.drawImage(pngImg, { x: 50, y: 600, width: 32, height: 32 });
            const imgObj = doc.context.lookup(pngImg.ref);
            const imgXmpRef = doc.context.register(
                doc.context.stream('IMAGE_XOBJECT_GPS_SECRET_24.7136N', {
                    Type: 'Metadata',
                    Subtype: 'XML',
                })
            );
            if (imgObj && 'dict' in imgObj) {
                (imgObj as { dict: PDFDict }).dict.set(PDFName.of('Metadata'), imgXmpRef);
            }

            // 2. Attach Form XObject /Metadata stream inside page /Resources /XObject
            const formXmpRef = doc.context.register(
                doc.context.stream('FORM_XOBJECT_EXIF_SECRET_46.6753E', {
                    Type: 'Metadata',
                    Subtype: 'XML',
                })
            );
            const formStreamRef = doc.context.register(
                doc.context.stream('', {
                    Type: 'XObject',
                    Subtype: 'Form',
                    BBox: [0, 0, 10, 10],
                    Metadata: formXmpRef,
                })
            );
            const resources = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
            const xobjs = resources?.lookupMaybe(PDFName.of('XObject'), PDFDict);
            xobjs?.set(PDFName.of('FmSecret'), formStreamRef);

            // 3. Attach Ancestor /Pages /Metadata stream
            const ancestorXmpRef = doc.context.register(
                doc.context.stream('ANCESTOR_PAGES_XMP_LEAK_7741', {
                    Type: 'Metadata',
                    Subtype: 'XML',
                })
            );
            const pagesRoot = doc.catalog.lookupMaybe(PDFName.of('Pages'), PDFDict);
            pagesRoot?.set(PDFName.of('Metadata'), ancestorXmpRef);

            const richBytes = await doc.save();

            // inspectPdfMetadata must detect nested XMP even with zero catalog/leaf-page /Metadata
            const inspectedBefore = await inspectPdfMetadata(richBytes);
            expect(inspectedBefore.hasXmpMetadata).toBe(true);

            // Edit Mode must strip ancestor /Pages /Metadata and preserve body + updated Info
            const edited = await updateOrScrubPdfMetadata(richBytes, {
                title: 'Edited Clean Title',
                author: 'Security Team',
            });
            const editedCombined =
                Buffer.from(edited).toString('latin1') +
                '\n' +
                (await collectAllInflatedStreamText(edited));
            expect(editedCombined).not.toContain('ANCESTOR_PAGES_XMP_LEAK_7741');
            const editedInfo = await inspectPdfMetadata(edited);
            expect(editedInfo.title).toBe('Edited Clean Title');
            expect(editedInfo.author).toBe('Security Team');

            // Scrub All must eliminate ALL three nested XMP secrets with zero residual bytes
            const scrubbed = await updateOrScrubPdfMetadata(richBytes, { scrubAll: true });
            const inspectedAfter = await inspectPdfMetadata(scrubbed);
            expect(inspectedAfter.hasXmpMetadata).toBe(false);

            const scrubbedCombined =
                Buffer.from(scrubbed).toString('latin1') +
                '\n' +
                (await collectAllInflatedStreamText(scrubbed));
            expect(scrubbedCombined).not.toContain('IMAGE_XOBJECT_GPS_SECRET_24.7136N');
            expect(scrubbedCombined).not.toContain('FORM_XOBJECT_EXIF_SECRET_46.6753E');
            expect(scrubbedCombined).not.toContain('ANCESTOR_PAGES_XMP_LEAK_7741');
            expect(scrubbedCombined).not.toContain('/Metadata');

            const jsDoc = await openWithPdfJs(scrubbed);
            try {
                expect(await extractPdfJsPageText(jsDoc, 1)).toContain('DEEP_XMP_BODY_KEEP');
            } finally {
                await jsDoc.destroy();
            }
        });
    });

    describe('rasterizeRedactedPage (Endpoint Clipping, Canvas State Reset & Cleanup)', () => {
        function createMockCanvasEnv(pngBytes: Uint8Array) {
            const fillRectCalls: Array<{
                fillStyle: string;
                args: [number, number, number, number];
                globalAlpha: number;
                globalCompositeOperation: string;
            }> = [];
            const setTransformMock = vi.fn();
            const saveMock = vi.fn();
            const restoreMock = vi.fn();
            const ctx = {
                fillStyle: '',
                globalAlpha: 0.35,
                globalCompositeOperation: 'multiply',
                save: saveMock,
                restore: restoreMock,
                setTransform: setTransformMock,
                fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
                    fillRectCalls.push({
                        fillStyle: ctx.fillStyle,
                        args: [x, y, w, h],
                        globalAlpha: ctx.globalAlpha,
                        globalCompositeOperation: ctx.globalCompositeOperation,
                    });
                }),
            };
            const canvas = {
                width: 0,
                height: 0,
                getContext: vi.fn(() => ctx),
                toBlob: vi.fn((cb: (blob: Blob | null) => void) => {
                    cb(new Blob([Uint8Array.from(pngBytes)], { type: 'image/png' }));
                }),
                toDataURL: vi.fn(
                    () => `data:image/png;base64,${Buffer.from(pngBytes).toString('base64')}`
                ),
            };
            const originalDocument = globalThis.document;
            Object.defineProperty(globalThis, 'document', {
                configurable: true,
                writable: true,
                value: {
                    createElement: vi.fn((tag: string) => {
                        if (tag === 'canvas') return canvas;
                        throw new Error(`Unexpected element: ${tag}`);
                    }),
                },
            });
            return {
                canvas,
                ctx,
                fillRectCalls,
                setTransformMock,
                saveMock,
                restoreMock,
                restore: () => {
                    if (originalDocument === undefined) {
                        Reflect.deleteProperty(globalThis, 'document');
                    } else {
                        Object.defineProperty(globalThis, 'document', {
                            configurable: true,
                            writable: true,
                            value: originalDocument,
                        });
                    }
                },
            };
        }

        it('clips negative-origin boxes accurately, skips off-page/invalid rects, resets canvas state, and zeroes canvas + cleans up page on success', async () => {
            const pngBytes = createSolidBlackPng(4, 4);
            const env = createMockCanvasEnv(pngBytes);
            const cleanupMock = vi.fn();

            const mockPdfDoc = {
                numPages: 1,
                getPage: vi.fn(async () => ({
                    getViewport: ({ scale }: { scale: number }) => ({
                        width: 400 * scale,
                        height: 200 * scale,
                    }),
                    render: () => ({
                        promise: Promise.resolve(),
                    }),
                    cleanup: cleanupMock,
                })),
                destroy: vi.fn(async () => undefined),
            } as unknown as PdfJsDocumentProxy;

            try {
                const raster = await rasterizeRedactedPage(mockPdfDoc, 1, [
                    // Clips to X in [0, 0.3], Y in [0.9, 1.0] -> [0, 450, 300, 50] on 1000x500 canvas
                    { x: -0.2, y: 0.9, width: 0.5, height: 0.5 },
                    // Fully off-page left (X in [-0.5, -0.2]) -> must be skipped
                    { x: -0.5, y: 0.2, width: 0.3, height: 0.2 },
                    // Fully off-page right -> must be skipped
                    { x: 1.2, y: 0.2, width: 0.3, height: 0.2 },
                    // Non-finite / non-positive -> must be skipped
                    { x: Number.NaN, y: 0.1, width: 0.2, height: 0.2 },
                    { x: 0.1, y: 0.1, width: 0, height: 0.2 },
                ]);

                expect(raster.widthPt).toBe(400);
                expect(raster.heightPt).toBe(200);
                expect(raster.mime).toBe('image/png');
                expect(raster.bytes.byteLength).toBeGreaterThan(0);

                // First call is white canvas background fill; only 1 black redaction box should be drawn
                const blackCalls = env.fillRectCalls.filter((c) => c.fillStyle === '#000000');
                expect(blackCalls).toHaveLength(1);
                expect(blackCalls[0].args).toEqual([0, 450, 300, 50]);
                expect(blackCalls[0].globalAlpha).toBe(1);
                expect(blackCalls[0].globalCompositeOperation).toBe('source-over');
                expect(env.saveMock).toHaveBeenCalledTimes(1);
                expect(env.restoreMock).toHaveBeenCalledTimes(1);
                expect(env.setTransformMock).toHaveBeenCalledWith(1, 0, 0, 1, 0, 0);

                // Backing store zeroed and page cleaned up in finally
                expect(env.canvas.width).toBe(0);
                expect(env.canvas.height).toBe(0);
                expect(cleanupMock).toHaveBeenCalledTimes(1);
            } finally {
                env.restore();
            }
        });

        it('zeroes canvas dimensions and calls page.cleanup() even when page.render rejects', async () => {
            const pngBytes = createSolidBlackPng(2, 2);
            const env = createMockCanvasEnv(pngBytes);
            const cleanupMock = vi.fn();

            const mockPdfDoc = {
                numPages: 1,
                getPage: vi.fn(async () => ({
                    getViewport: ({ scale }: { scale: number }) => ({
                        width: 400 * scale,
                        height: 200 * scale,
                    }),
                    render: () => ({
                        promise: Promise.reject(new Error('Simulated render failure')),
                    }),
                    cleanup: cleanupMock,
                })),
                destroy: vi.fn(async () => undefined),
            } as unknown as PdfJsDocumentProxy;

            try {
                await expect(
                    rasterizeRedactedPage(mockPdfDoc, 1, [
                        { x: 0.1, y: 0.1, width: 0.2, height: 0.2 },
                    ])
                ).rejects.toThrow('Simulated render failure');

                expect(env.saveMock).toHaveBeenCalledTimes(1);
                expect(env.restoreMock).toHaveBeenCalledTimes(1);
                expect(env.canvas.width).toBe(0);
                expect(env.canvas.height).toBe(0);
                expect(cleanupMock).toHaveBeenCalledTimes(1);
            } finally {
                env.restore();
            }
        });
    });

    describe('Malformed %PDF- Payloads, Corrupt Image Bytes & Cross-Realm Uint8Array Handling', () => {
        const malformedPayloads = [
            { name: 'truncated garbage body', text: '%PDF-1.7\ncorrupted-garbage-body' },
            { name: 'header with immediate EOF', text: '%PDF-1.7\n%%EOF' },
        ];

        for (const payload of malformedPayloads) {
            it(`rejects "${payload.name}" with Arabic Error (never TypeError) across all 5 core APIs`, async () => {
                const bytes = Uint8Array.from(new TextEncoder().encode(payload.text));
                const calls: Array<{ label: string; run: () => Promise<unknown> }> = [
                    {
                        label: 'protectPdfAes256',
                        run: () => protectPdfAes256(bytes, { userPassword: 'Secret123!' }),
                    },
                    {
                        label: 'unlockPdf',
                        run: () => unlockPdf(bytes, 'Secret123!'),
                    },
                    {
                        label: 'rebuildPdfWithRedactedPages',
                        run: () => rebuildPdfWithRedactedPages(bytes, new Map()),
                    },
                    {
                        label: 'inspectPdfMetadata',
                        run: () => inspectPdfMetadata(bytes),
                    },
                    {
                        label: 'updateOrScrubPdfMetadata(scrubAll)',
                        run: () => updateOrScrubPdfMetadata(bytes, { scrubAll: true }),
                    },
                    {
                        label: 'updateOrScrubPdfMetadata(edit)',
                        run: () => updateOrScrubPdfMetadata(bytes, { title: 'Test' }),
                    },
                ];

                for (const c of calls) {
                    let caught: unknown;
                    try {
                        await c.run();
                    } catch (err) {
                        caught = err;
                    }
                    expect(caught, `${c.label} should reject`).toBeInstanceOf(Error);
                    expect(caught, `${c.label} must not throw TypeError`).not.toBeInstanceOf(
                        TypeError
                    );
                    expect((caught as Error).message).toMatch(/[\u0600-\u06FF]/);
                }
            });
        }

        it('rejects corrupt PNG/JPEG raster bytes in rebuildPdfWithRedactedPages with a clean Arabic error', async () => {
            const original = await createSamplePdf(['CORRUPT_RASTER_CHECK']);
            const badImageBytes = new TextEncoder().encode('NOT_A_VALID_PNG_STREAM');

            await expect(
                rebuildPdfWithRedactedPages(
                    original,
                    new Map([
                        [
                            0,
                            {
                                bytes: badImageBytes,
                                mime: 'image/png',
                                widthPt: 595,
                                heightPt: 842,
                            },
                        ],
                    ])
                )
            ).rejects.toThrow(/تعذّر تضمين صورة الصفحة المعتمة/);
        });

        it('accepts cross-realm Uint8Array views cleanly across core security functions', async () => {
            const original = await createSamplePdf(['CROSS_REALM_PDF_CHECK']);
            const crossRealmPdf = runInNewContext('new Uint8Array(src)', {
                src: Array.from(original),
            }) as Uint8Array;
            expect(crossRealmPdf instanceof Uint8Array).toBe(false);

            expect(hasPdfHeader(crossRealmPdf)).toBe(true);

            const info = await inspectPdfMetadata(crossRealmPdf);
            expect(info.pageCount).toBe(1);

            const encrypted = await protectPdfAes256(crossRealmPdf, {
                userPassword: 'CrossRealm#1',
            });
            const crossRealmEncrypted = runInNewContext('new Uint8Array(src)', {
                src: Array.from(encrypted),
            }) as Uint8Array;
            const unlocked = await unlockPdf(crossRealmEncrypted, 'CrossRealm#1');
            expect(unlocked.pageCount).toBe(1);

            const crossRealmPng = runInNewContext('new Uint8Array(src)', {
                src: Array.from(createSolidBlackPng(4, 4)),
            }) as Uint8Array;
            const redacted = await rebuildPdfWithRedactedPages(
                crossRealmPdf,
                new Map([
                    [
                        0,
                        {
                            bytes: crossRealmPng,
                            mime: 'image/png',
                            widthPt: 595,
                            heightPt: 842,
                        },
                    ],
                ])
            );
            expect(hasPdfHeader(redacted)).toBe(true);
        });
    });
});
