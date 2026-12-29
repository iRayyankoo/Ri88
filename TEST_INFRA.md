# Test Infrastructure — Ri88 PDF Studio & Arabic RTL Tools Portal (`www.ri88.org`)

## 1. Test Philosophy & Non-Negotiable Safety Rails

This E2E test suite follows an **opaque-box, requirement-driven** testing architecture aligned with `ORIGINAL_REQUEST.md` (`Ri88 PDF Studio Upgrade — 2026-12-29`) and `PROJECT.md`:

1. **Strictly Local Execution (`127.0.0.1` ONLY — Zero Live Domain Traffic):**
   - Playwright **NEVER** connects to live `*.ri88.org` domains (or any external internet host).
   - **Triple-layer isolation**:
     1. `playwright.config.ts` validates `E2E_BASE_URL` / `E2E_PORT` (default `3188`, `http:`/`https:` protocol enforced) and throws immediately if the hostname is not `127.0.0.1` or `localhost`.
     2. Chromium launches with `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost` (OS/DNS-level block against every external host).
     3. `tests/e2e/helpers/test-base.ts` attaches an automatic (`{ auto: true }`) `page.context().route('**/*', ...)` firewall that:
        - Allows `127.0.0.1`, `localhost`, `data:`, `blob:`, `about:` (covering local `/pdfjs/*`, `/ocr/*`, WASM binaries, and `blob:` Web Workers).
        - Fulfills `https://pagead2.googlesyndication.com/**` and `https://googleads.g.doubleclick.net/**` with `HTTP 204` so raw HTML AdSense tags (`ca-pub-3947693179011741`) produce zero console errors and zero live traffic.
        - Fulfills `https://fonts.googleapis.com/**` and `https://fonts.gstatic.com/**` with `200 text/css` (empty) so offline runs have zero console errors.
        - **Aborts and hard-fails** any other external request (including `cdn.jsdelivr.net`, `unpkg.com`, `cdnjs.cloudflare.com`, or live `*.ri88.org`) in teardown.
   - **Server-side egress isolation**: `tests/e2e/helpers/local-server.mjs` boots a local mock server (`tests/e2e/helpers/mock-admin-hub.mjs` on `127.0.0.1:<E2E_MOCK_PORT>`) and injects `RI88_CONTROL_STATE_URL`, `RI88_OWNER_VERIFY_URL`, `RI88_CONTROL_CACHE_MS=0`, `RI88_SESSION_SECRET`, `RI88_{AI,MKT,CX,BUILD,DESIGN}_URL`, and `AUTH_SECRET` into `next start -H 127.0.0.1 -p <E2E_PORT>`, eliminating 100% of server-side egress to live `*.ri88.org`.
