// Edge-safe Ri88 Command Center control-plane client, owner bypass verifier,
// maintenance HTML renderer, and portal card override sanitizer.
// Pure Web APIs only — zero Node built-ins so this runs identically in
// Vercel Edge Middleware, Next.js Route Handlers, and Vitest.

export const PORTAL_CARD_KEYS = ['ai', 'marketing', 'cx', 'build', 'design'] as const;
export type PortalCardKey = (typeof PORTAL_CARD_KEYS)[number];
export type BannerTone = 'info' | 'warning' | 'success' | 'danger';
export type ThemePreference = 'light' | 'dark' | 'system';

export interface Ri88BannerConfig {
  enabled: boolean;
  text: string;
  linkText: string;
  linkUrl: string;
  tone: BannerTone;
  dismissible: boolean;
  targets: string[];
}

export interface Ri88MaintenanceEntry {
  enabled: boolean;
  message: string;
  retryAfter: number;
  updatedAt: string | null;
}

export interface PortalCardOverride {
  visible: boolean;
  order: number;
  name: string | null;
  description: string | null;
}

export type PortalCardsMap = Record<PortalCardKey, PortalCardOverride>;

export interface Ri88ControlState {
  version: number;
  updatedAt: string | null;
  sessionEpoch: number;
  sessionRevokedBefore: number;
  banner: Ri88BannerConfig;
  maintenance: Record<string, Ri88MaintenanceEntry> & {
    www: Ri88MaintenanceEntry;
  };
  portal: {
    cards: PortalCardsMap;
  };
}

const DEFAULT_CONTROL_STATE_URL = 'https://admin.ri88.org/api/ri88-control/public.json';
const DEFAULT_OWNER_VERIFY_URL = 'https://admin.ri88.org/api/ri88-control/verify-owner';
const FETCH_TIMEOUT_MS = 1500;
const CONTROL_CACHE_TTL_MS = 10_000;
const OWNER_VERIFY_CACHE_TTL_MS = 10_000;
const OWNER_VERIFY_CACHE_MAX_ENTRIES = 64;
const MIN_SESSION_SECRET_LEN = 16;
const MAX_OWNER_TOKEN_LEN = 2048;

const BASE64URL_SEGMENT_RE = /^[A-Za-z0-9_-]+$/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const controlStateCache = new Map<string, CacheEntry<Ri88ControlState>>();
const ownerVerifyCache = new Map<string, CacheEntry<boolean>>();

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder();

export function createDefaultPortalCards(): PortalCardsMap {
  return {
    ai: { visible: true, order: 1, name: null, description: null },
    marketing: { visible: true, order: 2, name: null, description: null },
    cx: { visible: true, order: 3, name: null, description: null },
    build: { visible: true, order: 4, name: null, description: null },
    design: { visible: true, order: 5, name: null, description: null },
  };
}

export function createDefaultRi88ControlState(): Ri88ControlState {
  return {
    version: 1,
    updatedAt: null,
    sessionEpoch: 1,
    sessionRevokedBefore: 0,
    banner: {
      enabled: false,
      text: '',
      linkText: '',
      linkUrl: '',
      tone: 'info',
      dismissible: true,
      targets: ['all'],
    },
    maintenance: {
      www: {
        enabled: false,
        message: '',
        retryAfter: 300,
        updatedAt: null,
      },
    },
    portal: {
      cards: createDefaultPortalCards(),
    },
  };
}

export const DEFAULT_RI88_CONTROL_STATE: Readonly<Ri88ControlState> =
  createDefaultRi88ControlState();

export function getControlStateUrl(): string {
  return process.env.RI88_CONTROL_STATE_URL?.trim() || DEFAULT_CONTROL_STATE_URL;
}

export function getOwnerVerifyUrl(): string {
  return process.env.RI88_OWNER_VERIFY_URL?.trim() || DEFAULT_OWNER_VERIFY_URL;
}

export function resetRi88ControlCache(): void {
  controlStateCache.clear();
  ownerVerifyCache.clear();
}

export const __resetRi88ControlCacheForTests = resetRi88ControlCache;

