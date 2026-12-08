import { ROLES, getSql, ensureDb, verifyToken, readBody, send, fail, clip, logQ } from './_lib.js'
import { TEMPLATE_B64, TEMPLATE_NAME } from './_template.js'

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const ids = (a) => JSON.stringify((Array.isArray(a) ? a : []).slice(0, 5000).map(String))
const n = (v) => Number(v).toLocaleString('id-ID')
const okDate = (v) => (typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v)) ? v : null)
const OCOLS = "o.id, o.po_buyer, o.buyer, o.so_sap, o.qty, o.month, o.sheet, o.wh_qty, o.wh_updated_at, o.wh_by, to_char(o.sched, 'YYYY-MM-DD') as sched, o.rev_qty, to_char(o.rev_date, 'YYYY-MM-DD') as rev_date, o.close_qty, to_char(o.close_date, 'YYYY-MM-DD') as close_date"
const num = (o) => ({ ...o, id: Number(o.id) })

// Semua perubahan data lewat sini; hak akses dicek di server berdasarkan token login.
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
      case 'importRows': { // upload Excel (PPIC). PO+SO sama diperbarui, qty WH tidak tertimpa.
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
        // verifikasi: semua PO+SO yang dikirim harus benar-benar ada di database
        const [chk] = await db`
          select count(*)::int as n from orders o
          join unnest(${list.map((r) => r.po)}::text[], ${list.map((r) => r.so)}::text[]) as k(po, so)
            on o.po_buyer = k.po and o.so_sap = k.so`
        await logQ(db, 'upload', user.username, `${clip(b.fileName, 120) || 'file'} — ${list.length} PO (${inserted} baru, ${list.length - inserted} diperbarui)`)
        return send(res, 200, { ok: true, total: list.length, stored: chk.n, inserted, updated: list.length - inserted })
      }

      case 'setWh': { // input qty warehouse. mode: add (tambah ke WH) | set (koreksi total WH) | full (samakan dengan QTY)
        const id = Number(b.id)
        const mode = b.mode
        if (mode === 'set' ? !role.whEdit : !role.wh) return forbid() // Edit total = PPIC/Exim; Tambah & Full = Warehouse
        const value = Math.round(Number(b.qty))
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        if (!['add', 'set', 'full'].includes(mode)) return send(res, 400, { error: 'Mode tidak valid.' })
        if (mode === 'set' && (!Number.isFinite(value) || value < 0)) return send(res, 400, { error: 'Qty harus angka 0 atau lebih.' })
        if (mode === 'add' && (!Number.isFinite(value) || value <= 0)) return send(res, 400, { error: 'Qty tambahan harus lebih dari 0.' })

        const target = mode === 'full' ? 'o.qty' : mode === 'add' ? 'o.wh_qty + $2' : '$2'
        const guard = mode === 'full' ? '' : mode === 'add' ? 'and o.wh_qty + $2 <= o.qty' : 'and $2 <= o.qty'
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
        const [cur] = await db.query(`select ${OCOLS} from orders o where o.id = $1`, [id])
        if (!cur) return send(res, 404, { error: 'Data tidak ditemukan.' })
        return send(res, 409, { error: 'Qty WH melebihi QTY.', code: 'OVER', order: num(cur), attempted: mode === 'add' ? cur.wh_qty + value : value })
      }

      case 'setRevision': { // Warehouse: revisi (WH berkurang) atau close revisi (WH bertambah kembali)
        if (!role.wh) return forbid()
        const id = Number(b.id)
        const kind = b.kind
        const qty = Math.round(Number(b.qty))
        const date = okDate(b.date)
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        if (!['revisi', 'close'].includes(kind)) return send(res, 400, { error: 'Jenis tidak valid.' })
        if (!Number.isFinite(qty) || qty <= 0) return send(res, 400, { error: 'Qty harus lebih dari 0.' })
        if (!date) return send(res, 400, { error: 'Tanggal wajib diisi.' })

        const rows = kind === 'revisi'
          ? await db.query(
              `update orders o set wh_qty = o.wh_qty - $2, rev_qty = o.rev_qty + $2, rev_date = $3, wh_updated_at = now(), wh_by = $4
               where o.id = $1 and o.wh_qty >= $2 returning ${OCOLS}`,
              [id, qty, date, user.username],
            )
          : await db.query(
              `update orders o set wh_qty = o.wh_qty + $2, close_qty = o.close_qty + $2, close_date = $3, wh_updated_at = now(), wh_by = $4
               where o.id = $1 and $2 <= o.rev_qty - o.close_qty and o.wh_qty + $2 <= o.qty returning ${OCOLS}`,
              [id, qty, date, user.username],
            )
        if (rows.length) {
          const o = rows[0]
          await logQ(db, 'wh', user.username, `PO ${o.po_buyer} · SO ${o.so_sap}: ${kind === 'revisi' ? 'Revisi' : 'Close revisi'} ${n(qty)} (${date}) → WH ${n(o.wh_qty)} dari QTY ${n(o.qty)}`)
          return send(res, 200, { ok: true, order: num(o) })
        }
        const [cur] = await db.query(`select ${OCOLS} from orders o where o.id = $1`, [id])
        if (!cur) return send(res, 404, { error: 'Data tidak ditemukan.' })
        const sisa = cur.rev_qty - cur.close_qty
        return send(res, 409, {
          order: num(cur),
          error: kind === 'revisi' ? `Qty revisi melebihi qty WH saat ini (${n(cur.wh_qty)}).` : sisa <= 0 ? 'Tidak ada revisi yang menunggu di-close.' : `Qty close melebihi sisa revisi (${n(sisa)}).`,
        })
      }

      case 'getTemplate': { // unduh template upload asli (hanya user yang boleh upload)
        if (!role.upload) return forbid()
        return send(res, 200, { ok: true, name: TEMPLATE_NAME, b64: TEMPLATE_B64 })
      }

      case 'setBroken': { // Warehouse: data kaca pecah per PO. Qty pecah mengurangi qty WH (sisa bertambah). Qty 0 = hapus data.
        if (!role.wh) return forbid()
        const id = Number(b.id)
        const qty = Math.round(Number(b.qty))
        const date = okDate(b.date)
        const note = clip(b.note, 200).trim()
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        if (!Number.isFinite(qty) || qty < 0) return send(res, 400, { error: 'Qty harus 0 atau lebih.' })
        if (qty > 0 && !date) return send(res, 400, { error: 'Tanggal wajib diisi.' })
        const [o] = await db.query(
          'select o.id, o.po_buyer, o.so_sap, o.qty, o.wh_qty, coalesce(bg.qty, 0) as old_broken from orders o left join broken_glass bg on bg.order_id = o.id where o.id = $1',
          [id],
        )
        if (!o) return send(res, 404, { error: 'Data tidak ditemukan.' })
        if (qty > o.qty) return send(res, 400, { error: `Qty kaca pecah melebihi QTY PO (${n(o.qty)}).` })
        const delta = qty - o.old_broken // >0: WH berkurang, <0: WH dikembalikan
        if (delta > o.wh_qty) return send(res, 400, { error: `Qty kaca pecah melebihi qty WH saat ini (${n(o.wh_qty)}). Input qty WH dulu.` })
        if (o.wh_qty - delta > o.qty) return send(res, 400, { error: 'Perubahan ini membuat qty WH melebihi QTY PO.' })

        // 1) sesuaikan qty WH (dijaga: hanya jika data kaca pecah belum berubah sejak dibaca)
        const upd = await db.query(
          `update orders o set wh_qty = o.wh_qty - $2, wh_updated_at = now(), wh_by = $4
           where o.id = $1 and o.wh_qty - $2 between 0 and o.qty
             and coalesce((select bg.qty from broken_glass bg where bg.order_id = o.id), 0) = $3
           returning ${OCOLS}`,
          [id, delta, o.old_broken, user.username],
        )
        if (!upd.length) return send(res, 409, { error: 'Data berubah oleh pengguna lain. Muat ulang lalu coba lagi.' })
        // 2) simpan / hapus data kaca pecah
        let resolved = null
        try {
          if (qty === 0) {
            await db.query('delete from broken_glass where order_id = $1', [id])
          } else {
            const [saved] = await db.query(
              `insert into broken_glass (order_id, qty, date, note, updated_by) values ($1,$2,$3,$4,$5)
               on conflict (order_id) do update set qty = $2, date = $3, note = $4, updated_by = $5, updated_at = now(),
                 resolved_at = case when broken_glass.qty = $2 then broken_glass.resolved_at else null end
               returning to_char(resolved_at, 'YYYY-MM-DD') as resolved_at`,
              [id, qty, date, note, user.username],
            )
            resolved = saved?.resolved_at || null
          }
        } catch (e) {
          await db.query('update orders set wh_qty = wh_qty + $2 where id = $1', [id, delta]) // batalkan penyesuaian WH
          throw e
        }
        const w = num(upd[0])
        await logQ(
          db, 'broken', user.username,
          qty === 0
            ? `PO ${o.po_buyer} · SO ${o.so_sap}: data kaca pecah dihapus → WH ${n(w.wh_qty)} dari QTY ${n(w.qty)}`
            : `PO ${o.po_buyer} · SO ${o.so_sap}: kaca pecah ${n(qty)} (${date})${note ? ` · ${note}` : ''} → WH ${n(o.wh_qty)} → ${n(w.wh_qty)}`,
        )
        return send(res, 200, {
          ok: true,
          order: { ...w, broken_qty: qty, broken_date: qty ? date : null, broken_note: qty ? note : '', broken_resolved: qty ? resolved : null },
        })
      }

      case 'resolveBroken': { // Warehouse: tandai kaca pecah teratasi (done=true) atau batalkan (done=false)
        if (!role.wh) return forbid()
        const id = Number(b.id)
        if (!Number.isInteger(id)) return send(res, 400, { error: 'id tidak valid.' })
        const done = b.done !== false
        const date = okDate(b.date)
        const rows = await db.query(
          `update broken_glass set resolved_at = case when $2 then coalesce($3::date, current_date) else null end, updated_by = $4, updated_at = now()
           where order_id = $1 returning to_char(resolved_at, 'YYYY-MM-DD') as resolved_at`,
          [id, done, date, user.username],
        )
        if (!rows.length) return send(res, 404, { error: 'Belum ada data kaca pecah untuk PO ini.' })
        const [o] = await db.query('select po_buyer, so_sap from orders where id = $1', [id])
        await logQ(db, 'broken', user.username, `PO ${o?.po_buyer} · SO ${o?.so_sap}: kaca pecah ${done ? 'ditandai teratasi' : 'teratasi dibatalkan'}`)
        return send(res, 200, { ok: true, order: { id, broken_resolved: rows[0].resolved_at } })
      }

      case 'updateOrder':   // ubah isi satu PO (PPIC)
      case 'addOrder': {    // tambah satu PO manual (PPIC)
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

      case 'removeOrders': { // hapus PO terpilih (PPIC)
        if (!role.remove) return forbid()
        const list = ids(b.ids)
        const gone = await db`delete from orders where id::text in (select jsonb_array_elements_text(${list}::jsonb)) returning po_buyer`
        if (gone.length) await logQ(db, 'hapus', user.username, `${clip(b.reason, 60) || 'Hapus manual'}: ${gone.length} PO (${gone.slice(0, 5).map((x) => x.po_buyer).join(', ')}${gone.length > 5 ? ', ...' : ''})`)
        return send(res, 200, { ok: true, removed: gone.length })
      }

      case 'removeMonth': { // hapus semua PO dalam satu bulan (PPIC)
        if (!role.remove) return forbid()
        if (!MONTH_RE.test(b.month || '')) return send(res, 400, { error: 'Bulan tidak valid.' })
        const gone = await db`delete from orders where month = ${b.month} returning id`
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
