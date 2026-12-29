"use client";

import React, { useMemo, useState } from 'react';
import { ToolShell, ToolInputRow } from '../ToolShell';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import {
    formatRowsToJson,
    parseCsvText,
    parseJsonToRows,
    parseWorkbookBytes,
    rowsToXlsxBytes,
    serializeRowsToCsv,
    type CsvDelimiter,
    type TextEncodingOption,
} from '@/lib/tools/spreadsheet';
import {
    FileDropzone,
    LocalPrivacyBadge,
    copyToClipboard,
    downloadTextFile,
    downloadUint8Array,
} from './shared';
import { Copy, Download, FileSpreadsheet, FileJson, Table } from 'lucide-react';
import { toast } from 'sonner';

const SAMPLE_ARABIC_JSON = JSON.stringify(
    [
        { الاسم: 'ريان العتيبي', المدينة: 'الرياض', الجوال: '0501234567', المبلغ: 1150 },
        { الاسم: 'سارة القحطاني', المدينة: 'جدة', الجوال: '0559876543', المبلغ: 2300 },
        { الاسم: 'خالد الدوسري', المدينة: 'الدمام', الجوال: '0541112233', المبلغ: 890.5 },
    ],
    null,
    2
);

const SAMPLE_ARABIC_CSV = `الاسم,المدينة,الجوال,المبلغ\nريان العتيبي,الرياض,0501234567,1150\nسارة القحطاني,جدة,0559876543,2300`;

