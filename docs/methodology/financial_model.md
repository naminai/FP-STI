# Model Finansial Kas vs Ekonomi (`financial_model`)

Dokumen ini menjelaskan struktur estimasi pendapatan tarif, biaya operasional kas (*Cash OPEX*), beban penyusutan non-kas, *Funding Gap*, dan *Farebox Recovery Ratio* pada `data/estimated/spti_financial_monthly.csv`.

---

## 1. Prinsip Pemisahan Biaya Kas dan Ekonomi

SPTI membedakan secara ketat antara arus pengeluaran kas operasional bulanan dan beban penyusutan ekonomi aset:
- **Cash OPEX (`cash_opex_idr`)**: Seluruh estimasi biaya operasional langsung dan tidak langsung yang bersifat pengeluaran kas rutin (BBM, kru/pengemudi, pemeliharaan, asuransi/administrasi/kebersihan, overhead/ticketing, pemeliharaan halte).
- **Non-Cash Depreciation (`depreciation_idr`)**: Alokasi bulanan penyusutan garis lurus aset armada, perangkat pendukung (`GPS/CCTV/Ticketing`), dan infrastruktur halte Surabaya.
- **Total Economic Cost (`total_economic_cost_idr`)**: Penjumlahan `Cash OPEX + Depreciation`.
- **Cash Funding Gap vs Economic Funding Gap**: Selisih antara biaya dan estimasi pendapatan tarif. Kedua angka ini merupakan estimasi defisit operasional model, **bukan** realisasi subsidi APBD Kota Surabaya.

---

## 2. Formulasi Pendapatan & 6 Komponen Biaya (`ESTIMATED`)

### 2.1 Estimasi Pendapatan Tarif Efektif
$$\text{FareRevenue}_{s,t,c} = \text{ActualPassengers}_{s,t} \times \text{EffectiveFare}_{s,c}$$
Tarif efektif merupakan rata-rata tertimbang dari tarif umum `Rp5.000`, pelajar `Rp2.500`, serta pengguna gratis (lansia/disabilitas/integrasi transfer 2 jam):
- **Suroboyo Bus**: Low `Rp3.400`, Base `Rp3.850`, High `Rp4.250`.
- **WiraWiri Suroboyo**: Low `Rp3.250`, Base `Rp3.750`, High `Rp4.150` (porsi transfer integrasi 2 jam lebih besar pada layanan feeder).

### 2.2 Rincian 6 Komponen `Cash OPEX`
1. **Fuel Cost (`fuel_cost_idr`)**: $\sum_{v \in s} \text{FuelLiters}_{v,t,c} \times \text{FuelPrice}_{f(v),c}$ (Solar Base `Rp8.500/L`, Pertalite Base `Rp10.500/L`).
2. **Driver & Crew Cost (`driver_crew_cost_idr`)**: $\text{TotalFleet}_{s,t} \times \text{CrewCostPerVehMonth}_{s,c}$ (Base: `Rp13.500.000/unit` SB, `Rp10.000.000/unit` WW untuk 2 shift mengacu UMK Surabaya).
3. **Maintenance Cost (`maintenance_cost_idr`)**: $\sum_{v \in s} \frac{q_{v,t} \times \text{UnitPrice}_{v,c} \times \text{MaintPct}_{v,c}}{12} + \text{TotalFleet}_{s,t} \times \text{SupportMaintPerVehMo}_c$.
4. **Insurance, Admin & Cleaning (`insurance_admin_clean_idr`)**: $\text{TotalFleet}_{s,t} \times \text{InsAdminClean}_{s,c}$ (Base: `Rp2.000.000/unit` SB, `Rp1.100.000/unit` WW).
5. **Overhead & Ticketing (`overhead_ticketing_idr`)**: $\text{DirectOPEX}_{s,t,c} \times \frac{\text{OverheadPct}_{s,c}}{100}$ (Base `8,0%`, dengan $\text{DirectOPEX} = \text{Fuel} + \text{Crew} + \text{Maintenance} + \text{InsAdminClean}$).
6. **Infrastructure Maintenance (`infra_maint_idr`)**: Pemeliharaan bulanan halte Surabaya (`Rp549.000.000/thn` atau `Rp45.750.000/bln` pada Base) dialokasikan proporsional berdasarkan pangsa armada $\frac{\text{TotalFleet}_{s,t}}{\sum_k \text{TotalFleet}_{k,t}}$.

