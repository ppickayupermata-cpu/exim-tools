import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Pencil, Search, SearchX } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import BrokenModal from '../components/BrokenModal.jsx'
import { Empty, MonthNav, SkeletonRows, StatusCell } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { exportOrdersXlsx } from '../lib/exportExcel.js'
import { fmtDate, isLate, monthLabel, num, statusOf, todayISO } from '../lib/format.js'

const FILTERS = [
  { id: '', label: 'Semua' },
  { id: 'close', label: 'Close' },
  { id: 'partial', label: 'Sebagian' },
  { id: 'empty', label: 'Belum diisi' },
  { id: 'late', label: 'Telat' },
]


// Sel kolom Revisi / Close (hanya tampil; input dilakukan Warehouse di menu Input WH).
function RevCell({ order, kind }) {
  const isRev = kind === 'revisi'
  const qty = isRev ? order.rev_qty : order.close_qty
  const date = isRev ? order.rev_date : order.close_date
  const sisa = order.rev_qty - order.close_qty
  return (
    <div className="rev-val tnum">
      {qty ? (
        <>
          <strong>{num(qty)}</strong>
          {date && <small className="muted">{fmtDate(date)}</small>}
        </>
      ) : (
        <span className="muted">-</span>
      )}
      {isRev && sisa > 0 && <small className="rev-open">Sisa {num(sisa)} belum close</small>}
    </div>
  )
}

