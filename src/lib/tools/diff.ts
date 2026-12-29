import { ARABIC_DIACRITICS_REGEX, ARABIC_TATWEEL_REGEX } from './arabic-text';

export interface DiffOptions {
    ignoreWhitespace?: boolean;
    ignoreCase?: boolean;
    ignoreTashkeel?: boolean;
}

export interface DiffLine {
    type: 'same' | 'added' | 'removed';
    line: string;
    oldLine?: number;
    newLine?: number;
}

export interface WordDiffSegment {
    type: 'same' | 'added' | 'removed';
    text: string;
}

export interface PairedDiffRow {
    type: 'same' | 'added' | 'removed' | 'modified';
    oldLine?: number;
    newLine?: number;
    left?: string;
    right?: string;
    leftSegments?: WordDiffSegment[];
    rightSegments?: WordDiffSegment[];
}

export interface LineDiffResult {
    lines: DiffLine[];
    summary: {
        added: number;
        removed: number;
        unchanged: number;
    };
    truncatedFallback?: boolean;
}

const MAX_LINE_DP_CELLS = 2_500_000;
const MAX_WORD_DP_CELLS = 250_000;

export function normalizeForDiff(text: string, options?: DiffOptions): string {
    let out = text;
    if (options?.ignoreTashkeel) {
        out = out.replace(ARABIC_DIACRITICS_REGEX, '').replace(ARABIC_TATWEEL_REGEX, '');
    }
    if (options?.ignoreWhitespace) {
        out = out.trim().replace(/\s+/g, ' ');
    }
    if (options?.ignoreCase) {
        out = out.toLowerCase();
    }
    return out;
}

function resolveDiffOptions(options?: boolean | DiffOptions): DiffOptions {
    if (typeof options === 'boolean') {
        return { ignoreWhitespace: options };
    }
    return options ?? {};
}

/**
 * Pure-TS LCS Line Diff with prefix/suffix trimming, flat Int32Array DP table,
 * and automatic O(N) fallback guard for massive inputs.
 */
