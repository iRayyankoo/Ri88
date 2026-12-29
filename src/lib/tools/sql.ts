export type SqlTokenType =
    | 'string'
    | 'quoted_ident'
    | 'line_comment'
    | 'block_comment'
    | 'word'
    | 'number'
    | 'operator'
    | 'paren_open'
    | 'paren_close'
    | 'comma'
    | 'semicolon'
    | 'dot'
    | 'whitespace';

export interface SqlToken {
    type: SqlTokenType;
    value: string;
}

export interface SqlFormatOptions {
    uppercaseKeywords?: boolean;
    indentSize?: 2 | 4;
}

const MULTI_WORD_CLAUSES: readonly string[][] = [
    ['LEFT', 'OUTER', 'JOIN'],
    ['RIGHT', 'OUTER', 'JOIN'],
    ['FULL', 'OUTER', 'JOIN'],
    ['INNER', 'JOIN'],
    ['LEFT', 'JOIN'],
    ['RIGHT', 'JOIN'],
    ['FULL', 'JOIN'],
    ['CROSS', 'JOIN'],
    ['OUTER', 'JOIN'],
    ['DELETE', 'FROM'],
    ['INSERT', 'INTO'],
    ['GROUP', 'BY'],
    ['ORDER', 'BY'],
    ['UNION', 'ALL'],
    ['CREATE', 'TABLE'],
    ['ALTER', 'TABLE'],
    ['DROP', 'TABLE'],
];

const TOP_LEVEL_CLAUSES = new Set([
    'SELECT',
    'FROM',
    'WHERE',
    'HAVING',
    'LIMIT',
    'OFFSET',
    'WITH',
    'UNION',
    'VALUES',
    'UPDATE',
    'SET',
    'JOIN',
]);

const SUB_CLAUSES = new Set(['ON', 'AND', 'OR']);

const INLINE_KEYWORDS = new Set([
    'DISTINCT', 'AS', 'NOT', 'IN', 'IS', 'NULL', 'BETWEEN', 'LIKE', 'ILIKE',
    'CASE', 'WHEN', 'THEN', 'ELSE', 'END', 'ASC', 'DESC', 'EXISTS',
    'PRIMARY', 'KEY', 'FOREIGN', 'REFERENCES', 'DEFAULT', 'UNIQUE', 'INDEX',
    'COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'CAST', 'INTO',
    'TRUE', 'FALSE', 'ALL', 'ANY', 'OVER', 'PARTITION', 'BY', 'RETURNING',
    'LEFT', 'RIGHT', 'FULL', 'INNER', 'OUTER', 'CROSS',
    'GROUP', 'ORDER', 'DELETE', 'INSERT', 'CREATE', 'ALTER', 'DROP', 'TABLE',
]);

const TWO_CHAR_OPERATORS = new Set(['!=', '<>', '<=', '>=', '||', '::', '->', ':=']);

function isWordStart(ch: string): boolean {
    return /[A-Za-z_$\u0600-\u06FF]/.test(ch);
}

function isWordContinue(ch: string): boolean {
    return /[A-Za-z0-9_$\u0600-\u06FF]/.test(ch);
}

/**
 * Pure linear SQL tokenizer preserving strings, quoted identifiers, and comments verbatim.
 */
