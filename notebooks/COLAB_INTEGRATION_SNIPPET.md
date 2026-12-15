# Panduan Integrasi Google Colab - GitHub - Vercel (`naminai/FP-STI`)

Dokumen ini berisi potongan sel siap salin untuk [Google Colab Notebook](https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing) (Issue #18 - Analisis CRISP-DM) serta referensi notebook lokal [`notebooks/FP_STI_CRISP_DM.ipynb`](FP_STI_CRISP_DM.ipynb) untuk evaluasi kinerja Kota Surabaya (`feature/surabaya-performance-intelligence`). Seluruh skrip sinkronisasi terhubung dengan modul [`scripts/colab_github_sync.py`](../scripts/colab_github_sync.py) pada repositori publik `naminai/FP-STI`.

---

## 1. Cell Header Markdown (Letakkan di Paling Atas Notebook)

Salin blok Markdown berikut ke cell pertama di Google Colab:

```markdown
# Analisis Potensi Kebutuhan dan Kesenjangan Pelayanan Transportasi Umum Kawasan Metropolitan Surabaya (CRISP-DM)

Analisis pemetaan potensi kebutuhan perjalanan, ketersediaan infrastruktur angkutan umum, dan kesenjangan pelayanan pada 67 kecamatan di Kota Surabaya, Kabupaten Sidoarjo, dan Kabupaten Gresik menggunakan metodologi **CRISP-DM**.

- **Repositori GitHub:** [https://github.com/naminai/FP-STI](https://github.com/naminai/FP-STI)
- **GitHub Project Board:** [https://github.com/users/naminai/projects/4](https://github.com/users/naminai/projects/4)
- **Dashboard Web (Vercel - Utama):** [https://fp-sti.vercel.app](https://fp-sti.vercel.app)
- **Dashboard Web (Vercel - Backup):** [https://dashboard-sti.vercel.app](https://dashboard-sti.vercel.app)

**Tim Penyusun:**
- **Donny** - Project Management & Dashboard Developer
- **Zufar** - Dashboard UI/UX Designer
- **Anjely** - Google Colab & Data Science Analyst
```

---

## 2. Cell 0 - Setup & Tarik Dataset Terbaru dari GitHub (`Run All` Tanpa Token)

Karena repositori `naminai/FP-STI` bersifat **publik**, sel ini dapat langsung dijalankan saat `Runtime -> Run all` **tanpa memerlukan token apa pun**. Skrip `colab_github_sync.py` otomatis diunduh dari branch `main` lalu mengambil dataset olahan terbaru.

```python
import os
import urllib.request
import pandas as pd

GITHUB_OWNER = "naminai"
GITHUB_REPO = "FP-STI"
GITHUB_BRANCH = "main"

SYNC_SCRIPT_URL = (
    f"https://raw.githubusercontent.com/{GITHUB_OWNER}/{GITHUB_REPO}/{GITHUB_BRANCH}"
    "/scripts/colab_github_sync.py"
)
urllib.request.urlretrieve(SYNC_SCRIPT_URL, "colab_github_sync.py")

from colab_github_sync import (
    get_github_token,
    load_csv_from_github,
    load_geojson_from_github,
    validate_colab_outputs,
    push_file_to_github,
    verify_vercel_sync,
)

# Token opsional untuk operasi baca (hanya diperlukan saat push ke GitHub)
GITHUB_TOKEN = get_github_token()

# Tarik dataset utama (67 kecamatan di Surabaya, Sidoarjo, Gresik)
df_master = load_csv_from_github(
    repo_path="data/processed/master_dataset.csv",
    owner=GITHUB_OWNER,
    repo=GITHUB_REPO,
    branch=GITHUB_BRANCH,
    token=GITHUB_TOKEN,
)
df_ridership = load_csv_from_github(
    repo_path="data/processed/ridership_monthly.csv",
    owner=GITHUB_OWNER,
    repo=GITHUB_REPO,
    branch=GITHUB_BRANCH,
    token=GITHUB_TOKEN,
)
admin_geojson = load_geojson_from_github(
    repo_path="data/processed/administrative_boundaries.geojson",
    owner=GITHUB_OWNER,
    repo=GITHUB_REPO,
    branch=GITHUB_BRANCH,
    token=GITHUB_TOKEN,
    as_gdf=False,
)
routes_geojson = load_geojson_from_github(
    repo_path="data/processed/transport_routes.geojson",
    owner=GITHUB_OWNER,
    repo=GITHUB_REPO,
    branch=GITHUB_BRANCH,
    token=GITHUB_TOKEN,
    as_gdf=False,
)

assert len(df_master) == 67, f"Jumlah baris harus 67, ditemukan {len(df_master)}"
assert df_master["bps_region_code"].nunique() == 67, "bps_region_code harus unik (67 kecamatan)"

print(f"Master dataset berhasil dimuat: {df_master.shape[0]} kecamatan, {df_master.shape[1]} kolom")
print(f"Data penumpang bulanan dimuat: {df_ridership.shape[0]} baris")
print(f"Layer batas kecamatan: {len(admin_geojson.get('features', []))} poligon")
print(f"Layer rute trayek: {len(routes_geojson.get('features', []))} trayek")
df_master.head(3)
```

---

## 3. Kontrak Output Skema CRISP-DM (`outputs/`)

Agar hasil pemodelan CRISP-DM di Colab dapat digabungkan otomatis oleh `scripts/merge_colab_outputs.py` dan lulus pemeriksaan `scripts/validate_no_fake_data.py`, pastikan notebook menghasilkan tepat **3 berkas** berikut di dalam folder `outputs/`:

### A. `outputs/model_results.csv`
| Kolom Wajib | Tipe | Aturan Validasi |
|---|---|---|
| `bps_region_code` | `str` | Tepat 67 kode unik sesuai `master_dataset.csv` (contoh `"35.78.10"`). |
| `cluster_id` | `int` / `str` | ID klaster hasil pemodelan (tidak boleh `NaN`). |
| `cluster_label` | `str` | Label deskriptif klaster (tidak boleh kosong atau `NaN`). |

### B. `outputs/regional_priority.csv`
| Kolom Wajib | Tipe | Aturan Validasi |
|---|---|---|
| `bps_region_code` | `str` | Tepat 67 kode unik sesuai `master_dataset.csv`. |
| `final_priority_rank` | `int` | Peringkat unik `1` sampai `67` tanpa duplikat dan tanpa `NaN`. |
| `final_priority_tier` | `str` | Kategori prioritas (contoh: `"Prioritas Tinggi"`, `"Prioritas Menengah"`, `"Relatif Terlayani"`). |
| `recommended_intervention` | `str` | Rekomendasi intervensi layanan untuk tiap kecamatan (tidak boleh `NaN`). |

### C. `outputs/crisp_dm_summary.json`
| Kunci Wajib | Tipe | Aturan Validasi |
|---|---|---|
| `model_name` | `str` | Nama model/algoritma CRISP-DM terpilih (contoh `"K-Means (k=3)"`). |
| `k_clusters` | `int` | Jumlah klaster (`>= 2`). |
| `silhouette_score` | `float` | Wajib berada di rentang `-1.0 <= silhouette_score <= 1.0`. |
| `davies_bouldin_index` | `float` | Wajib `>= 0.0`. |
| `calinski_harabasz_index` | `float` | Wajib `>= 0.0`. |
| `features_used` | `list[str]` | Daftar nama kolom fitur dari `master_dataset.csv` yang dipakai dalam model. |
| `cluster_profiles` | `list[dict]` | Ringkasan profil tiap klaster (`cluster_id`, `cluster_label`, `count`, rata-rata indikator). |
| `generated_at_wib` | `str` | Waktu pembuatan model dalam format ISO-8601 zona waktu WIB (`+07:00`). |

> **Catatan Keamanan & Kualitas Data:** Dilarang menyertakan nilai buatan/placeholder maupun token GitHub (`ghp_`, `github_pat_`) di dalam berkas CSV, JSON, maupun kode notebook.

---

## 4. Cell Export, Validasi & Push ke GitHub (`colab_github_sync.py`)

### Persiapan Token (Sekali Saja di Google Colab)
1. Buat **Fine-Grained Personal Access Token** di GitHub (`Settings -> Developer settings -> Personal access tokens -> Fine-grained tokens`) dengan akses khusus ke repositori `naminai/FP-STI` dan izin **Repository permissions -> Contents: Read and write**.
2. Di panel kiri Google Colab, buka ikon **Kunci (Secrets)**, tambahkan secret bernama `GITHUB_TOKEN`, tempel token Anda, lalu aktifkan toggle **Notebook access**.

### Cell Ekspor, Validasi, dan Push Otomatis
Sesuaikan variabel `model_results_df`, `regional_priority_df`, dan `crisp_dm_summary` dengan objek hasil pemodelan CRISP-DM pada sel analisis Anda sebelum menjalankan blok ini:

```python
import json
import os
from datetime import datetime, timezone, timedelta

os.makedirs("outputs", exist_ok=True)

# Pastikan tipe bps_region_code tetap string sebelum ekspor
model_results_df["bps_region_code"] = model_results_df["bps_region_code"].astype(str).str.strip()
regional_priority_df["bps_region_code"] = regional_priority_df["bps_region_code"].astype(str).str.strip()

# Tambahkan timestamp WIB jika belum terisi pada crisp_dm_summary
if "generated_at_wib" not in crisp_dm_summary:
    wib_tz = timezone(timedelta(hours=7))
    crisp_dm_summary["generated_at_wib"] = datetime.now(wib_tz).isoformat(timespec="seconds")

# Validasi skema 67 kecamatan dan batas metrik sebelum menulis dan push
validation_status = validate_colab_outputs(
    model_df=model_results_df,
    priority_df=regional_priority_df,
    summary_dict=crisp_dm_summary,
    reference_codes=df_master["bps_region_code"].tolist(),
)
print("Validasi skema CRISP-DM lulus:", validation_status)

# Simpan ketiga berkas kontrak ke folder lokal outputs/
model_results_df.to_csv("outputs/model_results.csv", index=False)
regional_priority_df.to_csv("outputs/regional_priority.csv", index=False)
with open("outputs/crisp_dm_summary.json", "w", encoding="utf-8") as f:
    json.dump(crisp_dm_summary, f, indent=2, ensure_ascii=False)

# Push ke repositori GitHub
token = get_github_token()
last_commit_sha = None

if token:
    targets = [
        ("outputs/model_results.csv", "outputs/model_results.csv"),
        ("outputs/regional_priority.csv", "outputs/regional_priority.csv"),
        ("outputs/crisp_dm_summary.json", "outputs/crisp_dm_summary.json"),
    ]
    for local_path, repo_path in targets:
        resp = push_file_to_github(
            local_path=local_path,
            repo_path=repo_path,
            commit_message=f"chore(colab): update {repo_path} from CRISP-DM notebook",
            owner=GITHUB_OWNER,
            repo=GITHUB_REPO,
            branch=GITHUB_BRANCH,
            token=token,
        )
        if isinstance(resp, dict):
            last_commit_sha = (
                resp.get("commit", {}).get("sha")
                or resp.get("commit_sha")
                or resp.get("sha")
                or last_commit_sha
            )
        elif isinstance(resp, str):
            last_commit_sha = resp
        print(f"Berhasil push: {repo_path}")
else:
    print(
        "GITHUB_TOKEN belum tersedia di Colab Secrets. "
        "Silakan unduh 3 berkas dari folder outputs/ lalu unggah manual via GitHub Web UI."
    )
```

### Alternatif Fallback via GitHub Web UI (Jika Tanpa `GITHUB_TOKEN`)
Jika `GITHUB_TOKEN` belum diatur di Colab Secrets, unduh ketiga berkas dari Colab menggunakan perintah berikut:

```python
from google.colab import files

files.download("outputs/model_results.csv")
files.download("outputs/regional_priority.csv")
files.download("outputs/crisp_dm_summary.json")
```

Setelah terunduh ke komputer:
1. Buka repositori [https://github.com/naminai/FP-STI](https://github.com/naminai/FP-STI) lalu masuk ke folder `outputs/`.
2. Klik **Add file -> Upload files**, pilih ketiga berkas tersebut (`model_results.csv`, `regional_priority.csv`, `crisp_dm_summary.json`).
3. Pilih **Commit directly to the `main` branch** dan klik **Commit changes**.

---

## 5. Cell Verifikasi Sinkronisasi Vercel & Simpan Notebook ke GitHub

### A. Verifikasi Sinkronisasi Dashboard Vercel (`verify_vercel_sync()`)
Setelah berkas `outputs/` masuk ke branch `main`, GitHub Actions akan menjalankan `merge_colab_outputs.py`, `validate_no_fake_data.py`, memperbarui `data/processed/` serta `dashboard/public/data/`, dan membangun ulang dashboard. Jalankan sel ini setelah sekitar 1-2 menit untuk memastikan API dashboard utama (`https://fp-sti.vercel.app`) dan mirror backup (`https://dashboard-sti.vercel.app`) membaca commit terbaru:

```python
verify_vercel_sync(
    vercel_url="https://fp-sti.vercel.app",
    expected_sha=last_commit_sha,
    backup_vercel_url="https://dashboard-sti.vercel.app",
)
```

### B. Simpan Notebook `.ipynb` Final ke Folder `notebooks/` (3 Langkah)
Setelah seluruh sel di Google Colab selesai dijalankan dan tervalidasi tanpa error, simpan salinan final `.ipynb` ke repositori GitHub:

1. Pada menu Google Colab, klik **File -> Save a copy in GitHub**.
2. Pada kolom **Repository**, pilih **`naminai/FP-STI`** dan pastikan **Branch** adalah **`main`** (atau **`feature/surabaya-performance-intelligence`** untuk pratinjau redesign SPTI).
3. Isi **File path** dengan `notebooks/FP_STI_CRISP_DM.ipynb` (atau `notebooks/FP_STI_CRISP_DM_Analysis.ipynb` untuk arsip 67-kecamatan), tulis pesan commit (misalnya `docs(notebook): add final CRISP-DM analysis notebook`), lalu klik **OK**.

---

## 6. Sinkronisasi Dataset Surabaya Public Transport Intelligence (`?mode=spti`)

Untuk pemodelan kinerja operasional, finansial, aset, dan peramalan Kota Surabaya (31 kecamatan) pada [`notebooks/FP_STI_CRISP_DM.ipynb`](FP_STI_CRISP_DM.ipynb), dataset SPTI dapat dimuat langsung dari branch kerja atau GitHub tanpa token:

```python
import json
import urllib.request

SPTI_BRANCH = "feature/surabaya-performance-intelligence"  # ubah ke "main" setelah merge
SPTI_JSON_URL = (
    f"https://raw.githubusercontent.com/{GITHUB_OWNER}/{GITHUB_REPO}/{SPTI_BRANCH}"
    "/data/processed/spti_dashboard_data.json"
)
with urllib.request.urlopen(SPTI_JSON_URL, timeout=30) as resp:
    spti_data = json.loads(resp.read().decode("utf-8"))

print("SPTI version:", spti_data.get("metadata", {}).get("schema_version"))
print("Fleet baseline units:", len(spti_data.get("fleet_baseline", [])))
print("Operational monthly rows:", len(spti_data.get("operational_monthly", [])))
```

Verifikasi endpoint produksi (`https://fp-sti.vercel.app/api/transit-data?mode=spti&meta=1` dan `https://dashboard-sti.vercel.app/api/transit-data?mode=spti&meta=1`) tetap menggunakan kedua URL Vercel resmi di atas.
