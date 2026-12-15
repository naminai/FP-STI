# Batasan Data, Metodologi, dan Interpretasi (Limitations)

Dokumen ini merinci seluruh batasan (*limitations*) data aktual, asumsi pemodelan, dan aturan interpretasi pada **Surabaya Public Transport Intelligence (SPTI)** agar temuan dashboard digunakan secara akurat dan bertanggung jawab.

---

## 1. Granularitas & Definisi Data Ridership

1. **Boardings, Bukan Penumpang Unik**: Data dari Dinas Perhubungan Kota Surabaya merekam jumlah *passenger boardings* (kejadian naik kendaraan per koridor per bulan), bukan jumlah individu unik. Penumpang yang melakukan transit antar koridor (misalnya pindah dari feeder WiraWiri ke Suroboyo Bus dalam jendela integrasi 2 jam) tercatat lebih dari satu kali.
2. **Agregasi Tingkat Koridor, Bukan Kecamatan**: Ridership aktual tersedia pada level koridor (`R1`, `R2`, `R4`, `R5`, `FD 01`-`FD 13`), bukan per kecamatan. Oleh karena itu, seluruh metrik ridership, operasional, dan finansial **tidak dapat** dipecah per kecamatan dan secara eksplisit diberi penjaga granularitas (*granularity guard*).
3. **Bulan Sebelum Layanan Aktif**: Suroboyo Bus baru beroperasi pada `2018-04` dan WiraWiri Suroboyo pada `2023-06` (dengan koridor tambahan seperti `FD 12` dan `FD 13` baru aktif di `2026`). Periode sebelum operasional dibiarkan bernilai `null` / `N/A`, bukan `0`, sehingga tidak boleh diperlakukan sebagai nol permintaan.

---

## 2. Rekonstruksi Armada Historis & Operasional

1. **Ramp-Up Historis Bersifat `ESTIMATED`**: Komposisi armada pemilik sistem sebanyak `191` unit (`65` Suroboyo Bus + `89` Gran Max + `18` HiAce + `19` Microbus) mencerminkan baseline saat ini, bukan jumlah armada pada tahun 2018-2023. Untuk menghindari kesalahan historis (*back-casting error*), jumlah armada historis (`2018-04` s.d. `2026-11`) direkonstruksi dengan kurva bertahap (*step ramp-up*) yang seluruhnya berstatus `ESTIMATED`.
2. **Ketergantungan pada Parameter Operasional Tetap**: Jumlah trip bulanan, *vehicle-km*, dan konsumsi BBM diturunkan dari asumsi *fleet availability*, hari operasi per bulan, *ritase* harian, panjang koridor rata-rata, dan rasio konsumsi BBM (`km/L`). Variasi kemacetan koridor, *deadhead mileage* (jarak dari/ke pool), dan hari libur nasional yang spesifik per koridor belum tercermin penuh.
3. **Pax/Trip, Bukan Load Factor Kursi**: Metrik `Passengers per Trip` membagi total penumpang dengan estimasi jumlah trip bulanan. Karena penumpang naik dan turun di sepanjang rute (*boarding and alighting turnover*), angka `Pax/Trip` dapat melebihi kapasitas duduk statis kendaraan dan **tidak** identik dengan *load factor* sesaat.

---

## 3. Batasan Model Finansial

1. **Bukan Realisasi Anggaran APBD / BLUD**: Angka pendapatan tarif, rincian biaya kas (*Fuel*, *Driver/Crew*, *Maintenance*, *Insurance/Admin/Clean*, *Overhead/Ticketing*, *Infra Maint*), serta *Funding Gap* adalah hasil simulasi parametrik (`ESTIMATED`), **bukan** angka laporan realisasi anggaran Pemerintah Kota Surabaya atau kontrak *Buy The Service* (BTS) resmi.
2. **Tarif Efektif Tertimbang**: Pendapatan tarif menggunakan estimasi tarif efektif rata-rata tertimbang (memperhitungkan proporsi penumpang umum `Rp5.000`, pelajar/mahasiswa `Rp2.500`, kelompok gratis seperti lansia/disabilitas/ASN berseragam tertentu, dan transfer gratis terintegrasi 2 jam), bukan jumlah transaksi per jenis kartu pembayaran aktual.
3. **Funding Gap vs Subsidi Resmi**: *Cash Funding Gap* (`Cash OPEX - Fare Revenue`) dan *Economic Funding Gap* (`Total Economic Cost - Fare Revenue`) merepresentasikan estimasi kebutuhan dukungan fiskal dalam model, dan tidak boleh diklaim sebagai nilai subsidi APBD resmi.

