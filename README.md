# FP-STI: Surabaya Public Transport Intelligence (SPTI)

Analisis Kinerja Operasional, Finansial, Pengelolaan Aset, Peramalan, dan Konteks Spasial Transportasi Publik Kota Surabaya Menggunakan Metodologi CRISP-DM (dengan arsip cakupan metropolitan Surabaya - Sidoarjo - Gresik).

## Latar Belakang & Evolusi Proyek

Pada tahap awal (**Metropolitan Baseline**, tag `pre-performance-dashboard-redesign`), proyek ini memetakan potensi kebutuhan perjalanan dan kesenjangan layanan pada `67` kecamatan kawasan metropolitan (`Kota Surabaya 31`, `Kabupaten Sidoarjo 18`, `Kabupaten Gresik 18`).

Pada fase pengembangan **Surabaya Public Transport Intelligence (SPTI)** (branch/worktree `feature/surabaya-performance-intelligence` / `FP-STI-performance-redesign`), ruang lingkup evaluasi kinerja difokuskan secara mendalam pada **Kota Surabaya (`31` kecamatan, `3.003.860` jiwa, `334,50 km2`)** untuk layanan **Suroboyo Bus** (`2018-04..2026-11`) dan **WiraWiri Suroboyo** (`2023-06..2026-11`), sementara `Trans Jatim (K1/K2)` dan `10` stasiun kereta api dipertahankan sebagai konteks konektivitas eksternal (`Context Only`) dan dataset metropolitan `67` kecamatan tetap disimpan sebagai arsip.

Dashboard menyajikan `10` halaman analitis dengan pemisahan status data yang ketat (`ACTUAL`, `DERIVED`, `ESTIMATED`, `FORECAST`, `SYNTHETIC`, `UNAVAILABLE`):
1. **Executive Overview**: Ringkasan KPI ridership aktual, armada (`191` unit), pendapatan tarif, Cash OPEX, nilai penggantian aset, *Farebox Recovery Ratio*, serta *Dynamic Management Insights*.
2. **Geospatial Intelligence**: Peta koroplet `31` kecamatan Kota Surabaya, `765` situs halte hasil deduplikasi `35 m` (`EPSG:32749`), radius jangkauan `400 m` yang dapat diatur, dan layer konteks Trans Jatim + stasiun KA.
3. **Ridership Analytics**: Tren bulanan (`104` bulan SB, `42` bulan WW), YoY/MoM, *rolling average* 3M & 12M, *seasonal heatmap*, dan tabel `17` koridor (`R1-R5`, `FD 01-FD 13`).
4. **Operational Performance**: Rekonstruksi armada historis, *availability*, estimasi trip, *vehicle-km*, `Pax/Trip`, `Pax/Vehicle/Day`, dan konsumsi BBM.
5. **Financial Performance**: Pendapatan tarif efektif, 6 komponen *Cash OPEX*, penyusutan garis lurus non-kas, *Cash vs Economic Funding Gap*, serta sensitivitas `Low / Base / High`.
6. **Asset Management**: Register aset tingkat kategori (`Rolling Stock Rp168,05 M`, `Support Equipment Rp2,29 M`, `Infrastructure Rp18,30 M`, total `Rp188,64 M` pada skenario `Base`), penyusutan tahunan (`Rp17,87 M/thn`), dan audit halte.
7. **Forecasting**: Evaluasi 5 model (*Naive*, *Seasonal Naive*, *Moving Average 3M*, *Holt-Winters*, *SARIMA*) pada *chronological holdout* `2026-06..2026-11`, proyeksi 6 bulan (`2026-12..2027-05`), dan deteksi anomali `Rolling Z-score` & `IQR`.
8. **Scenario Analysis**: Simulator keputusan interaktif (penambahan armada/halte, tarif efektif, harga BBM, ketersediaan, asumsi pertumbuhan ridership independen) beserta analisis sensitivitas 6 penggerak.
9. **Data Explorer**: Penjelajah tabel interaktif untuk `10` dataset utama dengan pencarian, pengurutan, paginasi, filter status data, dan ekspor CSV UTF-8 BOM.
10. **Data & Methodology**: Dokumentasi CRISP-DM, formulasi matematis, `Source Registry`, `Estimation Registry`, batasan data, serta telemetri sinkronisasi GitHub/Colab/Vercel.

## Link Penting

