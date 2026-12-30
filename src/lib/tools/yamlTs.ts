import { Lexer, Parser, parse, parseAllDocuments, stringify, YAMLParseError } from 'yaml';

export type YamlTsMode =
    | 'json-to-yaml'
    | 'yaml-to-json'
    | 'json-to-ts'
    | 'yaml-to-ts'
    | 'ts-to-json'
    | 'ts-to-yaml';

export interface TsGenOptions {
    rootName: string;
    readonlyFields: boolean;
    optionalFields: boolean;
    exportTypes: boolean;
    declarationKind: 'interface' | 'type';
}

export interface SyntaxDiagnostic {
    messageAr: string;
    detail: string;
    line: number | null;
    column: number | null;
}

export interface ConversionResult {
    ok: boolean;
    output: string;
    error: SyntaxDiagnostic | null;
    meta?: {
        interfaceCount?: number;
        lineCount: number;
    };
}

const DEFAULT_TS_OPTIONS: TsGenOptions = {
    rootName: 'RootObject',
    readonlyFields: false,
    optionalFields: false,
    exportTypes: true,
    declarationKind: 'interface',
};

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const IDENTIFIER_REGEX = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const YAML_PARSE_OPTIONS = { maxAliasCount: 25, uniqueKeys: true } as const;
const NEXT_TS_DECL_LOOKAHEAD = /^\s*(?:export\s+)?(?:interface|type)\s+[A-Za-z_$]/;
const JSON_NUMBER_STICKY = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const JSON_HEX4_STICKY = /[0-9a-fA-F]{4}/y;

function countLines(text: string): number {
    if (!text) return 0;
    return text.split('\n').length;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        return false;
    }
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
}

function defineSafeProperty(target: Record<string, unknown>, key: string, value: unknown): void {
    Object.defineProperty(target, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true,
    });
}

const MAX_NESTING_DEPTH = 128;
const MAX_DEPTH_ERROR_AR = `تجاوز عمق التداخل الحد الآمن المسموح (${MAX_NESTING_DEPTH} مستوى)`;

class NestingDepthError extends Error {
    constructor() {
        super(`Maximum nesting depth exceeded (${MAX_NESTING_DEPTH})`);
        this.name = 'NestingDepthError';
    }
}

function formatUnexpectedDiagnostic(err: unknown, fallbackAr: string): SyntaxDiagnostic {
    if (
        err instanceof NestingDepthError ||
        (err instanceof RangeError && /stack/i.test(err.message))
    ) {
        return {
            messageAr: MAX_DEPTH_ERROR_AR,
            detail: err instanceof Error ? err.message : 'Maximum nesting depth exceeded',
            line: null,
            column: null,
        };
    }
    return {
        messageAr: fallbackAr,
        detail: err instanceof Error ? err.message : String(err),
        line: null,
        column: null,
    };
}

function hasCircularReference(value: unknown, seen = new WeakSet<object>(), depth = 0): boolean {
    if (depth > MAX_NESTING_DEPTH) {
        throw new NestingDepthError();
    }
    if (value === null || typeof value !== 'object') return false;
    if (seen.has(value)) return true;
    seen.add(value);

    if (Array.isArray(value)) {
        for (const item of value) {
            if (hasCircularReference(item, seen, depth + 1)) return true;
        }
    } else {
        for (const key of Object.keys(value)) {
            const child = (value as Record<string, unknown>)[key];
            if (hasCircularReference(child, seen, depth + 1)) return true;
        }
    }

    seen.delete(value);
    return false;
}

/**
 * Clones parsed structures onto null-prototype containers so keys like
 * `__proto__`, `constructor`, or `prototype` can never mutate Object.prototype.
 */
function cloneSafeValue(value: unknown, depth = 0): unknown {
    if (depth > MAX_NESTING_DEPTH) {
        throw new NestingDepthError();
    }
    if (value === null || typeof value !== 'object') {
        return value;
    }
    if (Array.isArray(value)) {
        return value.map((item) => cloneSafeValue(item, depth + 1));
    }
    const safeObj = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
        const rawVal = (value as Record<string, unknown>)[key];
        defineSafeProperty(safeObj, key, cloneSafeValue(rawVal, depth + 1));
    }
    return safeObj;
}

function offsetToLineColumn(source: string, offset: number): { line: number; column: number } {
    const safeOffset = Math.max(0, Math.min(source.length, offset));
    let line = 1;
    let column = 1;
    for (let i = 0; i < safeOffset; i += 1) {
        if (source.charCodeAt(i) === 10) {
            line += 1;
            column = 1;
        } else {
            column += 1;
        }
    }
    return { line, column };
}

function locateJsonSyntaxError(src: string): { line: number; column: number } | null {
    let i = 0;
    let errorOffset: number | null = null;

    const fail = (pos: number): false => {
        if (errorOffset === null) errorOffset = pos;
        return false;
    };

    const skipWs = (): void => {
        while (i < src.length) {
            const c = src.charCodeAt(i);
            if (c === 32 || c === 9 || c === 10 || c === 13) i += 1;
            else break;
        }
    };

    const parseString = (): boolean => {
        if (src[i] !== '"') return fail(i);
        i += 1;
        while (i < src.length) {
            const c = src.charCodeAt(i);
            if (c < 0x20) return fail(i);
            if (c === 92) {
                i += 1;
                if (i >= src.length) return fail(i);
                const esc = src[i];
                if (!'"\\/bfnrtu'.includes(esc)) return fail(i);
                if (esc === 'u') {
                    JSON_HEX4_STICKY.lastIndex = i + 1;
                    if (!JSON_HEX4_STICKY.test(src)) return fail(i + 1);
                    i += 5;
                } else {
                    i += 1;
                }
                continue;
            }
            if (c === 34) {
                i += 1;
                return true;
            }
            i += 1;
        }
        return fail(i);
    };

    const parseValue = (depth: number): boolean => {
        if (depth > 256) return false;
        skipWs();
        if (i >= src.length) return fail(i);
        const ch = src[i];
        if (ch === '{') {
            i += 1;
            skipWs();
            if (src[i] === '}') {
                i += 1;
                return true;
            }
            while (true) {
                skipWs();
                if (!parseString()) return false;
                skipWs();
                if (src[i] !== ':') return fail(i);
                i += 1;
                if (!parseValue(depth + 1)) return false;
                skipWs();
                if (src[i] === ',') {
                    i += 1;
                    continue;
                }
                if (src[i] === '}') {
                    i += 1;
                    return true;
                }
                return fail(i);
            }
        }
        if (ch === '[') {
            i += 1;
            skipWs();
            if (src[i] === ']') {
                i += 1;
                return true;
            }
            while (true) {
                if (!parseValue(depth + 1)) return false;
                skipWs();
                if (src[i] === ',') {
                    i += 1;
                    continue;
                }
                if (src[i] === ']') {
                    i += 1;
                    return true;
                }
                return fail(i);
            }
        }
        if (ch === '"') return parseString();
        if (ch === 't' && src.startsWith('true', i)) {
            i += 4;
            return true;
        }
        if (ch === 'f' && src.startsWith('false', i)) {
            i += 5;
            return true;
        }
        if (ch === 'n' && src.startsWith('null', i)) {
            i += 4;
            return true;
        }
        if (ch === '-' || (ch >= '0' && ch <= '9')) {
            JSON_NUMBER_STICKY.lastIndex = i;
            const match = JSON_NUMBER_STICKY.exec(src);
            if (match) {
                i += match[0].length;
                return true;
            }
            return fail(i);
        }
        return fail(i);
    };

    if (parseValue(0)) {
        skipWs();
        if (i < src.length) fail(i);
    }
    return errorOffset !== null ? offsetToLineColumn(src, errorOffset) : null;
}

