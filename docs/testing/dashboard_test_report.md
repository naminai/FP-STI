# SPTI Dashboard Verification & QA Test Report

**Target Worktree:** `FP-STI-performance-redesign` (`feature/surabaya-performance-intelligence`, base `fe7ffad`)  
**Browser Engine:** Microsoft Edge (Headless via Python Playwright, `channel="msedge"`)  
**Preview Server:** `vite preview --host 127.0.0.1 --port 4175` (terminated cleanly after test execution)  
**Overall Verdict:** **PASS (44/44 automated & visual checks passed, 0 failures, 0 console/page errors)**

---

## 1. Executive Summary

| Verification Category | Checks Run | Passed | Failed | Notes |
| --- | :---: | :---: | :---: | --- |
| Data Validation & SHA-256 Parity | 9 | 9 | 0 | `validate_spti_data.py` exit `0`; 4/4 `public/data/` vs `data/processed/` SHA-256 match; all KPI figures verified |
| Production Build (`vite build`) | 2 | 2 | 0 | Exit `0` (`5187 modules transformed` in `13.37s`); 9 lazy secondary page chunks verified |
| Desktop Page Render Audit (`1920x1080`) | 10 | 10 | 0 | `0` console errors, `0` page errors, `0` `NaN`/`undefined` strings, non-empty charts/maps/tables |
| Interactive Flows (Filters, Scenario, Explorer, Map) | 4 | 4 | 0 | Global filters, CAPEX/fleet simulator + CSV export, Explorer search/sort/pagination/CSV, Leaflet 31-kecamatan + 600m buffer |
| Responsive Overflow (`scrollWidth - clientWidth`) | 14 | 14 | 0 | `0px` overflow across 4 viewports on Executive Overview + all 10 pages at `390x844` |
| Hygiene & Repository Guardrail Audit | 5 | 5 | 0 | `0` em-dashes (`\u2014`), `0` `lucide-react` imports, `0` secret hits; `FP-STI` and `FP-STI-dashboard-redesign` untouched |
| **Total** | **44** | **44** | **0** | **All acceptance criteria satisfied** |

---

## 2. Data Validation & SHA-256 Parity

### 2.1 Validation Script
- Command: `python scripts/validate_spti_data.py`
- Exit Code: `0`
- Output:
  `SPTI VALIDATION PASSED: 0 errors across 8 assumption CSVs, 5 estimated CSVs, 31 Surabaya kecamatan (3,003,860 pop), 765+47 stop assets, 191 vehicles (Rp168,050,000,000), 438 op/fin rows, 6m holdout+forecast, and byte-for-byte public/data parity.`

### 2.2 SHA-256 Parity (`dashboard/public/data/` vs `data/processed/`)

| Artifact | SHA-256 Digest | Parity |
| --- | --- | :---: |
| `spti_dashboard_data.json` | `5A5EC04FD44636F85F947FEDE547B906128C9B283E55BF05266CCAC4D88C9279` | PASS (Exact Match) |
| `surabaya_boundaries.geojson` | `3FB4E2DA44BC0930A2CC4E04E5425F5B18052BF8977377457724DBD4ED4283F7` | PASS (Exact Match) |
| `surabaya_stops_assets.geojson` | `5CA6FD560A71B6AB3632221AF84CEF6A7F24A1B73915DB4CDFDB7079218346FD` | PASS (Exact Match) |
| `surabaya_routes.geojson` | `9B00384605AF9B0AFAD07967619630EBF21B47E1C195755D0001953390AAD1BF` | PASS (Exact Match) |

### 2.3 Core Dataset Figure Verification (`spti_dashboard_data.json`)
- **Geographic Scope:** Strictly `31` Kota Surabaya kecamatan, total population `3,003,860`, total area `334.50 km2` (`8,980.15` pop/km2).
- **Fleet & Valuation (Base Scenario):** `191` vehicles (`65` Suroboyo Bus + `126` WiraWiri), vehicle replacement value `Rp168,050,000,000` (`Rp168.05B`), vehicle annual straight-line depreciation `Rp16,273,125,000/yr`. Grand total ecosystem (rolling stock + support equipment `Rp2.29B` + Surabaya halte infrastructure `Rp18.30B`) = `Rp188,642,000,000` (`Rp17,868,285,000/yr` depreciation).
- **Stop Infrastructure:** `765` deduplicated Surabaya stop sites (`1,038` raw OSM points merged at `35m` radius: `18` Premium, `183` Standar, `564` Sederhana), plus context-only `10` KAI railway stations and `37` Trans Jatim stops.
- **Latest Actual Ridership (`2026-11`):** `579,766` Suroboyo Bus + `252,681` WiraWiri Suroboyo = `832,447` total boardings (`ACTUAL`).

