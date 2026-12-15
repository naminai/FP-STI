# Katalog Visualisasi Dashboard (SPTI 10 Halaman)

Dokumen ini mendokumentasikan seluruh komponen visualisasi, tipe grafik (`Recharts` dan `Leaflet`), sumber data, serta status epistemik pada sepuluh halaman **Surabaya Public Transport Intelligence (SPTI)**.

---

## 1. Standar Teknis Visualisasi

1. **Pustaka Grafik & Peta**: `Recharts` (`^2.13.3`) di dalam kontainer tinggi piksel eksplisit (`h-[320px]` atau setara) agar responsif tanpa kolaps tinggi, dan `Leaflet` (`^1.9.4`) yang dimuat secara malas (*lazy-loaded*) untuk peta Surabaya.
2. **Pemetaan Warna Konsisten**:
   - **Suroboyo Bus / Primer**: `#315B91`
   - **WiraWiri Suroboyo / Pendapatan / Positif**: `#15978C`
   - **Estimasi / Pemeliharaan / Peringatan**: `#D09B4E`
   - **Cash OPEX / Funding Gap / Kritis**: `#C65353`
   - **Proyeksi / Forecast**: `#6D28D9` (garis putus-putus & pita interval `80%`/`95%`)
   - **Struktur Gelap / Judul**: `#172B46`
3. **Pelabelan Status Wajib**: Setiap kartu KPI, grafik, dan tabel menampilkan `DataStatusBadge` (`ACTUAL`, `DERIVED`, `ESTIMATED`, `FORECAST`, `SYNTHETIC`, `UNAVAILABLE`) sesuai `sptiFormatters.js`.

---

## 2. Katalog Visualisasi per Halaman

### Halaman 1: `ExecutiveOverviewPage.jsx` (`overview`)
| Komponen / Visualisasi | Tipe | Sumber Data (`spti_dashboard_data.json`) | Status |
|---|---|---|---|
| **6 KPI Utama** (`Monthly Ridership`, `Fleet Inventory`, `Est. Fare Revenue`, `Est. Cash OPEX`, `Est. Asset Replacement`, `Farebox Recovery Ratio`) | `SptiKpiCard` (`primary`) | `ridership_monthly`, `fleet_baseline`, `financial_monthly`, `asset_register` | `ACTUAL` / `ESTIMATED` |
| **6 KPI Sekunder** (`MoM Growth`, `YoY Growth`, `Pax / Vehicle / Day`, `Cash OPEX / Pax`, `Monthly Funding Gap`, `Monthly Depreciation`) | `SptiKpiCard` (`compact`) | `ridership_monthly`, `operational_monthly`, `financial_monthly` | `ACTUAL` / `ESTIMATED` |
| **Tren Ridership Bulanan (Actual vs Forecast)** | `ComposedChart` (Area + Line putus-putus) | `ridership_monthly`, `forecasting` | `ACTUAL` + `FORECAST` |
| **Perbandingan Layanan (Suroboyo Bus vs WiraWiri)** | `BarChart` | `ridership_monthly` / `financial_monthly` | `ACTUAL` / `ESTIMATED` |
| **Pendapatan Tarif vs Cash OPEX** | `ComposedChart` | `financial_monthly` | `ESTIMATED` |
| **Komposisi Armada (`65 / 89 / 18 / 19`)** | `PieChart` (Donut) | `fleet_baseline` | `ESTIMATED` |
| **Struktur Biaya Operasional** | `BarChart` (Stacked) | `financial_monthly` | `ESTIMATED` |
| **Tren Monthly Funding Gap** | `ComposedChart` | `financial_monthly` | `ESTIMATED` |
| **Portofolio Aset per Kelompok** | `BarChart` (Horizontal) | `asset_register` | `ESTIMATED` |
| **Tabel Produktivitas Operasional & Dynamic Management Insights** | Tabel & Kartu Narasi Dinamis (`Observation`, `Interpretation`, `Follow-up`, `Limitation`) | `sptiCalc.js` dari data terfilter | `ACTUAL` / `ESTIMATED` |

