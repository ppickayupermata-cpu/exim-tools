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
- Warehouse dan Warehouse SVP mencatat qty WH per baris rinci: Warehouse = Tambah/Full, SVP = Tambah/Full/Edit. Upload ulang Data Rinci mempertahankan qty WH yang sudah tercatat.
- Batas qty WH di Input WH = QTY PO dikurangi revisi yang belum kembali ke WH.
- `vercel.json` memuat header keamanan (CSP, HSTS, no-referrer, dll.).
- Hapus data rinci (role `rinciDel`: ppic, exim, whsvp) hanya lewat menu **Hapus Data** (rinci PO terpilih / satu bulan). PO dan qty WH tidak ikut terhapus. Warehouse SVP hanya melihat bagian data rinci di menu itu; hapus PO/bulan/riwayat tetap khusus ppic & exim.
- Kolom **WH** di Data Rinci menampilkan qty WH yang dicatat warehouse per baris (awal 0), total ada di baris paling bawah.
- Qty WH per baris Data Rinci boleh melebihi qty rinci (ditandai "Lebih N"). Hanya ada Tambah (Warehouse & SVP) dan Edit (hanya SVP); tidak ada Full.
- Arsip Return Revisi: saat PO dihapus (Hapus Data: PO terpilih / satu bulan), data revisinya otomatis disalin ke tabel `revisi_arsip` dan tetap tampil di Monitoring Return Revisi (Dashboard) dengan label **Arsip**.
- Animasi memakai **GSAP** (`npm install` untuk memasang): perpindahan halaman, kartu/tabel muncul berurutan, angka ringkasan menghitung naik, bar progres tumbuh, alert dan toast masuk halus, dan sorotan singkat saat qty berubah. Otomatis dimatikan bila perangkat memakai pengaturan "kurangi gerakan". Kode: `src/lib/motion.js` dan `src/components/Motion.jsx`.
- Halaman Data Rinci memuat banner **selisih**: total WH di Input WH (level PO) dibanding total qty WH yang tercatat per baris rinci. Selisih ≠ 0 tampil merah beserta penjelasan (belum tercatat / melebihi), 0 tampil hijau "Sinkron".
- Dashboard: kartu Progres punya tombol filter status (Semua, Close, Sebagian, Belum diisi, Telat) dengan jumlah PO di tiap tombol; daftar PO per buyer ikut terfilter.
