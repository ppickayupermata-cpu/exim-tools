import { useMemo, useState } from 'react'
import { Search, SearchX } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import BrokenCell from '../components/BrokenCell.jsx'
import { Empty, Hint, MonthNav, NoAccess, SkeletonRows } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { useStagger } from '../lib/motion.js'
import { monthLabel, num } from '../lib/format.js'

const FILTERS = [
  { id: '', label: 'Semua PO' },
  { id: 'whin', label: 'Sudah ada WH' },
  { id: 'rev', label: 'Ada revisi' },
  { id: 'wh', label: 'Di WH' },
  { id: 'vendor', label: 'Di Vendor' },
  { id: 'rr', label: 'Di RR' },
]

// Tabel khusus Warehouse untuk Return Revisi: WH -> Vendor -> RR -> kembali ke QTY WH.
export default function RevisiWH() {
  const { orders: all, months, month, loading, role } = useApp()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const rowsRef = useStagger('tr', [loading, month, filter, dq], { limit: 25, y: 8, stagger: 0.02 })

  const rows = useMemo(
    () =>
      all.filter((o) => {
        if (o.month !== month) return false
        if (filter === 'whin' && !(o.wh_qty > 0)) return false
        if (filter === 'rev' && !(o.broken_qty > 0)) return false
        if (filter === 'wh' && !(o.broken_wh > 0)) return false
        if (filter === 'vendor' && !(o.broken_vendor > 0)) return false
        if (filter === 'rr' && !(o.broken_rr > 0)) return false
        if (!dq) return true
        return [o.po_buyer, o.buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq))
      }),
    [all, month, filter, dq],
  )

  if (!role.wh) return <NoAccess />

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Return Revisi</h1>
          <Hint>Alur kaca revisi: WH → Vendor → RR → kembali ke QTY WH. Input qty revisi di kolom WH (qty WH berkurang). Klik pensil untuk mengubah data, klik centang ganda untuk memindahkan qty ke tahap berikut. Tidak bisa dikembalikan ke tahap sebelumnya.</Hint>
          <p className="muted">{monthLabel(month)}</p>
        </div>
        <div className="head-actions">
          <MonthNav />
        </div>
      </div>

      <div className="card toolbar">
        <div className="field grow">
          <label htmlFor="rq">Cari PO, buyer, atau SO</label>
          <div className="input-icon">
            <Search size={18} aria-hidden="true" />
            <input id="rq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contoh: 4300009779, ADS" autoComplete="off" />
          </div>
        </div>
        <fieldset className="chips">
          <legend>Tampilkan</legend>
          {FILTERS.map((f) => (
            <button key={f.id} className={`chip ${filter === f.id ? 'on' : ''}`} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}>
              {f.label}
            </button>
          ))}
        </fieldset>
      </div>

      {loading ? (
        <div className="card">
          <SkeletonRows rows={8} />
        </div>
      ) : !rows.length ? (
        <div className="card">
          <Empty icon={SearchX} title="Tidak ada PO">
            <p className="muted">{dq || filter ? 'Coba kata kunci lain atau ubah filter.' : months.length ? 'Pilih bulan lain di atas.' : 'PPIC belum mengunggah data.'}</p>
          </Empty>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>NO. PO BUYER</th>
                  <th>BUYER</th>
                  <th>NO. SO SAP</th>
                  <th className="r">QTY</th>
                  <th className="r">WH</th>
                  <th className="r">Sisa</th>
                  <th className="rr-th">
                    <div className="rr-title">RETURN REVISI</div>
                    <div className="rr-heads">
                      <span>WH</span>
                      <span>VENDOR</span>
                      <span>RR</span>
                    </div>
                  </th>
                </tr>
              </thead>
              <tbody ref={rowsRef}>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td className="tnum">{o.po_buyer}</td>
                    <td>{o.buyer || '-'}</td>
                    <td className="tnum">{o.so_sap}</td>
                    <td className="r tnum">{num(o.qty)}</td>
                    <td className="r tnum">{o.wh_qty ? num(o.wh_qty) : <span className="muted">-</span>}</td>
                    <td className="r tnum">{num(Math.max(0, o.qty - o.wh_qty))}</td>
                    <td>
                      <BrokenCell order={o} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Total {num(rows.length)} PO</td>
                  <td className="r tnum">{num(rows.reduce((s, o) => s + o.qty, 0))}</td>
                  <td className="r tnum">{num(rows.reduce((s, o) => s + o.wh_qty, 0))}</td>
                  <td className="r tnum">{num(rows.reduce((s, o) => s + Math.max(0, o.qty - o.wh_qty), 0))}</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + (o.broken_qty || 0), 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
