# Test Infrastructure — Ri88 Tools 3.0 & Arabic RTL Tools Portal (`www.ri88.org`)

## 1. Test Philosophy & Non-Negotiable Safety Rails

This E2E test suite follows an **opaque-box, requirement-driven** testing architecture aligned with `ORIGINAL_REQUEST.md` (`Ri88 Tools 3.0 — 2026-12-29` + preserved `Ri88 PDF Studio 2.0`) and `PROJECT.md`:

1. **Strictly Local Execution (`127.0.0.1` ONLY — Zero Live Domain Traffic):**
   - Playwright **NEVER** connects to live `*.ri88.org` or `*.ri88.info` domains (or any external internet host).
   - **Triple-layer isolation**:
     1. `playwright.config.ts` validates `E2E_BASE_URL` / `E2E_PORT` (default `3188`, `http:`/`https:` protocol enforced) and throws immediately if the hostname is not `127.0.0.1` or `localhost`.
     2. Chromium launches with `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost` (OS/DNS-level block against every external host).
     3. `tests/e2e/helpers/test-base.ts` attaches an automatic (`{ auto: true }`) `page.context().route('**/*', ...)` firewall that:
        - Allows `127.0.0.1`, `localhost`, `data:`, `blob:`, `about:` (covering self-hosted `/pdfjs/*`, `/ocr/*`, `/bg-remove/*` `u2netp.onnx` + single-threaded `onnxruntime-web/wasm`, and `blob:` Web Workers / downloads / `MediaRecorder` blobs).
        - Fulfills `https://pagead2.googlesyndication.com/**` and `https://googleads.g.doubleclick.net/**` with `HTTP 204` so raw HTML AdSense tags (`ca-pub-3947693179011741`) produce zero console errors and zero live traffic.
        - Fulfills `https://fonts.googleapis.com/**` and `https://fonts.gstatic.com/**` with `200 text/css` (empty) so offline runs have zero console errors.
        - **Aborts and hard-fails** any other external request (including `cdn.jsdelivr.net`, `unpkg.com`, `cdnjs.cloudflare.com`, `staticimgly.com`, `huggingface.co`, or live `*.ri88.org`) in teardown.
   - **Server-side egress isolation**: `tests/e2e/helpers/local-server.mjs` boots a local mock server (`tests/e2e/helpers/mock-admin-hub.mjs` on `127.0.0.1:<E2E_MOCK_PORT>`) and injects `RI88_CONTROL_STATE_URL`, `RI88_OWNER_VERIFY_URL`, `RI88_CONTROL_CACHE_MS=0`, `RI88_SESSION_SECRET`, `RI88_{AI,MKT,CX,BUILD,DESIGN}_URL`, and `AUTH_SECRET` into `next start -H 127.0.0.1 -p <E2E_PORT>`, eliminating 100% of server-side egress to live `*.ri88.org`.
