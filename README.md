# Monitoring Kaca (React + Vite + Neon di Vercel)

Sistem mengikuti contoh clone-excel-web: login + role dari ENV, token HMAC 12 jam, `api/data` (baca) dan `api/act` (semua perubahan, hak akses dicek di server), tabel `logs` untuk Riwayat, data dimuat ulang tiap 15 detik. Tampilan mengikuti design.md. Sidebar berisi group per project (lihat `src/projects.js`); project baru ditambah sebagai group baru dengan route sendiri di `App.jsx`.

## Role
| Role | Lihat data | Input WH | Upload Excel | Edit / tambah isi data | Hapus data / riwayat |
|---|---|---|---|---|---|
| ppic | ya | tidak | ya | ya | ya |
| warehouse | ya | ya (Tambah, Full) | tidak | tidak | tidak |
| whsvp (Warehouse SVP) | ya | ya (Tambah, Full, **Edit total WH**) | tidak | tidak | tidak |
| exim | ya | tidak | ya | ya | ya |
| readonly | ya | tidak | tidak | tidak | tidak |

Role **exim** punya hak yang sama dengan ppic. Data **Return Revisi** (kaca yang pecah) bisa dilihat semua role (Data PO dan kartu Dashboard), tetapi hanya **warehouse** yang menginputnya, di menu *Return Revisi*. Alurnya WH → Vendor → RR → kembali ke QTY WH dan tidak bisa mundur: qty revisi di kolom WH mengurangi qty WH (sisa PO bertambah), perpindahan WH → Vendor → RR tidak mengubah qty WH, dan saat RR di-update ke WH qty WH ditambah kembali (sisa berkurang). **Warehouse SVP** (role `whsvp`) adalah atasan warehouse: punya semua fitur warehouse (Tambah, Full, Return Revisi, ubah qty revisi) ditambah tombol **Edit** total WH di menu Input WH untuk membetulkan salah input. Warehouse biasa tidak punya tombol Edit, dan ppic/exim tidak lagi bisa mengoreksi qty WH. Data di tabel `broken_glass`. Isi `APP_USERS` dengan `"role":"exim"` untuk akun Exim dan `"role":"whsvp"` untuk akun Warehouse SVP.

## Menjalankan
1. `npm install`
2. Salin `.env.example` ke `.env.local`, isi `DATABASE_URL`, `AUTH_SECRET`, `APP_USERS` (penjelasan login dan format array akun ada di dalam file contoh itu).
3. `npm run dev` (folder `api/` ikut dilayani oleh `vite.config.js`). Tabel dibuat otomatis.
4. Deploy: import ke Vercel (preset Vite), hubungkan Neon, isi `APP_USERS` dan `AUTH_SECRET` di Environment Variables (tanpa tanda petik).

## Cara kerja
- **Upload Excel**: semua sheet dibaca, kolom `NO. PO BUYER`, `BUYER`, `NO. SO SAP`, `QTY` diambil. Bulan tiap PO ditentukan dari tanggal **SCHEDULE ABE** (kolom jadwal paling kanan yang terisi; PO KACA KE ABE dan PERMINTAAN KP tidak dipakai). Jika jadwal kosong, dipakai judul bagian / `PERIODE`. Bulan bisa diubah di tabel pemeriksaan sebelum disimpan. PO kembar di beberapa sheet memakai yang jadwalnya paling baru. PO + SO sama diperbarui, qty WH tidak tertimpa. Ada ringkasan baru/sama/berubah dan konfirmasi bila ada data lama berubah.
- **Upload ulang & deteksi perubahan**: setelah file dibaca, aplikasi membandingkan tiap baris dengan data tersimpan (kunci PO + SO) dan menampilkan PO **Baru**, **Berubah** (QTY / buyer / bulan / jadwal, nilai lama → baru), dan **Hilang** (ada di database untuk bulan yang diunggah tetapi tidak ada di Excel; input manual diabaikan). Bulan yang belum pernah ada ditandai "Bulan baru terdeteksi". Centang perubahan yang mau diterapkan (baru & berubah tercentang, hilang tidak), lalu klik Terapkan. Qty WH tidak tertimpa; PO hilang yang dicentang dihapus beserta qty WH-nya. "Unduh Excel hasil filter" mengekspor baris yang terbaca ke .xlsx; Data PO juga punya tombol Unduh Excel.
- **Input WH**: kolom WH adalah kotak isian berisi total qty WH. Ketik totalnya lalu Simpan (atau Enter, Esc untuk batal); `Full` menyamakan dengan QTY. WH = QTY → Close (hijau), kurang → abu-abu, lebih → alert Sesuaikan / Edit. Server juga menolak nilai melebihi QTY.
- Setelah mengganti `package.json` (paket xlsx 0.20.3 dari cdn.sheetjs.com), jalankan `npm install` lagi.
- **SCHEDULE ABE**: dibaca dari semua kolom berjudul "SCHEDULE ABE ..." di tiap sheet; yang dipakai kolom paling kanan yang terisi (jadwal ulang menimpa jadwal lama). Tanggal berupa angka serial Excel, "6/11/2026", atau teks "5 okt" didukung.
- **Keterangan di bawah status**: WH belum penuh dan hari ini (WIB) melewati SCHEDULE ABE → "Telat N hari" (merah, baris ditandai merah). Jadwal hari ini → "Jadwal hari ini"; belum lewat → "N hari lagi"; Close → "Selesai tepat waktu" atau "Selesai, telat N hari" (dibandingkan dengan waktu input WH terakhir).
- **Edit Data (PPIC)**: ubah NO. PO BUYER, BUYER, NO. SO SAP, QTY, SCHEDULE ABE, dan bulan per baris, atau tambah PO manual. Perubahan tercatat di Riwayat. Upload ulang memperbarui data dari Excel, tetapi SCHEDULE ABE yang kosong di Excel tidak menghapus jadwal yang sudah ada.
- Data yang diunggah sebelum fitur jadwal tidak punya SCHEDULE ABE; unggah ulang file Excel yang sama untuk mengisinya.

