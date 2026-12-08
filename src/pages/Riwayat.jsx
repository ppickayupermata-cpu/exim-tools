import { useState } from 'react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Hint, SkeletonRows, useConfirm } from '../components/ui.jsx'

const TYPES = { upload: 'Upload', wh: 'Input WH', edit: 'Edit Data', hapus: 'Hapus', broken: 'Revisi' }

export default function Riwayat() {
  const { logs, loading, role, removeLogs, toast } = useApp()
  const { confirm, dialog } = useConfirm()
  const [type, setType] = useState('all')
  const [sel, setSel] = useState([])

  const shown = logs.filter((l) => type === 'all' || l.type === type)
  const picked = sel.filter((id) => shown.some((l) => l.id === id))
  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const toggleAll = () => setSel(picked.length === shown.length ? [] : shown.map((l) => l.id))

  async function remove() {
    const ok = await confirm({
      title: 'Hapus riwayat terpilih?',
      message: `${picked.length} catatan riwayat akan dihapus permanen. Data PO tidak ikut terhapus.`,
      confirmLabel: 'Hapus',
      danger: true,
    })
    if (!ok) return
    const r = await removeLogs(picked)
    setSel([])
    toast(r.ok ? `${picked.length} catatan dihapus` : r.error, r.ok ? 'ok' : 'err')
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Riwayat</h1>
          <Hint>Catatan upload, input WH, pengubahan, dan penghapusan data.</Hint>
        </div>
      </div>

      <div className="card toolbar">
        <div className="field">
          <label htmlFor="rt">Tampilkan</label>
          <select id="rt" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="all">Semua</option>
            {Object.entries(TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {role.remove && (
          <button className="btn danger" disabled={!picked.length} onClick={remove}>
            Hapus ({picked.length})
          </button>
        )}
        <span className="muted">{shown.length} catatan</span>
      </div>

      {loading ? (
        <div className="card">
          <SkeletonRows rows={6} />
        </div>
      ) : !shown.length ? (
        <div className="card">
          <Empty title="Belum ada riwayat">
            <p className="muted">Upload Excel dan input WH akan tercatat di sini.</p>
          </Empty>
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {role.remove && (
                    <th>
                      <input type="checkbox" checked={picked.length === shown.length} onChange={toggleAll} aria-label="Pilih semua" />
                    </th>
                  )}
                  <th>Waktu</th>
                  <th>Aksi</th>
                  <th>Oleh</th>
                  <th>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((l) => (
                  <tr key={l.id} className={sel.includes(l.id) ? 'picked' : ''}>
                    {role.remove && (
                      <td>
                        <input type="checkbox" checked={sel.includes(l.id)} onChange={() => toggle(l.id)} aria-label="Pilih catatan" />
                      </td>
                    )}
                    <td>{new Date(l.at).toLocaleString('id-ID')}</td>
                    <td>
                      <span className={`tag ${l.type}`}>{TYPES[l.type] || l.type}</span>
                    </td>
                    <td>{l.by}</td>
                    <td className="wrap">{l.detail}</td>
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
