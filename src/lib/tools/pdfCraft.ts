import {
    PDFArray,
    PDFCheckBox,
    PDFDict,
    PDFDocument,
    PDFDropdown,
    PDFHexString,
    PDFName,
    PDFNumber,
    PDFOptionList,
    PDFRadioGroup,
    PDFRawStream,
    PDFRef,
    PDFStream,
    PDFString,
    PDFTextField,
    StandardFonts,
    decodePDFRawStream,
    degrees,
    rgb,
} from 'pdf-lib';

/* ============================================================================
 * TYPES
 * ============================================================================ */

export type PdfFormFieldType = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'optionlist';

export interface PdfFormFieldInfo {
    name: string;
    type: PdfFormFieldType;
    pageNumber: number;
    readOnly: boolean;
    multiline: boolean;
    maxLength?: number;
    options?: string[];
    value: string | boolean | string[];
}

export interface PdfFormInspectResult {
    pageCount: number;
    fields: PdfFormFieldInfo[];
    hasXfa: boolean;
}

export interface PdfFormFillOptions {
    flatten?: boolean;
    /**
     * Optional browser canvas renderer for non-WinAnsi (e.g. Arabic RTL) text values.
     * Receives the text and box dimensions in PDF points and returns PNG bytes to overlay.
     */
    renderUnicodeTextPng?: (
        text: string,
        widthPt: number,
        heightPt: number,
        multiline: boolean
    ) => Promise<Uint8Array | null>;
}

export interface PdfBookmarkItem {
    id: string;
    title: string;
    pageNumber: number;
    level: number;
}

export interface PdfBookmarkInspectResult {
    pageCount: number;
    bookmarks: PdfBookmarkItem[];
}

export interface PdfFontInfo {
    name: string;
    subtype: string;
    embedded: boolean;
    pages: number[];
}

export interface PdfAttachmentInfo {
    id: string;
    name: string;
    size: number;
    mimeType?: string;
    description?: string;
    bytes: Uint8Array;
    source: 'embedded-files' | 'annotation';
}

export interface PdfFontsAttachmentsResult {
    fonts: PdfFontInfo[];
    attachments: PdfAttachmentInfo[];
}

export interface OrganizedPageOp {
    kind: 'source' | 'blank';
    originalIndex?: number;
    rotationDelta?: number;
    blankWidth?: number;
    blankHeight?: number;
}

/* ============================================================================
 * INTERNAL HELPERS
 * ============================================================================ */

const WIN_ANSI_SAFE_RE = /^[\x09\x0A\x0D\x20-\x7E\xA0-\xFF]*$/;

export function isWinAnsiSafe(value: string): boolean {
    return WIN_ANSI_SAFE_RE.test(value);
}

function decodePdfTextValue(obj: unknown): string {
    if (obj instanceof PDFHexString || obj instanceof PDFString) {
        return obj.decodeText();
    }
    return '';
}

function encodePdfUnicodeHex(text: string): PDFHexString {
    // UTF-16BE with BOM (FEFF) supports full Arabic RTL & Unicode in PDF Outlines & Strings
    const bytes: number[] = [0xfe, 0xff];
    for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        bytes.push((code >> 8) & 0xff, code & 0xff);
    }
    const hex = bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('');
    return PDFHexString.of(hex);
}

