import { useState } from 'react'
import { useApp } from './AppContext.jsx'
import { Modal } from './ui.jsx'
import { num, todayISO } from '../lib/format.js'

// Form input Revisi / Close revisi (khusus Warehouse). Dipakai di menu Input WH.
export default function RevisionModal({ target, onClose }) {
  const { setRevision, toast } = useApp()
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
    const r = await setRevision(o.id, kind, n, date)
    setBusy(false)
    if (r.error) return setErr(r.error)
    toast(isRev ? `Revisi ${num(n)} tersimpan` : `Close revisi ${num(n)} tersimpan`)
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
