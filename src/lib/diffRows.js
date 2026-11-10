// Bandingkan baris hasil baca Excel dengan data yang sudah tersimpan (kunci: NO. PO BUYER + NO. SO SAP).
//  added   : PO baru (belum ada di database)
//  changed : PO sudah ada tetapi buyer / QTY / bulan / jadwal berbeda (daftar field ada di `fields`)
//  same    : tidak ada perbedaan
//  missing : PO di database (pada bulan yang ikut diunggah) yang tidak ada lagi di Excel. Input manual tidak dihitung.
// Jadwal kosong di Excel tidak dianggap perubahan (sama seperti aturan server: tidak menghapus jadwal lama).
export const keyOf = (po, so) => `${po}|${so}`

export function compareWithDb(rows, orders) {
  const have = new Map(orders.map((o) => [keyOf(o.po_buyer, o.so_sap), o]))
  const added = []
  const changed = []
  const same = []
  const seen = new Set()
  for (const r of rows) {
    const key = keyOf(r.po, r.so)
    seen.add(key)
    const o = have.get(key)
    if (!o) {
      added.push({ key, row: r })
      continue
    }
    const fields = []
    if (o.qty !== r.qty) fields.push({ f: 'qty', label: 'QTY', from: o.qty, to: r.qty })
    if (o.month !== r.month) fields.push({ f: 'month', label: 'Bulan', from: o.month, to: r.month })
    if ((o.buyer || '') !== (r.buyer || '')) fields.push({ f: 'buyer', label: 'Buyer', from: o.buyer || '-', to: r.buyer || '-' })
    if (r.sched && o.sched !== r.sched) fields.push({ f: 'sched', label: 'Jadwal', from: o.sched || '-', to: r.sched })
    if (fields.length) changed.push({ key, row: r, order: o, fields })
    else same.push({ key, row: r, order: o })
  }
  const months = new Set(rows.map((r) => r.month))
  const missing = orders
    .filter((o) => months.has(o.month) && o.sheet !== 'manual' && !seen.has(keyOf(o.po_buyer, o.so_sap)))
    .map((o) => ({ key: keyOf(o.po_buyer, o.so_sap), order: o }))
  return { added, changed, same, missing }
}