export function computeLineDiff(
    a: string,
    b: string,
    options?: boolean | DiffOptions
): LineDiffResult {
    const opts = resolveDiffOptions(options);
    const linesA = a === '' ? [] : a.split(/\r?\n/);
    const linesB = b === '' ? [] : b.split(/\r?\n/);

    const normA = linesA.map((l) => normalizeForDiff(l, opts));
    const normB = linesB.map((l) => normalizeForDiff(l, opts));

    const m = linesA.length;
    const n = linesB.length;

    // 1. Common prefix trimming
    let prefix = 0;
    while (prefix < m && prefix < n && normA[prefix] === normB[prefix]) {
        prefix++;
    }

    // 2. Common suffix trimming
    let suffix = 0;
    while (
        suffix < m - prefix &&
        suffix < n - prefix &&
        normA[m - 1 - suffix] === normB[n - 1 - suffix]
    ) {
        suffix++;
    }

    const result: DiffLine[] = [];

    // Emit common prefix
    for (let i = 0; i < prefix; i++) {
        result.push({ type: 'same', line: linesB[i], oldLine: i + 1, newLine: i + 1 });
    }

    const tm = m - prefix - suffix;
    const tn = n - prefix - suffix;
    let truncatedFallback = false;

    if (tm > 0 && tn > 0) {
        if (tm * tn > MAX_LINE_DP_CELLS) {
            // Safe linear fallback to prevent OOM / browser hang
            truncatedFallback = true;
            const maxLen = Math.max(tm, tn);
            for (let k = 0; k < maxLen; k++) {
                const idxA = prefix + k;
                const idxB = prefix + k;
                const hasA = k < tm;
                const hasB = k < tn;
                if (hasA && hasB && normA[idxA] === normB[idxB]) {
                    result.push({
                        type: 'same',
                        line: linesB[idxB],
                        oldLine: idxA + 1,
                        newLine: idxB + 1,
                    });
                } else {
                    if (hasA) {
                        result.push({ type: 'removed', line: linesA[idxA], oldLine: idxA + 1 });
                    }
                    if (hasB) {
                        result.push({ type: 'added', line: linesB[idxB], newLine: idxB + 1 });
                    }
                }
            }
        } else {
            // Flat Int32Array DP table for LCS
            const cols = tn + 1;
            const dp = new Int32Array((tm + 1) * cols);

            for (let i = tm - 1; i >= 0; i--) {
                const rowOffset = i * cols;
                const nextRowOffset = (i + 1) * cols;
                const aNorm = normA[prefix + i];
                for (let j = tn - 1; j >= 0; j--) {
                    if (aNorm === normB[prefix + j]) {
                        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
                    } else {
                        const down = dp[nextRowOffset + j];
                        const right = dp[rowOffset + j + 1];
                        dp[rowOffset + j] = down >= right ? down : right;
                    }
                }
            }

            let i = 0;
            let j = 0;
            while (i < tm && j < tn) {
                const idxA = prefix + i;
                const idxB = prefix + j;
                if (normA[idxA] === normB[idxB]) {
                    result.push({
                        type: 'same',
                        line: linesB[idxB],
                        oldLine: idxA + 1,
                        newLine: idxB + 1,
                    });
                    i++;
                    j++;
                } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
                    result.push({ type: 'removed', line: linesA[idxA], oldLine: idxA + 1 });
                    i++;
                } else {
                    result.push({ type: 'added', line: linesB[idxB], newLine: idxB + 1 });
                    j++;
                }
            }
            while (i < tm) {
                const idxA = prefix + i;
                result.push({ type: 'removed', line: linesA[idxA], oldLine: idxA + 1 });
                i++;
            }
            while (j < tn) {
                const idxB = prefix + j;
                result.push({ type: 'added', line: linesB[idxB], newLine: idxB + 1 });
                j++;
            }
        }
    } else if (tm > 0) {
        for (let i = 0; i < tm; i++) {
            const idxA = prefix + i;
            result.push({ type: 'removed', line: linesA[idxA], oldLine: idxA + 1 });
        }
    } else if (tn > 0) {
        for (let j = 0; j < tn; j++) {
            const idxB = prefix + j;
            result.push({ type: 'added', line: linesB[idxB], newLine: idxB + 1 });
        }
    }

    // Emit common suffix
    for (let s = 0; s < suffix; s++) {
        const idxA = m - suffix + s;
        const idxB = n - suffix + s;
        result.push({
            type: 'same',
            line: linesB[idxB],
            oldLine: idxA + 1,
            newLine: idxB + 1,
        });
    }

    let added = 0;
    let removed = 0;
    let unchanged = 0;
    for (const item of result) {
        if (item.type === 'added') added++;
        else if (item.type === 'removed') removed++;
        else unchanged++;
    }

    const output: LineDiffResult = {
        lines: result,
        summary: { added, removed, unchanged },
    };
    if (truncatedFallback) {
        output.truncatedFallback = true;
    }
    return output;
}

function mergeSegments(segments: WordDiffSegment[]): WordDiffSegment[] {
    const merged: WordDiffSegment[] = [];
    for (const seg of segments) {
        if (!seg.text) continue;
        const prev = merged[merged.length - 1];
        if (prev && prev.type === seg.type) {
            prev.text += seg.text;
        } else {
            merged.push({ ...seg });
        }
    }
    return merged;
}

export function computeWordDiff(
    oldLine: string,
    newLine: string,
    options?: DiffOptions
): { leftSegments: WordDiffSegment[]; rightSegments: WordDiffSegment[] } {
    const tokensA = oldLine.split(/(\s+)/).filter((t) => t.length > 0);
    const tokensB = newLine.split(/(\s+)/).filter((t) => t.length > 0);

    if (tokensA.length * tokensB.length > MAX_WORD_DP_CELLS) {
        return {
            leftSegments: oldLine ? [{ type: 'removed', text: oldLine }] : [],
            rightSegments: newLine ? [{ type: 'added', text: newLine }] : [],
        };
    }

    const normA = tokensA.map((t) => normalizeForDiff(t, options));
    const normB = tokensB.map((t) => normalizeForDiff(t, options));

    const m = tokensA.length;
    const n = tokensB.length;
    const cols = n + 1;
    const dp = new Int32Array((m + 1) * cols);

    for (let i = m - 1; i >= 0; i--) {
        const row = i * cols;
        const nextRow = (i + 1) * cols;
        for (let j = n - 1; j >= 0; j--) {
            if (normA[i] === normB[j]) {
                dp[row + j] = dp[nextRow + j + 1] + 1;
            } else {
                const down = dp[nextRow + j];
                const right = dp[row + j + 1];
                dp[row + j] = down >= right ? down : right;
            }
        }
    }

    const left: WordDiffSegment[] = [];
    const right: WordDiffSegment[] = [];
    let i = 0;
    let j = 0;

    while (i < m && j < n) {
        if (normA[i] === normB[j]) {
            left.push({ type: 'same', text: tokensA[i] });
            right.push({ type: 'same', text: tokensB[j] });
            i++;
            j++;
        } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
            left.push({ type: 'removed', text: tokensA[i] });
            i++;
        } else {
            right.push({ type: 'added', text: tokensB[j] });
            j++;
        }
    }
    while (i < m) {
        left.push({ type: 'removed', text: tokensA[i] });
        i++;
    }
    while (j < n) {
        right.push({ type: 'added', text: tokensB[j] });
        j++;
    }

    return {
        leftSegments: mergeSegments(left),
        rightSegments: mergeSegments(right),
    };
}

