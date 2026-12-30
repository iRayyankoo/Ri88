"use client";

import React, { useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import { convertYamlTs, type YamlTsMode } from '@/lib/tools/yamlTs';
import {
    AlertCircle,
    ArrowLeftRight,
    CheckCircle2,
    Code2,
    Copy,
    Download,
    FileCode,
    ShieldCheck,
    Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

const SAMPLE_JSON = `{
  "platform": "Ri88",
  "locale": "ar-SA",
  "active": true,
  "ownerCompany": {
    "name": "شركة الأفق للتقنية",
    "city": "الرياض",
    "vatNumber": "310000000000003"
  },
  "services": [
    { "id": 1, "slug": "ai-token-calc", "free": true },
    { "id": 2, "slug": "dev-yaml-ts", "free": true, "beta": false }
  ]
}`;

const SAMPLE_YAML = `platform: Ri88
locale: ar-SA
active: true
ownerCompany:
  name: شركة الأفق للتقنية
  city: الرياض
  vatNumber: "310000000000003"
services:
  - id: 1
    slug: ai-token-calc
    free: true
  - id: 2
    slug: dev-yaml-ts
    free: true
    beta: false`;

const SAMPLE_TS = `export interface WorkspaceConfig {
  readonly platform: string;
  readonly locale: 'ar-SA' | 'en-US';
  active: boolean;
  company: CompanyInfo;
  services: ServiceItem[];
}

export interface CompanyInfo {
  name: string;
  city: string;
  "vat-number"?: string;
}

export interface ServiceItem {
  id: number;
  slug: string;
  free: boolean;
}`;

interface ModeDescriptor {
    id: YamlTsMode;
    label: string;
    inputLabel: string;
    outputLabel: string;
    downloadExt: 'yaml' | 'json' | 'ts';
    mimeType: string;
    defaultSample: string;
}

const MODES: readonly ModeDescriptor[] = [
    {
        id: 'json-to-yaml',
        label: 'JSON → YAML',
        inputLabel: 'مدخل JSON',
        outputLabel: 'ناتج YAML',
        downloadExt: 'yaml',
        mimeType: 'text/yaml;charset=utf-8',
        defaultSample: SAMPLE_JSON,
    },
    {
        id: 'yaml-to-json',
        label: 'YAML → JSON',
        inputLabel: 'مدخل YAML',
        outputLabel: 'ناتج JSON',
        downloadExt: 'json',
        mimeType: 'application/json;charset=utf-8',
        defaultSample: SAMPLE_YAML,
    },
    {
        id: 'json-to-ts',
        label: 'JSON → TypeScript',
        inputLabel: 'مدخل JSON',
        outputLabel: 'واجهات TypeScript',
        downloadExt: 'ts',
        mimeType: 'text/typescript;charset=utf-8',
        defaultSample: SAMPLE_JSON,
    },
    {
        id: 'yaml-to-ts',
        label: 'YAML → TypeScript',
        inputLabel: 'مدخل YAML',
        outputLabel: 'واجهات TypeScript',
        downloadExt: 'ts',
        mimeType: 'text/typescript;charset=utf-8',
        defaultSample: SAMPLE_YAML,
    },
    {
        id: 'ts-to-json',
        label: 'TypeScript → JSON',
        inputLabel: 'مدخل TypeScript (interface / type)',
        outputLabel: 'نموذج JSON تجريبي',
        downloadExt: 'json',
        mimeType: 'application/json;charset=utf-8',
        defaultSample: SAMPLE_TS,
    },
    {
        id: 'ts-to-yaml',
        label: 'TypeScript → YAML',
        inputLabel: 'مدخل TypeScript (interface / type)',
        outputLabel: 'نموذج YAML تجريبي',
        downloadExt: 'yaml',
        mimeType: 'text/yaml;charset=utf-8',
        defaultSample: SAMPLE_TS,
    },
] as const;

export function YamlTsConverterTool() {
    const [mode, setMode] = useState<YamlTsMode>('json-to-yaml');
    const [input, setInput] = useState(SAMPLE_JSON);
    const [rootName, setRootName] = useState('RootObject');
    const [readonlyFields, setReadonlyFields] = useState(false);
    const [optionalFields, setOptionalFields] = useState(false);
    const [exportTypes, setExportTypes] = useState(true);
    const [declarationKind, setDeclarationKind] = useState<'interface' | 'type'>('interface');
    const [indent, setIndent] = useState<2 | 4>(2);

    const activeMode = useMemo(
        () => MODES.find((m) => m.id === mode) ?? MODES[0],
        [mode]
    );

    const isGeneratingTs = mode === 'json-to-ts' || mode === 'yaml-to-ts';

    const result = useMemo(
        () =>
            convertYamlTs(input, mode, {
                rootName,
                readonlyFields,
                optionalFields,
                exportTypes,
                declarationKind,
                indent,
            }),
        [input, mode, rootName, readonlyFields, optionalFields, exportTypes, declarationKind, indent]
    );

    const handleSelectMode = (nextMode: YamlTsMode) => {
        setMode(nextMode);
        const currentIsPreset =
            input.trim() === SAMPLE_JSON.trim() ||
            input.trim() === SAMPLE_YAML.trim() ||
            input.trim() === SAMPLE_TS.trim() ||
            input.trim() === '';
        if (currentIsPreset) {
            const target = MODES.find((m) => m.id === nextMode);
            if (target) setInput(target.defaultSample);
        }
    };

    const handleSwapOutputToInput = () => {
        if (!result.ok || !result.output) return;
        const swapMap: Record<YamlTsMode, YamlTsMode> = {
            'json-to-yaml': 'yaml-to-json',
            'yaml-to-json': 'json-to-yaml',
            'json-to-ts': 'ts-to-json',
            'yaml-to-ts': 'ts-to-yaml',
            'ts-to-json': 'json-to-ts',
            'ts-to-yaml': 'yaml-to-ts',
        };
        setInput(result.output);
        setMode(swapMap[mode]);
        toast.success('تم نقل الناتج إلى المدخل وعكس اتجاه التحويل');
    };

    const copyOutput = async () => {
        if (!result.ok || !result.output) return;
        try {
            await navigator.clipboard.writeText(result.output);
            toast.success('تم نسخ الناتج إلى الحافظة');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const downloadOutput = () => {
        if (!result.ok || !result.output) return;
        const blob = new Blob([result.output], { type: activeMode.mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        let downloadTriggered = false;
        try {
            a.href = url;
            const base =
                activeMode.downloadExt === 'ts'
                    ? (rootName.trim() || 'types').replace(/[^A-Za-z0-9_-]/g, '') || 'types'
                    : 'converted';
            a.download = `${base}.${activeMode.downloadExt}`;
            document.body.appendChild(a);
            a.click();
            downloadTriggered = true;
            toast.success(`تم تحميل الملف بصيغة .${activeMode.downloadExt}`);
        } catch {
            toast.error('تعذر تحميل الملف');
        } finally {
            a.remove();
            if (downloadTriggered) {
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            } else {
                URL.revokeObjectURL(url);
            }
        }
    };

    return (
        <div className="space-y-5" dir="rtl">
            {/* Mode Switcher Bar */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                        <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>تحويل محلي آمن 100% — حماية ضد Circular Alias و Prototype Pollution</span>
                    </div>
                    {!isGeneratingTs && (
                        <div className="w-36">
                            <ToolSelect
                                value={String(indent)}
                                onChange={(e) => setIndent(Number(e.target.value) === 4 ? 4 : 2)}
                                aria-label="حجم المسافة البادئة"
                            >
                                <option value="2">2 مسافات</option>
                                <option value="4">4 مسافات</option>
                            </ToolSelect>
                        </div>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="وضع التحويل">
                    {MODES.map((m) => (
                        <button
                            key={m.id}
                            type="button"
                            onClick={() => handleSelectMode(m.id)}
                            dir="ltr"
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer font-mono ${
                                mode === m.id
                                    ? 'bg-brand-primary text-white border-brand-primary shadow-sm'
                                    : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                            }`}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>

                {/* TypeScript Generation Options */}
                {isGeneratingTs && (
                    <div className="pt-3 border-t border-border-subtle space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label
                                    htmlFor="yaml-ts-root-name"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    اسم الواجهة الرئيسية (Root Interface Name)
                                </label>
                                <ToolInput
                                    id="yaml-ts-root-name"
                                    dir="ltr"
                                    value={rootName}
                                    onChange={(e) => setRootName(e.target.value)}
                                    placeholder="RootObject"
                                    className="font-mono"
                                />
                            </div>
                            <div className="space-y-1">
                                <label
                                    htmlFor="yaml-ts-decl-kind"
                                    className="block text-xs font-bold text-text-muted"
                                >
                                    نوع التعريف (Declaration Kind)
                                </label>
                                <ToolSelect
                                    id="yaml-ts-decl-kind"
                                    value={declarationKind}
                                    onChange={(e) =>
                                        setDeclarationKind(e.target.value === 'type' ? 'type' : 'interface')
                                    }
                                    aria-label="نوع التعريف في TypeScript"
                                >
                                    <option value="interface">interface</option>
                                    <option value="type">type</option>
                                </ToolSelect>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <ToolCheckbox
                                label="خصائص للقراءة فقط (readonly)"
                                checked={readonlyFields}
                                onChange={setReadonlyFields}
                            />
                            <ToolCheckbox
                                label="خصائص اختيارية (optional ?)"
                                checked={optionalFields}
                                onChange={setOptionalFields}
                            />
                            <ToolCheckbox
                                label="إضافة export للتعريفات"
                                checked={exportTypes}
                                onChange={setExportTypes}
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Status or Error Banner (role="alert" ONLY on actual error!) */}
            {result.ok ? (
                <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>التحويل صالح 100% — جاهز للنسخ أو التحميل</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono" dir="ltr">
                        <span>Lines: {result.meta?.lineCount ?? 0}</span>
                        {result.meta?.interfaceCount !== undefined && (
                            <span>Types: {result.meta.interfaceCount}</span>
                        )}
                    </div>
                </div>
            ) : result.error ? (
                <div
                    role="alert"
                    className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 space-y-1.5 text-red-600 dark:text-red-400"
                >
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold">
                        <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{result.error.messageAr}</span>
                    </div>
                    <p className="text-xs font-mono text-text-primary/90 break-words" dir="ltr">
                        {result.error.detail}
                    </p>
                </div>
            ) : null}

            {/* Split Editors */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Input Panel */}
                <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <label
                            htmlFor="yaml-ts-input"
                            className="text-xs font-bold text-text-muted flex items-center gap-1.5"
                        >
                            <Code2 className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />
                            <span>{activeMode.inputLabel}</span>
                        </label>
                        <div className="flex items-center gap-3">
                            <button
                                type="button"
                                onClick={() => setInput(activeMode.defaultSample)}
                                className="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <FileCode className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تحميل مثال</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setInput('')}
                                className="text-xs font-bold text-red-500 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>مسح</span>
                            </button>
                        </div>
                    </div>
                    <ToolTextarea
                        id="yaml-ts-input"
                        dir="ltr"
                        spellCheck={false}
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="أدخل الكود هنا..."
                        className="min-h-[340px] font-mono text-xs sm:text-sm leading-relaxed resize-y"
                    />
                </div>

                {/* Output Panel */}
                <div className="space-y-2 flex flex-col">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-text-muted">
                            {activeMode.outputLabel}
                        </span>
                        <div className="flex items-center gap-2">
                            <ToolButton
                                variant="ghost"
                                size="sm"
                                onClick={handleSwapOutputToInput}
                                disabled={!result.ok || !result.output}
                                title="نقل الناتج إلى المدخل وعكس الاتجاه"
                            >
                                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تبديل</span>
                            </ToolButton>
                            <ToolButton
                                variant="secondary"
                                size="sm"
                                onClick={copyOutput}
                                disabled={!result.ok || !result.output}
                            >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>نسخ</span>
                            </ToolButton>
                            <ToolButton
                                variant="primary"
                                size="sm"
                                onClick={downloadOutput}
                                disabled={!result.ok || !result.output}
                            >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>تحميل .{activeMode.downloadExt}</span>
                            </ToolButton>
                        </div>
                    </div>
                    <pre
                        dir="ltr"
                        data-testid="yaml-ts-output"
                        className="flex-1 min-h-[340px] max-h-[520px] overflow-auto rounded-xl bg-surface-base border border-border-subtle p-4 font-mono text-xs sm:text-sm text-text-primary leading-relaxed whitespace-pre"
                    >
                        {result.ok ? result.output : ''}
                    </pre>
                </div>
            </div>
        </div>
    );
}
