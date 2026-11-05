import { sql, route } from './_db.js'

const COLS = 'id, po_buyer, buyer, so_sap, qty, month, wh_qty, wh_updated_at'

// POST /api/wh  { id, mode: 'add' | 'set' | 'full', qty }
//  add  : tambah ke qty WH yang sudah ada
//  set  : ganti total qty WH (dipakai saat Edit)
//  full : samakan WH dengan QTY -> status close (tombol Full dan Sesuaikan)
// Jika hasil melebihi QTY, server membalas 409 { code: 'OVER', order, attempted }.
export default route(async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Gunakan POST' })
  const id = Number(req.body?.id)
  const mode = req.body?.mode
  const value = Math.round(Number(req.body?.qty))
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'id tidak valid' })
  if (!['add', 'set', 'full'].includes(mode)) return res.status(400).json({ error: 'mode tidak valid' })
  if (mode !== 'full' && (!Number.isFinite(value) || value < 0))
    return res.status(400).json({ error: 'Qty harus angka 0 atau lebih' })

  let rows
  if (mode === 'full') {
    rows = await sql.query(
      `UPDATE orders SET wh_qty = qty, wh_updated_at = now() WHERE id = $1 RETURNING ${COLS}`,
      [id],
    )
  } else if (mode === 'set') {
    rows = await sql.query(
      `UPDATE orders SET wh_qty = $2, wh_updated_at = now() WHERE id = $1 AND $2 <= qty RETURNING ${COLS}`,
      [id, value],
    )
  } else {
    rows = await sql.query(
      `UPDATE orders SET wh_qty = wh_qty + $2, wh_updated_at = now()
       WHERE id = $1 AND wh_qty + $2 <= qty RETURNING ${COLS}`,
      [id, value],
    )
  }

  if (rows.length) return res.status(200).json({ order: rows[0] })

  const [current] = await sql.query(`SELECT ${COLS} FROM orders WHERE id = $1`, [id])
  if (!current) return res.status(404).json({ error: 'Data tidak ditemukan' })
  const attempted = mode === 'add' ? current.wh_qty + value : value
  return res.status(409).json({ code: 'OVER', order: current, attempted })
})
