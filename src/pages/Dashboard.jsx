import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { AlarmClock, Boxes, CheckCircle2, ClipboardCheck, PackageCheck, Sigma, Upload as UploadIcon } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, MonthNav, ProgressBar, Skeleton } from '../components/ui.jsx'
import { isLate, monthLabel, num, pct, statusOf, timeAgo, todayISO } from '../lib/format.js'

function Stat({ icon: Icon, label, value, note, i }) {
  return (
    <div className="card stat rise" style={{ '--i': i }}>
      <Icon size={20} aria-hidden="true" />
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-value tnum">{value}</p>
        {note && <p className="stat-note">{note}</p>}
      </div>
    </div>
  )
}

function StatSkeleton() {
  return (
    <div className="card stat">
      <Skeleton w={20} h={20} />
      <div className="grow">
        <Skeleton w="50%" h={12} />
        <Skeleton w="70%" h={28} style={{ marginTop: 10 }} />
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { orders, months, month, loading, role } = useApp()

  const s = useMemo(() => {
    const list = orders.filter((o) => o.month === month)
    const today = todayISO()
    const t = { orders: list.length, qty: 0, wh: 0, closed: 0, partial: 0, empty: 0, late: 0 }
    const by = new Map()
    for (const o of list) {
      const st = statusOf(o)
      if (isLate(o, today)) t.late++
      t.qty += o.qty
      t.wh += Math.min(o.wh_qty, o.qty)
      if (st === 'close') t.closed++
      else if (st === 'empty') t.empty++
      else t.partial++
      const key = o.buyer || '-'
      const b = by.get(key) || { buyer: key, qty: 0, wh: 0 }
      b.qty += o.qty
      b.wh += Math.min(o.wh_qty, o.qty)
      by.set(key, b)
    }
    const buyers = [...by.values()].sort((a, b) => b.qty - a.qty).slice(0, 8)
    const recent = list.filter((o) => o.wh_updated_at).sort((a, b) => new Date(b.wh_updated_at) - new Date(a.wh_updated_at)).slice(0, 6)
    return { t, buyers, recent }
  }, [orders, month])

  const head = (
    <div className="page-head">
      <div>
        <h1>Dashboard</h1>
        <p className="muted">{months.length ? `Ringkasan ${monthLabel(month)}` : 'Ringkasan penerimaan kaca di warehouse'}</p>
      </div>
      <MonthNav />
    </div>
  )

  if (!loading && !months.length) {
    return (
      <>
        {head}
        <div className="card">
          <Empty icon={UploadIcon} title="Belum ada data">
            {role.upload ? (
              <>
                <p className="muted">Unggah file Excel monitoring untuk mulai memantau penerimaan kaca.</p>
                <Link className="btn primary" to="/kaca/upload">
                  Upload Excel
                </Link>
              </>
            ) : (
              <p className="muted">PPIC belum mengunggah data.</p>
            )}
          </Empty>
        </div>
      </>
    )
  }

  const { t, buyers, recent } = s
  return (
    <>
      {head}
      <section className="stats" aria-label="Ringkasan">
        {loading ? (
          Array.from({ length: 5 }, (_, i) => <StatSkeleton key={i} />)
        ) : (
          <>
            <Stat i={0} icon={Boxes} label="Total PO" value={num(t.orders)} note={`${num(t.empty)} belum diisi`} />
            <Stat i={1} icon={Sigma} label="Total QTY" value={num(t.qty)} />
            <Stat i={2} icon={PackageCheck} label="Diterima WH" value={num(t.wh)} note={`${pct(t.wh, t.qty)}% dari QTY`} />
            <Stat i={3} icon={CheckCircle2} label="PO close" value={`${num(t.closed)} / ${num(t.orders)}`} note={`${num(t.partial)} sebagian`} />
            <Stat i={4} icon={AlarmClock} label="PO telat" value={num(t.late)} note="lewat SCHEDULE ABE, belum penuh" />
          </>
        )}
      </section>

      <section className="split">
        <div className="card rise" style={{ '--i': 4 }}>
          <h2>Progres per buyer</h2>
          {loading ? (
            <div className="stack">
              {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={34} />)}
            </div>
          ) : buyers.length ? (
            <ul className="bars">
              {buyers.map((b) => (
                <li key={b.buyer}>
                  <div className="bars-top">
                    <strong>{b.buyer}</strong>
                    <span className="tnum muted">
                      {num(b.wh)} / {num(b.qty)}
                    </span>
                  </div>
                  <ProgressBar value={b.wh} max={b.qty} tone={b.wh >= b.qty ? 'ok' : ''} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Belum ada data buyer di bulan ini.</p>
          )}
        </div>

        <div className="card rise" style={{ '--i': 5 }}>
          <div className="card-head">
            <h2>Input WH terbaru</h2>
            {role.wh && (
              <Link className="link" to="/kaca/input-wh">
                <ClipboardCheck size={16} aria-hidden="true" /> Input WH
              </Link>
            )}
          </div>
          {loading ? (
            <div className="stack">
              {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} h={40} />)}
            </div>
          ) : recent.length ? (
            <ul className="recent">
              {recent.map((r) => (
                <li key={r.id}>
                  <div>
                    <strong className="tnum">{r.po_buyer}</strong>
                    <span className="muted"> {r.buyer} · SO {r.so_sap}</span>
                  </div>
                  <div className="recent-right">
                    <span className={`tnum ${r.wh_qty === r.qty ? 'ok-text' : ''}`}>
                      {num(r.wh_qty)} / {num(r.qty)}
                    </span>
                    <small className="muted">
                      {timeAgo(r.wh_updated_at)}
                      {r.wh_by ? ` · ${r.wh_by}` : ''}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Belum ada qty yang diinput warehouse bulan ini.</p>
          )}
        </div>
      </section>
    </>
  )
}
