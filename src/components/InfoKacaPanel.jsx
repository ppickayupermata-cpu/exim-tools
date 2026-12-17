import { useMemo, useState } from 'react'
import { SearchX } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { Empty, Modal, Skeleton, SkeletonRows } from './ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { Fill } from './Motion.jsx'
import { useStagger } from '../lib/motion.js'
import { dayDiff, fmtDate, monthLabel, num, pct, todayISO } from '../lib/format.js'

// Posisi barang revisi: WH -> Vendor -> RR -> kembali ke QTY WH.
const POSITIONS = [
  { id: '', label: 'Semua posisi' },
  { id: 'wh', label: 'Di WH' },
  { id: 'vendor', label: 'Di Vendor' },
  { id: 'rr', label: 'Di RR' },
  { id: 'done', label: 'Sudah kembali ke WH' },
  { id: 'arsip', label: 'Arsip (PO sudah dihapus)' },
]

const lastUpdate = (o) => [o.broken_date, o.broken_vendor_date, o.broken_rr_date, o.broken_resolved].filter(Boolean).sort().pop() || ''
function relDay(iso, today) {
  const d = dayDiff(iso, today) // negatif = sudah lewat
  if (d === 0) return 'Hari ini'
  if (d === -1) return 'Kemarin'
  return d < 0 ? `${-d} hari lalu` : `${d} hari lagi`
}
const outstanding = (o) => (o.broken_wh || 0) + (o.broken_vendor || 0) + (o.broken_rr || 0)
const notesOf = (o) => [
  { label: 'WH', qty: o.broken_wh, date: o.broken_date, note: o.broken_note },
  { label: 'Vendor', qty: o.broken_vendor, date: o.broken_vendor_date, note: o.broken_vendor_note },
  { label: 'RR', qty: o.broken_rr, date: o.broken_rr_date, note: o.broken_rr_note },
].filter((x) => x.note)

function NotesModal({ order: o, onClose }) {
  const list = notesOf(o)
  return (
    <Modal title="Catatan Return Revisi" onClose={onClose}>
      <div className="modal-body">
        <p className="muted tnum">
          PO <b>{o.po_buyer}</b> · SO {o.so_sap} · {o.buyer || '-'}
        </p>
        {list.map((x) => (
          <section key={x.label} className="rr-sec">
            <h3>
              {x.label}
              <small className="muted tnum"> · qty {num(x.qty)}{x.date ? ` · ${fmtDate(x.date)}` : ''}</small>
            </h3>
            <p className="rr-note-full">{x.note}</p>
          </section>
        ))}
      </div>
      <div className="modal-actions">
        <button className="btn primary" onClick={onClose}>
          Tutup
        </button>
      </div>
    </Modal>
  )
}

