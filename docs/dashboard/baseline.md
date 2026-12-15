# Dashboard Baseline Snapshot (`pre-performance-dashboard-redesign`)

## 1. Metadata & Provenance Produksi

| Atribut | Nilai Terverifikasi |
|---|---|
| **Repositori Sumber** | `https://github.com/naminai/FP-STI` (`main`) |
| **Commit SHA Baseline** | `fe7ffad95c5db5df943f58d07798b42e0900cfee` (`fe7ffad`) |
| **Git Tag Baseline** | `pre-performance-dashboard-redesign` |
| **Branch / Worktree Redesign** | `feature/surabaya-performance-intelligence` / `FP-STI-performance-redesign` |
| **Vercel Utama** | `https://fp-sti.vercel.app` |
| **Vercel Backup (Mirror)** | `https://dashboard-sti.vercel.app` (`prj_bjNHL1dQZw3YAYKo8of5Os2QJDkY`, deployment `dpl_6a28qDBzzpz6Eg3qhXYgcEsmbnAT`) |
| **Stack Frontend Baseline** | React 18.3.1, Vite 5.4.11, Tailwind CSS 3.4.15, Leaflet 1.9.4, Recharts 2.13.3, `@phosphor-icons/react` 2.1.7 |
| **Timestamp Snapshot Data** | `2026-12-15T04:38:19+07:00` (`2026-12-14T21:38:19Z`) |

---

## 2. Arsitektur UI & Navigasi Baseline

Sebelum redesign ke **Surabaya Public Transport Intelligence (SPTI)**, dashboard produksi pada commit `fe7ffad` menggunakan tata letak 4-tab horizontal di dalam `dashboard/src/App.jsx` dan `dashboard/src/components/HeaderNav.jsx`:

1. **`Peta & Kesenjangan`** (`TabMapView.jsx`): Peta koroplet Leaflet 67 kecamatan metropolitan (Service Gap Index, Potential Demand Index, Transport Supply Index), layer simpul Bus OSM (`1.181`), Trans Jatim (`33`), Stasiun KA (`24`), dan 20 trayek angkutan, disertai panel Inspektor Kecamatan.
2. **`Kebutuhan vs Layanan`** (`TabComparisonView.jsx`): Perbandingan agregat 3 kabupaten/kota (Surabaya, Sidoarjo, Gresik) dan status integrasi model CRISP-DM Colab (`crisp_dm_model`).
3. **`Data Wilayah & Penumpang`** (`TabDataRidershipView.jsx`): Tabel 67 kecamatan dan seri penumpang tahunan/bulanan Suroboyo Bus dan WiraWiri Suroboyo.
4. **`Sumber Data & Batasan`** (`TabSourcesView.jsx`): Panel integrasi 3-arah (Google Colab - GitHub - Vercel), dual-Vercel links, dan daftar sumber data mentah.

### Strip KPI Utama Baseline (`KpiHeroStrip.jsx`)

| Panel | Metrik Baseline | Nilai Teramati |
|---|---|---|
| **Fokus Kesenjangan Layanan** | Kecamatan Prioritas Tinggi | `22` dari `67` kecamatan (skor tertinggi: Tambaksari, Kota Surabaya `+20,87`; rata-rata regional `-14,07`) |
| **Distribusi Tier** | Tinggi / Menengah / Relatif Terlayani | `22` / `22` / `23` kecamatan |
| **Potensi Kebutuhan (Demand)** | Total Populasi & Kepadatan | `6.375.199` jiwa, `2.317,87 km2`, `2.750,46 jiwa/km2` |
| **Fasilitas Penarik Perjalanan** | Sekolah / Faskes / Pasar | `5.265` / `586` / `283` |
| **Pasokan Layanan (Supply)** | Simpul Utama | `1.205` simpul (`1.181` titik bus OSM + `24` stasiun KA), ditambah `33` halte Trans Jatim JTM1 terpisah |

### Cakupan Wilayah Metropolitan Baseline

