# Panduan Penyelarasan Karya Tulis Ilmiah (Research Paper Alignment)

Dokumen ini menjadi panduan penyelarasan non-destruktif bagi tim penulis untuk memperbarui naskah akademik/laporan akhir agar selaras sepenuhnya dengan arsitektur **Surabaya Public Transport Intelligence (SPTI)** tanpa menghapus landasan teori maupun kontribusi terdahulu.

---

## 1. Judul Resmi Karya Tulis

| Bahasa | Judul Resmi |
|---|---|
| **Bahasa Indonesia** | **Pengembangan Business Intelligence Dashboard untuk Evaluasi Kinerja Operasional, Finansial, dan Pengelolaan Aset Transportasi Publik Kota Surabaya Menggunakan Pendekatan CRISP-DM** |
| **Bahasa Inggris** | **Surabaya Public Transport Intelligence: A Business Intelligence Dashboard for Operational Performance, Financial Analysis, and Asset Management Using CRISP-DM** |

---

## 2. Pergeseran Cakupan & Posisi Kontribusi Ilmiah

Versi baseline proyek memetakan potensi permintaan dan kesenjangan layanan pada skala metropolitan (`67` kecamatan: Kota Surabaya `31`, Kabupaten Sidoarjo `18`, Kabupaten Gresik `18`). Pada evolusi SPTI, fokus evaluasi kinerja dipersempit dan diperdalam ke **Kota Surabaya (`31` kecamatan)** sebagai entitas tata kelola langsung layanan **Suroboyo Bus** dan **WiraWiri Suroboyo**, sambil mempertahankan dataset metropolitan `67` kecamatan sebagai arsip dan konteks lintas-batas (*Trans Jatim* & jaringan kereta api).

Empat pilar kontribusi baru yang perlu ditegaskan dalam naskah:
1. **Integrasi Data Aktual dan Model Parametrik yang Transparan**: Memisahkan secara tegas metrik `ACTUAL` (demografi BPS, ridership Dishub, geometri spasial) dari metrik `DERIVED`, `ESTIMATED`, dan `FORECAST` melalui skema pelacakan sumber dan asumsi (`source_registry.csv` dan `estimation_registry.csv`).
2. **Evaluasi Kinerja Operasional & Finansial Multi-Skenario**: Memperkenalkan metrik produksi (`active fleet`, `trips`, `vehicle-km`, `Pax/Trip`, `Pax/Vehicle/Day`), struktur biaya kas vs biaya ekonomi, *Cash vs Economic Funding Gap*, serta *Farebox Recovery Ratio* pada rentang `Low / Base / High`.
3. **Register Aset Tingkat Kategori & Audit Spasial Halte**: Mengukur nilai penggantian armada (`191` unit), perangkat pendukung (`GPS`, `CCTV`, `Ticketing`), dan halte bus Surabaya hasil deduplikasi spasial `35 m` pada proyeksi metrik `EPSG:32749`.
4. **Pendukung Keputusan Berbasis Peramalan & Simulasi**: Menyediakan *backtesting* kronologis 6 bulan atas 5 model deret waktu (*Naive*, *Seasonal Naive*, *MA-3M*, *Holt-Winters*, *SARIMA*), deteksi anomali (*Rolling Z-score* & *IQR*), serta simulator skenario pengadaan dan sensitivitas 6 penggerak.

---

## 3. Panduan Delta Bagian demi Bagian (Non-Destruktif)

### 3.1 Abstrak (*Abstract*)
- **Pertahankan**: Latar belakang urgensi transportasi publik perkotaan, pendekatan CRISP-DM, dan penggunaan dashboard web interaktif.
- **Tambahkan / Mutakhirkan**:
  - Sebutkan cakupan eksplisit **31 kecamatan Kota Surabaya** (`3.003.860` jiwa; `334,50 km2`) serta dua layanan utama (**Suroboyo Bus** dan **WiraWiri Suroboyo**, total armada baseline `191` unit).
  - Rangkum 4 dimensi evaluasi (Ridership, Operasional, Finansial, Manajemen Aset) beserta modul *Forecasting* dan *Scenario Analysis*.
  - Cantumkan jumlah tampilan analitis (`10` halaman terstruktur) dan transparansi status data (`ACTUAL` vs `ESTIMATED` vs `FORECAST`).

