import { sql, route, MONTH_RE } from './_db.js'

// GET /api/stats?month=YYYY-MM
export default route(async (req, res) => {
  const { month } = req.query
  if (!MONTH_RE.test(month || '')) return res.status(400).json({ error: 'Parameter month tidak valid' })

  const [totals] = await sql`
    SELECT COUNT(*)::int AS orders,
           COALESCE(SUM(qty),0)::int AS qty,
           COALESCE(SUM(LEAST(wh_qty, qty)),0)::int AS wh,
           COUNT(*) FILTER (WHERE wh_qty = qty AND qty > 0)::int AS closed,
           COUNT(*) FILTER (WHERE wh_qty > 0 AND wh_qty < qty)::int AS partial,
           COUNT(*) FILTER (WHERE wh_qty = 0)::int AS empty
    FROM orders WHERE month = ${month}`

  const buyers = await sql`
    SELECT CASE WHEN buyer = '' THEN '-' ELSE buyer END AS buyer,
           COUNT(*)::int AS orders,
           SUM(qty)::int AS qty,
           SUM(LEAST(wh_qty, qty))::int AS wh
    FROM orders WHERE month = ${month}
    GROUP BY 1 ORDER BY SUM(qty) DESC LIMIT 8`

  const recent = await sql`
    SELECT id, po_buyer, buyer, so_sap, qty, wh_qty, wh_updated_at
    FROM orders
    WHERE month = ${month} AND wh_updated_at IS NOT NULL
    ORDER BY wh_updated_at DESC LIMIT 6`

  res.status(200).json({ totals, buyers, recent })
})
