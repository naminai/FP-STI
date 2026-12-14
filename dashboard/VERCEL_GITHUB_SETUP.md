# Panduan Deploy Vercel & Integrasi 3-Arah (`naminai/FP-STI`)

Dashboard ini terhubung dalam alur integrasi 3-arah (**Google Colab -> GitHub -> Vercel**) dengan arsitektur dual-Vercel sehingga perubahan data olahan maupun hasil pemodelan CRISP-DM pada repositori publik `naminai/FP-STI` otomatis tersinkronisasi ke kedua endpoint web:
- **Dashboard Utama (Zufar):** [https://fp-sti.vercel.app](https://fp-sti.vercel.app)
- **Dashboard Backup (Donny / Team `STI-BERANI`):** [https://dashboard-sti.vercel.app](https://dashboard-sti.vercel.app)

---

## Arsitektur Dual-Vercel

1. **Endpoint Utama (`https://fp-sti.vercel.app`)**: Project Vercel utama milik Zufar yang melayani runtime dashboard dan endpoint serverless `/api/transit-data`.
2. **Endpoint Backup (`https://dashboard-sti.vercel.app`)**: Mirror produksi aktif milik Donny pada Vercel team `STI-BERANI`. Project ini terhubung langsung melalui **Vercel GitHub App** ke repositori `naminai/FP-STI` dengan **Root Directory** `dashboard/`, sehingga setiap `git push` ke branch `main` langsung memicu auto-deploy tanpa memerlukan secret deploy hook tambahan. Kedua deployment sama-sama menjalankan `/api/transit-data` untuk mengambil data terbaru dari `naminai/FP-STI`.

---

## Alur Kerja 3-Arah

1. **Google Colab (Issue #18)**: Notebook CRISP-DM mengambil `data/processed/master_dataset.csv` dan `data/processed/administrative_boundaries.geojson` langsung dari repo publik `naminai/FP-STI`, lalu menyimpan keluaran model ke `outputs/model_results.csv`, `outputs/regional_priority.csv`, dan `outputs/crisp_dm_summary.json`.
2. **GitHub (`naminai/FP-STI`)**: Setiap `push` ke branch `main` memicu GitHub Actions untuk menggabungkan output Colab (`merge_colab_outputs.py`), memvalidasi integritas data (`validate_no_fake_data.py`), menyalin bundel ke `dashboard/public/data/`, dan membangun ulang aplikasi Vite.
3. **Vercel (`/api/transit-data`)**: Serverless function mengambil commit terbaru secara langsung dari GitHub tanpa perlu redeploy manual.

---

## Mekanisme 1: Live Runtime Sync (`/api/transit-data`)
Serverless function [api/transit-data.js](api/transit-data.js) mengambil langsung berkas terbaru dari repo publik `naminai/FP-STI` branch `main`:
- `data/processed/dashboard_data.json`
- `data/processed/administrative_boundaries.geojson`
- `data/processed/transport_stops.geojson`
- `data/processed/transport_routes.geojson` (dimuat secara opsional dengan fallback aman apabila commit lama belum menyertakan berkas ini)

Frontend (`useDashboardData.js`) memantau commit terbaru tiap `45 detik` (`?meta=1`) dan saat tab browser dibuka kembali. Jika SHA commit `data/processed/` berubah di GitHub, data web ter-update otomatis tanpa reload halaman penuh.

### Variabel Environment di Vercel Dashboard
Buka **Vercel -> Project -> Settings -> Environment Variables**:

| Key | Value | Keterangan |
| :--- | :--- | :--- |
| `GITHUB_OWNER` | `naminai` | Pemilik repositori (default: `naminai`) |
| `GITHUB_REPO` | `FP-STI` | Nama repositori publik (default: `FP-STI`) |
| `GITHUB_BRANCH` | `main` | Branch sumber data (default: `main`) |
| `GITHUB_TOKEN` | `<GitHub Fine-Grained PAT>` | **Opsional** untuk peningkatan batas rate-limit GitHub API (repo sudah bersifat *public*, sehingga `/api/transit-data` tetap berjalan tanpa token) |

> Apabila GitHub API terkena rate-limit atau tidak terjangkau, web tidak akan error dan otomatis memakai bundel statis `./data/*.json` / `./data/*.geojson`.

---

## Mekanisme 2: GitHub Actions Auto-Sync + Auto-Redeploy
Workflow [.github/workflows/sync-dashboard-data.yml](../.github/workflows/sync-dashboard-data.yml) aktif otomatis setiap `git push` ke `main` pada berkas terkait data, skrip, notebook, atau dashboard:
1. Menjalankan `python scripts/merge_colab_outputs.py` dan `python scripts/validate_no_fake_data.py`.
2. Menyalin berkas terbaru dari `data/processed/` (`dashboard_data.json`, `administrative_boundaries.geojson`, `transport_stops.geojson`, dan `transport_routes.geojson`) ke `dashboard/public/data/`.
3. Menguji `npm ci` dan `npm run build` di `dashboard/`.
4. Memicu **Vercel Deploy Hook** apabila secret `VERCEL_DEPLOY_HOOK_URL` diisi (opsional: tambahkan di **GitHub Repo -> Settings -> Secrets -> Actions**).

---

## Pengaturan Wajib di Vercel saat Import Repo
- **Framework Preset:** `Vite`
- **Root Directory:** `dashboard`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
