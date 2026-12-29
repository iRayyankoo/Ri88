import QRCode from 'qrcode';

export type QrErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';

export interface QrOptions {
    width?: number;
    margin?: number;
    errorCorrectionLevel?: QrErrorCorrectionLevel;
    dark?: string;
    light?: string;
}

function normalizeQrOptions(opts?: QrOptions) {
    return {
        width: opts?.width ?? 320,
        margin: opts?.margin ?? 2,
        errorCorrectionLevel: opts?.errorCorrectionLevel ?? 'M',
        color: {
            dark: opts?.dark ?? '#000000',
            light: opts?.light ?? '#ffffff',
        },
    };
}

function assertNonEmptyText(text: string): string {
    const value = text.trim();
    if (!value) {
        throw new Error('يجب إدخال نص أو رابط لتوليد رمز QR');
    }
    return value;
}

export async function generateQrDataUrl(text: string, opts?: QrOptions): Promise<string> {
    const value = assertNonEmptyText(text);
    return QRCode.toDataURL(value, normalizeQrOptions(opts));
}

export async function generateQrSvg(text: string, opts?: QrOptions): Promise<string> {
    const value = assertNonEmptyText(text);
    return QRCode.toString(value, { type: 'svg', ...normalizeQrOptions(opts) });
}

export async function renderQrToCanvas(
    canvas: HTMLCanvasElement,
    text: string,
    opts?: QrOptions
): Promise<void> {
    const value = assertNonEmptyText(text);
    await QRCode.toCanvas(canvas, value, normalizeQrOptions(opts));
}
