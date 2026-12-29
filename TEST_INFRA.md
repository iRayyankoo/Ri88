# Test Infrastructure — Ri88 Arabic RTL Tools Portal (`www.ri88.org`)

## 1. Test Philosophy & Non-Negotiable Safety Rails

This E2E test suite follows an **opaque-box, requirement-driven** testing architecture aligned with `ORIGINAL_REQUEST.md` (`Follow-up — 2026-12-28T21:36:52Z`) and `PROJECT.md`:

1. **Strictly Local Execution (`127.0.0.1` ONLY — Zero Live Domain Traffic):**
   - Playwright **NEVER** connects to live `*.ri88.org` domains (or any external internet host).
   - **Triple-layer isolation**:
     1. `playwright.config.ts` validates `E2E_BASE_URL` / `E2E_PORT` (default `3188`, `http:`/`https:` protocol enforced) and throws immediately if the hostname is not `127.0.0.1` or `localhost`.
     2. Chromium launches with `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost` (OS/DNS-level block against every external host).
     3. `tests/e2e/helpers/test-base.ts` attaches an automatic (`{ auto: true }`) `page.context().route('**/*', ...)` firewall that:
        - Allows `127.0.0.1`, `localhost`, `data:`, `blob:`, `about:`.
        - Fulfills `https://pagead2.googlesyndication.com/**` and `https://googleads.g.doubleclick.net/**` with `HTTP 204` so raw HTML AdSense tags (`ca-pub-3947693179011741`) produce zero console errors and zero live traffic.
        - Fulfills `https://fonts.googleapis.com/**` and `https://fonts.gstatic.com/**` with `200 text/css` (empty) so offline runs have zero console errors.
        - **Aborts and hard-fails** any other external request in `afterEach`.
   - **Server-side egress isolation**: `tests/e2e/helpers/local-server.mjs` boots a local mock server (`tests/e2e/helpers/mock-admin-hub.mjs` on `127.0.0.1:<E2E_MOCK_PORT>`) and injects `RI88_CONTROL_STATE_URL`, `RI88_OWNER_VERIFY_URL`, `RI88_CONTROL_CACHE_MS=0`, `RI88_SESSION_SECRET`, `RI88_{AI,MKT,CX,BUILD,DESIGN}_URL`, and `AUTH_SECRET` into `next start -H 127.0.0.1 -p <E2E_PORT>`, eliminating 100% of server-side egress to live `*.ri88.org`.
2. **Pure Opaque-Box Discipline & Resilient Selectors:**
   - Zero imports from `src/` anywhere under `tests/e2e/`. Synthetic PDFs (`pdf-lib`), multi-quadrant RGBA PNGs (`zlib` + CRC32), Arabic `.xlsx` workbooks (`xlsx`), ZATCA TLV spec decoding, UTF-8 JWT minting, and HMAC-SHA256 owner cookies are constructed independently in `tests/e2e/helpers/fixtures.ts`.
   - Selectors target ARIA roles, labels, placeholders, headings, semantic HTML (`<details>`, `script[type="application/ld+json"]`, `section[aria-label="مساحة عمل الأداة"]`, `section#platforms`, `article[data-platform-card]`, `a[href=...]`) — never brittle Tailwind utility classes.
3. **Zero Cheating / Zero Silent Failures:**
   - Zero `test.skip`, zero `test.fixme`, zero tautological assertions.
   - Automatic fixture fails every test on any uncaught `pageerror`, `console.error`, unexpected external request, or HTTP `>= 500` response (except explicit `guard.allowServer503 = true` during the Maintenance Mode `503` verification test).

---

## 2. Complete Feature Inventory Mapping (`PROJECT.md` Features #1–#28 → Tiers 1–4)

