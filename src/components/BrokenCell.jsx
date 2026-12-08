import { CheckCheck, Pencil, Undo2 } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { fmtDate, num } from '../lib/format.js'

// Sel data revisi (kaca pecah): terlihat semua role. Tombol Ubah & Teratasi hanya untuk Warehouse (role.wh) dan hanya jika readOnly=false.
export default function BrokenCell({ order: o, onEdit, readOnly = false }) {
  const { role, resolveBroken, toast } = useApp()
  const has = o.broken_qty > 0
  const done = !!o.broken_resolved
  const toggle = async () => {
    const r = await resolveBroken(o.id, !done)
    if (r.error) toast(r.error, 'err')
    else toast(done ? `Teratasi dibatalkan: qty WH -${num(o.broken_qty)}` : `Revisi teratasi: qty WH +${num(o.broken_qty)}`)
  }
  return (
    <div className="rev-cell">
      <div className="rev-val tnum">
        {has ? (
          <>
            <strong>{num(o.broken_qty)}</strong>
            {o.broken_date && <small className="muted">{fmtDate(o.broken_date)}</small>}
            {o.broken_note && <small className="muted broken-note" title={o.broken_note}>{o.broken_note}</small>}
            <span className={`urg ${done ? 'done' : 'yellow'}`}>{done ? `Teratasi · ${fmtDate(o.broken_resolved)}` : 'Belum teratasi'}</span>
          </>
        ) : (
          <span className="muted">-</span>
        )}
      </div>
      {role.wh && !readOnly && (
        <div className="broken-actions">
          <button type="button" className="icon-btn rev-add" onClick={() => onEdit(o)} title="Isi / ubah revisi" aria-label={`Ubah revisi PO ${o.po_buyer}`}>
            <Pencil size={15} aria-hidden="true" />
          </button>
          {has && (
            <button
              type="button"
              className={`icon-btn rev-add ${done ? '' : 'ok-btn'}`}
              onClick={toggle}
              title={done ? `Batalkan teratasi (qty WH -${num(o.broken_qty)})` : `Tandai teratasi (qty WH +${num(o.broken_qty)})`}
              aria-label={`${done ? 'Batalkan teratasi' : 'Tandai teratasi'} PO ${o.po_buyer}`}
            >
              {done ? <Undo2 size={15} aria-hidden="true" /> : <CheckCheck size={15} aria-hidden="true" />}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
