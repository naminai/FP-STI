# Panduan Notebook Analisis CRISP-DM (Google Colab)

Folder ini berisi buku kerja utama analisis transportasi publik Kota Surabaya ([`FP_STI_CRISP_DM.ipynb`](https://github.com/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb)) yang disusun dengan alur **CRISP-DM** (*Cross-Industry Standard Process for Data Mining*) serta panduan potongan kode tambahannya di [`COLAB_INTEGRATION_SNIPPET.md`](COLAB_INTEGRATION_SNIPPET.md).

## Cara Buka dan Jalankan di Google Colab (Sekali Klik)

Anda tidak perlu mengunggah file dataset atau memasukkan token akses apa pun karena seluruh data diambil otomatis dari repositori publik GitHub ini (`naminai/FP-STI` branch `main`):

1. Klik tautan berikut untuk membuka notebook langsung di browser:
   **[Buka di Google Colab](https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb)**
2. Pada menu bagian atas Google Colab, klik **Runtime**, lalu pilih **Run all** (atau tekan `Ctrl + F9`).
3. Tunggu sekitar 1-2 menit hingga seluruh sel selesai dijalankan dari atas ke bawah. Semua tabel ringkasan, grafik, peta evaluasi, dan simulasi anggaran akan muncul otomatis di bawah tiap langkah.

## Alur 6 Tahap CRISP-DM di Dalam Notebook

Sebelum masuk ke 6 tahap inti, notebook menjalankan **Tahap 0** untuk mengunduh dataset terbaru langsung dari GitHub (dan otomatis memakai salinan lokal jika dijalankan tanpa internet). Setelah itu, analisis berjalan berurutan:

1. **Tahap 1: Business Understanding (Memahami Masalah Nyata)**
   Merumuskan tantangan layanan **Suroboyo Bus** dan **WiraWiri Suroboyo** di `31` kecamatan Kota Surabaya (`3.003.860` jiwa), mulai dari ketimpangan akses halte, perbandingan pemasukan tiket terhadap biaya operasional, hingga ruang anggaran APBD.
2. **Tahap 2: Data Understanding (Mengenal dan Mengaudit Data)**
   Memeriksa riwayat penumpang bulanan **Suroboyo Bus** (`104` bulan, April 2018 - November 2026) dan **WiraWiri Suroboyo** (`42` bulan, Juni 2023 - November 2026), komposisi `180` armada aktif di `17` koridor, serta sebaran `765` titik pemberhentian.
3. **Tahap 3: Data Preparation (Membersihkan dan Menyelaraskan Data)**
   Menyaring data agar fokus hanya di wilayah Kota Surabaya, menggabungkan titik halte ganda yang jaraknya berdekatan (dalam radius `35` meter), menyelaraskan seri bulanan skenario utama, dan menyamakan skala indikator antar kecamatan sebelum pengelompokan.
4. **Tahap 4: Modeling (Pemodelan dan Simulasi Keputusan)**
   Menjalankan lima analisis utama:
   - Mengelompokkan `31` kecamatan menjadi `3` klaster untuk mencari daerah dengan kesenjangan layanan tertinggi.
   - Menyusun `5` rekomendasi trayek baru "Dari Mana ke Mana" dan menentukan jenis armada yang cocok (`WiraWiri Suroboyo` vs `Suroboyo Bus`).
   - Menghitung perbandingan biaya BBM + perawatan terhadap pemasukan tiket (`Rp5.000/penumpang`) serta anggaran APBD `2022-2027`.
   - Membandingkan `5` metode peramalan penumpang untuk memproyeksikan jumlah penumpang `6` bulan ke depan (`Desember 2026 - Mei 2027`) dan menandai bulan-bulan anomali.
   - Menyediakan fungsi simulator anggaran (`simulasi_kebijakan`) untuk menguji apakah rencana tambah armada masih aman (`UNDERBUDGET`) atau melebihi batas anggaran (`OVERBUDGET`).
5. **Tahap 5: Evaluation (Pengecekan Otomatis dan Audit Keterbatasan)**
   Memastikan seluruh angka kunci di notebook cocok `100%` dengan data utama repositori serta mencatat keterbatasan data secara terbuka.
6. **Tahap 6: Deployment (Rekomendasi Praktis dan Sinkronisasi Dashboard)**
   Menyusun peta jalan langkah jangka pendek, menengah, dan panjang bagi pengambil kebijakan, serta memverifikasi sinkronisasi data ke dashboard web (`https://dashboard-sti.vercel.app`).

## Dataset yang Dipakai Langsung dari GitHub

Seluruh file berikut ditarik otomatis dari `https://raw.githubusercontent.com/naminai/FP-STI/main/...` saat sel awal notebook dijalankan:

| File di Repositori | Isi Utama |
|---|---|
| `data/processed/spti_dashboard_data.json` | Data terpadu profil `31` kecamatan, klaster layanan, ringkasan pemberhentian, dan rekomendasi `5` trayek baru |
| `data/assumptions/active_fleet_corridors.csv` | Pembagian `180` unit armada aktif di `17` koridor beserta panjang rute dan penumpang per koridor |
| `data/assumptions/fleet_baseline.csv` | Daftar jenis kendaraan, kapasitas angkut (`60`, `11`, `15`, dan `24` penumpang per unit), serta efisiensi BBM |
| `data/assumptions/budget_allocation.csv` | Realisasi dan rencana anggaran APBD `2022-2027` beserta kurva kebutuhan ideal tahunan |
| `data/estimated/spti_operational_monthly.csv` | Catatan operasional bulanan (jumlah perjalanan, jarak tempuh armada, dan penumpang) |
| `data/estimated/spti_financial_monthly.csv` | Perhitungan pendapatan tiket bulanan serta biaya BBM dan perawatan armada |
| `data/estimated/spti_ridership_forecast.csv` | Data historis penumpang, hasil evaluasi model, dan proyeksi `6` bulan ke depan |

## Ringkasan Temuan Utama

- **Akses halte warga masih belum merata**: Baru `44,01%` warga (`1.321.865` jiwa) yang tinggal dalam radius berjalan kaki `400 meter` dari `765` titik pemberhentian (`18` Terminal, `77` Halte Standar Bershelter, dan `670` Bus Stop Sederhana). Wilayah padat seperti **Kenjeran** (hanya `2` titik halte) dan **Semampir** (`5` titik halte) mencatat kesenjangan layanan tertinggi.
- **Lima rute prioritas menghubungkan terminal eksisting**: Untuk membuka akses permukiman di **Kenjeran**, **Semampir**, dan **Karang Pilang**, layanan pengumpan **WiraWiri Suroboyo** dinilai paling tepat. Sementara itu, wilayah pusat berpermintaan tinggi seperti **Sawahan** dan **Tambaksari** lebih membutuhkan kapasitas besar **Suroboyo Bus** (`60` penumpang per unit).
- **Tiket baru menutup sebagian biaya operasional**: Pada November 2026 (`832.447` penumpang), pendapatan tiket (`Rp5.000/penumpang`) menghasilkan `Rp4,16 M` dibanding biaya BBM dan perawatan `Rp9,92 M` (pendapatan tiket menutup `41,95%` biaya operasional langsung; Suroboyo Bus `58,46%` dan WiraWiri `25,46%`).
- **Tren naik dan batas aman anggaran 2027**: Permintaan penumpang diproyeksikan tumbuh mencapai sekitar `932.188` penumpang per bulan pada Mei 2027. Pada rencana APBD 2027 sebesar `Rp378 M` (dibanding kebutuhan ideal `Rp660 M`), penambahan armada secara bertahap/moderat masih berstatus aman (`UNDERBUDGET`), sedangkan ekspansi besar-besaran tanpa tambahan anggaran akan melewati batas pagu (`OVERBUDGET`).

## Keterbatasan Data Secara Jujur

1. **Belum ada pencatatan penumpang per kecamatan**: Data penumpang dari Dishub dicatat berdasarkan koridor/jalur, bukan lokasi naik-turun per kecamatan. Karena itu, tingkat kebutuhan transportasi di tiap kecamatan diperkirakan dari jumlah penduduk, kepadatan wilayah, jumlah sekolah, fasilitas kesehatan, dan pasar.
2. **Koridor FD 14 belum punya catatan penumpang terpisah**: Jalur **FD 14** sudah terpetakan memiliki `8` unit armada aktif, tetapi catatan jumlah penumpangnya masih bernilai kosong hingga November 2026 sehingga belum ikut dihitung dalam produktivitas per koridor.
3. **Biaya operasional berfokus pada BBM dan perawatan armada**: Model biaya bulanan menghitung kebutuhan BBM dan perawatan kendaraan di lapangan; pos belanja pegawai/pengemudi, administrasi kantor, dan pengadaan aset tetap perlu diperhitungkan pada anggaran daerah di luar biaya variabel armada (atau melalui menu simulasi anggaran tahunan).
4. **Proyeksi 6 bulan memakai asumsi kondisi normal**: Perkiraan penumpang hingga Mei 2027 mengasumsikan pola musiman, tarif, dan jadwal operasional berjalan stabil tanpa perubahan kebijakan mendadak atau gangguan besar di luar kebiasaan.