| Feature # | `PROJECT.md` Feature | Tier 1 (Core Functional) | Tier 2 (Negative / Boundary / Security) | Tier 3 (Cross-Feature / Persistence) | Tier 4 (Real-World Workloads & Sweep) |
|---|---|---|---|---|---|
| #1 | Zero-Mock Catalog Purge | `tier1-portal-seo-admin.spec.ts` (sitemap 136 URLs) | `tier2-boundaries-negative.spec.ts` (13 purged/unknown slugs → `404`) | — | `tier4-workloads-catalog.spec.ts` (Workload 5: 131-slug sweep) |
| #2 | Catalog Integrity & IconMap Fix | `tier1-portal-seo-admin.spec.ts` (17 category tabs) | `tier2-boundaries-negative.spec.ts` (unknown slug `404`) | — | `tier4-workloads-catalog.spec.ts` (Workload 5: 15-category browser render) |
| #3 | Public `/tools` Directory Route | `tier1-portal-seo-admin.spec.ts` (Alef/Tashkeel/Tatweel search, 15 categories) | `tier2-boundaries-negative.spec.ts` (`390×844` & `1440×900` zero overflow) | `tier3-cross-feature.spec.ts` (search → open → favorite → reload) | `tier4-workloads-catalog.spec.ts` (Workload 4 mobile discovery) |
| #4 | Dedicated `/tools/[slug]` Workspace & JSON-LD | `tier1-portal-seo-admin.spec.ts` (workspace, guide, FAQ `<details>`, 3 JSON-LD schemas, favorite, copy-link, related) | `tier2-boundaries-negative.spec.ts` (404 + XSS + overflow) | `tier3-cross-feature.spec.ts` (copy-link & related-tools chain) | `tier4-workloads-catalog.spec.ts` (Workload 5: 131 pages JSON-LD + workspace check) |
| #5 | Legacy `308` Redirects & Header Hygiene | `tier1-portal-seo-admin.spec.ts` (`/pro/tools`, `/pro/tools/saudi-eos`, `/?tool=saudi-eos` → `308`) | — | `tier3-cross-feature.spec.ts` (browser redirect landing & `?tool=` cleanup) | — |
| #6 | Dynamic `sitemap.xml` & `robots.txt` | `tier1-portal-seo-admin.spec.ts` (136 canonical `https://www.ri88.org` URLs, robots disallow rules) | — | — | `tier4-workloads-catalog.spec.ts` (Workload 5 verifies all 131 slugs in sitemap) |
| #7 | Local Favorites & Recently Used Store | `tier1-portal-seo-admin.spec.ts` (favorite toggle `aria-pressed`) | — | `tier3-cross-feature.spec.ts` (`ri88_favorites` & `ri88_recent_tools_v1` across `/tools` & `/` + reload) | — |
| #8 | Shared Client Dependencies & Local PDF.js | `tier1-suite2-pdf-data.spec.ts` & `tier1-suite3-images-design.spec.ts` (zero external CDN requests) | `tier2-boundaries-negative.spec.ts` (corrupt PDF resilience) | — | `tier4-workloads-catalog.spec.ts` (zero external egress across all workloads) |
| #9 | Suite 1 — Saudi EOS (`saudi-eos`) | `tier1-suite1-saudi.spec.ts` (Art. 84 Termination & Art. 85 Resignation) | `tier2-boundaries-negative.spec.ts` (zero/negative/empty `NaN` sweep) | `tier3-cross-feature.spec.ts` (Command Palette & `/?tool=saudi-eos` navigation) | — |
| #10 | Suite 1 — Zakat & VAT 15% (`vat-calc`, `zakat`, `fin-gold-zakat`) | `tier1-suite1-saudi.spec.ts` (Add/Extract 15% VAT, 2.5% Zakat, 85g Gold Nisab) | `tier2-boundaries-negative.spec.ts` (zero/negative/empty `NaN` sweep) | `tier3-cross-feature.spec.ts` (`/pro/tools/vat-calc` redirect) | `tier4-workloads-catalog.spec.ts` (Workload 1 & Workload 4) |
| #11 | Suite 1 — ZATCA TLV QR (`saudi-zatca-qr`) | `tier1-suite1-saudi.spec.ts` (UTF-8 TLV spec decode + local QR + Verify round-trip) | `tier2-boundaries-negative.spec.ts` (short VAT, garbage Base64, XSS, Light/Dark contrast) | `tier3-cross-feature.spec.ts` (Search → Favorite persistence) | `tier4-workloads-catalog.spec.ts` (Workload 1) |
| #12 | Suite 1 — Hijri Umm al-Qura (`hijri`) | `tier1-suite1-saudi.spec.ts` (`2024-06-16` ↔ 10 Dhu al-Hijjah 1445 bidirectional round-trip) | — | — | `tier4-workloads-catalog.spec.ts` (Workload 5 category sample) |
| #13 | Suite 1 — Arabic Invoice (`prod-inv`), `saudi-tafqeet`, `prod-iban` | `tier1-suite1-saudi.spec.ts` (Invoice/Quote + QR, Tafqeet 1250, Mod-97 IBAN + SAMA) | `tier2-boundaries-negative.spec.ts` (bad Mod-97/length/non-SA IBAN, XSS on `prod-inv`) | — | `tier4-workloads-catalog.spec.ts` (Workload 1) |
| #14 | Suite 2 — 100% Local PDF Tools | `tier1-suite2-pdf-data.spec.ts` (`pdf-merge`, `pdf-split`, `pdf-compress`, `pdf-watermark` Arabic RTL, `pdf-rotate` 90°, `img-to-pdf` PNG→PDF) | `tier2-boundaries-negative.spec.ts` (corrupt PDF upload resilience, overflow check) | — | `tier4-workloads-catalog.spec.ts` (Workload 5 category sample) |
| #15 | Suite 2 — Excel/CSV ↔ JSON (`dev-json-csv`) | `tier1-suite2-pdf-data.spec.ts` (Arabic CSV & 2-sheet `.xlsx` ↔ JSON + UTF-8 BOM CSV) | — | — | `tier4-workloads-catalog.spec.ts` (Workload 3) |
| #16 | Kept M2 Category Polish | — | `tier2-boundaries-negative.spec.ts` (zero-NaN sweep) | — | `tier4-workloads-catalog.spec.ts` (Workload 5: all 69 M2 slugs + `bus-margin`, `health-bmi`, `edu-gpa`, `game-dice` live browser check) |
| #17 | Suite 3 — Image Compressor & WebP (`img-compress`, `img-webp`) | `tier1-suite3-images-design.spec.ts` (synthetic RGBA PNG compress & `.webp` conversion) | — | — | `tier4-workloads-catalog.spec.ts` (Workload 5 category sample) |
| #18 | Suite 3 — Social Cropper (`img-social`, `img-crop`) | `tier1-suite3-images-design.spec.ts` (Snapchat/Story preset & Canvas crop) | — | — | — |
| #19 | Suite 3 — Local QR & Barcode (`qr`) | `tier1-suite3-images-design.spec.ts` (local QR + SVG download + Barcode, zero external APIs) | `tier2-boundaries-negative.spec.ts` (XSS injection) | — | `tier4-workloads-catalog.spec.ts` (Workload 5 category sample) |
| #20 | Suite 3 — Color, Palette & Contrast (`design-contrast`, `dev-colors`, `design-palette`) | `tier1-suite3-images-design.spec.ts` (WCAG 21:1/1.26:1, HEX↔RGB↔HSL, 4-quadrant Canvas palette zero `#100`) | — | — | `tier4-workloads-catalog.spec.ts` (Workload 5 category sample) |
| #21 | Suite 4 — Arabic Cleaner, Diacritics & Counter (`cleaner`, `text-dia`, `text-readtime`) | `tier1-suite4-text-seo.spec.ts` (spaces/lines/Tashkeel, 20-word counter & reading time) | `tier2-boundaries-negative.spec.ts` (XSS on `cleaner` & `text-dia`) | `tier3-cross-feature.spec.ts` (Command Palette Tashkeel search → `text-dia`) | `tier4-workloads-catalog.spec.ts` (Workload 2) |
| #22 | Suite 4 — Marketing, SEO & Diff (`utm`, `prod-wa-link`, `dev-meta`, `dev-diff`) | `tier1-suite4-text-seo.spec.ts` (UTM URL validation, `05→9665` `wa.me`, OG/X tags, LCS Arabic diff) | `tier2-boundaries-negative.spec.ts` (XSS on `utm`, `dev-meta`, `dev-diff`) | — | `tier4-workloads-catalog.spec.ts` (Workload 2) |
| #23 | Suite 5 — Developer Utilities (`dev-json`, `dev-sql`, `dev-regex`, `dev-jwt`, `password`, `dev-hash`, `dev-base64`, `dev-url`, `dev-cron`) | `tier1-suite5-developer.spec.ts` (all 9 flagship developer utilities verified) | `tier2-boundaries-negative.spec.ts` (invalid JSON/Regex/ReDoS `a*` < 2s/JWT/Base64/URL + XSS) | `tier3-cross-feature.spec.ts` (Recent Tools recording on `dev-json`) | `tier4-workloads-catalog.spec.ts` (Workload 3) |
| #24 | Kept M3 Category Polish | — | — | — | `tier4-workloads-catalog.spec.ts` (Workload 5: all 62 M3 slugs + `media-rec` browser check) |
| #25 | Golden Master Homepage & Tools Shell | `tier1-portal-seo-admin.spec.ts` (RTL, zero Login/Pricing/PRO nav, `Ri88LiveHub` below tools) | `tier2-boundaries-negative.spec.ts` (`390×844` non-overlapping header buttons, zero overflow, contrast) | `tier3-cross-feature.spec.ts` (`Ctrl+K` Command Palette + cross-route theme sync) | `tier4-workloads-catalog.spec.ts` (Workload 4 mobile discovery) |
| #26 | Installable Root PWA | `tier1-portal-seo-admin.spec.ts` (`/manifest.webmanifest` ar/rtl/standalone + clean `/sw.js` + preserved `/ri88-app/`) | — | — | — |
| #27 | AdSense & Arabic Policy Pages | `tier1-portal-seo-admin.spec.ts` (`/ads.txt`, raw HTML AdSense `<meta>`+`<script>`, `/about`, `/privacy`, `/terms`, `/privacy.html`) | — | `tier3-cross-feature.spec.ts` (theme sync on `/about`) | `tier4-workloads-catalog.spec.ts` (Workload 4 mobile policy overflow check) |
| #28 | Preserve 100% `admin.ri88.org` Integrations | `tier1-portal-seo-admin.spec.ts` (`/api/ri88-{health,control,hub}`, `Ri88LiveHub` Light/Dark accents, logos & live portal card visibility/name overrides, `Ri88ControlBanner` + dismiss, Maintenance `503` + `Retry-After` + Owner Bypass pill, `ThemeProvider` cookie sync) | — | `tier3-cross-feature.spec.ts` (cross-route theme cookie persistence) | `tier4-workloads-catalog.spec.ts` (Workload 4 `Ri88LiveHub` mobile check) |

