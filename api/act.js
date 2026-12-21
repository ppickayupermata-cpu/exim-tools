import { BG_COLS, brokenFields, readRinciToken, ROLES, getSql, ensureDb, verifyToken, readBody, send, fail, clip, logQ } from './_lib.js'
import { TEMPLATE_B64, TEMPLATE_NAME } from './_template.js'
import { RINCI_TEMPLATE_B64, RINCI_TEMPLATE_NAME } from './_template_rinci.js'

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ids = (a) => JSON.stringify((Array.isArray(a) ? a : []).slice(0, 5000).map(String))
const n = (v) => Number(v).toLocaleString('id-ID')
const okDate = (v) => (typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : null)
const OCOLS = "o.created_at, o.id, o.po_buyer, o.buyer, o.so_sap, o.qty, o.month, o.sheet, o.wh_qty, o.wh_updated_at, o.wh_by, to_char(o.sched, 'YYYY-MM-DD') as sched"
const num = (o) => ({ ...o, id: Number(o.id) })

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method tidak diizinkan.' })
  const user = verifyToken(req)
  if (!user) return send(res, 401, { error: 'Sesi habis. Silakan login lagi.' })
  const role = ROLES[user.role]
  const b = await readBody(req)
  const forbid = () => send(res, 403, { error: 'Akun ini tidak punya akses untuk aksi tersebut.' })

  try {
    await ensureDb()
    const db = getSql()

    switch (b.action) {
      case 'importRows': {
        if (!role.upload) return forbid()
        const input = Array.isArray(b.rows) ? b.rows : []
        if (!input.length) return send(res, 400, { error: 'Tidak ada baris untuk disimpan.' })
        if (input.length > 5000) return send(res, 400, { error: 'Maksimal 5000 baris per unggahan.' })
        const map = new Map()
        for (const r of input) {
          const po = clip(r.po, 60).trim()
          const so = clip(r.so, 60).trim()
          const qty = Math.round(Number(r.qty))
          const month = String(r.month ?? '')
          if (!po || !so || !Number.isFinite(qty) || qty < 0 || !MONTH_RE.test(month)) continue
          map.set(`${po}|${so}`, { po, so, qty, month, buyer: clip(r.buyer, 60).trim(), sheet: clip(r.sheet, 40).trim(), seq: Math.round(+r.seq) || 0, sched: okDate(r.sched) })
        }
        const list = [...map.values()]
        if (!list.length) return send(res, 400, { error: 'Semua baris tidak valid.' })
        const out = await db`
          insert into orders (po_buyer, buyer, so_sap, qty, month, sheet, seq, sched)
          select * from unnest(
            ${list.map((r) => r.po)}::text[], ${list.map((r) => r.buyer)}::text[], ${list.map((r) => r.so)}::text[],
            ${list.map((r) => r.qty)}::int[], ${list.map((r) => r.month)}::text[], ${list.map((r) => r.sheet)}::text[], ${list.map((r) => r.seq)}::int[],
            ${list.map((r) => r.sched)}::date[]
          )
          on conflict (po_buyer, so_sap) do update set
            buyer = excluded.buyer, qty = excluded.qty, month = excluded.month, sheet = excluded.sheet, seq = excluded.seq,
            sched = coalesce(excluded.sched, orders.sched), updated_at = now()
          returning (xmax = 0) as inserted`
        const inserted = out.filter((x) => x.inserted).length
        const [chk] = await db`
          select count(*)::int as n from orders o
          join unnest(${list.map((r) => r.po)}::text[], ${list.map((r) => r.so)}::text[]) as k(po, so)
            on o.po_buyer = k.po and o.so_sap = k.so`
        await logQ(db, 'upload', user.username, `${clip(b.fileName, 120) || 'file'} — ${list.length} PO (${inserted} baru, ${list.length - inserted} diperbarui)`)
        return send(res, 200, { ok: true, total: list.length, stored: chk.n, inserted, updated: list.length - inserted })
      }

      case 'setWh': {
        const id = Number(b.id)
        const mode = b.mode
        if (mode === 'set' ? !role.whEdit : !role.wh) return forbid()
        const value = Math.round(Number(b.qty))
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        if (!['add', 'set', 'full'].includes(mode)) return send(res, 400, { error: 'Mode tidak valid.' })
        if (mode === 'set' && (!Number.isFinite(value) || value < 0)) return send(res, 400, { error: 'Qty harus angka 0 atau lebih.' })
        if (mode === 'add' && (!Number.isFinite(value) || value <= 0)) return send(res, 400, { error: 'Qty tambahan harus lebih dari 0.' })

        const cap = '(o.qty - coalesce((select bg.qty - bg.s_done from broken_glass bg where bg.order_id = o.id), 0))'
        const target = mode === 'full' ? cap : mode === 'add' ? 'o.wh_qty + $2' : '$2'
        const guard = mode === 'full' ? '' : mode === 'add' ? `and o.wh_qty + $2 <= ${cap}` : `and $2 <= ${cap}`
        const rows = await db.query(
          `with old as (select id, wh_qty from orders where id = $1)
           update orders o set wh_qty = ${target}, wh_updated_at = now(), wh_by = ${mode === 'full' ? '$2' : '$3'}
           from old where o.id = old.id ${guard}
           returning ${OCOLS}, old.wh_qty as prev`,
          mode === 'full' ? [id, user.username] : [id, value, user.username],
        )
        if (rows.length) {
          const { prev, ...o } = rows[0]
          await logQ(db, 'wh', user.username, `PO ${o.po_buyer} · SO ${o.so_sap}: WH ${n(prev)} → ${n(o.wh_qty)} dari QTY ${n(o.qty)}${mode === 'full' ? ' (Full)' : mode === 'add' ? ` (tambah ${n(value)})` : ' (koreksi)'}`)
          return send(res, 200, { ok: true, order: num(o) })
        }
        const [cur] = await db.query(`select ${OCOLS}, o.qty - coalesce((select bg.qty - bg.s_done from broken_glass bg where bg.order_id = o.id), 0) as cap from orders o where o.id = $1`, [id])
        if (!cur) return send(res, 404, { error: 'Data tidak ditemukan.' })
        const { cap: capNow, ...curOrder } = cur
        return send(res, 409, { error: 'Qty WH melebihi batas.', code: 'OVER', order: num(curOrder), cap: capNow, attempted: mode === 'add' ? cur.wh_qty + value : value })
      }

      case 'getTemplate': {
        if (!role.upload) return forbid()
        if (b.kind === 'rinci') return send(res, 200, { ok: true, name: RINCI_TEMPLATE_NAME, b64: RINCI_TEMPLATE_B64 })
        return send(res, 200, { ok: true, name: TEMPLATE_NAME, b64: TEMPLATE_B64 })
      }

      case 'importRinci': {
        if (!role.upload) return forbid()
        const list = Array.isArray(b.rows) ? b.rows.slice(0, 5000) : []
        const idRe = /^\d{4,20}$/
        const clean = list
          .map((r, i) => ({
            po: clip(String(r.po ?? ''), 40).trim(),
            so: clip(String(r.so ?? ''), 40).trim(),
            kode: clip(String(r.kode ?? ''), 80).trim(),
            desk: clip(String(r.desk ?? ''), 200).trim(),
            ket: clip(String(r.ket ?? ''), 200).trim(),
            qty: r.qty === null || r.qty === undefined || r.qty === '' || !Number.isFinite(Number(r.qty)) ? null : Number(r.qty),
            unit: clip(String(r.unit ?? ''), 20).trim(),
            tebal: clip(String(r.tebal ?? ''), 20).trim(),
            lebar: clip(String(r.lebar ?? ''), 20).trim(),
            tinggi: clip(String(r.tinggi ?? ''), 20).trim(),
            nth: Math.round(Number(r.nth)) || 0,
            seq: i,
          }))
          .filter((r) => idRe.test(r.po) && idRe.test(r.so))
        if (!clean.length) return send(res, 400, { error: 'Tidak ada baris valid (NO. PO BUYER dan NO. SO SAP wajib angka).' })
        if (b.pick) {
          const col = (k) => clean.map((r) => r[k])
          const hit = await db.query(
            `with inp as (
               select * from unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[], $8::text[], $9::text[], $10::numeric[], $11::text[])
                 as t(po, so, kode, tebal, lebar, tinggi, nth, deskripsi, ket, qty, unit)
             ), cur as (
               select id, po_buyer, so_sap, kode, tebal, lebar, tinggi,
                 row_number() over (partition by po_buyer, so_sap, kode, tebal, lebar, tinggi order by seq, id) - 1 as nth
               from rinci where (po_buyer, so_sap) in (select po, so from inp)
             )
             update rinci r set deskripsi = inp.deskripsi, ket = inp.ket, qty = inp.qty, unit = inp.unit, wh_qty = least(r.wh_qty, inp.qty)
             from cur join inp on cur.po_buyer = inp.po and cur.so_sap = inp.so and cur.kode = inp.kode
               and cur.tebal = inp.tebal and cur.lebar = inp.lebar and cur.tinggi = inp.tinggi and cur.nth = inp.nth
             where r.id = cur.id
             returning r.po_buyer, r.so_sap, r.kode, r.tebal, r.lebar, r.tinggi, cur.nth::int as nth`,
            [col('po'), col('so'), col('kode'), col('tebal'), col('lebar'), col('tinggi'), col('nth'), col('desk'), col('ket'), col('qty'), col('unit')],
          )
          const key = (po, so, r) => [po, so, r.kode, r.tebal, r.lebar, r.tinggi, r.nth].join('|')
          const done = new Set(hit.map((r) => key(r.po_buyer, r.so_sap, r)))
          const missing = clean.filter((r) => !done.has(key(r.po, r.so, r))).map((r) => `${r.po} / ${r.so} / ${r.kode}`)
          if (hit.length) await logQ(db, 'upload', user.username, `Data Rinci: ${n(hit.length)} baris pilihan diperbarui (${[...new Set(hit.map((r) => r.kode))].slice(0, 5).join(', ')})`)
          return send(res, 200, { ok: true, rows: hit.length, missing: missing.slice(0, 10), missingCount: missing.length })
        }
        const keys = [...new Map(clean.map((r) => [`${r.po}|${r.so}`, r])).values()]
        const kPo = keys.map((r) => r.po)
        const kSo = keys.map((r) => r.so)
        const fixQty = (r) => {
          const q = Number(r.qty ?? 0)
          return /^(pc|pcs)\.?$/i.test(r.unit ?? '') && !Number.isInteger(q) ? Math.round(q * 1000) : q
        }
        const sig = (r) => [r.kode, r.desk ?? r.deskripsi, fixQty(r), r.tebal, r.lebar, r.tinggi].join('|')
        const oldRows = await db.query(
          `select po_buyer, so_sap, kode, deskripsi, qty::float8 as qty, unit, tebal, lebar, tinggi, wh_qty::float8 as wh_qty, wh_by from rinci
           where (po_buyer, so_sap) in (select * from unnest($1::text[], $2::text[])) order by seq, id`,
          [kPo, kSo],
        )
        const keep = new Map()
        for (const r of oldRows) {
          const k = `${r.po_buyer}|${r.so_sap}|${sig(r)}`
          if (!keep.has(k)) keep.set(k, [])
          keep.get(k).push({ wh: r.wh_qty, by: r.wh_by })
        }
        for (const r of clean) {
          const q = keep.get(`${r.po}|${r.so}|${sig(r)}`)
          const hit = q && q.shift()
          r.whq = hit ? Math.min(hit.wh, r.qty ?? hit.wh) : 0
          r.whby = hit ? hit.by : null
        }
        await db.query(
          `with del as (delete from rinci where (po_buyer, so_sap) in (select * from unnest($1::text[], $2::text[])) returning 1)
           insert into rinci (po_buyer, so_sap, seq, kode, deskripsi, ket, qty, unit, tebal, lebar, tinggi, wh_qty, wh_by)
           select * from unnest($3::text[], $4::text[], $5::int[], $6::text[], $7::text[], $8::text[], $9::numeric[], $10::text[], $11::text[], $12::text[], $13::text[], $14::numeric[], $15::text[])`,
          [
            kPo, kSo,
            clean.map((r) => r.po), clean.map((r) => r.so), clean.map((r) => r.seq), clean.map((r) => r.kode), clean.map((r) => r.desk),
            clean.map((r) => r.ket), clean.map((r) => r.qty), clean.map((r) => r.unit), clean.map((r) => r.tebal), clean.map((r) => r.lebar), clean.map((r) => r.tinggi),
            clean.map((r) => r.whq), clean.map((r) => r.whby),
          ],
        )
        const matched = await db.query('select po_buyer, so_sap from orders where (po_buyer, so_sap) in (select * from unnest($1::text[], $2::text[]))', [kPo, kSo])
        const have = new Set(matched.map((m) => `${m.po_buyer}|${m.so_sap}`))
        const unmatched = keys.filter((k) => !have.has(`${k.po}|${k.so}`)).map((k) => ({ po: k.po, so: k.so }))
        await logQ(db, 'upload', user.username, `Data Rinci: ${n(clean.length)} baris untuk ${n(keys.length)} PO${unmatched.length ? ` (${n(unmatched.length)} belum ada di Data PO)` : ''}`)
        return send(res, 200, { ok: true, rows: clean.length, groups: keys.length, matched: have.size, unmatched: unmatched.slice(0, 30), unmatchedCount: unmatched.length })
      }

      case 'getRinci': {
        const p = readRinciToken(b.t, user.username)
        if (!p) return send(res, 403, { error: 'Tautan tidak valid atau sudah kedaluwarsa. Buka lagi dari menu Data PO.' })
        const rows = await db.query(
          'select id, kode, deskripsi, ket, qty::float8 as qty, unit, tebal, lebar, tinggi, wh_qty::float8 as wh_qty from rinci where po_buyer = $1 and so_sap = $2 order by seq, id',
          [p.po, p.so],
        )
        return send(res, 200, { ok: true, po: p.po, so: p.so, rows: rows.map((r) => ({ ...r, id: Number(r.id) })) })
      }

      case 'setRinciWh': {
        const id = Number(b.id)
        const mode = b.mode
        if (!['add', 'set'].includes(mode)) return send(res, 400, { error: 'Mode tidak valid.' })
        if (mode === 'set' ? !role.whEdit : !role.wh) return forbid()
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        const value = Math.round(Number(b.qty))
        if (mode === 'add' && (!Number.isFinite(value) || value <= 0)) return send(res, 400, { error: 'Qty tambahan harus lebih dari 0.' })
        if (mode === 'set' && (!Number.isFinite(value) || value < 0)) return send(res, 400, { error: 'Qty harus angka 0 atau lebih.' })
        const sql =
          mode === 'add'
            ? `update rinci r set wh_qty = least(r.wh_qty + $3, r.qty), wh_by = $2, wh_at = now()
               from old where r.id = old.id and (r.qty is null or r.wh_qty < r.qty)`
            : `update rinci r set wh_qty = least($3, r.qty), wh_by = $2, wh_at = now()
               from old where r.id = old.id`
        const rows = await db.query(
          `with old as (select id, wh_qty from rinci where id = $1)
           ${sql}
           returning r.id, r.po_buyer, r.so_sap, r.kode, r.qty::float8 as qty, r.wh_qty::float8 as wh_qty, old.wh_qty::float8 as prev`,
          [id, user.username, value],
        )
        if (!rows.length) {
          const [cur] = await db.query('select id, wh_qty::float8 as wh_qty from rinci where id = $1', [id])
          if (!cur) return send(res, 404, { error: 'Baris tidak ditemukan.' })
          return send(res, 409, { error: 'Qty WH sudah mencapai batas.', row: { id: Number(cur.id), wh_qty: cur.wh_qty } })
        }
        const r = rows[0]
        await logQ(db, 'wh', user.username, `Data Rinci PO ${r.po_buyer} · SO ${r.so_sap} · ${r.kode}: qty WH ${mode === 'add' ? `+${n(r.wh_qty - r.prev)}` : `koreksi ${n(r.wh_qty)}`} → ${n(r.wh_qty)} dari ${n(r.qty)}`)
        return send(res, 200, { ok: true, row: { id: Number(r.id), wh_qty: r.wh_qty } })
      }

      case 'setBroken': {
        if (!role.wh) return forbid()
        const id = Number(b.id)
        const qty = Math.round(Number(b.qty))
        const date = okDate(b.date)
        const note = clip(b.note, 1000).trim()
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        if (!Number.isFinite(qty) || qty < 0) return send(res, 400, { error: 'Qty harus 0 atau lebih.' })
        if (qty > 0 && !date) return send(res, 400, { error: 'Tanggal wajib diisi.' })
        const [o] = await db.query(
          `select o.id, o.po_buyer, o.so_sap, o.qty, o.wh_qty, coalesce(bg.qty, 0) as old_total, coalesce(bg.s_vendor, 0) + coalesce(bg.s_rr, 0) + coalesce(bg.s_done, 0) as other
           from orders o left join broken_glass bg on bg.order_id = o.id where o.id = $1`,
          [id],
        )
        if (!o) return send(res, 404, { error: 'Data tidak ditemukan.' })
        const total = qty + o.other
        if (total > o.qty) return send(res, 400, { error: `Total revisi (${n(total)}) melebihi QTY PO (${n(o.qty)}).` })
        const deduct = total - o.old_total
        if (deduct > o.wh_qty) return send(res, 400, { error: `Qty revisi melebihi qty WH saat ini (${n(o.wh_qty)}). Input qty WH dulu.` })
        if (o.wh_qty - deduct > o.qty) return send(res, 400, { error: 'Perubahan ini membuat qty WH melebihi QTY PO.' })

        const upd = await db.query(
          `update orders o set wh_qty = o.wh_qty - $2, wh_updated_at = now(), wh_by = $4
           where o.id = $1 and o.wh_qty - $2 between 0 and o.qty
             and coalesce((select bg.qty from broken_glass bg where bg.order_id = o.id), 0) = $3
           returning ${OCOLS}`,
          [id, deduct, o.old_total, user.username],
        )
        if (!upd.length) return send(res, 409, { error: 'Data berubah oleh pengguna lain. Muat ulang lalu coba lagi.' })
        let bg = null
        try {
          if (total === 0) {
            await db.query('delete from broken_glass where order_id = $1', [id])
          } else {
            const rows = await db.query(
              `insert into broken_glass (order_id, qty, date, note, updated_by) values ($1,$2,$3::date,$4,$5)
               on conflict (order_id) do update set qty = $2, date = $3::date, note = $4, updated_by = $5, updated_at = now(),
                 resolved_at = case when $2 - broken_glass.s_done = 0 then broken_glass.resolved_at else null end
               returning ${BG_COLS}`,
              [id, total, date, note, user.username],
            )
            bg = rows[0]
          }
        } catch (e) {
          await db.query('update orders set wh_qty = wh_qty + $2 where id = $1', [id, deduct])
          throw e
        }
        const w = num(upd[0])
        await logQ(
          db, 'broken', user.username,
          total === 0
            ? `PO ${o.po_buyer} · SO ${o.so_sap}: data revisi dihapus → WH ${n(w.wh_qty)} dari QTY ${n(w.qty)}`
            : `PO ${o.po_buyer} · SO ${o.so_sap}: revisi di WH ${n(qty)}${date ? ` (${date})` : ''}${note ? ` · ${note}` : ''} → qty WH ${n(o.wh_qty)} → ${n(w.wh_qty)}`,
        )
        return send(res, 200, { ok: true, order: { ...w, ...brokenFields(bg) } })
      }

      case 'noteBroken': {
        if (!role.wh) return forbid()
        const id = Number(b.id)
        const stage = b.stage
        const how = b.how === 'append' ? 'append' : 'replace'
        const date = okDate(b.date)
        const text = clip(b.note, 1000).trim()
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        if (!['vendor', 'rr'].includes(stage)) return send(res, 400, { error: 'Kolom tidak valid.' })
        if (how === 'append' && !text) return send(res, 400, { error: 'Isi keterangan yang ingin ditambahkan.' })
        const tagged = how === 'append' ? `${stage === 'vendor' ? 'Vendor' : 'RR'}: ${text}` : text
        const dateCol = stage === 'vendor' ? 'v_date' : 'rr_date'
        const rows = await db.query(
          `update broken_glass set ${dateCol} = $2::date,
             note = case when $5 = 'append' then concat_ws(E'\n', nullif(note, ''), $3::text) else $3::text end,
             updated_by = $4, updated_at = now() where order_id = $1 returning ${BG_COLS}`,
          [id, date, tagged, user.username, how],
        )
        if (!rows.length) return send(res, 404, { error: 'Belum ada data revisi untuk PO ini.' })
        return send(res, 200, { ok: true, order: { id, ...brokenFields(rows[0]) } })
      }

      case 'moveBroken': {
        if (!role.wh) return forbid()
        const id = Number(b.id)
        const from = b.from
        const qty = Math.round(Number(b.qty))
        const date = okDate(b.date)
        const note = clip(b.note, 1000).trim()
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        if (!['wh', 'vendor', 'rr'].includes(from)) return send(res, 400, { error: 'Kolom asal tidak valid.' })
        if (!Number.isFinite(qty) || qty <= 0) return send(res, 400, { error: 'Qty harus lebih dari 0.' })
        if (!date) return send(res, 400, { error: 'Tanggal wajib diisi.' })
        const [o] = await db.query(
          `select o.id, o.po_buyer, o.so_sap, o.qty, o.wh_qty, bg.qty as btotal, bg.s_vendor, bg.s_rr, bg.s_done
           from orders o join broken_glass bg on bg.order_id = o.id where o.id = $1`,
          [id],
        )
        if (!o) return send(res, 404, { error: 'Belum ada data revisi untuk PO ini.' })
        const have = from === 'wh' ? o.btotal - o.s_vendor - o.s_rr - o.s_done : from === 'vendor' ? o.s_vendor : o.s_rr
        const names = { wh: 'WH', vendor: 'Vendor', rr: 'RR' }
        if (qty > have) return send(res, 400, { error: `Qty melebihi qty di kolom ${names[from]} (${n(have)}).` })

        let rows
        if (from === 'wh') {
          rows = await db.query(
            `update broken_glass set s_vendor = s_vendor + $2, v_date = $3::date, note = case when $4::text <> '' then concat_ws(E'\n', nullif(note, ''), $4::text) else note end, updated_by = $5, updated_at = now()
             where order_id = $1 and qty - s_vendor - s_rr - s_done >= $2 returning ${BG_COLS}`,
            [id, qty, date, note ? `Vendor: ${note}` : '', user.username],
          )
        } else if (from === 'vendor') {
          rows = await db.query(
            `update broken_glass set s_vendor = s_vendor - $2, s_rr = s_rr + $2, rr_date = $3::date, note = case when $4::text <> '' then concat_ws(E'\n', nullif(note, ''), $4::text) else note end, updated_by = $5, updated_at = now()
             where order_id = $1 and s_vendor >= $2 returning ${BG_COLS}`,
            [id, qty, date, note ? `RR: ${note}` : '', user.username],
          )
        } else {
          if (o.wh_qty + qty > o.qty) return send(res, 400, { error: `Qty WH ${n(o.wh_qty)} + ${n(qty)} melebihi QTY PO (${n(o.qty)}). Koreksi qty WH dulu.` })
          const upd = await db.query(
            `update orders o set wh_qty = o.wh_qty + $2, wh_updated_at = now(), wh_by = $3 where o.id = $1 and o.wh_qty + $2 <= o.qty returning ${OCOLS}`,
            [id, qty, user.username],
          )
          if (!upd.length) return send(res, 409, { error: 'Data berubah oleh pengguna lain. Muat ulang lalu coba lagi.' })
          try {
            rows = await db.query(
              `update broken_glass set s_rr = s_rr - $2, s_done = s_done + $2,
                 resolved_at = case when qty - (s_done + $2) = 0 then $3::date else null end, updated_by = $4, updated_at = now()
               where order_id = $1 and s_rr >= $2 returning ${BG_COLS}`,
              [id, qty, date, user.username],
            )
            if (!rows.length) throw new Error('stale')
          } catch (e) {
            await db.query('update orders set wh_qty = wh_qty - $2 where id = $1', [id, qty])
            if (e.message === 'stale') return send(res, 409, { error: 'Data berubah oleh pengguna lain. Muat ulang lalu coba lagi.' })
            throw e
          }
          const w = num(upd[0])
          await logQ(db, 'broken', user.username, `PO ${o.po_buyer} · SO ${o.so_sap}: revisi ${n(qty)} RR → kembali ke WH (${date}) → qty WH ${n(o.wh_qty)} → ${n(w.wh_qty)}`)
          return send(res, 200, { ok: true, order: { ...w, ...brokenFields(rows[0]) } })
        }
        if (!rows.length) return send(res, 409, { error: 'Data berubah oleh pengguna lain. Muat ulang lalu coba lagi.' })
        await logQ(db, 'broken', user.username, `PO ${o.po_buyer} · SO ${o.so_sap}: revisi ${n(qty)} ${from === 'wh' ? 'WH → Vendor' : 'Vendor → RR'} (${date})${note ? ` · ${note}` : ''}`)
        return send(res, 200, { ok: true, order: { id, ...brokenFields(rows[0]) } })
      }

      case 'updateOrder':
      case 'addOrder': {
        if (!role.edit) return forbid()
        const f = b.fields || {}
        const po = clip(f.po, 60).trim()
        const so = clip(f.so, 60).trim()
        const qty = Math.round(Number(f.qty))
        const month = String(f.month ?? '')
        const sched = f.sched === '' || f.sched == null ? null : okDate(f.sched)
        if (!po || !so) return send(res, 400, { error: 'NO. PO BUYER dan NO. SO SAP wajib diisi.' })
        if (!Number.isFinite(qty) || qty < 0) return send(res, 400, { error: 'QTY harus angka 0 atau lebih.' })
        if (!MONTH_RE.test(month)) return send(res, 400, { error: 'Bulan tidak valid.' })
        if (f.sched && !sched) return send(res, 400, { error: 'Tanggal SCHEDULE ABE tidak valid.' })
        const buyer = clip(f.buyer, 60).trim()
        try {
          if (b.action === 'addOrder') {
            const [seq] = await db`select coalesce(max(seq), 0) + 1 as s from orders where month = ${month}`
            const rows = await db.query(
              `insert into orders as o (po_buyer, buyer, so_sap, qty, month, sheet, seq, sched) values ($1,$2,$3,$4,$5,'manual',$6,$7) returning ${OCOLS}`,
              [po, buyer, so, qty, month, seq.s, sched],
            )
            await logQ(db, 'edit', user.username, `Tambah manual: PO ${po} · SO ${so} · QTY ${n(qty)} · ${month}`)
            return send(res, 200, { ok: true, order: num(rows[0]) })
          }
          const id = Number(b.id)
          if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
          const [old] = await db.query(`select ${OCOLS} from orders o where o.id = $1`, [id])
          if (!old) return send(res, 404, { error: 'Data tidak ditemukan.' })
          const rows = await db.query(
            `update orders as o set po_buyer = $2, buyer = $3, so_sap = $4, qty = $5, month = $6, sched = $7, updated_at = now() where o.id = $1 returning ${OCOLS}`,
            [id, po, buyer, so, qty, month, sched],
          )
          const nw = rows[0]
          const diff = []
          if (old.po_buyer !== nw.po_buyer) diff.push(`PO ${old.po_buyer} → ${nw.po_buyer}`)
          if (old.buyer !== nw.buyer) diff.push(`Buyer ${old.buyer || '-'} → ${nw.buyer || '-'}`)
          if (old.so_sap !== nw.so_sap) diff.push(`SO ${old.so_sap} → ${nw.so_sap}`)
          if (old.qty !== nw.qty) diff.push(`QTY ${n(old.qty)} → ${n(nw.qty)}`)
          if (old.month !== nw.month) diff.push(`Bulan ${old.month} → ${nw.month}`)
          if ((old.sched || '') !== (nw.sched || '')) diff.push(`Schedule ${old.sched || '-'} → ${nw.sched || '-'}`)
          if (diff.length) await logQ(db, 'edit', user.username, `PO ${nw.po_buyer} · SO ${nw.so_sap}: ${diff.join(', ')}`)
          return send(res, 200, { ok: true, order: num(nw) })
        } catch (e) {
          if (e?.code === '23505') return send(res, 409, { error: 'Kombinasi NO. PO BUYER + NO. SO SAP itu sudah ada di data lain.' })
          throw e
        }
      }

      case 'deleteRinci': {
        if (!role.rinciDel) return forbid()
        const mode = b.mode
        let gone = []
        if (mode === 'orders') {
          const list = ids(b.ids)
          gone = await db`delete from rinci r using orders o where r.po_buyer = o.po_buyer and r.so_sap = o.so_sap and o.id::text in (select jsonb_array_elements_text(${list}::jsonb)) returning r.po_buyer, r.so_sap`
        } else if (mode === 'month') {
          if (!MONTH_RE.test(b.month || '')) return send(res, 400, { error: 'Bulan tidak valid.' })
          gone = await db`delete from rinci r using orders o where r.po_buyer = o.po_buyer and r.so_sap = o.so_sap and o.month = ${b.month} returning r.po_buyer, r.so_sap`
        } else return send(res, 400, { error: 'Mode tidak valid.' })
        if (gone.length) {
          const pos = [...new Set(gone.map((x) => x.po_buyer))]
          await logQ(db, 'hapus', user.username, `Hapus data rinci (${mode === 'month' ? b.month : mode}): ${n(gone.length)} baris, ${n(pos.length)} PO (${pos.slice(0, 5).join(', ')}${pos.length > 5 ? ', ...' : ''})`)
        }
        return send(res, 200, { ok: true, removed: gone.length })
      }

      case 'removeOrders': {
        if (!role.remove) return forbid()
        const list = ids(b.ids)
        const gone = await db`with arc as (
            insert into revisi_arsip (po_buyer, so_sap, buyer, order_qty, month, qty, date, note, s_vendor, v_date, v_note, s_rr, rr_date, rr_note, s_done, resolved_at, deleted_by)
            select o.po_buyer, o.so_sap, o.buyer, o.qty, o.month, bg.qty, bg.date, bg.note, bg.s_vendor, bg.v_date, bg.v_note, bg.s_rr, bg.rr_date, bg.rr_note, bg.s_done, bg.resolved_at, ${user.username}
            from broken_glass bg join orders o on o.id = bg.order_id
            where o.id::text in (select jsonb_array_elements_text(${list}::jsonb))
            returning 1)
          delete from orders where id::text in (select jsonb_array_elements_text(${list}::jsonb)) returning po_buyer`
        if (gone.length) await logQ(db, 'hapus', user.username, `${clip(b.reason, 60) || 'Hapus manual'}: ${gone.length} PO (${gone.slice(0, 5).map((x) => x.po_buyer).join(', ')}${gone.length > 5 ? ', ...' : ''})`)
        return send(res, 200, { ok: true, removed: gone.length })
      }

      case 'removeMonth': {
        if (!role.remove) return forbid()
        if (!MONTH_RE.test(b.month || '')) return send(res, 400, { error: 'Bulan tidak valid.' })
        const gone = await db`with arc as (
            insert into revisi_arsip (po_buyer, so_sap, buyer, order_qty, month, qty, date, note, s_vendor, v_date, v_note, s_rr, rr_date, rr_note, s_done, resolved_at, deleted_by)
            select o.po_buyer, o.so_sap, o.buyer, o.qty, o.month, bg.qty, bg.date, bg.note, bg.s_vendor, bg.v_date, bg.v_note, bg.s_rr, bg.rr_date, bg.rr_note, bg.s_done, bg.resolved_at, ${user.username}
            from broken_glass bg join orders o on o.id = bg.order_id
            where o.month = ${b.month}
            returning 1)
          delete from orders where month = ${b.month} returning id`
        if (gone.length) await logQ(db, 'hapus', user.username, `Hapus satu bulan ${b.month}: ${gone.length} PO`)
        return send(res, 200, { ok: true, removed: gone.length })
      }

      case 'removeLogs': {
        if (!role.remove) return forbid()
        await db`delete from logs where id in (select jsonb_array_elements_text(${ids(b.ids)}::jsonb))`
        return send(res, 200, { ok: true })
      }

      default:
        return send(res, 400, { error: 'Aksi tidak dikenal.' })
    }
  } catch (e) {
    fail(res, e)
  }
}
