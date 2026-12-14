import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Search, SearchX } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Skeleton, SkeletonRows } from '../components/ui.jsx'
import { useDebounced } from '../lib/hooks.js'
import { exportRinciXlsx } from '../lib/exportExcel.js'
import { fmtDate, num } from '../lib/format.js'

// Halaman Data Rinci satu PO (dibuka di tab baru dari Data PO). Semua kolom dari file Data Rinci.
export default function Rinci() {
  const [sp] = useSearchParams()
  const po = sp.get('po') || ''
  const so = sp.get('so') || ''
  const { orders, getRinci, loading } = useApp()
  const [rows, setRows] = useState(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const dq = useDebounced(q, 150).trim().toLowerCase()
  const order = orders.find((o) => o.po_buyer === po && o.so_sap === so)

  useEffect(() => {
    document.title = `Data Rinci ${po} · Exim tools`
    let off = false
    setRows(null)
    setErr('')
    getRinci(po, so).then((r) => {
      if (off) return
      if (r.ok) setRows(r.rows)
      else setErr(r.error)
    })
    return () => {
      off = true
    }
  }, [po, so])

  const shown = useMemo(
    () => (rows || []).filter((r) => !dq || [r.kode, r.deskripsi, r.ket].some((v) => String(v).toLowerCase().includes(dq))),
    [rows, dq],
  )
  const totalQty = shown.reduce((s, r) => s + (r.qty || 0), 0)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Data Rinci</h1>
          <p className="muted tnum">
            PO <b>{po}</b> · SO <b>{so}</b>
          </p>
        </div>
        <div className="head-actions">
          {rows?.length > 0 && (
            <button className="btn ghost" onClick={() => exportRinciXlsx(rows, po, so)}>
              <Download size={17} aria-hidden="true" /> Unduh Excel
            </button>
          )}
        </div>
      </div>

      <div className="card rinci-head">
        {loading && !order ? (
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

      {rows === null && !err ? (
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
                  <th>No</th>
                  <th>No. PO Buyer</th>
                  <th>No. SO SAP</th>
                  <th>Kode Material</th>
                  <th>Deskripsi</th>
                  <th>Keterangan Buyer</th>
                  <th className="r">Qty</th>
                  <th>Satuan</th>
                  <th className="r">Tebal</th>
                  <th className="r">Lebar</th>
                  <th className="r">Tinggi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={r.id}>
                    <td className="muted">{i + 1}</td>
                    <td className="tnum">{po}</td>
                    <td className="tnum">{so}</td>
                    <td className="tnum">{r.kode || '-'}</td>
                    <td>{r.deskripsi || '-'}</td>
                    <td>{r.ket || '-'}</td>
                    <td className="r tnum">{r.qty === null ? '-' : num(r.qty)}</td>
                    <td>{r.unit || '-'}</td>
                    <td className="r tnum">{r.tebal || '-'}</td>
                    <td className="r tnum">{r.lebar || '-'}</td>
                    <td className="r tnum">{r.tinggi || '-'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={6}>Total {num(shown.length)} baris</td>
                  <td className="r tnum">{num(totalQty)}</td>
                  <td colSpan={4} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </>
  )
}
