import { ROLES, verifyToken, send, fail, ensureDb, loadAll } from './_lib.js'

// Semua user yang login membaca data yang sama dari database.
export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'Method tidak diizinkan.' })
  const user = verifyToken(req)
  if (!user) return send(res, 401, { error: 'Sesi habis. Silakan login lagi.' })
  try {
    await ensureDb()
    send(res, 200, await loadAll(ROLES[user.role]))
  } catch (e) {
    fail(res, e)
  }
}
