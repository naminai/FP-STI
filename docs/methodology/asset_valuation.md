# Metodologi Valuasi Aset, Penyusutan & Audit Infrastruktur (`asset_valuation`)

Dokumen ini merinci metode penghitungan *Estimated Replacement Value*, penyusutan ekonomi garis lurus (*straight-line depreciation*), cadangan pemeliharaan, serta audit spasial halte pada `data/estimated/spti_asset_register.csv` dan `data/estimated/spti_infrastructure_assets.csv`.

---

## 1. Batasan Akuntansi & Prinsip Anti-Penghitungan Ganda

1. **Estimated Replacement Value, Bukan Nilai Buku Pemkot**: Nilai pada register aset menggambarkan perkiraan biaya penggantian pasar terkini (`Low / Base / High`), **bukan** nilai perolehan historis atau nilai buku Kartu Inventaris Barang (`KIB B/C`) milik Pemerintah Kota Surabaya.
2. **Register Tingkat Kategori**: Penilaian dilakukan per kategori armada (`4` kelas kendaraan), perangkat pendukung (`3` kelas elektronik), dan infrastruktur halte (`4` kelas titik pemberhentian), karena nomor polisi/VIN dan tanggal pengadaan per unit individu tidak tersedia secara publik.
3. **Pemisahan Perangkat Pendukung**: Biaya `GPS Tracker`, `Vehicle CCTV`, dan `Ticketing Device` dipisahkan ke kelompok `Support Equipment` dan dikeluarkan dari harga satuan kendaraan agar tidak dihitung dua kali (*double counting*).
4. **Pemisahan Konteks Regional**: Sebanyak `10` stasiun kereta api di Surabaya dan `37` halte Trans Jatim (`JTM1`) disimpan pada layer geospasial sebagai `Context Only` dengan valuasi aset Pemkot `Rp0`.

---

## 2. Formulasi Valuasi & Penyusutan Garis Lurus

Untuk setiap kategori aset $i$ dengan kuantitas $Q_i$, harga satuan $\text{UnitPrice}_{i,c}$ pada skenario $c \in \{\text{low}, \text{base}, \text{high}\}$, umur ekonomis $L_i$ (tahun), nilai residu $R_i = 10\%$, dan rasio pemeliharaan tahunan $m_{i,c}$:

$$\text{ReplacementValue}_{i,c} = Q_i \times \text{UnitPrice}_{i,c}$$
$$\text{AnnualDepreciation}_{i,c} = \frac{\text{ReplacementValue}_{i,c} \times (1 - R_i / 100)}{L_i} = \frac{0,90 \times \text{ReplacementValue}_{i,c}}{L_i}$$
$$\text{MonthlyDepreciation}_{i,c} = \frac{\text{AnnualDepreciation}_{i,c}}{12}$$
$$\text{AnnualMaintenanceEst}_{i,c} = \text{ReplacementValue}_{i,c} \times \frac{m_{i,c}}{100}$$

*Catatan historis bulanan*: Pada `spti_financial_monthly.csv`, beban penyusutan kendaraan historis (`2018-04..2026-11`) diskalakan dinamis terhadap jumlah armada historis `fleet_history.csv`, bukan memundurkan penyusutan 191 unit ke tahun 2018.

---

## 3. Audit Infrastruktur Halte Surabaya (Deduplikasi `35 m` `EPSG:32749`)

Dari `1.038` titik simpul bus OpenStreetMap/HOTOSM yang berada di dalam batas `31` kecamatan Kota Surabaya, algoritma *Union-Find* pada proyeksi metrik `EPSG:32749` menggabungkan titik-titik berjarak $\le 35\text{ m}$ menjadi **`765` lokasi fisik unik** (`deduplicated_physical_sites`):

| ID Kategori | Kelas Infrastruktur | Situs Fisik | Titik Raw Tergabung | Harga Satuan Base | Replacement Value Base | Umur | Penyusutan Base / Thn |
|---|---|---:|---:|---:|---:|---:|---:|
| `INF_PREMIUM` | Halte Premium / Terminal | `18` | `31` | `Rp250.000.000` | `Rp4.500.000.000` | `15 thn` | `Rp270.000.000` |
| `INF_STANDAR` | Halte Standar Bershelter | `183` | `241` | `Rp60.000.000` | `Rp10.980.000.000` | `15 thn` | `Rp658.800.000` |
| `INF_SEDERHANA` | Bus Stop Sederhana (Rambu) | `564` | `766` | `Rp5.000.000` | `Rp2.820.000.000` | `10 thn` | `Rp253.800.000` |
| `INF_UNIDENTIFIED` | Titik Tanpa Bangunan Teridentifikasi | `0` | `0` | `Rp0` | `Rp0` | `0 thn` | `Rp0` |
| **Total Infrastruktur** | **Surabaya Bus Stop Sites** | **`765`** | **`1.038`** | - | **`Rp18.300.000.000`** | - | **`Rp1.182.600.000`** |

