import { describe, it, expect } from 'vitest';
import {
    buildUrlWithParams,
    calculatePasswordEntropy,
    computeAllHashes,
    computeHmacBase64,
    computeHmacHex,
    contrastRatio,
    dateToUnix,
    decodeBase64ToBytes,
    decodeBase64Utf8,
    decodeJwt,
    detectCatastrophicRegex,
    encodeBase64Utf8,
    encodeBytesToBase64,
    generateBulkUuids,
    generateMetaTagsHtml,
    generateSecurePassword,
    generateUuidV4,
    hslToRgb,
    parseUnixTimestamp,
    parseUrlDetails,
    processJSON,
    rgbToHex,
    runRegexMatches,
    runRegexReplace,
    secureRandomInt,
    validateBase64ImageSrc,
} from './developer';
import { REGEX_PRESETS } from '@/components/tools/dev/RegexTesterTool';

describe('Suite 5 — Developer Utilities (JSON, Regex, JWT, CSPRNG Password/UUID, Web Crypto Hash/HMAC, Base64, URL, Unix)', () => {
    describe('JSON Processor, Stats & Error Location', () => {
        it('formats with 2 spaces, 4 spaces, and tabs, minifies, sorts nested keys recursively, and computes UTF-8 stats', () => {
            const raw = '{"z": 1, "a": {"d": 4, "b": "مرحبا"}, "arr": [3, 1, 2]}';
            const fmtTab = processJSON(raw, 'fmt', '\t', true);
            expect(fmtTab.valid).toBe(true);
            expect(fmtTab.output).toContain('\t"a": {');
            expect(fmtTab.output.indexOf('"a"')).toBeLessThan(fmtTab.output.indexOf('"arr"'));
            expect(fmtTab.output.indexOf('"b"')).toBeLessThan(fmtTab.output.indexOf('"d"'));
            expect(fmtTab.stats?.rootType).toBe('object');
            expect(fmtTab.stats?.maxDepth).toBe(2);
            expect(fmtTab.stats?.totalKeys).toBe(5);
            expect(fmtTab.stats?.totalItems).toBe(3);

            const min = processJSON(raw, 'min', 2, true);
            expect(min.output).toBe('{"a":{"b":"مرحبا","d":4},"arr":[3,1,2],"z":1}');
        });

        it('computes line/column error location for multiline syntax errors and handles 200-level deep nesting without stack overflow', () => {
            const bad = '{\n  "ok": true,\n  "bad": [1, 2, ]\n}';
            const res = processJSON(bad, 'fmt');
            expect(res.valid).toBe(false);
            expect(res.error?.line).toBeGreaterThanOrEqual(3);
            expect(res.error?.column).toBeGreaterThanOrEqual(1);
            expect(res.error?.excerpt).toContain('^');

            const empty = processJSON('   ', 'val');
            expect(empty.valid).toBe(false);

            // 200-level deep nesting iterative check
            let deep = '1';
            for (let i = 0; i < 200; i++) deep = `[${deep}]`;
            const deepRes = processJSON(deep, 'val');
            expect(deepRes.valid).toBe(true);
            expect(deepRes.stats?.maxDepth).toBe(200);
        });
    });

    describe('Safe Regex Engine & Replace', () => {
        it('extracts capture groups & optional namedGroups (omitting namedGroups when absent), supports s flag, and guards zero-length loops', () => {
            const saudi = runRegexMatches('(?:\\+966|0)(5\\d{8})', 'g', 'اتصل على 0551234567 أو +966509876543');
            expect(saudi.error).toBeNull();
            expect(saudi.matches).toHaveLength(2);
            expect(saudi.matches[0].groups).toEqual(['551234567']);
            expect('namedGroups' in saudi.matches[0]).toBe(false);

            const named = runRegexMatches('(?<prefix>SA\\d{2})(?<bank>\\d{2})', 'g', 'SA0380000000');
            expect(named.matches[0].namedGroups).toEqual({ prefix: 'SA03', bank: '80' });

            const dotAll = runRegexMatches('start.*end', 's', 'start\nmiddle\nend');
            expect(dotAll.matches).toHaveLength(1);

            const rep = runRegexReplace('(?:\\+966|0)(5\\d{8})', 'g', 'جوال: 0551234567', '+966$1');
            expect(rep.error).toBeNull();
            expect(rep.replacements).toBe(1);
            expect(rep.output).toBe('جوال: +966551234567');

            expect(runRegexReplace('[unclosed', 'g', 'abc', 'x').error).not.toBeNull();
        });
    });

    describe('JWT Decoder (UTF-8 Base64URL & Temporal Claims)', () => {
        const makeJwt = (header: object, payload: object, sig = 'sig_part') =>
            `${encodeBase64Utf8(JSON.stringify(header), true)}.${encodeBase64Utf8(JSON.stringify(payload), true)}.${sig}`;

        it('decodes Arabic UTF-8 payload, evaluates valid/expired/not-yet-valid/no-expiry, and flags alg:none', () => {
            const now = 1_700_000_000_000;
            const validTok = makeJwt(
                { alg: 'HS256', typ: 'JWT' },
                { name: 'ريان الدحيان', iat: 1_699_999_000, nbf: 1_699_999_500, exp: 1_700_003_600 }
            );
            const resValid = decodeJwt(validTok, now);
            expect(resValid.valid).toBe(true);
            if (resValid.valid) {
                expect(resValid.payload.name).toBe('ريان الدحيان');
                expect(resValid.status).toBe('valid');
                expect(resValid.isAlgNone).toBe(false);
            }

            const expiredTok = makeJwt({ alg: 'HS256' }, { exp: 1_699_999_000 });
            const resExp = decodeJwt(expiredTok, now);
            expect(resExp.valid && resExp.status).toBe('expired');

            const futureTok = makeJwt({ alg: 'HS256' }, { nbf: 1_700_001_000, exp: 1_700_005_000 });
            const resFuture = decodeJwt(futureTok, now);
            expect(resFuture.valid && resFuture.status).toBe('not-yet-valid');

            const algNoneTok = makeJwt({ alg: 'none' }, { sub: '1' }, '');
            const resNone = decodeJwt(algNoneTok, now);
            expect(resNone.valid && resNone.isAlgNone).toBe(true);
            expect(resNone.valid && resNone.status).toBe('no-expiry');

            expect(decodeJwt('a.b').valid).toBe(false);
            expect(decodeJwt(`${encodeBase64Utf8('"primitive"', true)}.${encodeBase64Utf8('{}', true)}.sig`).valid).toBe(false);
        });
    });

    describe('CSPRNG Password, UUID v4 & Web Crypto SHA/HMAC', () => {
        it('generates unbiased random ints, enforces charsets & ambiguous exclusion, and validates UUID v4', () => {
            for (let i = 0; i < 200; i++) {
                const v = secureRandomInt(17);
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThan(17);
            }
            expect(() => secureRandomInt(0)).toThrow();

            const pwd = generateSecurePassword({
                length: 24,
                upper: true,
                lower: true,
                digits: true,
                symbols: true,
                excludeAmbiguous: true,
            });
            expect(pwd).toHaveLength(24);
            expect(pwd).toMatch(/[A-Z]/);
            expect(pwd).toMatch(/[a-z]/);
            expect(pwd).toMatch(/[0-9]/);
            expect(pwd).not.toMatch(/[0Ool1I|]/);
            expect(
                generateSecurePassword({ length: 12, upper: false, lower: false, digits: false, symbols: false })
            ).toBe('');

            const ent = calculatePasswordEntropy(16, { upper: true, lower: true, digits: true, symbols: true });
            expect(ent.entropyBits).toBeGreaterThan(95);
            expect(ent.level).toBe('very-strong');

            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
            expect(generateUuidV4()).toMatch(uuidRegex);
            const bulk = generateBulkUuids(50);
            expect(new Set(bulk).size).toBe(50);
        });

        it('computes exact known Web Crypto SHA-256 and HMAC-SHA256 vectors', async () => {
            const hashes = await computeAllHashes('hello');
            expect(hashes['SHA-256']).toBe('2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
            expect(hashes['SHA-512']).toHaveLength(128);

            const binaryHashes = await computeAllHashes(new Uint8Array([104, 101, 108, 108, 111]));
            expect(binaryHashes['SHA-256']).toBe(hashes['SHA-256']);

            const hmac = await computeHmacHex('message', 'secret', 'SHA-256');
            expect(hmac).toBe('8b5f48702995c1598c573db1e21866a9b825d4a794d169d7060a03605796360b');

            await expect(computeHmacHex('message', '')).rejects.toThrow('يرجى إدخال المفتاح السري');
            await expect(computeHmacBase64('message', '')).rejects.toThrow('يرجى إدخال المفتاح السري');
        });
    });

    describe('Binary Base64, URL Query Builder, Unix Timestamp & Base64 Image Validator', () => {
        it('round-trips arbitrary bytes 0x00..0xFF and rejects invalid Base64 including malformed padding', () => {
            const allBytes = new Uint8Array(256);
            for (let i = 0; i < 256; i++) allBytes[i] = i;
            const b64 = encodeBytesToBase64(allBytes);
            expect(decodeBase64ToBytes(b64)).toEqual(allBytes);

            // Unpadded Base64URL remains supported
            expect(decodeBase64ToBytes('AA')).toEqual(new Uint8Array([0]));

            for (const bad of ['!!!', 'abcde', '==', 'A==', 'AA=', 'A===', 'A']) {
                expect(() => decodeBase64Utf8(bad), `Expected "${bad}" to throw Arabic error`).toThrow(
                    'نص Base64 غير صالح'
                );
            }
        });

        it('parses and rebuilds Arabic URL query params cleanly, trims hash, and blocks non-HTTP(S) schemes', () => {
            const parsed = parseUrlDetails('https://www.ri88.org/tools?q=%D8%B2%D9%83%D8%A7%D8%A9&tag=a&tag=b#top');
            expect(parsed.valid).toBe(true);
            if (!parsed.valid) return;
            expect(parsed.params).toEqual([
                { key: 'q', value: 'زكاة' },
                { key: 'tag', value: 'a' },
                { key: 'tag', value: 'b' },
            ]);
            const rebuilt = buildUrlWithParams(parsed.baseWithoutQuery, parsed.params, parsed.hash);
            expect(rebuilt).toContain('tag=a&tag=b');
            expect(rebuilt.endsWith('#top')).toBe(true);

            // Trimmed hash
            expect(buildUrlWithParams('https://www.ri88.org', [], '  #sec  ')).toBe('https://www.ri88.org/#sec');

            // Bare hosts and localhost:port remain valid
            const bare = parseUrlDetails('www.ri88.org/tools?a=1');
            expect(bare.valid && bare.host).toBe('www.ri88.org');
            const local = parseUrlDetails('localhost:3000/test');
            expect(local.valid && local.host).toBe('localhost:3000');

            // Reject non-HTTP(S) URI schemes
            for (const bad of [
                'ftp://example.com',
                'file:///etc/passwd',
                'mailto:user@example.com',
                'javascript:123',
                'tel:+966551234567',
            ]) {
                expect(parseUrlDetails(bad).valid, `Expected "${bad}" to be invalid`).toBe(false);
            }

            // Meta tags generator rejects javascript: / data: in url
            const safeMeta = generateMetaTagsHtml({
                title: 'T',
                description: 'D',
                url: 'javascript:alert(1)',
                imageUrl: 'javascript:alert(1)',
            });
            expect(safeMeta).not.toContain('javascript:');
            expect(safeMeta).not.toContain('rel="canonical"');
            expect(safeMeta).not.toContain('og:url');
            expect(safeMeta).not.toContain('twitter:url');
        });

        it('parses Unix seconds/milliseconds accurately and validates safe Base64 image URIs', () => {
            const sec = parseUnixTimestamp('1700000000');
            expect(sec.valid && sec.unit).toBe('s');
            expect(sec.valid && sec.milliseconds).toBe(1700000000000);

            const ms = parseUnixTimestamp('1700000000000');
            expect(ms.valid && ms.unit).toBe('ms');

            const zero = parseUnixTimestamp('0');
            expect(zero.valid && zero.iso).toBe('1970-01-01T00:00:00.000Z');
            expect(parseUnixTimestamp('not-a-number').valid).toBe(false);

            const fromDate = dateToUnix(new Date('2026-01-01T00:00:00.000Z'));
            expect(fromDate.seconds).toBe(1767225600);

            expect(validateBase64ImageSrc('javascript:alert(1)').valid).toBe(false);
            expect(validateBase64ImageSrc('data:text/html;base64,PHNjcmlwdD4=').valid).toBe(false);
            expect(validateBase64ImageSrc('data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==').valid).toBe(true);
        });
    });

    describe('Tier 5 Adversarial Hardening (ReDoS, Deep/Proto JSON, Strict Base64 & Color Guards)', () => {
        it('blocks catastrophic ReDoS patterns in <50ms across both runRegexMatches and runRegexReplace', () => {
            const payload = 'a'.repeat(35) + '!';
            const evilPatterns = [
                '(a+)+$',
                '([a-zA-Z]+)*$',
                '(a+){2,}$',
                '(a*)*$',
                '(a|aa)+$',
                '(a|a)+$',
                '(\\w+)\\1+$',
                '.*.*$',
            ];

            for (const pat of evilPatterns) {
                expect(detectCatastrophicRegex(pat), `Expected ReDoS detection for ${pat}`).toBeTruthy();

                const t0 = performance.now();
                const mRes = runRegexMatches(pat, 'g', payload);
                const rRes = runRegexReplace(pat, 'g', payload, 'X');
                const elapsed = performance.now() - t0;

                expect(mRes.error, `Expected match error for ${pat}`).toContain('ReDoS');
                expect(rRes.error, `Expected replace error for ${pat}`).toContain('ReDoS');
                expect(elapsed, `Expected <50ms for ${pat}`).toBeLessThan(50);
            }

            // Disjoint quantified alternation & standard presets remain allowed
            expect(detectCatastrophicRegex('(cat|dog)+')).toBeNull();
            expect(detectCatastrophicRegex('(?:\\+966|0)(5\\d{8})')).toBeNull();
            const repNamed = runRegexReplace('(?<p>SA\\d{2})', 'g', 'SA03', '[$<p>]');
            expect(repNamed.error).toBeNull();
            expect(repNamed.output).toBe('[SA03]');
            expect(repNamed.replacements).toBe(1);
        });

        it('Tier 5 Round 2: blocks all 4 ReDoS bypass classes (optional ?, nullable branch lead, i flag, [\\p{L}]) in <50ms', () => {
            const payload = 'a'.repeat(30) + '!';
            const bypassCases: Array<{ pattern: string; flags: string }> = [
                { pattern: '(aa?)+$', flags: 'g' },
                { pattern: '((?:a)?a)+$', flags: 'g' },
                { pattern: '(a|b?a)+$', flags: 'g' },
                { pattern: '(a|A)+$', flags: 'gi' },
                { pattern: '([a-z]|A)+$', flags: 'gi' },
                { pattern: '([\\p{L}]|a)+$', flags: 'gu' },
                { pattern: '(a+b?)+$', flags: 'g' },
                { pattern: '(a+,?)+$', flags: 'g' },
                { pattern: '([a-z]+.)+$', flags: 'g' },
                { pattern: '(a+,a+)+$', flags: 'g' },
                { pattern: '(a+a?,)+$', flags: 'g' },
            ];

            for (const { pattern, flags } of bypassCases) {
                expect(
                    detectCatastrophicRegex(pattern, flags),
                    `Expected ReDoS block for /${pattern}/${flags}`
                ).toBeTruthy();

                const t0 = performance.now();
                const mRes = runRegexMatches(pattern, flags, payload);
                const rRes = runRegexReplace(pattern, flags, payload, 'X');
                const elapsed = performance.now() - t0;

                expect(mRes.error, `Expected match error for /${pattern}/${flags}`).toContain('ReDoS');
                expect(rRes.error, `Expected replace error for /${pattern}/${flags}`).toContain('ReDoS');
                expect(elapsed, `Expected <50ms for /${pattern}/${flags}`).toBeLessThan(50);
            }
        });

        it('Tier 5 Round 2: allows all 10 everyday linear delimited regexes without false positives', () => {
            const linearCases: Array<{ name: string; pattern: string; sample: string; flags?: string }> = [
                { name: 'IPv4', pattern: '^(\\d{1,3}\\.){3}\\d{1,3}$', sample: '192.168.1.1' },
                { name: 'Domain', pattern: '^([a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,}$', sample: 'www.ri88.org' },
                {
                    name: 'RFC Email',
                    pattern: '^[a-zA-Z0-9._%+-]+@([a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,}$',
                    sample: 'rayyan@mail.ri88.org',
                },
                {
                    name: 'URL path segments',
                    pattern: '^https?:\\/\\/[^/\\s]+(\\/[^\\s/]+)+$',
                    sample: 'https://www.ri88.org/tools/dev-regex',
                },
                { name: 'CSV ints', pattern: '^\\d+(,\\d+)*$', sample: '10,20,30,40' },
                {
                    name: 'SemVer prerelease',
                    pattern: '^\\d+\\.\\d+\\.\\d+(?:-[\\w]+(?:\\.[\\w]+)*)?$',
                    sample: '1.2.3-beta.1',
                },
                {
                    name: 'Arabic words',
                    pattern: '^([\\u0600-\\u06FF]+\\s)+[\\u0600-\\u06FF]+$',
                    sample: 'مرحبا بكم في بوابة الأدوات',
                },
                { name: 'CSV columns', pattern: '^([^,]+,)+[^,]+$', sample: 'name,age,city' },
                { name: 'JSON Pointer', pattern: '^(\\/[^/]+)+$', sample: '/users/0/name' },
                { name: 'Dashed phone', pattern: '^\\d{3}(-\\d{3,4}){2}$', sample: '050-123-4567' },
            ];

            for (const { name, pattern, sample, flags = 'g' } of linearCases) {
                expect(
                    detectCatastrophicRegex(pattern, flags),
                    `False positive ReDoS rejection on ${name}: ${pattern}`
                ).toBeNull();
                const res = runRegexMatches(pattern, flags, sample);
                expect(res.error, `Unexpected error on ${name}`).toBeNull();
                expect(res.matches.length, `Expected match on ${name}`).toBe(1);
                expect(res.matches[0].match).toBe(sample);
            }
        });

        it('Tier 5 Round 3: allows all 7 delimited-identifier linear regexes & all 5 built-in REGEX_PRESETS without false positives', () => {
            const delimitedIdentifierCases: Array<{ name: string; pattern: string; sample: string }> = [
                {
                    name: 'Dotted JS/Java/SQL identifier',
                    pattern: '^[a-zA-Z_][a-zA-Z0-9_]*(?:\\.[a-zA-Z_][a-zA-Z0-9_]*)*$',
                    sample: 'com.ri88.tools',
                },
                {
                    name: 'RFC 1035 domain starting with letter',
                    pattern: '^([a-zA-Z][a-zA-Z0-9-]*\\.)+[a-zA-Z]{2,}$',
                    sample: 'www.ri88.org',
                },
                {
                    name: 'CSS class selector chain',
                    pattern: '^\\.[a-z][a-z0-9-]*(?:\\.[a-z][a-z0-9-]*)*$',
                    sample: '.btn.btn-primary',
                },
                {
                    name: 'Comma-separated programming identifiers',
                    pattern: '^[a-zA-Z_]\\w*(?:,[a-zA-Z_]\\w*)*$',
                    sample: 'id,name,created_at',
                },
                {
                    name: 'Positive non-zero CSV integers',
                    pattern: '^(?:[1-9]\\d*,)+[1-9]\\d*$',
                    sample: '10,20,300',
                },
                {
                    name: 'URL slug path segments',
                    pattern: '^\\/(?:[a-z][a-z0-9-]*\\/)*[a-z][a-z0-9-]*$',
                    sample: '/tools/dev-regex',
                },
                {
                    name: 'Query string parameters',
                    pattern: '^([a-z][a-z0-9_]*=[^&]+&)+[a-z][a-z0-9_]*=[^&]+$',
                    sample: 'a=1&b=2&c=3',
                },
            ];

            for (const { name, pattern, sample } of delimitedIdentifierCases) {
                expect(
                    detectCatastrophicRegex(pattern, 'g'),
                    `False positive ReDoS rejection on ${name}: ${pattern}`
                ).toBeNull();
                const res = runRegexMatches(pattern, 'g', sample);
                expect(res.error, `Unexpected error on ${name}`).toBeNull();
                expect(res.matches.length, `Expected 1 match on ${name}`).toBe(1);
                expect(res.matches[0].match).toBe(sample);
            }

            // All 5 built-in REGEX_PRESETS (including updated linear URL preset #5) must pass cleanly
            expect(REGEX_PRESETS).toHaveLength(5);
            for (const preset of REGEX_PRESETS) {
                expect(
                    detectCatastrophicRegex(preset.pattern, preset.flags),
                    `Built-in preset "${preset.label}" falsely rejected`
                ).toBeNull();
                const mRes = runRegexMatches(preset.pattern, preset.flags, preset.sample);
                expect(mRes.error, `Built-in preset "${preset.label}" match error`).toBeNull();
                expect(mRes.matches.length, `Built-in preset "${preset.label}" expected >=1 match`).toBeGreaterThan(0);

                const rRes = runRegexReplace(preset.pattern, preset.flags, preset.sample, preset.replacement);
                expect(rRes.error, `Built-in preset "${preset.label}" replace error`).toBeNull();
                expect(rRes.replacements).toBeGreaterThan(0);
            }

            // Verify Preset #5 (روابط URL) keeps exact capture groups $1, $2, $3 & replacement behavior
            const urlPreset = REGEX_PRESETS[4];
            expect(urlPreset.pattern).toBe('(https?):\\/\\/([^\\s/]+)(\\/[^\\s]*)?');
            const urlMatches = runRegexMatches(urlPreset.pattern, urlPreset.flags, urlPreset.sample);
            expect(urlMatches.matches).toHaveLength(2);
            expect(urlMatches.matches[0].groups).toEqual(['https', 'www.ri88.org', '/tools']);
            expect(urlMatches.matches[1].groups).toEqual(['https', 'admin.ri88.org', '']);
            const urlRep = runRegexReplace(urlPreset.pattern, urlPreset.flags, urlPreset.sample, urlPreset.replacement);
            expect(urlRep.output).toBe('تصفح www.ri88.org/tools و admin.ri88.org');
        });

        it('Tier 5 Round 3: blocks parenthesized Rule 4 bypasses, \\B bypass, and sliding variable-pair ReDoS in <50ms', () => {
            const round3EvilCases: Array<{ pattern: string; flags: string; payload: string }> = [
                { pattern: '(a+)(a+)$', flags: 'g', payload: 'a'.repeat(4000) + '!' },
                { pattern: '(a+)(a+)(a+)(a+)(a+)(a+)$', flags: 'g', payload: 'a'.repeat(55) + '!' },
                { pattern: '(?:a+)(?:a+)(?:a+)(?:a+)(?:a+)(?:a+)$', flags: 'g', payload: 'a'.repeat(55) + '!' },
                { pattern: '(?:a+b?)a+$', flags: 'g', payload: 'a'.repeat(5000) + '!' },
                { pattern: 'a+\\Ba+\\Ba+\\Ba+\\Ba+\\Ba+$', flags: 'g', payload: 'a'.repeat(50) + '!' },
                { pattern: '(aa+)+$', flags: 'g', payload: 'a'.repeat(30) + '!' },
                { pattern: '((a|aa),)+$', flags: 'g', payload: 'aa,'.repeat(25) + '!' },
                { pattern: '(a+b?a+,)+$', flags: 'g', payload: 'aa,'.repeat(25) + '!' },
                { pattern: '(a?,a+)+$', flags: 'g', payload: 'a,aa,aa,'.repeat(12) + '!' },
                { pattern: '(a+aa+,)+$', flags: 'g', payload: 'aaaa,'.repeat(20) + '!' },
                { pattern: '((?:|a)a)+$', flags: 'g', payload: 'a'.repeat(30) + '!' },
            ];

            for (const { pattern, flags, payload } of round3EvilCases) {
                expect(
                    detectCatastrophicRegex(pattern, flags),
                    `Expected ReDoS block for /${pattern}/${flags}`
                ).toBeTruthy();

                const t0 = performance.now();
                const mRes = runRegexMatches(pattern, flags, payload);
                const rRes = runRegexReplace(pattern, flags, payload, 'X');
                const elapsed = performance.now() - t0;

                expect(mRes.error, `Expected match error for /${pattern}/${flags}`).toContain('ReDoS');
                expect(rRes.error, `Expected replace error for /${pattern}/${flags}`).toContain('ReDoS');
                expect(elapsed, `Expected <50ms for /${pattern}/${flags}`).toBeLessThan(50);
            }
        });

        it('preserves __proto__ verbatim and handles 3,000-level deep JSON with sortKeys=true without stack overflow', () => {
            const protoJson = '{"__proto__":{"isAdmin":true},"b":2,"a":1}';
            const sorted = processJSON(protoJson, 'fmt', 2, true);
            expect(sorted.valid).toBe(true);
            expect(sorted.output).toContain('"__proto__"');
            expect(sorted.output).toContain('"isAdmin": true');
            expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();

            const deepJson = '['.repeat(3000) + '1' + ']'.repeat(3000);
            const deepSorted = processJSON(deepJson, 'min', 2, true);
            expect(deepSorted.valid).toBe(true);
            expect(deepSorted.stats?.maxDepth).toBe(3000);
        });

        it('rejects malformed Base64 padding in validateBase64ImageSrc and guards NaN/Infinity in color helpers', () => {
            for (const bad of [
                'data:image/png;base64,====',
                'data:image/png;base64,A',
                'data:image/png;base64,AA=',
                'data:image/png;base64,A===',
            ]) {
                expect(validateBase64ImageSrc(bad).valid, `Expected invalid for ${bad}`).toBe(false);
            }

            const hexNan = rgbToHex({ r: Number.NaN, g: Number.POSITIVE_INFINITY, b: -10 });
            expect(hexNan).toMatch(/^#[0-9A-F]{6}$/);
            expect(hexNan).not.toContain('NAN');

            const ratioNan = contrastRatio({ r: Number.NaN, g: 0, b: 0 }, { r: 255, g: 255, b: 255 });
            expect(Number.isFinite(ratioNan)).toBe(true);
            expect(ratioNan).toBeGreaterThanOrEqual(1);

            const hslNan = hslToRgb({ h: Number.NaN, s: 50, l: 50 });
            expect(Number.isFinite(hslNan.r)).toBe(true);
            expect(Number.isFinite(hslNan.g)).toBe(true);
            expect(Number.isFinite(hslNan.b)).toBe(true);
        });
    });
});