function parseJsonSafe(jsonText: string): { ok: true; value: unknown } | { ok: false; error: SyntaxDiagnostic } {
    const trimmed = jsonText.trim();
    if (!trimmed) {
        return {
            ok: false,
            error: {
                messageAr: 'يرجى إدخال كود JSON للتحويل',
                detail: 'Empty JSON input',
                line: 1,
                column: 1,
            },
        };
    }
    try {
        const parsed: unknown = JSON.parse(trimmed);
        return { ok: true, value: cloneSafeValue(parsed) };
    } catch (err) {
        if (
            err instanceof NestingDepthError ||
            (err instanceof RangeError && /stack/i.test(err.message))
        ) {
            return {
                ok: false,
                error: formatUnexpectedDiagnostic(err, MAX_DEPTH_ERROR_AR),
            };
        }
        const message = err instanceof Error ? err.message : 'Invalid JSON syntax';
        let line: number | null = null;
        let column: number | null = null;

        const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
        if (lineColMatch) {
            line = Number(lineColMatch[1]);
            column = Number(lineColMatch[2]);
        } else {
            const posMatch = message.match(/position\s+(\d+)/i);
            if (posMatch) {
                const loc = offsetToLineColumn(trimmed, Number(posMatch[1]));
                line = loc.line;
                column = loc.column;
            }
        }

        if (line === null || column === null) {
            const located = locateJsonSyntaxError(trimmed);
            if (located) {
                line = located.line;
                column = located.column;
            }
        }

        const locText =
            line !== null && column !== null ? ` (السطر ${line}، العمود ${column})` : '';
        return {
            ok: false,
            error: {
                messageAr: `خطأ في صياغة JSON${locText}`,
                detail: message,
                line,
                column,
            },
        };
    }
}

function formatYamlDiagnostic(err: unknown): SyntaxDiagnostic {
    if (
        err instanceof NestingDepthError ||
        (err instanceof RangeError && /stack/i.test(err.message))
    ) {
        return formatUnexpectedDiagnostic(err, MAX_DEPTH_ERROR_AR);
    }
    if (err instanceof YAMLParseError) {
        const pos = err.linePos?.[0];
        const line = pos?.line ?? null;
        const column = pos?.col ?? null;
        const locText =
            line !== null && column !== null ? ` (السطر ${line}، العمود ${column})` : '';
        return {
            messageAr: `خطأ في صياغة YAML${locText}`,
            detail: err.message,
            line,
            column,
        };
    }
    const detail = err instanceof Error ? err.message : 'Invalid YAML syntax';
    const isAliasLimit = /excessive alias|maxAliasCount|alias/i.test(detail);
    return {
        messageAr: isAliasLimit
            ? 'تم رفض ملف YAML بسبب تجاوز الحد الآمن للمراجع المستعارة (Alias Bomb Protection)'
            : 'خطأ في صياغة YAML',
        detail,
        line: null,
        column: null,
    };
}

const YAML_CONTAINER_TOKEN_TYPES = new Set(['block-map', 'block-seq', 'flow-collection']);

/**
 * Spec-compliant, stack-bounded pre-parse nesting-depth guard for untrusted YAML input.
 * Drives `yaml`'s own iterative `Lexer` and CST `Parser` token-by-token and bails out
 * immediately the instant nested container depth exceeds `maxDepth` (bounding parser
 * stack unwinds to <= maxDepth + 4, preventing recursive stack exhaustion / V8 SIGABRT
 * crashes or polynomial explicit-key stringification hangs inside `yaml.parse()`).
 */
function exceedsYamlNestingDepth(yamlText: string, maxDepth: number): boolean {
    const lexer = new Lexer();
    const parser = new Parser();

    for (const lexeme of lexer.lex(yamlText)) {
        const stepIter = parser.next(lexeme);
        while (!stepIter.next().done) {
            // Drain yielded top-level CST tokens to advance the parser state machine
        }
        if (parser.stack.length > maxDepth + 4) {
            return true;
        }
        if (parser.stack.length > maxDepth) {
            let containerDepth = 0;
            for (let i = 0; i < parser.stack.length; i += 1) {
                if (YAML_CONTAINER_TOKEN_TYPES.has(parser.stack[i].type)) {
                    containerDepth += 1;
                }
            }
            if (containerDepth > maxDepth) {
                return true;
            }
        }
    }

    return false;
}