function normalizeFontDisplayName(rawName: string): string {
    const clean = rawName.replace(/^\//, '');
    // Strip standard 6-letter subset prefix (e.g., ABCDEF+Cairo-Bold -> Cairo-Bold)
    const plusIdx = clean.indexOf('+');
    if (plusIdx === 6 && /^[A-Z]{6}\+/.test(clean)) {
        return clean.slice(7);
    }
    return clean;
}

function getStreamBytes(stream: PDFStream): Uint8Array {
    if (stream instanceof PDFRawStream) {
        try {
            return decodePDFRawStream(stream).decode();
        } catch {
            return stream.getContents();
        }
    }
    return stream.getContents();
}

function buildPageRefMap(doc: PDFDocument): Map<string, number> {
    const map = new Map<string, number>();
    const pages = doc.getPages();
    pages.forEach((page, idx) => {
        if (page.ref) {
            map.set(page.ref.toString(), idx + 1);
        }
    });
    return map;
}

function resolveFieldPageNumber(
    doc: PDFDocument,
    pageRefMap: Map<string, number>,
    widgetPageRef: PDFRef | undefined,
    widgetRef: PDFRef | undefined
): number {
    if (widgetPageRef) {
        const direct = pageRefMap.get(widgetPageRef.toString());
        if (direct) return direct;
    }
    if (widgetRef) {
        const pages = doc.getPages();
        const target = widgetRef.toString();
        for (let i = 0; i < pages.length; i++) {
            const annots = pages[i].node.Annots();
            if (!annots) continue;
            for (let j = 0; j < annots.size(); j++) {
                const ref = annots.get(j);
                if (ref instanceof PDFRef && ref.toString() === target) {
                    return i + 1;
                }
            }
        }
    }
    return 1;
}

/* ============================================================================
 * 1. INTERACTIVE PDF FORMS (AcroForms)
 * ============================================================================ */

export async function inspectPdfFormFields(bytes: Uint8Array): Promise<PdfFormInspectResult> {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const pageCount = doc.getPageCount();
    const form = doc.getForm();
    const hasXfa = form.hasXFA();
    const pageRefMap = buildPageRefMap(doc);

    const fields: PdfFormFieldInfo[] = [];

    for (const field of form.getFields()) {
        const name = field.getName();
        const readOnly = field.isReadOnly();
        const widgets = field.acroField.getWidgets();
        const firstWidget = widgets[0];
        const widgetPageRef = firstWidget?.P();
        const widgetRef = firstWidget ? doc.context.getObjectRef(firstWidget.dict) : undefined;
        const pageNumber = resolveFieldPageNumber(doc, pageRefMap, widgetPageRef, widgetRef);

        if (field instanceof PDFTextField) {
            let currentText = '';
            try {
                currentText = field.getText() ?? '';
            } catch {
                currentText = '';
            }
            fields.push({
                name,
                type: 'text',
                pageNumber,
                readOnly,
                multiline: field.isMultiline(),
                maxLength: field.getMaxLength(),
                value: currentText,
            });
        } else if (field instanceof PDFCheckBox) {
            let checked = false;
            try {
                checked = field.isChecked();
            } catch {
                checked = false;
            }
            fields.push({
                name,
                type: 'checkbox',
                pageNumber,
                readOnly,
                multiline: false,
                value: checked,
            });
        } else if (field instanceof PDFRadioGroup) {
            let selected = '';
            let options: string[] = [];
            try {
                options = field.getOptions();
                selected = field.getSelected() ?? '';
            } catch {
                options = [];
            }
            fields.push({
                name,
                type: 'radio',
                pageNumber,
                readOnly,
                multiline: false,
                options,
                value: selected,
            });
        } else if (field instanceof PDFDropdown) {
            let options: string[] = [];
            let selected: string[] = [];
            try {
                options = field.getOptions();
                selected = field.getSelected();
            } catch {
                options = [];
            }
            fields.push({
                name,
                type: 'dropdown',
                pageNumber,
                readOnly,
                multiline: false,
                options,
                value: field.isMultiselect() ? selected : (selected[0] ?? ''),
            });
        } else if (field instanceof PDFOptionList) {
            let options: string[] = [];
            let selected: string[] = [];
            try {
                options = field.getOptions();
                selected = field.getSelected();
            } catch {
                options = [];
            }
            fields.push({
                name,
                type: 'optionlist',
                pageNumber,
                readOnly,
                multiline: false,
                options,
                value: selected,
            });
        }
    }

    fields.sort((a, b) => a.pageNumber - b.pageNumber);
    return { pageCount, fields, hasXfa };
}

export async function fillPdfFormFields(
    bytes: Uint8Array,
    values: Record<string, string | boolean | string[]>,
    opts: PdfFormFillOptions = {}
): Promise<Uint8Array> {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const form = doc.getForm();
    const pageRefMap = buildPageRefMap(doc);
    const pages = doc.getPages();

    const pendingUnicodeOverlays: Array<{
        pageIndex: number;
        x: number;
        y: number;
        width: number;
        height: number;
        text: string;
        multiline: boolean;
    }> = [];

    for (const field of form.getFields()) {
        const name = field.getName();
        if (!(name in values)) continue;
        if (field.isReadOnly()) continue;

        const rawVal = values[name];

        if (field instanceof PDFTextField) {
            const strVal = typeof rawVal === 'string' ? rawVal : String(rawVal ?? '');
            const maxLen = field.getMaxLength();
            const clamped =
                typeof maxLen === 'number' && maxLen > 0 ? strVal.slice(0, maxLen) : strVal;

            if (isWinAnsiSafe(clamped)) {
                field.setText(clamped);
            } else {
                // Store Unicode text cleanly via canvas overlay on widget rects so Arabic RTL never throws WinAnsi errors
                const widgets = field.acroField.getWidgets();
                if (opts.renderUnicodeTextPng && widgets.length > 0) {
                    for (const widget of widgets) {
                        const rect = widget.getRectangle();
                        const widgetRef = doc.context.getObjectRef(widget.dict);
                        const pageNum = resolveFieldPageNumber(
                            doc,
                            pageRefMap,
                            widget.P(),
                            widgetRef
                        );
                        pendingUnicodeOverlays.push({
                            pageIndex: Math.max(0, Math.min(pages.length - 1, pageNum - 1)),
                            x: rect.x,
                            y: rect.y,
                            width: Math.max(20, rect.width),
                            height: Math.max(14, rect.height),
                            text: clamped,
                            multiline: field.isMultiline(),
                        });
                    }
                    field.setText('');
                } else {
                    // Pure headless fallback: write raw UTF-16BE /V directly on the AcroField dictionary
                    field.acroField.dict.set(PDFName.of('V'), encodePdfUnicodeHex(clamped));
                }
            }
        } else if (field instanceof PDFCheckBox) {
            if (Boolean(rawVal)) {
                field.check();
            } else {
                field.uncheck();
            }
        } else if (field instanceof PDFRadioGroup) {
            const strVal = typeof rawVal === 'string' ? rawVal : '';
            if (strVal && field.getOptions().includes(strVal)) {
                field.select(strVal);
            } else if (!strVal) {
                field.clear();
            }
        } else if (field instanceof PDFDropdown) {
            const options = field.getOptions();
            const selectedArr = Array.isArray(rawVal)
                ? rawVal.filter((v) => options.includes(v))
                : typeof rawVal === 'string' && rawVal && options.includes(rawVal)
                  ? [rawVal]
                  : [];
            if (selectedArr.length > 0) {
                field.select(selectedArr);
            } else {
                field.clear();
            }
        } else if (field instanceof PDFOptionList) {
            const options = field.getOptions();
            const selectedArr = Array.isArray(rawVal)
                ? rawVal.filter((v) => options.includes(v))
                : typeof rawVal === 'string' && rawVal && options.includes(rawVal)
                  ? [rawVal]
                  : [];
            if (selectedArr.length > 0) {
                field.select(selectedArr);
            } else {
                field.clear();
            }
        }
    }

    if (opts.flatten) {
        try {
            form.flatten();
        } catch {
            // Some malformed external forms may have missing widget appearances; continue safely
        }
    }

    if (opts.renderUnicodeTextPng && pendingUnicodeOverlays.length > 0) {
        for (const overlay of pendingUnicodeOverlays) {
            const pngBytes = await opts.renderUnicodeTextPng(
                overlay.text,
                overlay.width,
                overlay.height,
                overlay.multiline
            );
            if (!pngBytes || pngBytes.byteLength === 0) continue;
            const img = await doc.embedPng(pngBytes);
            const page = pages[overlay.pageIndex];
            if (page) {
                page.drawImage(img, {
                    x: overlay.x,
                    y: overlay.y,
                    width: overlay.width,
                    height: overlay.height,
                });
            }
        }
    }

    return doc.save({ useObjectStreams: true });
}

/**
 * Generates a realistic 1-page interactive AcroForm PDF for instant one-click testing.
 */
export async function createSampleInteractiveFormPdf(): Promise<Uint8Array> {
    const doc = await PDFDocument.create();
    const page = doc.addPage([595.28, 841.89]); // A4
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);
    const form = doc.getForm();

    page.drawRectangle({
        x: 40,
        y: 745,
        width: 515,
        height: 55,
        color: rgb(0.08, 0.25, 0.45),
    });
    page.drawText('Ri88 Official Interactive Form (AcroForm Sample)', {
        x: 60,
        y: 767,
        size: 16,
        font: boldFont,
        color: rgb(1, 1, 1),
    });

    const drawFieldLabel = (label: string, y: number) => {
        page.drawText(label, { x: 50, y, size: 11, font: boldFont, color: rgb(0.15, 0.2, 0.28) });
    };

    drawFieldLabel('Full Name / Applicant Name:', 705);
    const fullName = form.createTextField('applicant_name');
    fullName.setText('');
    fullName.addToPage(page, { x: 50, y: 672, width: 495, height: 26 });

    drawFieldLabel('Reference / Employee ID:', 642);
    const refId = form.createTextField('reference_id');
    refId.setText('RI88-2027-001');
    refId.addToPage(page, { x: 50, y: 609, width: 230, height: 26 });

    drawFieldLabel('Department:', 642);
    page.drawText('Department:', { x: 310, y: 642, size: 11, font: boldFont, color: rgb(0.15, 0.2, 0.28) });
    const dept = form.createDropdown('department');
    dept.addOptions(['Operations', 'Finance', 'Human Resources', 'Engineering', 'Legal']);
    dept.select('Operations');
    dept.addToPage(page, { x: 310, y: 609, width: 235, height: 26 });

    drawFieldLabel('Request Priority (Radio):', 572);
    const priority = form.createRadioGroup('priority');
    priority.addOptionToPage('Standard', page, { x: 50, y: 545, width: 16, height: 16 });
    page.drawText('Standard', { x: 74, y: 549, size: 10, font, color: rgb(0.2, 0.2, 0.25) });
    priority.addOptionToPage('Urgent', page, { x: 165, y: 545, width: 16, height: 16 });
    page.drawText('Urgent', { x: 189, y: 549, size: 10, font, color: rgb(0.2, 0.2, 0.25) });
    priority.select('Standard');

    const agree = form.createCheckBox('confirm_accuracy');
    agree.addToPage(page, { x: 50, y: 500, width: 16, height: 16 });
    page.drawText('I confirm that the provided information is accurate and complete.', {
        x: 74,
        y: 504,
        size: 10,
        font,
        color: rgb(0.2, 0.2, 0.25),
    });

    drawFieldLabel('Additional Notes:', 460);
    const notes = form.createTextField('notes');
    notes.enableMultiline();
    notes.addToPage(page, { x: 50, y: 365, width: 495, height: 86 });

    return doc.save();
}

