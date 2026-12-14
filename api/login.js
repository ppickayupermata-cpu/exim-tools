// Akun dibaca dari ENV "APP_USERS" (tidak ikut ke browser).
import { send, readBody, signToken, fail, same, PublicError } from './_lib.js'

// Pembatas percobaan login per IP (disimpan di memori instance; cukup untuk menahan tebak-tebakan password)
const tries = new Map()
const MAX = 8
const WINDOW = 10 * 60 * 1000

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method tidak diizinkan.' })
  try {
    let users = []
    try {
      // toleran terhadap salah tempel: tanda petik pembungkus, tanda petik "pintar" dari chat/WhatsApp, spasi/baris baru
      let raw = String(process.env.APP_USERS || '[]')
        .replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
        .replace(/[\u2018\u2019]/g, "'")
        .trim()
      if (/^'.*'$/s.test(raw)) raw = raw.slice(1, -1)
      else if (/^".*"$/s.test(raw)) {
        try {
          const inner = JSON.parse(raw) // seluruh nilai dibungkus tanda petik ganda dengan \" di dalamnya
          raw = typeof inner === 'string' ? inner : raw
        } catch {
          raw = raw.slice(1, -1)
        }
      }
      users = JSON.parse(raw)
      if (!Array.isArray(users)) throw new Error('bukan array')
    } catch (e) {
      throw new PublicError(`APP_USERS di server salah format (harus JSON satu baris berbentuk [{...},{...}]). Detail: ${String(e.message).slice(0, 120)}`)
    }
    if (!users.length) throw new PublicError('APP_USERS belum diatur di server.')
    const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim()
    const now = Date.now()
    const t = tries.get(ip)
    if (t && now - t.at < WINDOW && t.n >= MAX) return send(res, 429, { error: 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' })
    const { username = '', password = '' } = await readBody(req)
    const u = users.find((x) => same(x.username, username) && same(x.password, password))
    if (!u) {
      tries.set(ip, { n: t && now - t.at < WINDOW ? t.n + 1 : 1, at: t && now - t.at < WINDOW ? t.at : now })
      return send(res, 401, { error: 'Username atau password salah.' })
    }
    tries.delete(ip)
    send(res, 200, { username: u.username, role: u.role, token: signToken(u) })
  } catch (e) {
    fail(res, e)
  }
}