function parseYamlSafe(yamlText: string): { ok: true; value: unknown } | { ok: false; error: SyntaxDiagnostic } {
    const trimmed = yamlText.trim();
    if (!trimmed) {
        return {
            ok: false,
            error: {
                messageAr: 'يرجى إدخال كود YAML للتحويل',
                detail: 'Empty YAML input',
                line: 1,
                column: 1,
            },
        };
    }

    if (exceedsYamlNestingDepth(yamlText, MAX_NESTING_DEPTH)) {
        return {
            ok: false,
            error: formatUnexpectedDiagnostic(new NestingDepthError(), MAX_DEPTH_ERROR_AR),
        };
    }

    try {
        const raw: unknown = parse(yamlText, YAML_PARSE_OPTIONS);
        if (hasCircularReference(raw)) {
            return {
                ok: false,
                error: {
                    messageAr: 'يحتوي ملف YAML على مرجع دائري (Circular Alias) لا يمكن تحويله بأمان',
                    detail: 'Circular YAML anchor/alias reference detected',
                    line: null,
                    column: null,
                },
            };
        }
        return { ok: true, value: cloneSafeValue(raw === undefined ? null : raw) };
    } catch (err) {
        if (err instanceof YAMLParseError && err.code === 'MULTIPLE_DOCS') {
            try {
                const docs = parseAllDocuments(yamlText, YAML_PARSE_OPTIONS);
                const firstErrDoc = docs.find((d) => d.errors.length > 0);
                if (firstErrDoc) {
                    return { ok: false, error: formatYamlDiagnostic(firstErrDoc.errors[0]) };
                }
                const values: unknown[] = [];
                for (const doc of docs) {
                    const jsVal: unknown = doc.toJS({ maxAliasCount: YAML_PARSE_OPTIONS.maxAliasCount });
                    if (hasCircularReference(jsVal)) {
                        return {
                            ok: false,
                            error: {
                                messageAr:
                                    'يحتوي أحد مستندات YAML على مرجع دائري (Circular Alias) لا يمكن تحويله بأمان',
                                detail: 'Circular YAML anchor/alias reference detected',
                                line: null,
                                column: null,
                            },
                        };
                    }
                    values.push(cloneSafeValue(jsVal === undefined ? null : jsVal));
                }
                return { ok: true, value: values };
            } catch (multiErr) {
                return { ok: false, error: formatYamlDiagnostic(multiErr) };
            }
        }
        return { ok: false, error: formatYamlDiagnostic(err) };
    }
}

function toJsonSerializable(value: unknown, depth = 0): unknown {
    if (depth > MAX_NESTING_DEPTH) {
        throw new NestingDepthError();
    }
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map((v) => toJsonSerializable(v, depth + 1));
    const obj = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
        defineSafeProperty(obj, key, toJsonSerializable((value as Record<string, unknown>)[key], depth + 1));
    }
    return obj;
}

export function jsonToYaml(jsonText: string, indent = 2): ConversionResult {
    try {
        const parsed = parseJsonSafe(jsonText);
        if (!parsed.ok) {
            return { ok: false, output: '', error: parsed.error };
        }
        const safeIndent = Number.isFinite(indent) && indent >= 1 && indent <= 8 ? Math.round(indent) : 2;
        const output = stringify(toJsonSerializable(parsed.value), {
            indent: safeIndent,
            lineWidth: 0,
        }).trimEnd();
        return {
            ok: true,
            output,
            error: null,
            meta: { lineCount: countLines(output) },
        };
    } catch (err) {
        return {
            ok: false,
            output: '',
            error: formatUnexpectedDiagnostic(err, 'تعذر تحويل JSON إلى YAML'),
        };
    }
}

export function yamlToJson(yamlText: string, indent = 2): ConversionResult {
    try {
        const parsed = parseYamlSafe(yamlText);
        if (!parsed.ok) {
            return { ok: false, output: '', error: parsed.error };
        }
        const safeIndent = Number.isFinite(indent) && indent >= 0 && indent <= 8 ? Math.round(indent) : 2;
        const output = JSON.stringify(parsed.value, null, safeIndent);
        return {
            ok: true,
            output,
            error: null,
            meta: { lineCount: countLines(output) },
        };
    } catch (err) {
        return {
            ok: false,
            output: '',
            error: formatUnexpectedDiagnostic(err, 'تعذر تحويل YAML إلى JSON'),
        };
    }
}

// ============================================================================
// JSON / YAML -> TypeScript Interface & Type Inference Engine
// ============================================================================