/* ============================================================================
 * 2. PDF BOOKMARKS / OUTLINE EDITOR
 * ============================================================================ */

function resolveDestPageNumber(
    doc: PDFDocument,
    destObj: unknown,
    pageRefMap: Map<string, number>
): number {
    const resolved = destObj instanceof PDFRef ? doc.context.lookup(destObj) : destObj;
    if (resolved instanceof PDFArray && resolved.size() > 0) {
        const first = resolved.get(0);
        if (first instanceof PDFRef) {
            return pageRefMap.get(first.toString()) ?? 1;
        }
        if (first instanceof PDFNumber) {
            const num = first.asNumber() + 1;
            return Math.max(1, Math.min(doc.getPageCount(), num));
        }
    }
    return 1;
}

export async function inspectPdfBookmarks(bytes: Uint8Array): Promise<PdfBookmarkInspectResult> {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const pageCount = doc.getPageCount();
    const pageRefMap = buildPageRefMap(doc);
    const bookmarks: PdfBookmarkItem[] = [];

    const outlinesRef = doc.catalog.get(PDFName.of('Outlines'));
    const outlinesDict = outlinesRef ? doc.context.lookup(outlinesRef) : undefined;
    if (!(outlinesDict instanceof PDFDict)) {
        return { pageCount, bookmarks };
    }

    const visited = new Set<string>();
    const MAX_ITEMS = 500;

    const walkLevel = (firstRef: unknown, level: number) => {
        let currentRef = firstRef;
        while (currentRef && bookmarks.length < MAX_ITEMS) {
            const key = currentRef instanceof PDFRef ? currentRef.toString() : '';
            if (key) {
                if (visited.has(key)) break;
                visited.add(key);
            }
            const node = currentRef instanceof PDFRef ? doc.context.lookup(currentRef) : currentRef;
            if (!(node instanceof PDFDict)) break;

            const titleObj = node.lookup(PDFName.of('Title'));
            const title = decodePdfTextValue(titleObj).trim() || 'بدون عنوان';

            let pageNumber = 1;
            const dest = node.get(PDFName.of('Dest'));
            if (dest) {
                pageNumber = resolveDestPageNumber(doc, dest, pageRefMap);
            } else {
                const action = node.lookup(PDFName.of('A'));
                if (action instanceof PDFDict) {
                    const actionDest = action.get(PDFName.of('D'));
                    if (actionDest) {
                        pageNumber = resolveDestPageNumber(doc, actionDest, pageRefMap);
                    }
                }
            }

            bookmarks.push({
                id: `bm-${bookmarks.length + 1}`,
                title,
                pageNumber: Math.max(1, Math.min(pageCount, pageNumber)),
                level: Math.max(0, Math.min(2, level)),
            });

            const childFirst = node.get(PDFName.of('First'));
            if (childFirst) {
                walkLevel(childFirst, Math.min(2, level + 1));
            }

            currentRef = node.get(PDFName.of('Next'));
        }
    };

    walkLevel(outlinesDict.get(PDFName.of('First')), 0);
    return { pageCount, bookmarks };
}