export function ExcelCsvJsonConverter() {
    const [tab, setTab] = useState<'to-json' | 'from-json'>('to-json');

    // Tab 1: Excel/CSV -> JSON
    const [uploadedBytes, setUploadedBytes] = useState<Uint8Array | null>(null);
    const [uploadedName, setUploadedName] = useState('');
    const [pastedCsv, setPastedCsv] = useState(SAMPLE_ARABIC_CSV);
    const [activeSheet, setActiveSheet] = useState('');
    const [encoding, setEncoding] = useState<TextEncodingOption>('auto');
    const [delimiter, setDelimiter] = useState<CsvDelimiter | 'auto'>('auto');
    const [prettyJson, setPrettyJson] = useState(true);

    // Tab 2: JSON -> CSV/Excel
    const [jsonInput, setJsonInput] = useState(SAMPLE_ARABIC_JSON);
    const [exportDelimiter, setExportDelimiter] = useState<CsvDelimiter>(',');
    const [includeBom, setIncludeBom] = useState(true);
    const [neutralizeFormulas, setNeutralizeFormulas] = useState(true);
    const [sheetName, setSheetName] = useState('Data');

    const toJsonState = useMemo(() => {
        try {
            if (uploadedBytes) {
                const parsed = parseWorkbookBytes(uploadedBytes, {
                    fileName: uploadedName,
                    sheetName: activeSheet || undefined,
                    encoding,
                    delimiter,
                });
                return { parsed, error: null as string | null };
            }
            if (!pastedCsv.trim()) {
                return { parsed: null, error: null as string | null };
            }
            const parsedCsv = parseCsvText(pastedCsv, { delimiter });
            return {
                parsed: {
                    sheetNames: ['CSV'],
                    activeSheet: 'CSV',
                    rows: parsedCsv.rows,
                    columns: parsedCsv.columns,
                    encodingUsed: 'utf-8' as const,
                    delimiter: parsedCsv.delimiter,
                },
                error: null as string | null,
            };
        } catch (err) {
            return {
                parsed: null,
                error: err instanceof Error ? err.message : 'تعذر تحليل ملف البيانات',
            };
        }
    }, [uploadedBytes, uploadedName, activeSheet, encoding, delimiter, pastedCsv]);

    const fromJsonState = useMemo(() => {
        if (!jsonInput.trim()) return { parsed: null, error: null as string | null };
        try {
            const parsed = parseJsonToRows(jsonInput);
            return { parsed, error: null as string | null };
        } catch (err) {
            return {
                parsed: null,
                error: err instanceof Error ? err.message : 'صيغة JSON غير صالحة',
            };
        }
    }, [jsonInput]);

    const handleSpreadsheetUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const bytes = new Uint8Array(await file.arrayBuffer());
            setUploadedBytes(bytes);
            setUploadedName(file.name);
            setActiveSheet('');
            toast.success(`تم تحميل الملف "${file.name}" محلياً`);
        } catch {
            toast.error('تعذر قراءة الملف');
        }
    };

    const handleJsonFileUpload = async (files: File[]) => {
        const file = files[0];
        if (!file) return;
        try {
            const text = await file.text();
            setJsonInput(text);
            toast.success(`تم تحميل "${file.name}"`);
        } catch {
            toast.error('تعذر قراءة ملف JSON');
        }
    };

    const jsonOutput = useMemo(() => {
        if (!toJsonState.parsed) return '';
        return formatRowsToJson(toJsonState.parsed.rows, { pretty: prettyJson });
    }, [toJsonState.parsed, prettyJson]);

    const csvOutputFromJson = useMemo(() => {
        if (!fromJsonState.parsed) return '';
        return serializeRowsToCsv(fromJsonState.parsed.rows, {
            delimiter: exportDelimiter,
            includeBom,
            columns: fromJsonState.parsed.columns,
            neutralizeFormulas,
        });
    }, [fromJsonState.parsed, exportDelimiter, includeBom, neutralizeFormulas]);

    const activeRows = tab === 'to-json' ? toJsonState.parsed?.rows ?? [] : fromJsonState.parsed?.rows ?? [];
    const activeColumns =
        tab === 'to-json' ? toJsonState.parsed?.columns ?? [] : fromJsonState.parsed?.columns ?? [];

    const previewTable = activeRows.length > 0 && activeColumns.length > 0 && (
        <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-text-muted">
                <span className="flex items-center gap-1.5">
                    <Table className="w-3.5 h-3.5 text-brand-primary" />
                    <span>
                        معاينة الجدول (عرض أول {Math.min(25, activeRows.length)} صف من أصل {activeRows.length} •{' '}
                        {activeColumns.length} عمود)
                    </span>
                </span>
            </div>
            <div className="overflow-x-auto max-h-60 rounded-xl border border-border-subtle bg-surface-base">
                <table className="w-full text-xs text-right border-collapse">
                    <thead className="sticky top-0 bg-surface-raised border-b border-border-subtle">
                        <tr>
                            {activeColumns.map((col) => (
                                <th
                                    key={col}
                                    className="px-3 py-2 font-bold text-text-primary whitespace-nowrap"
                                >
                                    {col}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                        {activeRows.slice(0, 25).map((row, idx) => (
                            <tr key={idx} className="hover:bg-surface-glass/60">
                                {activeColumns.map((col) => {
                                    const v = Object.prototype.hasOwnProperty.call(row, col) ? row[col] : undefined;
                                    const display =
                                        v === null || v === undefined
                                            ? ''
                                            : typeof v === 'object'
                                              ? JSON.stringify(v)
                                              : String(v);
                                    return (
                                        <td
                                            key={col}
                                            className="px-3 py-2 text-text-muted whitespace-nowrap max-w-[200px] truncate"
                                        >
                                            {display}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );

    const resultsPanel =
        tab === 'to-json' ? (
            toJsonState.error ? (
                <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-xs font-bold">
                    {toJsonState.error}
                </div>
            ) : toJsonState.parsed ? (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-text-primary">
                            {toJsonState.parsed.rows.length} صف • {toJsonState.parsed.columns.length} عمود
                            {toJsonState.parsed.encodingUsed && ` • ${toJsonState.parsed.encodingUsed.toUpperCase()}`}
                        </span>
                        <div className="flex gap-1.5">
                            <button
                                type="button"
                                onClick={() => setPrettyJson(true)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                    prettyJson
                                        ? 'bg-brand-primary text-white'
                                        : 'bg-surface-base text-text-muted border border-border-subtle'
                                }`}
                            >
                                منسّق
                            </button>
                            <button
                                type="button"
                                onClick={() => setPrettyJson(false)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                    !prettyJson
                                        ? 'bg-brand-primary text-white'
                                        : 'bg-surface-base text-text-muted border border-border-subtle'
                                }`}
                            >
                                مضغوط
                            </button>
                        </div>
                    </div>

                    <ToolTextarea
                        value={jsonOutput}
                        readOnly
                        dir="ltr"
                        className="font-mono text-xs min-h-[200px]"
                    />

                    <div className="grid grid-cols-2 gap-2">
                        <ToolButton
                            type="button"
                            size="sm"
                            onClick={() => copyToClipboard(jsonOutput, 'تم نسخ JSON بنجاح')}
                            className="w-full"
                        >
                            <Copy className="w-3.5 h-3.5" />
                            <span>نسخ JSON</span>
                        </ToolButton>
                        <ToolButton
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                                downloadTextFile(jsonOutput, 'data.json', 'application/json;charset=utf-8');
                                toast.success('تم تحميل ملف JSON');
                            }}
                            className="w-full"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span>تحميل JSON</span>
                        </ToolButton>
                        <ToolButton
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                const csv = serializeRowsToCsv(toJsonState.parsed!.rows, {
                                    includeBom: true,
                                    columns: toJsonState.parsed!.columns,
                                    neutralizeFormulas: true,
                                });
                                downloadTextFile(csv, 'data-arabic.csv', 'text/csv;charset=utf-8');
                                toast.success('تم تحميل CSV عربي (UTF-8 BOM)');
                            }}
                            className="w-full"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span>تصدير CSV عربي</span>
                        </ToolButton>
                        <ToolButton
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                const xlsxBytes = rowsToXlsxBytes(toJsonState.parsed!.rows, {
                                    sheetName: toJsonState.parsed!.activeSheet || 'Data',
                                    columns: toJsonState.parsed!.columns,
                                });
                                downloadUint8Array(
                                    xlsxBytes,
                                    'data.xlsx',
                                    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                                );
                                toast.success('تم تحميل ملف Excel (.xlsx)');
                            }}
                            className="w-full"
                        >
                            <Download className="w-3.5 h-3.5" />
                            <span>تصدير Excel</span>
                        </ToolButton>
                    </div>

                    {previewTable}
                </div>
            ) : null
        ) : fromJsonState.error ? (
            <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/25 text-red-600 text-xs font-bold">
                {fromJsonState.error}
            </div>
        ) : fromJsonState.parsed ? (
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <ToolButton
                        type="button"
                        size="sm"
                        onClick={() => {
                            downloadTextFile(csvOutputFromJson, 'converted-arabic.csv', 'text/csv;charset=utf-8');
                            toast.success('تم تحميل CSV مع دعم كامل للعربية في Excel');
                        }}
                        className="w-full"
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>تحميل CSV</span>
                    </ToolButton>
                    <ToolButton
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                            const xlsxBytes = rowsToXlsxBytes(fromJsonState.parsed!.rows, {
                                sheetName,
                                columns: fromJsonState.parsed!.columns,
                            });
                            downloadUint8Array(
                                xlsxBytes,
                                'converted.xlsx',
                                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                            );
                            toast.success('تم تحميل ملف Excel (.xlsx)');
                        }}
                        className="w-full"
                    >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>تحميل Excel</span>
                    </ToolButton>
                    <ToolButton
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => copyToClipboard(csvOutputFromJson, 'تم نسخ CSV')}
                        className="w-full"
                    >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ CSV</span>
                    </ToolButton>
                </div>

                <ToolTextarea
                    value={csvOutputFromJson}
                    readOnly
                    dir="auto"
                    className="font-mono text-xs min-h-[150px]"
                />

                {previewTable}
            </div>
        ) : null;

    return (
        <ToolShell results={resultsPanel}>
            <div className="space-y-5">
                <LocalPrivacyBadge />

                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-surface-base border border-border-subtle">
                    <button
                        type="button"
                        onClick={() => setTab('to-json')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                            tab === 'to-json'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        <FileSpreadsheet className="w-4 h-4" />
                        <span>Excel / CSV ← JSON</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('from-json')}
                        className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all ${
                            tab === 'from-json'
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        <FileJson className="w-4 h-4" />
                        <span>JSON ← CSV / Excel</span>
                    </button>
                </div>

                {tab === 'to-json' ? (
                    <div className="space-y-4">
                        <FileDropzone
                            accept=".xlsx,.xls,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
                            label="ارفع ملف Excel (.xlsx / .xls) أو CSV عربي"
                            sublabel="يدعم UTF-8 و Windows-1256 وتبديل أوراق العمل (Multi-Sheet) بدون تشويه الحروف العربية"
                            onFiles={handleSpreadsheetUpload}
                            selectedSummary={
                                uploadedBytes ? { name: uploadedName, size: uploadedBytes.byteLength } : null
                            }
                            onClear={() => {
                                setUploadedBytes(null);
                                setUploadedName('');
                                setActiveSheet('');
                            }}
                        />

                        {toJsonState.parsed && toJsonState.parsed.sheetNames.length > 1 && (
                            <ToolInputRow label="اختر ورقة العمل (Sheet)">
                                <ToolSelect
                                    value={toJsonState.parsed.activeSheet}
                                    onChange={(e) => setActiveSheet(e.target.value)}
                                    title="ورقة العمل"
                                >
                                    {toJsonState.parsed.sheetNames.map((s) => (
                                        <option key={s} value={s}>
                                            {s}
                                        </option>
                                    ))}
                                </ToolSelect>
                            </ToolInputRow>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <ToolInputRow label="ترميز ملفات CSV">
                                <ToolSelect
                                    value={encoding}
                                    onChange={(e) => setEncoding(e.target.value as TextEncodingOption)}
                                    title="الترميز"
                                >
                                    <option value="auto">تلقائي (UTF-8 ثم Windows-1256)</option>
                                    <option value="utf-8">UTF-8</option>
                                    <option value="windows-1256">Windows-1256 (عربي قديم)</option>
                                </ToolSelect>
                            </ToolInputRow>

                            <ToolInputRow label="الفاصل (Delimiter)">
                                <ToolSelect
                                    value={delimiter}
                                    onChange={(e) => setDelimiter(e.target.value as CsvDelimiter | 'auto')}
                                    title="الفاصل"
                                >
                                    <option value="auto">اكتشاف تلقائي</option>
                                    <option value=",">فاصلة (,)</option>
                                    <option value=";">فاصلة منقوطة (;)</option>
                                    <option value={'\t'}>Tab</option>
                                </ToolSelect>
                            </ToolInputRow>
                        </div>

                        {!uploadedBytes && (
                            <ToolInputRow label="أو الصق بيانات CSV مباشرة">
                                <ToolTextarea
                                    value={pastedCsv}
                                    onChange={(e) => setPastedCsv(e.target.value)}
                                    dir="auto"
                                    className="font-mono text-xs min-h-[140px]"
                                />
                            </ToolInputRow>
                        )}
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-text-muted">أدخل مصفوفة JSON أو ارفع ملف .json</span>
                            <div className="flex gap-2">
                                <ToolButton
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => setJsonInput(SAMPLE_ARABIC_JSON)}
                                >
                                    مثال عربي
                                </ToolButton>
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-base border border-border-subtle text-xs font-bold text-text-primary cursor-pointer hover:border-brand-primary/50">
                                    <span>رفع .json</span>
                                    <input
                                        type="file"
                                        accept=".json,application/json"
                                        onChange={(e) => e.target.files && handleJsonFileUpload(Array.from(e.target.files))}
                                        className="hidden"
                                    />
                                </label>
                            </div>
                        </div>

                        <ToolTextarea
                            value={jsonInput}
                            onChange={(e) => setJsonInput(e.target.value)}
                            dir="ltr"
                            className="font-mono text-xs min-h-[180px]"
                            placeholder='[{"الاسم": "ريان", "المدينة": "الرياض"}]'
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <ToolInputRow label="فاصل CSV">
                                <ToolSelect
                                    value={exportDelimiter}
                                    onChange={(e) => setExportDelimiter(e.target.value as CsvDelimiter)}
                                    title="فاصل التصدير"
                                >
                                    <option value=",">فاصلة (,)</option>
                                    <option value=";">فاصلة منقوطة (;)</option>
                                    <option value={'\t'}>Tab</option>
                                </ToolSelect>
                            </ToolInputRow>
                            <ToolInputRow label="اسم ورقة Excel">
                                <ToolInput
                                    value={sheetName}
                                    onChange={(e) => setSheetName(e.target.value)}
                                    placeholder="Data"
                                />
                            </ToolInputRow>
                        </div>

                        <div className="space-y-2">
                            <ToolCheckbox
                                label="إضافة UTF-8 BOM (\uFEFF) لتوافق مثالي مع النصوص العربية في Excel"
                                checked={includeBom}
                                onChange={setIncludeBom}
                            />
                            <ToolCheckbox
                                label="حماية خلايا Excel من حقن الصيغ (تأمين القيم التي تبدأ بـ = أو + أو @)"
                                checked={neutralizeFormulas}
                                onChange={setNeutralizeFormulas}
                            />
                        </div>
                    </div>
                )}
            </div>
        </ToolShell>
    );
}
