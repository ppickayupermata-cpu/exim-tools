import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCheck, PackageSearch, Pencil, Plus, RotateCcw, Wand2 } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Hint, Modal, MonthNav, NoAccess, SkeletonRows, StatusCell } from '../components/ui.jsx'
import RevisionModal from '../components/RevisionModal.jsx'
import { useDebounced } from '../lib/hooks.js'
import { fmtDate, monthLabel, num, scheduleNote, statusOf } from '../lib/format.js'

function WhRow({ order, index, showMonth, onSaved, onOver, onRev }) {
  const { setWh } = useApp()
  const [draft, setDraft] = useState(null) // null = tidak sedang diedit
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const ref = useRef(null)
  const closed = statusOf(order) === 'close'
  const note = scheduleNote(order)
  const late = note.tone === 'late'
  const left = Math.max(0, order.qty - order.wh_qty)
  const sisaRev = order.rev_qty - order.close_qty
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
    } else if (r.over) onOver({ order: r.over.order, attempted: r.over.attempted, ref })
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
    if (total > order.qty) return onOver({ order, attempted: total, ref })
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
          Total WH <b>{num(order.wh_qty)}</b>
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
              if (e.key === 'Enter') submit('add')
              if (e.key === 'Escape') {
                setDraft(null)
                setErr('')
              }
            }}
            placeholder="Qty"
            aria-label={`Qty WH untuk PO ${order.po_buyer}`}
            aria-invalid={!!err}
          />
          <button type="button" className="btn primary" disabled={busy || !typed || closed} onClick={() => submit('add')} title="Tambahkan qty ke total WH yang sudah ada" aria-label="Tambah qty WH">
            <Plus size={16} aria-hidden="true" /> <span className="lbl">Tambah</span>
          </button>
          <button type="button" className="btn ghost" disabled={busy || !typed} onClick={() => submit('set')} title="Betulkan total WH menjadi angka yang diketik" aria-label="Edit total qty WH">
            <Pencil size={16} aria-hidden="true" /> <span className="lbl">Edit</span>
          </button>
          <button type="button" className="btn ghost" disabled={busy || closed} onClick={() => run('full')} title="Samakan WH dengan QTY dan tutup PO">
            <CheckCheck size={16} aria-hidden="true" /> Full
          </button>
        </div>
        <div className="wh-rev">
          <button type="button" className="btn ghost" disabled={busy || order.wh_qty <= 0} onClick={() => onRev({ order, kind: 'revisi' })} title={order.wh_qty <= 0 ? 'Qty WH masih 0' : 'Input barang revisi (qty WH berkurang)'}>
            <RotateCcw size={15} aria-hidden="true" /> Revisi
          </button>
          <button type="button" className="btn ghost" disabled={busy || sisaRev <= 0} onClick={() => onRev({ order, kind: 'close' })} title={sisaRev <= 0 ? 'Tidak ada revisi yang menunggu close' : 'Input revisi selesai (qty WH bertambah)'}>
            <CheckCheck size={15} aria-hidden="true" /> Close
          </button>
          {order.rev_qty > 0 && (
            <small className={`rev-info tnum ${sisaRev > 0 ? 'open' : ''}`}>
              Revisi {num(order.rev_qty)} · Close {num(order.close_qty)}
              {sisaRev > 0 ? ` · sisa ${num(sisaRev)}` : ''}
            </small>
          )}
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
  const [rev, setRev] = useState(null) // { order, kind } form revisi / close
  const [busyFix, setBusyFix] = useState(false)
  const dq = useDebounced(q, 150).trim().toLowerCase()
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

  if (!role.wh) return <NoAccess />

  function saved(order) {
    toast(
      order.wh_qty === order.qty
        ? `PO ${order.po_buyer} close (${num(order.qty)})`
        : `WH ${order.po_buyer} tersimpan: total ${num(order.wh_qty)} dari ${num(order.qty)}`,
    )
  }

  async function fixToFull() {
    setBusyFix(true)
    const r = await setWh(over.order.id, 'full')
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
          <Hint>Ketik qty lalu pilih: Tambah = ditambahkan ke total WH (mis. 100 + 50 = 150, juga lewat Enter). Edit = total WH diganti menjadi angka yang diketik, untuk membetulkan salah input. Full = samakan dengan QTY. Revisi = barang dikembalikan untuk direvisi (WH berkurang); Close = barang revisi sudah selesai (WH bertambah lagi).</Hint>
        </div>
        {!global && <MonthNav />}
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
              <tbody>
                {orders.map((o, i) => (
                  <WhRow key={o.id} order={o} index={i} showMonth={global} onSaved={saved} onOver={setOver} onRev={setRev} />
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
                PO <b className="tnum">{over.order.po_buyer}</b> hanya butuh <b className="tnum">{num(over.order.qty)}</b>, tetapi input membuat total WH jadi{' '}
                <b className="tnum">{num(over.attempted)}</b> (lebih <b className="tnum">{num(over.attempted - over.order.qty)}</b>).
              </span>
            </p>
            <Hint>Pilih Sesuaikan untuk menyamakan WH dengan QTY dan menutup PO, atau Edit untuk mengisi ulang.</Hint>
          </div>
          <div className="modal-actions">
            <button className="btn ghost" onClick={editAgain} disabled={busyFix}>
              <Pencil size={17} aria-hidden="true" /> Ubah input
            </button>
            <button className="btn primary" onClick={fixToFull} disabled={busyFix}>
              <Wand2 size={17} aria-hidden="true" /> Sesuaikan ke {num(over.order.qty)}
            </button>
          </div>
        </Modal>
      )}
      {rev && <RevisionModal target={rev} onClose={() => setRev(null)} />}
    </>
  )
}
