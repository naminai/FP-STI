# Panduan Integrasi Google Colab - GitHub - Vercel (`naminai/FP-STI` SPTI R3)

Dokumen ini berisi potongan sel siap salin untuk menjalankan dan menyinkronkan analisis **Surabaya Public Transport Intelligence (SPTI R3)** pada branch `main` antara Google Colab, GitHub, dan dashboard web produksi.

**Tautan Utama SPTI R3 (`main`):**
- **Buka Notebook Langsung di Google Colab (One-Click GitHub):** [Launch `FP_STI_CRISP_DM.ipynb` di Colab](https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb)
- **Notebook Lokal Repositori:** [`notebooks/FP_STI_CRISP_DM.ipynb`](FP_STI_CRISP_DM.ipynb)
- **Google Colab (Salinan Drive Tim):** [Google Colab Notebook (Drive)](https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing)
- **Dashboard Web (Vercel - Utama):** [https://dashboard-sti.vercel.app](https://dashboard-sti.vercel.app)
- **Dashboard Web (Vercel - Mirror Sebelumnya):** [https://fp-sti.vercel.app](https://fp-sti.vercel.app)
- **Repositori & Modul Sinkronisasi:** [https://github.com/naminai/FP-STI](https://github.com/naminai/FP-STI) dan [`scripts/colab_github_sync.py`](../scripts/colab_github_sync.py)

> **Intisari Singkat:** Karena repositori `naminai/FP-STI` bersifat **publik**, siapa pun dapat membuka tautan Colab di atas lalu memilih `Runtime -> Run all` tanpa perlu memasukkan token GitHub. Semua dataset SPTI R3 otomatis ditarik langsung dari branch `main`.

---

## 1. Cell Header Markdown (Letakkan di Sel Paling Atas Notebook)

Salin blok Markdown berikut ke sel pertama notebook jika membuat salinan baru di Google Colab agar identitas analisis, cakupan wilayah, dan tautan produksi selalu seragam:

```markdown
# Surabaya Public Transport Intelligence (SPTI R3) - Analisis CRISP-DM

Evaluasi kinerja operasional, finansial, pengelolaan aset, peramalan penumpang, dan konteks spasial transportasi publik **Kota Surabaya (`31` kecamatan, `3.003.860` jiwa, `334,50 km2`)** untuk layanan **Suroboyo Bus** (`104` bulan) dan **WiraWiri Suroboyo** (`42` bulan) menggunakan metodologi **CRISP-DM**.

- **Buka di Google Colab:** [Launch dari GitHub `main`](https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb)
- **Repositori GitHub:** [https://github.com/naminai/FP-STI](https://github.com/naminai/FP-STI)
- **GitHub Project Board:** [https://github.com/users/naminai/projects/4](https://github.com/users/naminai/projects/4)
- **Dashboard Web (Utama):** [https://dashboard-sti.vercel.app](https://dashboard-sti.vercel.app)
- **Dashboard Web (Mirror Sebelumnya):** [https://fp-sti.vercel.app](https://fp-sti.vercel.app)

**Tim Penyusun:**
- **Donny** - Project Management & Dashboard Developer
- **Zufar** - Dashboard UI/UX Designer
- **Anjely** - Google Colab & Data Science Analyst
```

---

## 2. Cell 0 - Setup & Tarik Dataset SPTI R3 dari Branch `main` (`Run All` Tanpa Token)

Potongan kode berikut menarik seluruh file sumber utama SPTI R3 langsung dari `https://raw.githubusercontent.com/naminai/FP-STI/main/...` serta memverifikasi angka kunci baseline Kota Surabaya.

```python
import json
import urllib.request
import pandas as pd

GITHUB_OWNER = "naminai"
GITHUB_REPO = "FP-STI"
GITHUB_BRANCH = "main"
RAW_BASE_URL = f"https://raw.githubusercontent.com/{GITHUB_OWNER}/{GITHUB_REPO}/{GITHUB_BRANCH}"

# 1. Tarik JSON terintegrasi dashboard SPTI R3
with urllib.request.urlopen(f"{RAW_BASE_URL}/data/processed/spti_dashboard_data.json", timeout=30) as resp:
    spti_data = json.loads(resp.read().decode("utf-8"))

# 2. Tarik tabel asumsi & hasil pemodelan SPTI R3 dari branch main
df_budget = pd.read_csv(f"{RAW_BASE_URL}/data/assumptions/budget_allocation.csv")
df_fleet_baseline = pd.read_csv(f"{RAW_BASE_URL}/data/assumptions/fleet_baseline.csv")
df_operational = pd.read_csv(f"{RAW_BASE_URL}/data/estimated/spti_operational_monthly.csv")
df_financial = pd.read_csv(f"{RAW_BASE_URL}/data/estimated/spti_financial_monthly.csv")
df_forecast = pd.read_csv(f"{RAW_BASE_URL}/data/estimated/spti_ridership_forecast.csv")

# 3. Verifikasi cepat cakupan Surabaya & baseline operasional 2026
meta = spti_data["metadata"]
fleet_active = spti_data["active_fleet_corridors"]
stops_summary = spti_data["stop_points_summary"]
active_cap_total = int((df_fleet_baseline["active_quantity_2026"] * df_fleet_baseline["capacity_pax"]).sum())

assert meta["total_kecamatan"] == 31, f"Harus 31 kecamatan Surabaya, ditemukan {meta['total_kecamatan']}"
assert fleet_active["total_active"] == 180, f"Armada aktif harus 180 unit, ditemukan {fleet_active['total_active']}"
assert active_cap_total == 4293, f"Kapasitas serentak harus 4.293 pax, ditemukan {active_cap_total}"
assert stops_summary["total_physical_sites"] == 765, f"Titik henti harus 765, ditemukan {stops_summary['total_physical_sites']}"

print(f"Cakupan wilayah : {meta['geographic_scope']} | Populasi: {meta['total_population']:,} jiwa")
print(f"Armada aktif    : {fleet_active['total_active']} unit ({fleet_active['suroboyo_bus_active']} SB + {fleet_active['wirawiri_active']} WW) di {fleet_active['corridors_count']} koridor")
print(f"Kapasitas duduk : {active_cap_total:,} penumpang serentak")
print(f"Titik henti     : {stops_summary['total_physical_sites']} lokasi ({stops_summary['terminal']} Terminal, {stops_summary['standard_shelter']} Halte Standar Bershelter, {stops_summary['simple_stop']} Bus Stop Sederhana)")
print(f"Baris tabel     : budget={len(df_budget)}, fleet={len(df_fleet_baseline)}, operational={len(df_operational)}, financial={len(df_financial)}, forecast={len(df_forecast)}")
```

**Cara Membaca Hasil Sel di Atas:**
- Jika seluruh `assert` lolos tanpa pesan error, notebook sudah membaca data resmi SPTI R3 pada branch `main` (`31` kecamatan, `180` unit armada aktif, kapasitas `4.293` pax, `765` titik pemberhentian).
- Kolom `active_quantity_2026` dan `capacity_pax` di `data/assumptions/fleet_baseline.csv` menjadi dasar perhitungan kapasitas angkut armada (`60` pax Large Bus, `11` pax Gran Max, `15` pax HiAce, `24` pax Microbus).

---

## 3. Contoh Ringkasan KPI Operasional, Finansial, Anggaran, & Forecast

Setelah sel di atas berjalan, gunakan potongan berikut untuk memeriksa angka ringkasan utama yang tampil pada dashboard web (`https://dashboard-sti.vercel.app`):

```python
# Kinerja gabungan November 2026 (skenario referensi utama "base")
fin_nov = df_financial[(df_financial["year_month"] == "2026-11") & (df_financial["scenario"] == "base")]
total_pax = int(fin_nov["actual_passengers"].sum())
total_rev = float(fin_nov["fare_revenue_idr"].sum())
total_opex = float(fin_nov["operating_cost_idr"].sum())
fbr_pct = (total_rev / total_opex) * 100

print(f"November 2026 -> Penumpang: {total_pax:,} | Fare Revenue: Rp{total_rev/1e9:,.2f} M | Operating Cost: Rp{total_opex/1e9:,.2f} M | FBR: {fbr_pct:.2f}%")

# Ringkasan APBD vs Kebutuhan Ideal 2027
row_2027 = df_budget[df_budget["year"] == 2027].iloc[0]
print(
    f"Anggaran 2027 -> Alokasi: Rp{row_2027['allocated_budget_idr']/1e9:,.2f} M | "
    f"Kebutuhan Ideal: Rp{row_2027['ideal_budget_idr']/1e9:,.2f} M | "
    f"Selisih: Rp{row_2027['gap_to_ideal_idr']/1e9:,.2f} M"
)

# Ringkasan proyeksi 6 bulan (2026-12 s.d. 2027-05)
fc_future = df_forecast[df_forecast["record_type"] == "forecast"]
print(f"Baris forecast 6 bulan ke depan: {len(fc_future)} baris ({fc_future['year_month'].min()} s.d. {fc_future['year_month'].max()})")
```

---

## 4. Verifikasi Sinkronisasi Live Dashboard Vercel (`https://dashboard-sti.vercel.app`)

Gunakan modul [`scripts/colab_github_sync.py`](../scripts/colab_github_sync.py) dari branch `main` untuk memeriksa apakah dashboard produksi (`https://dashboard-sti.vercel.app`) sudah terhubung ke commit data terbaru di GitHub:

```python
import json
import urllib.request

urllib.request.urlretrieve(
    f"{RAW_BASE_URL}/scripts/colab_github_sync.py",
    "colab_github_sync.py",
)

from colab_github_sync import verify_vercel_sync

sync_status = verify_vercel_sync(
    vercel_url="https://dashboard-sti.vercel.app",
    backup_vercel_url="https://fp-sti.vercel.app",
)

# Verifikasi endpoint mode SPTI secara langsung
with urllib.request.urlopen("https://dashboard-sti.vercel.app/api/transit-data?mode=spti&meta=1", timeout=20) as resp:
    spti_meta = json.loads(resp.read().decode("utf-8"))

print("Mode API SPTI :", spti_meta.get("datasetMode"), "| Commit SHA:", spti_meta.get("sync", {}).get("commitSha"))
```

---

## 5. Menyimpan Perubahan Notebook ke GitHub & Pemetaan 7 Halaman Dashboard

### A. Simpan Salinan Notebook dari Google Colab ke Branch `main`
Setelah seluruh sel di Google Colab selesai dijalankan dan tervalidasi tanpa error:
1. Pada menu Google Colab, klik **File -> Save a copy in GitHub**.
2. Pada kolom **Repository**, pilih **`naminai/FP-STI`** dan pastikan **Branch** adalah **`main`**.
3. Isi **File path** dengan **`notebooks/FP_STI_CRISP_DM.ipynb`**, tulis pesan commit yang jelas, lalu klik **OK**.

> **Catatan Token GitHub:** Token (`GITHUB_TOKEN` di Colab Secrets) hanya diperlukan jika Anda ingin mengunggah file hasil olahan balik ke GitHub langsung dari skrip Python (`push_file_to_github`). Untuk membaca data dan menjalankan seluruh notebook, **tidak diperlukan token apa pun**. Jangan pernah menulis token (`ghp_...` atau `github_pat_...`) di dalam sel kode atau output notebook.

### B. Pemetaan Dataset ke 7 Halaman Dashboard (`https://dashboard-sti.vercel.app`)
Agar analisis di Colab selaras dengan tampilan web bagi pengambil keputusan, setiap berkas SPTI R3 terhubung ke halaman berikut:
1. **Executive Overview**: Ringkasan ridership, `180` armada aktif, *Fare Revenue* (`Rp5.000/pax`), *Operating Cost* (BBM + pemeliharaan), `765` titik henti, *Farebox Recovery Ratio*, dan perbandingan APBD vs Kebutuhan Ideal `2022-2027` (`Rp378 M` vs `Rp660 M` pada 2027).
2. **Geospatial Intelligence**: Peta `31` kecamatan Kota Surabaya, `18` Terminal, `77` Halte Standar Bershelter, `670` Bus Stop Sederhana, `18` geometri rute GeoJSON, cakupan `400 m`, dan `5` rekomendasi trayek baru.
3. **Ridership Analytics**: Tren bulanan Suroboyo Bus (`104` bulan) dan WiraWiri Suroboyo (`42` bulan), pertumbuhan YoY/MoM, serta tabel performa `17` koridor aktif.
4. **Operational Performance**: Metrik `spti_operational_monthly.csv` dan `spti_financial_monthly.csv` (ritase, *vehicle-km*, `Pax/Trip`, `Pax/Unit/Hari`, BBM, biaya per penumpang, dan FBR per layanan).
5. **Asset Management**: Inventarisasi armada (`60 / 11 / 15 / 24` pax, kapasitas serentak `4.293` pax pada `180` armada aktif) serta aset titik pemberhentian (`765` lokasi).
6. **Forecasting**: Evaluasi model pada holdout `2026-06..2026-11`, proyeksi 6 bulan (`2026-12..2027-05`) dari `spti_ridership_forecast.csv`, dan deteksi anomali.
7. **Scenario Analysis**: Simulasi alokasi anggaran tahunan (`Rp378 M` pada 2027) serta sensitivitas armada, tarif, dan biaya operasional.

### C. Catatan Arsip Baseline Metropolitan (Opsional)
Untuk kebutuhan pembandingan historis dengan arsip metropolitan `67` kecamatan (tag `pre-performance-dashboard-redesign`), helper `load_csv_from_github`, `validate_colab_outputs`, dan `push_file_to_github` tetap tersedia di [`scripts/colab_github_sync.py`](../scripts/colab_github_sync.py) guna memvalidasi `outputs/model_results.csv`, `outputs/regional_priority.csv`, dan `outputs/crisp_dm_summary.json`. Alur analisis utama SPTI R3 di branch `main` berfokus penuh pada `31` kecamatan Kota Surabaya.
