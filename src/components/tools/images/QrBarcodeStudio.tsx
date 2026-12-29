"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ToolButton, ToolCheckbox, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import { generateQrSvg, renderQrToCanvas, type QrErrorCorrectionLevel } from '@/lib/tools/qr';
import {
    encodeBarcode,
    renderBarcodeSvg,
    renderBarcodeToCanvas,
    validateEan13,
    type BarcodeFormat,
} from '@/lib/tools/barcode';
import { evaluateWcagContrast } from '@/lib/tools/design';
import { normalizeWhatsAppPhone } from '@/lib/tools/arabic-text';
import { AlertTriangle, Barcode, Download, ImagePlus, QrCode, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type StudioTab = 'qr' | 'barcode';
type QrPresetType = 'url' | 'whatsapp' | 'wifi' | 'vcard' | 'text';

function escapeWifiField(value: string): string {
    return value.replace(/([\\;,:"])/g, '\\$1');
}

function drawRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
}

export function QrBarcodeStudio() {
    const [tab, setTab] = useState<StudioTab>('qr');

    // QR State
    const [preset, setPreset] = useState<QrPresetType>('url');
    const [urlVal, setUrlVal] = useState('https://www.ri88.org');
    const [waPhone, setWaPhone] = useState('0551234567');
    const [waMsg, setWaMsg] = useState('مرحباً، أود التواصل معكم');
    const [wifiSsid, setWifiSsid] = useState('');
    const [wifiPass, setWifiPass] = useState('');
    const [wifiSec, setWifiSec] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
    const [wifiHidden, setWifiHidden] = useState(false);
    const [vcardName, setVcardName] = useState('');
    const [vcardPhone, setVcardPhone] = useState('');
    const [vcardEmail, setVcardEmail] = useState('');
    const [vcardOrg, setVcardOrg] = useState('');
    const [vcardWeb, setVcardWeb] = useState('');
    const [freeText, setFreeText] = useState('');

    const [qrDark, setQrDark] = useState('#0F172A');
    const [qrLight, setQrLight] = useState('#FFFFFF');
    const [qrSize, setQrSize] = useState<256 | 512 | 1024>(512);
    const [qrMargin, setQrMargin] = useState<number>(2);
    const [qrEcc, setQrEcc] = useState<QrErrorCorrectionLevel>('M');
    const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
    const [logoScalePct, setLogoScalePct] = useState<number>(22);
    const [qrError, setQrError] = useState<string | null>(null);
    const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const logoInputRef = useRef<HTMLInputElement | null>(null);

    // 1D Barcode State
    const [barcodeFmt, setBarcodeFmt] = useState<BarcodeFormat>('code128');
    const [barcodeInput, setBarcodeInput] = useState('RI88-2026');
    const [barFg, setBarFg] = useState('#0F172A');
    const [barBg, setBarBg] = useState('#FFFFFF');
    const [barHeight, setBarHeight] = useState<number>(96);
    const [barModuleWidth, setBarModuleWidth] = useState<number>(2);
    const [barShowText, setBarShowText] = useState<boolean>(true);

    const effectiveEcc: QrErrorCorrectionLevel = logoDataUrl ? 'H' : qrEcc;

    const qrPayload = useMemo(() => {
        switch (preset) {
            case 'url':
                return urlVal.trim();
            case 'whatsapp': {
                const norm = normalizeWhatsAppPhone(waPhone, '966');
                if (!norm.normalized) return '';
                const msg = waMsg.trim();
                return msg
                    ? `https://wa.me/${norm.normalized}?text=${encodeURIComponent(msg)}`
                    : `https://wa.me/${norm.normalized}`;
            }
            case 'wifi':
                if (!wifiSsid.trim()) return '';
                return `WIFI:T:${wifiSec};S:${escapeWifiField(wifiSsid.trim())};P:${escapeWifiField(wifiPass)};H:${wifiHidden ? 'true' : 'false'};;`;
            case 'vcard': {
                if (!vcardName.trim() && !vcardPhone.trim()) return '';
                const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
                if (vcardName.trim()) lines.push(`FN:${vcardName.trim()}`);
                if (vcardOrg.trim()) lines.push(`ORG:${vcardOrg.trim()}`);
                if (vcardPhone.trim()) lines.push(`TEL;TYPE=CELL:${vcardPhone.trim()}`);
                if (vcardEmail.trim()) lines.push(`EMAIL:${vcardEmail.trim()}`);
                if (vcardWeb.trim()) lines.push(`URL:${vcardWeb.trim()}`);
                lines.push('END:VCARD');
                return lines.join('\n');
            }
            case 'text':
                return freeText.trim();
        }
    }, [freeText, preset, urlVal, vcardEmail, vcardName, vcardOrg, vcardPhone, vcardWeb, waMsg, waPhone, wifiHidden, wifiPass, wifiSec, wifiSsid]);

    const qrContrast = useMemo(() => evaluateWcagContrast(qrDark, qrLight), [qrDark, qrLight]);

    const compositeQrOnCanvas = async (canvas: HTMLCanvasElement, sizePx: number) => {
        await renderQrToCanvas(canvas, qrPayload, {
            width: sizePx,
            margin: qrMargin,
            errorCorrectionLevel: effectiveEcc,
            dark: qrDark,
            light: qrLight,
        });

        if (logoDataUrl) {
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            await new Promise<void>((resolve) => {
                const img = new Image();
                img.onload = () => {
                    const boxSize = Math.round((sizePx * Math.min(26, Math.max(14, logoScalePct))) / 100);
                    const pad = Math.round(boxSize * 0.1);
                    const totalBox = boxSize + pad * 2;
                    const bx = Math.round((sizePx - totalBox) / 2);
                    const by = Math.round((sizePx - totalBox) / 2);

                    ctx.save();
                    ctx.fillStyle = qrLight;
                    drawRoundedRect(ctx, bx, by, totalBox, totalBox, Math.round(totalBox * 0.18));
                    ctx.fill();

                    const aspect = (img.naturalWidth || 1) / (img.naturalHeight || 1);
                    let dw = boxSize;
                    let dh = boxSize;
                    if (aspect > 1) dh = boxSize / aspect;
                    else dw = boxSize * aspect;
                    const dx = (sizePx - dw) / 2;
                    const dy = (sizePx - dh) / 2;
                    ctx.drawImage(img, dx, dy, dw, dh);
                    ctx.restore();
                    resolve();
                };
                img.onerror = () => resolve();
                img.src = logoDataUrl;
            });
        }
    };

    // Live QR Preview Rendering
    useEffect(() => {
        if (tab !== 'qr') return;
        const canvas = qrCanvasRef.current;
        if (!canvas || !qrPayload) {
            setQrError(null);
            return;
        }
        let cancelled = false;
        (async () => {
            try {
                await compositeQrOnCanvas(canvas, 320);
                if (!cancelled) setQrError(null);
            } catch (e: unknown) {
                if (!cancelled) {
                    setQrError(e instanceof Error ? e.message : 'تعذر توليد رمز QR');
                }
            }
        })();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tab, qrPayload, qrDark, qrLight, qrMargin, effectiveEcc, logoDataUrl, logoScalePct]);

    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (file.size > 5 * 1024 * 1024) {
            toast.error('حجم الشعار يجب ألا يتجاوز 5 ميجابايت');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            if (typeof reader.result === 'string') {
                setLogoDataUrl(reader.result);
                toast.success('تم رفع الشعار وتفعيل تصحيح الأخطاء العالي (ECC H)');
            }
        };
        reader.readAsDataURL(file);
    };

    const downloadQrPng = async () => {
        if (!qrPayload) return;
        try {
            const offscreen = document.createElement('canvas');
            await compositeQrOnCanvas(offscreen, qrSize);
            const url = offscreen.toDataURL('image/png');
            const a = document.createElement('a');
            a.href = url;
            a.download = `ri88-qr-${qrSize}px.png`;
            a.click();
            toast.success('تم تحميل رمز QR بصيغة PNG');
        } catch {
            toast.error('تعذر تحميل PNG');
        }
    };

    const downloadQrSvg = async () => {
        if (!qrPayload) return;
        try {
            let svg = await generateQrSvg(qrPayload, {
                width: qrSize,
                margin: qrMargin,
                errorCorrectionLevel: effectiveEcc,
                dark: qrDark,
                light: qrLight,
            });
            if (logoDataUrl) {
                const vbMatch = svg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
                const vbW = vbMatch ? Number(vbMatch[1]) : 41;
                const vbH = vbMatch ? Number(vbMatch[2]) : 41;
                const ratio = Math.min(26, Math.max(14, logoScalePct)) / 100;
                const box = Number((vbW * ratio).toFixed(2));
                const pad = Number((box * 0.14).toFixed(2));
                const bgW = Number((box + pad * 2).toFixed(2));
                const bgX = Number(((vbW - bgW) / 2).toFixed(2));
                const bgY = Number(((vbH - bgW) / 2).toFixed(2));
                const imgX = Number(((vbW - box) / 2).toFixed(2));
                const imgY = Number(((vbH - box) / 2).toFixed(2));
                const rx = Number((bgW * 0.16).toFixed(2));
                const safeHref = logoDataUrl.replace(/"/g, '&quot;');
                const overlay = `<rect x="${bgX}" y="${bgY}" width="${bgW}" height="${bgW}" rx="${rx}" fill="${qrLight}" /><image href="${safeHref}" x="${imgX}" y="${imgY}" width="${box}" height="${box}" preserveAspectRatio="xMidYMid meet" />`;
                svg = svg.replace('</svg>', `${overlay}</svg>`);
            }
            const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'ri88-qr.svg';
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
            toast.success('تم تحميل رمز QR بصيغة SVG');
        } catch {
            toast.error('تعذر تحميل SVG');
        }
    };

    // Barcode computed state
    const barcodeState = useMemo(() => {
        if (!barcodeInput.trim()) return { ok: false as const, error: 'أدخل قيمة لتوليد الباركود' };
        try {
            const encoded = encodeBarcode(barcodeFmt, barcodeInput.trim());
            const svg = renderBarcodeSvg(encoded, {
                fgColor: barFg,
                bgColor: barBg,
                height: barHeight,
                moduleWidth: barModuleWidth,
                showText: barShowText,
            });
            return { ok: true as const, encoded, svg };
        } catch (e: unknown) {
            return {
                ok: false as const,
                error: e instanceof Error ? e.message : 'قيمة غير صالحة للباركود',
            };
        }
    }, [barBg, barFg, barHeight, barModuleWidth, barShowText, barcodeFmt, barcodeInput]);

    const eanCheckInfo = useMemo(() => {
        if (barcodeFmt !== 'ean13' || !barcodeInput.trim()) return null;
        return validateEan13(barcodeInput);
    }, [barcodeFmt, barcodeInput]);

    const downloadBarcodeSvg = () => {
        if (!barcodeState.ok) return;
        const blob = new Blob([barcodeState.svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ri88-${barcodeFmt}-${barcodeState.encoded.value}.svg`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        toast.success('تم تحميل الباركود بصيغة SVG');
    };

    const downloadBarcodePng = () => {
        if (!barcodeState.ok) return;
        const canvas = document.createElement('canvas');
        renderBarcodeToCanvas(canvas, barcodeState.encoded, {
            fgColor: barFg,
            bgColor: barBg,
            height: barHeight,
            moduleWidth: Math.max(2, barModuleWidth),
            showText: barShowText,
        });
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = `ri88-${barcodeFmt}-${barcodeState.encoded.value}.png`;
        a.click();
        toast.success('تم تحميل الباركود بصيغة PNG');
    };

    return (
        <div className="space-y-6">
            {/* Top Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-surface-base border border-border-subtle rounded-2xl">
                <button
                    type="button"
                    onClick={() => setTab('qr')}
                    className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                        tab === 'qr'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    <QrCode className="w-4 h-4" />
                    رمز QR مخصص (مع شعار)
                </button>
                <button
                    type="button"
                    onClick={() => setTab('barcode')}
                    className={`flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                        tab === 'barcode'
                            ? 'bg-brand-primary text-white shadow-sm'
                            : 'text-text-muted hover:text-text-primary'
                    }`}
                >
                    <Barcode className="w-4 h-4" />
                    باركود 1D (Code128 / EAN-13)
                </button>
            </div>

            {tab === 'qr' ? (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Left Controls */}
                    <div className="lg:col-span-7 space-y-5 bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5">
                        {/* Presets */}
                        <div className="flex flex-wrap gap-2">
                            {(
                                [
                                    { id: 'url', label: 'رابط (URL)' },
                                    { id: 'whatsapp', label: 'واتساب' },
                                    { id: 'wifi', label: 'واي فاي (Wi-Fi)' },
                                    { id: 'vcard', label: 'بطاقة اتصال' },
                                    { id: 'text', label: 'نص حر' },
                                ] as const
                            ).map((p) => (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => setPreset(p.id)}
                                    className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                        preset === p.id
                                            ? 'bg-brand-primary text-white border-brand-primary'
                                            : 'bg-surface-raised text-text-primary border-border-subtle hover:border-brand-primary/40'
                                    }`}
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>

                        {/* Dynamic Preset Inputs */}
                        {preset === 'url' && (
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-text-muted block">الرابط الإلكتروني</label>
                                <ToolInput
                                    value={urlVal}
                                    onChange={(e) => setUrlVal(e.target.value)}
                                    placeholder="https://www.ri88.org"
                                    dir="ltr"
                                />
                            </div>
                        )}

                        {preset === 'whatsapp' && (
                            <div className="space-y-3">
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-text-muted block">
                                        رقم الجوال (يُحوَّل 05 تلقائياً إلى 9665)
                                    </label>
                                    <ToolInput
                                        value={waPhone}
                                        onChange={(e) => setWaPhone(e.target.value)}
                                        placeholder="0551234567"
                                        dir="ltr"
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <label className="text-xs font-bold text-text-muted block">رسالة جاهزة اختيارية</label>
                                    <ToolTextarea
                                        value={waMsg}
                                        onChange={(e) => setWaMsg(e.target.value)}
                                        placeholder="السلام عليكم..."
                                        className="min-h-[80px]"
                                    />
                                </div>
                            </div>
                        )}

                        {preset === 'wifi' && (
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-text-muted block">اسم الشبكة (SSID)</label>
                                        <ToolInput
                                            value={wifiSsid}
                                            onChange={(e) => setWifiSsid(e.target.value)}
                                            placeholder="Ri88_Guest"
                                            dir="ltr"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-text-muted block">نوع التشفير</label>
                                        <ToolSelect
                                            value={wifiSec}
                                            onChange={(e) => setWifiSec(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                                        >
                                            <option value="WPA">WPA / WPA2 / WPA3</option>
                                            <option value="WEP">WEP</option>
                                            <option value="nopass">شبكة مفتوحة بدون كلمة مرور</option>
                                        </ToolSelect>
                                    </div>
                                </div>
                                {wifiSec !== 'nopass' && (
                                    <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-text-muted block">كلمة مرور الشبكة</label>
                                        <ToolInput
                                            value={wifiPass}
                                            onChange={(e) => setWifiPass(e.target.value)}
                                            placeholder="••••••••"
                                            dir="ltr"
                                        />
                                    </div>
                                )}
                                <ToolCheckbox label="شبكة مخفية (Hidden SSID)" checked={wifiHidden} onChange={setWifiHidden} />
                            </div>
                        )}

                        {preset === 'vcard' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <ToolInput value={vcardName} onChange={(e) => setVcardName(e.target.value)} placeholder="الاسم الكامل" />
                                <ToolInput value={vcardPhone} onChange={(e) => setVcardPhone(e.target.value)} placeholder="رقم الجوال" dir="ltr" />
                                <ToolInput value={vcardEmail} onChange={(e) => setVcardEmail(e.target.value)} placeholder="البريد الإلكتروني" dir="ltr" />
                                <ToolInput value={vcardOrg} onChange={(e) => setVcardOrg(e.target.value)} placeholder="الشركة / الجهة" />
                                <div className="sm:col-span-2">
                                    <ToolInput value={vcardWeb} onChange={(e) => setVcardWeb(e.target.value)} placeholder="الموقع الإلكتروني" dir="ltr" />
                                </div>
                            </div>
                        )}

                        {preset === 'text' && (
                            <ToolTextarea
                                value={freeText}
                                onChange={(e) => setFreeText(e.target.value)}
                                placeholder="اكتب أي نص عربي أو إنجليزي لتحويله إلى رمز QR..."
                                className="min-h-[100px]"
                            />
                        )}

                        {/* Colors & Quality */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-border-subtle">
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-text-muted block">لون الرمز</label>
                                <div className="flex items-center gap-2 bg-surface-raised border border-border-subtle rounded-xl p-1.5">
                                    <input
                                        type="color"
                                        value={qrDark}
                                        onChange={(e) => setQrDark(e.target.value)}
                                        aria-label="لون الرمز"
                                        className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                                    />
                                    <span className="text-xs font-mono text-text-primary" dir="ltr">{qrDark.toUpperCase()}</span>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-text-muted block">لون الخلفية</label>
                                <div className="flex items-center gap-2 bg-surface-raised border border-border-subtle rounded-xl p-1.5">
                                    <input
                                        type="color"
                                        value={qrLight}
                                        onChange={(e) => setQrLight(e.target.value)}
                                        aria-label="لون الخلفية"
                                        className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                                    />
                                    <span className="text-xs font-mono text-text-primary" dir="ltr">{qrLight.toUpperCase()}</span>
                                </div>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-text-muted block">دقة التصدير</label>
                                <ToolSelect
                                    value={String(qrSize)}
                                    onChange={(e) => setQrSize(Number(e.target.value) as 256 | 512 | 1024)}
                                >
                                    <option value="256">256 px</option>
                                    <option value="512">512 px</option>
                                    <option value="1024">1024 px</option>
                                </ToolSelect>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-bold text-text-muted block">تصحيح الأخطاء</label>
                                <ToolSelect
                                    value={effectiveEcc}
                                    disabled={Boolean(logoDataUrl)}
                                    onChange={(e) => setQrEcc(e.target.value as QrErrorCorrectionLevel)}
                                >
                                    <option value="L">L (7%)</option>
                                    <option value="M">M (15%)</option>
                                    <option value="Q">Q (25%)</option>
                                    <option value="H">H (30%)</option>
                                </ToolSelect>
                            </div>
                        </div>

                        {qrContrast.ratio < 3 && (
                            <div className="flex items-center gap-2 p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-600 text-xs font-bold">
                                <AlertTriangle className="w-4 h-4 shrink-0" />
                                <span>
                                    تحذير: التباين بين لون الرمز والخلفية منخفض ({qrContrast.ratio}:1) وقد يصعب مسحه بالكاميرا — يُنصح بتباين 3:1 على الأقل.
                                </span>
                            </div>
                        )}

                        {/* Margin & Center Logo Upload */}
                        <div className="space-y-3 pt-3 border-t border-border-subtle">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <input
                                        ref={logoInputRef}
                                        type="file"
                                        accept="image/png,image/svg+xml,image/jpeg,image/webp"
                                        onChange={handleLogoUpload}
                                        className="hidden"
                                    />
                                    <ToolButton
                                        size="sm"
                                        variant="secondary"
                                        onClick={() => logoInputRef.current?.click()}
                                    >
                                        <ImagePlus className="w-4 h-4" />
                                        {logoDataUrl ? 'تغيير الشعار الوسطي' : 'إضافة شعار في المنتصف'}
                                    </ToolButton>
                                    {logoDataUrl && (
                                        <ToolButton
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => {
                                                setLogoDataUrl(null);
                                                if (logoInputRef.current) logoInputRef.current.value = '';
                                            }}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                            إزالة الشعار
                                        </ToolButton>
                                    )}
                                </div>
                                {logoDataUrl && (
                                    <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600">
                                        ECC H مفعّل تلقائياً (30%)
                                    </span>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <div className="flex justify-between text-xs font-bold text-text-muted">
                                        <span>الهامش الأبيض (Margin)</span>
                                        <span dir="ltr">{qrMargin}</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={1}
                                        max={6}
                                        value={qrMargin}
                                        onChange={(e) => setQrMargin(Number(e.target.value))}
                                        className="w-full accent-brand-primary cursor-pointer"
                                    />
                                </div>
                                {logoDataUrl && (
                                    <div className="space-y-1">
                                        <div className="flex justify-between text-xs font-bold text-text-muted">
                                            <span>حجم الشعار (حد أقصى 26% للمسح الآمن)</span>
                                            <span dir="ltr">{logoScalePct}%</span>
                                        </div>
                                        <input
                                            type="range"
                                            min={14}
                                            max={26}
                                            value={logoScalePct}
                                            onChange={(e) => setLogoScalePct(Number(e.target.value))}
                                            className="w-full accent-brand-primary cursor-pointer"
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Right QR Live Preview */}
                    <div className="lg:col-span-5 bg-surface-base border border-border-subtle rounded-2xl p-5 flex flex-col items-center gap-4">
                        <div className="p-4 rounded-2xl bg-surface-raised border border-border-subtle flex items-center justify-center min-h-[260px] w-full">
                            {qrPayload ? (
                                <canvas
                                    ref={qrCanvasRef}
                                    className="max-w-[260px] w-full h-auto rounded-xl shadow-sm"
                                />
                            ) : (
                                <p className="text-xs text-text-muted font-bold text-center">
                                    أدخل البيانات لعرض رمز QR مباشرة
                                </p>
                            )}
                        </div>

                        {qrError && <p className="text-xs text-red-500 font-bold">{qrError}</p>}

                        <div className="grid grid-cols-2 gap-2.5 w-full">
                            <ToolButton onClick={downloadQrPng} disabled={!qrPayload || Boolean(qrError)} variant="primary">
                                <Download className="w-4 h-4" />
                                تحميل PNG
                            </ToolButton>
                            <ToolButton onClick={downloadQrSvg} disabled={!qrPayload || Boolean(qrError)} variant="secondary">
                                <Download className="w-4 h-4" />
                                تحميل SVG
                            </ToolButton>
                        </div>
                    </div>
                </div>
            ) : (
                /* 1D Barcode Studio Tab */
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    <div className="lg:col-span-6 bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setBarcodeFmt('code128');
                                    setBarcodeInput('RI88-2026');
                                }}
                                className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                    barcodeFmt === 'code128'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                }`}
                            >
                                Code128 (نص وأرقام)
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setBarcodeFmt('ean13');
                                    setBarcodeInput('628100653012');
                                }}
                                className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                                    barcodeFmt === 'ean13'
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-raised text-text-primary border-border-subtle'
                                }`}
                            >
                                EAN-13 (منتجات 12/13 رقم)
                            </button>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-xs font-bold text-text-muted block">
                                {barcodeFmt === 'ean13'
                                    ? 'أدخل 12 رقماً (تُحسب خانة التحقق الـ 13 تلقائياً) أو 13 رقماً للتحقق'
                                    : 'أدخل نصاً أو أرقاماً إنجليزية (ASCII)'}
                            </label>
                            <ToolInput
                                value={barcodeInput}
                                onChange={(e) => setBarcodeInput(e.target.value)}
                                placeholder={barcodeFmt === 'ean13' ? '628100653012' : 'RI88-2026'}
                                dir="ltr"
                            />
                            {eanCheckInfo && eanCheckInfo.valid && (
                                <div className="text-xs font-bold text-emerald-600">
                                    ✓ باركود EAN-13 صالح — الرقم الكامل: <span className="font-mono" dir="ltr">{eanCheckInfo.normalized}</span> (خانة التحقق: {eanCheckInfo.expectedCheckDigit})
                                </div>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-text-muted block">لون الخطوط</label>
                                <div className="flex items-center gap-2 bg-surface-raised border border-border-subtle rounded-xl p-1.5">
                                    <input type="color" value={barFg} onChange={(e) => setBarFg(e.target.value)} className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent" />
                                    <span className="text-xs font-mono text-text-primary" dir="ltr">{barFg.toUpperCase()}</span>
                                </div>
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs font-bold text-text-muted block">لون الخلفية</label>
                                <div className="flex items-center gap-2 bg-surface-raised border border-border-subtle rounded-xl p-1.5">
                                    <input type="color" value={barBg} onChange={(e) => setBarBg(e.target.value)} className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent" />
                                    <span className="text-xs font-mono text-text-primary" dir="ltr">{barBg.toUpperCase()}</span>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <div className="flex justify-between text-xs font-bold text-text-muted">
                                    <span>ارتفاع الباركود</span>
                                    <span dir="ltr">{barHeight}px</span>
                                </div>
                                <input
                                    type="range"
                                    min={50}
                                    max={160}
                                    value={barHeight}
                                    onChange={(e) => setBarHeight(Number(e.target.value))}
                                    className="w-full accent-brand-primary cursor-pointer"
                                />
                            </div>
                            <div className="space-y-1">
                                <div className="flex justify-between text-xs font-bold text-text-muted">
                                    <span>عرض الوحدة</span>
                                    <span dir="ltr">{barModuleWidth}px</span>
                                </div>
                                <input
                                    type="range"
                                    min={1}
                                    max={4}
                                    value={barModuleWidth}
                                    onChange={(e) => setBarModuleWidth(Number(e.target.value))}
                                    className="w-full accent-brand-primary cursor-pointer"
                                />
                            </div>
                        </div>

                        <ToolCheckbox
                            label="إظهار الرقم/النص أسفل الباركود"
                            checked={barShowText}
                            onChange={setBarShowText}
                        />
                    </div>

                    <div className="lg:col-span-6 bg-surface-base border border-border-subtle rounded-2xl p-5 flex flex-col items-center gap-4">
                        <div className="w-full min-h-[200px] bg-surface-raised border border-border-subtle rounded-2xl p-4 flex items-center justify-center overflow-x-auto">
                            {barcodeState.ok ? (
                                <img
                                    src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(barcodeState.svg)}`}
                                    alt={`Barcode ${barcodeState.encoded.displayText}`}
                                    className="max-w-full h-auto rounded-lg"
                                />
                            ) : (
                                <p className="text-xs font-bold text-red-500 text-center">{barcodeState.error}</p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 w-full">
                            <ToolButton onClick={downloadBarcodePng} disabled={!barcodeState.ok} variant="primary">
                                <Download className="w-4 h-4" />
                                تحميل PNG
                            </ToolButton>
                            <ToolButton onClick={downloadBarcodeSvg} disabled={!barcodeState.ok} variant="secondary">
                                <Download className="w-4 h-4" />
                                تحميل SVG
                            </ToolButton>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
