import { useEffect, useMemo, useState } from 'react'
import { Plus, Save, Undo2 } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Hint, Modal, MonthNav, NoAccess, SkeletonRows, useConfirm } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { monthChoices, monthLabel, num } from '../lib/format.js'

const fromOrder = (o) => ({ po: o.po_buyer, buyer: o.buyer || '', so: o.so_sap, qty: String(o.qty), month: o.month, sched: o.sched || '', wh: o.wh_qty ? String(o.wh_qty) : '' })

function validate(f) {
  if (!f.po.trim() || !f.so.trim()) return 'NO. PO BUYER dan NO. SO SAP wajib diisi.'
  if (!/^\d+$/.test(String(f.qty).trim())) return 'QTY harus angka bulat 0 atau lebih.'
  return ''
}

function EditRow({ order, index, months, confirm, canWh }) {
  const { updateOrder, setWh, toast } = useApp()
  const [f, setF] = useState(() => fromOrder(order))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const base = fromOrder(order)
  const sig = JSON.stringify(base)
  useEffect(() => {
    setF(fromOrder(order))
    setErr('')
  }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(f) !== sig
  const set = (k) => (e) => {
    setF((x) => ({ ...x, [k]: e.target.value }))
    setErr('')
  }

  async function save() {
    const v = validate(f)
    if (v) return setErr(v)
    if (f.wh !== '' && !/^\d+$/.test(f.wh.trim())) return setErr('Qty WH harus angka bulat 0 atau lebih.')
    const qty = Number(f.qty)
    const whNew = f.wh === '' ? 0 : Number(f.wh)
    const whChanged = canWh && whNew !== order.wh_qty
    const fieldsChanged = ['po', 'buyer', 'so', 'qty', 'month', 'sched'].some((k) => f[k] !== base[k])
    if (whChanged && whNew > qty) return setErr(`Qty WH (${num(whNew)}) melebihi QTY PO (${num(qty)}).`)
    if (!whChanged && qty < order.wh_qty) {
      const ok = await confirm({
        title: 'QTY lebih kecil dari WH',
        message: `WH sudah terisi ${num(order.wh_qty)}, sedangkan QTY baru ${num(qty)}. Status PO akan menjadi "Melebihi QTY" sampai qty WH dikoreksi.`,
        confirmLabel: 'Tetap simpan',
      })
      if (!ok) return
    }
    setBusy(true)
    if (fieldsChanged) {
      const r = await updateOrder(order.id, { po: f.po, buyer: f.buyer, so: f.so, qty, month: f.month, sched: f.sched })
      if (!r.ok) {
        setBusy(false)
        return setErr(r.error)
      }
    }
    if (whChanged) {
      const r = await setWh(order.id, 'set', whNew)
      if (!r.ok) {
        setBusy(false)
        return setErr(r.over ? `Qty WH melebihi QTY PO (${num(qty)}).` : r.error)
      }
    }
    setBusy(false)
    toast(whChanged && !fieldsChanged ? `Qty WH PO ${f.po} dikoreksi menjadi ${num(whNew)}` : f.month !== order.month ? `PO ${f.po} disimpan dan dipindah ke ${monthLabel(f.month)}` : `PO ${f.po} disimpan`)
  }

  return (
    <tr className={dirty ? 'picked' : ''}>
      <td className="muted">{index + 1}</td>
      <td className="edit-cell">
        <input value={f.po} onChange={set('po')} aria-label="NO. PO BUYER" inputMode="numeric" />
      </td>
      <td className="edit-cell">
        <input value={f.buyer} onChange={set('buyer')} aria-label="BUYER" />
      </td>
      <td className="edit-cell">
        <input value={f.so} onChange={set('so')} aria-label="NO. SO SAP" inputMode="numeric" />
      </td>
      <td className="edit-cell">
        <input value={f.qty} onChange={(e) => (setF((x) => ({ ...x, qty: e.target.value.replace(/[^\d]/g, '') })), setErr(''))} aria-label="QTY" inputMode="numeric" />
      </td>
      <td className="edit-cell">
        <input type="date" value={f.sched} onChange={set('sched')} aria-label="SCHEDULE ABE" />
      </td>
      <td className="edit-cell">
        <select value={f.month} onChange={set('month')} aria-label="Bulan">
          {months.map((m) => (
            <option key={m} value={m}>
              {monthLabel(m)}
            </option>
          ))}
        </select>
      </td>
      {canWh ? (
        <td className="edit-cell">
          <input value={f.wh} onChange={(e) => (setF((x) => ({ ...x, wh: e.target.value.replace(/[^\d]/g, '') })), setErr(''))} placeholder="0" aria-label="Qty WH (koreksi)" title="Koreksi total qty WH" inputMode="numeric" />
        </td>
      ) : (
        <td className="r tnum">{order.wh_qty ? num(order.wh_qty) : <span className="muted">-</span>}</td>
      )}
      <td>
        <div className="wh-input">
          <button type="button" className="btn primary" disabled={!dirty || busy} onClick={save}>
            <Save size={16} aria-hidden="true" /> Simpan
          </button>
          <button type="button" className="btn ghost icon" disabled={!dirty || busy} onClick={() => (setF(fromOrder(order)), setErr(''))} aria-label="Batalkan perubahan" title="Batalkan perubahan">
            <Undo2 size={16} aria-hidden="true" />
          </button>
        </div>
        {err && (
          <p className="cell-err" role="alert">
            {err}
          </p>
        )}
      </td>
    </tr>
  )
}

function AddDialog({ month, months, onClose }) {
  const { addOrder, toast, setMonth } = useApp()
  const [f, setF] = useState({ po: '', buyer: '', so: '', qty: '', month, sched: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => {
    setF((x) => ({ ...x, [k]: k === 'qty' ? e.target.value.replace(/[^\d]/g, '') : e.target.value }))
    setErr('')
  }

  async function submit(e) {
    e.preventDefault()
    const v = validate(f)
    if (v) return setErr(v)
    setBusy(true)
    const r = await addOrder({ po: f.po, buyer: f.buyer, so: f.so, qty: Number(f.qty), month: f.month, sched: f.sched })
    setBusy(false)
    if (!r.ok) return setErr(r.error)
    toast(`PO ${f.po} ditambahkan ke ${monthLabel(f.month)}`)
    setMonth(f.month)
    onClose()
  }

  return (
    <Modal title="Tambah PO manual" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="field-grid">
          <div className="field">
            <label htmlFor="a-po">NO. PO BUYER</label>
            <input id="a-po" value={f.po} onChange={set('po')} inputMode="numeric" autoFocus />
          </div>
          <div className="field">
            <label htmlFor="a-buyer">BUYER</label>
            <input id="a-buyer" value={f.buyer} onChange={set('buyer')} />
          </div>
          <div className="field">
            <label htmlFor="a-so">NO. SO SAP</label>
            <input id="a-so" value={f.so} onChange={set('so')} inputMode="numeric" />
          </div>
          <div className="field">
            <label htmlFor="a-qty">QTY</label>
            <input id="a-qty" value={f.qty} onChange={set('qty')} inputMode="numeric" />
          </div>
          <div className="field">
            <label htmlFor="a-sched">SCHEDULE ABE</label>
            <input id="a-sched" type="date" value={f.sched} onChange={set('sched')} />
          </div>
          <div className="field">
            <label htmlFor="a-month">Bulan</label>
            <select id="a-month" value={f.month} onChange={set('month')}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
          </div>
          {err && (
            <p className="field-error full" role="alert">
              {err}
            </p>
          )}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>
            Batal
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            <Plus size={17} aria-hidden="true" /> Tambah PO
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default function EditData() {
  const { orders: all, month, months, loading, role } = useApp()
  const { confirm, dialog } = useConfirm()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const choices = useMemo(() => monthChoices(months.map((m) => m.month)), [months])
  const orders = useMemo(
    () =>
      all.filter((o) => o.month === month && (!dq || [o.po_buyer, o.buyer, o.so_sap].some((v) => String(v).toLowerCase().includes(dq)))),
    [all, month, dq],
  )

  if (!role.edit) return <NoAccess />

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Edit Data</h1>
          <Hint>Ubah NO. PO BUYER, BUYER, NO. SO SAP, QTY, SCHEDULE ABE, bulan, dan koreksi total qty WH bila ada salah input. Penambahan qty WH sehari-hari tetap dilakukan warehouse.</Hint>
        </div>
        <MonthNav />
      </div>

      <div className="card toolbar">
        <div className="field grow">
          <label htmlFor="q-ed">Cari PO, buyer, atau SO</label>
          <input id="q-ed" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ketik nomor PO / SO atau kode buyer" autoComplete="off" />
        </div>
        <button className="btn primary" onClick={() => setAdding(true)}>
          <Plus size={17} aria-hidden="true" /> Tambah PO
        </button>
      </div>

      {loading ? (
        <div className="card">
          <SkeletonRows rows={8} />
        </div>
      ) : !orders.length ? (
        <div className="card">
          <Empty title={dq ? 'Tidak ada data yang cocok' : 'Belum ada data di bulan ini'}>
            <p className="muted">Pilih bulan lain, unggah Excel, atau tambah PO secara manual.</p>
          </Empty>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="edit-table">
              <thead>
                <tr>
                  <th>No</th>
                  <th>NO. PO BUYER</th>
                  <th>BUYER</th>
                  <th>NO. SO SAP</th>
                  <th>QTY</th>
                  <th>SCHEDULE ABE</th>
                  <th>Bulan</th>
                  <th className="r">WH</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o, i) => (
                  <EditRow key={o.id} order={o} index={i} months={choices} confirm={confirm} canWh={role.whEdit} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {adding && <AddDialog month={month} months={choices} onClose={() => setAdding(false)} />}
      {dialog}
    </>
  )
}
