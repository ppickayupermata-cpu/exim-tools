import { Fragment, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Activity, ArrowRight, CalendarDays, Clock, CloudUpload, ClipboardCheck, RotateCcw, Search, SearchX, SquarePen, Trash2, Users, X } from 'lucide-react'
import { useApp } from '../components/AppContext.jsx'
import { Empty, SkeletonRows, useConfirm } from '../components/ui.jsx'
import { CountUp } from '../components/Motion.jsx'
import { gsap, reducedMotion, useStagger } from '../lib/motion.js'

const TYPES = {
  upload: { label: 'Upload', icon: CloudUpload, hint: 'Unggah Excel' },
  wh: { label: 'Input WH', icon: ClipboardCheck, hint: 'Qty gudang' },
  edit: { label: 'Edit Data', icon: SquarePen, hint: 'Ubah atau tambah PO' },
  hapus: { label: 'Hapus', icon: Trash2, hint: 'Data dihapus' },
  broken: { label: 'Revisi', icon: RotateCcw, hint: 'Kaca pecah' },
}

const PERIODS = [
  { id: 'all', label: 'Semua waktu' },
  { id: 'today', label: 'Hari ini' },
  { id: '7', label: '7 hari' },
  { id: '30', label: '30 hari' },
]

const MONTHS = ['januari', 'februari', 'maret', 'april', 'mei', 'juni', 'juli', 'agustus', 'september', 'oktober', 'november', 'desember']
const DAYS = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu']
const pad = (n) => String(n).padStart(2, '0')
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function describe(l) {
  const d = l.detail || ''
  let m
  if (l.type === 'wh') {
    if ((m = d.match(/^PO (\S+) · SO (\S+): WH (\S+) → (\S+) dari QTY (\S+)(?: \((.+)\))?$/))) {
      const note = m[6] || ''
      const title = note === 'Full' ? 'Qty WH ditandai Full' : note === 'koreksi' ? 'Koreksi qty WH' : note.startsWith('tambah') ? `Tambah qty WH (${note.slice(7).replace(/\)$/, '')})` : 'Update qty WH'
      return { title, po: m[1], so: m[2], change: { from: m[3], to: m[4], of: m[5] } }
    }
    if ((m = d.match(/^Data Rinci PO (\S+) · SO (\S+) · (\S+): qty WH (.+) → (\S+) dari (\S+)$/))) {
      const add = m[4].startsWith('+')
      return { title: add ? `Tambah ${m[4].slice(1)} qty WH pada baris rinci` : 'Koreksi qty WH pada baris rinci', po: m[1], so: m[2], kode: m[3], change: { to: m[5], of: m[6] } }
    }
  }
  if (l.type === 'broken' && (m = d.match(/^PO (\S+) · SO (\S+): (.+)$/))) return { title: 'Revisi kaca', po: m[1], so: m[2], extra: m[3] }
  if (l.type === 'edit') {
    if ((m = d.match(/^Tambah manual: PO (\S+) · SO (\S+) · QTY (\S+) · (\S+)$/))) return { title: 'Menambah PO secara manual', po: m[1], so: m[2], extra: `QTY ${m[3]} · bulan ${m[4]}` }
    if ((m = d.match(/^PO (\S+) · SO (\S+): (.+)$/))) return { title: 'Mengubah data PO', po: m[1], so: m[2], extra: m[3] }
  }
  if (l.type === 'upload') {
    if ((m = d.match(/^(.+) — (\d+) PO \((\d+) baru, (\d+) diperbarui\)$/))) return { title: 'Upload Data PO', file: m[1], extra: `${m[2]} PO: ${m[3]} baru, ${m[4]} diperbarui` }
    if ((m = d.match(/^Data Rinci: (.+)$/))) return { title: 'Upload Data Rinci', extra: m[1] }
  }
  if (l.type === 'hapus' && (m = d.match(/^([^:]+): (.+)$/))) return { title: m[1], extra: m[2] }
  return { title: d }
}

