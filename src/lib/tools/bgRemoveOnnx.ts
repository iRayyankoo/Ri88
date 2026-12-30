"use client";

import {
    U2NET_INPUT_SIZE,
    postprocessU2NetMask,
    preprocessU2NetInput,
} from './bgRemove';

/**
 * Self-hosted asset URLs for local single-threaded ONNX background removal.
 * Zero COOP/COEP headers, zero SharedArrayBuffer, zero external network requests.
 */
export const BG_REMOVE_ASSET_BASE = '/bg-remove';
export const BG_REMOVE_MODEL_URL = '/bg-remove/u2netp.onnx';
export const BG_REMOVE_WASM_URL = '/bg-remove/ort-wasm-simd-threaded.wasm';

export const BG_REMOVE_WASM_CONFIG = {
    numThreads: 1,
    proxy: false,
    simd: true,
} as const;

export interface BgRemoveAiProgress {
    stage: 'loading-runtime' | 'downloading-model' | 'initializing' | 'inferring' | 'postprocessing';
    progress: number; // 0..1
    statusAr: string;
}

export interface BgRemoveAiOptions {
    signal?: AbortSignal;
    onProgress?: (p: BgRemoveAiProgress) => void;
    featherRadius?: number;
}

type OrtWasmModule = typeof import('onnxruntime-web/wasm');
type OrtSession = import('onnxruntime-web/wasm').InferenceSession;

let cachedOrt: OrtWasmModule | null = null;
let cachedSession: OrtSession | null = null;
let pendingInit: Promise<OrtSession> | null = null;

/**
 * Standard minimal valid WebAssembly SIMD binary probe (v128.const module).
 */
const WASM_SIMD_PROBE = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
    0x03, 0x02, 0x01, 0x00,
    0x0a, 0x16, 0x01, 0x14, 0x00, 0xfd, 0x0c,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x0b,
]);

export function supportsWasmSimd(): boolean {
    if (typeof WebAssembly === 'undefined' || typeof WebAssembly.validate !== 'function') {
        return false;
    }
    try {
        return WebAssembly.validate(WASM_SIMD_PROBE);
    } catch {
        return false;
    }
}

export function isBgRemoveModelReady(): boolean {
    return cachedSession !== null;
}

export async function disposeBgRemoveSession(): Promise<void> {
    const session = cachedSession;
    cachedSession = null;
    pendingInit = null;
    if (session && typeof session.release === 'function') {
        try {
            await session.release();
        } catch {
            // Safe cleanup ignore
        }
    }
}

function createAbortError(): Error {
    const abortErr = new Error('تم إلغاء عملية عزل الخلفية');
    abortErr.name = 'AbortError';
    return abortErr;
}

function throwIfAborted(signal?: AbortSignal): void {
    if (signal?.aborted) {
        throw createAbortError();
    }
}

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return promise;
    if (signal.aborted) {
        return Promise.reject(createAbortError());
    }
    return new Promise<T>((resolve, reject) => {
        const onAbort = () => reject(createAbortError());
        signal.addEventListener('abort', onAbort, { once: true });
        promise.then(
            (val) => {
                signal.removeEventListener('abort', onAbort);
                resolve(val);
            },
            (err) => {
                signal.removeEventListener('abort', onAbort);
                reject(err);
            }
        );
    });
}

