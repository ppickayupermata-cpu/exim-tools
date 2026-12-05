import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlarmClock, Boxes, CheckCircle2, ClipboardCheck, PackageCheck, Sigma, Upload as UploadIcon } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, Modal, MonthNav, ProgressBar, Skeleton } from '../components/ui.jsx'
import { dayDiff, fmtDate, isLate, monthLabel, num, pct, statusOf, timeAgo, todayISO } from '../lib/format.js'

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


// ---------- Urgensi jadwal (SCHEDULE ABE) ----------
// merah: telat / hari jadwal | kuning: <= 3 hari | hijau: <= 7 hari | biru: > 7 hari | abu: tanpa jadwal | selesai: qty WH penuh
function urgencyOf(o, today) {
  if (o.qty > 0 ? o.wh_qty >= o.qty : true) return { rank: 6, tone: 'done', label: 'Selesai' }
  if (!o.sched) return { rank: 5, tone: 'none', label: 'Belum ada jadwal' }
  const d = dayDiff(o.sched, today)
  if (d < 0) return { rank: 0, tone: 'late', label: `Telat ${-d} hari` }
  if (d === 0) return { rank: 1, tone: 'late', label: 'Jadwal hari ini' }
  if (d <= 3) return { rank: 2, tone: 'yellow', label: `${d} hari lagi` }
  if (d <= 7) return { rank: 3, tone: 'green', label: `${d} hari lagi` }
  return { rank: 4, tone: 'safe', label: `${d} hari lagi` }
}
const byUrgency = (a, b) => a.u.rank - b.u.rank || (a.o.sched || '9').localeCompare(b.o.sched || '9') || a.o.id - b.o.id
const BAR_TONE = { late: 'red', yellow: 'yellow', green: 'green', done: 'ok' }

function buildMonths(orders, today) {
  const by = new Map()
  for (const o of orders) {
    const m = by.get(o.month) || { month: o.month, qty: 0, wh: 0, items: [] }
    m.qty += o.qty
    m.wh += Math.min(o.wh_qty, o.qty)
    m.items.push({ o, u: urgencyOf(o, today) })
    by.set(o.month, m)
  }
  const list = [...by.values()].map((m) => {
    m.items.sort(byUrgency)
    const top = m.items[0]
    const open = m.items.filter((x) => x.u.rank < 6)
    return { ...m, u: top.u, open: open.length, nearest: open.find((x) => x.o.sched)?.o.sched || '' }
  })
  return list.sort((a, b) => a.u.rank - b.u.rank || (a.nearest || '9').localeCompare(b.nearest || '9') || b.month.localeCompare(a.month))
}

function MonthDetail({ m, onClose }) {
  const groups = useMemo(() => {
    const g = new Map()
    for (const it of m.items) {
      const k = it.o.buyer || '-'
      const x = g.get(k) || { buyer: k, qty: 0, wh: 0, items: [] }
      x.qty += it.o.qty
      x.wh += Math.min(it.o.wh_qty, it.o.qty)
      x.items.push(it)
      g.set(k, x)
    }
    return [...g.values()].sort((a, b) => a.items[0].u.rank - b.items[0].u.rank || a.buyer.localeCompare(b.buyer))
  }, [m])
  return (
    <Modal title={`Rincian ${monthLabel(m.month)}`} onClose={onClose} tone="wide">
      <div className="modal-body">
        <p className="muted tnum">
          {num(m.items.length)} PO · diterima {num(m.wh)} / {num(m.qty)} ({pct(m.wh, m.qty)}%) · {num(m.open)} belum penuh
        </p>
        {groups.map((g) => (
          <section key={g.buyer} className="mdet-group">
            <div className="mdet-head">
              <strong>{g.buyer}</strong>
              <span className="tnum muted">
                {num(g.wh)} / {num(g.qty)} · {pct(g.wh, g.qty)}%
              </span>
            </div>
            <ul className="mdet-list">
              {g.items.map(({ o, u }) => (
                <li key={o.id} className={`mdet-row t-${u.tone}`}>
                  <div className="mdet-main">
                    <span className="tnum">
                      <strong>PO {o.po_buyer}</strong> · SO {o.so_sap}
                    </span>
                    <span className="muted tnum">{o.sched ? `Schedule ABE ${fmtDate(o.sched)}` : 'Schedule ABE -'}</span>
                  </div>
                  <div className="mdet-qty tnum">
                    {num(Math.min(o.wh_qty, o.qty))} / {num(o.qty)}
                    <small className="muted"> {pct(o.wh_qty, o.qty)}%</small>
                  </div>
                  <span className={`urg ${u.tone}`}>{u.label}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="modal-actions">
        <button className="btn primary" onClick={onClose}>
          Tutup
        </button>
      </div>
    </Modal>
  )
}

export default function Dashboard() {
  const { orders, months, month, loading, role } = useApp()
  const [detail, setDetail] = useState(null) // bulan (YYYY-MM) yang rinciannya dibuka

  const s = useMemo(() => {
    const list = orders.filter((o) => o.month === month)
    const today = todayISO()
    const t = { orders: list.length, qty: 0, wh: 0, closed: 0, partial: 0, empty: 0, late: 0 }
    for (const o of list) {
      const st = statusOf(o)
      if (isLate(o, today)) t.late++
      t.qty += o.qty
      t.wh += Math.min(o.wh_qty, o.qty)
      if (st === 'close') t.closed++
      else if (st === 'empty') t.empty++
      else t.partial++
    }
    const recent = list.filter((o) => o.wh_updated_at).sort((a, b) => new Date(b.wh_updated_at) - new Date(a.wh_updated_at)).slice(0, 6)
    return { t, recent }
  }, [orders, month])

  const monthRows = useMemo(() => buildMonths(orders, todayISO()), [orders])
  const opened = monthRows.find((m) => m.month === detail)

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

  const { t, recent } = s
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
          <h2>Progres per bulan</h2>
          {loading ? (
            <div className="stack">
              {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={34} />)}
            </div>
          ) : monthRows.length ? (
            <ul className="bars months">
              {monthRows.map((m) => (
                <li key={m.month}>
                  <button type="button" className={`month-row t-${m.u.tone}`} onClick={() => setDetail(m.month)} aria-label={`Lihat rincian ${monthLabel(m.month)}`}>
                    <div className="bars-top">
                      <strong>{monthLabel(m.month)}</strong>
                      <span className="tnum">
                        <strong>{pct(m.wh, m.qty)}%</strong> <span className="muted">· {num(m.wh)} / {num(m.qty)}</span>
                      </span>
                    </div>
                    <ProgressBar value={m.wh} max={m.qty} tone={BAR_TONE[m.u.tone] || ''} />
                    <div className="month-sub">
                      <span className={`urg ${m.u.tone}`}>{m.u.rank === 6 ? 'Semua PO selesai' : m.u.label}</span>
                      <span className="muted tnum">
                        {m.open ? `${num(m.open)} PO belum penuh${m.nearest ? ` · jadwal ${fmtDate(m.nearest)}` : ''}` : `${num(m.items.length)} PO`}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Belum ada data PO.</p>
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
      {opened && <MonthDetail m={opened} onClose={() => setDetail(null)} />}
    </>
  )
}
