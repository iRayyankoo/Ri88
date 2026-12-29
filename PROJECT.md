# Project: Ri88 PDF Studio (Stirling-PDF-Class 100% Client-Side Suite)

> **Single Source of Truth** for upgrading `/home/antigravity/iRayyankoo/Ri88` (`https://www.ri88.org`) from 12 to **25 real 100% client-side PDF tools** (12 existing + 13 new + enhanced `pdf-split`), unified `/tools/pdf` Studio Hub, in-memory `PdfPipelineContext` ("متابعة بأداة أخرى"), full Arabic RTL PDF rendering, comprehensive Vitest + local Playwright E2E verification, and clean production deployment to `origin/main`.

---

## Architecture

- **Framework**: Next.js `16.1.4` (App Router, Turbopack default), React `19.2.3`, TypeScript `strict: true`, Tailwind CSS v4 (`@theme` semantic tokens in `src/app/globals.css`).
- **100% Client-Side Processing ($0 Server Cost)**:
  - All PDF parsing, rendering, signing, annotating, encrypting/decrypting, raster redaction, metadata scrubbing, OCR, comparison, N-Up, image extraction, DOCX generation, and Markdown/HTML-to-PDF execute exclusively inside the user's browser. Zero user PDFs ever leave the device.
  - **Self-Hosted Static Assets (Zero External CDN)**:
    - `public/pdfjs/pdf.worker.min.js`, `public/pdfjs/cmaps/`, and `public/pdfjs/standard_fonts/` (`pdfjs-dist@3.11.174`).
    - `public/ocr/` (strictly lazy-loaded ON-DEMAND ONLY when the user runs `pdf-ocr`): `tesseract.js` single-threaded worker + WASM core + `ara.traineddata.gz` + `eng.traineddata.gz` (`tessdata_fast`), cached by browser/IndexedDB for offline reuse. Zero initial homepage/bundle bloat, zero `cdn.jsdelivr.net`/`unpkg.com`/`cdnjs.cloudflare.com` references (preserving `src/data/tools.test.ts` zero-CDN invariant and Playwright local-only network firewall).
- **Approved Minimal Dependencies (5 MIT/Apache-2.0 packages)**:
  1. `@cantoo/pdf-lib@^2.11.1` (MIT) — Real ISO 32000-2 AES-256 Revision 6 encryption (with print/copy/edit permissions) + decryption (`pdf-protect`, `pdf-unlock`), pure JS/TS, verified compatible with `pdfjs-dist@3.11.174` (`hasAES256: true`, `hasRev6: true`).
  2. `tesseract.js@^7.0.0` (Apache-2.0) — Strictly dynamic `await import('tesseract.js')` ONLY on OCR run; Arabic (`ara`), English (`eng`), bilingual (`ara+eng`); TXT + Searchable PDF export.
  3. `jszip@^3.10.2` (MIT) — Dual-mode Arabic RTL `.docx` OOXML packaging (`pdf-to-word`), `pdf-extract-images` ZIP, and `pdf-split` chunk ZIP.
  4. `marked@^18.4.5` (MIT) + `dompurify@^3.5.2` (Apache-2.0/MPL-2.0) — Markdown/HTML parsing & XSS sanitization for `md-html-to-pdf` paired with a native Canvas A4 block-layout paginator (NOT `html2canvas`, which fails on Tailwind v4 `oklch()`).
- **Tool-to-Tool Pipeline (`PdfPipelineContext`)**:
  - Mounted in `src/app/tools/layout.tsx` (0 extra bytes on `/`; survives Next.js App Router client navigation across `/tools/pdf` and all `/tools/[slug]`).
  - Safe no-op fallback in `usePdfPipeline()` when rendered outside provider (for isolated unit tests).
  - React 19 StrictMode-safe consumption via `usePipelineIncoming()`.
  - `<PdfPipelineActionBar />` rendered beneath Download on all 20 PDF-emitting tools; all 23 PDF-accepting tools auto-ingest staged PDFs (with special handling for `pdf-merge`, `pdf-compare`, and `pdf-unlock`).