## Data Rinci
- Upload Data Rinci (ppic/exim) di menu Upload Excel; baris dikelompokkan per NO. PO BUYER + NO. SO SAP. Klik seluruh sel nomor PO di Data PO untuk membuka data rinci di tab baru.
- Alamat data rinci memakai token terenkripsi (AES-256-GCM, kunci turunan `AUTH_SECRET`), terikat ke akun yang membuka dan kedaluwarsa 24 jam; nomor PO/SO tidak tampil di URL.
- Warehouse dan Warehouse SVP mencatat qty WH per baris rinci: Warehouse = Tambah, SVP = Tambah/Edit. Upload ulang Data Rinci mempertahankan qty WH yang sudah tercatat.
- Batas qty WH di Input WH = QTY PO dikurangi revisi yang belum kembali ke WH.
- `vercel.json` memuat header keamanan (CSP, HSTS, no-referrer, dll.).
- Hapus data rinci (role `rinciDel`: ppic, exim, whsvp) hanya lewat menu **Hapus Data** (rinci PO terpilih / satu bulan). PO dan qty WH tidak ikut terhapus. Warehouse SVP hanya melihat bagian data rinci di menu itu; hapus PO/bulan/riwayat tetap khusus ppic & exim.
- Kolom **WH** di Data Rinci menampilkan qty WH yang dicatat warehouse per baris (awal 0), total ada di baris paling bawah.
- Qty WH per baris Data Rinci dibatasi maksimal qty rinci (input dan server otomatis mentok di batas; data lama yang sudah lebih tetap ditandai "Lebih N"). Hanya ada Tambah (Warehouse & SVP) dan Edit (hanya SVP); tidak ada Full.
- Arsip Return Revisi: saat PO dihapus (Hapus Data: PO terpilih / satu bulan), data revisinya otomatis disalin ke tabel `revisi_arsip` dan tetap tampil di Monitoring Return Revisi (Dashboard) dengan label **Arsip**.
- Animasi memakai **GSAP** (`npm install` untuk memasang): perpindahan halaman, kartu/tabel muncul berurutan, angka ringkasan menghitung naik, bar progres tumbuh, alert dan toast masuk halus, dan sorotan singkat saat qty berubah. Otomatis dimatikan bila perangkat memakai pengaturan "kurangi gerakan". Kode: `src/lib/motion.js` dan `src/components/Motion.jsx`.
- Halaman Data Rinci memuat banner **selisih**: total WH di Input WH (level PO) dibanding total qty WH yang tercatat per baris rinci. Selisih ≠ 0 tampil merah, 0 tampil hijau "Sinkron".
- Dashboard: kartu Progres punya tombol filter status (Semua, Close, Sebagian, Belum diisi, Telat) dengan jumlah PO di tiap tombol; daftar PO per buyer ikut terfilter.
- Return Revisi: keterangan hanya satu untuk WH, Vendor, dan RR. Saat qty dipindah, keterangan otomatis terbawa; di kolom Vendor/RR ada tombol **Ganti keterangan** (timpa seluruhnya) dan **Tambah keterangan** (baris baru, diberi awalan Vendor:/RR:).

## Membetulkan qty PC yang salah baca
Upload ulang file Data Rinci yang sama. Teks seperti `2,772` atau `2.772` pada satuan PC/PCS terbaca 2772, dan qty WH yang sudah tercatat tetap dipertahankan.

