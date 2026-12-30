"use client";
import React, { useEffect, useMemo, useState } from 'react';
import { ToolButton, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import { buildWhatsAppLink, WHATSAPP_COUNTRY_CODES } from '@/lib/tools/arabic-text';
import { generateQrDataUrl } from '@/lib/tools/qr';
import { CheckCheck, Copy, Download, ExternalLink, MessageCircle } from 'lucide-react';
import { toast } from 'sonner';

const QUICK_MESSAGES = [
    'السلام عليكم، أود الاستفسار عن خدماتكم.',
    'مرحباً، أرغب في طلب عرض سعر.',
    'السلام عليكم، أحتاج مساعدة بخصوص طلبي.',
];

export function WhatsAppLinkTool() {
    const [countryCode, setCountryCode] = useState('966');
    const [rawPhone, setRawPhone] = useState('0551234567');
    const [message, setMessage] = useState('السلام عليكم، أود الاستفسار عن خدماتكم.');
    const [qrState, setQrState] = useState<{ key: string; url: string }>({ key: '', url: '' });

    const { link, phone } = useMemo(
        () => buildWhatsAppLink(rawPhone, message, countryCode),
        [countryCode, message, rawPhone]
    );

    const qrDataUrl = link && qrState.key === link ? qrState.url : '';

    useEffect(() => {
        if (!link) return;
        let cancelled = false;
        generateQrDataUrl(link, { width: 280, margin: 2, dark: '#0F172A', light: '#FFFFFF' })
            .then((url) => {
                if (!cancelled) setQrState({ key: link, url });
            })
            .catch(() => {
                if (!cancelled) setQrState({ key: link, url: '' });
            });
        return () => {
            cancelled = true;
        };
    }, [link]);

    const copyLink = async () => {
        if (!link) return;
        try {
            await navigator.clipboard.writeText(link);
            toast.success('تم نسخ رابط واتساب بنجاح');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const openLink = () => {
        if (!link) return;
        window.open(link, '_blank', 'noopener,noreferrer');
    };

    const downloadQr = () => {
        if (!qrDataUrl) return;
        const a = document.createElement('a');
        a.href = qrDataUrl;
        a.download = `whatsapp-${phone.normalized}.png`;
        a.click();
    };

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Builder Form */}
            <div className="lg:col-span-7 bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-5 space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">مفتاح الدولة</label>
                        <ToolSelect
                            value={countryCode}
                            onChange={(e) => setCountryCode(e.target.value)}
                            aria-label="مفتاح الدولة"
                        >
                            {WHATSAPP_COUNTRY_CODES.map((c) => (
                                <option key={c.iso} value={c.code}>
                                    {c.labelAr}
                                </option>
                            ))}
                        </ToolSelect>
                    </div>
                    <div className="sm:col-span-7 space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">
                            رقم الجوال (يدعم 05 و ٠٥ و +966)
                        </label>
                        <ToolInput
                            value={rawPhone}
                            onChange={(e) => setRawPhone(e.target.value)}
                            placeholder="0551234567"
                            dir="ltr"
                        />
                    </div>
                </div>

                {phone.normalized && (
                    <div
                        className={`text-xs font-bold px-3 py-2 rounded-xl border ${
                            phone.valid
                                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600'
                                : 'bg-red-500/10 border-red-500/30 text-red-500'
                        }`}
                    >
                        {phone.valid ? (
                            <span>
                                ✓ الرقم الدولي الموحّد: <span className="font-mono" dir="ltr">{phone.display}</span>
                            </span>
                        ) : (
                            <span>{phone.error}</span>
                        )}
                    </div>
                )}

                <div className="space-y-2">
                    <label className="text-xs font-bold text-text-muted block">الرسالة الترحيبية التلقائية (اختياري)</label>
                    <ToolTextarea
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="اكتب الرسالة التي ستظهر جاهزة للعميل عند فتح المحادثة..."
                        className="min-h-[100px]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                        {QUICK_MESSAGES.map((tpl, idx) => (
                            <button
                                key={idx}
                                type="button"
                                onClick={() => setMessage(tpl)}
                                className="px-2.5 py-1 rounded-lg bg-surface-raised border border-border-subtle text-[11px] font-bold text-text-muted hover:text-brand-primary hover:border-brand-primary/40 transition-colors cursor-pointer"
                            >
                                {tpl}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Output Link */}
                {link && (
                    <div className="space-y-3 pt-3 border-t border-border-subtle">
                        <div className="p-3 rounded-xl bg-surface-raised border border-border-subtle font-mono text-xs text-brand-primary break-all" dir="ltr">
                            {link}
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <ToolButton onClick={copyLink} variant="primary" size="md">
                                <Copy className="w-4 h-4" />
                                نسخ الرابط
                            </ToolButton>
                            <ToolButton onClick={openLink} variant="secondary" size="md">
                                <ExternalLink className="w-4 h-4" />
                                فتح في واتساب
                            </ToolButton>
                        </div>
                    </div>
                )}
            </div>

            {/* Live Chat Bubble Preview + Local QR */}
            <div className="lg:col-span-5 space-y-4">
                <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                    {/* WhatsApp Header */}
                    <div className="bg-emerald-600 text-white px-4 py-3 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                            <MessageCircle className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm font-bold truncate" dir="ltr">
                                {phone.display || '+966 5X XXX XXXX'}
                            </div>
                            <div className="text-[11px] text-white/80">متصل الآن — معاينة محادثة واتساب</div>
                        </div>
                    </div>

                    {/* Chat Body */}
                    <div className="p-4 bg-surface-raised min-h-[120px] flex flex-col justify-end">
                        <div className="self-start max-w-[90%] rounded-2xl rounded-tr-sm bg-emerald-500/15 border border-emerald-500/25 px-3.5 py-2.5 text-sm text-text-primary space-y-1">
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                                {message.trim() || 'سيتم فتح المحادثة مباشرة بدون رسالة مسبقة.'}
                            </p>
                            <div className="flex items-center justify-end gap-1 text-[10px] text-emerald-600 font-mono">
                                <span>الآن</span>
                                <CheckCheck className="w-3.5 h-3.5" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Local QR Card */}
                {qrDataUrl && (
                    <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 flex flex-col items-center gap-3">
                        <div className="text-xs font-bold text-text-muted">رمز QR فوري لرابط واتساب</div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={qrDataUrl}
                            alt="WhatsApp QR Code"
                            className="w-44 h-44 rounded-xl border border-border-subtle bg-white p-1.5"
                        />
                        <ToolButton size="sm" variant="secondary" onClick={downloadQr}>
                            <Download className="w-3.5 h-3.5" />
                            تحميل رمز QR (PNG)
                        </ToolButton>
                    </div>
                )}
            </div>
        </div>
    );
}
