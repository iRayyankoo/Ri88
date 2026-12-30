import { describe, expect, it } from 'vitest';
import {
    convertYamlTs,
    jsonToTypeScript,
    jsonToYaml,
    typeScriptToSample,
    yamlToJson,
    yamlToTypeScript,
} from './yamlTs';

describe('yamlTs bidirectional converter & TypeScript engine', () => {
    it('converts JSON <-> YAML bidirectionally preserving Arabic UTF-8 strings and nested arrays', () => {
        const inputJson = JSON.stringify({
            platform: 'Ri88',
            city: 'الرياض',
            free: true,
            items: [
                { id: 1, title: 'أداة المطورين' },
                { id: 2, title: 'محول البيانات' },
            ],
        });

        const yamlRes = jsonToYaml(inputJson, 2);
        expect(yamlRes.ok).toBe(true);
        expect(yamlRes.output).toContain('city: الرياض');

        const backToJson = yamlToJson(yamlRes.output, 2);
        expect(backToJson.ok).toBe(true);
        expect(JSON.parse(backToJson.output)).toEqual(JSON.parse(inputJson));
    });

    it('infers TypeScript interfaces with readonly, optional, export, type kind, heterogeneous arrays, empty arrays, and quoted keys', () => {
        const sample = JSON.stringify({
            userId: 42,
            'first-name': 'سارة العتيبي',
            emptyList: [],
            mixedPrimitives: [1, 'two', true, null],
            records: [
                { id: 1, label: 'أول' },
                { id: 2, label: 'ثاني', extra: true },
            ],
        });

        const tsInterface = jsonToTypeScript(sample, {
            rootName: 'UserPayload',
            readonlyFields: true,
            optionalFields: true,
            exportTypes: true,
            declarationKind: 'interface',
        });

        expect(tsInterface.ok).toBe(true);
        expect(tsInterface.output).toContain('export interface UserPayload {');
        expect(tsInterface.output).toContain('readonly userId?: number;');
        expect(tsInterface.output).toContain('readonly "first-name"?: string;');
        expect(tsInterface.output).toContain('readonly unknown[]');
        expect(tsInterface.output).toContain('(number | string | boolean | null)[]');
        expect(tsInterface.output).toContain('export interface Record {');

        // Without global optionalFields, partial array property `extra` MUST still be optional `?`
        const tsType = jsonToTypeScript(sample, {
            rootName: 'UserPayload',
            readonlyFields: false,
            optionalFields: false,
            exportTypes: false,
            declarationKind: 'type',
        });

        expect(tsType.ok).toBe(true);
        expect(tsType.output).toContain('type UserPayload = {');
        expect(tsType.output).toContain('id: number;');
        expect(tsType.output).toContain('extra?: boolean;');
    });

    it('resolves duplicate nested interface name collisions cleanly and reuses identical shapes', () => {
        const colliding = JSON.stringify({
            user: { meta: { id: 1, role: 'admin' } },
            order: { meta: { total: 250, currency: 'SAR' } },
            backupUser: { meta: { id: 2, role: 'editor' } },
        });

        const res = jsonToTypeScript(colliding, { rootName: 'RootData' });
        expect(res.ok).toBe(true);
        // Should define distinct interfaces for User's Meta vs Order's Meta
        expect(res.output).toContain('export interface Meta {');
        expect(res.output).toContain('export interface OrderMeta {');
        // backupUser.meta matches user.meta structurally and reuses Meta
        const metaDecls = res.output.match(/export interface .*Meta \{/g) ?? [];
        expect(metaDecls.length).toBe(2);
    });

    it('handles multi-document YAML, scalar/null YAML, and YAML -> TypeScript cleanly', () => {
        const multiDoc = `id: 1\nname: أول\n---\nid: 2\nname: ثاني`;
        const multiJson = yamlToJson(multiDoc);
        expect(multiJson.ok).toBe(true);
        expect(JSON.parse(multiJson.output)).toEqual([
            { id: 1, name: 'أول' },
            { id: 2, name: 'ثاني' },
        ]);

        const scalarTs = yamlToTypeScript('42', { rootName: 'Answer' });
        expect(scalarTs.ok).toBe(true);
        expect(scalarTs.output).toBe('export type Answer = number;');

        const nullTs = yamlToTypeScript('null', { rootName: 'EmptyVal' });
        expect(nullTs.ok).toBe(true);
        expect(nullTs.output).toBe('export type EmptyVal = null;');
    });

    it('parses TypeScript interfaces with comments, unions, arrays, tuples, Record, nested refs, and recursion cycle guard', () => {
        const tsSource = `
// Top comment with URL https://www.ri88.org
export interface RootOrder {
  readonly id: number;
  /* Multi-line comment */
  status: 'paid' | 'pending';
  "customer-name"?: string;
  tags: string[];
  coords: [number, number];
  metadata: Record<string, string>;
  node?: TreeNode;
}

export interface TreeNode {
  label: string;
  next?: TreeNode;
}
`;

        const jsonRes = typeScriptToSample(tsSource, 'json', 2);
        expect(jsonRes.ok).toBe(true);
        const parsed = JSON.parse(jsonRes.output) as Record<string, unknown>;
        expect(typeof parsed.id).toBe('number');
        expect(parsed.status).toBe('paid');
        expect(typeof parsed['customer-name']).toBe('string');
        expect(Array.isArray(parsed.tags)).toBe(true);
        expect(Array.isArray(parsed.coords)).toBe(true);
        expect((parsed.coords as unknown[]).length).toBe(2);
        expect(typeof parsed.node).toBe('object');
        // Cycle guard stops infinite recursion on TreeNode.next
        expect((parsed.node as Record<string, unknown>).next).toBeNull();

        const yamlRes = convertYamlTs(tsSource, 'ts-to-yaml');
        expect(yamlRes.ok).toBe(true);
        expect(yamlRes.output).toContain('status: paid');
    });

    it('prevents prototype pollution from __proto__, constructor, and prototype keys', () => {
        const maliciousYaml = `__proto__:\n  polluted: true\nconstructor:\n  prototype:\n    pwned: 1\nsafe: ok\n`;
        const res = yamlToJson(maliciousYaml);
        expect(res.ok).toBe(true);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
        expect(({} as Record<string, unknown>).pwned).toBeUndefined();

        const tsRes = yamlToTypeScript(maliciousYaml);
        expect(tsRes.ok).toBe(true);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    });

    it('rejects circular YAML aliases and alias bombs cleanly with Arabic error messages', () => {
        const circularYaml = `a: &loop\n  self: *loop\n`;
        const circularRes = yamlToJson(circularYaml);
        expect(circularRes.ok).toBe(false);
        expect(circularRes.error?.messageAr).toMatch(/مرجع دائري|Circular/i);

        const aliasBomb = [
            'a: &a ["lol", "lol"]',
            'b: &b [*a, *a, *a, *a, *a]',
            'c: &c [*b, *b, *b, *b, *b]',
            'd: &d [*c, *c, *c, *c, *c]',
            'e: [*d, *d, *d, *d, *d]',
        ].join('\n');
        const bombRes = yamlToJson(aliasBomb);
        expect(bombRes.ok).toBe(false);
        expect(bombRes.error).not.toBeNull();
    });

    it('returns structured Arabic diagnostics with line/column on malformed JSON and YAML', () => {
        const badJson = '{\n  "a": 1,\n  "b": \n}';
        const jsonErr = jsonToYaml(badJson);
        expect(jsonErr.ok).toBe(false);
        expect(jsonErr.error?.messageAr).toContain('خطأ في صياغة JSON');
        expect(jsonErr.error?.line).toBe(4);
        expect(jsonErr.error?.column).toBe(1);

        const badJsonIdent = '{\n  "a": 1,\n  "c": undefined\n}';
        const jsonIdentErr = jsonToYaml(badJsonIdent);
        expect(jsonIdentErr.ok).toBe(false);
        expect(jsonIdentErr.error?.line).toBe(3);
        expect(jsonIdentErr.error?.column).toBe(8);

        const badYaml = 'key: [1, 2\n  broken: : value';
        const yamlErr = yamlToJson(badYaml);
        expect(yamlErr.ok).toBe(false);
        expect(yamlErr.error?.messageAr).toContain('خطأ في صياغة YAML');
        expect(yamlErr.error?.line).not.toBeNull();
    });

    it('prevents root declaration name self-collision (TS2300) across interface, type, default RootObject, nested shapes, and root arrays', () => {
        const extractDeclNames = (tsCode: string): string[] => {
            const names: string[] = [];
            const re = /^(?:export\s+)?(?:interface|type)\s+([A-Za-z_$][A-Za-z0-9_$]*)/gm;
            let match: RegExpExecArray | null;
            while ((match = re.exec(tsCode)) !== null) {
                names.push(match[1]);
            }
            return names;
        };

        const ifaceRes = jsonToTypeScript('{"data":{"id":1},"ok":true}', {
            rootName: 'Data',
            declarationKind: 'interface',
        });
        expect(ifaceRes.ok).toBe(true);
        const ifaceNames = extractDeclNames(ifaceRes.output);
        expect(new Set(ifaceNames).size).toBe(ifaceNames.length);
        expect(ifaceNames.filter((n) => n === 'Data')).toHaveLength(1);
        expect(ifaceRes.output).toContain('data: DataItem;');

        const typeRes = jsonToTypeScript('{"data":{"id":1},"ok":true}', {
            rootName: 'Data',
            declarationKind: 'type',
        });
        expect(typeRes.ok).toBe(true);
        const typeNames = extractDeclNames(typeRes.output);
        expect(new Set(typeNames).size).toBe(typeNames.length);
        expect(typeNames.filter((n) => n === 'Data')).toHaveLength(1);

        const yamlUserRes = yamlToTypeScript('user:\n  id: 1\nactive: true', {
            rootName: 'User',
        });
        expect(yamlUserRes.ok).toBe(true);
        const yamlUserNames = extractDeclNames(yamlUserRes.output);
        expect(new Set(yamlUserNames).size).toBe(yamlUserNames.length);
        expect(yamlUserNames.filter((n) => n === 'User')).toHaveLength(1);

        const defaultRootRes = jsonToTypeScript('{"rootObject":{"x":1},"y":"hello"}');
        expect(defaultRootRes.ok).toBe(true);
        const defaultRootNames = extractDeclNames(defaultRootRes.output);
        expect(new Set(defaultRootNames).size).toBe(defaultRootNames.length);
        expect(defaultRootNames.filter((n) => n === 'RootObject')).toHaveLength(1);

        const rootArrayRes = jsonToTypeScript('[{"user":{"id":1}}]', { rootName: 'User' });
        expect(rootArrayRes.ok).toBe(true);
        const rootArrayNames = extractDeclNames(rootArrayRes.output);
        expect(new Set(rootArrayNames).size).toBe(rootArrayNames.length);
        expect(rootArrayNames.filter((n) => n === 'User')).toHaveLength(1);
        expect(rootArrayNames).toContain('UserItem');
        expect(rootArrayNames).toContain('UserItemUser');

        const identicalNested = jsonToTypeScript('{"data":{"id":1},"nested":{"data":{"id":2}}}', {
            rootName: 'Data',
        });
        expect(identicalNested.ok).toBe(true);
        const identicalNames = extractDeclNames(identicalNested.output);
        expect(new Set(identicalNames).size).toBe(identicalNames.length);
        expect(identicalNames.filter((n) => n === 'Data')).toHaveLength(1);
        expect(identicalNames).toEqual(['Data', 'DataItem', 'Nested']);

        const distinctNested = jsonToTypeScript(
            '{"data":{"id":1},"nested":{"data":{"label":"hi"}}}',
            { rootName: 'Data' }
        );
        expect(distinctNested.ok).toBe(true);
        const distinctNames = extractDeclNames(distinctNested.output);
        expect(new Set(distinctNames).size).toBe(distinctNames.length);
        expect(distinctNames).toEqual(['Data', 'DataItem', 'NestedData', 'Nested']);
    });

    it('parses semicolon-less type aliases, multi-line unions, and selects the unreferenced root declaration', () => {
        const case1 = `
interface User { status: Status; item: Item; }
type Status = 'active' | 'inactive'
interface Item { code: string; }
`;
        const res1 = typeScriptToSample(case1, 'json');
        expect(res1.ok).toBe(true);
        expect(res1.meta?.interfaceCount).toBe(3);
        expect(JSON.parse(res1.output)).toEqual({
            status: 'active',
            item: { code: 'sample' },
        });

        const case2 = `
type Status = 'a' | 'b'
interface User { status: Status
 id: number }
`;
        const res2 = typeScriptToSample(case2, 'json');
        expect(res2.ok).toBe(true);
        expect(res2.meta?.interfaceCount).toBe(2);
        const parsed2 = JSON.parse(res2.output) as Record<string, unknown>;
        expect(parsed2.status).toBe('a');
        expect(typeof parsed2.id).toBe('number');

        const case3 = `
type Status =
  | 'active'
  | 'inactive'
interface Item { code: string; status: Status }
`;
        const res3 = typeScriptToSample(case3, 'json');
        expect(res3.ok).toBe(true);
        expect(res3.meta?.interfaceCount).toBe(2);
        expect(JSON.parse(res3.output)).toEqual({
            code: 'sample',
            status: 'active',
        });

        const case4 = `export type RootArray = Item[];\nexport interface Item { id: number; }`;
        const res4 = typeScriptToSample(case4, 'json');
        expect(res4.ok).toBe(true);
        expect(JSON.parse(res4.output)).toEqual([{ id: 101 }]);
    });

    it('Tier 5: rejects deeply nested JSON & YAML (depth 1000/2000) cleanly in <100ms without SIGABRT or RangeError across ALL 6 modes', () => {
        const deepObj1000 = '{"a":'.repeat(1000) + '1' + '}'.repeat(1000);
        const deepArr2000 = '['.repeat(2000) + '1' + ']'.repeat(2000);
        const deepYamlBlock1000 =
            Array.from({ length: 1000 }, (_, i) => `${'  '.repeat(i)}k${i}:`).join('\n') +
            `\n${'  '.repeat(1000)}leaf: 1`;

        const allModes = [
            'json-to-yaml',
            'json-to-ts',
            'yaml-to-json',
            'yaml-to-ts',
            'ts-to-json',
            'ts-to-yaml',
        ] as const;

        for (const payload of [deepObj1000, deepArr2000]) {
            for (const mode of allModes) {
                const t0 = performance.now();
                const res = convertYamlTs(payload, mode);
                const elapsed = performance.now() - t0;
                expect(res.ok).toBe(false);
                expect(res.error?.messageAr).toBeTruthy();
                if (
                    mode === 'json-to-yaml' ||
                    mode === 'json-to-ts' ||
                    mode === 'yaml-to-json' ||
                    mode === 'yaml-to-ts'
                ) {
                    expect(res.error?.messageAr).toContain('128');
                }
                expect(elapsed).toBeLessThan(100);
            }
        }

        // Back-to-back yaml-to-json & yaml-to-ts on deepYamlBlock1000 + remaining modes
        for (const mode of allModes) {
            const t0 = performance.now();
            const res = convertYamlTs(deepYamlBlock1000, mode);
            const elapsed = performance.now() - t0;
            expect(res.ok).toBe(false);
            expect(res.error?.messageAr).toBeTruthy();
            if (mode === 'yaml-to-json' || mode === 'yaml-to-ts') {
                expect(res.error?.messageAr).toContain('128');
            }
            expect(elapsed).toBeLessThan(100);
        }

        // Round 3 structural YAML bypass regressions (--- inline, chained ? / - ?, plain-scalar quotes, fake block scalar |, mixed block+flow, explicit-key nesting)
        const deepYamlBlock300 =
            Array.from({ length: 300 }, (_, i) => `${'  '.repeat(i)}k${i}:`).join('\n') +
            `\n${'  '.repeat(300)}leaf: 1`;
        const mixedBlockFlow =
            Array.from({ length: 70 }, (_, i) => `${'  '.repeat(i)}k${i}:`).join('\n') +
            `\n${'  '.repeat(70)}v: ${'{"a":'.repeat(70)}1${'}'.repeat(70)}`;
        const explicitBlock150 =
            Array.from({ length: 150 }, (_, i) => `${'  '.repeat(i)}? k${i}\n${'  '.repeat(i)}:`).join('\n') +
            `\n${'  '.repeat(150)}leaf: 1`;

        const yamlBypassPayloads: readonly string[] = [
            '--- ' + deepObj1000,
            '--- ' + '['.repeat(1000) + '1' + ']'.repeat(1000),
            '---\t' + deepObj1000,
            '? '.repeat(300) + 'a: 1',
            '? '.repeat(500) + 'a: 1',
            '? '.repeat(1000) + 'a',
            '- ? '.repeat(200) + 'a: 1',
            '- '.repeat(200) + 'a',
            "x: hello, 'world\ny: " + deepObj1000,
            "x: a:'b\ny: " + deepObj1000,
            "url: http://foo:'\nx: " + '['.repeat(1000) + '1' + ']'.repeat(1000),
            'url: http://foo:"\nx: ' + '['.repeat(1000) + '1' + ']'.repeat(1000),
            "a: foo,'\nx: " + '['.repeat(1000) + '1' + ']'.repeat(1000),
            '- a: foo |\n  b: ' + '['.repeat(1000) + '1' + ']'.repeat(1000),
            deepYamlBlock300,
            mixedBlockFlow,
            explicitBlock150,
        ];

        for (const payload of yamlBypassPayloads) {
            for (const mode of ['yaml-to-json', 'yaml-to-ts'] as const) {
                const t0 = performance.now();
                const res = convertYamlTs(payload, mode);
                const elapsed = performance.now() - t0;
                expect(res.ok).toBe(false);
                expect(res.error?.messageAr).toContain('128');
                expect(elapsed).toBeLessThan(50);
            }
        }
    });

    it('Tier 5: pre-parse YAML depth guard has ZERO false positives on plain scalars, root col-0 block scalars, multiline quotes, CRLF, and valid 100-level nested YAML/JSON', () => {
        const deepBlockScalarYaml = [
            'title: "don\'t fail on { [ { [ ' + '{'.repeat(200) + ' ] }"',
            "singleQuoted: 'literal ''quoted'' " + '['.repeat(200) + " end'",
            "plainApostrophe: it's totally fine and doesn't break",
            'literalBlock: |',
            '  ' + '{'.repeat(200),
            '    deeply indented prose line 1',
            '      deeply indented prose line 2',
            '        ' + '['.repeat(200),
            'foldedBlock: >-',
            '  paragraph with ' + '{'.repeat(180) + ' inside',
            '    indented continuation line',
            '# comment with ' + '{'.repeat(250),
            'ok: true',
        ].join('\n');

        const scalarRes = convertYamlTs(deepBlockScalarYaml, 'yaml-to-json');
        expect(scalarRes.ok).toBe(true);
        const parsedScalar = JSON.parse(scalarRes.output) as Record<string, unknown>;
        expect(parsedScalar.ok).toBe(true);
        expect(parsedScalar.plainApostrophe).toBe("it's totally fine and doesn't break");
        expect(String(parsedScalar.literalBlock)).toContain('{'.repeat(200));

        // Plain scalar containing >128 literal braces must NOT false-positive
        const plainBraces = 'template: hello ' + '{'.repeat(150);
        const plainBracesRes = convertYamlTs(plainBraces, 'yaml-to-json');
        expect(plainBracesRes.ok).toBe(true);
        expect((JSON.parse(plainBracesRes.output) as { template: string }).template).toBe(
            'hello ' + '{'.repeat(150)
        );
        expect(convertYamlTs(plainBraces, 'yaml-to-ts').ok).toBe(true);

        // Root column-0 block scalar containing >128 literal braces must NOT false-positive
        const rootBlockScalar = '|\n' + '{'.repeat(200);
        const rootBlockRes = convertYamlTs(rootBlockScalar, 'yaml-to-json');
        expect(rootBlockRes.ok).toBe(true);
        expect(JSON.parse(rootBlockRes.output)).toBe('{'.repeat(200) + '\n');
        expect(convertYamlTs(rootBlockScalar, 'yaml-to-ts').ok).toBe(true);

        // Valid --- document, compact JSON inside YAML, and CRLF YAML
        expect(convertYamlTs('---\nname: Ri88\nitems:\n  - a\n  - b', 'yaml-to-json').ok).toBe(true);
        expect(convertYamlTs('{"a":"b","c":[1,2,3]}', 'yaml-to-json').ok).toBe(true);
        expect(convertYamlTs('a: 1\r\nb:\r\n  c: [1, 2]\r\n', 'yaml-to-json').ok).toBe(true);

        // Valid 100-level nested block YAML parses cleanly in BOTH yaml-to-json and yaml-to-ts (no double depth increment)
        const valid100Yaml =
            Array.from({ length: 99 }, (_, i) => `${'  '.repeat(i)}level${i}:`).join('\n') +
            `\n${'  '.repeat(99)}leaf: 42`;
        const validJsonRes = convertYamlTs(valid100Yaml, 'yaml-to-json');
        expect(validJsonRes.ok).toBe(true);
        expect(validJsonRes.output).toContain('"leaf": 42');

        const validTsRes = convertYamlTs(valid100Yaml, 'yaml-to-ts');
        expect(validTsRes.ok).toBe(true);
        expect(validTsRes.output).toContain('leaf: number;');

        // Valid 100-level JSON succeeds in json-to-ts while 129-level JSON is rejected cleanly
        const valid100Json = '{"a":'.repeat(100) + '1' + '}'.repeat(100);
        expect(convertYamlTs(valid100Json, 'json-to-ts').ok).toBe(true);
        const over129Json = '{"a":'.repeat(129) + '1' + '}'.repeat(129);
        const over129Res = convertYamlTs(over129Json, 'json-to-ts');
        expect(over129Res.ok).toBe(false);
        expect(over129Res.error?.messageAr).toContain('128');
    });

    it('Tier 5: handles interface extends, type object intersections, escaped quoted keys, and arrow functions inside generics', () => {
        // 1) interface extends selects Child as root and inherits Base fields
        const extRes = typeScriptToSample(
            `interface Base { id: number }\ninterface Child extends Base { name: string }`,
            'json'
        );
        expect(extRes.ok).toBe(true);
        expect(JSON.parse(extRes.output)).toEqual({
            id: 101,
            name: 'منصة Ri88',
        });

        // 2) type X = { ... } & { ... } preserves both sides of intersection
        const interRes = typeScriptToSample(
            `type Combined = { a: string } & { b: number };`,
            'json'
        );
        expect(interRes.ok).toBe(true);
        expect(JSON.parse(interRes.output)).toEqual({
            a: 'sample',
            b: 42,
        });

        // 3) escaped quoted keys unescape accurately without double-escaping
        const escRes = typeScriptToSample(
            `interface Escaped { "a\\"b": string; "line\\nkey": number; 'single\\'q': boolean }`,
            'json'
        );
        expect(escRes.ok).toBe(true);
        const parsedEsc = JSON.parse(escRes.output) as Record<string, unknown>;
        expect(parsedEsc['a"b']).toBe('sample');
        expect(parsedEsc['line\nkey']).toBe(42);
        expect(parsedEsc["single'q"]).toBe(true);

        // 4) arrow function inside generic parameter does not break splitObjectMembers
        const arrowRes = typeScriptToSample(
            `interface HandlerBox { cb: Record<string, () => void>; title: string }`,
            'json'
        );
        expect(arrowRes.ok).toBe(true);
        const parsedArrow = JSON.parse(arrowRes.output) as Record<string, unknown>;
        expect(parsedArrow).toHaveProperty('cb');
        expect(parsedArrow.title).toBe('منصة Ri88');
    });
});