2. **Pure Opaque-Box Discipline & Real Binary Output Verification:**
   - **Zero imports from `src/`** anywhere under `tests/e2e/`.
   - All synthetic fixtures and independent binary verifiers live in `tests/e2e/helpers/fixtures.ts` using only `pdf-lib`, `pdfjs-dist/legacy/build/pdf.js`, `xlsx`, and Node 22 built-ins (`node:zlib`, `node:crypto`):
     - **Real AES-256 Encryption Proof (`verifyPdfPasswordProtection`)**: Verifies `/Encrypt` marker, `pdfjs-dist` `PasswordException` code `1` (missing password) and code `2` (wrong password), and clean open with the correct password.
     - **True Raster Redaction Proof (`createSecretRedactionPdfBuffer` + `extractPdfWithPdfJs`)**: Places `"CONFIDENTIAL_SECRET_9942"` at known normalized Page 1 coordinates and `"PUBLIC_PAGE_2_UNTOUCHED"` on Page 2, then verifies 0% extractable secret text via `pdfjs-dist` and raw byte absence while Page 2 stays intact.
     - **Full Metadata & XMP Scrub Proof (`createMetadataRichPdfBuffer` + `inspectPdfMetadataViaPdfLib`)**: Loads with `{ updateMetadata: false }` to verify all 8 Info Dictionary fields and the `/Metadata` XMP stream are completely stripped.
     - **Pure-Node ZIP & OOXML `.docx` Inspector (`parseZipEntries` + `inspectDocxBuffer`)**: EOCD + Central Directory `zlib.inflateRawSync` parser with strict CRC-32 & Central Directory bounds verification and OOXML `ST_OnOff` `<w:bidi>`/`<w:rtl>` flag parsing, verifying `[Content_Types].xml`, `_rels/.rels`, `word/document.xml`, `word/media/` images, `pdf-extract-images` JPEG/PNG magic headers, and `pdf-split` every-N chunk PDFs.
     - **Local OCR Scanned-PDF Proof (`createScannedOcrPdfBuffer`)**: Crisp high-contrast 880×312 grayscale PNG (`"HELLO 2026"`) embedded with 0 PDF text objects; verifies 100% local execution (0 external network requests) plus both TXT and Searchable PDF text-layer extraction.
   - Selectors target ARIA roles, semantic landmarks (`section[aria-label="مساحة عمل الأداة"]`, `script[type="application/ld+json"]`, `details > summary`, `a[href="/tools/..."]`, `button[data-bento-card="pdf"]`, `[data-testid="hub-tools-drawer"]`), and resilient Arabic/bilingual patterns — never brittle Tailwind utility classes.
3. **Zero Cheating / Zero Silent Failures / Zero Personal Name Leaks:**
   - Zero `test.skip`, zero `test.fixme`, zero `test.only`, zero vacuous/tautological assertions.
   - Automatic `{ auto: true }` `guard` fixture fails every test on any uncaught `pageerror`, `console.error`, unexpected external request, or HTTP `>= 500` response (except explicit `guard.allowServer503 = true` during Maintenance Mode `503` verification).
   - Zero personal name leaks verified across `/tools/pdf` and all 13 new PDF routes.

---

## 2. Complete Feature Inventory Mapping (`PROJECT.md` PDF Studio #1–#22 + Preserved Ri88 Portal)

### 2.1 Ri88 PDF Studio Upgrade Features (`PROJECT.md` Features #1–#22)

