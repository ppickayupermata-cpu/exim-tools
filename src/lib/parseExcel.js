import * as XLSX from 'xlsx'

const MONTH_NAMES = [
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER',
]
// Singkatan di nama sheet / penanda kolom (Indonesia + Inggris)
const ABBR = {
  JAN: 1, FEB: 2, MAR: 3, APR: 4, MEI: 5, MAY: 5, JUN: 6, JUL: 7,
  AGU: 8, AGS: 8, AUG: 8, SEP: 9, OKT: 10, OCT: 10, NOV: 11, DES: 12, DEC: 12,
}

const norm = (v) => String(v ?? '').replace(/\s+/g, ' ').trim().toUpperCase()
const ym = (y, m) => `${y}-${String(m).padStart(2, '0')}`

// Cari semua nama bulan dalam teks, urut sesuai kemunculan. Contoh "JANUARI - FEBRUARI 2026" -> [1, 2]
function monthsIn(text) {
  const t = norm(text)
  const found = []
  for (let i = 0; i < 12; i++) {
    const idx = t.indexOf(MONTH_NAMES[i])
    if (idx >= 0) found.push([idx, i + 1])
  }
  return found.sort((a, b) => a[0] - b[0]).map((x) => x[1])
}
const yearIn = (text) => {
  const m = norm(text).match(/\b(20\d{2})\b/)
  return m ? Number(m[1]) : null
}

function abbrMonth(text) {
  const t = norm(text)
  if (t.length < 3 || t.length > 4) return null
  return ABBR[t.slice(0, 3)] ?? null
}

// Periode sheet: dari teks "PERIODE : ..." di atas header, fallback ke nama sheet
function detectPeriod(rows, headerIdx, sheetName) {
  let months = []
  let year = null
  for (let i = 0; i < headerIdx; i++) {
    const text = (rows[i] || []).map((c) => (typeof c === 'string' ? c : '')).join(' ')
    if (/PERIODE/i.test(text)) {
      months = monthsIn(text)
      year = yearIn(text)
    }
  }
  if (!months.length) {
    months = String(sheetName)
      .split(/[^A-Za-z]+/)
      .map(abbrMonth)
      .filter(Boolean)
  }
  if (!year) year = new Date().getFullYear()
  return { months: months.length ? months : [1], year }
}

const isNumLike = (v) => (typeof v === 'number' && Number.isFinite(v)) || (typeof v === 'string' && /^\d+$/.test(v.trim()))
const blank = (v) => v === null || v === undefined || String(v).trim() === ''
const idText = (v) => (typeof v === 'number' ? String(Math.trunc(v)) : String(v).replace(/\s+/g, ' ').trim())
// Nomor PO/SO: angka, atau teks yang memuat angka (mis. "4300009668 " atau "4300009668/A")
const isId = (v) => isNumLike(v) || (typeof v === 'string' && /\d/.test(v) && !monthsIn(v).length)
// QTY: angka, atau teks angka ("1632", "1.632"); selain itu null
function toQty(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v) : null
  if (typeof v !== 'string') return null
  const t = v.replace(/\s+/g, '')
  if (/^\d+$/.test(t)) return Number(t)
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ''))
  return null
}

// Tanggal -> 'YYYY-MM-DD'. Mendukung angka serial Excel, "6/11/2026", "2026-11-06", dan "5 okt" / "3 Agusts" (tahun dari periode sheet).
export function toIsoDate(v, year) {
  const pad = (x) => String(x).padStart(2, '0')
  const make = (y, m, d) => {
    const dt = new Date(Date.UTC(y, m - 1, d))
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null
  }
  if (v === null || v === undefined || v === '') return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : make(v.getFullYear(), v.getMonth() + 1, v.getDate())
  if (typeof v === 'number') {
    if (v < 20000 || v > 80000) return null
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86400000).toISOString().slice(0, 10)
  }
  const t = String(v).trim()
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return make(+m[1], +m[2], +m[3])
  m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/)
  if (m) return make(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1])
  m = t.match(/^(\d{1,2})\s*([A-Za-z]{3,})\.?\s*(\d{4})?$/)
  if (m) {
    const mon = ABBR[m[2].slice(0, 3).toUpperCase()]
    return mon ? make(m[3] ? +m[3] : year, mon, +m[1]) : null
  }
  return null
}