---

## 4. Batasan Valuasi Aset & Audit Infrastruktur

1. **Estimated Replacement Value, Bukan Nilai Buku Pemkot**: Valuasi kendaraan, perangkat pendukung (`GPS`, `CCTV`, `Ticketing`), dan halte merupakan estimasi biaya penggantian (*Estimated Replacement Value*) dalam rentang `Low / Base / High`, bukan nilai perolehan historis atau nilai buku teraudit pada Kartu Inventaris Barang (`KIB B/C`) Pemerintah Kota Surabaya.
2. **Register Tingkat Kategori, Bukan Nomor Polisi/VIN**: Tanpa akses ke register serial internal armada, penyusutan garis lurus dihitung pada tingkat kategori (`Large Bus`, `Gran Max`, `HiAce`, `Microbus`, perangkat pendukung, dan kelas halte) dengan umur ekonomis standar dan nilai residu seragam `10%`, bukan berdasarkan usia aktual tiap unit kendaraan.
3. **Kualitas Tag OpenStreetMap (OSM)**: Audit infrastruktur halte menggunakan data titik OSM yang telah dideduplikasi dalam radius `35 m`. Titik yang tidak memiliki tag bangunan halte atau nama yang jelas diklasifikasikan sebagai `Titik Pemberhentian Tanpa Bangunan Teridentifikasi` dengan nilai aset `Rp0` (`DERIVED`) guna mencegah penggelembungan nilai aset fiktif.
4. **Pemisahan Aset Eksternal**: Sebanyak `10` stasiun kereta api di Surabaya dan halte **Trans Jatim** (`K1/K2`) dipertahankan sebagai konteks jaringan regional semata dengan valuasi aset Pemkot Surabaya `Rp0`.

---

## 5. Batasan Geospasial, Peramalan, dan Simulasi Skenario

1. **Aksesibilitas Jarak Lurus (Euclidean Buffer `400 m`)**: Persentase cakupan wilayah dan estimasi populasi dalam radius `400 m` (dapat diatur `250-800 m`) dihitung dengan penyangga Euclidean pada proyeksi `EPSG:32749` menggunakan distribusi kerapatan penduduk homogen per kecamatan. Metrik ini belum memperhitungkan jaringan jalan pejalan kaki, hambatan fisik (sungai, rel, jalan tol), maupun sebaran permukiman mikro (*building footprint*).
2. **Horison & Stasioneritas Peramalan**: Panjang seri waktu WiraWiri Suroboyo masih terbatas (`42` bulan aktif, `2023-06` s.d. `2026-11`), dan seri Suroboyo Bus (`104` bulan aktif) mengalami pergeseran struktural (*structural breaks*) akibat pandemi COVID-19 (`2020-2021`) serta pembukaan koridor baru (`R2`, `R4`, `R5`, `FD 12`, `FD 13`). Karena itu, interval prediksi `80%` dan `95%` dapat melebar pada koridor yang baru berkembang.
3. **Deteksi Anomali Non-Kausal**: Metode *Rolling 12-Month Z-score* (`|z| >= 2.0`) dan `1.5x IQR` menandai lonjakan atau penurunan statistik secara deskriptif. Sistem tidak secara otomatis membuktikan penyebab eksternal (seperti peluncuran rute baru, pengalihan lalu lintas, atau perubahan tarif).
4. **Pertumbuhan Penumpang pada Simulator Bersifat Eksogen**: Pada halaman *Scenario Analysis*, variabel *Asumsi Pertumbuhan Ridership (%)* merupakan asumsi skenario independen yang ditentukan pengguna. Penambahan jumlah bus atau halte di simulator langsung memengaruhi *CAPEX*, *OPEX*, dan penyusutan, namun **tidak** otomatis menggandakan jumlah penumpang tanpa asumsi permintaan dari analis.