- **Arabic RTL PDF Rendering (`src/lib/tools/pdfArabicRender.ts`)**:
  - Extends `pdfClient.ts`'s `renderTextOverlayPng()` to 3× DPR HiDPI Canvas rendering (`document.fonts.ready`, `"IBM Plex Sans Arabic"`, native browser HarfBuzz/FriBidi shaping and `ctx.direction = 'rtl'`). Ensures zero disconnected glyphs or reversed Arabic words in `pdf-sign`, `pdf-annotate`, `pdf-header-footer`, `pdf-watermark`, `pdf-page-num`, and `md-html-to-pdf`.
- **Code-Splitting**:
  - `src/components/tools/PdfTools.tsx` keeps all 25 PDF slugs (plus `'dev-json-csv'`) verbatim as switch literals (satisfying `src/data/tools.test.ts:198-205`) while lazy-loading grouped UI modules via `next/dynamic` so heavy modules (`@cantoo/pdf-lib`, `tesseract.js`, `jszip`, `marked`) never bloat `/` or lightweight PDF tools.
- **Preserved Ri88 Platform Features (Non-Negotiable)**:
  - 7-card 3D Pop-Out Bento showcase (`BentoSuitesShowcase.tsx`, 7 `button[data-bento-card]` cards, `/assets/bento-3d/*.webp?v=2`), compact `HomePortalClient.tsx` 4-section order, single-row `FavoritesRecentBar.tsx`, `PortalHeader.tsx` (`40x40` buttons), `PortalFooter.tsx`, **ZERO personal name («ريان الضحيان» MUST NEVER appear anywhere on `www.ri88.org`)**.
  - `src/middleware.ts` (`ri88.info`/`www.ri88.info` → `308 https://www.ri88.org`, Maintenance Mode `503` + Owner Bypass), `Ri88ControlBanner.tsx`, `/api/ri88-hub`, `ThemeProvider.tsx` (`.ri88.org` cookie sync + 4 accents), AdSense (`ca-pub-3947693179011741` + `/ads.txt`), `public/sw.js`, `#ri88-cache-killer`, and no global `source: '/(.*)'` header rule in `next.config.ts`.

---

## Code Layout & Exclusive Milestone Ownership

