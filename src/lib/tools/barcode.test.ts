import { describe, it, expect } from 'vitest';
import {
    calculateEan13CheckDigit,
    encodeBarcode,
    encodeCode128B,
    encodeEan13,
    renderBarcodeSvg,
    validateEan13,
} from './barcode';

describe('Pure-TS 1D Barcode Engine (Code128 Subset B & EAN-13)', () => {
    describe('EAN-13 Checksum & Validation', () => {
        it('computes exact ISO/IEC 15420 EAN-13 check digits for known real-world & Saudi GS1 vectors', () => {
            expect(calculateEan13CheckDigit('400638133393')).toBe(1);
            expect(calculateEan13CheckDigit('590123412345')).toBe(7);
            expect(calculateEan13CheckDigit('000000000000')).toBe(0);
            // Saudi GS1 prefix 628:
            // digits: 6,2,8,1,0,0,6,5,3,0,1,2 -> sum = 6*1+2*3+8*1+1*3+0+0+6*1+5*3+3*1+0+1*1+2*3 = 54 -> check = 6
            expect(calculateEan13CheckDigit('628100653012')).toBe(6);
        });

        it('auto-appends check digit for 12-digit inputs and validates 13-digit inputs strictly', () => {
            const auto = validateEan13('400638133393');
            expect(auto.valid).toBe(true);
            expect(auto.normalized).toBe('4006381333931');
            expect(auto.expectedCheckDigit).toBe(1);

            const valid13 = validateEan13('4006381333931');
            expect(valid13.valid).toBe(true);
            expect(valid13.normalized).toBe('4006381333931');

            const wrongCheck = validateEan13('4006381333939');
            expect(wrongCheck.valid).toBe(false);
            expect(wrongCheck.expectedCheckDigit).toBe(1);
            expect(wrongCheck.error).toContain('1');

            expect(validateEan13('12345').valid).toBe(false);
            expect(validateEan13('62810065301A').valid).toBe(false);
        });

        it('encodes exact 95-module EAN-13 structure with first-digit L/G/R parity tables', () => {
            const saudi = encodeEan13('628100653012');
            expect(saudi.value).toBe('6281006530126');
            expect(saudi.bars).toHaveLength(95);
            expect(saudi.bars.startsWith('101')).toBe(true);
            expect(saudi.bars.slice(45, 50)).toBe('01010');
            expect(saudi.bars.endsWith('101')).toBe(true);

            // First digit 0 uses LLLLLL while first digit 6 uses LGGGLL — left 42 modules must differ cleanly
            const zeroFirst = encodeEan13('028100653012');
            expect(zeroFirst.bars).toHaveLength(95);
            // Digit at index 2 is '8': L(8)='0110111' vs G(8)='0001001'
            expect(zeroFirst.bars.slice(10, 17)).toBe('0110111');
            expect(saudi.bars.slice(10, 17)).toBe('0001001');
        });
    });

    describe('Code128 Subset B Encoding & Checksum', () => {
        it('encodes ASCII text with Start B, exact Modulo-103 checksum, and Stop pattern', () => {
            // 'ABC': A=33, B=34, C=35 -> checksum = (104 + 33*1 + 34*2 + 35*3) % 103 = 310 % 103 = 1
            const abc = encodeCode128B('ABC');
            expect(abc.checkDigit).toBe(1);
            // Total modules = 11 * (N + 2) + 13 = 11 * 5 + 13 = 68
            expect(abc.bars).toHaveLength(68);
            // Start B ('211214') -> '11010010000'
            expect(abc.bars.startsWith('11010010000')).toBe(true);
            // Stop ('2331112') -> '1100011101011'
            expect(abc.bars.endsWith('1100011101011')).toBe(true);

            const ri88 = encodeBarcode('code128', 'Ri88-2026');
            expect(ri88.bars).toHaveLength(11 * ('Ri88-2026'.length + 2) + 13);
        });

        it('rejects empty strings and non-ASCII/Arabic characters with clear Arabic error', () => {
            expect(() => encodeCode128B('')).toThrow();
            expect(() => encodeCode128B('مرحبا')).toThrow(/ASCII/);
        });

        it('Tier 5: enforces safe maximum length cap (128 ASCII chars) in encodeCode128B', () => {
            expect(encodeCode128B('A'.repeat(128)).value).toHaveLength(128);
            expect(() => encodeCode128B('A'.repeat(129))).toThrow(/128/);
            expect(() => encodeCode128B('A'.repeat(5000))).toThrow(/128/);
        });
    });

    describe('XML-Safe SVG Rendering', () => {
        it('renders crisp SVG with custom colors, optional hidden text, and XML escaping', () => {
            const encoded = encodeCode128B('A<B>&"C"');
            const svg = renderBarcodeSvg(encoded, {
                fgColor: '#0F172A',
                bgColor: '#FFFFFF',
                height: 80,
                moduleWidth: 2,
                showText: true,
            });
            expect(svg).toContain('<svg ');
            expect(svg).toContain('</svg>');
            expect(svg).toContain('shape-rendering="crispEdges"');
            expect(svg).toContain('fill="#0F172A"');
            expect(svg).toContain('A&lt;B&gt;&amp;&quot;C&quot;');
            expect(svg).not.toContain('<B>');

            const noTextSvg = renderBarcodeSvg(encoded, { showText: false });
            expect(noTextSvg).not.toContain('<text');
        });
    });
});
