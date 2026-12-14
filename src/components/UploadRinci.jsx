import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { Hint } from './ui.jsx'
import { RINCI_COLUMNS, parseRinciWorkbook } from '../lib/parseRinci.js'
import { num } from '../lib/format.js'

// Upload Data Rinci (PPIC/Exim): baris dikelompokkan otomatis per NO. PO BUYER + NO. SO SAP,
// lalu muncul di Data PO (klik nomor PO untuk membuka data rinci di tab baru).
export default function UploadRinci() {
  const { orders, importRinci, refresh, toast } = useApp()
  const fileRef = useRef(null)
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)

  async function handleFile(file) {
    if (!file) return
    setError('')
    setDone(null)
    setParsed(null)
    setBusy(true)
    try {
      const res = parseRinciWorkbook(await file.arrayBuffer())
      if (!res.rows.length) throw new Error('Tidak ada baris data rinci yang terbaca. Pastikan kolom A = NO. PO BUYER dan kolom G = NO. SO SAP.')
      setParsed(res)
      setFileName(file.name)
    } catch (e) {
      setError(e.message || 'File tidak bisa dibaca.')
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const summary = useMemo(() => {
    if (!parsed) return null
    const have = new Set(orders.map((o) => `${o.po_buyer}|${o.so_sap}`))
    const groups = new Map()
    for (const r of parsed.rows) {
      const k = `${r.po}|${r.so}`
      const g = groups.get(k) || { po: r.po, so: r.so, rows: 0, qty: 0 }
      g.rows++
      g.qty += r.qty || 0
      groups.set(k, g)
    }
    const list = [...groups.values()]
    return { list, matched: list.filter((g) => have.has(`${g.po}|${g.so}`)).length, unmatched: list.filter((g) => !have.has(`${g.po}|${g.so}`)) }
  }, [parsed, orders])

  async function save() {
    setSaving(true)
    const r = await importRinci(parsed.rows.map(({ row, ...x }) => x))
    setSaving(false)
    if (r.error) return setError(r.error)
    setDone(r)
    setParsed(null)
    setFileName('')
    refresh()
    toast(`Data rinci tersimpan: ${num(r.rows)} baris untuk ${num(r.groups)} PO`)
  }

  return (
    <section id="rinci" className="card" aria-label="Upload Data Rinci">
      <div className="card-head">
        <h2>Upload Data Rinci</h2>
        <button className="btn ghost" onClick={() => fileRef.current?.click()} disabled={busy || saving}>
          <FileSpreadsheet size={17} aria-hidden="true" /> {busy ? 'Membaca…' : 'Pilih file Data Rinci'}
        </button>
        <input ref={fileRef} type="file" accept=".xlsx,.xls,.XLSX" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
      </div>
      <Hint>
        Urutan kolom file: A No. PO Buyer · B Kode · C Deskripsi · D Keterangan · E Qty · F Satuan · G No. SO SAP · H Tebal · I Lebar · J Tinggi. Baris dikelompokkan otomatis ke PO yang punya NO. PO BUYER dan NO. SO SAP sama. Upload ulang PO yang sama menggantikan data rincinya.
      </Hint>

      {error && (
        <p className="field-error" role="alert">
          <AlertTriangle size={16} aria-hidden="true" /> {error}
        </p>
      )}
      {done && (
        <p className="rinci-ok" role="status">
          <CheckCircle2 size={16} aria-hidden="true" /> {num(done.rows)} baris tersimpan untuk {num(done.groups)} PO ({num(done.matched)} sudah terhubung ke Data PO
          {done.unmatchedCount > 0 ? `, ${num(done.unmatchedCount)} belum ada di Data PO dan akan terhubung otomatis saat PO-nya diupload` : ''}).
        </p>
      )}

      {parsed && summary && (
        <div className="rinci-preview">
          <p>
            <b>{fileName}</b>: <b className="tnum">{num(parsed.rows.length)}</b> baris untuk <b className="tnum">{num(summary.list.length)}</b> PO ·{' '}
            <b className="tnum">{num(summary.matched)}</b> terhubung ke Data PO
          </p>
          <p className="muted">
            {num(parsed.skippedTotal)} baris "Total" dan {num(parsed.blank)} baris kosong dilewati{parsed.invalid.length ? `, ${num(parsed.invalid.length)} baris tidak valid` : ''}.
          </p>
          {summary.unmatched.length > 0 && (
            <p className="rinci-warn">
              <AlertTriangle size={15} aria-hidden="true" /> {num(summary.unmatched.length)} PO belum ada di Data PO (tetap disimpan, terhubung otomatis begitu PO-nya diupload):{' '}
              {summary.unmatched.slice(0, 5).map((g) => g.po).join(', ')}
              {summary.unmatched.length > 5 ? ', …' : ''}
            </p>
          )}
          {parsed.invalid.length > 0 && (
            <p className="muted">
              Baris tidak valid: {parsed.invalid.slice(0, 5).map((x) => `baris ${x.row} (${x.reason})`).join('; ')}
              {parsed.invalid.length > 5 ? '; …' : ''}
            </p>
          )}
          <div className="table-wrap" style={{ maxHeight: 260 }}>
            <table>
              <thead>
                <tr>
                  {RINCI_COLUMNS.map((c) => (
                    <th key={c.key} className={c.num ? 'r' : ''}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {parsed.rows.slice(0, 8).map((r) => (
                  <tr key={r.row}>
                    {RINCI_COLUMNS.map((c) => (
                      <td key={c.key} className={c.num ? 'r tnum' : ''}>
                        {r[c.key] === null || r[c.key] === '' ? <span className="muted">-</span> : String(r[c.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {parsed.rows.length > 8 && <p className="muted">Menampilkan 8 dari {num(parsed.rows.length)} baris.</p>}
          <div className="save-actions">
            <button className="btn ghost" onClick={() => setParsed(null)} disabled={saving}>
              Batal
            </button>
            <button className="btn primary" onClick={save} disabled={saving}>
              {saving ? 'Menyimpan…' : `Simpan ${num(parsed.rows.length)} baris Data Rinci`}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