export function sanitizeControlLinkUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return '';
  if (CONTROL_CHAR_RE.test(trimmed)) return '';
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return '';
  if (trimmed.startsWith('/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function sanitizeBannerTone(raw: unknown): BannerTone {
  if (typeof raw !== 'string') return 'info';
  const t = raw.trim().toLowerCase();
  if (t === 'warn' || t === 'warning') return 'warning';
  if (t === 'urgent' || t === 'danger') return 'danger';
  if (t === 'success') return 'success';
  return 'info';
}

function sanitizeOptionalText(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

function sanitizeRetryAfter(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 300;
  const rounded = Math.floor(raw);
  if (rounded < 60) return 60;
  if (rounded > 86_400) return 86_400;
  return rounded;
}

export function sanitizePortalCards(raw: unknown): PortalCardsMap {
  const defaults = createDefaultPortalCards();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaults;
  }
  const source = raw as Record<string, unknown>;

  for (let idx = 0; idx < PORTAL_CARD_KEYS.length; idx += 1) {
    const key = PORTAL_CARD_KEYS[idx];
    const entry = source[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      continue;
    }
    const obj = entry as Record<string, unknown>;
    defaults[key] = {
      visible: typeof obj.visible === 'boolean' ? obj.visible : true,
      order:
        typeof obj.order === 'number' && Number.isFinite(obj.order)
          ? Math.floor(obj.order)
          : idx + 1,
      name: sanitizeOptionalText(obj.name, 80),
      description: sanitizeOptionalText(obj.description, 240),
    };
  }

  return defaults;
}

export function applyPortalCardOverrides<
  T extends { platform: string; name: string; description: string },
>(
  items: T[],
  cards?: Partial<Record<string, Partial<PortalCardOverride>>> | null
): T[] {
  if (!cards || typeof cards !== 'object') {
    return items;
  }

  const decorated: Array<{ item: T; order: number; index: number }> = [];
  for (let idx = 0; idx < items.length; idx += 1) {
    const item = items[idx];
    const ov = Object.prototype.hasOwnProperty.call(cards, item.platform)
      ? cards[item.platform]
      : undefined;
    if (ov?.visible === false) {
      continue;
    }
    const nextName = sanitizeOptionalText(ov?.name, 80) ?? item.name;
    const nextDesc = sanitizeOptionalText(ov?.description, 240) ?? item.description;
    const order =
      typeof ov?.order === 'number' && Number.isFinite(ov.order)
        ? Math.floor(ov.order)
        : idx + 1;

    decorated.push({
      item: {
        ...item,
        name: nextName,
        description: nextDesc,
      },
      order,
      index: idx,
    });
  }

  decorated.sort((a, b) => a.order - b.order || a.index - b.index);
  return decorated.map((entry) => entry.item);
}

export function isBannerActiveForPlatform(
  banner: Ri88BannerConfig | null | undefined,
  platform = 'www'
): boolean {
  if (!banner || !banner.enabled) return false;
  if (typeof banner.text !== 'string' || banner.text.trim().length === 0) return false;
  if (!Array.isArray(banner.targets) || banner.targets.length === 0) return false;
  return banner.targets.includes('all') || banner.targets.includes(platform);
}

function sanitizeMaintenanceEntry(raw: unknown): Ri88MaintenanceEntry {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { enabled: false, message: '', retryAfter: 300, updatedAt: null };
  }
  const obj = raw as Record<string, unknown>;
  return {
    enabled: obj.enabled === true,
    message: typeof obj.message === 'string' ? obj.message.trim().slice(0, 500) : '',
    retryAfter: sanitizeRetryAfter(obj.retryAfter),
    updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt.trim() ? obj.updatedAt.trim() : null,
  };
}

