# Spesifikasi Redesign Dashboard: Surabaya Public Transport Intelligence (SPTI)

Dokumen ini menetapkan arsitektur visual, sistem desain, struktur navigasi, tata kelola filter, serta kontrak integrasi data untuk evolusi dashboard dari baseline `pre-performance-dashboard-redesign` (`fe7ffad`) menuju **Surabaya Public Transport Intelligence (SPTI)**.

---

## 1. Tujuan Redesign & Pergeseran Ruang Lingkup

| Dimensi | Baseline (`fe7ffad`) | Redesign SPTI (`feature/surabaya-performance-intelligence`) |
|---|---|---|
| **Fokus Geografis Utama** | Metropolitan 67 kecamatan (Surabaya 31 + Sidoarjo 18 + Gresik 18) | **Kota Surabaya 31 kecamatan** (`3.003.860` jiwa, `334,50 km2`) sebagai cakupan kinerja utama; Trans Jatim & 10 stasiun KA menjadi konteks eksternal |
| **Fokus Layanan** | Indeks spasial statis & seri ridership gabungan | Evaluasi menyeluruh **Suroboyo Bus & WiraWiri Suroboyo** (Ridership, Operasional, Finansial, Aset, Forecasting, Simulasi Skenario) |
| **Navigasi** | 4 tab horizontal atas | Sidebar gelap tetap (`#172B46`, `240 px` desktop, dapat diciutkan ke `72 px` + drawer mobile) dengan **10 halaman terstruktur** |
| **Transparansi Epistemik** | Catatan sumber di tab terakhir | Badge status per kartu/tabel (`ACTUAL`, `DERIVED`, `ESTIMATED`, `FORECAST`, `SYNTHETIC`, `UNAVAILABLE`) + pengalih mode `Actual Only` / `Actual + Estimated` / `Scenario Simulation` |
| **Telemetri GitHub/Colab** | Tombol dan badge memenuhi header utama | Dipindahkan ke halaman `Data & Methodology` agar `Executive Overview` fokus pada KPI kinerja transportasi |

---

## 2. Sistem Desain & Token Visual (`dashboard/src/index.css`)

### 2.1 Palet Warna Semantik

| Token CSS | Hex | Peran Visual & Semantik |
|---|---|---|
| `--spti-navy` | `#172B46` | Sidebar navigasi gelap, judul utama halaman, mode aktif teratas |
| `--spti-blue` | `#315B91` | Warna primer interaktif, Suroboyo Bus, item sidebar aktif, status `DERIVED` |
| `--spti-teal` | `#15978C` | WiraWiri Suroboyo, pendapatan tarif, tren positif, status `ACTUAL` (`#065F46` teks / `#ECFDF5` latar) |
| `--spti-amber` | `#D09B4E` | Metrik estimasi (`ESTIMATED`), perawatan armada, peringatan netral (`#92400E` teks / `#FFFBEB` latar) |
| `--spti-red` | `#C65353` | Cash OPEX, Funding Gap / defisit, kesenjangan kritis, status `SYNTHETIC` (`#991B1B` teks / `#FEF2F2` latar) |
| `--spti-bg` | `#F4F6F9` | Latar kanvas aplikasi (*warm cool-slate light ground*) |
| `--spti-surface` | `#FFFFFF` | Latar kartu KPI, kontainer grafik, dan tabel (`.spti-card`, radius `10 px`, border `#E2E8F0`) |
| `--spti-ink` | `#0F172A` | Teks utama dan angka tabel |
| `--spti-muted` | `#475569` | Sub-judul, label sumbu, dan keterangan pendukung |

### 2.2 Tipografi & Numerik
- **Font Antarmuka & Judul**: `Inter` (`400`, `500`, `600`, `700`) dengan fallback `IBM Plex Sans`, `Plus Jakarta Sans`, `system-ui`.
- **Font Numerik & Kode**: `JetBrains Mono` (`.font-mono-num`) disertai `font-variant-numeric: tabular-nums` (`.tabular-nums`) pada seluruh KPI, sel tabel, dan label sumbu agar perataan angka konsisten.
- **Ikonografi**: Eksklusif menggunakan `@phosphor-icons/react` (`^2.1.7`); penggunaan pustaka ikon lain dilarang.

---

## 3. Arsitektur Shell, Navigasi 10 Halaman & Filter Global

### 3.1 Sidebar (`dashboard/src/components/SptiSidebar.jsx`)
Struktur menu `SPTI_NAV_SECTIONS` terbagi menjadi dua kelompok:

**Bagian `INTELLIGENCE`**
1. `overview` - **Executive Overview** (Halaman beranda default)
2. `geospatial` - **Geospatial Intelligence**
3. `ridership` - **Ridership Analytics**
4. `operational` - **Operational Performance**
5. `financial` - **Financial Performance**
6. `assets` - **Asset Management**
7. `forecasting` - **Forecasting**
8. `scenario` - **Scenario Analysis**

