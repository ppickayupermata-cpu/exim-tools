import { useState } from 'react'
import { useApp } from './AppContext.jsx'
import { Modal } from './ui.jsx'
import { fmtDate, num, todayISO } from '../lib/format.js'

const NAMES = { wh: 'WH', vendor: 'Vendor', rr: 'RR' }

function Info({ o }) {
  return (
    <>
      <p className="muted tnum">
        PO <b>{o.po_buyer}</b> · SO {o.so_sap} · QTY {num(o.qty)} · WH {num(o.wh_qty)} · Sisa {num(Math.max(0, o.qty - o.wh_qty))}
      </p>
      <p className="muted tnum">
        Posisi revisi: WH {num(o.broken_wh)} · Vendor {num(o.broken_vendor)} · RR {num(o.broken_rr)} · Kembali ke WH {num(o.broken_done)}
      </p>
    </>
  )
}

function MoveSection({ o, from, title, intro, max, dateLabel, withNote, action, onDone, setErr, preview }) {
  const { moveBroken, toast } = useApp()
  const [qty, setQty] = useState(max > 0 ? String(max) : '')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const n = qty.trim() === '' ? 0 : Math.round(Number(qty))

  async function submit() {
    if (!Number.isInteger(n) || n <= 0) return setErr('Isi qty yang dipindahkan lebih dari 0.')
    if (n > max) return setErr(`Maksimal ${num(max)}.`)
    if (!date) return setErr('Pilih tanggal.')
    if (from === 'rr' && o.wh_qty + n > o.qty) return setErr(`Qty WH ${num(o.wh_qty)} + ${num(n)} melebihi QTY PO (${num(o.qty)}).`)
    setBusy(true)
    const r = await moveBroken(o.id, from, n, date, note.trim())
    setBusy(false)
    if (r.error) return setErr(r.error)
    toast(`${num(n)} berhasil dipindahkan`)
    onDone()
  }

  return (
    <section className="rr-sec">
      <h3>{title}</h3>
      <p className="muted">{intro}</p>
      {max <= 0 ? (
        <p className="muted">Belum ada qty yang bisa dipindahkan.</p>
      ) : (
        <>
          <div className="field">
            <label htmlFor={`mv-${from}-qty`}>Qty yang dipindahkan (maks. {num(max)})</label>
            <input id={`mv-${from}-qty`} type="number" inputMode="numeric" min="1" max={max} value={qty} onChange={(e) => { setQty(e.target.value); setErr('') }} placeholder={`Maks ${num(max)}`} />
          </div>
          <div className="field">
            <label htmlFor={`mv-${from}-date`}>{dateLabel}</label>
            <input id={`mv-${from}-date`} type="date" value={date} onChange={(e) => { setDate(e.target.value); setErr('') }} />
          </div>
          {withNote && (
            <>
              {o.broken_note && (
                <p className="rr-carry">
                  <b>Keterangan terbawa:</b> {o.broken_note}
                </p>
              )}
              <div className="field">
                <label htmlFor={`mv-${from}-note`}>Tambah keterangan (opsional)</label>
                <input id={`mv-${from}-note`} type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Kosongkan bila tidak ada tambahan; keterangan di atas tetap terbawa" />
              </div>
            </>
          )}
          {preview && n > 0 && (
            <p className="muted tnum">
              Qty WH: {num(o.wh_qty)} → <b>{num(o.wh_qty + n)}</b> · Sisa: {num(o.qty - o.wh_qty)} → <b>{num(Math.max(0, o.qty - o.wh_qty - n))}</b>
            </p>
          )}
          <button className="btn primary" onClick={submit} disabled={busy}>
            {busy ? 'Menyimpan…' : action}
          </button>
        </>
      )}
    </section>
  )
}

