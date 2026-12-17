import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCheck, PackageSearch, Pencil, Plus, Wand2 } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import DownloadMonthButton from '../components/DownloadMonthButton.jsx'
import { Empty, Hint, Modal, MonthNav, NoAccess, SkeletonRows, StatusCell } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { useStagger } from '../lib/motion.js'
import { Flash } from '../components/Motion.jsx'
import { fmtDate, monthLabel, num, scheduleNote, statusOf } from '../lib/format.js'

// batas qty WH = QTY PO dikurangi revisi yang belum kembali ke WH (masih di WH/Vendor/RR)
const capOf = (o) => o.qty - Math.max(0, (o.broken_qty || 0) - (o.broken_done || 0))

function WhRow({ order, index, showMonth, onSaved, onOver, canAdd, canEdit }) {
  const { setWh } = useApp()
  const [draft, setDraft] = useState(null) // null = tidak sedang diedit
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ref = useRef(null)
  const closed = statusOf(order) === 'close'
  const note = scheduleNote(order)
  const late = note.tone === 'late'
  const left = Math.max(0, order.qty - order.wh_qty)
  const cap = capOf(order)
  const shown = draft ?? ''
  const typed = draft !== null && draft !== ''

  // WH berubah (Full, Sesuaikan, atau input orang lain): tampilkan angka tersimpan, buang ketikan lama
  useEffect(() => {
    setDraft(null)
    setErr('')
  }, [order.wh_qty])

  async function run(kind, qty) {
    setBusy(true)
    setErr('')
    const r = await setWh(order.id, kind, qty)
    setBusy(false)
    if (r.ok) {
      onSaved(r.order)
      setDraft(null)
    } else if (r.over) onOver({ order: r.over.order, attempted: r.over.attempted, cap: r.over.cap ?? capOf(r.over.order), ref })
    else setErr(r.error)
  }

  // mode 'add': tambahkan ke WH yang sudah ada | 'set': koreksi total WH menjadi angka yang diketik
  function submit(mode) {
    if (!typed) return
    const raw = draft.trim()
    if (!/^\d+$/.test(raw)) return setErr('Isi dengan angka bulat.')
    const n = Number(raw)
    if (mode === 'add' && n <= 0) return setErr('Qty tambahan harus lebih dari 0.')
    const total = mode === 'add' ? order.wh_qty + n : n
    if (total > cap) return onOver({ order, attempted: total, cap, ref })
    run(mode, n)
  }

  return (
    <tr className={closed ? 'is-close' : late ? 'row-late' : ''}>
      <td className="muted hide-sm">{index + 1}</td>
      <td className="tnum">
        {order.po_buyer}
        <small className="sub muted">
          {order.buyer || '-'} · SO {order.so_sap}
        </small>
        <small className={`sub note ${note.tone}`}>{note.text}</small>
      </td>
      <td className="hide-sm">{order.buyer || '-'}</td>
      <td className="tnum hide-sm">{order.so_sap}</td>
      {showMonth && <td>{monthLabel(order.month)}</td>}
      <td className="r tnum">{num(order.qty)}</td>
      <td className="wh-cell">
        <div className="wh-now tnum">
          Total WH <Flash value={order.wh_qty}><b>{num(order.wh_qty)}</b></Flash>
        </div>
        <div className="wh-input">
          <input
            ref={ref}
            inputMode="numeric"
            pattern="[0-9]*"
            value={shown}
            disabled={busy}
            onChange={(e) => {
              setDraft(e.target.value.replace(/[^\d]/g, ''))
              setErr('')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submit(canAdd ? 'add' : 'set')
              if (e.key === 'Escape') {
                setDraft(null)
                setErr('')
              }
            }}
            placeholder="Qty"
            aria-label={`Qty WH untuk PO ${order.po_buyer}`}
            aria-invalid={!!err}
          />
          {canAdd && <button type="button" className="btn primary" disabled={busy || !typed || closed} onClick={() => submit('add')} title="Tambahkan qty ke total WH yang sudah ada" aria-label="Tambah qty WH">
            <Plus size={16} aria-hidden="true" /> <span className="lbl">Tambah</span>
          </button>}
          {canEdit && <button type="button" className="btn ghost" disabled={busy || !typed} onClick={() => submit('set')} title="Betulkan total WH menjadi angka yang diketik" aria-label="Edit total qty WH">
            <Pencil size={16} aria-hidden="true" /> <span className="lbl">Edit</span>
          </button>}
          {canAdd && <button type="button" className="btn ghost" disabled={busy || closed} onClick={() => run('full')} title="Samakan WH dengan QTY dan tutup PO">
            <CheckCheck size={16} aria-hidden="true" /> Full
          </button>}
        </div>
        {err && (
          <p className="cell-err" role="alert">
            {err}
          </p>
        )}
      </td>
      <td className={`sched ${late ? 'late' : ''}`}>{order.sched ? fmtDate(order.sched) : <span className="muted">-</span>}</td>
      <td className="r tnum hide-sm">{num(left)}</td>
      <td className="hide-sm">
        <StatusCell order={order} />
      </td>
    </tr>
  )
}

