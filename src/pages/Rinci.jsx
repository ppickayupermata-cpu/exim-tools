import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCheck, Download, Eye, EyeOff, Pencil, Plus, Search, SearchX, Trash2 } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Skeleton, SkeletonRows, useConfirm } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { exportRinciXlsx } from '../lib/exportExcel.js'
import { fmtDate, num } from '../lib/format.js'

const HIDE_KEY = 'rinci.hidden'
const COLS = [
  { key: 'no', label: 'No' },
  { key: 'po', label: 'No. PO Buyer' },
  { key: 'so', label: 'No. SO SAP' },
  { key: 'kode', label: 'Kode Material' },
  { key: 'desk', label: 'Deskripsi' },
  { key: 'ket', label: 'Keterangan Buyer' },
  { key: 'qty', label: 'Qty', num: true },
  { key: 'unit', label: 'Satuan' },
  { key: 'tebal', label: 'Tebal', num: true },
  { key: 'lebar', label: 'Lebar', num: true },
  { key: 'tinggi', label: 'Tinggi', num: true },
  { key: 'whq', label: 'Input WH', num: true },
  { key: 'wh', label: 'WH', num: true },
]
const readHidden = () => {
  try {
    return new Set(JSON.parse(localStorage.getItem(HIDE_KEY) || '[]'))
  } catch {
    return new Set()
  }
}

