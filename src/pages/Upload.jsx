import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, FileSpreadsheet, UploadCloud } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { NoAccess, Skeleton, useConfirm } from '../components/ui.jsx'
import { flattenGroups, parseWorkbook } from '../lib/parseExcel.js'
import { monthLabel, num } from '../lib/format.js'

function monthOptions(groups) {
  const set = new Set()
  for (let y = 2025; y <= 2027; y++) for (let m = 1; m <= 12; m++) set.add(`${y}-${String(m).padStart(2, '0')}`)
  groups.forEach((g) => set.add(g.month))
  return [...set].sort()
}

export default function Upload() {
  const { orders, role, setMonth, importRows, toast } = useApp()
  const { confirm, dialog } = useConfirm()
  const navigate = useNavigate()
  const fileRef = useRef(null)
  const [fileName, setFileName] = useState('')
  const [parsing, setParsing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [groups, setGroups] = useState(null)
  const [skipped, setSkipped] = useState([])
  const [checks, setChecks] = useState([])
  const [issues, setIssues] = useState([])
  const [warnings, setWarnings] = useState([])
  const [error, setError] = useState('')
  const [drag, setDrag] = useState(false)

  async function handleFile(file) {
    if (!file) return
    setError('')
    setGroups(null)
    setChecks([])
    setIssues([])
    setWarnings([])
    if (!/\.(xlsx|xlsm|xls)$/i.test(file.name)) return setError('Pilih file Excel (.xlsx, .xlsm, atau .xls).')
    setFileName(file.name)
    setParsing(true)
    try {
      const res = await parseWorkbook(file)
      if (!res.groups.length) setError('Kolom NO. PO BUYER, BUYER, NO. SO SAP, dan QTY tidak ditemukan di sheet mana pun.')
      setGroups(res.groups)
      setSkipped(res.skipped)
      setChecks(res.sections)
      setIssues(res.issues)
      setWarnings(res.warnings)
    } catch (e) {
      setError(`File tidak bisa dibaca: ${e.message}`)
    } finally {
      setParsing(false)
    }
  }

  const update = (id, patch) => setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, ...patch } : g)))
  const { rows, duplicates, dupList } = groups ? flattenGroups(groups) : { rows: [], duplicates: 0, dupList: [] }
  const mismatch = checks.filter((c) => c.diff)
  const noSched = rows.filter((r) => !r.sched).length
  const totalQty = rows.reduce((s, r) => s + r.qty, 0)

  // bandingkan dengan data yang sudah tersimpan (PO + SO sama)
  const diff = (() => {
    const have = new Map(orders.map((o) => [`${o.po_buyer}|${o.so_sap}`, o]))
    let fresh = 0, same = 0, changed = 0, wh = 0
    for (const r of rows) {
      const o = have.get(`${r.po}|${r.so}`)
      if (!o) fresh++
      else if (o.qty === r.qty && o.month === r.month && o.buyer === r.buyer && (!r.sched || o.sched === r.sched)) same++
      else {
        changed++
        if (o.wh_qty > 0) wh++
      }
    }
    return { fresh, same, changed, wh }
  })()

  async function save() {
    if (diff.changed > 0) {
      const ok = await confirm({
        title: 'Ada data lama yang berubah',
        message: `${num(diff.changed)} PO sudah tersimpan dengan QTY, buyer, atau bulan berbeda dan akan diperbarui${diff.wh ? ` (${num(diff.wh)} di antaranya sudah punya qty WH, qty WH tetap dipertahankan)` : ''}. ${num(diff.fresh)} PO baru ditambahkan.`,
        confirmLabel: 'Simpan',
      })
      if (!ok) return
    }
    setSaving(true)
    setError('')
    const r = await importRows(rows, fileName)
    setSaving(false)
    if (!r.ok) return setError(r.error)
    const last = rows.map((x) => x.month).sort().pop()
    if (last) setMonth(last)
    if (r.data.stored !== r.data.total) {
      setError(`Hanya ${num(r.data.stored)} dari ${num(r.data.total)} PO yang terverifikasi tersimpan. Unggah ulang atau hubungi admin.`)
      return
    }
    toast(`${num(r.data.total)} PO tersimpan dan terverifikasi (${num(r.data.inserted)} baru, ${num(r.data.updated)} diperbarui)`)
    navigate('/kaca/data')
  }

  if (!role.upload) return <NoAccess />

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Upload Excel</h1>
          <p className="muted">Ambil NO. PO BUYER, BUYER, NO. SO SAP, dan QTY dari semua sheet.</p>
        </div>
      </div>

      <div
        className={`card drop ${drag ? 'over' : ''}`}
        onDragOver={(e) => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDrag(false)
          handleFile(e.dataTransfer.files?.[0])
        }}
      >
        <UploadCloud size={32} aria-hidden="true" />
        <p>
          <strong>Tarik file Excel ke sini</strong>
          <span className="muted"> atau pilih dari perangkat</span>
        </p>
        <input ref={fileRef} type="file" accept=".xlsx,.xlsm,.xls" hidden onChange={(e) => {
            handleFile(e.target.files?.[0])
            e.target.value = '' // agar file yang sama bisa dipilih lagi
          }} />
        <button className="btn primary" onClick={() => fileRef.current?.click()} disabled={parsing || saving}>
          <FileSpreadsheet size={17} aria-hidden="true" /> Pilih file
        </button>
        {fileName && <p className="muted file-name">{fileName}</p>}
      </div>

      {error && (
        <div className="notice err" role="alert">
          <AlertTriangle size={18} aria-hidden="true" /> {error}
        </div>
      )}

      {parsing && (
        <div className="card stack" aria-busy="true" aria-label="Membaca file">
          {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={38} />)}
        </div>
      )}

      {groups && groups.length > 0 && !parsing && (
        <section className="card table-card rise">
          <div className="card-pad">
            <h2>Periksa pembagian bulan</h2>
            <p className="muted">
              File tidak mencantumkan bulan di tiap baris, jadi bulan dibaca dari judul bagian dan periode sheet. Ubah bulan atau hilangkan centang jika kurang tepat.
            </p>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pakai</th>
                  <th>Sheet</th>
                  <th>Bagian</th>
                  <th>Bulan</th>
                  <th className="r">PO</th>
                  <th className="r">QTY</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.id} className={g.include ? '' : 'dim'}>
                    <td>
                      <input type="checkbox" checked={g.include} onChange={(e) => update(g.id, { include: e.target.checked })} aria-label={`Pakai ${g.sheet} ${g.section}`} />
                    </td>
                    <td>{g.sheet}</td>
                    <td>{g.section}</td>
                    <td>
                      <select value={g.month} onChange={(e) => update(g.id, { month: e.target.value })} aria-label={`Bulan untuk ${g.sheet} ${g.section}`}>
                        {monthOptions(groups).map((m) => (
                          <option key={m} value={m}>
                            {monthLabel(m)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="r tnum">{num(g.rows.length)}</td>
                    <td className="r tnum">{num(g.qty)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="card-pad check-panel">
            <h2>Pencocokan dengan total di Excel</h2>
            {mismatch.length === 0 && issues.length === 0 ? (
              <p className="ok-line">
                <CheckCircle2 size={18} aria-hidden="true" /> Semua {num(checks.length)} bagian cocok dengan total di Excel dan tidak ada baris yang terlewat.
              </p>
            ) : (
              <p className="muted">Periksa selisih dan baris yang terlewat di bawah ini sebelum menyimpan.</p>
            )}
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Sheet</th>
                  <th>Bagian</th>
                  <th className="r">Total di Excel</th>
                  <th className="r">Terbaca</th>
                  <th className="r">PO</th>
                  <th>Hasil</th>
                </tr>
              </thead>
              <tbody>
                {checks.map((c, i) => (
                  <tr key={i} className={c.diff ? 'row-warn' : ''}>
                    <td>{c.sheet}</td>
                    <td>{c.label}</td>
                    <td className="r tnum">{c.expected == null ? <span className="muted">-</span> : num(c.expected)}</td>
                    <td className="r tnum">{num(c.actual)}</td>
                    <td className="r tnum">{num(c.count)}</td>
                    <td>
                      {c.diff == null ? (
                        <span className="muted">Tidak ada total pembanding</span>
                      ) : c.diff === 0 ? (
                        <span className="ok-text">Cocok</span>
                      ) : (
                        <span className="warn-text">Selisih {c.diff > 0 ? '+' : ''}{num(c.diff)} (total Excel {c.diff > 0 ? 'lebih kecil' : 'lebih besar'} dari jumlah barisnya)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {issues.length > 0 && (
            <>
              <div className="card-pad">
                <h2>Baris yang tidak bisa dibaca ({num(issues.length)})</h2>
                <p className="muted">Baris ini tidak ikut disimpan. Perbaiki di Excel lalu unggah ulang bila memang data PO.</p>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Sheet</th>
                      <th className="r">Baris</th>
                      <th>Isi</th>
                      <th>Alasan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {issues.map((x, i) => (
                      <tr key={i}>
                        <td>{x.sheet}</td>
                        <td className="r tnum">{x.row}</td>
                        <td className="wrap">{x.text}</td>
                        <td>{x.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {warnings.length > 0 && (
            <>
              <div className="card-pad">
                <h2>Jadwal yang tidak terbaca ({num(warnings.length)})</h2>
                <p className="muted">PO tetap disimpan, tetapi tanpa SCHEDULE ABE. PPIC bisa mengisinya di menu Edit Data.</p>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Sheet</th>
                      <th className="r">Baris</th>
                      <th>Isi</th>
                      <th>Keterangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warnings.map((x, i) => (
                      <tr key={i}>
                        <td>{x.sheet}</td>
                        <td className="r tnum">{x.row}</td>
                        <td className="wrap">{x.text}</td>
                        <td className="wrap">{x.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {dupList.length > 0 && (
            <>
              <div className="card-pad">
                <h2>PO kembar yang hanya dipakai sekali ({num(dupList.length)})</h2>
                <p className="muted">PO + SO yang sama muncul lagi di sheet lain (umumnya sisa bulan lalu). Yang dipakai adalah kemunculan pertama.</p>
              </div>
              <div className="table-wrap dup-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>NO. PO BUYER</th>
                      <th>NO. SO SAP</th>
                      <th className="r">QTY</th>
                      <th>Dilewati di</th>
                      <th>Dipakai dari</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dupList.map((d, i) => (
                      <tr key={i}>
                        <td className="tnum">{d.po}</td>
                        <td className="tnum">{d.so}</td>
                        <td className="r tnum">{num(d.qty)}</td>
                        <td>
                          {d.sheet} baris {d.row}
                        </td>
                        <td>{d.keptIn}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <div className="card-pad save-bar">
            <div>
              <p>
                <b className="tnum">{num(rows.length)}</b> PO · total QTY <b className="tnum">{num(totalQty)}</b>
              </p>
              <p className="muted">
                {num(diff.fresh)} PO baru · {num(diff.same)} sama dengan data tersimpan · {num(diff.changed)} berubah
              </p>
              <p className="muted">
                SCHEDULE ABE terbaca di {num(rows.length - noSched)} PO (memakai kolom jadwal paling kanan yang terisi){noSched > 0 ? `, ${num(noSched)} PO tanpa jadwal` : ''}.
              </p>
              {duplicates > 0 && <p className="muted">{num(duplicates)} baris kembar (PO + SO sama) hanya dipakai sekali.</p>}
              {skipped.length > 0 && <p className="muted">Sheet dilewati karena tidak ada kolom yang dicari: {skipped.join(', ')}.</p>}
              <p className="muted">PO yang sudah ada diperbarui, qty WH yang sudah diinput tetap aman.</p>
            </div>
            <button className="btn primary" onClick={save} disabled={saving || !rows.length}>
              {saving ? 'Menyimpan…' : `Simpan ${num(rows.length)} PO`}
            </button>
          </div>
        </section>
      )}
      {dialog}
    </>
  )
}
