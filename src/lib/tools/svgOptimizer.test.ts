import { describe, expect, it } from 'vitest';
import DOMPurify from 'dompurify';
import {
    SVG_SAMPLE_PRESETS,
    applySvgEdits,
    extractSvgDimensions,
    optimizeSvg,
    prepareSvgForRasterization,
    sanitizeSvg,
    sanitizeSvgNodeFallback,
    scopeSvgStylesForPreview,
    utf8ByteLength,
} from './svgOptimizer';

describe('svgOptimizer strict XSS sanitization (DOMPurify + Node/SSR fallback)', () => {
    const sanitizers = [
        { name: 'sanitizeSvg (jsdom isolated DOMPurify)', fn: sanitizeSvg },
        { name: 'sanitizeSvgNodeFallback (pure TS Node/SSR)', fn: sanitizeSvgNodeFallback },
    ] as const;

    for (const { name, fn } of sanitizers) {
        describe(name, () => {
            it('strips <script>, nested <scr<script>ipt>, and namespaced <svg:script>', () => {
                const dirty = `<svg viewBox="0 0 24 24"><script>alert(1)</script><scr<script>ipt>alert(2)</scr</script>ipt><svg:script>alert(3)</svg:script><circle cx="12" cy="12" r="8"/></svg>`;
                const clean = fn(dirty);
                expect(clean.toLowerCase()).not.toContain('<script');
                expect(clean.toLowerCase()).not.toContain('alert(');
                expect(clean.toLowerCase()).toContain('circle');
                expect(clean).toContain('viewBox="0 0 24 24"');
            });

            it('strips <foreignObject>, <iframe>, <object>, <embed>, and SMIL <animate>/<set>', () => {
                const dirty = `<svg viewBox="0 0 100 100">
                    <foreignObject width="100" height="100"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(1)"/></body></foreignObject>
                    <iframe src="https://evil.example"></iframe>
                    <object data="https://evil.example/x.swf"></object>
                    <embed src="https://evil.example/x.swf"/>
                    <a id="a"><set attributeName="href" to="javascript:alert(1)"/><animate attributeName="xlink:href" values="javascript:alert(1)" onbegin="alert(1)"/></a>
                    <rect width="40" height="40" fill="#0D9488"/>
                </svg>`;
                const clean = fn(dirty);
                expect(clean.toLowerCase()).not.toContain('foreignobject');
                expect(clean.toLowerCase()).not.toContain('<iframe');
                expect(clean.toLowerCase()).not.toContain('<object');
                expect(clean.toLowerCase()).not.toContain('<embed');
                expect(clean.toLowerCase()).not.toContain('<animate');
                expect(clean.toLowerCase()).not.toContain('<set');
                expect(clean.toLowerCase()).not.toContain('onerror');
                expect(clean.toLowerCase()).not.toContain('javascript:');
                expect(clean.toLowerCase()).toContain('rect');
            });

            it('strips ALL on* event handlers regardless of case or quoting', () => {
                const dirty = `<svg viewBox="0 0 24 24" OnLoad="alert(1)" onclick='alert(2)' onpointerover=alert(3) onanimationstart="alert(4)"><rect width="10" height="10" onmouseover="alert(5)" onfocus="alert(6)"/></svg>`;
                const clean = fn(dirty);
                expect(clean).not.toMatch(/\bon[a-z]+\s*=/i);
                expect(clean.toLowerCase()).not.toContain('alert(');
            });

            it('blocks javascript:, entity-encoded javascript:, vbscript:, and data:text/html URIs in href and xlink:href', () => {
                const dirty = `<svg xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 50 50">
                    <a href="javascript:alert(1)"><rect width="10" height="10"/></a>
                    <a xlink:href="&#106;avascript:alert(2)"><rect width="10" height="10"/></a>
                    <a href="java\tscript:alert(3)"><rect width="10" height="10"/></a>
                    <a href="vbscript:msgbox(1)"><rect width="10" height="10"/></a>
                    <a href="data:text/html,<script>alert(4)</script>"><rect width="10" height="10"/></a>
                </svg>`;
                const clean = fn(dirty);
                expect(clean.toLowerCase()).not.toContain('javascript:');
                expect(clean.toLowerCase()).not.toContain('vbscript:');
                expect(clean.toLowerCase()).not.toContain('data:text/html');
            });

            it('blocks external http(s) egress on <image>, <feImage>, <use>, and filter url() while preserving local #id refs and safe PNG data URI', () => {
                const safePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
                const dirty = `<svg viewBox="0 0 100 100">
                    <defs><linearGradient id="grad1"><stop offset="0%" stop-color="#0D9488"/></linearGradient></defs>
                    <image href="https://evil.example/track.png" width="10" height="10"/>
                    <feImage href="https://evil.example/f.png"/>
                    <use href="https://evil.example/sprite.svg#x"/>
                    <path d="M0 0 L10 10" fill="url(#grad1)" filter="url(https://evil.example/f.svg#x)"/>
                    <use href="#icon-1"/>
                    <image href="${safePng}" width="10" height="10"/>
                </svg>`;
                const clean = fn(dirty);
                expect(clean.toLowerCase()).not.toContain('evil.example');
                expect(clean).toContain('url(#grad1)');
                expect(clean).toContain('#icon-1');
                expect(clean).toContain('data:image/png;base64,');
            });

            it('sanitizes dangerous CSS inside style attributes and <style> blocks while keeping safe declarations', () => {
                const dirty = `<svg viewBox="0 0 100 100">
                    <style>@import url("https://evil.example/x.css"); .safe { fill: #0D9488; background: url(javascript:alert(1)); }</style>
                    <rect width="50" height="50" style="background:url(javascript:alert(1));fill:#0D9488;behavior:url(x.htc)"/>
                </svg>`;
                const clean = fn(dirty);
                expect(clean.toLowerCase()).not.toContain('javascript:');
                expect(clean.toLowerCase()).not.toContain('@import');
                expect(clean.toLowerCase()).not.toContain('evil.example');
                expect(clean.toLowerCase()).not.toContain('behavior');
                expect(clean.toLowerCase()).toContain('#0d9488');
            });

            it('DEF-2: blocks CSS backslash-escape url(), image-set(), and cross-fade() external egress in <style> and inline style', () => {
                const dirty = `<svg viewBox="0 0 100 100">
                    <style>
                        .a { background: \\75rl(https://evil.example/leak1.png); fill: #0D9488; }
                        .b { background: u\\72 l(https://evil.example/leak2.png); }
                        .c { background-image: image-set("https://evil.example/leak3.png" 1x); }
                        .d { background-image: cross-fade(url(https://evil.example/leak4.png), white); }
                    </style>
                    <rect width="20" height="20" style="background:\\75rl(https://evil.example/leak5.png);background-image:image-set('https://evil.example/leak6.png' 1x);stroke:#0D9488"/>
                </svg>`;
                const clean = fn(dirty);
                expect(clean.toLowerCase()).not.toContain('evil.example');
                expect(clean.toLowerCase()).not.toContain('image-set');
                expect(clean.toLowerCase()).not.toContain('cross-fade');
                expect(clean).not.toContain('\\75');
                expect(clean).not.toContain('\\72');
                expect(clean.toLowerCase()).toContain('#0d9488');
            });

            it('DEF-3: strips slash-separated handlers, quoted-gt attribute breakout handlers, closing-tag attrs on script, and animateColor/discard', () => {
                const slashPayload = `<svg/onload="alert(1)" viewBox="0 0 100 100"><rect/onmouseover="alert(2)" width="10" height="10"/></svg>`;
                const cleanSlash = fn(slashPayload);
                expect(cleanSlash.toLowerCase()).not.toContain('onload');
                expect(cleanSlash.toLowerCase()).not.toContain('onmouseover');
                expect(cleanSlash.toLowerCase()).not.toContain('alert(');
                expect(cleanSlash).toContain('viewBox="0 0 100 100"');

                const quotedGtPayload = `<svg viewBox="0 0 100 100"><rect title=">" onload="alert(1)" onmouseover="alert(2)" width="10" height="10"/></svg>`;
                const cleanGt = fn(quotedGtPayload);
                expect(cleanGt.toLowerCase()).not.toContain('onload');
                expect(cleanGt.toLowerCase()).not.toContain('onmouseover');
                expect(cleanGt.toLowerCase()).not.toContain('alert(');

                const scriptCloseAttrPayload = `<svg viewBox="0 0 100 100"><script>alert(1)</script foo="bar"><rect width="10" height="10"/></svg>`;
                const cleanScript = fn(scriptCloseAttrPayload);
                expect(cleanScript.toLowerCase()).not.toContain('<script');
                expect(cleanScript.toLowerCase()).not.toContain('</script');
                expect(cleanScript.toLowerCase()).not.toContain('alert(');
                expect(cleanScript.toLowerCase()).toContain('rect');

                const smilPayload = `<svg viewBox="0 0 100 100"><animateColor attributeName="fill" from="red" to="blue" onbegin="alert(1)"/><discard begin="0s" onbegin="alert(2)"/><circle cx="10" cy="10" r="5"/></svg>`;
                const cleanSmil = fn(smilPayload);
                expect(cleanSmil.toLowerCase()).not.toContain('animatecolor');
                expect(cleanSmil.toLowerCase()).not.toContain('discard');
                expect(cleanSmil.toLowerCase()).not.toContain('onbegin');
                expect(cleanSmil.toLowerCase()).toContain('circle');
            });
        });
    }

    it('keeps the global DOMPurify singleton isolated (zero hook pollution)', () => {
        sanitizeSvg('<svg><script>alert(1)</script></svg>');
        const globalRes = DOMPurify.sanitize('<a href="https://www.ri88.org">Ri88</a>');
        expect(globalRes).toContain('https://www.ri88.org');
    });
});

