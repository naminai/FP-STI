# Surabaya Public Transport Intelligence (SPTI)

Evaluasi layanan angkutan umum **Suroboyo Bus** dan **WiraWiri Suroboyo** di Kota Surabaya untuk membantu pemerintah kota memahami kondisi layanan di lapangan, merencanakan rute baru, dan menguji dampak anggaran sebelum menambah armada.

## Tentang Proyek

Proyek ini memetakan dan menilai kinerja transportasi publik di **31 kecamatan Kota Surabaya** dengan total penduduk **3.003.860 jiwa** (luas wilayah `334,50 km2`). Data layanan **Suroboyo Bus** (April 2018 sampai November 2026, `104` bulan) dan **WiraWiri Suroboyo** (Juni 2023 sampai November 2026, `42` bulan) dianalisis untuk menjawab empat kebutuhan praktis pemerintah kota:

1. **Menemukan wilayah yang kurang terlayani**: Memetakan kecamatan padat yang warganya masih kesulitan menjangkau halte atau rute angkutan umum.
2. **Mengukur efisiensi biaya vs penjualan tiket**: Membandingkan pemasukan tiket penumpang dengan biaya bahan bakar (BBM) dan perawatan kendaraan.
3. **Membandingkan anggaran dengan kebutuhan ideal**: Melihat sejauh mana alokasi APBD tahunan sudah mencukupi kebutuhan operasional armada dan koridor.
4. **Menyimulasikan penambahan armada**: Menguji apakah rencana pembelian bus baru dan pembukaan trayek masih aman di bawah batas anggaran tahunan.

## Ringkasan Angka Utama

Berikut gambaran kondisi layanan transportasi publik Kota Surabaya pada posisi data terbaru (**November 2026**):

- **Armada & Koridor Aktif**: Sebanyak `180` armada beroperasi setiap hari di `17` koridor (`40` unit Suroboyo Bus dan `140` unit WiraWiri Suroboyo), dengan daya tampung serentak `4.293` penumpang.
- **Titik Naik-Turun Penumpang**: Terdapat `765` titik pemberhentian bersih yang terdiri atas `18` Terminal, `77` Halte Bershelter, dan `670` Bus Stop Sederhana.
- **Tarif & Jumlah Penumpang**: Dengan tarif efektif `Rp5.000/penumpang`, tercatat `832.447` penumpang sepanjang November 2026 (`579.766` penumpang Suroboyo Bus dan `252.681` penumpang WiraWiri Suroboyo).
- **Biaya Operasional vs Pendapatan Tiket**: Biaya operasional BBM dan perawatan armada pada November 2026 tercatat `Rp9,92 M`, sementara pendapatan dari penjualan tiket mencapai `Rp4,16 M` (tiket menutup `41,95%` biaya operasional langsung).
- **Anggaran APBD vs Kebutuhan Ideal (2022-2027)**: Alokasi anggaran daerah naik dari `Rp68,2 M` pada 2022 hingga rencana `Rp378 M` pada 2027, sedangkan kebutuhan ideal tahunan ikut meningkat dari `Rp120,6 M` (2022) menjadi `Rp660 M` (2027) seiring bertambahnya armada dan koridor.

## 7 Halaman Dashboard

Dashboard web disusun ke dalam `7` halaman utama agar pengambil keputusan bisa membaca laporan dengan cepat tanpa perlu mengolah angka mentah lagi:

1. **Executive Overview**: Ringkasan kondisi layanan dalam satu layar, menampilkan jumlah penumpang bulanan, `180` armada aktif, perbandingan biaya operasional BBM dan perawatan terhadap pendapatan tiket, serta grafik APBD `2022-2027` dibanding kebutuhan ideal.
2. **Geospatial Intelligence**: Peta sebaran wilayah `31` kecamatan Kota Surabaya untuk melihat area dengan kekurangan layanan paling tinggi. Peta ini memuat `18` Terminal interaktif yang bisa diklik atau diarahkan kursor, sebaran visual titik halte, `18` jalur rute yang bisa diklik untuk melihat deskripsi dan jumlah armada, pengatur radius jalan kaki `400 m`, serta `5` rekomendasi trayek baru "Dari Mana ke Mana" (*Kenjeran*, *Semampir*, *Sawahan*, *Karang Pilang*, dan *Tambaksari*).
3. **Ridership Analytics**: Grafik perkembangan jumlah penumpang dari waktu ke waktu, perbandingan pertumbuhan bulanan dan tahunan, pola musim ramai, serta daftar koridor paling padat hingga yang masih sepi.
4. **Operational Performance**: Evaluasi kerja armada di lapangan, meliputi perkiraan jumlah perjalanan harian, rata-rata penumpang per unit per hari, konsumsi BBM, dan biaya operasional per penumpang pada masing-masing layanan.
5. **Asset Management**: Inventaris seluruh armada dan infrastruktur beserta perkiraan nilai penggantiannya, rincian kapasitas maksimal tiap jenis kendaraan (`60` penumpang untuk Suroboyo Bus, serta `11`, `15`, dan `24` penumpang per unit untuk WiraWiri) dengan total daya tampung `4.293` penumpang, daftar `765` titik pemberhentian, dan jadwal perawatan.
6. **Forecasting**: Proyeksi jumlah penumpang untuk `6` bulan ke depan (`Desember 2026 - Mei 2027`) berdasarkan tren historis, lengkap dengan penanda bulan-bulan yang pernah mengalami lonjakan atau penurunan tidak biasa.
7. **Scenario Analysis**: Alat simulasi langsung untuk menguji rencana penambahan armada dan halte. Pengguna dapat mengatur batas anggaran tahunan (nilai awal rencana 2027 sebesar `Rp378 M`) untuk melihat status apakah masih aman (`UNDERBUDGET`) atau melebihi batas (`OVERBUDGET`), sekaligus menghitung tambahan penumpang dari kapasitas armada baru.

