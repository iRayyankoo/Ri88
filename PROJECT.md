# Project: Ri88 Arabic RTL Tools Portal Overhaul (`www.ri88.org`)

## Architecture
- **Repository**: `/home/antigravity/iRayyankoo/Ri88` (`iRayyankoo/Ri88`, Vercel project `rayyan`, auto-deploys on push to `origin/main` → `https://www.ri88.org`).
- **Stack**: Next.js `16.1.4` (App Router) + React `19.2.3` + Tailwind CSS `4.1.18` + TypeScript `5` + Vitest `4.0.18` + Playwright (local `127.0.0.1` E2E only).
- **Core Architectural Principles**:
  1. **100% Free, Instant & Client-Side**: Every tool runs purely in the browser (Web APIs, Canvas, Web Crypto, Intl Umm al-Qura, `pdf-lib`, `pdfjs-dist` with local `/pdfjs/` worker/cmaps, `xlsx`, `qrcode`). Zero mandatory login walls, zero pricing/paywall blockers, zero external API calls or third-party CDNs required by any tool.
  2. **Zero Mock Tools Rule**: Audited all 194 existing entries in `src/data/tools.ts` + 23 files in `src/components/tools/`. Purge all ~58 mock, placeholder, stub, duplicate, broken, or external-API-dependent tools (`ai-tools`, `sports`, `languages`, `VideoTools`, `pdf-protect`/`pdf-unlock`/`pdf-extract-imgs`, `speed`, `life-habits-heat`, `design-mockup`/`design-codeimg`/`design-font-pair`/`design-chart`/`design-mindmap`, `tech-ua-parser`, `dev-color-pro`, `dev-binary`, `dev-docker`/`dev-xml`/`dev-html-ent`, `currency`, `fin-crypto`, `fin-tax-global`, `fin-rent-buy`, `fin-marketing`, `bus-burn`, `biz-runway`, `biz-card`, `biz-profit`, `caption`, `ideas`, `proof`, `img-bg`, `img-heic`, `life-tip`, `life-trip`, `prod-video-summary`, `prod-username`, `life-decision`, `social-bio`, `social-hash`, `social-yt-thumb`, `text-abbrev`, `saudi-leave`, `saudi-holiday`, `life-timezone`, `health-deficit`, orphan `CodeTools.tsx`, orphan `text-markdown`). Every single surviving tool (~137 tools) MUST be genuinely functional, RTL-polished, Light/Dark accessible, and verified.
  3. **SEO-First Full-Page Architecture**:
     - `/` — Golden Master Arabic RTL Homepage: Hero + smart search (`⌘K` Command Palette + live filter) → Favorites & Recently Used bar (`localStorage`) → Categorized Tools Grid → Refined `Ri88LiveHub` below.
     - `/tools` — Full public tools directory with live Arabic-aware search & category filters.
     - `/tools/[slug]` — Dedicated full-page workspace for EVERY tool with generous workspace area, rich Arabic explanation/guide, FAQ section, structured JSON-LD (`SoftwareApplication` + `FAQPage`), copy-link button, favorite toggle, and related tools below.
     - Legacy `/pro/tools` and `/pro/tools/:path*` → HTTP `308` permanent redirects to `/tools` and `/tools/:path*` via `next.config.ts` `redirects()` (runs after `middleware.ts`, keeping `middleware.test.ts` 100% green). Also redirect `/?tool=<slug>` → `/tools/<slug>`.
     - Dynamic `src/app/sitemap.ts` (`/sitemap.xml`) and `src/app/robots.ts` (`/robots.txt`).
  4. **STRICT Preservation of `admin.ri88.org` Command Center Integrations (DO NOT BREAK)**:
     - `src/lib/ri88-control.ts` & `src/middleware.ts` (Maintenance Mode `HTTP 503` + `Retry-After` + Owner Bypass + KV control config)
     - `src/app/api/ri88-control/route.ts` & `src/app/api/ri88-health/route.ts`
     - `src/app/api/ri88-hub/route.ts` & `src/components/Pages/Ri88LiveHub.tsx` (portal card overrides, Light/Dark official accents & `/ri88-app/assets/r8-*.svg` logos, zero `.bg-surface-card` & zero legacy hexes)
     - `src/components/Ri88ControlBanner.tsx` (announcement banner + owner maintenance preview pill)
     - `src/components/ThemeProvider.tsx` & `src/app/layout.tsx` `#ri88-theme-init` (exact regex-tested template literal + `Domain=.ri88.org` cookie sync)
     - `public/ri88-app/**` untouched; all 54 existing Vitest tests MUST continue passing; zero `ri88.info` regressions.
  5. **Google AdSense & Policy Readiness**:
     - Preserve `<meta name="google-adsense-account" content="ca-pub-3947693179011741" />`, AdSense `<script async>` in `src/app/layout.tsx`, and `public/ads.txt` cleanly without overlapping tool workspaces.
     - Complete Arabic RTL `/about`, `/privacy`, `/terms`, and updated `public/privacy.html`.
     - Installable root PWA (`src/app/manifest.ts` or `public/manifest.webmanifest` + clean `public/sw.js`, updating `#ri88-cache-killer` in `layout.tsx` so it stops unregistering `/sw.js` while preserving `/ri88-app/`).