| Feature # | `PROJECT.md` Feature | Tier 1 (Core Functional) | Tier 2 (Boundary / Negative / Security) | Tier 3 (Pipeline / Cross-Feature) | Tier 4 (Real-World Workloads) |
|---|---|---|---|---|---|
| #1 | `PdfPipelineContext` & «متابعة بأداة أخرى» | — | — | `tier3-pdf-pipeline.spec.ts` (6-tool chain + Studio Hub banner carry-over & clear) | `tier4-pdf-workloads.spec.ts` (Workload A 5-step contract & Workload B redact→scrub) |
| #2 | Arabic RTL PDF Rendering Helper (`pdfArabicRender.ts`) | `tier1-pdf-studio.spec.ts` (`pdf-sign`, `pdf-annotate`, `pdf-header-footer`, `md-html-to-pdf` zero WinAnsi) | `tier2-pdf-boundaries.spec.ts` (Arabic-Indic digits `١-٣`) | `tier3-pdf-pipeline.spec.ts` (RTL across chained tools) | `tier4-pdf-workloads.spec.ts` (Arabic contract & report) |
| #3 | Reusable Visual Page Workbench (`PdfPagePreview`) | `tier1-pdf-studio.spec.ts` (`pdf-sign`, `pdf-annotate`, `pdf-redact` live canvas preview + privacy badge) | `tier2-pdf-boundaries.spec.ts` (empty redaction selection guard) | `tier3-pdf-pipeline.spec.ts` (`375×812` mobile zero overflow) | `tier4-pdf-workloads.spec.ts` (Workloads A & B canvas placement) |
| #4 | Unified PDF Studio Hub (`/tools/pdf`) | `tier1-pdf-studio.spec.ts` (25 tools in 5 Arabic groups, live Arabic search, privacy badge, JSON-LD, Dark/Light, desktop & mobile 0 overflow) | `tier2-pdf-boundaries.spec.ts` (zero personal name on `/tools/pdf`) | `tier3-pdf-pipeline.spec.ts` (Hub pipeline banner + theme sync + mobile overflow) | — |
| #5 | 25-Tool Catalog, SEO, Sitemap (`150` URLs) & Bento Card | `tier1-pdf-studio.spec.ts` (Bento → `/tools/pdf`, 13 new routes SSR/FAQ/JSON-LD) + `tier1-portal-seo-admin.spec.ts` (`150` sitemap URLs + `/tools/pdf`) | `tier2-boundaries-negative.spec.ts` (12 purged slugs `404` incl. `pdf-extract-imgs`, excluding restored `pdf-protect`/`pdf-unlock`) | — | `tier4-workloads-catalog.spec.ts` (Workload 5: 144-tool catalog & sitemap sweep) |
| #6 | Self-Hosted Static Asset Hygiene (`/pdfjs/`, `/ocr/`) | `tier1-pdf-studio.spec.ts` (`pdf-ocr` & all PDF tools pass with `guard.externalRequests === []`) | `tier2-pdf-boundaries.spec.ts` (zero external egress) | `tier3-pdf-pipeline.spec.ts` (zero external egress) | `tier4-pdf-workloads.spec.ts` (zero external egress) |
| #7 | `pdf-sign` — Visual Sign & Stamp PDF | `tier1-pdf-studio.spec.ts` (typed Arabic + freehand draw canvas on preview) | `tier2-pdf-boundaries.spec.ts` (corrupt PDF rejection) | `tier3-pdf-pipeline.spec.ts` (Step 3 of 6-tool chain + Dark/Light theme & RTL + 375×812 mobile zero overflow) | `tier4-pdf-workloads.spec.ts` (Workload A contract signing) |
| #8 | `pdf-annotate` — Fill & Annotate PDF | `tier1-pdf-studio.spec.ts` (Arabic text + Hijri date + checkmark/highlight) | — | — | `tier4-pdf-workloads.spec.ts` (Workload A Hijri date + checkmark) |
| #9 | `pdf-header-footer` — Header, Footer & Numbering | `tier1-pdf-studio.spec.ts` (Arabic header + `{n}/{total}` footer on 2-page PDF) | — | — | `tier4-pdf-workloads.spec.ts` (Workload A contract header/footer) |
| #10 | `pdf-protect` — Real AES-256 PDF Protection | `tier1-pdf-studio.spec.ts` (`verifyPdfPasswordProtection`: `/Encrypt`, code `1` empty, code `2` wrong, opens with correct password) | `tier2-pdf-boundaries.spec.ts` (empty password blocked, corrupt PDF rejected) | `tier3-pdf-pipeline.spec.ts` (Step 5 of 6-tool chain + Dark/Light theme & RTL + 375×812 mobile zero overflow) | `tier4-pdf-workloads.spec.ts` (Workload A final AES-256 proof) |
| #11 | `pdf-unlock` — Real PDF Unlock | `tier1-pdf-studio.spec.ts` (unlocks AES-256 PDF → no `/Encrypt`, opens without password) | `tier2-pdf-boundaries.spec.ts` (wrong & empty password Arabic error, no unlocked file) | `tier3-pdf-pipeline.spec.ts` (Step 6 raw encrypted handoff → unlocked 3-page PDF) | — |
| #12 | `pdf-redact` — True Raster Redaction | `tier1-pdf-studio.spec.ts` (`CONFIDENTIAL_SECRET_9942` 0% extractable via `pdfjs-dist` & raw bytes; Page 2 intact) | `tier2-pdf-boundaries.spec.ts` (empty redaction selection blocked, corrupt PDF rejected) | `tier3-pdf-pipeline.spec.ts` (Dark/Light theme + RTL persistence) | `tier4-pdf-workloads.spec.ts` (Workload B confidential dossier redaction) |
| #13 | `pdf-metadata` — Inspector & Scrubber | `tier1-pdf-studio.spec.ts` (inspect fields + full Info & XMP `/Metadata` scrub verified with `{ updateMetadata: false }`) | `tier2-pdf-boundaries.spec.ts` (corrupt PDF rejection) | `tier3-pdf-pipeline.spec.ts` (Studio Hub banner carry-over) | `tier4-pdf-workloads.spec.ts` (Workload B redact → scrub zero leak) |
| #14 | `pdf-ocr` — Arabic + English Local OCR | `tier1-pdf-studio.spec.ts` (`HELLO 2026` scanned image PDF → 100% local TXT + Searchable PDF text-layer proof, 0 CDN) | — | — | — |
| #15 | `pdf-compare` — Visual & Text PDF Comparison | `tier1-pdf-studio.spec.ts` (visual diff canvas + text diff tokens on `pdfA` vs `pdfB`) | `tier2-pdf-boundaries.spec.ts` (identical PDFs → 0% / identical diff) | `tier3-pdf-pipeline.spec.ts` (375×812 mobile zero overflow) | — |
| #16 | `pdf-nup` — Multi-Page N-Up Sheet Merger (RTL) | `tier1-pdf-studio.spec.ts` (4-page PDF → 1 A4 sheet with RTL option) | `tier2-pdf-boundaries.spec.ts` (single-page edge case, corrupt PDF rejected) | — | `tier4-pdf-workloads.spec.ts` (Workload C 4→1 RTL handout) |
| #17 | `pdf-extract-images` — Extract Embedded Images | `tier1-pdf-studio.spec.ts` (gallery ≥ 2 previews + ZIP containing ≥ 2 valid JPEG/PNG images) | `tier2-pdf-boundaries.spec.ts` (0-image PDF graceful Arabic empty state) | — | — |
| #18 | `pdf-to-word` — Dual-Mode Local `.docx` | `tier1-pdf-studio.spec.ts` (Editable RTL `<w:bidi/>`+`<w:rtl/>` AND Layout-Preserved `word/media/` ≥ 2 images + privacy note) | `tier2-pdf-boundaries.spec.ts` (corrupt PDF rejection) | `tier3-pdf-pipeline.spec.ts` (Dark/Light theme + RTL persistence) | `tier4-pdf-workloads.spec.ts` (Workload C dual-mode Word export) |
| #19 | `md-html-to-pdf` — Markdown/HTML/Arabic to PDF | `tier1-pdf-studio.spec.ts` (split editor + live preview + multi-page A4 RTL PDF) | `tier2-pdf-boundaries.spec.ts` (empty input guard + `<script>`/`onerror` XSS sanitization) | — | `tier4-pdf-workloads.spec.ts` (Workload A contract drafting entry) |
| #20 | Enhanced `pdf-split` ("Split every N pages") | `tier1-pdf-studio.spec.ts` (5-page PDF every 2 pages → 3 chunks `[2, 2, 1]` pages) | `tier2-pdf-boundaries.spec.ts` (`N > pageCount` graceful chunking + Arabic-Indic range `١-٣`) | — | `tier4-pdf-workloads.spec.ts` (Workload C report splitting) |
| #21 | Pipeline Integration Across All 12 Existing PDF Tools | `tier1-suite2-pdf-data.spec.ts` (existing PDF tools regression) | `tier2-boundaries-negative.spec.ts` (corrupt PDF on merge/split) | `tier3-pdf-pipeline.spec.ts` (`pdf-merge` → `pdf-page-num` → `pdf-sign` → `pdf-compress` → `pdf-protect` → `pdf-unlock`) | `tier4-pdf-workloads.spec.ts` (multi-tool chains) |
| #22 | Preserved Ri88 Portal, Suites 1–5, SEO, PWA, AdSense & `admin.ri88.org` | `tier1-portal-seo-admin.spec.ts`, `tier1-suite{1..5}-*.spec.ts` | `tier2-boundaries-negative.spec.ts` | `tier3-cross-feature.spec.ts` | `tier4-workloads-catalog.spec.ts` (Workloads 1–5, 144 slugs) + `tier5-adversarial.spec.ts` |

