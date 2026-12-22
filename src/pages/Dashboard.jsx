import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlarmClock, Boxes, CheckCircle2, ClipboardCheck, PackageCheck, Sigma, Upload as UploadIcon } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import InfoKacaPanel from '../components/InfoKacaPanel.jsx'
import { CountUp, Fill, Flash } from '../components/Motion.jsx'
import { gsap, reducedMotion, useStagger } from '../lib/motion.js'
import { Empty, MonthNav, ProgressBar, Skeleton } from '../components/ui.jsx'
import { dayDiff, fmtDate, isLate, monthLabel, num, pct, statusOf, timeAgo, todayISO } from '../lib/format.js'

function Stat({ icon: Icon, label, value, note, alert }) {
  const ref = useRef(null)
  const hover = (on) => {
    const el = ref.current
    if (!el || reducedMotion()) return
    gsap.to(el.querySelector('svg'), { rotate: on ? -12 : 0, scale: on ? 1.25 : 1, duration: 0.45, ease: 'back.out(2.2)', overwrite: 'auto' })
    gsap.to(el, { y: on ? -4 : 0, duration: 0.3, ease: 'power2.out', overwrite: 'auto' })
  }
  useEffect(() => {
    const el = ref.current
    if (!alert || !Number(value) || !el || reducedMotion()) return undefined
    const svg = el.querySelector('svg')
    const tl = gsap.timeline({ repeat: -1, repeatDelay: 4, delay: 1.5 })
    tl.to(svg, { rotate: -16, duration: 0.08 }).to(svg, { rotate: 16, duration: 0.12 }).to(svg, { rotate: -12, duration: 0.1 }).to(svg, { rotate: 8, duration: 0.1 }).to(svg, { rotate: 0, duration: 0.15 })
    return () => {
      tl.kill()
      gsap.set(svg, { clearProps: 'transform' })
    }
  }, [alert, value])
  return (
    <div className="card stat" ref={ref} onMouseEnter={() => hover(true)} onMouseLeave={() => hover(false)}>
      <Icon size={20} aria-hidden="true" />
      <div>
        <p className="stat-label">{label}</p>
        <p className="stat-value tnum">{typeof value === 'number' ? <CountUp value={value} format={(n) => num(Math.round(n))} /> : value}</p>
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
    return { ...m, u: top.u, revOpen: m.items.reduce((t, x) => t + Math.max(0, (x.o.broken_qty || 0) - (x.o.broken_done || 0)), 0), open: open.length, nearest: open.find((x) => x.o.sched)?.o.sched || '' }
  })
  return list.sort((a, b) => a.u.rank - b.u.rank || (a.nearest || '9').localeCompare(b.nearest || '9') || b.month.localeCompare(a.month))
}

const STATUS_FILTERS = [
  { id: '', label: 'Semua' },
  { id: 'close', label: 'Close' },
  { id: 'partial', label: 'Sebagian' },
  { id: 'empty', label: 'Belum diisi' },
  { id: 'late', label: 'Telat' },
]
const matchStatus = (o, f, today) => {
  if (!f) return true
  if (f === 'late') return isLate(o, today)
  if (f === 'partial') return statusOf(o) === 'partial' || statusOf(o) === 'over'
  return statusOf(o) === f
}

