import { ARABIC_FONT_STACK, A4_HEIGHT_PT, A4_WIDTH_PT, wrapTextByWidth } from './pdfArabicRender';
import { formatIsoDateLocal, gregorianIsoToHijri } from './hijri';

export type CalculatorChartConfig =
    | {
          kind: 'donut';
          titleAr: string;
          data: Array<{ name: string; value: number; color: string }>;
          unit?: string;
      }
    | {
          kind: 'bar' | 'stacked-bar' | 'area';
          titleAr: string;
          xKey: string;
          data: Array<Record<string, string | number>>;
          series: Array<{ dataKey: string; name: string; color: string }>;
          unit?: string;
      };

export interface CalculatorMetricRow {
    label: string;
    value: string;
    accent?: boolean;
}

export interface CalculatorExportPayload {
    toolSlug: string;
    titleAr: string;
    subtitleAr?: string;
    heroLabel: string;
    heroValue: string;
    tafqeetAr?: string;
    metrics: CalculatorMetricRow[];
    table?: {
        titleAr: string;
        headers: string[];
        rows: string[][];
    };
    disclaimerAr?: string;
    chart?: CalculatorChartConfig;
    filenameBase: string;
}

/**
 * Sanitizes a user or tool filename base and guarantees the requested extension.
 */
export function sanitizeExportFilename(base: string, ext: string): string {
    const cleanExt = ext.trim().toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
    const stripped = base
        .trim()
        .replace(new RegExp(`\\.${cleanExt}$`, 'i'), '')
        .replace(/[\\/:*?"<>|\s]+/g, '-')
        .replace(/\.{2,}/g, '-')
        .replace(/-+/g, '-')
        .replace(/^[.-]+|[.-]+$/g, '');
    const safeBase = stripped || 'ri88-report';
    return `${safeBase}.${cleanExt}`;
}

/**
 * Deterministically paginates table rows across Page 1 and continuation pages.
 */
export function paginateTableRows(
    rows: string[][],
    firstPageCapacity: number,
    nextPageCapacity: number
): string[][][] {
    if (rows.length === 0) return [];
    const cap1 = Number.isFinite(firstPageCapacity) ? Math.max(0, Math.floor(firstPageCapacity)) : 0;
    const capNext = Number.isFinite(nextPageCapacity) ? Math.max(1, Math.floor(nextPageCapacity)) : 1;

    const pages: string[][][] = [];
    let offset = 0;

    if (cap1 > 0) {
        pages.push(rows.slice(0, cap1));
        offset = Math.min(rows.length, cap1);
    }

    while (offset < rows.length) {
        pages.push(rows.slice(offset, offset + capNext));
        offset += capNext;
    }

    return pages;
}

/**
 * Builds a clean, RTL-friendly WhatsApp summary text for any Ri88 calculator.
 */
export function formatWhatsAppSummary(payload: CalculatorExportPayload): string {
    const lines: string[] = [];
    lines.push(`*${payload.titleAr}*`);
    if (payload.subtitleAr) {
        lines.push(payload.subtitleAr);
    }
    lines.push('');
    lines.push(`*${payload.heroLabel}:* ${payload.heroValue}`);
    if (payload.tafqeetAr) {
        lines.push(`📝 ${payload.tafqeetAr}`);
    }

    if (payload.metrics.length > 0) {
        lines.push('');
        for (const m of payload.metrics) {
            lines.push(`• ${m.label}: ${m.value}`);
        }
    }

    if (payload.table && payload.table.rows.length > 0) {
        lines.push('');
        lines.push(`*${payload.table.titleAr}:*`);
        const preview = payload.table.rows.slice(0, 5);
        for (const row of preview) {
            lines.push(`  - ${row.join(' | ')}`);
        }
        if (payload.table.rows.length > 5) {
            lines.push(`  ... (+${payload.table.rows.length - 5} صفوف إضافية في تقرير PDF)`);
        }
    }

    if (payload.disclaimerAr) {
        lines.push('');
        lines.push(`⚠️ ${payload.disclaimerAr}`);
    }

    lines.push('');
    lines.push('— عبر بوابة أدوات Ri88 | https://www.ri88.org');
    return lines.join('\n');
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => {
            if (b) resolve(b);
            else reject(new Error('تعذر تحويل اللوحة إلى صورة PNG'));
        }, 'image/png');
    });
    return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Renders a theme-aware, HiDPI 2x RTL summary PNG card for sharing.
 */