---

## 3. Test Architecture & Runtime

- **Runtime**: Node `v22.23.5`, `@playwright/test@^1.66.1`, preinstalled Chromium `159.0.8154.6` (`/opt/ms-playwright/chromium-1255/chrome-linux64/chrome`, resolved automatically via `fs.existsSync` fallback chain in `playwright.config.ts`).
- **Vitest Isolation**: `vitest.config.ts` excludes `tests/e2e/**`; `playwright.config.ts` restricts discovery to `testDir: './tests/e2e'` and `testMatch: /.*\.spec\.ts/`.
- **Local Server Harness (`tests/e2e/helpers/local-server.mjs`)**:
  - Starts `tests/e2e/helpers/mock-admin-hub.mjs` on `127.0.0.1:<E2E_MOCK_PORT>` (default `3189`).
  - Spawns `./node_modules/.bin/next start -H 127.0.0.1 -p <E2E_PORT>` (default `3188`) with isolated local mock URLs (`RI88_CONTROL_STATE_URL`, `RI88_OWNER_VERIFY_URL`, `RI88_{AI,MKT,CX,BUILD,DESIGN}_URL`, `RI88_CONTROL_CACHE_MS=0`).
  - Runs with `workers: 1` (`fullyParallel: false`) so admin maintenance-mode state transitions never race with parallel tests, and tears down cleanly on `SIGINT`/`SIGTERM`.