interface OutlineTreeNode {
    title: string;
    pageNumber: number;
    children: OutlineTreeNode[];
}

function buildOutlineTree(items: PdfBookmarkItem[], pageCount: number): OutlineTreeNode[] {
    const roots: OutlineTreeNode[] = [];
    const stack: Array<{ level: number; node: OutlineTreeNode }> = [];

    for (const raw of items) {
        const title = raw.title.trim();
        if (!title) continue;
        const level = Math.max(0, Math.min(2, Math.floor(raw.level || 0)));
        const pageNumber = Math.max(1, Math.min(pageCount, Math.floor(raw.pageNumber || 1)));
        const node: OutlineTreeNode = { title, pageNumber, children: [] };

        while (stack.length > 0 && stack[stack.length - 1].level >= level) {
            stack.pop();
        }
        if (stack.length === 0) {
            roots.push(node);
        } else {
            stack[stack.length - 1].node.children.push(node);
        }
        stack.push({ level, node });
    }

    return roots;
}

export async function savePdfBookmarks(
    bytes: Uint8Array,
    items: PdfBookmarkItem[]
): Promise<Uint8Array> {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const pages = doc.getPages();
    const pageCount = pages.length;

    const tree = buildOutlineTree(items, pageCount);
    if (tree.length === 0) {
        doc.catalog.delete(PDFName.of('Outlines'));
        return doc.save({ useObjectStreams: true });
    }

    const outlinesDict = doc.context.obj({ Type: PDFName.of('Outlines') });
    const outlinesRef = doc.context.register(outlinesDict);

    const buildLevelRefs = (
        nodes: OutlineTreeNode[],
        parentRef: PDFRef
    ): { first: PDFRef; last: PDFRef; totalVisible: number } => {
        const refs: PDFRef[] = [];
        const dicts: PDFDict[] = [];
        let totalVisible = 0;

        for (const node of nodes) {
            const page = pages[Math.max(0, Math.min(pageCount - 1, node.pageNumber - 1))];
            const destArray = doc.context.obj([page.ref, PDFName.of('Fit')]);
            const itemDict = doc.context.obj({
                Title: encodePdfUnicodeHex(node.title),
                Parent: parentRef,
                Dest: destArray,
            });
            const itemRef = doc.context.register(itemDict);
            refs.push(itemRef);
            dicts.push(itemDict);
            totalVisible += 1;

            if (node.children.length > 0) {
                const sub = buildLevelRefs(node.children, itemRef);
                itemDict.set(PDFName.of('First'), sub.first);
                itemDict.set(PDFName.of('Last'), sub.last);
                itemDict.set(PDFName.of('Count'), PDFNumber.of(sub.totalVisible));
                totalVisible += sub.totalVisible;
            }
        }

        for (let i = 0; i < dicts.length; i++) {
            if (i > 0) dicts[i].set(PDFName.of('Prev'), refs[i - 1]);
            if (i < dicts.length - 1) dicts[i].set(PDFName.of('Next'), refs[i + 1]);
        }

        return {
            first: refs[0],
            last: refs[refs.length - 1],
            totalVisible,
        };
    };

    const top = buildLevelRefs(tree, outlinesRef);
    outlinesDict.set(PDFName.of('First'), top.first);
    outlinesDict.set(PDFName.of('Last'), top.last);
    outlinesDict.set(PDFName.of('Count'), PDFNumber.of(top.totalVisible));

    doc.catalog.set(PDFName.of('Outlines'), outlinesRef);
    doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));

    return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 3. PDF FONTS & EMBEDDED ATTACHMENTS INSPECTOR
 * ============================================================================ */

