"use client";
import React, { useCallback, useEffect } from 'react';
import { useDropzone, type Accept } from 'react-dropzone';
import { Upload, Image as ImageIcon } from 'lucide-react';
import { toast } from 'sonner';

export interface ImageDropzoneProps {
    onFiles: (files: File[]) => void;
    multiple?: boolean;
    maxFiles?: number;
    maxSizeMB?: number;
    accept?: Accept;
    title?: string;
    subtitle?: string;
    compact?: boolean;
}

const DEFAULT_ACCEPT: Accept = {
    'image/*': ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp'],
};

export function ImageDropzone({
    onFiles,
    multiple = false,
    maxFiles = 30,
    maxSizeMB = 25,
    accept = DEFAULT_ACCEPT,
    title,
    subtitle,
    compact = false,
}: ImageDropzoneProps) {
    const maxBytes = maxSizeMB * 1024 * 1024;

    const onDrop = useCallback(
        (acceptedFiles: File[], rejectedFiles: Array<{ file: File }>) => {
            if (rejectedFiles.length > 0) {
                toast.error(`تم تجاهل ${rejectedFiles.length} ملف غير مدعوم أو يتجاوز ${maxSizeMB} ميجابايت`);
            }
            if (acceptedFiles.length > 0) {
                onFiles(multiple ? acceptedFiles : [acceptedFiles[0]]);
            }
        },
        [maxSizeMB, multiple, onFiles]
    );

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept,
        multiple,
        maxFiles: multiple ? maxFiles : 1,
        maxSize: maxBytes,
    });

    // Allow Ctrl+V image pasting directly into the workspace
    useEffect(() => {
        const handlePaste = (event: ClipboardEvent) => {
            const items = event.clipboardData?.items;
            if (!items) return;
            const pastedImages: File[] = [];
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                if (item.kind === 'file' && item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file && file.size <= maxBytes) {
                        pastedImages.push(file);
                    }
                }
            }
            if (pastedImages.length > 0) {
                onFiles(multiple ? pastedImages : [pastedImages[0]]);
                toast.success('تم لصق الصورة من الحافظة بنجاح');
            }
        };
        window.addEventListener('paste', handlePaste);
        return () => window.removeEventListener('paste', handlePaste);
    }, [maxBytes, multiple, onFiles]);

    return (
        <div
            {...getRootProps()}
            role="button"
            tabIndex={0}
            aria-label={title || (multiple ? 'اسحب الصور هنا أو اضغط للاختيار' : 'اسحب الصورة هنا أو اضغط للاختيار')}
            className={`group relative rounded-2xl border-2 border-dashed transition-all cursor-pointer text-center select-none ${
                compact ? 'p-5' : 'p-8 sm:p-10'
            } ${
                isDragActive
                    ? 'border-brand-primary bg-brand-primary/10'
                    : 'border-border-subtle bg-surface-base hover:border-brand-primary/50 hover:bg-surface-glass'
            }`}
        >
            <input {...getInputProps()} />
            <div className="flex flex-col items-center justify-center gap-3">
                <div
                    className={`rounded-2xl flex items-center justify-center transition-colors ${
                        compact ? 'w-11 h-11' : 'w-14 h-14'
                    } ${
                        isDragActive
                            ? 'bg-brand-primary text-white'
                            : 'bg-brand-primary/10 text-brand-primary group-hover:bg-brand-primary/15'
                    }`}
                >
                    {isDragActive ? <Upload className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
                </div>
                <div className="space-y-1">
                    <p className="font-bold text-text-primary text-sm sm:text-base">
                        {isDragActive
                            ? 'أفلت الصور هنا للبدء فوراً...'
                            : title || (multiple ? 'اسحب وأفلت عدة صور هنا، أو اضغط للاختيار' : 'اسحب وأفلت الصورة هنا، أو اضغط للاختيار')}
                    </p>
                    <p className="text-xs text-text-muted">
                        {subtitle ||
                            `يدعم PNG و JPG و WebP و GIF حتى ${maxSizeMB}MB — يمكنك أيضاً لصق صورة بـ Ctrl+V (معالجة محلية 100%)`}
                    </p>
                </div>
            </div>
        </div>
    );
}