- **Per-Test Timeouts**: Default `playwright.config.ts` timeout is `45s` (`expect: 10s`, `action: 15s`); heavy client-side PDF tests (`pdf-ocr`, 6-tool `tier3-pdf-pipeline.spec.ts`, `tier4-pdf-workloads.spec.ts`, and Workload 5 `tier4-workloads-catalog.spec.ts`) declare `test.setTimeout(120_000)` with explicit per-download timeouts.

### Exact CLI Commands (Run from `/home/antigravity/iRayyankoo/Ri88`)

```bash
# 1. List & validate all E2E tests (no server required — expected: 110 tests in 14 files)
npx playwright test --list --config=playwright.config.ts

# 2. Lint E2E suite
npx eslint tests/e2e/

# 3. Run full E2E suite (auto-starts local mock-admin-hub + next start on 127.0.0.1:3188)
npx playwright test --config=playwright.config.ts

# 4. Run PDF Studio specs by tier (sequential Tiers 1 -> 2 -> 3 -> 4)
npx playwright test --config=playwright.config.ts tests/e2e/tier1-pdf-studio.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier2-pdf-boundaries.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier3-pdf-pipeline.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier4-pdf-workloads.spec.ts

# 5. Run all Tiers 1–4 across entire portal
npx playwright test --config=playwright.config.ts tests/e2e/tier1-*.spec.ts tests/e2e/tier2-*.spec.ts tests/e2e/tier3-*.spec.ts tests/e2e/tier4-*.spec.ts

# 6. Run against custom local port
E2E_PORT=3288 E2E_MOCK_PORT=3289 npx playwright test --config=playwright.config.ts
```

---

## 4. Tier 4 Real-World Workloads

