import { ClipboardCheck, History, RotateCcw, LayoutDashboard, PanelsTopLeft, SquarePen, Table2, Trash2, Upload } from 'lucide-react'

// Daftar group/project di sidebar. Project baru cukup ditambah sebagai group baru di sini
// (beserta route-nya di App.jsx). `need` = hak akses role yang dibutuhkan (lihat config.js).
export const GROUPS = [
  {
    id: 'kaca',
    label: 'Monitoring Kaca ABE',
    icon: PanelsTopLeft,
    base: '/kaca',
    items: [
      { path: '', label: 'Dashboard', icon: LayoutDashboard },
      { path: 'data', label: 'Data PO', icon: Table2 },
      { path: 'input-wh', label: 'Input WH', icon: ClipboardCheck, need: 'whpage' },
      { path: 'revisi', label: 'Revisi & Kaca Pecah', icon: RotateCcw, need: 'wh' },
      { path: 'upload', label: 'Upload Excel', icon: Upload, need: 'upload' },
      { path: 'edit', label: 'Edit Data', icon: SquarePen, need: 'edit' },
      { path: 'hapus', label: 'Hapus Data', icon: Trash2, need: 'remove' },
      { path: 'riwayat', label: 'Riwayat', icon: History },
    ],
  },
]

export const KACA = '/kaca'
export const kacaPath = (p = '') => (p ? `${KACA}/${p}` : KACA)
