"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Calendar,
    Check,
    CheckCircle2,
    Download,
    Eraser,
    FileSignature,
    Heading,
    Highlighter,
    ImagePlus,
    Layers,
    Loader2,
    Maximize2,
    Move,
    PenTool,
    Plus,
    Square,
    Stamp,
    Trash2,
    Type,
    Undo2,
    X,
} from 'lucide-react';
import { toast } from 'sonner';
import { ToolInputRow, ToolShell } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import { getPdfInfo, parsePageRange } from '@/lib/tools/pdf';
import { normalizeImageFileToPdfInput } from '@/lib/tools/pdfClient';
import {
    renderArabicTextPng,
    renderBadgePng,
    renderStyledSignaturePng,
    toArabicIndicDigits,
} from '@/lib/tools/pdfArabicRender';
import { getTodayHijri } from '@/lib/tools/hijri';
import {
    applyHeaderFooterToPdf,
    applyVisualOverlaysToPdf,
    formatHeaderFooterDate,
    getPdfVisiblePageSizes,
    resolveHeaderFooterTemplate,
    type HeaderFooterSlot,
    type PdfOverlayItem,
} from '@/lib/tools/pdfSignAnnotate';
import { usePipelineIncoming } from '@/context/PdfPipelineContext';
import { PdfPagePreview, type PdfPagePreviewDimensions } from './PdfPagePreview';
import {
    FileDropzone,
    LocalPrivacyBadge,
    PdfPipelineActionBar,
    PdfPipelineIncomingBanner,
    downloadUint8Array,
    formatBytes,
} from './shared';

export type PdfSignAnnotateToolId = 'pdf-sign' | 'pdf-annotate' | 'pdf-header-footer';

// ------------------------------------------------------------------
// Shared Types & Pure Helpers
// ------------------------------------------------------------------

interface VisualPageSize {
    visW: number;
    visH: number;
}

interface PlacedOverlay {
    id: string;
    kind: 'image' | 'rect';
    label: string;
    pageIndex: number;
    applyToAllPages: boolean;
    xNorm: number;
    yNorm: number;
    wNorm: number;
    hNorm: number;
    lockAspect: boolean;
    aspectInNorm?: number;
    opacity: number;
    bytes?: Uint8Array;
    mime?: 'image/png' | 'image/jpeg';
    previewUrl?: string;
    fillColor?: string;
    fillOpacity?: number;
    borderColor?: string;
    borderWidth?: number;
    borderOpacity?: number;
}

interface ExportResult {
    bytes: Uint8Array;
    filename: string;
    pageCount: number;
}

interface StrokePoint {
    x: number;
    y: number;
}

interface DrawnStroke {
    points: StrokePoint[];
    color: string;
    width: number;
}

interface UploadedImageAsset {
    name: string;
    size: number;
    width: number;
    height: number;
    mime: 'image/png' | 'image/jpeg';
    bytes: Uint8Array;
    previewUrl: string;
}

let overlaySequence = 0;

function createOverlayId(prefix: string): string {
    overlaySequence += 1;
    return `${prefix}-${overlaySequence}`;
}

function clampNum(val: number, min: number, max: number): number {
    if (!Number.isFinite(val)) return min;
    if (max < min) return min;
    return Math.min(max, Math.max(min, val));
}

function floor4(n: number): number {
    if (!Number.isFinite(n)) return 0;
    return Math.floor(n * 10000 + 1e-10) / 10000;
}

function computeLockedAspectResize(
    origX: number,
    origY: number,
    rawW: number,
    aspectInNorm: number,
    allowShiftOrigin: boolean
): { xNorm: number; yNorm: number; wNorm: number; hNorm: number } {
    const safeAspect = Math.max(0.001, Number.isFinite(aspectInNorm) ? aspectInNorm : 1);
    const availW = allowShiftOrigin ? 1 : Math.max(0.001, 1 - origX);
    const availH = allowShiftOrigin ? 1 : Math.max(0.001, 1 - origY);

    const minW = Math.max(0.04, 0.02 / safeAspect);
    const maxW = Math.min(availW, availH / safeAspect);
    const safeMinW = Math.min(minW, maxW);

    const nextW = floor4(clampNum(rawW, safeMinW, maxW));
    const nextH = floor4(Math.min(availH, Math.max(0.001, nextW * safeAspect)));
    const nextX = allowShiftOrigin
        ? floor4(clampNum(origX, 0, Math.max(0, 1 - nextW)))
        : origX + nextW > 1
          ? floor4(Math.max(0, 1 - nextW))
          : origX;
    const nextY = allowShiftOrigin
        ? floor4(clampNum(origY, 0, Math.max(0, 1 - nextH)))
        : origY + nextH > 1
          ? floor4(Math.max(0, 1 - nextH))
          : origY;

    return { xNorm: nextX, yNorm: nextY, wNorm: nextW, hNorm: nextH };
}

function stripPdfExtension(name: string): string {
    return name.replace(/\.pdf$/i, '') || 'document';
}

function createObjectPreviewUrl(
    bytes: Uint8Array,
    mime: 'image/png' | 'image/jpeg' = 'image/png'
): string {
    if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        return '';
    }
    const copy = new Uint8Array(bytes);
    return URL.createObjectURL(new Blob([copy], { type: mime }));
}

function revokePreviewUrl(url?: string): void {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(url);
    }
}

function hexToRgbaCss(hex: string | undefined, opacity: number): string {
    if (!hex || hex === 'transparent') return 'transparent';
    const cleaned = hex.trim().replace(/^#/, '');
    let r = 250;
    let g = 204;
    let b = 21;
    if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
        r = parseInt(cleaned[0] + cleaned[0], 16);
        g = parseInt(cleaned[1] + cleaned[1], 16);
        b = parseInt(cleaned[2] + cleaned[2], 16);
    } else if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
        r = parseInt(cleaned.slice(0, 2), 16);
        g = parseInt(cleaned.slice(2, 4), 16);
        b = parseInt(cleaned.slice(4, 6), 16);
    }
    const alpha = clampNum(opacity, 0, 1);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function computeAspectNormSize(
    assetWidth: number,
    assetHeight: number,
    pageSize: VisualPageSize | undefined,
    targetWNorm: number
): { wNorm: number; hNorm: number; aspectInNorm: number } {
    const safeAssetW = Math.max(1, assetWidth);
    const safeAssetH = Math.max(1, assetHeight);
    const pageW = Math.max(1, pageSize?.visW ?? 595.28);
    const pageH = Math.max(1, pageSize?.visH ?? 841.89);

    const aspectInNorm = (safeAssetH / safeAssetW) * (pageW / pageH);
    const safeAspect = Math.max(0.001, aspectInNorm);
    const minW = Math.max(0.04, 0.025 / safeAspect);
    const maxW = Math.min(0.85, 0.7 / safeAspect);
    const safeMinW = Math.min(minW, maxW);

    const wNorm = floor4(clampNum(targetWNorm, safeMinW, maxW));
    const hNorm = floor4(clampNum(wNorm * safeAspect, 0.02, 1));

    return {
        wNorm,
        hNorm,
        aspectInNorm: safeAspect,
    };
}

function toCoreOverlayItems(items: PlacedOverlay[]): PdfOverlayItem[] {
    const out: PdfOverlayItem[] = [];
    for (const item of items) {
        if (item.kind === 'image' && item.bytes) {
            out.push({
                kind: 'image',
                pageIndex: item.pageIndex,
                applyToAllPages: item.applyToAllPages,
                xNorm: item.xNorm,
                yNorm: item.yNorm,
                wNorm: item.wNorm,
                hNorm: item.hNorm,
                opacity: item.opacity,
                bytes: item.bytes,
                mime: item.mime,
            });
        } else if (item.kind === 'rect') {
            out.push({
                kind: 'rect',
                pageIndex: item.pageIndex,
                applyToAllPages: item.applyToAllPages,
                xNorm: item.xNorm,
                yNorm: item.yNorm,
                wNorm: item.wNorm,
                hNorm: item.hNorm,
                opacity: item.opacity,
                fillColor: item.fillColor,
                fillOpacity: item.fillOpacity,
                borderColor: item.borderColor,
                borderWidth: item.borderWidth,
                borderOpacity: item.borderOpacity,
            });
        }
    }
    return out;
}

const INK_SWATCHES = ['#0f172a', '#1e3a8a', '#047857', '#b91c1c', '#6d28d9'] as const;
const ANNOTATE_TEXT_SWATCHES = ['#0f172a', '#1d4ed8', '#047857', '#dc2626', '#7c3aed'] as const;
const HIGHLIGHT_SWATCHES = ['#facc15', '#34d399', '#38bdf8', '#fb7185', '#c084fc'] as const;

// ------------------------------------------------------------------
// Shared Interactive Overlay Layer over <PdfPagePreview />
// ------------------------------------------------------------------

interface DragSession {
    mode: 'move' | 'resize';
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
    lockAspect: boolean;
    aspectInNorm: number;
}

interface InteractiveOverlayLayerProps {
    dims: PdfPagePreviewDimensions;
    items: PlacedOverlay[];
    currentPageIndex: number;
    selectedId: string | null;
    onSelect: (id: string | null) => void;
    onUpdateItem: (id: string, patch: Partial<PlacedOverlay>) => void;
    onDeleteItem: (id: string) => void;
}