function isFontDictEmbedded(doc: PDFDocument, fontDict: PDFDict): boolean {
    const checkDescriptor = (descObj: unknown): boolean => {
        const desc = descObj instanceof PDFRef ? doc.context.lookup(descObj) : descObj;
        if (!(desc instanceof PDFDict)) return false;
        return Boolean(
            desc.get(PDFName.of('FontFile')) ||
                desc.get(PDFName.of('FontFile2')) ||
                desc.get(PDFName.of('FontFile3'))
        );
    };

    if (checkDescriptor(fontDict.get(PDFName.of('FontDescriptor')))) {
        return true;
    }

    const descendants = fontDict.lookup(PDFName.of('DescendantFonts'));
    if (descendants instanceof PDFArray) {
        for (let i = 0; i < descendants.size(); i++) {
            const descFont = descendants.lookup(i);
            if (
                descFont instanceof PDFDict &&
                checkDescriptor(descFont.get(PDFName.of('FontDescriptor')))
            ) {
                return true;
            }
        }
    }

    return false;
}

function extractFileSpecAttachment(
    doc: PDFDocument,
    fileSpecObj: unknown,
    fallbackName: string,
    source: 'embedded-files' | 'annotation',
    index: number
): PdfAttachmentInfo | null {
    const fileSpec = fileSpecObj instanceof PDFRef ? doc.context.lookup(fileSpecObj) : fileSpecObj;
    if (!(fileSpec instanceof PDFDict)) return null;

    const uf = decodePdfTextValue(fileSpec.lookup(PDFName.of('UF')));
    const f = decodePdfTextValue(fileSpec.lookup(PDFName.of('F')));
    const name = (uf || f || fallbackName || `attachment-${index + 1}`).trim();
    const description = decodePdfTextValue(fileSpec.lookup(PDFName.of('Desc'))).trim() || undefined;

    const ef = fileSpec.lookup(PDFName.of('EF'));
    if (!(ef instanceof PDFDict)) return null;

    const streamObj = ef.lookup(PDFName.of('UF')) ?? ef.lookup(PDFName.of('F'));
    if (!(streamObj instanceof PDFStream)) return null;

    const bytes = getStreamBytes(streamObj);
    const subtype = streamObj.dict.get(PDFName.of('Subtype'));
    const mimeType =
        subtype instanceof PDFName ? decodeURIComponent(subtype.decodeText()) : undefined;

    return {
        id: `att-${source}-${index}`,
        name,
        size: bytes.byteLength,
        mimeType,
        description,
        bytes,
        source,
    };
}