// Panel Dashboard: Monitoring Return Revisi untuk bulan terpilih. Hanya melihat; input dilakukan Warehouse di menu Return Revisi.
export default function InfoKacaPanel() {
  const { orders: all, archive, months, month, loading } = useApp()
  const [q, setQ] = useState('')
  const [buyer, setBuyer] = useState('')
  const [pos, setPos] = useState('')
  const [notes, setNotes] = useState(null)
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const today = todayISO()
  const cardsRef = useStagger('.mr-card', [loading, month], { y: 14, stagger: 0.06 })
  const rowsRef = useStagger('tbody tr', [loading, month, buyer, pos, dq], { limit: 20, y: 8, stagger: 0.025 })

  // arsip = revisi dari PO yang sudah dihapus; tetap ikut dimonitor
  const withRev = useMemo(() => [...all, ...archive].filter((o) => o.month === month && o.broken_qty > 0), [all, archive, month])
  const archCount = useMemo(() => withRev.filter((o) => o.archived).length, [withRev])
  const buyers = useMemo(() => [...new Set(withRev.map((o) => o.buyer).filter(Boolean))].sort(), [withRev])
  const sum = useMemo(() => {
    const t = (k) => withRev.reduce((s, o) => s + (o[k] || 0), 0)
    return { total: t('broken_qty'), wh: t('broken_wh'), vendor: t('broken_vendor'), rr: t('broken_rr'), done: t('broken_done'), pos: withRev.length }
  }, [withRev])
  const rows = useMemo(
    () =>
      withRev
        .filter((o) => {
          if (buyer && o.buyer !== buyer) return false
          if (pos === 'wh' && !(o.broken_wh > 0)) return false
          if (pos === 'vendor' && !(o.broken_vendor > 0)) return false
          if (pos === 'rr' && !(o.broken_rr > 0)) return false
          if (pos === 'done' && !(o.broken_done > 0)) return false
          if (pos === 'arsip' && !o.archived) return false
          if (!dq) return true
          return [o.po_buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq))
        })
        .sort((a, b) => (outstanding(b) > 0) - (outstanding(a) > 0) || lastUpdate(b).localeCompare(lastUpdate(a))),
    [withRev, buyer, pos, dq],
  )
  const totals = useMemo(() => {
    const t = (k) => rows.reduce((s, o) => s + (o[k] || 0), 0)
    return { qty: t('qty'), wh: t('broken_wh'), vendor: t('broken_vendor'), rr: t('broken_rr'), done: t('broken_done'), all: t('broken_qty') }
  }, [rows])
  const pick = (id) => setPos((p) => (p === id ? '' : id))
  const outstandingAll = sum.wh + sum.vendor + sum.rr

  if (loading) {
    return (
      <div className="mr" aria-busy="true" aria-label="Memuat Monitoring Return Revisi">
        <div className="mr-head">
          <div className="stack">
            <Skeleton w={220} h={20} />
            <Skeleton w={300} h={14} />
          </div>
          <Skeleton w={130} h={14} />
        </div>
        <div className="mr-cards">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} h={78} style={{ borderRadius: 8 }} />
          ))}
        </div>
        <div className="mr-filters">
          <Skeleton h={44} />
          <Skeleton h={44} />
          <Skeleton h={44} />
        </div>
        <div className="mr-panel" style={{ padding: 16 }}>
          <SkeletonRows rows={4} />
        </div>
      </div>
    )
  }

  return (
    <div className="mr">
      <div className="mr-head">
        <div>
          <h2>Monitoring Return Revisi</h2>
          <p className="muted">
            {monthLabel(month)} · alur WH → Vendor → RR → kembali ke QTY WH
            {archCount > 0 ? ` · ${num(archCount)} revisi dari PO yang sudah dihapus tetap tersimpan sebagai arsip` : ''}
          </p>
        </div>
        <span className="muted">Data per {fmtDate(today)}</span>
      </div>

      <div className="mr-cards" role="group" aria-label="Ringkasan posisi barang revisi" ref={cardsRef}>
        <div className="mr-card">
          <span>Total revisi</span>
          <strong className="tnum">{num(sum.total)}</strong>
          <small>dari {num(sum.pos)} PO</small>
        </div>
        <button type="button" className={`mr-card btn-card ${sum.wh > 0 ? 'warn' : ''} ${pos === 'wh' ? 'on' : ''}`} onClick={() => pick('wh')} aria-pressed={pos === 'wh'}>
          <span>Masih di WH</span>
          <strong className="tnum">{num(sum.wh)}</strong>
          <small>{sum.wh > 0 ? 'Belum selesai' : 'Tidak ada'}</small>
        </button>
        <button type="button" className={`mr-card btn-card ${pos === 'vendor' ? 'on' : ''}`} onClick={() => pick('vendor')} aria-pressed={pos === 'vendor'}>
          <span>Di Vendor</span>
          <strong className="tnum">{num(sum.vendor)}</strong>
          {sum.vendor > 0 && <small>Sedang diperbaiki</small>}
        </button>
        <button type="button" className={`mr-card btn-card ${pos === 'rr' ? 'on' : ''}`} onClick={() => pick('rr')} aria-pressed={pos === 'rr'}>
          <span>Di RR</span>
          <strong className="tnum">{num(sum.rr)}</strong>
          {sum.rr > 0 && <small>Menunggu kembali ke WH</small>}
        </button>
        <button type="button" className={`mr-card btn-card good ${pos === 'done' ? 'on' : ''}`} onClick={() => pick('done')} aria-pressed={pos === 'done'}>
          <span>Kembali ke WH</span>
          <strong className="tnum">{num(sum.done)}</strong>
          <small>{pct(sum.done, sum.total)}% dari total revisi</small>
        </button>
      </div>

      <div className="mr-filters">
        <div className="field">
          <label htmlFor="mr-q">Cari PO / SO</label>
          <input id="mr-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik nomor PO atau SO" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor="mr-buyer">Buyer</label>
          <select id="mr-buyer" value={buyer} onChange={(e) => setBuyer(e.target.value)}>
            <option value="">Semua buyer</option>
            {buyers.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="mr-pos">Posisi barang</label>
          <select id="mr-pos" value={pos} onChange={(e) => setPos(e.target.value)}>
            {POSITIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!rows.length ? (
        <div className="mr-panel">
          <Empty icon={SearchX} title="Belum ada revisi">
            <p className="muted">{dq || buyer || pos ? 'Tidak ada PO yang cocok dengan pencarian atau filter.' : months.length ? `Belum ada revisi di ${monthLabel(month)}.` : 'Belum ada data PO.'}</p>
          </Empty>
        </div>
      ) : (
        <div className="mr-panel">
          <div className="mr-scroll">
            <table className="mr-table" ref={rowsRef}>
              <thead>
                <tr>
                  <th>No. PO Buyer</th>
                  <th>Buyer</th>
                  <th>No. SO SAP</th>
                  <th className="r">Qty PO</th>
                  <th className="r">Di WH</th>
                  <th className="r">Di Vendor</th>
                  <th className="r">Di RR</th>
                  <th>Progres kembali</th>
                  <th>Update terakhir</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const last = lastUpdate(o)
                  const p = pct(o.broken_done, o.broken_qty)
                  return (
                    <tr key={o.id}>
                      <td data-label="No. PO Buyer" className="mr-po tnum">
                        {o.po_buyer}
                        {o.archived && (
                          <span className="mr-arc" title={`PO dihapus ${o.deleted_date ? fmtDate(o.deleted_date) : ''}${o.deleted_by ? ` oleh ${o.deleted_by}` : ''}`}>
                            Arsip
                          </span>
                        )}
                      </td>
                      <td data-label="Buyer">{o.buyer || '-'}</td>
                      <td data-label="No. SO SAP" className="tnum">{o.so_sap}</td>
                      <td data-label="Qty PO" className="r tnum">{num(o.qty)}</td>
                      <td data-label="Di WH" className="r tnum">{o.broken_wh > 0 ? <span className="mr-chip">{num(o.broken_wh)}</span> : <span className="muted">0</span>}</td>
                      <td data-label="Di Vendor" className="r tnum">{o.broken_vendor > 0 ? <b>{num(o.broken_vendor)}</b> : <span className="muted">0</span>}</td>
                      <td data-label="Di RR" className="r tnum">{o.broken_rr > 0 ? <b>{num(o.broken_rr)}</b> : <span className="muted">0</span>}</td>
                      <td data-label="Progres kembali">
                        <div className="mr-prog tnum">
                          {num(o.broken_done)} dari {num(o.broken_qty)}
                        </div>
                        <div className="mr-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}>
                          <Fill pct={p} />
                        </div>
                      </td>
                      <td data-label="Update terakhir">
                        {last ? (
                          <>
                            <div className="tnum">{fmtDate(last)}</div>
                            <small className="muted">{relDay(last, today)}</small>
                          </>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                      <td data-label="Keterangan">
                        {notesOf(o).length ? (
                          <button type="button" className="mr-link" onClick={() => setNotes(o)}>
                            Lihat catatan
                          </button>
                        ) : (
                          <span className="muted">-</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3}>Total {num(rows.length)} PO</td>
                  <td className="r tnum">{num(totals.qty)}</td>
                  <td className="r tnum">{num(totals.wh)}</td>
                  <td className="r tnum">{num(totals.vendor)}</td>
                  <td className="r tnum">{num(totals.rr)}</td>
                  <td className="tnum">
                    {num(totals.done)} dari {num(totals.all)}
                  </td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          {outstandingAll === 0 && <p className="mr-ok">Semua revisi bulan ini sudah kembali ke WH.</p>}
        </div>
      )}
      {notes && <NotesModal order={notes} onClose={() => setNotes(null)} />}
    </div>
  )
}