## Feature Inventory
Every Survey feature assigned a milestone (none unassigned):

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Zero-Mock Catalog Purge | Audit & delete all ~58 mock/stub/broken/duplicate/external-API tools from `src/data/tools.ts`, delete `AiTools.tsx`, `CodeTools.tsx`, `VideoTools.tsx`, `LanguagesTools.tsx`, `SocialTools.tsx`, `/api/ai`, `lib/services/ai.ts`, `/api/pdf/process`, remove `SportsDashboard` from `ToolRouter.tsx` | M1 | survey (exp 2, 3) |
| 2 | Catalog Integrity & IconMap Fix | Add all missing categories (`business`, `gaming`, `media`) to `categories[]`, populate all 58 missing icons in `IconMap.tsx`, fix `fin-gold-zakat` & `dev-json-csv` & `prod-inv`/`prod-iban`/`social-fancy` routing, add `saudi-zatca-qr` entry, add rich Arabic SEO guides & FAQs for every tool | M1 | survey (exp 2, 3) |
| 3 | Public `/tools` Directory Route | Dedicated SSR/client `/tools` page with instant Arabic-aware search (normalizing Alef/Tashkeel) and category filters, zero login/paywall gates | M1 | ORIGINAL_REQUEST, survey (exp 1, 3) |
| 4 | Dedicated `/tools/[slug]` Workspace & JSON-LD | Full-page workspace per tool with generous area, Arabic guide, FAQ section, `SoftwareApplication` + `FAQPage` JSON-LD, copy-link, favorite toggle, related tools, `generateMetadata` + `generateStaticParams` | M1 | ORIGINAL_REQUEST, survey (exp 1, 3) |
| 5 | Legacy `308` Redirects & Header Hygiene | `next.config.ts` `redirects()` for `/pro/tools` → `/tools` & `/pro/tools/:path*` → `/tools/:path*` (`permanent: true` / `308`); `/?tool=<slug>` redirect; remove global `COEP`/`COOP`/`no-store` conflicts on public static/SEO pages; decouple public pages from `/api/auth/session` 500s | M1 | ORIGINAL_REQUEST, survey (exp 1) |
| 6 | Dynamic `sitemap.xml` & `robots.txt` | `src/app/sitemap.ts` covering `/`, `/tools`, all `/tools/[slug]`, `/about`, `/privacy`, `/terms` with `https://www.ri88.org` canonical URLs; `src/app/robots.ts` | M1 | ORIGINAL_REQUEST, survey (exp 1) |
| 7 | Local Favorites & Recently Used Store | Upgrade `FavoritesContext.tsx` (100% local `localStorage['ri88_favorites']` without auth dependency) + add `RecentToolsContext.tsx` (`localStorage['ri88_recent_tools_v1']`) | M1 | ORIGINAL_REQUEST, survey (exp 3) |
| 8 | Shared Client Dependencies & Local PDF.js Assets | Install `qrcode` + `@types/qrcode` & `@playwright/test` (devDep), add `"test": "vitest run"` script, bundle `pdf.worker.min.js` & `cmaps/` locally in `public/pdfjs/` (zero CDN) | M1 | survey (exp 1, 2, 3) |
| 9 | Suite 1 — Saudi End-of-Service (`saudi-eos`) | Full Saudi Labor Law (Art. 80/81/84/85/87) with Date Range & Manual Duration modes, itemized breakdown, Tafqeet wording, copy/print | M2 | ORIGINAL_REQUEST, survey (exp 2) |
| 10 | Suite 1 — Zakat & VAT 15% (`zakat`, `fin-gold-zakat`, `vat-calc`, `finance-stock-zakat`) | Editable 85g Gold / 595g Silver Nisab, Gold by Karat (24K/21K/18K), Cash/Shares/Inventory minus debts, Hijri 2.5% vs Gregorian 2.577%; dedicated Saudi 15% VAT Add/Extract calculator | M2 | ORIGINAL_REQUEST, survey (exp 2) |
| 11 | Suite 1 — ZATCA E-Invoice TLV QR (`saudi-zatca-qr`) | Phase 1 TLV Base64 QR Generator using `TextEncoder` UTF-8 byte lengths (Tags 1–5), local QR canvas/SVG + PNG/SVG download + built-in Base64 TLV Decoder/Verifier | M2 | ORIGINAL_REQUEST, survey (exp 2) |
| 12 | Suite 1 — Hijri/Gregorian Umm al-Qura (`hijri`) | Bidirectional Gregorian ↔ Hijri (`ar-SA-u-ca-islamic-umalqura`) with local midday date parsing + exact binary-search Hijri→Gregorian round-trip accuracy | M2 | ORIGINAL_REQUEST, survey (exp 2) |
| 13 | Suite 1 — Arabic PDF Invoice & Quotation (`prod-inv`) & Supporting Saudi Tools | Full Arabic RTL Tax Invoice & Quotation builder (line items, 15% VAT, seller VAT ID, ZATCA TLV QR, Canvas-to-PDF zero-mojibake download + isolated `@media print`); rebuild `saudi-tafqeet` (0 to trillions + halalas), `prod-iban` (ISO 7064 Mod-97-10 + SAMA bank lookup), `saudi-events` (live countdown) | M2 | ORIGINAL_REQUEST, survey (exp 2) |
| 14 | Suite 2 — 100% Local PDF Tools (`PdfTools.tsx`) | Local `/pdfjs/` worker/cmaps; rebuild `pdf-merge` (local-only, reorder, page counts), `pdf-split` (range & split-all), `pdf-rotate` & `pdf-ord` (thumbnail grid + `@dnd-kit`), `img-to-pdf` (WebP/PNG/JPG + A4/Fit), `pdf-to-img` (preview gallery + PNG/JPG/WebP), `pdf-compress` (`useObjectStreams: true` + raster JPEG presets + size savings), `pdf-watermark` (Canvas PNG Arabic RTL watermark — zero WinAnsi crash); upgrade `pdf-page-num`, `pdf-rem`, `pdf-crop`, `pdf-extract-text` | M2 | ORIGINAL_REQUEST, survey (exp 2) |
| 15 | Suite 2 — Excel/CSV ↔ JSON Converter (`dev-json-csv`) | Full bidirectional `.xlsx`/`.xls`/`.csv` ↔ JSON converter using installed `xlsx` with UTF-8 BOM (`\uFEFF`) for Arabic Excel compatibility, sheet picker, table preview, copy & download | M2 | ORIGINAL_REQUEST, survey (exp 2) |
| 16 | Kept M2 Category Polish (Finance, Business, Time, Education, Gaming, Health) | Fix bugs (`finance-compound` rate=0 NaN, `fin-fire` unused savings, `timezone` DST via `Intl.DateTimeFormat`, `health-bodyfat` female US Navy formula, `life-pregnancy` render weeks/trimester, `edu-gpa` 4.0/5.0 Saudi scale) + migrate all kept M2 tools to Light/Dark semantic tokens | M2 | survey (exp 2) |
| 17 | Suite 3 — Batch Image Compressor & Converter (`img-compress`, `img-webp`, `img-resize`) | Multi-file Canvas/Blob batch compressor & converter (`WebP / PNG / JPG`) with quality slider, optional max-width, per-file before/after savings badge, individual & batch download | M3 | ORIGINAL_REQUEST, survey (exp 3) |
| 18 | Suite 3 — Social Media Cropper/Resizer Presets (`img-social`, `img-crop`, `social-sizes`) | Interactive Canvas crop/fit tool with exact pixel presets for Snapchat (`1080×1920`), Instagram (`1080×1080`, `1080×1350`, `1080×1920`), X (`1600×900`, `1500×500`), LinkedIn (`1200×627`, `1584×396`), pan/zoom/blur-bg, PNG/JPG/WebP export | M3 | ORIGINAL_REQUEST, survey (exp 3) |
| 19 | Suite 3 — Custom Logo QR & Barcode Generator (`qr`) | 100% local QR (using `qrcode`, custom fg/bg colors, ECC H center logo upload, Wi-Fi/vCard/URL/WhatsApp presets, PNG/SVG download) + pure-TS 1D Barcode (Code128 / EAN-13 SVG/PNG); zero `api.qrserver.com` | M3 | ORIGINAL_REQUEST, survey (exp 3) |
| 20 | Suite 3 — Color Picker, Palette & WCAG Contrast Checker (`design-contrast`, `dev-colors`, `design-palette`) | Bidirectional HEX/RGB/HSL picker + WCAG AA/AAA Normal & Large badges + swap + accessible shade suggestions; real Canvas image palette extractor (fixing `256`→`#100` overflow bug) | M3 | ORIGINAL_REQUEST, survey (exp 3) |
| 21 | Suite 4 — Arabic Text Cleaner, Diacritics & Counter (`cleaner`, `text-dia`, `text-punc`, `text-readtime`, `adobe-fix`) | Comprehensive Arabic cleaner (extended Tashkeel `\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED`, Tatweel, Alef/Ya normalization, numerals, blank/dup lines); real-time Word/Char/Sentence/Paragraph/Reading-Time counter; real Arabic Presentation Forms-B reshaper for `adobe-fix` | M3 | ORIGINAL_REQUEST, survey (exp 3) |
| 22 | Suite 4 — Marketing, SEO & Diff (`utm`, `prod-wa-link`, `dev-meta`, `dev-diff`, `content-seo`, `content-headline`, `content-faq`) | Native `URL` UTM builder + Saudi social presets + QR; WhatsApp `wa.me` builder (`+966` + `05→9665` normalization + preview + QR); Google SERP + OpenGraph + X Social Card Live Previewer; real LCS line/word Text Diff comparator (RTL-safe); fix `content-headline` `/\\d+/g` bug | M3 | ORIGINAL_REQUEST, survey (exp 3) |
| 23 | Suite 5 — Developer Utilities (`dev-json`, `dev-sql`, `dev-regex`, `dev-jwt`, `password`, `dev-hash`, `dev-base64`, `dev-url`, `dev-cron`, `dev-unix`, `dev-screen`) | Build all previously `null` flagship dev tools: JSON formatter/validator/minifier, pure-TS SQL formatter, live Regex tester (with ReDoS/zero-match guard & Arabic presets), UTF-8 base64url JWT decoder with expiry badge, CSPRNG Password + UUID v4 + Web Crypto SHA-256/512/HMAC Hash, UTF-8 Base64 + File/Image tab, URL/Query parser, Arabic Cron explainer + next 5 runs | M3 | ORIGINAL_REQUEST, survey (exp 3) |
| 24 | Kept M3 Category Polish (Media, Design, Text, Productivity, Content) | Fix MediaRecorder mic leak & MIME negotiation (`media-rec`, `media-screen-rec`), fix `design-blob` impure render & `design-anim` missing keyframes, upgrade `unit`/`prod-morse`/`prod-bases`/`prod-pomodoro`/`social-fancy`/`text-thread`, migrate all M3 tools to semantic Light/Dark tokens | M3 | survey (exp 3) |
| 25 | Homepage & Tools Shell Golden Master RTL Redesign | Align `globals.css` & `layout.tsx` to Ri88 Golden Master tokens (`#f6f6f8`/`#0b0c10`, `IBM Plex Sans Arabic`, `40×40px` `gap: 10px` header icons, `:focus-visible` accent ring); Homepage section order: (1) Hero + `⌘K` Command Palette + live search, (2) Favorites & Recently Used bar, (3) Categorized Tools Grid, (4) Refined `Ri88LiveHub` below; hide all Login/Pricing/PRO walls from public navigation; normalize canonical URLs to `https://www.ri88.org` | M4 | ORIGINAL_REQUEST, survey (exp 1, 3) |
| 26 | Installable Root PWA & Cache-Killer Fix | Add root `src/app/manifest.ts` (or `public/manifest.webmanifest`) + clean root `public/sw.js`, update `#ri88-cache-killer` in `layout.tsx` to preserve `/sw.js` & `/ri88-app/`, while keeping `#ri88-theme-init` exact template literal for `ThemeProvider.test.tsx` | M4 | ORIGINAL_REQUEST, survey (exp 1, 3) |
| 27 | AdSense & Arabic Policy Pages (`/about`, `/privacy`, `/terms`, `public/privacy.html`) | Complete Arabic RTL `/about`, `/privacy`, `/terms`, aligned `public/privacy.html`, preserve `ca-pub-3947693179011741` & `/ads.txt` cleanly without overlapping tools | M4 | ORIGINAL_REQUEST, survey (exp 1, 3) |
| 28 | Preserve 100% `admin.ri88.org` Integrations | Keep `middleware.ts`, `lib/ri88-control.ts`, `/api/ri88-{control,health,hub}`, `Ri88ControlBanner.tsx`, `Ri88LiveHub.tsx` DOM/accent contracts, `ThemeProvider.tsx`, `public/ri88-app/**`, and all 54+ existing Vitest tests 100% green | M4 (and enforced in M1–M6) | ORIGINAL_REQUEST, survey (exp 1) |
| 29 | Opaque-Box Local Playwright E2E Suite (Tiers 1–4) | Create `TEST_INFRA.md`, `playwright.config.ts`, `tests/e2e/**` (Tiers 1–4 testing real tool interactions, RTL, Dark/Light `.ri88.org` theme sync, mobile `390×844` & desktop `1440×900`, `308` redirects, `sitemap.xml`/`robots.txt`/`ads.txt`, JSON-LD, zero console errors, strictly against `127.0.0.1`), publish `TEST_READY.md` | E2E Track | ORIGINAL_REQUEST, Project Pattern |
| 30 | Final Milestone Verification (Phase 1 E2E Tiers 1–4 + Build & Phase 2 Tier 5 Adversarial Hardening) | Pass 100% Vitest unit/integration + 100% Playwright E2E Tiers 1–4 + clean `npm run build` (`prisma generate && next build`), then run Tier 5 white-box adversarial hardening & full whole-project Forensic Audit | M5 | ORIGINAL_REQUEST, Project Pattern |
| 31 | Production Commit, Push & Live `curl` Smoke Verification | Clean git commit & push to `origin/main` (triggers Vercel Production deploy to `https://www.ri88.org`), wait for deploy, run lightweight single-request `curl` smoke checks on `/`, `/tools`, sample `/tools/[slug]`, `/sitemap.xml`, `/robots.txt`, `/ads.txt`, and `/pro/tools/...` `308` redirect (ZERO Playwright on live domains!) | M6 | ORIGINAL_REQUEST |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Catalog Audit, Cleanup & SEO Routes | Zero-mock purge, `IconMap` + `categories[]` fix, `/tools` & `/tools/[slug]` + JSON-LD + FAQs, `next.config.ts` `308` redirects, `sitemap.ts`/`robots.ts`, Favorites/Recent store, `qrcode` + `@playwright/test` + `public/pdfjs/` setup, catalog unit tests | none | DONE (5/5 PASS — 131 tools, 64 purged, 79/79 Vitest, 196/196 SSG pages) |
| E2E | E2E Testing Track (Opaque-Box Local Suite) | `TEST_INFRA.md`, `playwright.config.ts`, `tests/e2e/**` (Tiers 1–4 against `127.0.0.1`), publish `TEST_READY.md` | M1 (for `@playwright/test` & finalized catalog slugs) | DONE (5/5 PASS — 67 tests in 9 specs, `TEST_READY.md` published) |
| M2 | Flagship Suites 1 & 2 + Kept M2 Tools | Saudi & Business flagship suite (`saudi-zatca-qr`, `saudi-eos`, `zakat`/`vat-calc`, `hijri`, `prod-inv`, `saudi-tafqeet`, `prod-iban`) + 100% local PDF & Excel/CSV/JSON suite (`PdfTools`, `dev-json-csv`) + M2 category fixes & unit tests | M1 | DONE (5/5 PASS — 69/69 tools, 147/147 Vitest, `tsc` 0) |
| M3 | Flagship Suites 3, 4 & 5 + Kept M3 Tools | Images & Design flagship suite (`img-compress`/`img-webp`, `img-social`/`img-crop`, `qr`+Barcode, `design-contrast`/`dev-colors`/`design-palette`) + Arabic Text/Marketing/SEO (`cleaner`, `text-dia`, `text-readtime`, `utm`, `prod-wa-link`, `dev-meta`, `dev-diff`) + Developer Utilities (`dev-json`, `dev-sql`, `dev-regex`, `dev-jwt`, `password`, `dev-hash`, `dev-base64`, `dev-url`, `dev-cron`) + M3 category fixes & unit tests | M1 | DONE (5/5 PASS — 62/62 tools, 216/216 full Vitest, `tsc` 0) |
| M4 | Golden Master Homepage, Tools Shell, PWA & AdSense Legal | Redesign `/` & Tools Shell to Ri88 Golden Master RTL aesthetic, `⌘K` Command Palette, Favorites/Recent bar, refined `Ri88LiveHub` below tools, hide Login/Pricing/PRO walls, installable root PWA (`manifest` + `sw.js` + cache-killer fix), Arabic `/about`, `/privacy`, `/terms`, `public/privacy.html`, preserve 100% `admin.ri88.org` integrations & 54+ tests | M2, M3 | DONE (5/5 PASS — 236/236 Vitest, 198/198 SSG build, `tsc` 0) |
| M5 | Final Milestone: Full Local Verification & Tier 5 Hardening | Phase 1: 100% Vitest + 100% local Playwright E2E (Tiers 1–4 on `127.0.0.1`) + clean `npm run build` (`next build`); Phase 2: Tier 5 white-box adversarial hardening + whole-project Forensic Audit | M4, E2E (`TEST_READY.md`) | DONE (Phase 1 & Phase 2 PASS — 29 Tier-5 bugs fixed, 265/265 Vitest, 79/79 E2E Tiers 1–5, 198/198 SSG, Whole-Project Auditor CLEAN, Round 4 `GAPS_FOUND: NO`) |
| M6 | Production Deploy & Lightweight Live `curl` Smoke Checks | Commit & push clean `iRayyankoo/Ri88` to `origin/main`, verify Vercel deploy on `https://www.ri88.org`, run lightweight single-request `curl` smoke checks (`/`, `/tools`, sample `/tools/[slug]`, `/sitemap.xml`, `/robots.txt`, `/ads.txt`, `/pro/tools/...` `308`) | M5 | IN_PROGRESS (dispatched) |

