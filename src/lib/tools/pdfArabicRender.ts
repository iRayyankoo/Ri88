export const ARABIC_FONT_STACK = '"IBM Plex Sans Arabic", "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';
export const MONO_FONT_STACK = '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
export const DEFAULT_ARABIC_DPR = 3;
export const A4_WIDTH_PT = 595.28;
export const A4_HEIGHT_PT = 841.89;

export interface RenderedArabicPng {
    pngBytes: Uint8Array;
    widthPt: number;
    heightPt: number;
}

export type PdfDocBlock =
    | { type: 'heading'; level: 1 | 2 | 3 | 4; text: string }
    | { type: 'paragraph'; text: string }
    | { type: 'list'; ordered: boolean; items: string[] }
    | { type: 'blockquote'; text: string }
    | { type: 'code'; text: string; language?: string }
    | { type: 'table'; headers: string[]; rows: string[][] }
    | { type: 'hr' };

export type PlannedDrawOp =
    | {
          kind: 'text';
          text: string;
          x: number;
          y: number;
          fontSize: number;
          fontWeight: string | number;
          color: string;
          align: 'right' | 'left' | 'center';
          dir: 'rtl' | 'ltr';
          monospace?: boolean;
          italic?: boolean;
      }
    | {
          kind: 'rect';
          x: number;
          y: number;
          width: number;
          height: number;
          fill?: string;
          stroke?: string;
          lineWidth?: number;
          radius?: number;
      }
    | {
          kind: 'line';
          x1: number;
          y1: number;
          x2: number;
          y2: number;
          color: string;
          lineWidth: number;
      };

export interface PlannedPage {
    pageNumber: number;
    widthPt: number;
    heightPt: number;
    ops: PlannedDrawOp[];
}

const RTL_STRONG_REGEX = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const LTR_STRONG_REGEX = /[A-Za-z]/;
const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

/**
 * Detects whether a text string should be shaped as RTL or LTR based on the
 * first strong directional character (or RTL presence when no Latin letters exist).
 */
export function detectTextDirection(text: string): 'rtl' | 'ltr' {
    for (const ch of text) {
        if (RTL_STRONG_REGEX.test(ch)) return 'rtl';
        if (LTR_STRONG_REGEX.test(ch)) return 'ltr';
    }
    return RTL_STRONG_REGEX.test(text) ? 'rtl' : 'ltr';
}

/**
 * Converts Western ASCII digits (0-9) into Eastern Arabic-Indic digits (٠-٩).
 */
