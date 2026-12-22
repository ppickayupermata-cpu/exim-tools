import * as XLSX from 'xlsx'

export const RINCI_COLUMNS = [
  { key: 'po', label: 'No. PO Buyer' },
  { key: 'so', label: 'No. SO SAP' },
  { key: 'kode', label: 'Kode Material' },
  { key: 'desk', label: 'Deskripsi' },
  { key: 'ket', label: 'Keterangan Buyer' },
  { key: 'qty', label: 'Qty', num: true },
  { key: 'unit', label: 'Satuan' },
  { key: 'tebal', label: 'Tebal', num: true },
  { key: 'lebar', label: 'Tinggi', num: true },
  { key: 'tinggi', label: 'Panjang', num: true },
]

const txt = (v) => (v === null || v === undefined ? '' : String(v).trim())
function idStr(v) {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? String(Math.round(v)) : ''
  return String(v).trim().replace(/\.0+$/, '')
}
const isId = (s) => /^\d{4,20}$/.test(s)
const numOrNull = (v) => {
  if (v === null || v === undefined || v === '') return null
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

const isPiece = (unit) => /^(pc|pcs)\.?$/i.test(unit)
const qtyOrNull = (v, unit) => {
  if (!isPiece(unit)) return numOrNull(v)
  if (typeof v === 'string') {
    const s = v.replace(/\s/g, '')
    if (/^\d{1,3}(\.\d{3})+(,0+)?$/.test(s)) return Number(s.split(',')[0].replace(/\./g, ''))
    if (/^\d{1,3}(,\d{3})+(\.0+)?$/.test(s)) return Number(s.split('.')[0].replace(/,/g, ''))
  }
  const n = numOrNull(v)
  if (n === null || Number.isInteger(n)) return n
  const k = n * 1000
  return Math.abs(k - Math.round(k)) < 1e-6 ? Math.round(k) : n
}

const DEFAULT_COLS = { po: 0, kode: 1, desk: 2, ket: 3, qty: 4, unit: 5, so: 6, tebal: 7, lebar: 8, tinggi: 9 }
const HEADERS = {
  po: ['purchasingdocument'],
  kode: ['code'],
  desk: ['descriptionsap'],
  ket: ['decriptionsj', 'descriptionsj'],
  qty: ['orderquantity', 'qtypo', 'quantity'],
  unit: ['uom'],
  so: ['reqtrackingnumber'],
  tebal: ['tebal'],
  lebar: ['tinggi'],
  tinggi: ['panjang'],
}
const norm = (v) => txt(v).toLowerCase().replace(/[^a-z0-9]/g, '')

function findHeader(aoa) {
  for (let i = 0; i < Math.min(aoa.length, 10); i++) {
    const cells = (aoa[i] || []).map(norm)
    if (!cells.includes('purchasingdocument')) continue
    const cols = {}
    for (const [key, names] of Object.entries(HEADERS)) {
      const at = cells.findIndex((c) => names.includes(c))
      if (at >= 0) cols[key] = at
    }
    if (['po', 'so', 'kode', 'qty'].every((k) => k in cols)) return { index: i, cols: { ...DEFAULT_COLS, ...cols } }
  }
  return null
}

export function parseRinciRows(aoa, cols = DEFAULT_COLS, offset = 0, sheet = '', from = 0) {
  const rows = []
  const invalid = []
  let skippedTotal = 0
  let blank = 0
  let headerRows = 0
  aoa.forEach((r, i) => {
    if (i < from) return
    if (!r || r.every((v) => v === null || v === undefined || String(v).trim() === '')) {
      blank++
      return
    }
    const first = txt(r[cols.po])
    if (/total/i.test(first)) {
      skippedTotal++
      return
    }
    const po = idStr(r[cols.po])
    if (!isId(po)) {
      if (!from && i < 3 && !/^\d/.test(first)) headerRows++
      else if (!first) blank++
      else invalid.push({ row: sheet ? `${sheet} ${i + 1}` : i + 1, reason: 'NO. PO BUYER bukan angka' })
      return
    }
    const so = idStr(r[cols.so])
    if (!isId(so)) {
      invalid.push({ row: sheet ? `${sheet} ${i + 1}` : i + 1, reason: 'NO. SO SAP kosong / bukan angka' })
      return
    }
    rows.push({
      row: offset + i + 1,
      po,
      so,
      kode: txt(r[cols.kode]),
      desk: txt(r[cols.desk]),
      ket: txt(r[cols.ket]),
      qty: qtyOrNull(r[cols.qty], txt(r[cols.unit])),
      unit: txt(r[cols.unit]),
      tebal: txt(r[cols.tebal]),
      lebar: txt(r[cols.lebar]),
      tinggi: txt(r[cols.tinggi]),
    })
  })
  return { rows, skippedTotal, blank, headerRows, invalid }
}

export function parseRinciWorkbook(buf) {
  const wb = XLSX.read(buf, { type: 'array' })
  const total = { rows: [], skippedTotal: 0, blank: 0, headerRows: 0, invalid: [] }
  let offset = 0
  for (const name of wb.SheetNames) {
    const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true })
    const head = findHeader(aoa)
    const res = head
      ? parseRinciRows(aoa, head.cols, offset, name, head.index + 1)
      : parseRinciRows(aoa, DEFAULT_COLS, offset, wb.SheetNames.length > 1 ? name : '')
    total.rows.push(...res.rows)
    total.invalid.push(...res.invalid)
    total.skippedTotal += res.skippedTotal
    total.blank += res.blank
    total.headerRows += res.headerRows + (head ? 1 : 0)
    offset += aoa.length
  }
  return total
}
