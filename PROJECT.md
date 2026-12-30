# Project: Ri88 Tools 3.0 (Comprehensive Platform Upgrade — 159 Local Arabic Tools)

> **Single Source of Truth** for upgrading `/home/antigravity/iRayyankoo/Ri88` (`https://www.ri88.org`) to **Ri88 Tools 3.0**: technical cleanup (`npm run lint` = 0 errors, remove unused `@ffmpeg`/`canvas`), 4 new Hub Studios (`/tools/saudi`, `/tools/images`, `/tools/finance`, `/tools/dev`), catalog expansion from **144 → 159** 100% client-side tools with **159/159** bespoke Arabic SEO & FAQs, Saudi 2026–2027 regulatory updates, interactive `Recharts` + RTL PDF/PNG/WhatsApp exports for the top 10 calculators, 15 new local tools (5 Saudi/Business, 5 Image/Design 2.0, 3 Dev/AI, 2 AdSense-safe Audio/Video), full Vitest + local Playwright E2E + Tier 5 adversarial hardening, and clean production deployment to `origin/main`.
>
> **Preserved Foundation**: The previously completed **Ri88 PDF Studio 2.0** (`/tools/pdf`, all 25 PDF tools, `PdfPipelineContext`, `public/pdfjs/`, `public/ocr/`) and all core Ri88 platform features (7-card 3D Bento showcase, `ri88.info` → `308 https://www.ri88.org`, `admin.ri88.org` controls, AdSense `ca-pub-3947693179011741` + `/ads.txt`, zero personal name) MUST remain 100% intact.

---

## Architecture

