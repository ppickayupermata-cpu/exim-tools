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
  { key: 'lebar', label: 'Lebar', num: true },
  { key: 'tinggi', label: 'Tinggi', num: true },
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

export function parseRinciRows(aoa) {
  const rows = []
  const invalid = []
  let skippedTotal = 0
  let blank = 0
  let headerRows = 0
  aoa.forEach((r, i) => {
    if (!r || r.every((v) => v === null || v === undefined || String(v).trim() === '')) {
      blank++
      return
    }
    const first = txt(r[0])
    if (/total/i.test(first)) {
      skippedTotal++
      return
    }
    const po = idStr(r[0])
    if (!isId(po)) {
      if (i < 3 && !/^\d/.test(first)) headerRows++
      else invalid.push({ row: i + 1, reason: 'NO. PO BUYER bukan angka' })
      return
    }
    const so = idStr(r[6])
    if (!isId(so)) {
      invalid.push({ row: i + 1, reason: 'NO. SO SAP kosong / bukan angka' })
      return
    }
    rows.push({
      row: i + 1,
      po,
      so,
      kode: txt(r[1]),
      desk: txt(r[2]),
      ket: txt(r[3]),
      qty: qtyOrNull(r[4], txt(r[5])),
      unit: txt(r[5]),
      tebal: txt(r[7]),
      lebar: txt(r[8]),
      tinggi: txt(r[9]),
    })
  })
  return { rows, skippedTotal, blank, headerRows, invalid }
}

export function parseRinciWorkbook(buf) {
  const wb = XLSX.read(buf, { type: 'array' })
  const aoa = []
  for (const name of wb.SheetNames) {
    aoa.push(...XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: null, blankrows: true }))
  }
  return parseRinciRows(aoa)
}