2. **Pure Opaque-Box Discipline & Real Binary Output Verification:**
   - **Zero imports from `src/`** anywhere under `tests/e2e/`.
   - All synthetic fixtures and independent binary verifiers live in `tests/e2e/helpers/fixtures.ts` using only `pdf-lib`, `pdfjs-dist/legacy/build/pdf.js`, `xlsx`, and Node 22 built-ins (`node:zlib`, `node:crypto`):
     - **Ri88 Tools 3.0 Media/Image/SVG Verifiers & Builders**:
       - `createChromaSubjectPngBuffer` & `createTransparentLogoPngBuffer`: 8-bit RGBA PNG fixtures for deterministic `img-bg-remove` chroma/brush transparency, `img-watermark`, `img-mockup`, and `img-collage`.
       - `verifyPngBuffer(buf, { inspectPixels })`: full PNG CRC-32 validator, unconditional `zlib.inflateSync` decompression of concatenated multi-`IDAT` payloads, indexed `PLTE` enforcement, and **all 5 PNG scanline un-filters** (`0=None, 1=Sub, 2=Up, 3=Average, 4=Paeth`) via `node:zlib` to prove genuine RGBA corner transparency, preserved foreground subject pixels, and non-blank multi-color PNG cards/mockups/collages.
       - `verifyWebpBuffer`: RIFF/WEBP (`VP8 ` / `VP8L` / `VP8X`) container validator.
       - `createSyntheticWavBuffer` & `verifyWavBuffer`: canonical 44-byte RIFF/WAVE PCM16 LE 440Hz sine generator + chunk-walking verifier (`JUNK`/`LIST`/`fact` + even padding safe) with strict `fmt ` (`chunkSize >= 16`, non-zero channels/sampleRate/bitsPerSample) and `data` truncation rejection plus PCM16 peak amplitude sampling (`isNonSilent`).
       - `verifyMp3Buffer`: ID3v2 synchsafe skipper + exact-length MPEG Layer III frame walker (`validFrameCount`, `bitrateKbps`, `sampleRate`, `layer === 3`).
       - `verifyGif89aBuffer`: GIF89a block parser validating Logical Screen Descriptor, Global/Local Color Table bounds, LZW/sub-block truncation checks, `NETSCAPE2.0` looping extension, `0x2C` Image Descriptors (`frameCount`), and `0x3B` Trailer.
       - `createSyntheticSvgWithXss` & `createCorruptAudioBuffer`: security/negative fixtures for `svg-optimizer` and `audio-trimmer`.
     - **Preserved PDF Studio 2.0 Verifiers**: `verifyPdfPasswordProtection` (AES-256 `PasswordException` codes `1`/`2`), `createSecretRedactionPdfBuffer` + `extractPdfWithPdfJs` (0% extractable secret proof), `createMetadataRichPdfBuffer` + `inspectPdfMetadataViaPdfLib` (`{ updateMetadata: false }`), `parseZipEntries` + `inspectDocxBuffer` (CRC-32 + OOXML `ST_OnOff` `<w:bidi/>`/`<w:rtl/>`), and `createScannedOcrPdfBuffer` (`HELLO 2026`).
   - Browser helpers in `tests/e2e/helpers/test-base.ts` add deterministic clipboard interception (`installClipboardCapture` / `readCapturedClipboard`), Recharts-scoped `<svg>` verification (`assertRechartsSvgRendered`), in-browser synthetic WebM generation (`generateSyntheticWebmInBrowser`), `[role="tab"]`-safe `clickAndCaptureDownload`, and `assertZeroHorizontalOverflow`, alongside all preserved PDF Studio helpers.
   - Selectors target ARIA roles, semantic landmarks (`section[aria-label="مساحة عمل الأداة"]`, `script[type="application/ld+json"]`, `details > summary`, `role="tablist"`, `data-testid`s defined in `PROJECT.md`), and resilient Arabic/bilingual patterns — never brittle Tailwind utility classes.
3. **Zero Cheating / Zero Silent Failures / Zero Personal Name Leaks / Zero Global COOP-COEP:**
   - Zero `test.skip`, zero `test.fixme`, zero `test.only`, zero vacuous assertions.
   - Automatic `{ auto: true }` `guard` fixture fails every test on any uncaught `pageerror`, `console.error`, unexpected external request, or HTTP `>= 500` response (except explicit `guard.allowServer503 = true` during Maintenance Mode `503` verification).
   - Zero personal name variants (`FORBIDDEN_PERSONAL_NAME_VARIANTS`) and zero `ri88.info` links verified across `/`, all 5 Hub Studios, and all 159 tool routes.
   - Zero global `COOP`/`COEP` headers verified across `/`, `/tools`, all 5 Hub Studios, and WASM/media/Mermaid routes (preserving 100% Google AdSense compatibility).
   - Homepage `/` bundle isolation verified against `pdf-lib`, `recharts`, `onnxruntime-web`, `mermaid`, `tesseract.js`, `lamejs`, and `gifenc` runtime signatures and `/bg-remove/*`, `/ocr/*`, `/pdfjs/*` static assets (awaiting all JS chunk response reads before checking).

---

## 2. Complete Feature Inventory Mapping (`PROJECT.md` Ri88 Tools 3.0 + Preserved PDF Studio & Portal)

### 2.1 Ri88 Tools 3.0 Features (`PROJECT.md` Features #1–#25)

