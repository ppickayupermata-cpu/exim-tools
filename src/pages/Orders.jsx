import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, ExternalLink, Search, SearchX, X } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import BrokenCell from '../components/BrokenCell.jsx'
import { Empty, MonthNav, SkeletonRows, StatusCell } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { useStagger } from '../lib/motion.js'
import { Flash } from '../components/Motion.jsx'
import { exportOrdersXlsx, orderToRow } from '../lib/exportExcel.js'
import { fmtDate, isLate, monthLabel, num, statusOf, todayISO } from '../lib/format.js'

const FILTERS = [
  { id: '', label: 'Semua' },
  { id: 'close', label: 'Close' },
  { id: 'partial', label: 'Sebagian' },
  { id: 'empty', label: 'Belum diisi' },
  { id: 'late', label: 'Telat' },
]

const NEW_MS = 24 * 60 * 60 * 1000 // label "Baru" hilang sendiri setelah 24 jam
const DISMISS_KEY = 'app.newpo.dismissed'
const readDismissed = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISS_KEY) || '[]'))
  } catch {
    return new Set()
  }
}
// urutan terlama -> terbaru (yang terbaru di paling bawah)
const byNewest = (a, b) => (Date.parse(a.created_at) || 0) - (Date.parse(b.created_at) || 0) || a.id - b.id

export default function Orders() {
  const { orders: all, months, month, loading, role, user } = useApp()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [allMonths, setAllMonths] = useState(false)
  const [dismissed, setDismissed] = useState(readDismissed)
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const rowsRef = useStagger('tr', [loading, month, status, allMonths, dq], { limit: 25, y: 8, stagger: 0.02 })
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
      }).sort(byNewest),
    [all, month, dq, status, global, today],
  )
  const totalQty = orders.reduce((s, o) => s + o.qty, 0)
  const totalWh = orders.reduce((s, o) => s + Math.min(o.wh_qty, o.qty), 0)
  const totalSisa = orders.reduce((s, o) => s + Math.max(0, o.qty - o.wh_qty), 0)
  const totalBroken = orders.reduce((s, o) => s + (o.broken_qty || 0), 0)
  // titip sesi login agar tab baru (Data Rinci) langsung terbuka tanpa login ulang
  const handoff = () => {
    try {
      localStorage.setItem('kaca_handoff', JSON.stringify({ user, at: Date.now() }))
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }
  const nowMs = Date.now()
  const isNew = (o) => {
    const t = Date.parse(o.created_at)
    return Number.isFinite(t) && nowMs - t < NEW_MS && !dismissed.has(o.id)
  }
  const dismissNew = (id) =>
    setDismissed((prev) => {
      const next = new Set(prev).add(id)
      try {
        localStorage.setItem(DISMISS_KEY, JSON.stringify([...next].slice(-500)))
      } catch {
        /* penyimpanan tidak tersedia */
      }
      return next
    })
  const isClose = (o) => o.qty > 0 && o.wh_qty === o.qty

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Data PO</h1>
          <p className="muted">{global ? 'Hasil pencarian di semua bulan' : monthLabel(month)} · terbaru di paling bawah</p>
        </div>
        <div className="head-actions">
          {orders.length > 0 && (
            <button
              className="btn ghost"
              onClick={() =>
                exportOrdersXlsx(
                  orders.map(orderToRow),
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
                {orders.map((o, i) => (
                  <tr key={o.id} className={isClose(o) ? 'row-close' : isLate(o, today) ? 'row-late' : ''}>
                    <td className="muted hide-sm">{i + 1}</td>
                    <td className={`tnum ${o.rinci_count > 0 && o.rinci_token ? 'po-cell' : ''}`}>
                      {o.rinci_count > 0 && o.rinci_token ? (
                        <a
                          className="po-link"
                          href={`/kaca/rinci?t=${o.rinci_token}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          referrerPolicy="no-referrer"
                          onPointerDown={handoff}
                          onClick={handoff}
                          title={`Buka data rinci (${o.rinci_count} baris) di tab baru`}
                          aria-label={`Buka data rinci PO ${o.po_buyer} di tab baru`}
                        >
                          {o.po_buyer}
                          <span className="rinci-chip">
                            Rinci {o.rinci_count} <ExternalLink size={11} aria-hidden="true" />
                          </span>
                        </a>
                      ) : (
                        o.po_buyer
                      )}
                      {isNew(o) && (
                        <span className="new-badge" title="PO baru (24 jam terakhir)">
                          Baru
                          <button type="button" onClick={() => dismissNew(o.id)} aria-label={`Tutup label baru PO ${o.po_buyer}`}>
                            <X size={12} aria-hidden="true" />
                          </button>
                        </span>
                      )}
                    </td>
                    <td>{o.buyer || '-'}</td>
                    <td className="tnum">{o.so_sap}</td>
                    {global && <td>{monthLabel(o.month)}</td>}
                    <td className="r tnum">{num(o.qty)}</td>
                    <td className="r tnum">
                      <Flash value={o.wh_qty}>{o.wh_qty ? num(o.wh_qty) : <span className="muted">-</span>}</Flash>
                    </td>
                    <td className={`r tnum sisa ${o.qty - o.wh_qty > 0 ? 'open' : 'done'}`}>{num(Math.max(0, o.qty - o.wh_qty))}</td>
                    <td className={`sched ${isLate(o, today) ? 'late' : ''}`}>{o.sched ? fmtDate(o.sched) : <span className="muted">-</span>}</td>
                    <td>
                      <StatusCell order={o} />
                    </td>
                    <td>
                      <BrokenCell order={o} readOnly />
                    </td>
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
                  <td className="tnum">{num(totalBroken)} revisi</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