## Catatan kode
Komentar dari file kode dipindahkan ke sini.

### api/act.js
- Semua perubahan data lewat sini; hak akses dicek di server berdasarkan token login.
- upload Excel (PPIC). PO+SO sama diperbarui, qty WH tidak tertimpa.
- verifikasi: semua PO+SO yang dikirim harus benar-benar ada di database
- input qty warehouse. mode: add (tambah ke WH) | set (koreksi total WH) | full (samakan dengan QTY)
- Edit total = Warehouse SVP; Tambah & Full = Warehouse & Warehouse SVP
- batas qty WH = QTY PO dikurangi revisi yang belum kembali ke WH (masih di WH/Vendor/RR)
- unduh template upload asli (hanya user yang boleh upload). kind: 'rinci' = template Data Rinci
- upload Data Rinci (PPIC/Exim). Dikelompokkan per NO. PO BUYER + NO. SO SAP; data lama pasangan yang sama diganti.
- pertahankan qty WH yang sudah dicatat: cocokkan baris lama dengan baris baru (kode + deskripsi + qty + ukuran, urut kemunculan)
- hapus data lama pasangan PO+SO yang ada di file, lalu isi ulang (satu perintah, tidak setengah jalan)
- data rinci satu PO. Hanya lewat tautan terenkripsi (token) milik user yang login
- catat qty WH per baris data rinci. add = Warehouse & SVP, set (edit) = hanya Warehouse SVP. Tidak ada mode Full (mencegah salah input massal). Qty WH dibatasi maksimal qty rinci.
- Warehouse: qty revisi di kolom WH (kaca pecah). Mengurangi qty master WH; qty 0 = hapus. qty = qty yang berada di kolom WH.
- total revisi = di WH + sudah pindah ke vendor/RR/kembali
- >0: qty master WH berkurang, <0: dikembalikan
- batalkan penyesuaian WH
- Warehouse: ubah tanggal kolom Vendor/RR dan keterangan. Keterangan SATU untuk semua kolom: how = replace (ganti seluruhnya) | append (tambah baris baru)
- Warehouse: pindahkan qty WH -> Vendor -> RR -> kembali ke qty master WH (tidak bisa mundur)
- RR -> kembali ke QTY master WH (sisa berkurang)
- batalkan penambahan WH
- ubah isi satu PO (PPIC)
- tambah satu PO manual (PPIC)
- hapus data rinci. Hanya PPIC, Exim, Warehouse SVP. mode: orders (id PO) | month (bulan)
- hapus PO terpilih (PPIC)
- salin data revisi (Return Revisi) ke arsip dalam satu perintah yang sama dengan penghapusan PO
- hapus semua PO dalam satu bulan (PPIC)

### src/pages/Rinci.jsx
- bawaan: No. PO & No. SO disembunyikan karena sudah tampil di judul halaman (bisa ditampilkan lagi lewat tombol di atas tabel)
- Sel pencatatan qty WH per baris rinci: Tambah (Warehouse dan SVP), Edit (hanya Warehouse SVP). Tidak ada Full.
- Halaman Data Rinci satu PO (tab baru dari Data PO). Alamat memakai token terenkripsi, bukan nomor PO/SO apa adanya.
- { po, so, rows }
- penyimpanan tidak tersedia
- rekonsiliasi: total WH di Input WH (level PO) dibanding total qty WH yang tercatat di data rinci
- > 0: belum tercatat di rinci, < 0: rinci melebihi total WH

### src/pages/Orders.jsx
- label "Baru" hilang sendiri setelah 24 jam
- urutan terlama -> terbaru (yang terbaru di paling bawah)
- titip sesi login agar tab baru (Data Rinci) langsung terbuka tanpa login ulang
- penyimpanan tidak tersedia
- penyimpanan tidak tersedia

### src/components/BrokenModal.jsx
- Satu bagian form pemindahan qty antar kolom (WH -> Vendor -> RR -> QTY WH). Tidak bisa mundur.
- Tanggal kolom Vendor / RR + SATU keterangan yang sama untuk WH, Vendor, dan RR: bisa diganti seluruhnya atau ditambah baris baru
- Tombol pensil (b) pada tiap kolom Return Revisi.
- - WH: input / ubah qty revisi (kaca pecah) -> mengurangi qty WH.
- - Vendor: input berapa qty dari WH yang dikirim ke Vendor (maks. qty di kolom WH).
- - RR: input berapa qty dari Vendor yang masuk RR (maks. qty di kolom Vendor), dan kembalikan RR ke QTY WH.
- Tombol centang 2 (c): pindahkan SEMUA qty kolom ini ke tahap berikutnya (quick migrate), cukup konfirmasi tanggal.
- Alert tampilan lengkap keterangan (tombol komentar di kolom Return Revisi).