| Feature Area | `PROJECT.md` Scope | Tier 1 (Core / Studios / SEO) | Tier 2 (Regulations / Security / Negative) | Tier 3 (Calculators / Business / Image 2.0) | Tier 4 (Media / Dev / 159-Tool Sweep) |
|---|---|---|---|---|---|
| 4 New Hub Studios & 5 Bento Links | `/tools/saudi` (16), `/tools/images` (26), `/tools/finance` (32), `/tools/dev` (18) + preserved `/tools/pdf` (25), 7 Bento cards, canvas-resolved sRGB RGBA Light pill contrast (CSS Color 4 `oklab()`/`oklch()` compatible) | `tier1-v3-studios-seo.spec.ts` (Tests 1 & 2) + `tier1-portal-seo-admin.spec.ts` (`169` sitemap URLs) | — | — | `tier4-v3-workloads-media.spec.ts` (Test 6: 5 Hub Studios + 169-URL sitemap) |
| 159-Tool Catalog & 159/159 Bespoke SEO | 15 new routes guides/FAQs/Studio `BreadcrumbList` + 159/159 SSR `<details>` FAQs + zero personal name | `tier1-v3-studios-seo.spec.ts` (Tests 3 & 4) | — | — | `tier4-workloads-catalog.spec.ts` (Workload 5: 159 SSR + 15-cat live) & `tier4-v3-workloads-media.spec.ts` (Tests 6–9: 159 SSR + 3-batch live browser smoke) |
| Zero Global COOP/COEP & `/` Bundle Isolation | AdSense safety + zero heavy runtime chunks on `/` | `tier1-v3-studios-seo.spec.ts` (Tests 4 & 5) | — | — | — |
| Saudi 2026–2027 Regulations | `net-salary` Legacy 9.75% vs Progressive 2025–2028+ & 45k cap; `saudi-eos` Art. 53 180d + Art. 75 notice + dynamic date; `saudi-vacation` Art. 151 12w/84d maternity + dynamic date | — | `tier2-v3-regulations-security.spec.ts` (Tests 1, 2, 3) | `tier3-v3-calculators-exports.spec.ts` (Batch A Recharts + exports) | — |
| Top 10 Calculators Charts & Exports | `saudi-eos`, `net-salary`, `zakat`, `saudi-mortgage`, `saudi-car-lease`, `loan-calc`, `finance-compound`, `vat-calc`, `saudi-vacation`, `fin-fire` | — | `tier2-v3-regulations-security.spec.ts` (`saudi-car-lease` invalid bounds) | `tier3-v3-calculators-exports.spec.ts` (Tests 1 & 2: Recharts Dark/Light + PDF + PNG + WhatsApp clipboard) | — |
| 5 New Saudi/Business Tools | `cv-builder`, `saudi-quote-receipt`, `saudi-car-lease`, `saudi-inheritance`, `saudi-pdpl-policy` | `tier1-v3-studios-seo.spec.ts` (SEO/Studio) | `tier2-v3-regulations-security.spec.ts` (Fiqh Awl/Radd/Umariyyah/Hajb, lease bounds, PDPL XSS) | `tier3-v3-calculators-exports.spec.ts` (`cv-builder` RTL/LTR + `localStorage` + PDF, `saudi-quote-receipt` 3 modes + Tafqeet + PDF) | `tier4-v3-workloads-media.spec.ts` (`saudi-pdpl-policy` Art. 4/SDAIA/Art. 29 + `.md`/`.html`/`.pdf`) |
| 5 New Image & Design 2.0 Tools | `img-bg-remove`, `img-mockup`, `img-watermark`, `img-collage`, `svg-optimizer` | `tier1-v3-studios-seo.spec.ts` (SEO/Studio/0 COOP-COEP) | `tier2-v3-regulations-security.spec.ts` (`svg-optimizer` strict XSS sanitization, byte savings & verified SVG/PNG exports) | `tier3-v3-calculators-exports.spec.ts` (`img-watermark` ZIP, `img-bg-remove` lazy + chroma + brush + RGBA PNG + local AI, `img-mockup`, `img-collage` Grid + Before/After) | — |
| 3 New Dev & AI Tools | `ai-token-calc`, `dev-yaml-ts`, `dev-mermaid` | `tier1-v3-studios-seo.spec.ts` (SEO/Studio) | `tier2-v3-regulations-security.spec.ts` (`dev-mermaid` happy-path render + SVG/PNG exports + `securityLevel: 'strict'` XSS, `dev-yaml-ts` malformed JSON/YAML) | — | `tier4-v3-workloads-media.spec.ts` (`dev-yaml-ts` 3-way round-trip + `readonly`/`optional`, `ai-token-calc` tokens/costs/budget) |
| 2 AdSense-Safe Audio/Video Tools | `audio-trimmer` (WebAudio WAV/MP3), `video-to-gif` (Canvas + `gifenc` GIF89a + PNG frames) | `tier1-v3-studios-seo.spec.ts` (SEO/Studio/0 COOP-COEP) | `tier2-v3-regulations-security.spec.ts` (`audio-trimmer` corrupt file rejection) | — | `tier4-v3-workloads-media.spec.ts` (Workload 1 WAV→WAV/MP3, Workload 2 WebM→GIF89a + PNG frame) |
| Preserved PDF Studio 2.0 & Core Portal | `/tools/pdf` (25 tools + `PdfPipelineContext`), Suites 1–5, Admin/PWA/AdSense, Tier 5 Adversarial | `tier1-pdf-studio.spec.ts`, `tier1-portal-seo-admin.spec.ts`, `tier1-suite{1..5}-*.spec.ts` | `tier2-pdf-boundaries.spec.ts`, `tier2-boundaries-negative.spec.ts` | `tier3-pdf-pipeline.spec.ts`, `tier3-cross-feature.spec.ts` | `tier4-pdf-workloads.spec.ts`, `tier4-workloads-catalog.spec.ts`, `tier5-adversarial.spec.ts`, `tier5-pdf-adversarial.spec.ts` |