export default function Orders() {
  const { orders: all, months, month, loading, role } = useApp()
  const [brokenOrder, setBrokenOrder] = useState(null)
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [allMonths, setAllMonths] = useState(false)
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const global = allMonths && dq.length > 0
  const today = todayISO()

  const orders = useMemo(
    () =>
      all.filter((o) => {
        if (!global && o.month !== month) return false
        if (status === 'late') {
          if (!isLate(o, today)) return false
        } else if (status && statusOf(o) !== status && !(status === 'partial' && statusOf(o) === 'over')) return false
        if (!dq) return true
        return [o.po_buyer, o.buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq))
      }),
    [all, month, dq, status, global, today],
  )
  const totalQty = orders.reduce((s, o) => s + o.qty, 0)
  const totalWh = orders.reduce((s, o) => s + Math.min(o.wh_qty, o.qty), 0)
  const totalSisa = orders.reduce((s, o) => s + Math.max(0, o.qty - o.wh_qty), 0)
  const totalBroken = orders.reduce((s, o) => s + (o.broken_qty || 0), 0)
  const totalRev = orders.reduce((s, o) => s + o.rev_qty, 0)
  const totalCloseRev = orders.reduce((s, o) => s + o.close_qty, 0)
  const isClose = (o) => o.qty > 0 && o.wh_qty === o.qty

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Data PO</h1>
          <p className="muted">{global ? 'Hasil pencarian di semua bulan' : monthLabel(month)}</p>
        </div>
        <div className="head-actions">
          {orders.length > 0 && (
            <button
              className="btn ghost"
              onClick={() =>
                exportOrdersXlsx(
                  orders.map((o) => ({ po: o.po_buyer, buyer: o.buyer, so: o.so_sap, month: o.month, qty: o.qty, wh: o.wh_qty, sisa: Math.max(0, o.qty - o.wh_qty), sched: o.sched, rev: o.rev_qty, revDate: o.rev_date, close: o.close_qty, closeDate: o.close_date, ...(role.broken ? { pecah: o.broken_qty || 0, pecahDate: o.broken_date || '', pecahNote: o.broken_note || '' } : {}) })),
                  `data-po-${global ? 'pencarian' : month}.xlsx`,
                )
              }
            >
              <Download size={17} aria-hidden="true" /> Unduh Excel
            </button>
          )}
          {!global && <MonthNav />}
        </div>
      </div>

      <div className="card toolbar">
        <div className="field grow">
          <label htmlFor="q">Cari PO, buyer, atau SO</label>
          <div className="input-icon">
            <Search size={18} aria-hidden="true" />
            <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contoh: 4300009668, ADS, 1010002411" autoComplete="off" />
          </div>
        </div>
        <fieldset className="chips">
          <legend>Status</legend>
          {FILTERS.map((f) => (
            <button key={f.id} className={`chip ${status === f.id ? 'on' : ''}`} onClick={() => setStatus(f.id)} aria-pressed={status === f.id}>
              {f.label}
            </button>
          ))}
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={allMonths} onChange={(e) => setAllMonths(e.target.checked)} />
          Cari di semua bulan
        </label>
      </div>

      {loading ? (
        <div className="card">
          <SkeletonRows rows={8} />
        </div>
      ) : !orders.length ? (
        <div className="card">
          {dq || status ? (
            <Empty icon={SearchX} title="Tidak ada data yang cocok">
              <p className="muted">Coba kata kunci lain, ubah filter status, atau cari di semua bulan.</p>
            </Empty>
          ) : (
            <Empty title="Belum ada data di bulan ini">
              <p className="muted">{months.length ? 'Pilih bulan lain di atas.' : role.upload ? 'Unggah file Excel dulu.' : 'PPIC belum mengunggah data.'}</p>
              {!months.length && role.upload && (
                <Link className="btn primary" to="/kaca/upload">
                  Upload Excel
                </Link>
              )}
            </Empty>
          )}
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="hide-sm">No</th>
                  <th>NO. PO BUYER</th>
                  <th>BUYER</th>
                  <th>NO. SO SAP</th>
                  {global && <th>Bulan</th>}
                  <th className="r">QTY</th>
                  <th className="r">WH</th>
                  <th className="r">Sisa</th>
                  <th>SCHEDULE ABE</th>
                  <th>Status</th>
                  <th>Revisi</th>
                  <th>Close</th>
                  {role.broken && <th>Kaca Pecah</th>}
                </tr>
              </thead>
              <tbody>
                {orders.map((o, i) => (
                  <tr key={o.id} className={isClose(o) ? 'row-close' : isLate(o, today) ? 'row-late' : ''}>
                    <td className="muted hide-sm">{i + 1}</td>
                    <td className="tnum">{o.po_buyer}</td>
                    <td>{o.buyer || '-'}</td>
                    <td className="tnum">{o.so_sap}</td>
                    {global && <td>{monthLabel(o.month)}</td>}
                    <td className="r tnum">{num(o.qty)}</td>
                    <td className="r tnum">{o.wh_qty ? num(o.wh_qty) : <span className="muted">-</span>}</td>
                    <td className={`r tnum sisa ${o.qty - o.wh_qty > 0 ? 'open' : 'done'}`}>{num(Math.max(0, o.qty - o.wh_qty))}</td>
                    <td className={`sched ${isLate(o, today) ? 'late' : ''}`}>{o.sched ? fmtDate(o.sched) : <span className="muted">-</span>}</td>
                    <td>
                      <StatusCell order={o} />
                    </td>
                    <td>
                      <RevCell order={o} kind="revisi" />
                    </td>
                    <td>
                      <RevCell order={o} kind="close" />
                    </td>
                    {role.broken && (
                      <td>
                        <div className="rev-cell">
                          <div className="rev-val tnum">
                            {o.broken_qty ? (
                              <>
                                <strong>{num(o.broken_qty)}</strong>
                                {o.broken_date && <small className="muted">{fmtDate(o.broken_date)}</small>}
                                {o.broken_note && <small className="muted broken-note" title={o.broken_note}>{o.broken_note}</small>}
                              </>
                            ) : (
                              <span className="muted">-</span>
                            )}
                          </div>
                          <button type="button" className="icon-btn rev-add" onClick={() => setBrokenOrder(o)} title="Isi / ubah data kaca pecah" aria-label={`Isi data kaca pecah PO ${o.po_buyer}`}>
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={global ? 5 : 4}>Total {num(orders.length)} PO</td>
                  <td className="r tnum">{num(totalQty)}</td>
                  <td className="r tnum">{num(totalWh)}</td>
                  <td className="r tnum">{num(totalSisa)}</td>
                  <td />
                  <td />
                  <td className="tnum">{num(totalRev)}</td>
                  <td className="tnum">{num(totalCloseRev)}</td>
                  {role.broken && <td className="tnum">{num(totalBroken)}</td>}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      {brokenOrder && <BrokenModal order={brokenOrder} onClose={() => setBrokenOrder(null)} />}
    </>
  )
}
