import { ARABIC_FONT_STACK, A4_HEIGHT_PT, A4_WIDTH_PT, wrapTextByWidth } from '@/lib/tools/pdfArabicRender';
import { getCvSectionLabels, type CvData } from '@/lib/tools/cvBuilder';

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
            else reject(new Error('Failed to encode CV page'));
        }, 'image/png');
    });
    return new Uint8Array(await blob.arrayBuffer());
}

/**
 * Exports a crisp, multi-page A4 ATS CV PDF in Arabic RTL or English LTR
 * with ZERO watermark and ZERO branding stamped onto the CV pages.
 */
export async function exportCvToPdf(cv: CvData): Promise<Uint8Array> {
    try {
        await document.fonts?.ready;
    } catch {
        // Proceed with fallback fonts
    }

    const CANVAS_W = 1240;
    const CANVAS_H = 1754;
    const PAD_X = 84;
    const TOP_PAD = 76;
    const BOTTOM_LIMIT = CANVAS_H - 76;
    const INNER_W = CANVAS_W - PAD_X * 2;
    const isRtl = cv.lang === 'ar';
    const startX = isRtl ? CANVAS_W - PAD_X : PAD_X;
    const endX = isRtl ? PAD_X : CANVAS_W - PAD_X;
    const alignStart: CanvasTextAlign = isRtl ? 'right' : 'left';
    const alignEnd: CanvasTextAlign = isRtl ? 'left' : 'right';
    const labels = getCvSectionLabels(cv.lang);

    const accentColor =
        cv.template === 'classic'
            ? '#0F172A'
            : cv.template === 'executive'
              ? '#0F172A'
              : '#0D9488';

    const pages: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> = [];

    const createPage = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
        const canvas = document.createElement('canvas');
        canvas.width = CANVAS_W;
        canvas.height = CANVAS_H;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        ctx.direction = isRtl ? 'rtl' : 'ltr';
        ctx.textBaseline = 'top';
        if (cv.template === 'modern' && pages.length === 0) {
            ctx.fillStyle = '#0D9488';
            ctx.fillRect(0, 0, CANVAS_W, 12);
        }
        pages.push({ canvas, ctx });
        return { canvas, ctx };
    };

    try {
        let current = createPage();
        let ctx = current.ctx;
        let y = TOP_PAD;

        const ensureSpace = (neededH: number) => {
            if (y + neededH > BOTTOM_LIMIT) {
                current = createPage();
                ctx = current.ctx;
                y = TOP_PAD;
            }
        };

        const measureLines = (font: string, text: string, maxW: number): string[] => {
            ctx.font = font;
            return wrapTextByWidth(text, maxW, (s) => ctx.measureText(s).width);
        };

        const drawSectionHeader = (title: string, minContentHeightAfter = 72) => {
            ensureSpace(58 + minContentHeightAfter);
            y += 14;
            if (cv.template === 'executive') {
                drawRoundedRect(ctx, PAD_X, y, INNER_W, 40, 8);
                ctx.fillStyle = '#F1F5F9';
                ctx.fill();
                ctx.fillStyle = '#0F172A';
                if (isRtl) {
                    ctx.fillRect(CANVAS_W - PAD_X - 6, y, 6, 40);
                } else {
                    ctx.fillRect(PAD_X, y, 6, 40);
                }
                ctx.font = `700 22px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#0F172A';
                ctx.textAlign = alignStart;
                ctx.fillText(title, isRtl ? startX - 18 : startX + 18, y + 8);
                y += 52;
            } else {
                ctx.font = `700 23px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = accentColor;
                ctx.textAlign = alignStart;
                ctx.fillText(title, startX, y);
                y += 32;
                ctx.strokeStyle = cv.template === 'modern' ? '#99F6E4' : '#CBD5E1';
                ctx.lineWidth = cv.template === 'modern' ? 2.5 : 1.5;
                ctx.beginPath();
                ctx.moveTo(PAD_X, y);
                ctx.lineTo(CANVAS_W - PAD_X, y);
                ctx.stroke();
                y += 14;
            }
        };

        // --- Header Block ---
        const fullName = cv.fullName.trim() || (isRtl ? 'الاسم الكامل' : 'Full Name');
        const jobTitle = cv.jobTitle.trim();
        const contactItems = [cv.location, cv.phone, cv.email, cv.linkedin, cv.website]
            .map((v) => v.trim())
            .filter(Boolean);
        const contactLine = contactItems.join('  •  ');

        if (cv.template === 'executive') {
            const nameLines = measureLines(`800 42px ${ARABIC_FONT_STACK}`, fullName, INNER_W);
            const titleLines = jobTitle
                ? measureLines(`600 23px ${ARABIC_FONT_STACK}`, jobTitle, INNER_W)
                : [];
            const contactLines = contactLine
                ? measureLines(`500 18px ${ARABIC_FONT_STACK}`, contactLine, INNER_W - 48)
                : [];
            const headerH =
                74 +
                nameLines.length * 52 +
                (titleLines.length > 0 ? titleLines.length * 32 + 6 : 0) +
                (contactLines.length > 0 ? contactLines.length * 26 + 8 : 0);
            ctx.fillStyle = '#0F172A';
            ctx.fillRect(0, 0, CANVAS_W, headerH);

            let hy = 44;
            ctx.font = `800 42px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = alignStart;
            for (const line of nameLines) {
                ctx.fillText(line, startX, hy);
                hy += 52;
            }

            if (titleLines.length > 0) {
                hy += 4;
                ctx.font = `600 23px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#99F6E4';
                for (const line of titleLines) {
                    ctx.fillText(line, startX, hy);
                    hy += 32;
                }
            }

            if (contactLines.length > 0) {
                hy += 4;
                ctx.font = `500 18px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#CBD5E1';
                contactLines.forEach((line, idx) => ctx.fillText(line, startX, hy + idx * 26));
            }
            y = headerH + 28;
        } else {
            const nameLines = measureLines(`800 42px ${ARABIC_FONT_STACK}`, fullName, INNER_W);
            const titleLines = jobTitle
                ? measureLines(`600 23px ${ARABIC_FONT_STACK}`, jobTitle, INNER_W)
                : [];
            const headerAnchorX = cv.template === 'classic' ? CANVAS_W / 2 : startX;
            ctx.font = `800 42px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#0F172A';
            ctx.textAlign = cv.template === 'classic' ? 'center' : alignStart;
            for (const line of nameLines) {
                ctx.fillText(line, headerAnchorX, y);
                y += 52;
            }

            if (titleLines.length > 0) {
                y += 2;
                ctx.font = `600 23px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = cv.template === 'modern' ? '#0D9488' : '#334155';
                for (const line of titleLines) {
                    ctx.fillText(line, headerAnchorX, y);
                    y += 32;
                }
            }

            if (contactLine) {
                const contactLines = measureLines(`500 18px ${ARABIC_FONT_STACK}`, contactLine, INNER_W);
                ctx.font = `500 18px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#475569';
                contactLines.forEach((line, idx) => ctx.fillText(line, headerAnchorX, y + idx * 26));
                y += contactLines.length * 26 + 12;
            }

            ctx.strokeStyle = cv.template === 'modern' ? '#0D9488' : '#0F172A';
            ctx.lineWidth = cv.template === 'modern' ? 3 : 2;
            ctx.beginPath();
            ctx.moveTo(PAD_X, y);
            ctx.lineTo(CANVAS_W - PAD_X, y);
            ctx.stroke();
            y += 20;
        }

        // --- Summary ---
        if (cv.summary.trim()) {
            const summaryLines = measureLines(`400 20px ${ARABIC_FONT_STACK}`, cv.summary.trim(), INNER_W);
            drawSectionHeader(labels.summary, Math.min(summaryLines.length, 3) * 32);
            ctx.font = `400 20px ${ARABIC_FONT_STACK}`;
            ctx.fillStyle = '#1E293B';
            ctx.textAlign = alignStart;
            for (const line of summaryLines) {
                ensureSpace(32);
                ctx.font = `400 20px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#1E293B';
                ctx.textAlign = alignStart;
                ctx.fillText(line, startX, y);
                y += 32;
            }
            y += 8;
        }

        // --- Experience ---
        const validExp = cv.experience.filter((e) => e.role.trim() || e.company.trim());
        if (validExp.length > 0) {
            drawSectionHeader(labels.experience, 90);
            for (const exp of validExp) {
                const period = [exp.startDate.trim(), exp.endDate.trim()].filter(Boolean).join(' – ');
                const subline = [exp.company.trim(), exp.location.trim()].filter(Boolean).join('  |  ');
                const cleanHighlights = exp.highlights.map((h) => h.trim()).filter(Boolean);

                const dateColW = period ? 220 : 0;
                const roleLines = measureLines(
                    `700 22px ${ARABIC_FONT_STACK}`,
                    exp.role.trim() || exp.company.trim(),
                    INNER_W - dateColW
                );
                const subLines = subline
                    ? measureLines(`600 19px ${ARABIC_FONT_STACK}`, subline, INNER_W)
                    : [];

                ensureSpace(roleLines.length * 31 + subLines.length * 29 + 18);
                if (period) {
                    ctx.font = `600 18px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#64748B';
                    ctx.textAlign = alignEnd;
                    ctx.fillText(period, endX, y + 3, dateColW - 12);
                }

                ctx.font = `700 22px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#0F172A';
                ctx.textAlign = alignStart;
                for (const line of roleLines) {
                    ctx.fillText(line, startX, y);
                    y += 31;
                }

                if (subLines.length > 0) {
                    ctx.font = `600 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = cv.template === 'modern' ? '#0F766E' : '#475569';
                    ctx.textAlign = alignStart;
                    for (const line of subLines) {
                        ctx.fillText(line, startX, y);
                        y += 29;
                    }
                }

                for (const bullet of cleanHighlights) {
                    const bLines = measureLines(`400 19px ${ARABIC_FONT_STACK}`, bullet, INNER_W - 28);
                    ensureSpace(bLines.length * 29 + 6);
                    ctx.font = `400 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#334155';
                    ctx.textAlign = alignStart;
                    ctx.fillText('•', startX, y);
                    const textX = isRtl ? startX - 20 : startX + 20;
                    bLines.forEach((line, idx) => {
                        ctx.fillText(line, textX, y + idx * 29);
                    });
                    y += bLines.length * 29 + 4;
                }
                y += 14;
            }
        }

        // --- Education ---
        const validEdu = cv.education.filter((e) => e.degree.trim() || e.institution.trim());
        if (validEdu.length > 0) {
            drawSectionHeader(labels.education, 70);
            for (const edu of validEdu) {
                const gradYear = edu.graduationYear.trim();
                const dateColW = gradYear ? 200 : 0;
                const degreeLines = measureLines(
                    `700 21px ${ARABIC_FONT_STACK}`,
                    edu.degree.trim() || edu.institution.trim(),
                    INNER_W - dateColW
                );
                const sub = [
                    edu.institution.trim(),
                    edu.gpa?.trim() ? `${labels.gpaPrefix} ${edu.gpa.trim()}` : '',
                ]
                    .filter(Boolean)
                    .join('  •  ');
                const subLines = sub ? measureLines(`500 19px ${ARABIC_FONT_STACK}`, sub, INNER_W) : [];

                ensureSpace(degreeLines.length * 30 + subLines.length * 29 + 12);
                if (gradYear) {
                    ctx.font = `600 18px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#64748B';
                    ctx.textAlign = alignEnd;
                    ctx.fillText(gradYear, endX, y + 3, dateColW - 12);
                }

                ctx.font = `700 21px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#0F172A';
                ctx.textAlign = alignStart;
                for (const line of degreeLines) {
                    ctx.fillText(line, startX, y);
                    y += 30;
                }

                if (subLines.length > 0) {
                    ctx.font = `500 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#475569';
                    ctx.textAlign = alignStart;
                    for (const line of subLines) {
                        ctx.fillText(line, startX, y);
                        y += 29;
                    }
                }
                y += 8;
            }
        }

        // --- Skills ---
        const validSkills = cv.skills.map((s) => s.trim()).filter(Boolean);
        if (validSkills.length > 0) {
            drawSectionHeader(labels.skills, 56);
            if (cv.template === 'modern') {
                ctx.font = `600 18px ${ARABIC_FONT_STACK}`;
                const chipH = 36;
                const gapX = 12;
                const gapY = 10;
                let cursorX = isRtl ? CANVAS_W - PAD_X : PAD_X;

                for (const skill of validSkills) {
                    const textW = ctx.measureText(skill).width;
                    const chipW = Math.min(INNER_W, Math.ceil(textW) + 28);
                    const overflows = isRtl ? cursorX - chipW < PAD_X : cursorX + chipW > CANVAS_W - PAD_X;
                    if (overflows) {
                        y += chipH + gapY;
                        ensureSpace(chipH + 12);
                        ctx.font = `600 18px ${ARABIC_FONT_STACK}`;
                        cursorX = isRtl ? CANVAS_W - PAD_X : PAD_X;
                    }
                    const drawX = isRtl ? cursorX - chipW : cursorX;
                    drawRoundedRect(ctx, drawX, y, chipW, chipH, 8);
                    ctx.fillStyle = '#F0FDFA';
                    ctx.fill();
                    ctx.strokeStyle = '#99F6E4';
                    ctx.lineWidth = 1.5;
                    ctx.stroke();

                    ctx.fillStyle = '#0F766E';
                    ctx.textAlign = 'center';
                    ctx.fillText(skill, drawX + chipW / 2, y + 7, chipW - 16);
                    cursorX = isRtl ? drawX - gapX : drawX + chipW + gapX;
                }
                y += chipH + 16;
            } else {
                const skillLines = measureLines(
                    `500 19px ${ARABIC_FONT_STACK}`,
                    validSkills.join('   •   '),
                    INNER_W
                );
                for (const line of skillLines) {
                    ensureSpace(30);
                    ctx.font = `500 19px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#1E293B';
                    ctx.textAlign = alignStart;
                    ctx.fillText(line, startX, y);
                    y += 30;
                }
                y += 10;
            }
        }

        // --- Courses & Certifications ---
        const validCerts = cv.certifications.filter((c) => c.name.trim());
        if (validCerts.length > 0) {
            drawSectionHeader(labels.certifications, 60);
            for (const cert of validCerts) {
                const text = [cert.name.trim(), cert.issuer.trim()].filter(Boolean).join(' — ');
                const certYear = cert.year.trim();
                const dateColW = certYear ? 180 : 0;
                const certLines = measureLines(
                    `600 19px ${ARABIC_FONT_STACK}`,
                    `•  ${text}`,
                    INNER_W - dateColW
                );
                ensureSpace(certLines.length * 30 + 8);
                if (certYear) {
                    ctx.font = `500 18px ${ARABIC_FONT_STACK}`;
                    ctx.fillStyle = '#64748B';
                    ctx.textAlign = alignEnd;
                    ctx.fillText(certYear, endX, y, dateColW - 12);
                }
                ctx.font = `600 19px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#1E293B';
                ctx.textAlign = alignStart;
                for (const line of certLines) {
                    ctx.fillText(line, startX, y);
                    y += 30;
                }
                y += 2;
            }
            y += 8;
        }

        // --- Languages ---
        const validLangs = cv.languages.map((l) => l.trim()).filter(Boolean);
        if (validLangs.length > 0) {
            drawSectionHeader(labels.languages, 40);
            const langLines = measureLines(`500 19px ${ARABIC_FONT_STACK}`, validLangs.join('   •   '), INNER_W);
            for (const line of langLines) {
                ensureSpace(30);
                ctx.font = `500 19px ${ARABIC_FONT_STACK}`;
                ctx.fillStyle = '#1E293B';
                ctx.textAlign = alignStart;
                ctx.fillText(line, startX, y);
                y += 30;
            }
        }

        // Lazy pdf-lib import — ZERO watermark / ZERO site branding on CV pages
        const { PDFDocument } = await import('pdf-lib');
        const pdfDoc = await PDFDocument.create();
        pdfDoc.setTitle(`${fullName} - CV`);
        pdfDoc.setAuthor(fullName);

        for (const p of pages) {
            const pngBytes = await canvasToPngBytes(p.canvas);
            const pngImg = await pdfDoc.embedPng(pngBytes);
            const page = pdfDoc.addPage([A4_WIDTH_PT, A4_HEIGHT_PT]);
            page.drawImage(pngImg, { x: 0, y: 0, width: A4_WIDTH_PT, height: A4_HEIGHT_PT });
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