function normalizeAiError(err: unknown): Error {
    if (err instanceof Error && err.name === 'AbortError') {
        const abortErr = new Error('تم إلغاء عملية عزل الخلفية');
        abortErr.name = 'AbortError';
        return abortErr;
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (/abort/i.test(msg)) {
        const abortErr = new Error('تم إلغاء عملية عزل الخلفية');
        abortErr.name = 'AbortError';
        return abortErr;
    }
    if (/simd|webassembly/i.test(msg)) {
        return new Error(
            'متصفحك لا يدعم WebAssembly SIMD — يمكنك استخدام «الوضع الفوري (العصا السحرية / إزالة اللون)» بنجاح'
        );
    }
    if (/memory|oom|allocation|rangeerror/i.test(msg)) {
        return new Error(
            'ذاكرة الجهاز غير كافية لتشغيل النموذج — جرّب صورة أصغر أو استخدم الوضع الفوري'
        );
    }
    if (/fetch|network|404|html|model|asset/i.test(msg)) {
        return new Error(
            'تعذر تحميل ملفات الذكاء الاصطناعي المحلية — تأكد من الاتصال وحاول مجدداً أو استخدم الوضع الفوري'
        );
    }
    return new Error(
        'حدث خطأ أثناء تشغيل محرك الذكاء الاصطناعي المحلي — يمكنك المحاولة مجدداً أو استخدام الوضع الفوري'
    );
}

async function fetchModelBytesWithProgress(
    signal?: AbortSignal,
    onProgress?: (p: BgRemoveAiProgress) => void
): Promise<Uint8Array> {
    const res = await fetch(BG_REMOVE_MODEL_URL, {
        credentials: 'same-origin',
        signal,
    });
    if (!res.ok) {
        throw new Error(`Model fetch failed with HTTP ${res.status}`);
    }
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.toLowerCase().includes('text/html')) {
        throw new Error('Unexpected HTML response instead of ONNX model asset');
    }

    const totalBytes = Number(res.headers.get('content-length') ?? '0');
    if (!res.body || typeof res.body.getReader !== 'function') {
        const buf = await res.arrayBuffer();
        throwIfAborted(signal);
        onProgress?.({
            stage: 'downloading-model',
            progress: 0.65,
            statusAr: 'تم تحميل نموذج العزل المحلي بنجاح',
        });
        return new Uint8Array(buf);
    }

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;

    try {
        while (true) {
            throwIfAborted(signal);
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
                chunks.push(value);
                received += value.byteLength;
                const ratio = totalBytes > 0 ? Math.min(1, received / totalBytes) : 0.5;
                onProgress?.({
                    stage: 'downloading-model',
                    progress: 0.15 + ratio * 0.5,
                    statusAr:
                        totalBytes > 0
                            ? `جاري تحميل نموذج العزل المحلي (${Math.round(ratio * 100)}%)...`
                            : 'جاري تحميل نموذج العزل المحلي...',
                });
            }
        }
    } finally {
        reader.releaseLock();
    }

    const combined = new Uint8Array(received);
    let offset = 0;
    for (let i = 0; i < chunks.length; i++) {
        combined.set(chunks[i], offset);
        offset += chunks[i].byteLength;
    }
    return combined;
}

async function getOrCreateSession(
    signal?: AbortSignal,
    onProgress?: (p: BgRemoveAiProgress) => void
): Promise<{ ort: OrtWasmModule; session: OrtSession }> {
    throwIfAborted(signal);

    if (cachedOrt && cachedSession) {
        onProgress?.({
            stage: 'initializing',
            progress: 0.72,
            statusAr: 'النموذج جاهز بالذاكرة — تشغيل فوري...',
        });
        return { ort: cachedOrt, session: cachedSession };
    }

    onProgress?.({
        stage: 'loading-runtime',
        progress: 0.08,
        statusAr: 'جاري تهيئة محرك WebAssembly المحلي...',
    });

    const ort = cachedOrt ?? (cachedOrt = await import('onnxruntime-web/wasm'));
    throwIfAborted(signal);

    // Strictly single-threaded same-origin embedded-factory fast path (zero COOP/COEP)
    ort.env.wasm.numThreads = BG_REMOVE_WASM_CONFIG.numThreads;
    ort.env.wasm.proxy = BG_REMOVE_WASM_CONFIG.proxy;
    ort.env.wasm.simd = BG_REMOVE_WASM_CONFIG.simd;
    ort.env.wasm.wasmPaths = {
        wasm: new URL(BG_REMOVE_WASM_URL, window.location.origin).href,
    };

    if (!pendingInit) {
        pendingInit = (async () => {
            onProgress?.({
                stage: 'downloading-model',
                progress: 0.15,
                statusAr: 'جاري تحميل نموذج العزل المحلي (~4.5 MB)...',
            });

            const modelBytes = await fetchModelBytesWithProgress(undefined, onProgress);

            onProgress?.({
                stage: 'initializing',
                progress: 0.7,
                statusAr: 'جاري تجهيز جلسة الذكاء الاصطناعي داخل المتصفح...',
            });

            const session = await ort.InferenceSession.create(modelBytes, {
                executionProviders: ['wasm'],
                graphOptimizationLevel: 'all',
                enableCpuMemArena: true,
                enableMemPattern: true,
            });
            cachedSession = session;
            return session;
        })().catch((err) => {
            pendingInit = null;
            throw err;
        });
    }

    const session = await raceWithAbort(pendingInit, signal);
    throwIfAborted(signal);
    return { ort, session };
}