- **Framework**: Next.js `16.1.4` (App Router, Turbopack), React `19.2.3`, TypeScript `strict: true`, Tailwind CSS v4 (`@theme` semantic tokens in `src/app/globals.css`).
- **100% Client-Side Processing ($0 Server Cost, AdSense-Safe)**:
  - ZERO mock tools, ZERO external uploads of user files, ZERO external CDN URLs (`unpkg.com`, `cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `staticimgly.com`, `huggingface.co`), and **ZERO global `COOP`/`COEP` headers** (`next.config.ts` MUST NOT add any `source: '/(.*)'` header rule).
  - **Self-Hosted Static Assets (Lazy On-Demand Only)**:
    - Preserved: `public/pdfjs/*`, `public/ocr/*`.
    - New (M3 `img-bg-remove`): `public/bg-remove/u2netp.onnx` (~4.7 MB, Apache-2.0) + single-threaded SIMD `onnxruntime-web` WASM runtime (`numThreads = 1`, `proxy = false`, `wasmPaths = '/bg-remove/'` — **0 COOP/COEP**, **0 `SharedArrayBuffer`**, **0 homepage bundle impact**), paired with a 0-MB Instant Magic Wand / Chroma Key fallback and manual Erase/Restore/Feather alpha-mask brush.
- **Dependencies Delta (Executed Once in M1)**:
  - **REMOVE** (verified 0 references across `src/` & `tests/`): `@ffmpeg/ffmpeg`, `@ffmpeg/util`, `canvas`.
  - **REUSE ALREADY INSTALLED**: `recharts@^3.7.0`, `pdf-lib@^1.17.1`, `@cantoo/pdf-lib@^2.11.1`, `dompurify@^3.5.2`, `jszip@^3.10.2`, `marked@^18.4.5`, `lucide-react@^0.563.0`, `sonner@^2.0.7`.
  - **ADD (Minimal MIT/ISC/LGPL Browser-Safe Packages)**:
    1. `onnxruntime-web` (MIT) — lazy dynamic import `onnxruntime-web/wasm` ONLY on `img-bg-remove` AI run.
    2. `yaml` (`^2.9.1`, ISC, 0 deps, built-in types) — for `dev-yaml-ts`.
    3. `mermaid` (`^13.0.0`, MIT; fallback `11.12.x` if Next.js 16 bundler incompatibility arises) — lazy dynamic import ONLY on `dev-mermaid` with `securityLevel: 'strict'` & `flowchart: { htmlLabels: false }`.
    4. `@breezystack/lamejs` (`^1.2.7`, LGPL-3.0, ESM/TS-safe) — lazy dynamic import ONLY on `audio-trimmer` MP3 export.
    5. `gifenc` (`^1.0.3`, MIT, 0 deps) — lazy dynamic import ONLY on `video-to-gif` GIF89a export.
- **Bundle Isolation & Code-Splitting**:
  - Homepage `/` (`src/app/page.tsx` → `HomePortalClient.tsx`) MUST remain 100% isolated from `ToolRouter`, `recharts`, `pdf-lib`, `onnxruntime-web`, `mermaid`, `tesseract.js`, `lamejs`, and `gifenc`.
  - Mirror `PdfTools.tsx`'s `next/dynamic` code-splitting pattern in `SaudiTools.tsx`, `MediaTools.tsx`, `DesignTools.tsx`, and `DeveloperTools.tsx`, while keeping explicit `case '<slug>':` string literals in the top-level switch (required by `src/data/tools.test.ts:199-206`).
- **Hydration-Safe Dynamic Dates (`src/lib/tools/clientDate.ts`)**:
  - Uses React 19 `useSyncExternalStore` with deterministic SSR fallback `'2027-01-01'` / `'2027-01-01T12:00'`, eliminating all `react-hooks/set-state-in-effect` ESLint errors and hydration mismatches across Saudi, Time, Health, and Invoice tools.
- **5 Unified Hub Studios (Single Registry Pattern)**:
  - Central studio registry `src/data/studios.ts` mapping all 5 hubs (`pdf` → `/tools/pdf`, `saudi` → `/tools/saudi`, `images` → `/tools/images`, `finance` → `/tools/finance`, `dev` → `/tools/dev`) so `BentoSuitesShowcase.tsx`, `CategorizedToolsGrid.tsx`, `ToolsDirectoryClient.tsx`, `[slug]/page.tsx`, `tool-seo.ts`, `about/page.tsx`, and `sitemap.ts` stay 100% synchronized.
  - Shared `src/components/Portal/HubStudioClient.tsx` matches `/tools/pdf` (`PdfStudioClient.tsx` stays untouched!) with RTL layout, privacy badge, live search via `searchTools()`, `role="tablist"` group filter tabs, and `data-testid="<hub>-studio-hub"`.
  - Light-mode contrast fix on yellow (`dev`) and bright-teal (`finance`) Bento cards' glass «افتح الاستوديو» pills (`bg-black/65 hover:bg-black/80 text-white border-black/15 dark:bg-black/30 dark:border-white/30`).
- **Catalog & Sitemap Totals (Zero New Categories — Preserves 15 Categories / 17 Tabs)**:
  - **159 total tools** across existing 15 categories / 7 Bento hubs:
    - `saudi` (`saudi` 13 + `business` 3) = **16** → `/tools/saudi`
    - `pdf` (`pdf` 25) = **25** → `/tools/pdf`
    - `design` (`image` 13 + `design` 9 + `media` 4) = **26** → `/tools/images`
    - `marketing` (`text` 10 + `content` 6) = **16**
    - `dev` (`developer` 18) = **18** → `/tools/dev`
    - `finance` (`finance` 21 + `health` 11) = **32** → `/tools/finance`
    - `productivity` (`productivity` 13 + `time` 8 + `education` 2 + `gaming` 3) = **26**
  - **169 sitemap URLs**: 10 static routes (`/`, `/tools`, `/tools/pdf`, `/tools/saudi`, `/tools/images`, `/tools/finance`, `/tools/dev`, `/about`, `/privacy`, `/terms`) + 159 tool routes.

---

## Code Layout & Exclusive Milestone Ownership

*Strict write-ownership isolation allows M2, M3, and M4 to execute in parallel after M1 with ZERO file collisions, and guarantees ZERO mock/stub tools exist at any milestone gate.*

| Path / Module | Owner Milestone | Purpose |
|---|---|---|
| `package.json`, `package-lock.json` | **M1** | Uninstall `@ffmpeg/ffmpeg`, `@ffmpeg/util`, `canvas`; install `onnxruntime-web`, `yaml`, `mermaid`, `@breezystack/lamejs`, `gifenc` |
| `eslint.config.mjs`, `src/middleware.ts`, `next.config.ts` | **M1** | Ignore `public/ocr/**`, `public/pdfjs/**`, `public/bg-remove/**`, `test-results/**`, `playwright-report/**`; exclude `bg-remove/` + `onnx|mjs` in middleware matcher; add `/bg-remove/:path*` immutable cache header (ZERO global `/(.*)` headers) |
| All 39 files with ESLint errors (85 in `src/` + 3 in `prisma/` & `scripts/`), `src/lib/tools/clientDate.ts`, `src/components/tools/dev/JwtDecoderTool.tsx:14` | **M1** | Fix all **88** ESLint errors (`npm run lint` = 0 errors), create hydration-safe `clientDate.ts`, scrub personal-name-adjacent strings (`JwtDecoderTool.tsx:14`, `layout.tsx:19` `"ريان"` keyword) |
| `src/data/studios.ts`, `src/components/Portal/HubStudioClient.tsx`, `src/app/tools/{saudi,images,finance,dev}/{page.tsx,studioGroups.ts,studioGroups.test.ts}` | **M1** | 4 new Hub Studio pages matching `/tools/pdf` (JSON-LD `CollectionPage` + `BreadcrumbList`, groups, live search, privacy badge, unit tests) |
| `src/components/Portal/{BentoSuitesShowcase,CategorizedToolsGrid}.tsx`, `src/app/tools/ToolsDirectoryClient.tsx`, `src/app/tools/[slug]/page.tsx`, `src/app/about/page.tsx`, `src/app/sitemap.ts` | **M1** | Wire all 5 Hub Studios cleanly across 3D Bento glass buttons, inline drawers, breadcrumbs, JSON-LD, `/about`, and `sitemap.ts` (preserving `Portal.test.tsx` & `bento-pdf-studio-link`) |
| `src/data/tool-seo.ts`, `src/data/tool-seo-extra.ts` (if split for readability) | **M1** | Author bespoke Arabic SEO (`guideAr` ≥ 3 steps, `faqs` ≥ 2, `keywords`) for ALL **93 missing existing tools** + ALL **15 new tools** = **159/159** ready in `CUSTOM_TOOL_SEO` + export `hasCustomToolSeo` / `CUSTOM_TOOL_SEO` |
| `src/lib/tools/finance.ts`, `src/lib/tools/finance.test.ts`, `src/lib/tools/saudi.ts`, `src/lib/tools/saudi.test.ts` | **M2** | Progressive GOSI 2025–2028+ (45k cap + employer costs), extracted `calculateSaudiMortgage`, `yearlyTrajectory` in `calculateFirePlan`, Saudi Labor Law updates in `saudi-eos` (Art. 53 180d probation, Art. 75 notice, `yearlyProjection`) & `saudi-vacation` (Art. 151 12w/84d maternity, Art. 113 leaves) |
| `src/lib/tools/calculatorExport.ts`, `src/lib/tools/calculatorExport.test.ts`, `src/components/tools/calculators/{CalculatorChart,CalculatorSummaryExport}.tsx` | **M2** | Shared dynamic `Recharts` (`ssr: false`) + RTL PDF report + theme-aware PNG card + WhatsApp summary export wired into all 10 calculators (`saudi-eos`, `net-salary`, `zakat`, `saudi-mortgage`, `saudi-car-lease`, `loan-calc`, `finance-compound`, `vat-calc`, `saudi-vacation`, `fin-fire`) |
| `src/lib/tools/{cvBuilder,saudiQuoteReceipt,saudiCarLease,saudiInheritance,saudiPdpl}.ts` + `*.test.ts`, `src/components/tools/saudi/{CvBuilderTool,cvPdf,SaudiQuoteReceiptTool,quoteReceiptPdf,SaudiCarLeaseTool,SaudiInheritanceTool,SaudiPdplTool}.tsx/.ts`, `src/components/tools/{SaudiTools,FinanceTools}.tsx` | **M2** | 5 new Saudi/Business tools + comprehensive unit tests + wire top 10 calculators + replace `SaudiTools.tsx:209` sample string `'شركة ريان للتقنية'` → `'شركة آفاق السعودية للتقنية'` + dynamic-split `SaudiTools.tsx` cases for the 5 new Saudi tools |
| `public/bg-remove/*`, `src/lib/tools/{bgRemove,bgRemoveOnnx,imageMockup,imageWatermark,imageCollage,svgOptimizer}.ts` + `*.test.ts`, `src/components/tools/images/{BgRemoverStudio,ScreenshotMockupStudio,BatchWatermarkStudio,CollageCompareStudio,SvgOptimizerStudio,ImageStudioV3}.tsx`, `src/components/tools/DesignTools.tsx` | **M3** | 5 new Image & Design 2.0 tools (lazy on-demand `u2netp.onnx` + single-threaded WASM + Magic Wand/Chroma + manual brush, mockup, batch watermark+ZIP, collage+before/after, XSS-safe SVG optimizer) + unit tests + wire `svg-optimizer` in `DesignTools.tsx` |
| `src/lib/tools/{aiTokens,yamlTs,mermaidTemplates,audioEngine,videoGifEngine}.ts` + `*.test.ts`, `src/components/tools/dev/{AiTokenCalcTool,YamlTsConverterTool,MermaidStudioTool}.tsx`, `src/components/tools/media/{AudioTrimmerStudio,VideoToGifStudio,MediaStudioV3}.tsx`, `src/components/tools/DeveloperTools.tsx` | **M4** | 3 new Dev/AI tools + 2 AdSense-safe Audio/Video tools (`WebAudio` WAV/MP3, `<video>`+Canvas+`gifenc`+`MediaRecorder` GIF/PNG/WebM) + unit tests + dynamic-split `DeveloperTools.tsx` cases for the 3 new Dev/AI tools |
| `TEST_INFRA.md`, `TEST_READY.md`, `tests/e2e/**` | **E2E Track** | Opaque-box requirement-driven Playwright E2E suite (Tiers 1–4) on `127.0.0.1` covering all 159 tools, 5 Hub Studios, Saudi 2026–2027 updates, Recharts/exports, 15 new tools, strict network firewall & preservation constraints |
| `src/data/tools.ts`, `src/components/tools/MediaTools.tsx`, `src/app/tools/{saudi,images,dev}/studioGroups.ts`, `src/app/{layout,page,tools/page,about/page,privacy/page}.tsx`, `public/manifest.webmanifest`, `src/data/tools.test.ts`, `tests/e2e/tier5-v3-adversarial.spec.ts` + any bugfixes | **M5** | Phase 1: Activate all 15 completed & audited tools in `tools.ts` (`144 → 159`), wire `MediaTools.tsx` to `ImageStudioV3` & `MediaStudioV3`, finalize studio groups & count strings (`159` tools / `169` sitemap URLs / `159/159` `CUSTOM_TOOL_SEO`), pass 100% Vitest + 100% E2E Tiers 1–4 + `npm run build` + `npm run lint` = 0 errors. Phase 2: Tier 5 White-Box Adversarial Hardening loop until 0 gaps remain. |
| Git commit/push + Vercel deploy + `curl` checks | **M6** | Verify clean git tree (ZERO `.agents/`, `/PROJECT.md`, `/TEST_INFRA.md`, `/TEST_READY.md`), commit & push to `origin/main`, verify Vercel deploy on `www.ri88.org`, run lightweight single-request `curl` smoke checks (NEVER Playwright against live `*.ri88.org`!) |

---

## Feature Inventory

*Every feature from `ORIGINAL_REQUEST.md` (`## Follow-up — 2026-12-29T21:33:50Z`) and Step 0 Survey is assigned a milestone (ZERO unassigned).*

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Remove Unused Heavy Packages | Remove `@ffmpeg/ffmpeg`, `@ffmpeg/util`, `canvas` from `package.json` & `package-lock.json`; install approved minimal M3/M4 deps | M1 | `ORIGINAL_REQUEST §أولاً.4` |
| 2 | ESLint 0-Error Sweep & Ignores | Add `public/ocr/**`, `public/pdfjs/**`, `public/bg-remove/**`, `test-results/**`, `playwright-report/**` to `eslint.config.mjs`; fix all **88** errors (85 `src/` + 3 `prisma/`/`scripts/`) → `npm run lint` = 0 errors | M1 | `ORIGINAL_REQUEST §أولاً.4`, Survey 1 |
| 3 | Hydration-Safe Dynamic Dates (`clientDate.ts`) | React 19 `useSyncExternalStore` date hooks (`2027-01-01` SSR fallback) replacing hardcoded `2026` dates & `set-state-in-effect` across Saudi/Time/Health/Invoice tools | M1 (helper + non-M2 tools) + M2 (Saudi/Finance tools) | `ORIGINAL_REQUEST §أولاً.1`, Survey 2 |
| 4 | 4 New Hub Studio Pages & Bento/Sitemap/Breadcrumb Wiring | `/tools/saudi`, `/tools/images`, `/tools/finance`, `/tools/dev` matching `/tools/pdf` (JSON-LD `CollectionPage` + `BreadcrumbList`, live search, groups, `sitemap.ts`, glass «افتح الاستوديو» buttons on 3D Bento cards with accessible contrast) | M1 (+ M5 activation of 15 new slugs) | `ORIGINAL_REQUEST §أولاً.3` |
| 5 | 100% Bespoke Arabic SEO & FAQs (`159/159`) | Author bespoke `guideAr`, `faqs`, `keywords` in `src/data/tool-seo.ts` for all **93** missing existing tools + **15** new tools (108 total), verified by automated `CUSTOM_TOOL_SEO` coverage test | M1 (+ M5 `159/159` assertion) | `ORIGINAL_REQUEST §أولاً.3`, Survey 1 |
| 6 | Catalog Expansion (`144 → 159`) & Count Sync | Register all 15 new tools in `src/data/tools.ts`, update `144`/`140` counts across metadata/manifest/privacy/tests, update sitemap to 169 URLs | M5 Phase 1 (integrating completed M2+M3+M4) | `ORIGINAL_REQUEST §ثانياً`, Survey 1 |
| 7 | Saudi GOSI 2026–2027 Progressive Update (`net-salary`) | Old GOSI (9.75%: 9% + 0.75%) vs New Progressive GOSI (`2025: 10.25%`, `2026: 10.75%`, `2027: 11.25%`, `2028+: 11.75%`, 45,000 SAR cap + employer cost breakdown) | M2 | `ORIGINAL_REQUEST §أولاً.1` |
| 8 | Saudi Labor Law Updates (`saudi-eos` & `saudi-vacation`) | Art. 53 180-day probation, Art. 75/75bis notice periods, Art. 151 12-week (84-day) maternity leave, Art. 113 statutory leaves (sibling/marriage/paternity), dynamic 2027+ dates | M2 | `ORIGINAL_REQUEST §أولاً.1` |
| 9 | Interactive Recharts & Shareable Exports for Top 10 Calculators | Shared `CalculatorSummaryExport` + dynamic `Recharts` (`ssr: false`) + RTL PDF report + PNG summary card + WhatsApp summary for `saudi-eos`, `net-salary`, `zakat`, `saudi-mortgage`, `saudi-car-lease`, `loan-calc`, `finance-compound`, `vat-calc`, `saudi-vacation`, `fin-fire` | M2 | `ORIGINAL_REQUEST §أولاً.2` |
| 10 | `cv-builder` — ATS CV Builder | Arabic RTL / English LTR, 3 clean templates, live preview, `localStorage` draft persistence, real crisp RTL/LTR PDF export | M2 | `ORIGINAL_REQUEST §ثانياً.1` |
| 11 | `saudi-quote-receipt` — Quotation & Receipt/Payment Vouchers | Switcher (عرض سعر / سند قبض / سند صرف), automatic Arabic tafqeet, company logo upload, Hijri+Gregorian dates, official RTL PDF export | M2 | `ORIGINAL_REQUEST §ثانياً.2` |
| 12 | `saudi-car-lease` — Saudi Car Lease Calculator | Car price, down payment, balloon payment, flat/reducing profit margin, comprehensive insurance, SAMA admin fees, monthly installment, total cost, bisection APR, schedule + Recharts + exports | M2 | `ORIGINAL_REQUEST §ثانياً.3` |
| 13 | `saudi-inheritance` — Sharia Inheritance Calculator | Exact BigInt rational engine covering Fard, Asabah, Hajb/blocking explanations, Awl, Radd, Umariyyatan, Completion of 2/3, Asabah ma'a al-Ghayr, Grandfather+Siblings, shares table + Donut chart + exports + advisory disclaimer | M2 | `ORIGINAL_REQUEST §ثانياً.4` |
| 14 | `saudi-pdpl-policy` — Saudi PDPL Privacy Policy & Terms Generator | PDPL-compliant Arabic generator (Royal Decree M/19 & M/148, Art. 4 rights, Art. 5–6 legal bases, Art. 29 cross-border, SDAIA), export Markdown / XSS-safe HTML / RTL PDF | M2 | `ORIGINAL_REQUEST §ثانياً.5` |
| 15 | `img-bg-remove` — Local AI Background Remover | Lazy on-demand `onnxruntime-web/wasm` (`numThreads=1`, `proxy=false`, zero COOP/COEP) + self-hosted `public/bg-remove/u2netp.onnx` + 0-MB Instant Magic Wand/Chroma fallback + Manual Erase/Restore/Feather alpha brush + BG replacement + transparent PNG/WebP export | M3 | `ORIGINAL_REQUEST §ثانياً.6`, Survey 3 |
| 16 | `img-mockup` — Screenshot Mockup Studio | Upload / `Ctrl+V` paste, gradient/preset backgrounds, macOS/Windows/Mobile frames, shadows, rounded corners, X/LinkedIn/Instagram aspect ratios, HiDPI PNG/WebP export | M3 | `ORIGINAL_REQUEST §ثانياً.7` |
| 17 | `img-watermark` — Batch Image Watermark Studio | Multi-file upload, Arabic RTL text or PNG logo, opacity/size/angle/9-point/diagonal tiled pattern, live preview, individual download or ZIP bundle | M3 | `ORIGINAL_REQUEST §ثانياً.8` |
| 18 | `img-collage` — Collage Maker & Before/After Compare | Mode 1: 2–6 image flexible grid collage (spacing/radius/BG/aspect ratios); Mode 2: interactive Before/After split slider + composite PNG/WebP export | M3 | `ORIGINAL_REQUEST §ثانياً.9` |
| 19 | `svg-optimizer` — XSS-Safe SVG Optimizer & Converter | Pure-TS SVG minifier with byte savings %, strict `DOMPurify` XSS sanitization before preview, dimension/color override, export `.svg` or 1x–4x PNG/WebP | M3 | `ORIGINAL_REQUEST §ثانياً.10` |
| 20 | `ai-token-calc` — AI Token & Cost Calculator | Multi-script (Arabic/English/Code) tokenizer estimator, editable 2026 Gemini/GPT/Claude Input/Output cost comparison, monthly USD/SAR budget simulator | M4 | `ORIGINAL_REQUEST §ثانياً.11` |
| 21 | `dev-yaml-ts` — JSON ↔ YAML ↔ TypeScript Converter | Bidirectional JSON ↔ YAML + JSON/YAML → TS Interfaces + TS Interface → Sample JSON/YAML, `readonly`/`optional` options, syntax validation, copy/download | M4 | `ORIGINAL_REQUEST §ثانياً.12` |
| 22 | `dev-mermaid` — Mermaid Diagram Studio | Lazy `mermaid` with `securityLevel: 'strict'` & `htmlLabels: false` (taint-free PNG export), 10 Arabic/English templates (Flowchart/Sequence/ER/Class/State), live preview, SVG & HiDPI PNG export | M4 | `ORIGINAL_REQUEST §ثانياً.13`, Survey 3 |
| 23 | `audio-trimmer` — WebAudio Trim, Merge & Convert | Interactive waveform canvas, start/end trim handles, Fade In/Out, multi-clip merge, pure-TS RIFF PCM16 WAV + lazy `@breezystack/lamejs` MP3 export (0 FFmpeg, 0 COOP/COEP) | M4 | `ORIGINAL_REQUEST §ثانياً.14` |
| 24 | `video-to-gif` — Local Video to GIF, Frames & WebM Trim | `<video>` + Canvas + lazy `gifenc` GIF89a encoder + PNG frame extraction + `MediaRecorder` WebM trim (0 FFmpeg, 0 COOP/COEP) | M4 | `ORIGINAL_REQUEST §ثانياً.15` |
| 25 | Opaque-Box E2E Suite (Tiers 1–4) & `TEST_READY.md` | Playwright E2E on `127.0.0.1` (Chromium 1255) verifying all 159 tools, 5 Hub Studios, Saudi updates, charts/exports, all 15 new tools, bundle isolation, network firewall, preservation constraints | E2E Track | `ORIGINAL_REQUEST §ثالثاً` |
| 26 | Final Verification & Tier 5 Adversarial Hardening | 100% Vitest + 100% E2E Tiers 1–4 + `npm run build` + `npm run lint` = 0 errors, then white-box Tier 5 Challenger-initiated hardening loop until 0 gaps remain | M5 | `ORIGINAL_REQUEST §ثالثاً` |
| 27 | Clean Git Push, Vercel Deploy & Live `curl` Smoke Checks | Clean commit/push to `origin/main` (zero `.agents/` or planning `.md` files), Vercel Production deploy check on `www.ri88.org`, lightweight single-request `curl` smoke checks (NEVER Playwright against live `*.ri88.org`!) | M6 | `ORIGINAL_REQUEST §ثالثاً` |

---

## Milestones

| # | Name | Scope | Dependencies | Status | Sub-Orch Conv ID |
|---|------|-------|--------------|--------|------------------|
| E2E | E2E Testing Track (Ri88 Tools 3.0) | Update `TEST_INFRA.md`, expand opaque-box Playwright E2E suite (Tiers 1–4) on `127.0.0.1` for all 159 tools, 5 Hub Studios, Saudi 2026–2027 updates, Recharts/exports, all 15 new tools, update `TEST_READY.md` | none (runs parallel with M1–M4 using `PROJECT.md` contracts) | DONE (5/5 unanimous, 154 tests / 19 files, `TEST_READY.md` certified) | `08694d3e6d8554bac36093f4e4fa5d5d` |
| M1 | Technical Cleanup, 4 Hub Studios & 159/159 SEO Foundation | Uninstall `@ffmpeg/*` & `canvas`, install minimal M3/M4 deps, fix ALL 88 ESLint errors (`npm run lint` = 0), create `clientDate.ts`, build 4 new Hub Studios (`/tools/saudi`, `/tools/images`, `/tools/finance`, `/tools/dev`) + Bento/breadcrumb/sitemap wiring, author all 108 bespoke Arabic SEO entries (93 existing + 15 new ready), add `bg-remove/` middleware/next.config/eslint rules, scrub personal-name-adjacent strings | none | DONE (5/5 unanimous, 0 lint/TS errors, 403/403 Vitest, 216/216 pages) | `aecb592ea0ff76b717b564d1c5eef972` |
| M2 | Saudi 2026–2027 Updates, Top 10 Calculators Charts/Exports & 5 Saudi/Business Tools | Progressive GOSI + Labor Law updates, `CalculatorSummaryExport` + dynamic Recharts wired into top 10 calculators, `cv-builder`, `saudi-quote-receipt`, `saudi-car-lease`, `saudi-inheritance`, `saudi-pdpl-policy`, comprehensive Vitest tests | M1 | DONE (5/5 unanimous, 0 lint/TS errors, 69/69 Vitest, 27 files) | `d6d77156795564d28de22127cd8e117a` |
| M3 | Image & Design 2.0 Suite (5 Tools) | `img-bg-remove` (lazy `onnxruntime-web/wasm` + self-hosted `public/bg-remove/u2netp.onnx` + Magic Wand/Chroma + manual brush), `img-mockup`, `img-watermark`, `img-collage`, `svg-optimizer`, comprehensive Vitest tests | M1 | DONE (5/5 unanimous, 0 lint/TS errors, 74/74 Vitest ×3, 21 paths incl. bit-exact `public/bg-remove/*`) | `b263491f7a5c92ad7b5139514ae67534` |
| M4 | Dev/AI (3 Tools) & AdSense-Safe Audio/Video (2 Tools) | `ai-token-calc`, `dev-yaml-ts`, `dev-mermaid` (`securityLevel: 'strict'`), `audio-trimmer` (WebAudio WAV/MP3), `video-to-gif` (`<video>`+Canvas+`gifenc`+`MediaRecorder`), comprehensive Vitest tests | M1 | DONE (5/5 unanimous, 0 lint/TS errors, 39/39 Vitest, 18 files) | `3f0686d3feafa856bc9ff28333027765` |
| M5 | Final Milestone: 159-Tool Activation, 100% Verification & Tier 5 Hardening | Phase 1: Activate all 15 completed tools in `tools.ts` (`144 → 159`), wire `MediaTools.tsx` & studio groups & count strings, pass `npm run lint` (0 errors) + 100% Vitest + `npm run build` + 100% E2E Tiers 1–4 on `127.0.0.1`. Phase 2: White-box Tier 5 Adversarial Hardening loop (Challenger-initiated) + Whole-Project Audit. | M2, M3, M4, E2E (`TEST_READY.md`) | IN_PROGRESS (Phase 1 DONE 5/5: 568/568 Vitest, 154/154 E2E, 231/231 pages; Phase 2 Tier 5 running) | `b529a6e3271dbc8d880678078b5f9312` |
| M6 | Clean Git Commit/Push, Vercel Deploy & Live `curl` Smoke Checks | Verify clean git tree (ZERO `.agents/`, `/PROJECT.md`, `/TEST_INFRA.md`, `/TEST_READY.md`), commit & push to `origin/main`, confirm Vercel Production deploy on `www.ri88.org`, lightweight single-request `curl` smoke checks (NO Playwright against live `*.ri88.org`) | M5 | PLANNED | — |

---

## Interface Contracts

### 1. New 15 Tool Slugs, Categories, Modules, Studios & Icons
| # | Slug | `cat` | `suite` | Target Module | Bento Hub | Studio Hub | `IconMap` Key |
|---|---|---|---|---|---|---|---|
| 1 | `cv-builder` | `saudi` | `saudi` | `SaudiTools` | `saudi` | `/tools/saudi` | `file-text` |
| 2 | `saudi-quote-receipt` | `saudi` | `saudi` | `SaudiTools` | `saudi` | `/tools/saudi` | `receipt` |
| 3 | `saudi-car-lease` | `saudi` | `saudi` | `SaudiTools` | `saudi` | `/tools/saudi` | `car` |
| 4 | `saudi-inheritance` | `saudi` | `saudi` | `SaudiTools` | `saudi` | `/tools/saudi` | `scale` |
| 5 | `saudi-pdpl-policy` | `saudi` | `saudi` | `SaudiTools` | `saudi` | `/tools/saudi` | `shield` |
| 6 | `img-bg-remove` | `image` | `images` | `MediaTools` (`ImageStudioV3`) | `design` | `/tools/images` | `eraser` |
| 7 | `img-mockup` | `image` | `images` | `MediaTools` (`ImageStudioV3`) | `design` | `/tools/images` | `monitor` |
| 8 | `img-watermark` | `image` | `images` | `MediaTools` (`ImageStudioV3`) | `design` | `/tools/images` | `stamp` |
| 9 | `img-collage` | `image` | `images` | `MediaTools` (`ImageStudioV3`) | `design` | `/tools/images` | `grid` |
| 10 | `svg-optimizer` | `design` | `images` | `DesignTools` | `design` | `/tools/images` | `minimize-2` |
| 11 | `ai-token-calc` | `developer` | `developer` | `DeveloperTools` | `dev` | `/tools/dev` | `cpu` |
| 12 | `dev-yaml-ts` | `developer` | `developer` | `DeveloperTools` | `dev` | `/tools/dev` | `braces` |
| 13 | `dev-mermaid` | `developer` | `developer` | `DeveloperTools` | `dev` | `/tools/dev` | `git-compare` |
| 14 | `audio-trimmer` | `media` | `images` | `MediaTools` (`MediaStudioV3`) | `design` | `/tools/images` | `music` |
| 15 | `video-to-gif` | `media` | `images` | `MediaTools` (`MediaStudioV3`) | `design` | `/tools/images` | `monitor-play` |

### 2. Hub Studios Registry (`src/data/studios.ts`)
- Maps `pdf` → `/tools/pdf`, `saudi` → `/tools/saudi` (`['saudi', 'business']`), `images` → `/tools/images` (`['image', 'design', 'media']`, Bento hub `design`), `finance` → `/tools/finance` (`['finance', 'health']`), `dev` → `/tools/dev` (`['developer']`).
- Preserves existing `data-testid="bento-pdf-studio-link"`, `data-testid="drawer-pdf-studio-link"`, `data-testid="directory-pdf-studio-link"`, and adds matching `bento-<hub>-studio-link`, `drawer-<hub>-studio-link`, `<hub>-studio-hub` test IDs.

### 3. Hydration-Safe Dates (`src/lib/tools/clientDate.ts`)
```ts
export const DEFAULT_SSR_DATE_ISO = '2027-01-01';
export function useClientTodayIso(ssrFallback?: string): string;
export function useClientTimestampLocal(ssrFallback?: string): string;
export function shiftIsoYears(iso: string, deltaYears: number): string;
```

### 4. Shared Calculator Charts & Exports (`src/lib/tools/calculatorExport.ts` & `src/components/tools/calculators/CalculatorSummaryExport.tsx`)
```ts
export type CalculatorChartConfig =
  | { kind: 'donut'; titleAr: string; data: Array<{ name: string; value: number; color: string }>; unit?: string }
  | { kind: 'bar' | 'stacked-bar' | 'area'; titleAr: string; xKey: string; data: Array<Record<string, string | number>>; series: Array<{ dataKey: string; name: string; color: string }>; unit?: string };

export interface CalculatorExportPayload {
  toolSlug: string; titleAr: string; subtitleAr?: string;
  heroLabel: string; heroValue: string; tafqeetAr?: string;
  metrics: Array<{ label: string; value: string; accent?: boolean }>;
  table?: { titleAr: string; headers: string[]; rows: string[][] };
  disclaimerAr?: string; chart?: CalculatorChartConfig; filenameBase: string;
}
```
- `CalculatorSummaryExport` dynamically imports `CalculatorChart` (`ssr: false`) and provides 3 buttons (`data-testid="calc-export-pdf"`, `data-testid="calc-export-png"`, `data-testid="calc-copy-whatsapp"`).

### 5. Lazy Dynamic Entry Points for M3 & M4 (Integrated into `MediaTools.tsx` in M5)
- M3 exports `ImageStudioV3({ toolId }: { toolId: 'img-bg-remove' | 'img-mockup' | 'img-watermark' | 'img-collage' })` from `src/components/tools/images/ImageStudioV3.tsx` (each subtool loaded via `next/dynamic`).
- M4 exports `MediaStudioV3({ toolId }: { toolId: 'audio-trimmer' | 'video-to-gif' })` from `src/components/tools/media/MediaStudioV3.tsx` (each subtool loaded via `next/dynamic`).

---

## Hard Constraints & Invariants (Non-Negotiable)
1. **Zero Mocks / Zero Cheating**: Every tool is 100% genuine; Forensic Auditor `INTEGRITY VIOLATION` is an unconditional binary veto.
2. **Zero Personal Name**: «ريان الضحيان» or «Rayyan Al-Duhayyan» MUST NEVER appear anywhere in `src/` or `public/` (nor «ريان الدحيان» in `JwtDecoderTool.tsx:14`).
3. **Zero Global `COOP`/`COEP` & AdSense Preservation**: Never add `source: '/(.*)'` headers in `next.config.ts`; preserve AdSense `ca-pub-3947693179011741`, `/ads.txt`, `308` redirect (`ri88.info` → `https://www.ri88.org`), `admin.ri88.org` controls, and zero `ri88.info` links in HTML/SEO/sitemap.
4. **Homepage `/` Isolation & 7 Bento Cards**: Preserve all 7 `button[data-bento-card]` cards + `/assets/bento-3d/*.webp?v=2` and keep `/` isolated from PDF/AI/Mermaid/OCR/Recharts/ONNX bundles.
5. **PDF Studio Preservation**: Keep `/tools/pdf`, all 25 PDF tools, and `PdfPipelineContext` 100% intact.
6. **Zero External CDN**: No `unpkg.com`, `cdn.jsdelivr.net`, `cdnjs.cloudflare.com`, `staticimgly.com`, `huggingface.co` in `src/{components,lib}/tools/**`.
7. **Local Playwright Only**: Use `/opt/ms-playwright/chromium-1255/chrome-linux64/chrome` against `127.0.0.1` ONLY; NEVER run Playwright against live `*.ri88.org`.
8. **Git Hygiene**: `.agents/`, `/PROJECT.md`, `/TEST_INFRA.md`, `/TEST_READY.md` MUST NEVER be committed to git (ensure `.git/info/exclude` covers them before M6!).