## Interface Contracts

### 1. Tool Catalog & Routing Contract (`src/data/tools.ts` ↔ `ToolRouter.tsx` ↔ `/tools/[slug]`)
```ts
export interface ToolFaq {
  q: string;
  a: string;
}

export interface Tool {
  id: string;           // URL slug for /tools/[slug], unique, kebab-case
  cat: ToolCategoryId;  // Must exist in exported `categories` array
  icon: string;         // Must exist in `src/components/tools/IconMap.tsx`
  status: 'existing' | 'added' | 'new' | string;
  suite?: 'saudi' | 'pdf' | 'images' | 'text-seo' | 'developer';
  featured?: boolean;
  title: string;        // English title
  titleAr: string;      // Arabic title
  desc: string;         // English short description
  descAr: string;       // Arabic short description
  keywords?: string[];  // Arabic + English search keywords
  guideAr?: string[];   // Step-by-step Arabic usage/explanation paragraphs
  faqs?: ToolFaq[];     // Tool-specific Arabic FAQs (for UI + FAQPage JSON-LD)
}
```
- **ToolRouter Contract**: `ToolRouter({ toolId: string })` (or `{ tool: Tool }`) MUST render a non-null functional React component for **100%** of `tools` in `src/data/tools.ts`:
  - **M2-owned routes in `ToolRouter`**: `cat === 'saudi'` (incl. `saudi-zatca-qr`, `prod-inv`, `prod-iban`) → `SaudiTools.tsx`; `cat === 'finance'` (incl. `vat-calc`, `zakat`, `fin-gold-zakat`, `finance-stock-zakat`) → `FinanceTools.tsx`; `cat === 'pdf'` OR `tool.id === 'dev-json-csv'` → `PdfTools.tsx`; `cat === 'business'` → `BusinessTools.tsx`; `cat === 'time'` → `TimeTools.tsx`; `cat === 'education'` → `EducationTools.tsx`; `cat === 'gaming'` → `GamingTools.tsx`; `cat === 'health'` → `HealthTools.tsx`.
  - **M3-owned routes in `ToolRouter`**: `cat === 'image'` OR `cat === 'media'` (`media-rec`, `media-screen-rec`) → `MediaTools.tsx`; `cat === 'design'` → `DesignTools.tsx`; `cat === 'text'` (incl. `social-fancy`) OR `tool.id === 'text-thread'` OR `tool.id === 'text-readtime'` → `TextTools.tsx`; `cat === 'content'` → `ContentTools.tsx`; `cat === 'developer'` (excluding `dev-json-csv`) → `DeveloperTools.tsx`; `cat === 'productivity'` (excluding `prod-inv`, `prod-iban`) → `ProductivityTools.tsx`.