function MonthDetail({ m, filter }) {
  const today = todayISO()
  const shownItems = useMemo(() => m.items.filter((it) => matchStatus(it.o, filter, today)), [m, filter, today])
  const groups = useMemo(() => {
    const g = new Map()
    for (const it of shownItems) {
      const k = it.o.buyer || '-'
      const x = g.get(k) || { buyer: k, qty: 0, wh: 0, items: [] }
      x.qty += it.o.qty
      x.wh += Math.min(it.o.wh_qty, it.o.qty)
      x.items.push(it)
      g.set(k, x)
    }
    return [...g.values()].sort((a, b) => a.items[0].u.rank - b.items[0].u.rank || a.buyer.localeCompare(b.buyer))
  }, [shownItems])
  const listRef = useStagger('.mdet-head, .mdet-list li', [filter, m.month], { limit: 18, y: 10, stagger: 0.03, duration: 0.4 })
  return (
    <div className="mdet" ref={listRef}>
        <p className="muted tnum">
          {num(m.items.length)} PO · diterima {num(m.wh)} / {num(m.qty)} ({pct(m.wh, m.qty)}%) · {num(m.open)} belum penuh
          {m.revOpen > 0 && <> · revisi belum kembali ke WH {num(m.revOpen)}</>}
        </p>
        {filter && (
          <p className="pf-info tnum" role="status">
            Filter <b>{STATUS_FILTERS.find((f) => f.id === filter)?.label}</b>: menampilkan {num(shownItems.length)} dari {num(m.items.length)} PO
          </p>
        )}
        {!shownItems.length && <p className="muted pf-empty">Tidak ada PO dengan status ini di bulan ini.</p>}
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
                    <small className="muted">Qty WH / Total</small>
                    <strong>{num(Math.min(o.wh_qty, o.qty))}</strong> / {num(o.qty)}
                  </div>
                  <div className="mdet-pct tnum">
                    <small className="muted">Progres</small>
                    <strong>{pct(o.wh_qty, o.qty)}%</strong>
                  </div>
                  <span className={`urg ${u.tone}`}>{u.label}</span>
                  {o.broken_qty > 0 && (
                    <div className="mdet-rev tnum">
                      <span className={o.broken_qty - o.broken_done <= 0 ? 'done' : ''}>
                        Revisi {num(o.broken_qty)} · WH {num(o.broken_wh)} · Vendor {num(o.broken_vendor)} · RR {num(o.broken_rr)}
                        {o.broken_done > 0 ? ` · Kembali ${num(o.broken_done)}` : ''}
                      </span>
                    </div>
                  )}
                  <div className="po-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct(o.wh_qty, o.qty))}>
                    <Fill pct={Math.min(100, pct(o.wh_qty, o.qty))} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  )
}

