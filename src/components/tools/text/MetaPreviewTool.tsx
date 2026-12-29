"use client";
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ToolButton, ToolInput, ToolSelect, ToolTextarea } from '../ToolUi';
import { generateMetaTagsHtml } from '@/lib/tools/developer';
import { Copy, Globe, ImagePlus, Monitor, Smartphone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

type PreviewTab = 'all' | 'google' | 'og' | 'x';

export function MetaPreviewTool() {
    const [title, setTitle] = useState('Ri88 — بوابة الأدوات العربية المجانية 100%');
    const [description, setDescription] = useState(
        'مجموعة أدوات عربية مجانية تعمل بالكامل داخل متصفحك بدون تسجيل: حاسبات سعودية، أدوات PDF، ضغط صور، وتحسين محركات البحث.'
    );
    const [url, setUrl] = useState('https://www.ri88.org/tools');
    const [siteName, setSiteName] = useState('Ri88');
    const [imageUrl, setImageUrl] = useState('');
    const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
    const [twitterCard, setTwitterCard] = useState<'summary_large_image' | 'summary'>('summary_large_image');
    const [twitterHandle, setTwitterHandle] = useState('@ri88_org');
    const [robots, setRobots] = useState<'index, follow' | 'noindex, nofollow'>('index, follow');

    const [previewTab, setPreviewTab] = useState<PreviewTab>('all');
    const [googleViewport, setGoogleViewport] = useState<'desktop' | 'mobile'>('desktop');
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    // Cleanup local blob URL on unmount or replacement
    useEffect(() => {
        return () => {
            if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
        };
    }, [localPreviewUrl]);

    const handleLocalImage = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl(URL.createObjectURL(file));
    };

    const clearLocalImage = () => {
        if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
        setLocalPreviewUrl(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const effectivePreviewImage = localPreviewUrl || (/^https?:\/\//i.test(imageUrl.trim()) ? imageUrl.trim() : '');

    const displayDomain = useMemo(() => {
        try {
            const parsed = new URL(url.trim().startsWith('http') ? url.trim() : `https://${url.trim()}`);
            return {
                host: parsed.hostname,
                breadcrumb: `${parsed.hostname}${parsed.pathname === '/' ? '' : parsed.pathname}`,
            };
        } catch {
            return { host: 'www.ri88.org', breadcrumb: 'www.ri88.org' };
        }
    }, [url]);

    const htmlCode = useMemo(
        () =>
            generateMetaTagsHtml({
                title,
                description,
                url,
                siteName,
                imageUrl, // Never passes blob: localPreviewUrl!
                twitterCard,
                twitterHandle,
                robots,
                locale: 'ar_SA',
            }),
        [description, imageUrl, robots, siteName, title, twitterCard, twitterHandle, url]
    );

    const titleGaugeClass =
        title.length <= 60
            ? 'text-emerald-600'
            : title.length <= 70
              ? 'text-amber-600'
              : 'text-red-500';
    const descGaugeClass =
        description.length <= 160
            ? 'text-emerald-600'
            : description.length <= 175
              ? 'text-amber-600'
              : 'text-red-500';

    const copyHtml = async () => {
        try {
            await navigator.clipboard.writeText(htmlCode);
            toast.success('تم نسخ وسوم Meta بنجاح');
        } catch {
            toast.error('تعذر النسخ إلى الحافظة');
        }
    };

    const serpTitle = title.length > 60 ? `${title.slice(0, 57)}...` : title || 'عنوان الصفحة';
    const serpDesc =
        description.length > 160
            ? `${description.slice(0, 157)}...`
            : description || 'وصف الصفحة الذي يظهر أسفل العنوان في نتائج محركات البحث.';

    return (
        <div className="space-y-6">
            {/* Inputs Form */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                            <span className="text-text-muted">عنوان الصفحة (Title)</span>
                            <span className={`font-mono ${titleGaugeClass}`} dir="ltr">
                                {title.length} / 60
                            </span>
                        </div>
                        <ToolInput
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="عنوان الصفحة الرئيسي..."
                        />
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">الرابط الأساسي (Canonical URL)</label>
                        <ToolInput
                            value={url}
                            onChange={(e) => setUrl(e.target.value)}
                            placeholder="https://www.ri88.org/tools"
                            dir="ltr"
                        />
                    </div>
                </div>

                <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-text-muted">الوصف التعريفي (Meta Description)</span>
                        <span className={`font-mono ${descGaugeClass}`} dir="ltr">
                            {description.length} / 160
                        </span>
                    </div>
                    <ToolTextarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="اكتب وصفاً مختصراً وجذاباً لمحتوى الصفحة..."
                        className="min-h-[84px]"
                    />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">اسم الموقع (og:site_name)</label>
                        <ToolInput value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="Ri88" />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">نوع بطاقة X (Twitter)</label>
                        <ToolSelect
                            value={twitterCard}
                            onChange={(e) => setTwitterCard(e.target.value as 'summary_large_image' | 'summary')}
                        >
                            <option value="summary_large_image">صورة عريضة (Large)</option>
                            <option value="summary">بطاقة مصغّرة (Summary)</option>
                        </ToolSelect>
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">حساب X (@handle)</label>
                        <ToolInput
                            value={twitterHandle}
                            onChange={(e) => setTwitterHandle(e.target.value)}
                            placeholder="@ri88_org"
                            dir="ltr"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold text-text-muted block">الأرشفة (Robots)</label>
                        <ToolSelect
                            value={robots}
                            onChange={(e) => setRobots(e.target.value as 'index, follow' | 'noindex, nofollow')}
                        >
                            <option value="index, follow">index, follow</option>
                            <option value="noindex, nofollow">noindex, nofollow</option>
                        </ToolSelect>
                    </div>
                </div>

                {/* Image URL + Optional Local Preview */}
                <div className="space-y-2 pt-2 border-t border-border-subtle">
                    <label className="text-xs font-bold text-text-muted block">
                        رابط صورة المشاركة (HTTPS) أو اختر صورة محلية للمعاينة البصرية
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                        <div className="flex-1">
                            <ToolInput
                                value={imageUrl}
                                onChange={(e) => setImageUrl(e.target.value)}
                                placeholder="https://www.ri88.org/og-cover.png"
                                dir="ltr"
                            />
                        </div>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleLocalImage}
                            className="hidden"
                        />
                        <ToolButton
                            type="button"
                            variant="secondary"
                            size="md"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <ImagePlus className="w-4 h-4" />
                            معاينة صورة محلية
                        </ToolButton>
                        {localPreviewUrl && (
                            <ToolButton type="button" variant="outline" size="md" onClick={clearLocalImage}>
                                <Trash2 className="w-4 h-4" />
                            </ToolButton>
                        )}
                    </div>
                    {localPreviewUrl && (
                        <p className="text-xs font-bold text-amber-600">
                            معاينة محلية فقط — أضف رابط HTTPS عام لتضمين الصورة في وسم og:image و twitter:image.
                        </p>
                    )}
                </div>
            </div>

            {/* Preview Tabs */}
            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap gap-2">
                        {(
                            [
                                { id: 'all', label: 'عرض الكل' },
                                { id: 'google', label: 'جوجل (SERP)' },
                                { id: 'og', label: 'OpenGraph (واتساب / لينكدإن)' },
                                { id: 'x', label: 'بطاقة X (تويتر)' },
                            ] as const
                        ).map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setPreviewTab(t.id)}
                                className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                    previewTab === t.id
                                        ? 'bg-brand-primary text-white border-brand-primary'
                                        : 'bg-surface-base text-text-primary border-border-subtle hover:border-brand-primary/40'
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>

                    {(previewTab === 'all' || previewTab === 'google') && (
                        <div className="flex items-center gap-1 bg-surface-base border border-border-subtle rounded-xl p-1">
                            <button
                                type="button"
                                onClick={() => setGoogleViewport('desktop')}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                                    googleViewport === 'desktop'
                                        ? 'bg-brand-primary text-white'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Monitor className="w-3.5 h-3.5" />
                                حاسوب
                            </button>
                            <button
                                type="button"
                                onClick={() => setGoogleViewport('mobile')}
                                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                                    googleViewport === 'mobile'
                                        ? 'bg-brand-primary text-white'
                                        : 'text-text-muted hover:text-text-primary'
                                }`}
                            >
                                <Smartphone className="w-3.5 h-3.5" />
                                جوال
                            </button>
                        </div>
                    )}
                </div>

                {/* Live Previews Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {/* Google SERP Preview */}
                    {(previewTab === 'all' || previewTab === 'google') && (
                        <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-3 lg:col-span-2">
                            <div className="text-xs font-bold text-text-muted">معاينة نتيجة بحث جوجل (Google SERP)</div>
                            <div
                                className={`bg-surface-raised border border-border-subtle rounded-xl p-4 space-y-1.5 transition-all ${
                                    googleViewport === 'mobile' ? 'max-w-[360px]' : 'max-w-[650px]'
                                }`}
                            >
                                <div className="flex items-center gap-2">
                                    <div className="w-6 h-6 rounded-full bg-brand-primary/15 text-brand-primary flex items-center justify-center shrink-0">
                                        <Globe className="w-3.5 h-3.5" />
                                    </div>
                                    <div className="min-w-0 leading-tight">
                                        <div className="text-xs font-bold text-text-primary truncate">
                                            {siteName || displayDomain.host}
                                        </div>
                                        <div className="text-[11px] text-text-muted truncate" dir="ltr">
                                            {displayDomain.breadcrumb}
                                        </div>
                                    </div>
                                </div>
                                <div className="text-base sm:text-lg font-bold text-brand-primary leading-snug">
                                    {serpTitle}
                                </div>
                                <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                                    {serpDesc}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* OpenGraph Card Preview */}
                    {(previewTab === 'all' || previewTab === 'og') && (
                        <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                            <div className="text-xs font-bold text-text-muted">
                                معاينة OpenGraph (واتساب · فيسبوك · لينكدإن)
                            </div>
                            <div className="rounded-xl overflow-hidden border border-border-subtle bg-surface-raised">
                                <div className="aspect-[1.91/1] bg-surface-base flex items-center justify-center overflow-hidden border-b border-border-subtle">
                                    {effectivePreviewImage ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img
                                            src={effectivePreviewImage}
                                            alt="OpenGraph preview"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="text-center p-4 space-y-1">
                                            <div className="text-sm font-bold text-brand-primary">1200 × 627 px</div>
                                            <div className="text-xs text-text-muted">مساحة صورة المشاركة (og:image)</div>
                                        </div>
                                    )}
                                </div>
                                <div className="p-3.5 space-y-1">
                                    <div className="text-[11px] font-mono uppercase text-text-muted" dir="ltr">
                                        {displayDomain.host}
                                    </div>
                                    <div className="text-sm font-bold text-text-primary line-clamp-1">
                                        {title || 'عنوان البطاقة'}
                                    </div>
                                    <p className="text-xs text-text-muted line-clamp-2">
                                        {description || 'وصف البطاقة التعريفي'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* X (Twitter) Card Preview */}
                    {(previewTab === 'all' || previewTab === 'x') && (
                        <div className="bg-surface-base border border-border-subtle rounded-2xl p-4 space-y-3">
                            <div className="text-xs font-bold text-text-muted">
                                معاينة بطاقة X ({twitterCard === 'summary_large_image' ? 'صورة عريضة' : 'بطاقة مصغّرة'})
                            </div>

                            {twitterCard === 'summary_large_image' ? (
                                <div className="rounded-2xl overflow-hidden border border-border-subtle bg-surface-raised">
                                    <div className="relative aspect-[16/9] bg-surface-base flex items-center justify-center overflow-hidden">
                                        {effectivePreviewImage ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={effectivePreviewImage}
                                                alt="X card preview"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <div className="text-center p-4 space-y-1">
                                                <div className="text-sm font-bold text-brand-primary">1600 × 900 px</div>
                                                <div className="text-xs text-text-muted">بطاقة X العريضة</div>
                                            </div>
                                        )}
                                        <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[11px] font-bold max-w-[90%] truncate">
                                            {title || 'عنوان البطاقة'}
                                        </span>
                                    </div>
                                    <div className="px-3.5 py-2 text-[11px] text-text-muted font-mono" dir="ltr">
                                        {displayDomain.host}
                                    </div>
                                </div>
                            ) : (
                                <div className="rounded-2xl overflow-hidden border border-border-subtle bg-surface-raised flex items-stretch">
                                    <div className="w-28 sm:w-32 shrink-0 bg-surface-base border-l border-border-subtle flex items-center justify-center overflow-hidden">
                                        {effectivePreviewImage ? (
                                            // eslint-disable-next-line @next/next/no-img-element
                                            <img
                                                src={effectivePreviewImage}
                                                alt="X summary preview"
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <span className="text-xs font-bold text-text-muted">1:1</span>
                                        )}
                                    </div>
                                    <div className="p-3.5 flex-1 min-w-0 space-y-1">
                                        <div className="text-[11px] font-mono text-text-muted truncate" dir="ltr">
                                            {displayDomain.host}
                                        </div>
                                        <div className="text-sm font-bold text-text-primary line-clamp-1">
                                            {title || 'عنوان البطاقة'}
                                        </div>
                                        <p className="text-xs text-text-muted line-clamp-2">
                                            {description || 'وصف البطاقة'}
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* Generated HTML Output */}
            <div className="bg-surface-base border border-border-subtle rounded-2xl overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle bg-surface-raised">
                    <span className="text-xs font-bold text-text-primary">كود وسوم HTML Meta (مهيّأ ومؤمّن ضد أخطاء الاقتباس)</span>
                    <ToolButton size="sm" variant="primary" onClick={copyHtml}>
                        <Copy className="w-3.5 h-3.5" />
                        نسخ الكود
                    </ToolButton>
                </div>
                <pre
                    className="p-4 text-xs sm:text-sm font-mono text-text-primary overflow-x-auto leading-relaxed"
                    dir="ltr"
                >
                    {htmlCode}
                </pre>
            </div>
        </div>
    );
}
