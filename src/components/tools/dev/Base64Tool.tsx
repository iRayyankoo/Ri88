"use client";
import React, { useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolTextarea } from '../ToolUi';
import {
    decodeBase64ToBytes,
    decodeBase64Utf8,
    encodeBase64Utf8,
    encodeBytesToBase64,
} from '@/lib/tools/developer';
import { formatFileSize } from '@/lib/tools/media';
import { ArrowLeftRight, Copy, Download, FileUp } from 'lucide-react';
import { toast } from 'sonner';

type B64Tab = 'text' | 'file';

export function Base64Tool() {
    const [tab, setTab] = useState<B64Tab>('text');

    // Text tab
    const [mode, setMode] = useState<'encode' | 'decode'>('encode');
    const [urlSafe, setUrlSafe] = useState(false);
    const [input, setInput] = useState('مرحباً بك في بوابة Ri88 للأدوات المجانية 🚀');

    // File tab
    const [fileName, setFileName] = useState('');
    const [fileMime, setFileMime] = useState('');
    const [fileSize, setFileSize] = useState(0);
    const [fileRawB64, setFileRawB64] = useState('');
    const [includeDataUri, setIncludeDataUri] = useState(true);
    const [decodeFileInput, setDecodeFileInput] = useState('');

    const textResult = useMemo(() => {
        if (!input) return { output: '', error: null as string | null, inBytes: 0, outBytes: 0 };
        const enc = new TextEncoder();
        try {
            const output =
                mode === 'encode'
                    ? encodeBase64Utf8(input, urlSafe)
                    : decodeBase64Utf8(input);
            return {
                output,
                error: null,
                inBytes: enc.encode(input).length,
                outBytes: enc.encode(output).length,
            };
        } catch (e: unknown) {
            return {
                output: '',
                error: e instanceof Error ? e.message : 'نص Base64 غير صالح',
                inBytes: enc.encode(input).length,
                outBytes: 0,
            };
        }
    }, [input, mode, urlSafe]);

    const handleSwap = () => {
        if (!textResult.output || textResult.error) return;
        setInput(textResult.output);
        setMode((m) => (m === 'encode' ? 'decode' : 'encode'));
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 15 * 1024 * 1024) {
            toast.error('يرجى اختيار ملف أصغر من 15 ميجابايت');
            return;
        }
        try {
            const buf = await file.arrayBuffer();
            const b64 = encodeBytesToBase64(new Uint8Array(buf), false);
            setFileName(file.name);
            setFileMime(file.type || 'application/octet-stream');
            setFileSize(file.size);
            setFileRawB64(b64);
            toast.success(`تم تحويل ${file.name} إلى Base64`);
        } catch {
            toast.error('تعذر قراءة الملف');
        }
    };

    const fileOutputStr = useMemo(() => {
        if (!fileRawB64) return '';
        return includeDataUri ? `data:${fileMime || 'application/octet-stream'};base64,${fileRawB64}` : fileRawB64;
    }, [fileMime, fileRawB64, includeDataUri]);

    const copyText = async (val: string, label: string) => {
        if (!val) return;
        try {
            await navigator.clipboard.writeText(val);
            toast.success(`تم نسخ ${label}`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const downloadB64Txt = () => {
        if (!fileOutputStr) return;
        const blob = new Blob([fileOutputStr], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${fileName || 'encoded'}.base64.txt`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const downloadDecodedFile = () => {
        const trimmed = decodeFileInput.trim();
        if (!trimmed) return;
        try {
            let mime = 'application/octet-stream';
            let payload = trimmed;
            const match = trimmed.match(/^data:([^;]+);base64,([\s\S]+)$/i);
            if (match) {
                mime = match[1];
                payload = match[2];
            }
            const bytes = decodeBase64ToBytes(payload);
            const buf = new ArrayBuffer(bytes.byteLength);
            new Uint8Array(buf).set(bytes);
            const blob = new Blob([buf], { type: mime });
            const extMap: Record<string, string> = {
                'image/png': 'png',
                'image/jpeg': 'jpg',
                'image/webp': 'webp',
                'image/gif': 'gif',
                'image/svg+xml': 'svg',
                'application/pdf': 'pdf',
                'text/plain': 'txt',
                'application/json': 'json',
            };
            const ext = extMap[mime.toLowerCase()] || 'bin';
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `decoded-file.${ext}`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            toast.success('تم فك التشفير وتحميل الملف');
        } catch {
            toast.error('كود Base64 غير صالح لفك التشفير');
        }
    };

    return (
        <div className="space-y-5">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-surface-base border border-border-subtle rounded-2xl">
                <button
                    type="button"
                    onClick={() => setTab('text')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'text' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    النصوص (UTF-8 / Base64URL)
                </button>
                <button
                    type="button"
                    onClick={() => setTab('file')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'file' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    الملفات والصور ↔ Base64
                </button>
            </div>

            {tab === 'text' ? (
                <div className="space-y-4">
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setMode('encode')}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                    mode === 'encode'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                }`}
                            >
                                ترميز (Encode)
                            </button>
                            <button
                                type="button"
                                onClick={() => setMode('decode')}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                    mode === 'decode'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                }`}
                            >
                                فك الترميز (Decode)
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {mode === 'encode' && (
                                <ToolCheckbox
                                    label="صيغة Base64URL (آمنة للروابط و JWT)"
                                    checked={urlSafe}
                                    onChange={setUrlSafe}
                                />
                            )}
                            <ToolButton
                                size="sm"
                                variant="secondary"
                                onClick={handleSwap}
                                disabled={!textResult.output || Boolean(textResult.error)}
                            >
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                                عكس الاتجاه
                            </ToolButton>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <div className="flex justify-between text-xs font-bold text-text-muted">
                                <span>{mode === 'encode' ? 'النص الأصلي (UTF-8)' : 'كود Base64'}</span>
                                <span dir="ltr">{formatFileSize(textResult.inBytes)}</span>
                            </div>
                            <ToolTextarea
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                className="min-h-[200px] font-mono text-xs sm:text-sm"
                                dir="auto"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-bold">
                                <span className="text-text-muted">
                                    {mode === 'encode' ? 'النتيجة (Base64)' : 'النص المفكوك (UTF-8)'}
                                </span>
                                <div className="flex items-center gap-2">
                                    <span className="text-text-muted" dir="ltr">
                                        {formatFileSize(textResult.outBytes)}
                                    </span>
                                    <ToolButton
                                        size="sm"
                                        variant="primary"
                                        onClick={() => copyText(textResult.output, 'النتيجة')}
                                        disabled={!textResult.output}
                                    >
                                        <Copy className="w-3.5 h-3.5" />
                                        نسخ
                                    </ToolButton>
                                </div>
                            </div>
                            {textResult.error ? (
                                <div className="min-h-[200px] p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                                    {textResult.error}
                                </div>
                            ) : (
                                <pre
                                    className="min-h-[200px] max-h-[340px] overflow-auto p-4 rounded-xl bg-surface-base border border-border-subtle text-xs sm:text-sm font-mono text-text-primary whitespace-pre-wrap break-all"
                                    dir={mode === 'encode' ? 'ltr' : 'auto'}
                                >
                                    {textResult.output || '—'}
                                </pre>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="space-y-6">
                    {/* File -> Base64 */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h3 className="text-sm font-bold text-text-primary">تحويل ملف أو صورة إلى Base64</h3>
                            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer hover:bg-brand-primary/90">
                                <FileUp className="w-4 h-4" />
                                اختيار ملف محلي
                                <input type="file" onChange={handleFileUpload} className="hidden" />
                            </label>
                        </div>

                        {fileRawB64 && (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
                                    <span>
                                        الملف: <strong className="text-text-primary">{fileName}</strong> ({formatFileSize(fileSize)})
                                    </span>
                                    <ToolCheckbox
                                        label="تضمين ترويسة Data URI (data:mime;base64,...)"
                                        checked={includeDataUri}
                                        onChange={setIncludeDataUri}
                                    />
                                </div>

                                {fileMime.startsWith('image/') && (
                                    <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle flex justify-center">
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={`data:${fileMime};base64,${fileRawB64}`}
                                            alt={fileName}
                                            className="max-h-48 rounded-lg object-contain"
                                        />
                                    </div>
                                )}

                                <ToolTextarea
                                    value={fileOutputStr}
                                    readOnly
                                    className="min-h-[120px] font-mono text-xs break-all"
                                    dir="ltr"
                                />

                                <div className="flex flex-wrap gap-2">
                                    <ToolButton size="sm" variant="primary" onClick={() => copyText(fileOutputStr, 'Base64')}>
                                        <Copy className="w-3.5 h-3.5" />
                                        نسخ الكود
                                    </ToolButton>
                                    <ToolButton size="sm" variant="secondary" onClick={downloadB64Txt}>
                                        <Download className="w-3.5 h-3.5" />
                                        تحميل .txt
                                    </ToolButton>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Base64 -> File */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-3">
                        <h3 className="text-sm font-bold text-text-primary">فك ترميز Base64 وتحميله كملف</h3>
                        <ToolTextarea
                            value={decodeFileInput}
                            onChange={(e) => setDecodeFileInput(e.target.value)}
                            placeholder="الصق كود Base64 أو data:image/png;base64,... لتحميله كملف..."
                            className="min-h-[100px] font-mono text-xs"
                            dir="ltr"
                        />
                        <ToolButton
                            size="md"
                            variant="primary"
                            onClick={downloadDecodedFile}
                            disabled={!decodeFileInput.trim()}
                        >
                            <Download className="w-4 h-4" />
                            فك الترميز وتحميل الملف
                        </ToolButton>
                    </div>
                </div>
            )}
        </div>
    );
}
