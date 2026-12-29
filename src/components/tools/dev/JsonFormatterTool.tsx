"use client";
import React, { useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolSelect, ToolTextarea } from '../ToolUi';
import { processJSON, type JsonIndent } from '@/lib/tools/developer';
import { formatFileSize } from '@/lib/tools/media';
import { AlertCircle, CheckCircle2, Copy, Download, FileJson, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const SAMPLE_JSON = `{
  "platform": "Ri88",
  "language": "ar-SA",
  "free": true,
  "tools": [
    { "id": "dev-json", "category": "developer" },
    { "id": "saudi-zatca-qr", "category": "saudi" }
  ],
  "meta": { "version": 2, "clientSideOnly": true }
}`;

export function JsonFormatterTool() {
    const [input, setInput] = useState(SAMPLE_JSON);
    const [mode, setMode] = useState<'fmt' | 'min' | 'val'>('fmt');
    const [indent, setIndent] = useState<JsonIndent>(2);
    const [sortKeys, setSortKeys] = useState(false);

    const result = useMemo(
        () => processJSON(input, mode, indent, sortKeys),
        [indent, input, mode, sortKeys]
    );

    const copyOutput = async () => {
        if (!result.output) return;
        try {
            await navigator.clipboard.writeText(result.output);
            toast.success('تم نسخ JSON بنجاح');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const downloadJson = () => {
        if (!result.output) return;
        const blob = new Blob([result.output], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = mode === 'min' ? 'data.min.json' : 'data.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success('تم تحميل ملف JSON');
    };

    const savingsPct = useMemo(() => {
        if (!result.stats || result.stats.byteSize === 0) return 0;
        return Math.max(
            0,
            Math.round(((result.stats.byteSize - result.stats.minifiedByteSize) / result.stats.byteSize) * 100)
        );
    }, [result.stats]);

    return (
        <div className="space-y-5">
            {/* Toolbar */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            { id: 'fmt', label: 'تنسيق (Format)' },
                            { id: 'min', label: 'ضغط (Minify)' },
                            { id: 'val', label: 'تحقق فقط (Validate)' },
                        ] as const
                    ).map((m) => (
                        <button
                            key={m.id}
                            type="button"
                            onClick={() => setMode(m.id)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                mode === m.id
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                            }`}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {mode !== 'min' && (
                        <div className="w-40">
                            <ToolSelect
                                value={indent === '\t' ? 'tab' : String(indent)}
                                onChange={(e) => {
                                    const v = e.target.value;
                                    setIndent(v === 'tab' ? '\t' : (Number(v) as 2 | 4));
                                }}
                                aria-label="حجم المسافة البادئة"
                            >
                                <option value="2">2 مسافات</option>
                                <option value="4">4 مسافات</option>
                                <option value="tab">مسافة جدولة (Tab)</option>
                            </ToolSelect>
                        </div>
                    )}
                    <ToolCheckbox label="ترتيب المفاتيح أبجدياً" checked={sortKeys} onChange={setSortKeys} />
                </div>
            </div>

            {/* Status & Stats Strip */}
            {result.valid && result.stats ? (
                <div className="bg-surface-base border border-emerald-500/30 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-600">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>كود JSON صالح 100%</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted font-mono" dir="ltr">
                        <span>Type: <strong className="text-text-primary">{result.stats.rootType}</strong></span>
                        <span>Size: <strong className="text-text-primary">{formatFileSize(result.stats.byteSize)}</strong></span>
                        <span>Min: <strong className="text-brand-primary">{formatFileSize(result.stats.minifiedByteSize)}</strong> (-{savingsPct}%)</span>
                        <span>Depth: <strong className="text-text-primary">{result.stats.maxDepth}</strong></span>
                        <span>Keys: <strong className="text-text-primary">{result.stats.totalKeys}</strong></span>
                    </div>
                </div>
            ) : result.error ? (
                <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-red-500">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>
                            خطأ في صيغة JSON
                            {result.error.line !== null && result.error.column !== null
                                ? ` (السطر ${result.error.line}، العمود ${result.error.column})`
                                : ''}
                        </span>
                    </div>
                    <p className="text-xs font-mono text-text-primary" dir="ltr">
                        {result.error.message}
                    </p>
                    {result.error.excerpt && (
                        <pre
                            className="p-2.5 rounded-xl bg-surface-base border border-border-subtle text-xs font-mono text-red-500 overflow-x-auto"
                            dir="ltr"
                        >
                            {result.error.excerpt}
                        </pre>
                    )}
                </div>
            ) : null}

            {/* Editors */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">المدخل (Raw JSON)</label>
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setInput(SAMPLE_JSON)}
                                className="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <FileJson className="w-3.5 h-3.5" />
                                مثال جاهز
                            </button>
                            <button
                                type="button"
                                onClick={() => setInput('')}
                                className="text-xs font-bold text-text-muted hover:text-red-500 flex items-center gap-1 cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                مسح
                            </button>
                        </div>
                    </div>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder='{"key": "value"}'
                        className="min-h-[300px] font-mono text-xs sm:text-sm"
                        dir="ltr"
                    />
                </div>

                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">المخرج (Output)</label>
                        <div className="flex gap-2">
                            <ToolButton
                                size="sm"
                                variant="primary"
                                onClick={copyOutput}
                                disabled={!result.valid || !result.output}
                            >
                                <Copy className="w-3.5 h-3.5" />
                                نسخ
                            </ToolButton>
                            <ToolButton
                                size="sm"
                                variant="secondary"
                                onClick={downloadJson}
                                disabled={!result.valid || !result.output}
                            >
                                <Download className="w-3.5 h-3.5" />
                                تحميل .json
                            </ToolButton>
                        </div>
                    </div>
                    <pre
                        className="min-h-[300px] max-h-[460px] overflow-auto p-4 rounded-xl bg-surface-base border border-border-subtle text-xs sm:text-sm font-mono text-text-primary leading-relaxed"
                        dir="ltr"
                    >
                        {result.valid ? result.output : '—'}
                    </pre>
                </div>
            </div>
        </div>
    );
}