---

## 3. Test Architecture & Runtime

- **Runtime**: Node `v22.23.5`, `@playwright/test@^1.66.1`, preinstalled Chromium `159.0.8154.6` (`/opt/ms-playwright/chromium-1255/chrome-linux64/chrome`, resolved automatically via `fs.existsSync` fallback chain in `playwright.config.ts`).
- **Vitest Isolation**: `vitest.config.ts` already excludes `tests/e2e/**`; `playwright.config.ts` restricts discovery to `testDir: './tests/e2e'` and `testMatch: /.*\.spec\.ts/`.
- **Local Server Harness (`tests/e2e/helpers/local-server.mjs`)**:
  - Starts `tests/e2e/helpers/mock-admin-hub.mjs` on `127.0.0.1:<E2E_MOCK_PORT>` (default `3189`).
  - Spawns `./node_modules/.bin/next start -H 127.0.0.1 -p <E2E_PORT>` (default `3188`) with:
    ```text
    RI88_CONTROL_STATE_URL=http://127.0.0.1:3189/api/ri88-control/public.json
    RI88_OWNER_VERIFY_URL=http://127.0.0.1:3189/api/ri88-control/verify-owner
    RI88_CONTROL_CACHE_MS=0
    RI88_SESSION_SECRET=ri88-local-e2e-session-secret-0123456789abcdef
    RI88_AI_URL=http://127.0.0.1:3189/hub/ai
    RI88_MKT_URL=http://127.0.0.1:3189/hub/marketing
    RI88_CX_URL=http://127.0.0.1:3189/hub/cx
    RI88_BUILD_URL=http://127.0.0.1:3189/hub/build
    RI88_DESIGN_URL=http://127.0.0.1:3189/hub/design
    AUTH_SECRET=ri88-local-e2e-auth-secret-0123456789abcdef
    ```
  - Runs with `workers: 1` (`fullyParallel: false`) so admin maintenance-mode state transitions never race with parallel tests, and tears down both processes cleanly on `SIGINT`/`SIGTERM`.