export function tokenizeSQL(sql: string): SqlToken[] {
    const tokens: SqlToken[] = [];
    const len = sql.length;
    let i = 0;

    while (i < len) {
        const ch = sql[i];

        // Whitespace
        if (/\s/.test(ch)) {
            let end = i + 1;
            while (end < len && /\s/.test(sql[end])) end++;
            tokens.push({ type: 'whitespace', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Line comment --...
        if (ch === '-' && sql[i + 1] === '-') {
            let end = i + 2;
            while (end < len && sql[end] !== '\n') end++;
            const raw = sql.slice(i, end).replace(/\r$/, '');
            tokens.push({ type: 'line_comment', value: raw });
            i = end;
            continue;
        }

        // Block comment /* ... */
        if (ch === '/' && sql[i + 1] === '*') {
            let end = i + 2;
            while (end + 1 < len && !(sql[end] === '*' && sql[end + 1] === '/')) {
                end++;
            }
            end = end + 1 < len ? end + 2 : len;
            tokens.push({ type: 'block_comment', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Prefixed single-quoted string literals: E'...' (PostgreSQL C-escapes), N'...' (Unicode), B'...' (Bit), X'...' (Hex)
        if (
            (ch === 'E' ||
                ch === 'e' ||
                ch === 'N' ||
                ch === 'n' ||
                ch === 'B' ||
                ch === 'b' ||
                ch === 'X' ||
                ch === 'x') &&
            sql[i + 1] === "'" &&
            (i === 0 || !isWordContinue(sql[i - 1]))
        ) {
            const isPgEscapeString = ch === 'E' || ch === 'e';
            let end = i + 2;
            while (end < len) {
                if (isPgEscapeString && sql[end] === '\\' && end + 1 < len) {
                    end += 2;
                    continue;
                }
                if (sql[end] === "'") {
                    if (sql[end + 1] === "'") {
                        end += 2;
                        continue;
                    }
                    end++;
                    break;
                }
                end++;
            }
            tokens.push({ type: 'string', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Single-quoted string '...' (ANSI SQL standard '' escape)
        if (ch === "'") {
            let end = i + 1;
            while (end < len) {
                if (sql[end] === "'") {
                    if (sql[end + 1] === "'") {
                        end += 2;
                        continue;
                    }
                    end++;
                    break;
                }
                end++;
            }
            tokens.push({ type: 'string', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Double-quoted identifier "..." (ANSI SQL standard "" escape)
        if (ch === '"') {
            let end = i + 1;
            while (end < len) {
                if (sql[end] === '"') {
                    if (sql[end + 1] === '"') {
                        end += 2;
                        continue;
                    }
                    end++;
                    break;
                }
                end++;
            }
            tokens.push({ type: 'quoted_ident', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Backtick-quoted identifier `...`
        if (ch === '`') {
            let end = i + 1;
            while (end < len) {
                if (sql[end] === '`') {
                    if (sql[end + 1] === '`') {
                        end += 2;
                        continue;
                    }
                    end++;
                    break;
                }
                end++;
            }
            tokens.push({ type: 'quoted_ident', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Punctuation
        if (ch === '(') {
            tokens.push({ type: 'paren_open', value: '(' });
            i++;
            continue;
        }
        if (ch === ')') {
            tokens.push({ type: 'paren_close', value: ')' });
            i++;
            continue;
        }
        if (ch === ',') {
            tokens.push({ type: 'comma', value: ',' });
            i++;
            continue;
        }
        if (ch === ';') {
            tokens.push({ type: 'semicolon', value: ';' });
            i++;
            continue;
        }
        if (ch === '.') {
            tokens.push({ type: 'dot', value: '.' });
            i++;
            continue;
        }

        // Numbers
        if (/[0-9]/.test(ch)) {
            let end = i + 1;
            while (end < len && /[0-9]/.test(sql[end])) end++;
            if (sql[end] === '.' && /[0-9]/.test(sql[end + 1] ?? '')) {
                end += 2;
                while (end < len && /[0-9]/.test(sql[end])) end++;
            }
            tokens.push({ type: 'number', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Words (including Arabic identifiers)
        if (isWordStart(ch)) {
            let end = i + 1;
            while (end < len && isWordContinue(sql[end])) end++;
            tokens.push({ type: 'word', value: sql.slice(i, end) });
            i = end;
            continue;
        }

        // Operators (->>, !=, <>, <=, >=, ||, ::, ->, :=, or single char)
        if (sql.slice(i, i + 3) === '->>') {
            tokens.push({ type: 'operator', value: '->>' });
            i += 3;
            continue;
        }
        const two = sql.slice(i, i + 2);
        if (TWO_CHAR_OPERATORS.has(two)) {
            tokens.push({ type: 'operator', value: two });
            i += 2;
            continue;
        }
        tokens.push({ type: 'operator', value: ch });
        i++;
    }

    return tokens;
}

function caseKeyword(kw: string, uppercase: boolean): string {
    return uppercase ? kw.toUpperCase() : kw.toLowerCase();
}

/**
 * Pure-TS SQL formatter preserving string literals, quoted identifiers, and comments verbatim.
 */
export function formatSQL(
    sql: string,
    optionsOrUppercase: boolean | SqlFormatOptions = true
): string {
    if (!sql || !sql.trim()) return '';

    const uppercase =
        typeof optionsOrUppercase === 'boolean'
            ? optionsOrUppercase
            : optionsOrUppercase.uppercaseKeywords ?? true;
    const indentSize =
        typeof optionsOrUppercase === 'object' && optionsOrUppercase.indentSize === 4 ? 4 : 2;
    const indent = ' '.repeat(indentSize);

    const rawTokens = tokenizeSQL(sql);
    const tokens = rawTokens.filter((t) => t.type !== 'whitespace');
    if (tokens.length === 0) return '';

    let out = '';
    let parenDepth = 0;
    let currentClause = '';
    let inBetween = false;
    let atLineStart = true;
    let prevToken: SqlToken | null = null;

    const appendNewline = (extraIndent = '') => {
        out = out.replace(/[ \t]+$/, '');
        if (out.length > 0 && !out.endsWith('\n')) {
            out += '\n';
        }
        out += extraIndent;
        atLineStart = true;
    };

    const needsSpaceBefore = (tok: SqlToken): boolean => {
        if (atLineStart || out.length === 0 || !prevToken) return false;
        if (tok.type === 'comma' || tok.type === 'semicolon' || tok.type === 'paren_close' || tok.type === 'dot') {
            return false;
        }
        if (prevToken.type === 'paren_open' || prevToken.type === 'dot') {
            return false;
        }
        // Function call: WORD followed by '(' without space (e.g. COUNT(id), COALESCE(a, b))
        if (
            tok.type === 'paren_open' &&
            prevToken.type === 'word' &&
            !TOP_LEVEL_CLAUSES.has(prevToken.value.toUpperCase()) &&
            !SUB_CLAUSES.has(prevToken.value.toUpperCase()) &&
            !['IN', 'NOT', 'EXISTS', 'VALUES', 'AS', 'WHEN', 'THEN', 'ELSE'].includes(prevToken.value.toUpperCase())
        ) {
            return false;
        }
        if (prevToken.type === 'operator' && prevToken.value === '::') return false;
        if (tok.type === 'operator' && tok.value === '::') return false;
        return true;
    };

    let idx = 0;
    while (idx < tokens.length) {
        const tok = tokens[idx];

        // 1. Check multi-word clauses first (at parenDepth === 0)
        if (tok.type === 'word' && parenDepth === 0) {
            let matchedPhrase: string[] | null = null;
            for (const phrase of MULTI_WORD_CLAUSES) {
                if (idx + phrase.length <= tokens.length) {
                    let ok = true;
                    for (let k = 0; k < phrase.length; k++) {
                        const t = tokens[idx + k];
                        if (t.type !== 'word' || t.value.toUpperCase() !== phrase[k]) {
                            ok = false;
                            break;
                        }
                    }
                    if (ok) {
                        matchedPhrase = phrase;
                        break;
                    }
                }
            }

            if (matchedPhrase) {
                const phraseUpper = matchedPhrase.join(' ');
                if (out.length > 0 && !out.endsWith('\n\n')) {
                    appendNewline('');
                }
                out += caseKeyword(phraseUpper, uppercase);
                atLineStart = false;
                currentClause = phraseUpper;
                inBetween = false;
                prevToken = { type: 'word', value: matchedPhrase[matchedPhrase.length - 1] };
                idx += matchedPhrase.length;
                continue;
            }
        }

        // 2. Line comments: stay at end of current line and force newline after
        if (tok.type === 'line_comment') {
            if (!atLineStart && out.length > 0) {
                out += ' ';
            }
            out += tok.value;
            const nextTok = tokens[idx + 1];
            if (nextTok) {
                appendNewline(nextTok.type === 'comma' ? indent : '');
            }
            prevToken = tok;
            idx++;
            continue;
        }

        // 3. Block comments: keep verbatim
        if (tok.type === 'block_comment') {
            if (needsSpaceBefore(tok)) out += ' ';
            out += tok.value;
            atLineStart = false;
            prevToken = tok;
            idx++;
            continue;
        }

        // 4. Semicolon: end statement and separate multiple statements cleanly
        if (tok.type === 'semicolon') {
            out = out.replace(/[ \t]+$/, '');
            out += ';';
            atLineStart = false;
            currentClause = '';
            inBetween = false;
            parenDepth = 0;
            if (idx + 1 < tokens.length) {
                out += '\n\n';
                atLineStart = true;
            }
            prevToken = tok;
            idx++;
            continue;
        }

        // 5. Parentheses tracking
        if (tok.type === 'paren_open') {
            if (needsSpaceBefore(tok)) out += ' ';
            out += '(';
            parenDepth++;
            atLineStart = false;
            prevToken = tok;
            idx++;
            continue;
        }

        if (tok.type === 'paren_close') {
            parenDepth = Math.max(0, parenDepth - 1);
            out += ')';
            atLineStart = false;
            prevToken = tok;
            idx++;
            continue;
        }

        // 6. Comma handling
        if (tok.type === 'comma') {
            if (atLineStart) {
                // Comma immediately following a line comment (e.g. "SELECT id -- user id\n, name")
                out += ',';
                atLineStart = false;
            } else if (parenDepth === 0 && (currentClause === 'SELECT' || currentClause === 'SET')) {
                out += ',';
                appendNewline(indent);
            } else {
                out += ',';
                atLineStart = false;
            }
            prevToken = tok;
            idx++;
            continue;
        }

        // 7. Word tokens (clauses, sub-clauses, inline keywords, identifiers)
        if (tok.type === 'word') {
            const upper = tok.value.toUpperCase();

            // Top-level clauses at depth 0
            if (parenDepth === 0 && TOP_LEVEL_CLAUSES.has(upper)) {
                if (out.length > 0 && !out.endsWith('\n\n')) {
                    appendNewline('');
                }
                out += caseKeyword(upper, uppercase);
                atLineStart = false;
                currentClause = upper;
                inBetween = false;
                prevToken = tok;
                idx++;
                continue;
            }

            // Indented sub-clauses (ON, AND, OR) at depth 0 — except BETWEEN ... AND
            if (parenDepth === 0 && SUB_CLAUSES.has(upper)) {
                if (upper === 'AND' && inBetween) {
                    if (needsSpaceBefore(tok)) out += ' ';
                    out += caseKeyword(upper, uppercase);
                    inBetween = false;
                    atLineStart = false;
                    prevToken = tok;
                    idx++;
                    continue;
                }
                appendNewline(indent);
                out += caseKeyword(upper, uppercase);
                atLineStart = false;
                prevToken = tok;
                idx++;
                continue;
            }

            if (upper === 'BETWEEN') {
                inBetween = true;
            }

            if (needsSpaceBefore(tok)) out += ' ';
            if (INLINE_KEYWORDS.has(upper) || TOP_LEVEL_CLAUSES.has(upper) || SUB_CLAUSES.has(upper)) {
                out += caseKeyword(upper, uppercase);
            } else {
                out += tok.value;
            }
            atLineStart = false;
            prevToken = tok;
            idx++;
            continue;
        }

        // 8. Strings, quoted identifiers, numbers, operators, dots
        if (needsSpaceBefore(tok)) out += ' ';
        out += tok.value;
        atLineStart = false;
        prevToken = tok;
        idx++;
    }

    return out
        .split('\n')
        .map((line) => line.trimEnd())
        .join('\n')
        .trim();
}

/**
 * Pure-TS SQL minifier dropping comments while preserving string literals & token separation safely.
 */
export function minifySQL(sql: string): string {
    if (!sql || !sql.trim()) return '';
    const tokens = tokenizeSQL(sql).filter(
        (t) => t.type !== 'whitespace' && t.type !== 'line_comment' && t.type !== 'block_comment'
    );
    if (tokens.length === 0) return '';

    let out = '';
    let prev: SqlToken | null = null;

    for (const tok of tokens) {
        if (prev) {
            const noSpaceBefore =
                tok.type === 'comma' ||
                tok.type === 'semicolon' ||
                tok.type === 'paren_close' ||
                tok.type === 'dot';
            const noSpaceAfter = prev.type === 'paren_open' || prev.type === 'dot';
            const isFunctionCall =
                tok.type === 'paren_open' &&
                prev.type === 'word' &&
                !TOP_LEVEL_CLAUSES.has(prev.value.toUpperCase()) &&
                !SUB_CLAUSES.has(prev.value.toUpperCase()) &&
                !['IN', 'NOT', 'EXISTS', 'VALUES', 'AS'].includes(prev.value.toUpperCase());

            if (!noSpaceBefore && !noSpaceAfter && !isFunctionCall) {
                out += ' ';
            }
        }
        out += tok.value;
        prev = tok;
    }

    return out.trim();
}
