# FP-STI: Surabaya Public Transport Intelligence (SPTI)

Analisis Kinerja Operasional, Finansial, Pengelolaan Aset, Peramalan, dan Konteks Spasial Transportasi Publik Kota Surabaya Menggunakan Metodologi CRISP-DM (dengan arsip cakupan metropolitan Surabaya - Sidoarjo - Gresik).

## Latar Belakang & Evolusi Proyek

Pada tahap awal (**Metropolitan Baseline**, tag `pre-performance-dashboard-redesign`, commit `fe7ffad`), proyek ini memetakan potensi kebutuhan perjalanan dan kesenjangan layanan pada `67` kecamatan kawasan metropolitan (`Kota Surabaya 31`, `Kabupaten Sidoarjo 18`, `Kabupaten Gresik 18`). Dataset dan tangkapan layar baseline tersebut disimpan utuh sebagai arsip pembanding.

Pada versi produksi terbaru (**Surabaya Public Transport Intelligence / SPTI R3**, terintegrasi pada branch `main`), ruang lingkup analisis difokuskan penuh pada **Kota Surabaya (`31` kecamatan, `3.003.860` jiwa, `334,50 km2`)** untuk layanan operasional Pemerintah Kota Surabaya: **Suroboyo Bus** (`2018-04..2026-11`, `104` bulan) dan **WiraWiri Suroboyo** (`2023-06..2026-11`, `42` bulan).

Ringkasan baseline operasional dan anggaran SPTI saat ini:
- **Armada & Kapasitas:** `180` unit armada aktif beroperasi pada `17` koridor aktif (`40` Suroboyo Bus pada `4` koridor dan `140` WiraWiri pada `13` koridor, dengan `18` geometri rute pada GeoJSON) serta kapasitas penumpang serentak `4.293` pax (`Large Bus: 60 pax`, `Daihatsu Gran Max: 11 pax`, `Toyota HiAce: 15 pax`, `Microbus: 24 pax`).
- **Infrastruktur Pemberhentian:** `765` titik pemberhentian fisik hasil deduplikasi `35 m` (`EPSG:32749`) yang terdiri atas `18` Terminal (hub utama), `77` Halte Standar Bershelter, dan `670` Bus Stop Sederhana.
- **Model Pendapatan & Biaya Operasional:** Tarif efektif `Rp5.000/penumpang` dibandingkan biaya operasional BBM dan pemeliharaan armada. Pada November 2026 tercatat *Operating Cost* `Rp9,92 M` terhadap *Fare Revenue* `Rp4,16 M` (*Farebox Recovery Ratio* `41,95%`).
- **Anggaran APBD vs Kebutuhan Ideal (`2022-2027`):** Realisasi dan rencana alokasi anggaran (`Rp68,20 M` pada 2022 hingga rencana 2027 `Rp378,00 M`) dibandingkan dengan kurva kebutuhan ideal tahunan yang dirasionalisasi berdasarkan armada aktif dan jumlah koridor tiap tahun (`Rp120,62 M` pada 2022 hingga `Rp660,00 M` pada 2027 untuk `190` unit dan `18` koridor).