function NoteSection({ o, stage, setErr, onDone }) {
  const { noteBroken, toast } = useApp()
  const curDate = stage === 'vendor' ? o.broken_vendor_date : o.broken_rr_date
  const [date, setDate] = useState(curDate || todayISO())
  const [full, setFull] = useState(o.broken_note || '')
  const [extra, setExtra] = useState('')
  const [busy, setBusy] = useState(false)
  async function go(how) {
    if (how === 'append' && !extra.trim()) return setErr('Isi keterangan yang ingin ditambahkan.')
    setBusy(true)
    const r = await noteBroken(o.id, stage, date, how === 'append' ? extra.trim() : full.trim(), how)
    setBusy(false)
    if (r.error) return setErr(r.error)
    toast(how === 'append' ? 'Keterangan ditambahkan' : 'Keterangan diganti')
    onDone()
  }
  return (
    <section className="rr-sec">
      <h3>Keterangan &amp; tanggal {NAMES[stage]}</h3>
      <div className="field">
        <label htmlFor={`nt-${stage}-date`}>Tanggal {NAMES[stage]}</label>
        <input id={`nt-${stage}-date`} type="date" value={date} onChange={(e) => { setDate(e.target.value); setErr('') }} />
      </div>
      <div className="field">
        <label htmlFor={`nt-${stage}-full`}>Keterangan saat ini</label>
        <textarea id={`nt-${stage}-full`} rows={3} maxLength={1000} value={full} onChange={(e) => setFull(e.target.value)} />
      </div>
      <button className="btn ghost" onClick={() => go('replace')} disabled={busy}>
        Ganti keterangan
      </button>
      <div className="field">
        <label htmlFor={`nt-${stage}-extra`}>Tambah keterangan baru</label>
        <input id={`nt-${stage}-extra`} type="text" maxLength={500} value={extra} onChange={(e) => { setExtra(e.target.value); setErr('') }} placeholder={`mis. sudah diterima vendor, estimasi selesai…`} />
      </div>
      <button className="btn primary" onClick={() => go('append')} disabled={busy}>
        Tambah keterangan
      </button>
    </section>
  )
}

export default function BrokenModal({ order: o, stage, onClose }) {
  const { setBroken, toast } = useApp()
  const [qty, setQty] = useState(o.broken_wh ? String(o.broken_wh) : '')
  const [date, setDate] = useState(o.broken_date || todayISO())
  const [note, setNote] = useState(o.broken_note || '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const n0 = qty.trim() === '' ? 0 : Math.round(Number(qty))
  const deduct = Number.isFinite(n0) ? n0 - (o.broken_wh || 0) : 0

  async function saveWh() {
    if (!Number.isInteger(n0) || n0 < 0) return setErr('Isi qty dengan angka bulat (0 untuk menghapus).')
    if (n0 > 0 && !date) return setErr('Pilih tanggal.')
    if (deduct > o.wh_qty) return setErr(`Qty revisi melebihi qty WH saat ini (${num(o.wh_qty)}). Input qty WH dulu.`)
    setBusy(true)
    const r = await setBroken(o.id, n0, date, note.trim())
    setBusy(false)
    if (r.error) return setErr(r.error)
    toast(n0 === 0 ? 'Revisi di WH dihapus' : `Revisi di WH ${num(n0)} tersimpan`)
    onClose()
  }

  return (
    <Modal title={`Return Revisi · ${NAMES[stage]}`} onClose={onClose}>
      <div className="modal-body">
        <Info o={o} />

        {stage === 'wh' && (
          <section className="rr-sec">
            <h3>Data kolom WH</h3>
            <div className="field">
              <label htmlFor="rr-qty">Qty revisi di WH</label>
              <input id="rr-qty" type="number" inputMode="numeric" min="0" value={qty} onChange={(e) => { setQty(e.target.value); setErr('') }} placeholder="0" />
            </div>
            <div className="field">
              <label htmlFor="rr-date">Tanggal</label>
              <input id="rr-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setErr('') }} />
            </div>
            <div className="field">
              <label htmlFor="rr-note">Keterangan (opsional, terbawa ke Vendor dan RR)</label>
              <textarea id="rr-note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="mis. pecah saat handling" />
            </div>
            {qty.trim() !== '' && Number.isFinite(n0) && deduct !== 0 && (
              <p className="muted tnum">
                Qty WH: {num(o.wh_qty)} → <b>{num(o.wh_qty - deduct)}</b> · Sisa: {num(o.qty - o.wh_qty)} → <b>{num(o.qty - o.wh_qty + deduct)}</b>
              </p>
            )}
            <button className="btn primary" onClick={saveWh} disabled={busy}>
              {busy ? 'Menyimpan…' : 'Simpan data WH'}
            </button>
          </section>
        )}

        {stage === 'vendor' && (
          <>
            <MoveSection
              o={o} from="wh" max={o.broken_wh || 0} setErr={setErr} onDone={onClose}
              title="Kirim ke Vendor"
              intro="Qty pindah dari WH ke Vendor. Tidak bisa dikembalikan ke kolom sebelumnya."
              dateLabel="Tanggal masuk Vendor" withNote action="Kirim ke Vendor"
            />
            {(o.broken_vendor > 0 || o.broken_rr > 0 || o.broken_done > 0 || o.broken_note) && <NoteSection o={o} stage="vendor" setErr={setErr} onDone={onClose} />}
          </>
        )}

        {stage === 'rr' && (
          <>
            <MoveSection
              o={o} from="vendor" max={o.broken_vendor || 0} setErr={setErr} onDone={onClose}
              title="Update ke RR"
              intro="Qty dari Vendor sudah datang dan masuk ke RR. Tidak bisa dikembalikan ke kolom sebelumnya."
              dateLabel="Tanggal masuk RR" withNote action="Update ke RR"
            />
            {o.broken_rr > 0 && (
              <MoveSection
                o={o} from="rr" max={o.broken_rr || 0} setErr={setErr} onDone={onClose} preview
                title="Kembalikan ke QTY WH"
                intro="Qty revisi kembali masuk ke QTY WH dan sisa PO berkurang."
                dateLabel="Tanggal kembali ke WH" action="Update ke WH"
              />
            )}
            {(o.broken_rr > 0 || o.broken_vendor > 0 || o.broken_done > 0 || o.broken_note) && <NoteSection o={o} stage="rr" setErr={setErr} onDone={onClose} />}
          </>
        )}
        {err && <p className="field-error" role="alert">{err}</p>}
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose} disabled={busy}>
          Tutup
        </button>
      </div>
    </Modal>
  )
}