// Kolom yang TIDAK boleh dipakai untuk membaca jadwal/bulan: PO KACA KE ABE, PERMINTAAN KP, dan LEAD TIME.
// Satu-satunya sumber tanggal adalah kolom SCHEDULE ABE.
const isIgnoredHeader = (h) => /PO KACA|PERMINTAAN|LEAD ?TIME|\bKP\b/.test(h)
const isScheduleHeader = (h) => h.includes('SCHEDULE') && !isIgnoredHeader(h)

function findColumns(row) {
  const cols = { sched: [], ignore: new Set() }
  row.forEach((cell, i) => {
    const h = norm(cell)
    if (isIgnoredHeader(h)) cols.ignore.add(i)
    else if (h === 'NO. PO BUYER' && cols.po === undefined) cols.po = i
    else if (h === 'BUYER' && cols.buyer === undefined) cols.buyer = i
    else if (h === 'NO. SO SAP' && cols.so === undefined) cols.so = i
    else if (h === 'QTY' && cols.qty === undefined) cols.qty = i
    else if (isScheduleHeader(h)) cols.sched.push(i) // "SCHEDULE ABE", "SCHEDULE ABE 12 OKT", dst (jadwal awal lalu jadwal ulang)
  })
  return cols.po !== undefined && cols.so !== undefined && cols.qty !== undefined ? cols : null
}

// Penanda bulan kecil di kolom setelah header (mis. "DEC", "FEB") pada baris data
function rowMarker(row, cols) {
  const from = Math.max(cols.po, cols.so, cols.buyer ?? 0) + 1 // setelah kolom SO/BUYER, agar kode buyer tidak dikira bulan
  for (let i = from; i < cols.qty; i++) {
    if (cols.ignore.has(i)) continue // PO KACA KE ABE / PERMINTAAN KP tidak ikut menentukan bulan
    const m = typeof row[i] === 'string' ? abbrMonth(row[i]) : null
    if (m) return m
  }
  return null
}

/**
 * Baca workbook -> { groups, sections, issues, skipped }
 *  groups   : { id, sheet, section, month, rows[] } untuk tabel pemeriksaan bulan
 *  sections : pencocokan total tiap bagian dengan angka total di Excel
 *  issues   : baris yang tidak bisa dibaca (tidak ada yang dibuang diam-diam)
 * Aturan bulan per baris:
 *  0. Utama: bulan dari tanggal SCHEDULE ABE (kolom jadwal paling kanan yang terisi). Kolom PO KACA KE ABE / PERMINTAAN KP tidak dipakai.
 *  Bila jadwal kosong, cadangan:
 *  1. Setelah baris judul bulan (mis. "OKTOBER 2026") -> bulan itu (rentang "JANUARI - FEBRUARI" memakai penanda baris).
 *  2. Blok pembuka sebelum judul/subtotal pertama (sisa bulan lalu, penanda "DEC") -> bulan penanda, tahun sebelumnya.
 *  3. Selain itu -> bulan dari "PERIODE" sheet.
 */
export async function parseWorkbook(file) {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array' })
  const sheets = wb.SheetNames.map((name) => ({
    name,
    rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }),
  }))
  return parseSheets(sheets)
}