| Komponen | Tautan | Status |
|---|---|---|
| **Repositori GitHub** | https://github.com/naminai/FP-STI | Aktif (`main` & `feature/surabaya-performance-intelligence`) |
| **GitHub Project Board** | https://github.com/users/naminai/projects/4 | Aktif |
| **Daftar Task (Issues)** | https://github.com/naminai/FP-STI/issues | Aktif |
| **Dashboard Web (Vercel - Utama)** | https://fp-sti.vercel.app | Aktif |
| **Dashboard Web (Vercel - Backup)** | https://dashboard-sti.vercel.app | Aktif (Auto-deploy Git) |
| **Google Colab** | [Google Colab Notebook](https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing) | Aktif |
| **Notebook CRISP-DM SPTI** | [notebooks/FP_STI_CRISP_DM.ipynb](notebooks/FP_STI_CRISP_DM.ipynb) | Aktif (Eksekusi Lokal & Colab) |

Catatan: `dashboard-sti.vercel.app` adalah mirror backup milik Donny (`prj_bjNHL1dQZw3YAYKo8of5Os2QJDkY`) yang di-deploy otomatis langsung dari direktori `dashboard/` pada repositori `naminai/FP-STI`, sedangkan pengembangan SPTI berada di branch/worktree `feature/surabaya-performance-intelligence` (`FP-STI-performance-redesign`) sambil menjaga kedua URL produksi tetap aktif pada baseline `fe7ffad`.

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
- `data/assumptions/` : 8 tabel parameter asumsi `Low / Base / High` untuk armada, tarif, operasi, BBM, umur ekonomis, dan pemeliharaan
- `data/estimated/` : Keluaran model operasional, finansial, register aset, audit halte, dan peramalan SPTI
- `data/processed/` : Dataset bersih (`spti_dashboard_data.json`, `surabaya_*.geojson`, serta arsip `master_dataset.csv` & `dashboard_data.json`)
- `data/metadata/` & `metadata/` : Registri sumber (`source_registry.csv`), registri estimasi (`estimation_registry.csv`), kamus data, dan manifest SHA-256
- `dashboard/` : Aplikasi web React + Vite + Tailwind + Leaflet + Recharts beserta endpoint serverless `api/transit-data.js`
- `docs/` : Spesifikasi desain dashboard, tangkapan layar komparasi `before/`, metodologi CRISP-DM/operasional/finansial/aset/peramalan, dan panduan penyelarasan karya ilmiah ([`docs/research_paper_alignment.md`](docs/research_paper_alignment.md))
- `scripts/` : Pipeline pengumpulan data, `build_spti_dataset.py`, `validate_spti_data.py`, `validate_no_fake_data.py`, dan sinkronisasi Colab-GitHub
- `notebooks/` : Notebook CRISP-DM [`FP_STI_CRISP_DM.ipynb`](notebooks/FP_STI_CRISP_DM.ipynb) dan panduan sel Colab [`COLAB_INTEGRATION_SNIPPET.md`](notebooks/COLAB_INTEGRATION_SNIPPET.md)
- `outputs/` : Keluaran model CRISP-DM Colab (`model_results.csv`, `regional_priority.csv`, `crisp_dm_summary.json`)

## Alur Integrasi 3-Arah (Google Colab - GitHub - Vercel)

```mermaid
flowchart LR
  C["Google Colab / Notebooks (notebooks/)"] -->|"1. Tarik data publik via colab_github_sync.py"| G["GitHub naminai/FP-STI (data/processed/)"]
  C -->|"2. Push hasil CRISP-DM (outputs/)"| G
  G -->|"3. CI & Validasi: build_spti_dataset.py / merge_colab_outputs.py"| A["GitHub Actions (sync-dashboard-data.yml)"]
  A -->|"4. Sinkronkan dashboard/public/data/ & build"| V["Vercel Utama (fp-sti.vercel.app)"]
  A -->|"4b. Auto-deploy Git (dashboard/)"| VB["Vercel Backup (dashboard-sti.vercel.app)"]
  G -.->|"5. Live fetch /api/transit-data (?mode=spti & default)"| V
  G -.->|"5b. Live fetch /api/transit-data (?mode=spti & default)"| VB
```

- **Reproduksibilitas:** Repositori `naminai/FP-STI` bersifat publik sehingga Google Colab dan notebook [`notebooks/FP_STI_CRISP_DM.ipynb`](notebooks/FP_STI_CRISP_DM.ipynb) dapat menjalankan `Run All` dan menarik dataset olahan tanpa token.
- **Validasi Integritas:** Jalankan `python scripts/build_spti_dataset.py` dan `python scripts/validate_spti_data.py` untuk memverifikasi kelengkapan `31` kecamatan Kota Surabaya, `191` armada baseline, `765` situs halte terdeduplikasi, serta nol `NaN` pada JSON dashboard.