export async function inspectPdfFontsAndAttachments(
    bytes: Uint8Array
): Promise<PdfFontsAttachmentsResult> {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const pages = doc.getPages();

    // 1) Fonts across all pages
    const fontMap = new Map<
        string,
        { name: string; subtype: string; embedded: boolean; pages: Set<number> }
    >();

    pages.forEach((page, pageIdx) => {
        const resources = page.node.Resources();
        if (!resources) return;
        const fontsDict = resources.lookup(PDFName.of('Font'));
        if (!(fontsDict instanceof PDFDict)) return;

        for (const [, val] of fontsDict.entries()) {
            const fontDict = val instanceof PDFRef ? doc.context.lookup(val) : val;
            if (!(fontDict instanceof PDFDict)) continue;

            const baseFontObj = fontDict.get(PDFName.of('BaseFont'));
            const subtypeObj = fontDict.get(PDFName.of('Subtype'));
            const rawName =
                baseFontObj instanceof PDFName ? baseFontObj.decodeText() : 'UnknownFont';
            const displayName = normalizeFontDisplayName(rawName);
            const subtype =
                subtypeObj instanceof PDFName ? subtypeObj.decodeText() : 'Unknown';
            const embedded = isFontDictEmbedded(doc, fontDict);

            const key = `${displayName}::${subtype}`;
            const existing = fontMap.get(key);
            if (existing) {
                existing.embedded = existing.embedded || embedded;
                existing.pages.add(pageIdx + 1);
            } else {
                fontMap.set(key, {
                    name: displayName,
                    subtype,
                    embedded,
                    pages: new Set([pageIdx + 1]),
                });
            }
        }
    });

    const fonts: PdfFontInfo[] = Array.from(fontMap.values())
        .map((f) => ({
            name: f.name,
            subtype: f.subtype,
            embedded: f.embedded,
            pages: Array.from(f.pages).sort((a, b) => a - b),
        }))
        .sort((a, b) => a.name.localeCompare(b.name));

    // 2) Embedded attachments (Catalog /Names -> /EmbeddedFiles + Page /FileAttachment annotations)
    const attachments: PdfAttachmentInfo[] = [];

    const namesDict = doc.catalog.lookup(PDFName.of('Names'));
    if (namesDict instanceof PDFDict) {
        const embeddedFilesTree = namesDict.lookup(PDFName.of('EmbeddedFiles'));
        const visitedTrees = new Set<string>();

        const walkNameTree = (treeObj: unknown) => {
            const key = treeObj instanceof PDFRef ? treeObj.toString() : '';
            if (key) {
                if (visitedTrees.has(key)) return;
                visitedTrees.add(key);
            }
            const tree = treeObj instanceof PDFRef ? doc.context.lookup(treeObj) : treeObj;
            if (!(tree instanceof PDFDict)) return;

            const namesArr = tree.lookup(PDFName.of('Names'));
            if (namesArr instanceof PDFArray) {
                for (let i = 0; i + 1 < namesArr.size(); i += 2) {
                    const entryName = decodePdfTextValue(namesArr.lookup(i));
                    const fileSpec = namesArr.get(i + 1);
                    const extracted = extractFileSpecAttachment(
                        doc,
                        fileSpec,
                        entryName,
                        'embedded-files',
                        attachments.length
                    );
                    if (extracted) attachments.push(extracted);
                }
            }

            const kids = tree.lookup(PDFName.of('Kids'));
            if (kids instanceof PDFArray) {
                for (let i = 0; i < kids.size(); i++) {
                    walkNameTree(kids.get(i));
                }
            }
        };

        if (embeddedFilesTree) walkNameTree(embeddedFilesTree);
    }

    for (const page of pages) {
        const annots = page.node.Annots();
        if (!annots) continue;
        for (let i = 0; i < annots.size(); i++) {
            const annot = annots.lookup(i);
            if (!(annot instanceof PDFDict)) continue;
            const subtype = annot.get(PDFName.of('Subtype'));
            if (subtype instanceof PDFName && subtype.decodeText() === 'FileAttachment') {
                const fsObj = annot.get(PDFName.of('FS'));
                const extracted = extractFileSpecAttachment(
                    doc,
                    fsObj,
                    `page-attachment-${attachments.length + 1}`,
                    'annotation',
                    attachments.length
                );
                if (extracted) attachments.push(extracted);
            }
        }
    }

    return { fonts, attachments };
}

