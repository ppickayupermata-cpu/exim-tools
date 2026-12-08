import { useMemo, useState } from 'react'
import { CheckCheck, RotateCcw, Search, SearchX } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import BrokenCell from '../components/BrokenCell.jsx'
import BrokenModal from '../components/BrokenModal.jsx'
import RevisionModal from '../components/RevisionModal.jsx'
import { Empty, Hint, MonthNav, NoAccess, SkeletonRows } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { fmtDate, monthLabel, num } from '../lib/format.js'

const FILTERS = [
  { id: '', label: 'Semua PO' },
  { id: 'wh', label: 'Sudah ada WH' },
  { id: 'rev', label: 'Ada revisi' },
  { id: 'open', label: 'Menunggu close' },
]
const sisaRev = (o) => Math.max(0, o.rev_qty - o.close_qty)

// Tabel khusus Warehouse untuk input Revisi (qty WH berkurang), Close revisi (qty WH bertambah kembali), dan Kaca Pecah (qty WH berkurang).
export default function RevisiWH() {
  const { orders: all, months, month, loading, role } = useApp()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const [target, setTarget] = useState(null) // { order, kind }
  const [brokenOrder, setBrokenOrder] = useState(null)
  const dq = useDebounced(q, 150).trim().toLowerCase()

  const rows = useMemo(
    () =>
      all.filter((o) => {
        if (o.month !== month) return false
        if (filter === 'wh' && !(o.wh_qty > 0)) return false
        if (filter === 'rev' && !(o.rev_qty > 0)) return false
        if (filter === 'open' && sisaRev(o) <= 0) return false
        if (!dq) return true
        return [o.po_buyer, o.buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq))
      }),
    [all, month, filter, dq],
  )
  const totalOpen = rows.reduce((s, o) => s + sisaRev(o), 0)

  if (!role.wh) return <NoAccess />

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Revisi &amp; Kaca Pecah</h1>
          <Hint>Revisi = barang dikembalikan untuk diperbaiki, qty WH berkurang. Close = barang selesai direvisi, qty WH bertambah lagi. Kaca pecah = qty WH berkurang dan sisa PO bertambah. Isi qty dan tanggal pada form yang muncul.</Hint>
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
                  <th>Revisi<small className="th-sub">qty · tanggal</small></th>
                  <th>Close<small className="th-sub">qty · tanggal</small></th>
                  <th className="r">Status revisi</th>
                  <th>Kaca Pecah<small className="th-sub">qty · tanggal · status</small></th>
                  <th>Input Revisi / Close</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const sisa = sisaRev(o)
                  return (
                    <tr key={o.id}>
                      <td className="tnum">{o.po_buyer}</td>
                      <td>{o.buyer || '-'}</td>
                      <td className="tnum">{o.so_sap}</td>
                      <td className="r tnum">{num(o.qty)}</td>
                      <td className="r tnum">{o.wh_qty ? num(o.wh_qty) : <span className="muted">-</span>}</td>
                      <td>
                        <div className="rev-val tnum">
                          {o.rev_qty > 0 ? (
                            <>
                              <strong>{num(o.rev_qty)}</strong>
                              {o.rev_date && <small className="muted">{fmtDate(o.rev_date)}</small>}
                            </>
                          ) : (
                            <span className="muted">-</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="rev-val tnum">
                          {o.close_qty > 0 ? (
                            <>
                              <strong>{num(o.close_qty)}</strong>
                              {o.close_date && <small className="muted">{fmtDate(o.close_date)}</small>}
                            </>
                          ) : (
                            <span className="muted">-</span>
                          )}
                        </div>
                      </td>
                      <td className="r">
                        {sisa > 0 ? <span className="urg yellow tnum">Sisa {num(sisa)}</span> : o.rev_qty > 0 ? <span className="urg done">Tuntas</span> : <span className="muted">-</span>}
                      </td>
                      <td>
                        <BrokenCell order={o} onEdit={setBrokenOrder} />
                      </td>
                      <td>
                        <div className="rev-actions">
                          <button type="button" className="btn ghost" disabled={o.wh_qty <= 0} onClick={() => setTarget({ order: o, kind: 'revisi' })} title={o.wh_qty <= 0 ? 'Qty WH masih 0' : 'Input barang revisi'}>
                            <RotateCcw size={15} aria-hidden="true" /> Input Revisi
                          </button>
                          <button type="button" className="btn primary" disabled={sisa <= 0} onClick={() => setTarget({ order: o, kind: 'close' })} title={sisa <= 0 ? 'Tidak ada revisi yang menunggu close' : 'Input revisi selesai'}>
                            <CheckCheck size={15} aria-hidden="true" /> Input Close
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total {num(rows.length)} PO</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + o.rev_qty, 0))}</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + o.close_qty, 0))}</td>
                  <td className="r tnum">{num(totalOpen)}</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + (o.broken_qty || 0), 0))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      {target && <RevisionModal target={target} onClose={() => setTarget(null)} />}
      {brokenOrder && <BrokenModal order={brokenOrder} onClose={() => setBrokenOrder(null)} />}
    </>
  )
}
