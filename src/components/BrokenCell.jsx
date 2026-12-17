import { useState } from 'react'
import { CheckCheck, MessageSquareText, Pencil } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import BrokenModal, { NoteModal, QuickMoveModal } from './BrokenModal.jsx'
import { Flash } from './Motion.jsx'
import { fmtDate, num } from '../lib/format.js'

// Kolom "Return Revisi": WH | Vendor | RR. Tiap kotak: a = qty, b = tombol edit (pensil), c = centang 2 (pindahkan semua ke tahap berikut),
// d = tanggal, e = tombol komentar (lihat keterangan lengkap). Terlihat semua role; tombol b & c hanya untuk Warehouse jika readOnly=false.
export const STAGES = [
  { key: 'wh', label: 'WH', qty: (o) => o.broken_wh, date: (o) => o.broken_date, note: (o) => o.broken_note, next: 'Vendor' },
  { key: 'vendor', label: 'Vendor', qty: (o) => o.broken_vendor, date: (o) => o.broken_vendor_date, note: (o) => o.broken_vendor_note, next: 'RR' },
  { key: 'rr', label: 'RR', qty: (o) => o.broken_rr, date: (o) => o.broken_rr_date, note: (o) => o.broken_rr_note, next: 'QTY WH' },
]

export default function BrokenCell({ order: o, readOnly = false }) {
  const { role } = useApp()
  const [modal, setModal] = useState(null) // { type: 'edit' | 'quick' | 'note', stage }
  const canEdit = role.wh && !readOnly
  const st = modal && STAGES.find((s) => s.key === modal.stage)
  // pensil Vendor aktif jika ada qty di WH yang bisa dikirim (atau sudah ada qty di Vendor); pensil RR aktif jika ada qty di Vendor (atau RR)
  const canPencil = { wh: true, vendor: (o.broken_wh || 0) > 0 || (o.broken_vendor || 0) > 0, rr: (o.broken_vendor || 0) > 0 || (o.broken_rr || 0) > 0 }
  return (
    <>
      <div className="rr-grid">
        {STAGES.map((s) => {
          const q = s.qty(o) || 0
          const date = s.date(o)
          const note = s.note(o)
          return (
            <div key={s.key} className={`rr-sub ${q > 0 ? 'has' : ''}`}>
              <div className="rr-a tnum" title={`Qty di ${s.label}`}>
                <Flash value={q}>{q > 0 ? num(q) : <span className="muted">-</span>}</Flash>
              </div>
              {canEdit && (
                <div className="rr-btns">
                  <button type="button" className="icon-btn rev-add" disabled={!canPencil[s.key]} onClick={() => setModal({ type: 'edit', stage: s.key })} title={s.key === 'wh' ? 'Input / ubah qty revisi di WH' : s.key === 'vendor' ? 'Input qty dikirim ke Vendor' : 'Input qty masuk RR / kembali ke WH'} aria-label={`Edit kolom ${s.label} PO ${o.po_buyer}`}>
                    <Pencil size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className={`icon-btn rev-add ${q > 0 ? 'ok-btn' : ''}`} disabled={q <= 0} onClick={() => setModal({ type: 'quick', stage: s.key })} title={`Pindahkan semua ke ${s.next}`} aria-label={`Pindahkan revisi ${s.label} ke ${s.next} PO ${o.po_buyer}`}>
                    <CheckCheck size={14} aria-hidden="true" />
                  </button>
                </div>
              )}
              <div className="rr-d tnum">{q > 0 && date ? fmtDate(date) : <span className="muted">-</span>}</div>
              {q > 0 && note ? (
                <button type="button" className="rr-e rr-note-btn" onClick={() => setModal({ type: 'note', stage: s.key })} title="Lihat keterangan" aria-label={`Lihat keterangan ${s.label} PO ${o.po_buyer}`}>
                  <MessageSquareText size={14} aria-hidden="true" /> Keterangan
                </button>
              ) : (
                <div className="rr-e"><span className="muted">-</span></div>
              )}
            </div>
          )
        })}
      </div>
      {o.broken_done > 0 && (
        <div className="rr-foot tnum">
          <span className="urg done">Kembali ke WH {num(o.broken_done)}{o.broken_resolved ? ` · selesai ${fmtDate(o.broken_resolved)}` : ''}</span>
        </div>
      )}
      {modal?.type === 'edit' && <BrokenModal order={o} stage={modal.stage} onClose={() => setModal(null)} />}
      {modal?.type === 'quick' && <QuickMoveModal order={o} stage={modal.stage} onClose={() => setModal(null)} />}
      {modal?.type === 'note' && <NoteModal order={o} label={st.label} qty={st.qty(o)} date={st.date(o)} note={st.note(o)} onClose={() => setModal(null)} />}
    </>
  )
}