### 4.1 PDF Studio Workloads (`tests/e2e/tier4-pdf-workloads.spec.ts`)
1. **Workload A — Legal Arabic Contract Lifecycle**: Draft Arabic contract in `md-html-to-pdf` → Pipeline to `pdf-header-footer` → Pipeline to `pdf-annotate` (Hijri date + checkmark) → Pipeline to `pdf-sign` (Arabic signature) → Pipeline to `pdf-protect` (AES-256 `"LegalContract#2026"`) → verify final downloaded PDF is genuinely AES-256 encrypted and decryptable only with the correct password.
2. **Workload B — Confidential HR Dossier Sanitization**: Redact `"CONFIDENTIAL_SECRET_9942"` via `pdf-redact` (True Raster Redaction) → Pipeline to `pdf-metadata` (full Info + XMP scrub) → verify 0% extractable secret text and zero surviving Author/Title/Creator/Producer/timestamps/XMP metadata.
3. **Workload C — Academic Multi-Page Arabic Report Distribution**: Split 5-page report every 2 pages via enhanced `pdf-split` (`[2, 2, 1]` ZIP chunks) → arrange 4-page handout onto 1 A4 RTL sheet via `pdf-nup` → export Dual-Mode `.docx` via `pdf-to-word` (verifying `<w:bidi/>`+`<w:rtl/>` in Editable RTL mode and `word/media/` images in Layout-Preserved mode).

### 4.2 Portal & Catalog Workloads (`tests/e2e/tier4-workloads-catalog.spec.ts`)
1. **Workload 1 — Saudi Freelancer / SME End-to-End Billing Flow** (`vat-calc`, `saudi-zatca-qr`, `prod-inv`, `saudi-tafqeet`, `prod-iban`).
2. **Workload 2 — Digital Marketer Arabic Campaign Launch** (`cleaner`, `text-readtime`, `utm`, `prod-wa-link`, `dev-meta`).
3. **Workload 3 — Developer Daily Debugging Session** (`dev-json`, `dev-json-csv`, `dev-jwt`, `dev-regex`, `dev-hash`, `dev-cron`).
4. **Workload 4 — Mobile Visitor (`390×844`) Discovery Journey** (`/`, `/tools`, `vat-calc`, `/about`, `/privacy`, `/terms`).
5. **Workload 5 — Exhaustive 144-Tool Catalog Zero-Mock Sweep**: Verifies all **144** surviving slugs (including all **25** PDF tools) appear in `/sitemap.xml` (`150` total URLs including `/tools/pdf`), fetches every single `/tools/<slug>` route asserting HTTP `200`, workspace landmark, `SoftwareApplication` + `FAQPage` JSON-LD, zero fallback errors, and zero deprecated domain links, then browser-renders 1 live tool from every one of the **15 categories**.

---

## 5. Coverage Thresholds & Certification Gates

| Gate Metric | Mandatory Floor |
|---|---|
| `PROJECT.md` PDF Studio Features (#1–#21) + Preserved Portal (#22) | **100% mapped across Tiers 1–4** |
| Total Automated E2E Tests | **110 tests across 14 spec files** (Tiers 1–4: **98 tests** [`67` Tier 1, `17` Tier 2, `6` Tier 3, `8` Tier 4]; Tier 5 preserved: **12 tests**) |
| PDF Studio Dedicated E2E Tests | **31 new tests across 4 spec files** (Tier 1: `15`, Tier 2: `10`, Tier 3: `3`, Tier 4: `3`) |
| Surviving Catalog Route Sweep | **144/144 tools** (25 PDF tools) verified HTTP `200` + JSON-LD + workspace |
| Sitemap Canonical URL Coverage | **150 URLs** (`6` static routes incl. `/tools/pdf` + `144` tool routes) |
| Purged Mock Slug Rejection | **12/12 purged/unknown slugs** (incl. `'pdf-extract-imgs'`, excl. restored `'pdf-protect'`/`'pdf-unlock'`) verified HTTP `404` |
| Live External Network Egress (`*.ri88.org`, CDNs) | **0 requests** (enforced automatically in every test) |
| Browser Console Errors / Page Errors / HTTP 5xx | **0** (except intentional Maintenance Mode `503` test) |
| Mobile (`375×812` & `390×844`) & Desktop (`1440×900`) Horizontal Overflow | **0 px** (`scrollWidth <= clientWidth + 2`) |
| TypeScript & ESLint Cleanliness (`tests/e2e/**`) | `0` TypeScript errors (`strict: true`), `npx eslint tests/e2e/` exit `0` |
| Skipped / Stubbed / Vacuous Tests (`test.skip` / `test.fixme`) | **0** |
