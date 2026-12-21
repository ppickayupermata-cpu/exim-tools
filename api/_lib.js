// Helper server (file berawalan _ tidak dijadikan endpoint oleh Vercel)
import { neon } from '@neondatabase/serverless'
import { createHash, createCipheriv, createDecipheriv, randomBytes, createHmac, timingSafeEqual, randomUUID } from 'node:crypto'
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
        db`create table if not exists rinci (
          id bigserial primary key,
          po_buyer text not null,
          so_sap text not null,
          seq integer not null default 0,
          kode text not null default '',
          deskripsi text not null default '',
          ket text not null default '',
          qty numeric,
          unit text not null default '',
          tebal text not null default '',
          lebar text not null default '',
          tinggi text not null default '',
          created_at timestamptz not null default now()
        )`,
        db`create index if not exists rinci_key_idx on rinci (po_buyer, so_sap, seq)`,
        db`alter table rinci add column if not exists wh_qty numeric not null default 0`,
        db`alter table rinci add column if not exists wh_by text`,
        db`alter table rinci add column if not exists wh_at timestamptz`,
        db`create table if not exists broken_glass (
          order_id bigint primary key references orders(id) on delete cascade,
          qty integer not null check (qty > 0),
          date date,
          note text not null default '',
          updated_by text,
          updated_at timestamptz not null default now()
        )`,
        db`alter table broken_glass add column if not exists resolved_at date`,
        // arsip Return Revisi: salinan data revisi saat PO dihapus (backup), tetap tampil di Monitoring Return Revisi
        db`create table if not exists revisi_arsip (
          id bigserial primary key,
          po_buyer text not null,
          so_sap text not null,
          buyer text not null default '',
          order_qty integer not null default 0,
          month text not null,
          qty integer not null,
          date date,
          note text not null default '',
          s_vendor integer not null default 0,
          v_date date,
          v_note text not null default '',
          s_rr integer not null default 0,
          rr_date date,
          rr_note text not null default '',
          s_done integer not null default 0,
          resolved_at date,
          deleted_by text,
          deleted_at timestamptz not null default now()
        )`,
        db`create index if not exists revisi_arsip_month_idx on revisi_arsip (month)`,
        db`alter table broken_glass add column if not exists s_vendor integer not null default 0`,
        db`alter table broken_glass add column if not exists v_date date`,
        db`alter table broken_glass add column if not exists v_note text not null default ''`,
        db`alter table broken_glass add column if not exists s_rr integer not null default 0`,
        db`alter table broken_glass add column if not exists rr_date date`,
        db`alter table broken_glass add column if not exists rr_note text not null default ''`,
        db`alter table broken_glass add column if not exists s_done integer not null default 0`,
        // data lama: revisi yang sudah "teratasi" = sudah kembali ke WH (qty WH sudah dipulihkan saat itu)
        db`update broken_glass set s_done = qty where resolved_at is not null and s_done = 0 and s_vendor = 0 and s_rr = 0`,
        // keterangan Vendor/RR yang dulu terpisah digabung ke satu keterangan bersama
        db`update broken_glass set note = concat_ws(E'\n', nullif(note, ''), case when v_note <> '' then 'Vendor: ' || v_note end, case when rr_note <> '' then 'RR: ' || rr_note end), v_note = '', rr_note = '' where v_note <> '' or rr_note <> ''`,
        db`update revisi_arsip set note = concat_ws(E'\n', nullif(note, ''), case when v_note <> '' then 'Vendor: ' || v_note end, case when rr_note <> '' then 'RR: ' || rr_note end), v_note = '', rr_note = '' where v_note <> '' or rr_note <> ''`,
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
// Kolom tabel broken_glass (return revisi: WH -> Vendor -> RR -> kembali ke QTY WH).
// qty = total revisi; posisi di WH = qty - s_vendor - s_rr - s_done.
export const BG_COLS = "qty, to_char(date, 'YYYY-MM-DD') as date, note, s_vendor, to_char(v_date, 'YYYY-MM-DD') as v_date, v_note, s_rr, to_char(rr_date, 'YYYY-MM-DD') as rr_date, rr_note, s_done, to_char(resolved_at, 'YYYY-MM-DD') as resolved_at"
export function brokenFields(b) {
  if (!b) {
    return { broken_qty: 0, broken_wh: 0, broken_date: null, broken_note: '', broken_vendor: 0, broken_vendor_date: null, broken_vendor_note: '', broken_rr: 0, broken_rr_date: null, broken_rr_note: '', broken_done: 0, broken_resolved: null }
  }
  return {
    broken_qty: b.qty,
    broken_wh: b.qty - b.s_vendor - b.s_rr - b.s_done,
    broken_date: b.date,
    broken_note: b.note,
    broken_vendor: b.s_vendor,
    broken_vendor_date: b.v_date,
    broken_vendor_note: b.note, // satu keterangan bersama untuk WH, Vendor, dan RR
    broken_rr: b.s_rr,
    broken_rr_date: b.rr_date,
    broken_rr_note: b.note,
    broken_done: b.s_done,
    broken_resolved: b.resolved_at,
  }
}

