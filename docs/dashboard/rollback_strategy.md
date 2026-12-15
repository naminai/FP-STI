# Strategi Rollback & Isolasi Deployment

Dokumen ini mendefinisikan prosedur pemulihan cepat (*rollback*) untuk menjaga ketersediaan produksi pada `https://fp-sti.vercel.app` dan `https://dashboard-sti.vercel.app` selama maupun sesudah pengembangan di branch `feature/surabaya-performance-intelligence`.

---

## 1. Jangkar Pemulihan (*Recovery Anchors*)

| Komponen | Referensi Terverifikasi | Lokasi / Status |
|---|---|---|
| **Commit Produksi Stabil** | `fe7ffad95c5db5df943f58d07798b42e0900cfee` (`fe7ffad`) | Branch `main` |
| **Git Tag Baseline** | `pre-performance-dashboard-redesign` | Terpasang pada `fe7ffad` (di samping tag `pre-dashboard-redesign`) |
| **Worktree Produksi Utama** | `D:\kuliah\Semester_1\Sistem dan Teknologi Informasi\FINAL PROJECT FIX\FP-STI` | Tetap bersih di `main` (`fe7ffad`) selama pengembangan berlangsung |
| **Worktree Redesign Terisolasi** | `D:\kuliah\Semester_1\Sistem dan Teknologi Informasi\FINAL PROJECT FIX\FP-STI-performance-redesign` | Branch `feature/surabaya-performance-intelligence` |
| **Vercel Utama** | `https://fp-sti.vercel.app` | Project utama (Zufar) |
| **Vercel Backup (Mirror)** | `https://dashboard-sti.vercel.app` | Project `prj_bjNHL1dQZw3YAYKo8of5Os2QJDkY`, deployment baseline `dpl_6a28qDBzzpz6Eg3qhXYgcEsmbnAT` |

---

## 2. Prinsip Non-Destruktif & Isolasi

1. **Isolasi Worktree**: Seluruh pengembangan dilakukan di worktree `FP-STI-performance-redesign` pada branch `feature/surabaya-performance-intelligence`. Direktori `FP-STI` (`main`) tidak dimodifikasi sampai seluruh pengujian lulus dan penggabungan (*merge*) disetujui.
2. **Retensi Dataset Arsip**: Berkas dataset metropolitan awal (`data/processed/master_dataset.csv`, `data/processed/dashboard_data.json`, `data/processed/administrative_boundaries.geojson`, `data/processed/transport_stops.geojson`, `data/processed/transport_routes.geojson`) tidak dihapus atau ditimpa oleh pipeline SPTI baru (`spti_dashboard_data.json` dan berkas `surabaya_*.geojson`).
3. **Kompatibilitas API `/api/transit-data`**: Endpoint `dashboard/api/transit-data.js` mempertahankan perilaku default untuk mode lama (`dashboard_data.json`) dan hanya melayani payload SPTI ketika diminta secara eksplisit melalui query `?mode=spti`, sementara pemilihan branch membaca `VERCEL_GIT_COMMIT_REF || GITHUB_BRANCH || 'main'`.

---

## 3. Skenario & Prosedur Rollback

### Skenario A: Pembatalan Lokal Sebelum Merge ke `main`

Jika hasil QA pada worktree `FP-STI-performance-redesign` belum memenuhi kriteria kelulusan:
1. Produksi `main` (`fe7ffad`), `https://fp-sti.vercel.app`, dan `https://dashboard-sti.vercel.app` tidak terdampak karena branch fitur belum digabungkan.
2. Untuk mengulang branch fitur dari titik baseline tanpa menyentuh `main`:
   ```powershell
   git -C "D:\kuliah\Semester_1\Sistem dan Teknologi Informasi\FINAL PROJECT FIX\FP-STI-performance-redesign" reset --hard pre-performance-dashboard-redesign
   ```
   *(Jalankan hanya atas instruksi eksplisit setelah menyimpan perubahan yang diperlukan.)*

### Skenario B: Rollback Instan di Vercel (Zero-Downtime)

Jika pembaruan sudah ter-deploy ke produksi dan terjadi regresi antarmuka atau kegagalan runtime:
1. Buka **Vercel Dashboard -> Deployments** pada project `fp-sti` dan/atau `dashboard-sti` (`prj_bjNHL1dQZw3YAYKo8of5Os2QJDkY`).
2. Pilih deployment stabil terakhir sebelum merge (referensi mirror backup: `dpl_6a28qDBzzpz6Eg3qhXYgcEsmbnAT`, commit `fe7ffad`).
3. Klik menu aksi deployment tersebut lalu pilih **Promote to Production** (*Instant Rollback*). Lalu lintas web kembali melayani build `fe7ffad` dalam hitungan detik tanpa menunggu build ulang.

### Skenario C: Rollback Git pada Branch `main`

Jika regresi perlu dibatalkan permanen pada riwayat repositori `naminai/FP-STI`:
1. Pastikan posisi berada di repo utama pada branch `main`.
2. Gunakan `git revert` (non-destruktif terhadap riwayat publik) untuk membalikkan commit merge:
   ```powershell
   git checkout main
   git revert -m 1 <merge_commit_sha>
   git push origin main
   ```
3. Atau buat branch pemulihan langsung dari tag baseline `pre-performance-dashboard-redesign`:
   ```powershell
   git checkout -b hotfix/restore-pre-performance-redesign pre-performance-dashboard-redesign
   ```
4. Setelah push ke `main`, workflow `.github/workflows/sync-dashboard-data.yml` serta auto-deploy Vercel akan membangun ulang bundel `fe7ffad`.

---

## 4. Daftar Periksa Verifikasi Pasca-Rollback

1. `git rev-parse --short HEAD` pada branch target kembali ke commit stabil (`fe7ffad` atau commit revert yang terverifikasi).
2. `python scripts/validate_no_fake_data.py` menghasilkan exit code `0` (`VALIDATION PASSED`).
3. `GET /api/transit-data?meta=1` pada `https://fp-sti.vercel.app` dan `https://dashboard-sti.vercel.app` mengembalikan HTTP `200` dengan `mode: "github-live"` atau fallback `static-bundle` yang valid.
4. Uji render desktop (`1920x1080`) dan mobile (`390x844`) menampilkan 4 tab baseline tanpa error konsol.