## Link Penting

| Komponen | Tautan | Keterangan |
|---|---|---|
| **Google Colab (Final)** | [Buka di Google Colab](https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb) | Buku kerja analisis lengkap ([`notebooks/FP_STI_CRISP_DM.ipynb`](https://github.com/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb)), bisa langsung dijalankan dengan `Run all` |
| **Dashboard Web (Vercel)** | [https://dashboard-sti.vercel.app](https://dashboard-sti.vercel.app) | Tampilan dashboard interaktif online |
| **Repositori GitHub** | [https://github.com/naminai/FP-STI](https://github.com/naminai/FP-STI) | Pusat penyimpanan kode, data, dan dokumentasi proyek |
| **GitHub Project Board** | [https://github.com/users/naminai/projects/4](https://github.com/users/naminai/projects/4) | Papan pemantauan progres pekerjaan tim |
| **Daftar Task (Issues)** | [https://github.com/naminai/FP-STI/issues](https://github.com/naminai/FP-STI/issues) | Catatan daftar tugas dan penyelesaian kendala |

## Anggota Kelompok

| Nama | Peran Utama | Fokus Pekerjaan |
|---|---|---|
| **Donny** | Project Management & Dashboard Developer | Mengatur repositori GitHub, mengintegrasikan data, dan membangun aplikasi dashboard web di Vercel |
| **Zufar** | Dashboard UI/UX Designer | Merancang tata letak, alur tampilan, warna, tipografi, dan pemilihan grafik pada dashboard |
| **Anjely** | Google Colab & Data Science Analyst | Menyusun analisis data bertahap di Google Colab, membangun model peramalan, dan merumuskan rekomendasi |

Pengumpulan data awal, pencarian referensi, serta peninjauan hasil akhir dikerjakan bersama oleh seluruh anggota kelompok.

## Struktur Folder

- `dashboard/` : Berisi aplikasi web dashboard interaktif yang menyajikan ketujuh halaman laporan untuk pengguna.
- `data/` : Menyimpan data mentah publik, tabel asumsi biaya dan armada, hasil perhitungan layanan, serta data siap pakai untuk peta dan grafik.
- `docs/` : Memuat catatan metodologi perhitungan, keterbatasan data, laporan uji dashboard, serta panduan pengaturan Vercel dan GitHub (`docs/dashboard/vercel_github_setup.md` menggantikan dokumen pengaturan lama yang sebelumnya berada di `dashboard/`).
- `metadata/` : Menyimpan daftar sumber data resmi dan kamus istilah agar asal-usul setiap angka dapat ditelusuri.
- `notebooks/` : Berisi buku kerja analisis di Google Colab (`FP_STI_CRISP_DM.ipynb`) beserta panduan singkat cara membukanya (`notebooks/README.md`).
- `outputs/` : Menampung folder keluaran ringkasan hasil analisis dari proses Google Colab.
- `project_management/` : Berisi arsip catatan pengelolaan proyek dan pembagian tugas tim.
- `references/` : Menyimpan daftar referensi dan sumber bacaan pendukung penelitian.
- `scripts/` : Berisi skrip Python untuk mengunduh data publik, menyusun dataset bersih, serta memeriksa keaslian dan konsistensi angka.

## Alur Kerja Proyek

```mermaid
flowchart LR
  A["1. Data Publik (BPS, Dishub, Peta)"] --> B["2. Analisis CRISP-DM (Google Colab)"] --> C["3. Repositori Utama (GitHub FP-STI)"] --> D["4. Sinkronisasi Otomatis (GitHub Actions)"] --> E["5. Dashboard Web (Vercel)"]
```