- **Route Contract**:
  - `GET /tools` → HTTP `200`, public directory, zero login wall.
  - `GET /tools/[slug]` → HTTP `200` for every valid `tool.id` (404 for unknown), includes `<script type="application/ld+json">` with `@type: "SoftwareApplication"` and `@type: "FAQPage"`, Arabic guide, FAQ accordion/list, favorite toggle, copy-link button, and related tools.
  - `GET /pro/tools` → HTTP `308` → `/tools`; `GET /pro/tools/<slug>` → HTTP `308` → `/tools/<slug>` (configured in `next.config.ts` `redirects()`).

### 2. Shared Client-Side QR & PDF Helper Contract
- **`src/lib/tools/qr.ts`** (created in M1 or shared by M2 & M3 via `qrcode` package):
  - `generateQrDataUrl(text: string, opts?: { width?: number; margin?: number; errorCorrectionLevel?: 'L'|'M'|'Q'|'H'; dark?: string; light?: string }): Promise<string>`
  - `generateQrSvg(text: string, opts?: { ... }): Promise<string>`
  - `renderQrToCanvas(canvas: HTMLCanvasElement, text: string, opts?: { ... }): Promise<void>`
  - Zero network calls; 100% local.
- **`public/pdfjs/`** (copied in M1):
  - `/pdfjs/pdf.worker.min.js` and `/pdfjs/cmaps/*` served from same-origin `public/` (zero `cdnjs`/`jsdelivr` calls).

