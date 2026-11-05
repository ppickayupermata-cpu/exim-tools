import { sql, route, MONTH_RE } from './_db.js'

// POST /api/import  { rows: [{ po, buyer, so, qty, month, sheet, seq }] }
// Baris dengan PO + SO yang sama diperbarui (qty & bulan); qty WH tidak ikut tertimpa.
export default route(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST' })
  const incoming = Array.isArray(req.body?.rows) ? req.body.rows : []
  if (!incoming.length) return res.status(400).json({ error: 'Tidak ada baris untuk disimpan' })
  if (incoming.length > 5000) return res.status(400).json({ error: 'Maksimal 5000 baris per unggahan' })

  const map = new Map()
  for (const r of incoming) {
    const po = String(r.po ?? '').trim()
    const so = String(r.so ?? '').trim()
    const qty = Math.round(Number(r.qty))
    const month = String(r.month ?? '')
    if (!po || !so || !Number.isFinite(qty) || qty < 0 || !MONTH_RE.test(month)) continue
    map.set(`${po}|${so}`, {
      po,
      so,
      qty,
      month,
      buyer: String(r.buyer ?? '').trim(),
      sheet: String(r.sheet ?? '').trim(),
      seq: Number.isFinite(+r.seq) ? Math.round(+r.seq) : 0,
    })
  }
  const list = [...map.values()]
  if (!list.length) return res.status(400).json({ error: 'Semua baris tidak valid' })

  const result = await sql`
    INSERT INTO orders (po_buyer, buyer, so_sap, qty, month, sheet, seq)
    SELECT * FROM unnest(
      ${list.map((r) => r.po)}::text[],
      ${list.map((r) => r.buyer)}::text[],
      ${list.map((r) => r.so)}::text[],
      ${list.map((r) => r.qty)}::int[],
      ${list.map((r) => r.month)}::text[],
      ${list.map((r) => r.sheet)}::text[],
      ${list.map((r) => r.seq)}::int[]
    )
    ON CONFLICT (po_buyer, so_sap) DO UPDATE SET
      buyer = EXCLUDED.buyer,
      qty = EXCLUDED.qty,
      month = EXCLUDED.month,
      sheet = EXCLUDED.sheet,
      seq = EXCLUDED.seq,
      updated_at = now()
    RETURNING (xmax = 0) AS inserted`

  const inserted = result.filter((r) => r.inserted).length
  res.status(200).json({ total: result.length, inserted, updated: result.length - inserted })
})
