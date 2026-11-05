// Dipakai server (api/) dan browser. Hak akses SELALU dicek ulang di server.
//  upload : unggah Excel | wh : input qty warehouse | edit : ubah/tambah isi data PO | remove : hapus data & riwayat
export const ROLES = {
  ppic:      { label: 'PPIC',      upload: true,  wh: false, edit: true,  remove: true },
  warehouse: { label: 'Warehouse', upload: false, wh: true,  edit: false, remove: false },
  readonly:  { label: 'Read Only', upload: false, wh: false, edit: false, remove: false },
}
