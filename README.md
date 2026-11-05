# Monitoring Kaca (React + Vite + Neon di Vercel)

Sistem mengikuti contoh clone-excel-web: login + role dari ENV, token HMAC 12 jam, `api/data` (baca) dan `api/act` (semua perubahan, hak akses dicek di server), tabel `logs` untuk Riwayat, data dimuat ulang tiap 15 detik. Tampilan mengikuti design.md. Sidebar berisi group per project (lihat `src/projects.js`); project baru ditambah sebagai group baru dengan route sendiri di `App.jsx`.

## Role
| Role | Lihat data | Input WH | Upload Excel | Edit / tambah isi data | Hapus data / riwayat |
|---|---|---|---|---|---|
| ppic | ya | tidak | ya | ya | ya |
| warehouse | ya | ya | tidak | tidak | tidak |
| readonly | ya | tidak | tidak | tidak | tidak |

## Menjalankan
1. `npm install`
2. Salin `.env.example` ke `.env` (atau `.env.local`), isi `DATABASE_URL`, `APP_USERS`, `AUTH_SECRET`.
3. `npm run dev` (folder `api/` ikut dilayani oleh `vite.config.js`). Tabel dibuat otomatis.
4. Deploy: import ke Vercel (preset Vite), hubungkan Neon, isi `APP_USERS` dan `AUTH_SECRET` di Environment Variables (tanpa tanda petik).

## Cara kerja
- **Upload Excel**: semua sheet dibaca, kolom `NO. PO BUYER`, `BUYER`, `NO. SO SAP`, `QTY` diambil. Bulan dibaca dari judul bagian dan `PERIODE`; bisa diubah di tabel pemeriksaan sebelum disimpan. PO + SO sama diperbarui, qty WH tidak tertimpa. Ada ringkasan baru/sama/berubah dan konfirmasi bila ada data lama berubah.
- **Input WH**: kolom WH adalah kotak isian berisi total qty WH. Ketik totalnya lalu Simpan (atau Enter, Esc untuk batal); `Full` menyamakan dengan QTY. WH = QTY → Close (hijau), kurang → abu-abu, lebih → alert Sesuaikan / Edit. Server juga menolak nilai melebihi QTY.
- Setelah mengganti `package.json` (paket xlsx 0.20.3 dari cdn.sheetjs.com), jalankan `npm install` lagi.
- **SCHEDULE ABE**: dibaca dari semua kolom berjudul "SCHEDULE ABE ..." di tiap sheet; yang dipakai kolom paling kanan yang terisi (jadwal ulang menimpa jadwal lama). Tanggal berupa angka serial Excel, "6/11/2026", atau teks "5 okt" didukung.
- **Keterangan di bawah status**: WH belum penuh dan hari ini (WIB) melewati SCHEDULE ABE → "Telat N hari" (merah, baris ditandai merah). Jadwal hari ini → "Jadwal hari ini"; belum lewat → "N hari lagi"; Close → "Selesai tepat waktu" atau "Selesai, telat N hari" (dibandingkan dengan waktu input WH terakhir).
- **Edit Data (PPIC)**: ubah NO. PO BUYER, BUYER, NO. SO SAP, QTY, SCHEDULE ABE, dan bulan per baris, atau tambah PO manual. Perubahan tercatat di Riwayat. Upload ulang memperbarui data dari Excel, tetapi SCHEDULE ABE yang kosong di Excel tidak menghapus jadwal yang sudah ada.
- Data yang diunggah sebelum fitur jadwal tidak punya SCHEDULE ABE; unggah ulang file Excel yang sama untuk mengisinya.
