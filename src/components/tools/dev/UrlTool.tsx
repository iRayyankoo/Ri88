"use client";
import React, { useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolInput, ToolTextarea } from '../ToolUi';
import {
    buildUrlWithParams,
    encodeUrl,
    parseUrlDetails,
    type UrlQueryParam,
} from '@/lib/tools/developer';
import { ArrowLeftRight, Copy, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type UrlTab = 'encode' | 'params';

export function UrlTool() {
    const [tab, setTab] = useState<UrlTab>('encode');

    // Encode/Decode Tab
    const [mode, setMode] = useState<'encode' | 'decode'>('encode');
    const [fullUri, setFullUri] = useState(false);
    const [rawText, setRawText] = useState('https://www.ri88.org/tools?q=أدوات عربية مجانية&lang=ar');

    // Query Params Table Tab
    const [sourceUrl, setSourceUrl] = useState(
        'https://www.ri88.org/tools?q=زكاة&cat=saudi&sort=popular#results'
    );
    const [baseUrl, setBaseUrl] = useState('https://www.ri88.org/tools');
    const [hash, setHash] = useState('#results');
    const [params, setParams] = useState<UrlQueryParam[]>([
        { key: 'q', value: 'زكاة' },
        { key: 'cat', value: 'saudi' },
        { key: 'sort', value: 'popular' },
    ]);

    const encodeOutput = useMemo(() => {
        if (!rawText) return { value: '', error: null as string | null };
        try {
            return { value: encodeUrl(rawText, mode, fullUri), error: null };
        } catch {
            return { value: '', error: 'النص يحتوي على تسلسل ترميز % غير مكتمل أو غير صالح' };
        }
    }, [fullUri, mode, rawText]);

    const parsedSource = useMemo(() => parseUrlDetails(sourceUrl), [sourceUrl]);

    const reconstructedUrl = useMemo(() => {
        try {
            return buildUrlWithParams(baseUrl, params, hash);
        } catch {
            return '';
        }
    }, [baseUrl, hash, params]);

    const applyParsedUrl = (val: string) => {
        setSourceUrl(val);
        const res = parseUrlDetails(val);
        if (res.valid) {
            setBaseUrl(res.baseWithoutQuery);
            setHash(res.hash);
            setParams(res.params.length > 0 ? res.params : [{ key: '', value: '' }]);
        }
    };

    const copyVal = async (val: string, label: string) => {
        if (!val) return;
        try {
            await navigator.clipboard.writeText(val);
            toast.success(`تم نسخ ${label}`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    return (
        <div className="space-y-5">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-surface-base border border-border-subtle rounded-2xl">
                <button
                    type="button"
                    onClick={() => setTab('encode')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'encode' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    ترميز / فك ترميز الروابط
                </button>
                <button
                    type="button"
                    onClick={() => setTab('params')}
                    className={`py-2.5 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                        tab === 'params' ? 'bg-brand-primary text-white shadow-sm' : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    محلل ومنشئ معاملات الرابط (Query Params)
                </button>
            </div>

            {tab === 'encode' ? (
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
                            <ToolCheckbox
                                label="الحفاظ على هيكل الرابط (encodeURI بدلاً من encodeURIComponent)"
                                checked={fullUri}
                                onChange={setFullUri}
                            />
                            <ToolButton
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                    if (!encodeOutput.value) return;
                                    setRawText(encodeOutput.value);
                                    setMode((m) => (m === 'encode' ? 'decode' : 'encode'));
                                }}
                                disabled={!encodeOutput.value}
                            >
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                                تبديل
                            </ToolButton>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">المدخل</label>
                            <ToolTextarea
                                value={rawText}
                                onChange={(e) => setRawText(e.target.value)}
                                className="min-h-[180px] font-mono text-xs sm:text-sm"
                                dir="ltr"
                            />
                        </div>
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                                <label className="text-xs font-bold text-text-muted">النتيجة</label>
                                <ToolButton
                                    size="sm"
                                    variant="primary"
                                    onClick={() => copyVal(encodeOutput.value, 'الرابط')}
                                    disabled={!encodeOutput.value}
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    نسخ
                                </ToolButton>
                            </div>
                            {encodeOutput.error ? (
                                <div className="min-h-[180px] p-4 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                                    {encodeOutput.error}
                                </div>
                            ) : (
                                <pre
                                    className="min-h-[180px] p-4 rounded-xl bg-surface-base border border-border-subtle text-xs sm:text-sm font-mono text-text-primary whitespace-pre-wrap break-all"
                                    dir="ltr"
                                >
                                    {encodeOutput.value || '—'}
                                </pre>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <label className="text-xs font-bold text-text-muted block">
                            الصق أي رابط URL لتحليل معاملاته وتعديلها فوراً
                        </label>
                        <ToolInput
                            value={sourceUrl}
                            onChange={(e) => applyParsedUrl(e.target.value)}
                            placeholder="https://www.ri88.org/tools?q=test"
                            dir="ltr"
                            className="font-mono text-xs sm:text-sm"
                        />
                        {!parsedSource.valid && sourceUrl.trim() && (
                            <p className="text-xs font-bold text-red-500">{parsedSource.error}</p>
                        )}
                    </div>

                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                            <div className="md:col-span-2 space-y-1">
                                <label className="text-xs font-bold text-text-muted block">الرابط الأساسي (Base URL)</label>
                                <ToolInput
                                    value={baseUrl}
                                    onChange={(e) => setBaseUrl(e.target.value)}
                                    dir="ltr"
                                    className="font-mono text-xs sm:text-sm"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-text-muted block">المرساة (#Hash)</label>
                                <ToolInput
                                    value={hash}
                                    onChange={(e) => setHash(e.target.value)}
                                    placeholder="#section"
                                    dir="ltr"
                                    className="font-mono text-xs sm:text-sm"
                                />
                            </div>
                        </div>

                        <div className="space-y-2.5 pt-2 border-t border-border-subtle">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-text-muted">جدول المعاملات (Query Parameters)</span>
                                <ToolButton
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => setParams((prev) => [...prev, { key: '', value: '' }])}
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    إضافة معامل
                                </ToolButton>
                            </div>

                            {params.map((row, idx) => (
                                <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                                    <div className="sm:col-span-5">
                                        <ToolInput
                                            value={row.key}
                                            onChange={(e) =>
                                                setParams((prev) =>
                                                    prev.map((p, i) => (i === idx ? { ...p, key: e.target.value } : p))
                                                )
                                            }
                                            placeholder="المفتاح (Key)"
                                            dir="ltr"
                                            className="font-mono text-xs"
                                        />
                                    </div>
                                    <div className="sm:col-span-6">
                                        <ToolInput
                                            value={row.value}
                                            onChange={(e) =>
                                                setParams((prev) =>
                                                    prev.map((p, i) => (i === idx ? { ...p, value: e.target.value } : p))
                                                )
                                            }
                                            placeholder="القيمة (Value)"
                                            dir="auto"
                                            className="text-xs"
                                        />
                                    </div>
                                    <div className="sm:col-span-1 flex justify-end">
                                        <ToolButton
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => setParams((prev) => prev.filter((_, i) => i !== idx))}
                                            aria-label="حذف المعامل"
                                        >
                                            <Trash2 className="w-4 h-4 text-red-500" />
                                        </ToolButton>
                                    </div>
                                </div>
                            ))}
                        </div>

                        {reconstructedUrl && (
                            <div className="space-y-2 pt-3 border-t border-border-subtle">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-text-muted">الرابط النهائي المُعاد بناؤه</span>
                                    <ToolButton
                                        size="sm"
                                        variant="primary"
                                        onClick={() => copyVal(reconstructedUrl, 'الرابط النهائي')}
                                    >
                                        <Copy className="w-3.5 h-3.5" />
                                        نسخ الرابط
                                    </ToolButton>
                                </div>
                                <div
                                    className="p-3 rounded-xl bg-surface-raised border border-border-subtle font-mono text-xs text-brand-primary break-all"
                                    dir="ltr"
                                >
                                    {reconstructedUrl}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
