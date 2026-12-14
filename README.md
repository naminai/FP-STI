# FP-STI: Public Transport Intelligence

Analisis Potensi Kebutuhan dan Kesenjangan Pelayanan Transportasi Umum di Kota Surabaya dan Daerah Penyangga Menggunakan Metodologi CRISP-DM.

## Latar Belakang

Kota Surabaya menjadi pusat aktivitas kerja, pendidikan, perdagangan, dan layanan jasa yang terhubung erat dengan wilayah sekitarnya, terutama Kabupaten Sidoarjo dan Kabupaten Gresik. Pergerakan penduduk setiap hari melintasi batas administratif kota dan kabupaten, sehingga layanan transportasi umum perlu dilihat sebagai satu kesatuan kawasan metropolitan.

Di lapangan, informasi mengenai karakteristik penduduk, pusat aktivitas masyarakat, dan ketersediaan layanan transportasi umum masih tersebar di berbagai sumber. Kondisi ini menyulitkan perencana maupun pemangku kepentingan untuk melihat wilayah mana yang memiliki kebutuhan mobilitas tinggi tetapi belum terlayani secara seimbang.

Proyek ini disusun untuk memetakan potensi kebutuhan perjalanan, meninjau ketersediaan layanan angkutan umum, serta mengidentifikasi indikasi kesenjangan pelayanan di kawasan Surabaya, Sidoarjo, dan Gresik. Hasil analisis dirangkum ke dalam notebook Google Colab dan dashboard web (Vercel) agar mudah dibaca untuk mendukung keputusan pengembangan layanan.

## Link Penting

| Komponen | Tautan | Status |
|---|---|---|
| **Repositori GitHub** | https://github.com/naminai/FP-STI | Aktif |
| **GitHub Project Board** | https://github.com/users/naminai/projects/4 | Aktif |
| **Daftar Task (Issues)** | https://github.com/naminai/FP-STI/issues | Aktif |
| **Dashboard Web (Vercel - Utama)** | https://fp-sti.vercel.app | Aktif |
| **Dashboard Web (Vercel - Backup)** | https://dashboard-sti.vercel.app | Aktif (Auto-deploy Git) |
| **Google Colab** | [Google Colab Notebook](https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing) | Aktif |

Catatan: `dashboard-sti.vercel.app` adalah mirror backup milik Donny yang di-deploy otomatis langsung dari direktori `dashboard/` pada repositori `naminai/FP-STI`.

## Anggota Kelompok

| Anggota | Peran | Fokus Utama |
|---|---|---|
| **Donny** | Project Management & Dashboard Developer | Setup GitHub, manajemen proyek, integrasi dataset, pembuatan dashboard web (Vercel), final submission |
| **Zufar** | Dashboard UI/UX Designer | Perancangan tampilan dashboard, wireframe, layout, palet warna, tipografi, pemilihan visualisasi |
| **Anjely** | Google Colab & Data Science Analyst | Penyusunan Google Colab, analisis CRISP-DM, pengolahan data, pemodelan, interpretasi, dan implikasi manajerial |

Pengumpulan data, referensi, dan peninjauan akhir dikerjakan bersama sesuai pembagian task di GitHub Project.

## Struktur Folder

Seluruh folder di bawah ini disiapkan agar setiap anggota dapat langsung mengunggah hasil pekerjaannya sesuai pembagian task:

- `references/` : Daftar referensi dan sumber bacaan (bersama)
- `data/raw/` : Dataset mentah hasil pengumpulan awal (bersama)
- `data/processed/` : Dataset bersih dan master dataset hasil integrasi (Donny)
- `dashboard/` : Wireframe, panduan desain tampilan, dan aset pendukung dashboard (Zufar dan Donny)
- `scripts/` : Skrip pengumpulan data BPS, halte/rute trayek, validasi, dan sinkronisasi Colab-GitHub
- `notebooks/` : Notebook analisis CRISP-DM dan panduan sel Colab (`COLAB_INTEGRATION_SNIPPET.md`) (Anjely)
- `outputs/` : Keluaran model CRISP-DM (`model_results.csv`, `regional_priority.csv`, `crisp_dm_summary.json`) (Anjely dan bersama)
- `project_management/` : Catatan manajemen proyek dan dokumentasi pendukung (Donny dan bersama)

## Alur Integrasi 3-Arah (Google Colab - GitHub - Vercel)

```mermaid
flowchart LR
  C["Google Colab (notebooks/)"] -->|"1. Tarik data publik via colab_github_sync.py"| G["GitHub naminai/FP-STI (data/processed/)"]
  C -->|"2. Push hasil CRISP-DM (outputs/)"| G
  G -->|"3. Event CI: merge_colab_outputs.py & validate_no_fake_data.py"| A["GitHub Actions (sync-dashboard-data.yml)"]
  A -->|"4. Sinkronkan dashboard/public/data/ & build"| V["Vercel Utama (fp-sti.vercel.app)"]
  A -->|"4b. Auto-deploy Git (dashboard/)"| VB["Vercel Backup (dashboard-sti.vercel.app)"]
  G -.->|"5. Live fetch /api/transit-data"| V
  G -.->|"5b. Live fetch /api/transit-data"| VB
```

- **Reproduksibilitas:** Repositori `naminai/FP-STI` bersifat publik sehingga Google Colab dapat menjalankan `Run All` dan menarik dataset olahan lewat `scripts/colab_github_sync.py` tanpa token. Panduan sel lengkap dan kontrak skema keluaran CRISP-DM tersedia pada [notebooks/COLAB_INTEGRATION_SNIPPET.md](notebooks/COLAB_INTEGRATION_SNIPPET.md), dan setiap pembaruan ke `main` diperiksa oleh `scripts/validate_no_fake_data.py` melalui `.github/workflows/sync-dashboard-data.yml`.
- **Layer Trayek Aktif:** Peta dashboard memvisualisasikan jalur rute Suroboyo Bus, WiraWiri Suroboyo, dan Trans Jatim dari `data/processed/transport_routes.geojson` (dibangun oleh `scripts/fetch_routes.py`) beserta informasi trayek yang melintasi tiap kecamatan.
