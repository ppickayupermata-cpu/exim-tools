import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, FileSpreadsheet } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { RINCI_COLUMNS, parseRinciWorkbook } from '../lib/parseRinci.js'
import { num } from '../lib/format.js'

export default function UploadRinci() {
  const { orders, importRinci, refresh, toast } = useApp()
  const fileRef = useRef(null)
  const [fileName, setFileName] = useState('')
  const [parsed, setParsed] = useState(null)
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const [pick, setPick] = useState(false)
  const [picked, setPicked] = useState(() => new Set())
  const [q, setQ] = useState('')

  async function handleFile(file) {
    if (!file) return
    setError('')
    setDone(null)
    setParsed(null)
    setPicked(new Set())
    setQ('')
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

  const all = useMemo(() => {
    const seen = new Map()
    return (parsed?.rows || []).map((r) => {
      const k = [r.po, r.so, r.kode, r.tebal, r.lebar, r.tinggi].join('|')
      const nth = seen.get(k) || 0
      seen.set(k, nth + 1)
      return { ...r, nth }
    })
  }, [parsed])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = pick ? all.filter((r) => words.every((w) => `${r.po} ${r.so} ${r.kode} ${r.desk}`.toLowerCase().includes(w))) : all
  const shown = found.slice(0, pick ? 200 : 8)
  const chosen = pick ? all.filter((r) => picked.has(r.row)) : all
  const toggle = (rows, on) =>
    setPicked((prev) => {
      const next = new Set(prev)
      rows.forEach((r) => (on ? next.add(r.row) : next.delete(r.row)))
      return next
    })

  async function save() {
    setSaving(true)
    const r = await importRinci(chosen.map(({ row, ...x }) => x), pick)
    setSaving(false)
    if (r.error) return setError(r.error)
    setDone({ ...r, pick })
    setParsed(null)
    setFileName('')
    refresh()
    toast(`Data rinci tersimpan: ${num(r.rows)} baris`)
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

      {error && (
        <p className="field-error" role="alert">
          <AlertTriangle size={16} aria-hidden="true" /> {error}
        </p>
      )}
      {done && !done.pick && (
        <p className="rinci-ok" role="status">
          <CheckCircle2 size={16} aria-hidden="true" /> {num(done.rows)} baris tersimpan untuk {num(done.groups)} PO ({num(done.matched)} sudah terhubung ke Data PO
          {done.unmatchedCount > 0 ? `, ${num(done.unmatchedCount)} belum ada di Data PO dan akan terhubung otomatis saat PO-nya diupload` : ''}).
        </p>
      )}

      {done?.pick && (
        <p className={done.missingCount ? 'rinci-warn' : 'rinci-ok'} role="status">
          <CheckCircle2 size={16} aria-hidden="true" /> {num(done.rows)} baris diperbarui
          {done.missingCount > 0 ? `, ${num(done.missingCount)} tidak ditemukan di database: ${done.missing.join('; ')}` : ''}.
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
          <div className="chips" role="group" aria-label="Cara menyimpan">
            <button type="button" className={`chip ${pick ? '' : 'on'}`} onClick={() => setPick(false)}>Ganti semua per PO + SO</button>
            <button type="button" className={`chip ${pick ? 'on' : ''}`} onClick={() => setPick(true)}>Pilih baris</button>
          </div>
          {pick && (
            <>
              <div className="field">
                <label htmlFor="pick-q">Cari PO, SO, atau kode material</label>
                <input id="pick-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
              </div>
              <div className="chips">
                <button type="button" className="chip" onClick={() => toggle(found, true)}>Pilih semua hasil ({num(found.length)})</button>
                <button type="button" className="chip" onClick={() => setPicked(new Set())}>Kosongkan</button>
              </div>
            </>
          )}
          <div className="table-wrap" style={{ maxHeight: 360 }}>
            <table>
              <thead>
                <tr>
                  {pick && <th>Pilih</th>}
                  {RINCI_COLUMNS.map((c) => (
                    <th key={c.key} className={c.num ? 'r' : ''}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.row}>
                    {pick && (
                      <td>
                        <input type="checkbox" checked={picked.has(r.row)} onChange={(e) => toggle([r], e.target.checked)} aria-label={`Pilih ${r.po} ${r.so} ${r.kode}`} />
                      </td>
                    )}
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
          {found.length > shown.length && <p className="muted">Menampilkan {num(shown.length)} dari {num(found.length)} baris.</p>}
          <div className="save-actions">
            <button className="btn ghost" onClick={() => setParsed(null)} disabled={saving}>
              Batal
            </button>
            <button className="btn primary" onClick={save} disabled={saving || !chosen.length}>
              {saving ? 'Menyimpan…' : `Simpan ${num(chosen.length)} baris Data Rinci`}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