function normalizeControlState(raw: unknown): Ri88ControlState {
  const fallback = createDefaultRi88ControlState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }
  const obj = raw as Record<string, unknown>;

  const version =
    typeof obj.version === 'number' && Number.isFinite(obj.version) && obj.version >= 1
      ? Math.floor(obj.version)
      : 1;
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.trim() ? obj.updatedAt.trim() : null;
  const sessionEpoch =
    typeof obj.sessionEpoch === 'number' &&
    Number.isFinite(obj.sessionEpoch) &&
    obj.sessionEpoch >= 1
      ? Math.floor(obj.sessionEpoch)
      : 1;
  const sessionRevokedBefore =
    typeof obj.sessionRevokedBefore === 'number' &&
    Number.isFinite(obj.sessionRevokedBefore) &&
    obj.sessionRevokedBefore >= 0
      ? Math.floor(obj.sessionRevokedBefore)
      : 0;

  const rawBanner =
    obj.banner && typeof obj.banner === 'object' && !Array.isArray(obj.banner)
      ? (obj.banner as Record<string, unknown>)
      : {};
  const bannerText = typeof rawBanner.text === 'string' ? rawBanner.text.trim().slice(0, 400) : '';
  const bannerTargets = Array.isArray(rawBanner.targets)
    ? rawBanner.targets
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
    : ['all'];

  const banner: Ri88BannerConfig = {
    enabled: rawBanner.enabled === true && bannerText.length > 0,
    text: bannerText,
    linkText: typeof rawBanner.linkText === 'string' ? rawBanner.linkText.trim().slice(0, 80) : '',
    linkUrl: sanitizeControlLinkUrl(rawBanner.linkUrl),
    tone: sanitizeBannerTone(rawBanner.tone),
    dismissible: rawBanner.dismissible !== false,
    targets: bannerTargets.length > 0 ? bannerTargets : ['all'],
  };

  const rawMaint =
    obj.maintenance && typeof obj.maintenance === 'object' && !Array.isArray(obj.maintenance)
      ? (obj.maintenance as Record<string, unknown>)
      : {};
  const maintenance: Record<string, Ri88MaintenanceEntry> & { www: Ri88MaintenanceEntry } = {
    www: sanitizeMaintenanceEntry(rawMaint.www),
  };
  for (const [k, v] of Object.entries(rawMaint)) {
    if (
      k !== 'www' &&
      k !== '__proto__' &&
      k !== 'constructor' &&
      k !== 'prototype' &&
      k.length > 0 &&
      k.length <= 32
    ) {
      maintenance[k] = sanitizeMaintenanceEntry(v);
    }
  }

  const rawPortal =
    obj.portal && typeof obj.portal === 'object' && !Array.isArray(obj.portal)
      ? (obj.portal as Record<string, unknown>)
      : {};

  return {
    version,
    updatedAt,
    sessionEpoch,
    sessionRevokedBefore,
    banner,
    maintenance,
    portal: {
      cards: sanitizePortalCards(rawPortal.cards),
    },
  };
}

export async function getRi88ControlState(opts?: {
  bypassCache?: boolean;
  forceRefresh?: boolean;
}): Promise<Ri88ControlState> {
  const url = getControlStateUrl();
  const bypass =
    Boolean(opts?.bypassCache || opts?.forceRefresh) ||
    process.env.RI88_CONTROL_CACHE_MS === '0';
  const now = Date.now();

  if (!bypass) {
    const cached = controlStateCache.get(url);
    if (cached && cached.expiresAt > now) {
      return cached.value;
    }
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: ctrl.signal,
    });
    if (!res.ok) {
      return createDefaultRi88ControlState();
    }
    const rawJson: unknown = await res.json();
    const normalized = normalizeControlState(rawJson);
    if (process.env.RI88_CONTROL_CACHE_MS !== '0') {
      controlStateCache.set(url, {
        value: normalized,
        expiresAt: Date.now() + CONTROL_CACHE_TTL_MS,
      });
    }
    return normalized;
  } catch {
    return createDefaultRi88ControlState();
  } finally {
    clearTimeout(timer);
  }
}

export const getControlState = getRi88ControlState;

export function extractCookieValue(
  cookieHeader: string | null | undefined,
  name: string
): string {
  if (!cookieHeader || !name) return '';
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trimStart();
    if (!key || /[\s\x00-\x1f\x7f]/.test(key)) continue;
    if (key === name) {
      return part.slice(idx + 1).trim();
    }
  }
  return '';
}

export function extractOwnerSessionCookie(
  cookieHeader: string | null | undefined
): string {
  const raw = extractCookieValue(cookieHeader, 'ri88_owner_session');
  if (!raw) return '';
  try {
    return decodeURIComponent(raw).trim();
  } catch {
    return raw;
  }
}