---

## 3. Test Architecture & Runtime

- **Runtime**: Node `v22.23.5`, `@playwright/test@^1.66.1`, preinstalled Chromium `1255` (`/opt/ms-playwright/chromium-1255/chrome-linux64/chrome`, resolved automatically via `fs.existsSync` fallback chain in `playwright.config.ts`).
- **Vitest Isolation**: `vitest.config.ts` excludes `tests/e2e/**`; `playwright.config.ts` restricts discovery to `testDir: './tests/e2e'` and `testMatch: /.*\.spec\.ts/`.
- **Local Server Harness (`tests/e2e/helpers/local-server.mjs`)**:
  - Starts `tests/e2e/helpers/mock-admin-hub.mjs` on `127.0.0.1:<E2E_MOCK_PORT>` (default `3189`).
  - Spawns `./node_modules/.bin/next start -H 127.0.0.1 -p <E2E_PORT>` (default `3188`) with isolated local mock URLs (`RI88_CONTROL_STATE_URL`, `RI88_OWNER_VERIFY_URL`, `RI88_{AI,MKT,CX,BUILD,DESIGN}_URL`, `RI88_CONTROL_CACHE_MS=0`).
  - Runs with `workers: 1` (`fullyParallel: false`) so admin maintenance-mode state transitions never race with parallel tests, and tears down cleanly on `SIGINT`/`SIGTERM`.
- **Per-Test Timeouts**: Default `playwright.config.ts` timeout is `45s` (`expect: 10s`, `action: 15s`); multi-tool / media / 159-slug tests declare explicit budgets (`90_000`–`180_000ms`), and the live 159-slug browser smoke sweep runs in 3 balanced batches of 53 slugs (`180_000ms` each) using `waitUntil: 'load'` + `waitForToolReady(page)` with per-slug error attribution.

### Exact CLI Commands (Run from `/home/antigravity/iRayyankoo/Ri88`)

```bash
# 1. List & validate all E2E tests (no server required — expected: 154 tests in 19 files)
npx playwright test --list --config=playwright.config.ts

# 2. Lint E2E suite (expected: 0 errors, 0 warnings)
npx eslint tests/e2e

# 3. Run full E2E suite (auto-starts local mock-admin-hub + next start on 127.0.0.1:3188)
npx playwright test --config=playwright.config.ts

# 4. Run Ri88 Tools 3.0 specs by tier (sequential Tiers 1 -> 2 -> 3 -> 4)
npx playwright test --config=playwright.config.ts tests/e2e/tier1-v3-studios-seo.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier2-v3-regulations-security.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier3-v3-calculators-exports.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier4-v3-workloads-media.spec.ts

# 5. Run all Tiers 1–4 across entire portal (126 tests across 17 files)
npx playwright test --config=playwright.config.ts tests/e2e/tier1-*.spec.ts tests/e2e/tier2-*.spec.ts tests/e2e/tier3-*.spec.ts tests/e2e/tier4-*.spec.ts

# 6. Run against custom local port
E2E_PORT=3288 E2E_MOCK_PORT=3289 npx playwright test --config=playwright.config.ts
```

---

## 4. Tier 4 Real-World Workloads

