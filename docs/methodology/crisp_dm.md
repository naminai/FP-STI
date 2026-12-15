# Metodologi CRISP-DM pada Surabaya Public Transport Intelligence (SPTI)

Dokumen ini memetakan enam fase **Cross-Industry Standard Process for Data Mining (CRISP-DM)** ke dalam arsitektur data, model analitis, validasi, dan deployment pada **Surabaya Public Transport Intelligence (SPTI)**.

---

## Ringkasan Enam Fase CRISP-DM

```mermaid
flowchart LR
  P1["1. Business Understanding"] --> P2["2. Data Understanding"]
  P2 --> P3["3. Data Preparation"]
  P3 --> P4["4. Modeling"]
  P4 --> P5["5. Evaluation"]
  P5 --> P6["6. Deployment"]
  P5 -.->|"Kalibrasi asumsi Low/Base/High"| P3
  P2 -.->|"Audit kelayakan sumber"| P1
```

---

## Fase 1: Business Understanding

### 1.1 Tujuan Bisnis & Tata Kelola Transportasi Publik
Pemerintah Kota Surabaya mengoperasikan layanan angkutan umum perkotaan **Suroboyo Bus** (sejak April 2018) dan pengumpan **WiraWiri Suroboyo** (sejak Juni 2023). Untuk mendukung pengambilan keputusan berbasis bukti (*evidence-based decision making*) oleh pengelola transportasi dan pemangku kepentingan kota, dashboard harus menjawab empat pertanyaan inti:
1. **Kinerja Permintaan (*Ridership*)**: Bagaimana tren historis, musiman, pertumbuhan tahunan, dan kontribusi tiap koridor (`R1-R5`, `FD 01-FD 13`)?
2. **Kinerja Operasional**: Berapa kapasitas armada aktif (`191` unit baseline), estimasi produksi trip, kilometer kendaraan (*vehicle-km*), konsumsi BBM, serta produktivitas penumpang (`Pax/Trip` dan `Pax/Vehicle/Day`)?
3. **Kinerja Finansial & Pemulihan Biaya**: Berapa estimasi pendapatan tarif efektif dibandingkan biaya operasional kas (*Cash OPEX*) dan beban penyusutan non-kas, serta berapa besar *Cash Funding Gap* dan *Farebox Recovery Ratio*?
4. **Pengelolaan Aset & Perencanaan Ekspansi**: Berapa estimasi nilai penggantian armada, perangkat pendukung, dan infrastruktur halte Surabaya, serta bagaimana dampak skenario penambahan armada atau perubahan tarif terhadap pembiayaan daerah?

### 1.2 Prinsip Keterlacakan Epistemik
Karena laporan keuangan teraudit (*audited financial ledger*), log ritase harian, dan register aset tetap (`KIB B/C`) Pemerintah Kota Surabaya tidak tersedia secara publik per bulan, SPTI menerapkan pemisahan label status data yang ketat (`ACTUAL`, `DERIVED`, `ESTIMATED`, `FORECAST`, `SYNTHETIC`, `UNAVAILABLE`) agar pengguna tidak mencampuradukkan angka observasi lapangan dengan hasil simulasi parametrik.

---

## Fase 2: Data Understanding

### 2.1 Inventaris Data Aktual Terverifikasi
1. **Demografi & Wilayah Kota Surabaya (`31` Kecamatan)**: Kode Kemendagri `35.78` (`wilayah.id`), populasi `3.003.860` jiwa, luas wilayah `334,50 km2`, dan kepadatan `8.980,15 jiwa/km2` dari **BPS Kota Surabaya** (*Kota Surabaya Dalam Angka 2026* & *TID=267*, referensi 2025).
2. **Ridership Aktual Bulanan (`suroboyo_bus_wirawiri_ridership_raw.csv`)**: Data resmi **Dinas Perhubungan Kota Surabaya (UPTD Pengelolaan Transportasi Umum)** mencakup:
   - **Suroboyo Bus**: `228` baris koridor-bulan (`2018-01` s.d. `2026-11`, `104` bulan aktif mulai `2018-04` pada koridor `R1`, `R2`, `R4`, `R5`).
   - **WiraWiri Suroboyo**: `540` baris koridor-bulan (`2023-06` s.d. `2026-11`, `42` bulan aktif pada koridor `FD 01` hingga `FD 13`; `FD 01` bertransisi ke `R5` pada 2026, `FD 12` dan `FD 13` mulai beroperasi pada 2026).