export function parseRi88ThemePreference(
  rawValue: string | null | undefined
): ThemePreference {
  if (typeof rawValue !== 'string' || !rawValue.trim()) return 'system';
  let decoded = rawValue.trim();
  try {
    decoded = decodeURIComponent(decoded).trim();
  } catch {
    return 'system';
  }
  if (decoded === 'light' || decoded === 'dark' || decoded === 'system') {
    return decoded;
  }
  return 'system';
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToUtf8(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = normalized.length % 4 === 0 ? 0 : 4 - (normalized.length % 4);
    const padded = normalized + '='.repeat(padLen);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return TEXT_DECODER.decode(bytes);
  } catch {
    return null;
  }
}

function constantTimeEqualStrings(a: string, b: string): boolean {
  const ab = TEXT_ENCODER.encode(a);
  const bb = TEXT_ENCODER.encode(b);
  if (ab.byteLength !== bb.byteLength) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < ab.byteLength; i += 1) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

async function hmacSha256Base64Url(payloadB64: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    TEXT_ENCODER.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, TEXT_ENCODER.encode(payloadB64));
  return bytesToBase64Url(new Uint8Array(sigBuf));
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', TEXT_ENCODER.encode(input));
  const bytes = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < bytes.length; i += 1) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

interface ParsedOwnerToken {
  rawToken: string;
  payloadB64: string;
  sigB64: string;
  payload: {
    sub: string;
    iat?: number;
    exp: number;
    ep?: number;
  };
}

function precheckOwnerToken(
  rawToken: string,
  state: Pick<Ri88ControlState, 'sessionEpoch' | 'sessionRevokedBefore'>
): ParsedOwnerToken | null {
  if (typeof rawToken !== 'string') return null;
  const token = rawToken.trim();
  if (!token || token.length > MAX_OWNER_TOKEN_LEN) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (
    !payloadB64 ||
    !sigB64 ||
    !BASE64URL_SEGMENT_RE.test(payloadB64) ||
    !BASE64URL_SEGMENT_RE.test(sigB64)
  ) {
    return null;
  }

  const jsonStr = base64UrlToUtf8(payloadB64);
  if (!jsonStr) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonStr);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.sub !== 'ri88-owner') return null;

  const exp = obj.exp;
  if (typeof exp !== 'number' || !Number.isFinite(exp) || exp <= Date.now()) {
    return null;
  }

  const iat = obj.iat;
  if (state.sessionRevokedBefore > 0) {
    if (typeof iat !== 'number' || !Number.isFinite(iat) || iat < state.sessionRevokedBefore) {
      return null;
    }
  }

  const ep = obj.ep;
  if (state.sessionEpoch > 1) {
    if (ep !== state.sessionEpoch) {
      return null;
    }
  }

  return {
    rawToken: token,
    payloadB64,
    sigB64,
    payload: {
      sub: 'ri88-owner',
      iat: typeof iat === 'number' && Number.isFinite(iat) ? iat : undefined,
      exp,
      ep: typeof ep === 'number' && Number.isFinite(ep) ? ep : undefined,
    },
  };
}