### 3.2 Bab 1: Pendahuluan (*Introduction*)
- **Pertahankan**: Masalah kemacetan perkotaan, fragmentasi data antar-instansi, dan kebutuhan sistem pendukung keputusan (*Business Intelligence*).
- **Tambahkan / Mutakhirkan**:
  - Pertajam rumusan masalah dari sekadar "wilayah mana yang kekurangan halte" menjadi "bagaimana mengevaluasi kinerja operasional, pemulihan biaya finansial (*farebox recovery*), nilai penggantian aset, dan proyeksi kebutuhan armada Kota Surabaya secara terukur".
  - Tegaskan batasan ruang lingkup: analisis kinerja difokuskan pada Pemerintah Kota Surabaya (`31` kecamatan), sedangkan Kabupaten Sidoarjo, Kabupaten Gresik, Trans Jatim (`K1/K2`), dan `10` stasiun kereta api diposisikan sebagai konteks konektivitas regional.

### 3.3 Bab 2: Tinjauan Pustaka (*Literature Review*)
- **Pertahankan**: Teori *Business Intelligence*, metodologi CRISP-DM, aksesibilitas spasial transit (`400 m` walkability buffer), dan konsep kesenjangan layanan (*service gap*).
- **Tambahkan / Mutakhirkan**:
  - Tambahkan landasan konseptual indikator kinerja angkutan umum (*operational productivity*, *vehicle-kilometers*, *fleet availability*).
  - Tambahkan konsep finansial transportasi publik: *Farebox Recovery Ratio*, perbedaan *Cash OPEX* vs *Economic Cost* (dengan penyusutan garis lurus aset tetap), dan *Funding Gap*.
  - Tambahkan landasan peramalan deret waktu jangka pendek (*Naive*, *Seasonal Naive*, *Moving Average*, *Holt-Winters*, *SARIMA*) beserta metrik evaluasi (`MAE`, `RMSE`, `MAPE`, `sMAPE`, `WAPE`).

### 3.4 Bab 3: Metodologi Penelitian (*CRISP-DM Methodology*)
- **Pertahankan**: Alur 6 fase CRISP-DM dan tabel sumber data BPS, Kemendagri, HDX COD-AB, serta OSM.
- **Tambahkan / Mutakhirkan**:
  - Referensikan [`docs/methodology/crisp_dm.md`](methodology/crisp_dm.md) dan [`docs/methodology/estimation_methodology.md`](methodology/estimation_methodology.md).
  - Tambahkan sub-bab **Taksonomi Status Data** (`ACTUAL`, `DERIVED`, `ESTIMATED`, `FORECAST`, `SYNTHETIC`, `UNAVAILABLE`) dan tabel ringkas `Estimation Registry` (`Low / Base / High`).
  - Dokumentasikan metode deduplikasi halte radius `35 m` (`EPSG:32749`) dan klasifikasi aset halte, serta formulasi matematis model operasional, finansial, penyusutan garis lurus (residu `10%`), dan *backtesting* kronologis (`2026-06` s.d. `2026-11`).

