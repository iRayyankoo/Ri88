// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
    decodeZatcaTlv,
    encodeZatcaTlv,
    encodeZatcaTlvDetailed,
    formatZatcaAmount,
    formatZatcaTimestamp,
    getUtf8ByteLength,
    validateSaudiVatNumber,
    verifyZatcaTlv,
} from './zatca';
import {
    decodeZatcaTlv as decodeFromSaudi,
    encodeZatcaTlv as encodeFromSaudi,
} from './saudi';

describe('ZATCA Phase 1 TLV Encoder, Decoder & Verifier', () => {
    it('re-exports encodeZatcaTlv and decodeZatcaTlv identically from saudi.ts', () => {
        expect(encodeFromSaudi).toBe(encodeZatcaTlv);
        expect(decodeFromSaudi).toBe(decodeZatcaTlv);
    });

    it('uses strict TextEncoder UTF-8 byte lengths for Arabic seller names (not UTF-16 .length)', () => {
        const sellerAr = 'شركة آفاق السعودية للتقنية';
        const utf8Bytes = getUtf8ByteLength(sellerAr);
        expect(utf8Bytes).toBeGreaterThan(sellerAr.length);

        const detailed = encodeZatcaTlvDetailed({
            sellerName: sellerAr,
            vatNumber: '300000000000003',
            timestamp: '2026-06-15T14:30:00Z',
            invoiceTotal: '1150.00',
            vatTotal: '150.00',
        });

        const raw = Uint8Array.from(Buffer.from(detailed.base64, 'base64'));
        expect(raw[0]).toBe(1);
        expect(raw[1]).toBe(utf8Bytes);
        expect(detailed.fields[0].byteLength).toBe(utf8Bytes);
        expect(detailed.totalBytes).toBe(raw.length);
        expect(detailed.hex.startsWith('01 ')).toBe(true);
    });

    it('round-trips Arabic & English Tags 1–5 losslessly', () => {
        const input = {
            sellerName: 'مؤسسة ريان Ri88 للتجارة',
            vatNumber: '310122393500003',
            timestamp: '2026-12-28T10:15:00Z',
            invoiceTotal: '2300.00',
            vatTotal: '300.00',
        };
        const b64 = encodeZatcaTlv(input);
        const decoded = decodeZatcaTlv(b64);

        expect(decoded).toHaveLength(5);
        expect(decoded[0]).toMatchObject({ tag: 1, value: input.sellerName });
        expect(decoded[1]).toMatchObject({ tag: 2, value: input.vatNumber, byteLength: 15 });
        expect(decoded[2]).toMatchObject({ tag: 3, value: input.timestamp });
        expect(decoded[3]).toMatchObject({ tag: 4, value: '2300.00' });
        expect(decoded[4]).toMatchObject({ tag: 5, value: '300.00' });
    });

    it('throws when Tag 1 exceeds 255 UTF-8 bytes even if JS string .length <= 140', () => {
        // 140 Arabic letters = 280 UTF-8 bytes (> 255)
        const longArabic = 'أ'.repeat(140);
        expect(longArabic.length).toBe(140);
        expect(getUtf8ByteLength(longArabic)).toBe(280);

        expect(() =>
            encodeZatcaTlv({
                sellerName: longArabic,
                vatNumber: '300000000000003',
                timestamp: '2026-06-15T12:00:00Z',
                invoiceTotal: '115.00',
                vatTotal: '15.00',
            })
        ).toThrow(/255/);
    });

    it('validates 15-digit Saudi VAT numbers and emits warning when not 3...3', () => {
        const standard = validateSaudiVatNumber('300000000000003');
        expect(standard.validLength).toBe(true);
        expect(standard.isStandardSaudi).toBe(true);
        expect(standard.error).toBeUndefined();
        expect(standard.warning).toBeUndefined();

        const nonStandard = validateSaudiVatNumber('123456789012345');
        expect(nonStandard.validLength).toBe(true);
        expect(nonStandard.isStandardSaudi).toBe(false);
        expect(nonStandard.warning).toBeTruthy();

        const tooShort = validateSaudiVatNumber('12345');
        expect(tooShort.validLength).toBe(false);
        expect(tooShort.error).toContain('15');
    });

    it('formats amounts and timestamps cleanly', () => {
        expect(formatZatcaAmount('1150')).toBe('1150.00');
        expect(formatZatcaAmount(99.5)).toBe('99.50');
        expect(formatZatcaAmount(-5)).toBe('0.00');
        expect(formatZatcaTimestamp('2026-06-15T14:30')).toBe('2026-06-15T14:30:00Z');
        expect(formatZatcaTimestamp(new Date('2026-06-15T14:30:45.123Z'))).toBe('2026-06-15T14:30:45Z');
    });

    it('rejects empty, malformed Base64, truncated header, and out-of-bounds TLV payloads', () => {
        expect(() => decodeZatcaTlv('')).toThrow();
        expect(() => decodeZatcaTlv('!!!not-base64!!!')).toThrow();
        // 1 byte only (truncated header)
        expect(() => decodeZatcaTlv(Buffer.from([0x01]).toString('base64'))).toThrow();
        // Tag 1 claims 10 bytes but only 2 bytes follow
        expect(() => decodeZatcaTlv(Buffer.from([0x01, 0x0a, 0x41, 0x42]).toString('base64'))).toThrow();
    });

    it('verifyZatcaTlv validates full Phase 1 payloads and flags missing tags or vatTotal > invoiceTotal', () => {
        const validB64 = encodeZatcaTlv({
            sellerName: 'متجر الرياض',
            vatNumber: '300000000000003',
            timestamp: '2026-06-15T12:00:00Z',
            invoiceTotal: '115.00',
            vatTotal: '15.00',
        });
        const okReport = verifyZatcaTlv(validB64);
        expect(okReport.valid).toBe(true);
        expect(okReport.hasAllPhase1Tags).toBe(true);
        expect(okReport.errors).toHaveLength(0);

        // Missing tags 2..5
        const partial = Buffer.from([0x01, 0x04, 0x54, 0x65, 0x73, 0x74]).toString('base64');
        const missingReport = verifyZatcaTlv(partial);
        expect(missingReport.valid).toBe(false);
        expect(missingReport.hasAllPhase1Tags).toBe(false);

        // vatTotal > invoiceTotal warning
        const badVatB64 = encodeZatcaTlv({
            sellerName: 'Test Co',
            vatNumber: '300000000000003',
            timestamp: '2026-06-15T12:00:00Z',
            invoiceTotal: '100.00',
            vatTotal: '250.00',
        });
        const warnReport = verifyZatcaTlv(badVatB64);
        expect(warnReport.warnings.some((w) => w.includes('أكبر'))).toBe(true);
    });

    it('verifyZatcaTlv strictly rejects non-numeric trailing junk in Tags 4/5 and empty Tag 3', () => {
        const makeRawTlv = (entries: Array<[number, string]>): string => {
            const encoder = new TextEncoder();
            const chunks: Uint8Array[] = [];
            let total = 0;
            for (const [tag, val] of entries) {
                const vBytes = encoder.encode(val);
                const chunk = new Uint8Array(2 + vBytes.length);
                chunk[0] = tag;
                chunk[1] = vBytes.length;
                chunk.set(vBytes, 2);
                chunks.push(chunk);
                total += chunk.length;
            }
            const out = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
                out.set(c, offset);
                offset += c.length;
            }
            return Buffer.from(out).toString('base64');
        };

        const junkAmounts = makeRawTlv([
            [1, 'متجر الرياض'],
            [2, '300000000000003'],
            [3, '2026-06-15T12:00:00Z'],
            [4, '100abc'],
            [5, '15xyz'],
        ]);
        const junkReport = verifyZatcaTlv(junkAmounts);
        expect(junkReport.valid).toBe(false);
        expect(junkReport.errors.some((e) => e.includes('الحقل 4'))).toBe(true);
        expect(junkReport.errors.some((e) => e.includes('الحقل 5'))).toBe(true);

        const emptyTs = makeRawTlv([
            [1, 'متجر الرياض'],
            [2, '300000000000003'],
            [3, ''],
            [4, '115.00'],
            [5, '15.00'],
        ]);
        const emptyTsReport = verifyZatcaTlv(emptyTs);
        expect(emptyTsReport.valid).toBe(false);
        expect(emptyTsReport.errors.some((e) => e.includes('الحقل 3'))).toBe(true);
    });

    it('Tier 5: rejects unparseable Tag 3 timestamps, duplicate Phase 1 tags, and scientific-notation amounts', () => {
        // 1. Unparseable Tag 3 must be an error (valid: false)
        const badTsB64 = encodeZatcaTlv({
            sellerName: 'شركة اختبار',
            vatNumber: '300000000000003',
            timestamp: 'not-a-valid-date-at-all',
            invoiceTotal: '115.00',
            vatTotal: '15.00',
        });
        const badTsReport = verifyZatcaTlv(badTsB64);
        expect(badTsReport.valid).toBe(false);
        expect(badTsReport.errors.some((e) => e.includes('الحقل 3'))).toBe(true);

        // 2. Duplicate Phase 1 Tag 1 (empty first, non-empty second) must fail validation
        const encoder = new TextEncoder();
        const makeSeg = (tag: number, val: string) => {
            const vb = encoder.encode(val);
            const seg = new Uint8Array(2 + vb.length);
            seg[0] = tag;
            seg[1] = vb.length;
            seg.set(vb, 2);
            return seg;
        };
        const segs = [
            makeSeg(1, ''),
            makeSeg(1, 'Test'),
            makeSeg(2, '300000000000003'),
            makeSeg(3, '2026-01-01T00:00:00Z'),
            makeSeg(4, '115.00'),
            makeSeg(5, '15.00'),
        ];
        const merged = new Uint8Array(segs.reduce((s, c) => s + c.length, 0));
        let off = 0;
        for (const s of segs) {
            merged.set(s, off);
            off += s.length;
        }
        const dupReport = verifyZatcaTlv(Buffer.from(merged).toString('base64'));
        expect(dupReport.valid).toBe(false);
        expect(dupReport.errors.some((e) => e.includes('مكرر'))).toBe(true);

        // 3. formatZatcaAmount must never emit scientific notation (e+) and must round-trip cleanly
        const extreme = formatZatcaAmount(1e25);
        expect(extreme).not.toMatch(/e\+/i);
        expect(extreme).toBe('0.00');
        const roundTrip = verifyZatcaTlv(
            encodeZatcaTlv({
                sellerName: 'شركة اختبار',
                vatNumber: '300000000000003',
                timestamp: '2026-01-01T00:00:00Z',
                invoiceTotal: extreme,
                vatTotal: '0.00',
            })
        );
        expect(roundTrip.valid).toBe(true);
    });

    it('Tier 5 Round 2: enforces strict ISO-8601 calendar dates on Tag 3 and rejects illegal Tag 0', () => {
        for (const badTs of ['hello 1', '1', '2026', '2026-02-30T12:00:00Z', '2026-13-01T00:00:00Z']) {
            const b64 = encodeZatcaTlv({
                sellerName: 'شركة اختبار',
                vatNumber: '300000000000003',
                timestamp: badTs,
                invoiceTotal: '115.00',
                vatTotal: '15.00',
            });
            const rep = verifyZatcaTlv(b64);
            expect(rep.valid, `Expected invalid for timestamp "${badTs}"`).toBe(false);
            expect(rep.errors.some((e) => e.includes('الحقل 3'))).toBe(true);
        }

        for (const okTs of ['2026-06-15T12:00:00Z', '2026-06-15T12:00:00+03:00', '2026-06-15']) {
            const b64 = encodeZatcaTlv({
                sellerName: 'شركة اختبار',
                vatNumber: '300000000000003',
                timestamp: okTs,
                invoiceTotal: '115.00',
                vatTotal: '15.00',
            });
            const rep = verifyZatcaTlv(b64);
            expect(rep.valid, `Expected valid for ISO-8601 timestamp "${okTs}"`).toBe(true);
        }

        // Appending illegal Tag 0 to a valid Phase 1 TLV must fail verification
        const validB64 = encodeZatcaTlv({
            sellerName: 'شركة اختبار',
            vatNumber: '300000000000003',
            timestamp: '2026-06-15T12:00:00Z',
            invoiceTotal: '115.00',
            vatTotal: '15.00',
        });
        const validBytes = Buffer.from(validB64, 'base64');
        const withZeroTag = Buffer.concat([validBytes, Buffer.from([0x00, 0x03, 0x41, 0x42, 0x43])]);
        const zeroRep = verifyZatcaTlv(withZeroTag.toString('base64'));
        expect(zeroRep.valid).toBe(false);
        expect(zeroRep.errors.some((e) => e.includes('Tag 0'))).toBe(true);
    });
});
