# Panduan Aktivasi Auto-Sync 0-Klik via CircleCI (`naminai/FP-STI`)

Pipeline [`.circleci/config.yml`](../../.circleci/config.yml) menggantikan GitHub Actions (yang terkunci billing) agar **setiap anggota tim yang mengunggah data baru ke `data/raw/` atau `data/assumptions/` di GitHub langsung memicu rebuild otomatis ke `data/processed/` -> Vercel & Google Colab ikut berubah tanpa perlu menjalankan skrip di laptop**.

---

## Setup 1 Kali Saja (Sekitar 2 Menit)

### 1. Buat GitHub Token untuk Auto-Push (`GITHUB_PUSH_TOKEN`)
1. Buka `https://github.com/settings/tokens?type=beta` -> klik **`Generate new token`**.
2. Isi:
   - **Token name:** `fp-sti-circleci-sync`
   - **Repository access:** `Only select repositories` -> pilih **`naminai/FP-STI`**
   - **Repository permissions -> Contents:** pilih **`Read and write`** *(wajib Read and write agar CircleCI bisa commit hasil olahan `data/processed/` kembali ke GitHub)*
3. Klik **`Generate token`** lalu salin kodenya (`github_pat_...`).

### 2. Hubungkan `naminai/FP-STI` di CircleCI
1. Buka `https://app.circleci.com/` -> klik **`Log In with GitHub`**.
2. Di menu kiri klik **`Projects`** -> cari **`naminai/FP-STI`** -> klik **`Set Up Project`**.
3. Pilih **`Fastest`** (CircleCI otomatis mendeteksi file `.circleci/config.yml` di branch `main`) -> ketik branch `main` -> klik **`Set Up Project`**.

### 3. Simpan `GITHUB_PUSH_TOKEN` di CircleCI
1. Di halaman proyek `FP-STI` di CircleCI, klik **`Project Settings`** (pojok kanan atas).
2. Di menu kiri klik **`Environment Variables`** -> klik **`Add Environment Variable`**:
   - **Name:** `GITHUB_PUSH_TOKEN`
   - **Value:** *(tempel token `github_pat_...` dari langkah 1)*
   - Klik **`Add Environment Variable`**.
3. *(Opsional)* Tambahkan juga `VERCEL_DEPLOY_HOOK_URL` jika ingin Vercel ikut melakukan build ulang selain sinkronisasi live API.

---

## Alur Kerja Tim Setelah Aktif (0-Klik)
1. Anggota mana pun (`@naminai`, `@zufaralii`, `@anjelywidyastuti20`) mengunggah/mengedit data baru di `data/raw/` atau `data/assumptions/` langsung lewat web GitHub -> Commit ke `main`.
2. CircleCI otomatis bangun -> menjalankan `scripts/build_spti_dataset.py` + `scripts/validate_spti_data.py` -> mem-push `data/processed/` & `dashboard/public/data/` kembali ke `main` dengan penanda `[ci skip]` (anti-loop).
3. **Dashboard Vercel (`https://dashboard-sti.vercel.app/`)** otomatis menampilkan data terbaru dalam ~15-60 detik, dan **Google Colab** otomatis memuat data terbaru saat `Runtime -> Run all`.