### 2.3 Indikator Kinerja Finansial
$$\text{CashOPEX} = \text{DirectOPEX} + \text{Overhead} + \text{InfraMaint}$$
$$\text{TotalEconomicCost} = \text{CashOPEX} + \text{Depreciation}$$
$$\text{CashFundingGap} = \text{CashOPEX} - \text{FareRevenue}, \quad \text{EconomicFundingGap} = \text{TotalEconomicCost} - \text{FareRevenue}$$
$$\text{FareboxRecoveryRatio (\%)} = \frac{\text{FareRevenue}}{\text{CashOPEX}} \times 100$$
$$\text{CashOPEX/Pax} = \frac{\text{CashOPEX}}{\text{ActualPassengers}}, \quad \text{Cost/vkm} = \frac{\text{CashOPEX}}{\text{VehicleKm}}, \quad \text{Cost/Trip} = \frac{\text{CashOPEX}}{\text{TotalTrips}}$$

---

## 3. Hasil Terverifikasi Bulan Terakhir (`2026-11`)

### 3.1 Perbandingan Layanan (`2026-11`, Skenario `Base`)

| Metrik Finansial | Suroboyo Bus | WiraWiri Suroboyo | Gabungan Surabaya |
|---|---:|---:|---:|
| **Fare Revenue** | `Rp2.232.099.100` | `Rp947.553.750` | **`Rp3.179.652.850`** |
| **Fuel Cost** | `Rp822.800.000` | `Rp647.325.571` | `Rp1.470.125.571` |
| **Driver & Crew Cost** | `Rp877.500.000` | `Rp1.260.000.000` | `Rp2.137.500.000` |
| **Maintenance Cost** | `Rp539.500.000` | `Rp261.550.000` | `Rp801.050.000` |
| **Insurance, Admin & Clean** | `Rp130.000.000` | `Rp138.600.000` | `Rp268.600.000` |
| **Overhead & Ticketing (`8%`)** | `Rp189.584.000` | `Rp184.598.046` | `Rp374.182.046` |
| **Infrastructure Maintenance** | `Rp15.569.372` | `Rp30.180.628` | `Rp45.750.000` |
| **Cash OPEX** | `Rp2.574.953.372` | `Rp2.522.254.245` | **`Rp5.097.207.617`** |
| **Depreciation (Non-Cash)** | `Rp922.737.958` | `Rp566.285.792` | **`Rp1.489.023.750`** |
| **Total Economic Cost** | `Rp3.497.691.330` | `Rp3.088.540.037` | **`Rp6.586.231.367`** |
| **Cash Funding Gap** | `Rp342.854.272` | `Rp1.574.700.495` | **`Rp1.917.554.767`** |
| **Economic Funding Gap** | `Rp1.265.592.230` | `Rp2.140.986.287` | **`Rp3.406.578.517`** |
| **Farebox Recovery Ratio** | **`86,69%`** | **`37,57%`** | **`62,38%`** |
| **Cash OPEX / Pax** | `Rp4.441,37` | `Rp9.981,97` | **`Rp6.123,16`** |
| **Cash OPEX / vkm** | `Rp8.866,92` | `Rp4.353,07` | **`Rp5.860,07`** |

### 3.2 Sensitivitas Tri-Skenario Gabungan (`2026-11`, `832.447` Pax Aktual)

| Metrik Gabungan | `Low` | `Base` | `High` |
|---|---:|---:|---:|
| **Est. Fare Revenue** | `Rp2.792.417.650` | `Rp3.179.652.850` | `Rp3.512.631.650` |
| **Est. Cash OPEX** | `Rp3.901.077.228` | `Rp5.097.207.617` | `Rp7.085.924.812` |
| **Est. Depreciation** | `Rp1.232.272.500` | `Rp1.489.023.750` | `Rp1.813.470.000` |
| **Est. Total Economic Cost** | `Rp5.133.349.728` | `Rp6.586.231.367` | `Rp8.899.394.812` |
| **Est. Cash Funding Gap** | `Rp1.108.659.578` | `Rp1.917.554.767` | `Rp3.573.293.162` |
| **Est. Economic Funding Gap** | `Rp2.340.932.078` | `Rp3.406.578.517` | `Rp5.386.763.162` |
| **Farebox Recovery Ratio** | **`71,58%`** | **`62,38%`** | **`49,57%`** |
| **Cash OPEX / Pax** | `Rp4.686,28` | `Rp6.123,16` | `Rp8.512,16` |