function relative(ts, now) {
  const s = Math.max(0, Math.round((now - ts) / 1000))
  if (s < 60) return 'baru saja'
  if (s < 3600) return `${Math.floor(s / 60)} menit lalu`
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`
  const days = Math.floor(s / 86400)
  return days === 1 ? 'kemarin' : `${days} hari lalu`
}

function dayLabel(key, today, yesterday) {
  const [y, mo, da] = key.split('-').map(Number)
  const d = new Date(y, mo - 1, da)
  const text = `${DAYS[d.getDay()]}, ${da} ${MONTHS[mo - 1].slice(0, 3)} ${y}`.replace(/^./, (c) => c.toUpperCase())
  if (key === today) return { main: 'Hari ini', sub: text }
  if (key === yesterday) return { main: 'Kemarin', sub: text }
  return { main: text, sub: '' }
}

function searchText(l, info, today, yesterday) {
  const d = new Date(l.at)
  const dd = pad(d.getDate())
  const mm = pad(d.getMonth() + 1)
  const yy = d.getFullYear()
  const mon = MONTHS[d.getMonth()]
  const key = dayKey(d)
  return [
    `${dd}/${mm}/${yy}`, `${dd}-${mm}-${yy}`, `${yy}-${mm}-${dd}`, `${d.getDate()} ${mon} ${yy}`, `${d.getDate()} ${mon.slice(0, 3)} ${yy}`, mon, DAYS[d.getDay()],
    `${pad(d.getHours())}.${pad(d.getMinutes())}`, `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    key === today ? 'hari ini' : key === yesterday ? 'kemarin' : '',
    TYPES[l.type]?.label || l.type, l.type, l.by, l.detail, info.title,
  ].join(' ').toLowerCase()
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function Hl({ text, words }) {
  if (!text || !words.length) return text ?? null
  const parts = String(text).split(new RegExp(`(${words.map(esc).join('|')})`, 'gi'))
  return parts.map((p, i) => (i % 2 ? <mark key={i}>{p}</mark> : <Fragment key={i}>{p}</Fragment>))
}

const popIn = (el) => {
  if (!el || el.dataset.in) return
  el.dataset.in = '1'
  if (!reducedMotion()) gsap.fromTo(el, { scale: 0, rotate: -90 }, { scale: 1, rotate: 0, duration: 0.4, ease: 'back.out(2.2)', clearProps: 'transform' })
}