*(Dua titik OSM tanpa nama awal berada dalam radius `<= 35 m` dari klaster halte terdekat sehingga bergabung ke lokasi fisik eksisting, menyisakan `0` titik tak teridentifikasi setelah deduplikasi.)*

---

## 4. Register Aset Terverifikasi Tingkat Kategori (`spti_asset_register.csv`)

### 4.1 Rincian Lengkap Skenario `Base`

| ID Kategori | Kelompok | Layanan / Kelas | Qty | Harga Satuan Base | Replacement Value Base | Umur / Residu | Penyusutan Base / Thn | Maint. Est. Base / Thn |
|---|---|---|---:|---:|---:|---:|---:|---:|
| `VEH_SB_LARGE` | Rolling Stock | Suroboyo Bus / Large Bus | `65` | `Rp1,80 M` | `Rp117.000.000.000` | `10 thn / 10%` | `Rp10.530.000.000` | `Rp6.435.000.000` |
| `VEH_WW_GRANMAX` | Rolling Stock | WiraWiri / Daihatsu Gran Max | `89` | `Rp250 jt` | `Rp22.250.000.000` | `8 thn / 10%` | `Rp2.503.125.000` | `Rp1.335.000.000` |
| `VEH_WW_HIACE` | Rolling Stock | WiraWiri / Toyota HiAce | `18` | `Rp650 jt` | `Rp11.700.000.000` | `8 thn / 10%` | `Rp1.316.250.000` | `Rp702.000.000` |
| `VEH_WW_MICROBUS` | Rolling Stock | WiraWiri / Microbus | `19` | `Rp900 jt` | `Rp17.100.000.000` | `8 thn / 10%` | `Rp1.923.750.000` | `Rp1.026.000.000` |
| `SUP_GPS` | Support Equip. | Telematika / GPS Tracker | `191` | `Rp2 jt` | `Rp382.000.000` | `5 thn / 10%` | `Rp68.760.000` | `Rp19.100.000` |
| `SUP_CCTV` | Support Equip. | Keamanan / Vehicle CCTV | `191` | `Rp5 jt` | `Rp955.000.000` | `5 thn / 10%` | `Rp171.900.000` | `Rp47.750.000` |
| `SUP_TICKET` | Support Equip. | Transaksi / Ticketing QRIS/EDC | `191` | `Rp5 jt` | `Rp955.000.000` | `5 thn / 10%` | `Rp171.900.000` | `Rp47.750.000` |
| `INF_PREMIUM` | Infrastructure | Halte Premium / Terminal | `18` | `Rp250 jt` | `Rp4.500.000.000` | `15 thn / 10%` | `Rp270.000.000` | `Rp135.000.000` |
| `INF_STANDAR` | Infrastructure | Halte Standar Bershelter | `183` | `Rp60 jt` | `Rp10.980.000.000` | `15 thn / 10%` | `Rp658.800.000` | `Rp329.400.000` |
| `INF_SEDERHANA` | Infrastructure | Bus Stop Sederhana (Rambu) | `564` | `Rp5 jt` | `Rp2.820.000.000` | `10 thn / 10%` | `Rp253.800.000` | `Rp84.600.000` |

### 4.2 Rekapitulasi Portofolio Aset (`Low / Base / High`)

| Kelompok Aset | Replacement Low | Replacement Base | Replacement High | Annual Dep. Base | Monthly Dep. Base | Annual Maint. Base |
|---|---:|---:|---:|---:|---:|---:|
| **Rolling Stock (`191` unit)** | `Rp140.340.000.000` | `Rp168.050.000.000` | `Rp202.260.000.000` | `Rp16.273.125.000` | `Rp1.356.093.750` | `Rp9.498.000.000` |
| **Support Equipment (`191` set)** | `Rp1.814.500.000` | `Rp2.292.000.000` | `Rp2.960.500.000` | `Rp412.560.000` | `Rp34.380.000` | `Rp114.600.000` |
| **Infrastructure (`765` situs)** | `Rp13.449.000.000` | `Rp18.300.000.000` | `Rp26.085.000.000` | `Rp1.182.600.000` | `Rp98.550.000` | `Rp549.000.000` |
| **Grand Total Portofolio SPTI** | **`Rp155.603.500.000`** | **`Rp188.642.000.000`** | **`Rp231.305.500.000`** | **`Rp17.868.285.000`** | **`Rp1.489.023.750`** | **`Rp10.161.600.000`** |