---

## 3. Production Build & Chunk Verification

- Command: `cd dashboard; npm run build`
- Exit Code: `0` (`5187 modules transformed`, built in `13.37s`)

| Asset / Chunk | Raw Size | Gzip Size | Role |
| --- | ---: | ---: | --- |
| `dist/index.html` | `1.21 kB` | `0.66 kB` | Entry HTML |
| `dist/assets/index-D7cl6gr6.css` | `46.46 kB` | `12.73 kB` | Compiled Tailwind + Leaflet CSS |
| `dist/assets/index-BLMvZTVO.js` | `717.84 kB` | `197.43 kB` | Core shell, Recharts, Executive Overview |
| `dist/assets/GeospatialPage-Dg5rote8.js` | `182.83 kB` | `52.36 kB` | Lazy chunk (Page 2, includes Leaflet) |
| `dist/assets/MethodologyPage-Q61zFUcL.js` | `46.33 kB` | `12.41 kB` | Lazy chunk (Page 10) |
| `dist/assets/ScenarioAnalysisPage-863jEjlE.js` | `43.90 kB` | `13.03 kB` | Lazy chunk (Page 8) |
| `dist/assets/OperationalPerformancePage-BTSH2yvP.js` | `34.58 kB` | `9.04 kB` | Lazy chunk (Page 4) |
| `dist/assets/FinancialPerformancePage-bjppmtyc.js` | `32.53 kB` | `7.95 kB` | Lazy chunk (Page 5) |
| `dist/assets/RidershipAnalyticsPage-DosAPK0g.js` | `28.48 kB` | `7.73 kB` | Lazy chunk (Page 3) |
| `dist/assets/ForecastingPage-DwbW7CNv.js` | `27.17 kB` | `6.84 kB` | Lazy chunk (Page 7) |
| `dist/assets/AssetManagementPage-AqocQ5-Q.js` | `21.82 kB` | `6.18 kB` | Lazy chunk (Page 6) |
| `dist/assets/DataExplorerPage-BZJhpaL8.js` | `20.65 kB` | `6.57 kB` | Lazy chunk (Page 9) |

All 9 secondary pages are confirmed code-split into separate lazy chunks. Note that Vite logs the standard `> 500 kB` bundle size advisory for `index-BLMvZTVO.js` (`197.43 kB` gzip) because Recharts is bundled into the primary entry for `ExecutiveOverviewPage`.

---

## 4. Playwright Functional & Visual Test Results

### 4.1 All 10 Pages Render Audit (`1920x1080` Desktop)

| # | Sidebar Page | Rendered H1 | Recharts | Tables (Rows) | Leaflet Maps | Console Errors | Page Errors | `NaN`/`undefined` | Status |
| :---: | --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | Executive Overview | Executive Overview | 7 | 1 (3) | 0 | 0 | 0 | 0 | PASS |
| 2 | Geospatial Intelligence | Geospatial Intelligence | 0 | 0 (0) | 1 | 0 | 0 | 0 | PASS |
| 3 | Ridership Analytics | Ridership Analytics | 5 | 2 (26) | 0 | 0 | 0 | 0 | PASS |
| 4 | Operational Performance | Operational Performance | 6 | 1 (2) | 0 | 0 | 0 | 0 | PASS |
| 5 | Financial Performance | Financial Performance | 5 | 2 (5) | 0 | 0 | 0 | 0 | PASS |
| 6 | Asset Management | Asset Management | 4 | 1 (11) | 0 | 0 | 0 | 0 | PASS |
| 7 | Forecasting | Forecasting & Anomaly Detection | 2 | 3 (27) | 0 | 0 | 0 | 0 | PASS |
| 8 | Scenario Analysis | Scenario Analysis | 1 | 2 (17) | 0 | 0 | 0 | 0 | PASS |
| 9 | Data Explorer | Data Explorer | 0 | 1 (15) | 0 | 0 | 0 | 0 | PASS |
| 10 | Data & Methodology | Data & Methodology | 0 | 3 (52) | 0 | 0 | 0 | 0 | PASS |

### 4.2 Interactive User Flows

