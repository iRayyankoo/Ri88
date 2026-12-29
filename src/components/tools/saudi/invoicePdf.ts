"use client";

import { PDFDocument } from 'pdf-lib';
import type { ComputedInvoiceLine, InvoiceDocType } from '@/lib/tools/saudi';

export interface InvoicePdfPayload {
    docType: InvoiceDocType;
    docNumber: string;
    issueDateGregorian: string;
    issueDateHijri: string;
    dueDateGregorian?: string;
    sellerName: string;
    sellerVat: string;
    sellerCr?: string;
    sellerAddress?: string;
    sellerLogoDataUrl?: string | null;
    buyerName: string;
    buyerVat?: string;
    buyerAddress?: string;
    notes?: string;
    lines: ComputedInvoiceLine[];
    grossSubtotal: number;
    totalDiscount: number;
    taxableSubtotal: number;
    vatRate: number;
    vatAmount: number;
    grandTotal: number;
    tafqeetAr: string;
    qrDataUrl?: string | null;
}

const A4_PT_W = 595.28;
const A4_PT_H = 841.89;
const CANVAS_W = 1240;
const CANVAS_H = 1754;
const FONT_STACK = '"IBM Plex Sans Arabic", "Cairo", "Segoe UI", Tahoma, Arial, sans-serif';

const DOC_TYPE_TITLES: Record<InvoiceDocType, { ar: string; en: string }> = {
    simplified: { ar: 'فاتورة ضريبية مبسطة', en: 'SIMPLIFIED TAX INVOICE' },
    tax: { ar: 'فاتورة ضريبية', en: 'TAX INVOICE' },
    quote: { ar: 'عرض سعر', en: 'QUOTATION' },
};

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
    const commaIdx = dataUrl.indexOf(',');
    const b64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = src;
    });
}

function formatMoney(n: number): string {
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 2): string[] {
    const clean = text.trim() || '—';
    const words = clean.split(/\s+/);
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
        } else {
            if (current) lines.push(current);
            current = word;
            if (lines.length >= maxLines - 1) break;
        }
    }
    if (current && lines.length < maxLines) {
        lines.push(current);
    }

    if (lines.length === maxLines && words.length > 1) {
        let last = lines[maxLines - 1];
        while (ctx.measureText(last).width > maxWidth && last.length > 3) {
            last = last.slice(0, -1);
        }
        lines[maxLines - 1] = last;
    }

    return lines.length > 0 ? lines : ['—'];
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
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
 * Renders a crisp Arabic RTL Tax Invoice or Quotation onto 2x A4 HTML5 Canvases
 * (supporting multi-page line-item overflow) and embeds them into a standard A4 PDF via pdf-lib.
 */
