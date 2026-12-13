# Panduan Deploy Vercel & Auto-Sync Data GitHub (`naminai/FP-STI`)

Dashboard ini dirancang agar **setiap perubahan data pada `naminai/FP-STI` (`data/processed/*.json` / `.geojson`) otomatis ter-update di web Vercel** melalui 2 mekanisme paralel:

---

## Mekanisme 1: Live Runtime Sync (`/api/transit-data`)
Serverless function [api/transit-data.js](api/transit-data.js) mengambil langsung berkas terbaru dari GitHub branch `main`:
- `data/processed/dashboard_data.json`
- `data/processed/administrative_boundaries.geojson`
- `data/processed/transport_stops.geojson`

Frontend (`useDashboardData.js`) memantau commit terbaru tiap `45 detik` (`?meta=1`) dan saat tab browser dibuka kembali. Jika SHA commit `data/processed/` berubah di GitHub, data web ter-update otomatis tanpa reload halaman penuh.

### Variabel Environment di Vercel Dashboard
Buka **Vercel -> Project -> Settings -> Environment Variables**, tambahkan:

| Key | Value | Keterangan |
| :--- | :--- | :--- |
| `GITHUB_OWNER` | `naminai` | Pemilik repositori |
| `GITHUB_REPO` | `FP-STI` | Nama repositori |
| `GITHUB_BRANCH` | `main` | Branch sumber data |
| `GITHUB_TOKEN` | `<GitHub Fine-Grained PAT>` | Wajib karena repo `naminai/FP-STI` bersifat *private* (izin: **Repository -> Contents: Read-only**) |

> Apabila `GITHUB_TOKEN` belum diisi, web tidak akan error dan otomatis memakai bundel statis `./data/*.json`.

---

## Mekanisme 2: GitHub Actions Auto-Sync + Auto-Redeploy
Workflow [.github/workflows/sync-dashboard-data.yml](../.github/workflows/sync-dashboard-data.yml) aktif otomatis setiap `git push` ke `main`:
1. Menyalin berkas terbaru dari `data/processed/` ke `dashboard/public/data/`.
2. Menguji `npm ci && npm run build`.
3. Memicu **Vercel Deploy Hook** (opsional: tambahkan secret `VERCEL_DEPLOY_HOOK_URL` di **GitHub Repo -> Settings -> Secrets -> Actions**).

---

## Pengaturan Wajib di Vercel saat Import Repo
- **Framework Preset:** `Vite`
- **Root Directory:** `dashboard`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
