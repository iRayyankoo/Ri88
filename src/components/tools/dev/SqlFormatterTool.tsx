"use client";
import React, { useMemo, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolSelect, ToolTextarea } from '../ToolUi';
import { formatSQL, minifySQL } from '@/lib/tools/sql';
import { Copy, Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

const SQL_SAMPLES: ReadonlyArray<{ label: string; sql: string }> = [
    {
        label: 'SELECT + JOIN',
        sql: "select u.id, u.name, coalesce(o.total, 0) as total from users u left join orders o on u.id = o.user_id where u.status = 'active' and o.amount between 100 and 500 order by o.created_at desc limit 20;",
    },
    {
        label: 'WITH CTE',
        sql: "with active_users as (select id, name from users where is_active = true) select au.name, count(o.id) as orders_count from active_users au inner join orders o on au.id = o.user_id group by au.name having count(o.id) > 2;",
    },
    {
        label: 'UPDATE / INSERT',
        sql: "insert into invoices (id, seller, total) values (1, 'Ri88', 115.00); update invoices set status = 'paid', updated_at = now() where id = 1;",
    },
];

export function SqlFormatterTool() {
    const [input, setInput] = useState(SQL_SAMPLES[0].sql);
    const [mode, setMode] = useState<'format' | 'minify'>('format');
    const [uppercaseKeywords, setUppercaseKeywords] = useState(true);
    const [indentSize, setIndentSize] = useState<2 | 4>(2);

    const output = useMemo(() => {
        if (!input.trim()) return '';
        return mode === 'minify'
            ? minifySQL(input)
            : formatSQL(input, { uppercaseKeywords, indentSize });
    }, [indentSize, input, mode, uppercaseKeywords]);

    const copyOutput = async () => {
        if (!output) return;
        try {
            await navigator.clipboard.writeText(output);
            toast.success('تم نسخ استعلام SQL بنجاح');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const downloadSql = () => {
        if (!output) return;
        const blob = new Blob([output], { type: 'application/sql;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = mode === 'minify' ? 'query.min.sql' : 'query.sql';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success('تم تحميل ملف SQL');
    };

    return (
        <div className="space-y-5">
            {/* Controls */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setMode('format')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                mode === 'format'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                        >
                            تنسيق وتجميل (Format)
                        </button>
                        <button
                            type="button"
                            onClick={() => setMode('minify')}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                                mode === 'minify'
                                    ? 'bg-brand-primary text-white border-brand-primary'
                                    : 'bg-surface-raised text-text-primary border-border-subtle'
                            }`}
                        >
                            ضغط سطر واحد (Minify)
                        </button>
                    </div>

                    {mode === 'format' && (
                        <div className="flex flex-wrap items-center gap-2.5">
                            <div className="w-36">
                                <ToolSelect
                                    value={String(indentSize)}
                                    onChange={(e) => setIndentSize(Number(e.target.value) as 2 | 4)}
                                    aria-label="المسافة البادئة"
                                >
                                    <option value="2">2 مسافات</option>
                                    <option value="4">4 مسافات</option>
                                </ToolSelect>
                            </div>
                            <ToolCheckbox
                                label="أحرف كبيرة للكلمات المفتاحية (UPPERCASE)"
                                checked={uppercaseKeywords}
                                onChange={setUppercaseKeywords}
                            />
                        </div>
                    )}
                </div>

                {/* Preset Samples */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-border-subtle">
                    <span className="text-xs font-bold text-text-muted">أمثلة جاهزة:</span>
                    {SQL_SAMPLES.map((sample) => (
                        <button
                            key={sample.label}
                            type="button"
                            onClick={() => setInput(sample.sql)}
                            className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-xs font-mono font-bold text-text-primary hover:border-brand-primary/50 cursor-pointer"
                            dir="ltr"
                        >
                            {sample.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Input / Output */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">استعلام SQL الخام</label>
                        <button
                            type="button"
                            onClick={() => setInput('')}
                            className="text-xs font-bold text-text-muted hover:text-red-500 flex items-center gap-1 cursor-pointer"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                            مسح
                        </button>
                    </div>
                    <ToolTextarea
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        placeholder="SELECT * FROM users WHERE active = 1;"
                        className="min-h-[260px] font-mono text-xs sm:text-sm"
                        dir="ltr"
                    />
                </div>

                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-text-muted">النتيجة المنسّقة</label>
                        <div className="flex gap-2">
                            <ToolButton size="sm" variant="primary" onClick={copyOutput} disabled={!output}>
                                <Copy className="w-3.5 h-3.5" />
                                نسخ
                            </ToolButton>
                            <ToolButton size="sm" variant="secondary" onClick={downloadSql} disabled={!output}>
                                <Download className="w-3.5 h-3.5" />
                                تحميل .sql
                            </ToolButton>
                        </div>
                    </div>
                    <pre
                        className="min-h-[260px] max-h-[420px] overflow-auto p-4 rounded-xl bg-surface-base border border-border-subtle text-xs sm:text-sm font-mono text-text-primary leading-relaxed"
                        dir="ltr"
                    >
                        {output || '—'}
                    </pre>
                </div>
            </div>
        </div>
    );
}