export async function renderSummaryCardPng(
    payload: CalculatorExportPayload,
    theme: 'dark' | 'light'
): Promise<Uint8Array> {
    try {
        await document.fonts?.ready;
    } catch {
        // Fallback cleanly to system Arabic font stack
    }

    const palette =
        theme === 'dark'
            ? {
                  bg: '#0b0c10',
                  card: '#15171e',
                  cardAlt: '#1e212b',
                  text: '#f5f5f8',
                  muted: '#989cae',
                  border: 'rgba(255,255,255,0.12)',
                  accent: '#24B1B1',
                  accentBg: 'rgba(36,177,177,0.14)',
              }
            : {
                  bg: '#f6f6f8',
                  card: '#ffffff',
                  cardAlt: '#efeff4',
                  text: '#111216',
                  muted: '#5b5f6d',
                  border: 'rgba(17,18,22,0.10)',
                  accent: '#0D9488',
                  accentBg: 'rgba(13,148,136,0.10)',
              };

    const W = 600;
    const dpr = 2;
    const pad = 28;
    const innerW = W - pad * 2;

    // Measurement canvas for exact dynamic height calculation
    const measureCanvas = document.createElement('canvas');
    measureCanvas.width = 1;
    measureCanvas.height = 1;
    const mCtx = measureCanvas.getContext('2d');
    if (!mCtx) throw new Error('متصفحك لا يدعم Canvas 2D');

    const measure = (font: string, text: string, maxW: number): string[] => {
        mCtx.font = font;
        return wrapTextByWidth(text, maxW, (s) => mCtx.measureText(s).width);
    };

    const titleFont = `700 22px ${ARABIC_FONT_STACK}`;
    const subtitleFont = `500 13px ${ARABIC_FONT_STACK}`;
    const heroValueFont = `800 30px ${ARABIC_FONT_STACK}`;
    const tafqeetFont = `600 13px ${ARABIC_FONT_STACK}`;
    const metricLabelFont = `500 12px ${ARABIC_FONT_STACK}`;
    const metricValFont = `700 14px ${ARABIC_FONT_STACK}`;
    const disclaimerFont = `500 11.5px ${ARABIC_FONT_STACK}`;

    const titleLines = measure(titleFont, payload.titleAr, innerW - 140);
    const subtitleLines = payload.subtitleAr ? measure(subtitleFont, payload.subtitleAr, innerW) : [];
    const tafqeetLines = payload.tafqeetAr ? measure(tafqeetFont, payload.tafqeetAr, innerW - 36) : [];
    const disclaimerLines = payload.disclaimerAr ? measure(disclaimerFont, payload.disclaimerAr, innerW - 28) : [];

    const donutSlices =
        payload.chart?.kind === 'donut'
            ? payload.chart.data.filter((d) => Number.isFinite(d.value) && d.value > 0)
            : [];

    // Compute metric rows (2-column grid)
    const colGap = 12;
    const halfColW = (innerW - colGap) / 2;
    const metricRowHeights: number[] = [];
    for (let i = 0; i < payload.metrics.length; i += 2) {
        const left = payload.metrics[i];
        const right = payload.metrics[i + 1];
        const cellW = right ? halfColW : innerW;
        const leftValLines = measure(metricValFont, left.value, cellW - 24);
        const rightValLines = right ? measure(metricValFont, right.value, cellW - 24) : [];
        const maxValLines = Math.max(leftValLines.length, rightValLines.length, 1);
        metricRowHeights.push(34 + maxValLines * 20);
    }

    // Dynamic height layout
    let totalH = 6 + 24; // top bar + top padding
    totalH += Math.max(32, titleLines.length * 28) + 6;
    if (subtitleLines.length > 0) totalH += subtitleLines.length * 19 + 10;
    else totalH += 10;

    const heroBoxH = 84 + (tafqeetLines.length > 0 ? tafqeetLines.length * 19 + 10 : 0);
    totalH += heroBoxH + 16;

    if (metricRowHeights.length > 0) {
        for (const rh of metricRowHeights) totalH += rh + 10;
        totalH += 6;
    }

    if (donutSlices.length > 0) {
        const legendRows = Math.ceil(donutSlices.length / 2);
        totalH += 44 + legendRows * 20 + 16;
    }

    if (disclaimerLines.length > 0) {
        totalH += disclaimerLines.length * 17 + 26;
    }

    totalH += 44; // footer

    measureCanvas.width = 0;
    measureCanvas.height = 0;

    const canvas = document.createElement('canvas');
    canvas.width = W * dpr;
    canvas.height = Math.ceil(totalH) * dpr;

    try {
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة سياق الرسم');
        ctx.scale(dpr, dpr);
        ctx.direction = 'rtl';
        ctx.textBaseline = 'top';

        // Background
        ctx.fillStyle = palette.bg;
        ctx.fillRect(0, 0, W, totalH);

        // Top accent bar
        ctx.fillStyle = palette.accent;
        ctx.fillRect(0, 0, W, 6);

        let y = 26;

        // Brand pill (top-left)
        const pillW = 128;
        const pillH = 26;
        drawRoundedRect(ctx, pad, y, pillW, pillH, 13);
        ctx.fillStyle = palette.accentBg;
        ctx.fill();
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = `700 11.5px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = palette.accent;
        ctx.textAlign = 'center';
        ctx.fillText('أدوات Ri88', pad + pillW / 2, y + 6);

        // Title (top-right)
        ctx.font = titleFont;
        ctx.fillStyle = palette.text;
        ctx.textAlign = 'right';
        for (let i = 0; i < titleLines.length; i++) {
            ctx.fillText(titleLines[i], W - pad, y + i * 28);
        }
        y += Math.max(32, titleLines.length * 28) + 6;

        if (subtitleLines.length > 0) {
            ctx.font = subtitleFont;
            ctx.fillStyle = palette.muted;
            ctx.textAlign = 'right';
            for (let i = 0; i < subtitleLines.length; i++) {
                ctx.fillText(subtitleLines[i], W - pad, y + i * 19);
            }
            y += subtitleLines.length * 19 + 10;
        } else {
            y += 10;
        }

        // Hero KPI box
        drawRoundedRect(ctx, pad, y, innerW, heroBoxH, 14);
        ctx.fillStyle = palette.accentBg;
        ctx.fill();
        ctx.strokeStyle = palette.accent;
        ctx.lineWidth = 1.25;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.font = `600 13px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = palette.muted;
        ctx.fillText(payload.heroLabel, W / 2, y + 14);

        ctx.font = heroValueFont;
        ctx.fillStyle = palette.accent;
        ctx.fillText(payload.heroValue, W / 2, y + 36);

        if (tafqeetLines.length > 0) {
            ctx.font = tafqeetFont;
            ctx.fillStyle = palette.text;
            for (let i = 0; i < tafqeetLines.length; i++) {
                ctx.fillText(tafqeetLines[i], W / 2, y + 78 + i * 19);
            }
        }
        y += heroBoxH + 16;

        // Metrics 2-col grid (RTL: first item on right, second item on left)
        let rowIdx = 0;
        for (let i = 0; i < payload.metrics.length; i += 2) {
            const mRight = payload.metrics[i];
            const mLeft = payload.metrics[i + 1];
            const rh = metricRowHeights[rowIdx++];

            const drawMetricCell = (m: CalculatorMetricRow, cellX: number, cellW: number) => {
                drawRoundedRect(ctx, cellX, y, cellW, rh, 10);
                ctx.fillStyle = m.accent ? palette.accentBg : palette.card;
                ctx.fill();
                ctx.strokeStyle = m.accent ? palette.accent : palette.border;
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.textAlign = 'right';
                ctx.font = metricLabelFont;
                ctx.fillStyle = palette.muted;
                ctx.fillText(m.label, cellX + cellW - 12, y + 10);

                ctx.font = metricValFont;
                ctx.fillStyle = m.accent ? palette.accent : palette.text;
                const valLines = wrapTextByWidth(m.value, cellW - 24, (s) => ctx.measureText(s).width);
                for (let li = 0; li < valLines.length; li++) {
                    ctx.fillText(valLines[li], cellX + cellW - 12, y + 29 + li * 20);
                }
            };

            if (mLeft) {
                drawMetricCell(mRight, pad + halfColW + colGap, halfColW);
                drawMetricCell(mLeft, pad, halfColW);
            } else {
                drawMetricCell(mRight, pad, innerW);
            }

            y += rh + 10;
        }
        if (metricRowHeights.length > 0) y += 6;

        // Optional horizontal distribution bar for donut charts
        if (donutSlices.length > 0) {
            const totalVal = donutSlices.reduce((acc, s) => acc + s.value, 0);
            const barH = 14;
            const legendRows = Math.ceil(donutSlices.length / 2);
            const boxH = 44 + legendRows * 20;

            drawRoundedRect(ctx, pad, y, innerW, boxH, 10);
            ctx.fillStyle = palette.card;
            ctx.fill();
            ctx.strokeStyle = palette.border;
            ctx.lineWidth = 1;
            ctx.stroke();

            // Stacked horizontal bar inside box
            const barX = pad + 14;
            const barY = y + 14;
            const barW = innerW - 28;
            ctx.save();
            drawRoundedRect(ctx, barX, barY, barW, barH, 7);
            ctx.clip();
            let curX = barX + barW;
            for (const s of donutSlices) {
                const segW = totalVal > 0 ? (s.value / totalVal) * barW : 0;
                curX -= segW;
                ctx.fillStyle = s.color;
                ctx.fillRect(curX, barY, Math.max(2, segW), barH);
            }
            ctx.restore();

            // Legend items
            ctx.font = `600 11.5px ${ARABIC_FONT_STACK}`;
            ctx.textAlign = 'right';
            donutSlices.forEach((s, idx) => {
                const row = Math.floor(idx / 2);
                const isFirstCol = idx % 2 === 0;
                const colRightX = isFirstCol ? W - pad - 14 : pad + halfColW - 4;
                const ly = y + 38 + row * 20;
                const pct = totalVal > 0 ? Math.round((s.value / totalVal) * 1000) / 10 : 0;

                ctx.fillStyle = s.color;
                ctx.beginPath();
                ctx.arc(colRightX - 5, ly + 6, 4.5, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = palette.text;
                ctx.fillText(`${s.name} (${pct}%)`, colRightX - 16, ly);
            });

            y += boxH + 16;
        }

        // Optional disclaimer
        if (disclaimerLines.length > 0) {
            const discH = disclaimerLines.length * 17 + 16;
            drawRoundedRect(ctx, pad, y, innerW, discH, 10);
            ctx.fillStyle = palette.cardAlt;
            ctx.fill();
            ctx.font = disclaimerFont;
            ctx.fillStyle = palette.muted;
            ctx.textAlign = 'right';
            for (let i = 0; i < disclaimerLines.length; i++) {
                ctx.fillText(disclaimerLines[i], W - pad - 14, y + 8 + i * 17);
            }
            y += discH + 10;
        }

        // Footer
        ctx.strokeStyle = palette.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad, totalH - 36);
        ctx.lineTo(W - pad, totalH - 36);
        ctx.stroke();

        ctx.font = `600 11.5px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = palette.muted;
        ctx.textAlign = 'center';
        ctx.fillText('www.ri88.org — معالجة محلية 100%', W / 2, totalH - 24);

        return await canvasToPngBytes(canvas);
    } finally {
        canvas.width = 0;
        canvas.height = 0;
    }
}

/**
 * Generates a print-ready, multi-page A4 Arabic RTL PDF report with lazy pdf-lib import.
 */
export async function exportCalculatorReportPdf(payload: CalculatorExportPayload): Promise<Uint8Array> {
    try {
        await document.fonts?.ready;
    } catch {
        // Proceed with fallback Arabic font stack
    }

    const CANVAS_W = 1240;
    const CANVAS_H = 1754;
    const PAD = 72;
    const INNER_W = CANVAS_W - PAD * 2;
    const FOOTER_Y = CANVAS_H - 76;

    const todayIso = formatIsoDateLocal(new Date());
    const hijriInfo = gregorianIsoToHijri(todayIso);
    const dateLineAr = hijriInfo
        ? `${hijriInfo.gregorianFormattedAr}  |  ${hijriInfo.hijriFormattedAr}`
        : todayIso;

    const createBlankPageCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
        const canvas = document.createElement('canvas');
        canvas.width = CANVAS_W;
        canvas.height = CANVAS_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة سياق الرسم');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.direction = 'rtl';
        ctx.textBaseline = 'top';
        // Top brand ribbon
        ctx.fillStyle = '#0D9488';
        ctx.fillRect(0, 0, CANVAS_W, 16);
        return { canvas, ctx };
    };

    const drawFooter = (ctx: CanvasRenderingContext2D, pageNum: number, totalPages: number) => {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(PAD, FOOTER_Y - 14);
        ctx.lineTo(CANVAS_W - PAD, FOOTER_Y - 14);
        ctx.stroke();

        ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#64748B';
        ctx.textAlign = 'right';
        ctx.fillText('تم إنشاء التقرير محلياً عبر بوابة أدوات Ri88 — www.ri88.org', CANVAS_W - PAD, FOOTER_Y);

        ctx.textAlign = 'left';
        ctx.fillText(`صفحة ${pageNum} من ${totalPages}`, PAD, FOOTER_Y);
    };

    const drawTableHeader = (ctx: CanvasRenderingContext2D, headers: string[], y: number): number => {
        const rowH = 54;
        const colW = INNER_W / Math.max(1, headers.length);
        drawRoundedRect(ctx, PAD, y, INNER_W, rowH, 10);
        ctx.fillStyle = '#0F172A';
        ctx.fill();

        ctx.font = `700 21px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        headers.forEach((h, idx) => {
            // RTL column order: col 0 on the right
            const colCenterX = CANVAS_W - PAD - colW * idx - colW / 2;
            ctx.fillText(h, colCenterX, y + 14);
        });
        return y + rowH;
    };

    const drawTableRow = (ctx: CanvasRenderingContext2D, row: string[], rowIndex: number, y: number): number => {
        const rowH = 46;
        const colW = INNER_W / Math.max(1, row.length);
        if (rowIndex % 2 === 1) {
            ctx.fillStyle = '#F8FAFC';
            ctx.fillRect(PAD, y, INNER_W, rowH);
        }
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(PAD, y + rowH);
        ctx.lineTo(CANVAS_W - PAD, y + rowH);
        ctx.stroke();

        ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#1E293B';
        ctx.textAlign = 'center';
        row.forEach((cell, idx) => {
            const colCenterX = CANVAS_W - PAD - colW * idx - colW / 2;
            ctx.fillText(cell, colCenterX, y + 11);
        });
        return y + rowH;
    };

    // We build pages into an array of canvases so we know totalPages for footers, then encode & dispose immediately.
    const pages: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> = [];

    try {
        const p1 = createBlankPageCanvas();
        pages.push(p1);
        let { ctx } = p1;
        let y = 52;

        // Header block
        ctx.font = `700 34px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'right';
        const titleLines = wrapTextByWidth(payload.titleAr, INNER_W - 220, (s) => ctx.measureText(s).width);
        titleLines.forEach((line, i) => ctx.fillText(line, CANVAS_W - PAD, y + i * 44));

        // Brand tag left
        drawRoundedRect(ctx, PAD, y, 200, 44, 22);
        ctx.fillStyle = '#F0FDFA';
        ctx.fill();
        ctx.strokeStyle = '#99F6E4';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = `700 20px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#0F766E';
        ctx.textAlign = 'center';
        ctx.fillText('أدوات Ri88', PAD + 100, y + 10);

        y += Math.max(52, titleLines.length * 44) + 6;

        if (payload.subtitleAr) {
            ctx.font = `500 23px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#475569';
            ctx.textAlign = 'right';
            const subLines = wrapTextByWidth(payload.subtitleAr, INNER_W, (s) => ctx.measureText(s).width);
            subLines.forEach((line, i) => ctx.fillText(line, CANVAS_W - PAD, y + i * 32));
            y += subLines.length * 32 + 8;
        }

        ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#64748B';
        ctx.textAlign = 'right';
        ctx.fillText(`تاريخ التقرير: ${dateLineAr}`, CANVAS_W - PAD, y);
        y += 42;

        // Hero KPI band
        ctx.font = `600 22px ${ARABIC_FONT_STACK}`;
        const tafqeetLines = payload.tafqeetAr
            ? wrapTextByWidth(payload.tafqeetAr, INNER_W - 64, (s) => ctx.measureText(s).width)
            : [];
        const heroH = 148 + (tafqeetLines.length > 0 ? tafqeetLines.length * 32 + 16 : 0);

        drawRoundedRect(ctx, PAD, y, INNER_W, heroH, 18);
        ctx.fillStyle = '#F0FDFA';
        ctx.fill();
        ctx.strokeStyle = '#99F6E4';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.font = `600 24px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#475569';
        ctx.fillText(payload.heroLabel, CANVAS_W / 2, y + 24);

        ctx.font = `800 50px ${ARABIC_FONT_STACK}`;
        ctx.fillStyle = '#0F766E';
        ctx.fillText(payload.heroValue, CANVAS_W / 2, y + 66);

        if (tafqeetLines.length > 0) {
            ctx.font = `600 22px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#0F172A';
            tafqeetLines.forEach((line, i) => ctx.fillText(line, CANVAS_W / 2, y + 136 + i * 32));
        }

        y += heroH + 30;

        // 2-column metrics grid
        if (payload.metrics.length > 0) {
            const gap = 22;
            const colW = (INNER_W - gap) / 2;

            for (let i = 0; i < payload.metrics.length; i += 2) {
                const mRight = payload.metrics[i];
                const mLeft = payload.metrics[i + 1];
                const cellW = mLeft ? colW : INNER_W;

                ctx.font = `700 24px ${ARABIC_FONT_STACK}`;
                const rightLines = wrapTextByWidth(mRight.value, cellW - 44, (s) => ctx.measureText(s).width);
                const leftLines = mLeft
                    ? wrapTextByWidth(mLeft.value, cellW - 44, (s) => ctx.measureText(s).width)
                    : [];
                const rowH = 56 + Math.max(rightLines.length, leftLines.length, 1) * 34;

                if (y + rowH > FOOTER_Y - 30) {
                    const nextP = createBlankPageCanvas();
                    pages.push(nextP);
                    ctx = nextP.ctx;
                    y = 56;
                }

                const drawCell = (m: CalculatorMetricRow, cx: number, cw: number, valLines: string[]) => {
                    drawRoundedRect(ctx, cx, y, cw, rowH, 14);
                    ctx.fillStyle = m.accent ? '#F0FDFA' : '#F8FAFC';
                    ctx.fill();
                    ctx.strokeStyle = m.accent ? '#5EEAD4' : '#E2E8F0';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    ctx.textAlign = 'right';
                    ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#64748B';
                    ctx.fillText(m.label, cx + cw - 22, y + 16);

                    ctx.font = `700 24px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = m.accent ? '#0F766E' : '#0F172A';
                    valLines.forEach((line, li) => ctx.fillText(line, cx + cw - 22, y + 48 + li * 34));
                };

                if (mLeft) {
                    drawCell(mRight, PAD + colW + gap, colW, rightLines);
                    drawCell(mLeft, PAD, colW, leftLines);
                } else {
                    drawCell(mRight, PAD, INNER_W, rightLines);
                }

                y += rowH + 16;
            }
            y += 14;
        }

        // Optional multi-page table
        if (payload.table && payload.table.rows.length > 0) {
            const tableHeaderAndTitleH = 44 + 54;
            const rowH = 46;
            const availableOnCurrent = FOOTER_Y - 36 - y - tableHeaderAndTitleH;
            const firstPageCap = availableOnCurrent >= rowH * 2 ? Math.floor(availableOnCurrent / rowH) : 0;
            const nextPageCap = Math.max(1, Math.floor((FOOTER_Y - 36 - 56 - 54) / rowH));
            const titledNewPageCap = Math.max(1, Math.floor((FOOTER_Y - 36 - 56 - 42 - 54) / rowH));

            const chunks =
                firstPageCap > 0
                    ? paginateTableRows(payload.table.rows, firstPageCap, nextPageCap)
                    : paginateTableRows(payload.table.rows, titledNewPageCap, nextPageCap);
            let globalRowIdx = 0;

            chunks.forEach((chunk, chunkIdx) => {
                if (chunkIdx > 0 || firstPageCap === 0) {
                    const nextP = createBlankPageCanvas();
                    pages.push(nextP);
                    ctx = nextP.ctx;
                    y = 56;
                }

                if (chunkIdx === 0) {
                    ctx.font = `700 26px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0F172A';
                    ctx.textAlign = 'right';
                    ctx.fillText(payload.table!.titleAr, CANVAS_W - PAD, y);
                    y += 42;
                }

                y = drawTableHeader(ctx, payload.table!.headers, y);
                for (const row of chunk) {
                    y = drawTableRow(ctx, row, globalRowIdx++, y);
                }
                y += 24;
            });
        }

        // Optional disclaimer callout on final page (or new page if near footer)
        if (payload.disclaimerAr) {
            ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
            const discLines = wrapTextByWidth(payload.disclaimerAr, INNER_W - 48, (s) => ctx.measureText(s).width);
            const discH = discLines.length * 30 + 32;
            if (y + discH > FOOTER_Y - 28) {
                const nextP = createBlankPageCanvas();
                pages.push(nextP);
                ctx = nextP.ctx;
                y = 56;
            }
            drawRoundedRect(ctx, PAD, y, INNER_W, discH, 14);
            ctx.fillStyle = '#FFFBEB';
            ctx.fill();
            ctx.strokeStyle = '#FDE68A';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#92400E';
            ctx.textAlign = 'right';
            discLines.forEach((line, i) => ctx.fillText(line, CANVAS_W - PAD - 24, y + 16 + i * 30));
        }

        // Draw footers & embed lazily into PDFDocument
        const { PDFDocument } = await import('pdf-lib');
        const pdfDoc = await PDFDocument.create();
        pdfDoc.setTitle(`Ri88 Report - ${payload.toolSlug}`);
        pdfDoc.setCreator('Ri88 Tools (www.ri88.org)');

        const totalPages = pages.length;
        for (let i = 0; i < totalPages; i++) {
            const p = pages[i];
            drawFooter(p.ctx, i + 1, totalPages);
            const pngBytes = await canvasToPngBytes(p.canvas);
            const pngImg = await pdfDoc.embedPng(pngBytes);
            const pdfPage = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
            pdfPage.drawImage(pngImg, {
                x: 0,
                y: 0,
                width: A4_WIDTH_PT,
                height: A4_HEIGHT_PT,
            });
            // Free immediately after embedding
            p.canvas.width = 0;
            p.canvas.height = 0;
        }

        return new Uint8Array(await pdfDoc.save());
    } finally {
        for (const p of pages) {
            p.canvas.width = 0;
            p.canvas.height = 0;
        }
    }
}