### Exact CLI Commands (Run from `/home/antigravity/iRayyankoo/Ri88`)

```bash
# 1. List & validate all E2E tests (no server required)
npx playwright test --list --config=playwright.config.ts

# 2. Run full 4-tier E2E suite (auto-starts local mock-admin-hub + next start on 127.0.0.1:3188)
npx playwright test --config=playwright.config.ts

# 3. Run individual tiers
npx playwright test --config=playwright.config.ts tests/e2e/tier1-*.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier2-boundaries-negative.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier3-cross-feature.spec.ts
npx playwright test --config=playwright.config.ts tests/e2e/tier4-workloads-catalog.spec.ts

# 4. Run against custom local port or pre-started local server
E2E_PORT=3288 E2E_MOCK_PORT=3289 npx playwright test --config=playwright.config.ts
```

---

## 4. Tier 4 Real-World Workloads (`tests/e2e/tier4-workloads-catalog.spec.ts`)

1. **Workload 1 — Saudi Freelancer / SME End-to-End Billing Flow:** Calculate 15% VAT (`vat-calc`) → generate ZATCA Phase 1 UTF-8 TLV QR (`saudi-zatca-qr`) → build Arabic Tax Invoice (`prod-inv`) → generate Tafqeet wording (`saudi-tafqeet`) → verify beneficiary Saudi IBAN (`prod-iban`).
2. **Workload 2 — Digital Marketer Arabic Campaign Launch:** Clean campaign text (`cleaner`) → verify word count & reading time (`text-readtime`) → build UTM URL (`utm`) → normalize Saudi WhatsApp `wa.me` link (`prod-wa-link`) → verify Google/OpenGraph/X meta preview (`dev-meta`).
3. **Workload 3 — Developer Daily Debugging Session:** Format JSON (`dev-json`) → convert Arabic CSV to JSON (`dev-json-csv`) → decode UTF-8 Arabic JWT (`dev-jwt`) → test Saudi phone regex (`dev-regex`) → verify NIST SHA-256 hash (`dev-hash`) & Cron preset (`dev-cron`).
4. **Workload 4 — Mobile Visitor (`390×844`) Discovery Journey:** Browse `/` in Light & Dark modes → verify `Ri88LiveHub` & zero horizontal overflow → filter `/tools` → use `vat-calc` → inspect `/about`, `/privacy`, `/terms` with zero overflow and zero external calls.
5. **Workload 5 — Exhaustive 131-Tool Catalog Zero-Mock Sweep:** Verify all **131** surviving slugs appear in `/sitemap.xml`, fetch EVERY SINGLE ONE of the 131 `/tools/<slug>` routes asserting HTTP `200`, workspace landmark, `SoftwareApplication` + `FAQPage` JSON-LD, zero fallback errors, and zero deprecated domain links, then browser-render 1 live tool from every one of the **15 categories / 14 modules**.

---

## 5. Coverage Thresholds & Certification Gates

| Gate Metric | Mandatory Floor |
|---|---|
| `PROJECT.md` Features #1–#28 E2E Coverage | **100% (28/28 features mapped)** |
| Total Automated E2E Tests (Tiers 1–4) | **67 tests across 9 spec files** (Tier 1: 52, Tier 2: 7, Tier 3: 3, Tier 4: 5) |
| Surviving Catalog Route Sweep | **131/131 tools** verified HTTP `200` + JSON-LD + workspace |
| Purged Mock Slug Rejection | **13/13 representative purged/unknown slugs** verified HTTP `404` |
| Live External Network Egress (`*.ri88.org`, CDNs) | **0 requests** (enforced automatically in every test) |
| Browser Console Errors / Page Errors / HTTP 5xx | **0** (except intentional Maintenance Mode `503` test) |
| Mobile (`390×844`) & Desktop (`1440×900`) Horizontal Overflow | **0 px** (`scrollWidth <= clientWidth + 2`) |
| TypeScript & Vitest Cleanliness | `npx tsc --noEmit` exit `0`, `npm test` exit `0` |
| Skipped / Stubbed Tests (`test.skip` / `test.fixme`) | **0** |
