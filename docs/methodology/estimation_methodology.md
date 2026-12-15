# Metodologi Estimasi & Transparansi Parameter (`estimation_registry`)

Dokumen ini menjelaskan kerangka kerja parametrik pada **Surabaya Public Transport Intelligence (SPTI)** yang menjembatani keterbatasan data observasi publik (*actuals*) menjadi simulasi operasional, finansial, dan aset yang dapat diaudit pada tiga rezim skenario (`Low`, `Base`, `High`).

---

## 1. Prinsip Tata Kelola Estimasi

1. **Tidak Ada Pengisian Fiktif (*Zero-Fabrication Principle*)**: Angka yang berasal dari instansi resmi (BPS Kota Surabaya, Kemendagri `wilayah.id`, Dishub Surabaya ridership) dipertahankan murni dan dilabeli `ACTUAL`. Seluruh model parametrik disimpan terpisah di `data/assumptions/` dan `data/estimated/`.
2. **Tri-Skenario Wajib (`Low / Base / High`)**: Setiap parameter yang tidak memiliki catatan akuntansi atau telemetri publik dimodelkan dalam batas bawah konservatif (`Low`), skenario dasar (`Base`), dan batas atas/intensitas tinggi (`High`).
3. **Pemisahan Biaya untuk Mencegah Penghitungan Ganda (*Double-Counting Guard*)**:
   - Harga kendaraan (`asset_prices.csv`) hanya mencakup sasis, karoseri, dan modifikasi angkutan.
   - Perangkat telematika & transaksi (`GPS Tracker`, `Vehicle CCTV`, `Ticketing Device`) dicatat pada kategori terpisah `Support Equipment`.
   - Infrastruktur halte dicatat pada kategori `Infrastructure` setelah deduplikasi spasial `35 m`, dengan kategori `Titik Pemberhentian Tanpa Bangunan Teridentifikasi` bernilai `Rp0` (`DERIVED`).

---

## 2. Sumber Parameter (`data/assumptions/`)

Delapan berkas CSV menjadi sumber kebenaran (*single source of truth*) bagi pipeline `scripts/build_spti_dataset.py`:

| Berkas Asumsi | Baris | Fungsi Utama |
|---|---:|---|
| `fleet_baseline.csv` | 4 | Komposisi armada pemilik sistem (`191` unit), kapasitas kursi/maksimum, tipe BBM, efisiensi BBM (`km/L`) |
| `fleet_history.csv` | 146 | Rekonstruksi bertahap (*step-ramp*) armada bulanan `2018-04` s.d. `2026-11` (`104` bulan SB + `42` bulan WW) |
| `asset_prices.csv` | 11 | Harga penggantian satuan (`Low/Base/High`) untuk `Rolling Stock`, `Support Equipment`, dan `Infrastructure` |
| `asset_useful_life.csv` | 11 | Umur ekonomis (`10` thn SB, `8` thn WW, `5` thn Support, `15/10` thn Halte) dan nilai residu `10%` |
| `fare_assumptions.csv` | 6 | Tarif umum `Rp5.000`, pelajar `Rp2.500`, porsi gratis/integrasi 2 jam, dan `effective_fare_idr` |
| `operating_assumptions.csv` | 6 | *Fleet availability*, proporsi *standby*, *ritase/hari*, jarak rata-rata per trip, kru/bulan, asuransi/admin/kebersihan, dan overhead |
| `fuel_assumptions.csv` | 6 | Harga referensi BBM Solar (`Rp6.800` / `Rp8.500` / `Rp13.500` per liter) dan Bensin (`Rp10.000` / `Rp10.500` / `Rp12.800` per liter) |
| `maintenance_assumptions.csv` | 11 | Persentase pemeliharaan tahunan terhadap *Replacement Value* per kategori aset (`Low / Base / High`) |

---

## 3. Ringkasan `estimation_registry.csv` (20 Entri Terdaftar)