### Halaman 2: `GeospatialPage.jsx` (`geospatial`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **Peta Koroplet `31` Kecamatan Kota Surabaya** (`Gap`, `Demand`, `Supply`, `Density`, `Bus 400m %`, `Infra Asset`) | `Leaflet` GeoJSON + Choropleth | `surabaya_boundaries.geojson`, `surabaya_districts` | `DERIVED` / `ACTUAL` |
| **Layer Situs Halte Terklasifikasi (`765` situs)** | `Leaflet` CircleMarkers + Popup (Kelas, Nilai Penggantian, Umur Ekonomis) | `surabaya_stops_assets.geojson` | `ESTIMATED` / `DERIVED` |
| **Layer Konteks Eksternal (`10` Stasiun KA + Halte Trans Jatim + `20` Rute)** | `Leaflet` Polyline + Markers | `surabaya_routes.geojson`, `surabaya_stops_assets.geojson` | `ACTUAL` |
| **Penyangga Jangkauan (`250 m - 800 m`, default `400 m`)** | `Leaflet` Radius Circles + Inspektor Kecamatan | `surabaya_stops_assets.geojson`, `surabaya_districts` | `DERIVED` |

### Halaman 3: `RidershipAnalyticsPage.jsx` (`ridership`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **KPI Ridership** (`Total Boardings`, `Avg Daily`, `Latest 2026-11`, `MoM%`, `YoY%`, `YTD 2026`, `Peak/Lowest`, `Share %`) | `SptiKpiCard` | `ridership_monthly`, `ridership_annual` | `ACTUAL` |
| **Tren Bulanan + Proyeksi + Penanda Anomali** | `ComposedChart` | `ridership_monthly`, `forecasting`, `anomalies` | `ACTUAL` + `FORECAST` |
| **Perbandingan Tahunan (SB vs WW)** | `BarChart` (Grouped) | `ridership_annual` | `ACTUAL` |
| **Pertumbuhan Bulan-ke-Bulan (`MoM %`)** | `BarChart` (Diverging) | `ridership_monthly` | `ACTUAL` |
| **Rata-Rata Bergerak 3M & 12M** | `ComposedChart` | `ridership_monthly` | `ACTUAL` / `DERIVED` |
| **Akumulasi Ridership Kumulatif** | `AreaChart` | `ridership_monthly` | `ACTUAL` |
| **Heatmap Musiman Tahun x Bulan** | Grid Matriks Interaktif | `ridership_monthly` | `ACTUAL` |
| **Tabel Kinerja `17` Koridor (`R1-R5`, `FD 01-FD 13`)** | Tabel Terurut | `ridership_corridors` | `ACTUAL` |

### Halaman 4: `OperationalPerformancePage.jsx` (`operational`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **KPI Operasional** (`Total Fleet 191`, `Active`, `Availability %`, `Standby`, `Maintenance`, `Trips`, `Vehicle-km`, `Pax/Trip`, `Pax/Veh/Day`, `Fuel Liters`) | `SptiKpiCard` | `operational_monthly`, `fleet_baseline` | `ESTIMATED` |
| **Tren Historis Rekonstruksi Armada & Availability** | `ComposedChart` / `LineChart` | `fleet_history_monthly`, `operational_monthly` | `ESTIMATED` |
| **Komposisi Armada per Tipe Kendaraan** | `PieChart` / `BarChart` | `fleet_baseline` | `ESTIMATED` |
| **Tren Trips & Vehicle-km Bulanan** | `ComposedChart` | `operational_monthly` | `ESTIMATED` |
| **Tren Produktivitas (`Pax/Trip` & `Pax/Veh/Day`)** | `LineChart` | `operational_monthly` | `ESTIMATED` |
| **Perbandingan Efisiensi BBM & Matriks Layanan + Drill-down Formula** | `BarChart` + Tabel + Panel Formula | `operational_monthly`, `fleet_baseline` | `ESTIMATED` |

### Halaman 5: `FinancialPerformancePage.jsx` (`financial`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **KPI Finansial** (`Fare Revenue`, `Cash OPEX`, `Total Economic Cost`, `Cash Funding Gap`, `Farebox Recovery %`, `Cash OPEX/Pax`, `Funding Gap/Pax`, `Monthly Depreciation`) | `SptiKpiCard` | `financial_monthly` | `ESTIMATED` |
| **Pendapatan Tarif vs Cash OPEX Bulanan** | `ComposedChart` | `financial_monthly` | `ESTIMATED` |
| **Rincian 6 Pos Biaya Operasional + Penyusutan** | `BarChart` (Stacked) | `financial_monthly` | `ESTIMATED` |
| **Waterfall Kas vs Biaya Ekonomi (`Revenue -> Cash Gap -> Economic Gap`)** | `BarChart` | `financial_monthly` | `ESTIMATED` |
| **Tren Farebox Recovery % & Funding Gap + Cost/Pax vs Revenue/Pax** | `LineChart` / `ComposedChart` | `financial_monthly` | `ESTIMATED` |
| **Matriks Sensitivitas `Low / Base / High` & Tabel Finansial Bulanan** | Tabel Komparatif | `financial_monthly` | `ESTIMATED` |

