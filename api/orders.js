import { sql, route, MONTH_RE } from './_db.js'

// GET /api/orders?month=YYYY-MM&q=teks&status=close|partial|empty|open&all=1
export default route(async (req, res) => {
  const { month, q = '', status = '', all = '' } = req.query
  const where = []
  const params = []
  const add = (v) => {
    params.push(v)
    return `$${params.length}`
  }

  if (!all) {
    if (!MONTH_RE.test(month || '')) return res.status(400).json({ error: 'Parameter month tidak valid' })
    where.push(`month = ${add(month)}`)
  }
  const term = String(q).trim()
  if (term) {
    const p = add(`%${term.replace(/[%_\\]/g, (m) => '\\' + m)}%`)
    where.push(`(po_buyer ILIKE ${p} OR buyer ILIKE ${p} OR so_sap ILIKE ${p})`)
  }
  if (status === 'close') where.push('(wh_qty = qty AND qty > 0)')
  else if (status === 'partial') where.push('(wh_qty > 0 AND wh_qty < qty)')
  else if (status === 'empty') where.push('wh_qty = 0')
  else if (status === 'open') where.push('NOT (wh_qty = qty AND qty > 0)')

  const text = `
    SELECT id, po_buyer, buyer, so_sap, qty, month, sheet, wh_qty, wh_updated_at
    FROM orders
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY month, seq, id
    LIMIT 1000`
  const rows = await sql.query(text, params)
  res.status(200).json({ orders: rows })
})