| ID | Domain | Parameter | Satuan | Low | Base | High | Status |
|---|---|---|---|---:|---:|---:|---|
| `EST_FLEET_01` | Fleet Inventory | Suroboyo Bus Large Bus | unit | 65 | 65 | 65 | `ESTIMATED` |
| `EST_FLEET_02` | Fleet Inventory | WiraWiri Daihatsu Gran Max | unit | 89 | 89 | 89 | `ESTIMATED` |
| `EST_FLEET_03` | Fleet Inventory | WiraWiri Toyota HiAce | unit | 18 | 18 | 18 | `ESTIMATED` |
| `EST_FLEET_04` | Fleet Inventory | WiraWiri Microbus | unit | 19 | 19 | 19 | `ESTIMATED` |
| `EST_FLEET_05` | Historical Fleet | Step-Ramp (`2018-04..2026-11`) | unit | 8 (2018-04) | 65 SB + 126 WW | 191 (2026-11) | `ESTIMATED` |
| `EST_OPS_01` | Operations | Availability Suroboyo Bus | % | 80,0 | 85,0 | 90,0 | `ESTIMATED` |
| `EST_OPS_02` | Operations | Availability WiraWiri Suroboyo | % | 82,0 | 88,0 | 92,0 | `ESTIMATED` |
| `EST_OPS_03` | Operations | Ritase Harian | trip/veh/day | 7 SB / 10 WW | 8 SB / 12 WW | 9 SB / 14 WW | `ESTIMATED` |
| `EST_OPS_04` | Operations | Jarak Rata-Rata per Trip | km/trip | 22,0 SB / 14,5 WW | 22,0 SB / 14,5 WW | 22,0 SB / 14,5 WW | `ESTIMATED` |
| `EST_FIN_01` | Financial Revenue | Tarif Efektif Suroboyo Bus | IDR/pax | 3.400 | 3.850 | 4.250 | `ESTIMATED` |
| `EST_FIN_02` | Financial Revenue | Tarif Efektif WiraWiri Suroboyo | IDR/pax | 3.250 | 3.750 | 4.150 | `ESTIMATED` |
| `EST_FIN_03` | Financial Cost | Harga Solar / Bensin | IDR/liter | 6.800 / 10.000 | 8.500 / 10.500 | 13.500 / 12.800 | `ESTIMATED` |
| `EST_FIN_04` | Financial Cost | Biaya Kru per Unit/Bulan | IDR/unit/bln | 11,0 jt SB / 8,5 jt WW | 13,5 jt SB / 10,0 jt WW | 16,0 jt SB / 12,0 jt WW | `ESTIMATED` |
| `EST_FIN_05` | Financial Cost | Overhead & Ticketing | % direct OPEX | 6,0 | 8,0 | 10,0 | `ESTIMATED` |
| `EST_VAL_01` | Asset Valuation | Harga Satuan Kendaraan | IDR/unit | 1,5 M / 210 jt / 550 jt / 750 jt | 1,8 M / 250 jt / 650 jt / 900 jt | 2,2 M / 290 jt / 750 jt / 1,05 M | `ESTIMATED` |
| `EST_VAL_02` | Asset Valuation | Perangkat Pendukung per Unit | IDR/unit | 9,5 jt | 12,0 jt | 15,5 jt | `ESTIMATED` |
| `EST_VAL_03` | Asset Valuation | Penyusutan Garis Lurus | IDR/tahun | Residu 10% | `(Nilai * 90%) / Umur` | Residu 10% | `ESTIMATED` |
| `EST_INF_01` | Infrastructure Audit | Halte OSM Deduplikasi 35 m | situs fisik | Rp13,45 M | Rp18,30 M (`765` situs) | Rp26,09 M | `ESTIMATED` |
| `EST_SPA_01` | Spatial Coverage | Cakupan Buffer 400 m (`EPSG:32749`) | % luas & jiwa | 0% | Euclidean 400 m | 100% | `DERIVED` |
| `EST_FC_01` | Forecasting | Proyeksi 6 Bulan (`2026-12..2027-05`) | penumpang | PI 95% Bawah | Point Forecast | PI 95% Atas | `FORECAST` |

---

## 4. Aturan Kalibrasi & Penggunaan di Dashboard

1. Pada mode **`Actual Only`**, seluruh komponen berbasis `ESTIMATED` dinonaktifkan agar pengguna dapat mengaudit angka observasi BPS dan Dishub secara terpisah.
2. Pada mode **`Actual + Estimated`**, pengubah skenario `Low / Base / High` di bilah atas langsung mengganti seluruh seri `operational_monthly`, `financial_monthly`, dan ringkasan `asset_register` secara sinkron.
3. Pada mode **`Scenario Simulation`**, pengguna dapat menguji perubahan parameter secara bebas di sisi klien tanpa mengubah berkas baseline yang tersimpan di server.
