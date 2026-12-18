import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Eye, EyeOff, Pencil, Plus, Search, SearchX } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Skeleton, SkeletonRows } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { useStagger } from '../lib/motion.js'
import { CountUp, Fill, Flash } from '../components/Motion.jsx'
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
// bawaan: No. PO & No. SO disembunyikan karena sudah tampil di judul halaman (bisa ditampilkan lagi lewat tombol di atas tabel)
const readHidden = () => {
  try {
    const raw = localStorage.getItem(HIDE_KEY)
    return raw === null ? new Set(['po', 'so']) : new Set(JSON.parse(raw))
  } catch {
    return new Set(['po', 'so'])
  }
}

// Sel pencatatan qty WH per baris rinci: Tambah (Warehouse dan SVP), Edit (hanya Warehouse SVP). Tidak ada Full.
function WhCell({ row, canAdd, canEdit, onAct }) {
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => setDraft(''), [row.wh_qty])
  const typed = draft !== ''
  async function go(mode, qty) {
    setBusy(true)
    const ok = await onAct(row, mode, qty)
    setBusy(false)
    if (ok) setDraft('')
  }
  return (
    <div className="rw-cell">
      <div className="rw-now tnum">
        Total <Flash value={row.wh_qty}><b>{num(row.wh_qty)}</b></Flash>
        {row.qty !== null && <span className="muted"> / {num(row.qty)}</span>}
        {row.qty !== null && row.wh_qty > row.qty && <span className="rw-over">Lebih {num(row.wh_qty - row.qty)}</span>}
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
            <button type="button" className="btn primary" disabled={busy || !typed || Number(draft) <= 0} onClick={() => go('add', Number(draft))} title="Tambahkan ke qty WH" aria-label="Tambah qty WH baris ini">
              <Plus size={15} aria-hidden="true" />
            </button>
          )}
          {canEdit && (
            <button type="button" className="btn ghost" disabled={busy || !typed} onClick={() => go('set', Number(draft))} title="Ganti total qty WH (koreksi)" aria-label="Edit total qty WH baris ini">
              <Pencil size={15} aria-hidden="true" />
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
  const { orders, getRinci, setRinciWh, loading, role, toast } = useApp()
  const [data, setData] = useState(null) // { po, so, rows }
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [hidden, setHidden] = useState(readHidden)
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const rowsRef = useStagger('tr', [data, dq], { limit: 25, y: 8, stagger: 0.02 })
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
    toast(mode === 'add' ? `Qty WH +${num(qty)} tersimpan` : 'Qty WH dikoreksi')
    return true
  }

  const rows = data?.rows
  // rekonsiliasi: total WH di Input WH (level PO) dibanding total qty WH yang tercatat di data rinci
  const rinciWh = (rows || []).reduce((s, r) => s + (r.wh_qty || 0), 0)
  const rinciQty = (rows || []).reduce((s, r) => s + (r.qty || 0), 0)
  const poWh = order ? order.wh_qty : null
  const gap = poWh === null ? null : poWh - rinciWh // > 0: belum tercatat di rinci, < 0: rinci melebihi total WH
  const gapState = gap === null ? 'na' : poWh === 0 && rinciWh === 0 ? 'idle' : gap === 0 ? 'ok' : 'bad'
  const shown = useMemo(() => (rows || []).filter((r) => !dq || [r.kode, r.deskripsi, r.ket].some((v) => String(v).toLowerCase().includes(dq))), [rows, dq])
  const visible = COLS.filter((c) => !hidden.has(c.key))
  const totals = {
    qty: shown.reduce((s, r) => s + (r.qty || 0), 0),
    wh: shown.reduce((s, r) => s + (r.wh_qty || 0), 0),
  }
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
      case 'wh': return <span className={`wh-val ${r.wh_qty > 0 ? 'on' : ''} ${r.qty !== null && r.wh_qty > r.qty ? 'over' : ''}`}>{num(r.wh_qty)}</span>
      default: return ''
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Data Rinci</h1>
          {data ? (
            <>
              <p className="muted tnum">
                PO <b>{data.po}</b> · SO <b>{data.so}</b>
              </p>
              {role.wh && <p className="muted rw-hint">Input WH: {role.whEdit ? 'Tambah atau Edit' : 'hanya bisa Tambah'}. Qty WH boleh melebihi qty rinci.</p>}
            </>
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

      {rows && rows.length > 0 && (
        <section className={`gap-banner ${gapState}`} role="status" aria-label="Selisih total WH dengan data rinci">
          <div className="gap-top">
            <span className="gap-pill">
              {gapState === 'na' && 'Belum bisa dibandingkan'}
              {gapState === 'idle' && 'Belum ada qty WH'}
              {gapState === 'ok' && 'Sinkron · tidak ada selisih'}
              {gapState === 'bad' && (
                <>
                  Selisih&nbsp;<Flash value={gap}>{gap > 0 ? '+' : '−'}{num(Math.abs(gap))}</Flash>
                </>
              )}
            </span>
            <p className="gap-text">
              {gapState === 'na' && 'PO ini belum ada di Data PO, jadi total WH tidak bisa dibandingkan.'}
              {gapState === 'idle' && 'Total WH di Input WH dan data rinci sama-sama masih 0.'}
              {gapState === 'ok' && `Total WH ${num(poWh)} sama dengan qty yang tercatat di data rinci.`}
              {gapState === 'bad' && gap > 0 && `Total WH (Input WH) ${num(poWh)}, tetapi baru ${num(rinciWh)} yang tercatat di data rinci. ${num(gap)} belum dicatat per baris.`}
              {gapState === 'bad' && gap < 0 && `Data rinci mencatat ${num(rinciWh)}, melebihi total WH (Input WH) ${num(poWh)} sebanyak ${num(-gap)}. Periksa input WH atau data rinci.`}
            </p>
          </div>
          {poWh !== null && (
            <>
              <dl className="gap-nums tnum">
                <div>
                  <dt>Total WH (Input WH)</dt>
                  <dd><CountUp value={poWh} format={(n) => num(Math.round(n))} /></dd>
                </div>
                <div>
                  <dt>Tercatat di data rinci</dt>
                  <dd><CountUp value={rinciWh} format={(n) => num(Math.round(n))} /></dd>
                </div>
                <div>
                  <dt>Selisih</dt>
                  <dd className="gap-val">{gap === 0 ? '0' : `${gap > 0 ? '+' : '−'}${num(Math.abs(gap))}`}</dd>
                </div>
                <div>
                  <dt>Total qty rinci / QTY PO</dt>
                  <dd className={rinciQty === order.qty ? '' : 'warn'}>{num(rinciQty)} / {num(order.qty)}</dd>
                </div>
              </dl>
              {poWh > 0 && (
                <div className="gap-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round((rinciWh / poWh) * 100))} title="Persentase total WH yang sudah dicatat per baris di data rinci">
                  <Fill pct={Math.min(100, (rinciWh / poWh) * 100)} />
                </div>
              )}
              <p className="gap-help muted">Total WH berasal dari menu Input WH (level PO). Qty per baris dicatat Warehouse di kolom Input WH tabel di bawah. Selisih 0 berarti keduanya cocok.</p>
            </>
          )}
        </section>
      )}

      <div className="card rinci-head">
        {!data ? (
          <Skeleton h={48} />
        ) : loading && !order ? (
          <Skeleton h={48} />
        ) : order ? (
          <dl className="rinci-meta tnum">
            <div><dt>Buyer</dt><dd>{order.buyer || '-'}</dd></div>
            <div><dt>QTY PO</dt><dd>{num(order.qty)}</dd></div>
            <div><dt>WH (Input WH)</dt><dd>{num(order.wh_qty)}</dd></div>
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
            <table className="rinci-table">
              <thead>
                <tr>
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
              <tbody ref={rowsRef}>
                {shown.map((r, i) => (
                  <tr key={r.id}>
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
    </>
  )
}