export function toArabicIndicDigits(value: string | number): string {
    return String(value).replace(/[0-9]/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
}

function finiteOr(value: number | undefined, fallback: number): number {
    return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * Pure greedy word wrapper with character-level fallback for single tokens wider
 * than maxWidth. Preserves explicit newlines and blank lines.
 */
export function wrapTextByWidth(
    text: string,
    maxWidth: number,
    measureWidth: (s: string) => number,
    opts?: { preserveWhitespace?: boolean }
): string[] {
    const safeMaxWidth = Math.max(1, finiteOr(maxWidth, 1));
    const rawLines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const result: string[] = [];

    const breakOverlongToken = (token: string): string[] => {
        const chars = Array.from(token);
        const chunks: string[] = [];
        let current = '';
        for (const ch of chars) {
            const candidate = current + ch;
            if (current.length > 0 && measureWidth(candidate) > safeMaxWidth) {
                chunks.push(current);
                current = ch;
            } else {
                current = candidate;
            }
        }
        if (current.length > 0) chunks.push(current);
        return chunks.length > 0 ? chunks : [''];
    };

    const preserveWhitespace = opts?.preserveWhitespace === true;

    for (const rawLine of rawLines) {
        if (preserveWhitespace) {
            const expanded = rawLine.replace(/\t/g, '    ');
            if (expanded.trim().length === 0) {
                result.push('');
                continue;
            }
            if (measureWidth(expanded) <= safeMaxWidth) {
                result.push(expanded);
                continue;
            }
            const tokens = expanded.match(/[ ]+|\S+/g) ?? [];
            let currentLine = '';
            for (const token of tokens) {
                const candidate = currentLine + token;
                if (measureWidth(candidate) <= safeMaxWidth) {
                    currentLine = candidate;
                    continue;
                }
                if (currentLine.length > 0) {
                    result.push(currentLine);
                    currentLine = '';
                    if (/^[ ]+$/.test(token)) {
                        continue;
                    }
                }
                if (measureWidth(token) <= safeMaxWidth) {
                    currentLine = token;
                } else {
                    const broken = breakOverlongToken(token);
                    for (let i = 0; i < broken.length - 1; i++) {
                        result.push(broken[i]);
                    }
                    currentLine = broken[broken.length - 1] ?? '';
                }
            }
            if (currentLine.length > 0) {
                result.push(currentLine);
            }
            continue;
        }

        if (rawLine.trim().length === 0) {
            result.push('');
            continue;
        }
        const words = rawLine.trim().split(/\s+/);
        let currentLine = '';

        for (const word of words) {
            const candidate = currentLine ? `${currentLine} ${word}` : word;
            if (measureWidth(candidate) <= safeMaxWidth) {
                currentLine = candidate;
                continue;
            }

            if (currentLine) {
                result.push(currentLine);
                currentLine = '';
            }

            if (measureWidth(word) <= safeMaxWidth) {
                currentLine = word;
            } else {
                const broken = breakOverlongToken(word);
                for (let i = 0; i < broken.length - 1; i++) {
                    result.push(broken[i]);
                }
                currentLine = broken[broken.length - 1] ?? '';
            }
        }

        if (currentLine) {
            result.push(currentLine);
        }
    }

    return result.length > 0 ? result : [''];
}

export interface LayoutBlocksOptions {
    dir: 'rtl' | 'ltr' | 'auto';
    fontSize?: number;
    marginPt?: number;
    showPageNumbers?: boolean;
    measureWidth: (
        text: string,
        fontSizePt: number,
        weight: string | number,
        monospace?: boolean
    ) => number;
}

const HEADING_SCALES: Record<1 | 2 | 3 | 4, number> = {
    1: 1.75,
    2: 1.45,
    3: 1.22,
    4: 1.08,
};

function resolveBlockDir(dir: 'rtl' | 'ltr' | 'auto', sampleText: string): 'rtl' | 'ltr' {
    if (dir === 'auto') return detectTextDirection(sampleText);
    return dir;
}

/**
 * Pure A4 document layout & pagination engine.
 * Handles headings (with orphan-heading prevention), paragraphs, ordered/unordered lists,
 * blockquotes, code blocks, tables, horizontal rules, and optional page number footers.
 */
export function layoutBlocksToPages(
    blocks: PdfDocBlock[],
    opts: LayoutBlocksOptions
): PlannedPage[] {
    const baseFontSize = Math.max(8, Math.min(28, finiteOr(opts.fontSize, 12)));
    const marginPt = Math.max(24, Math.min(96, finiteOr(opts.marginPt, 48)));
    const footerReserve = opts.showPageNumbers ? 26 : 0;
    const contentWidth = A4_WIDTH_PT - marginPt * 2;
    const topY = marginPt;
    const bottomY = A4_HEIGHT_PT - marginPt - footerReserve;
    const bodyLineHeight = baseFontSize * 1.6;

    const pages: PlannedPage[] = [];
    let currentOps: PlannedDrawOp[] = [];
    let cursorY = topY;

    const startNewPage = () => {
        if (currentOps.length > 0 || pages.length === 0) {
            pages.push({
                pageNumber: pages.length + 1,
                widthPt: A4_WIDTH_PT,
                heightPt: A4_HEIGHT_PT,
                ops: currentOps,
            });
        }
        currentOps = [];
        cursorY = topY;
    };

    const ensureSpace = (neededHeight: number) => {
        if (cursorY > topY && cursorY + neededHeight > bottomY) {
            startNewPage();
        }
    };

    const textAnchorX = (blockDir: 'rtl' | 'ltr', insetLeft = 0, insetRight = 0) =>
        blockDir === 'rtl' ? A4_WIDTH_PT - marginPt - insetRight : marginPt + insetLeft;

    const estimateBlockMinimumHeight = (block: PdfDocBlock | undefined): number => {
        if (!block) return 0;
        switch (block.type) {
            case 'heading': {
                const hSize = baseFontSize * HEADING_SCALES[block.level];
                return hSize * 1.45;
            }
            case 'paragraph':
                return bodyLineHeight;
            case 'list':
                return bodyLineHeight;
            case 'blockquote':
                return bodyLineHeight * 2 + 16;
            case 'code': {
                const codeSize = Math.max(8.5, baseFontSize * 0.86);
                return codeSize * 1.5 * 2 + 16;
            }
            case 'table':
                return bodyLineHeight * 2 + 12;
            case 'hr':
                return 16;
        }
    };

    for (let blockIdx = 0; blockIdx < blocks.length; blockIdx++) {
        const block = blocks[blockIdx];

        if (block.type === 'hr') {
            ensureSpace(16);
            const lineY = cursorY + 7;
            currentOps.push({
                kind: 'line',
                x1: marginPt,
                y1: lineY,
                x2: A4_WIDTH_PT - marginPt,
                y2: lineY,
                color: '#cbd5e1',
                lineWidth: 1,
            });
            cursorY += 16;
            continue;
        }

        if (block.type === 'heading') {
            const hSize = Math.round(baseFontSize * HEADING_SCALES[block.level] * 10) / 10;
            const hLineHeight = hSize * 1.42;
            const blockDir = resolveBlockDir(opts.dir, block.text);
            const lines = wrapTextByWidth(block.text, contentWidth, (s) =>
                opts.measureWidth(s, hSize, 700, false)
            );
            const headingHeight = lines.length * hLineHeight + (block.level <= 2 ? 10 : 6);
            const topGap = cursorY > topY ? (block.level === 1 ? 10 : 8) : 0;
            const nextMinHeight = estimateBlockMinimumHeight(blocks[blockIdx + 1]);

            // Orphan-heading prevention: keep heading together with at least the first line of the next block.
            if (cursorY > topY && cursorY + topGap + headingHeight + nextMinHeight > bottomY) {
                startNewPage();
            } else {
                cursorY += topGap;
            }

            for (const line of lines) {
                if (cursorY + hLineHeight > bottomY && cursorY > topY) {
                    startNewPage();
                }
                currentOps.push({
                    kind: 'text',
                    text: line,
                    x: textAnchorX(blockDir),
                    y: cursorY + hSize,
                    fontSize: hSize,
                    fontWeight: 700,
                    color: '#0f172a',
                    align: blockDir === 'rtl' ? 'right' : 'left',
                    dir: blockDir,
                });
                cursorY += hLineHeight;
            }

            if (block.level === 1) {
                currentOps.push({
                    kind: 'line',
                    x1: marginPt,
                    y1: cursorY + 2,
                    x2: A4_WIDTH_PT - marginPt,
                    y2: cursorY + 2,
                    color: '#e2e8f0',
                    lineWidth: 1,
                });
                cursorY += 10;
            } else {
                cursorY += 6;
            }
            continue;
        }

        if (block.type === 'paragraph') {
            const blockDir = resolveBlockDir(opts.dir, block.text);
            const lines = wrapTextByWidth(block.text, contentWidth, (s) =>
                opts.measureWidth(s, baseFontSize, 400, false)
            );
            for (const line of lines) {
                ensureSpace(bodyLineHeight);
                if (line.length > 0) {
                    currentOps.push({
                        kind: 'text',
                        text: line,
                        x: textAnchorX(blockDir),
                        y: cursorY + baseFontSize,
                        fontSize: baseFontSize,
                        fontWeight: 400,
                        color: '#1e293b',
                        align: blockDir === 'rtl' ? 'right' : 'left',
                        dir: blockDir,
                    });
                }
                cursorY += bodyLineHeight;
            }
            cursorY += 6;
            continue;
        }

        if (block.type === 'list') {
            const indent = 18;
            const listWidth = Math.max(40, contentWidth - indent);
            for (let i = 0; i < block.items.length; i++) {
                const itemText = block.items[i] ?? '';
                const itemDir = resolveBlockDir(opts.dir, itemText);
                const marker = block.ordered
                    ? itemDir === 'rtl'
                        ? `${toArabicIndicDigits(i + 1)}.`
                        : `${i + 1}.`
                    : '•';
                const lines = wrapTextByWidth(itemText, listWidth, (s) =>
                    opts.measureWidth(s, baseFontSize, 400, false)
                );

                for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
                    ensureSpace(bodyLineHeight);
                    if (lineIdx === 0) {
                        currentOps.push({
                            kind: 'text',
                            text: marker,
                            x: textAnchorX(itemDir),
                            y: cursorY + baseFontSize,
                            fontSize: baseFontSize,
                            fontWeight: 700,
                            color: '#0f766e',
                            align: itemDir === 'rtl' ? 'right' : 'left',
                            dir: itemDir,
                        });
                    }
                    const lineText = lines[lineIdx];
                    if (lineText.length > 0) {
                        currentOps.push({
                            kind: 'text',
                            text: lineText,
                            x:
                                itemDir === 'rtl'
                                    ? textAnchorX('rtl', 0, indent)
                                    : textAnchorX('ltr', indent, 0),
                            y: cursorY + baseFontSize,
                            fontSize: baseFontSize,
                            fontWeight: 400,
                            color: '#1e293b',
                            align: itemDir === 'rtl' ? 'right' : 'left',
                            dir: itemDir,
                        });
                    }
                    cursorY += bodyLineHeight;
                }
                cursorY += 3;
            }
            cursorY += 4;
            continue;
        }

        if (block.type === 'blockquote') {
            const blockDir = resolveBlockDir(opts.dir, block.text);
            const padX = 12;
            const padY = 8;
            const innerWidth = Math.max(40, contentWidth - padX * 2 - 4);
            const lines = wrapTextByWidth(block.text, innerWidth, (s) =>
                opts.measureWidth(s, baseFontSize, 400, false)
            );
            const boxHeight = lines.length * bodyLineHeight + padY * 2;
            ensureSpace(Math.min(boxHeight, bodyLineHeight * 2 + padY * 2));

            let sliceStart = 0;
            while (sliceStart < lines.length) {
                const availHeight = Math.max(bodyLineHeight + padY * 2, bottomY - cursorY);
                const maxFitLines = Math.max(1, Math.floor((availHeight - padY * 2) / bodyLineHeight));
                const chunk = lines.slice(sliceStart, sliceStart + maxFitLines);
                const chunkHeight = chunk.length * bodyLineHeight + padY * 2;

                currentOps.push({
                    kind: 'rect',
                    x: marginPt,
                    y: cursorY,
                    width: contentWidth,
                    height: chunkHeight,
                    fill: '#f8fafc',
                    radius: 4,
                });
                const accentX = blockDir === 'rtl' ? A4_WIDTH_PT - marginPt - 3 : marginPt;
                currentOps.push({
                    kind: 'rect',
                    x: accentX,
                    y: cursorY,
                    width: 3,
                    height: chunkHeight,
                    fill: '#0d9488',
                });

                let lineY = cursorY + padY;
                for (const line of chunk) {
                    currentOps.push({
                        kind: 'text',
                        text: line,
                        x:
                            blockDir === 'rtl'
                                ? A4_WIDTH_PT - marginPt - padX - 3
                                : marginPt + padX + 3,
                        y: lineY + baseFontSize,
                        fontSize: baseFontSize,
                        fontWeight: 400,
                        color: '#334155',
                        align: blockDir === 'rtl' ? 'right' : 'left',
                        dir: blockDir,
                        italic: true,
                    });
                    lineY += bodyLineHeight;
                }

                cursorY += chunkHeight + 6;
                sliceStart += chunk.length;
                if (sliceStart < lines.length) {
                    startNewPage();
                }
            }
            continue;
        }

        if (block.type === 'code') {
            const codeSize = Math.max(8.5, baseFontSize * 0.86);
            const codeLineHeight = codeSize * 1.5;
            const padX = 10;
            const padY = 8;
            const innerWidth = Math.max(40, contentWidth - padX * 2);
            const lines = wrapTextByWidth(
                block.text,
                innerWidth,
                (s) => opts.measureWidth(s, codeSize, 400, true),
                { preserveWhitespace: true }
            );
            ensureSpace(Math.min(lines.length * codeLineHeight + padY * 2, codeLineHeight * 2 + padY * 2));

            let sliceStart = 0;
            while (sliceStart < lines.length) {
                const availHeight = Math.max(codeLineHeight + padY * 2, bottomY - cursorY);
                const maxFitLines = Math.max(1, Math.floor((availHeight - padY * 2) / codeLineHeight));
                const chunk = lines.slice(sliceStart, sliceStart + maxFitLines);
                const chunkHeight = chunk.length * codeLineHeight + padY * 2;

                currentOps.push({
                    kind: 'rect',
                    x: marginPt,
                    y: cursorY,
                    width: contentWidth,
                    height: chunkHeight,
                    fill: '#f1f5f9',
                    stroke: '#cbd5e1',
                    lineWidth: 0.75,
                    radius: 4,
                });

                let lineY = cursorY + padY;
                for (const line of chunk) {
                    currentOps.push({
                        kind: 'text',
                        text: line,
                        x: marginPt + padX,
                        y: lineY + codeSize,
                        fontSize: codeSize,
                        fontWeight: 400,
                        color: '#0f172a',
                        align: 'left',
                        dir: 'ltr',
                        monospace: true,
                    });
                    lineY += codeLineHeight;
                }

                cursorY += chunkHeight + 8;
                sliceStart += chunk.length;
                if (sliceStart < lines.length) {
                    startNewPage();
                }
            }
            continue;
        }

        if (block.type === 'table') {
            const colCount = Math.max(
                block.headers.length,
                ...block.rows.map((r) => r.length),
                1
            );
            const tableFontSize = Math.max(8.5, baseFontSize * 0.9);
            const cellLineHeight = tableFontSize * 1.45;
            const cellPadX = 6;
            const cellPadY = 5;
            const colWidth = contentWidth / colCount;
            const tableSample = [...block.headers, ...(block.rows[0] ?? [])].join(' ');
            const tableDir = resolveBlockDir(opts.dir, tableSample);

            const drawRow = (cells: string[], isHeader: boolean) => {
                const wrappedCells = Array.from({ length: colCount }, (_, colIdx) => {
                    const text = cells[colIdx] ?? '';
                    return wrapTextByWidth(text, Math.max(16, colWidth - cellPadX * 2), (s) =>
                        opts.measureWidth(s, tableFontSize, isHeader ? 700 : 400, false)
                    );
                });
                const maxLines = Math.max(1, ...wrappedCells.map((c) => c.length));
                const rowHeight = maxLines * cellLineHeight + cellPadY * 2;
                ensureSpace(rowHeight);

                currentOps.push({
                    kind: 'rect',
                    x: marginPt,
                    y: cursorY,
                    width: contentWidth,
                    height: rowHeight,
                    fill: isHeader ? '#f1f5f9' : '#ffffff',
                    stroke: '#cbd5e1',
                    lineWidth: 0.75,
                });

                for (let colIdx = 0; colIdx < colCount; colIdx++) {
                    const visualCol = tableDir === 'rtl' ? colCount - 1 - colIdx : colIdx;
                    const cellX = marginPt + visualCol * colWidth;

                    if (colIdx > 0) {
                        currentOps.push({
                            kind: 'line',
                            x1: marginPt + colIdx * colWidth,
                            y1: cursorY,
                            x2: marginPt + colIdx * colWidth,
                            y2: cursorY + rowHeight,
                            color: '#cbd5e1',
                            lineWidth: 0.75,
                        });
                    }

                    const lines = wrappedCells[colIdx];
                    let textY = cursorY + cellPadY;
                    for (const line of lines) {
                        currentOps.push({
                            kind: 'text',
                            text: line,
                            x: tableDir === 'rtl' ? cellX + colWidth - cellPadX : cellX + cellPadX,
                            y: textY + tableFontSize,
                            fontSize: tableFontSize,
                            fontWeight: isHeader ? 700 : 400,
                            color: isHeader ? '#0f172a' : '#1e293b',
                            align: tableDir === 'rtl' ? 'right' : 'left',
                            dir: tableDir,
                        });
                        textY += cellLineHeight;
                    }
                }

                cursorY += rowHeight;
            };

            if (block.headers.length > 0) {
                drawRow(block.headers, true);
            }
            for (const row of block.rows) {
                drawRow(row, false);
            }
            cursorY += 8;
        }
    }

    if (currentOps.length > 0 || pages.length === 0) {
        pages.push({
            pageNumber: pages.length + 1,
            widthPt: A4_WIDTH_PT,
            heightPt: A4_HEIGHT_PT,
            ops: currentOps,
        });
    }

    if (opts.showPageNumbers) {
        const total = pages.length;
        const sampleAll = blocks
            .map((b) => {
                if ('text' in b) return b.text;
                if (b.type === 'list') return b.items.join(' ');
                if (b.type === 'table') return [...b.headers, ...b.rows.flat()].join(' ');
                return '';
            })
            .join(' ');
        const docDir = resolveBlockDir(opts.dir, sampleAll);
        const footerSize = 9.5;
        const footerY = A4_HEIGHT_PT - marginPt + 12;

        for (const page of pages) {
            const label =
                docDir === 'rtl'
                    ? `صفحة ${toArabicIndicDigits(page.pageNumber)} من ${toArabicIndicDigits(total)}`
                    : `Page ${page.pageNumber} of ${total}`;
            page.ops.push({
                kind: 'text',
                text: label,
                x: A4_WIDTH_PT / 2,
                y: footerY,
                fontSize: footerSize,
                fontWeight: 500,
                color: '#64748b',
                align: 'center',
                dir: docDir,
            });
        }
    }

    return pages;
}

function assertBrowserDocument(): Document {
    if (typeof document === 'undefined') {
        throw new Error('توليد الصور النصية متاح داخل المتصفح فقط');
    }
    return document;
}

async function waitForFontsReady(doc: Document): Promise<void> {
    if ('fonts' in doc && doc.fonts?.ready) {
        try {
            await doc.fonts.ready;
        } catch {
            // Proceed gracefully with system Arabic fallback fonts
        }
    }
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (!blob) {
                reject(new Error('فشل تحويل الرسم إلى صورة PNG'));
                return;
            }
            blob.arrayBuffer()
                .then((buf) => resolve(new Uint8Array(buf)))
                .catch(reject);
        }, 'image/png');
    });
}

function drawRoundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number
) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

/**
 * Renders Arabic/English RTL or LTR text onto a 3× DPR HiDPI transparent (or tinted) PNG
 * using the browser's native HarfBuzz/FriBidi shaping engine.
 */
export async function renderArabicTextPng(
    text: string,
    opts?: {
        fontSize?: number;
        color?: string;
        fontFamily?: string;
        fontWeight?: string | number;
        align?: 'right' | 'center' | 'left';
        maxWidthPt?: number;
        backgroundColor?: string;
        paddingPt?: number;
        dpr?: number;
        italic?: boolean;
    }
): Promise<RenderedArabicPng> {
    const doc = assertBrowserDocument();
    await waitForFontsReady(doc);

    const fontSize = Math.max(6, finiteOr(opts?.fontSize, 16));
    const color = opts?.color ?? '#0f172a';
    const fontFamily = opts?.fontFamily ?? ARABIC_FONT_STACK;
    const fontWeight = opts?.fontWeight ?? 600;
    const paddingPt = Math.max(0, finiteOr(opts?.paddingPt, Math.ceil(fontSize * 0.35)));
    const dpr = Math.max(1, Math.min(4, finiteOr(opts?.dpr, DEFAULT_ARABIC_DPR)));
    const maxWidthPt =
        typeof opts?.maxWidthPt === 'number' && Number.isFinite(opts.maxWidthPt) && opts.maxWidthPt > 0
            ? opts.maxWidthPt
            : undefined;
    const italicPrefix = opts?.italic ? 'italic ' : '';
    const trimmed = text.trim() || ' ';
    const direction = detectTextDirection(trimmed);
    const align = opts?.align ?? (direction === 'rtl' ? 'right' : 'left');
    const fontSpec = `${italicPrefix}${fontWeight} ${fontSize}px ${fontFamily}`;

    const measureCanvas = doc.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    if (!measureCtx) throw new Error('تعذر تهيئة سياق الرسم');
    measureCtx.font = fontSpec;
    measureCtx.direction = direction;

    const lines = maxWidthPt
        ? wrapTextByWidth(trimmed, Math.max(fontSize, maxWidthPt - paddingPt * 2), (s) =>
              measureCtx.measureText(s).width
          )
        : trimmed.replace(/\r\n/g, '\n').split('\n');

    let maxLineWidth = 1;
    for (const line of lines) {
        const w = measureCtx.measureText(line || ' ').width;
        if (w > maxLineWidth) maxLineWidth = w;
    }
    measureCanvas.width = 0;
    measureCanvas.height = 0;

    const lineHeight = fontSize * 1.48;
    const widthPt = Math.max(
        16,
        Math.ceil(maxWidthPt ? Math.min(maxWidthPt, maxLineWidth + paddingPt * 2) : maxLineWidth + paddingPt * 2)
    );
    const heightPt = Math.max(16, Math.ceil(lines.length * lineHeight + paddingPt * 2));

    const canvas = doc.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(widthPt * dpr));
    canvas.height = Math.max(1, Math.ceil(heightPt * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تهيئة لوحة الرسم');

    try {
        ctx.scale(dpr, dpr);

        if (opts?.backgroundColor) {
            ctx.fillStyle = opts.backgroundColor;
            drawRoundedRectPath(ctx, 0, 0, widthPt, heightPt, Math.min(8, paddingPt + 2));
            ctx.fill();
        }

        ctx.font = fontSpec;
        ctx.fillStyle = color;
        ctx.direction = direction;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';

        const anchorX =
            align === 'center' ? widthPt / 2 : align === 'right' ? widthPt - paddingPt : paddingPt;

        for (let i = 0; i < lines.length; i++) {
            const lineY = paddingPt + i * lineHeight + lineHeight / 2;
            ctx.fillText(lines[i], anchorX, lineY);
        }

        const pngBytes = await canvasToPngBytes(canvas);
        return { pngBytes, widthPt, heightPt };
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}

/**
 * Renders a styled transparent Arabic/English signature PNG at 3× DPR.
 */
export async function renderStyledSignaturePng(
    text: string,
    opts?: {
        style: 'classic' | 'modern' | 'calligraphy';
        color?: string;
        fontSize?: number;
    }
): Promise<RenderedArabicPng> {
    const doc = assertBrowserDocument();
    await waitForFontsReady(doc);

    const style = opts?.style ?? 'classic';
    const color = opts?.color ?? '#1e3a8a';
    const fontSize = Math.max(16, finiteOr(opts?.fontSize, 42));
    const dpr = DEFAULT_ARABIC_DPR;
    const trimmed = text.trim() || 'توقيع';
    const direction = detectTextDirection(trimmed);

    const fontSpec =
        style === 'classic'
            ? `italic 700 ${fontSize}px ${ARABIC_FONT_STACK}`
            : style === 'modern'
              ? `600 ${fontSize}px ${ARABIC_FONT_STACK}`
              : `700 ${fontSize}px ${ARABIC_FONT_STACK}`;

    const measureCanvas = doc.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    if (!measureCtx) throw new Error('تعذر تهيئة سياق التوقيع');
    measureCtx.font = fontSpec;
    const textWidth = Math.max(48, measureCtx.measureText(trimmed).width);
    measureCanvas.width = 0;
    measureCanvas.height = 0;

    const padX = Math.ceil(fontSize * 0.55);
    const padY = Math.ceil(fontSize * 0.45);
    const flourishExtra = Math.ceil(fontSize * 0.42);
    const widthPt = Math.ceil(textWidth + padX * 2);
    const heightPt = Math.ceil(fontSize * 1.4 + padY * 2 + flourishExtra);

    const canvas = doc.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(widthPt * dpr));
    canvas.height = Math.max(1, Math.ceil(heightPt * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر تهيئة لوحة التوقيع');

    try {
        ctx.scale(dpr, dpr);
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        ctx.direction = direction;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const centerX = widthPt / 2;
        const textCenterY = padY + fontSize * 0.65;

        ctx.save();
        if (style === 'calligraphy') {
            ctx.translate(centerX, textCenterY);
            ctx.rotate((-4 * Math.PI) / 180);
            ctx.font = fontSpec;
            ctx.lineWidth = Math.max(0.6, fontSize * 0.02);
            ctx.fillText(trimmed, 0, 0);
            ctx.strokeText(trimmed, 0, 0);
        } else {
            ctx.font = fontSpec;
            ctx.fillText(trimmed, centerX, textCenterY);
        }
        ctx.restore();

        const flourishY = textCenterY + fontSize * 0.56;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (style === 'classic') {
            ctx.lineWidth = Math.max(1.5, fontSize * 0.045);
            ctx.beginPath();
            ctx.moveTo(padX * 0.75, flourishY + 2);
            ctx.quadraticCurveTo(centerX, flourishY - fontSize * 0.14, widthPt - padX * 0.75, flourishY);
            ctx.stroke();
        } else if (style === 'modern') {
            ctx.globalAlpha = 0.85;
            ctx.lineWidth = Math.max(1.25, fontSize * 0.035);
            ctx.beginPath();
            ctx.moveTo(padX, flourishY);
            ctx.lineTo(widthPt - padX, flourishY);
            ctx.stroke();
        } else {
            ctx.lineWidth = Math.max(1.8, fontSize * 0.055);
            ctx.beginPath();
            ctx.moveTo(padX * 0.7, flourishY + fontSize * 0.08);
            ctx.bezierCurveTo(
                widthPt * 0.35,
                flourishY - fontSize * 0.18,
                widthPt * 0.65,
                flourishY + fontSize * 0.2,
                widthPt - padX * 0.65,
                flourishY - fontSize * 0.06
            );
            ctx.stroke();
        }

        const pngBytes = await canvasToPngBytes(canvas);
        return { pngBytes, widthPt, heightPt };
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}

/**
 * Renders crisp 3× DPR vector checkmarks, cross marks, or Arabic date stamp badges.
 */
export async function renderBadgePng(
    kind: 'check' | 'cross' | 'date',
    opts?: {
        label?: string;
        color?: string;
        sizePt?: number;
    }
): Promise<RenderedArabicPng> {
    const doc = assertBrowserDocument();
    await waitForFontsReady(doc);

    const dpr = DEFAULT_ARABIC_DPR;
    const sizePt = Math.max(16, finiteOr(opts?.sizePt, 28));

    if (kind === 'date') {
        const label =
            opts?.label?.trim() ||
            new Intl.DateTimeFormat('ar-SA', {
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            }).format(new Date());
        const color = opts?.color ?? '#0f766e';
        const fontSize = Math.max(11, Math.round(sizePt * 0.55));
        const fontSpec = `700 ${fontSize}px ${ARABIC_FONT_STACK}`;
        const direction = detectTextDirection(label);

        const measureCanvas = doc.createElement('canvas');
        const measureCtx = measureCanvas.getContext('2d');
        if (!measureCtx) throw new Error('تعذر قياس شارة التاريخ');
        measureCtx.font = fontSpec;
        const textW = measureCtx.measureText(label).width;
        measureCanvas.width = 0;
        measureCanvas.height = 0;

        const padX = Math.ceil(fontSize * 0.8);
        const padY = Math.ceil(fontSize * 0.45);
        const widthPt = Math.ceil(textW + padX * 2);
        const heightPt = Math.ceil(fontSize * 1.4 + padY * 2);

        const canvas = doc.createElement('canvas');
        canvas.width = Math.max(1, Math.ceil(widthPt * dpr));
        canvas.height = Math.max(1, Math.ceil(heightPt * dpr));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر رسم شارة التاريخ');

        try {
            ctx.scale(dpr, dpr);
            ctx.fillStyle = '#f8fafc';
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.6;
            drawRoundedRectPath(ctx, 1, 1, widthPt - 2, heightPt - 2, Math.min(10, heightPt / 3));
            ctx.fill();
            ctx.stroke();

            ctx.font = fontSpec;
            ctx.fillStyle = color;
            ctx.direction = direction;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, widthPt / 2, heightPt / 2 + 0.5);

            const pngBytes = await canvasToPngBytes(canvas);
            return { pngBytes, widthPt, heightPt };
        } finally {
            canvas.width = 0;
            canvas.height = 0;
        }
    }

    const color = opts?.color ?? (kind === 'check' ? '#059669' : '#dc2626');
    const label = opts?.label?.trim() ?? '';
    const fontSize = Math.max(11, Math.round(sizePt * 0.52));
    const fontSpec = `700 ${fontSize}px ${ARABIC_FONT_STACK}`;
    let labelWidth = 0;
    if (label) {
        const measureCanvas = doc.createElement('canvas');
        const measureCtx = measureCanvas.getContext('2d');
        if (measureCtx) {
            measureCtx.font = fontSpec;
            labelWidth = measureCtx.measureText(label).width;
        }
        measureCanvas.width = 0;
        measureCanvas.height = 0;
    }

    const gap = label ? Math.ceil(sizePt * 0.28) : 0;
    const pad = Math.ceil(sizePt * 0.16);
    const widthPt = Math.ceil(sizePt + gap + labelWidth + pad * 2);
    const heightPt = Math.ceil(sizePt + pad * 2);

    const canvas = doc.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(widthPt * dpr));
    canvas.height = Math.max(1, Math.ceil(heightPt * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر رسم الشارة');

    try {
        ctx.scale(dpr, dpr);
        const isRtlLabel = label ? detectTextDirection(label) === 'rtl' : false;
        const iconX = isRtlLabel ? widthPt - pad - sizePt : pad;
        const iconY = pad;

        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2.2, sizePt * 0.13);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (kind === 'check') {
            ctx.beginPath();
            ctx.moveTo(iconX + sizePt * 0.18, iconY + sizePt * 0.54);
            ctx.lineTo(iconX + sizePt * 0.42, iconY + sizePt * 0.78);
            ctx.lineTo(iconX + sizePt * 0.84, iconY + sizePt * 0.24);
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.moveTo(iconX + sizePt * 0.22, iconY + sizePt * 0.22);
            ctx.lineTo(iconX + sizePt * 0.78, iconY + sizePt * 0.78);
            ctx.moveTo(iconX + sizePt * 0.78, iconY + sizePt * 0.22);
            ctx.lineTo(iconX + sizePt * 0.22, iconY + sizePt * 0.78);
            ctx.stroke();
        }

        if (label) {
            ctx.font = fontSpec;
            ctx.fillStyle = color;
            ctx.direction = isRtlLabel ? 'rtl' : 'ltr';
            ctx.textAlign = isRtlLabel ? 'right' : 'left';
            ctx.textBaseline = 'middle';
            const textX = isRtlLabel ? iconX - gap : iconX + sizePt + gap;
            ctx.fillText(label, textX, heightPt / 2 + 0.5);
        }

        const pngBytes = await canvasToPngBytes(canvas);
        return { pngBytes, widthPt, heightPt };
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}

/**
 * Renders structured document blocks onto crisp 2× DPR A4 PNG pages with native RTL/LTR shaping.
 */
export async function renderBlocksToA4Pages(
    blocks: PdfDocBlock[],
    opts: {
        dir: 'rtl' | 'ltr' | 'auto';
        fontSize?: number;
        marginPt?: number;
        showPageNumbers?: boolean;
    }
): Promise<Array<{ pngBytes: Uint8Array; widthPt: number; heightPt: number }>> {
    const doc = assertBrowserDocument();
    await waitForFontsReady(doc);

    const dpr = 2;
    const measureCanvas = doc.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    if (!measureCtx) throw new Error('تعذر تهيئة محرك قياس النص');

    const plannedPages = layoutBlocksToPages(blocks, {
        dir: opts.dir,
        fontSize: opts.fontSize,
        marginPt: opts.marginPt,
        showPageNumbers: opts.showPageNumbers,
        measureWidth: (text, fontSizePt, weight, monospace) => {
            const stack = monospace ? MONO_FONT_STACK : ARABIC_FONT_STACK;
            measureCtx.font = `${weight} ${fontSizePt}px ${stack}`;
            return measureCtx.measureText(text).width;
        },
    });
    measureCanvas.width = 0;
    measureCanvas.height = 0;

    const rendered: Array<{ pngBytes: Uint8Array; widthPt: number; heightPt: number }> = [];

    for (const page of plannedPages) {
        const canvas = doc.createElement('canvas');
        canvas.width = Math.round(page.widthPt * dpr);
        canvas.height = Math.round(page.heightPt * dpr);
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة صفحة التصدير');

        try {
            ctx.scale(dpr, dpr);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, page.widthPt, page.heightPt);

            for (const op of page.ops) {
                if (op.kind === 'rect') {
                    if (op.radius && op.radius > 0) {
                        drawRoundedRectPath(ctx, op.x, op.y, op.width, op.height, op.radius);
                    } else {
                        ctx.beginPath();
                        ctx.rect(op.x, op.y, op.width, op.height);
                    }
                    if (op.fill) {
                        ctx.fillStyle = op.fill;
                        ctx.fill();
                    }
                    if (op.stroke) {
                        ctx.strokeStyle = op.stroke;
                        ctx.lineWidth = op.lineWidth ?? 1;
                        ctx.stroke();
                    }
                } else if (op.kind === 'line') {
                    ctx.beginPath();
                    ctx.strokeStyle = op.color;
                    ctx.lineWidth = op.lineWidth;
                    ctx.moveTo(op.x1, op.y1);
                    ctx.lineTo(op.x2, op.y2);
                    ctx.stroke();
                } else if (op.kind === 'text') {
                    const stack = op.monospace ? MONO_FONT_STACK : ARABIC_FONT_STACK;
                    const italic = op.italic ? 'italic ' : '';
                    ctx.font = `${italic}${op.fontWeight} ${op.fontSize}px ${stack}`;
                    ctx.fillStyle = op.color;
                    ctx.direction = op.dir;
                    ctx.textAlign = op.align;
                    ctx.textBaseline = 'alphabetic';
                    ctx.fillText(op.text, op.x, op.y);
                }
            }

            const pngBytes = await canvasToPngBytes(canvas);
            rendered.push({ pngBytes, widthPt: page.widthPt, heightPt: page.heightPt });
        } finally {
            canvas.width = 0;
            canvas.height = 0;
        }
    }

    return rendered;
}
