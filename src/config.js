// Dipakai server (api/) dan browser. Hak akses SELALU dicek ulang di server.
//  upload : unggah Excel | wh : input qty warehouse | edit : ubah/tambah isi data PO | remove : hapus data & riwayat | broken : ubah data kaca pecah (PPIC dan Exim; semua role boleh melihat)
export const ROLES = {
  ppic:      { label: 'PPIC',      upload: true,  wh: false, edit: true,  remove: true,  broken: true },
  warehouse: { label: 'Warehouse', upload: false, wh: true,  edit: false, remove: false },
  exim:      { label: 'Exim',      upload: true,  wh: false, edit: true,  remove: true,  broken: true },
  readonly:  { label: 'Read Only', upload: false, wh: false, edit: false, remove: false },
}
