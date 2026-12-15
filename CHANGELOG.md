# Changelog

Seluruh perubahan proyek dicatat secara kronologis berdasarkan riwayat commit terverifikasi pada repositori `naminai/FP-STI`.

## [Unreleased] - Branch `feature/surabaya-performance-intelligence` (SPTI Redesign)

### Added
- **Data & Parametric Engine (`scripts/build_spti_dataset.py`, `scripts/validate_spti_data.py`)**:
  - 8 tabel asumsi terstruktur di `data/assumptions/` (`fleet_baseline.csv`, `fleet_history.csv`, `asset_prices.csv`, `asset_useful_life.csv`, `fare_assumptions.csv`, `operating_assumptions.csv`, `fuel_assumptions.csv`, `maintenance_assumptions.csv`).
  - Isolasi spasial dan KPI khusus **Kota Surabaya (`31` kecamatan)** pada `data/processed/spti_dashboard_data.json` dan `data/processed/surabaya_{boundaries,stops_assets,routes}.geojson`, sambil menyimpan dataset metropolitan `67` kecamatan sebagai arsip.
  - Audit spasial `1.038` simpul OSM Surabaya menjadi `765` lokasi fisik (`EPSG:32749`, radius deduplikasi `35 m`): `18` Halte Premium, `183` Halte Standar Bershelter, `564` Bus Stop Sederhana (`Rp18,30 miliar` replacement base).
  - Register aset tingkat kategori (`191` unit kendaraan senilai `Rp168,05 miliar`, perangkat pendukung `Rp2,29 miliar`, infrastruktur `Rp18,30 miliar`, total `Rp188,64 miliar` Base; penyusutan garis lurus `Rp17,87 miliar/tahun`).
  - Model operasional dan finansial bulanan (`438` baris: `104` bulan Suroboyo Bus + `42` bulan WiraWiri Suroboyo x `3` skenario `Low/Base/High`).
  - Peramalan ridership pada seri `ACTUAL` (`2026-06..2026-11` holdout, `2026-12..2027-05` proyeksi 6 bulan dengan `SARIMA` sebagai model terbaik pada kedua layanan) serta deteksi `16` anomali `Rolling 12M Z-score` & `1.5x IQR`.
  - Registri metadata lengkap di `data/metadata/{source_registry.csv, estimation_registry.csv, data_dictionary.csv}` dan `docs/data_sources/data_access_log.csv`.
- **Dashboard 10-Halaman SPTI (`dashboard/src/`)**:
  - Shell sidebar gelap (`#172B46`) dan top bar filter (`Year`, `Month`, `Service`, `Vehicle Type`, `Data Mode`, `Low/Base/High` Scenario) di `SptiSidebar.jsx`, `SptiTopBar.jsx`, `SptiKpiCard.jsx`, dan `App.jsx`.
  - 10 halaman analitis: `ExecutiveOverviewPage`, `GeospatialPage`, `RidershipAnalyticsPage`, `OperationalPerformancePage`, `FinancialPerformancePage`, `AssetManagementPage`, `ForecastingPage`, `ScenarioAnalysisPage`, `DataExplorerPage`, dan `MethodologyPage`.
  - Dukungan query `?mode=spti` pada `dashboard/api/transit-data.js` dengan tetap menjaga mode default.
- **Dokumentasi & Notebook**:
  - `docs/dashboard/{baseline.md, redesign_specification.md, visualization_catalog.md, rollback_strategy.md}` dan snapshot `docs/dashboard/comparison/before/`.
  - `docs/methodology/{crisp_dm.md, estimation_methodology.md, operational_model.md, financial_model.md, asset_valuation.md, forecasting.md, limitations.md}`.
  - `docs/research_paper_alignment.md` (termasuk judul resmi Indonesia & Inggris serta panduan delta per bab).
  - `notebooks/FP_STI_CRISP_DM.ipynb` (`nbformat` v4) dan pembaruan `notebooks/COLAB_INTEGRATION_SNIPPET.md`.

---

## [1.1.0] - 2026-12-15 (`fe7ffad`) - Tag `pre-performance-dashboard-redesign`

### Added & Changed
- `fe7ffad` (Naminai): Menambahkan mirror backup produksi `https://dashboard-sti.vercel.app` (`prj_bjNHL1dQZw3YAYKo8of5Os2QJDkY`) berdampingan dengan `https://fp-sti.vercel.app` pada `README.md`, `dashboard/api/transit-data.js`, `dashboard/src/components/TabSourcesView.jsx`, `dashboard/VERCEL_GITHUB_SETUP.md`, `scripts/colab_github_sync.py`, `scripts/merge_colab_outputs.py`, dan `notebooks/COLAB_INTEGRATION_SNIPPET.md`.

## [1.0.2] - 2026-12-14 (`784d8e7` - `37578fe`)

### Added & Changed
- `784d8e7` (Naminai): Integrasi pipeline 3-arah Colab-GitHub-Vercel (`scripts/colab_github_sync.py`, `scripts/merge_colab_outputs.py`, `notebooks/COLAB_INTEGRATION_SNIPPET.md`) dan penambahan layer geometri `20` jalur trayek Suroboyo Bus, WiraWiri Suroboyo, dan Trans Jatim (`scripts/fetch_routes.py`, `data/processed/transport_routes.geojson`).
- `37578fe` (Donny Ramadhani): Memperbarui tautan dashboard web pada `README.md`.
- `d2f6988` (bullshead / Zufar): Menambahkan tangkapan layar final dashboard Vercel di `dashboard/screenshots/` untuk Issue #23.

## [1.0.1] - 2026-12-13 (`a7aae9c` - `8e13a78`)

### Added & Changed
- `a7aae9c` (bullshead / Zufar): Menambahkan workflow CI `.github/workflows/sync-dashboard-data.yml` untuk sinkronisasi otomatis data olahan ke `dashboard/public/data/`.
- `0eff705` (bullshead / Zufar): Memperbarui tema visual dashboard dan menambahkan endpoint sinkronisasi live GitHub `dashboard/api/transit-data.js` beserta `dashboard/VERCEL_GITHUB_SETUP.md`.
- `8e13a78` (Donny Ramadhani): Pembaruan dokumentasi `README.md`.

## [1.0.0] - 2026-12-11 (`48fee02`)

### Added
- `48fee02` (Naminai): Rilis awal pipeline data terverifikasi BPS (`Kota Surabaya`, `Kabupaten Sidoarjo`, `Kabupaten Gresik`), Kemendagri `wilayah.id`, batas administrasi HDX COD-AB, simpul OpenStreetMap/HOTOSM, ridership Dishub Surabaya (`scripts/fetch_bps_demand.py`, `scripts/fetch_spatial_supply.py`, `scripts/build_master_dataset.py`, `scripts/validate_no_fake_data.py`), `data/processed/master_dataset.csv` (`67` kecamatan), serta aplikasi awal React/Vite/Tailwind/Leaflet 4-tab.

## [0.1.0] - 2026-12-08 (`1eec4bd` - `7a45cfa`)

### Added
- `1eec4bd` (Naminai): Penetapan platform dashboard web menggunakan Vercel pada `README.md`.
- `7a45cfa` (Naminai): Inisialisasi struktur folder proyek (`data/`, `notebooks/`, `outputs/`, `dashboard/`, `references/`, `project_management/`) dan `README.md` awal.