### src/pages/RevisiWH.jsx
- Tabel khusus Warehouse untuk Return Revisi: WH -> Vendor -> RR -> kembali ke QTY WH.

### src/pages/InputWH.jsx
- batas qty WH = QTY PO dikurangi revisi yang belum kembali ke WH (masih di WH/Vendor/RR)
- null = tidak sedang diedit
- WH berubah (Full, Sesuaikan, atau input orang lain): tampilkan angka tersimpan, buang ketikan lama
- mode 'add': tambahkan ke WH yang sudah ada | 'set': koreksi total WH menjadi angka yang diketik
- true = hanya yang belum close

### src/pages/Upload.jsx
- tampilan nilai di kolom Detail: angka dengan pemisah ribuan, bulan & tanggal dalam bahasa Indonesia
- pilihan manual per baris perubahan; default: baru & berubah dicentang, hilang tidak
- bandingkan dengan data yang sudah tersimpan (PO + SO sama): baru, berubah, sama, dan hilang dari Excel
- agar file yang sama bisa dipilih lagi

### src/pages/EditData.jsx
- eslint-disable-line react-hooks/exhaustive-deps

### src/lib/parseRinci.js
- File Data Rinci dibaca berdasarkan judul kolom, lihat bagian Template Data Rinci di bawah.
- nomor PO / SO: angka bulat (boleh tertulis sebagai teks atau angka)
- aoa = array baris (array sel). Mengembalikan { rows, skippedTotal, blank, headerRows, invalid }
- baris subtotal bawaan Excel

### src/components/UploadRinci.jsx
- Upload Data Rinci (PPIC/Exim): baris dikelompokkan otomatis per NO. PO BUYER + NO. SO SAP,
- lalu muncul di Data PO (klik nomor PO untuk membuka data rinci di tab baru).

### src/components/AppContext.jsx
- Data disimpan di database server, jadi PPIC, Warehouse, dan Read Only melihat data yang sama.
- Data dimuat ulang tiap 15 detik dan setiap tab dibuka kembali.
- hanya hasil request terbaru yang dipakai
- supaya polling tidak diulang dari awal tiap App dirender
- kirim aksi ke server. Mengembalikan { ok, data } atau { ok:false, error, status, data }
- abaikan data lama yang masih di perjalanan
- ---- aksi ----
- bulan yang semua PO-nya sudah dihapus tetap muncul bila masih punya arsip Return Revisi
- jika bulan terpilih belum punya data, pindah ke bulan terdekat yang ada datanya
- penyimpanan tidak tersedia

## Upload Data Rinci: pilih baris
Mode "Pilih baris" hanya memperbarui baris yang dicentang, dicocokkan dari PO, SO, kode material, tebal, lebar, dan tinggi. Yang diperbarui: deskripsi, keterangan, qty, satuan. Qty WH dipertahankan, kecuali melebihi qty baru. Baris yang tidak ada di database dilewati dan dilaporkan.

### src/lib/exportExcel.js
- Ubah satu order dari aplikasi menjadi baris untuk exportOrdersXlsx.
- Unduh daftar PO (hasil filter) sebagai file .xlsx. Kolom mengikuti tabel di aplikasi.
- Unduh data rinci satu PO (semua kolom seperti di halaman Data Rinci).

## Template Data Rinci
Kolom dibaca dari judul di baris header tiap sheet (semua sheet dibaca). Kolom lain seperti Tanggal, In, Sisa, dan Revisi diabaikan.

| Judul di Excel | Dipakai sebagai |
| --- | --- |
| Purchasing Document | No. PO Buyer |
| Code | Kode Material |
| Description (SAP) | Deskripsi |
| Decription (SJ) | Keterangan Buyer |
| Order Quantity / Qty PO | Qty |
| UOM | Satuan |
| Req. Tracking Number | No. SO SAP |
| TEBAL | Tebal |
| TINGGI | Tinggi (disimpan di kolom database `lebar`) |
| PANJANG | Panjang (disimpan di kolom database `tinggi`) |

Jika judul tidak ditemukan, file dibaca berdasarkan urutan kolom A sampai J.

## Template Data Rinci
Template diunduh dari menu Unduh di halaman Upload Excel. Filenya `public/TEMPLATE_DATA_RINCI.xlsx`, dibuat dari file master asli: header dua baris, warna, merge, dan lebar kolom dipertahankan, tanpa freeze, data dikosongkan. Sheet pertama berisi dua baris contoh (PO 4300000001) yang harus dihapus sebelum upload. Untuk mengubah template, ganti file tersebut.