**Bagian `DATA`**
9. `explorer` - **Data Explorer**
10. `methodology` - **Data & Methodology**

Seluruh halaman sekunder (selain `ExecutiveOverviewPage`) dimuat secara malas (*lazy-loaded*) menggunakan `React.lazy` dan `Suspense` di `dashboard/src/App.jsx` untuk menjaga ukuran bundel awal tetap ringan.

### 3.2 Top Bar & Kontrak Filter (`dashboard/src/components/SptiTopBar.jsx`)
Setiap halaman menerima properti standar:
`{ spti, boundaries, stopsAssets, routes, sync, filters, setFilters, onNavigatePage, onInspectDistrict }`

Objek `filters` mencakup:
- `year`: `Semua`, `2026` (`Jan-Nov`), `2025`, `2024`, `2023`, `2018-2022`
- `month`: `Semua`, `01` s.d. `12`
- `service`: `Semua`, `Suroboyo Bus`, `WiraWiri Suroboyo`
- `vehicleType`: `Semua`, `Large Bus`, `Daihatsu Gran Max`, `Toyota HiAce`, `Microbus`
- `dataMode`: `actual_only`, `actual_estimated` (default), `scenario`
- `scenario`: `low`, `base` (default), `high`
- `districtCode`: kode BPS kecamatan Surabaya terpilih (opsional, contoh `35.78.10`)

**Penjaga Konsistensi (*Guardrails*)**:
1. **Actual Only Guard**: Saat `dataMode === 'actual_only'`, seluruh kartu dan grafik berbasis `ESTIMATED` menampilkan status `UNAVAILABLE` dengan keterangan `N/A (Actual Only Mode)` serta tombol satu-klik untuk mengaktifkan `Actual + Estimated`.
2. **Granularity Guard**: Ketika `vehicleType !== 'Semua'`, top bar menampilkan pemberitahuan bahwa ridership resmi Dishub hanya tersedia di level layanan (`Suroboyo Bus` / `WiraWiri Suroboyo`), bukan per tipe armada individual.

---

## 4. Taksonomi Badge Status Data (`DATA_STATUS_META`)

| Status | Warna Badge | Definisi Operasional |
|---|---|---|
| `ACTUAL` | Hijau Teal (`#065F46` / `#ECFDF5`) | Data observasi primer resmi (BPS, Kemendagri, Dishub ridership, OSM/HDX terverifikasi). |
| `DERIVED` | Biru (`#315B91` / `#EFF6FF`) | Metrik deterministik turunan dari data aktual/spasial (kepadatan, luas, buffer `400 m`, `Titik Tanpa Bangunan Rp0`). |
| `ESTIMATED` | Amber (`#92400E` / `#FFFBEB`) | Hasil pemodelan parametrik menggunakan asumsi `Low / Base / High` pada `estimation_registry.csv`. |
| `FORECAST` | Ungu (`#5B21B6` / `#F5F3FF`) | Proyeksi deret waktu 6 bulan ke depan (`2026-12` s.d. `2027-05`) dari seri aktual historis. |
| `SYNTHETIC` | Merah (`#991B1B` / `#FEF2F2`) | Data uji/ilustrasi sintetis (tidak pernah digunakan dalam pelatihan/evaluasi model). |
| `UNAVAILABLE` | Abu-abu (`#475569` / `#F1F5F9`) | Data tidak tersedia pada sumber resmi atau disembunyikan pada mode filter aktif. |

---

## 5. Arsitektur Data & Sinkronisasi API (`transit-data.js` & `useSptiData.js`)

1. **Dual-Mode API (`dashboard/api/transit-data.js`)**:
   - Mode default (tanpa parameter atau selain `spti`) tetap melayani 4 berkas arsip metropolitan (`dashboard_data.json`, `administrative_boundaries.geojson`, `transport_stops.geojson`, `transport_routes.geojson`).
   - Mode SPTI (`?mode=spti`) mengambil 4 berkas Surabaya dari GitHub pada branch dinamis (`VERCEL_GIT_COMMIT_REF || GITHUB_BRANCH || 'main'`):
     - `data/processed/spti_dashboard_data.json`
     - `data/processed/surabaya_boundaries.geojson`
     - `data/processed/surabaya_stops_assets.geojson`
     - `data/processed/surabaya_routes.geojson`
2. **Client Hook (`dashboard/src/hooks/useSptiData.js`)**:
   - Mencoba `/api/transit-data?mode=spti` dengan batas waktu `6.000 ms`.
   - Jika GitHub API gagal atau mengembalikan `fallbackRequired: true`, hook otomatis beralih ke bundel statis `./data/spti_dashboard_data.json` dan `./data/surabaya_*.geojson`.
   - Polling ringan `?mode=spti&meta=1` berjalan setiap `60.000 ms` saat `autoSync` aktif dan ketika tab browser kembali aktif.