### 3.5 Bab 4: Hasil & Pembahasan (*Results & Discussion*)
- **Pertahankan**: Temuan spasial Kota Surabaya (kecamatan dengan kepadatan tinggi dan kesenjangan layanan) serta arsitektur integrasi Google Colab - GitHub - Vercel.
- **Tambahkan / Mutakhirkan** (gunakan angka terverifikasi dari `data/processed/spti_dashboard_data.json`):
  1. **Analisis Ridership**: Seri Suroboyo Bus (`2018-04` s.d. `2026-11`) dan WiraWiri Suroboyo (`2023-06` s.d. `2026-11`), pertumbuhan tahunan, serta distribusi per koridor (`R1-R5`, `FD 01-FD 13`).
  2. **Analisis Operasional**: Kapasitas `191` armada (`65` SB, `89` Gran Max, `18` HiAce, `19` Microbus), tingkat ketersediaan, estimasi trip, *vehicle-km*, dan produktivitas (`Pax/Trip`, `Pax/Vehicle/Day`).
  3. **Analisis Finansial**: Perbandingan pendapatan tarif efektif terhadap *Cash OPEX* dan *Total Economic Cost*, *Cash vs Economic Funding Gap*, serta *Farebox Recovery Ratio*.
  4. **Analisis Pengelolaan Aset**: Nilai penggantian kendaraan (`Rp168,05 miliar` base), perangkat pendukung (`Rp2,29 miliar` base), infrastruktur halte hasil audit OSM Surabaya, dan penyusutan tahunan.
  5. **Peramalan & Deteksi Anomali**: Perbandingan akurasi 5 model pada holdout `2026-06..2026-11`, proyeksi 6 bulan (`2026-12..2027-05`), dan titik anomali historis.
  6. **Simulasi Skenario Kebijakan**: Hasil uji sensitivitas 6 penggerak (*fuel price*, *ridership*, *effective fare*, *fleet count*, *availability*, *maintenance*) dan perbandingan skenario *Low / Base / High*.
  7. **Evaluasi Antarmuka Dashboard**: Bandingkan tangkapan layar *Before* (`docs/dashboard/comparison/before/`) vs *After* (`docs/dashboard/comparison/after/`) dengan desain 10-halaman berbasis sidebar gelap (`#172B46`).

### 3.6 Bab 5: Batasan & Saran (*Limitations & Future Work*)
- **Pertahankan**: Rekomendasi integrasi data real-time GTFS/AVL dan survei asal-tujuan (*origin-destination*).
- **Tambahkan / Mutakhirkan**:
  - Salin poin batasan utama dari [`docs/methodology/limitations.md`](methodology/limitations.md) secara transparan (boardings vs unique passengers, ramp-up historis `ESTIMATED`, *Funding Gap* bukan subsidi APBD resmi, *Replacement Value* bukan nilai buku KIB Pemkot).
  - Saran pengembangan lanjutan: integrasi API tiket elektronik QRIS/e-money Dishub untuk mengganti asumsi tarif efektif, pencatatan log kilometer GPS harian (*AVL telemetry*), dan integrasi register aset tetap BPKAD Kota Surabaya.

---

## 4. Pemetaan Dokumen Pendukung ke Naskah

| Bagian Naskah | Rujukan Dokumen Teknis di Repositori |
|---|---|
| Pendahuluan & Evolusi Sistem | [`docs/dashboard/baseline.md`](dashboard/baseline.md), [`docs/dashboard/redesign_specification.md`](dashboard/redesign_specification.md) |
| Metodologi CRISP-DM & Estimasi | [`docs/methodology/crisp_dm.md`](methodology/crisp_dm.md), [`docs/methodology/estimation_methodology.md`](methodology/estimation_methodology.md) |
| Formulasi Operasional & Finansial | [`docs/methodology/operational_model.md`](methodology/operational_model.md), [`docs/methodology/financial_model.md`](methodology/financial_model.md) |
| Valuasi Aset & Peramalan | [`docs/methodology/asset_valuation.md`](methodology/asset_valuation.md), [`docs/methodology/forecasting.md`](methodology/forecasting.md) |
| Batasan & Validitas | [`docs/methodology/limitations.md`](methodology/limitations.md) |
| Reproduksibilitas Kode & Colab | [`notebooks/FP_STI_CRISP_DM.ipynb`](../notebooks/FP_STI_CRISP_DM.ipynb), [`notebooks/COLAB_INTEGRATION_SNIPPET.md`](../notebooks/COLAB_INTEGRATION_SNIPPET.md) |
