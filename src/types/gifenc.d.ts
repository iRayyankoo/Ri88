declare module 'gifenc' {
    export type GifPaletteColor = [number, number, number] | [number, number, number, number];
    export type GifPalette = GifPaletteColor[];
    export type GifQuantizeFormat = 'rgb565' | 'rgb444' | 'rgba4444';

    export interface GifQuantizeOptions {
        format?: GifQuantizeFormat;
        oneBitAlpha?: boolean | number;
        clearAlpha?: boolean;
        clearAlphaThreshold?: number;
        clearAlphaColor?: number;
    }

    export interface GifEncoderOptions {
        initialCapacity?: number;
        auto?: boolean;
    }

    export interface GifWriteFrameOptions {
        palette?: GifPalette | null;
        first?: boolean;
        transparent?: boolean;
        transparentIndex?: number;
        /** Frame delay in milliseconds (gifenc internally divides by 10 for GIF centiseconds). */
        delay?: number;
        /** Loop count: 0 = loop forever, -1 = play once, >0 = repeat count. */
        repeat?: number;
        colorDepth?: number;
        dispose?: number;
    }

    export interface GifEncoderInstance {
        reset(): void;
        finish(): void;
        bytes(): Uint8Array;
        bytesView(): Uint8Array;
        writeHeader(): void;
        writeFrame(
            index: Uint8Array,
            width: number,
            height: number,
            opts?: GifWriteFrameOptions
        ): void;
    }

    export function GIFEncoder(opts?: GifEncoderOptions): GifEncoderInstance;

    export function quantize(
        rgba: Uint8Array | Uint8ClampedArray,
        maxColors: number,
        opts?: GifQuantizeOptions
    ): GifPalette;

    export function applyPalette(
        rgba: Uint8Array | Uint8ClampedArray,
        palette: GifPalette,
        format?: GifQuantizeFormat
    ): Uint8Array;

    export function nearestColorIndex(palette: GifPalette, pixel: number[]): number;

    const gifencDefault: typeof GIFEncoder & {
        GIFEncoder?: typeof GIFEncoder;
        quantize?: typeof quantize;
        applyPalette?: typeof applyPalette;
        nearestColorIndex?: typeof nearestColorIndex;
    };

    export default gifencDefault;
}