export async function exportInvoiceToPdf(data: InvoicePdfPayload): Promise<Uint8Array> {
    if (typeof document === 'undefined') {
        throw new Error('تصدير PDF متاح فقط داخل المتصفح');
    }

    if (document.fonts?.ready) {
        try {
            await document.fonts.ready;
        } catch {
            // Proceed with system Arabic fallback fonts
        }
    }

    const [logoImg, qrImg] = await Promise.all([
        data.sellerLogoDataUrl ? loadImage(data.sellerLogoDataUrl) : Promise.resolve(null),
        data.qrDataUrl && data.docType !== 'quote' ? loadImage(data.qrDataUrl) : Promise.resolve(null),
    ]);

    const ITEMS_PAGE_1 = 9;
    const ITEMS_NEXT_PAGES = 16;

    const itemChunks: ComputedInvoiceLine[][] = [];
    if (data.lines.length <= ITEMS_PAGE_1) {
        itemChunks.push(data.lines);
    } else {
        itemChunks.push(data.lines.slice(0, ITEMS_PAGE_1));
        for (let i = ITEMS_PAGE_1; i < data.lines.length; i += ITEMS_NEXT_PAGES) {
            itemChunks.push(data.lines.slice(i, i + ITEMS_NEXT_PAGES));
        }
    }

    const totalPages = itemChunks.length;
    const pageCanvases: HTMLCanvasElement[] = [];

    const padX = 72;
    const contentW = CANVAS_W - padX * 2;
    const rightX = CANVAS_W - padX;
    const leftX = padX;

    let globalLineOffset = 0;

    for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
        const isFirst = pageIdx === 0;
        const isLast = pageIdx === totalPages - 1;
        const chunk = itemChunks[pageIdx];

        const canvas = document.createElement('canvas');
        canvas.width = CANVAS_W;
        canvas.height = CANVAS_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('تعذر تهيئة سياق الرسم Canvas');

        // Clean white A4 page
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.direction = 'rtl';

        // Top accent ribbon
        ctx.fillStyle = '#0D9488';
        ctx.fillRect(0, 0, CANVAS_W, 18);

        let y = 62;
        const docTitle = DOC_TYPE_TITLES[data.docType];

        if (isFirst) {
            // Header: Seller info (right in RTL) + Logo & QR (left in RTL)
            ctx.textAlign = 'right';
            ctx.fillStyle = '#0D9488';
            ctx.font = `700 38px ${FONT_STACK}`;
            ctx.fillText(docTitle.ar, rightX, y + 32);

            ctx.fillStyle = '#64748B';
            ctx.font = `600 17px ${FONT_STACK}`;
            ctx.fillText(docTitle.en, rightX, y + 60);

            ctx.fillStyle = '#0F172A';
            ctx.font = `700 28px ${FONT_STACK}`;
            ctx.fillText(data.sellerName || 'اسم المنشأة', rightX, y + 108);

            ctx.fillStyle = '#475569';
            ctx.font = `500 19px ${FONT_STACK}`;
            let sellerLineY = y + 140;
            if (data.sellerVat) {
                ctx.fillText(`الرقم الضريبي (VAT): ${data.sellerVat}`, rightX, sellerLineY);
                sellerLineY += 28;
            }
            if (data.sellerCr) {
                ctx.fillText(`السجل التجاري (CR): ${data.sellerCr}`, rightX, sellerLineY);
                sellerLineY += 28;
            }
            if (data.sellerAddress) {
                ctx.fillText(data.sellerAddress, rightX, sellerLineY);
                sellerLineY += 28;
            }

            // Left side: ZATCA QR & optional Logo
            let leftBoxCursor = leftX;
            if (qrImg) {
                const qrSize = 156;
                drawRoundedRect(ctx, leftBoxCursor, y, qrSize + 16, qrSize + 16, 12);
                ctx.fillStyle = '#FFFFFF';
                ctx.fill();
                ctx.strokeStyle = '#E2E8F0';
                ctx.lineWidth = 2;
                ctx.stroke();
                ctx.drawImage(qrImg, leftBoxCursor + 8, y + 8, qrSize, qrSize);
                leftBoxCursor += qrSize + 32;
            }

            if (logoImg) {
                const maxLogoW = 150;
                const maxLogoH = 120;
                const ratio = Math.min(
                    maxLogoW / Math.max(1, logoImg.width),
                    maxLogoH / Math.max(1, logoImg.height)
                );
                const lw = logoImg.width * ratio;
                const lh = logoImg.height * ratio;
                ctx.drawImage(logoImg, leftBoxCursor, y + 16, lw, lh);
            }

            y = Math.max(sellerLineY + 24, y + 196);

            // Metadata + Buyer 2-column info cards
            const boxH = 156;
            const gap = 24;
            const halfW = (contentW - gap) / 2;

            // Right card: Invoice Metadata
            drawRoundedRect(ctx, rightX - halfW, y, halfW, boxH, 14);
            ctx.fillStyle = '#F8FAFC';
            ctx.fill();
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.textAlign = 'right';
            ctx.fillStyle = '#0D9488';
            ctx.font = `700 18px ${FONT_STACK}`;
            ctx.fillText('بيانات المستند', rightX - 20, y + 32);

            ctx.fillStyle = '#0F172A';
            ctx.font = `600 18px ${FONT_STACK}`;
            ctx.fillText(`الرقم: ${data.docNumber || '—'}`, rightX - 20, y + 66);
            ctx.fillStyle = '#334155';
            ctx.font = `500 17px ${FONT_STACK}`;
            ctx.fillText(`التاريخ الميلادي: ${data.issueDateGregorian}`, rightX - 20, y + 96);
            ctx.fillText(`التاريخ الهجري: ${data.issueDateHijri}`, rightX - 20, y + 124);
            if (data.dueDateGregorian) {
                ctx.fillText(
                    `${data.docType === 'quote' ? 'صالح حتى' : 'تاريخ الاستحقاق'}: ${data.dueDateGregorian}`,
                    rightX - 20,
                    y + 148
                );
            }

            // Left card: Buyer Info
            drawRoundedRect(ctx, leftX, y, halfW, boxH, 14);
            ctx.fillStyle = '#F8FAFC';
            ctx.fill();
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            const buyerRight = leftX + halfW - 20;
            ctx.fillStyle = '#0D9488';
            ctx.font = `700 18px ${FONT_STACK}`;
            ctx.fillText('بيانات العميل / المشتري', buyerRight, y + 32);

            ctx.fillStyle = '#0F172A';
            ctx.font = `700 20px ${FONT_STACK}`;
            ctx.fillText(data.buyerName || 'عميل نقدي', buyerRight, y + 68);

            ctx.fillStyle = '#334155';
            ctx.font = `500 17px ${FONT_STACK}`;
            if (data.buyerVat) {
                ctx.fillText(`الرقم الضريبي للعميل: ${data.buyerVat}`, buyerRight, y + 100);
            }
            if (data.buyerAddress) {
                ctx.fillText(data.buyerAddress, buyerRight, y + (data.buyerVat ? 130 : 100));
            }

            y += boxH + 34;
        } else {
            // Continuation page compact header
            ctx.textAlign = 'right';
            ctx.fillStyle = '#0F172A';
            ctx.font = `700 24px ${FONT_STACK}`;
            ctx.fillText(`${docTitle.ar} — ${data.docNumber} (تابع)`, rightX, y + 26);
            y += 58;
        }

        // Line Items Table Header (RTL columns right-to-left)
        const colDefs = [
            { label: '#', w: 54, align: 'center' as const },
            { label: 'الوصف / البند', w: 468, align: 'right' as const },
            { label: 'الكمية', w: 100, align: 'center' as const },
            { label: 'سعر الوحدة', w: 155, align: 'center' as const },
            { label: 'الخصم', w: 135, align: 'center' as const },
            { label: 'الإجمالي (ر.س)', w: 184, align: 'center' as const },
        ];

        const headerH = 52;
        drawRoundedRect(ctx, leftX, y, contentW, headerH, 10);
        ctx.fillStyle = '#0F172A';
        ctx.fill();

        let cursorRight = rightX;
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 18px ${FONT_STACK}`;
        for (const col of colDefs) {
            if (col.align === 'right') {
                ctx.textAlign = 'right';
                ctx.fillText(col.label, cursorRight - 14, y + 33);
            } else {
                ctx.textAlign = 'center';
                ctx.fillText(col.label, cursorRight - col.w / 2, y + 33);
            }
            cursorRight -= col.w;
        }

        y += headerH;

        // Table rows
        for (let rIdx = 0; rIdx < chunk.length; rIdx++) {
            const line = chunk[rIdx];
            const rowNumber = globalLineOffset + rIdx + 1;
            ctx.font = `600 18px ${FONT_STACK}`;
            const wrappedDesc = wrapText(ctx, line.desc, colDefs[1].w - 28, 2);
            const rowH = wrappedDesc.length > 1 ? 74 : 56;

            ctx.fillStyle = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
            ctx.fillRect(leftX, y, contentW, rowH);
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(leftX, y + rowH);
            ctx.lineTo(rightX, y + rowH);
            ctx.stroke();

            cursorRight = rightX;
            const midY = y + rowH / 2 + 6;

            // #
            ctx.fillStyle = '#64748B';
            ctx.textAlign = 'center';
            ctx.font = `600 17px ${FONT_STACK}`;
            ctx.fillText(String(rowNumber), cursorRight - colDefs[0].w / 2, midY);
            cursorRight -= colDefs[0].w;

            // Description
            ctx.fillStyle = '#0F172A';
            ctx.textAlign = 'right';
            ctx.font = `600 18px ${FONT_STACK}`;
            if (wrappedDesc.length === 1) {
                ctx.fillText(wrappedDesc[0], cursorRight - 14, midY);
            } else {
                ctx.fillText(wrappedDesc[0], cursorRight - 14, y + 29);
                ctx.fillText(wrappedDesc[1], cursorRight - 14, y + 56);
            }
            cursorRight -= colDefs[1].w;

            // Qty
            ctx.fillStyle = '#334155';
            ctx.textAlign = 'center';
            ctx.font = `600 18px ${FONT_STACK}`;
            ctx.fillText(String(line.qty), cursorRight - colDefs[2].w / 2, midY);
            cursorRight -= colDefs[2].w;

            // Unit price
            ctx.fillText(formatMoney(line.unitPrice), cursorRight - colDefs[3].w / 2, midY);
            cursorRight -= colDefs[3].w;

            // Discount
            ctx.fillStyle = line.lineDiscount > 0 ? '#DC2626' : '#94A3B8';
            ctx.fillText(
                line.lineDiscount > 0 ? `-${formatMoney(line.lineDiscount)}` : '0.00',
                cursorRight - colDefs[4].w / 2,
                midY
            );
            cursorRight -= colDefs[4].w;

            // Net Line Total
            ctx.fillStyle = '#0F172A';
            ctx.font = `700 18px ${FONT_STACK}`;
            ctx.fillText(formatMoney(line.lineNet), cursorRight - colDefs[5].w / 2, midY);

            y += rowH;
        }

        globalLineOffset += chunk.length;

        // Totals + Tafqeet + Notes on Final Page
        if (isLast) {
            y += 32;
            const totalsW = 470;
            const totalsX = leftX;
            const summaryRows: Array<{ label: string; value: string; bold?: boolean; accent?: boolean }> = [
                { label: 'المجموع الفرعي', value: `${formatMoney(data.grossSubtotal)} ر.س` },
            ];
            if (data.totalDiscount > 0) {
                summaryRows.push({
                    label: 'إجمالي الخصم',
                    value: `-${formatMoney(data.totalDiscount)} ر.س`,
                });
                summaryRows.push({
                    label: 'المجموع الخاضع للضريبة',
                    value: `${formatMoney(data.taxableSubtotal)} ر.س`,
                });
            }
            if (data.vatRate > 0) {
                summaryRows.push({
                    label: `ضريبة القيمة المضافة (${data.vatRate}%)`,
                    value: `${formatMoney(data.vatAmount)} ر.س`,
                });
            }
            summaryRows.push({
                label: 'الإجمالي النهائي',
                value: `${formatMoney(data.grandTotal)} ر.س`,
                bold: true,
                accent: true,
            });

            const totalsH = summaryRows.length * 46 + 24;
            drawRoundedRect(ctx, totalsX, y, totalsW, totalsH, 14);
            ctx.fillStyle = '#F8FAFC';
            ctx.fill();
            ctx.strokeStyle = '#CBD5E1';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            let rowY = y + 36;
            for (const row of summaryRows) {
                if (row.accent) {
                    ctx.fillStyle = '#0D9488';
                    ctx.font = `800 22px ${FONT_STACK}`;
                } else {
                    ctx.fillStyle = '#334155';
                    ctx.font = `600 18px ${FONT_STACK}`;
                }
                ctx.textAlign = 'right';
                ctx.fillText(row.label, totalsX + totalsW - 22, rowY);

                ctx.textAlign = 'left';
                ctx.fillText(row.value, totalsX + 22, rowY);
                rowY += 46;
            }

            // Notes box to the right of totals
            if (data.notes?.trim()) {
                const notesW = contentW - totalsW - 28;
                drawRoundedRect(ctx, rightX - notesW, y, notesW, totalsH, 14);
                ctx.fillStyle = '#F8FAFC';
                ctx.fill();
                ctx.strokeStyle = '#E2E8F0';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.textAlign = 'right';
                ctx.fillStyle = '#0D9488';
                ctx.font = `700 18px ${FONT_STACK}`;
                ctx.fillText('ملاحظات وشروط الدفع', rightX - 20, y + 34);

                ctx.fillStyle = '#334155';
                ctx.font = `500 17px ${FONT_STACK}`;
                const noteLines = data.notes
                    .trim()
                    .split(/\r?\n/)
                    .flatMap((nl) => wrapText(ctx, nl, notesW - 40, 2))
                    .slice(0, 4);
                noteLines.forEach((nl, idx) => {
                    ctx.fillText(nl, rightX - 20, y + 68 + idx * 28);
                });
            }

            y += totalsH + 24;

            // Arabic Tafqeet band
            if (data.tafqeetAr) {
                const bandH = 64;
                drawRoundedRect(ctx, leftX, y, contentW, bandH, 12);
                ctx.fillStyle = '#F0FDFA';
                ctx.fill();
                ctx.strokeStyle = '#99F6E4';
                ctx.lineWidth = 1.5;
                ctx.stroke();

                ctx.textAlign = 'right';
                ctx.fillStyle = '#0F766E';
                ctx.font = `700 18px ${FONT_STACK}`;
                ctx.fillText(`المبلغ كتابةً: ${data.tafqeetAr}`, rightX - 22, y + 39);
            }
        }

        // Page Footer
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(leftX, CANVAS_H - 76);
        ctx.lineTo(rightX, CANVAS_H - 76);
        ctx.stroke();

        ctx.fillStyle = '#64748B';
        ctx.font = `500 16px ${FONT_STACK}`;
        ctx.textAlign = 'right';
        ctx.fillText('تم إنشاء المستند محلياً عبر بوابة أدوات Ri88 — www.ri88.org', rightX, CANVAS_H - 42);
        ctx.textAlign = 'left';
        ctx.fillText(`صفحة ${pageIdx + 1} من ${totalPages}`, leftX, CANVAS_H - 42);

        pageCanvases.push(canvas);
    }

    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(`${DOC_TYPE_TITLES[data.docType].en} - ${data.docNumber}`);
    pdfDoc.setCreator('Ri88 Saudi Invoice Generator');

    for (const pageCanvas of pageCanvases) {
        const pngDataUrl = pageCanvas.toDataURL('image/png');
        const pngBytes = dataUrlToUint8Array(pngDataUrl);
        const pngImage = await pdfDoc.embedPng(pngBytes);
        const page = pdfDoc.addPage([A4_PT_W, A4_PT_H]);
        page.drawImage(pngImage, { x: 0, y: 0, width: A4_PT_W, height: A4_PT_H });
    }

    return pdfDoc.save({ useObjectStreams: true });
}
