import { Download } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { exportOrdersXlsx, orderToRow } from '../lib/exportExcel.js'
import { monthLabel } from '../lib/format.js'

// Tombol unduh Excel untuk bulan yang sedang dipilih (mengikuti MonthNav).
export default function DownloadMonthButton() {
  const { orders, month, toast } = useApp()
  const rows = orders.filter((o) => o.month === month)
  return (
    <button
      type="button"
      className="btn ghost"
      disabled={!rows.length}
      onClick={() => {
        exportOrdersXlsx(rows.map(orderToRow), `data-po-${month}.xlsx`)
        toast(`Excel ${monthLabel(month)} diunduh`)
      }}
      title={rows.length ? `Unduh data ${monthLabel(month)} (.xlsx)` : 'Tidak ada data di bulan ini'}
    >
      <Download size={17} aria-hidden="true" /> Unduh Excel
    </button>
  )
}
