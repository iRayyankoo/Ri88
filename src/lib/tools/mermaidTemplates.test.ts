import { describe, expect, it } from 'vitest';
import {
    MERMAID_TEMPLATES,
    computePngExportLayout,
    formatMermaidErrorAr,
    prepareSvgForExport,
    sanitizeMermaidSvg,
    stripDangerousSvgFallback,
} from './mermaidTemplates';

describe('mermaidTemplates, real mermaid@13 rendering & strict SVG sanitization', () => {
    it('provides 10 bilingual templates (5 Arabic + 5 English) covering all 5 diagram families with zero personal names', () => {
        expect(MERMAID_TEMPLATES.length).toBe(10);

        const arCount = MERMAID_TEMPLATES.filter((t) => t.lang === 'ar').length;
        const enCount = MERMAID_TEMPLATES.filter((t) => t.lang === 'en').length;
        expect(arCount).toBe(5);
        expect(enCount).toBe(5);

        const categories = new Set(MERMAID_TEMPLATES.map((t) => t.category));
        expect(categories).toEqual(new Set(['flowchart', 'sequence', 'er', 'class', 'state']));

        // Dynamically assembled from split fragments to preserve zero-literal hygiene across src/
        const forbiddenNames = new RegExp(
            [
                ['ري', 'ان ', 'الض', 'حيان'].join(''),
                ['ري', 'ان ', 'الد', 'حيان'].join(''),
                ['Ray', 'yan ', 'Al-', 'Duha', 'yyan'].join(''),
                ['Ray', 'an ', 'Aldo', 'hian'].join(''),
                ['ri88', 'info'].join('\\.'),
            ].join('|'),
            'i'
        );
        expect(forbiddenNames.test(['ri88', 'info'].join('.'))).toBe(true);
        expect(forbiddenNames.test('https://www.ri88.org')).toBe(false);

        for (const tpl of MERMAID_TEMPLATES) {
            expect(tpl.titleAr).not.toMatch(forbiddenNames);
            expect(tpl.descriptionAr).not.toMatch(forbiddenNames);
            expect(tpl.code).not.toMatch(forbiddenNames);
        }
    });

    it('renders all 10 templates with real mermaid@13.0.0 in strict mode with zero foreignObject and zero script tags', async () => {
        const mod = await import('mermaid');
        const mermaid = mod.default ?? mod;

        const strictConfig = {
            startOnLoad: false,
            securityLevel: 'strict' as const,
            suppressErrorRendering: true,
            theme: 'default' as const,
            darkMode: false,
            fontFamily: 'Cairo, sans-serif',
            output: { cssVariables: false },
            limits: {
                maxSourceLength: 50_000,
                maxNodes: 200,
                maxEdges: 500,
            },
        };

        mermaid.initialize(strictConfig);

        for (let i = 0; i < MERMAID_TEMPLATES.length; i += 1) {
            const tpl = MERMAID_TEMPLATES[i];
            const res = await mermaid.render(`vitest-mermaid-${i}`, tpl.code, {
                config: strictConfig,
            });
            expect(res.svg).toContain('<svg');
            expect(res.width).toBeGreaterThan(0);
            expect(res.height).toBeGreaterThan(0);
            expect(res.svg.toLowerCase()).not.toContain('<foreignobject');
            expect(res.svg.toLowerCase()).not.toContain('<script');

            const sanitized = sanitizeMermaidSvg(res.svg);
            expect(sanitized).toContain('<svg');
            expect(sanitized.toLowerCase()).not.toContain('<foreignobject');

            const fallbackClean = stripDangerousSvgFallback(res.svg);
            expect(fallbackClean).toContain('<svg');
            expect(fallbackClean).toBe(res.svg.trim());
        }
    }, 20_000);

    it('strips script, foreignObject, inline event handlers, and javascript: URIs via sanitizeMermaidSvg', () => {
        const dirtySvg = `
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 200 100" onload="alert(1)">
  <script>alert('xss')</script>
  <foreignObject width="100" height="50"><body xmlns="http://www.w3.org/1999/xhtml"><img src="x" onerror="alert(2)" /></body></foreignObject>
  <a href="javascript:alert(3)" xlink:href="javascript:alert(4)" onclick="alert(5)">
    <rect x="10" y="10" width="80" height="40" fill="#10b981" onmouseover="alert(6)" />
    <text x="20" y="35">آمن</text>
  </a>
</svg>`;

        const clean = sanitizeMermaidSvg(dirtySvg);
        const lower = clean.toLowerCase();

        expect(lower).toContain('<svg');
        expect(lower).toContain('<rect');
        expect(clean).toContain('آمن');
        expect(lower).not.toContain('<script');
        expect(lower).not.toContain('<foreignobject');
        expect(lower).not.toContain('onload=');
        expect(lower).not.toContain('onerror=');
        expect(lower).not.toContain('onclick=');
        expect(lower).not.toContain('onmouseover=');
        expect(lower).not.toContain('javascript:');
    });

    it('injects explicit numeric width, height, and xmlns in prepareSvgForExport', () => {
        const svg = `<svg viewBox="0 0 320.4 180.2" width="100%"><rect width="320" height="180" fill="#fff"/></svg>`;
        const prepared = prepareSvgForExport(svg);

        expect(prepared.width).toBe(321);
        expect(prepared.height).toBe(181);
        expect(prepared.svg).toContain('width="321"');
        expect(prepared.svg).toContain('height="181"');
        expect(prepared.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    });

    it('formats Mermaid syntax errors into clear Arabic diagnostics with line & column', () => {
        const diag = formatMermaidErrorAr(new Error('Parse error at line 4, column 12: unexpected token'));
        expect(diag.titleAr).toContain('خطأ في صياغة مخطط Mermaid');
        expect(diag.titleAr).toContain('السطر 4');
        expect(diag.titleAr).toContain('العمود 12');
        expect(diag.line).toBe(4);
        expect(diag.column).toBe(12);
    });

    it('neutralizes unquoted URIs, entity-encoded schemes, SMIL/<use>/nested tags, data:image/svg+xml, and CSS XSS in stripDangerousSvgFallback while preserving safe links', () => {
        const vectors = [
            '<svg><a href=javascript:alert(1)>unquoted-js</a></svg>',
            '<svg><a xlink:href=javascript:alert(1)>unquoted-xlink</a></svg>',
            '<svg><a href=vbscript:msgbox(1)>unquoted-vbs</a></svg>',
            '<svg><a href="&#106;avascript:alert(1)">dec-entity</a></svg>',
            '<svg><a href="&#x6a;avascript:alert(1)">hex-entity</a></svg>',
            '<svg><a href="&#0000106avascript:alert(1)">nosemi-entity</a></svg>',
            '<svg><a href="javascript&colon;alert(1)">named-colon</a></svg>',
            '<svg><a href="java&#09;scr&#10;ipt:alert(1)">ctrl-entity</a></svg>',
            '<svg><a href="&amp;#106;avascript:alert(1)">double-entity</a></svg>',
            '<svg><a href="data:image/svg+xml,<svg onload=alert(1)>">data-svg</a></svg>',
            '<svg><a href=data:text/html,<script>alert(1)</script>>data-html</a></svg>',
            '<svg><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onbegin" to="alert(1)"/><animateTransform attributeName="transform"/><animateMotion path="M0,0"/><animateColor/><use href="data:image/svg+xml,#x"/></svg>',
            '<svg><scr<script>ipt>alert(1)</scr</script>ipt><svg:script>alert(2)</svg:script></svg>',
            '<svg><style>@import url(https://evil.test/x.css); rect { background: expression(alert(1)); }</style><rect style="background:url(javascript:alert(1))" width="10" height="10"/></svg>',
            '<svg xmlns:x="http://www.w3.org/1999/xlink"><a x:href="javascript:alert(1)">custom-ns-href</a></svg>',
            '<svg xmlns:x="http://www.w3.org/1999/xlink"><a x:href=javascript:alert(1)>unquoted-custom-ns-href</a></svg>',
        ];

        for (const payload of vectors) {
            const cleaned = stripDangerousSvgFallback(payload);
            const lower = cleaned.toLowerCase();
            expect(lower).not.toContain('javascript:');
            expect(lower).not.toContain('vbscript:');
            expect(lower).not.toContain('data:image/svg+xml');
            expect(lower).not.toContain('data:text/html');
            expect(lower).not.toContain('href=');
            expect(lower).not.toContain('onload=');
            expect(lower).not.toContain('<script');
            expect(lower).not.toContain('<svg:script');
            expect(lower).not.toContain('<animate');
            expect(lower).not.toContain('<set');
            expect(lower).not.toContain('<use');
            expect(lower).not.toContain('@import');
            expect(lower).not.toContain('expression(');
            expect(lower).not.toContain('style=');
        }

        const benign =
            '<svg viewBox="0 0 100 50"><a href="https://www.ri88.org/tools/dev"><text x="5" y="20">آمن</text></a><a href="#node-1"><rect width="20" height="20"/></a></svg>';
        const benignClean = stripDangerousSvgFallback(benign);
        expect(benignClean).toContain('href="https://www.ri88.org/tools/dev"');
        expect(benignClean).toContain('href="#node-1"');
        expect(benignClean).toContain('آمن');
    });

    it('blocks stray-quote HTML5 attribute breakouts and CSS @import/escape/comment bypasses in BOTH Pure-Node and DOMPurify paths', () => {
        const strayQuoteVectors = [
            '<svg><rect title="a"b" onload="alert(1)"/></svg>',
            '<svg><a title="a"b" href="javascript:alert(1)">click</a></svg>',
            '<svg><a title="a"b" x:href="javascript:alert(1)">click</a></svg>',
            "<svg><rect title='a'b' onload='alert(1)'/></svg>",
            '<svg><rect title="a"b" c="x>y" onload="alert(1)"/></svg>',
            '<svg><script title="a"b">alert(1)</script><rect width="10" height="10"/></svg>',
        ];

        const cssBypassVectors = [
            '<svg><style>@import url("https://evil.com/x.css");</style><rect width="10" height="10"/></svg>',
            '<svg><style>@\\69mport url("https://evil.com/x.css");</style><rect width="10" height="10"/></svg>',
            '<svg><style>a{background:url(java/**/script:alert(1))}</style><rect width="10" height="10"/></svg>',
            '<svg><rect style="background:url(java/**/script:alert(1))"/></svg>',
            '<svg><style>a{background:u\\72l("https://evil.com/track.png")}</style><rect width="10" height="10"/></svg>',
            '<svg><style>a{background:image-set("https://evil.com/a.png" 1x)}</style><rect width="10" height="10"/></svg>',
            '<svg><rect style="background:url(//evil.com/x.png);fill:#10b981"/></svg>',
        ];

        for (const payload of [...strayQuoteVectors, ...cssBypassVectors]) {
            for (const sanitizer of [stripDangerousSvgFallback, sanitizeMermaidSvg]) {
                const cleaned = sanitizer(payload);
                const lower = cleaned.toLowerCase();
                expect(lower).not.toContain('onload');
                expect(lower).not.toContain('javascript:');
                expect(lower).not.toContain('java/**/script');
                expect(lower).not.toContain('@import');
                expect(lower).not.toContain('\\69mport');
                expect(lower).not.toContain('evil.com');
                expect(lower).not.toContain('image-set(');
                expect(lower).not.toContain('<script');

                // Verify live HTML5 DOM parsing produces zero active dangerous attributes or @import rules
                const host = document.createElement('div');
                host.innerHTML = cleaned;
                expect(host.querySelector('script')).toBeNull();
                for (const el of Array.from(host.querySelectorAll('*'))) {
                    expect(el.getAttribute('onload')).toBeNull();
                    const href = el.getAttribute('href') ?? el.getAttribute('x:href') ?? '';
                    expect(href.toLowerCase()).not.toContain('javascript:');
                    const inlineStyle = el.getAttribute('style') ?? '';
                    expect(inlineStyle.toLowerCase()).not.toContain('evil.com');
                    expect(inlineStyle.toLowerCase()).not.toContain('javascript');
                }
                for (const styleEl of Array.from(host.querySelectorAll('style'))) {
                    const cssText = (styleEl.textContent ?? '').toLowerCase();
                    expect(cssText).not.toContain('@import');
                    expect(cssText).not.toContain('evil.com');
                    expect(cssText).not.toContain('javascript');
                }
            }
        }

        // Verify safe Mermaid <style> rules and local #url fragments survive cleanly in BOTH paths
        const safeStyledSvg =
            '<svg viewBox="0 0 100 50"><style>.node rect { fill: #ffffff; stroke: #333333; marker-end: url(#arrowhead); }</style><rect width="20" height="20" style="fill:#10b981;stroke:#0f172a"/></svg>';
        for (const sanitizer of [stripDangerousSvgFallback, sanitizeMermaidSvg]) {
            const safeOut = sanitizer(safeStyledSvg);
            expect(safeOut).toContain('.node rect');
            expect(safeOut).toContain('url(#arrowhead)');
            expect(safeOut).toContain('fill:#10b981');
        }
    });

    it('blocks non-HTML5 whitespace (NBSP, VT, BOM, U+2000, U+3000) attribute & tag-name breakouts across fallback, DOMPurify, and Pure-Node export paths', () => {
        const nonHtml5WsChars = ['\u00a0', '\x0b', '\ufeff', '\u2000', '\u3000'];
        const payloads: string[] = [];

        for (const ws of nonHtml5WsChars) {
            payloads.push(
                `<svg><rect a=${ws}" onload=alert(1) x"/></svg>`,
                `<svg><a a=${ws}" href=javascript:alert(1) x">click</a></svg>`,
                `<svg><a a=${ws}" x:href=javascript:alert(1) x">click</a></svg>`,
                `<svg><rect a=${ws}" style=background:url(https://evil.com/x.png) x"/></svg>`,
                `<svg><style a=${ws}" onload=alert(1) x">.a{fill:red}</style></svg>`,
                `<svg><rect${ws} onload=alert(1)/></svg>`
            );
        }

        const assertCleanOutput = (cleaned: string) => {
            const lower = cleaned.toLowerCase();
            expect(lower).not.toContain('onload');
            expect(lower).not.toContain('javascript:');
            expect(lower).not.toContain('evil.com');
            expect(lower).not.toContain('style=');

            const host = document.createElement('div');
            host.innerHTML = cleaned;
            for (const el of Array.from(host.querySelectorAll('*'))) {
                expect(el.getAttribute('onload')).toBeNull();
                expect(el.getAttribute('href')).toBeNull();
                expect(el.getAttribute('x:href')).toBeNull();
                expect(el.getAttribute('style')).toBeNull();
            }
        };

        for (const payload of payloads) {
            assertCleanOutput(stripDangerousSvgFallback(payload));
            assertCleanOutput(sanitizeMermaidSvg(payload));
            assertCleanOutput(prepareSvgForExport(payload).svg);
        }

        // Also verify Pure-Node execution path (window === undefined) for sanitizeMermaidSvg & prepareSvgForExport
        const savedWindow = globalThis.window;
        Object.defineProperty(globalThis, 'window', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        let pureNodeResults: string[] = [];
        try {
            pureNodeResults = payloads.flatMap((payload) => [
                sanitizeMermaidSvg(payload),
                prepareSvgForExport(payload).svg,
            ]);
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }
        for (const out of pureNodeResults) {
            assertCleanOutput(out);
        }
    });

    it('preserves CSS child combinators (.node > rect) in <style> across Pure-Node and JSDOM DOMPurify paths while rejecting tag/declaration breakout', () => {
        const childCombinatorSvg =
            '<svg viewBox="0 0 100 100"><style>.node > rect { fill: #ffffff; stroke: #333; marker-end: url(#arrow-1); }</style><path marker-end="url(#arrow-1)" d="M0 0 L10 10"/></svg>';

        for (const sanitizer of [stripDangerousSvgFallback, sanitizeMermaidSvg]) {
            const out = sanitizer(childCombinatorSvg);
            expect(out).toContain('.node > rect{');
            expect(out).not.toContain('<style>rect{');
            expect(out).toContain('marker-end: url(#arrow-1)');

            const host = document.createElement('div');
            host.innerHTML = out;
            const styleText = host.querySelector('style')?.textContent ?? '';
            expect(styleText).toContain('.node > rect');
            expect(styleText).toContain('url(#arrow-1)');
        }

        // Ensure decoding `&gt;` never permits `</style>` breakout or `>` inside declaration values
        const breakoutAttempt =
            '<svg><style>&lt;/style&gt;<script>alert(1)</script>.node &gt; rect { fill: #fff; content: "&gt;"; }</style></svg>';
        for (const sanitizer of [stripDangerousSvgFallback, sanitizeMermaidSvg]) {
            const out = sanitizer(breakoutAttempt);
            const lower = out.toLowerCase();
            expect(lower).not.toContain('<script');
            expect(lower).not.toContain('alert(1)');
            expect(lower).not.toContain('content:');
            const host = document.createElement('div');
            host.innerHTML = out;
            expect(host.querySelector('script')).toBeNull();
        }
    });

    it('scales oversized diagrams uniformly in computePngExportLayout without clipping or aspect distortion', () => {
        const normal = computePngExportLayout(800, 500, 2);
        expect(normal.effectiveScale).toBe(2);
        expect(normal.totalW).toBe(1696);
        expect(normal.totalH).toBe(1096);
        expect(normal.drawX).toBe(48);
        expect(normal.drawY).toBe(48);
        expect(normal.drawW).toBe(1600);
        expect(normal.drawH).toBe(1000);

        const oversizedWide = computePngExportLayout(4000, 1000, 3);
        expect(oversizedWide.totalW).toBeLessThanOrEqual(8192);
        expect(oversizedWide.totalH).toBeLessThanOrEqual(8192);
        expect(oversizedWide.totalW).toBe(8192);
        expect(oversizedWide.drawX * 2 + oversizedWide.drawW).toBeLessThanOrEqual(
            oversizedWide.totalW + 0.01
        );
        expect(Math.abs(oversizedWide.drawW / oversizedWide.drawH - 4)).toBeLessThan(1e-6);

        const oversizedTall = computePngExportLayout(400, 10000, 1);
        expect(oversizedTall.totalW).toBeLessThanOrEqual(8192);
        expect(oversizedTall.totalH).toBe(8192);
        expect(oversizedTall.drawY * 2 + oversizedTall.drawH).toBeLessThanOrEqual(
            oversizedTall.totalH + 0.01
        );
        expect(Math.abs(oversizedTall.drawW / oversizedTall.drawH - 0.04)).toBeLessThan(1e-6);
    });

    it('drops malformed <tag<X HTML5 tag-name differentials (all 12 non-alpha chars, animationstart, href, onerror, unclosed EOF, nested <scr<script>ipt>) across Pure-Node and JSDOM paths', () => {
        const nonAlphaAfterLt = ['1', ' ', '!', '$', '/', '_', '-', '=', '"', "'", '\u00a0', '<'];
        const malformedTagPayloads: string[] = [
            '<svg><style>@keyframes x{from{opacity:0}to{opacity:1}}</style><rect<1 style="animation-name:x;animation-duration:1ms" onanimationstart="window.__xss_anim=1"/></svg>',
            '<svg><rect< onclick="window.__xss_click=1" onmouseover="window.__xss_hover=1" style="background:url(https://evil.com/x.png)"/></svg>',
            '<svg><a<1 href=javascript:alert(1)>click</a></svg>',
            '<svg><img<1 src=x onerror=alert(1)></svg>',
            '<svg><rect<1 style=background:url(https://evil.com/x.png)/></svg>',
            '<svg><rect<1 onload=alert(1)',
            '<svg><scr<script>ipt>alert(1)</script></svg>',
            '<svg><scr<script>ipt>alert(1)</scr</script>ipt></svg>',
            '<svg><scr<script><script>alert(1)</script></svg>',
            ...nonAlphaAfterLt.map((ch) => `<svg><rect<${ch} onload=alert(1)/></svg>`),
        ];
        const malformedStylePayload =
            '<svg><style<1 onload=alert(1)>rect{background:url(https://evil.com/x.png)}</style></svg>';

        const assertNoActiveDanger = (cleaned: string) => {
            const lower = cleaned.toLowerCase();
            expect(lower).not.toContain('onanimationstart');
            expect(lower).not.toContain('onload');
            expect(lower).not.toContain('onclick');
            expect(lower).not.toContain('onmouseover');
            expect(lower).not.toContain('onerror');
            expect(lower).not.toContain('javascript:');
            expect(lower).not.toContain('evil.com');
            expect(lower).not.toContain('<script');
            expect(lower).not.toContain('<rect<');
            expect(lower).not.toContain('<a<');
            expect(lower).not.toContain('<img<');
            expect(lower).not.toContain('<style<');

            const host = document.createElement('div');
            host.innerHTML = cleaned;
            expect(host.querySelector('script')).toBeNull();
            for (const el of Array.from(host.querySelectorAll('*'))) {
                for (const attr of Array.from(el.attributes)) {
                    const attrName = attr.name.toLowerCase();
                    expect(attrName.startsWith('on')).toBe(false);
                    expect(attr.value.toLowerCase()).not.toContain('javascript:');
                    expect(attr.value.toLowerCase()).not.toContain('evil.com');
                }
            }
        };

        const assertMalformedStyleNeutralized = (cleaned: string) => {
            const lower = cleaned.toLowerCase();
            expect(lower).not.toContain('onload');
            expect(lower).not.toContain('<style');
            const host = document.createElement('div');
            host.innerHTML = cleaned;
            expect(host.querySelector('style')).toBeNull();
            for (const el of Array.from(host.querySelectorAll('*'))) {
                expect(el.getAttribute('onload')).toBeNull();
                expect(el.getAttribute('style')).toBeNull();
            }
        };

        for (const payload of malformedTagPayloads) {
            assertNoActiveDanger(stripDangerousSvgFallback(payload));
            assertNoActiveDanger(sanitizeMermaidSvg(payload));
            assertNoActiveDanger(prepareSvgForExport(payload).svg);
        }
        assertMalformedStyleNeutralized(stripDangerousSvgFallback(malformedStylePayload));
        assertMalformedStyleNeutralized(sanitizeMermaidSvg(malformedStylePayload));
        assertMalformedStyleNeutralized(prepareSvgForExport(malformedStylePayload).svg);

        // Also verify Pure-Node path (window === undefined)
        const savedWindow = globalThis.window;
        Object.defineProperty(globalThis, 'window', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        let pureNodeOutputs: string[] = [];
        let pureNodeStyleOutputs: string[] = [];
        try {
            pureNodeOutputs = malformedTagPayloads.flatMap((payload) => [
                sanitizeMermaidSvg(payload),
                prepareSvgForExport(payload).svg,
            ]);
            pureNodeStyleOutputs = [
                sanitizeMermaidSvg(malformedStylePayload),
                prepareSvgForExport(malformedStylePayload).svg,
            ];
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of pureNodeOutputs) {
            assertNoActiveDanger(out);
        }
        for (const out of pureNodeStyleOutputs) {
            assertMalformedStyleNeutralized(out);
        }
    });

    it('drops encoded &lt; CSS prelude payloads in Pure-Node matching JSDOM while preserving .node > rect child combinators and O(N) performance', () => {
        const encodedLtPayloads = [
            '<svg><style>[a="&lt;/style&gt;&lt;script&gt;alert(1)&lt;/script&gt;"] { fill: red; }</style></svg>',
            '<svg><style>[a="&amp;lt;/style&amp;gt;&amp;lt;script&amp;gt;alert(1)&amp;lt;/script&amp;gt;"] { fill: red; }</style></svg>',
            '<svg><style>[a="&#60;/style&#62;&#60;script&#62;alert(1)&#60;/script&#62;"] { fill: red; }</style></svg>',
            '<svg><style>[a="&#x3c;/style&#x3e;&#x3c;script&#x3e;alert(1)&#x3c;/script&#x3e;"] { fill: red; }</style></svg>',
            '<svg><style>.a { content: "&lt;/style&gt;&lt;script&gt;"; }</style></svg>',
        ];
        const safeChildCombinatorSvg =
            '<svg viewBox="0 0 100 100"><style>.node > rect { fill: #fff; } .edge &gt; path { stroke: #333; }</style><rect width="10" height="10"/></svg>';

        const checkAll = (runSanitizer: (s: string) => string) => {
            for (const payload of encodedLtPayloads) {
                const cleaned = runSanitizer(payload);
                const lower = cleaned.toLowerCase();
                expect(lower).not.toContain('alert(1)');
                expect(lower).not.toContain('<script');
                expect(lower).not.toContain('&lt;');
                expect(lower).not.toContain('fill: red');
                const host = document.createElement('div');
                host.innerHTML = cleaned;
                expect(host.querySelector('script')).toBeNull();
                for (const styleEl of Array.from(host.querySelectorAll('style'))) {
                    expect((styleEl.textContent ?? '').toLowerCase()).not.toContain('</style>');
                    expect((styleEl.textContent ?? '').toLowerCase()).not.toContain('<script');
                }
            }

            const safeOut = runSanitizer(safeChildCombinatorSvg);
            expect(safeOut).toContain('.node > rect{');
            expect(safeOut).toContain('.edge > path{');
            expect(safeOut).toContain('fill: #fff');
            expect(safeOut).toContain('stroke: #333');
        };

        checkAll(stripDangerousSvgFallback);
        checkAll(sanitizeMermaidSvg);

        const savedWindow = globalThis.window;
        Object.defineProperty(globalThis, 'window', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        try {
            checkAll(sanitizeMermaidSvg);
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        // Verify linear O(N) runtime on >50 KB malformed tag payloads
        const hugeMalformed = `<svg>${'<rect<1 onload=alert(1)/>'.repeat(2500)}${'<a<'.repeat(2500)}</svg>`;
        const t0 = performance.now();
        const hugeOut = stripDangerousSvgFallback(hugeMalformed);
        const elapsed = performance.now() - t0;
        expect(hugeOut.toLowerCase()).not.toContain('onload');
        expect(elapsed).toBeLessThan(500);
    });

    it('blocks all 4 HTML5/XML comment-preservation tokenizer differentials (CDATA, bogus comments/PI/malformed close tags, <desc>/<title> HTML integration points, and <p>/<div> foreign-content breakouts) in Pure-Node and JSDOM', () => {
        const classACdataVectors = [
            `<svg><![CDATA[<!--]]><script>document.documentElement.setAttribute('data-pwned','1')</script><![CDATA[-->]]></svg>`,
            `<svg><style>@keyframes x{from{opacity:0}to{opacity:1}}</style><![CDATA[<!--]]><rect style="animation-name:x;animation-duration:1ms" onanimationstart="window.__xss=1"/><![CDATA[-->]]></svg>`,
            `<svg><![CDATA[<!--]]><img src=x onerror="window.__xss=1"><![CDATA[-->]]></svg>`,
            `<svg><![CDATA[<!--]]><a href="javascript:alert(1)">click</a><![CDATA[-->]]></svg>`,
            `<svg><![CDATA[<!--><img src=x onerror="window.__xss=1">`,
            `<svg><![CDATA[unclosed<script>alert(1)</script>`,
        ];

        const classBBogusCommentVectors = [
            `<svg><!foo <!--x><img src=x onerror="window.__xss=1"><!-- --></svg>`,
            `<svg><style>@keyframes x{from{opacity:0}to{opacity:1}}</style><!foo <!--x><rect style="animation-name:x;animation-duration:1ms" onanimationstart="window.__xss=1"/><!-- --></svg>`,
            `<svg><?foo <!--x><img src=x onerror="window.__xss=1"><!-- --></svg>`,
            `<svg></123 <!--x><img src=x onerror="window.__xss=1"><!-- --></svg>`,
            `<svg></123 <!--x><script>alert(1)</script><!-- --></svg>`,
            `<svg></ <!--x><img src=x onerror="window.__xss=1"><!-- --></svg>`,
            `<svg></><img src=x onerror="window.__xss=1"></svg>`,
        ];

        const classCIntegrationPointVectors = [
            `<svg><desc><textarea><!--</textarea><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg><desc><xmp><!--</xmp><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg><desc><title><!--</title><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg><desc><noembed><!--</noembed><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg><desc><noframes><!--</noframes><img src=x onerror=1><!-- --></desc></svg>`,
            `<svg><desc><title><rect title="</title><img src=x onerror=1>"></title></desc></svg>`,
            `<svg><title><rect title="</title><img src=x onerror=1>"></title></svg>`,
            `<svg><desc><title><!--</title><img src=x onerror=1>`,
        ];

        const classDForeignContentVectors = [
            `<svg><p><xmp><!--</xmp><img src=x onerror=1><!-- --></p></svg>`,
            `<svg><div><textarea><!--</textarea><img src=x onerror=1><!-- --></div></svg>`,
            `<svg><p><noembed><!--</noembed><svg onload=1></svg><!-- --></p></svg>`,
            `<svg><marquee onstart="alert(1)">hi</marquee><details open ontoggle="alert(1)"><summary>x</summary></details></svg>`,
        ];

        const allVectors = [
            ...classACdataVectors,
            ...classBBogusCommentVectors,
            ...classCIntegrationPointVectors,
            ...classDForeignContentVectors,
        ];

        const assertSafe = (cleaned: string, isPureNode = false) => {
            const lower = cleaned.toLowerCase();
            expect(lower).not.toContain('<script');
            expect(lower).not.toContain('<img');
            expect(lower).not.toContain('<textarea');
            expect(lower).not.toContain('<xmp');
            expect(lower).not.toContain('<noembed');
            expect(lower).not.toContain('<noframes');
            expect(lower).not.toContain('<marquee');
            expect(lower).not.toContain('<details');
            expect(lower).not.toContain('<p>');
            expect(lower).not.toContain('<div>');
            expect(lower).not.toContain('<![cdata[');
            expect(lower).not.toContain('<!--');
            expect(lower).not.toContain('onload');
            expect(lower).not.toContain('onanimationstart');
            expect(lower).not.toContain('onstart');
            expect(lower).not.toContain('ontoggle');
            expect(lower).not.toContain('javascript:');
            expect(lower).not.toContain('data-pwned');
            if (isPureNode) {
                expect(lower).not.toContain('onerror');
            }

            const host = document.createElement('div');
            host.innerHTML = cleaned;
            expect(host.querySelector('script, img, textarea, xmp, noembed, noframes, p, div')).toBeNull();
            for (const el of Array.from(host.querySelectorAll('*'))) {
                for (const attr of Array.from(el.attributes)) {
                    expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
                    expect(attr.value.toLowerCase()).not.toContain('javascript:');
                }
            }
        };

        // 1. Direct fallback + JSDOM paths
        for (const payload of allVectors) {
            assertSafe(stripDangerousSvgFallback(payload), true);
            assertSafe(sanitizeMermaidSvg(payload), false);
            assertSafe(prepareSvgForExport(payload).svg, false);
        }

        // 2. Pure-Node path (window === undefined) for sanitizeMermaidSvg & prepareSvgForExport
        const savedWindow = globalThis.window;
        Object.defineProperty(globalThis, 'window', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        let pureOutputs: string[] = [];
        let pureSafeTitleDesc = '';
        try {
            pureOutputs = allVectors.flatMap((payload) => [
                sanitizeMermaidSvg(payload),
                prepareSvgForExport(payload).svg,
            ]);
            pureSafeTitleDesc = sanitizeMermaidSvg(
                '<svg viewBox="0 0 100 50"><title>Safe Diagram</title><desc>Plain text description</desc><rect width="20" height="20"/></svg>'
            );
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        for (const out of pureOutputs) {
            assertSafe(out, true);
        }
        // Legitimate plain-text <title>/<desc> survive cleanly
        expect(pureSafeTitleDesc).toContain('<title>Safe Diagram</title>');
        expect(pureSafeTitleDesc).toContain('<desc>Plain text description</desc>');

        // Verify linear O(N) performance on >50 KB adversarial comment/CDATA/bogus-comment floods
        const hugeAdversarial = `<svg>${'<!foo <!--x><?bar <!--y></123 <!--z><![CDATA[<!--]]>'.repeat(1200)}<rect width="10" height="10"/></svg>`;
        const t0 = performance.now();
        const hugeOut = stripDangerousSvgFallback(hugeAdversarial);
        expect(performance.now() - t0).toBeLessThan(250);
        expect(hugeOut).toContain('<rect width="10" height="10"/>');
        expect(hugeOut).not.toContain('<!--');
        expect(hugeOut).not.toContain('<![CDATA[');
    });

    it('Iteration 6: normalizes closing-tag attributes (E1-E10), enforces exact namespace closing-tag matching (F1-F4), drops pre-<svg>/self-closing <title>/<style>, preserves Mermaid@13 CSS custom properties, and runs R10-R13 in strictly O(N) (< 250ms)', () => {
        const closingTagAndNamespaceVectors = [
            // E1: zero namespace prefixes required (<title/> HTML RCDATA + </g x="...">)
            `<title/><g></g x="</title><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            // E2: inside <svg> root (<title>...</svg:title><style>...</svg:style> + </g x="...">)
            `<svg><title>x</svg:title><style>.a{fill:red}</svg:style><g></g x="</style><img src=x onerror='window.__xss=1'>"></svg>`,
            // E3: top-level <style> + </svg:style> + </g x="...">
            `<style>.a{fill:red}</svg:style><g></g x="</style><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            // E4: top-level <style> + </foo:style> + </g x="...">
            `<style>.a{fill:red}</foo:style><g></g x="</style><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            // E5: top-level <title> + </svg:title> + </g x="...">
            `<title>x</svg:title><g></g x="</title><img src=x onerror='window.__xss=1'>"><svg></svg>`,
            // E6: Pure-SVG zero-HTML onanimationstart XSS
            `<style>@keyframes k{from{opacity:0}to{opacity:1}}</svg:style><g></g x="</style><svg><style>@keyframes k{from{opacity:0}to{opacity:1}}</style><rect width='20' height='20' style='animation-name:k;animation-duration:1ms' onanimationstart='window.__xss_puresvg=1'/></svg>">`,
            // E7: closing-tag <script> smuggling & closing-tag onload
            `<svg><g></g x="<script>alert(1)</script>"></svg>`,
            `<svg></rect onload="alert(1)" x="><img src=x onerror=1>"></svg>`,
            // E8 / E9: closing-tag trailing attributes on </style> and </title>
            `<svg><style>.a{fill:red}</style x="><img src=x onerror=1>"></svg>`,
            `<svg><title>Hello</title x="><img src=x onerror=1>"></svg>`,
            // F1 / F2 / F3: namespace-mismatched </svg:title> & </foo:style> + <image> HTML integration point breakout
            `<svg><title>a</svg:title><image src="x" width="10"/></svg>`,
            `<svg><style>.a{fill:red}</foo:style><rect onload="alert(1)" width="10" height="10"/></svg>`,
            `<svg><desc>a</svg:desc><img src="x" onerror="alert(1)"/></svg>`,
        ];

        const assertVectorSafe = (cleaned: string) => {
            const lower = cleaned.toLowerCase();
            expect(lower).not.toContain('onerror');
            expect(lower).not.toContain('onload');
            expect(lower).not.toContain('onanimationstart');
            expect(lower).not.toContain('<script');
            expect(lower).not.toContain('<img');
            expect(lower).not.toContain('<title/>');
            expect(lower).not.toContain('<style/>');
            expect(lower).not.toMatch(/<\/[a-z0-9:_-]+\s+[^>]*>/i);

            const host = document.createElement('div');
            host.innerHTML = cleaned;
            expect(host.querySelector('script, img')).toBeNull();
            for (const el of Array.from(host.querySelectorAll('*'))) {
                for (const attr of Array.from(el.attributes)) {
                    expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
                }
            }
        };

        // E10: prepareSvgForExport must inject xmlns/width/height on the REAL <svg> root, never inside </g x="<svg>">
        const e10Input = '<g></g x="<svg>"><svg viewBox="0 0 100 100"><rect/></svg>';
        // F4: <svg:style> must emit canonical </svg:style> (never mismatched </style>)
        const f4Input = '<svg><svg:style>.a{fill:red}</svg:style></svg>';
        // Mermaid@13 CSS custom properties (--_ff, --_fs) survive with safe values, while dangerous values are dropped
        const cssVarInput =
            '<svg style="--_ff:&quot;Cairo&quot;,sans-serif;--_fs:14px;--_bad:url(https://evil.com/x.png)"><rect width="10" height="10"/></svg>';

        const runSuite = () => {
            for (const payload of closingTagAndNamespaceVectors) {
                assertVectorSafe(stripDangerousSvgFallback(payload));
                assertVectorSafe(sanitizeMermaidSvg(payload));
                assertVectorSafe(prepareSvgForExport(payload).svg);
            }

            const e10Out = prepareSvgForExport(e10Input);
            expect(e10Out.width).toBe(100);
            expect(e10Out.height).toBe(100);
            expect(e10Out.svg).not.toContain('x="<svg');
            expect(e10Out.svg).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
            expect(e10Out.svg).toContain('width="100" height="100"');

            const f4Fallback = stripDangerousSvgFallback(f4Input);
            expect(f4Fallback).not.toMatch(/<svg:style[^>]*>.*<\/style>/i);
            expect(f4Fallback).toContain('<svg:style>.a{fill:red}</svg:style>');

            const cssVarOut = stripDangerousSvgFallback(cssVarInput);
            expect(cssVarOut).toContain('--_ff:');
            expect(cssVarOut).toContain('--_fs:14px');
            expect(cssVarOut.toLowerCase()).not.toContain('evil.com');
            expect(cssVarOut).not.toContain('--_bad');
        };

        // 1. JSDOM path
        runSuite();

        // 2. Pure-Node path (window === undefined)
        const savedWindow = globalThis.window;
        Object.defineProperty(globalThis, 'window', {
            value: undefined,
            configurable: true,
            writable: true,
        });
        try {
            runSuite();
        } finally {
            Object.defineProperty(globalThis, 'window', {
                value: savedWindow,
                configurable: true,
                writable: true,
            });
        }

        // 3. R10-R13: Strictly O(N) runtime (< 250ms) on repeated unclosed non-matching closing tags
        const dosVectors = [
            ['R10_script', `<svg><script>${'</a '.repeat(15000)}</svg>`],
            ['R11_style', `<svg><style>${'</a '.repeat(15000)}</style></svg>`],
            ['R12_title', `<svg><title>${'</a '.repeat(15000)}</title></svg>`],
            ['R13_quoted', `<svg><script>${'</a x="'.repeat(5000)}</svg>`],
        ] as const;

        for (const [label, payload] of dosVectors) {
            const t0 = performance.now();
            const cleaned = stripDangerousSvgFallback(payload);
            const elapsed = performance.now() - t0;
            expect(elapsed, `stripDangerousSvgFallback(${label})`).toBeLessThan(250);
            expect(cleaned.toLowerCase(), label).not.toContain('<script');
        }
    });
});