### 4.1 Ri88 Tools 3.0 Media, Dev, PDPL & 159-Tool Sweep (`tests/e2e/tier4-v3-workloads-media.spec.ts`)
1. **Workload 1 — `audio-trimmer`**: Upload synthetic 1s 440Hz mono PCM16 WAV → verify rectangular waveform `<canvas>` (`width >= 150, height >= 40`) → adjust fade → export & verify non-silent RIFF PCM16 WAV (`verifyWavBuffer`) and genuine MPEG Layer III MP3 (`verifyMp3Buffer`, `validFrameCount >= 2`).
2. **Workload 2 — `video-to-gif`**: Generate real synthetic WebM in Chromium via `MediaRecorder` (`generateSyntheticWebmInBrowser`) → load `<video>` preview → export & verify animated `GIF89a` (`verifyGif89aBuffer`, trailer `0x3B`) and extracted PNG frame (`verifyPngBuffer`).
3. **Workload 3 — `dev-yaml-ts`**: 3-way JSON → YAML → TypeScript Interfaces (`readonly` & `optional` toggles) + YAML → JSON deep-equality round-trip.
4. **Workload 4 — `ai-token-calc`**: Mixed Arabic/English/TypeScript prompt → verify Gemini/GPT/Claude cost comparison, strictly increasing token count when doubling prompt, and dynamic monthly budget updates.
5. **Workload 5 — `saudi-pdpl-policy`**: Configure `'منصة أفق التجارية'` + Art. 29 cross-border toggle → verify Art. 4 / SDAIA / Art. 29 clauses + export `.md`, XSS-free RTL `.html`, and RTL `.pdf`.
6. **Tests 6–9 — Exhaustive 159-Tool Integrity & Live Browser Render Sweep**: 169-URL `/sitemap.xml` + 5 Hub Studios + 159-slug concurrent SSR sweep, followed by 3 batched live browser render smoke tests (`[0..53)`, `[53..106)`, `[106..159)`) enforcing zero console errors, zero hydration warnings, zero page errors, zero external requests, RTL `dir="rtl"`, and zero personal-name leaks across every single tool in the catalog.

### 4.2 Preserved PDF Studio & Portal Workloads
- **`tests/e2e/tier4-pdf-workloads.spec.ts`** (3 workloads): Legal Arabic Contract Lifecycle (AES-256), Confidential HR Dossier Sanitization (True Redaction + Metadata Scrub), and Academic Report Distribution (Split every-N + N-Up RTL + Dual-Mode `.docx`).
- **`tests/e2e/tier4-workloads-catalog.spec.ts`** (5 workloads): Saudi SME Billing Flow, Digital Marketer Campaign Launch, Developer Debugging Session, Mobile `390×844` Discovery Journey, and Workload 5 Exhaustive **159-Tool** Catalog Zero-Mock SSR + 15-Category Live Browser Sweep.

---

## 5. Coverage Thresholds & Certification Gates

| Gate Metric | Mandatory Floor |
|---|---|
| Total Automated E2E Tests | **154 tests across 19 spec files** (Tiers 1–4: **126 tests** [`72` T1, `24` T2, `13` T3, `17` T4]; Tier 5 preserved: **28 tests** [`12` portal + `16` PDF Studio]) |
| Ri88 Tools 3.0 New Dedicated E2E Tests | **28 new tests across 4 spec files** (Tier 1: `5`, Tier 2: `7`, Tier 3: `7`, Tier 4: `9`) |
| Surviving Catalog Route Sweep | **159/159 tools** verified via HTTP `200` SSR + JSON-LD + `<details>` FAQs AND live browser render smoke sweep |
| Unified Hub Studios | **5/5 Hub Studios** (`/tools/pdf`, `/tools/saudi`, `/tools/images`, `/tools/finance`, `/tools/dev`) + 7 preserved 3D Bento cards |
| Sitemap Canonical URL Coverage | **169 URLs** (`10` static routes incl. all 5 Hub Studios + `159` tool routes) |
| Purged Mock Slug Rejection | **12/12 purged/unknown slugs** (incl. `'img-bg'`, `'pdf-extract-imgs'`) verified HTTP `404` |
| Live External Network Egress (`*.ri88.org`, CDNs) | **0 requests** (enforced automatically in every test) |
| Global `COOP` / `COEP` Headers & Personal Name Leaks | **0** |
| Browser Console Errors / Page Errors / Hydration Warnings / HTTP 5xx | **0** (except intentional Maintenance Mode `503` test) |
| Mobile (`375×812` & `390×844`) & Desktop (`1440×900`) Horizontal Overflow | **0 px** (`scrollWidth <= clientWidth + 2`) |
| TypeScript & ESLint Cleanliness (`tests/e2e/**`) | `0` TypeScript errors (`strict: true`), `npx eslint tests/e2e` exit `0` (`0` errors, `0` warnings) |
| Skipped / Stubbed / Vacuous Tests (`test.skip` / `test.fixme` / `test.only`) | **0** |