export function sanitizePascalIdentifier(raw: string, fallback = 'RootObject'): string {
    const cleaned = raw.trim();
    if (!cleaned) return fallback;

    const parts = cleaned
        .replace(/[^A-Za-z0-9$]+/g, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (parts.length === 0) return fallback;

    const pascal = parts
        .map((part) => {
            const safePart = part.replace(/^[^A-Za-z0-9_$]+/, '');
            if (!safePart) return '';
            return safePart.charAt(0).toUpperCase() + safePart.slice(1);
        })
        .join('');

    if (!pascal || /^[0-9]/.test(pascal) || DANGEROUS_KEYS.has(pascal)) {
        return fallback;
    }
    return pascal;
}

function singularizeHint(key: string): string {
    if (key.length > 3 && key.endsWith('ies')) {
        return `${key.slice(0, -3)}y`;
    }
    if (key.length > 2 && key.endsWith('s') && !key.endsWith('ss')) {
        return key.slice(0, -1);
    }
    return `${key}Item`;
}

function formatTsPropertyKey(key: string): string {
    if (IDENTIFIER_REGEX.test(key) && !DANGEROUS_KEYS.has(key)) {
        return key;
    }
    return JSON.stringify(key);
}

interface FieldDescriptor {
    key: string;
    typeExpr: string;
    optional: boolean;
}

interface InterfaceDeclaration {
    name: string;
    signature: string;
    fields: FieldDescriptor[];
}

class TsInferenceContext {
    readonly opts: TsGenOptions;
    readonly declarations: InterfaceDeclaration[] = [];
    readonly nameToDecl = new Map<string, InterfaceDeclaration>();
    readonly signatureToName = new Map<string, string>();
    private readonly reservedNames = new Set<string>();

    constructor(opts: TsGenOptions) {
        this.opts = opts;
        // Reserve rootName up front so neither nested object fields nor root-array
        // descendants can steal the root declaration identifier (prevents TS2300).
        this.reservedNames.add(opts.rootName);
    }

    private isNameTaken(name: string): boolean {
        return this.nameToDecl.has(name) || this.reservedNames.has(name);
    }

    private computeSignature(fields: readonly FieldDescriptor[]): string {
        return fields
            .map((f) => `${JSON.stringify(f.key)}${f.optional ? '?' : ''}:${f.typeExpr}`)
            .join(';');
    }

    private reserveName(preferred: string, parentName: string, signature: string): string {
        const existingBySig = this.signatureToName.get(signature);
        if (existingBySig) {
            return existingBySig;
        }

        const base = sanitizePascalIdentifier(preferred, 'Item');
        if (!this.isNameTaken(base)) {
            return base;
        }

        if (parentName && parentName !== base) {
            const prefixed = sanitizePascalIdentifier(`${parentName}_${base}`, `${base}Item`);
            if (prefixed !== base && !this.isNameTaken(prefixed)) {
                return prefixed;
            }
        }

        const itemVariant = `${base}Item`;
        if (!this.isNameTaken(itemVariant)) {
            return itemVariant;
        }

        let counter = 2;
        while (this.isNameTaken(`${base}${counter}`)) {
            counter += 1;
        }
        return `${base}${counter}`;
    }

    registerObjectShape(
        objects: readonly Record<string, unknown>[],
        preferredName: string,
        parentName: string,
        forceName = false,
        depth = 0
    ): string {
        if (depth > MAX_NESTING_DEPTH) {
            throw new NestingDepthError();
        }
        const keyOrder: string[] = [];
        const keySamples = new Map<string, unknown[]>();
        const keyPresence = new Map<string, number>();

        for (const obj of objects) {
            const seenInObj = new Set<string>();
            for (const key of Object.keys(obj)) {
                if (!keySamples.has(key)) {
                    keyOrder.push(key);
                    keySamples.set(key, []);
                    keyPresence.set(key, 0);
                }
                keySamples.get(key)!.push(obj[key]);
                if (!seenInObj.has(key)) {
                    seenInObj.add(key);
                    keyPresence.set(key, (keyPresence.get(key) ?? 0) + 1);
                }
            }
        }

        const provisionalName = forceName
            ? sanitizePascalIdentifier(preferredName, 'RootObject')
            : sanitizePascalIdentifier(preferredName, 'NestedObject');

        if (forceName) {
            this.reservedNames.add(provisionalName);
        }

        const fields: FieldDescriptor[] = [];
        for (const key of keyOrder) {
            const samples = keySamples.get(key) ?? [];
            const presentCount = keyPresence.get(key) ?? 0;
            const optional = this.opts.optionalFields || presentCount < objects.length;
            const typeExpr = this.inferUnionFromSamples(samples, key, provisionalName, depth + 1);
            fields.push({ key, typeExpr, optional });
        }

        const signature = this.computeSignature(fields);
        if (!forceName) {
            const existing = this.signatureToName.get(signature);
            if (existing) return existing;
        }

        const finalName = forceName
            ? provisionalName
            : this.reserveName(preferredName, parentName, signature);

        const decl: InterfaceDeclaration = { name: finalName, signature, fields };
        this.nameToDecl.set(finalName, decl);
        if (!this.signatureToName.has(signature)) {
            this.signatureToName.set(signature, finalName);
        }
        this.declarations.push(decl);
        return finalName;
    }

    inferUnionFromSamples(
        samples: readonly unknown[],
        keyHint: string,
        parentName: string,
        depth = 0
    ): string {
        if (depth > MAX_NESTING_DEPTH) {
            throw new NestingDepthError();
        }
        if (samples.length === 0) return 'unknown';

        const objectSamples: Record<string, unknown>[] = [];
        const arraySamples: unknown[][] = [];
        const primitiveSet = new Set<string>();

        for (const sample of samples) {
            if (sample === null) {
                primitiveSet.add('null');
            } else if (sample === undefined) {
                primitiveSet.add('undefined');
            } else if (Array.isArray(sample)) {
                arraySamples.push(sample);
            } else if (isPlainRecord(sample)) {
                objectSamples.push(sample);
            } else {
                const t = typeof sample;
                if (t === 'string' || t === 'number' || t === 'boolean') {
                    primitiveSet.add(t);
                } else {
                    primitiveSet.add('unknown');
                }
            }
        }

        const unionParts: string[] = [];
        for (const prim of primitiveSet) {
            unionParts.push(prim);
        }

        if (objectSamples.length > 0) {
            const nestedName = this.registerObjectShape(
                objectSamples,
                keyHint,
                parentName,
                false,
                depth
            );
            if (!unionParts.includes(nestedName)) {
                unionParts.push(nestedName);
            }
        }

        if (arraySamples.length > 0) {
            const flattenedItems: unknown[] = [];
            for (const arr of arraySamples) {
                for (const item of arr) {
                    flattenedItems.push(item);
                }
            }
            const arrayType = this.inferArrayType(flattenedItems, keyHint, parentName, depth);
            if (!unionParts.includes(arrayType)) {
                unionParts.push(arrayType);
            }
        }

        if (unionParts.length === 0) return 'unknown';
        return unionParts.join(' | ');
    }

    inferArrayType(
        items: readonly unknown[],
        keyHint: string,
        parentName: string,
        depth = 0
    ): string {
        if (depth > MAX_NESTING_DEPTH) {
            throw new NestingDepthError();
        }
        const roPrefix = this.opts.readonlyFields ? 'readonly ' : '';
        if (items.length === 0) {
            return `${roPrefix}unknown[]`;
        }
        const itemType = this.inferUnionFromSamples(
            items,
            singularizeHint(keyHint),
            parentName,
            depth + 1
        );
        const needsParens = itemType.includes(' | ') || itemType.startsWith('readonly ');
        return needsParens ? `${roPrefix}(${itemType})[]` : `${roPrefix}${itemType}[]`;
    }

    emitAll(): string {
        const exp = this.opts.exportTypes ? 'export ' : '';
        const ro = this.opts.readonlyFields ? 'readonly ' : '';
        // Emit root declaration first, then nested declarations in discovery order
        const ordered = [...this.declarations];
        const rootIdx = ordered.findIndex((d) => d.name === this.opts.rootName);
        if (rootIdx > 0) {
            const [rootDecl] = ordered.splice(rootIdx, 1);
            ordered.unshift(rootDecl);
        }

        return ordered
            .map((decl) => {
                const header =
                    this.opts.declarationKind === 'type'
                        ? `${exp}type ${decl.name} = {`
                        : `${exp}interface ${decl.name} {`;
                const closing = this.opts.declarationKind === 'type' ? '};' : '}';

                if (decl.fields.length === 0) {
                    return `${header}\n${closing}`;
                }

                const lines = decl.fields.map((f) => {
                    const keyStr = formatTsPropertyKey(f.key);
                    const optMark = f.optional ? '?' : '';
                    return `  ${ro}${keyStr}${optMark}: ${f.typeExpr};`;
                });

                return `${header}\n${lines.join('\n')}\n${closing}`;
            })
            .join('\n\n');
    }
}

export function valueToTypeScript(value: unknown, options?: Partial<TsGenOptions>): string {
    const merged: TsGenOptions = {
        ...DEFAULT_TS_OPTIONS,
        ...options,
        rootName: sanitizePascalIdentifier(options?.rootName ?? DEFAULT_TS_OPTIONS.rootName, 'RootObject'),
    };
    const exp = merged.exportTypes ? 'export ' : '';
    const ctx = new TsInferenceContext(merged);

    if (isPlainRecord(value)) {
        ctx.registerObjectShape([value], merged.rootName, '', true);
        return ctx.emitAll();
    }

    if (Array.isArray(value)) {
        const arrayType = ctx.inferArrayType(value, merged.rootName, merged.rootName);
        const rootAlias = `${exp}type ${merged.rootName} = ${arrayType};`;
        const nested = ctx.declarations.length > 0 ? `\n\n${ctx.emitAll()}` : '';
        return `${rootAlias}${nested}`;
    }

    if (value === null) {
        return `${exp}type ${merged.rootName} = null;`;
    }
    const prim = typeof value;
    if (prim === 'string' || prim === 'number' || prim === 'boolean') {
        return `${exp}type ${merged.rootName} = ${prim};`;
    }
    return `${exp}type ${merged.rootName} = unknown;`;
}

export function jsonToTypeScript(jsonText: string, options?: Partial<TsGenOptions>): ConversionResult {
    try {
        const parsed = parseJsonSafe(jsonText);
        if (!parsed.ok) {
            return { ok: false, output: '', error: parsed.error };
        }
        const output = valueToTypeScript(parsed.value, options);
        const matches = output.match(/^(?:export\s+)?(?:interface|type)\s+/gm);
        return {
            ok: true,
            output,
            error: null,
            meta: {
                interfaceCount: matches ? matches.length : 1,
                lineCount: countLines(output),
            },
        };
    } catch (err) {
        return {
            ok: false,
            output: '',
            error: formatUnexpectedDiagnostic(err, 'تعذر توليد واجهات TypeScript من JSON'),
        };
    }
}

export function yamlToTypeScript(yamlText: string, options?: Partial<TsGenOptions>): ConversionResult {
    try {
        const parsed = parseYamlSafe(yamlText);
        if (!parsed.ok) {
            return { ok: false, output: '', error: parsed.error };
        }
        const output = valueToTypeScript(parsed.value, options);
        const matches = output.match(/^(?:export\s+)?(?:interface|type)\s+/gm);
        return {
            ok: true,
            output,
            error: null,
            meta: {
                interfaceCount: matches ? matches.length : 1,
                lineCount: countLines(output),
            },
        };
    } catch (err) {
        return {
            ok: false,
            output: '',
            error: formatUnexpectedDiagnostic(err, 'تعذر توليد واجهات TypeScript من YAML'),
        };
    }
}

// ============================================================================
// Deterministic TypeScript Interface/Type -> Sample JSON / YAML Parser
// ============================================================================

function stripTsCommentsPreservingStrings(source: string): string {
    if (!source.includes('/')) {
        return source;
    }
    const chunks: string[] = [];
    let segStart = 0;
    let i = 0;
    let inString: '"' | "'" | '`' | null = null;

    while (i < source.length) {
        const ch = source[i];
        const next = source[i + 1];

        if (inString) {
            if (ch === '\\' && i + 1 < source.length) {
                i += 2;
                continue;
            }
            if (ch === inString) {
                inString = null;
            }
            i += 1;
            continue;
        }

        if (ch === '"' || ch === "'" || ch === '`') {
            inString = ch;
            i += 1;
            continue;
        }

        if (ch === '/' && next === '/') {
            if (i > segStart) chunks.push(source.slice(segStart, i));
            i += 2;
            while (i < source.length && source[i] !== '\n') {
                i += 1;
            }
            segStart = i;
            continue;
        }

        if (ch === '/' && next === '*') {
            if (i > segStart) chunks.push(source.slice(segStart, i));
            i += 2;
            let newlines = '';
            while (i + 1 < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
                if (source[i] === '\n') newlines += '\n';
                i += 1;
            }
            if (newlines) chunks.push(newlines);
            i = Math.min(source.length, i + 2);
            segStart = i;
            continue;
        }

        i += 1;
    }

    if (segStart < source.length) {
        chunks.push(source.slice(segStart));
    }
    return chunks.join('');
}

function findMatchingDelimiter(text: string, openIndex: number, openChar: string, closeChar: string): number {
    let depth = 0;
    let inString: '"' | "'" | '`' | null = null;
    for (let i = openIndex; i < text.length; i += 1) {
        const ch = text[i];
        if (inString) {
            if (ch === '\\') {
                i += 1;
                continue;
            }
            if (ch === inString) inString = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            inString = ch;
            continue;
        }
        if (ch === openChar) depth += 1;
        else if (ch === closeChar) {
            depth -= 1;
            if (depth === 0) return i;
        }
    }
    return -1;
}

function splitTopLevel(expr: string, separator: string): string[] {
    const parts: string[] = [];
    let current = '';
    let brace = 0;
    let bracket = 0;
    let paren = 0;
    let angle = 0;
    let inString: '"' | "'" | '`' | null = null;

    for (let i = 0; i < expr.length; i += 1) {
        const ch = expr[i];
        if (inString) {
            current += ch;
            if (ch === '\\' && i + 1 < expr.length) {
                current += expr[i + 1];
                i += 1;
                continue;
            }
            if (ch === inString) inString = null;
            continue;
        }

        if (ch === '"' || ch === "'" || ch === '`') {
            inString = ch;
            current += ch;
            continue;
        }

        if (ch === '{') brace += 1;
        else if (ch === '}') brace = Math.max(0, brace - 1);
        else if (ch === '[') bracket += 1;
        else if (ch === ']') bracket = Math.max(0, bracket - 1);
        else if (ch === '(') paren += 1;
        else if (ch === ')') paren = Math.max(0, paren - 1);
        else if (ch === '<') angle += 1;
        else if (ch === '>' && expr[i - 1] !== '=') angle = Math.max(0, angle - 1);

        if (ch === separator && brace === 0 && bracket === 0 && paren === 0 && angle === 0) {
            const trimmed = current.trim();
            if (trimmed) parts.push(trimmed);
            current = '';
        } else {
            current += ch;
        }
    }

    const tail = current.trim();
    if (tail) parts.push(tail);
    return parts;
}

interface ParsedTsDecl {
    name: string;
    kind: 'object' | 'alias';
    body: string;
    extendsNames?: string[];
}

function extractTsDeclarations(cleaned: string): ParsedTsDecl[] {
    const decls: ParsedTsDecl[] = [];
    const declRegex = /\b(?:export\s+)?(interface|type)\s+([A-Za-z_$][A-Za-z0-9_$]*)(?:\s*<[^>]*>)?/g;

    let match: RegExpExecArray | null;
    while ((match = declRegex.exec(cleaned)) !== null) {
        const kw = match[1];
        const name = match[2];
        let cursor = match.index + match[0].length;

        while (cursor < cleaned.length && /\s/.test(cleaned[cursor])) cursor += 1;

        if (kw === 'interface') {
            const bracePos = cleaned.indexOf('{', cursor);
            if (bracePos === -1) continue;
            const headerTail = cleaned.slice(cursor, bracePos).trim();
            let extendsNames: string[] | undefined;
            const extMatch = headerTail.match(/^extends\s+([\s\S]+)$/);
            if (extMatch) {
                const parsedBases = splitTopLevel(extMatch[1], ',')
                    .map((base) => base.replace(/<[\s\S]*$/, '').trim())
                    .filter((base) => /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(base));
                if (parsedBases.length > 0) {
                    extendsNames = parsedBases;
                }
            }
            const closePos = findMatchingDelimiter(cleaned, bracePos, '{', '}');
            if (closePos === -1) continue;
            decls.push({
                name,
                kind: 'object',
                body: cleaned.slice(bracePos + 1, closePos),
                ...(extendsNames ? { extendsNames } : {}),
            });
            declRegex.lastIndex = closePos + 1;
        } else {
            if (cleaned[cursor] !== '=') continue;
            cursor += 1;
            while (cursor < cleaned.length && /\s/.test(cleaned[cursor])) cursor += 1;

            let isPlainObjectAlias = false;
            let objectClosePos = -1;
            if (cleaned[cursor] === '{') {
                objectClosePos = findMatchingDelimiter(cleaned, cursor, '{', '}');
                if (objectClosePos === -1) continue;
                let afterBrace = objectClosePos + 1;
                while (afterBrace < cleaned.length && /\s/.test(cleaned[afterBrace])) {
                    afterBrace += 1;
                }
                const nextCh = cleaned[afterBrace];
                if (nextCh !== '&' && nextCh !== '|' && nextCh !== '[') {
                    isPlainObjectAlias = true;
                }
            }

            if (isPlainObjectAlias && objectClosePos !== -1) {
                decls.push({
                    name,
                    kind: 'object',
                    body: cleaned.slice(cursor + 1, objectClosePos),
                });
                declRegex.lastIndex = objectClosePos + 1;
            } else {
                // Read type alias up to top-level semicolon or newline before next declaration
                let end = cursor;
                let brace = 0;
                let bracket = 0;
                let paren = 0;
                let angle = 0;
                let inString: '"' | "'" | '`' | null = null;
                while (end < cleaned.length) {
                    const ch = cleaned[end];
                    if (inString) {
                        if (ch === '\\') {
                            end += 2;
                            continue;
                        }
                        if (ch === inString) inString = null;
                        end += 1;
                        continue;
                    }
                    if (ch === '"' || ch === "'" || ch === '`') {
                        inString = ch;
                    } else if (ch === '{') brace += 1;
                    else if (ch === '}') brace = Math.max(0, brace - 1);
                    else if (ch === '[') bracket += 1;
                    else if (ch === ']') bracket = Math.max(0, bracket - 1);
                    else if (ch === '(') paren += 1;
                    else if (ch === ')') paren = Math.max(0, paren - 1);
                    else if (ch === '<') angle += 1;
                    else if (ch === '>' && cleaned[end - 1] !== '=') angle = Math.max(0, angle - 1);
                    else if (brace === 0 && bracket === 0 && paren === 0 && angle === 0) {
                        if (ch === ';') {
                            break;
                        }
                        if (ch === '\n' && NEXT_TS_DECL_LOOKAHEAD.test(cleaned.slice(end + 1))) {
                            break;
                        }
                    }
                    end += 1;
                }
                const body = cleaned.slice(cursor, end).trim();
                if (body) {
                    decls.push({ name, kind: 'alias', body });
                }
                declRegex.lastIndex = end + 1;
            }
        }
    }

    return decls;
}

function splitObjectMembers(body: string): string[] {
    const members: string[] = [];
    let current = '';
    let brace = 0;
    let bracket = 0;
    let paren = 0;
    let angle = 0;
    let inString: '"' | "'" | '`' | null = null;

    for (let i = 0; i < body.length; i += 1) {
        const ch = body[i];
        if (inString) {
            current += ch;
            if (ch === '\\' && i + 1 < body.length) {
                current += body[i + 1];
                i += 1;
                continue;
            }
            if (ch === inString) inString = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            inString = ch;
            current += ch;
            continue;
        }
        if (ch === '{') brace += 1;
        else if (ch === '}') brace = Math.max(0, brace - 1);
        else if (ch === '[') bracket += 1;
        else if (ch === ']') bracket = Math.max(0, bracket - 1);
        else if (ch === '(') paren += 1;
        else if (ch === ')') paren = Math.max(0, paren - 1);
        else if (ch === '<') angle += 1;
        else if (ch === '>' && body[i - 1] !== '=') angle = Math.max(0, angle - 1);

        const atTop = brace === 0 && bracket === 0 && paren === 0 && angle === 0;
        if (atTop && (ch === ';' || ch === ',' || ch === '\n')) {
            const trimmed = current.trim();
            if (trimmed) members.push(trimmed);
            current = '';
        } else {
            current += ch;
        }
    }

    const tail = current.trim();
    if (tail) members.push(tail);
    return members;
}

function parseMemberPair(member: string): { key: string; typeExpr: string } | null {
    let text = member.trim();
    if (!text) return null;
    if (text.startsWith('readonly ')) {
        text = text.slice('readonly '.length).trim();
    }
    // Index signature `[key: string]: T` -> emit sample key
    const idxMatch = text.match(/^\[\s*[A-Za-z_$][A-Za-z0-9_$]*\s*:\s*[^\]]+\]\s*:\s*([\s\S]+)$/);
    if (idxMatch) {
        return { key: 'sampleKey', typeExpr: idxMatch[1].trim() };
    }

    let key = '';
    let rest = '';
    if (text[0] === '"' || text[0] === "'") {
        const quote = text[0];
        let end = 1;
        while (end < text.length) {
            if (text[end] === '\\') {
                end += 2;
                continue;
            }
            if (text[end] === quote) break;
            end += 1;
        }
        if (end >= text.length) return null;
        const rawQuoted = text.slice(0, end + 1);
        if (quote === '"') {
            try {
                key = JSON.parse(rawQuoted) as string;
            } catch {
                key = text.slice(1, end);
            }
        } else {
            const inner = text.slice(1, end);
            key = inner.replace(/\\(['"\\nrtbfv])/g, (_, esc: string) => {
                switch (esc) {
                    case 'n':
                        return '\n';
                    case 'r':
                        return '\r';
                    case 't':
                        return '\t';
                    case 'b':
                        return '\b';
                    case 'f':
                        return '\f';
                    case 'v':
                        return '\v';
                    default:
                        return esc;
                }
            });
        }
        rest = text.slice(end + 1).trim();
    } else {
        const keyMatch = text.match(/^([A-Za-z0-9_$]+)/);
        if (!keyMatch) return null;
        key = keyMatch[1];
        rest = text.slice(key.length).trim();
    }

    if (rest.startsWith('?')) {
        rest = rest.slice(1).trim();
    }
    if (!rest.startsWith(':')) return null;
    const typeExpr = rest.slice(1).trim();
    if (!typeExpr) return null;

    return { key, typeExpr };
}

function sampleStringForKey(keyHint: string): string {
    const lower = keyHint.toLowerCase();
    if (lower.includes('email')) return 'info@ri88.org';
    if (lower.includes('url') || lower.includes('website') || lower.includes('link')) {
        return 'https://www.ri88.org';
    }
    if (lower.includes('date') || lower.endsWith('at')) return '2027-01-15T10:00:00Z';
    if (lower.includes('lang') || lower.includes('locale')) return 'ar-SA';
    if (lower.includes('city')) return 'الرياض';
    if (lower.includes('currency')) return 'SAR';
    if (lower.includes('phone') || lower.includes('mobile')) return '+966500000000';
    if (lower.includes('name') || lower.includes('title')) return 'منصة Ri88';
    if (lower.includes('id')) return 'id_1001';
    return 'sample';
}

function sampleNumberForKey(keyHint: string): number {
    const lower = keyHint.toLowerCase();
    if (lower.includes('id')) return 101;
    if (lower.includes('price') || lower.includes('amount') || lower.includes('total') || lower.includes('salary')) {
        return 1500;
    }
    if (lower.includes('year')) return 2027;
    if (lower.includes('rate') || lower.includes('ratio') || lower.includes('pct')) return 0.15;
    if (lower.includes('count') || lower.includes('qty')) return 3;
    return 42;
}

function buildSampleFromType(
    rawExpr: string,
    keyHint: string,
    declMap: Map<string, ParsedTsDecl>,
    visiting: Set<string>,
    depth: number
): unknown {
    if (depth > 12) return null;
    let expr = rawExpr.trim();
    if (!expr) return null;

    // Strip leading readonly modifier on arrays/tuples
    if (expr.startsWith('readonly ')) {
        expr = expr.slice('readonly '.length).trim();
    }

    // Strip leading union/intersection operator (e.g. multi-line `type T =\n  | 'a'`)
    while (expr.startsWith('|') || expr.startsWith('&')) {
        expr = expr.slice(1).trim();
    }

    // Unwrap outer balanced parentheses `(A | B)`
    while (expr.startsWith('(') && findMatchingDelimiter(expr, 0, '(', ')') === expr.length - 1) {
        expr = expr.slice(1, -1).trim();
    }

    // Handle top-level intersections `A & B`
    const intersectionParts = splitTopLevel(expr, '&');
    if (intersectionParts.length > 1) {
        const merged = Object.create(null) as Record<string, unknown>;
        for (const part of intersectionParts) {
            const val = buildSampleFromType(part, keyHint, declMap, visiting, depth + 1);
            if (isPlainRecord(val)) {
                for (const k of Object.keys(val)) {
                    defineSafeProperty(merged, k, val[k]);
                }
            }
        }
        return merged;
    }

    // Handle top-level unions `A | B` (prefer first non-null/non-undefined branch)
    const unionParts = splitTopLevel(expr, '|');
    if (unionParts.length > 1) {
        const preferred =
            unionParts.find((p) => p !== 'null' && p !== 'undefined') ?? unionParts[0];
        return buildSampleFromType(preferred, keyHint, declMap, visiting, depth + 1);
    }

    // Array postfix `T[]`
    if (expr.endsWith('[]')) {
        const inner = expr.slice(0, -2).trim();
        return [buildSampleFromType(inner, singularizeHint(keyHint), declMap, visiting, depth + 1)];
    }

    // Generic `Array<T>` / `ReadonlyArray<T>`
    const arrayGeneric = expr.match(/^(?:ReadonlyArray|Array)\s*<([\s\S]+)>$/);
    if (arrayGeneric) {
        return [
            buildSampleFromType(
                arrayGeneric[1].trim(),
                singularizeHint(keyHint),
                declMap,
                visiting,
                depth + 1
            ),
        ];
    }

    // Generic `Record<K, V>`
    const recordGeneric = expr.match(/^Record\s*<([\s\S]+)>$/);
    if (recordGeneric) {
        const args = splitTopLevel(recordGeneric[1], ',');
        const valType = args[1] ?? 'unknown';
        const out = Object.create(null) as Record<string, unknown>;
        defineSafeProperty(
            out,
            'key1',
            buildSampleFromType(valType, 'key1', declMap, visiting, depth + 1)
        );
        return out;
    }

    // Tuple `[string, number]`
    if (expr.startsWith('[') && expr.endsWith(']')) {
        const inner = expr.slice(1, -1).trim();
        if (!inner) return [];
        const elems = splitTopLevel(inner, ',');
        return elems.map((el, idx) =>
            buildSampleFromType(el, `${keyHint}${idx}`, declMap, visiting, depth + 1)
        );
    }

    // Inline object `{ a: string; b: number }`
    if (expr.startsWith('{') && expr.endsWith('}')) {
        return buildSampleFromObjectBody(expr.slice(1, -1), declMap, visiting, depth + 1);
    }

    // String literal `"active"` or `'draft'`
    if (
        (expr.startsWith('"') && expr.endsWith('"')) ||
        (expr.startsWith("'") && expr.endsWith("'"))
    ) {
        return expr.slice(1, -1);
    }

    // Numeric literal
    if (/^-?\d+(?:\.\d+)?$/.test(expr)) {
        return Number(expr);
    }

    // Boolean / null / primitives
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (expr === 'boolean') return true;
    if (expr === 'string') return sampleStringForKey(keyHint);
    if (expr === 'number' || expr === 'bigint') return sampleNumberForKey(keyHint);
    if (expr === 'null' || expr === 'undefined' || expr === 'void' || expr === 'never') return null;
    if (expr === 'Date') return '2027-01-15T10:00:00Z';
    if (expr === 'unknown' || expr === 'any' || expr === 'object') return 'value';

    // Reference to another declared interface/type (with cycle guard!)
    const refDecl = declMap.get(expr);
    if (refDecl) {
        if (visiting.has(refDecl.name)) {
            return null;
        }
        visiting.add(refDecl.name);
        const result =
            refDecl.kind === 'object'
                ? buildSampleFromObjectDecl(refDecl, declMap, visiting, depth + 1)
                : buildSampleFromType(refDecl.body, keyHint, declMap, visiting, depth + 1);
        visiting.delete(refDecl.name);
        return result;
    }

    return sampleStringForKey(keyHint);
}

function buildSampleFromObjectBody(
    body: string,
    declMap: Map<string, ParsedTsDecl>,
    visiting: Set<string>,
    depth: number
): Record<string, unknown> {
    const out = Object.create(null) as Record<string, unknown>;
    const members = splitObjectMembers(body);
    for (const member of members) {
        const parsed = parseMemberPair(member);
        if (!parsed) continue;
        const val = buildSampleFromType(parsed.typeExpr, parsed.key, declMap, visiting, depth + 1);
        defineSafeProperty(out, parsed.key, val);
    }
    return out;
}

function buildSampleFromObjectDecl(
    decl: ParsedTsDecl,
    declMap: Map<string, ParsedTsDecl>,
    visiting: Set<string>,
    depth: number
): Record<string, unknown> {
    const out = Object.create(null) as Record<string, unknown>;
    if (decl.extendsNames && decl.extendsNames.length > 0 && depth <= 12) {
        for (const baseName of decl.extendsNames) {
            const baseDecl = declMap.get(baseName);
            if (!baseDecl || visiting.has(baseDecl.name)) continue;
            visiting.add(baseDecl.name);
            const baseVal =
                baseDecl.kind === 'object'
                    ? buildSampleFromObjectDecl(baseDecl, declMap, visiting, depth + 1)
                    : buildSampleFromType(baseDecl.body, baseDecl.name, declMap, visiting, depth + 1);
            visiting.delete(baseDecl.name);
            if (isPlainRecord(baseVal)) {
                for (const key of Object.keys(baseVal)) {
                    defineSafeProperty(out, key, baseVal[key]);
                }
            }
        }
    }
    const own = buildSampleFromObjectBody(decl.body, declMap, visiting, depth);
    for (const key of Object.keys(own)) {
        defineSafeProperty(out, key, own[key]);
    }
    return out;
}

function escapeRegExpLiteral(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function collectDeclTypeExpressions(decl: ParsedTsDecl): string {
    if (decl.kind === 'alias') return decl.body;
    const memberTypes = splitObjectMembers(decl.body)
        .map((member) => parseMemberPair(member)?.typeExpr ?? '')
        .join(' ');
    const baseRefs = decl.extendsNames ? decl.extendsNames.join(' ') : '';
    return baseRefs ? `${baseRefs} ${memberTypes}` : memberTypes;
}

function selectRootDeclaration(decls: readonly ParsedTsDecl[]): ParsedTsDecl {
    if (decls.length <= 1) return decls[0];
    const typeTexts = decls.map((decl) => collectDeclTypeExpressions(decl));
    const unreferenced = decls.find((candidate, idx) => {
        const refPattern = new RegExp(
            `(?<![A-Za-z0-9_$])${escapeRegExpLiteral(candidate.name)}(?![A-Za-z0-9_$])`
        );
        return !typeTexts.some((txt, otherIdx) => otherIdx !== idx && refPattern.test(txt));
    });
    return unreferenced ?? decls[0];
}

export function typeScriptToSample(
    tsSource: string,
    target: 'json' | 'yaml',
    indent = 2
): ConversionResult {
    try {
        const trimmed = tsSource.trim();
        if (!trimmed) {
            return {
                ok: false,
                output: '',
                error: {
                    messageAr: 'يرجى إدخال تعريف TypeScript (interface أو type)',
                    detail: 'Empty TypeScript source',
                    line: 1,
                    column: 1,
                },
            };
        }

        const cleaned = stripTsCommentsPreservingStrings(trimmed);
        const decls = extractTsDeclarations(cleaned);
        if (decls.length === 0) {
            return {
                ok: false,
                output: '',
                error: {
                    messageAr: 'لم يتم العثور على تعريف interface أو type صالح في كود TypeScript',
                    detail: 'No valid interface or type declaration found',
                    line: 1,
                    column: 1,
                },
            };
        }

        const declMap = new Map<string, ParsedTsDecl>();
        for (const decl of decls) {
            declMap.set(decl.name, decl);
        }

        const root = selectRootDeclaration(decls);
        const visiting = new Set<string>([root.name]);
        const sampleValue =
            root.kind === 'object'
                ? buildSampleFromObjectDecl(root, declMap, visiting, 0)
                : buildSampleFromType(root.body, root.name, declMap, visiting, 0);

        const safeIndent = Number.isFinite(indent) && indent >= 1 && indent <= 8 ? Math.round(indent) : 2;
        const output =
            target === 'json'
                ? JSON.stringify(sampleValue, null, safeIndent)
                : stringify(toJsonSerializable(sampleValue), {
                      indent: safeIndent,
                      lineWidth: 0,
                  }).trimEnd();

        return {
            ok: true,
            output,
            error: null,
            meta: {
                interfaceCount: decls.length,
                lineCount: countLines(output),
            },
        };
    } catch (err) {
        return {
            ok: false,
            output: '',
            error: formatUnexpectedDiagnostic(err, 'تعذر تحويل تعريف TypeScript إلى نموذج بيانات'),
        };
    }
}

export function convertYamlTs(
    input: string,
    mode: YamlTsMode,
    options?: Partial<TsGenOptions> & { indent?: number }
): ConversionResult {
    const indent = options?.indent ?? 2;
    switch (mode) {
        case 'json-to-yaml':
            return jsonToYaml(input, indent);
        case 'yaml-to-json':
            return yamlToJson(input, indent);
        case 'json-to-ts':
            return jsonToTypeScript(input, options);
        case 'yaml-to-ts':
            return yamlToTypeScript(input, options);
        case 'ts-to-json':
            return typeScriptToSample(input, 'json', indent);
        case 'ts-to-yaml':
            return typeScriptToSample(input, 'yaml', indent);
    }
}