function InteractiveOverlayLayer({
    dims,
    items,
    currentPageIndex,
    selectedId,
    onSelect,
    onUpdateItem,
    onDeleteItem,
}: InteractiveOverlayLayerProps) {
    const dragRef = useRef<DragSession | null>(null);

    const visibleItems = useMemo(
        () => items.filter((item) => item.applyToAllPages || item.pageIndex === currentPageIndex),
        [items, currentPageIndex]
    );

    const startSession = (
        e: React.PointerEvent<HTMLElement>,
        item: PlacedOverlay,
        mode: 'move' | 'resize'
    ) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.stopPropagation();
        onSelect(item.id);
        e.currentTarget.setPointerCapture?.(e.pointerId);
        dragRef.current = {
            mode,
            id: item.id,
            startClientX: e.clientX,
            startClientY: e.clientY,
            origX: item.xNorm,
            origY: item.yNorm,
            origW: item.wNorm,
            origH: item.hNorm,
            lockAspect: item.lockAspect,
            aspectInNorm: item.aspectInNorm ?? item.hNorm / Math.max(0.001, item.wNorm),
        };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
        const session = dragRef.current;
        if (!session) return;
        e.stopPropagation();

        const dxNorm = (e.clientX - session.startClientX) / Math.max(1, dims.widthPx);
        const dyNorm = (e.clientY - session.startClientY) / Math.max(1, dims.heightPx);

        if (session.mode === 'move') {
            const nextX = floor4(clampNum(session.origX + dxNorm, 0, Math.max(0, 1 - session.origW)));
            const nextY = floor4(clampNum(session.origY + dyNorm, 0, Math.max(0, 1 - session.origH)));
            onUpdateItem(session.id, {
                xNorm: nextX,
                yNorm: nextY,
            });
            return;
        }

        if (session.lockAspect) {
            const next = computeLockedAspectResize(
                session.origX,
                session.origY,
                session.origW + dxNorm,
                session.aspectInNorm,
                false
            );
            onUpdateItem(session.id, next);
        } else {
            const maxW = Math.max(0.001, 1 - session.origX);
            const maxH = Math.max(0.001, 1 - session.origY);
            const nextW = floor4(clampNum(session.origW + dxNorm, Math.min(0.04, maxW), maxW));
            const nextH = floor4(clampNum(session.origH + dyNorm, Math.min(0.02, maxH), maxH));
            const nextX = floor4(clampNum(session.origX, 0, Math.max(0, 1 - nextW)));
            const nextY = floor4(clampNum(session.origY, 0, Math.max(0, 1 - nextH)));
            onUpdateItem(session.id, {
                xNorm: nextX,
                yNorm: nextY,
                wNorm: nextW,
                hNorm: nextH,
            });
        }
    };

    const endSession = (e: React.PointerEvent<HTMLElement>) => {
        if (!dragRef.current) return;
        e.stopPropagation();
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture?.(e.pointerId);
        }
        dragRef.current = null;
    };

    const pxPerPt = dims.widthPt > 0 ? dims.widthPx / dims.widthPt : 1;

    return (
        <div
            className="w-full h-full relative"
            onClick={() => onSelect(null)}
        >
            {visibleItems.map((item) => {
                const isSelected = item.id === selectedId;
                const borderPx =
                    item.kind === 'rect' && item.borderWidth
                        ? Math.max(1, item.borderWidth * pxPerPt)
                        : 0;

                return (
                    <div
                        key={item.id}
                        data-testid="placed-overlay-item"
                        data-overlay-id={item.id}
                        role="group"
                        aria-roledescription="عنصر قابل للسحب"
                        tabIndex={0}
                        aria-label={item.label}
                        onClick={(e) => {
                            e.stopPropagation();
                            onSelect(item.id);
                        }}
                        onKeyDown={(e) => {
                            const step = e.shiftKey ? 0.05 : 0.01;
                            if (e.key === 'ArrowRight') {
                                e.preventDefault();
                                onUpdateItem(item.id, {
                                    xNorm: floor4(
                                        clampNum(item.xNorm + step, 0, Math.max(0, 1 - item.wNorm))
                                    ),
                                });
                            } else if (e.key === 'ArrowLeft') {
                                e.preventDefault();
                                onUpdateItem(item.id, {
                                    xNorm: floor4(
                                        clampNum(item.xNorm - step, 0, Math.max(0, 1 - item.wNorm))
                                    ),
                                });
                            } else if (e.key === 'ArrowDown') {
                                e.preventDefault();
                                onUpdateItem(item.id, {
                                    yNorm: floor4(
                                        clampNum(item.yNorm + step, 0, Math.max(0, 1 - item.hNorm))
                                    ),
                                });
                            } else if (e.key === 'ArrowUp') {
                                e.preventDefault();
                                onUpdateItem(item.id, {
                                    yNorm: floor4(
                                        clampNum(item.yNorm - step, 0, Math.max(0, 1 - item.hNorm))
                                    ),
                                });
                            } else if (e.key === 'Delete' || e.key === 'Backspace') {
                                e.preventDefault();
                                onDeleteItem(item.id);
                            }
                        }}
                        onPointerDown={(e) => startSession(e, item, 'move')}
                        onPointerMove={handlePointerMove}
                        onPointerUp={endSession}
                        onPointerCancel={endSession}
                        style={{
                            left: `${item.xNorm * 100}%`,
                            top: `${item.yNorm * 100}%`,
                            width: `${item.wNorm * 100}%`,
                            height: `${item.hNorm * 100}%`,
                            touchAction: 'none',
                        }}
                        className={`absolute z-10 cursor-move select-none transition-shadow ${
                            isSelected
                                ? 'ring-2 ring-brand-primary shadow-md'
                                : 'ring-1 ring-brand-primary/40 hover:ring-brand-primary'
                        }`}
                    >
                        {item.kind === 'image' && item.previewUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={item.previewUrl}
                                alt={item.label}
                                draggable={false}
                                style={{ opacity: item.opacity }}
                                className="w-full h-full object-fill pointer-events-none select-none block"
                            />
                        ) : item.kind === 'image' ? (
                            <div
                                dir="rtl"
                                className="w-full h-full flex items-center justify-center bg-brand-primary/15 text-[10px] font-bold font-cairo text-brand-primary px-1 text-center pointer-events-none"
                            >
                                {item.label}
                            </div>
                        ) : (
                            <div
                                className="w-full h-full pointer-events-none box-border"
                                style={{
                                    backgroundColor: hexToRgbaCss(
                                        item.fillColor,
                                        item.fillOpacity ?? item.opacity
                                    ),
                                    border:
                                        borderPx > 0 && item.borderColor
                                            ? `${borderPx}px solid ${hexToRgbaCss(
                                                  item.borderColor,
                                                  item.borderOpacity ?? 1
                                              )}`
                                            : undefined,
                                }}
                            />
                        )}

                        {isSelected && (
                            <>
                                <button
                                    type="button"
                                    aria-label={`حذف ${item.label}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteItem(item.id);
                                    }}
                                    onKeyDown={(e) => e.stopPropagation()}
                                    onPointerDown={(e) => e.stopPropagation()}
                                    className="absolute -top-3 -left-3 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow-md hover:bg-red-700 transition-colors cursor-pointer"
                                >
                                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>

                                <div
                                    data-testid="overlay-resize-handle"
                                    role="slider"
                                    aria-label="تغيير حجم العنصر"
                                    aria-valuemin={4}
                                    aria-valuemax={100}
                                    aria-valuenow={Math.round(item.wNorm * 100)}
                                    tabIndex={0}
                                    onClick={(e) => e.stopPropagation()}
                                    onKeyDown={(e) => {
                                        const step = e.shiftKey ? 0.05 : 0.02;
                                        if (
                                            e.key === 'ArrowRight' ||
                                            e.key === 'ArrowUp' ||
                                            e.key === 'ArrowLeft' ||
                                            e.key === 'ArrowDown'
                                        ) {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            const delta =
                                                e.key === 'ArrowRight' || e.key === 'ArrowUp'
                                                    ? step
                                                    : -step;
                                            if (item.lockAspect) {
                                                const aspect =
                                                    item.aspectInNorm ??
                                                    item.hNorm / Math.max(0.001, item.wNorm);
                                                const next = computeLockedAspectResize(
                                                    item.xNorm,
                                                    item.yNorm,
                                                    item.wNorm + delta,
                                                    aspect,
                                                    false
                                                );
                                                onUpdateItem(item.id, next);
                                            } else {
                                                const maxW = Math.max(0.001, 1 - item.xNorm);
                                                const maxH = Math.max(0.001, 1 - item.yNorm);
                                                if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                                                    const nextW = floor4(
                                                        clampNum(
                                                            item.wNorm + delta,
                                                            Math.min(0.04, maxW),
                                                            maxW
                                                        )
                                                    );
                                                    onUpdateItem(item.id, {
                                                        wNorm: nextW,
                                                        xNorm: floor4(
                                                            clampNum(
                                                                item.xNorm,
                                                                0,
                                                                Math.max(0, 1 - nextW)
                                                            )
                                                        ),
                                                    });
                                                } else {
                                                    const nextH = floor4(
                                                        clampNum(
                                                            item.hNorm + delta,
                                                            Math.min(0.02, maxH),
                                                            maxH
                                                        )
                                                    );
                                                    onUpdateItem(item.id, {
                                                        hNorm: nextH,
                                                        yNorm: floor4(
                                                            clampNum(
                                                                item.yNorm,
                                                                0,
                                                                Math.max(0, 1 - nextH)
                                                            )
                                                        ),
                                                    });
                                                }
                                            }
                                        } else if (e.key === 'Delete' || e.key === 'Backspace') {
                                            e.stopPropagation();
                                        }
                                    }}
                                    onPointerDown={(e) => startSession(e, item, 'resize')}
                                    onPointerMove={handlePointerMove}
                                    onPointerUp={endSession}
                                    onPointerCancel={endSession}
                                    style={{ touchAction: 'none' }}
                                    className="absolute -bottom-2.5 -right-2.5 w-6 h-6 rounded-full bg-brand-primary text-white flex items-center justify-center shadow-md cursor-nwse-resize"
                                >
                                    <Maximize2 className="w-3 h-3" aria-hidden="true" />
                                </div>
                            </>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

// ------------------------------------------------------------------
// Shared Sticky Results & Overlay Inspector Panel
// ------------------------------------------------------------------

interface OverlayInspectorPanelProps {
    toolId: 'pdf-sign' | 'pdf-annotate';
    hasPdf: boolean;
    items: PlacedOverlay[];
    selectedId: string | null;
    exporting: boolean;
    exportLabel: string;
    exportTestId: string;
    result: ExportResult | null;
    suggestedTargets: string[];
    onSelect: (id: string, pageIndex: number) => void;
    onUpdateItem: (id: string, patch: Partial<PlacedOverlay>) => void;
    onDeleteItem: (id: string) => void;
    onExport: () => void;
}

function OverlayInspectorPanel({
    toolId,
    hasPdf,
    items,
    selectedId,
    exporting,
    exportLabel,
    exportTestId,
    result,
    suggestedTargets,
    onSelect,
    onUpdateItem,
    onDeleteItem,
    onExport,
}: OverlayInspectorPanelProps) {
    const selectedItem = items.find((item) => item.id === selectedId) ?? null;

    const handleWidthChange = (item: PlacedOverlay, nextPercent: number) => {
        const rawW = nextPercent / 100;
        if (item.lockAspect) {
            const aspectInNorm = item.aspectInNorm ?? item.hNorm / Math.max(0.001, item.wNorm);
            const next = computeLockedAspectResize(item.xNorm, item.yNorm, rawW, aspectInNorm, true);
            onUpdateItem(item.id, next);
        } else {
            const nextW = floor4(clampNum(rawW, 0.04, 1));
            const nextX = floor4(clampNum(item.xNorm, 0, Math.max(0, 1 - nextW)));
            onUpdateItem(item.id, {
                wNorm: nextW,
                xNorm: nextX,
            });
        }
    };

    const handleHeightChange = (item: PlacedOverlay, nextPercent: number) => {
        const nextH = floor4(clampNum(nextPercent / 100, 0.02, 1));
        const nextY = floor4(clampNum(item.yNorm, 0, Math.max(0, 1 - nextH)));
        onUpdateItem(item.id, {
            hNorm: nextH,
            yNorm: nextY,
        });
    };

    return (
        <div className="space-y-4 font-cairo" dir="rtl">
            {/* Placed items list */}
            <div className="space-y-2">
                <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                        <span>العناصر الموضوعة ({items.length})</span>
                    </span>
                    {items.length > 0 && (
                        <span className="text-[11px] text-text-muted">اضغط للتحديد أو السحب</span>
                    )}
                </div>

                {items.length === 0 ? (
                    <div className="p-4 rounded-xl bg-surface-base border border-dashed border-border-subtle text-center text-xs text-text-muted">
                        {hasPdf
                            ? 'أضف عنصراً من اللوحة اليمنى ثم حرّكه وغيّر حجمه فوق الصفحة.'
                            : 'ارفع ملف PDF أولاً للبدء في التوقيع أو التعليق.'}
                    </div>
                ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pl-0.5">
                        {items.map((item) => {
                            const active = item.id === selectedId;
                            return (
                                <div
                                    key={item.id}
                                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                                        active
                                            ? 'bg-brand-primary/10 border-brand-primary/40'
                                            : 'bg-surface-base border-border-subtle hover:border-border-strong'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        onClick={() => onSelect(item.id, item.pageIndex)}
                                        className="flex-1 min-w-0 text-right flex items-center gap-2 cursor-pointer"
                                    >
                                        <span className="text-xs font-bold text-text-primary truncate">
                                            {item.label}
                                        </span>
                                        <span className="shrink-0 px-2 py-0.5 rounded-md bg-surface-raised border border-border-subtle text-[10px] font-bold text-text-muted">
                                            {item.applyToAllPages
                                                ? 'كل الصفحات'
                                                : `ص ${item.pageIndex + 1}`}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onDeleteItem(item.id)}
                                        aria-label={`حذف ${item.label}`}
                                        className="p-1.5 rounded-lg text-text-muted hover:text-red-600 hover:bg-red-500/10 transition-colors cursor-pointer"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Numeric position & size controls for selected item */}
            {selectedItem && (
                <div className="p-3.5 rounded-xl bg-surface-base border border-border-subtle space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                            <Move className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                            <span>إحداثيات وحجم: {selectedItem.label}</span>
                        </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <ToolInputRow label={`الموضع الأفقي X (${Math.round(selectedItem.xNorm * 100)}%)`}>
                            <input
                                type="range"
                                data-testid="inspector-x-slider"
                                min={0}
                                max={Math.max(0, Math.round((1 - selectedItem.wNorm) * 100))}
                                value={Math.round(selectedItem.xNorm * 100)}
                                onChange={(e) =>
                                    onUpdateItem(selectedItem.id, {
                                        xNorm: floor4(
                                            clampNum(
                                                Number(e.target.value) / 100,
                                                0,
                                                Math.max(0, 1 - selectedItem.wNorm)
                                            )
                                        ),
                                    })
                                }
                                className="w-full accent-brand-primary"
                            />
                        </ToolInputRow>

                        <ToolInputRow label={`الموضع العمودي Y (${Math.round(selectedItem.yNorm * 100)}%)`}>
                            <input
                                type="range"
                                data-testid="inspector-y-slider"
                                min={0}
                                max={Math.max(0, Math.round((1 - selectedItem.hNorm) * 100))}
                                value={Math.round(selectedItem.yNorm * 100)}
                                onChange={(e) =>
                                    onUpdateItem(selectedItem.id, {
                                        yNorm: floor4(
                                            clampNum(
                                                Number(e.target.value) / 100,
                                                0,
                                                Math.max(0, 1 - selectedItem.hNorm)
                                            )
                                        ),
                                    })
                                }
                                className="w-full accent-brand-primary"
                            />
                        </ToolInputRow>

                        <ToolInputRow label={`العرض (${Math.round(selectedItem.wNorm * 100)}%)`}>
                            <input
                                type="range"
                                data-testid="inspector-width-slider"
                                min={4}
                                max={95}
                                value={Math.round(selectedItem.wNorm * 100)}
                                onChange={(e) =>
                                    handleWidthChange(selectedItem, Number(e.target.value))
                                }
                                className="w-full accent-brand-primary"
                            />
                        </ToolInputRow>

                        {!selectedItem.lockAspect ? (
                            <ToolInputRow label={`الارتفاع (${Math.round(selectedItem.hNorm * 100)}%)`}>
                                <input
                                    type="range"
                                    data-testid="inspector-height-slider"
                                    min={2}
                                    max={95}
                                    value={Math.round(selectedItem.hNorm * 100)}
                                    onChange={(e) =>
                                        handleHeightChange(selectedItem, Number(e.target.value))
                                    }
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>
                        ) : (
                            <ToolInputRow label={`الشفافية (${Math.round(selectedItem.opacity * 100)}%)`}>
                                <input
                                    type="range"
                                    min={15}
                                    max={100}
                                    value={Math.round(selectedItem.opacity * 100)}
                                    onChange={(e) =>
                                        onUpdateItem(selectedItem.id, {
                                            opacity: clampNum(Number(e.target.value) / 100, 0.15, 1),
                                        })
                                    }
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>
                        )}
                    </div>

                    {selectedItem.kind === 'rect' && (() => {
                        const isBorderOnly =
                            !selectedItem.fillColor || selectedItem.fillColor === 'transparent';
                        if (isBorderOnly) {
                            const borderAlpha = selectedItem.borderOpacity ?? 0.95;
                            return (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <ToolInputRow
                                        label={`شفافية الإطار (${Math.round(borderAlpha * 100)}%)`}
                                    >
                                        <input
                                            type="range"
                                            data-testid="inspector-border-opacity-slider"
                                            min={10}
                                            max={100}
                                            value={Math.round(borderAlpha * 100)}
                                            onChange={(e) => {
                                                const val = clampNum(
                                                    Number(e.target.value) / 100,
                                                    0.1,
                                                    1
                                                );
                                                onUpdateItem(selectedItem.id, {
                                                    borderOpacity: val,
                                                    opacity: val,
                                                });
                                            }}
                                            className="w-full accent-brand-primary"
                                        />
                                    </ToolInputRow>
                                    <ToolInputRow
                                        label={`سماكة الإطار (${selectedItem.borderWidth ?? 2} pt)`}
                                    >
                                        <input
                                            type="range"
                                            data-testid="inspector-border-width-slider"
                                            min={1}
                                            max={12}
                                            value={selectedItem.borderWidth ?? 2}
                                            onChange={(e) =>
                                                onUpdateItem(selectedItem.id, {
                                                    borderWidth: clampNum(
                                                        Number(e.target.value),
                                                        1,
                                                        12
                                                    ),
                                                })
                                            }
                                            className="w-full accent-brand-primary"
                                        />
                                    </ToolInputRow>
                                </div>
                            );
                        }
                        const fillAlpha = selectedItem.fillOpacity ?? selectedItem.opacity;
                        return (
                            <ToolInputRow
                                label={`شفافية التظليل (${Math.round(fillAlpha * 100)}%)`}
                            >
                                <input
                                    type="range"
                                    data-testid="inspector-fill-opacity-slider"
                                    min={10}
                                    max={95}
                                    value={Math.round(fillAlpha * 100)}
                                    onChange={(e) => {
                                        const val = clampNum(
                                            Number(e.target.value) / 100,
                                            0.1,
                                            0.95
                                        );
                                        onUpdateItem(selectedItem.id, {
                                            fillOpacity: val,
                                            opacity: val,
                                        });
                                    }}
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>
                        );
                    })()}

                    <ToolCheckbox
                        label="تطبيق هذا العنصر على جميع صفحات الملف"
                        checked={selectedItem.applyToAllPages}
                        onChange={(checked) =>
                            onUpdateItem(selectedItem.id, { applyToAllPages: checked })
                        }
                    />
                </div>
            )}

            {/* Export Button */}
            <ToolButton
                type="button"
                variant="primary"
                size="lg"
                data-testid={exportTestId}
                disabled={!hasPdf || items.length === 0 || exporting}
                onClick={onExport}
                className="w-full"
            >
                {exporting ? (
                    <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>جاري التصدير محلياً...</span>
                    </>
                ) : (
                    <>
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>{exportLabel}</span>
                    </>
                )}
            </ToolButton>

            {/* Export Result + Pipeline Action Bar */}
            {result && (
                <div className="space-y-3 pt-1">
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
                        <div className="flex items-start gap-2.5">
                            <CheckCircle2
                                className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                                aria-hidden="true"
                            />
                            <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                                    تم حفظ الملف بنجاح محلياً
                                </div>
                                <div className="text-[11px] text-text-muted truncate">
                                    {result.filename} • {formatBytes(result.bytes.byteLength)} •{' '}
                                    {result.pageCount} صفحة
                                </div>
                            </div>
                        </div>

                        <ToolButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تحميل الملف مجدداً</span>
                        </ToolButton>
                    </div>

                    <PdfPipelineActionBar
                        bytes={result.bytes}
                        filename={result.filename}
                        pageCount={result.pageCount}
                        currentToolId={toolId}
                        suggestedTargets={suggestedTargets}
                    />
                </div>
            )}
        </div>
    );
}

// ------------------------------------------------------------------
// Freehand Signature Drawing Pad (pdf-sign)
// ------------------------------------------------------------------

interface FreehandSignaturePadProps {
    disabled: boolean;
    onAddSignature: (pngBytes: Uint8Array, widthPt: number, heightPt: number) => void;
}

function FreehandSignaturePad({ disabled, onAddSignature }: FreehandSignaturePadProps) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const strokesRef = useRef<DrawnStroke[]>([]);
    const activeStrokeRef = useRef<DrawnStroke | null>(null);
    const mountedRef = useRef(true);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const [inkColor, setInkColor] = useState<string>('#1e3a8a');
    const [strokeWidth, setStrokeWidth] = useState<number>(3);
    const [strokeCount, setStrokeCount] = useState<number>(0);
    const [exportingPad, setExportingPad] = useState<boolean>(false);

    const drawAllStrokes = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.max(240, canvas.clientWidth || 440);
        const cssH = Math.max(140, canvas.clientHeight || 176);

        if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
            canvas.width = Math.round(cssW * dpr);
            canvas.height = Math.round(cssH * dpr);
        }

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const all = activeStrokeRef.current
            ? [...strokesRef.current, activeStrokeRef.current]
            : strokesRef.current;

        for (const stroke of all) {
            if (stroke.points.length === 0) continue;
            ctx.strokeStyle = stroke.color;
            ctx.fillStyle = stroke.color;
            ctx.lineWidth = stroke.width;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (stroke.points.length === 1) {
                const pt = stroke.points[0];
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, Math.max(1.2, stroke.width / 2), 0, Math.PI * 2);
                ctx.fill();
            } else {
                ctx.beginPath();
                ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
                for (let i = 1; i < stroke.points.length - 1; i++) {
                    const curr = stroke.points[i];
                    const next = stroke.points[i + 1];
                    const midX = (curr.x + next.x) / 2;
                    const midY = (curr.y + next.y) / 2;
                    ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
                }
                const last = stroke.points[stroke.points.length - 1];
                ctx.lineTo(last.x, last.y);
                ctx.stroke();
            }
        }
        ctx.restore();
    }, []);

    useEffect(() => {
        drawAllStrokes();
    }, [drawAllStrokes]);

    const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
        const canvas = canvasRef.current;
        if (!canvas) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const pt = getCanvasPoint(e);
        activeStrokeRef.current = {
            points: [pt],
            color: inkColor,
            width: strokeWidth,
        };
        drawAllStrokes();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!activeStrokeRef.current) return;
        e.preventDefault();
        activeStrokeRef.current.points.push(getCanvasPoint(e));
        drawAllStrokes();
    };

    const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!activeStrokeRef.current) return;
        if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
            e.currentTarget.releasePointerCapture?.(e.pointerId);
        }
        strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
        activeStrokeRef.current = null;
        setStrokeCount(strokesRef.current.length);
        drawAllStrokes();
    };

    const handleUndo = () => {
        if (strokesRef.current.length === 0) return;
        strokesRef.current = strokesRef.current.slice(0, -1);
        setStrokeCount(strokesRef.current.length);
        drawAllStrokes();
    };

    const handleClear = () => {
        strokesRef.current = [];
        activeStrokeRef.current = null;
        setStrokeCount(0);
        drawAllStrokes();
    };

    const handleCommitDrawing = async () => {
        const strokes = strokesRef.current;
        if (strokes.length === 0) {
            toast.error('يرجى رسم التوقيع أولاً');
            return;
        }

        setExportingPad(true);
        const offscreen = document.createElement('canvas');
        try {
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            let maxStroke = 2;

            for (const s of strokes) {
                maxStroke = Math.max(maxStroke, s.width);
                for (const p of s.points) {
                    if (p.x < minX) minX = p.x;
                    if (p.y < minY) minY = p.y;
                    if (p.x > maxX) maxX = p.x;
                    if (p.y > maxY) maxY = p.y;
                }
            }

            const pad = Math.ceil(maxStroke * 2 + 8);
            const logicalW = Math.max(40, Math.ceil(maxX - minX + pad * 2));
            const logicalH = Math.max(24, Math.ceil(maxY - minY + pad * 2));
            const dpr = 3;

            offscreen.width = logicalW * dpr;
            offscreen.height = logicalH * dpr;
            const ctx = offscreen.getContext('2d');
            if (!ctx) {
                throw new Error('تعذر تهيئة لوحة الرسم');
            }

            ctx.scale(dpr, dpr);
            ctx.translate(-minX + pad, -minY + pad);

            for (const stroke of strokes) {
                if (stroke.points.length === 0) continue;
                ctx.strokeStyle = stroke.color;
                ctx.fillStyle = stroke.color;
                ctx.lineWidth = stroke.width;
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';

                if (stroke.points.length === 1) {
                    const pt = stroke.points[0];
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, Math.max(1.2, stroke.width / 2), 0, Math.PI * 2);
                    ctx.fill();
                } else {
                    ctx.beginPath();
                    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
                    for (let i = 1; i < stroke.points.length - 1; i++) {
                        const curr = stroke.points[i];
                        const next = stroke.points[i + 1];
                        ctx.quadraticCurveTo(
                            curr.x,
                            curr.y,
                            (curr.x + next.x) / 2,
                            (curr.y + next.y) / 2
                        );
                    }
                    const last = stroke.points[stroke.points.length - 1];
                    ctx.lineTo(last.x, last.y);
                    ctx.stroke();
                }
            }

            const blob = await new Promise<Blob>((resolve, reject) => {
                offscreen.toBlob((b) => {
                    if (b) resolve(b);
                    else reject(new Error('تعذر تصدير التوقيع كصورة PNG شفافة'));
                }, 'image/png');
            });
            const bytes = new Uint8Array(await blob.arrayBuffer());
            if (!mountedRef.current) return;
            onAddSignature(bytes, logicalW, logicalH);
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر تصدير التوقيع');
            }
        } finally {
            offscreen.width = 0;
            offscreen.height = 0;
            if (mountedRef.current) {
                setExportingPad(false);
            }
        }
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                    {INK_SWATCHES.map((swatch) => (
                        <button
                            key={swatch}
                            type="button"
                            onClick={() => setInkColor(swatch)}
                            aria-label={`لون الحبر ${swatch}`}
                            style={{ backgroundColor: swatch }}
                            className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                                inkColor === swatch
                                    ? 'border-brand-primary scale-110'
                                    : 'border-border-subtle'
                            }`}
                        />
                    ))}
                    <input
                        type="color"
                        value={inkColor}
                        onChange={(e) => setInkColor(e.target.value)}
                        aria-label="اختيار لون حبر مخصص"
                        className="w-7 h-7 rounded-lg border border-border-subtle bg-transparent cursor-pointer"
                    />
                </div>

                <div className="flex items-center gap-2 text-xs text-text-muted">
                    <span>السماكة ({strokeWidth})</span>
                    <input
                        type="range"
                        min={1.5}
                        max={8}
                        step={0.5}
                        value={strokeWidth}
                        onChange={(e) => setStrokeWidth(Number(e.target.value))}
                        aria-label="سماكة خط التوقيع"
                        className="w-24 accent-brand-primary"
                    />
                </div>
            </div>

            <div className="relative rounded-xl border border-border-strong bg-white overflow-hidden">
                <canvas
                    ref={canvasRef}
                    data-testid="signature-draw-canvas"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={finishStroke}
                    onPointerCancel={finishStroke}
                    className="w-full h-44 block touch-none cursor-crosshair"
                />
                {strokeCount === 0 && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400 text-xs font-cairo gap-1">
                        <PenTool className="w-4 h-4 opacity-70" aria-hidden="true" />
                        <span>ارسم توقيعك هنا بالماوس أو اللمس (خلفية شفافة)</span>
                    </div>
                )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                    <ToolButton
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={strokeCount === 0}
                        onClick={handleUndo}
                    >
                        <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>تراجع</span>
                    </ToolButton>
                    <ToolButton
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={strokeCount === 0}
                        onClick={handleClear}
                    >
                        <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>مسح</span>
                    </ToolButton>
                </div>

                <ToolButton
                    type="button"
                    variant="primary"
                    size="sm"
                    data-testid="sign-add-overlay-btn"
                    disabled={disabled || strokeCount === 0 || exportingPad}
                    onClick={handleCommitDrawing}
                >
                    {exportingPad ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>إضافة التوقيع للصفحة</span>
                </ToolButton>
            </div>
        </div>
    );
}

// ------------------------------------------------------------------
// 1. Visual Sign & Stamp PDF (pdf-sign)
// ------------------------------------------------------------------

function PdfSignTool() {
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [pageCount, setPageCount] = useState<number>(0);
    const [pageSizes, setPageSizes] = useState<VisualPageSize[]>([]);
    const [currentPage, setCurrentPage] = useState<number>(1);

    const [signTab, setSignTab] = useState<'draw' | 'typed' | 'upload'>('draw');
    const [typedText, setTypedText] = useState<string>('الاسم الكريم');
    const [typedStyle, setTypedStyle] = useState<'classic' | 'modern' | 'calligraphy'>('classic');
    const [typedColor, setTypedColor] = useState<string>('#1e3a8a');
    const [typedPreviewUrl, setTypedPreviewUrl] = useState<string>('');
    const [generatingTyped, setGeneratingTyped] = useState<boolean>(false);

    const [uploadedStamp, setUploadedStamp] = useState<UploadedImageAsset | null>(null);
    const [loadingStamp, setLoadingStamp] = useState<boolean>(false);

    const [overlays, setOverlays] = useState<PlacedOverlay[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [exporting, setExporting] = useState<boolean>(false);
    const [result, setResult] = useState<ExportResult | null>(null);

    const mountedRef = useRef(true);
    const uploadSeqRef = useRef(0);
    const stampUploadSeqRef = useRef(0);
    const typedPreviewSeqRef = useRef(0);
    const typedPreviewUrlRef = useRef<string | null>(null);
    const typedTextRef = useRef<string>(typedText);
    const stampUrlRef = useRef<string | null>(null);
    const overlayUrlsRef = useRef<Map<string, string>>(new Map());
    const trackedUrlsRef = useRef<Set<string>>(new Set());

    useEffect(() => {
        typedTextRef.current = typedText;
    }, [typedText]);

    const registerUrl = useCallback((url: string) => {
        if (url) trackedUrlsRef.current.add(url);
    }, []);

    const releaseUrl = useCallback((url?: string) => {
        if (!url) return;
        trackedUrlsRef.current.delete(url);
        revokePreviewUrl(url);
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        const urls = trackedUrlsRef.current;
        const overlayUrls = overlayUrlsRef.current;
        return () => {
            mountedRef.current = false;
            urls.forEach((u) => revokePreviewUrl(u));
            urls.clear();
            overlayUrls.clear();
            stampUrlRef.current = null;
            if (typedPreviewUrlRef.current) {
                revokePreviewUrl(typedPreviewUrlRef.current);
                typedPreviewUrlRef.current = null;
            }
        };
    }, []);

    // Live preview for typed signature mode (StrictMode-safe ref-tracked Object URL)
    useEffect(() => {
        if (signTab !== 'typed') return;
        const trimmed = typedText.trim();
        if (!trimmed) {
            typedPreviewSeqRef.current += 1;
            if (typedPreviewUrlRef.current) {
                revokePreviewUrl(typedPreviewUrlRef.current);
                typedPreviewUrlRef.current = null;
            }
            return;
        }

        const seq = ++typedPreviewSeqRef.current;
        let cancelled = false;

        const timer = window.setTimeout(() => {
            renderStyledSignaturePng(trimmed, {
                style: typedStyle,
                color: typedColor,
                fontSize: 40,
            })
                .then((rendered) => {
                    if (
                        cancelled ||
                        !mountedRef.current ||
                        seq !== typedPreviewSeqRef.current ||
                        !typedTextRef.current.trim()
                    ) {
                        return;
                    }
                    const nextUrl = createObjectPreviewUrl(rendered.pngBytes, 'image/png');
                    if (!nextUrl) return;
                    if (typedPreviewUrlRef.current) {
                        revokePreviewUrl(typedPreviewUrlRef.current);
                    }
                    typedPreviewUrlRef.current = nextUrl;
                    setTypedPreviewUrl(nextUrl);
                })
                .catch(() => {
                    // Canvas unavailable in headless/jsdom environments — CSS fallback preview shown
                });
        }, 120);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [signTab, typedText, typedStyle, typedColor]);

    const clearOverlays = useCallback(() => {
        overlayUrlsRef.current.forEach((url) => releaseUrl(url));
        overlayUrlsRef.current.clear();
        setOverlays([]);
        setSelectedId(null);
    }, [releaseUrl]);

    const loadPdfBytes = useCallback(
        async (bytes: Uint8Array, name: string, reservedSeq?: number): Promise<boolean> => {
            const seq = reservedSeq ?? ++uploadSeqRef.current;
            try {
                const visibleSizes = await getPdfVisiblePageSizes(bytes);
                if (!mountedRef.current || seq !== uploadSeqRef.current) return false;
                const sizes: VisualPageSize[] = visibleSizes.map((p) => ({
                    visW: p.visW,
                    visH: p.visH,
                }));
                clearOverlays();
                setFileBytes(bytes);
                setFileName(name);
                setPageCount(visibleSizes.length);
                setPageSizes(sizes);
                setCurrentPage(1);
                setResult(null);
                return true;
            } catch {
                if (!mountedRef.current || seq !== uploadSeqRef.current) return false;
                toast.error('تعذر قراءة ملف PDF — تأكد من أنه غير تالف وغير محمي بكلمة مرور');
                return false;
            }
        },
        [clearOverlays]
    );

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-sign', async (file) => {
        const ok = await loadPdfBytes(file.bytes, file.filename);
        if (!ok) throw new Error('invalid-pipeline-pdf');
    });

    const handlePdfFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (!mountedRef.current || seq !== uploadSeqRef.current) return;
            await loadPdfBytes(bytes, file.name, seq);
        } catch {
            if (!mountedRef.current || seq !== uploadSeqRef.current) return;
            toast.error('تعذر قراءة ملف PDF — تأكد من أنه غير تالف وغير محمي بكلمة مرور');
        }
    };

    const handleClearPdf = () => {
        uploadSeqRef.current += 1;
        clearOverlays();
        setFileBytes(null);
        setFileName('');
        setPageCount(0);
        setPageSizes([]);
        setCurrentPage(1);
        setResult(null);
    };

    const addImageOverlay = useCallback(
        (
            bytes: Uint8Array,
            mime: 'image/png' | 'image/jpeg',
            widthPt: number,
            heightPt: number,
            label: string,
            targetWNorm = 0.28
        ) => {
            if (!mountedRef.current) return;
            const pageIdx = Math.max(0, currentPage - 1);
            const { wNorm, hNorm, aspectInNorm } = computeAspectNormSize(
                widthPt,
                heightPt,
                pageSizes[pageIdx],
                targetWNorm
            );
            const previewUrl = createObjectPreviewUrl(bytes, mime);
            registerUrl(previewUrl);
            const id = createOverlayId('sig');
            if (previewUrl) {
                overlayUrlsRef.current.set(id, previewUrl);
            }

            const xNorm = floor4(clampNum((1 - wNorm) / 2, 0.05, Math.max(0, 1 - wNorm)));
            const yNorm = floor4(clampNum(0.72 - hNorm / 2, 0.05, Math.max(0, 1 - hNorm)));

            setOverlays((prev) => [
                ...prev,
                {
                    id,
                    kind: 'image',
                    label,
                    pageIndex: pageIdx,
                    applyToAllPages: false,
                    xNorm,
                    yNorm,
                    wNorm,
                    hNorm,
                    lockAspect: true,
                    aspectInNorm,
                    opacity: 1,
                    bytes,
                    mime,
                    previewUrl,
                },
            ]);
            setSelectedId(id);
            setResult(null);
            toast.success(`تمت إضافة «${label}» فوق الصفحة ${currentPage}`);
        },
        [currentPage, pageSizes, registerUrl]
    );

    const handleAddTypedSignature = async () => {
        const trimmed = typedText.trim();
        if (!trimmed) {
            toast.error('يرجى كتابة نص التوقيع أولاً');
            return;
        }
        setGeneratingTyped(true);
        try {
            const rendered = await renderStyledSignaturePng(trimmed, {
                style: typedStyle,
                color: typedColor,
                fontSize: 44,
            });
            if (!mountedRef.current) return;
            addImageOverlay(
                rendered.pngBytes,
                'image/png',
                rendered.widthPt,
                rendered.heightPt,
                `توقيع: ${trimmed.slice(0, 18)}`,
                0.3
            );
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر إنشاء التوقيع المكتوب');
            }
        } finally {
            if (mountedRef.current) {
                setGeneratingTyped(false);
            }
        }
    };

    const handleStampUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++stampUploadSeqRef.current;
        setLoadingStamp(true);
        try {
            const norm = await normalizeImageFileToPdfInput(file);
            if (!mountedRef.current || seq !== stampUploadSeqRef.current) {
                revokePreviewUrl(norm.previewUrl);
                return;
            }
            if (stampUrlRef.current) {
                releaseUrl(stampUrlRef.current);
            }
            stampUrlRef.current = norm.previewUrl;
            registerUrl(norm.previewUrl);
            setUploadedStamp({
                name: file.name,
                size: file.size,
                width: norm.width,
                height: norm.height,
                mime: norm.mime,
                bytes: norm.bytes,
                previewUrl: norm.previewUrl,
            });
            toast.success('تم تجهيز صورة الختم بنجاح');
        } catch {
            if (!mountedRef.current || seq !== stampUploadSeqRef.current) return;
            toast.error('تعذر قراءة صورة الختم — يرجى استخدام PNG أو JPEG أو WebP');
        } finally {
            if (mountedRef.current && seq === stampUploadSeqRef.current) {
                setLoadingStamp(false);
            }
        }
    };

    const handleAddUploadedStamp = () => {
        if (!uploadedStamp) return;
        addImageOverlay(
            uploadedStamp.bytes,
            uploadedStamp.mime,
            uploadedStamp.width,
            uploadedStamp.height,
            `ختم: ${uploadedStamp.name.slice(0, 18)}`,
            0.22
        );
    };

    const handleUpdateOverlay = useCallback((id: string, patch: Partial<PlacedOverlay>) => {
        setOverlays((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
        setResult(null);
    }, []);

    const handleDeleteOverlay = useCallback(
        (id: string) => {
            const url = overlayUrlsRef.current.get(id);
            if (url) {
                overlayUrlsRef.current.delete(id);
                releaseUrl(url);
            }
            setOverlays((prev) => prev.filter((item) => item.id !== id));
            setSelectedId((prev) => (prev === id ? null : prev));
            setResult(null);
        },
        [releaseUrl]
    );

    const handleExport = async () => {
        if (!fileBytes || overlays.length === 0) {
            toast.error('يرجى رفع ملف PDF وإضافة توقيع أو ختم واحد على الأقل');
            return;
        }
        setExporting(true);
        try {
            const outBytes = await applyVisualOverlaysToPdf(fileBytes, toCoreOverlayItems(overlays));
            if (!mountedRef.current) return;
            const outName = `${stripPdfExtension(fileName)}-signed.pdf`;
            setResult({ bytes: outBytes, filename: outName, pageCount });
            downloadUint8Array(outBytes, outName);
            toast.success('تم توقيع ملف PDF وتصديره بنجاح');
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر تصدير الملف الموقع');
            }
        } finally {
            if (mountedRef.current) {
                setExporting(false);
            }
        }
    };

    return (
        <div data-testid="pdf-sign-tool">
            <ToolShell
                layout="split"
                results={
                    <OverlayInspectorPanel
                        toolId="pdf-sign"
                        hasPdf={Boolean(fileBytes)}
                        items={overlays}
                        selectedId={selectedId}
                        exporting={exporting}
                        exportLabel="حفظ وتنزيل PDF الموقع"
                        exportTestId="sign-export-btn"
                        result={result}
                        suggestedTargets={[
                            'pdf-protect',
                            'pdf-header-footer',
                            'pdf-annotate',
                            'pdf-compress',
                            'pdf-page-num',
                        ]}
                        onSelect={(id, pageIdx) => {
                            setSelectedId(id);
                            setCurrentPage(pageIdx + 1);
                        }}
                        onUpdateItem={handleUpdateOverlay}
                        onDeleteItem={handleDeleteOverlay}
                        onExport={handleExport}
                    />
                }
            >
                <div className="space-y-5">
                    <LocalPrivacyBadge />
                    <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                    <FileDropzone
                        accept="application/pdf,.pdf"
                        label="اسحب ملف PDF هنا أو اضغط لاختياره"
                        sublabel="للتوقيع الحر أو المكتوب أو إضافة ختم PNG شفاف محلياً"
                        onFiles={handlePdfFiles}
                        selectedSummary={
                            fileBytes
                                ? { name: fileName, size: fileBytes.byteLength, pages: pageCount }
                                : null
                        }
                        onClear={handleClearPdf}
                    />

                    {/* Signature / Stamp Creator */}
                    <div className="p-4 rounded-2xl bg-surface-base border border-border-subtle space-y-4">
                        <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface-raised border border-border-subtle">
                            <button
                                type="button"
                                data-testid="sign-tab-draw"
                                onClick={() => setSignTab('draw')}
                                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold font-cairo transition-colors cursor-pointer ${
                                    signTab === 'draw'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>رسم حر</span>
                            </button>
                            <button
                                type="button"
                                data-testid="sign-tab-typed"
                                onClick={() => setSignTab('typed')}
                                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold font-cairo transition-colors cursor-pointer ${
                                    signTab === 'typed'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Type className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>توقيع مكتوب</span>
                            </button>
                            <button
                                type="button"
                                data-testid="sign-tab-upload"
                                onClick={() => setSignTab('upload')}
                                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold font-cairo transition-colors cursor-pointer ${
                                    signTab === 'upload'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Stamp className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>رفع ختم / صورة</span>
                            </button>
                        </div>

                        {signTab === 'draw' && (
                            <FreehandSignaturePad
                                disabled={!fileBytes}
                                onAddSignature={(bytes, w, h) =>
                                    addImageOverlay(bytes, 'image/png', w, h, 'توقيع مرسوم', 0.28)
                                }
                            />
                        )}

                        {signTab === 'typed' && (
                            <div className="space-y-3">
                                <ToolInputRow label="اكتب اسمك أو نص التوقيع (عربي أو إنجليزي)">
                                    <ToolInput
                                        data-testid="signature-typed-input"
                                        value={typedText}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setTypedText(val);
                                            if (!val.trim()) {
                                                typedPreviewSeqRef.current += 1;
                                                if (typedPreviewUrlRef.current) {
                                                    revokePreviewUrl(typedPreviewUrlRef.current);
                                                    typedPreviewUrlRef.current = null;
                                                }
                                                setTypedPreviewUrl('');
                                            }
                                        }}
                                        placeholder="مثال: أحمد العتيبي"
                                    />
                                </ToolInputRow>

                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-1.5">
                                        {(
                                            [
                                                { id: 'classic', label: 'كلاسيكي' },
                                                { id: 'modern', label: 'عصري' },
                                                { id: 'calligraphy', label: 'خطي' },
                                            ] as const
                                        ).map((st) => (
                                            <button
                                                key={st.id}
                                                type="button"
                                                onClick={() => setTypedStyle(st.id)}
                                                className={`px-3 py-1.5 rounded-lg text-xs font-bold font-cairo border transition-colors cursor-pointer ${
                                                    typedStyle === st.id
                                                        ? 'bg-brand-primary text-white border-brand-primary'
                                                        : 'bg-surface-raised text-text-muted border-border-subtle hover:text-text-primary'
                                                }`}
                                            >
                                                {st.label}
                                            </button>
                                        ))}
                                    </div>

                                    <div className="flex items-center gap-1.5">
                                        {INK_SWATCHES.map((swatch) => (
                                            <button
                                                key={swatch}
                                                type="button"
                                                onClick={() => setTypedColor(swatch)}
                                                aria-label={`لون التوقيع ${swatch}`}
                                                style={{ backgroundColor: swatch }}
                                                className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                                                    typedColor === swatch
                                                        ? 'border-brand-primary scale-110'
                                                        : 'border-border-subtle'
                                                }`}
                                            />
                                        ))}
                                        <input
                                            type="color"
                                            value={typedColor}
                                            onChange={(e) => setTypedColor(e.target.value)}
                                            aria-label="اختيار لون توقيع مخصص"
                                            className="w-7 h-7 rounded-lg border border-border-subtle bg-transparent cursor-pointer"
                                        />
                                    </div>
                                </div>

                                <div className="h-24 rounded-xl bg-white border border-border-subtle flex items-center justify-center p-3 overflow-hidden">
                                    {Boolean(typedText.trim() && typedPreviewUrl) ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={typedPreviewUrl}
                                            alt="معاينة التوقيع المكتوب"
                                            className="max-h-full max-w-full object-contain"
                                        />
                                    ) : (
                                        <span
                                            style={{ color: typedColor }}
                                            className={`text-2xl font-cairo select-none ${
                                                typedStyle === 'calligraphy'
                                                    ? 'italic font-extrabold'
                                                    : typedStyle === 'classic'
                                                      ? 'italic font-semibold'
                                                      : 'font-bold'
                                            }`}
                                        >
                                            {typedText.trim() || 'معاينة التوقيع'}
                                        </span>
                                    )}
                                </div>

                                <div className="flex justify-end">
                                    <ToolButton
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        data-testid="sign-add-overlay-btn"
                                        disabled={!fileBytes || !typedText.trim() || generatingTyped}
                                        onClick={handleAddTypedSignature}
                                    >
                                        {generatingTyped ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                        ) : (
                                            <FileSignature className="w-3.5 h-3.5" aria-hidden="true" />
                                        )}
                                        <span>إضافة التوقيع للصفحة</span>
                                    </ToolButton>
                                </div>
                            </div>
                        )}

                        {signTab === 'upload' && (
                            <div className="space-y-3">
                                <FileDropzone
                                    accept="image/png,image/jpeg,image/webp"
                                    label="ارفع صورة توقيع أو ختم PNG شفاف"
                                    sublabel="يدعم PNG و JPEG و WebP مع الحفاظ على الشفافية"
                                    onFiles={handleStampUpload}
                                    selectedSummary={
                                        uploadedStamp
                                            ? { name: uploadedStamp.name, size: uploadedStamp.size }
                                            : null
                                    }
                                    onClear={() => {
                                        stampUploadSeqRef.current += 1;
                                        if (stampUrlRef.current) {
                                            releaseUrl(stampUrlRef.current);
                                            stampUrlRef.current = null;
                                        }
                                        setUploadedStamp(null);
                                    }}
                                />

                                {uploadedStamp && (
                                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-raised border border-border-subtle">
                                        <div className="h-14 w-24 rounded-lg bg-white border border-border-subtle flex items-center justify-center p-1 overflow-hidden">
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img
                                                src={uploadedStamp.previewUrl}
                                                alt={uploadedStamp.name}
                                                className="max-h-full max-w-full object-contain"
                                            />
                                        </div>
                                        <ToolButton
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            data-testid="sign-add-overlay-btn"
                                            disabled={!fileBytes || loadingStamp}
                                            onClick={handleAddUploadedStamp}
                                        >
                                            <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>إضافة الختم للصفحة</span>
                                        </ToolButton>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Live Interactive Page Preview */}
                    <PdfPagePreview
                        bytes={fileBytes}
                        pageNumber={currentPage}
                        totalPages={pageCount}
                        onPageChange={setCurrentPage}
                        maxWidth={660}
                        renderOverlay={(dims) => (
                            <InteractiveOverlayLayer
                                dims={dims}
                                items={overlays}
                                currentPageIndex={Math.max(0, currentPage - 1)}
                                selectedId={selectedId}
                                onSelect={setSelectedId}
                                onUpdateItem={handleUpdateOverlay}
                                onDeleteItem={handleDeleteOverlay}
                            />
                        )}
                    />
                </div>
            </ToolShell>
        </div>
    );
}

// ------------------------------------------------------------------
// 2. Fill & Annotate PDF (pdf-annotate)
// ------------------------------------------------------------------

function PdfAnnotateTool() {
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [pageCount, setPageCount] = useState<number>(0);
    const [pageSizes, setPageSizes] = useState<VisualPageSize[]>([]);
    const [currentPage, setCurrentPage] = useState<number>(1);

    const [activeTab, setActiveTab] = useState<'text' | 'date' | 'badge' | 'shape'>('text');

    // Text mode state
    const [noteText, setNoteText] = useState<string>('تمت المراجعة والاعتماد');
    const [noteFontSize, setNoteFontSize] = useState<number>(16);
    const [noteColor, setNoteColor] = useState<string>('#0f172a');
    const [noteHasBg, setNoteHasBg] = useState<boolean>(false);
    const [noteBgColor, setNoteBgColor] = useState<string>('#fef08a');

    // Date mode state (pure lazy initializer)
    const [todayInfo] = useState(() => getTodayHijri());
    const [dateArabicDigits, setDateArabicDigits] = useState<boolean>(true);
    const [dateColor, setDateColor] = useState<string>('#0f766e');

    // Badge mode state
    const [badgeLabel, setBadgeLabel] = useState<string>('');
    const [badgeSize, setBadgeSize] = useState<number>(28);
    const [checkColor, setCheckColor] = useState<string>('#059669');
    const [crossColor, setCrossColor] = useState<string>('#dc2626');

    // Highlight / Box mode state
    const [shapeColor, setShapeColor] = useState<string>('#facc15');
    const [shapeOpacity, setShapeOpacity] = useState<number>(0.35);
    const [shapeBorderWidth, setShapeBorderWidth] = useState<number>(2);

    const [addingItem, setAddingItem] = useState<boolean>(false);
    const [overlays, setOverlays] = useState<PlacedOverlay[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [exporting, setExporting] = useState<boolean>(false);
    const [result, setResult] = useState<ExportResult | null>(null);

    const mountedRef = useRef(true);
    const uploadSeqRef = useRef(0);
    const overlayUrlsRef = useRef<Map<string, string>>(new Map());
    const trackedUrlsRef = useRef<Set<string>>(new Set());

    const registerUrl = useCallback((url: string) => {
        if (url) trackedUrlsRef.current.add(url);
    }, []);

    const releaseUrl = useCallback((url?: string) => {
        if (!url) return;
        trackedUrlsRef.current.delete(url);
        revokePreviewUrl(url);
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        const urls = trackedUrlsRef.current;
        const overlayUrls = overlayUrlsRef.current;
        return () => {
            mountedRef.current = false;
            urls.forEach((u) => revokePreviewUrl(u));
            urls.clear();
            overlayUrls.clear();
        };
    }, []);

    const clearOverlays = useCallback(() => {
        overlayUrlsRef.current.forEach((url) => releaseUrl(url));
        overlayUrlsRef.current.clear();
        setOverlays([]);
        setSelectedId(null);
    }, [releaseUrl]);

    const loadPdfBytes = useCallback(
        async (bytes: Uint8Array, name: string, reservedSeq?: number): Promise<boolean> => {
            const seq = reservedSeq ?? ++uploadSeqRef.current;
            try {
                const visibleSizes = await getPdfVisiblePageSizes(bytes);
                if (!mountedRef.current || seq !== uploadSeqRef.current) return false;
                const sizes: VisualPageSize[] = visibleSizes.map((p) => ({
                    visW: p.visW,
                    visH: p.visH,
                }));
                clearOverlays();
                setFileBytes(bytes);
                setFileName(name);
                setPageCount(visibleSizes.length);
                setPageSizes(sizes);
                setCurrentPage(1);
                setResult(null);
                return true;
            } catch {
                if (!mountedRef.current || seq !== uploadSeqRef.current) return false;
                toast.error('تعذر قراءة ملف PDF — تأكد من سلامة الملف وأنه غير محمي بكلمة مرور');
                return false;
            }
        },
        [clearOverlays]
    );

    const { incomingBanner, dismissBanner } = usePipelineIncoming('pdf-annotate', async (file) => {
        const ok = await loadPdfBytes(file.bytes, file.filename);
        if (!ok) throw new Error('invalid-pipeline-pdf');
    });

    const handlePdfFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (!mountedRef.current || seq !== uploadSeqRef.current) return;
            await loadPdfBytes(bytes, file.name, seq);
        } catch {
            if (!mountedRef.current || seq !== uploadSeqRef.current) return;
            toast.error('تعذر قراءة ملف PDF — تأكد من سلامة الملف وأنه غير محمي بكلمة مرور');
        }
    };

    const handleClearPdf = () => {
        uploadSeqRef.current += 1;
        clearOverlays();
        setFileBytes(null);
        setFileName('');
        setPageCount(0);
        setPageSizes([]);
        setCurrentPage(1);
        setResult(null);
    };

    const pushImageAnnotation = useCallback(
        (bytes: Uint8Array, widthPt: number, heightPt: number, label: string, defaultWNorm: number) => {
            if (!mountedRef.current) return;
            const pageIdx = Math.max(0, currentPage - 1);
            const { wNorm, hNorm, aspectInNorm } = computeAspectNormSize(
                widthPt,
                heightPt,
                pageSizes[pageIdx],
                defaultWNorm
            );
            const previewUrl = createObjectPreviewUrl(bytes, 'image/png');
            registerUrl(previewUrl);
            const id = createOverlayId('ann');
            if (previewUrl) {
                overlayUrlsRef.current.set(id, previewUrl);
            }

            setOverlays((prev) => {
                const offset = (prev.length % 5) * 0.03;
                const xNorm = floor4(clampNum(0.15 + offset, 0.02, Math.max(0, 1 - wNorm)));
                const yNorm = floor4(clampNum(0.15 + offset, 0.02, Math.max(0, 1 - hNorm)));
                return [
                    ...prev,
                    {
                        id,
                        kind: 'image',
                        label,
                        pageIndex: pageIdx,
                        applyToAllPages: false,
                        xNorm,
                        yNorm,
                        wNorm,
                        hNorm,
                        lockAspect: true,
                        aspectInNorm,
                        opacity: 1,
                        bytes,
                        mime: 'image/png',
                        previewUrl,
                    },
                ];
            });
            setSelectedId(id);
            setResult(null);
            toast.success(`تمت إضافة «${label}» على الصفحة ${currentPage}`);
        },
        [currentPage, pageSizes, registerUrl]
    );

    const handleAddTextNote = async () => {
        const trimmed = noteText.trim();
        if (!trimmed) {
            toast.error('يرجى كتابة النص أولاً');
            return;
        }
        setAddingItem(true);
        try {
            const rendered = await renderArabicTextPng(trimmed, {
                fontSize: noteFontSize,
                color: noteColor,
                maxWidthPt: 340,
                backgroundColor: noteHasBg ? noteBgColor : undefined,
                paddingPt: noteHasBg ? 8 : 4,
            });
            if (!mountedRef.current) return;
            const pageIdx = Math.max(0, currentPage - 1);
            const pageW = Math.max(1, pageSizes[pageIdx]?.visW ?? 595.28);
            const naturalWNorm = clampNum(rendered.widthPt / pageW, 0.12, 0.65);
            pushImageAnnotation(
                rendered.pngBytes,
                rendered.widthPt,
                rendered.heightPt,
                `نص: ${trimmed.slice(0, 18)}`,
                naturalWNorm
            );
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر إنشاء التعليق النصي');
            }
        } finally {
            if (mountedRef.current) {
                setAddingItem(false);
            }
        }
    };

    const hijriLabel = dateArabicDigits
        ? toArabicIndicDigits(todayInfo.hijriFormattedAr)
        : todayInfo.hijriFormattedAr;
    const gregorianLabel = dateArabicDigits
        ? toArabicIndicDigits(todayInfo.gregorianFormattedAr)
        : todayInfo.gregorianFormattedAr;

    const handleAddDateBadge = async (kind: 'hijri' | 'gregorian') => {
        const label = kind === 'hijri' ? hijriLabel : gregorianLabel;
        setAddingItem(true);
        try {
            const rendered = await renderBadgePng('date', {
                label,
                color: dateColor,
                sizePt: 26,
            });
            if (!mountedRef.current) return;
            pushImageAnnotation(
                rendered.pngBytes,
                rendered.widthPt,
                rendered.heightPt,
                kind === 'hijri' ? `تاريخ هجري (${label})` : `تاريخ ميلادي (${label})`,
                0.24
            );
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر إنشاء ختم التاريخ');
            }
        } finally {
            if (mountedRef.current) {
                setAddingItem(false);
            }
        }
    };

    const handleAddSymbolBadge = async (kind: 'check' | 'cross') => {
        const trimmedLabel = badgeLabel.trim();
        const color = kind === 'check' ? checkColor : crossColor;
        setAddingItem(true);
        try {
            const rendered = await renderBadgePng(kind, {
                label: trimmedLabel || undefined,
                color,
                sizePt: badgeSize,
            });
            if (!mountedRef.current) return;
            const defaultW = trimmedLabel ? 0.18 : 0.07;
            pushImageAnnotation(
                rendered.pngBytes,
                rendered.widthPt,
                rendered.heightPt,
                kind === 'check'
                    ? trimmedLabel
                        ? `صح ✓ ${trimmedLabel}`
                        : 'علامة صح ✓'
                    : trimmedLabel
                      ? `خطأ ✗ ${trimmedLabel}`
                      : 'علامة خطأ ✗',
                defaultW
            );
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر إنشاء العلامة');
            }
        } finally {
            if (mountedRef.current) {
                setAddingItem(false);
            }
        }
    };

    const handleAddShape = (mode: 'highlight' | 'box') => {
        const pageIdx = Math.max(0, currentPage - 1);
        const id = createOverlayId(mode);
        const wNorm = mode === 'highlight' ? 0.34 : 0.28;
        const hNorm = mode === 'highlight' ? 0.05 : 0.16;

        setOverlays((prev) => {
            const offset = (prev.length % 5) * 0.03;
            return [
                ...prev,
                {
                    id,
                    kind: 'rect',
                    label: mode === 'highlight' ? 'تظليل شفاف' : 'مربع بإطار',
                    pageIndex: pageIdx,
                    applyToAllPages: false,
                    xNorm: floor4(clampNum(0.18 + offset, 0.02, Math.max(0, 1 - wNorm))),
                    yNorm: floor4(clampNum(0.24 + offset, 0.02, Math.max(0, 1 - hNorm))),
                    wNorm,
                    hNorm,
                    lockAspect: false,
                    opacity: mode === 'highlight' ? shapeOpacity : 0.95,
                    fillColor: mode === 'highlight' ? shapeColor : 'transparent',
                    fillOpacity: mode === 'highlight' ? shapeOpacity : 0,
                    borderColor: mode === 'box' ? shapeColor : undefined,
                    borderWidth: mode === 'box' ? shapeBorderWidth : 0,
                    borderOpacity: mode === 'box' ? 0.95 : 0,
                },
            ];
        });
        setSelectedId(id);
        setResult(null);
        toast.success(
            mode === 'highlight'
                ? `تمت إضافة تظليل شفاف على الصفحة ${currentPage}`
                : `تمت إضافة مربع بإطار على الصفحة ${currentPage}`
        );
    };

    const handleUpdateOverlay = useCallback((id: string, patch: Partial<PlacedOverlay>) => {
        setOverlays((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
        setResult(null);
    }, []);

    const handleDeleteOverlay = useCallback(
        (id: string) => {
            const url = overlayUrlsRef.current.get(id);
            if (url) {
                overlayUrlsRef.current.delete(id);
                releaseUrl(url);
            }
            setOverlays((prev) => prev.filter((item) => item.id !== id));
            setSelectedId((prev) => (prev === id ? null : prev));
            setResult(null);
        },
        [releaseUrl]
    );

    const handleExport = async () => {
        if (!fileBytes || overlays.length === 0) {
            toast.error('يرجى رفع ملف PDF وإضافة تعليق واحد على الأقل');
            return;
        }
        setExporting(true);
        try {
            const outBytes = await applyVisualOverlaysToPdf(fileBytes, toCoreOverlayItems(overlays));
            if (!mountedRef.current) return;
            const outName = `${stripPdfExtension(fileName)}-annotated.pdf`;
            setResult({ bytes: outBytes, filename: outName, pageCount });
            downloadUint8Array(outBytes, outName);
            toast.success('تم حفظ التعليقات داخل ملف PDF بنجاح');
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر تصدير الملف المعدل');
            }
        } finally {
            if (mountedRef.current) {
                setExporting(false);
            }
        }
    };

    return (
        <div data-testid="pdf-annotate-tool">
            <ToolShell
                layout="split"
                results={
                    <OverlayInspectorPanel
                        toolId="pdf-annotate"
                        hasPdf={Boolean(fileBytes)}
                        items={overlays}
                        selectedId={selectedId}
                        exporting={exporting}
                        exportLabel="حفظ وتنزيل PDF المعدّل"
                        exportTestId="annotate-export-btn"
                        result={result}
                        suggestedTargets={[
                            'pdf-sign',
                            'pdf-header-footer',
                            'pdf-protect',
                            'pdf-compress',
                            'pdf-redact',
                        ]}
                        onSelect={(id, pageIdx) => {
                            setSelectedId(id);
                            setCurrentPage(pageIdx + 1);
                        }}
                        onUpdateItem={handleUpdateOverlay}
                        onDeleteItem={handleDeleteOverlay}
                        onExport={handleExport}
                    />
                }
            >
                <div className="space-y-5">
                    <LocalPrivacyBadge />
                    <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                    <FileDropzone
                        accept="application/pdf,.pdf"
                        label="اسحب ملف PDF هنا أو اضغط لاختياره"
                        sublabel="لإضافة نصوص عربية، تواريخ هجرية وميلادية، علامات ✓/✗، وتظليلات محلياً"
                        onFiles={handlePdfFiles}
                        selectedSummary={
                            fileBytes
                                ? { name: fileName, size: fileBytes.byteLength, pages: pageCount }
                                : null
                        }
                        onClear={handleClearPdf}
                    />

                    {/* Annotation Creator */}
                    <div className="p-4 rounded-2xl bg-surface-base border border-border-subtle space-y-4">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-surface-raised border border-border-subtle">
                            <button
                                type="button"
                                data-testid="annotate-tab-text"
                                onClick={() => setActiveTab('text')}
                                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold font-cairo transition-colors cursor-pointer ${
                                    activeTab === 'text'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Type className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>نص عربي/إنجليزي</span>
                            </button>
                            <button
                                type="button"
                                data-testid="annotate-tab-date"
                                onClick={() => setActiveTab('date')}
                                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold font-cairo transition-colors cursor-pointer ${
                                    activeTab === 'date'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تاريخ هجري/ميلادي</span>
                            </button>
                            <button
                                type="button"
                                data-testid="annotate-tab-badge"
                                onClick={() => setActiveTab('badge')}
                                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold font-cairo transition-colors cursor-pointer ${
                                    activeTab === 'badge'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>علامات ✓ / ✗</span>
                            </button>
                            <button
                                type="button"
                                data-testid="annotate-tab-shape"
                                onClick={() => setActiveTab('shape')}
                                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-bold font-cairo transition-colors cursor-pointer ${
                                    activeTab === 'shape'
                                        ? 'bg-brand-primary text-white shadow-sm'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Highlighter className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تظليل ومربع</span>
                            </button>
                        </div>

                        {activeTab === 'text' && (
                            <div className="space-y-3">
                                <ToolInputRow label="النص المراد إضافته (يدعم عدة أسطر واتجاه RTL)">
                                    <ToolTextarea
                                        data-testid="annotate-text-input"
                                        value={noteText}
                                        onChange={(e) => setNoteText(e.target.value)}
                                        placeholder="اكتب التعليق أو الحقل النصي هنا..."
                                        className="min-h-[82px]"
                                    />
                                </ToolInputRow>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                                    <ToolInputRow label={`حجم الخط (${noteFontSize} pt)`}>
                                        <input
                                            type="range"
                                            min={10}
                                            max={40}
                                            value={noteFontSize}
                                            onChange={(e) => setNoteFontSize(Number(e.target.value))}
                                            className="w-full accent-brand-primary"
                                        />
                                    </ToolInputRow>

                                    <div className="space-y-1.5">
                                        <span className="block text-xs font-bold text-text-primary font-cairo">
                                            لون النص
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            {ANNOTATE_TEXT_SWATCHES.map((sw) => (
                                                <button
                                                    key={sw}
                                                    type="button"
                                                    onClick={() => setNoteColor(sw)}
                                                    aria-label={`لون النص ${sw}`}
                                                    style={{ backgroundColor: sw }}
                                                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                                                        noteColor === sw
                                                            ? 'border-brand-primary scale-110'
                                                            : 'border-border-subtle'
                                                    }`}
                                                />
                                            ))}
                                            <input
                                                type="color"
                                                value={noteColor}
                                                onChange={(e) => setNoteColor(e.target.value)}
                                                aria-label="اختيار لون نص مخصص"
                                                className="w-7 h-7 rounded-lg border border-border-subtle bg-transparent cursor-pointer"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <ToolCheckbox
                                            label="إضافة خلفية ملوّنة للنص"
                                            checked={noteHasBg}
                                            onChange={setNoteHasBg}
                                        />
                                        {noteHasBg && (
                                            <input
                                                type="color"
                                                value={noteBgColor}
                                                onChange={(e) => setNoteBgColor(e.target.value)}
                                                aria-label="لون خلفية النص"
                                                className="w-9 h-9 rounded-lg border border-border-subtle bg-transparent cursor-pointer"
                                            />
                                        )}
                                    </div>

                                    <ToolButton
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        disabled={!fileBytes || !noteText.trim() || addingItem}
                                        onClick={handleAddTextNote}
                                    >
                                        {addingItem ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                        ) : (
                                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                        )}
                                        <span>إضافة النص للصفحة</span>
                                    </ToolButton>
                                </div>
                            </div>
                        )}

                        {activeTab === 'date' && (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-2">
                                        <div className="text-[11px] font-bold text-text-muted">
                                            التاريخ الهجري (أم القرى)
                                        </div>
                                        <div className="text-sm font-extrabold text-text-primary">
                                            {hijriLabel}
                                        </div>
                                        <ToolButton
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            data-testid="annotate-add-hijri-btn"
                                            disabled={!fileBytes || addingItem}
                                            onClick={() => handleAddDateBadge('hijri')}
                                            className="w-full"
                                        >
                                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>إضافة التاريخ الهجري</span>
                                        </ToolButton>
                                    </div>

                                    <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle space-y-2">
                                        <div className="text-[11px] font-bold text-text-muted">
                                            التاريخ الميلادي
                                        </div>
                                        <div className="text-sm font-extrabold text-text-primary">
                                            {gregorianLabel}
                                        </div>
                                        <ToolButton
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            data-testid="annotate-add-gregorian-btn"
                                            disabled={!fileBytes || addingItem}
                                            onClick={() => handleAddDateBadge('gregorian')}
                                            className="w-full"
                                        >
                                            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                                            <span>إضافة التاريخ الميلادي</span>
                                        </ToolButton>
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <ToolCheckbox
                                        label="أرقام عربية (١، ٢، ٣)"
                                        checked={dateArabicDigits}
                                        onChange={setDateArabicDigits}
                                    />
                                    <div className="flex items-center gap-1.5">
                                        {ANNOTATE_TEXT_SWATCHES.map((sw) => (
                                            <button
                                                key={sw}
                                                type="button"
                                                onClick={() => setDateColor(sw)}
                                                aria-label={`لون ختم التاريخ ${sw}`}
                                                style={{ backgroundColor: sw }}
                                                className={`w-7 h-7 rounded-lg border-2 cursor-pointer ${
                                                    dateColor === sw
                                                        ? 'border-brand-primary scale-110'
                                                        : 'border-border-subtle'
                                                }`}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'badge' && (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <ToolInputRow label="نص قصير اختياري بجانب العلامة">
                                        <ToolInput
                                            value={badgeLabel}
                                            onChange={(e) => setBadgeLabel(e.target.value)}
                                            placeholder="مثال: موافق / مرفوض (اختياري)"
                                        />
                                    </ToolInputRow>

                                    <ToolInputRow label={`حجم العلامة (${badgeSize} pt)`}>
                                        <input
                                            type="range"
                                            min={18}
                                            max={48}
                                            value={badgeSize}
                                            onChange={(e) => setBadgeSize(Number(e.target.value))}
                                            className="w-full accent-brand-primary mt-2"
                                        />
                                    </ToolInputRow>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="color"
                                            value={checkColor}
                                            onChange={(e) => setCheckColor(e.target.value)}
                                            aria-label="لون علامة صح"
                                            className="w-9 h-9 rounded-lg border border-border-subtle bg-transparent cursor-pointer shrink-0"
                                        />
                                        <ToolButton
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            data-testid="annotate-add-check-btn"
                                            disabled={!fileBytes || addingItem}
                                            onClick={() => handleAddSymbolBadge('check')}
                                            className="flex-1"
                                        >
                                            <Check className="w-4 h-4" aria-hidden="true" />
                                            <span>إضافة علامة صح ✓</span>
                                        </ToolButton>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <input
                                            type="color"
                                            value={crossColor}
                                            onChange={(e) => setCrossColor(e.target.value)}
                                            aria-label="لون علامة خطأ"
                                            className="w-9 h-9 rounded-lg border border-border-subtle bg-transparent cursor-pointer shrink-0"
                                        />
                                        <ToolButton
                                            type="button"
                                            variant="secondary"
                                            size="sm"
                                            data-testid="annotate-add-cross-btn"
                                            disabled={!fileBytes || addingItem}
                                            onClick={() => handleAddSymbolBadge('cross')}
                                            className="flex-1"
                                        >
                                            <X className="w-4 h-4" aria-hidden="true" />
                                            <span>إضافة علامة خطأ ✗</span>
                                        </ToolButton>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'shape' && (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-1.5">
                                        {HIGHLIGHT_SWATCHES.map((sw) => (
                                            <button
                                                key={sw}
                                                type="button"
                                                onClick={() => setShapeColor(sw)}
                                                aria-label={`لون التظليل ${sw}`}
                                                style={{ backgroundColor: sw }}
                                                className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                                                    shapeColor === sw
                                                        ? 'border-brand-primary scale-110'
                                                        : 'border-border-subtle'
                                                }`}
                                            />
                                        ))}
                                        <input
                                            type="color"
                                            value={shapeColor}
                                            onChange={(e) => setShapeColor(e.target.value)}
                                            aria-label="اختيار لون تظليل مخصص"
                                            className="w-7 h-7 rounded-lg border border-border-subtle bg-transparent cursor-pointer"
                                        />
                                    </div>

                                    <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
                                        <label className="flex items-center gap-1.5">
                                            <span>الشفافية ({Math.round(shapeOpacity * 100)}%)</span>
                                            <input
                                                type="range"
                                                min={15}
                                                max={85}
                                                value={Math.round(shapeOpacity * 100)}
                                                onChange={(e) =>
                                                    setShapeOpacity(Number(e.target.value) / 100)
                                                }
                                                className="w-20 accent-brand-primary"
                                            />
                                        </label>
                                        <label className="flex items-center gap-1.5">
                                            <span>الإطار ({shapeBorderWidth} pt)</span>
                                            <input
                                                type="range"
                                                min={1}
                                                max={8}
                                                value={shapeBorderWidth}
                                                onChange={(e) =>
                                                    setShapeBorderWidth(Number(e.target.value))
                                                }
                                                className="w-16 accent-brand-primary"
                                            />
                                        </label>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <ToolButton
                                        type="button"
                                        variant="primary"
                                        size="sm"
                                        data-testid="annotate-add-highlight-btn"
                                        disabled={!fileBytes}
                                        onClick={() => handleAddShape('highlight')}
                                    >
                                        <Highlighter className="w-4 h-4" aria-hidden="true" />
                                        <span>إضافة تظليل شفاف</span>
                                    </ToolButton>

                                    <ToolButton
                                        type="button"
                                        variant="secondary"
                                        size="sm"
                                        data-testid="annotate-add-box-btn"
                                        disabled={!fileBytes}
                                        onClick={() => handleAddShape('box')}
                                    >
                                        <Square className="w-4 h-4" aria-hidden="true" />
                                        <span>إضافة مربع بإطار</span>
                                    </ToolButton>
                                </div>
                            </div>
                        )}
                    </div>

                    <PdfPagePreview
                        bytes={fileBytes}
                        pageNumber={currentPage}
                        totalPages={pageCount}
                        onPageChange={setCurrentPage}
                        maxWidth={660}
                        renderOverlay={(dims) => (
                            <InteractiveOverlayLayer
                                dims={dims}
                                items={overlays}
                                currentPageIndex={Math.max(0, currentPage - 1)}
                                selectedId={selectedId}
                                onSelect={setSelectedId}
                                onUpdateItem={handleUpdateOverlay}
                                onDeleteItem={handleDeleteOverlay}
                            />
                        )}
                    />
                </div>
            </ToolShell>
        </div>
    );
}

// ------------------------------------------------------------------
// 3. Header, Footer & Page Numbering (pdf-header-footer)
// ------------------------------------------------------------------

interface HeaderFooterPreviewOverlayProps {
    dims: PdfPagePreviewDimensions;
    isPageIncluded: boolean;
    headerLeft: string;
    headerCenter: string;
    headerRight: string;
    footerLeft: string;
    footerCenter: string;
    footerRight: string;
    fontSize: number;
    color: string;
    opacity: number;
    marginX: number;
    marginY: number;
    logoPreviewUrl: string | null;
    logoPlacement: HeaderFooterSlot;
    logoHeightPt: number;
}

function HeaderFooterPreviewOverlay({
    dims,
    isPageIncluded,
    headerLeft,
    headerCenter,
    headerRight,
    footerLeft,
    footerCenter,
    footerRight,
    fontSize,
    color,
    opacity,
    marginX,
    marginY,
    logoPreviewUrl,
    logoPlacement,
    logoHeightPt,
}: HeaderFooterPreviewOverlayProps) {
    const scale = dims.widthPt > 0 ? dims.widthPx / dims.widthPt : 1;
    const padX = Math.min(marginX * scale, dims.widthPx * 0.35);
    const padY = Math.min(marginY * scale, dims.heightPx * 0.35);
    const scaledFontPx = Math.max(7, fontSize * scale);
    const scaledLogoH = Math.max(10, Math.min(logoHeightPt * scale, dims.heightPx * 0.22));

    if (!isPageIncluded) {
        return (
            <div
                data-testid="hf-preview-overlay"
                dir="rtl"
                className="w-full h-full pointer-events-none flex items-start justify-center p-3"
            >
                <span className="px-2.5 py-1 rounded-full bg-surface-raised/90 border border-border-subtle text-[11px] font-bold font-cairo text-text-muted shadow-sm">
                    هذه الصفحة مستثناة من الترويسة والتذييل
                </span>
            </div>
        );
    }

    const renderSlotContent = (slot: HeaderFooterSlot, text: string, align: 'left' | 'center' | 'right') => {
        const hasLogo = Boolean(logoPreviewUrl) && logoPlacement === slot;
        if (!text && !hasLogo) {
            return <div data-hf-slot={slot} className="min-w-0" />;
        }

        const justify =
            align === 'left'
                ? 'justify-start text-left'
                : align === 'right'
                  ? 'justify-end text-right'
                  : 'justify-center text-center';

        const stackClass =
            align === 'center' && hasLogo && text
                ? slot === 'footer-center'
                    ? 'flex-col-reverse gap-0.5'
                    : 'flex-col gap-0.5'
                : '';

        return (
            <div
                data-hf-slot={slot}
                className={`flex items-center gap-1.5 min-w-0 ${justify} ${stackClass}`}
            >
                {hasLogo && logoPreviewUrl && align !== 'right' && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={logoPreviewUrl}
                        alt="شعار الترويسة"
                        style={{ height: scaledLogoH }}
                        className="w-auto object-contain shrink-0"
                    />
                )}
                {text && (
                    <span
                        dir="auto"
                        className="font-cairo font-semibold truncate leading-tight"
                        style={{ fontSize: `${scaledFontPx}px`, color }}
                    >
                        {text}
                    </span>
                )}
                {hasLogo && logoPreviewUrl && align === 'right' && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                        src={logoPreviewUrl}
                        alt="شعار الترويسة"
                        style={{ height: scaledLogoH }}
                        className="w-auto object-contain shrink-0"
                    />
                )}
            </div>
        );
    };

    return (
        <div
            data-testid="hf-preview-overlay"
            className="w-full h-full pointer-events-none relative"
            style={{ opacity }}
        >
            {/* Header band (visual top, LTR 3-column grid: left | center | right) */}
            <div
                data-testid="hf-preview-header-row"
                dir="ltr"
                className="absolute inset-x-0 grid grid-cols-3 items-center gap-2"
                style={{ top: padY, paddingLeft: padX, paddingRight: padX }}
            >
                {renderSlotContent('header-left', headerLeft, 'left')}
                {renderSlotContent('header-center', headerCenter, 'center')}
                {renderSlotContent('header-right', headerRight, 'right')}
            </div>

            {/* Footer band (visual bottom, LTR 3-column grid: left | center | right) */}
            <div
                data-testid="hf-preview-footer-row"
                dir="ltr"
                className="absolute inset-x-0 grid grid-cols-3 items-center gap-2"
                style={{ bottom: padY, paddingLeft: padX, paddingRight: padX }}
            >
                {renderSlotContent('footer-left', footerLeft, 'left')}
                {renderSlotContent('footer-center', footerCenter, 'center')}
                {renderSlotContent('footer-right', footerRight, 'right')}
            </div>
        </div>
    );
}

type HfFieldKey =
    | 'headerRight'
    | 'headerCenter'
    | 'headerLeft'
    | 'footerRight'
    | 'footerCenter'
    | 'footerLeft';

function PdfHeaderFooterTool() {
    const [fileBytes, setFileBytes] = useState<Uint8Array | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [pageCount, setPageCount] = useState<number>(0);
    const [currentPage, setCurrentPage] = useState<number>(1);

    const [headerRight, setHeaderRight] = useState<string>('');
    const [headerCenter, setHeaderCenter] = useState<string>('');
    const [headerLeft, setHeaderLeft] = useState<string>('{date}');
    const [footerRight, setFooterRight] = useState<string>('');
    const [footerCenter, setFooterCenter] = useState<string>('صفحة {n} من {total}');
    const [footerLeft, setFooterLeft] = useState<string>('');
    const [activeField, setActiveField] = useState<HfFieldKey>('footerCenter');

    const [numeralStyle, setNumeralStyle] = useState<'arabic' | 'western'>('arabic');
    const [dateFormat, setDateFormat] = useState<'hijri' | 'gregorian' | 'iso'>('hijri');
    const [startNumber, setStartNumber] = useState<number>(1);
    const [skipFirstPage, setSkipFirstPage] = useState<boolean>(false);
    const [pageRange, setPageRange] = useState<string>('');

    const [fontSize, setFontSize] = useState<number>(10);
    const [color, setColor] = useState<string>('#1e293b');
    const [opacity, setOpacity] = useState<number>(0.9);
    const [marginX, setMarginX] = useState<number>(36);
    const [marginY, setMarginY] = useState<number>(24);

    const [logoAsset, setLogoAsset] = useState<UploadedImageAsset | null>(null);
    const [logoPlacement, setLogoPlacement] = useState<HeaderFooterSlot>('header-right');
    const [logoHeightPt, setLogoHeightPt] = useState<number>(26);

    const [exporting, setExporting] = useState<boolean>(false);
    const [result, setResult] = useState<ExportResult | null>(null);
    const [previewDateAnchor] = useState(() => new Date());

    const mountedRef = useRef(true);
    const uploadSeqRef = useRef(0);
    const logoUploadSeqRef = useRef(0);
    const logoUrlRef = useRef<string | null>(null);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            if (logoUrlRef.current) {
                revokePreviewUrl(logoUrlRef.current);
                logoUrlRef.current = null;
            }
        };
    }, []);

    const loadPdfBytes = useCallback(
        async (bytes: Uint8Array, name: string, reservedSeq?: number): Promise<boolean> => {
            const seq = reservedSeq ?? ++uploadSeqRef.current;
            try {
                const info = await getPdfInfo(bytes);
                if (!mountedRef.current || seq !== uploadSeqRef.current) return false;
                setFileBytes(bytes);
                setFileName(name);
                setPageCount(info.pageCount);
                setCurrentPage(1);
                setResult(null);
                return true;
            } catch {
                if (!mountedRef.current || seq !== uploadSeqRef.current) return false;
                toast.error('تعذر قراءة ملف PDF — تأكد من سلامة الملف وأنه غير محمي بكلمة مرور');
                return false;
            }
        },
        []
    );

    const { incomingBanner, dismissBanner } = usePipelineIncoming(
        'pdf-header-footer',
        async (file) => {
            const ok = await loadPdfBytes(file.bytes, file.filename);
            if (!ok) throw new Error('invalid-pipeline-pdf');
        }
    );

    const handlePdfFiles = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++uploadSeqRef.current;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            if (!mountedRef.current || seq !== uploadSeqRef.current) return;
            await loadPdfBytes(bytes, file.name, seq);
        } catch {
            if (!mountedRef.current || seq !== uploadSeqRef.current) return;
            toast.error('تعذر قراءة ملف PDF — تأكد من سلامة الملف وأنه غير محمي بكلمة مرور');
        }
    };

    const handleClearPdf = () => {
        uploadSeqRef.current += 1;
        setFileBytes(null);
        setFileName('');
        setPageCount(0);
        setCurrentPage(1);
        setResult(null);
    };

    const handleLogoUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        const seq = ++logoUploadSeqRef.current;
        try {
            const norm = await normalizeImageFileToPdfInput(file);
            if (!mountedRef.current || seq !== logoUploadSeqRef.current) {
                revokePreviewUrl(norm.previewUrl);
                return;
            }
            if (logoUrlRef.current) revokePreviewUrl(logoUrlRef.current);
            logoUrlRef.current = norm.previewUrl;
            setLogoAsset({
                name: file.name,
                size: file.size,
                width: norm.width,
                height: norm.height,
                mime: norm.mime,
                bytes: norm.bytes,
                previewUrl: norm.previewUrl,
            });
            setResult(null);
            toast.success('تم تحميل الشعار بنجاح');
        } catch {
            if (!mountedRef.current || seq !== logoUploadSeqRef.current) return;
            toast.error('تعذر قراءة صورة الشعار — يرجى استخدام PNG أو JPEG أو WebP');
        }
    };

    const handleClearLogo = () => {
        logoUploadSeqRef.current += 1;
        if (logoUrlRef.current) {
            revokePreviewUrl(logoUrlRef.current);
            logoUrlRef.current = null;
        }
        setLogoAsset(null);
        setResult(null);
    };

    const insertToken = (token: string) => {
        const append = (prev: string) => (prev ? `${prev} ${token}` : token);
        switch (activeField) {
            case 'headerRight':
                setHeaderRight(append);
                break;
            case 'headerCenter':
                setHeaderCenter(append);
                break;
            case 'headerLeft':
                setHeaderLeft(append);
                break;
            case 'footerRight':
                setFooterRight(append);
                break;
            case 'footerCenter':
                setFooterCenter(append);
                break;
            case 'footerLeft':
                setFooterLeft(append);
                break;
        }
        setResult(null);
    };

    const applyPreset = (preset: 'ar-pages' | 'en-pages' | 'official' | 'confidential') => {
        if (preset === 'ar-pages') {
            setNumeralStyle('arabic');
            setFooterCenter('صفحة {n} من {total}');
        } else if (preset === 'en-pages') {
            setNumeralStyle('western');
            setFooterCenter('{n} / {total}');
        } else if (preset === 'official') {
            setNumeralStyle('arabic');
            setHeaderRight('وثيقة رسمية');
            setHeaderLeft('{date}');
            setFooterCenter('صفحة {n} من {total}');
        } else {
            setNumeralStyle('arabic');
            setHeaderCenter('سري — للاستخدام الداخلي');
            setFooterLeft('{date}');
            setFooterRight('صفحة {n} من {total}');
        }
        setResult(null);
    };

    const targetPageIndices = useMemo(() => {
        if (pageCount <= 0) return [];
        let indices = parsePageRange(pageRange, pageCount);
        if (skipFirstPage) {
            indices = indices.filter((idx) => idx !== 0);
        }
        return indices;
    }, [pageRange, pageCount, skipFirstPage]);

    const currentPageIncluded = useMemo(() => {
        if (pageCount <= 0) return false;
        return targetPageIndices.includes(Math.max(0, currentPage - 1));
    }, [targetPageIndices, pageCount, currentPage]);

    const datePreviewStr = useMemo(
        () =>
            formatHeaderFooterDate({
                dateFormat,
                numeralStyle,
                now: previewDateAnchor,
            }),
        [dateFormat, numeralStyle, previewDateAnchor]
    );

    const previewParams = useMemo(
        () => ({
            pageNumber:
                Math.min(9999, Math.max(1, Math.floor(startNumber))) + Math.max(0, currentPage - 1),
            totalPages: Math.max(1, pageCount),
            dateStr: datePreviewStr,
            numeralStyle,
        }),
        [startNumber, currentPage, pageCount, datePreviewStr, numeralStyle]
    );

    const hasAnyContent = Boolean(
        headerLeft.trim() ||
            headerCenter.trim() ||
            headerRight.trim() ||
            footerLeft.trim() ||
            footerCenter.trim() ||
            footerRight.trim() ||
            logoAsset
    );

    const handleExport = async () => {
        if (!fileBytes) {
            toast.error('يرجى رفع ملف PDF أولاً');
            return;
        }
        if (!hasAnyContent) {
            toast.error('يرجى إدخال نص للترويسة أو التذييل أو رفع شعار أولاً');
            return;
        }
        if (targetPageIndices.length === 0) {
            toast.error('لا توجد صفحات مستهدفة — تحقّق من نطاق الصفحات وخيار تخطي الصفحة الأولى');
            return;
        }
        setExporting(true);
        try {
            const outBytes = await applyHeaderFooterToPdf(fileBytes, {
                headerLeft,
                headerCenter,
                headerRight,
                footerLeft,
                footerCenter,
                footerRight,
                logo: logoAsset
                    ? {
                          bytes: logoAsset.bytes,
                          placement: logoPlacement,
                          heightPt: logoHeightPt,
                          opacity,
                      }
                    : null,
                numeralStyle,
                dateFormat,
                startNumber,
                fontSize,
                color,
                opacity,
                marginX,
                marginY,
                skipFirstPage,
                pageRange,
                renderLabelPng: async (text, ctx) =>
                    renderArabicTextPng(text, {
                        fontSize: ctx.fontSize,
                        color: ctx.color,
                        align: ctx.align,
                        maxWidthPt: ctx.maxWidthPt,
                        paddingPt: Math.max(1, Math.ceil(ctx.fontSize * 0.15)),
                    }),
            });
            if (!mountedRef.current) return;
            const outName = `${stripPdfExtension(fileName)}-header-footer.pdf`;
            setResult({ bytes: outBytes, filename: outName, pageCount });
            downloadUint8Array(outBytes, outName);
            toast.success('تمت إضافة الترويسة والتذييل وتصدير الملف بنجاح');
        } catch (err) {
            if (mountedRef.current) {
                toast.error(err instanceof Error ? err.message : 'تعذر تطبيق الترويسة والتذييل');
            }
        } finally {
            if (mountedRef.current) {
                setExporting(false);
            }
        }
    };

    const resultsPanel = (
        <div className="space-y-4 font-cairo" dir="rtl">
            <div className="p-4 rounded-xl bg-surface-base border border-border-subtle space-y-2.5 text-xs">
                <div className="font-bold text-text-primary flex items-center gap-1.5">
                    <Heading className="w-4 h-4 text-brand-primary" aria-hidden="true" />
                    <span>ملخص الإعدادات</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-text-muted">
                    <div>الصفحات المستهدفة:</div>
                    <div className="font-bold text-text-primary">
                        {fileBytes ? `${targetPageIndices.length} من ${pageCount}` : '—'}
                    </div>
                    <div>نظام الأرقام:</div>
                    <div className="font-bold text-text-primary">
                        {numeralStyle === 'arabic' ? 'عربية (١، ٢، ٣)' : 'إنجليزية (1, 2, 3)'}
                    </div>
                    <div>تنسيق {'{date}'}:</div>
                    <div className="font-bold text-text-primary truncate">{datePreviewStr}</div>
                    <div>الشعار:</div>
                    <div className="font-bold text-text-primary">
                        {logoAsset ? 'مُرفق' : 'بدون شعار'}
                    </div>
                </div>
            </div>

            <ToolButton
                type="button"
                variant="primary"
                size="lg"
                data-testid="hf-export-btn"
                disabled={!fileBytes || !hasAnyContent || exporting}
                onClick={handleExport}
                className="w-full"
            >
                {exporting ? (
                    <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>جاري تطبيق الترويسة والتذييل...</span>
                    </>
                ) : (
                    <>
                        <Download className="w-4 h-4" aria-hidden="true" />
                        <span>تطبيق وتنزيل ملف PDF</span>
                    </>
                )}
            </ToolButton>

            {result && (
                <div className="space-y-3 pt-1">
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-3">
                        <div className="flex items-start gap-2.5">
                            <CheckCircle2
                                className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5"
                                aria-hidden="true"
                            />
                            <div className="min-w-0 space-y-0.5">
                                <div className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
                                    تم تطبيق الترويسة والتذييل بنجاح
                                </div>
                                <div className="text-[11px] text-text-muted truncate">
                                    {result.filename} • {formatBytes(result.bytes.byteLength)} •{' '}
                                    {result.pageCount} صفحة
                                </div>
                            </div>
                        </div>

                        <ToolButton
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={() => downloadUint8Array(result.bytes, result.filename)}
                            className="w-full"
                        >
                            <Download className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>تحميل الملف مجدداً</span>
                        </ToolButton>
                    </div>

                    <PdfPipelineActionBar
                        bytes={result.bytes}
                        filename={result.filename}
                        pageCount={result.pageCount}
                        currentToolId="pdf-header-footer"
                        suggestedTargets={[
                            'pdf-sign',
                            'pdf-annotate',
                            'pdf-protect',
                            'pdf-compress',
                            'pdf-split',
                        ]}
                    />
                </div>
            )}
        </div>
    );

    return (
        <div data-testid="pdf-header-footer-tool">
            <ToolShell layout="split" results={resultsPanel}>
                <div className="space-y-5">
                    <LocalPrivacyBadge />
                    <PdfPipelineIncomingBanner message={incomingBanner} onDismiss={dismissBanner} />

                    <FileDropzone
                        accept="application/pdf,.pdf"
                        label="اسحب ملف PDF هنا أو اضغط لاختياره"
                        sublabel="لإضافة ترويسة وتذييل وترقيم صفحات وشعار محلياً"
                        onFiles={handlePdfFiles}
                        selectedSummary={
                            fileBytes
                                ? { name: fileName, size: fileBytes.byteLength, pages: pageCount }
                                : null
                        }
                        onClear={handleClearPdf}
                    />

                    {/* Quick Presets & Smart Placeholders */}
                    <div className="p-4 rounded-2xl bg-surface-base border border-border-subtle space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-text-muted ml-1">
                                    قوالب جاهزة:
                                </span>
                                <button
                                    type="button"
                                    onClick={() => applyPreset('ar-pages')}
                                    className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary transition-colors cursor-pointer"
                                >
                                    صفحة ١ من ٥
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyPreset('en-pages')}
                                    className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary transition-colors cursor-pointer"
                                >
                                    1 / 5
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyPreset('official')}
                                    className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary transition-colors cursor-pointer"
                                >
                                    تقرير رسمي
                                </button>
                                <button
                                    type="button"
                                    onClick={() => applyPreset('confidential')}
                                    className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary transition-colors cursor-pointer"
                                >
                                    سري + تاريخ
                                </button>
                            </div>

                            <div className="flex items-center gap-1.5">
                                <span className="text-[11px] text-text-muted">إدراج رمز:</span>
                                {(['{n}', '{total}', '{date}'] as const).map((tok) => (
                                    <button
                                        key={tok}
                                        type="button"
                                        onClick={() => insertToken(tok)}
                                        dir="ltr"
                                        className="px-2 py-0.5 rounded-md bg-brand-primary/10 border border-brand-primary/25 text-brand-primary text-[11px] font-mono font-bold hover:bg-brand-primary/20 transition-colors cursor-pointer"
                                    >
                                        {tok}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Header 3 slots */}
                        <div className="space-y-2">
                            <div className="text-xs font-extrabold text-text-primary font-cairo">
                                الترويسة العلوية (Header)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <ToolInputRow label="أعلى اليمين">
                                    <ToolInput
                                        data-testid="hf-header-right"
                                        value={headerRight}
                                        onFocus={() => setActiveField('headerRight')}
                                        onChange={(e) => {
                                            setHeaderRight(e.target.value);
                                            setResult(null);
                                        }}
                                        placeholder="اسم الجهة أو الوثيقة"
                                    />
                                </ToolInputRow>
                                <ToolInputRow label="أعلى الوسط">
                                    <ToolInput
                                        data-testid="hf-header-center"
                                        value={headerCenter}
                                        onFocus={() => setActiveField('headerCenter')}
                                        onChange={(e) => {
                                            setHeaderCenter(e.target.value);
                                            setResult(null);
                                        }}
                                        placeholder="عنوان مختصر"
                                    />
                                </ToolInputRow>
                                <ToolInputRow label="أعلى اليسار">
                                    <ToolInput
                                        data-testid="hf-header-left"
                                        value={headerLeft}
                                        onFocus={() => setActiveField('headerLeft')}
                                        onChange={(e) => {
                                            setHeaderLeft(e.target.value);
                                            setResult(null);
                                        }}
                                        placeholder="{date}"
                                    />
                                </ToolInputRow>
                            </div>
                        </div>

                        {/* Footer 3 slots */}
                        <div className="space-y-2">
                            <div className="text-xs font-extrabold text-text-primary font-cairo">
                                التذييل السفلي (Footer)
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <ToolInputRow label="أسفل اليمين">
                                    <ToolInput
                                        data-testid="hf-footer-right"
                                        value={footerRight}
                                        onFocus={() => setActiveField('footerRight')}
                                        onChange={(e) => {
                                            setFooterRight(e.target.value);
                                            setResult(null);
                                        }}
                                        placeholder="ملاحظة يمنى"
                                    />
                                </ToolInputRow>
                                <ToolInputRow label="أسفل الوسط">
                                    <ToolInput
                                        data-testid="hf-footer-center"
                                        value={footerCenter}
                                        onFocus={() => setActiveField('footerCenter')}
                                        onChange={(e) => {
                                            setFooterCenter(e.target.value);
                                            setResult(null);
                                        }}
                                        placeholder="صفحة {n} من {total}"
                                    />
                                </ToolInputRow>
                                <ToolInputRow label="أسفل اليسار">
                                    <ToolInput
                                        data-testid="hf-footer-left"
                                        value={footerLeft}
                                        onFocus={() => setActiveField('footerLeft')}
                                        onChange={(e) => {
                                            setFooterLeft(e.target.value);
                                            setResult(null);
                                        }}
                                        placeholder="ملاحظة يسرى"
                                    />
                                </ToolInputRow>
                            </div>
                        </div>

                        {/* Numbering, Date & Page Scope */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <div className="space-y-1.5">
                                <span className="block text-xs font-bold text-text-primary font-cairo">
                                    شكل الأرقام
                                </span>
                                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-surface-raised border border-border-subtle">
                                    <button
                                        type="button"
                                        data-testid="hf-digits-arabic"
                                        onClick={() => {
                                            setNumeralStyle('arabic');
                                            setResult(null);
                                        }}
                                        className={`py-2 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-colors ${
                                            numeralStyle === 'arabic'
                                                ? 'bg-brand-primary text-white shadow-sm'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        عربية (١، ٢، ٣)
                                    </button>
                                    <button
                                        type="button"
                                        data-testid="hf-digits-western"
                                        onClick={() => {
                                            setNumeralStyle('western');
                                            setResult(null);
                                        }}
                                        className={`py-2 rounded-lg text-xs font-bold font-cairo cursor-pointer transition-colors ${
                                            numeralStyle === 'western'
                                                ? 'bg-brand-primary text-white shadow-sm'
                                                : 'text-text-muted hover:text-text-primary'
                                        }`}
                                    >
                                        إنجليزية (1, 2, 3)
                                    </button>
                                </div>
                            </div>

                            <ToolInputRow label="تنسيق رمز التاريخ {date}">
                                <ToolSelect
                                    value={dateFormat}
                                    onChange={(e) => {
                                        setDateFormat(
                                            e.target.value as 'hijri' | 'gregorian' | 'iso'
                                        );
                                        setResult(null);
                                    }}
                                    title="تنسيق التاريخ"
                                >
                                    <option value="hijri">هجري (أم القرى)</option>
                                    <option value="gregorian">ميلادي بالعربية</option>
                                    <option value="iso">قياسي (YYYY-MM-DD)</option>
                                </ToolSelect>
                            </ToolInputRow>

                            <ToolInputRow label="نطاق الصفحات (اختياري، مثال: 1-3, 5)">
                                <ToolInput
                                    data-testid="hf-page-range"
                                    value={pageRange}
                                    onChange={(e) => {
                                        setPageRange(e.target.value);
                                        setResult(null);
                                    }}
                                    placeholder="اتركه فارغاً لكل الصفحات"
                                    dir="ltr"
                                    className="font-mono"
                                />
                                {fileBytes && targetPageIndices.length === 0 && (
                                    <p
                                        data-testid="hf-zero-target-warning"
                                        className="text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-1"
                                    >
                                        لا توجد صفحات مستهدفة حالياً — عدّل نطاق الصفحات أو ألغِ تخطي الصفحة الأولى.
                                    </p>
                                )}
                            </ToolInputRow>

                            <ToolInputRow label="بداية الترقيم">
                                <ToolInput
                                    data-testid="hf-start-number"
                                    type="number"
                                    min={1}
                                    max={9999}
                                    value={startNumber}
                                    onChange={(e) => {
                                        setStartNumber(
                                            Math.min(
                                                9999,
                                                Math.max(1, Math.floor(Number(e.target.value) || 1))
                                            )
                                        );
                                        setResult(null);
                                    }}
                                    dir="ltr"
                                    className="font-mono"
                                />
                            </ToolInputRow>
                        </div>

                        <div data-testid="hf-skip-first">
                            <ToolCheckbox
                                label="تخطي الصفحة الأولى (مثالي لصفحة الغلاف)"
                                checked={skipFirstPage}
                                onChange={(checked) => {
                                    setSkipFirstPage(checked);
                                    setResult(null);
                                }}
                            />
                        </div>

                        {/* Typography & Margins */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                            <ToolInputRow label={`الخط (${fontSize} pt)`}>
                                <input
                                    type="range"
                                    min={7}
                                    max={24}
                                    value={fontSize}
                                    onChange={(e) => {
                                        setFontSize(clampNum(Number(e.target.value), 7, 24));
                                        setResult(null);
                                    }}
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>

                            <ToolInputRow label={`الشفافية (${Math.round(opacity * 100)}%)`}>
                                <input
                                    type="range"
                                    min={20}
                                    max={100}
                                    value={Math.round(opacity * 100)}
                                    onChange={(e) => {
                                        setOpacity(clampNum(Number(e.target.value) / 100, 0.2, 1));
                                        setResult(null);
                                    }}
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>

                            <ToolInputRow label={`هامش أفقي (${marginX} pt)`}>
                                <input
                                    type="range"
                                    min={12}
                                    max={96}
                                    value={marginX}
                                    onChange={(e) => {
                                        setMarginX(clampNum(Number(e.target.value), 12, 96));
                                        setResult(null);
                                    }}
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>

                            <ToolInputRow label={`هامش عمودي (${marginY} pt)`}>
                                <input
                                    type="range"
                                    min={12}
                                    max={96}
                                    value={marginY}
                                    onChange={(e) => {
                                        setMarginY(clampNum(Number(e.target.value), 12, 96));
                                        setResult(null);
                                    }}
                                    className="w-full accent-brand-primary"
                                />
                            </ToolInputRow>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-text-primary font-cairo">
                                لون النص:
                            </span>
                            {ANNOTATE_TEXT_SWATCHES.map((sw) => (
                                <button
                                    key={sw}
                                    type="button"
                                    onClick={() => {
                                        setColor(sw);
                                        setResult(null);
                                    }}
                                    aria-label={`لون الترويسة ${sw}`}
                                    style={{ backgroundColor: sw }}
                                    className={`w-7 h-7 rounded-lg border-2 cursor-pointer transition-transform ${
                                        color === sw
                                            ? 'border-brand-primary scale-110'
                                            : 'border-border-subtle'
                                    }`}
                                />
                            ))}
                            <input
                                type="color"
                                value={color}
                                onChange={(e) => {
                                    setColor(e.target.value);
                                    setResult(null);
                                }}
                                aria-label="اختيار لون مخصص للترويسة"
                                className="w-7 h-7 rounded-lg border border-border-subtle bg-transparent cursor-pointer"
                            />
                        </div>

                        {/* Optional Logo Upload */}
                        <div className="pt-2 border-t border-border-subtle space-y-3">
                            <div className="text-xs font-extrabold text-text-primary font-cairo">
                                شعار اختياري (PNG / JPEG)
                            </div>
                            <FileDropzone
                                accept="image/png,image/jpeg,image/webp"
                                label="ارفع شعار الجهة أو الشركة (اختياري)"
                                sublabel="يُدرج تلقائياً بدقة عالية في الموضع المحدد"
                                onFiles={handleLogoUpload}
                                selectedSummary={
                                    logoAsset
                                        ? { name: logoAsset.name, size: logoAsset.size }
                                        : null
                                }
                                onClear={handleClearLogo}
                            />

                            {logoAsset && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                                    <ToolInputRow label="موضع الشعار">
                                        <ToolSelect
                                            value={logoPlacement}
                                            onChange={(e) => {
                                                setLogoPlacement(
                                                    e.target.value as HeaderFooterSlot
                                                );
                                                setResult(null);
                                            }}
                                            title="موضع الشعار"
                                        >
                                            <option value="header-right">الترويسة — يمين</option>
                                            <option value="header-center">الترويسة — وسط</option>
                                            <option value="header-left">الترويسة — يسار</option>
                                            <option value="footer-right">التذييل — يمين</option>
                                            <option value="footer-center">التذييل — وسط</option>
                                            <option value="footer-left">التذييل — يسار</option>
                                        </ToolSelect>
                                    </ToolInputRow>

                                    <ToolInputRow label={`ارتفاع الشعار (${logoHeightPt} pt)`}>
                                        <input
                                            type="range"
                                            min={14}
                                            max={64}
                                            value={logoHeightPt}
                                            onChange={(e) => {
                                                setLogoHeightPt(clampNum(Number(e.target.value), 14, 64));
                                                setResult(null);
                                            }}
                                            className="w-full accent-brand-primary mt-2"
                                        />
                                    </ToolInputRow>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Live Preview with WYSIWYG Header/Footer Overlay */}
                    <PdfPagePreview
                        bytes={fileBytes}
                        pageNumber={currentPage}
                        totalPages={pageCount}
                        onPageChange={setCurrentPage}
                        maxWidth={660}
                        renderOverlay={(dims) => (
                            <HeaderFooterPreviewOverlay
                                dims={dims}
                                isPageIncluded={currentPageIncluded}
                                headerLeft={resolveHeaderFooterTemplate(headerLeft, previewParams)}
                                headerCenter={resolveHeaderFooterTemplate(
                                    headerCenter,
                                    previewParams
                                )}
                                headerRight={resolveHeaderFooterTemplate(headerRight, previewParams)}
                                footerLeft={resolveHeaderFooterTemplate(footerLeft, previewParams)}
                                footerCenter={resolveHeaderFooterTemplate(
                                    footerCenter,
                                    previewParams
                                )}
                                footerRight={resolveHeaderFooterTemplate(footerRight, previewParams)}
                                fontSize={fontSize}
                                color={color}
                                opacity={opacity}
                                marginX={marginX}
                                marginY={marginY}
                                logoPreviewUrl={logoAsset?.previewUrl ?? null}
                                logoPlacement={logoPlacement}
                                logoHeightPt={logoHeightPt}
                            />
                        )}
                    />
                </div>
            </ToolShell>
        </div>
    );
}

// ------------------------------------------------------------------
// Public Dynamic Router Entrypoint
// ------------------------------------------------------------------

export function PdfSignAnnotate({ toolId }: { toolId: PdfSignAnnotateToolId }) {
    if (toolId === 'pdf-annotate') {
        return <PdfAnnotateTool />;
    }
    if (toolId === 'pdf-header-footer') {
        return <PdfHeaderFooterTool />;
    }
    return <PdfSignTool />;
}

export default PdfSignAnnotate;