| Flow | Steps Executed | Observed Outcome | Status |
| --- | --- | --- | :---: |
| **a) Global Filters** | Switched Estimation Scenario `Low` -> `High` -> `Base` on Financial Performance; switched Data Mode `Actual Only` -> `Actual + Estimated`; filtered Service `Suroboyo Bus` -> `Semua` on Executive Overview | Scenario toggles updated KPI/table amounts; `Actual Only` displayed topbar warning and masked estimated KPIs; `Suroboyo Bus` showed active filter chip `Layanan: Suroboyo Bus` and updated metrics before clean reset | PASS |
| **b) Scenario Analysis** | Read initial `+ Suroboyo Bus` (`0`); set input to `10`; verified KPIs; clicked `Reset Scenario`; clicked `Export CSV` | `Additional CAPEX` increased from `Rp0` and `New Fleet Inventory` updated from `191 unit` to `201 unit`; `Reset Scenario` restored `191 unit` and `0`; CSV downloaded (`spti_scenario_comparison_base.csv`) | PASS |
| **c) Data Explorer** | Switched to `Operational Model Bulanan`; searched `2026-11`; sorted first column header; clicked `Berikutnya` pagination; clicked `Ekspor CSV (UTF-8 BOM)` | Dataset loaded `438` rows; search narrowed to matching `2026-11` rows; sort indicator toggled; pagination advanced to `Hal 2 / ...`; CSV downloaded (`spti_operational_monthly_438_rows.csv`) | PASS |
| **d) Geospatial Intelligence** | Inspected Surabaya boundaries & layers; toggled `Buffer Euclidean` and changed radius slider to `600m`; selected district `35.78.28` | `32` dropdown options (`Semua 31 Kecamatan Surabaya` + `31` kecamatan), `49` Leaflet SVG paths + `1` canvas layer; buffer label updated to `Buffer Euclidean (600m)`; District Inspector updated priority/gap details | PASS |

---

## 5. Responsive Overflow & Visual Screenshot Verification

### 5.1 Viewport Overflow Matrix (`scrollWidth - clientWidth`)

| Scope | Viewport | `scrollWidth` (px) | `clientWidth` (px) | Overflow (px) | Screenshot | Status |
| --- | --- | ---: | ---: | ---: | --- | :---: |
| Executive Overview | Desktop (`1920x1080`) | 1920 | 1920 | 0 | `docs/dashboard/comparison/after/desktop_1920x1080.png` | PASS |
| Executive Overview | Laptop (`1366x768`) | 1366 | 1366 | 0 | `docs/dashboard/comparison/after/laptop_1366x768.png` | PASS |
| Executive Overview | Tablet (`768x1024`) | 768 | 768 | 0 | `docs/dashboard/comparison/after/tablet_768x1024.png` | PASS |
| Executive Overview | Mobile (`390x844`) | 390 | 390 | 0 | `docs/dashboard/comparison/after/mobile_390x844.png` | PASS |
| Financial Performance | Desktop (`1920x1080`) | 1920 | 1920 | 0 | `docs/dashboard/comparison/after/financial_1920x1080.png` | PASS |
| Asset Management | Desktop (`1920x1080`) | 1920 | 1920 | 0 | `docs/dashboard/comparison/after/asset_1920x1080.png` | PASS |
| Scenario Analysis | Desktop (`1920x1080`) | 1920 | 1920 | 0 | `docs/dashboard/comparison/after/scenario_1920x1080.png` | PASS |
| Geospatial Intelligence | Desktop (`1920x1080`) | 1920 | 1920 | 0 | `docs/dashboard/comparison/after/geospatial_1920x1080.png` | PASS |

### 5.2 All 10 Pages on Mobile (`390x844`)

| Page | `scrollWidth` | `clientWidth` | Overflow (px) | Status |
| --- | ---: | ---: | ---: | :---: |
| Executive Overview | 390 | 390 | 0 | PASS |
| Geospatial Intelligence | 390 | 390 | 0 | PASS |
| Ridership Analytics | 390 | 390 | 0 | PASS |
| Operational Performance | 390 | 390 | 0 | PASS |
| Financial Performance | 390 | 390 | 0 | PASS |
| Asset Management | 390 | 390 | 0 | PASS |
| Forecasting | 390 | 390 | 0 | PASS |
| Scenario Analysis | 390 | 390 | 0 | PASS |
| Data Explorer | 390 | 390 | 0 | PASS |
| Data & Methodology | 390 | 390 | 0 | PASS |

---

## 6. Hygiene & Repository Guardrail Audit

