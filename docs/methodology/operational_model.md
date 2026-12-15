# Model Kinerja Operasional (`operational_model`)

Dokumen ini merinci formulasi matematis, rekonstruksi armada historis, dan hasil terverifikasi pada model operasional **Suroboyo Bus** dan **WiraWiri Suroboyo** di `scripts/build_spti_dataset.py` (`data/estimated/spti_operational_monthly.csv`).

---

## 1. Rekonstruksi Armada Historis (`fleet_history.csv`)

Mengasumsikan `191` unit sejak April 2018 akan menimbulkan distorsi historis yang parah. Oleh karena itu, model menggunakan kurva bertahap (*step ramp-up*) yang seluruhnya berstatus `ESTIMATED` mengikuti perkembangan koridor (`R1` 2018, `R2` 2022, `WiraWiri` Juni 2023, `R4` 2024, `R5/FD12/FD13` 2025-2026):

| Tahun | Suroboyo Bus (Unit) | WiraWiri Suroboyo (Unit) | Total Armada (Unit) |
|---|---:|---:|---:|
| `2018` (`2018-04..2018-12`) | `8` s.d. `12` | `0` (Belum beroperasi) | `8` s.d. `12` |
| `2019` | `16` s.d. `20` | `0` | `16` s.d. `20` |
| `2020` | `28` | `0` | `28` |
| `2021` | `32` | `0` | `32` |
| `2022` | `32` s.d. `45` | `0` | `32` s.d. `45` |
| `2023` (`WW mulai 2023-06`) | `48` | `52` s.d. `68` | `48` s.d. `116` |
| `2024` | `52` s.d. `58` | `76` s.d. `107` | `128` s.d. `165` |
| `2025` | `58` s.d. `65` | `115` | `173` s.d. `180` |
| `2026` (`2026-01..2026-11`) | `65` | `126` | **`191`** |

Komposisi baseline `191` unit pada tahun 2026 terdiri atas:
- **Suroboyo Bus (`65` unit)**: `65` Large Bus (kapasitas estimasi `35` duduk / `60` maksimum; Solar/Biosolar B35).
- **WiraWiri Suroboyo (`126` unit)**: `89` Daihatsu Gran Max (Bensin/Pertalite), `18` Toyota HiAce (Solar/Biosolar B35), `19` Microbus (Solar/Biosolar B35).

---

## 2. Formulasi Matematis Bulanan (`ESTIMATED`)

Untuk setiap layanan $s \in \{\text{Suroboyo Bus}, \text{WiraWiri Suroboyo}\}$, bulan aktif $t$, dan skenario $c \in \{\text{low}, \text{base}, \text{high}\}$ dengan jumlah hari kalender $D_t$:

1. **Alokasi Status Armada**:
   $$\text{ActiveFleet}_{s,t,c} = \max\left(1, \text{round}\left(\text{TotalFleet}_{s,t} \times \frac{\text{AvailTarget}_{s,c}}{100}\right)\right)$$
   $$\text{Inactive}_{s,t,c} = \max(0, \text{TotalFleet}_{s,t} - \text{ActiveFleet}_{s,t,c})$$
   $$\text{StandbyFleet}_{s,t,c} = \text{round}(\text{Inactive}_{s,t,c} \times 0,50), \quad \text{MaintFleet}_{s,t,c} = \text{Inactive}_{s,t,c} - \text{StandbyFleet}_{s,t,c}$$
   $$\text{AvailabilityPct}_{s,t,c} = \frac{\text{ActiveFleet}_{s,t,c}}{\text{TotalFleet}_{s,t}} \times 100$$

2. **Produksi Trip & Kilometer Kendaraan**:
   $$\text{TotalTrips}_{s,t,c} = \text{round}(\text{ActiveFleet}_{s,t,c} \times \text{TripsPerActiveVehDay}_{s,c} \times D_t)$$
   $$\text{VehicleKm}_{s,t,c} = \text{TotalTrips}_{s,t,c} \times \text{AvgTripDistanceKm}_{s,c}$$
   Parameter skenario *Base*: Suroboyo Bus (`85%` availability target, `8` trip/unit/hari, `22,0 km/trip`); WiraWiri Suroboyo (`88%` availability target, `12` trip/unit/hari, `14,5 km/trip`).

3. **Produktivitas Penumpang**:
   $$\text{PaxPerTrip}_{s,t,c} = \frac{\text{ActualPassengers}_{s,t}}{\text{TotalTrips}_{s,t,c}}, \quad \text{PaxPerVehDay}_{s,t,c} = \frac{\text{ActualPassengers}_{s,t}}{\text{ActiveFleet}_{s,t,c} \times D_t}$$
   *Catatan*: `PaxPerTrip` mengukur rasio *boardings* per trip (termasuk penumpang naik-turun di tengah rute), bukan *load factor* kursi sesaat.

4. **Konsumsi BBM Tertimbang Campuran Armada**:
   Untuk tiap kelas kendaraan $v$ dengan jumlah $q_{v,t}$ pada layanan $s$:
   $$\text{VkmShare}_{v,t,c} = \text{VehicleKm}_{s,t,c} \times \frac{q_{v,t}}{\text{TotalFleet}_{s,t}}, \quad \text{FuelLiters}_{s,t,c} = \sum_{v \in s} \frac{\text{VkmShare}_{v,t,c}}{\text{FuelEff}_{v,c}}$$
   Efisiensi skenario *Base* (`km/L`): Large Bus `3,0`, Daihatsu Gran Max `10,0`, Toyota HiAce `7,5`, Microbus `6,0`.

---

## 3. Ringkasan Kinerja Operasional Terverifikasi (`2026-11`, Skenario `Base`)

Data observasi `2026-11` (`30` hari kalender) mencatat total `832.447` *passenger boardings* `ACTUAL`:

| Indikator | Suroboyo Bus (`4` koridor) | WiraWiri Suroboyo (`12` koridor) | Gabungan Kota Surabaya | Status |
|---|---:|---:|---:|---|
| **Ridership Aktual** | `579.766` pax | `252.681` pax | **`832.447` pax** | `ACTUAL` |
| **Total Fleet** | `65` unit | `126` unit | **`191` unit** | `ESTIMATED` |
| **Active / Standby / Maint** | `55` / `5` / `5` unit | `111` / `8` / `7` unit | **`166` / `13` / `12` unit** | `ESTIMATED` |
| **Effective Availability** | `84,62%` | `88,10%` | **`86,91%`** | `ESTIMATED` |
| **Monthly Trips** | `13.200` trip | `39.960` trip | **`53.160` trip** | `ESTIMATED` |
| **Vehicle Kilometers** | `290.400,00 km` | `579.420,00 km` | **`869.820,00 km`** | `ESTIMATED` |
| **Pax / Trip** | `43,92` | `6,32` | **`15,66`** | `ESTIMATED` |
| **Pax / Active Veh / Day** | `351,37` | `75,88` | **`167,16`** | `ESTIMATED` |
| **Fuel Consumption** | `96.800,00 L` (`3,00 km/L`) | `66.526,00 L` (`8,71 km/L`) | **`163.326,00 L`** | `ESTIMATED` |

Total cakupan dataset `spti_operational_monthly.csv` adalah `438` baris (`146` bulan-layanan aktif x `3` skenario: `104` bulan Suroboyo Bus `2018-04..2026-11` + `42` bulan WiraWiri Suroboyo `2023-06..2026-11`).