### 3. Local Favorites & Recent Tools Contract
- `FavoritesContext`: `localStorage` key `ri88_favorites` (string array of tool slugs), zero `/api/auth/session` requirement on public routes.
- `RecentToolsContext`: `localStorage` key `ri88_recent_tools_v1` (`Array<{ slug: string; usedAt: number }>`, max 10 items, deduplicated newest-first, automatically records visit when opening `/tools/[slug]`).

### 4. `admin.ri88.org` Preservation Contract (IMMUTABLE)
- `src/middleware.ts`, `src/lib/ri88-control.ts`, `src/app/api/ri88-control/route.ts`, `src/app/api/ri88-health/route.ts`, `src/app/api/ri88-hub/route.ts`, `src/components/Ri88ControlBanner.tsx`, `src/components/ThemeProvider.tsx`, and `public/ri88-app/**` MUST keep all existing contracts and pass all 54 baseline tests untouched.
- `src/app/layout.tsx` MUST preserve `<script id="ri88-theme-init" dangerouslySetInnerHTML={{ __html: \`...\` }} />` syntax (extracted via regex and executed in Node `vm` by `ThemeProvider.test.tsx:70`).
- `Ri88LiveHub.tsx` MUST preserve `section#platforms`, `article[data-platform-card][data-platform][data-accent]`, Light/Dark `/ri88-app/assets/r8-*.svg` logos, `/ri88-app/index.html` link, `data-empty-platforms="true"`, `normalizePlatforms` export, and ZERO `.bg-surface-card` or legacy hexes.
- Zero `ri88.info` references anywhere in repo (`www.ri88.org`, `*.ri88.org`, `.ri88.org` only).