| Wilayah | Kecamatan | Populasi | Luas (km2) | Kepadatan (jiwa/km2) | Titik Bus OSM | Stasiun KA | Prioritas Tinggi |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Kota Surabaya** | 31 | 3.003.860 | 334,50 | 8.980,15 | 1.038 | 10 | 12 |
| **Kabupaten Sidoarjo** | 18 | 2.027.874 | 719,34 | 2.819,08 | 68 | 11 | 7 |
| **Kabupaten Gresik** | 18 | 1.343.465 | 1.264,03 | 1.062,84 | 75 | 3 | 3 |
| **Total Metropolitan** | **67** | **6.375.199** | **2.317,87** | **2.750,46** | **1.181** | **24** | **22** |

---

## 3. Tangkapan Layar Baseline (`before/`)

Tangkapan layar kondisi sebelum redesign tersimpan pada `docs/dashboard/comparison/before/`:

| Viewport | Berkas | Dimensi Gambar Terukur | Catatan Visual |
|---|---|---|---|
| **Desktop (`1920x1080`)** | [`desktop_1920x1080.png`](comparison/before/desktop_1920x1080.png) | `1920 x 1481 px` | Header putih dengan status `GitHub Bundle Sync`, timestamp WIB, tombol `Auto-Sync`, `Segarkan`, `GitHub`, `Project`, `Colab`, diikuti 4 tab horizontal, strip 3 kartu KPI, filter bar, dan peta koroplet metropolitan (termasuk Pulau Bawean jika diaktifkan). |
| **Laptop (`1366x768`)** | [`laptop_1366x768.png`](comparison/before/laptop_1366x768.png) | `1366 x 1503 px` | Tata letak responsif 12-kolom dengan peta 67 kecamatan di kiri dan daftar prioritas di kanan. |
| **Mobile (`390x844`)** | [`mobile_390x844.png`](comparison/before/mobile_390x844.png) | `390 x 3126 px` | Seluruh tombol header, 4 tab, 3 kartu KPI, filter, peta, dan panel inspektor bertumpuk vertikal dengan tinggi halaman mencapai `3.126 px`. |

---

## 4. Kesenjangan Fungsional terhadap Tujuan Evaluasi Kinerja

Analisis baseline `fe7ffad` menunjukkan enam keterbatasan struktural yang mendorong perancangan ulang menuju **Surabaya Public Transport Intelligence (SPTI)**:

1. **Dilusi Wilayah Analisis**: Agregasi KPI mencampur Kota Surabaya (31 kecamatan, `3.003.860` jiwa) dengan Kabupaten Sidoarjo dan Gresik (`3.371.339` jiwa), padahal layanan Suroboyo Bus dan WiraWiri Suroboyo beroperasi di bawah kewenangan Pemerintah Kota Surabaya.
2. **Ketiadaan Indikator Kinerja Operasional**: Belum tersedia inventori armada (`191` unit), tingkat ketersediaan armada (*fleet availability*), estimasi jumlah trip bulanan, *vehicle-kilometers*, produktivitas per kendaraan (`Pax/Vehicle/Day`), maupun konsumsi BBM.
3. **Ketiadaan Model Finansial & Pemulihan Biaya**: Belum ada estimasi pendapatan tarif (*effective fare revenue*), rincian biaya operasional kas (*Cash OPEX*), beban penyusutan non-kas (*depreciation*), *Cash vs Economic Funding Gap*, serta *Farebox Recovery Ratio*.
4. **Ketiadaan Register & Valuasi Aset**: Belum ada pemetaan nilai penggantian (*Estimated Replacement Value*) untuk kendaraan (`Suroboyo Bus`, `Daihatsu Gran Max`, `Toyota HiAce`, `Microbus`), perangkat pendukung (GPS, CCTV, *ticketing*), maupun audit spasial halte/bus stop Surabaya.
5. **Ketiadaan Peramalan & Simulasi Keputusan**: Seri ridership bulanan (`2018-04` s.d. `2026-11`) belum dilengkapi model peramalan jangka pendek (*backtesting* kronologis + proyeksi 6 bulan), deteksi anomali statistik, maupun simulator skenario pengadaan armada dan perubahan tarif.
6. **Kepadatan Header & Hierarki Navigasi**: Informasi sinkronisasi GitHub/Colab menempati baris utama header pada semua halaman, dan navigasi 4 tab tidak mampu menampung 10 domain analitis secara terstruktur.