export async function stripPdfAttachments(bytes: Uint8Array): Promise<Uint8Array> {
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });

    const namesDict = doc.catalog.lookup(PDFName.of('Names'));
    if (namesDict instanceof PDFDict) {
        namesDict.delete(PDFName.of('EmbeddedFiles'));
    }
    doc.catalog.delete(PDFName.of('AF'));

    for (const page of doc.getPages()) {
        const annots = page.node.Annots();
        if (!annots) continue;
        for (let i = annots.size() - 1; i >= 0; i--) {
            const annot = annots.lookup(i);
            if (!(annot instanceof PDFDict)) continue;
            const subtype = annot.get(PDFName.of('Subtype'));
            if (subtype instanceof PDFName && subtype.decodeText() === 'FileAttachment') {
                annots.remove(i);
            }
        }
    }

    return doc.save({ useObjectStreams: true });
}

/* ============================================================================
 * 4. ENHANCED ORGANIZER BUILDER (Supports Reorder + Delete + Rotate + Blank Pages)
 * ============================================================================ */

export async function buildOrganizedPdf(
    sourceBytes: Uint8Array,
    ops: OrganizedPageOp[]
): Promise<Uint8Array> {
    if (ops.length === 0) {
        throw new Error('يجب الإبقاء على صفحة واحدة على الأقل في المستند');
    }
    const srcDoc = await PDFDocument.load(sourceBytes, { updateMetadata: false });
    const srcCount = srcDoc.getPageCount();
    const outDoc = await PDFDocument.create();

    for (const op of ops) {
        if (op.kind === 'blank') {
            const w = op.blankWidth && op.blankWidth > 0 ? op.blankWidth : 595.28;
            const h = op.blankHeight && op.blankHeight > 0 ? op.blankHeight : 841.89;
            outDoc.addPage([w, h]);
            continue;
        }
        const idx = op.originalIndex ?? -1;
        if (idx < 0 || idx >= srcCount) continue;
        const [copied] = await outDoc.copyPages(srcDoc, [idx]);
        if (op.rotationDelta && op.rotationDelta !== 0) {
            const currentRot = copied.getRotation().angle;
            copied.setRotation(degrees((((currentRot + op.rotationDelta) % 360) + 360) % 360));
        }
        outDoc.addPage(copied);
    }

    if (outDoc.getPageCount() === 0) {
        throw new Error('لم يتم تحديد صفحات صالحة للحفظ');
    }

    return outDoc.save({ useObjectStreams: true });
}