Dashboard menyajikan `7` halaman analitis ringkas yang berorientasi pada pengambilan keputusan manajerial (penanda khusus `FORECAST` dipertahankan pada seri proyeksi 6 bulan ke depan):
1. **Executive Overview**: Ringkasan KPI ridership bulanan, `180` armada aktif, *Fare Revenue* (`Rp5.000/pax`), *Operating Cost* BBM + Pemeliharaan, `765` titik pemberhentian, *Farebox Recovery Ratio*, perbandingan APBD vs Kebutuhan Ideal `2022-2027` berbasis armada dan koridor, serta *Operational Productivity Matrix*.
2. **Geospatial Intelligence**: Peta koroplet `31` kecamatan Kota Surabaya dengan `18` marker **Terminal (Hub Utama)** interaktif (`hover` tooltip, `click` popup, serta panel **Daftar Terminal (Hub) Utama**), visualisasi non-klik `77` Halte Standar Bershelter dan `670` Bus Stop Sederhana, `18` trayek Surabaya interaktif dengan popup deskripsi rute serta armada aktif, cakupan `400 m` yang dapat diatur, dan panel **Rekomendasi Trayek Baru (Dari Mana ke Mana)** untuk `5` koridor O-D prioritas (*Kenjeran*, *Semampir*, *Sawahan*, *Karang Pilang*, *Tambaksari*) lengkap dengan jalur putus-putus pada peta.
3. **Ridership Analytics**: Tren bulanan (`104` bulan Suroboyo Bus, `42` bulan WiraWiri), pertumbuhan YoY/MoM, *rolling average* 3M & 12M, *seasonal heatmap*, dan tabel performa koridor (`R1-R5`, `FD 02-FD 14`).
4. **Operational Performance**: Rekonstruksi armada historis, produktivitas koridor, estimasi trip, *vehicle-km*, `Pax/Trip`, `Pax/Unit/Hari`, konsumsi BBM, biaya operasional per penumpang, dan FBR per layanan.
5. **Asset Management**: Inventarisasi dan estimasi nilai penggantian armada serta infrastruktur (`765` titik pemberhentian), rincian **Kapasitas Maks / Unit** (`60 / 11 / 15 / 24` pax) dengan total kapasitas serentak `4.293` pax pada `180` armada aktif, jadwal pemeliharaan, dan register aset.
6. **Forecasting**: Evaluasi 5 model peramalan (*Naive*, *Seasonal Naive*, *Moving Average 3M*, *Holt-Winters*, *SARIMA*) pada *chronological holdout* `2026-06..2026-11`, proyeksi 6 bulan (`2026-12..2027-05`) berlabel `FORECAST`, serta deteksi anomali `Rolling Z-score` dan `IQR`.
7. **Scenario Analysis**: Simulator **Alokasi Budget Tahunan (Rp)** dengan nilai awal rencana 2027 (`Rp378.000.000.000`) dan indikator status langsung `UNDERBUDGET` vs `OVERBUDGET`, pertumbuhan ridership berbasis kapasitas penumpang armada tambahan (`60/11/15/24` pax × ritase harian × *Load Factor* default `55%` × hari operasi), sensitivitas 6 penggerak biaya/pendapatan, serta ekspor skenario CSV/JSON.

## Link Penting

| Komponen | Tautan | Status |
|---|---|---|
| **Repositori GitHub** | https://github.com/naminai/FP-STI | Aktif (`main`, tag baseline `pre-performance-dashboard-redesign`) |
| **GitHub Project Board** | https://github.com/users/naminai/projects/4 | Aktif |
| **Daftar Task (Issues)** | https://github.com/naminai/FP-STI/issues | Aktif |
| **Dashboard Web (Vercel - Utama)** | https://dashboard-sti.vercel.app | Aktif (Production `main`, Auto-deploy Git) |
| **Dashboard Web (Vercel - Mirror Sebelumnya)** | https://fp-sti.vercel.app | Aktif (Project tim terpisah) |
| **Google Colab (One-Click GitHub `main`)** | [Buka Langsung di Google Colab](https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb) | Aktif (Launch langsung dari branch `main`) |
| **Google Colab (Drive Tim)** | [Google Colab Notebook (Drive)](https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing) | Aktif (Salinan Google Drive) |
| **Notebook CRISP-DM SPTI** | [notebooks/FP_STI_CRISP_DM.ipynb](notebooks/FP_STI_CRISP_DM.ipynb) | Aktif (Eksekusi Lokal & [Colab GitHub](https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb)) |

Catatan deployment: `https://dashboard-sti.vercel.app` adalah deployment produksi utama SPTI (`prj_bjNHL1dQZw3YAYKo8of5Os2QJDkY`) yang ter-deploy otomatis dari direktori `dashboard/` pada branch `main` repositori `naminai/FP-STI`, sedangkan tag `pre-performance-dashboard-redesign` (`fe7ffad`) dipertahankan sebagai titik rollback ke baseline metropolitan.

## Anggota Kelompok

| Anggota | Peran | Fokus Utama |
|---|---|---|
| **Donny** | Project Management & Dashboard Developer | Setup GitHub, manajemen proyek, integrasi dataset, pembuatan dashboard web (Vercel), final submission |
| **Zufar** | Dashboard UI/UX Designer | Perancangan tampilan dashboard, wireframe, layout, palet warna, tipografi, pemilihan visualisasi |
| **Anjely** | Google Colab & Data Science Analyst | Penyusunan Google Colab, analisis CRISP-DM, pengolahan data, pemodelan, interpretasi, dan implikasi manajerial |