### 5. Exclusive File Write Ownership Matrix (Parallel M2 / M3 / E2E)
- **M1 (Sequential Foundation)**: `package.json`, `package-lock.json`, `next.config.ts`, `public/pdfjs/**`, `src/data/tools.ts`, `src/data/tool-seo.ts`, `src/data/tools.test.ts`, `src/components/tools/IconMap.tsx`, `src/components/tools/ToolRouter.tsx`, `src/components/tools/ToolShell.tsx`, `src/context/FavoritesContext.tsx`, `src/context/RecentToolsContext.tsx`, `src/lib/tools/qr.ts`, `src/app/tools/page.tsx`, `src/app/tools/[slug]/page.tsx`, `src/app/sitemap.ts`, `src/app/robots.ts`, deletion of mock files (`AiTools.tsx`, `CodeTools.tsx`, `VideoTools.tsx`, `LanguagesTools.tsx`, `SocialTools.tsx`, `src/app/api/ai/**`, `src/lib/services/ai.ts`, `src/app/api/pdf/process/**`).
- **M2 (Parallel after M1)**: `src/lib/tools/{saudi,finance,pdf,pdfClient,zatca,hijri,spreadsheet,health}.ts`, `src/components/tools/{SaudiTools,FinanceTools,PdfTools,BusinessTools,TimeTools,EducationTools,GamingTools,HealthTools}.tsx`, plus M2 subcomponents (`src/components/tools/saudi/*`, `src/components/tools/pdf/*`) and M2 Vitest suites (`src/lib/tools/{saudi,zatca,hijri,finance,pdf,spreadsheet,health}.test.ts`).
- **M3 (Parallel after M1)**: `src/lib/tools/{media,design,text,arabic-text,developer,content,barcode,diff,sql,cron}.ts`, `src/components/tools/{MediaTools,DesignTools,TextTools,ContentTools,DeveloperTools,ProductivityTools}.tsx`, plus M3 subcomponents (`src/components/tools/images/*`, `src/components/tools/dev/*`, `src/components/tools/text/*`) and M3 Vitest suites (`src/lib/tools/{arabic-text,developer,diff,sql,cron,design,barcode,media}.test.ts`).
- **E2E Track (Parallel after M1)**: `playwright.config.ts`, `tests/e2e/**`, `TEST_INFRA.md`, `TEST_READY.md`.
- **M4 (Sequential after M2 & M3)**: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx`, `src/app/manifest.ts` (or `public/manifest.webmanifest`), `public/sw.js`, `src/app/about/page.tsx`, `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `public/privacy.html`, `src/components/CommandPalette.tsx`, `src/components/Portal/**`, `src/components/Navigation/**`, `src/components/Pages/Ri88LiveHub.tsx` (preserving all test contracts), `src/components/tools/ToolShell.tsx` (final polish).

