import { ARABIC_FONT_STACK, A4_HEIGHT_PT, A4_WIDTH_PT, wrapTextByWidth } from '@/lib/tools/pdfArabicRender';
import {
    VOUCHER_DOC_META,
    VOUCHER_PAYMENT_METHOD_LABELS,
    formatVoucherAmount,
    type QuoteReceiptInput,
    type QuoteReceiptSummary,
    type VoucherPaymentMethod,
} from '@/lib/tools/saudiQuoteReceipt';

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

function loadImage(src: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('تعذر تحميل الشعار'));
        img.src = src;
    });
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => {
            if (b) resolve(b);
            else reject(new Error('تعذر تحويل المستند إلى صورة PNG'));
        }, 'image/png');
    });
    return new Uint8Array(await blob.arrayBuffer());
}

function clampWrappedLines(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number
): string[] {
    const safeWidth = Math.max(16, maxWidth);
    const raw = wrapTextByWidth(text, safeWidth, (s) => ctx.measureText(s).width);
    if (raw.length <= maxLines) {
        return raw.length > 0 ? raw : [''];
    }
    const clamped = raw.slice(0, maxLines);
    const lastIdx = clamped.length - 1;
    let last = clamped[lastIdx].trimEnd();
    if (!last.endsWith('…')) {
        while (last.length > 0 && ctx.measureText(`${last}…`).width > safeWidth) {
            last = last.slice(0, -1).trimEnd();
        }
        clamped[lastIdx] = last ? `${last}…` : '…';
    }
    return clamped;
}

/**
 * Generates an official Arabic RTL PDF for Quotation, Receipt Voucher (سند قبض),
 * or Payment Voucher (سند صرف) using Canvas 2D + lazy pdf-lib import.
 */
