// Dipakai server (api/) dan browser. Hak akses SELALU dicek ulang di server.
//  upload : unggah Excel | wh : input qty warehouse (Tambah, Full, Return Revisi) | whEdit : tombol Edit total WH di Input WH (hanya Warehouse SVP)
//  whpage : boleh membuka halaman Input WH | edit : ubah/tambah isi data PO | remove : hapus data & riwayat. Data revisi bisa dilihat semua role.
//  Warehouse SVP = atasan Warehouse: semua fitur Warehouse + Edit total WH.
export const ROLES = {
  ppic:      { label: 'PPIC',          upload: true,  wh: false, whEdit: false, whpage: false, edit: true,  remove: true },
  warehouse: { label: 'Warehouse',     upload: false, wh: true,  whEdit: false, whpage: true,  edit: false, remove: false },
  whsvp:     { label: 'Warehouse SVP', upload: false, wh: true,  whEdit: true,  whpage: true,  edit: false, remove: false },
  exim:      { label: 'Exim',          upload: true,  wh: false, whEdit: false, whpage: false, edit: true,  remove: true },
  readonly:  { label: 'Read Only',     upload: false, wh: false, whEdit: false, whpage: false, edit: false, remove: false },
}