export function QuickMoveModal({ order: o, stage, onClose }) {
  const { moveBroken, toast } = useApp()
  const qty = { wh: o.broken_wh, vendor: o.broken_vendor, rr: o.broken_rr }[stage] || 0
  const next = { wh: 'Vendor', vendor: 'RR', rr: 'QTY WH' }[stage]
  const [date, setDate] = useState(todayISO())
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (!date) return setErr('Pilih tanggal.')
    if (stage === 'rr' && o.wh_qty + qty > o.qty) return setErr(`Qty WH ${num(o.wh_qty)} + ${num(qty)} melebihi QTY PO (${num(o.qty)}). Koreksi qty WH dulu.`)
    setBusy(true)
    const r = await moveBroken(o.id, stage, qty, date, '')
    setBusy(false)
    if (r.error) return setErr(r.error)
    toast(stage === 'rr' ? `${num(qty)} kembali ke qty WH` : `${num(qty)} dipindah ke ${next}`)
    onClose()
  }

  return (
    <Modal title={`Pindahkan ke ${next}`} onClose={onClose}>
      <div className="modal-body">
        <p className="muted tnum">
          PO <b>{o.po_buyer}</b> · SO {o.so_sap}
        </p>
        <p>
          Pindahkan semua revisi di kolom <b>{NAMES[stage]}</b> (<b className="tnum">{num(qty)}</b>) ke <b>{next}</b>? Tidak bisa dikembalikan ke kolom sebelumnya.
        </p>
        <div className="field">
          <label htmlFor="qm-date">{stage === 'rr' ? 'Tanggal kembali ke WH' : `Tanggal masuk ${next}`}</label>
          <input id="qm-date" type="date" value={date} onChange={(e) => { setDate(e.target.value); setErr('') }} />
        </div>
        {stage === 'rr' && (
          <p className="muted tnum">
            Qty WH: {num(o.wh_qty)} → <b>{num(o.wh_qty + qty)}</b> · Sisa: {num(o.qty - o.wh_qty)} → <b>{num(Math.max(0, o.qty - o.wh_qty - qty))}</b>
          </p>
        )}
        {err && <p className="field-error" role="alert">{err}</p>}
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={onClose} disabled={busy}>
          Batal
        </button>
        <button className="btn primary" onClick={submit} disabled={busy}>
          {busy ? 'Menyimpan…' : `Pindahkan ${num(qty)}`}
        </button>
      </div>
    </Modal>
  )
}

export function NoteModal({ order: o, label, qty, date, note, onClose }) {
  return (
    <Modal title={`Keterangan · ${label}`} onClose={onClose}>
      <div className="modal-body">
        <p className="muted tnum">
          PO <b>{o.po_buyer}</b> · SO {o.so_sap}
        </p>
        <p className="muted tnum">
          Qty {label}: <b>{num(qty)}</b>
          {date ? ` · ${fmtDate(date)}` : ''}
        </p>
        <p className="rr-note-full">{note}</p>
      </div>
      <div className="modal-actions">
        <button className="btn primary" onClick={onClose}>
          Tutup
        </button>
      </div>
    </Modal>
  )
}
