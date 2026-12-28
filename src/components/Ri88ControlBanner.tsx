"use client";

import React, { useEffect, useState } from 'react';
import { ArrowUpLeft, X } from 'lucide-react';
import { useTheme } from '@/components/ThemeProvider';
import {
  isBannerActiveForPlatform,
  sanitizeBannerTone,
  sanitizeControlLinkUrl,
  type BannerTone,
  type Ri88BannerConfig,
} from '@/lib/ri88-control';

interface ControlEndpointResponse {
  ok?: boolean;
  banner?: Partial<Ri88BannerConfig>;
  ownerBypass?: boolean;
}

const DISMISS_STORAGE_PREFIX = 'ri88_banner_dismissed_v1:';

const TONE_CLASSES: Record<BannerTone, { dark: string; light: string; ctaDark: string; ctaLight: string }> = {
  info: {
    dark: 'bg-[#0d2226] border-b border-[#24B1B1]/40 text-[#e6f7f7]',
    light: 'bg-[#ecfeff] border-b border-[#0D9488]/35 text-[#0f3d3e]',
    ctaDark: 'bg-[#24B1B1]/20 hover:bg-[#24B1B1]/30 border-[#24B1B1]/45 text-[#d7fbfb]',
    ctaLight: 'bg-[#0D9488]/12 hover:bg-[#0D9488]/20 border-[#0D9488]/35 text-[#0f3d3e]',
  },
  warning: {
    dark: 'bg-[#2b2109] border-b border-amber-500/45 text-amber-100',
    light: 'bg-amber-50 border-b border-amber-400/60 text-amber-950',
    ctaDark: 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/45 text-amber-100',
    ctaLight: 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-950',
  },
  success: {
    dark: 'bg-[#0b261c] border-b border-emerald-500/45 text-emerald-100',
    light: 'bg-emerald-50 border-b border-emerald-400/60 text-emerald-950',
    ctaDark: 'bg-emerald-500/20 hover:bg-emerald-500/30 border-emerald-400/45 text-emerald-100',
    ctaLight: 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-950',
  },
  danger: {
    dark: 'bg-[#2c0f14] border-b border-rose-500/45 text-rose-100',
    light: 'bg-rose-50 border-b border-rose-400/60 text-rose-950',
    ctaDark: 'bg-rose-500/20 hover:bg-rose-500/30 border-rose-400/45 text-rose-100',
    ctaLight: 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-950',
  },
};

function computeBannerSignature(tone: BannerTone, text: string, safeLinkUrl: string): string {
  return `${tone}|${text}|${safeLinkUrl}`;
}

function readDismissedFlag(signature: string): boolean {
  try {
    return window.sessionStorage.getItem(`${DISMISS_STORAGE_PREFIX}${signature}`) === '1';
  } catch {
    return false;
  }
}

function writeDismissedFlag(signature: string): void {
  try {
    window.sessionStorage.setItem(`${DISMISS_STORAGE_PREFIX}${signature}`, '1');
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
}

export default function Ri88ControlBanner() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [banner, setBanner] = useState<Ri88BannerConfig | null>(null);
  const [ownerBypass, setOwnerBypass] = useState(false);
  const [dismissedSignature, setDismissedSignature] = useState<string>('');

  useEffect(() => {
    let active = true;
    fetch('/api/ri88-control', {
      credentials: 'same-origin',
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ControlEndpointResponse | null) => {
        if (!active || !data || typeof data !== 'object') return;
        const rawBanner = data.banner;
        if (rawBanner && typeof rawBanner === 'object') {
          const text = typeof rawBanner.text === 'string' ? rawBanner.text.trim() : '';
          const tone = sanitizeBannerTone(rawBanner.tone);
          const safeUrl = sanitizeControlLinkUrl(rawBanner.linkUrl);
          const normalized: Ri88BannerConfig = {
            enabled: rawBanner.enabled === true && text.length > 0,
            text,
            linkText: typeof rawBanner.linkText === 'string' ? rawBanner.linkText.trim() : '',
            linkUrl: safeUrl,
            tone,
            dismissible: rawBanner.dismissible !== false,
            targets:
              Array.isArray(rawBanner.targets) && rawBanner.targets.length > 0
                ? rawBanner.targets.filter((t): t is string => typeof t === 'string')
                : ['all'],
          };
          setBanner(normalized);
          const sig = computeBannerSignature(tone, text, safeUrl);
          if (readDismissedFlag(sig)) {
            setDismissedSignature(sig);
          }
        }
        setOwnerBypass(data.ownerBypass === true);
      })
      .catch(() => {
        // Fail silently when control API is unreachable.
      });

    return () => {
      active = false;
    };
  }, []);

  const safeLinkUrl = banner ? sanitizeControlLinkUrl(banner.linkUrl) : '';
  const tone: BannerTone = banner ? sanitizeBannerTone(banner.tone) : 'info';
  const signature = banner ? computeBannerSignature(tone, banner.text, safeLinkUrl) : '';

  const showBanner = Boolean(
    banner &&
      isBannerActiveForPlatform(banner, 'www') &&
      (!banner.dismissible || dismissedSignature !== signature)
  );

  if (!showBanner && !ownerBypass) {
    return null;
  }

  const toneStyle = TONE_CLASSES[tone];
  const isExternalLink =
    safeLinkUrl.startsWith('https://') || safeLinkUrl.startsWith('http://');

  const handleDismiss = () => {
    if (!signature) return;
    writeDismissedFlag(signature);
    setDismissedSignature(signature);
  };

  return (
    <>
      {showBanner && banner ? (
        <div
          data-ri88-banner="true"
          data-banner-tone={tone}
          role="region"
          aria-label="إعلان المنصة"
          dir="rtl"
          className={`relative z-[60] w-full px-4 py-2.5 text-xs sm:text-sm font-cairo transition-colors ${
            isDark ? toneStyle.dark : toneStyle.light
          }`}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 flex-1 min-w-0">
              <p className="font-semibold leading-snug">{banner.text}</p>
              {safeLinkUrl ? (
                <a
                  href={safeLinkUrl}
                  {...(isExternalLink ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${
                    isDark ? toneStyle.ctaDark : toneStyle.ctaLight
                  }`}
                >
                  <span>{banner.linkText || 'التفاصيل'}</span>
                  <ArrowUpLeft size={12} aria-hidden="true" />
                </a>
              ) : null}
            </div>

            {banner.dismissible ? (
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="إغلاق الإعلان"
                className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
              >
                <X size={15} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {ownerBypass ? (
        <a
          href="https://admin.ri88.org/#ops"
          target="_blank"
          rel="noopener noreferrer"
          data-ri88-owner-bypass="true"
          dir="rtl"
          className={`fixed bottom-20 lg:bottom-4 right-4 z-[70] inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold font-cairo shadow-lg border backdrop-blur-md transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
            isDark
              ? 'bg-[#1c1917]/95 border-amber-400/50 text-amber-200'
              : 'bg-amber-950/95 border-amber-500/60 text-amber-100'
          }`}
        >
          <span
            aria-hidden="true"
            className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"
          />
          <span>معاينة المالك — وضع الصيانة مفعّل</span>
        </a>
      ) : null}
    </>
  );
}