Pengumpulan data, referensi, dan peninjauan akhir dikerjakan bersama sesuai pembagian task di GitHub Project.

## Struktur Folder

- `references/` : Daftar referensi dan sumber bacaan (bersama)
- `data/raw/` : Dataset mentah hasil pengumpulan awal BPS, Kemendagri, HDX, OSM, dan Dishub (bersama)
- `data/assumptions/` : `10` tabel parameter asumsi untuk armada aktif per koridor, kapasitas & inventaris armada, harga aset, umur ekonomis, alokasi APBD `2022-2027`, tarif `Rp5.000/pax`, riwayat armada, BBM, operasi, dan pemeliharaan
- `data/estimated/` : `5` dataset hasil pemodelan SPTI (`spti_asset_register.csv`, `spti_financial_monthly.csv`, `spti_infrastructure_assets.csv`, `spti_operational_monthly.csv`, `spti_ridership_forecast.csv`)
- `data/processed/` : Dataset siap saji (`spti_dashboard_data.json`, `surabaya_boundaries.geojson`, `surabaya_routes.geojson`, `surabaya_stops_assets.geojson`, beserta arsip `master_dataset.csv` & `dashboard_data.json`)
- `data/metadata/` & `metadata/` : Registri sumber (`source_registry.csv`), registri estimasi (`estimation_registry.csv`), kamus data, dan manifest SHA-256
- `dashboard/` : Aplikasi web React + Vite + Tailwind + Leaflet + Recharts (`7` halaman aktif pada `src/components/pages/`), utilitas perhitungan `src/utils/sptiCalc.js`, aset statis `public/data/`, dan endpoint serverless `api/transit-data.js`
- `docs/` : Spesifikasi desain dashboard, tangkapan layar komparasi `comparison/before/` & `comparison/after/`, laporan pengujian Playwright E2E ([`docs/testing/dashboard_test_report.md`](docs/testing/dashboard_test_report.md)), dokumentasi metodologi, dan panduan penyelarasan karya ilmiah ([`docs/research_paper_alignment.md`](docs/research_paper_alignment.md))
- `scripts/` : Pipeline pengumpulan data, `build_spti_dataset.py`, `validate_spti_data.py`, `validate_no_fake_data.py`, dan sinkronisasi Colab-GitHub
- `notebooks/` : Notebook CRISP-DM [`FP_STI_CRISP_DM.ipynb`](notebooks/FP_STI_CRISP_DM.ipynb) dan panduan sel Colab [`COLAB_INTEGRATION_SNIPPET.md`](notebooks/COLAB_INTEGRATION_SNIPPET.md)
- `outputs/` : Keluaran model CRISP-DM Colab (`model_results.csv`, `regional_priority.csv`, `crisp_dm_summary.json`)

## Alur Integrasi 3-Arah (Google Colab - GitHub - Vercel)

```mermaid
flowchart LR
  C["Google Colab / Notebooks (notebooks/)"] -->|"1. Tarik data publik via colab_github_sync.py"| G["GitHub naminai/FP-STI (data/processed/)"]
  C -->|"2. Push hasil CRISP-DM (outputs/)"| G
  G -->|"3. CI & Validasi: build_spti_dataset.py / validate_spti_data.py"| A["GitHub Actions (sync-dashboard-data.yml)"]
  A -->|"4. Sinkronkan dashboard/public/data/ & auto-deploy"| V["Vercel Utama (dashboard-sti.vercel.app)"]
  G -.->|"5. Live fetch /api/transit-data"| V
```

- **Reproduksibilitas:** Repositori `naminai/FP-STI` bersifat publik sehingga Google Colab dan notebook [`notebooks/FP_STI_CRISP_DM.ipynb`](notebooks/FP_STI_CRISP_DM.ipynb) dapat menjalankan `Run All` dan menarik dataset olahan tanpa token.
- **Validasi Integritas:** Jalankan `python scripts/build_spti_dataset.py` dan `python scripts/validate_spti_data.py` untuk memverifikasi kelengkapan `31` kecamatan Kota Surabaya, `180` armada aktif (`4.293` pax kapasitas serentak), `765` titik pemberhentian terdeduplikasi, `18` rute Surabaya, `5` rekomendasi trayek baru, `Kebutuhan Ideal` hingga `Rp660 M` pada 2027, kesamaan SHA-256 `dashboard/public/data/`, serta nol `NaN` pada JSON dashboard.