// ---- Tautan Data Rinci terenkripsi (AES-256-GCM): URL tidak memuat nomor PO/SO apa adanya, tidak bisa diubah/ditebak,
// terikat ke username yang membuatnya, dan kedaluwarsa 24 jam. Kunci diturunkan dari AUTH_SECRET.
const RINCI_TTL = 24 * 60 * 60 * 1000
const rinciKey = () => createHash('sha256').update(`${process.env.AUTH_SECRET || ''}:rinci-link:v1`).digest()
export function makeRinciToken(po, so, username) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', rinciKey(), iv)
  const enc = Buffer.concat([c.update(JSON.stringify({ po, so, u: username, exp: Date.now() + RINCI_TTL }), 'utf8'), c.final()])
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url')
}
export function readRinciToken(token, username) {
  try {
    const raw = Buffer.from(String(token || ''), 'base64url')
    if (raw.length < 30) return null
    const d = createDecipheriv('aes-256-gcm', rinciKey(), raw.subarray(0, 12))
    d.setAuthTag(raw.subarray(12, 28))
    const p = JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8'))
    return p.u === username && p.exp > Date.now() && p.po && p.so ? p : null
  } catch {
    return null
  }
}

// Data revisi (kaca pecah) bisa dilihat semua role; yang boleh mengubahnya hanya Warehouse.
export async function loadAll(username) {
  const db = getSql()
  const seeBroken = true
  const [o, l, br, arc] = await Promise.all([
    db`select id, po_buyer, buyer, so_sap, qty, month, sheet, wh_qty, wh_updated_at, wh_by, to_char(sched, 'YYYY-MM-DD') as sched, created_at, (select count(*) from rinci r where r.po_buyer = orders.po_buyer and r.so_sap = orders.so_sap)::int as rinci_count from orders order by month, seq, id`,
    seeBroken
      ? db`select id, at, type, actor, detail from logs order by at desc limit 500`
      : db`select id, at, type, actor, detail from logs where type <> 'broken' order by at desc limit 500`,
    seeBroken ? db.query(`select order_id, ${BG_COLS} from broken_glass`) : Promise.resolve([]),
    db.query(`select id, po_buyer, so_sap, buyer, order_qty, month, deleted_by, to_char(deleted_at, 'YYYY-MM-DD') as deleted_date, ${BG_COLS} from revisi_arsip order by deleted_at desc, id desc limit 2000`),
  ])
  const bmap = new Map(br.map((x) => [Number(x.order_id), x]))
  return {
    orders: o.map((x) => {
      const r = { ...x, id: Number(x.id) }
      if (seeBroken) Object.assign(r, brokenFields(bmap.get(r.id)))
      if (username && r.rinci_count > 0) r.rinci_token = makeRinciToken(r.po_buyer, r.so_sap, username)
      return r
    }),
    logs: l.map((x) => ({ id: x.id, at: x.at, type: x.type, by: x.actor, detail: x.detail })),
    // revisi dari PO yang sudah dihapus (arsip/backup), bentuknya mirip order agar mudah ditampilkan
    archive: arc.map((a) => ({
      id: `a${a.id}`,
      archived: true,
      po_buyer: a.po_buyer,
      so_sap: a.so_sap,
      buyer: a.buyer,
      qty: a.order_qty,
      wh_qty: 0,
      month: a.month,
      deleted_by: a.deleted_by,
      deleted_date: a.deleted_date,
      ...brokenFields(a),
    })),
  }
}
