import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Download, FileDown, FileSpreadsheet } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { exportOrdersXlsx, orderToRow } from '../lib/exportExcel.js'
import { monthLabel, num } from '../lib/format.js'

// Tombol berisi daftar unduhan: template upload + Excel data PO per bulan.
export default function DownloadMenu() {
  const { orders, months, downloadTemplate, toast } = useApp()
  const [open, setOpen] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' && setOpen(false) : !ref.current?.contains(e.target) && setOpen(false))
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  const run = (fn) => {
    fn()
    setOpen(false)
  }

  return (
    <div className="dl-menu" ref={ref}>
      <button type="button" className="btn ghost" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Download size={17} aria-hidden="true" /> Unduh <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <div className="dl-pop" role="menu">
          <div className="dl-title">Template upload</div>
          <button type="button" role="menuitem" className="dl-item" onClick={async () => {
              setOpen(false)
              const r = await downloadTemplate()
              if (r.error) toast(r.error, 'err')
            }}>
            <FileDown size={16} aria-hidden="true" />
            <span>Template upload (file asli)</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="dl-item"
            onClick={async () => {
              setOpen(false)
              const r = await downloadTemplate('rinci')
              if (r.error) toast(r.error, 'err')
            }}
          >
            <FileDown size={16} aria-hidden="true" />
            <span>Template Data Rinci (file asli)</span>
          </button>
          <div className="dl-title">Data PO per bulan</div>
          {months.length === 0 && <p className="muted dl-empty">Belum ada data.</p>}
          {[...months].reverse().map((m) => (
            <button
              key={m.month}
              type="button"
              role="menuitem"
              className="dl-item"
              onClick={() => run(() => exportOrdersXlsx(orders.filter((o) => o.month === m.month).map(orderToRow), `data-po-${m.month}.xlsx`))}
            >
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span>{monthLabel(m.month)}</span>
              <small className="muted tnum">{num(m.orders)} PO</small>
            </button>
          ))}
          {months.length > 1 && (
            <button type="button" role="menuitem" className="dl-item all" onClick={() => run(() => exportOrdersXlsx(orders.map(orderToRow), 'data-po-semua-bulan.xlsx'))}>
              <FileSpreadsheet size={16} aria-hidden="true" />
              <span>Semua bulan (1 file)</span>
              <small className="muted tnum">{num(orders.length)} PO</small>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