// Sel pencatatan qty WH per baris rinci: Tambah & Full (Warehouse dan SVP), Edit (hanya Warehouse SVP)
function WhCell({ row, canAdd, canEdit, onAct }) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => setDraft(''), [row.wh_qty])
  const typed = draft !== ''
  const full = row.qty !== null && row.wh_qty >= row.qty
  async function go(mode, qty) {
    setBusy(true)
    const ok = await onAct(row, mode, qty)
    setBusy(false)
    if (ok) setDraft('')
  }
  return (
    <div className="rw-cell">
      <div className="rw-now tnum">
        Total <b>{num(row.wh_qty)}</b>
        {row.qty !== null && <span className="muted"> / {num(row.qty)}</span>}
      </div>
      {(canAdd || canEdit) && (
        <div className="rw-ctl">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ''))}
            onKeyDown={(e) => e.key === 'Enter' && typed && go(canAdd ? 'add' : 'set', Number(draft))}
            inputMode="numeric"
            placeholder="Qty"
            aria-label="Qty WH untuk baris ini"
          />
          {canAdd && (
            <button type="button" className="btn primary" disabled={busy || !typed || Number(draft) <= 0 || full} onClick={() => go('add', Number(draft))} title="Tambahkan ke qty WH" aria-label="Tambah qty WH baris ini">
              <Plus size={15} aria-hidden="true" />
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn ghost" disabled={busy || !typed} onClick={() => go('set', Number(draft))} title="Ganti total qty WH (koreksi)" aria-label="Edit total qty WH baris ini">
              <Pencil size={15} aria-hidden="true" />
            </button>
          )}
          {canAdd && (
            <button type="button" className="btn ghost" disabled={busy || full || row.qty === null} onClick={() => go('full')} title="Samakan dengan qty rinci" aria-label="Full: samakan qty WH dengan qty rinci">
              <CheckCheck size={15} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// Halaman Data Rinci satu PO (tab baru dari Data PO). Alamat memakai token terenkripsi, bukan nomor PO/SO apa adanya.
export default function Rinci() {
  const [sp] = useSearchParams()
  const t = sp.get('t') || ''
  const { orders, getRinci, setRinciWh, deleteRinci, loading, role, toast } = useApp()
  const { confirm, dialog } = useConfirm()
  const [sel, setSel] = useState([])
  const [delBusy, setDelBusy] = useState(false)
  const [data, setData] = useState(null) // { po, so, rows }
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [hidden, setHidden] = useState(readHidden)
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const order = data ? orders.find((o) => o.po_buyer === data.po && o.so_sap === data.so) : null

  useEffect(() => {
    document.title = 'Data Rinci · Exim tools'
    let off = false
    setData(null)
    setErr('')
    getRinci(t).then((r) => {
      if (off) return
      if (r.ok) {
        setData({ po: r.po, so: r.so, rows: r.rows })
        document.title = `Data Rinci ${r.po} · Exim tools`
      } else setErr(r.error)
    })
    return () => {
      off = true
    }
  }, [t])

  const setHide = (next) => {
    setHidden(next)
    try {
      localStorage.setItem(HIDE_KEY, JSON.stringify([...next]))
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }
  const hide = (key) => setHide(new Set(hidden).add(key))
  const show = (key) => {
    const n = new Set(hidden)
    n.delete(key)
    setHide(n)
  }

  async function act(row, mode, qty) {
    const r = await setRinciWh(row.id, mode, qty)
    if (r.row) setData((d) => ({ ...d, rows: d.rows.map((x) => (x.id === r.row.id ? { ...x, wh_qty: r.row.wh_qty } : x)) }))
    if (r.error) {
      toast(r.error, 'err')
      return false
    }
    toast(mode === 'full' ? 'Qty WH disamakan dengan qty rinci' : mode === 'add' ? `Qty WH +${num(qty)} tersimpan` : 'Qty WH dikoreksi')
    return true
  }

  async function removeRows(payload, text, done) {
    const ok = await confirm({ title: text.title, message: text.message, confirmLabel: text.label, danger: true })
    if (!ok) return
    setDelBusy(true)
    const r = await deleteRinci(payload)
    setDelBusy(false)
    if (!r.ok) return toast(r.error, 'err')
    setData((d) => ({ ...d, rows: payload.mode === 'po' ? [] : d.rows.filter((x) => !payload.ids.includes(x.id)) }))
    setSel([])
    toast(done)
  }
  const rows = data?.rows
  const shown = useMemo(() => (rows || []).filter((r) => !dq || [r.kode, r.deskripsi, r.ket].some((v) => String(v).toLowerCase().includes(dq))), [rows, dq])
  const visible = COLS.filter((c) => !hidden.has(c.key))
  const totals = {
    qty: shown.reduce((s, r) => s + (r.qty || 0), 0),
    wh: shown.reduce((s, r) => s + (r.wh_qty || 0), 0),
  }
  const canDel = !!role.rinciDel
  const pickedIds = sel.filter((id) => (rows || []).some((r) => r.id === id))
  const toggleRow = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const allShownPicked = shown.length > 0 && shown.every((r) => pickedIds.includes(r.id))
  const cell = (c, r, i) => {
    switch (c.key) {
      case 'no': return <span className="muted">{i + 1}</span>
      case 'po': return data.po
      case 'so': return data.so
      case 'kode': return r.kode || '-'
      case 'desk': return r.deskripsi || '-'
      case 'ket': return r.ket || '-'
      case 'qty': return r.qty === null ? '-' : num(r.qty)
      case 'unit': return r.unit || '-'
      case 'tebal': return r.tebal || '-'
      case 'lebar': return r.lebar || '-'
      case 'tinggi': return r.tinggi || '-'
      case 'whq': return <WhCell row={r} canAdd={role.wh} canEdit={role.whEdit} onAct={act} />
      case 'wh': return <span className={r.wh_qty > 0 ? 'wh-val on' : 'wh-val'}>{num(r.wh_qty)}</span>
      default: return ''
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Data Rinci</h1>
          {data ? (
            <p className="muted tnum">
              PO <b>{data.po}</b> · SO <b>{data.so}</b>
            </p>
          ) : (
            <Skeleton w={200} h={14} />
          )}
        </div>
        <div className="head-actions">
          {rows?.length > 0 && (
            <button className="btn ghost" onClick={() => exportRinciXlsx(rows, data.po, data.so)}>
              <Download size={17} aria-hidden="true" /> Unduh Excel
            </button>
          )}
        </div>
      </div>

      <div className="card rinci-head">
        {!data ? (
          <Skeleton h={48} />
        ) : loading && !order ? (
          <Skeleton h={48} />
        ) : order ? (
          <dl className="rinci-meta tnum">
            <div><dt>Buyer</dt><dd>{order.buyer || '-'}</dd></div>
            <div><dt>QTY PO</dt><dd>{num(order.qty)}</dd></div>
            <div><dt>WH</dt><dd>{num(order.wh_qty)}</dd></div>
            <div><dt>Sisa</dt><dd>{num(Math.max(0, order.qty - order.wh_qty))}</dd></div>
            <div><dt>Schedule ABE</dt><dd>{order.sched ? fmtDate(order.sched) : '-'}</dd></div>
          </dl>
        ) : (
          <p className="muted">PO ini belum ada di Data PO (data rinci tetap tersimpan).</p>
        )}
      </div>

      <div className="card toolbar">
        <div className="field grow">
          <label htmlFor="rq">Cari kode atau deskripsi</label>
          <div className="input-icon">
            <Search size={18} aria-hidden="true" />
            <input id="rq" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Contoh: K0126H atau CLEAR IG" autoComplete="off" />
          </div>
        </div>
      </div>

      {canDel && rows?.length > 0 && (
        <div className="card toolbar" role="group" aria-label="Hapus data rinci">
          <button className="btn danger" disabled={!pickedIds.length || delBusy} onClick={() => removeRows({ mode: 'row', ids: pickedIds }, { title: 'Hapus baris rinci terpilih?', message: `${num(pickedIds.length)} baris data rinci (beserta qty WH-nya) akan dihapus permanen.`, label: 'Hapus' }, `${num(pickedIds.length)} baris dihapus`)}>
            <Trash2 size={17} aria-hidden="true" /> Hapus terpilih ({pickedIds.length})
          </button>
          <button className="btn ghost" disabled={delBusy} onClick={() => removeRows({ mode: 'po', t }, { title: 'Hapus semua data rinci PO ini?', message: `${num(rows.length)} baris data rinci PO ${data.po} beserta qty WH-nya akan dihapus permanen. PO di Data PO tetap ada.`, label: 'Hapus semua data rinci' }, 'Data rinci PO dihapus')}>
            Hapus semua data rinci PO ini
          </button>
        </div>
      )}

      {hidden.size > 0 && (
        <div className="col-hidden-bar" role="group" aria-label="Kolom yang disembunyikan">
          <span className="muted">Kolom disembunyikan:</span>
          {COLS.filter((c) => hidden.has(c.key)).map((c) => (
            <button key={c.key} type="button" className="chip" onClick={() => show(c.key)} title={`Tampilkan kolom ${c.label}`}>
              <Eye size={13} aria-hidden="true" /> {c.label}
            </button>
          ))}
          <button type="button" className="chip on" onClick={() => setHide(new Set())}>
            Tampilkan semua
          </button>
        </div>
      )}

      {!rows && !err ? (
        <div className="card">
          <SkeletonRows rows={8} />
        </div>
      ) : err ? (
        <div className="card">
          <p className="field-error" role="alert">{err}</p>
        </div>
      ) : !shown.length ? (
        <div className="card">
          <Empty icon={SearchX} title={rows.length ? 'Tidak ada yang cocok' : 'Belum ada data rinci'}>
            <p className="muted">{rows.length ? 'Coba kata kunci lain.' : 'PPIC/Exim belum mengupload Data Rinci untuk PO dan SO ini.'}</p>
          </Empty>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {canDel && (
                    <th className="sel-col">
                      <input type="checkbox" checked={allShownPicked} onChange={() => setSel(allShownPicked ? [] : shown.map((r) => r.id))} aria-label="Pilih semua baris" />
                    </th>
                  )}
                  {visible.map((c) => (
                    <th key={c.key} className={c.num ? 'r' : ''}>
                      <span className="th-flex">
                        {c.label}
                        <button type="button" className="th-hide" onClick={() => hide(c.key)} title={`Sembunyikan kolom ${c.label}`} aria-label={`Sembunyikan kolom ${c.label}`}>
                          <EyeOff size={13} aria-hidden="true" />
                        </button>
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={r.id} className={pickedIds.includes(r.id) ? 'picked' : ''}>
                    {canDel && (
                      <td className="sel-col">
                        <input type="checkbox" checked={pickedIds.includes(r.id)} onChange={() => toggleRow(r.id)} aria-label={`Pilih baris ${i + 1}`} />
                      </td>
                    )}
                    {visible.map((c) => (
                      <td key={c.key} className={`${c.num ? 'r tnum' : ''} ${c.key === 'whq' ? 'rw-td' : ''}`}>
                        {cell(c, r, i)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  {canDel && <td className="sel-col" />}
                  {visible.map((c, idx) => (
                    <td key={c.key} className={c.num ? 'r tnum' : ''}>
                      {c.key === 'qty' || c.key === 'wh' ? num(totals[c.key]) : idx === 0 ? `Total ${num(shown.length)} baris` : ''}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
      {dialog}
    </>
  )
}