### 6.1 Code & Documentation Hygiene
- Scanned `53` product, script, notebook, and documentation files across `dashboard/src/`, `dashboard/api/`, `scripts/`, `docs/`, and `notebooks/FP_STI_CRISP_DM.ipynb` (prior to generating this report):
  - Em-dashes (`\u2014`): `0` occurrences
  - Legacy `lucide-react` imports: `0` occurrences
  - Hardcoded secrets (`ghp_`, `github_pat_`, `AIza`, `sk-`): `0` occurrences
- Post-creation audit of all `54` files (including `docs/testing/dashboard_test_report.md`): `0` em-dashes (`\u2014`), `0` `lucide-react` imports in code (`dashboard/src/`, `dashboard/api/`), `0` hardcoded secrets.

### 6.2 Isolation & Baseline Repository Guardrails
- `FP-STI` (main repository): Branch `main` at `fe7ffad`, `git status --short` is empty (clean), recovery tag `pre-performance-dashboard-redesign` is present.
- `FP-STI-dashboard-redesign`: Branch `feature/dashboard-redesign` at `134d27a`, `git status --short` is empty (clean).
- `FP-STI-performance-redesign`: Only the owned redesign files and QA outputs (`docs/testing/dashboard_test_report.md` and `docs/dashboard/comparison/after/*.png`) exist in the worktree.

---

## 7. Known Observations & Advisory Notes (Non-Blocking)

1. **Vite `index` Bundle Size Advisory (`717.84 kB` raw / `197.43 kB` gzip):** Secondary pages (`9/9`) are properly code-split into lazy chunks, while Recharts remains in the entry bundle because `ExecutiveOverviewPage` renders on first load. Future optimization can configure `manualChunks` in `vite.config.js` to separate `recharts` into its own cacheable vendor chunk.
2. **Playwright `full_page=True` Resize Interaction with Recharts Animation:** During automated screenshot capture, Playwright's `full_page=True` triggers Chromium `Emulation.setDeviceMetricsOverride`, which fires `ResponsiveContainer` resize handlers on `ExecutiveOverviewPage` and restarts Recharts' default animation mid-capture. Pre-sizing the viewport height before capture produces fully painted screenshots, and all 7 charts render cleanly in interactive browser sessions. Adding `isAnimationActive={false}` on `ExecutiveOverviewPage` charts is an optional future improvement for deterministic headless visual regression snapshots.


---

## Revision Verification Update (2026-12-15 13:17 WIB)

Verified post-revision on `feature/surabaya-performance-intelligence` after removing `Data Actual mode`, `ESTIMATED` badges, `Monthly Depreciation`, and `Est. Asset Replacement`, and applying APBD `2022-2027` (`Rp660 M` Ideal 2027), `180` active corridor units (`40` SB + `140` WW across `17` corridors), `Rp5.000/pax` fare revenue, and `BBM + Pemeliharaan` operating cost (`isAnimationActive={false}` across all charts):

- **Validation (`scripts/validate_spti_data.py`)**: Exit `0` (`10` assumption CSVs, `5` estimated CSVs, `31` Surabaya kecamatan, `765+47` stop assets, `180` active corridor units, `Rp5,000/pax` fare, `Fuel+Maint` OPEX, Budget `2022-2027`, 4/4 `public/data/` SHA-256 parity).
- **Production Build (`vite build`)**: Exit `0` (`5187` modules transformed, `4.81s`, entry `index-BnoeHh0N.js` `682.91 kB` + 9 lazy secondary page chunks).
- **Playwright E2E (`msedge` headless vs `vite preview`)**: `10/10` pages rendered with `0` console errors, `0` page errors, `0` broken `NaN`/`undefined` values (only intentional text phrase `nol NaN/Infinity` on `Data & Methodology`), `0px` horizontal overflow across `1920x1080`, `1366x768`, `768x1024`, and `390x844`.
- **Negative UI Assertions**: Verified `"Actual Only"`, `"Monthly Depreciation"`, `"Est. Asset Replacement"`, and `"ESTIMATED"` are absent from `Executive Overview`, `Financial Performance`, and `Asset Management` UI views.
- **Refreshed Screenshots**: Updated `desktop_1920x1080.png`, `financial_1920x1080.png`, `asset_1920x1080.png`, `scenario_1920x1080.png`, `geospatial_1920x1080.png`, `laptop_1366x768.png`, `tablet_768x1024.png`, and `mobile_390x844.png` under `docs/dashboard/comparison/after/`.


