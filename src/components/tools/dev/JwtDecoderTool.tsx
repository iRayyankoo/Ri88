"use client";
import React, { useMemo, useState } from 'react';
import { ToolButton, ToolTextarea } from '../ToolUi';
import { decodeJwt, encodeBase64Utf8 } from '@/lib/tools/developer';
import { useClientNowDate } from '@/lib/tools/clientDate';
import { AlertTriangle, CheckCircle2, Clock, Copy, ShieldAlert, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

function buildSampleArabicJwt(nowMsInput: number = Date.now()): string {
    const nowSec = Math.floor(nowMsInput / 1000);
    const header = encodeBase64Utf8(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), true);
    const payload = encodeBase64Utf8(
        JSON.stringify({
            sub: 'ri88-user-01',
            name: 'سارة العتيبي',
            org: 'Ri88',
            role: 'admin',
            iat: nowSec,
            exp: nowSec + 3600,
        }),
        true
    );
    return `${header}.${payload}.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c`;
}

export function JwtDecoderTool() {
    const initialNowDate = useClientNowDate();
    const [customNowMs, setCustomNowMs] = useState<number | null>(null);
    const nowMs = customNowMs ?? (initialNowDate ? initialNowDate.getTime() : null);
    const defaultToken = useMemo(
        () => (initialNowDate ? buildSampleArabicJwt(initialNowDate.getTime()) : ''),
        [initialNowDate]
    );
    const [customToken, setCustomToken] = useState<string | null>(null);
    const token = customToken ?? defaultToken;

    const decoded = useMemo(
        () => (nowMs === null ? decodeJwt('', 0) : decodeJwt(token, nowMs)),
        [nowMs, token]
    );

    const copyJson = async (value: string, label: string) => {
        try {
            await navigator.clipboard.writeText(value);
            toast.success(`تم نسخ ${label}`);
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    return (
        <div className="space-y-5">
            {/* Local Privacy Notice */}
            <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-bold text-emerald-600">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>
                    خصوصية كاملة: يتم فك تشفير رمز JWT محلياً بالكامل داخل متصفحك فقط، ولا يتم إرسال أي رمز إلى أي خادم خارجي.
                </span>
            </div>

            {/* Input */}
            <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-text-muted">رمز JWT (Header.Payload.Signature)</label>
                    <div className="flex gap-2">
                        <ToolButton
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                                const now = Date.now();
                                setCustomNowMs(now);
                                setCustomToken(buildSampleArabicJwt(now));
                            }}
                        >
                            مثال JWT عربي
                        </ToolButton>
                        <ToolButton size="sm" variant="outline" onClick={() => setCustomToken('')}>
                            مسح
                        </ToolButton>
                    </div>
                </div>
                <ToolTextarea
                    value={token}
                    onChange={(e) => {
                        setCustomNowMs(Date.now());
                        setCustomToken(e.target.value);
                    }}
                    placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                    className="min-h-[100px] font-mono text-xs break-all"
                    dir="ltr"
                />
            </div>

            {!decoded.valid ? (
                token.trim() ? (
                    <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                        {decoded.error}
                    </div>
                ) : null
            ) : (
                <div className="space-y-5">
                    {/* Color-Coded Token Visual Breakdown */}
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-text-muted">تشريح أجزاء الرمز الملونة</span>
                            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                                {decoded.status === 'valid' && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        ساري الصلاحية
                                    </span>
                                )}
                                {decoded.status === 'expired' && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-500/15 text-red-500">
                                        <AlertTriangle className="w-3.5 h-3.5" />
                                        منتهي الصلاحية (Expired)
                                    </span>
                                )}
                                {decoded.status === 'not-yet-valid' && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600">
                                        <Clock className="w-3.5 h-3.5" />
                                        غير نشط بعد (nbf)
                                    </span>
                                )}
                                {decoded.status === 'no-expiry' && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-text-muted">
                                        بدون تاريخ انتهاء (exp)
                                    </span>
                                )}
                                {decoded.alg && (
                                    <span className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle font-mono text-text-primary" dir="ltr">
                                        alg: {decoded.alg}
                                    </span>
                                )}
                            </div>
                        </div>

                        <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle font-mono text-xs break-all leading-relaxed" dir="ltr">
                            <span className="text-rose-600 font-bold">{decoded.parts[0]}</span>
                            <span className="text-text-muted font-bold">.</span>
                            <span className="text-violet-600 font-bold">{decoded.parts[1]}</span>
                            <span className="text-text-muted font-bold">.</span>
                            <span className="text-brand-primary font-bold">{decoded.parts[2]}</span>
                        </div>
                    </div>

                    {decoded.isAlgNone && (
                        <div className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 text-xs font-bold text-red-500">
                            <ShieldAlert className="w-4 h-4 shrink-0" />
                            <span>تحذير أمني: هذا الرمز يستخدم الخوارزمية غير الموقّعة (alg: &quot;none&quot;) ولا ينبغي الوثوق به في الإنتاج!</span>
                        </div>
                    )}

                    {/* Timestamps Bar */}
                    {(decoded.timestamps.iat || decoded.timestamps.nbf || decoded.timestamps.exp) && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            {(
                                [
                                    { key: 'iat', label: 'تاريخ الإصدار (iat)', val: decoded.timestamps.iat },
                                    { key: 'nbf', label: 'يبدأ العمل في (nbf)', val: decoded.timestamps.nbf },
                                    { key: 'exp', label: 'تاريخ الانتهاء (exp)', val: decoded.timestamps.exp },
                                ] as const
                            )
                                .filter((item) => item.val !== null)
                                .map((item) => (
                                    <div
                                        key={item.key}
                                        className="bg-surface-base border border-border-subtle rounded-xl p-3 space-y-1"
                                    >
                                        <div className="text-[11px] font-bold text-text-muted">{item.label}</div>
                                        <div className="text-xs font-bold text-text-primary">{item.val!.localAr}</div>
                                        <div className="text-[11px] font-mono text-text-muted" dir="ltr">
                                            {item.val!.iso}
                                        </div>
                                    </div>
                                ))}
                        </div>
                    )}

                    {/* Header & Payload JSON Cards */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="bg-rose-500/5 border border-rose-500/30 rounded-2xl overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-2.5 border-b border-rose-500/20">
                                <span className="text-xs font-bold text-rose-600">الترويسة (Header)</span>
                                <ToolButton
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => copyJson(JSON.stringify(decoded.header, null, 2), 'Header')}
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    نسخ
                                </ToolButton>
                            </div>
                            <pre className="p-4 text-xs font-mono text-text-primary overflow-x-auto" dir="ltr">
                                {JSON.stringify(decoded.header, null, 2)}
                            </pre>
                        </div>

                        <div className="bg-violet-500/5 border border-violet-500/30 rounded-2xl overflow-hidden">
                            <div className="flex items-center justify-between px-4 py-2.5 border-b border-violet-500/20">
                                <span className="text-xs font-bold text-violet-600">البيانات (Payload)</span>
                                <ToolButton
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => copyJson(JSON.stringify(decoded.payload, null, 2), 'Payload')}
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    نسخ
                                </ToolButton>
                            </div>
                            <pre className="p-4 text-xs font-mono text-text-primary overflow-x-auto" dir="ltr">
                                {JSON.stringify(decoded.payload, null, 2)}
                            </pre>
                        </div>
                    </div>

                    {/* Signature Card */}
                    <div className="bg-brand-primary/5 border border-brand-primary/30 rounded-2xl p-4 space-y-1.5">
                        <div className="text-xs font-bold text-brand-primary">التوقيع الرقمي (Signature)</div>
                        <div className="font-mono text-xs text-text-primary break-all" dir="ltr">
                            {decoded.signature || '(فارغ)'}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