### Halaman 6: `AssetManagementPage.jsx` (`assets`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **KPI Portofolio Aset** (`191` Unit, `Rolling Stock Rp168,05 M`, `Support Rp2,29 M`, `Infra Rp18,30 M`, `Grand Total Rp188,64 M`, `Annual/Monthly Dep`, `Maint Reserve`) | `SptiKpiCard` | `asset_register.summary` | `ESTIMATED` |
| **Perbandingan Kuantitas vs Replacement Value** | `BarChart` / `ComposedChart` | `asset_register.items` | `ESTIMATED` |
| **Komposisi Portofolio & Penyusutan Garis Lurus per Kelas Aset** | `PieChart` / `BarChart` | `asset_register.items` | `ESTIMATED` |
| **Audit Infrastruktur Halte Surabaya (`18 / 183 / 564` situs)** | `BarChart` + Ringkasan | `metadata.infra_audit_summary` | `ESTIMATED` / `DERIVED` |
| **Tabel Register Aset Tingkat Kategori Lengkap** | Tabel Interaktif | `asset_register.items` | `ESTIMATED` |

### Halaman 7: `ForecastingPage.jsx` (`forecasting`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **Pembanding 5 Model (`Naive`, `Seasonal Naive`, `MA-3M`, `Holt-Winters`, `SARIMA`)** | Tabel Metrik (`MAE`, `RMSE`, `MAPE`, `sMAPE`, `WAPE`, Winner Badge) | `forecasting.services[svc].model_comparison` | `ACTUAL` -> `FORECAST` |
| **Grafik Gabungan Aktual + Backtest + Proyeksi 6 Bulan + Pita 80%/95%** | `ComposedChart` (Area + Line) | `ridership_monthly`, `forecasting` | `ACTUAL` + `FORECAST` |
| **Timeline & Tabel Deteksi Anomali Non-Kausal (`Rolling Z-score` & `IQR`)** | `ComposedChart` + Tabel (`16` kejadian) | `anomalies` | `DERIVED` |

### Halaman 8: `ScenarioAnalysisPage.jsx` (`scenario`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **Panel Kendali Interaktif (18+ Parameter Armada, Halte, Harga, Operasi, Tarif, Pertumbuhan Independen)** | Sliders, Numeric Inputs, Presets (`Low/Base/High/Reset`), Ekspor CSV/JSON | `scenario_defaults` | `ESTIMATED` (Simulasi) |
| **Tabel Perbandingan Baseline vs Scenario vs Difference (11 Indikator)** | Tabel Dinamis | Simulasi Klien (`2026-11` / Rata-rata Tahunan) | `ESTIMATED` |
| **Analisis Sensitivitas 6-Penggerak (Tornado Chart + Tabel)** | `BarChart` (Horizontal Tornado) | Simulasi Sensitivitas 6 Penggerak | `ESTIMATED` |

### Halaman 9: `DataExplorerPage.jsx` (`explorer`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **Penjelajah `10` Dataset Utama** (`Ridership Aktual`, `Fleet Baseline`, `Fleet History`, `Operational`, `Financial`, `Asset Register`, `Infra Assets`, `Estimation Registry`, `Forecast Output`, `Source Registry`) | Tabel Interaktif (Search, Multi-Sort, Pagination `15/25/50`, Column Toggle, Data Status Filter, UTF-8 BOM CSV Export) | `spti_dashboard_data.json`, `surabaya_stops_assets.geojson` | Sesuai Dataset |

### Halaman 10: `MethodologyPage.jsx` (`methodology`)
| Komponen / Visualisasi | Tipe | Sumber Data | Status |
|---|---|---|---|
| **Ringkasan CRISP-DM, Matriks Cakupan, Taksonomi Status Data, Formulasi Matematis, `Source Registry`, `Estimation Registry`, Penyelarasan Karya Ilmiah & Telemetri Sinkronisasi 3-Arah** | Kartu Struktur, Tabel Registri, Tautan GitHub/Colab/Vercel | `registries`, `sync`, `metadata` | Dokumentasi Terverifikasi |