## Code Layout
```
/home/antigravity/iRayyankoo/Ri88/
├── PROJECT.md                    # Living master plan & contracts
├── TEST_INFRA.md                 # E2E Testing Track design (created by E2E Track)
├── TEST_READY.md                 # E2E Testing Track ready signal (created by E2E Track)
├── next.config.ts                # 308 redirects (/pro/tools/* -> /tools/*) & headers
├── playwright.config.ts          # Local 127.0.0.1 Playwright config (created by E2E Track)
├── public/
│   ├── ads.txt                   # ca-pub-3947693179011741 (PRESERVE)
│   ├── manifest.webmanifest      # Root PWA manifest (or src/app/manifest.ts)
│   ├── sw.js                     # Clean root PWA service worker (M4)
│   ├── privacy.html              # Aligned static Arabic privacy policy (M4)
│   ├── pdfjs/                    # Local pdf.worker.min.js + cmaps/ (M1)
│   └── ri88-app/                 # 5-platform launcher PWA & SVG logos (PRESERVE)
├── src/
│   ├── middleware.ts             # admin.ri88.org 503 + Owner Bypass (PRESERVE)
│   ├── app/
│   │   ├── layout.tsx            # Root RTL layout, AdSense, #ri88-theme-init, Ri88ControlBanner
│   │   ├── globals.css           # Ri88 Golden Master Light/Dark tokens
│   │   ├── page.tsx              # Redesigned Golden Master Tools Portal Homepage (M4)
│   │   ├── tools/
│   │   │   ├── page.tsx          # Public Tools Directory (M1)
│   │   │   └── [slug]/page.tsx   # Dedicated SEO Tool Workspace + JSON-LD + FAQ (M1)
│   │   ├── about/page.tsx        # Arabic RTL About page (M4)
│   │   ├── privacy/page.tsx      # Arabic RTL Privacy page (M4)
│   │   ├── terms/page.tsx        # Arabic RTL Terms page (M4)
│   │   ├── sitemap.ts            # Dynamic sitemap.xml (M1)
│   │   ├── robots.ts             # Dynamic robots.txt (M1)
│   │   └── api/ri88-{control,health,hub}/ # Admin control & hub APIs (PRESERVE)
│   ├── components/
│   │   ├── ThemeProvider.tsx     # .ri88.org cross-subdomain theme sync (PRESERVE)
│   │   ├── Ri88ControlBanner.tsx # Admin banner + owner bypass pill (PRESERVE)
│   │   ├── CommandPalette.tsx    # ⌘K Arabic+English search palette (M4)
│   │   ├── Pages/Ri88LiveHub.tsx # Refined 5-platform hub (PRESERVE contracts)
│   │   ├── Portal/               # Redesigned homepage/header/footer/cards (M4)
│   │   └── tools/                # 100% genuine client-side tool suites + ToolRouter + IconMap + ToolShell
│   ├── context/
│   │   ├── FavoritesContext.tsx  # Local localStorage favorites
│   │   └── RecentToolsContext.tsx# Local localStorage recently used tools
│   ├── data/
│   │   ├── tools.ts              # Clean zero-mock tool catalog + categories[]
│   │   ├── tool-seo.ts           # Rich Arabic guides & FAQs for all tools
│   │   └── tools.test.ts         # Catalog integrity tests
│   └── lib/
│       ├── ri88-control.ts       # Control plane library (PRESERVE)
│       └── tools/                # Pure, unit-tested client-side logic modules (Suites 1–5)
└── tests/
    └── e2e/                      # Local 127.0.0.1 Playwright E2E suite (Tiers 1–5)
```
