import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Plus, Search, SearchX } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Modal, MonthNav, SkeletonRows, StatusCell } from '../components/ui.jsx'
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


// Sel kolom Revisi / Close: tampilkan qty + tanggal; tombol + hanya untuk user Warehouse.
function RevCell({ order, kind, canInput, onOpen }) {
  const isRev = kind === 'revisi'
  const qty = isRev ? order.rev_qty : order.close_qty
  const date = isRev ? order.rev_date : order.close_date
  const sisa = order.rev_qty - order.close_qty
  const blocked = isRev ? order.wh_qty <= 0 : sisa <= 0
  return (
    <div className="rev-cell">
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
      {canInput && (
        <button
          type="button"
          className="icon-btn rev-add"
          onClick={() => onOpen(order, kind)}
          disabled={blocked}
          title={blocked ? (isRev ? 'Qty WH masih 0' : 'Tidak ada revisi yang menunggu close') : isRev ? 'Input revisi' : 'Input close revisi'}
          aria-label={`${isRev ? 'Input revisi' : 'Input close'} PO ${order.po_buyer}`}
        >
          <Plus size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

function RevisionModal({ target, onClose, onSave }) {
  const { order: o, kind } = target
  const isRev = kind === 'revisi'
  const sisa = o.rev_qty - o.close_qty
  const max = isRev ? o.wh_qty : Math.min(sisa, o.qty - o.wh_qty)
  const [qty, setQty] = useState('')
  const [date, setDate] = useState(todayISO())
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const n = Math.round(Number(qty))
  const after = isRev ? o.wh_qty - (n || 0) : o.wh_qty + (n || 0)

  const submit = async () => {
    if (!Number.isFinite(n) || n <= 0) return setErr('Isi qty lebih dari 0.')
    if (n > max) return setErr(isRev ? `Qty revisi maksimal ${num(max)} (qty WH saat ini).` : `Qty close maksimal ${num(max)} (sisa revisi).`)
    if (!date) return setErr('Pilih tanggal.')
    setBusy(true)
    const r = await onSave(o.id, kind, n, date)
    setBusy(false)
    if (r.error) return setErr(r.error)
    onClose()
  }

  return (
    <Modal title={isRev ? 'Input Revisi' : 'Input Close Revisi'} onClose={onClose}>
      <div className="modal-body">
        <p className="muted tnum">
          PO <b>{o.po_buyer}</b> · SO {o.so_sap} · WH {num(o.wh_qty)} / {num(o.qty)}
          {sisa > 0 && <> · sisa revisi {num(sisa)}</>}
        </p>
        <div className="field">
          <label htmlFor="rev-qty">{isRev ? 'Qty barang revisi' : 'Qty yang selesai direvisi'}</label>
          <input id="rev-qty" type="number" inputMode="numeric" min="1" max={max} value={qty} onChange={(e) => { setQty(e.target.value); setErr('') }} placeholder={`Maks ${num(max)}`} autoFocus />
        </div>
        <div className="field">
          <label htmlFor="rev-date">{isRev ? 'Tanggal revisi' : 'Tanggal selesai revisi'}</label>
          <input id="rev-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setErr('') }} />
        </div>
        {n > 0 && (
          <p className="muted tnum">
            Qty WH: {num(o.wh_qty)} → <b>{num(after)}</b>
          </p>
        )}
        {err && <p className="field-error" role="alert">{err}</p>}
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose} disabled={busy}>
          Batal
        </button>
        <button className="btn primary" onClick={submit} disabled={busy}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </button>
      </div>
    </Modal>
  )
}

export default function Orders() {
  const { orders: all, months, month, loading, role, setRevision, toast } = useApp()
  const [revTarget, setRevTarget] = useState(null) // { order, kind }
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
  const totalRev = orders.reduce((s, o) => s + o.rev_qty, 0)
  const totalCloseRev = orders.reduce((s, o) => s + o.close_qty, 0)
  const saveRevision = async (id, kind, qty, date) => {
    const r = await setRevision(id, kind, qty, date)
    if (r.ok) toast(kind === 'revisi' ? `Revisi ${num(qty)} tersimpan` : `Close revisi ${num(qty)} tersimpan`)
    return r
  }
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
                  orders.map((o) => ({ po: o.po_buyer, buyer: o.buyer, so: o.so_sap, month: o.month, qty: o.qty, wh: o.wh_qty, sched: o.sched, rev: o.rev_qty, revDate: o.rev_date, close: o.close_qty, closeDate: o.close_date })),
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
                  <th>SCHEDULE ABE</th>
                  <th>Status</th>
                  <th>Revisi</th>
                  <th>Close</th>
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
                    <td className={`sched ${isLate(o, today) ? 'late' : ''}`}>{o.sched ? fmtDate(o.sched) : <span className="muted">-</span>}</td>
                    <td>
                      <StatusCell order={o} />
                    </td>
                    <td>
                      <RevCell order={o} kind="revisi" canInput={role.wh} onOpen={(order, kind) => setRevTarget({ order, kind })} />
                    </td>
                    <td>
                      <RevCell order={o} kind="close" canInput={role.wh} onOpen={(order, kind) => setRevTarget({ order, kind })} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={global ? 5 : 4}>Total {num(orders.length)} PO</td>
                  <td className="r tnum">{num(totalQty)}</td>
                  <td className="r tnum">{num(totalWh)}</td>
                  <td />
                  <td />
                  <td className="tnum">{num(totalRev)}</td>
                  <td className="tnum">{num(totalCloseRev)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      {revTarget && <RevisionModal target={revTarget} onClose={() => setRevTarget(null)} onSave={saveRevision} />}
    </>
  )
}