export async function verifyRi88OwnerCookie(
  rawToken: string,
  state: Pick<Ri88ControlState, 'sessionEpoch' | 'sessionRevokedBefore'>
): Promise<boolean> {
  const checked = precheckOwnerToken(rawToken, state);
  if (!checked) {
    return false;
  }

  const localSecret = process.env.RI88_SESSION_SECRET?.trim() ?? '';
  if (localSecret.length >= MIN_SESSION_SECRET_LEN) {
    try {
      const expectedSig = await hmacSha256Base64Url(checked.payloadB64, localSecret);
      return constantTimeEqualStrings(checked.sigB64, expectedSig);
    } catch {
      return false;
    }
  }

  const verifyUrl = getOwnerVerifyUrl();
  const cacheKey = await sha256Hex(
    `${verifyUrl}|${checked.rawToken}|${state.sessionEpoch}|${state.sessionRevokedBefore}`
  );
  const now = Date.now();
  const cached = ownerVerifyCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(verifyUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ token: checked.rawToken }),
      cache: 'no-store',
      signal: ctrl.signal,
    });
    if (!res.ok) {
      return false;
    }
    const json = (await res.json()) as { owner?: unknown } | null;
    const isOwner = json?.owner === true;

    if (ownerVerifyCache.size >= OWNER_VERIFY_CACHE_MAX_ENTRIES) {
      ownerVerifyCache.clear();
    }
    ownerVerifyCache.set(cacheKey, {
      value: isOwner,
      expiresAt: Date.now() + OWNER_VERIFY_CACHE_TTL_MS,
    });
    return isOwner;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderMaintenanceHtml(options: {
  message?: string;
  theme?: ThemePreference;
  retryAfter?: number;
}): string {
  const theme: ThemePreference =
    options.theme === 'dark' || options.theme === 'light' ? options.theme : 'system';
  const retryAfter = sanitizeRetryAfter(options.retryAfter);
  const rawMessage = typeof options.message === 'string' ? options.message.trim().slice(0, 500) : '';
  const displayMessage = rawMessage
    ? escapeHtml(rawMessage)
    : 'نعمل حالياً على تحديثات وتحسينات مجدولة لرفع كفاءة بوابة Ri88. سنعود للعمل قريباً.';

  const retryMinutes = Math.max(1, Math.round(retryAfter / 60));
  const retryLabel =
    retryAfter < 120
      ? `العودة المتوقعة خلال ${retryAfter} ثانية تقريباً`
      : `العودة المتوقعة خلال ${retryMinutes} دقائق تقريباً`;

  const colorScheme = theme === 'dark' ? 'dark' : theme === 'light' ? 'light' : 'light dark';
  const themeCss =
    theme === 'dark'
      ? `:root{--bg:#0b0c10;--card:#15171e;--border:#262a36;--ink:#f5f5f7;--muted:#9ea6b2;--accent:#2dd4a0;--accent-soft:rgba(45,212,160,.14);}`
      : theme === 'light'
        ? `:root{--bg:#f5f5f7;--card:#ffffff;--border:#e2e8f0;--ink:#1d1d1f;--muted:#525866;--accent:#0d9488;--accent-soft:rgba(13,148,136,.12);}`
        : `:root{--bg:#f5f5f7;--card:#ffffff;--border:#e2e8f0;--ink:#1d1d1f;--muted:#525866;--accent:#0d9488;--accent-soft:rgba(13,148,136,.12);}@media(prefers-color-scheme:dark){:root{--bg:#0b0c10;--card:#15171e;--border:#262a36;--ink:#f5f5f7;--muted:#9ea6b2;--accent:#2dd4a0;--accent-soft:rgba(45,212,160,.14);}}`;

  return `<!doctype html>
<html lang="ar" dir="rtl" data-theme="${theme}" style="color-scheme:${colorScheme}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Ri88 — وضع الصيانة المؤقت</title>
  <style>
    ${themeCss}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--ink);font-family:"IBM Plex Sans Arabic","Cairo",system-ui,-apple-system,sans-serif;line-height:1.7}
    .card{width:100%;max-width:560px;background:var(--card);border:1px solid var(--border);border-radius:24px;padding:36px 28px;text-align:center;box-shadow:0 24px 60px -24px rgba(0,0,0,.25)}
    .badge{display:inline-flex;align-items:center;gap:8px;padding:6px 14px;border-radius:999px;background:var(--accent-soft);color:var(--accent);font-weight:700;font-size:13px;margin-bottom:18px}
    .dot{width:8px;height:8px;border-radius:999px;background:var(--accent);display:inline-block}
    h1{margin:0 0 12px;font-size:26px;font-weight:800;letter-spacing:-.01em}
    p{margin:0 0 18px;color:var(--muted);font-size:15px}
    .meta{font-size:13px;color:var(--muted);margin-bottom:24px}
    .actions{display:flex;justify-content:center;gap:12px;flex-wrap:wrap}
    a.btn{display:inline-flex;align-items:center;justify-content:center;padding:11px 22px;border-radius:12px;background:var(--accent);color:#06211b;font-weight:700;font-size:14px;text-decoration:none}
    a.btn:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
  </style>
</head>
<body>
  <main class="card" role="main">
    <div class="badge"><span class="dot" aria-hidden="true"></span><span>Ri88 · 503</span></div>
    <h1>الموقع في وضع الصيانة المؤقت</h1>
    <p>${displayMessage}</p>
    <div class="meta">${escapeHtml(retryLabel)}</div>
    <div class="actions">
      <a class="btn" href="https://www.ri88.org">العودة إلى بوابة Ri88</a>
    </div>
  </main>
</body>
</html>`;
}