export default function InputWH() {
  const { orders: all, months, month, loading, role, toast, setWh } = useApp()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(true) // true = hanya yang belum close
  const [allMonths, setAllMonths] = useState(false)
  const [over, setOver] = useState(null)
  const [busyFix, setBusyFix] = useState(false)
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const rowsRef = useStagger('tr', [loading, month, dq], { limit: 25, y: 8, stagger: 0.02 })
  const global = allMonths && dq.length > 0

  const orders = useMemo(
    () =>
      all.filter((o) => {
        if (!global && o.month !== month) return false
        if (open && statusOf(o) === 'close') return false
        if (!dq) return true
        return [o.po_buyer, o.buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq))
      }),
    [all, month, dq, open, global],
  )

  if (!role.whpage) return <NoAccess />

  function saved(order) {
    toast(
      order.wh_qty === order.qty
        ? `PO ${order.po_buyer} close (${num(order.qty)})`
        : `WH ${order.po_buyer} tersimpan: total ${num(order.wh_qty)} dari ${num(order.qty)}`,
    )
  }

  async function fixToFull() {
    setBusyFix(true)
    const r = role.wh ? await setWh(over.order.id, 'full') : await setWh(over.order.id, 'set', over.order.qty)
    setBusyFix(false)
    if (r.ok) {
      saved(r.order)
      setOver(null)
    } else toast(r.error || 'Gagal menyesuaikan', 'err')
  }

  function editAgain() {
    const ref = over.ref
    setOver(null)
    setTimeout(() => {
      ref?.current?.focus()
      ref?.current?.select()
    }, 50)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Input WH</h1>
          <Hint>
            {role.wh
              ? `Ketik qty lalu pilih: Tambah = ditambahkan ke total WH (mis. 100 + 50 = 150, juga lewat Enter). ${role.whEdit ? 'Edit = total WH diganti menjadi angka yang diketik, untuk membetulkan salah input. ' : ''}Full = samakan dengan batas tertinggi (QTY dikurangi revisi yang belum kembali). Revisi (kaca pecah) diinput di menu Return Revisi.`
              : 'Ketik qty lalu klik Edit untuk mengganti total WH menjadi angka yang diketik (membetulkan salah input). Penambahan qty dilakukan oleh Warehouse.'}
          </Hint>
        </div>
        {!global && (
          <div className="head-actions">
            <DownloadMonthButton />
            <MonthNav />
          </div>
        )}
      </div>

      <div className="card toolbar">
        <div className="field grow">
          <label htmlFor="q-wh">Cari PO, buyer, atau SO</label>
          <input id="q-wh" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik nomor PO / SO atau kode buyer" autoComplete="off" />
        </div>
        <fieldset className="chips">
          <legend>Tampilkan</legend>
          <button className={`chip ${open ? 'on' : ''}`} onClick={() => setOpen(true)} aria-pressed={open}>
            Belum close
          </button>
          <button className={`chip ${!open ? 'on' : ''}`} onClick={() => setOpen(false)} aria-pressed={!open}>
            Semua
          </button>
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
          <Empty icon={PackageSearch} title={dq || !open ? 'Tidak ada data yang cocok' : months.length ? 'Semua PO di bulan ini sudah close' : 'Belum ada data'}>
            <p className="muted">{months.length ? 'Ubah kata kunci, pilih bulan lain, atau tampilkan Semua.' : 'PPIC perlu mengunggah file Excel dulu.'}</p>
          </Empty>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="hide-sm">No</th>
                  <th>NO. PO BUYER</th>
                  <th className="hide-sm">BUYER</th>
                  <th className="hide-sm">NO. SO SAP</th>
                  {global && <th>Bulan</th>}
                  <th className="r">QTY</th>
                  <th>WH</th>
                  <th>SCHEDULE ABE</th>
                  <th className="r hide-sm">Sisa</th>
                  <th className="hide-sm">Status</th>
                </tr>
              </thead>
              <tbody ref={rowsRef}>
                {orders.map((o, i) => (
                  <WhRow key={o.id} order={o} index={i} showMonth={global} onSaved={saved} onOver={setOver} canAdd={role.wh} canEdit={role.whEdit} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {over && (
        <Modal title="Qty WH melebihi QTY" tone="warn" onClose={() => setOver(null)}>
          <div className="modal-body">
            <p className="alert-line">
              <AlertTriangle size={20} aria-hidden="true" />
              <span>
                PO <b className="tnum">{over.order.po_buyer}</b> hanya bisa diisi sampai <b className="tnum">{num(over.cap ?? over.order.qty)}</b>
                {(over.cap ?? over.order.qty) < over.order.qty ? ` (QTY ${num(over.order.qty)} dikurangi revisi yang belum kembali ke WH)` : ''}, tetapi input membuat total WH jadi{' '}
                <b className="tnum">{num(over.attempted)}</b> (lebih <b className="tnum">{num(over.attempted - (over.cap ?? over.order.qty))}</b>).
              </span>
            </p>
            <Hint>Pilih Sesuaikan untuk memakai batas tertinggi, atau Ubah input untuk mengisi ulang.</Hint>
          </div>
          <div className="modal-actions">
            <button className="btn ghost" onClick={editAgain} disabled={busyFix}>
              <Pencil size={17} aria-hidden="true" /> Ubah input
            </button>
            <button className="btn primary" onClick={fixToFull} disabled={busyFix}>
              <Wand2 size={17} aria-hidden="true" /> Sesuaikan ke {num(over.cap ?? over.order.qty)}
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