/**
 * Runs U2-Net-P salient object segmentation locally inside the browser using self-hosted ONNX WASM.
 * Lazily imports onnxruntime-web/wasm ONLY when called.
 */
export async function runAiBackgroundRemoval(
    rgba: Uint8ClampedArray,
    width: number,
    height: number,
    options?: BgRemoveAiOptions
): Promise<Uint8ClampedArray> {
    if (typeof window === 'undefined') {
        throw new Error('إزالة الخلفية بالذكاء الاصطناعي متاحة داخل المتصفح فقط');
    }

    const { signal, onProgress, featherRadius } = options ?? {};

    if (!supportsWasmSimd()) {
        throw new Error(
            'متصفحك لا يدعم WebAssembly SIMD — يمكنك استخدام «الوضع الفوري (العصا السحرية / إزالة اللون)» بنجاح'
        );
    }

    try {
        const { ort, session } = await getOrCreateSession(signal, onProgress);
        throwIfAborted(signal);

        onProgress?.({
            stage: 'inferring',
            progress: 0.8,
            statusAr: 'جاري تحليل الصورة وعزل العنصر الرئيسي...',
        });

        const inputFloat32 = preprocessU2NetInput(rgba, width, height, U2NET_INPUT_SIZE);
        const inputName = session.inputNames[0];
        const outputName = session.outputNames[0];
        if (!inputName || !outputName) {
            throw new Error('Invalid ONNX model input/output signature');
        }

        const inputTensor = new ort.Tensor('float32', inputFloat32, [
            1,
            3,
            U2NET_INPUT_SIZE,
            U2NET_INPUT_SIZE,
        ]);
        let outputTensor: import('onnxruntime-web/wasm').Tensor | null = null;

        try {
            const results = await session.run({ [inputName]: inputTensor }, [outputName]);
            throwIfAborted(signal);
            outputTensor = results[outputName] ?? null;
            if (!outputTensor || !(outputTensor.data instanceof Float32Array)) {
                throw new Error('Unexpected ONNX output tensor type');
            }

            onProgress?.({
                stage: 'postprocessing',
                progress: 0.93,
                statusAr: 'جاري تحسين الحواف وإنتاج قناع الشفافية...',
            });

            const dims = outputTensor.dims;
            const outH = dims.length >= 2 ? Number(dims[dims.length - 2]) : U2NET_INPUT_SIZE;
            const outW = dims.length >= 1 ? Number(dims[dims.length - 1]) : U2NET_INPUT_SIZE;
            const mask = postprocessU2NetMask(
                outputTensor.data,
                outW > 0 ? outW : U2NET_INPUT_SIZE,
                outH > 0 ? outH : U2NET_INPUT_SIZE,
                width,
                height,
                { featherRadius: featherRadius ?? 0 }
            );

            onProgress?.({
                stage: 'postprocessing',
                progress: 1,
                statusAr: 'تم عزل الخلفية بنجاح',
            });

            return mask;
        } finally {
            inputTensor.dispose();
            outputTensor?.dispose();
        }
    } catch (err) {
        throw normalizeAiError(err);
    }
}
