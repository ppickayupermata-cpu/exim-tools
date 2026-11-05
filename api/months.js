import { sql, route } from './_db.js'

export default route(async (req, res) => {
  const rows = await sql`
    SELECT month,
           COUNT(*)::int AS orders,
           COALESCE(SUM(qty),0)::int AS qty
    FROM orders
    GROUP BY month
    ORDER BY month`
  res.status(200).json({ months: rows })
})
