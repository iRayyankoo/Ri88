"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

export interface PdfPipelineFile {
    bytes: Uint8Array;
    filename: string;
    pageCount?: number;
    sourceToolId: string;
    createdAt: number;
}

export interface PdfPipelineContextValue {
    stagedFile: PdfPipelineFile | null;
    stageFile: (file: Omit<PdfPipelineFile, 'createdAt'>) => void;
    clearFile: () => void;
}

const NOOP_PIPELINE_VALUE: PdfPipelineContextValue = {
    stagedFile: null,
    stageFile: () => {},
    clearFile: () => {},
};

const PdfPipelineContext = createContext<PdfPipelineContextValue | null>(null);

export function PdfPipelineProvider({ children }: { children: React.ReactNode }) {
    const [stagedFile, setStagedFile] = useState<PdfPipelineFile | null>(null);
    const lastTimestampRef = useRef<number>(0);

    const stageFile = useCallback((file: Omit<PdfPipelineFile, 'createdAt'>) => {
        const now = Date.now();
        const createdAt = Math.max(now, lastTimestampRef.current + 1);
        lastTimestampRef.current = createdAt;
        setStagedFile({
            bytes: file.bytes.slice(),
            filename: file.filename,
            pageCount: file.pageCount,
            sourceToolId: file.sourceToolId,
            createdAt,
        });
    }, []);

    const clearFile = useCallback(() => {
        setStagedFile(null);
    }, []);

    const value = useMemo<PdfPipelineContextValue>(
        () => ({ stagedFile, stageFile, clearFile }),
        [stagedFile, stageFile, clearFile]
    );

    return (
        <PdfPipelineContext.Provider value={value}>
            {children}
        </PdfPipelineContext.Provider>
    );
}

/**
 * Returns the active PDF pipeline context, or a stable no-op fallback if rendered
 * outside <PdfPipelineProvider> (e.g. isolated unit tests).
 */
export function usePdfPipeline(): PdfPipelineContextValue {
    const ctx = useContext(PdfPipelineContext);
    return ctx ?? NOOP_PIPELINE_VALUE;
}

/**
 * Automatically ingests a staged PDF from a different source tool once per staged file.
 * Safe under React 19 StrictMode double-effect invocation and ESLint react-hooks rules.
 */
export function usePipelineIncoming(
    currentToolId: string,
    onReceive: (file: PdfPipelineFile) => void | Promise<void>
): { incomingBanner: string | null; dismissBanner: () => void } {
    const { stagedFile, clearFile } = usePdfPipeline();
    const [incomingBanner, setIncomingBanner] = useState<string | null>(null);
    const onReceiveRef = useRef(onReceive);
    const lastConsumedAtRef = useRef<number | null>(null);

    useEffect(() => {
        onReceiveRef.current = onReceive;
    }, [onReceive]);

    useEffect(() => {
        if (!stagedFile) return;
        if (stagedFile.sourceToolId === currentToolId) return;
        if (lastConsumedAtRef.current === stagedFile.createdAt) return;

        let cancelled = false;
        const fileToConsume = stagedFile;

        void Promise.resolve().then(async () => {
            if (cancelled) return;
            if (lastConsumedAtRef.current === fileToConsume.createdAt) return;
            lastConsumedAtRef.current = fileToConsume.createdAt;

            const safeFile: PdfPipelineFile = {
                ...fileToConsume,
                bytes: fileToConsume.bytes.slice(),
            };

            try {
                await onReceiveRef.current(safeFile);
                if (!cancelled) {
                    setIncomingBanner(`تم استلام «${fileToConsume.filename}» تلقائياً من أداة سابقة`);
                    clearFile();
                }
            } catch {
                if (!cancelled) {
                    clearFile();
                }
            }
        });

        return () => {
            cancelled = true;
        };
    }, [stagedFile, currentToolId, clearFile]);

    const dismissBanner = useCallback(() => {
        setIncomingBanner(null);
    }, []);

    return { incomingBanner, dismissBanner };
}