const fadeIn = (el) => {
  if (!el || el.dataset.in) return
  el.dataset.in = '1'
  if (!reducedMotion()) gsap.from(el, { autoAlpha: 0, y: 14, duration: 0.45, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
}

const pulse = (el) => {
  if (el && !reducedMotion()) gsap.fromTo(el, { scale: 0.985 }, { scale: 1, duration: 0.55, ease: 'elastic.out(1, 0.5)', clearProps: 'transform' })
}

const hue = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7)

export default function Riwayat() {
  const { logs, loading, role, removeLogs, toast } = useApp()
  const { confirm, dialog } = useConfirm()
  const [q, setQ] = useState('')
  const [type, setType] = useState('all')
  const [user, setUser] = useState('all')
  const [period, setPeriod] = useState('all')
  const [limit, setLimit] = useState(40)
  const [sel, setSel] = useState([])

  const now = Date.now()
  const today = dayKey(new Date(now))
  const yesterday = dayKey(new Date(now - 86400000))

  const rows = useMemo(
    () =>
      logs.map((l) => {
        const info = describe(l)
        return { l, info, ts: new Date(l.at).getTime(), hay: searchText(l, info, today, yesterday) }
      }),
    [logs, today, yesterday],
  )

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const users = [...new Set(logs.map((l) => l.by).filter(Boolean))].sort()
  const since = period === 'today' ? new Date(`${today}T00:00:00`).getTime() : period === 'all' ? 0 : now - Number(period) * 86400000

  const base = rows.filter((r) => r.ts >= since && (user === 'all' || r.l.by === user) && words.every((w) => r.hay.includes(w)))
  const shown = type === 'all' ? base : base.filter((r) => r.l.type === type)
  const visible = shown.slice(0, limit)
  const counts = base.reduce((a, r) => ({ ...a, [r.l.type]: (a[r.l.type] || 0) + 1 }), {})
  const picked = sel.filter((id) => shown.some((r) => r.l.id === id))
  const filtered = Boolean(words.length || type !== 'all' || user !== 'all' || period !== 'all')

  const groups = []
  for (const r of visible) {
    const key = dayKey(new Date(r.l.at))
    const last = groups[groups.length - 1]
    if (last?.key === key) last.items.push(r)
    else groups.push({ key, items: [r] })
  }

  const todayCount = rows.filter((r) => dayKey(new Date(r.ts)) === today).length
  const last = rows.reduce((a, r) => (r.ts > a ? r.ts : a), 0)

  const statsRef = useStagger('.stat', [loading], { y: 16, stagger: 0.08, duration: 0.55 })
  const feedRef = useRef(null)
  const shownCount = useRef(0)
  const filterKey = `${type}|${user}|${period}|${words.join(' ')}|${loading}|${shown.length > 0}`

  useLayoutEffect(() => {
    const root = feedRef.current
    if (!root || reducedMotion()) return undefined
    const els = [...root.querySelectorAll('.rw-day-head, .rw-item')]
    const first = els.slice(0, 14)
    const rest = els.slice(14).filter((e) => e.classList.contains('rw-item'))
    const tw = gsap.fromTo(first, { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.45, stagger: 0.035, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
    gsap.set(rest, { autoAlpha: 0, y: 18 })
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return
          io.unobserve(en.target)
          gsap.to(en.target, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
        })
      },
      { rootMargin: '0px 0px -6% 0px' },
    )
    rest.forEach((e) => io.observe(e))
    shownCount.current = visible.length
    return () => {
      tw.kill()
      io.disconnect()
      gsap.killTweensOf(els)
      gsap.set(els, { clearProps: 'opacity,visibility,transform' })
    }
  }, [filterKey])

  useLayoutEffect(() => {
    const root = feedRef.current
    const from = shownCount.current
    shownCount.current = visible.length
    if (!root || reducedMotion() || visible.length <= from || !from) return
    const added = [...root.querySelectorAll('.rw-item')].slice(from)
    gsap.fromTo(added, { autoAlpha: 0, y: 20 }, { autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.04, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })
  }, [limit])

  const toggle = (id) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))
  const toggleAll = () => setSel(picked.length === shown.length ? [] : shown.map((r) => r.l.id))
  const reset = () => {
    setQ('')
    setType('all')
    setUser('all')
    setPeriod('all')
    setLimit(40)
  }
  const change = (setter) => (v) => {
    setter(v)
    setLimit(40)
  }

  async function remove() {
    const ok = await confirm({
      title: 'Hapus riwayat terpilih?',
      message: `${picked.length} catatan riwayat akan dihapus permanen. Data PO tidak ikut terhapus.`,
      confirmLabel: 'Hapus',
      danger: true,
    })
    if (!ok) return
    const els = picked.map((id) => feedRef.current?.querySelector(`[data-id="${id}"]`)).filter(Boolean)
    if (els.length && !reducedMotion()) {
      await gsap
        .timeline()
        .to(els, { autoAlpha: 0, x: 56, scale: 0.97, duration: 0.35, stagger: { each: 0.04, amount: 0.4 }, ease: 'power2.in' })
        .to(els, { height: 0, paddingTop: 0, paddingBottom: 0, borderWidth: 0, marginTop: -5, marginBottom: -5, overflow: 'hidden', duration: 0.3, ease: 'power2.inOut' }, '>-0.05')
    }
    const r = await removeLogs(picked)
    if (!r.ok) gsap.set(els, { clearProps: 'all' })
    setSel([])
    toast(r.ok ? `${picked.length} catatan dihapus` : r.error, r.ok ? 'ok' : 'err')
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Riwayat Aktivitas</h1>
          <p className="muted">Catatan siapa melakukan apa, kapan, dan pada PO mana.</p>
        </div>
      </div>

      <div className="stats rw-stats" ref={statsRef}>
        <div className="card stat">
          <Activity size={22} aria-hidden="true" />
          <div>
            <div className="stat-label">Total catatan</div>
            <div className="stat-value">
              <CountUp value={logs.length} format={(n) => Math.round(n).toLocaleString('id-ID')} />
            </div>
            <div className="stat-note">{filtered ? `${shown.length.toLocaleString('id-ID')} sesuai filter` : 'semua aktivitas'}</div>
          </div>
        </div>
        <div className="card stat">
          <CalendarDays size={22} aria-hidden="true" />
          <div>
            <div className="stat-label">Hari ini</div>
            <div className="stat-value">
              <CountUp value={todayCount} format={(n) => Math.round(n).toLocaleString('id-ID')} />
            </div>
            <div className="stat-note">aktivitas tercatat</div>
          </div>
        </div>
        <div className="card stat">
          <Users size={22} aria-hidden="true" />
          <div>
            <div className="stat-label">Pengguna aktif</div>
            <div className="stat-value">
              <CountUp value={users.length} />
            </div>
            <div className="stat-note">pernah mencatat aktivitas</div>
          </div>
        </div>
        <div className="card stat">
          <Clock size={22} aria-hidden="true" />
          <div>
            <div className="stat-label">Aktivitas terakhir</div>
            <div className="stat-value rw-small">{last ? relative(last, now) : '-'}</div>
            <div className="stat-note">{last ? new Date(last).toLocaleString('id-ID') : 'belum ada'}</div>
          </div>
        </div>
      </div>

      <div className="card rw-filter">
        <div className="rw-search">
          <Search size={19} aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => change(setQ)(e.target.value)}
            placeholder="Cari bebas: tanggal (22/12/2026, 22 des), nama, aksi, nomor PO / SO, kode material, isi keterangan"
            aria-label="Cari riwayat"
            autoComplete="off"
            onFocus={(e) => !reducedMotion() && gsap.to(e.currentTarget.parentElement.querySelector('svg'), { scale: 1.18, rotate: -10, color: '#ff9900', duration: 0.35, ease: 'back.out(2)' })}
            onBlur={(e) => !reducedMotion() && gsap.to(e.currentTarget.parentElement.querySelector('svg'), { scale: 1, rotate: 0, clearProps: 'color', duration: 0.35, ease: 'power2.out' })}
          />
          {q && (
            <button type="button" className="rw-clear" ref={popIn} onClick={() => change(setQ)('')} aria-label="Hapus pencarian">
              <X size={17} />
            </button>
          )}
        </div>

        <div className="rw-row">
          <div className="rw-chips" role="group" aria-label="Jenis aksi">
            <button type="button" className={`rw-chip ${type === 'all' ? 'on' : ''}`} onClick={() => change(setType)('all')}>
              Semua <b>{base.length}</b>
            </button>
            {Object.entries(TYPES).map(([k, t]) => (
              <button key={k} type="button" className={`rw-chip a-${k} ${type === k ? 'on' : ''}`} onClick={() => change(setType)(k)} title={t.hint}>
                <i aria-hidden="true" /> {t.label} <b>{counts[k] || 0}</b>
              </button>
            ))}
          </div>
        </div>

        <div className="rw-row rw-selects">
          <div className="field">
            <label htmlFor="rw-period">Waktu</label>
            <select id="rw-period" value={period} onChange={(e) => change(setPeriod)(e.target.value)}>
              {PERIODS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="rw-user">Oleh</label>
            <select id="rw-user" value={user} onChange={(e) => change(setUser)(e.target.value)}>
              <option value="all">Semua pengguna</option>
              {users.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
          </div>
          {filtered && (
            <button type="button" className="btn ghost" onClick={reset}>
              <X size={16} aria-hidden="true" /> Reset filter
            </button>
          )}
          <span className="rw-spacer" />
          {role.remove && shown.length > 0 && (
            <>
              <label className="rw-all">
                <input type="checkbox" checked={picked.length === shown.length} onChange={toggleAll} /> Pilih semua ({shown.length})
              </label>
              <button className="btn danger" disabled={!picked.length} onClick={remove}>
                Hapus ({picked.length})
              </button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="card">
          <SkeletonRows rows={6} />
        </div>
      ) : !logs.length ? (
        <div className="card" ref={fadeIn}>
          <Empty icon={Activity} title="Belum ada riwayat">
            <p className="muted">Upload Excel, input WH, dan perubahan data akan tercatat di sini.</p>
          </Empty>
        </div>
      ) : !shown.length ? (
        <div className="card" ref={fadeIn}>
          <Empty icon={SearchX} title="Tidak ada catatan yang cocok">
            <p className="muted">Coba kata kunci lain atau perluas rentang waktu.</p>
            <button type="button" className="btn ghost" onClick={reset}>
              Reset filter
            </button>
          </Empty>
        </div>
      ) : (
        <div className="rw-feed" ref={feedRef}>
          {groups.map((g) => {
            const label = dayLabel(g.key, today, yesterday)
            return (
              <section key={g.key} className="rw-day">
                <header className="rw-day-head">
                  <h2>{label.main}</h2>
                  {label.sub && <span className="muted">{label.sub}</span>}
                  <span className="rw-count">{g.items.length} aktivitas</span>
                </header>
                <ol className="rw-list">
                  {g.items.map(({ l, info, ts }) => {
                    const T = TYPES[l.type]
                    const Icon = T?.icon || Activity
                    return (
                      <li key={l.id} data-id={l.id} className={`rw-item a-${l.type} ${sel.includes(l.id) ? 'picked' : ''}`}>
                        <span className="rw-ico" aria-hidden="true">
                          <Icon size={18} />
                        </span>
                        <div className="rw-body">
                          <div className="rw-top">
                            <span className="rw-badge">{T?.label || l.type}</span>
                            <strong className="rw-title">
                              <Hl text={info.title} words={words} />
                            </strong>
                          </div>
                          {(info.po || info.so || info.kode || info.file || info.change) && (
                            <div className="rw-meta">
                              {info.po && (
                                <span className="rw-pill">
                                  PO <b><Hl text={info.po} words={words} /></b>
                                </span>
                              )}
                              {info.so && (
                                <span className="rw-pill">
                                  SO <b><Hl text={info.so} words={words} /></b>
                                </span>
                              )}
                              {info.kode && (
                                <span className="rw-pill">
                                  Kode <b><Hl text={info.kode} words={words} /></b>
                                </span>
                              )}
                              {info.file && (
                                <span className="rw-pill">
                                  File <b><Hl text={info.file} words={words} /></b>
                                </span>
                              )}
                              {info.change && (
                                <span className="rw-change">
                                  {info.change.from !== undefined && (
                                    <>
                                      <s>{info.change.from}</s> <ArrowRight size={14} aria-hidden="true" />{' '}
                                    </>
                                  )}
                                  <b>{info.change.to}</b>
                                  <span className="muted"> dari {info.change.of}</span>
                                </span>
                              )}
                            </div>
                          )}
                          {info.extra && (
                            <p className="rw-extra">
                              <Hl text={info.extra} words={words} />
                            </p>
                          )}
                          <div className="rw-foot">
                            <span className="rw-user">
                              <i style={{ '--h': hue(l.by || '?') }}>{(l.by || '?').slice(0, 1).toUpperCase()}</i>
                              <Hl text={l.by} words={words} />
                            </span>
                            <span>{new Date(ts).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')}</span>
                            <span className="muted">{relative(ts, now)}</span>
                          </div>
                        </div>
                        {role.remove && (
                          <input type="checkbox" className="rw-check" checked={sel.includes(l.id)} onChange={(e) => {
                            toggle(l.id)
                            pulse(e.target.closest('li'))
                          }} aria-label="Pilih catatan" />
                        )}
                      </li>
                    )
                  })}
                </ol>
              </section>
            )
          })}
          {shown.length > visible.length && (
            <div className="rw-more">
              <button type="button" className="btn ghost" onClick={() => setLimit((n) => n + 40)}>
                Tampilkan {Math.min(40, shown.length - visible.length)} lagi ({shown.length - visible.length} tersisa)
              </button>
            </div>
          )}
        </div>
      )}
      {dialog}
    </>
  )
}
