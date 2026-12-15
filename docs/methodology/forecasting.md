# Metodologi Peramalan Ridership & Deteksi Anomali (`forecasting`)

Dokumen ini menjelaskan protokol evaluasi deret waktu, perbandingan lima model kandidat, konstruksi interval prediksi, serta deteksi anomali non-kausal pada `data/estimated/spti_ridership_forecast.csv`.

---

## 1. Protokol Pelatihan & Evaluasi Kronologis

1. **Eksklusif Data `ACTUAL`**: Pelatihan, *backtesting*, dan pelatihan ulang penuh (*refit*) hanya menggunakan seri *passenger boardings* `ACTUAL` dari Dishub Kota Surabaya. Nol data sintetis atau estimasi digunakan dalam pelatihan/evaluasi.
2. **Pemisahan Kronologis (*Chronological Holdout*)**:
   - **Suroboyo Bus (`104` bulan aktif, `2018-04..2026-11`)**: `98` bulan pelatihan (`2018-04..2026-05`) dan `6` bulan pengujian holdout (`2026-06..2026-11`).
   - **WiraWiri Suroboyo (`42` bulan aktif, `2023-06..2026-11`)**: `36` bulan pelatihan (`2023-06..2026-05`) dan `6` bulan pengujian holdout (`2026-06..2026-11`).
3. **Lima Model Kandidat**:
   - `Naive`: Nilai bulan pelatihan terakhir diteruskan konstan ($\hat{y}_{T+h} = y_T$).
   - `Seasonal Naive`: Nilai bulan kalender yang sama pada tahun sebelumnya ($y_{T+h-12}$).
   - `Moving Average (3M)`: Rata-rata 3 bulan terakhir pelatihan.
   - `Holt-Winters`: *Exponential Smoothing* aditif dengan tren teredam (*damped trend*) dan periodisitas musiman `m=12`.
   - `SARIMA`: Pencarian berurutan kandidat `(1,1,1)x(1,1,1,12)`, `(1,1,0)x(0,1,1,12)`, `(0,1,1)x(0,1,1,12)`, dan `(1,1,1)x(0,0,0,0)` dengan fallback aman apabila tidak konvergen.
4. **Metrik Evaluasi**: `MAE`, `RMSE` (kriteria utama penentuan model pemenang), `MAPE`, `sMAPE`, dan `WAPE`.
5. **Interval Prediksi 80% & 95%**: Setelah memilih pemenang per layanan, model dilatih ulang pada seluruh seri aktual untuk memproyeksikan `2026-12` s.d. `2027-05` ($h = 1 \dots 6$) dengan lebar interval berbasis RMSE holdout:
   $$\text{Spread}_h = \text{RMSE}_{\text{winner}} \times \sqrt{h}$$
   $$\text{PI}_{80\%} = \max(0, \hat{y}_h \pm 1,2816 \cdot \text{Spread}_h), \quad \text{PI}_{95\%} = \max(0, \hat{y}_h \pm 1,96 \cdot \text{Spread}_h)$$

---

## 2. Hasil Backtesting Holdout (`2026-06` s.d. `2026-11`)

### 2.1 Suroboyo Bus (`98` train / `6` holdout)

| Model | MAE | RMSE | MAPE (%) | sMAPE (%) | WAPE (%) | Status |
|---|---:|---:|---:|---:|---:|---|
| **`SARIMA(1,1,1)x(1,1,1,12)`** | **`23.742,16`** | **`25.842,18`** | **`4,25%`** | **`4,27%`** | **`4,18%`** | **Winner** |
| `Holt-Winters Additive (damped, m=12)` | `25.293,03` | `29.507,28` | `4,53%` | `4,59%` | `4,46%` | Runner-up |
| `Naive` | `46.364,17` | `47.262,58` | `8,13%` | `8,40%` | `8,17%` | Baseline |
| `Moving Average (3M)` | `62.523,37` | `67.039,35` | `10,79%` | `11,49%` | `11,02%` | Baseline |
| `Seasonal Naive` | `157.394,67` | `160.074,57` | `27,65%` | `32,24%` | `27,73%` | Baseline |