export async function exportQuoteReceiptPdf(
    input: QuoteReceiptInput,
    summary: QuoteReceiptSummary
): Promise<Uint8Array> {
    try {
        await document.fonts?.ready;
    } catch {
        // Fallback cleanly
    }

    const CANVAS_W = 1240;
    const CANVAS_H = 1754;
    const PAD = 68;
    const INNER_W = CANVAS_W - PAD * 2;
    const FOOTER_Y = CANVAS_H - 72;
    const meta = VOUCHER_DOC_META[input.docKind];

    let logoImg: HTMLImageElement | null = null;
    if (input.logoDataUrl) {
        try {
            logoImg = await loadImage(input.logoDataUrl);
        } catch {
            logoImg = null;
        }
    }

    const pages: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> = [];

    const createBlankPage = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
        const canvas = document.createElement('canvas');
        canvas.width = CANVAS_W;
        canvas.height = CANVAS_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة سياق الرسم');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.direction = 'rtl';
        ctx.textBaseline = 'top';
        ctx.fillStyle = meta.accentHex;
        ctx.fillRect(0, 0, CANVAS_W, 18);
        pages.push({ canvas, ctx });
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
        ctx.fillText('تم إنشاء المستند محلياً عبر بوابة أدوات Ri88 — www.ri88.org', CANVAS_W - PAD, FOOTER_Y);

        ctx.textAlign = 'left';
        ctx.fillText(`صفحة ${pageNum} من ${totalPages}`, PAD, FOOTER_Y);
    };

    try {
        if (input.docKind === 'quotation' && summary.totals) {
            const ITEMS_PAGE_1 = 9;
            const ITEMS_NEXT_PAGES = 16;
            const chunks: Array<typeof summary.lines> = [];
            if (summary.lines.length <= ITEMS_PAGE_1) {
                chunks.push(summary.lines);
            } else {
                chunks.push(summary.lines.slice(0, ITEMS_PAGE_1));
                for (let i = ITEMS_PAGE_1; i < summary.lines.length; i += ITEMS_NEXT_PAGES) {
                    chunks.push(summary.lines.slice(i, i + ITEMS_NEXT_PAGES));
                }
            }

            let globalLineIdx = 0;
            for (let pageIdx = 0; pageIdx < chunks.length; pageIdx++) {
                const { ctx } = createBlankPage();
                let y = 52;

                if (pageIdx === 0) {
                    // Header: Company Right, Title Center/Left, Optional Logo Left
                    if (logoImg) {
                        const maxLogoW = 140;
                        const maxLogoH = 96;
                        const scale = Math.min(maxLogoW / logoImg.width, maxLogoH / logoImg.height, 1);
                        const lw = logoImg.width * scale;
                        const lh = logoImg.height * scale;
                        ctx.drawImage(logoImg, PAD, y, lw, lh);
                    }

                    const headerMaxW = logoImg ? INNER_W - 164 : INNER_W;
                    ctx.textAlign = 'right';
                    ctx.font = `800 32px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0F172A';
                    const companyLines = clampWrappedLines(
                        ctx,
                        input.companyName || 'اسم المنشأة',
                        headerMaxW,
                        2
                    );
                    let cy = y;
                    companyLines.forEach((line) => {
                        ctx.fillText(line, CANVAS_W - PAD, cy, headerMaxW);
                        cy += 38;
                    });
                    cy += 6;

                    ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#475569';
                    if (input.companyCr) {
                        const crLine = clampWrappedLines(
                            ctx,
                            `السجل التجاري: ${input.companyCr}`,
                            headerMaxW,
                            1
                        )[0];
                        ctx.fillText(crLine, CANVAS_W - PAD, cy, headerMaxW);
                        cy += 28;
                    }
                    if (input.companyVat) {
                        const vatLine = clampWrappedLines(
                            ctx,
                            `الرقم الضريبي: ${input.companyVat}`,
                            headerMaxW,
                            1
                        )[0];
                        ctx.fillText(vatLine, CANVAS_W - PAD, cy, headerMaxW);
                        cy += 28;
                    }
                    if (input.companyPhone || input.companyAddress) {
                        const contactLines = clampWrappedLines(
                            ctx,
                            [input.companyPhone, input.companyAddress].filter(Boolean).join('  |  '),
                            headerMaxW,
                            2
                        );
                        contactLines.forEach((line) => {
                            ctx.fillText(line, CANVAS_W - PAD, cy, headerMaxW);
                            cy += 28;
                        });
                    }

                    y = Math.max(cy + 16, y + 120);

                    // Title banner
                    drawRoundedRect(ctx, PAD, y, INNER_W, 82, 14);
                    ctx.fillStyle = '#F0FDFA';
                    ctx.fill();
                    ctx.strokeStyle = '#99F6E4';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    ctx.textAlign = 'right';
                    ctx.font = `800 30px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0F766E';
                    ctx.fillText(`${meta.ar}  /  ${meta.en}`, CANVAS_W - PAD - 24, y + 22, INNER_W - 280);

                    ctx.textAlign = 'left';
                    ctx.font = `700 24px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0F172A';
                    ctx.fillText(`رقم: ${input.docNumber}`, PAD + 24, y + 26, 260);

                    y += 104;

                    // Metadata & Client cards side-by-side
                    const gap = 24;
                    const boxW = (INNER_W - gap) / 2;
                    const cardTextMaxW = boxW - 40;

                    ctx.font = `700 23px ${ARABIC_FONT_STACK}`;
                    const partyLines = clampWrappedLines(ctx, input.partyName || '—', cardTextMaxW, 2);
                    const partyLineStep = 30;
                    const extraPartyH = Math.max(0, partyLines.length - 1) * partyLineStep;
                    const boxH = 148 + extraPartyH;

                    // Right box: Client info
                    drawRoundedRect(ctx, PAD + boxW + gap, y, boxW, boxH, 12);
                    ctx.fillStyle = '#F8FAFC';
                    ctx.fill();
                    ctx.strokeStyle = '#E2E8F0';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    ctx.textAlign = 'right';
                    ctx.font = `700 20px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0D9488';
                    ctx.fillText(meta.partyLabelAr, CANVAS_W - PAD - 20, y + 16, cardTextMaxW);

                    ctx.font = `700 23px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0F172A';
                    partyLines.forEach((line, idx) => {
                        ctx.fillText(line, CANVAS_W - PAD - 20, y + 48 + idx * partyLineStep, cardTextMaxW);
                    });

                    let clientMetaY = y + 48 + partyLines.length * partyLineStep + 6;
                    ctx.font = `500 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#475569';
                    if (input.partyContact) {
                        const contactLine = clampWrappedLines(
                            ctx,
                            `التواصل: ${input.partyContact}`,
                            cardTextMaxW,
                            1
                        )[0];
                        ctx.fillText(contactLine, CANVAS_W - PAD - 20, clientMetaY, cardTextMaxW);
                        clientMetaY += 28;
                    }
                    if (input.partyIdOrVat) {
                        const idLine = clampWrappedLines(
                            ctx,
                            `الرقم الضريبي / الهوية: ${input.partyIdOrVat}`,
                            cardTextMaxW,
                            1
                        )[0];
                        ctx.fillText(idLine, CANVAS_W - PAD - 20, clientMetaY, cardTextMaxW);
                    }

                    // Left box: Dates
                    drawRoundedRect(ctx, PAD, y, boxW, boxH, 12);
                    ctx.fillStyle = '#F8FAFC';
                    ctx.fill();
                    ctx.strokeStyle = '#E2E8F0';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    ctx.textAlign = 'right';
                    ctx.font = `700 20px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0D9488';
                    ctx.fillText('بيانات التاريخ والصلاحية', PAD + boxW - 20, y + 16, cardTextMaxW);

                    ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#1E293B';
                    ctx.fillText(`تاريخ الإصدار: ${input.issueDateIso}`, PAD + boxW - 20, y + 50, cardTextMaxW);
                    if (summary.issueDateHijri) {
                        ctx.fillText(
                            `الموافق هجرياً: ${summary.issueDateHijri}`,
                            PAD + boxW - 20,
                            y + 80,
                            cardTextMaxW
                        );
                    }
                    if (input.validUntilIso) {
                        ctx.fillText(`صالح حتى: ${input.validUntilIso}`, PAD + boxW - 20, y + 110, cardTextMaxW);
                    }

                    y += boxH + 28;
                }

                // Table header
                const headers = ['#', 'الوصف / البند', 'الكمية', 'سعر الوحدة', 'الضريبة', 'الإجمالي'];
                const widths = [60, 444, 100, 160, 150, 190]; // sum = 1104 = INNER_W
                drawRoundedRect(ctx, PAD, y, INNER_W, 52, 8);
                ctx.fillStyle = '#0F172A';
                ctx.fill();

                ctx.font = `700 20px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#FFFFFF';
                let colRight = CANVAS_W - PAD;
                headers.forEach((h, idx) => {
                    const cw = widths[idx];
                    ctx.textAlign = 'center';
                    ctx.fillText(h, colRight - cw / 2, y + 14);
                    colRight -= cw;
                });
                y += 52;

                // Table rows
                for (const line of chunks[pageIdx]) {
                    const rowH = 52;
                    if (globalLineIdx % 2 === 1) {
                        ctx.fillStyle = '#F8FAFC';
                        ctx.fillRect(PAD, y, INNER_W, rowH);
                    }
                    ctx.strokeStyle = '#E2E8F0';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(PAD, y + rowH);
                    ctx.lineTo(CANVAS_W - PAD, y + rowH);
                    ctx.stroke();

                    const cells = [
                        String(++globalLineIdx),
                        line.desc || '—',
                        String(line.qty),
                        formatVoucherAmount(line.unitPrice, input.currency),
                        formatVoucherAmount(line.lineVat, input.currency),
                        formatVoucherAmount(line.lineTotal, input.currency),
                    ];
                    ctx.font = `500 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#1E293B';
                    let cRight = CANVAS_W - PAD;
                    cells.forEach((cell, cIdx) => {
                        const cw = widths[cIdx];
                        if (cIdx === 1) {
                            const descMaxW = cw - 24;
                            const fittedDesc = clampWrappedLines(ctx, cell, descMaxW, 1)[0];
                            ctx.textAlign = 'right';
                            ctx.fillText(fittedDesc, cRight - 14, y + 14, descMaxW);
                        } else {
                            ctx.textAlign = 'center';
                            ctx.fillText(cell, cRight - cw / 2, y + 14, cw - 12);
                        }
                        cRight -= cw;
                    });
                    y += rowH;
                }

                // Totals & Tafqeet on final page
                if (pageIdx === chunks.length - 1) {
                    y += 26;
                    const totW = 460;
                    const totH = 166;
                    drawRoundedRect(ctx, PAD, y, totW, totH, 14);
                    ctx.fillStyle = '#F8FAFC';
                    ctx.fill();
                    ctx.strokeStyle = '#CBD5E1';
                    ctx.lineWidth = 2;
                    ctx.stroke();

                    const drawTotRow = (label: string, val: string, ry: number, bold = false) => {
                        ctx.font = `${bold ? 800 : 600} ${bold ? 24 : 20}px ${ARABIC_FONT_STACK}`;
                        ctx.fillStyle = bold ? '#0F766E' : '#334155';
                        ctx.textAlign = 'right';
                        ctx.fillText(label, PAD + totW - 20, ry);
                        ctx.textAlign = 'left';
                        ctx.fillText(val, PAD + 20, ry);
                    };

                    drawTotRow(
                        'المجموع قبل الضريبة:',
                        `${formatVoucherAmount(summary.totals.taxableSubtotal, input.currency)} ${summary.currencySymbolAr}`,
                        y + 20
                    );
                    drawTotRow(
                        `ضريبة القيمة المضافة (${summary.totals.vatRate}%):`,
                        `${formatVoucherAmount(summary.totals.vatAmount, input.currency)} ${summary.currencySymbolAr}`,
                        y + 62
                    );
                    ctx.strokeStyle = '#CBD5E1';
                    ctx.beginPath();
                    ctx.moveTo(PAD + 16, y + 104);
                    ctx.lineTo(PAD + totW - 16, y + 104);
                    ctx.stroke();
                    drawTotRow(
                        'الإجمالي النهائي:',
                        `${formatVoucherAmount(summary.amount, input.currency)} ${summary.currencySymbolAr}`,
                        y + 118,
                        true
                    );

                    // Notes right of totals
                    if (input.notes?.trim()) {
                        const notesW = INNER_W - totW - 24;
                        drawRoundedRect(ctx, PAD + totW + 24, y, notesW, totH, 14);
                        ctx.fillStyle = '#FFFFFF';
                        ctx.fill();
                        ctx.strokeStyle = '#E2E8F0';
                        ctx.stroke();

                        ctx.textAlign = 'right';
                        ctx.font = `700 20px ${ARABIC_FONT_STACK}`;
                        ctx.fillStyle = '#0F172A';
                        ctx.fillText('الشروط والملاحظات:', CANVAS_W - PAD - 20, y + 18);

                        ctx.font = `500 18px ${ARABIC_FONT_STACK}`;
                        ctx.fillStyle = '#475569';
                        const nLines = wrapTextByWidth(input.notes.trim(), notesW - 40, (s) => ctx.measureText(s).width);
                        nLines.slice(0, 4).forEach((l, li) => ctx.fillText(l, CANVAS_W - PAD - 20, y + 52 + li * 26));
                    }

                    y += totH + 22;

                    // Tafqeet band
                    if (summary.tafqeetAr) {
                        const tLines = wrapTextByWidth(summary.tafqeetAr, INNER_W - 48, (s) => {
                            ctx.font = `700 22px ${ARABIC_FONT_STACK}`;
                            return ctx.measureText(s).width;
                        });
                        const tH = 26 + tLines.length * 32;
                        drawRoundedRect(ctx, PAD, y, INNER_W, tH, 12);
                        ctx.fillStyle = '#F0FDFA';
                        ctx.fill();
                        ctx.strokeStyle = '#5EEAD4';
                        ctx.lineWidth = 2;
                        ctx.stroke();

                        ctx.font = `700 22px ${ARABIC_FONT_STACK}`;
                        ctx.fillStyle = '#0F766E';
                        ctx.textAlign = 'center';
                        tLines.forEach((l, li) => ctx.fillText(l, CANVAS_W / 2, y + 14 + li * 32));
                    }
                }
            }
        } else {
            // --- Official Receipt Voucher (سند قبض) or Payment Voucher (سند صرف) ---
            const { ctx } = createBlankPage();

            // Crisp double outer voucher frame
            drawRoundedRect(ctx, 44, 48, CANVAS_W - 88, CANVAS_H - 156, 20);
            ctx.strokeStyle = meta.accentHex;
            ctx.lineWidth = 4;
            ctx.stroke();

            drawRoundedRect(ctx, 54, 58, CANVAS_W - 108, CANVAS_H - 176, 16);
            ctx.strokeStyle = '#CBD5E1';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            let y = 84;
            const innerLeft = 86;
            const innerRight = CANVAS_W - 86;
            const innerW = innerRight - innerLeft;

            // Header row
            if (logoImg) {
                const maxLogoW = 140;
                const maxLogoH = 92;
                const scale = Math.min(maxLogoW / logoImg.width, maxLogoH / logoImg.height, 1);
                ctx.drawImage(logoImg, innerLeft, y, logoImg.width * scale, logoImg.height * scale);
            }

            const voucherHeaderMaxW = logoImg ? innerW - 164 : innerW;
            ctx.textAlign = 'right';
            ctx.font = `800 30px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#0F172A';
            const voucherCompanyLines = clampWrappedLines(
                ctx,
                input.companyName || 'اسم المنشأة',
                voucherHeaderMaxW,
                2
            );
            let vcy = y;
            voucherCompanyLines.forEach((line) => {
                ctx.fillText(line, innerRight, vcy, voucherHeaderMaxW);
                vcy += 36;
            });
            vcy += 6;

            ctx.font = `500 19px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#475569';
            const companyMeta = [
                input.companyCr ? `س.ت: ${input.companyCr}` : '',
                input.companyVat ? `الضريبي: ${input.companyVat}` : '',
            ]
                .filter(Boolean)
                .join('  |  ');
            if (companyMeta) {
                const fittedMeta = clampWrappedLines(ctx, companyMeta, voucherHeaderMaxW, 1)[0];
                ctx.fillText(fittedMeta, innerRight, vcy, voucherHeaderMaxW);
                vcy += 28;
            }
            if (input.companyPhone || input.companyAddress) {
                const fittedAddr = clampWrappedLines(
                    ctx,
                    [input.companyPhone, input.companyAddress].filter(Boolean).join('  —  '),
                    voucherHeaderMaxW,
                    1
                )[0];
                ctx.fillText(fittedAddr, innerRight, vcy, voucherHeaderMaxW);
                vcy += 28;
            }

            y = Math.max(vcy + 14, y + 120);

            // Centered Voucher Title Banner
            drawRoundedRect(ctx, innerLeft, y, innerW, 92, 14);
            ctx.fillStyle = meta.accentHex;
            ctx.fill();

            ctx.textAlign = 'center';
            ctx.font = `800 34px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(meta.ar, CANVAS_W / 2, y + 14);
            ctx.font = `600 18px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = 'rgba(255,255,255,0.88)';
            ctx.fillText(meta.en, CANVAS_W / 2, y + 58);

            y += 116;

            // Top strip: Voucher #, Dates, Prominent Amount Box
            const amountBoxW = 360;
            const stripH = 114;

            // Amount box (Left)
            drawRoundedRect(ctx, innerLeft, y, amountBoxW, stripH, 14);
            ctx.fillStyle = input.docKind === 'receipt_voucher' ? '#F0FDFA' : '#EFF6FF';
            ctx.fill();
            ctx.strokeStyle = meta.accentHex;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            ctx.textAlign = 'center';
            ctx.font = `600 19px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#475569';
            ctx.fillText('المبلغ رقماً', innerLeft + amountBoxW / 2, y + 16);

            ctx.font = `800 36px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = meta.accentHex;
            ctx.fillText(
                `${formatVoucherAmount(summary.amount, input.currency)} ${summary.currencySymbolAr}`,
                innerLeft + amountBoxW / 2,
                y + 52,
                amountBoxW - 24
            );

            // Number & Dates box (Right)
            const infoX = innerLeft + amountBoxW + 22;
            const infoW = innerW - amountBoxW - 22;
            drawRoundedRect(ctx, infoX, y, infoW, stripH, 14);
            ctx.fillStyle = '#F8FAFC';
            ctx.fill();
            ctx.strokeStyle = '#CBD5E1';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.textAlign = 'right';
            ctx.font = `700 22px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#0F172A';
            ctx.fillText(`رقم السند: ${input.docNumber}`, innerRight - 22, y + 16);

            ctx.font = `500 20px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#334155';
            ctx.fillText(`التاريخ الميلادي: ${input.issueDateIso}`, innerRight - 22, y + 52);
            if (summary.issueDateHijri) {
                ctx.fillText(`التاريخ الهجري: ${summary.issueDateHijri}`, innerRight - 22, y + 80);
            }

            y += stripH + 34;

            // Body rows (strictly bounded above the 3-column signature block)
            const sigY = CANVAS_H - 310;
            const maxBodyBottom = sigY - 24;
            const drawVoucherField = (
                label: string,
                value: string,
                highlight = false,
                minH = 88,
                reserveBelow = 0,
                maxLinesCap?: number
            ) => {
                const availableH = maxBodyBottom - reserveBelow - y;
                if (availableH < 64) return;

                ctx.font = `700 23px ${ARABIC_FONT_STACK}`;
                const rawLines = wrapTextByWidth(value || '—', innerW - 44, (s) => ctx.measureText(s).width);
                const heightLinesCap = Math.max(1, Math.floor((availableH - 46) / 34));
                const maxLines =
                    typeof maxLinesCap === 'number'
                        ? Math.max(1, Math.min(heightLinesCap, maxLinesCap))
                        : heightLinesCap;
                let valLines = rawLines;
                if (rawLines.length > maxLines) {
                    valLines = rawLines.slice(0, maxLines);
                    const lastIdx = valLines.length - 1;
                    const trimmed = valLines[lastIdx].trimEnd();
                    valLines[lastIdx] = trimmed.endsWith('…')
                        ? trimmed
                        : `${trimmed.slice(0, Math.max(0, trimmed.length - 1))}…`;
                }
                const h = Math.min(availableH, Math.max(Math.min(minH, availableH), 46 + valLines.length * 34));
                drawRoundedRect(ctx, innerLeft, y, innerW, h, 12);
                ctx.fillStyle = highlight
                    ? input.docKind === 'receipt_voucher'
                        ? '#F0FDFA'
                        : '#EFF6FF'
                    : '#FFFFFF';
                ctx.fill();
                ctx.strokeStyle = highlight ? meta.accentHex : '#CBD5E1';
                ctx.lineWidth = highlight ? 2 : 1.5;
                ctx.stroke();

                ctx.textAlign = 'right';
                ctx.font = `600 19px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#64748B';
                ctx.fillText(label, innerRight - 22, y + 12, innerW - 44);

                ctx.font = `700 23px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = highlight ? meta.accentHex : '#0F172A';
                valLines.forEach((l, li) => ctx.fillText(l, innerRight - 22, y + 44 + li * 34, innerW - 44));
                y += h + 20;
            };

            const methods: VoucherPaymentMethod[] = ['bank_transfer', 'mada', 'cash', 'cheque', 'other'];
            const pmH = input.paymentReference?.trim() ? 128 : 88;
            const hasNotes = Boolean(input.notes?.trim());
            const notesReserve = hasNotes ? 98 : 0;
            const purposeReserve = 120;
            const pmReserve = pmH + 20;
            const tafqeetReserve = 134;

            const partyDisplay = [input.partyName, input.partyContact, input.partyIdOrVat]
                .map((s) => s?.trim())
                .filter(Boolean)
                .join('  —  ');
            drawVoucherField(
                `${meta.partyLabelAr}:`,
                partyDisplay || '—',
                false,
                88,
                tafqeetReserve + pmReserve + purposeReserve + notesReserve,
                4
            );
            drawVoucherField(
                'مبلغاً وقدره (كتابةً):',
                summary.tafqeetAr || '—',
                true,
                88,
                pmReserve + purposeReserve + notesReserve,
                4
            );

            // Payment Method visual checkbox row (strictly clamped above sigY)
            const safePmH = Math.min(pmH, Math.max(0, maxBodyBottom - y));
            if (safePmH >= 72) {
                drawRoundedRect(ctx, innerLeft, y, innerW, safePmH, 12);
                ctx.fillStyle = '#F8FAFC';
                ctx.fill();
                ctx.strokeStyle = '#CBD5E1';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.textAlign = 'right';
                ctx.font = `600 19px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#64748B';
                ctx.fillText('طريقة الدفع:', innerRight - 22, y + 14);

                const cellW = (innerW - 44) / methods.length;
                methods.forEach((m, idx) => {
                    const isSelected = input.paymentMethod === m;
                    const cx = innerRight - 22 - idx * cellW;
                    ctx.font = `${isSelected ? 700 : 500} 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = isSelected ? meta.accentHex : '#475569';
                    ctx.textAlign = 'right';
                    ctx.fillText(`${isSelected ? '☑' : '☐'} ${VOUCHER_PAYMENT_METHOD_LABELS[m].ar}`, cx, y + 48);
                });

                if (input.paymentReference?.trim() && safePmH >= 116) {
                    ctx.font = `600 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#0F172A';
                    ctx.textAlign = 'right';
                    ctx.fillText(
                        `المرجع / البنك / رقم الشيك: ${input.paymentReference.trim()}`,
                        innerRight - 22,
                        y + 88,
                        innerW - 44
                    );
                }
                y += safePmH + 20;
            }

            drawVoucherField('وذلك مقابل (البيان):', input.purpose || '—', false, 100, notesReserve, 4);

            if (hasNotes) {
                drawVoucherField('ملاحظات إضافية:', input.notes!.trim(), false, 78, 0, 3);
            }

            // Formal 3-column signature block near bottom of frame
            const sigColW = innerW / 3;
            const sigTitles = [
                { title: 'المحاسب / المُعِدّ', name: input.accountantName || '' },
                { title: 'المستلم', name: input.receiverName || '' },
                { title: 'الاعتماد / المدير', name: input.managerName || '' },
            ];

            sigTitles.forEach((sig, idx) => {
                const colCenter = innerRight - idx * sigColW - sigColW / 2;
                ctx.textAlign = 'center';
                ctx.font = `700 22px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#0F172A';
                ctx.fillText(sig.title, colCenter, sigY);

                if (sig.name) {
                    const sigNameMaxW = sigColW - 24;
                    ctx.font = `500 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#475569';
                    const fittedSigName = clampWrappedLines(ctx, sig.name, sigNameMaxW, 1)[0];
                    ctx.fillText(fittedSigName, colCenter, sigY + 36, sigNameMaxW);
                }

                ctx.strokeStyle = '#94A3B8';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(colCenter - 110, sigY + 106);
                ctx.lineTo(colCenter + 110, sigY + 106);
                ctx.stroke();

                ctx.font = `500 16px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#94A3B8';
                ctx.fillText('التوقيع / الختم', colCenter, sigY + 116);
            });
        }

        // Lazy pdf-lib import
        const { PDFDocument } = await import('pdf-lib');
        const pdfDoc = await PDFDocument.create();
        pdfDoc.setTitle(`${meta.en} - ${input.docNumber}`);
        pdfDoc.setCreator('Ri88 Tools (www.ri88.org)');

        const totalPages = pages.length;
        for (let i = 0; i < totalPages; i++) {
            drawFooter(pages[i].ctx, i + 1, totalPages);
            const pngBytes = await canvasToPngBytes(pages[i].canvas);
            const pngImg = await pdfDoc.embedPng(pngBytes);
            const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
            page.drawImage(pngImg, { x: 0, y: 0, width: A4_WIDTH_PT, height: A4_HEIGHT_PT });
            pages[i].canvas.width = 0;
            pages[i].canvas.height = 0;
        }

        return new Uint8Array(await pdfDoc.save());
    } finally {
        for (const p of pages) {
            p.canvas.width = 0;
            p.canvas.height = 0;
        }
    }
}
