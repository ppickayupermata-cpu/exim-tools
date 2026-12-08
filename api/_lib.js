// Helper server (file berawalan _ tidak dijadikan endpoint oleh Vercel)
import { neon } from '@neondatabase/serverless'
import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
import { ROLES } from '../src/config.js'

export { ROLES, randomUUID }
export class PublicError extends Error {}

// ---------- database ----------
let _sql = null
export function getSql() {
  if (_sql) return _sql
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL
  if (!url) throw new PublicError('DATABASE_URL belum diatur di server.')
  return (_sql = neon(url))
}

let ready = null
export function ensureDb() {
  if (!ready) {
    const db = getSql()
    ready = db
      .transaction([
        db`create table if not exists orders (
          id bigserial primary key,
          po_buyer text not null,
          buyer text not null default '',
          so_sap text not null,
          qty integer not null check (qty >= 0),
          month text not null,
          sheet text not null default '',
          seq integer not null default 0,
          wh_qty integer not null default 0 check (wh_qty >= 0),
          wh_updated_at timestamptz,
          wh_by text,
          sched date,
          created_at timestamptz not null default now(),
          updated_at timestamptz not null default now(),
          unique (po_buyer, so_sap)
        )`,
        db`alter table orders add column if not exists wh_by text`,
        db`alter table orders add column if not exists sched date`,
        db`alter table orders add column if not exists rev_qty integer not null default 0`,
        db`alter table orders add column if not exists rev_date date`,
        db`alter table orders add column if not exists close_qty integer not null default 0`,
        db`alter table orders add column if not exists close_date date`,
        db`create index if not exists orders_month_idx on orders (month, seq)`,
        db`create table if not exists broken_glass (
          order_id bigint primary key references orders(id) on delete cascade,
          qty integer not null check (qty > 0),
          date date,
          note text not null default '',
          updated_by text,
          updated_at timestamptz not null default now()
        )`,
        db`alter table broken_glass add column if not exists resolved_at date`,
        db`create table if not exists logs (
          id text primary key,
          at timestamptz not null default now(),
          type text,
          actor text,
          detail text
        )`,
      ])
      .catch((e) => {
        ready = null
        throw e
      })
  }
  return ready
}

export const clip = (v, n = 200) => String(v ?? '').slice(0, n)
export const logQ = (db, type, by, detail) =>
  db`insert into logs(id, type, actor, detail) values (${randomUUID()}, ${type}, ${by}, ${clip(detail, 500)})`

// ---------- http ----------
export const send = (res, code, obj) => {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(obj))
}
export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body
  let s = ''
  for await (const c of req) s += c
  try {
    return JSON.parse(s)
  } catch {
    return {}
  }
}
export function fail(res, e) {
  if (e instanceof PublicError) return send(res, 500, { error: e.message })
  console.error(e)
  send(res, 500, { error: 'Terjadi kesalahan di server.' })
}

// ---------- token login (ditandatangani HMAC, berlaku 12 jam) ----------
const secret = () => process.env.AUTH_SECRET || ''
const mac = (b) => createHmac('sha256', secret()).update(b).digest('base64url')
export const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b))
  return x.length === y.length && timingSafeEqual(x, y)
}

export function signToken(user) {
  if (!secret()) throw new PublicError('AUTH_SECRET belum diatur di server.')
  const b = Buffer.from(JSON.stringify({ username: user.username, role: user.role, exp: Date.now() + 12 * 3600e3 })).toString('base64url')
  return `${b}.${mac(b)}`
}
export function verifyToken(req) {
  const h = req.headers?.authorization || ''
  const [b, s] = (h.startsWith('Bearer ') ? h.slice(7) : '').split('.')
  if (!b || !s || !secret() || !same(s, mac(b))) return null
  try {
    const p = JSON.parse(Buffer.from(b, 'base64url').toString())
    return p.exp > Date.now() && ROLES[p.role] ? p : null
  } catch {
    return null
  }
}

// ---------- baca semua data ----------
// Data kaca pecah bisa dilihat semua role; yang boleh mengubahnya hanya role dengan hak `broken` (PPIC & Exim).
export async function loadAll() {
  const db = getSql()
  const seeBroken = true
  const [o, l, br] = await Promise.all([
    db`select id, po_buyer, buyer, so_sap, qty, month, sheet, wh_qty, wh_updated_at, wh_by, to_char(sched, 'YYYY-MM-DD') as sched, rev_qty, to_char(rev_date, 'YYYY-MM-DD') as rev_date, close_qty, to_char(close_date, 'YYYY-MM-DD') as close_date from orders order by month, seq, id`,
    seeBroken
      ? db`select id, at, type, actor, detail from logs order by at desc limit 500`
      : db`select id, at, type, actor, detail from logs where type <> 'broken' order by at desc limit 500`,
    seeBroken ? db`select order_id, qty, to_char(date, 'YYYY-MM-DD') as date, note, to_char(resolved_at, 'YYYY-MM-DD') as resolved_at from broken_glass` : Promise.resolve([]),
  ])
  const bmap = new Map(br.map((x) => [Number(x.order_id), x]))
  return {
    orders: o.map((x) => {
      const r = { ...x, id: Number(x.id) }
      if (seeBroken) {
        const b = bmap.get(r.id)
        r.broken_qty = b ? b.qty : 0
        r.broken_date = b ? b.date : null
        r.broken_note = b ? b.note : ''
        r.broken_resolved = b ? b.resolved_at : null
      }
      return r
    }),
    logs: l.map((x) => ({ id: x.id, at: x.at, type: x.type, by: x.actor, detail: x.detail })),
  }
}