3. **Data Spasial & Infrastruktur**: Batas administrasi ADM3 HDX COD-AB (`31` poligon Kota Surabaya), titik pemberhentian bus dari OpenStreetMap Overpass & HOTOSM (`1.038` simpul raw di Surabaya sebelum deduplikasi spasial), `10` stasiun kereta api di Surabaya, fasilitas penarik perjalanan (pendidikan, kesehatan, pasar), serta geometri jalur trayek dari `DoubleA4/busmapsby`, `famasya/jatim-bus-tracker`, dan Overpass API.
4. **Baseline Armada Pemilik Sistem (`191` Unit)**: Komposisi armada terverifikasi sebagai input dasar (`65` Suroboyo Bus Large Bus, `89` WiraWiri Daihatsu Gran Max, `18` WiraWiri Toyota HiAce, `19` WiraWiri Microbus).

### 2.2 Kesenjangan Data Aktual yang Teridentifikasi
- Tidak ada log operasi harian per koridor (ritase aktual, kilometer tempuh aktual, *breakdown* harian).
- Tidak ada daftar serial/nomor polisi per unit kendaraan beserta tahun pengadaan masing-masing unit.
- Tidak ada laporan realisasi APBD/BLUD bulanan untuk pendapatan tiket, belanja BBM, upah awak, dan pemeliharaan.
- Data ridership bergranularity koridor kota, bukan per kecamatan.

---

## Fase 3: Data Preparation

1. **Isolasi Cakupan Kota Surabaya (`31` Kecamatan)**: Menyaring batas wilayah, simpul transportasi, POI, dan metrik demografi khusus untuk kode BPS `35.78.*`. Dataset metropolitan 67 kecamatan (`FP-STI` awal) tetap dipertahankan di arsip tanpa dihapus, namun dipisahkan agar angka Sidoarjo dan Gresik tidak mendistorsi KPI Surabaya.
2. **Standarisasi Proyeksi Spasial**: Menyimpan geometri web dalam `EPSG:4326` (WGS 84) dan menjalankan seluruh operasi metrik (luas poligon, panjang rute, buffer cakupan `400 m`, dan deduplikasi jarak `35 m`) dalam `EPSG:32749` (WGS 84 / UTM Zone 49S).
3. **Deduplikasi Fisik & Klasifikasi Infrastruktur Halte (`35 m`)**: Menggabungkan titik OSM yang berjarak `<= 35 m` menjadi simpul lokasi fisik tunggal (*deduplicated physical sites*) dan mengklasifikasikan ke dalam `Halte Premium / Terminal`, `Halte Standar Bershelter`, `Bus Stop Sederhana (Rambu)`, dan `Titik Pemberhentian Tanpa Bangunan Teridentifikasi` (`Rp0`). Stasiun kereta api (`10` lokasi) dan halte Trans Jatim (`37` lokasi) ditandai `Context Only` dengan valuasi aset Dishub `Rp0`.
4. **Penanganan Seri Waktu Non-Aktif**: Bulan sebelum operasional (`2018-01` s.d. `2018-03` untuk Suroboyo Bus; `2018-01` s.d. `2023-05` untuk WiraWiri; `2026-12` yang belum terobservasi) dipertahankan sebagai `null` / `N/A`, bukan `0`, agar rata-rata dan metrik pertumbuhan tidak terdistorsi.
5. **Konstruksi Tabel Asumsi Parametrik (`data/assumptions/*.csv`)**: Delapan berkas asumsi terstruktur (`fleet_baseline.csv`, `fleet_history.csv`, `asset_prices.csv`, `asset_useful_life.csv`, `fare_assumptions.csv`, `operating_assumptions.csv`, `fuel_assumptions.csv`, `maintenance_assumptions.csv`) dibangun dengan skenario sensitivitas `Low`, `Base`, dan `High`.

---

## Fase 4: Modeling

Pipeline analitis di `scripts/build_spti_dataset.py` dan `notebooks/FP_STI_CRISP_DM.ipynb` menjalankan enam kelompok model:

