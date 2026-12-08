import { useState } from 'react'
import { useApp } from './AppContext.jsx'
import { Modal } from './ui.jsx'
import { num, todayISO } from '../lib/format.js'

// Form data revisi (kaca pecah) per PO. Khusus Warehouse. Qty pecah mengurangi qty WH. Qty 0 = hapus data.
export default function BrokenModal({ order: o, onClose }) {
  const { setBroken, toast } = useApp()
  const [qty, setQty] = useState(o.broken_qty ? String(o.broken_qty) : '')
  const [date, setDate] = useState(o.broken_date || todayISO())
  const [note, setNote] = useState(o.broken_note || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const old = o.broken_qty || 0
  const n0 = qty.trim() === '' ? 0 : Math.round(Number(qty))
  // pengurangan WH yang berlaku: sudah teratasi = 0 (WH sudah dikembalikan); qty berubah -> status teratasi di-reset
  const deduct = n0 === old ? 0 : n0 - (o.broken_resolved ? 0 : old)
  const after = Number.isFinite(n0) ? o.wh_qty - deduct : o.wh_qty
  const sisaAfter = o.qty - after

  const submit = async () => {
    const n = qty.trim() === '' ? NaN : Number(qty)
    if (!Number.isInteger(n) || n < 0) return setErr('Isi qty dengan angka bulat (0 untuk menghapus data).')
    if (n > o.qty) return setErr(`Qty revisi melebihi QTY PO (${num(o.qty)}).`)
    if ((n === old ? 0 : n - (o.broken_resolved ? 0 : old)) > o.wh_qty) return setErr(`Qty revisi melebihi qty WH saat ini (${num(o.wh_qty)}). Input qty WH dulu.`)
    if (n > 0 && !date) return setErr('Pilih tanggal.')
    setBusy(true)
    const r = await setBroken(o.id, n, date, note.trim())
    setBusy(false)
    if (r.error) return setErr(r.error)
    toast(n === 0 ? 'Data revisi dihapus' : `Revisi ${num(n)} tersimpan`)
    onClose()
  }

  return (
    <Modal title="Input Revisi" onClose={onClose}>
      <div className="modal-body">
        <p className="muted tnum">
          PO <b>{o.po_buyer}</b> · SO {o.so_sap} · QTY {num(o.qty)} · WH {num(o.wh_qty)}
        </p>
        <p className="muted">Qty revisi (kaca yang pecah) otomatis mengurangi qty WH dan menambah sisa PO. Saat ditandai teratasi, qty WH ditambah kembali sebesar qty revisi.</p>
        <div className="field">
          <label htmlFor="br-qty">Qty revisi</label>
          <input id="br-qty" type="number" inputMode="numeric" min="0" max={o.qty} value={qty} onChange={(e) => { setQty(e.target.value); setErr('') }} placeholder="0" autoFocus />
        </div>
        <div className="field">
          <label htmlFor="br-date">Tanggal</label>
          <input id="br-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setErr('') }} />
        </div>
        <div className="field">
          <label htmlFor="br-note">Keterangan (opsional)</label>
          <input id="br-note" type="text" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. pecah saat handling" />
        </div>
        {qty.trim() !== '' && Number.isFinite(n0) && n0 !== old && (
          <p className="muted tnum">
            Qty WH: {num(o.wh_qty)} → <b>{num(after)}</b> · Sisa: {num(o.qty - o.wh_qty)} → <b>{num(sisaAfter)}</b>
          </p>
        )}
        {o.broken_resolved && n0 !== old && qty.trim() !== '' && <p className="muted">Qty berubah: status teratasi direset, tandai teratasi lagi setelah selesai.</p>}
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