---

## Revision Round 2 Verification Update (2026-12-15 13:50 WIB)

Verified post-R2 on `feature/surabaya-performance-intelligence`:

- **Validation (`scripts/validate_spti_data.py`)**: Exit `0` (`765` stop assets = `18` Terminal + `77` Halte Standar Bershelter + `670` Bus Stop Sederhana; `18` Surabaya routes; `180` active corridor units; Base Fare `Rp5.000/pax`; `Operating Cost > Fare Revenue` on all `146` Base rows with `2026-11` OpCost `Rp9,92 M` vs Revenue `Rp4,16 M`, FBR `41,95%`; per-year Ideal Budget `[380M, 445M, 510M, 565M, 615M, 660M]`; `0` occurrences of `"Halte Premium"`, `"Trans Jatim"`, `"railway_station"`).
- **Production Build (`vite build`)**: Exit `0` (`5186` modules, `6.02s`, 9 active pages cleanly split).
- **Playwright Headless Edge (`9/9` active pages + `1920/1366/768/390` viewports)**: **PASS** (`0` console errors, `0` page errors, `0px` horizontal overflow). Confirmed `"Financial Performance"`, `"ACTUAL"`, `"DERIVED"`, `"ESTIMATED"`, `"Halte Premium"`, `"Trans Jatim"`, `"Stasiun"`, `"KAI"`, `"Data Limitation"`, `"OSM"`, `"Basis Sumber"`, `"Periode"`, `"Status Operasional"`, and `"Spesifikasi Teknis"` are absent from their scoped views.


---

## Revision Round 3 Verification Update (2026-12-15 14:25 WIB)

Verified post-R3 on `feature/surabaya-performance-intelligence`:

- **Validation (`scripts/validate_spti_data.py`)**: Exit `0` (`10` assumption CSVs, `5` estimated CSVs, `31` Surabaya kecamatan `3,003,860` pop, `765` stop assets = `18` Terminal / `77` Halte Standar Bershelter / `670` Bus Stop Sederhana, `18` Surabaya routes, `180` active corridor units `40` SB + `140` WW, Base Fare `Rp5,000/pax`, `OpCost > FareRev` on all `146` Base rows, rationalized yearly Ideal Budget `[120.62B..660.00B]`, `4,293` pax max simultaneous capacity, `5` route expansion recommendations, `6m` holdout+forecast, and byte-for-byte `public/data/` parity).
- **Production Build (`vite build`)**: Exit `0` (`5184` modules transformed, `6.14s`; `ExecutiveOverviewPage` in `index-B9fljAB2.js` `666.16 kB` + 6 lazy secondary page chunks; `DataExplorerPage` and `MethodologyPage` removed).
- **Playwright Headless Edge (`7/7` active pages + `1920x1080`, `1366x768`, `768x1024`, `390x844` viewports)**: **PASS** (`0` console errors, `0` page errors, `0` `NaN`/`undefined`, `0px` horizontal overflow across all 7 pages and 4 viewports).
- **R3 Functional & Negative UI Assertions**:
  - Confirmed `7` sidebar navigation items (`Data Explorer` and `Data & Methodology` removed), `Low`/`High` header toggle removed, `Dynamic Management Insights` and `"+2,7% | Ideal Rp660 M"` removed from `Executive Overview`, and `Fleet Availability`/`Standby`/`Maintenance Fleet`/`Avail.` removed from `Executive Overview` and `Operational Performance`.
  - Confirmed `Asset Management` displays `60`, `11`, `15`, `24` pax capacity and `4.293` pax total simultaneous capacity across `180` active units.
  - Confirmed `Scenario Analysis` defaults `Alokasi Budget Tahunan (Rp)` input to `378.000.000.000`, toggles `OVERBUDGET` at `50B` and `UNDERBUDGET` at `900B`, and updates capacity-driven ridership/revenue live when adding fleet units.
  - Confirmed `Geospatial Intelligence` renders `18` interactive Terminal hub markers, `54` interactive SVG paths (districts & 18 Surabaya routes), `interactive: false` canvas bus stops (`77 + 670`), and `5` clickable `Rekomendasi Trayek Baru` O-D proposals.
- **Refreshed Screenshots**: Updated `desktop_1920x1080.png`, `asset_1920x1080.png`, `geospatial_1920x1080.png`, `scenario_1920x1080.png`, and `mobile_390x844.png` under `docs/dashboard/comparison/after/`.