### 2.2 WiraWiri Suroboyo (`36` train / `6` holdout)

| Model | MAE | RMSE | MAPE (%) | sMAPE (%) | WAPE (%) | Status |
|---|---:|---:|---:|---:|---:|---|
| **`SARIMA(1,1,1)x(1,1,1,12)`** | **`16.190,25`** | **`18.046,00`** | **`7,32%`** | **`7,09%`** | **`7,21%`** | **Winner** |
| `Naive` | `13.750,00` | `19.565,12` | `5,77%` | `6,11%` | `6,12%` | Runner-up (RMSE) |
| `Holt-Winters Additive (damped, m=12)` | `16.552,22` | `21.600,55` | `7,07%` | `7,46%` | `7,37%` | Pembanding |
| `Moving Average (3M)` | `24.317,67` | `28.222,15` | `10,48%` | `11,24%` | `10,83%` | Baseline |
| `Seasonal Naive` | `24.080,17` | `34.244,96` | `10,47%` | `10,00%` | `10,72%` | Baseline |

---

## 3. Proyeksi Ridership 6 Bulan (`2026-12` s.d. `2027-05`, `FORECAST`)

| Bulan | Suroboyo Bus (Forecast) | SB PI 95% | WiraWiri (Forecast) | WW PI 95% | Total Proyeksi |
|---|---:|---:|---:|---:|---:|
| `2026-12` | `594.624,60` | `543.974 - 645.275` | `268.448,37` | `233.078 - 303.819` | `863.072,97` |
| `2027-01` | `572.649,86` | `501.019 - 644.281` | `271.469,07` | `221.448 - 321.490` | `844.118,93` |
| `2027-02` | `578.473,81` | `490.744 - 666.203` | `270.827,14` | `209.564 - 332.090` | `849.300,95` |
| `2027-03` | `584.368,67` | `483.067 - 685.670` | `267.039,09` | `196.299 - 337.779` | `851.407,76` |
| `2027-04` | `636.059,61` | `522.801 - 749.318` | `271.540,48` | `192.450 - 350.631` | `907.600,09` |
| `2027-05` | `645.314,50` | `521.246 - 769.383` | `286.873,13` | `200.234 - 373.512` | `932.187,63` |

---

## 4. Deteksi Anomali Statistik (Non-Kausal)

Anomali terdeteksi secara deskriptif menggunakan **Rolling 12-Month Z-Score** (`|z| >= 2,0`, `min_periods=6`) dan **1.5x IQR**. Sistem mencatat **`16` kejadian anomali** (`11` pada Suroboyo Bus, `5` pada WiraWiri Suroboyo):

- **Penurunan Signifikan (Suroboyo Bus)**: `2020-04` (`27.430`, `z = -2,61`), `2020-05` (`18.426`, `z = -2,17`), dan `2021-07` (`17.615`, `z = -2,11`).
- **Lonjakan Positif (Suroboyo Bus)**: `2019-10` (`80.365`, `z = +2,11`), `2019-12` (`89.722`, `z = +2,16`), `2021-09` (`102.754`, `z = +2,09`), `2021-10` (`126.759`, `z = +2,15`), `2024-05` (`302.920`, `z = +2,87`), `2024-06` (`320.377`, `z = +2,22`), `2025-04` (`365.326`, `z = +2,37`), dan `2025-05` (`391.195`, `z = +2,24`).
- **Lonjakan Positif (WiraWiri Suroboyo)**: `2024-10` (`150.999`, `z = +2,00`), `2024-12` (`181.426`, `z = +2,19`), `2025-01` (`198.420`, `z = +2,08`), `2025-07` (`282.387`, `z = +2,28`), dan `2026-11` (`252.681`, `z = +2,23`).

*Peringatan Non-Kausal*: Skor Z dan IQR menandai penyimpangan statistik dari rata-rata bergerak historis dan memerlukan verifikasi catatan operasional Dinas Perhubungan (seperti pembukaan koridor baru, perubahan armada, atau kebijakan tarif/PSBB) sebelum menyimpulkan hubungan sebab-akibat.
