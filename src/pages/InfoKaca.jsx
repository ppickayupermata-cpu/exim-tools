import { useMemo, useState } from 'react'
import { Pencil, Search, SearchX } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import BrokenModal from '../components/BrokenModal.jsx'
import { Empty, MonthNav, SkeletonRows } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { fmtDate, monthLabel, num } from '../lib/format.js'

const FILTERS = [
  { id: '', label: 'Semua' },
  { id: 'pecah', label: 'Kaca pecah' },
  { id: 'revisi', label: 'Revisi' },
  { id: 'open', label: 'Menunggu close' },
]
const sisaRev = (o) => Math.max(0, o.rev_qty - o.close_qty)
const hasInfo = (o) => (o.broken_qty || 0) > 0 || o.rev_qty > 0 || o.close_qty > 0

// Pusat informasi kaca pecah, revisi, dan close revisi per PO. Semua akun bisa melihat.
// Kaca pecah bisa diubah PPIC/Exim di sini; revisi & close diinput Warehouse di menu Input WH.
export default function InfoKaca() {
  const { orders: all, months, month, loading, role } = useApp()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState('')
  const [edit, setEdit] = useState(null)
  const dq = useDebounced(q, 150).trim().toLowerCase()

  const inMonth = useMemo(() => all.filter((o) => o.month === month), [all, month])
  const sum = useMemo(
    () => ({
      pecah: inMonth.reduce((s, o) => s + (o.broken_qty || 0), 0),
      rev: inMonth.reduce((s, o) => s + o.rev_qty, 0),
      close: inMonth.reduce((s, o) => s + o.close_qty, 0),
      open: inMonth.reduce((s, o) => s + sisaRev(o), 0),
    }),
    [inMonth],
  )
  const rows = useMemo(
    () =>
      inMonth.filter((o) => {
        if (!hasInfo(o)) return false
        if (filter === 'pecah' && !(o.broken_qty > 0)) return false
        if (filter === 'revisi' && !(o.rev_qty > 0)) return false
        if (filter === 'open' && sisaRev(o) <= 0) return false
        if (!dq) return true
        return [o.po_buyer, o.buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq))
      }),
    [inMonth, filter, dq],
  )

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Info Kaca</h1>
          <p className="muted">Kaca pecah, revisi, dan close revisi · {monthLabel(month)}</p>
        </div>
        <div className="head-actions">
          <MonthNav />
        </div>
      </div>

      <div className="info-sum">
        <div className="card">
          <span className="muted">Kaca pecah</span>
          <strong className="tnum">{num(sum.pecah)}</strong>
        </div>
        <div className="card">
          <span className="muted">Revisi</span>
          <strong className="tnum">{num(sum.rev)}</strong>
        </div>
        <div className="card">
          <span className="muted">Close revisi</span>
          <strong className="tnum">{num(sum.close)}</strong>
        </div>
        <div className="card warn">
          <span className="muted">Menunggu close</span>
          <strong className="tnum">{num(sum.open)}</strong>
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
          <SkeletonRows rows={6} />
        </div>
      ) : !rows.length ? (
        <div className="card">
          <Empty icon={SearchX} title="Belum ada informasi">
            <p className="muted">
              {dq || filter ? 'Tidak ada PO yang cocok dengan pencarian atau filter.' : months.length ? `Belum ada kaca pecah, revisi, atau close di ${monthLabel(month)}.` : 'Belum ada data PO.'}
            </p>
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
                  <th>Kaca Pecah</th>
                  <th>Revisi</th>
                  <th>Close Revisi</th>
                  <th className="r">Sisa revisi</th>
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
                      <div className="rev-cell">
                        <div className="rev-val tnum">
                          {o.broken_qty > 0 ? (
                            <>
                              <strong>{num(o.broken_qty)}</strong>
                              {o.broken_date && <small className="muted">{fmtDate(o.broken_date)}</small>}
                              {o.broken_note && <small className="muted info-note">{o.broken_note}</small>}
                            </>
                          ) : (
                            <span className="muted">-</span>
                          )}
                        </div>
                        {role.broken && (
                          <button type="button" className="icon-btn rev-add" onClick={() => setEdit(o)} title="Isi / ubah data kaca pecah" aria-label={`Ubah kaca pecah PO ${o.po_buyer}`}>
                            <Pencil size={15} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="rev-val tnum">
                      {o.rev_qty > 0 ? (
                        <>
                          <strong>{num(o.rev_qty)}</strong>
                          {o.rev_date && <small className="muted">{fmtDate(o.rev_date)}</small>}
                        </>
                      ) : (
                        <span className="muted">-</span>
                      )}
                    </td>
                    <td className="rev-val tnum">
                      {o.close_qty > 0 ? (
                        <>
                          <strong>{num(o.close_qty)}</strong>
                          {o.close_date && <small className="muted">{fmtDate(o.close_date)}</small>}
                        </>
                      ) : (
                        <span className="muted">-</span>
                      )}
                    </td>
                    <td className={`r tnum sisa ${sisaRev(o) > 0 ? 'open' : 'done'}`}>{num(sisaRev(o))}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={4}>Total {num(rows.length)} PO</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + (o.broken_qty || 0), 0))}</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + o.rev_qty, 0))}</td>
                  <td className="tnum">{num(rows.reduce((s, o) => s + o.close_qty, 0))}</td>
                  <td className="r tnum">{num(rows.reduce((s, o) => s + sisaRev(o), 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      {edit && <BrokenModal order={edit} onClose={() => setEdit(null)} />}
    </>
  )
}
