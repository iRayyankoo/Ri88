"use client";
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import {
    computeAllHashes,
    computeHmacBase64,
    computeHmacHex,
    generateBulkUuids,
    type HashAlgorithm,
} from '@/lib/tools/developer';
import { formatFileSize } from '@/lib/tools/media';
import { CheckCircle2, Copy, Eye, EyeOff, FileUp, RefreshCw, XCircle } from 'lucide-react';
import { toast } from 'sonner';

type HashTab = 'digest' | 'hmac' | 'uuid';

const ALGOS: readonly HashAlgorithm[] = ['SHA-256', 'SHA-512', 'SHA-384', 'SHA-1'];

const EMPTY_HASHES: Record<HashAlgorithm, string> = {
    'SHA-256': '',
    'SHA-512': '',
    'SHA-384': '',
    'SHA-1': '',
};

const emptySubscribe = () => () => {};
const EMPTY_UUIDS: string[] = [];
let cachedInitialUuids: string[] | null = null;

function getInitialUuidsSnapshot(): string[] {
    if (!cachedInitialUuids) {
        cachedInitialUuids = generateBulkUuids(5);
    }
    return cachedInitialUuids;
}

export function HashGeneratorTool() {
    const [tab, setTab] = useState<HashTab>('digest');

    // Digest Tab
    const [inputText, setInputText] = useState('Ri88.org');
    const fileSeqRef = useRef(0);
    const [fileInfo, setFileInfo] = useState<{ name: string; size: number; seq: number; bytes: Uint8Array } | null>(null);
    const [uppercase, setUppercase] = useState(false);
    const [hashState, setHashState] = useState<{ key: string; values: Record<HashAlgorithm, string> }>({
        key: '',
        values: EMPTY_HASHES,
    });
    const [compareHash, setCompareHash] = useState('');

    // HMAC Tab
    const [hmacMsg, setHmacMsg] = useState('message');
    const [hmacSecret, setHmacSecret] = useState('secret');
    const [showSecret, setShowSecret] = useState(false);
    const [hmacAlgo, setHmacAlgo] = useState<'SHA-256' | 'SHA-384' | 'SHA-512'>('SHA-256');
    const [hmacState, setHmacState] = useState<{ key: string; hex: string; b64: string }>({
        key: '',
        hex: '',
        b64: '',
    });

    // UUID Tab
    const [uuidCount, setUuidCount] = useState(5);
    const [uuidUpper, setUuidUpper] = useState(false);
    const [uuidNoHyphens, setUuidNoHyphens] = useState(false);
    const defaultUuids = useSyncExternalStore(emptySubscribe, getInitialUuidsSnapshot, () => EMPTY_UUIDS);
    const [customUuids, setCustomUuids] = useState<string[] | null>(null);
    const uuids = customUuids ?? defaultUuids;

    const digestKey = fileInfo
        ? `file:${fileInfo.seq}:${fileInfo.name}:${fileInfo.size}:${uppercase}`
        : inputText !== ''
          ? `text:${inputText}:${uppercase}`
          : '';
    const hashes = digestKey && hashState.key === digestKey ? hashState.values : EMPTY_HASHES;

    useEffect(() => {
        if (!digestKey) return;
        let cancelled = false;
        const source: Uint8Array | string = fileInfo ? fileInfo.bytes : inputText;
        computeAllHashes(source, uppercase)
            .then((res) => {
                if (!cancelled) setHashState({ key: digestKey, values: res });
            })
            .catch(() => {
                // ignore
            });
        return () => {
            cancelled = true;
        };
    }, [digestKey, fileInfo, inputText, uppercase]);

    const hmacKey = tab === 'hmac' && hmacSecret ? `${hmacAlgo}:${uppercase}:${hmacSecret}:${hmacMsg}` : '';
    const hmacHex = hmacKey && hmacState.key === hmacKey ? hmacState.hex : '';
    const hmacB64 = hmacKey && hmacState.key === hmacKey ? hmacState.b64 : '';

    useEffect(() => {
        if (!hmacKey) return;
        let cancelled = false;
        Promise.all([
            computeHmacHex(hmacMsg, hmacSecret, hmacAlgo, uppercase),
            computeHmacBase64(hmacMsg, hmacSecret, hmacAlgo),
        ])
            .then(([hex, b64]) => {
                if (!cancelled) {
                    setHmacState({ key: hmacKey, hex, b64 });
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setHmacState({ key: hmacKey, hex: '', b64: '' });
                }
            });
        return () => {
            cancelled = true;
        };
    }, [hmacAlgo, hmacKey, hmacMsg, hmacSecret, uppercase]);

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reqSeq = ++fileSeqRef.current;
        try {
            const buf = await file.arrayBuffer();
            if (reqSeq !== fileSeqRef.current) return;
            setFileInfo({ name: file.name, size: file.size, seq: reqSeq, bytes: new Uint8Array(buf) });
            toast.success(`تم حساب البصمة الرقمية للملف ${file.name}`);
        } catch {
            if (reqSeq !== fileSeqRef.current) return;
            toast.error('تعذر قراءة الملف');
        }
    };

    const regenerateUuids = (nextCount = uuidCount, nextUpper = uuidUpper, nextNoHyphens = uuidNoHyphens) => {
        setCustomUuids(generateBulkUuids(nextCount, { uppercase: nextUpper, noHyphens: nextNoHyphens }));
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

    const normalizedCompare = compareHash.trim().toLowerCase();
    const matchedAlgo = normalizedCompare
        ? ALGOS.find((a) => hashes[a].toLowerCase() === normalizedCompare) ?? null
        : null;

    return (
        <div className="space-y-5">
            {/* Tabs */}
            <div className="grid grid-cols-3 gap-2 p-1.5 bg-surface-base border border-border-subtle rounded-2xl">
                {(
                    [
                        { id: 'digest', label: 'تشفير النصوص والملفات' },
                        { id: 'hmac', label: 'توقيع HMAC' },
                        { id: 'uuid', label: 'مولّد UUID v4' },
                    ] as const
                ).map((t) => (
                    <button
                        key={t.id}
                        type="button"
                        onClick={() => setTab(t.id)}
                        className={`py-2.5 px-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                            tab === t.id
                                ? 'bg-brand-primary text-white shadow-sm'
                                : 'text-text-muted hover:text-text-primary'
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {tab === 'digest' && (
                <div className="space-y-4">
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-xs font-bold text-text-muted">
                                النص المراد حساب بصمته (أو ارفع ملفاً محلياً)
                            </label>
                            <div className="flex items-center gap-2">
                                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-surface-raised border border-border-subtle text-xs font-bold text-text-primary hover:border-brand-primary/50 cursor-pointer">
                                    <FileUp className="w-3.5 h-3.5 text-brand-primary" />
                                    فحص ملف محلي
                                    <input type="file" onChange={handleFileSelect} className="hidden" />
                                </label>
                                {fileInfo && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            fileSeqRef.current += 1;
                                            setFileInfo(null);
                                        }}
                                        className="text-xs font-bold text-red-500 hover:underline cursor-pointer"
                                    >
                                        العودة للنص
                                    </button>
                                )}
                            </div>
                        </div>

                        {fileInfo ? (
                            <div className="p-4 rounded-xl bg-surface-raised border border-brand-primary/30 flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="text-sm font-bold text-text-primary truncate">{fileInfo.name}</div>
                                    <div className="text-xs text-text-muted" dir="ltr">
                                        {formatFileSize(fileInfo.size)}
                                    </div>
                                </div>
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 text-xs font-bold">
                                    ملف محمّل محلياً
                                </span>
                            </div>
                        ) : (
                            <ToolTextarea
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                placeholder="أدخل أي نص لحساب SHA-256 و SHA-512..."
                                className="min-h-[110px]"
                                dir="auto"
                            />
                        )}

                        <ToolCheckbox
                            label="عرض النتيجة بأحرف كبيرة (UPPERCASE)"
                            checked={uppercase}
                            onChange={setUppercase}
                        />
                    </div>

                    {/* Hashes Output */}
                    <div className="space-y-2.5">
                        {ALGOS.map((algo) => (
                            <div
                                key={algo}
                                className="bg-surface-base border border-border-subtle rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                                <div className="min-w-0 flex-1 space-y-1">
                                    <span className="text-[11px] font-bold text-brand-primary block" dir="ltr">
                                        {algo}
                                    </span>
                                    <div className="font-mono text-xs text-text-primary break-all" dir="ltr">
                                        {hashes[algo] || '—'}
                                    </div>
                                </div>
                                <ToolButton
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => copyVal(hashes[algo], algo)}
                                    disabled={!hashes[algo]}
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    نسخ
                                </ToolButton>
                            </div>
                        ))}
                    </div>

                    {/* Hash Verification Comparator */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-2.5">
                        <label className="text-xs font-bold text-text-muted block">
                            التحقق من مطابقة البصمة (الصق قيمة Hash للمقارنة)
                        </label>
                        <ToolInput
                            value={compareHash}
                            onChange={(e) => setCompareHash(e.target.value)}
                            placeholder="الصق بصمة SHA-256 أو SHA-512 هنا للتحقق..."
                            dir="ltr"
                            className="font-mono text-xs"
                        />
                        {normalizedCompare && (
                            <div
                                className={`flex items-center gap-2 text-xs font-bold px-3 py-2 rounded-xl ${
                                    matchedAlgo
                                        ? 'bg-emerald-500/15 text-emerald-600'
                                        : 'bg-red-500/15 text-red-500'
                                }`}
                            >
                                {matchedAlgo ? (
                                    <>
                                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                                        <span>تطابق تام مع خوارزمية {matchedAlgo}!</span>
                                    </>
                                ) : (
                                    <>
                                        <XCircle className="w-4 h-4 shrink-0" />
                                        <span>البصمة غير مطابقة لأي من القيم المحسوبة</span>
                                    </>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {tab === 'hmac' && (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">المفتاح السري (Secret Key)</label>
                            <div className="relative">
                                <ToolInput
                                    type={showSecret ? 'text' : 'password'}
                                    value={hmacSecret}
                                    onChange={(e) => setHmacSecret(e.target.value)}
                                    placeholder="أدخل المفتاح السري..."
                                    dir="ltr"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowSecret((s) => !s)}
                                    aria-label="إظهار أو إخفاء المفتاح"
                                    className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-primary cursor-pointer"
                                >
                                    {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">خوارزمية التوقيع</label>
                            <ToolSelect
                                value={hmacAlgo}
                                onChange={(e) => setHmacAlgo(e.target.value as 'SHA-256' | 'SHA-384' | 'SHA-512')}
                            >
                                <option value="SHA-256">HMAC-SHA256</option>
                                <option value="SHA-384">HMAC-SHA384</option>
                                <option value="SHA-512">HMAC-SHA512</option>
                            </ToolSelect>
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">الرسالة (Message)</label>
                        <ToolTextarea
                            value={hmacMsg}
                            onChange={(e) => setHmacMsg(e.target.value)}
                            placeholder="أدخل النص المراد توقيعه..."
                            className="min-h-[100px]"
                            dir="auto"
                        />
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-border-subtle">
                        {[
                            { label: `HMAC-${hmacAlgo} (Hex)`, val: hmacHex },
                            { label: `HMAC-${hmacAlgo} (Base64)`, val: hmacB64 },
                        ].map((row) => (
                            <div
                                key={row.label}
                                className="bg-surface-raised border border-border-subtle rounded-xl p-3.5 flex items-center justify-between gap-3"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="text-[11px] font-bold text-brand-primary" dir="ltr">
                                        {row.label}
                                    </div>
                                    <div className="font-mono text-xs text-text-primary break-all" dir="ltr">
                                        {row.val || '—'}
                                    </div>
                                </div>
                                <ToolButton size="sm" variant="secondary" onClick={() => copyVal(row.val, row.label)} disabled={!row.val}>
                                    <Copy className="w-3.5 h-3.5" />
                                    نسخ
                                </ToolButton>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {tab === 'uuid' && (
                <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <span className="text-xs font-bold text-text-muted">العدد:</span>
                            <div className="w-24">
                                <ToolInput
                                    type="number"
                                    min={1}
                                    max={20}
                                    value={uuidCount}
                                    onChange={(e) => {
                                        const c = Math.min(20, Math.max(1, Number(e.target.value) || 1));
                                        setUuidCount(c);
                                        regenerateUuids(c, uuidUpper, uuidNoHyphens);
                                    }}
                                    dir="ltr"
                                />
                            </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <ToolButton size="sm" variant="primary" onClick={() => regenerateUuids()}>
                                <RefreshCw className="w-3.5 h-3.5" />
                                توليد جديد
                            </ToolButton>
                            <ToolButton size="sm" variant="secondary" onClick={() => copyVal(uuids.join('\n'), 'جميع معرفات UUID')}>
                                <Copy className="w-3.5 h-3.5" />
                                نسخ الكل
                            </ToolButton>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <ToolCheckbox
                            label="أحرف كبيرة (UPPERCASE)"
                            checked={uuidUpper}
                            onChange={(v) => {
                                setUuidUpper(v);
                                regenerateUuids(uuidCount, v, uuidNoHyphens);
                            }}
                        />
                        <ToolCheckbox
                            label="بدون شرطات (-)"
                            checked={uuidNoHyphens}
                            onChange={(v) => {
                                setUuidNoHyphens(v);
                                regenerateUuids(uuidCount, uuidUpper, v);
                            }}
                        />
                    </div>

                    <div className="space-y-2">
                        {uuids.map((id, idx) => (
                            <div
                                key={`${id}-${idx}`}
                                className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-surface-raised border border-border-subtle"
                            >
                                <span className="font-mono text-xs sm:text-sm text-text-primary break-all" dir="ltr">
                                    {id}
                                </span>
                                <ToolButton size="sm" variant="ghost" onClick={() => copyVal(id, 'UUID')}>
                                    <Copy className="w-3.5 h-3.5" />
                                </ToolButton>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