export default function Dashboard() {
  const { orders, archive, months, month, loading, role } = useApp()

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
  const cur = monthRows.find((m) => m.month === month)
  const [pf, setPf] = useState('')
  const pfCounts = useMemo(() => {
    const today = todayISO()
    const c = {}
    for (const f of STATUS_FILTERS) c[f.id] = (cur?.items || []).filter((it) => matchStatus(it.o, f.id, today)).length
    return c
  }, [cur])
  const statsRef = useStagger('.stat', [loading, month], { y: 16, stagger: 0.07, duration: 0.5 })
  const cardsRef = useStagger('.rc', [loading, month], { y: 26, stagger: 0.12, duration: 0.6, delay: 0.3 })
  const recentRef = useStagger('li', [loading, month, s.recent.map((r) => r.id).join()], { y: 12, stagger: 0.06, duration: 0.45 })

  const railRef = useRef(null)
  const slideRefs = useRef([])
  const [slide, setSlide] = useState(0)
  const revOut = useMemo(
    () => [...orders, ...archive].filter((o) => o.month === month).reduce((t, o) => t + (o.broken_wh || 0) + (o.broken_vendor || 0) + (o.broken_rr || 0), 0),
    [orders, archive, month],
  )
  const goSlide = useCallback((i) => {
    const el = railRef.current
    if (!el) return
    const left = i * el.clientWidth
    if (reducedMotion()) {
      el.scrollLeft = left
      return
    }
    el.style.scrollSnapType = 'none'
    gsap.to(el, { scrollLeft: left, duration: 0.75, ease: 'power3.inOut', overwrite: 'auto', onComplete: () => (el.style.scrollSnapType = '') })
  }, [])
  const stopRail = useCallback(() => {
    const el = railRef.current
    if (!el) return
    gsap.killTweensOf(el)
    el.style.scrollSnapType = ''
  }, [])
  useEffect(() => {
    const els = slideRefs.current[slide]?.querySelectorAll('.rc')
    if (!els?.length || reducedMotion()) return undefined
    const tw = gsap.fromTo(els, { autoAlpha: 0.35, y: 18 }, { autoAlpha: 1, y: 0, duration: 0.55, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
    return () => tw.kill()
  }, [slide])
  const onRailScroll = useCallback(() => {
    const el = railRef.current
    if (el) setSlide(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)))
  }, [])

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
      <section className="stats" aria-label="Ringkasan" ref={statsRef}>
        {loading ? (
          Array.from({ length: 5 }, (_, i) => <StatSkeleton key={i} />)
        ) : (
          <>
            <Stat icon={Boxes} label="Total PO" value={t.orders} note={`${num(t.empty)} belum diisi`} />
            <Stat icon={Sigma} label="Total QTY" value={t.qty} />
            <Stat icon={PackageCheck} label="Diterima WH" value={t.wh} note={`${pct(t.wh, t.qty)}% dari QTY`} />
            <Stat icon={CheckCircle2} label="PO close" value={`${num(t.closed)} / ${num(t.orders)}`} note={`${num(t.partial)} sebagian`} />
            <Stat icon={AlarmClock} label="PO telat" alert value={t.late} note="lewat SCHEDULE ABE, belum penuh" />
          </>
        )}
      </section>

      <section className="rail-wrap" aria-label="Progres PO dan Return Revisi" ref={cardsRef}>
        <div className="rail-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={slide === 0} className={`rail-tab ${slide === 0 ? 'on' : ''}`} onClick={() => goSlide(0)}>
            Progres PO
          </button>
          <button type="button" role="tab" aria-selected={slide === 1} className={`rail-tab ${slide === 1 ? 'on' : ''}`} onClick={() => goSlide(1)}>
            Return Revisi
            {loading ? <Skeleton w={22} h={16} className="rail-badge-skel" /> : revOut > 0 && <span className="rail-badge tnum">{num(revOut)}</span>}
          </button>
          <span className="rail-hint muted">Pilih tab untuk berpindah</span>
        </div>
        <div className="dash-rail" ref={railRef} onScroll={onRailScroll} onPointerDown={stopRail} onWheel={stopRail}>
          <div className="dash-slide" ref={(el) => (slideRefs.current[0] = el)}>
      <section className="split">
        <div className="card rc">
          <div className="pf-head">
            <h2>Progres {monthLabel(month)}</h2>
            <div className="pf-chips" role="group" aria-label="Filter status PO">
              {STATUS_FILTERS.map((f) => (
                <button key={f.id} type="button" className={`chip ${pf === f.id ? 'on' : ''}`} onClick={() => setPf(f.id)} aria-pressed={pf === f.id} disabled={loading}>
                  {f.label}
                  {!loading && cur && <Flash value={pfCounts[f.id]} className="pf-count tnum">{pfCounts[f.id]}</Flash>}
                </button>
              ))}
            </div>
          </div>
          {loading ? (
            <div className="stack">
              {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} h={34} />)}
            </div>
          ) : cur ? (
            <>
              <div className="bars-top">
                <span className={`urg ${cur.u.tone}`}>{cur.u.rank === 6 ? 'Semua PO selesai' : cur.u.label}</span>
                <span className="tnum">
                  <strong>{pct(cur.wh, cur.qty)}%</strong> <span className="muted">· {num(cur.wh)} / {num(cur.qty)}</span>
                </span>
              </div>
              <ProgressBar value={cur.wh} max={cur.qty} tone={BAR_TONE[cur.u.tone] || ''} />
              <MonthDetail m={cur} filter={pf} />
            </>
          ) : (
            <p className="muted">Belum ada data PO di {monthLabel(month)}.</p>
          )}
        </div>

        <div className="card rc">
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
            <ul className="recent" ref={recentRef}>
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
          </div>
          <div className="dash-slide" ref={(el) => (slideRefs.current[1] = el)}>
      <section className="card rc" aria-label="Monitoring Return Revisi">
        <InfoKacaPanel />
      </section>
          </div>
        </div>
      </section>
    </>
  )
}
