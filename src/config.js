// Dipakai server (api/) dan browser. Hak akses SELALU dicek ulang di server.
//  upload : unggah Excel | wh : input qty warehouse (Tambah, Full, revisi, close, kaca pecah) | whEdit : tombol Edit total WH (PPIC & Exim)
//  whpage : boleh membuka halaman Input WH | edit : ubah/tambah isi data PO | remove : hapus data & riwayat. Data kaca pecah bisa dilihat semua role.
export const ROLES = {
  ppic:      { label: 'PPIC',      upload: true,  wh: false, whEdit: true,  whpage: true,  edit: true,  remove: true },
  warehouse: { label: 'Warehouse', upload: false, wh: true,  whEdit: false, whpage: true,  edit: false, remove: false },
  exim:      { label: 'Exim',      upload: true,  wh: false, whEdit: true,  whpage: true,  edit: true,  remove: true },
  readonly:  { label: 'Read Only', upload: false, wh: false, whEdit: false, whpage: false, edit: false, remove: false },
}
