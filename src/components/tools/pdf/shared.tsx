"use client";

import React, { useRef, useState } from 'react';
import { FileText, ShieldCheck, Upload, X } from 'lucide-react';
import { toast } from 'sonner';

export function formatBytes(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function downloadUint8Array(bytes: Uint8Array, filename: string, mime = 'application/pdf') {
    const safeCopy = new Uint8Array(bytes);
    const blob = new Blob([safeCopy], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadTextFile(text: string, filename: string, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function copyToClipboard(text: string, successMsg = 'تم النسخ إلى الحافظة') {
    try {
        await navigator.clipboard.writeText(text);
        toast.success(successMsg);
    } catch {
        toast.error('تعذر النسخ إلى الحافظة');
    }
}

export function LocalPrivacyBadge() {
    return (
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>معالجة محلية 100% داخل متصفحك — ملفاتك لا تُرفع لأي خادم</span>
        </div>
    );
}

interface FileDropzoneProps {
    accept: string;
    multiple?: boolean;
    label: string;
    sublabel?: string;
    onFiles: (files: File[]) => void;
    selectedSummary?: { name: string; size: number; pages?: number } | null;
    onClear?: () => void;
}

export function FileDropzone({
    accept,
    multiple = false,
    label,
    sublabel,
    onFiles,
    selectedSummary,
    onClear,
}: FileDropzoneProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);

    const handleFileList = (list: FileList | null) => {
        if (!list || list.length === 0) return;
        const arr = Array.from(list);
        onFiles(arr);
        if (inputRef.current) {
            inputRef.current.value = '';
        }
    };

    return (
        <div className="space-y-2.5">
            <div
                role="button"
                tabIndex={0}
                onClick={() => inputRef.current?.click()}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        inputRef.current?.click();
                    }
                }}
                onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    handleFileList(e.dataTransfer.files);
                }}
                className={`p-6 rounded-2xl border-2 border-dashed text-center transition-all cursor-pointer ${
                    dragging
                        ? 'border-brand-primary bg-brand-primary/10'
                        : 'border-border-strong bg-surface-base hover:border-brand-primary/50 hover:bg-surface-glass'
                }`}
            >
                <input
                    ref={inputRef}
                    type="file"
                    accept={accept}
                    multiple={multiple}
                    onChange={(e) => handleFileList(e.target.files)}
                    className="hidden"
                />
                <div className="w-11 h-11 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto mb-3">
                    <Upload className="w-5 h-5" />
                </div>
                <div className="text-sm font-bold text-text-primary font-cairo">{label}</div>
                {sublabel && <div className="text-xs text-text-muted mt-1">{sublabel}</div>}
            </div>

            {selectedSummary && (
                <div className="p-3 rounded-xl bg-surface-base border border-border-subtle flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs font-bold text-text-primary truncate">{selectedSummary.name}</div>
                            <div className="text-[11px] text-text-muted">
                                {formatBytes(selectedSummary.size)}
                                {typeof selectedSummary.pages === 'number' && ` • ${selectedSummary.pages} صفحة`}
                            </div>
                        </div>
                    </div>
                    {onClear && (
                        <button
                            type="button"
                            onClick={onClear}
                            title="إزالة الملف"
                            className="p-1.5 rounded-lg text-text-muted hover:text-red-600 hover:bg-red-500/10 transition-colors cursor-pointer"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