describe('svgOptimizer compression, precision, dimensions, edits & raster prep', () => {
    it('strips XML/DOCTYPE/comments/metadata/editor namespaces/empty containers and computes exact UTF-8 savings', () => {
        const result = optimizeSvg(SVG_SAMPLE_PRESETS[0].svg, { precision: 2 });
        expect(result.valid).toBe(true);
        expect(result.errorAr).toBeNull();
        expect(result.svg).not.toContain('<?xml');
        expect(result.svg).not.toContain('<!--');
        expect(result.svg).not.toContain('<metadata');
        expect(result.svg).not.toContain('inkscape');
        expect(result.svg).not.toContain('sodipodi');
        expect(result.svg).not.toContain('data-name');
        expect(result.svg).not.toContain('<g></g>');
        expect(result.svg).toContain('viewBox="0 0 240 240"');
        expect(result.metrics.beforeBytes).toBe(utf8ByteLength(SVG_SAMPLE_PRESETS[0].svg));
        expect(result.metrics.afterBytes).toBe(utf8ByteLength(result.svg));
        expect(result.metrics.savedBytes).toBeGreaterThan(200);
        expect(result.metrics.percentSaved).toBeGreaterThan(25);
    });

    it('preserves path decimal boundary (1.00.5 -> 1 0.5, never 1.5), integer arc flags, and <text> content', () => {
        const svg = `<svg viewBox="0 0 100 100">
            <path d="M1.00.5 L2.000.25 A 10 10 0 1 0 20.1234 20.5678"/>
            <text x="10" y="20">بوابة <tspan>Ri88</tspan> 99.9999%</text>
        </svg>`;
        const res = optimizeSvg(svg, { precision: 2 });
        expect(res.valid).toBe(true);
        expect(res.svg).toContain('M1 0.5 L2 0.25 A 10 10 0 1 0 20.12 20.57');
        expect(res.svg).not.toContain('M1.5');
        expect(res.svg).not.toContain('L2.25');
        expect(res.svg).toContain('<text x="10" y="20">بوابة <tspan>Ri88</tspan> 99.9999%</text>');
        // Arabic UTF-8 bytes strictly exceed JS UTF-16 .length
        expect(res.metrics.afterBytes).toBeGreaterThan(res.svg.length);
    });

    it('honors removeTitleDesc option and rejects empty or non-SVG inputs cleanly', () => {
        const withTitle = `<svg viewBox="0 0 24 24"><title>أيقونة</title><desc>وصف</desc><circle cx="12" cy="12" r="5"/></svg>`;
        expect(optimizeSvg(withTitle, { removeTitleDesc: false }).svg).toContain('<title>أيقونة</title>');
        expect(optimizeSvg(withTitle, { removeTitleDesc: true }).svg).not.toContain('<title>');

        expect(optimizeSvg('').valid).toBe(false);
        expect(optimizeSvg('<div>not svg</div>').valid).toBe(false);
    });

    it('extracts root <svg> dimensions accurately while ignoring child elements', () => {
        const d1 = extractSvgDimensions('<svg viewBox="0 0 120 60"><rect width="999" height="999"/></svg>');
        expect(d1.width).toBe(120);
        expect(d1.height).toBe(60);
        expect(d1.aspectRatio).toBeCloseTo(2, 4);

        const d2 = extractSvgDimensions('<svg width="200" viewBox="0 0 100 50"></svg>');
        expect(d2.width).toBe(200);
        expect(d2.height).toBe(100);

        const d3 = extractSvgDimensions('<svg width="75pt" height="75pt"></svg>');
        expect(d3.width).toBeCloseTo(100, 1);

        const d4 = extractSvgDimensions('<svg><circle r="10"/></svg>');
        expect(d4.width).toBe(256);
        expect(d4.height).toBe(256);
    });

    it('applies safe dimension & hex color overrides and rejects malicious non-hex values', () => {
        const base = `<svg width="100" height="100"><rect width="80" height="80" fill="#111111" stroke="#222222"/><circle r="10" fill="none"/><path d="M0 0" fill="url(#g)"/></svg>`;
        const edited = applySvgEdits(base, {
            width: 512,
            height: 512,
            fillOverride: '#0D9488',
            strokeOverride: '#FFFFFF',
        });
        expect(edited).toContain('viewBox="0 0 100 100"');
        expect(edited).toContain('width="512"');
        expect(edited).toContain('height="512"');
        expect(edited).toContain('fill="#0D9488"');
        expect(edited).toContain('stroke="#FFFFFF"');
        expect(edited).toContain('fill="none"');
        expect(edited).toContain('fill="url(#g)"');

        // Malicious injection attempt in fillOverride must be ignored
        const rejected = applySvgEdits(base, {
            fillOverride: 'red" onload="alert(1)',
        });
        expect(rejected).not.toContain('onload');
    });

    it('scopes preview styles and prepares sanitized SVG with xmlns/viewBox for rasterization', () => {
        const scoped = scopeSvgStylesForPreview('<svg><style>.a, body{fill:#0D9488}</style></svg>');
        expect(scoped).toContain('[data-svg-preview-scope="ri88-svg"] .a');
        expect(scoped).toContain('[data-svg-preview-scope="ri88-svg"] body');

        const prepared = prepareSvgForRasterization(
            '<svg><script>alert(1)</script><circle cx="10" cy="10" r="8"/></svg>',
            1024,
            1024
        );
        expect(prepared).not.toContain('<script');
        expect(prepared).toContain('xmlns="http://www.w3.org/2000/svg"');
        expect(prepared).toContain('viewBox="0 0 256 256"');
        expect(prepared).toContain('width="1024"');
        expect(prepared).toContain('height="1024"');
    });

    it('DEF-1: prevents <text> placeholder-collision mXSS and preserves $&, $\', $$, $1 verbatim inside <text>', () => {
        const collisionPayload =
            '<svg xmlns="http://www.w3.org/2000/svg" id="__RI88_TEXT_0__" viewBox="0 0 100 100"><rect id="__RI88_TEXT_1__" width="10" height="10"/><text>" onload="alert(1)" x="</text><text>" onmouseover="alert(2)" y="</text></svg>';
        const res = optimizeSvg(collisionPayload);
        expect(res.valid).toBe(true);

        const scoped = scopeSvgStylesForPreview(res.svg);
        const container = document.createElement('div');
        container.innerHTML = scoped;

        const svgEl = container.querySelector('svg');
        const rectEl = container.querySelector('rect');
        expect(svgEl).not.toBeNull();
        expect(rectEl).not.toBeNull();
        expect(svgEl?.getAttribute('onload')).toBeNull();
        expect(rectEl?.getAttribute('onmouseover')).toBeNull();
        expect(svgEl?.getAttribute('id')).toBe('__RI88_TEXT_0__');
        expect(rectEl?.getAttribute('id')).toBe('__RI88_TEXT_1__');

        // Dollar-sign replacement patterns inside <text> must be preserved verbatim
        const dollarPayload =
            `<svg viewBox="0 0 100 100"><text x="10" y="20">Price: $&amp; $' $\` $$ $100</text><rect width="10" height="10"/></svg>`;
        const dollarRes = optimizeSvg(dollarPayload);
        expect(dollarRes.valid).toBe(true);
        expect(dollarRes.svg).toContain(`Price: $&amp; $' $\` $$ $100`);
        expect(dollarRes.svg).not.toContain('RI88_TXT');
    });

    it('DEF-4: preserves all distinct adjacent path decimal coordinates across precisions 1, 2, 3 without merging', () => {
        const svg = `<svg viewBox="0 0 100 100"><path d="M0.123.999 L1.2.001 L1.2.996"/></svg>`;
        expect(optimizeSvg(svg, { precision: 1 }).svg).toContain('d="M0.1 1 L1.2 0 L1.2 1"');
        expect(optimizeSvg(svg, { precision: 2 }).svg).toContain('d="M0.12 1 L1.2 0 L1.2 1"');
        expect(optimizeSvg(svg, { precision: 3 }).svg).toContain(
            'd="M0.123 0.999 L1.2 0.001 L1.2 0.996"'
        );

        // Negative tiny value rounding to 0 after a decimal must also keep boundary space
        const negZeroSvg = `<svg viewBox="0 0 100 100"><path d="M1.2-0.001 L3.4-.002"/></svg>`;
        expect(optimizeSvg(negZeroSvg, { precision: 2 }).svg).toContain('d="M1.2 0 L3.4 0"');
    });

    it('DEF-5: preserves @media wrappers (with scoped inner selectors) and @keyframes stops without prefixing from/to', () => {
        const cssSvg = `<svg viewBox="0 0 100 100">
            <style>
                @font-face { font-family: Evil; src: url(https://evil.example/f.woff2); }
                rect { fill: #0D9488; }
                @media (prefers-color-scheme: dark) {
                    rect { fill: #FFFFFF; }
                }
                @keyframes spin {
                    from { opacity: 0; }
                    50% { opacity: 0.5; }
                    to { opacity: 1; }
                }
            </style>
            <rect width="100" height="100"/>
        </svg>`;
        const sanitized = sanitizeSvg(cssSvg);
        expect(sanitized).toContain('@media (prefers-color-scheme: dark)');
        expect(sanitized).toContain('@keyframes spin');
        expect(sanitized.toLowerCase()).not.toContain('@font-face');
        expect(sanitized.toLowerCase()).not.toContain('evil.example');

        const scoped = scopeSvgStylesForPreview(sanitized);
        expect(scoped).toContain(
            '@media (prefers-color-scheme: dark){[data-svg-preview-scope="ri88-svg"] rect{fill:#FFFFFF}}'
        );
        expect(scoped).toContain('@keyframes spin{from{opacity:0}50%{opacity:0.5}to{opacity:1}}');
        expect(scoped).not.toContain('[data-svg-preview-scope="ri88-svg"] from');
        expect(scoped).not.toContain('[data-svg-preview-scope="ri88-svg"] to');
    });

    it('DEF-6: guards NaN and non-positive dimensions in prepareSvgForRasterization', () => {
        const baseSvg = '<svg viewBox="0 0 120 80"><rect width="120" height="80" fill="#0D9488"/></svg>';
        const preparedNan = prepareSvgForRasterization(baseSvg, Number.NaN, -50);
        expect(preparedNan).not.toContain('NaN');
        expect(preparedNan).toContain('width="120"');
        expect(preparedNan).toContain('height="80"');

        const preparedInf = prepareSvgForRasterization(baseSvg, Number.POSITIVE_INFINITY, 0);
        expect(preparedInf).not.toContain('NaN');
        expect(preparedInf).not.toContain('Infinity');
        expect(preparedInf).toContain('width="120"');
        expect(preparedInf).toContain('height="80"');
    });

    it('DEF-7a & DEF-7b: prevents post-sanitization empty-container mXSS breakout on quoted > attributes', () => {
        const payloads = [
            '<svg viewBox="0 0 100 100"><g class="/><svg onload=alert(1)>"><rect width="10" height="10"/></g></svg>',
            '<svg viewBox="0 0 100 100"><g class="></g><svg onload=alert(1)>"><rect width="10" height="10"/></g></svg>',
        ];

        for (const payload of payloads) {
            const res = optimizeSvg(payload);
            expect(res.valid).toBe(true);

            const parsedHtml = new DOMParser().parseFromString(res.svg, 'text/html');
            expect(parsedHtml.querySelectorAll('[onload]').length).toBe(0);
            expect(parsedHtml.querySelectorAll('svg').length).toBe(1);
            expect(parsedHtml.querySelector('rect')).not.toBeNull();

            const div = document.createElement('div');
            div.innerHTML = res.svg;
            expect(div.querySelectorAll('[onload]').length).toBe(0);

            // Belt-and-suspenders: even with sanitize: false, quote-aware empty-container removal must NOT break out
            const rawRes = optimizeSvg(payload, { sanitize: false });
            expect(rawRes.valid).toBe(true);
            const rawDiv = document.createElement('div');
            rawDiv.innerHTML = rawRes.svg;
            expect(rawDiv.querySelectorAll('[onload]').length).toBe(0);
        }
    });

    it('DEF-7c: prevents root <svg> quoted > attribute breakout in optimizeSvg, applySvgEdits, and prepareSvgForRasterization', () => {
        const attrNames = ['id', 'class', 'aria-label', 'lang'] as const;

        for (const attr of attrNames) {
            const payload = `<svg ${attr}="><svg onload=alert(1)>" viewBox="0 0 100 100"><rect width="10" height="10"/></svg>`;
            const opt = optimizeSvg(payload);
            expect(opt.valid).toBe(true);

            const edited = applySvgEdits(opt.svg, { width: 200, fillOverride: '#0D9488' });
            const editedRaw = applySvgEdits(payload, { width: 200, fillOverride: '#0D9488' });
            const raster = prepareSvgForRasterization(opt.svg, 200, 200);

            for (const candidate of [opt.svg, edited, editedRaw, raster]) {
                const doc = new DOMParser().parseFromString(candidate, 'text/html');
                expect(doc.querySelectorAll('[onload]').length).toBe(0);
                expect(doc.querySelectorAll('svg').length).toBe(1);
                expect(doc.querySelector('svg')?.getAttribute(attr)).toBe('><svg onload=alert(1)>');
            }
            expect(edited).toContain('width="200"');
            expect(edited).toContain('fill="#0D9488"');
            expect(raster).toContain('width="200"');
            expect(raster).toContain('height="200"');
            expect(raster).toContain('viewBox="0 0 100 100"');
        }

        // Also ensure single-quoted attr-like substrings inside double-quoted attrs never break out during rounding or fill/stroke edits
        const nestedQuotePayload =
            `<svg viewBox="0 0 100 100" id="a x='1.234' fill='red' onload='alert(1)'"><rect x="1.2345" width="10" height="10" fill="#111111"/></svg>`;
        const optNested = optimizeSvg(nestedQuotePayload, { precision: 2 });
        const editedNested = applySvgEdits(optNested.svg, { fillOverride: '#0D9488' });
        for (const candidate of [optNested.svg, editedNested]) {
            const doc = new DOMParser().parseFromString(candidate, 'text/html');
            expect(doc.querySelectorAll('[onload]').length).toBe(0);
            expect(doc.querySelector('svg')?.getAttribute('id')).toBe(
                "a x='1.234' fill='red' onload='alert(1)'"
            );
        }
        expect(optNested.svg).toContain('x="1.23"');
        expect(editedNested).toContain('fill="#0D9488"');
    });

    it('DEF-7d: preserves quoted > attributes during leaf compaction and spaces inside attribute values during whitespace collapse', () => {
        const leafPayload =
            '<svg viewBox="0 0 100 100"><rect id="></rect><svg onload=alert(1)>" width="10" height="10"></rect></svg>';
        const leafRes = optimizeSvg(leafPayload);
        expect(leafRes.valid).toBe(true);
        const leafDoc = new DOMParser().parseFromString(leafRes.svg, 'text/html');
        expect(leafDoc.querySelectorAll('[onload]').length).toBe(0);
        expect(leafDoc.querySelector('rect')?.getAttribute('id')).toBe('></rect><svg onload=alert(1)>');

        const spacesPayload =
            '<svg viewBox="0 0 100 100">\n  <rect   id=">   <"   width="10"   height="10"  />\n</svg>';
        const spacesRes = optimizeSvg(spacesPayload);
        expect(spacesRes.valid).toBe(true);
        const spacesDoc = new DOMParser().parseFromString(spacesRes.svg, 'text/html');
        expect(spacesDoc.querySelector('rect')?.getAttribute('id')).toBe('>   <');

        const spacesRawRes = optimizeSvg(spacesPayload, { sanitize: false });
        expect(spacesRawRes.svg).toContain('id=">   <"');
    });

    it('DEF-7e: handles self-closing <svg .../> cleanly in applySvgEdits without malformed / attribute insertion', () => {
        const selfClosing = '<svg width="100" height="100"/>';
        const edited = applySvgEdits(selfClosing, { width: 200 });
        expect(edited).not.toContain('/ viewBox');
        expect(edited).not.toContain('/ width');
        expect(edited).toMatch(/^<svg\b[^>]*\/>$/);
        expect(edited).toContain('width="200"');
        expect(edited).toContain('height="100"');
        expect(edited).toContain('viewBox="0 0 100 100"');
    });

    it('DEF-8a & DEF-8b: blocks unclosed <style> and namespaced <svg:style> CSS egress in BOTH sanitizeSvg and sanitizeSvgNodeFallback', () => {
        const unclosedStyle =
            '<svg viewBox="0 0 100 100"><style>@import url(https://evil.example/x.css); rect { background: url(https://evil.example/leak.png); }</svg>';
        const namespacedStyle =
            '<svg xmlns:svg="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><svg:style>@import url(https://evil.example/x.css); rect { background: url(https://evil.example/leak.png); }</svg:style><rect width="10" height="10"/></svg>';

        for (const fn of [sanitizeSvg, sanitizeSvgNodeFallback]) {
            const cleanUnclosed = fn(unclosedStyle);
            expect(cleanUnclosed.toLowerCase()).not.toContain('evil.example');
            expect(cleanUnclosed.toLowerCase()).not.toContain('@import');

            const cleanNamespaced = fn(namespacedStyle);
            expect(cleanNamespaced.toLowerCase()).not.toContain('evil.example');
            expect(cleanNamespaced.toLowerCase()).not.toContain('@import');
            expect(cleanNamespaced.toLowerCase()).toContain('rect');
        }

        // Also ensure `<style>` inside a quoted attribute value is NOT falsely treated as an unclosed <style> block
        const quotedStyleAttr =
            '<svg viewBox="0 0 100 100"><rect title="<style>literal" width="10" height="10"/></svg>';
        for (const fn of [sanitizeSvg, sanitizeSvgNodeFallback]) {
            const clean = fn(quotedStyleAttr);
            expect(clean.toLowerCase()).toContain('rect');
            expect(clean).toContain('width="10"');
        }
    });

    it('DEF-9a: guarantees strictly linear O(N) runtime (< 600ms) on repeated unclosed tags and comments across all APIs', () => {
        const unclosedOpen = `<svg xmlns="http://www.w3.org/2000/svg">${'<a '.repeat(4000)}`;
        const unclosedClose = `<svg xmlns="http://www.w3.org/2000/svg">${'</a '.repeat(4000)}`;
        const unclosedAttrQuote = `<svg xmlns="http://www.w3.org/2000/svg">${'<g id="x'.repeat(4000)}`;
        const unclosedScript = `<svg xmlns="http://www.w3.org/2000/svg">${'<script>'.repeat(4000)}`;
        const manyNormalComments = `<svg xmlns="http://www.w3.org/2000/svg">${'<!--a-->'.repeat(4000)}<rect width="10" height="10"/></svg>`;

        const fullApiCases = [
            { label: 'unclosedOpen', input: unclosedOpen },
            { label: 'unclosedClose', input: unclosedClose },
            { label: 'unclosedAttrQuote', input: unclosedAttrQuote },
            { label: 'unclosedScript', input: unclosedScript },
            { label: 'manyNormalComments', input: manyNormalComments },
        ];

        for (const { label, input } of fullApiCases) {
            const t0 = performance.now();
            const san = sanitizeSvg(input);
            const t1 = performance.now();
            expect(t1 - t0, `sanitizeSvg(${label})`).toBeLessThan(600);
            expect(san.toLowerCase()).not.toContain('<script');

            const t2 = performance.now();
            const nodeSan = sanitizeSvgNodeFallback(input);
            const t3 = performance.now();
            expect(t3 - t2, `sanitizeSvgNodeFallback(${label})`).toBeLessThan(600);
            expect(nodeSan.toLowerCase()).not.toContain('<script');

            const t4 = performance.now();
            const optRaw = optimizeSvg(input, { sanitize: false });
            const t5 = performance.now();
            expect(t5 - t4, `optimizeSvg(raw, ${label})`).toBeLessThan(600);
            expect(optRaw.valid).toBe(true);

            const t6 = performance.now();
            const optSan = optimizeSvg(input, { sanitize: true });
            const t7 = performance.now();
            expect(t7 - t6, `optimizeSvg(san, ${label})`).toBeLessThan(600);
            expect(optSan.valid).toBe(true);

            const t8 = performance.now();
            const edited = applySvgEdits(input, { width: 200, fillOverride: '#0D9488' });
            const t9 = performance.now();
            expect(t9 - t8, `applySvgEdits(${label})`).toBeLessThan(600);
            expect(edited).toContain('width="200"');

            const t10 = performance.now();
            const scoped = scopeSvgStylesForPreview(input);
            const t11 = performance.now();
            expect(t11 - t10, `scopeSvgStylesForPreview(${label})`).toBeLessThan(600);
            expect(scoped.toLowerCase()).not.toContain('<script');
        }

        // Also verify O(N) missing-closing-tag guards for <metadata> and <text> in our scanners
        const scannerOnlyCases = [
            { label: 'unclosedMeta', input: `<svg xmlns="http://www.w3.org/2000/svg">${'<metadata>'.repeat(4000)}` },
            { label: 'unclosedText', input: `<svg xmlns="http://www.w3.org/2000/svg">${'<text>'.repeat(4000)}` },
        ];
        for (const { label, input } of scannerOnlyCases) {
            const t0 = performance.now();
            sanitizeSvgNodeFallback(input);
            expect(performance.now() - t0, `sanitizeSvgNodeFallback(${label})`).toBeLessThan(600);

            const t1 = performance.now();
            const optRaw = optimizeSvg(input, { sanitize: false });
            expect(performance.now() - t1, `optimizeSvg(raw, ${label})`).toBeLessThan(600);
            expect(optRaw.valid).toBe(true);

            const t2 = performance.now();
            const edited = applySvgEdits(input, { width: 200 });
            expect(performance.now() - t2, `applySvgEdits(${label})`).toBeLessThan(600);
            expect(edited).toContain('width="200"');
        }
    });

    it('DEF-9b: blocks HTML5 abrupt comments (<!-->, <!--->, --!>) <style> & <svg:style> CSS egress across all 5 APIs in BOTH JSDOM and Pure-Node SSR', () => {
        const maliciousCss =
            '@import url(https://evil.example/x.css); rect { background: url(https://evil.example/leak.png); }';
        const commentPrefixes = [
            '<!-->',
            '<!--->',
            '<!-- x --!>',
            '<!---->',
            '<!----!>',
        ] as const;

        const payloads: string[] = [];
        for (const prefix of commentPrefixes) {
            payloads.push(
                `<svg viewBox="0 0 100 100">${prefix}<style>${maliciousCss}</style><rect width="10" height="10"/></svg>`,
                `<svg xmlns:svg="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${prefix}<svg:style>${maliciousCss}</svg:style><rect width="10" height="10"/></svg>`
            );
        }
        // Also test abrupt comment with trailing `-->`
        payloads.push(
            `<svg viewBox="0 0 100 100"><!--><style>${maliciousCss}</style>--><rect width="10" height="10"/></svg>`,
            `<svg xmlns:svg="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><!--><svg:style>${maliciousCss}</svg:style>--><rect width="10" height="10"/></svg>`
        );

        const assertSafe = (output: string, label: string) => {
            expect(output.toLowerCase(), label).not.toContain('evil.example');
            expect(output.toLowerCase(), label).not.toContain('@import');
            const doc = new DOMParser().parseFromString(output, 'text/html');
            const styles = Array.from(doc.querySelectorAll('style')).map((el) => el.textContent ?? '');
            for (const css of styles) {
                expect(css.toLowerCase(), `${label} live <style>`).not.toContain('evil.example');
                expect(css.toLowerCase(), `${label} live <style>`).not.toContain('@import');
            }
            expect(doc.querySelector('rect'), `${label} rect preserved`).not.toBeNull();
        };

        // 1. JSDOM + DOMPurify & direct sanitizeSvgNodeFallback across all 5 public APIs
        for (const payload of payloads) {
            assertSafe(sanitizeSvg(payload), 'JSDOM sanitizeSvg');
            assertSafe(sanitizeSvgNodeFallback(payload), 'Pure-Node sanitizeSvgNodeFallback');
            assertSafe(optimizeSvg(payload, { removeComments: true }).svg, 'JSDOM optimizeSvg(removeComments:true)');
            assertSafe(optimizeSvg(payload, { removeComments: false }).svg, 'JSDOM optimizeSvg(removeComments:false)');
            assertSafe(scopeSvgStylesForPreview(payload), 'JSDOM scopeSvgStylesForPreview');
            assertSafe(prepareSvgForRasterization(payload, 100, 100), 'JSDOM prepareSvgForRasterization');
        }

        // 2. Pure-Node SSR environment (window === undefined) across all 5 public APIs
        const savedWindow = globalThis.window;
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            for (const payload of payloads) {
                const s1 = sanitizeSvg(payload);
                const s2 = sanitizeSvgNodeFallback(payload);
                const s3 = optimizeSvg(payload, { removeComments: true }).svg;
                const s4 = optimizeSvg(payload, { removeComments: false }).svg;
                const s5 = scopeSvgStylesForPreview(payload);
                const s6 = prepareSvgForRasterization(payload, 100, 100);
                for (const candidate of [s1, s2, s3, s4, s5, s6]) {
                    expect(candidate.toLowerCase()).not.toContain('evil.example');
                    expect(candidate.toLowerCase()).not.toContain('@import');
                    expect(candidate.toLowerCase()).not.toContain('<style');
                    expect(candidate.toLowerCase()).toContain('rect');
                }
            }
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        // 3. Non-regression: `<!--!>` is NOT an abrupt close per HTML5 §13.2.5.45 (comment continues to `-->`),
        //    and valid safe `<style>` after normal/abrupt/bang comments is preserved & scoped cleanly.
        const notAbrupt =
            '<svg viewBox="0 0 100 100"><!--!><style>rect { fill: #0D9488; }</style>--><rect width="10" height="10"/></svg>';
        for (const fn of [sanitizeSvg, sanitizeSvgNodeFallback]) {
            const clean = fn(notAbrupt);
            expect(clean.toLowerCase()).not.toContain('<style');
            expect(clean.toLowerCase()).toContain('rect');
        }

        for (const prefix of ['<!-- normal -->', '<!-->', '<!--->', '<!-- x --!>']) {
            const validAfterComment = `<svg viewBox="0 0 100 100">${prefix}<style>rect { fill: #0D9488; }</style><rect width="10" height="10"/></svg>`;
            for (const fn of [sanitizeSvg, sanitizeSvgNodeFallback]) {
                const clean = fn(validAfterComment);
                expect(clean.toLowerCase()).toContain('#0d9488');
            }
            const scoped = scopeSvgStylesForPreview(validAfterComment);
            expect(scoped).toContain('[data-svg-preview-scope="ri88-svg"] rect{fill:#0D9488}');
        }
    });

    it('DEF-10: strips comments & XML/DOCTYPE quote-aware when sanitize: false without attribute breakout while preserving CDATA and quoted values', () => {
        const breakoutPayloads = [
            `<svg viewBox="0 0 100 100"><g id="<!--"><rect title='-->"><svg onload=alert(1)>' width="10" height="10"/></g></svg>`,
            `<svg viewBox="0 0 100 100"><g id="<!--"><rect title="-->&quot;><svg onload=alert(1)>" width="10" height="10"/></g></svg>`,
            `<svg viewBox="0 0 100 100"><g id="<?xml"><rect title='?>"><svg onload=alert(1)>' width="10" height="10"/></g></svg>`,
            `<svg viewBox="0 0 100 100"><g id="<!DOCTYPE"><rect title='>"><svg onload=alert(1)>' width="10" height="10"/></g></svg>`,
        ];

        for (const payload of breakoutPayloads) {
            // Confirm input itself has 0 [onload] elements
            const inputDoc = new DOMParser().parseFromString(payload, 'text/html');
            expect(inputDoc.querySelectorAll('[onload]').length).toBe(0);

            const res = optimizeSvg(payload, {
                sanitize: false,
                removeComments: true,
                removeXmlDeclaration: true,
            });
            expect(res.valid).toBe(true);

            const outDoc = new DOMParser().parseFromString(res.svg, 'text/html');
            expect(outDoc.querySelectorAll('[onload]').length).toBe(0);
            expect(outDoc.querySelectorAll('svg').length).toBe(1);
            expect(outDoc.querySelector('rect')).not.toBeNull();
        }

        // Real comments outside quotes (including abrupt & bang forms) are removed,
        // while comments inside <![CDATA[...]]> and quoted attributes are preserved.
        const mixedSvg =
            '<?xml version="1.0"?><!DOCTYPE svg><svg viewBox="0 0 100 100"><!--><!--><!---><!-- note --!><!-- standard --><!----><!----!><g aria-label="<!-- keep-attr -->"><rect width="10" height="10"/><desc><![CDATA[<!-- keep-cdata -->]]></desc></g></svg>';
        const res = optimizeSvg(mixedSvg, {
            sanitize: false,
            removeComments: true,
            removeXmlDeclaration: true,
            removeTitleDesc: false,
        });
        expect(res.valid).toBe(true);
        expect(res.svg).not.toContain('<?xml');
        expect(res.svg).not.toContain('<!DOCTYPE');
        expect(res.svg).not.toContain('<!-- note --!>');
        expect(res.svg).not.toContain('<!-- standard -->');
        expect(res.svg).not.toContain('<!-->');
        expect(res.svg).not.toContain('<!--->');
        expect(res.svg).toContain('aria-label="<!-- keep-attr -->"');
        expect(res.svg).toContain('<![CDATA[<!-- keep-cdata -->]]>');
    });

    it('Iteration 5 O(N) DoS/ReDoS suite: executes strictly linearly (< 600ms) on url(, distinct inkscape:*, space runs, long integer runs, and repeated PI/CDATA/DOCTYPE floods', () => {
        const runPureNode = <T>(fn: () => T): T => {
            const savedWindow = globalThis.window;
            try {
                Object.defineProperty(globalThis, 'window', {
                    value: undefined,
                    configurable: true,
                    writable: true,
                });
                return fn();
            } finally {
                Object.defineProperty(globalThis, 'window', {
                    value: savedWindow,
                    configurable: true,
                    writable: true,
                });
            }
        };

        // P1: unclosed url( floods in paint attribute and <style>, plus CSS /* floods
        const urlFillFlood = `<svg xmlns="http://www.w3.org/2000/svg"><rect fill="${'url('.repeat(16000)}" width="10" height="10"/></svg>`;
        const urlStyleFlood = `<svg xmlns="http://www.w3.org/2000/svg"><style>rect{fill:${'url('.repeat(16000)}}</style><rect width="10" height="10"/></svg>`;
        const cssCommentFlood = `<svg xmlns="http://www.w3.org/2000/svg"><style>${'/*'.repeat(16000)}</style><rect width="10" height="10"/></svg>`;

        for (const [label, payload] of [
            ['urlFillFlood', urlFillFlood],
            ['urlStyleFlood', urlStyleFlood],
            ['cssCommentFlood', cssCommentFlood],
        ] as const) {
            const t0 = performance.now();
            const sanJsdom = sanitizeSvg(payload);
            expect(performance.now() - t0, `JSDOM sanitizeSvg(${label})`).toBeLessThan(600);
            expect(sanJsdom.toLowerCase()).toContain('rect');

            const t1 = performance.now();
            const sanNode = sanitizeSvgNodeFallback(payload);
            expect(performance.now() - t1, `sanitizeSvgNodeFallback(${label})`).toBeLessThan(600);
            expect(sanNode.toLowerCase()).toContain('rect');

            const t2 = performance.now();
            const optJsdom = optimizeSvg(payload);
            expect(performance.now() - t2, `JSDOM optimizeSvg(${label})`).toBeLessThan(600);
            expect(optJsdom.valid).toBe(true);

            runPureNode(() => {
                const t3 = performance.now();
                const sanPure = sanitizeSvg(payload);
                expect(performance.now() - t3, `Pure-Node sanitizeSvg(${label})`).toBeLessThan(600);
                expect(sanPure.toLowerCase()).toContain('rect');

                const t4 = performance.now();
                const optPure = optimizeSvg(payload);
                expect(performance.now() - t4, `Pure-Node optimizeSvg(${label})`).toBeLessThan(600);
                expect(optPure.valid).toBe(true);
            });
        }

        // P2: 4,000 distinct unclosed <inkscape:a{i}></x> tags
        const distinctInkscape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${Array.from(
            { length: 4000 },
            (_, k) => `<inkscape:a${k}></x>`
        ).join('')}<rect width="10" height="10"/></svg>`;
        const tRawInk = performance.now();
        const resRawInk = optimizeSvg(distinctInkscape, { sanitize: false });
        expect(
            performance.now() - tRawInk,
            'optimizeSvg(distinctInkscape, sanitize=false)'
        ).toBeLessThan(600);
        expect(resRawInk.valid).toBe(true);

        runPureNode(() => {
            const tPureInk = performance.now();
            const resPureInk = optimizeSvg(distinctInkscape, { sanitize: true });
            expect(
                performance.now() - tPureInk,
                'Pure-Node optimizeSvg(distinctInkscape, sanitize=true)'
            ).toBeLessThan(600);
            expect(resPureInk.valid).toBe(true);
        });

        // Contention-safe bound (< 600ms vs >2,100ms quadratic regression) for JSDOM parse5 recovery under parallel Vitest workers
        const tJsdomInk = performance.now();
        const resJsdomInk = optimizeSvg(distinctInkscape, { sanitize: true });
        expect(
            performance.now() - tJsdomInk,
            'JSDOM optimizeSvg(distinctInkscape, sanitize=true)'
        ).toBeLessThan(600);
        expect(resJsdomInk.valid).toBe(true);

        // P3 + P5: 32,000-space text nodes (with & without <text>) and 32,000-space quoted attrs
        const spaceText = `<svg xmlns="http://www.w3.org/2000/svg"><g>a${' '.repeat(32000)}b</g></svg>`;
        const spaceTextWithSentinel = `<svg xmlns="http://www.w3.org/2000/svg"><g>a${' '.repeat(32000)}<text>x</text>${' '.repeat(32000)}b</g></svg>`;
        const spaceAttrPaired = `<svg xmlns="http://www.w3.org/2000/svg"><rect id="${' '.repeat(32000)}"></rect></svg>`;
        const spaceAttrSelfClose = `<svg xmlns="http://www.w3.org/2000/svg"><rect id="${' '.repeat(32000)}"/></svg>`;
        for (const [label, payload] of [
            ['spaceText', spaceText],
            ['spaceTextWithSentinel', spaceTextWithSentinel],
            ['spaceAttrPaired', spaceAttrPaired],
            ['spaceAttrSelfClose', spaceAttrSelfClose],
        ] as const) {
            for (const sanitize of [true, false]) {
                const t0 = performance.now();
                const res = optimizeSvg(payload, { sanitize });
                expect(
                    performance.now() - t0,
                    `optimizeSvg(${label}, sanitize=${String(sanitize)})`
                ).toBeLessThan(600);
                expect(res.valid).toBe(true);
            }
        }

        // P4: 32,000-digit integer runs in <path d> and <polygon points>
        const longPathDigits = `<svg xmlns="http://www.w3.org/2000/svg"><path d="M ${'1'.repeat(32000)}"/></svg>`;
        const longPointsDigits = `<svg xmlns="http://www.w3.org/2000/svg"><polygon points="${'1'.repeat(32000)}"/></svg>`;
        for (const [label, payload] of [
            ['longPathDigits', longPathDigits],
            ['longPointsDigits', longPointsDigits],
        ] as const) {
            const t0 = performance.now();
            const res = optimizeSvg(payload);
            expect(performance.now() - t0, `optimizeSvg(${label})`).toBeLessThan(600);
            expect(res.valid).toBe(true);
            expect(res.svg).toContain('1'.repeat(32000));
        }

        // P6 + S3 + S4: 8,000 repeated bogus PIs, CDATA bogus comments, and malformed DOCTYPE subsets
        const repeatPayloads = [
            ['piSpace', `<svg viewBox="0 0 100 100">${'<? >'.repeat(8000)}<rect width="10" height="10"/></svg>`],
            ['piAlpha', `<svg viewBox="0 0 100 100">${'<?a>'.repeat(8000)}<rect width="10" height="10"/></svg>`],
            ['cdataBogus', `<svg viewBox="0 0 100 100">${'<![CDATA[>'.repeat(8000)}<rect width="10" height="10"/></svg>`],
            ['doctypeBracketGt', `<svg viewBox="0 0 100 100">${'<!DOCTYPE svg [>'.repeat(8000)}<rect width="10" height="10"/></svg>`],
            ['doctypeBracketUnclosed', `<svg viewBox="0 0 100 100">${'<!DOCTYPE svg ['.repeat(8000)}<rect width="10" height="10"/></svg>`],
        ] as const;

        for (const [label, payload] of repeatPayloads) {
            const t0 = performance.now();
            sanitizeSvgNodeFallback(payload);
            expect(performance.now() - t0, `sanitizeSvgNodeFallback(${label})`).toBeLessThan(600);

            const t1 = performance.now();
            const optRaw = optimizeSvg(payload, { sanitize: false });
            expect(performance.now() - t1, `optimizeSvg(raw, ${label})`).toBeLessThan(600);
            expect(optRaw.valid).toBe(true);
        }
    });

    it('DEF-11: blocks HTML5 named-entity obfuscated external url() on URL_PAINT_ATTRS in Pure-Node SSR across all 5 APIs', () => {
        const payloads = [
            '<svg viewBox="0 0 100 100"><defs><linearGradient id="grad1"><stop offset="0%" stop-color="#0D9488"/></linearGradient></defs><rect fill="url&lpar;&sol;&sol;evil.example&sol;a.svg#g&rpar;" width="10" height="10"/><circle r="5" fill="url(#grad1)"/></svg>',
            '<svg viewBox="0 0 100 100"><defs><linearGradient id="grad1"><stop offset="0%" stop-color="#0D9488"/></linearGradient></defs><rect filter="url&lpar;&bsol;68 ttps&bsol;3a &sol;&sol;evil.example&sol;f.svg#f&rpar;" width="10" height="10"/><circle r="5" fill="url(#grad1)"/></svg>',
            '<svg viewBox="0 0 100 100"><defs><linearGradient id="grad1"><stop offset="0%" stop-color="#0D9488"/></linearGradient></defs><rect clip-path="url&lpar;evil.svg#c&rpar;" width="10" height="10"/><circle r="5" fill="url(#grad1)"/></svg>',
            '<svg viewBox="0 0 100 100"><defs><linearGradient id="grad1"><stop offset="0%" stop-color="#0D9488"/></linearGradient></defs><rect mask="url&LeftParenthesis;evil.svg#m&RightParenthesis;" width="10" height="10"/><circle r="5" fill="url(#grad1)"/></svg>',
        ];

        const savedWindow = globalThis.window;
        const outputs: string[] = [];
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            for (const payload of payloads) {
                outputs.push(
                    sanitizeSvg(payload),
                    sanitizeSvgNodeFallback(payload),
                    optimizeSvg(payload).svg,
                    scopeSvgStylesForPreview(payload),
                    prepareSvgForRasterization(payload, 100, 100)
                );
            }
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of outputs) {
            expect(out.toLowerCase()).not.toContain('evil.example');
            expect(out.toLowerCase()).not.toContain('evil.svg');
            expect(out).toContain('url(#grad1)');
            const doc = new DOMParser().parseFromString(out, 'text/html');
            const rect = doc.querySelector('rect');
            expect(rect).not.toBeNull();
            expect(rect?.getAttribute('fill')).toBeNull();
            expect(rect?.getAttribute('filter')).toBeNull();
            expect(rect?.getAttribute('clip-path')).toBeNull();
            expect(rect?.getAttribute('mask')).toBeNull();
        }
    });

    it('DEF-12: enforces explicit SVG + SVG-Filter allowlist and strips external egress attributes in Pure-Node SSR across all 5 APIs', () => {
        const dirty = `<svg viewBox="0 0 100 100" xml:base="https://evil.example/">
            <defs>
                <filter id="blur1"><feGaussianBlur stdDeviation="2"/></filter>
                <linearGradient id="g1"><stop offset="0%" stop-color="#0D9488"/></linearGradient>
            </defs>
            <img srcset="https://evil.example/leak.png 1x">
            <table background="https://evil.example/leak.png"><tr><td>x</td></tr></table>
            <picture><source srcset="https://evil.example/leak.png"></picture>
            <a href="#ok" ping="https://evil.example/track"><use href="#icon1"/><rect width="10" height="10" fill="url(#g1)" filter="url(#blur1)"/></a>
        </svg>`;

        const savedWindow = globalThis.window;
        const outputs: string[] = [];
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            outputs.push(
                sanitizeSvg(dirty),
                sanitizeSvgNodeFallback(dirty),
                optimizeSvg(dirty).svg,
                scopeSvgStylesForPreview(dirty),
                prepareSvgForRasterization(dirty, 100, 100)
            );
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of outputs) {
            expect(out.toLowerCase()).not.toContain('evil.example');
            expect(out.toLowerCase()).not.toContain('srcset');
            expect(out.toLowerCase()).not.toContain('xml:base');
            expect(out.toLowerCase()).not.toContain('ping=');

            const doc = new DOMParser().parseFromString(out, 'text/html');
            expect(doc.querySelectorAll('img, table, tr, td, picture, source').length).toBe(0);
            expect(doc.querySelector('filter')).not.toBeNull();
            expect(doc.querySelector('feGaussianBlur, fegaussianblur')).not.toBeNull();
            expect(doc.querySelector('linearGradient, lineargradient')).not.toBeNull();
            expect(doc.querySelector('use')?.getAttribute('href')).toBe('#icon1');
            expect(doc.querySelector('a')?.getAttribute('href')).toBe('#ok');
            expect(doc.querySelector('a')?.getAttribute('ping')).toBeNull();
        }
    });

    it('DEF-13: handles leading unclosed <![CDATA[> bogus comments without bypassing preview CSS scoping or DOCTYPE/ENTITY stripping in Pure-Node SSR', () => {
        const cssEscapePayload =
            '<![CDATA[><svg viewBox="0 0 100 100"><style>body { display: none; }</style><rect width="10" height="10"/></svg>';
        const cssEscapeWithLaterCdata =
            '<![CDATA[><svg viewBox="0 0 100 100"><style>body { display: none; }</style><desc><![CDATA[safe]]></desc><rect width="10" height="10"/></svg>';
        const xxePayload =
            '<![CDATA[><svg viewBox="0 0 100 100"><!DOCTYPE svg [ <!ENTITY xxe SYSTEM "https://evil.example/xxe"> ]><rect width="10" height="10"/></svg>';

        const savedWindow = globalThis.window;
        let scoped1 = '';
        let scoped2 = '';
        let sanXxe = '';
        let optXxe = '';
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            scoped1 = scopeSvgStylesForPreview(cssEscapePayload);
            scoped2 = scopeSvgStylesForPreview(cssEscapeWithLaterCdata);
            sanXxe = sanitizeSvg(xxePayload);
            optXxe = optimizeSvg(xxePayload).svg;
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const scoped of [scoped1, scoped2]) {
            expect(scoped).toContain('[data-svg-preview-scope="ri88-svg"] body{display:none}');
            const doc = new DOMParser().parseFromString(scoped, 'text/html');
            const styleText = doc.querySelector('style')?.textContent ?? '';
            expect(styleText).toContain('[data-svg-preview-scope="ri88-svg"] body');
            expect(styleText.startsWith('body')).toBe(false);
        }

        for (const cleanXxe of [sanXxe, optXxe]) {
            expect(cleanXxe.toLowerCase()).not.toContain('evil.example');
            expect(cleanXxe.toLowerCase()).not.toContain('doctype');
            expect(cleanXxe.toLowerCase()).not.toContain('entity');
            expect(cleanXxe.toLowerCase()).toContain('<rect');
        }
    });

    it('DEF-14: prevents bogus PI <?foo> and unclosed <!DOCTYPE svg [> attribute breakout when sanitize: false in BOTH JSDOM and Pure-Node while still stripping valid DTD subsets', () => {
        const breakoutPayloads = [
            `<svg viewBox="0 0 100 100"><?foo><rect id='?>"><svg onload=alert(1)>' width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><!DOCTYPE svg [><text>"</text><rect id="a]><svg onload=alert(1)>" width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><!DOCTYPE svg "><rect id='"><svg onload=alert(1)>' width="10" height="10"/></svg>`,
        ];
        const validDtdSvg =
            '<!DOCTYPE svg [ <!ENTITY x "]>"> ]><svg viewBox="0 0 100 100"><rect width="10" height="10"/></svg>';

        const verifyOutputs = (outputs: string[], validDtdOut: string) => {
            for (const out of outputs) {
                const doc = new DOMParser().parseFromString(out, 'text/html');
                expect(doc.querySelectorAll('[onload]').length).toBe(0);
                expect(doc.querySelector('rect')).not.toBeNull();
            }
            expect(validDtdOut).not.toContain('DOCTYPE');
            expect(validDtdOut).not.toContain('ENTITY');
            expect(validDtdOut).toContain('<svg');
            expect(validDtdOut).toContain('<rect');
        };

        // 1. JSDOM
        const jsdomOutputs = breakoutPayloads.map(
            (p) => optimizeSvg(p, { sanitize: false, removeXmlDeclaration: true }).svg
        );
        const jsdomValidDtd = optimizeSvg(validDtdSvg, {
            sanitize: false,
            removeXmlDeclaration: true,
        }).svg;
        verifyOutputs(jsdomOutputs, jsdomValidDtd);

        // 2. Pure-Node SSR (window === undefined)
        const savedWindow = globalThis.window;
        let pureOutputs: string[] = [];
        let pureValidDtd = '';
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            pureOutputs = breakoutPayloads.map(
                (p) => optimizeSvg(p, { sanitize: false, removeXmlDeclaration: true }).svg
            );
            pureValidDtd = optimizeSvg(validDtdSvg, {
                sanitize: false,
                removeXmlDeclaration: true,
            }).svg;
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }
        verifyOutputs(pureOutputs, pureValidDtd);
    });

    it('DEF-15a & DEF-15b: executes strictly linearly (< 600ms) on repeated orphan forbidden opening tags and JSDOM bogus-comment/DTD floods', () => {
        const runPureNode = <T>(fn: () => T): T => {
            const savedWindow = globalThis.window;
            try {
                Object.defineProperty(globalThis, 'window', {
                    value: undefined,
                    configurable: true,
                    writable: true,
                });
                return fn();
            } finally {
                Object.defineProperty(globalThis, 'window', {
                    value: savedWindow,
                    configurable: true,
                    writable: true,
                });
            }
        };

        // DEF-15a: repeated unclosed forbidden opening tags (`<script `, `<iframe `, `<animate `, `<font `)
        const forbiddenFloods = [
            ['script', `<svg xmlns="http://www.w3.org/2000/svg">${'<script '.repeat(4000)}></svg>`],
            ['iframe', `<svg xmlns="http://www.w3.org/2000/svg">${'<iframe '.repeat(4000)}></svg>`],
            ['animate', `<svg xmlns="http://www.w3.org/2000/svg">${'<animate '.repeat(4000)}></svg>`],
            ['font', `<svg xmlns="http://www.w3.org/2000/svg">${'<font '.repeat(4000)}></svg>`],
        ] as const;

        for (const [label, payload] of forbiddenFloods) {
            for (const [apiLabel, runner] of [
                ['JSDOM sanitizeSvg', () => sanitizeSvg(payload)],
                ['sanitizeSvgNodeFallback', () => sanitizeSvgNodeFallback(payload)],
                ['JSDOM optimizeSvg(san:T)', () => optimizeSvg(payload, { sanitize: true }).svg],
                ['JSDOM scopeSvgStylesForPreview', () => scopeSvgStylesForPreview(payload)],
            ] as const) {
                const t0 = performance.now();
                const out = runner();
                expect(performance.now() - t0, `${apiLabel}(${label})`).toBeLessThan(600);
                expect(out.toLowerCase()).not.toContain(`<${label}`);
            }

            runPureNode(() => {
                for (const [apiLabel, runner] of [
                    ['Pure-Node sanitizeSvg', () => sanitizeSvg(payload)],
                    ['Pure-Node optimizeSvg(san:T)', () => optimizeSvg(payload, { sanitize: true }).svg],
                    ['Pure-Node scopeSvgStylesForPreview', () => scopeSvgStylesForPreview(payload)],
                ] as const) {
                    const t0 = performance.now();
                    const out = runner();
                    expect(performance.now() - t0, `${apiLabel}(${label})`).toBeLessThan(600);
                    expect(out.toLowerCase()).not.toContain(`<${label}`);
                }
            });
        }

        // DEF-15b: JSDOM + DOMPurify bogus-comment & malformed DTD floods stripped pre-DOMPurify in O(N)
        const bogusFloods = [
            ['piSpace', `${'<? >'.repeat(8000)}<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>`],
            ['piAlpha', `${'<?a>'.repeat(8000)}<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>`],
            ['cdataBogus', `${'<![CDATA[>'.repeat(8000)}<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>`],
            ['bangFoo', `${'<!foo>'.repeat(8000)}<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>`],
            [
                'malformedDtdFlood',
                `<!DOCTYPE svg [${'<!ENTITY a "1"><!--c--><?p?>%e;'.repeat(2000)}<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>`,
            ],
        ] as const;

        for (const [label, payload] of bogusFloods) {
            const t0 = performance.now();
            const san = sanitizeSvg(payload);
            expect(performance.now() - t0, `JSDOM sanitizeSvg(${label})`).toBeLessThan(600);
            expect(san.toLowerCase()).toContain('rect');

            const t1 = performance.now();
            const opt = optimizeSvg(payload, { sanitize: true });
            expect(performance.now() - t1, `JSDOM optimizeSvg(san:T, ${label})`).toBeLessThan(600);
            expect(opt.valid).toBe(true);
            expect(opt.svg.toLowerCase()).toContain('rect');
        }
    });

    it('DEF-19 (REV6-2): converges pre-DOMPurify in O(N) (< 600ms) across all 7 coalesced bogus-comment and comment vectors in JSDOM + DOMPurify', () => {
        const coalescedVectors = [
            ['commentBangFoo', '<<!---->!foo>'],
            ['commentPiAlpha', '<<!---->?a>'],
            ['commentCdata', '<<!---->![CDATA[>'],
            ['scriptPiSpace', '<<script></script>? >'],
            ['scriptBangFoo', '<<script></script>!foo>'],
            ['scriptCdata', '<<script></script>![CDATA[>'],
            ['scriptHtmlComment', '<<script></script>!--x-->'],
        ] as const;

        for (const [label, chunk] of coalescedVectors) {
            const payload = `${chunk.repeat(4000)}<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10"/></svg>`;

            const t0 = performance.now();
            const san = sanitizeSvg(payload);
            expect(performance.now() - t0, `JSDOM sanitizeSvg(${label})`).toBeLessThan(600);
            expect(san.toLowerCase()).toContain('<rect');
            expect(san.toLowerCase()).not.toContain('<script');

            const t1 = performance.now();
            const opt = optimizeSvg(payload, { sanitize: true });
            expect(performance.now() - t1, `JSDOM optimizeSvg(san:T, ${label})`).toBeLessThan(600);
            expect(opt.valid).toBe(true);
            expect(opt.svg.toLowerCase()).toContain('<rect');

            const t2 = performance.now();
            const scoped = scopeSvgStylesForPreview(payload);
            expect(performance.now() - t2, `JSDOM scopeSvgStylesForPreview(${label})`).toBeLessThan(600);
            expect(scoped.toLowerCase()).toContain('<rect');

            const t3 = performance.now();
            const raster = prepareSvgForRasterization(payload, 100, 100);
            expect(performance.now() - t3, `JSDOM prepareSvgForRasterization(${label})`).toBeLessThan(600);
            expect(raster.toLowerCase()).toContain('<rect');
        }
    });

    it('DEF-15 (REV5-2): blocks HTML-entity semicolon-split CSS url()/expression() bypasses across inline style, <style>, @media, @keyframes, and double-encoded JSDOM across all 5 APIs', () => {
        const payloads = [
            `<svg viewBox="0 0 100 100"><rect style="background:url&lpar;https:/&sol;u:p@evil.example/leak.png);color:red" width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><rect style="fill:url&lpar;;https:/&sol;;a:b@evil.example/leak.svg#g)" width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><rect style="fill:url&/**/lpar;https:/&/**/sol;u:p@evil.example/leak.png)" width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><rect style="width:expression&lpar;a:alert(1))" width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><style>rect{background:url&lpar;https:/&sol;u:p@evil.example/leak.png)}</style><rect width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><style>rect{fill:url&/**/lpar;https:/&/**/sol;u:p@evil.example/leak.png)}</style><rect width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><style>@media all{rect{background:url&lpar;https:/&sol;u:p@evil.example/leak.png)}}</style><rect width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><style>@keyframes k{from{background:url&lpar;https:/&sol;u:p@evil.example/leak.png)}}</style><rect width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><rect style="background:url&amp;lpar;https:/&amp;sol;u:p@evil.example/leak.png)" width="10" height="10"/></svg>`,
        ];

        const runAll5 = (payload: string) => [
            sanitizeSvg(payload),
            sanitizeSvgNodeFallback(payload),
            optimizeSvg(payload).svg,
            scopeSvgStylesForPreview(payload),
            prepareSvgForRasterization(payload, 100, 100),
        ];

        const assertClean = (outs: string[], mode: string) => {
            for (const out of outs) {
                const lower = out.toLowerCase();
                expect(lower, mode).not.toContain('evil.example');
                expect(lower, mode).not.toContain('expression(');
                expect(lower, mode).not.toContain('expression&lpar');
                const doc = new DOMParser().parseFromString(out, 'text/html');
                const rect = doc.querySelector('rect');
                expect(rect, mode).not.toBeNull();
                const styleAttr = (rect?.getAttribute('style') ?? '').toLowerCase();
                expect(styleAttr, `${mode} DOM style attr`).not.toContain('evil.example');
                expect(styleAttr, `${mode} DOM style attr`).not.toContain('expression(');
                const styleText = Array.from(doc.querySelectorAll('style'))
                    .map((el) => el.textContent ?? '')
                    .join('\n')
                    .toLowerCase();
                expect(styleText, `${mode} DOM <style>`).not.toContain('evil.example');
                expect(styleText, `${mode} DOM <style>`).not.toContain('expression(');
            }
        };

        // 1. JSDOM + DOMPurify
        for (const payload of payloads) {
            assertClean(runAll5(payload), 'JSDOM');
        }

        // 2. Pure-Node SSR
        const savedWindow = globalThis.window;
        const pureOutputs: string[] = [];
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            for (const payload of payloads) {
                pureOutputs.push(...runAll5(payload));
            }
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }
        assertClean(pureOutputs, 'Pure-Node SSR');
    });

    it('REV2-1: strips external url() on color-profile, marker, mask-image, and background-image in BOTH JSDOM and Pure-Node SSR while preserving local marker="url(#arrow)"', () => {
        const dirty = `<svg viewBox="0 0 100 100">
            <defs><marker id="arrow" markerWidth="6" markerHeight="6"><path d="M0 0 L6 3 L0 6 Z"/></marker></defs>
            <path id="bad1" d="M0 0 L10 10" color-profile="url(https://evil.example/x.svg#id)"/>
            <path id="bad2" d="M0 0 L10 10" marker="url(https://evil.example/x.svg#id)"/>
            <path id="bad3" d="M0 0 L10 10" mask-image="url(https://evil.example/x.svg#id)"/>
            <path id="bad4" d="M0 0 L10 10" background-image="url(https://evil.example/x.svg#id)"/>
            <path id="good" d="M0 0 L10 10" marker="url(#arrow)"/>
        </svg>`;

        const jsdomOut = sanitizeSvg(dirty);
        expect(jsdomOut.toLowerCase()).not.toContain('evil.example');

        const savedWindow = globalThis.window;
        let pureOut = '';
        let fallbackOut = '';
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            pureOut = sanitizeSvg(dirty);
            fallbackOut = sanitizeSvgNodeFallback(dirty);
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of [pureOut, fallbackOut]) {
            expect(out.toLowerCase()).not.toContain('evil.example');
            expect(out).toContain('marker="url(#arrow)"');
        }
        // Verify local marker="url(#arrow)" preserved in JSDOM as well
        expect(jsdomOut).toContain('marker="url(#arrow)"');
    });

    it('DEF-16: strips custom XML namespace XLink attributes (xmlns:x, x:href, x:actuate, x:show) in BOTH Pure-Node SSR and JSDOM while preserving standard xlink:href="#id"', () => {
        const dirty = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:x="http://www.w3.org/1999/xlink" viewBox="0 0 100 100">
            <image x:href="https://evil.example/leak.png" width="10" height="10"/>
            <use x:href="https://evil.example/a.svg#x"/>
            <a x:href="javascript:alert(1)" x:actuate="onLoad" x:show="embed"><rect width="10" height="10"/></a>
            <use xlink:href="#safe-icon"/>
        </svg>`;

        const jsdomOuts = [
            sanitizeSvg(dirty),
            optimizeSvg(dirty).svg,
            scopeSvgStylesForPreview(dirty),
            prepareSvgForRasterization(dirty, 100, 100),
        ];

        const savedWindow = globalThis.window;
        let pureOuts: string[] = [];
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            pureOuts = [
                sanitizeSvg(dirty),
                sanitizeSvgNodeFallback(dirty),
                optimizeSvg(dirty).svg,
                scopeSvgStylesForPreview(dirty),
                prepareSvgForRasterization(dirty, 100, 100),
            ];
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of [...jsdomOuts, ...pureOuts]) {
            const lower = out.toLowerCase();
            expect(lower).not.toContain('evil.example');
            expect(lower).not.toContain('javascript:');
            expect(lower).not.toContain('x:href');
            expect(lower).not.toContain('x:actuate');
            expect(lower).not.toContain('x:show');
            expect(lower).not.toContain('xmlns:x=');
            expect(out).toContain('#safe-icon');
        }
    });

    it('DEF-17 (REV2-2/REV5-3): prevents scanDtdInternalSubset() comment & quoted <!ENTITY> attribute breakout when sanitize: false in BOTH JSDOM and Pure-Node while still stripping valid prolog DTDs', () => {
        const breakoutPayloads = [
            `<!DOCTYPE svg [ <!-- ><svg><rect id="--> ]><svg onload=alert(1)>" width="10" height="10"/></svg>`,
            `<svg viewBox="0 0 100 100"><!DOCTYPE svg [ <!ENTITY x "><rect id='"> ]><svg onload=alert(1)>' width="10" height="10"/></svg>`,
            `<!DOCTYPE svg [ <!ENTITY x "><rect id='"> ]><svg onload=alert(1)>' width="10" height="10"/></svg>`,
        ];
        const validDtd =
            '<!DOCTYPE svg [ <!-- valid --> <!ENTITY x "]>"> ]><svg viewBox="0 0 100 100"><rect width="10" height="10"/></svg>';

        const verify = (outs: string[], validOut: string) => {
            for (const out of outs) {
                const doc = new DOMParser().parseFromString(out, 'text/html');
                expect(doc.querySelectorAll('[onload]').length).toBe(0);
                expect(doc.querySelector('rect')).not.toBeNull();
            }
            expect(validOut).not.toContain('DOCTYPE');
            expect(validOut).not.toContain('ENTITY');
            expect(validOut).not.toContain('<!-- valid -->');
            expect(validOut).toContain('<rect');
        };

        verify(
            breakoutPayloads.map(
                (p) => optimizeSvg(p, { sanitize: false, removeXmlDeclaration: true }).svg
            ),
            optimizeSvg(validDtd, { sanitize: false, removeXmlDeclaration: true }).svg
        );

        const savedWindow = globalThis.window;
        let pureOuts: string[] = [];
        let pureValid = '';
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            pureOuts = breakoutPayloads.map(
                (p) => optimizeSvg(p, { sanitize: false, removeXmlDeclaration: true }).svg
            );
            pureValid = optimizeSvg(validDtd, { sanitize: false, removeXmlDeclaration: true }).svg;
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }
        verify(pureOuts, pureValid);
    });

    it('DEF-18: blocks preview CSS isolation escape via pre-prefixed scope selectors and leading combinators while scoping normal selectors cleanly', () => {
        const maliciousCssSvg = `<svg viewBox="0 0 100 100">
            <style>
                [data-svg-preview-scope="ri88-svg"] ~ .host-secret { display: none; }
                [data-svg-preview-scope="ri88-svg"] + .host-secret { opacity: 0; }
                [data-svg-preview-scope="ri88-svg"] { position: fixed; inset: 0; }
                ~ .host-secret { visibility: hidden; }
                rect { fill: #0D9488; }
            </style>
            <rect width="10" height="10"/>
        </svg>`;

        const checkScoped = (scoped: string) => {
            expect(scoped).toContain('[data-svg-preview-scope="ri88-svg"] rect{fill:#0D9488}');
            expect(scoped).not.toContain('host-secret');
            expect(scoped).not.toContain('position:fixed');

            const host = document.createElement('div');
            host.innerHTML = `<div id="preview" data-svg-preview-scope="ri88-svg">${scoped}</div><div id="outside" class="host-secret">Host UI</div>`;
            const styleText = host.querySelector('style')?.textContent ?? '';
            const selectorList = Array.from(styleText.matchAll(/([^{}]+)\{/g)).map((m) =>
                m[1].trim()
            );
            expect(selectorList.length).toBeGreaterThan(0);
            for (const sel of selectorList) {
                const matched = Array.from(host.querySelectorAll(sel));
                expect(matched).not.toContain(host.querySelector('#outside'));
                expect(matched).not.toContain(host.querySelector('#preview'));
            }
        };

        checkScoped(scopeSvgStylesForPreview(maliciousCssSvg));

        const savedWindow = globalThis.window;
        let pureScoped = '';
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            pureScoped = scopeSvgStylesForPreview(maliciousCssSvg);
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }
        checkScoped(pureScoped);
    });

    it('REV2-3: uses prototype-safe HTML5 entity lookup so &constructor; and &toString; fail closed instead of resolving to Object.prototype functions', () => {
        const protoPayload = `<svg viewBox="0 0 100 100">
            <a id="a1" href="https://example.com?a=&constructor;"><rect width="10" height="10"/></a>
            <a id="a2" href="https://example.com?a=&toString;"><rect width="10" height="10"/></a>
            <rect id="r1" fill="&constructor;" width="10" height="10"/>
            <rect id="r2" fill="&toString;" width="10" height="10"/>
        </svg>`;

        const savedWindow = globalThis.window;
        let pureOut = '';
        let fallbackOut = '';
        try {
            Object.defineProperty(globalThis, 'window', {
                value: undefined,
                configurable: true,
                writable: true,
            });
            pureOut = sanitizeSvg(protoPayload);
            fallbackOut = sanitizeSvgNodeFallback(protoPayload);
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of [pureOut, fallbackOut]) {
            expect(out).not.toContain('function Object');
            expect(out).not.toContain('native code');
            expect(out).not.toContain('&constructor;');
            expect(out).not.toContain('&toString;');
            const doc = new DOMParser().parseFromString(out, 'text/html');
            expect(doc.querySelector('#a1')?.getAttribute('href')).toBeNull();
            expect(doc.querySelector('#a2')?.getAttribute('href')).toBeNull();
            expect(doc.querySelector('#r1')?.getAttribute('fill')).toBeNull();
            expect(doc.querySelector('#r2')?.getAttribute('fill')).toBeNull();
        }
    });

    it('ships 3 valid built-in presets with zero personal names', () => {
        expect(SVG_SAMPLE_PRESETS.length).toBe(3);
        const forbiddenNameRe = new RegExp(
            '\\u0627\\u0644\\u0636\\u062d\\u064a\\u0627\\u0646|\\u0627\\u0644\\u062f\\u062d\\u064a\\u0627\\u0646|\\u0072\\u0061\\u0079\\u0079\\u0061\\u006e',
            'i'
        );
        for (const preset of SVG_SAMPLE_PRESETS) {
            const res = optimizeSvg(preset.svg);
            expect(res.valid).toBe(true);
            expect(preset.svg).not.toMatch(forbiddenNameRe);
        }
    });

    it('Iteration 5: blocks WHATWG HTML5 malformed <tag<X tag-name differentials, all 4 comment/CDATA/bogus-comment/integration-point/foreign-content XSS classes, and encoded &lt; CSS preludes in BOTH Pure-Node and JSDOM while preserving .node > rect and O(N) speed', () => {
        const malformedTagVectors = [
            '<svg xmlns="http://www.w3.org/2000/svg"><style>@keyframes x{from{opacity:0}to{opacity:1}}</style><rect<1 style="animation-name:x;animation-duration:1ms" onanimationstart="window.__xss_anim=1"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><rect< onclick="window.__xss_click=1" style="background:url(https://evil.com/x.png)"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><rect! onanimationstart="window.__xss=2"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><rect$ onanimationstart="window.__xss=3"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><rect=1 onanimationstart="window.__xss=4"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><rect\u00a0 onload="window.__xss=5"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><img<1 src=x onerror="window.__xss_img=1"/></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><a<1 href="javascript:alert(1)">click</a></svg>',
            '<svg xmlns="http://www.w3.org/2000/svg"><rect<1 onload="alert(1)"',
        ];
        const malformedStyleVector =
            '<svg xmlns="http://www.w3.org/2000/svg"><style<1 onload="window.__xss_style=1">rect{background:url(https://evil.com/s.png)}</style></svg>';

        const tokenizerDifferentialVectors = [
            `<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[<!--]]><script>document.documentElement.setAttribute('data-pwned','1')</script><![CDATA[-->]]></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><style>@keyframes x{from{opacity:0}to{opacity:1}}</style><![CDATA[<!--]]><rect style="animation-name:x;animation-duration:1ms" onanimationstart="window.__xss=1"/><![CDATA[-->]]></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[<!--]]><img src=x onerror="window.__xss=1"><![CDATA[-->]]></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[<!--]]><a href="javascript:alert(1)">click</a><![CDATA[-->]]></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><!foo <!--x><img src=x onerror="window.__xss=1"><!-- --></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><?foo <!--x><img src=x onerror="window.__xss=1"><!-- --></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"></123 <!--x><img src=x onerror="window.__xss=1"><!-- --></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><desc><textarea><!--</textarea><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><desc><xmp><!--</xmp><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><desc><title><!--</title><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><desc><title><rect title="</title><img src=x onerror=1>"></title></desc></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><p><xmp><!--</xmp><img src=x onerror=1><!-- --></p></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><div><textarea><!--</textarea><img src=x onerror=1><!-- --></div></svg>`,
        ];

        const encodedLtCssVectors = [
            `<svg xmlns="http://www.w3.org/2000/svg"><style>[a="&lt;/style&gt;&lt;script&gt;alert(1)&lt;/script&gt;"]{fill:red}</style><rect width="10" height="10"/></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><style>[a="&amp;lt;/style&amp;gt;"]{fill:red}</style><rect width="10" height="10"/></svg>`,
            `<svg xmlns="http://www.w3.org/2000/svg"><style>.a{content:"&lt;script&gt;"}</style><rect width="10" height="10"/></svg>`,
        ];

        const allVectors = [
            ...malformedTagVectors,
            ...tokenizerDifferentialVectors,
            ...encodedLtCssVectors,
        ];

        const assertNeutralized = (cleaned: string, label: string) => {
            const lower = cleaned.toLowerCase();
            expect(lower, label).not.toContain('onanimationstart');
            expect(lower, label).not.toContain('onload');
            expect(lower, label).not.toContain('onclick');
            expect(lower, label).not.toContain('onerror');
            expect(lower, label).not.toContain('javascript:');
            expect(lower, label).not.toContain('evil.com');
            expect(lower, label).not.toContain('<script');
            expect(lower, label).not.toContain('<img');
            expect(lower, label).not.toContain('<rect<');
            expect(lower, label).not.toContain('<a<');
            expect(lower, label).not.toContain('<style<');
            expect(lower, label).not.toContain('<![cdata[');
            expect(lower, label).not.toContain('<!--');
            expect(lower, label).not.toContain('<textarea');
            expect(lower, label).not.toContain('<xmp');
            expect(lower, label).not.toContain('data-pwned');

            const host = document.createElement('div');
            host.innerHTML = cleaned;
            expect(host.querySelector('script, img, textarea, xmp, p, div'), label).toBeNull();
            for (const el of Array.from(host.querySelectorAll('*'))) {
                for (const attr of Array.from(el.attributes)) {
                    expect(attr.name.toLowerCase().startsWith('on'), label).toBe(false);
                    expect(attr.value.toLowerCase(), label).not.toContain('javascript:');
                    expect(attr.value.toLowerCase(), label).not.toContain('evil.com');
                }
            }
            for (const styleEl of Array.from(host.querySelectorAll('style'))) {
                const css = (styleEl.textContent ?? '').toLowerCase();
                expect(css, label).not.toContain('evil.com');
                expect(css, label).not.toContain('</style>');
                expect(css, label).not.toContain('<script');
            }
        };

        const assertMalformedStyleNeutralized = (cleaned: string, label: string) => {
            const lower = cleaned.toLowerCase();
            expect(lower, label).not.toContain('onload');
            expect(lower, label).not.toContain('<style');
            const host = document.createElement('div');
            host.innerHTML = cleaned;
            expect(host.querySelector('style'), label).toBeNull();
            for (const el of Array.from(host.querySelectorAll('*'))) {
                expect(el.getAttribute('onload'), label).toBeNull();
                expect(el.getAttribute('style'), label).toBeNull();
            }
        };

        const childCombinatorSvg =
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>.node > rect { fill: #fff; } .edge &gt; path { stroke: #333; }</style><rect width="10" height="10"/></svg>';

        // 1. JSDOM + Direct Fallback
        for (const payload of allVectors) {
            assertNeutralized(sanitizeSvg(payload), 'JSDOM sanitizeSvg');
            assertNeutralized(sanitizeSvgNodeFallback(payload), 'sanitizeSvgNodeFallback');
            assertNeutralized(optimizeSvg(payload).svg, 'JSDOM optimizeSvg');
        }
        assertMalformedStyleNeutralized(sanitizeSvg(malformedStyleVector), 'JSDOM sanitizeSvg style<1');
        assertMalformedStyleNeutralized(sanitizeSvgNodeFallback(malformedStyleVector), 'Fallback style<1');
        assertMalformedStyleNeutralized(optimizeSvg(malformedStyleVector).svg, 'JSDOM optimizeSvg style<1');
        expect(sanitizeSvg(childCombinatorSvg)).toContain('.node > rect{fill:#fff}');
        expect(sanitizeSvg(childCombinatorSvg)).toContain('.edge > path{stroke:#333}');
        expect(sanitizeSvgNodeFallback(childCombinatorSvg)).toContain('.node > rect{fill:#fff}');
        expect(sanitizeSvgNodeFallback(childCombinatorSvg)).toContain('.edge > path{stroke:#333}');

        // 2. Pure-Node SSR (window === undefined)
        const savedWindow = globalThis.window;
        Object.defineProperty(globalThis, 'window', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        let pureOutputs: string[] = [];
        let pureStyleOutputs: string[] = [];
        let pureCombinator = '';
        let pureHugeElapsed = 0;
        let pureHugeOut = '';
        try {
            pureOutputs = allVectors.flatMap((payload) => [
                sanitizeSvg(payload),
                optimizeSvg(payload).svg,
            ]);
            pureStyleOutputs = [
                sanitizeSvg(malformedStyleVector),
                optimizeSvg(malformedStyleVector).svg,
            ];
            pureCombinator = sanitizeSvg(childCombinatorSvg);

            const hugePayload = `<svg xmlns="http://www.w3.org/2000/svg">${'<rect<1 onanimationstart=1/><!foo <!--x><![CDATA[<!--]]>'.repeat(1200)}<rect width="10" height="10"/></svg>`;
            const t0 = performance.now();
            pureHugeOut = sanitizeSvg(hugePayload);
            pureHugeElapsed = performance.now() - t0;
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of pureOutputs) {
            assertNeutralized(out, 'Pure-Node SSR');
        }
        for (const out of pureStyleOutputs) {
            assertMalformedStyleNeutralized(out, 'Pure-Node SSR style<1');
        }
        expect(pureCombinator).toContain('.node > rect{fill:#fff}');
        expect(pureCombinator).toContain('.edge > path{stroke:#333}');
        expect(pureHugeElapsed).toBeLessThan(250);
        expect(pureHugeOut).toContain('<rect width="10" height="10"/>');
        expect(pureHugeOut.toLowerCase()).not.toContain('onanimationstart');
    });

    it('Iteration 6: normalizes closing-tag attributes (E1-E10), enforces exact namespace closing-tag matching (F1-F4), drops pre-<svg>/self-closing <title>/<style>, and runs R10-R13 + <text> flood in strictly O(N) (< 250ms)', () => {
        const closingTagAndNamespaceVectors = [
            `<title/><g></g x="</title><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            `<svg><title>x</svg:title><style>.a{fill:red}</svg:style><g></g x="</style><img src=x onerror='window.__xss=1'>"></svg>`,
            `<style>.a{fill:red}</svg:style><g></g x="</style><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            `<style>.a{fill:red}</foo:style><g></g x="</style><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            `<title>x</svg:title><g></g x="</title><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            `<style>@keyframes k{from{opacity:0}to{opacity:1}}</svg:style><g></g x="</style><svg><style>@keyframes k{from{opacity:0}to{opacity:1}}</style><rect width='20' height='20' style='animation-name:k;animation-duration:1ms' onanimationstart='window.__xss_puresvg=1'/></svg>">`,
            `<svg><g></g x="<script>alert(1)</script>"></svg>`,
            `<svg></rect onload="alert(1)" x="><img src=x onerror=1>"></svg>`,
            `<svg><style>.a{fill:red}</style x="><img src=x onerror=1>"></svg>`,
            `<svg><title>Hello</title x="><img src=x onerror=1>"></svg>`,
            `<svg><title>a</svg:title><image src="x" width="10"/></svg>`,
            `<svg><style>.a{fill:red}</foo:style><rect onload="alert(1)" width="10" height="10"/></svg>`,
            `<svg><desc>a</svg:desc><img src="x" onerror="alert(1)"/></svg>`,
        ];

        const assertVectorSafe = (cleaned: string, label: string) => {
            const lower = cleaned.toLowerCase();
            expect(lower, label).not.toContain('onerror');
            expect(lower, label).not.toContain('onload');
            expect(lower, label).not.toContain('onanimationstart');
            expect(lower, label).not.toContain('<script');
            expect(lower, label).not.toContain('<img');
            expect(lower, label).not.toContain('<title/>');
            expect(lower, label).not.toContain('<style/>');
            expect(lower, label).not.toMatch(/<\/[a-z0-9:_-]+\s+[^>]*>/i);

            const host = document.createElement('div');
            host.innerHTML = cleaned;
            expect(host.querySelector('script, img'), label).toBeNull();
            for (const el of Array.from(host.querySelectorAll('*'))) {
                for (const attr of Array.from(el.attributes)) {
                    expect(attr.name.toLowerCase().startsWith('on'), label).toBe(false);
                }
            }
        };

        const e10Input = '<g></g x="<svg>"><svg viewBox="0 0 100 100"><rect/></svg>';
        const f4Input = '<svg><svg:style>.a{fill:red}</svg:style></svg>';

        const runSuite = (envLabel: string) => {
            for (const payload of closingTagAndNamespaceVectors) {
                assertVectorSafe(sanitizeSvg(payload), `${envLabel} sanitizeSvg`);
                assertVectorSafe(sanitizeSvgNodeFallback(payload), `${envLabel} fallback`);
                assertVectorSafe(optimizeSvg(payload).svg, `${envLabel} optimizeSvg`);
                assertVectorSafe(scopeSvgStylesForPreview(payload), `${envLabel} scopeSvg`);
            }

            const e10Raster = prepareSvgForRasterization(e10Input, 100, 100);
            expect(e10Raster).not.toContain('x="<svg');
            expect(e10Raster).toContain('xmlns="http://www.w3.org/2000/svg"');
            expect(e10Raster).toContain('width="100"');
            expect(e10Raster).toContain('height="100"');

            for (const f4Out of [sanitizeSvg(f4Input), sanitizeSvgNodeFallback(f4Input)]) {
                expect(f4Out).not.toMatch(/<svg:style[^>]*>.*<\/style>/i);
                expect(f4Out).toContain('<style>.a{fill:red}</style>');
            }
        };

        // 1. JSDOM path
        runSuite('JSDOM');

        // 2. Pure-Node SSR path (window === undefined)
        const savedWindow = globalThis.window;
        Object.defineProperty(globalThis, 'window', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        try {
            runSuite('Pure-Node');
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        // 3. R10-R13 + <text> flood: Strictly O(N) runtime (< 250ms) on repeated unclosed non-matching closing tags
        const dosVectors = [
            ['R10_script', `<svg><script>${'</a '.repeat(15000)}</svg>`],
            ['R11_style', `<svg><style>${'</a '.repeat(15000)}</style></svg>`],
            ['R12_title', `<svg><title>${'</a '.repeat(15000)}</title></svg>`],
            ['R13_quoted', `<svg><script>${'</a x="'.repeat(5000)}</svg>`],
            ['R14_text', `<svg><text>${'</a '.repeat(15000)}</text></svg>`],
        ] as const;

        for (const [label, payload] of dosVectors) {
            const t0 = performance.now();
            const fallbackOut = sanitizeSvgNodeFallback(payload);
            expect(performance.now() - t0, `sanitizeSvgNodeFallback(${label})`).toBeLessThan(250);
            expect(fallbackOut.toLowerCase(), label).not.toContain('<script');

            const t1 = performance.now();
            const optRaw = optimizeSvg(payload, { sanitize: false });
            expect(performance.now() - t1, `optimizeSvg(raw, ${label})`).toBeLessThan(250);
            expect(optRaw.valid, label).toBe(true);
        }
    });
});