| Path / Module | Owner Milestone | Purpose |
|---|---|---|
| `.git/info/exclude` | M1 | Exclude `.agents/` and `/PROJECT.md` from git tracking (NEVER commit `.agents/`) |
| `package.json`, `package-lock.json` | M1 | Add `@cantoo/pdf-lib`, `tesseract.js`, `jszip`, `marked`, `dompurify` (+ `html-entities` if peer-needed) |
| `public/pdfjs/standard_fonts/*` | M1 | Copy `pdfjs-dist` standard fonts locally |
| `src/middleware.ts`, `next.config.ts` | M1 | Exclude `pdfjs/`, `ocr/`, `wasm/` & `.wasm`/`.bcmap`/`.gz` from middleware matcher; add `/ocr/:path*` immutable cache header (NO global `/(.*)` rule) |
| `src/context/PdfPipelineContext.tsx` | M1 | In-memory PDF pipeline provider + React 19 StrictMode-safe `usePipelineIncoming()` |
| `src/app/tools/layout.tsx` | M1 | Mount `<PdfPipelineProvider>` for all `/tools/*` routes |
| `src/lib/tools/pdfArabicRender.ts` | M1 | 3× DPR HiDPI Arabic RTL Canvas rendering (text overlays, styled signatures, date/check badges, A4 block layout) |
| `src/lib/tools/pdfClient.ts` | M1 | Add optional `{ password?: string }` + `standardFontDataUrl` to `loadPdfJsDocument()` |
| `src/components/tools/pdf/shared.tsx` | M1 | Add `<PdfPipelineActionBar />` ("متابعة بأداة أخرى") + `PdfPipelineIncomingBanner` |
| `src/components/tools/pdf/PdfPagePreview.tsx` | M1 | Reusable live `pdfjs` page canvas preview with page switcher & normalized `[0..1]` overlay coordinates (used by M2 & M3) |
| `src/app/tools/pdf/page.tsx`, `src/app/tools/pdf/PdfStudioClient.tsx` | M1 | Unified `/tools/pdf` PDF Studio Hub (25 tools in 5 Arabic groups, live search, pipeline banner, privacy badge, JSON-LD) |
| `src/data/tools.ts`, `src/data/tool-seo.ts`, `src/app/sitemap.ts` | M1 | Add 13 new PDF tools (25 PDF / 144 total), bespoke Arabic SEO/FAQs/JSON-LD, add `/tools/pdf` to sitemap |
| `src/components/tools/PdfTools.tsx` | M1 | Dynamic-split switch router listing all 25 PDF slugs + `'dev-json-csv'` verbatim |
| `src/components/Portal/BentoSuitesShowcase.tsx`, `CategorizedToolsGrid.tsx`, `HomePortalClient.tsx`, `src/app/tools/ToolsDirectoryClient.tsx`, `src/app/tools/[slug]/page.tsx`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/privacy/page.tsx`, `src/app/about/page.tsx`, `src/app/tools/page.tsx`, `public/manifest.webmanifest` | M1 | Update PDF Bento card copy/link to `/tools/pdf` (preserving `button[data-bento-card="pdf"]` & `Portal.test.tsx`), update `131`/`130` counts → `144`/`140`, point PDF breadcrumbs to `/tools/pdf` |
| `src/data/tools.test.ts`, `src/context/PdfPipelineContext.test.tsx` | M1 | Update catalog tests (`144`, remove `pdf-protect`/`pdf-unlock` from `DELETED_MOCK_SLUGS`), add pipeline & RTL helper unit tests |
| `src/lib/tools/pdfSignAnnotate.ts`, `src/lib/tools/pdfSignAnnotate.test.ts`, `src/components/tools/pdf/PdfSignAnnotate.tsx` | M2 | `pdf-sign`, `pdf-annotate`, `pdf-header-footer` core logic + interactive UI + Vitest tests |
| `src/lib/tools/pdfSecurity.ts`, `src/lib/tools/pdfSecurity.test.ts`, `src/components/tools/pdf/PdfSecurityRedact.tsx` | M3 | `pdf-protect` (AES-256), `pdf-unlock`, `pdf-redact` (True Raster Redaction), `pdf-metadata` (Inspector & Scrubber) + strict security Vitest tests |
| `public/ocr/*`, `src/lib/tools/pdfOcr.ts`, `src/lib/tools/pdfAdvanced.ts`, `src/lib/tools/pdfAdvanced.test.ts`, `src/components/tools/pdf/PdfOcrConvert.tsx`, `src/components/tools/pdf/PdfAdvancedTools.tsx` | M4 | `pdf-ocr` (lazy local worker/core/traineddata, TXT + Searchable PDF), `pdf-to-word` (dual-mode RTL `.docx`), `md-html-to-pdf`, `pdf-compare` (visual + `diff.ts` text), `pdf-nup` (RTL), `pdf-extract-images` (hybrid + ZIP) |
| `src/lib/tools/pdf.ts`, `src/lib/tools/pdf.test.ts`, `src/components/tools/pdf/{PdfMergeSplit,PdfVisualOrganize,PdfImagesCompress,PdfAnnotateExtract}.tsx` | M4 | Add `splitPdfEveryNPages` + ZIP download to `pdf-split`, wire `PdfPipelineContext` ("متابعة بأداة أخرى" + incoming intake) into ALL 12 existing PDF tools |
| `TEST_INFRA.md`, `TEST_READY.md`, `tests/e2e/**` | E2E Track | Opaque-box E2E test infrastructure & Tiers 1–4 Playwright specs on `127.0.0.1` + updated `fixtures.ts` (`144` slugs, `/tools/pdf`, removed `pdf-protect`/`pdf-unlock` from `PURGED_MOCK_SLUGS`) |
| `tests/e2e/tier5-pdf-adversarial.spec.ts` + any bugfixes | M5 | Final Milestone Phase 1 (100% E2E Tiers 1–4 + Vitest + `npm run build`) & Phase 2 (Tier 5 Adversarial Hardening) |
| Git commit/push + Vercel deploy + `curl` checks | M6 | Clean commit & push to `origin/main`, Vercel deployment verification, lightweight single-request `curl` smoke checks on `www.ri88.org` |

---

## Feature Inventory

*Every single feature from `ORIGINAL_REQUEST.md` and Step 0 Survey is assigned a milestone (ZERO unassigned).*

| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | `PdfPipelineContext` & Action Bar | In-memory `Uint8Array` tool-to-tool handoff («متابعة بأداة أخرى») across Next.js App Router navigation (0 re-upload, StrictMode-safe) | M1 (core) + M2/M3/M4 (wired in all 25 tools) | `ORIGINAL_REQUEST §1, §3` |
| 2 | Arabic RTL PDF Rendering Helper | 3× DPR HiDPI Canvas RTL renderer (`pdfArabicRender.ts`) with native HarfBuzz/FriBidi shaping for crisp Arabic in all generated/edited PDFs | M1 | `ORIGINAL_REQUEST §1, §3` |
| 3 | Reusable Visual Page Workbench (`PdfPagePreview`) | Live `pdfjs` page canvas preview with multi-page switcher & normalized `[0..1]` overlay coordinates + Arabic privacy badge | M1 | `ORIGINAL_REQUEST §1` |
| 4 | Unified PDF Studio Hub (`/tools/pdf`) | All 25 PDF tools organized into 5 Arabic groups (التنظيم، التوقيع والتعديل، الأمان والتعتيم، التحويل وOCR، الأدوات المتقدمة), live search, pipeline banner, privacy badge, JSON-LD | M1 | `ORIGINAL_REQUEST §1, §3` |
| 5 | 25-Tool Catalog, SEO, Sitemap & Bento Card | Register 13 new PDF tools (total 25 PDF / 144 catalog), Arabic SEO/FAQs/JSON-LD, `/tools/pdf` + all slugs in `sitemap.xml`, updated 3D Bento card (`25 أداة` + `/tools/pdf` link) preserving all 7 Bento cards & existing tests | M1 | `ORIGINAL_REQUEST §1, §3` |
| 6 | Self-Hosted Static Asset Hygiene | Local `public/pdfjs/standard_fonts/`, middleware static exclusions (`.wasm`/`.bcmap`/`.gz`), `next.config.ts` immutable headers, zero CDN URLs, `.agents/` excluded from git | M1 | Survey 1, 2, 3 |
| 7 | `pdf-sign` — Visual Sign & Stamp PDF | Freehand draw (mouse/touch), styled Arabic typed signature, or transparent stamp PNG upload; drag/resize/place on live page preview; pipeline output | M2 | `ORIGINAL_REQUEST §2.1` |
| 8 | `pdf-annotate` — Fill & Annotate PDF | Place Arabic RTL text, Hijri/Gregorian date (via `hijri.ts`), checkmarks ✓/✗, translucent highlights/boxes directly on live page preview; pipeline output | M2 | `ORIGINAL_REQUEST §2.2` |
| 9 | `pdf-header-footer` — Advanced Header, Footer & Page Numbering | Arabic/English header/footer text, optional logo PNG, flexible Arabic-Indic/Western numbering (`{n}`, `{total}`, `{date}`), margins & page range; pipeline output | M2 | `ORIGINAL_REQUEST §2.3` |
| 10 | `pdf-protect` — Real AES-256 PDF Protection | Real ISO 32000-2 AES-256 R6 password protection via `@cantoo/pdf-lib` with user/owner passwords & print/copy/edit permission flags; verified encrypted; pipeline output | M3 | `ORIGINAL_REQUEST §2.4` |
| 11 | `pdf-unlock` — Real PDF Unlock | Removes password & restrictions locally with correct password; cleanly rejects wrong password with Arabic error; raw bytes intake (no unencrypted pre-parse); pipeline output | M3 | `ORIGINAL_REQUEST §2.5` |
| 12 | `pdf-redact` — True Raster Redaction | Interactive redaction rectangles over live page preview; permanently rasterizes redacted pages with opaque black masks so text is 100% unextractable by `pdfjs` (verified by automated test!); pipeline output | M3 | `ORIGINAL_REQUEST §2.6` |
| 13 | `pdf-metadata` — PDF Metadata Inspector & Scrubber | View, edit, or completely strip author, producer, creator, title, subject, keywords, CreationDate/ModDate, and XMP `/Metadata` stream; pipeline output | M3 | `ORIGINAL_REQUEST §2.7` |
| 14 | `pdf-ocr` — Arabic + English Local OCR | Lazy `tesseract.js` Web Worker + self-hosted on-demand `public/ocr/` (`ara`, `eng`, `ara+eng`, zero initial bundle bloat, cached offline); TXT export AND Searchable PDF (invisible text layer + hybrid vector preservation); pipeline output | M4 | `ORIGINAL_REQUEST §2.8` |
| 15 | `pdf-compare` — Visual & Text PDF Comparison | Page-by-page side-by-side / pixel diff overlay / onion-skin slider + Arabic/English line text diff reusing `src/lib/tools/diff.ts` (`ignoreTashkeel`) | M4 | `ORIGINAL_REQUEST §2.9` |
| 16 | `pdf-nup` — Multi-Page N-Up Sheet Merger | Arrange 2, 4, 6, or 9 pages per A4 sheet losslessly via `embedPages` with Arabic RTL reading order option, orientation, margins, gutter, and borders; pipeline output | M4 | `ORIGINAL_REQUEST §2.10` |
| 17 | `pdf-extract-images` — Extract Embedded Images | Hybrid raw JPEG (`pdf-lib` DCTDecode) + browser `pdfjs` decoded raster extraction with gallery preview, individual download, and `jszip` ZIP bundle | M4 | `ORIGINAL_REQUEST §2.11` |
| 18 | `pdf-to-word` — Dual-Mode Local PDF to Word (`.docx`) | 100% local `jszip` OOXML builder with TWO explicit modes: (a) Editable Arabic RTL `.docx` (`w:bidi` + `w:rtl`), OR (b) Layout-Preserved Image-per-Page `.docx`, with transparent Arabic privacy note | M4 | `ORIGINAL_REQUEST §2.12` |
| 19 | `md-html-to-pdf` — Markdown / HTML / Arabic Text to PDF | Split editor + sanitized live preview (`marked` + `DOMPurify`), crisp Arabic RTL typography via Canvas A4 paginator, clean multi-page PDF export + pipeline output | M4 | `ORIGINAL_REQUEST §2.13` |
| 20 | Enhanced `pdf-split` ("Split every N pages") | Add `splitPdfEveryNPages` + 3-tab UI (`range` / `every-n` / `all`) + chunk preview + ZIP download + per-chunk pipeline handoff | M4 | `ORIGINAL_REQUEST §2` |
| 21 | Pipeline Integration Across All 12 Existing PDF Tools | Wire `usePipelineIncoming()` and `<PdfPipelineActionBar />` across `pdf-merge`, `pdf-split`, `pdf-compress`, `pdf-to-img`, `img-to-pdf`, `pdf-page-num`, `pdf-rotate`, `pdf-watermark`, `pdf-rem`, `pdf-ord`, `pdf-crop`, `pdf-extract-text` | M4 | `ORIGINAL_REQUEST §1, §3` |
| 22 | Opaque-Box E2E Suite (Tiers 1–4) & `TEST_READY.md` | Requirement-driven Playwright E2E suite on `127.0.0.1` covering all 25 PDF tools, `/tools/pdf`, pipeline handoff, AES-256 protect/unlock, true raster redaction, RTL, Dark/Light, mobile/desktop, zero console/external errors | E2E Track | `ORIGINAL_REQUEST §3` |
| 23 | Final Verification & Tier 5 Adversarial Hardening | Pass 100% Vitest + 100% E2E Tiers 1–4 + clean `npm run build`, then white-box Tier 5 adversarial challenge/fix loop until zero gaps remain | M5 | `ORIGINAL_REQUEST §3` |
| 24 | Clean Git Push, Vercel Deploy & Live `curl` Smoke Checks | Clean commit & push to `origin/main` (zero `.agents/` or temp files), verify Vercel Production deploy on `www.ri88.org`, lightweight single-request `curl` checks on `/`, `/tools/pdf`, sample new `/tools/pdf-*`, `/sitemap.xml`, `/ads.txt` (NO Playwright against live domains) | M6 | `ORIGINAL_REQUEST §3` |

---

## Milestones

| # | Name | Scope | Dependencies | Status | Sub-Orch Conv ID |
|---|------|-------|--------------|--------|------------------|
| E2E | E2E Testing Track | `TEST_INFRA.md`, opaque-box Playwright E2E suite (Tiers 1–4) on `127.0.0.1`, updated `fixtures.ts`, publish `TEST_READY.md` | none (runs parallel with M1–M4; uses `PROJECT.md` contracts) | DONE (5/5 unanimous, 110 tests / 14 files, `TEST_READY.md` signed off) | `90520281031a081bc6871f4181de00d0` |
| M1 | Core Pipeline, RTL Helper, Studio Hub & 25-Tool Catalog | Deps install, `.git/info/exclude`, `PdfPipelineContext`, `tools/layout.tsx`, `pdfArabicRender.ts`, `PdfPagePreview.tsx`, `shared.tsx` pipeline bar, `/tools/pdf`, 25-tool catalog/SEO/sitemap/Bento, `PdfTools.tsx` dynamic router, middleware/next.config hygiene, unit tests | none | DONE (5/5 unanimous, 288 Vitest, `next build` 212/212 pages) | `0c9dc29336f34a2cf95e915412d7a52e` |
| M2 | Visual Sign, Annotate & Header/Footer | `pdf-sign`, `pdf-annotate`, `pdf-header-footer` (`pdfSignAnnotate.ts`, `PdfSignAnnotate.tsx`, unit tests) | M1 | DONE (5/5 unanimous, 347 Vitest, 0 tsc/eslint errors) | `13243b4a8de2106ea601dfa4b7943777` |
| M3 | Real Security & Redaction Suite | `pdf-protect` (AES-256), `pdf-unlock`, `pdf-redact` (True Raster Redaction), `pdf-metadata` (`pdfSecurity.ts`, `PdfSecurityRedact.tsx`, strict Vitest + `pdfjs-dist` Node security proofs) | M1 | DONE (5/5 unanimous, 359 Vitest, 0 tsc/eslint errors, AES-256 + true redaction + zero-trace scrub verified) | `50da993cf4fddda03465008aeb8b7634` |
| M4 | OCR, Conversions, Advanced Tools & Full Pipeline Wiring | `pdf-ocr` (lazy + self-hosted `public/ocr/`), `pdf-to-word`, `md-html-to-pdf`, `pdf-compare`, `pdf-nup`, `pdf-extract-images`, enhanced `pdf-split` every-N-pages, wire pipeline into ALL 12 existing PDF tools | M1 | DONE (5/5 unanimous, 367 Vitest, 0 tsc/eslint errors, 6 self-hosted `/ocr/` assets verified) | `d01bf88228bad0e54353f3b25823f932` |
| M5 | Final Milestone: 100% E2E Pass (Tiers 1–4) + Tier 5 Adversarial Hardening | Clean `npm run build`, 100% Vitest, Phase 1 sequential Tiers 1→2→3→4 E2E pass on `127.0.0.1`, Phase 2 white-box Tier 5 Challenger→Worker→Reviewer hardening loop | M2, M3, M4, E2E (`TEST_READY.md`) | IN_PROGRESS (Phase 1 DONE 5/5: 374 Vitest, 110/110 E2E; Phase 2 Tier 5 running) | `77cfdde5565a168b92fd80f1bedf917b` |
| M6 | Clean Git Commit/Push, Vercel Deploy & Live `curl` Smoke Verification | Verify clean git tree (ZERO `.agents/`), commit & push to `origin/main`, confirm Vercel Production deploy via `gh api`, run lightweight single-request `curl` smoke checks on `www.ri88.org` | M5 | PLANNED | — |

---

## Interface Contracts

### 1. `PdfPipelineContext` (`src/context/PdfPipelineContext.tsx`) ↔ All 25 PDF Tools
```ts
export interface PdfPipelineFile {
  bytes: Uint8Array;
  filename: string;
  pageCount?: number;
  sourceToolId: string;
  createdAt: number;
}

export interface PdfPipelineContextValue {
  stagedFile: PdfPipelineFile | null;
  stageFile: (file: Omit<PdfPipelineFile, 'createdAt'>) => void;
  clearFile: () => void;
}

export function PdfPipelineProvider({ children }: { children: React.ReactNode }): JSX.Element;
export function usePdfPipeline(): PdfPipelineContextValue; // Safe no-op fallback if outside provider
export function usePipelineIncoming(
  currentToolId: string,
  onReceive: (file: PdfPipelineFile) => void | Promise<void>
): { incomingBanner: string | null; dismissBanner: () => void };
```
- **Contract**: `stageFile` ALWAYS copies `bytes.slice()`. `usePipelineIncoming` guards against React 19 StrictMode double-effect by tracking `lastConsumedAtRef` and ignoring `stagedFile.sourceToolId === currentToolId`.

### 2. Shared UI Primitives (`src/components/tools/pdf/shared.tsx` & `PdfPagePreview.tsx`)
```ts
export interface PdfPipelineActionBarProps {
  bytes: Uint8Array;
  filename: string;
  pageCount?: number;
  currentToolId: string;
  suggestedTargets?: string[]; // e.g. ['pdf-sign', 'pdf-page-num', 'pdf-compress', 'pdf-protect']
}
export function PdfPipelineActionBar(props: PdfPipelineActionBarProps): JSX.Element;

export interface PdfPagePreviewProps {
  bytes: Uint8Array | null;
  pageNumber: number;           // 1-indexed
  totalPages: number;
  onPageChange: (page: number) => void;
  renderOverlay?: (dims: { widthPx: number; heightPx: number; widthPt: number; heightPt: number }) => React.ReactNode;
  maxWidth?: number;
}
export function PdfPagePreview(props: PdfPagePreviewProps): JSX.Element;
```

### 3. `PdfTools.tsx` ↔ Dynamic Group Modules
`src/components/tools/PdfTools.tsx` MUST contain all 25 PDF slugs (plus `'dev-json-csv'`) literally in its `switch (toolId)` and lazy-load each module via `next/dynamic`:
- `./pdf/PdfSignAnnotate` exports `PdfSignAnnotate({ toolId }: { toolId: 'pdf-sign' | 'pdf-annotate' | 'pdf-header-footer' })` (M2)
- `./pdf/PdfSecurityRedact` exports `PdfSecurityRedact({ toolId }: { toolId: 'pdf-protect' | 'pdf-unlock' | 'pdf-redact' | 'pdf-metadata' })` (M3)
- `./pdf/PdfOcrConvert` exports `PdfOcrConvert({ toolId }: { toolId: 'pdf-ocr' | 'pdf-to-word' | 'md-html-to-pdf' })` (M4)
- `./pdf/PdfAdvancedTools` exports `PdfAdvancedTools({ toolId }: { toolId: 'pdf-compare' | 'pdf-nup' | 'pdf-extract-images' })` (M4)

### 4. Arabic RTL Renderer (`src/lib/tools/pdfArabicRender.ts`)
```ts
export interface RenderedArabicPng {
  pngBytes: Uint8Array;
  widthPt: number;
  heightPt: number;
}
export function renderArabicTextPng(text: string, opts?: {
  fontSize?: number; color?: string; fontFamily?: string; fontWeight?: string | number;
  align?: 'right' | 'center' | 'left'; maxWidthPt?: number; backgroundColor?: string;
  paddingPt?: number; dpr?: number; italic?: boolean;
}): Promise<RenderedArabicPng>;
export function renderStyledSignaturePng(text: string, opts?: {
  style: 'classic' | 'modern' | 'calligraphy'; color?: string; fontSize?: number;
}): Promise<RenderedArabicPng>;
export function renderBadgePng(kind: 'check' | 'cross' | 'date', opts?: {
  label?: string; color?: string; sizePt?: number;
}): Promise<RenderedArabicPng>;
export function renderBlocksToA4Pages(blocks: PdfDocBlock[], opts: {
  dir: 'rtl' | 'ltr' | 'auto'; fontSize?: number; marginPt?: number; showPageNumbers?: boolean;
}): Promise<Array<{ pngBytes: Uint8Array; widthPt: number; heightPt: number }>>;
```

### 5. Security & Redaction Core (`src/lib/tools/pdfSecurity.ts`)
```ts
export interface PdfProtectOptions {
  userPassword: string;
  ownerPassword?: string;
  permissions?: {
    printing?: 'highResolution' | 'lowResolution' | false;
    modifying?: boolean;
    copying?: boolean;
    annotating?: boolean;
  };
}
export function protectPdfAes256(bytes: Uint8Array, opts: PdfProtectOptions): Promise<Uint8Array>;
export function unlockPdf(bytes: Uint8Array, password: string): Promise<{ bytes: Uint8Array; pageCount: number }>;
export function rebuildPdfWithRedactedPages(
  originalBytes: Uint8Array,
  redactedPages: Map<number, { bytes: Uint8Array; mime: 'image/png' | 'image/jpeg'; widthPt: number; heightPt: number }>
): Promise<Uint8Array>;
export interface PdfMetadataInfo {
  title?: string; author?: string; subject?: string; keywords?: string;
  creator?: string; producer?: string; creationDate?: string; modificationDate?: string;
  hasXmpMetadata: boolean; pageCount: number;
}
export function inspectPdfMetadata(bytes: Uint8Array): Promise<PdfMetadataInfo>;
export function updateOrScrubPdfMetadata(
  bytes: Uint8Array,
  opts: { scrubAll?: boolean; title?: string; author?: string; subject?: string; keywords?: string[]; creator?: string; producer?: string }
): Promise<Uint8Array>;
```

### 6. 5 Groups on `/tools/pdf` Studio Hub (All 25 PDF Tools)
1. **التنظيم (Organize — 6)**: `pdf-merge`, `pdf-split`, `pdf-rem`, `pdf-ord`, `pdf-rotate`, `pdf-crop`
2. **التوقيع والتعديل (Sign & Edit — 5)**: `pdf-sign`, `pdf-annotate`, `pdf-header-footer`, `pdf-watermark`, `pdf-page-num`
3. **الأمان والتعتيم (Security & Privacy — 4)**: `pdf-protect`, `pdf-unlock`, `pdf-redact`, `pdf-metadata`
4. **التحويل وOCR (Convert & OCR — 6)**: `pdf-ocr`, `pdf-to-word`, `md-html-to-pdf`, `pdf-to-img`, `img-to-pdf`, `pdf-extract-text`
5. **الأدوات المتقدمة (Power Tools — 4)**: `pdf-compress`, `pdf-compare`, `pdf-nup`, `pdf-extract-images`
*(Total: 6 + 5 + 4 + 6 + 4 = **25** PDF tools!)*

---

## Hard Constraints & Invariants
- **Zero Mocks / Zero Cheating**: Every tool is 100% genuine; Forensic Auditor INTEGRITY VIOLATION is a binary veto.
- **Zero External CDN**: No `unpkg.com`, `cdn.jsdelivr.net`, `cdnjs.cloudflare.com` in `src/{components,lib}/tools/**`.
- **Zero Personal Name**: «ريان الضحيان» MUST NEVER appear anywhere in `src/`, `public/`, `tests/`, or live site.
- **Local Playwright Only**: `127.0.0.1` ONLY; NEVER run Playwright against `*.ri88.org`.
- **Git Hygiene**: `.agents/` and `/PROJECT.md` MUST NEVER be committed to git.