1. **Model Produksi & Produktivitas Operasional**: Menghitung armada aktif, armada cadangan (*standby*), armada perawatan, total trip bulanan, *vehicle-km*, konsumsi BBM (liter), `Pax/Trip`, dan `Pax/Vehicle/Day` per layanan x bulan x skenario (`Low/Base/High`).
2. **Model Finansial Kas vs Ekonomi**: Menghitung estimasi pendapatan tarif efektif, 6 pos belanja kas operasional (*Fuel, Driver/Crew, Maintenance, Insurance/Admin/Clean, Overhead/Ticketing, Infra Maint*), penyusutan garis lurus non-kas, *Total Economic Cost*, *Cash Funding Gap*, *Economic Funding Gap*, dan *Farebox Recovery Ratio*.
3. **Model Valuasi Aset & Penyusutan**: Menghitung nilai penggantian kategori kendaraan (`191` unit), perangkat pendukung (GPS, CCTV, *ticketing*), dan infrastruktur halte Surabaya dengan metode penyusutan garis lurus `(Replacement Value - 10% Residual) / Useful Life`.
4. **Model Konteks Spasial Kota Surabaya (`31` Kecamatan)**: Menghitung indeks kebutuhan, indeks pasokan, indeks kesenjangan internal Kota Surabaya, cakupan buffer `400 m`, estimasi populasi dalam jangkauan `400 m`, dan klasterisasi konteks spasial (`K=3`).
5. **Model Peramalan & Deteksi Anomali Ridership**: Melatih 5 model deret waktu (*Naive*, *Seasonal Naive*, *Moving Average 3M*, *Holt-Winters*, *SARIMA*) secara eksklusif pada data ridership `ACTUAL` dengan proyeksi 6 bulan (`2026-12` s.d. `2027-05`), disertai deteksi anomali *Rolling 12-Month Z-score* (`|z| >= 2.0`) dan *1.5x IQR*.
6. **Model Simulasi Skenario & Sensitivitas 6-Penggerak**: Engine simulasi interaktif di sisi klien untuk menguji dampak penambahan armada/halte, perubahan tarif, ketersediaan armada, harga BBM, dan asumsi pertumbuhan penumpang terhadap *CAPEX*, *OPEX*, *Funding Gap*, serta analisis sensitivitas tornado 6 penggerak.

---

## Fase 5: Evaluation

1. **Evaluasi Peramalan Kronologis**: Pemisahan kronologis (*chronological holdout*) 6 bulan terakhir observasi (`2026-06` s.d. `2026-11`) tanpa pengacakan acak (*no random shuffle*) dan tanpa data sintetis, dievaluasi menggunakan `MAE`, `RMSE`, `MAPE`, `sMAPE`, dan `WAPE`.
2. **Uji Sensitivitas Multi-Skenario**: Semua model operasional, finansial, dan valuasi aset dievaluasi pada tiga rezim asumsi (`Low`, `Base`, `High`) untuk mengukur rentang ketidakpastian estimasi.
3. **Gerbang Validasi Programatik (`validate_spti_data.py` & `validate_no_fake_data.py`)**: Verifikasi otomatis atas `allow_nan=False`, konsistensi 31 kecamatan Surabaya, kelengkapan 191 unit armada, paritas angka antara CSV/GeoJSON dan JSON dashboard, serta nol string terlarang atau fabrikasi data.
4. **Verifikasi Antarmuka & Responsivitas**: Pengujian end-to-end dengan Playwright pada seluruh 10 halaman dashboard untuk memastikan nol error runtime, nol overflow horizontal, dan konsistensi label `ACTUAL` / `ESTIMATED` / `FORECAST`.

---

## Fase 6: Deployment

1. **Sinkronisasi Bundel & API Dual-Mode**: Keluaran `data/processed/spti_dashboard_data.json` dan berkas `surabaya_*.geojson` disinkronkan ke `dashboard/public/data/` dan dilayani secara langsung oleh serverless function `dashboard/api/transit-data.js?mode=spti` dengan fallback otomatis ke bundel statis lokal.
2. **Hosting Dual-Vercel**: Aplikasi React + Vite + Tailwind + Leaflet + Recharts di-deploy pada endpoint produksi utama (`https://fp-sti.vercel.app`) dan mirror backup (`https://dashboard-sti.vercel.app`).
3. **Reproduksibilitas Notebook**: Seluruh alur CRISP-DM terdokumentasi dan dapat dieksekusi ulang pada `notebooks/FP_STI_CRISP_DM.ipynb` maupun panduan sel `notebooks/COLAB_INTEGRATION_SNIPPET.md`.
