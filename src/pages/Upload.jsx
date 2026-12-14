import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarPlus, CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import DownloadMenu from '../components/DownloadMenu.jsx'
import UploadRinci from '../components/UploadRinci.jsx'
import { Hint, NoAccess, Skeleton, useConfirm } from '../components/ui.jsx'
import { flattenGroups, parseWorkbook } from '../lib/parseExcel.js'
import { compareWithDb } from '../lib/diffRows.js'
import { exportOrdersXlsx } from '../lib/exportExcel.js'
import { fmtDate, monthLabel, num } from '../lib/format.js'

function monthOptions(groups) {
  const set = new Set()
  for (let y = 2025; y <= 2027; y++) for (let m = 1; m <= 12; m++) set.add(`${y}-${String(m).padStart(2, '0')}`)
  groups.forEach((g) => set.add(g.month))
  return [...set].sort()
}

// tampilan nilai di kolom Detail: angka dengan pemisah ribuan, bulan & tanggal dalam bahasa Indonesia
const fmt = (f) => (v) => (v === '-' || v == null ? '-' : f.f === 'qty' ? num(v) : f.f === 'month' ? monthLabel(v) : f.f === 'sched' ? fmtDate(v) : String(v))

export default function Upload() {
  const { orders, months, role, setMonth, importRows, removeOrders, toast } = useApp()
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
  const [pick, setPick] = useState({}) // pilihan manual per baris perubahan; default: baru & berubah dicentang, hilang tidak
  const [view, setView] = useState('all')

  async function handleFile(file) {
    if (!file) return
    setError('')
    setGroups(null)
    setChecks([])
    setIssues([])
    setWarnings([])
    setPick({})
    setView('all')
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

  // bandingkan dengan data yang sudah tersimpan (PO + SO sama): baru, berubah, sama, dan hilang dari Excel
  const cmp = useMemo(() => compareWithDb(rows, orders), [rows, orders])
  const knownMonths = useMemo(() => new Set(months.map((m) => m.month)), [months])
  const newMonths = useMemo(() => {
    const m = new Map()
    for (const r of rows) if (!knownMonths.has(r.month)) m.set(r.month, (m.get(r.month) || 0) + 1)
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [rows, knownMonths])
  const isOn = (kind, key) => pick[`${kind}|${key}`] ?? kind !== 'missing'
  const setOn = (kind, key, v) => setPick((p) => ({ ...p, [`${kind}|${key}`]: v }))
  const items = useMemo(
    () => [
      ...cmp.added.map((x) => ({ ...x, kind: 'added' })),
      ...cmp.changed.map((x) => ({ ...x, kind: 'changed' })),
      ...cmp.missing.map((x) => ({ ...x, kind: 'missing' })),
    ],
    [cmp],
  )
  const shown = items.filter((x) => view === 'all' || x.kind === view)
  const chosen = items.filter((x) => isOn(x.kind, x.key))
  const chosenRows = chosen.filter((x) => x.kind !== 'missing').map((x) => x.row)
  const chosenGone = chosen.filter((x) => x.kind === 'missing')
  const chosenChanged = chosen.filter((x) => x.kind === 'changed')
  const whHit = chosenChanged.filter((x) => x.order.wh_qty > 0).length
  const nothing = chosen.length === 0
  const setMany = (list, v) => setPick((p) => ({ ...p, ...Object.fromEntries(list.map((x) => [`${x.kind}|${x.key}`, v])) }))

  async function save() {
    if (chosenGone.length > 0 || chosenChanged.length > 0) {
      const parts = []
      if (chosenChanged.length) parts.push(`${num(chosenChanged.length)} PO lama akan diperbarui${whHit ? ` (${num(whHit)} sudah punya qty WH, qty WH tetap dipertahankan)` : ''}`)
      if (chosenGone.length) parts.push(`${num(chosenGone.length)} PO yang tidak ada lagi di Excel akan DIHAPUS beserta qty WH-nya`)
      if (chosenRows.length - chosenChanged.length > 0) parts.push(`${num(chosenRows.length - chosenChanged.length)} PO baru ditambahkan`)
      const ok = await confirm({
        title: 'Terapkan perubahan?',
        message: `${parts.join('. ')}.`,
        confirmLabel: 'Terapkan',
      })
      if (!ok) return
    }
    setSaving(true)
    setError('')
    let stored = null
    if (chosenRows.length) {
      const r = await importRows(chosenRows, fileName)
      if (!r.ok) {
        setSaving(false)
        return setError(r.error)
      }
      stored = r.data
    }
    if (chosenGone.length) {
      const r = await removeOrders(chosenGone.map((x) => x.order.id), 'Tidak ada di Excel terbaru')
      if (!r.ok) {
        setSaving(false)
        return setError(`PO baru/berubah sudah tersimpan, tetapi menghapus PO yang hilang gagal: ${r.error}`)
      }
    }
    setSaving(false)
    const last = chosenRows.map((x) => x.month).sort().pop()
    if (last) setMonth(last)
    if (stored && stored.stored !== stored.total) {
      setError(`Hanya ${num(stored.stored)} dari ${num(stored.total)} PO yang terverifikasi tersimpan. Unggah ulang atau hubungi admin.`)
      return
    }
    toast(`Perubahan diterapkan: ${num(stored?.inserted || 0)} PO baru, ${num(stored?.updated || 0)} diperbarui, ${num(chosenGone.length)} dihapus`)
    navigate('/kaca/data')
  }

  if (!role.upload) return <NoAccess />

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Upload Excel</h1>
          <Hint>Ambil NO. PO BUYER, BUYER, NO. SO SAP, dan QTY dari semua sheet. Upload Data Rinci ada di bagian bawah halaman.</Hint>
        </div>
        <DownloadMenu />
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
            <Hint>Bulan ditentukan dari tanggal SCHEDULE ABE (kolom jadwal paling kanan yang terisi). PO tanpa jadwal tetap ikut dan masuk bulan dari judul bagian atau periode sheet. Ubah bulan atau hilangkan centang jika kurang tepat.</Hint>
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
              <Hint>Periksa selisih dan baris yang terlewat di bawah ini sebelum menyimpan.</Hint>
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
                <Hint>Baris ini tidak ikut disimpan. Perbaiki di Excel lalu unggah ulang bila memang data PO.</Hint>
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
                <Hint>PO tetap disimpan, tetapi tanpa SCHEDULE ABE. PPIC bisa mengisinya di menu Edit Data.</Hint>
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
                <Hint>PO + SO yang sama muncul lagi di sheet lain (umumnya sisa bulan lalu). Yang dipakai adalah kemunculan dengan jadwal paling baru.</Hint>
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
          <div className="card-pad">
            <h2>Perubahan dibanding data tersimpan</h2>
            {newMonths.length > 0 && (
              <p className="notice info" role="status">
                <CalendarPlus size={18} aria-hidden="true" /> Bulan baru terdeteksi: {newMonths.map(([m, n]) => `${monthLabel(m)} (${num(n)} PO)`).join(', ')}. Tidak ada di data tersimpan, jadi akan dibuat saat diterapkan.
              </p>
            )}
            {items.length === 0 ? (
              <p className="ok-line">
                <CheckCircle2 size={18} aria-hidden="true" /> Tidak ada perubahan: semua {num(cmp.same.length)} PO sama dengan data tersimpan.
              </p>
            ) : (
              <>
                <Hint>Centang perubahan yang mau diterapkan. PO yang hilang dari Excel tidak dicentang secara bawaan.</Hint>
                <div className="chips" role="group" aria-label="Filter perubahan">
                  {[
                    ['all', `Semua (${items.length})`],
                    ['added', `Baru (${cmp.added.length})`],
                    ['changed', `Berubah (${cmp.changed.length})`],
                    ['missing', `Tidak ada di Excel (${cmp.missing.length})`],
                  ].map(([id, label]) => (
                    <button key={id} className={`chip ${view === id ? 'on' : ''}`} onClick={() => setView(id)} aria-pressed={view === id}>
                      {label}
                    </button>
                  ))}
                  <button className="chip" onClick={() => setMany(shown, true)}>Centang semua</button>
                  <button className="chip" onClick={() => setMany(shown, false)}>Kosongkan</button>
                </div>
              </>
            )}
          </div>
          {items.length > 0 && (
            <div className="table-wrap dup-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Terapkan</th>
                    <th>Jenis</th>
                    <th>NO. PO BUYER</th>
                    <th>NO. SO SAP</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((x) => {
                    const po = x.row?.po ?? x.order.po_buyer
                    const so = x.row?.so ?? x.order.so_sap
                    return (
                      <tr key={`${x.kind}|${x.key}`} className={isOn(x.kind, x.key) ? '' : 'dim'}>
                        <td>
                          <input type="checkbox" checked={isOn(x.kind, x.key)} onChange={(e) => setOn(x.kind, x.key, e.target.checked)} aria-label={`Terapkan perubahan PO ${po}`} />
                        </td>
                        <td>
                          <span className={`tag ${x.kind}`}>{x.kind === 'added' ? 'Baru' : x.kind === 'changed' ? 'Berubah' : 'Hilang'}</span>
                        </td>
                        <td className="tnum">{po}</td>
                        <td className="tnum">{so}</td>
                        <td className="wrap">
                          {x.kind === 'added' && `${x.row.buyer || '-'} · QTY ${num(x.row.qty)} · ${monthLabel(x.row.month)}${x.row.sched ? ` · ${fmtDate(x.row.sched)}` : ''}`}
                          {x.kind === 'changed' && (
                            <>
                              {x.fields.map((f) => (
                                <span key={f.f} className="chg">
                                  <b>{f.label}</b> <s>{fmt(f)(f.from)}</s> → {fmt(f)(f.to)}
                                </span>
                              ))}
                              {x.fields.some((f) => f.f === 'qty' && f.to < x.order.wh_qty) && <span className="chg warn-text">QTY baru lebih kecil dari WH ({num(x.order.wh_qty)})</span>}
                            </>
                          )}
                          {x.kind === 'missing' && `${x.order.buyer || '-'} · QTY ${num(x.order.qty)} · ${monthLabel(x.order.month)}${x.order.wh_qty ? ` · WH ${num(x.order.wh_qty)} ikut terhapus` : ''}`}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="card-pad save-bar">
            <div>
              <p>
                <b className="tnum">{num(rows.length)}</b> PO · total QTY <b className="tnum">{num(totalQty)}</b>
              </p>
              <p className="muted">
                {num(cmp.added.length)} PO baru · {num(cmp.changed.length)} berubah · {num(cmp.same.length)} sama dengan data tersimpan · {num(cmp.missing.length)} tidak ada di Excel
              </p>
              <p className="muted">SCHEDULE ABE terbaca di {num(rows.length - noSched)} PO{noSched > 0 ? `, ${num(noSched)} PO tanpa jadwal (tetap ikut)` : ''}.</p>
              {duplicates > 0 && <p className="muted">{num(duplicates)} baris kembar (PO + SO sama) hanya dipakai sekali (jadwal paling baru).</p>}
              {skipped.length > 0 && <p className="muted">Sheet dilewati karena tidak ada kolom yang dicari: {skipped.join(', ')}.</p>}
              <Hint>Hanya perubahan yang dicentang yang diterapkan. Qty WH yang sudah diinput tetap aman.</Hint>
            </div>
            <div className="save-actions">
              <button className="btn ghost" onClick={() => exportOrdersXlsx(rows, `filtered-${fileName.replace(/\.[^.]+$/, '')}.xlsx`)} disabled={!rows.length}>
                <Download size={17} aria-hidden="true" /> Unduh Excel hasil filter
              </button>
              <button className="btn primary" onClick={save} disabled={saving || nothing}>
                {saving ? 'Menyimpan…' : nothing ? 'Tidak ada perubahan dipilih' : `Terapkan ${num(chosen.length)} perubahan`}
              </button>
            </div>
          </div>
        </section>
      )}
      <UploadRinci />
      {dialog}
    </>
  )
}