// Inti pembacaan (terpisah dari pembaca file supaya bisa diuji): sheets = [{ name, rows: array of array }]
export function parseSheets(sheets) {
  const groups = new Map()
  const sheetOrder = new Map(sheets.map((sh, i) => [sh.name, i]))
  const sections = []
  const issues = []
  const warnings = []
  const skipped = []
  let seq = 0

  for (const { name, rows } of sheets) {
    let headerIdx = -1
    let cols = null
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      cols = findColumns(rows[i] || [])
      if (cols) {
        headerIdx = i
        break
      }
    }
    if (!cols) {
      skipped.push(name)
      continue
    }

    const period = detectPeriod(rows, headerIdx, name)
    const periodFirst = period.months[0]
    let section = null // judul bulan aktif: { label, months, year, total, budget, consumed, parent, rec }
    let rowsSinceHeader = false
    let inOpening = true // blok pembuka (sebelum judul atau subtotal pertama)
    const newRec = (label, expected, parent = null) => {
      const rec = { sheet: name, label, expected, actual: 0, count: 0, parent }
      sections.push(rec)
      return rec
    }
    let block = newRec('Sisa bulan sebelumnya', null) // blok yang sedang dihitung totalnya
    let mainRec = null // blok utama sheet yang tidak punya judul bulan

    const push = (month, sectionLabel, row) => {
      const key = `${name}|${month}|${sectionLabel}`
      if (!groups.has(key)) groups.set(key, { id: key, sheet: name, section: sectionLabel, month, rows: [] })
      groups.get(key).rows.push(row)
    }

    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i] || []
      const po = r[cols.po]
      const so = r[cols.so]
      const qtyRaw = r[cols.qty]
      const qty = toQty(qtyRaw)
      const rowNo = i + 1

      // Judul bulan: teks bernama bulan di kolom NO atau PO, tanpa nomor SO (mis. "OKTOBER 2026")
      const headText = [r[0], po].find((v) => typeof v === 'string' && v.trim() && !isNumLike(v) && monthsIn(v).length)
      if (headText && blank(so)) {
        const text = headText.trim()
        const total = typeof qtyRaw === 'number' ? qtyRaw : null
        const fresh = { label: text, months: monthsIn(text), year: yearIn(text) || period.year, total, budget: null, consumed: 0, parent: null, rec: null }
        // Dua judul berurutan tanpa baris di antaranya (mis. "JUNI 2026 14.668" lalu "MEI 2026 5.752"):
        // judul kedua adalah sub-blok yang menghabiskan baris sebanyak totalnya, lalu kembali ke judul pertama.
        if (section && !rowsSinceHeader && total != null && section.total != null && section.total > total) {
          fresh.budget = total
          fresh.parent = section
        }
        fresh.rec = newRec(text, total, fresh.parent?.rec || null)
        section = fresh
        block = fresh.rec
        rowsSinceHeader = false
        inOpening = false
        continue
      }

      const isData = isId(po) && qty !== null && (isId(so) || blank(so))
      if (!isData) {
        const isTotalLabel = /TOTAL/i.test(String(po ?? '')) || /TOTAL/i.test(String(so ?? ''))
        if (isTotalLabel) continue // baris "GRAND TOTAL" di bagian atas: bukan data PO
        const hasId = !blank(po) || !blank(so)
        if (hasId) {
          // ada nomor PO/SO tetapi tidak bisa dibaca sebagai data: laporkan, jangan dibuang diam-diam
          issues.push({
            sheet: name,
            row: rowNo,
            text: [po, r[cols.buyer], so, qtyRaw].filter((v) => !blank(v)).join(' | '),
            reason: qty === null ? 'QTY bukan angka' : 'No. PO / SO tidak terbaca',
          })
        } else if (qty !== null && qty > 0) {
          // baris subtotal (hanya QTY): jadi total pembanding blok yang sedang dihitung
          if (block && block.expected == null) block.expected = qty
          if (inOpening) {
            inOpening = false
            block = null
          }
        }
        continue
      }

      // SCHEDULE ABE: kolom paling kanan yang terisi = jadwal terbaru (jadwal ulang menimpa jadwal lama)
      let sched = null
      let badSched = null
      for (let k = cols.sched.length - 1; k >= 0; k--) {
        const raw = r[cols.sched[k]]
        if (blank(raw)) continue
        const iso = toIsoDate(raw, period.year)
        if (iso) {
          sched = iso
          break
        }
        badSched = badSched ?? raw
      }
      if (!sched && badSched !== null) warnings.push({ sheet: name, row: rowNo, text: `${idText(po)} | jadwal: ${String(badSched).trim()}`, reason: 'Tanggal SCHEDULE ABE tidak terbaca, disimpan tanpa jadwal' })

      const marker = rowMarker(r, cols)
      let month
      let label
      if (section) {
        label = section.label
        if (section.months.length === 1) month = ym(section.year, section.months[0])
        else if (marker && section.months.includes(marker)) month = ym(section.year, marker)
        else if (marker && marker >= section.months[0]) month = ym(section.year, marker)
        else month = ym(section.year, section.months[0])
      } else if (inOpening && marker) {
        label = 'Sisa bulan sebelumnya'
        month = ym(marker > periodFirst ? period.year - 1 : period.year, marker)
      } else {
        label = `Periode ${name}`
        month = ym(period.year, periodFirst)
        if (!inOpening && !block) block = mainRec = mainRec || newRec(label, null)
      }

      // Bulan ditentukan oleh tanggal SCHEDULE ABE (kolom jadwal paling kanan yang terisi).
      // Hanya bila jadwal kosong / tidak terbaca, dipakai bulan dari judul bagian atau periode sheet.
      if (sched) month = sched.slice(0, 7)

      push(month, label, {
        sched,
        po: idText(po),
        so: blank(so) ? '-' : idText(so),
        buyer: String(r[cols.buyer] ?? '').trim(),
        qty,
        sheet: name,
        row: rowNo,
        seq: seq++,
      })
      rowsSinceHeader = true
      // hitung untuk pencocokan total (blok aktif dan induknya)
      for (let b = section ? section.rec : block; b; b = b.parent) {
        b.actual += qty
        b.count++
      }
      if (section && section.budget != null) {
        section.consumed += qty
        if (section.consumed >= section.budget) {
          section = section.parent
          block = section?.rec || null
        }
      }
    }
  }

  const list = [...groups.values()]
    .map((g) => ({ ...g, qty: g.rows.reduce((s, x) => s + x.qty, 0), include: true }))
    .sort((a, b) => a.month.localeCompare(b.month) || sheetOrder.get(a.sheet) - sheetOrder.get(b.sheet))
  const checks = sections
    .filter((x) => x.count > 0 || x.expected != null)
    .map(({ sheet, label, expected, actual, count }) => ({ sheet, label, expected, actual, count, diff: expected == null ? null : actual - expected }))
  return { groups: list, sections: checks, issues, warnings, skipped }
}

// Gabungkan grup terpilih jadi baris siap kirim. PO+SO kembar (mis. sisa bulan lalu yang muncul di setiap sheet)
// hanya dipakai sekali; daftar kembar dikembalikan agar bisa ditampilkan.
export function flattenGroups(groups) {
  const best = new Map()
  const all = []
  for (const g of groups) {
    if (!g.include) continue
    for (const r of g.rows) {
      const row = { ...r, month: g.month }
      all.push(row)
      const key = `${r.po}|${r.so}`
      const cur = best.get(key)
      // PO kembar di beberapa sheet: pakai yang jadwalnya paling baru (jadwal ulang ada di sheet belakangan); seri -> yang pertama
      if (!cur || (row.sched || '') > (cur.sched || '')) best.set(key, row)
    }
  }
  const rows = []
  const dups = []
  for (const row of all) {
    const key = `${row.po}|${row.so}`
    const keep = best.get(key)
    if (keep === row) rows.push(row)
    else dups.push({ po: row.po, so: row.so, qty: row.qty, sheet: row.sheet, row: row.row, keptIn: `${keep.sheet} baris ${keep.row}` })
  }
  rows.sort((x, y) => x.seq - y.seq)
  return { rows, duplicates: dups.length, dupList: dups }
}
