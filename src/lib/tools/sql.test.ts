import { describe, it, expect } from 'vitest';
import { formatSQL, minifySQL, tokenizeSQL } from './sql';

describe('Pure-TS SQL Tokenizer, Formatter & Minifier', () => {
    it('preserves single-quoted strings (with escapes), double-quoted and backtick identifiers verbatim', () => {
        const sql =
            `select "SELECT FROM", \`WHERE JOIN\`, 'It''s SELECT FROM WHERE -- /* not comment */' from users where name = 'active'`;
        const formatted = formatSQL(sql);
        expect(formatted).toContain(`'It''s SELECT FROM WHERE -- /* not comment */'`);
        expect(formatted).toContain(`"SELECT FROM"`);
        expect(formatted).toContain('`WHERE JOIN`');
        expect(formatted).toContain(`'active'`);
        expect(formatted).toContain('SELECT');
        expect(formatted).toContain('FROM users');
    });

    it('preserves -- line comments with safe trailing newline and /* block comments */ verbatim', () => {
        const sql = 'SELECT id -- user id\n, name /* full name */ FROM users';
        const formatted = formatSQL(sql);
        const lines = formatted.split('\n');
        const commentLine = lines.find((l) => l.includes('-- user id')) ?? '';
        expect(commentLine.endsWith('-- user id')).toBe(true);
        expect(lines.some((l) => l.trim() === ', name /* full name */')).toBe(true);
    });

    it('formats compound JOINs, GROUP BY, ORDER BY, UNION ALL, WITH CTEs, and keeps function args & BETWEEN..AND intact', () => {
        const sql =
            'select u.id, coalesce(o.total, 0) as total, count(o.id) from users u full outer join orders o on u.id = o.user_id cross join settings s where u.age between 18 and 65 and u.active = true group by u.id order by total desc limit 10';
        const formatted = formatSQL(sql);

        expect(formatted).toContain('FULL OUTER JOIN orders o');
        expect(formatted).toContain('CROSS JOIN settings s');
        expect(formatted).toContain('COALESCE(o.total, 0) AS total,');
        expect(formatted).toContain('COUNT(o.id)');
        expect(formatted).toContain('BETWEEN 18 AND 65');
        expect(formatted).not.toMatch(/BETWEEN 18\s*\n\s*AND 65/);
        expect(formatted).toContain('\n  AND u.active = TRUE');
        expect(formatted).toContain('GROUP BY u.id');
        expect(formatted).toContain('ORDER BY total DESC');
    });

    it('supports lowercase keywords, 4-space indentation, and multi-statement separation', () => {
        const multi = 'SELECT id FROM a; DELETE FROM b WHERE x = 1 AND y = 2;';
        const lower4 = formatSQL(multi, { uppercaseKeywords: false, indentSize: 4 });
        expect(lower4).toContain('select id\nfrom a;\n\ndelete from b\nwhere x = 1\n    and y = 2;');
    });

    it('minifies SQL stripping comments safely without merging adjacent tokens', () => {
        const sql = "SELECT/*comment*/id, name -- line comment\nFROM users WHERE note = 'a   b'";
        const min = minifySQL(sql);
        expect(min).toBe("SELECT id, name FROM users WHERE note = 'a   b'");
        expect(min).not.toContain('comment');
        expect(tokenizeSQL(sql).length).toBeGreaterThan(5);
    });

    it('properly uppercases and lowercases multi-word clause keywords inside CTEs and subqueries', () => {
        const cte =
            'with active_users as (select u.id, count(o.id) from users u left outer join orders o on o.uid = u.id group by u.id order by u.id desc) select * from active_users;';
        const upper = formatSQL(cte, { uppercaseKeywords: true });
        expect(upper).toContain('LEFT OUTER JOIN orders o');
        expect(upper).toContain('GROUP BY u.id');
        expect(upper).toContain('ORDER BY u.id DESC');

        const lower = formatSQL(upper, { uppercaseKeywords: false });
        expect(lower).toContain('left outer join orders o');
        expect(lower).toContain('group by u.id');
        expect(lower).toContain('order by u.id desc');
    });

    it('Tier 5: preserves ANSI/PostgreSQL strings ending with trailing backslash without swallowing subsequent SQL', () => {
        const sql = "SELECT 'C:\\' AS path, status FROM users WHERE role = 'admin';";
        const tokens = tokenizeSQL(sql);
        const stringTokens = tokens.filter((t) => t.type === 'string').map((t) => t.value);
        expect(stringTokens).toEqual(["'C:\\'", "'admin'"]);

        const formatted = formatSQL(sql);
        expect(formatted).toContain("'C:\\' AS path");
        expect(formatted).toContain('FROM users');
        expect(formatted).toContain("WHERE role = 'admin'");
    });

    it("Tier 5 Round 2: preserves prefixed SQL literals (E'...', N'...', B'...', X'...') with zero inserted space", () => {
        const pgSql = "SELECT E'hello \\'world\\'' FROM users;";
        expect(formatSQL(pgSql)).toBe("SELECT E'hello \\'world\\''\nFROM users;");
        expect(minifySQL(pgSql)).toBe("SELECT E'hello \\'world\\'' FROM users;");

        const nSql = "SELECT N'مرحبا' FROM users;";
        expect(formatSQL(nSql)).toBe("SELECT N'مرحبا'\nFROM users;");
        expect(minifySQL(nSql)).toBe("SELECT N'مرحبا' FROM users;");

        const bxSql = "SELECT B'1010', X'FF' FROM dual;";
        expect(formatSQL(bxSql)).toBe("SELECT B'1010',\n  X'FF'\nFROM dual;");
        expect(minifySQL(bxSql)).toBe("SELECT B'1010', X'FF' FROM dual;");
    });
});
