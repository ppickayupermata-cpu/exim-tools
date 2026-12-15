import { useMemo, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Hint, MonthNav, NoAccess, SkeletonRows, StatusBadge, useConfirm } from '../components/ui.jsx'
import { monthLabel, num } from '../lib/format.js'

export default function DeleteData() {
  const { orders: all, month, loading, role, removeOrders, removeMonth, deleteRinci, toast } = useApp()
  const { confirm, dialog } = useConfirm()
  const [sel, setSel] = useState([])
  const [busy, setBusy] = useState(false)
  const orders = useMemo(() => all.filter((o) => o.month === month), [all, month])
  const picked = sel.filter((id) => orders.some((o) => o.id === id))

  if (!role.rinciDel) return <NoAccess />

  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const toggleAll = () => setSel(picked.length === orders.length ? [] : orders.map((o) => o.id))

  async function run(fn, doneText) {
    setBusy(true)
    const r = await fn()
    setBusy(false)
    setSel([])
    toast(r.ok ? doneText : r.error, r.ok ? 'ok' : 'err')
  }

  async function delPicked() {
    const ok = await confirm({
      title: 'Hapus PO terpilih?',
      message: `${num(picked.length)} PO beserta qty WH-nya akan dihapus permanen.`,
      confirmLabel: 'Hapus',
      danger: true,
    })
    if (ok) run(() => removeOrders(picked, 'Hapus manual'), `${num(picked.length)} PO dihapus`)
  }

  async function delMonth() {
    const ok = await confirm({
      title: `Hapus semua data ${monthLabel(month)}?`,
      message: `${num(orders.length)} PO beserta qty WH-nya akan dihapus permanen. Data bulan lain tidak terpengaruh.`,
      confirmLabel: 'Hapus satu bulan',
      danger: true,
    })
    if (ok) run(() => removeMonth(month), `Data ${monthLabel(month)} dihapus`)
  }

  const rinciPicked = picked.filter((id) => (orders.find((o) => o.id === id)?.rinci_count || 0) > 0)
  const rinciMonth = orders.filter((o) => o.rinci_count > 0).length

  async function delRinciPicked() {
    const ok = await confirm({
      title: 'Hapus data rinci terpilih?',
      message: `Data rinci dari ${num(rinciPicked.length)} PO akan dihapus permanen. PO dan qty WH-nya tetap ada.`,
      confirmLabel: 'Hapus data rinci',
      danger: true,
    })
    if (ok) run(async () => deleteRinci({ mode: 'orders', ids: rinciPicked }), `Data rinci ${num(rinciPicked.length)} PO dihapus`)
  }

  async function delRinciMonth() {
    const ok = await confirm({
      title: `Hapus semua data rinci ${monthLabel(month)}?`,
      message: `Data rinci dari ${num(rinciMonth)} PO akan dihapus permanen. PO dan qty WH-nya tetap ada.`,
      confirmLabel: 'Hapus data rinci satu bulan',
      danger: true,
    })
    if (ok) run(async () => deleteRinci({ mode: 'month', month }), `Data rinci ${monthLabel(month)} dihapus`)
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Hapus Data</h1>
          <Hint>
            {role.remove
              ? 'Pilih PO yang ingin dihapus, atau hapus semua data satu bulan. Data rinci bisa dihapus tersendiri tanpa menghapus PO.'
              : 'Pilih PO lalu hapus data rincinya (PO dan qty WH tetap ada), atau hapus semua data rinci satu bulan.'}
          </Hint>
        </div>
        <MonthNav />
      </div>

      <div className="card toolbar">
 {role.remove && (
          <>
            <button className="btn danger" disabled={!picked.length || busy} onClick={delPicked}>
              <Trash2 size={17} aria-hidden="true" /> Hapus terpilih ({picked.length})
            </button>
            <button className="btn ghost" disabled={!orders.length || busy} onClick={delMonth}>
              Hapus semua {monthLabel(month)}
            </button>
          </>
        )}
        <button className={role.remove ? 'btn ghost' : 'btn danger'} disabled={!rinciPicked.length || busy} onClick={delRinciPicked} title="Hapus hanya data rinci PO terpilih (PO tetap ada)">
          <Trash2 size={17} aria-hidden="true" /> Hapus data rinci terpilih ({rinciPicked.length})
        </button>
        <button className="btn ghost" disabled={!rinciMonth || busy} onClick={delRinciMonth} title="Hapus hanya data rinci satu bulan (PO tetap ada)">
          Hapus data rinci {monthLabel(month)}
        </button>
      </div>

      {loading ? (
        <div className="card">
          <SkeletonRows rows={6} />
        </div>
      ) : !orders.length ? (
        <div className="card">
          <Empty title="Tidak ada data di bulan ini" />
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>
                    <input type="checkbox" checked={picked.length === orders.length} onChange={toggleAll} aria-label="Pilih semua" />
                  </th>
                  <th>NO. PO BUYER</th>
                  <th>BUYER</th>
                  <th>NO. SO SAP</th>
                  <th className="r">QTY</th>
                  <th className="r">WH</th>
                  <th className="r">Data rinci</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className={sel.includes(o.id) ? 'picked' : ''}>
                    <td>
                      <input type="checkbox" checked={sel.includes(o.id)} onChange={() => toggle(o.id)} aria-label={`Pilih PO ${o.po_buyer}`} />
                    </td>
                    <td className="tnum">{o.po_buyer}</td>
                    <td>{o.buyer || '-'}</td>
                    <td className="tnum">{o.so_sap}</td>
                    <td className="r tnum">{num(o.qty)}</td>
                    <td className="r tnum">{o.wh_qty ? num(o.wh_qty) : <span className="muted">-</span>}</td>
                    <td className="r tnum">{o.rinci_count > 0 ? `${num(o.rinci_count)} baris` : <span className="muted">-</span>}</td>
                    <td>
                      <StatusBadge order={o} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {dialog}
    </>
  )
}
