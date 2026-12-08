import { useMemo, useState } from 'react'
import { Search, SearchX } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import BrokenCell from './BrokenCell.jsx'
import { Empty, SkeletonRows } from './ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { monthLabel, num } from '../lib/format.js'

const FILTERS = [
  { id: '', label: 'Semua' },
  { id: 'open', label: 'Belum teratasi' },
  { id: 'done', label: 'Teratasi' },
]

// Panel di Dashboard: monitor Revisi (kaca pecah) per PO untuk bulan terpilih. Hanya melihat;
// input dilakukan Warehouse di menu Revisi.
export default function InfoKacaPanel() {
  const { orders: all, months, month, loading } = useApp()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const dq = useDebounced(q, 150).trim().toLowerCase()

  const withRev = useMemo(() => all.filter((o) => o.month === month && o.broken_qty > 0), [all, month])
  const sum = useMemo(
    () => ({
      total: withRev.reduce((s, o) => s + o.broken_qty, 0),
      open: withRev.filter((o) => !o.broken_resolved).reduce((s, o) => s + o.broken_qty, 0),
      done: withRev.filter((o) => o.broken_resolved).reduce((s, o) => s + o.broken_qty, 0),
      pos: withRev.length,
    }),
    [withRev],
  )
  const rows = useMemo(
    () =>
      withRev.filter((o) => {
        if (filter === 'open' && o.broken_resolved) return false
        if (filter === 'done' && !o.broken_resolved) return false
        if (!dq) return true
        return [o.po_buyer, o.buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq))
      }),
    [withRev, filter, dq],
  )

  return (
    <>
      <h2 className="info-title">Revisi · {monthLabel(month)}</h2>

      <div className="info-sum">
        <div className="card">
          <span className="muted">Total revisi</span>
          <strong className="tnum">{num(sum.total)}</strong>
          <small className="muted tnum">{num(sum.pos)} PO</small>
        </div>
        <div className="card warn">
          <span className="muted">Belum teratasi</span>
          <strong className="tnum">{num(sum.open)}</strong>
        </div>
        <div className="card">
          <span className="muted">Teratasi</span>
          <strong className="tnum">{num(sum.done)}</strong>
        </div>
      </div>

      <div className="card toolbar">
        <div className="field grow">
          <label htmlFor="iq">Cari PO, buyer, atau SO</label>
          <div className="input-icon">
            <Search size={18} aria-hidden="true" />
            <input id="iq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contoh: 4300009668, ADS" autoComplete="off" />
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
          <SkeletonRows rows={4} />
        </div>
      ) : !rows.length ? (
        <div className="card">
          <Empty icon={SearchX} title="Belum ada revisi">
            <p className="muted">{dq || filter ? 'Tidak ada PO yang cocok dengan pencarian atau filter.' : months.length ? `Belum ada revisi di ${monthLabel(month)}.` : 'Belum ada data PO.'}</p>
          </Empty>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap info-scroll">
            <table>
              <thead>
                <tr>
                  <th>NO. PO BUYER</th>
                  <th>BUYER</th>
                  <th>NO. SO SAP</th>
                  <th className="r">QTY</th>
                  <th>Revisi</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => (
                  <tr key={o.id}>
                    <td className="tnum">{o.po_buyer}</td>
                    <td>{o.buyer}</td>
                    <td className="tnum">{o.so_sap}</td>
                    <td className="r tnum">{num(o.qty)}</td>
                    <td>
                      <BrokenCell order={o} readOnly />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Total {num(rows.length)} PO</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + o.broken_qty, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
