import { NextResponse } from 'next/server';
import {
  extractOwnerSessionCookie,
  getRi88ControlState,
  sanitizeBannerTone,
  sanitizeControlLinkUrl,
  sanitizePortalCards,
  verifyRi88OwnerCookie,
} from '@/lib/ri88-control';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const ownerToken = extractOwnerSessionCookie(request.headers.get('cookie'));
  const state = await getRi88ControlState({ bypassCache: Boolean(ownerToken) });
  const wwwMaint = state.maintenance.www;

  let ownerBypass = false;
  if (wwwMaint.enabled && ownerToken) {
    ownerBypass = await verifyRi88OwnerCookie(ownerToken, state);
  }

  const bannerText = typeof state.banner.text === 'string' ? state.banner.text.trim() : '';
  const payload = {
    ok: true,
    banner: {
      enabled: Boolean(state.banner.enabled && bannerText.length > 0),
      text: bannerText,
      linkText: typeof state.banner.linkText === 'string' ? state.banner.linkText.trim() : '',
      linkUrl: sanitizeControlLinkUrl(state.banner.linkUrl),
      tone: sanitizeBannerTone(state.banner.tone),
      dismissible: state.banner.dismissible !== false,
      targets: Array.isArray(state.banner.targets) && state.banner.targets.length > 0
        ? state.banner.targets
        : ['all'],
    },
    portal: {
      cards: sanitizePortalCards(state.portal?.cards),
    },
    maintenance: {
      www: {
        enabled: Boolean(wwwMaint.enabled),
        message: typeof wwwMaint.message === 'string' ? wwwMaint.message : '',
        retryAfter:
          typeof wwwMaint.retryAfter === 'number' && Number.isFinite(wwwMaint.retryAfter) && wwwMaint.retryAfter > 0
            ? Math.floor(wwwMaint.retryAfter)
            : 300,
        updatedAt: typeof wwwMaint.updatedAt === 'string' ? wwwMaint.updatedAt : null,
      },
    },
    ownerBypass,
    updatedAt: state.updatedAt ?? null,
  };

  const isPrivate = Boolean(ownerToken || ownerBypass || wwwMaint.enabled);
  const cacheControl = isPrivate
    ? 'private, no-store'
    : 'public, s-maxage=10, stale-while-revalidate=30';

  return NextResponse.json(payload, {
    status: 200,
    headers: {
      'Cache-Control': cacheControl,
      Vary: 'Cookie',
    },
  });
}