const MAX_TOTAL_WORD_DP_CELLS = 1_500_000;

export function buildSideBySideRows(
    lines: DiffLine[],
    options?: DiffOptions
): PairedDiffRow[] {
    const rows: PairedDiffRow[] = [];
    let i = 0;
    let totalWordDpCells = 0;

    while (i < lines.length) {
        const cur = lines[i];
        if (cur.type === 'same') {
            rows.push({
                type: 'same',
                oldLine: cur.oldLine,
                newLine: cur.newLine,
                left: cur.line,
                right: cur.line,
            });
            i++;
            continue;
        }

        // Collect contiguous removed followed by contiguous added to pair into 'modified' rows
        const removedBlock: DiffLine[] = [];
        while (i < lines.length && lines[i].type === 'removed') {
            removedBlock.push(lines[i]);
            i++;
        }
        const addedBlock: DiffLine[] = [];
        while (i < lines.length && lines[i].type === 'added') {
            addedBlock.push(lines[i]);
            i++;
        }

        const pairCount = Math.min(removedBlock.length, addedBlock.length);
        for (let k = 0; k < pairCount; k++) {
            const rem = removedBlock[k];
            const add = addedBlock[k];
            let leftSegments: WordDiffSegment[];
            let rightSegments: WordDiffSegment[];

            if (totalWordDpCells >= MAX_TOTAL_WORD_DP_CELLS) {
                leftSegments = rem.line ? [{ type: 'removed', text: rem.line }] : [];
                rightSegments = add.line ? [{ type: 'added', text: add.line }] : [];
            } else {
                const countA = rem.line ? rem.line.split(/\s+/).length * 2 : 0;
                const countB = add.line ? add.line.split(/\s+/).length * 2 : 0;
                const estCells = countA * countB;
                if (totalWordDpCells + estCells > MAX_TOTAL_WORD_DP_CELLS) {
                    totalWordDpCells = MAX_TOTAL_WORD_DP_CELLS;
                    leftSegments = rem.line ? [{ type: 'removed', text: rem.line }] : [];
                    rightSegments = add.line ? [{ type: 'added', text: add.line }] : [];
                } else {
                    totalWordDpCells += estCells;
                    const wd = computeWordDiff(rem.line, add.line, options);
                    leftSegments = wd.leftSegments;
                    rightSegments = wd.rightSegments;
                }
            }

            rows.push({
                type: 'modified',
                oldLine: rem.oldLine,
                newLine: add.newLine,
                left: rem.line,
                right: add.line,
                leftSegments,
                rightSegments,
            });
        }
        for (let k = pairCount; k < removedBlock.length; k++) {
            const rem = removedBlock[k];
            rows.push({
                type: 'removed',
                oldLine: rem.oldLine,
                left: rem.line,
            });
        }
        for (let k = pairCount; k < addedBlock.length; k++) {
            const add = addedBlock[k];
            rows.push({
                type: 'added',
                newLine: add.newLine,
                right: add.line,
            });
        }
    }

    return rows;
}

export function formatUnifiedDiffText(lines: DiffLine[]): string {
    return lines
        .map((l) => {
            const prefix = l.type === 'added' ? '+' : l.type === 'removed' ? '-' : ' ';
            return `${prefix} ${l.line}`;
        })
        .join('\n');
}
