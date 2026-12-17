import { Fill } from './Motion.jsx'
import { gsap, reducedMotion } from '../lib/motion.js'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, CircleDashed, CircleDot, Info, Lock, RefreshCw, X } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { monthLabel, num, pct, scheduleNote, STATUS_LABEL, statusOf } from '../lib/format.js'

export function Skeleton({ w, h = 16, className = '', style }) {
  return <span className={`skel ${className}`} style={{ width: w, height: h, ...style }} aria-hidden="true" />
}

export function SkeletonRows({ rows = 6 }) {
  return (
    <div className="skel-rows" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skel-row">
          <Skeleton w="28%" />
          <Skeleton w="12%" />
          <Skeleton w="22%" />
          <Skeleton w="10%" />
          <Skeleton w="14%" />
        </div>
      ))}
    </div>
  )
}

export function StatusBadge({ order }) {
  const s = statusOf(order)
  const Icon = s === 'close' ? CheckCircle2 : s === 'partial' ? CircleDot : s === 'over' ? AlertTriangle : CircleDashed
  return (
    <span className={`badge ${s}`}>
      <Icon size={14} aria-hidden="true" />
      {STATUS_LABEL[s]}
    </span>
  )
}

// Status di atas, keterangan jadwal di bawahnya (split view)
export function StatusCell({ order }) {
  const note = scheduleNote(order)
  return (
    <div className="status-split">
      <StatusBadge order={order} />
      <span className={`note ${note.tone}`}>{note.text}</span>
    </div>
  )
}

// Keterangan tambahan: disembunyikan secara bawaan, tampil saat ikon i diklik
export function Hint({ children }) {
  const [open, setOpen] = useState(false)
  return (
    <span className="hint">
      <button type="button" className="hint-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Tampilkan keterangan" title="Keterangan">
        <Info size={15} aria-hidden="true" />
      </button>
      {open && (
        <span className="hint-text" role="note">
          {children}
        </span>
      )}
    </span>
  )
}

export function ProgressBar({ value, max, tone }) {
  const p = pct(value, max)
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={p}>
      <Fill mode="scale" pct={p} className={tone} />
    </div>
  )
}

export function ErrorBox({ error, onRetry }) {
  return (
    <div className="empty-state error">
      <AlertTriangle size={28} aria-hidden="true" />
      <p>{error?.message || 'Terjadi kesalahan'}</p>
      {onRetry && (
        <button className="btn ghost" onClick={() => onRetry()}>
          <RefreshCw size={16} /> Coba lagi
        </button>
      )}
    </div>
  )
}

export function Empty({ icon: Icon, title, children }) {
  return (
    <div className="empty-state">
      {Icon && <Icon size={28} aria-hidden="true" />}
      <strong>{title}</strong>
      {children}
    </div>
  )
}

// Navigasi bulan: tombol bulan sebelumnya / berikutnya + pilihan bulan
export function MonthNav() {
  const { months, loading, month, setMonth } = useApp()
  if (loading) return <Skeleton w={300} h={42} />
  if (!months.length) return null
  const idx = months.findIndex((m) => m.month === month)
  const prev = idx > 0 ? months[idx - 1] : null
  const next = idx >= 0 && idx < months.length - 1 ? months[idx + 1] : null
  return (
    <div className="month-nav">
      <button className="btn ghost icon" disabled={!prev} onClick={() => prev && setMonth(prev.month)} aria-label="Bulan sebelumnya">
        <ChevronLeft size={20} />
      </button>
      <label className="month-select">
        <span className="sr-only">Pilih bulan</span>
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          {months.map((m) => (
            <option key={m.month} value={m.month}>
              {monthLabel(m.month)} ({m.orders} PO)
            </option>
          ))}
        </select>
      </label>
      <button className="btn ghost icon" disabled={!next} onClick={() => next && setMonth(next.month)} aria-label="Bulan berikutnya">
        <ChevronRight size={20} />
      </button>
    </div>
  )
}

export function Modal({ title, onClose, children, tone }) {
  const ref = useRef(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose // onClose boleh berubah tiap render tanpa memicu efek di bawah
  useEffect(() => {
    const prev = document.activeElement
    ref.current?.focus()
    // animasi masuk alert: latar memudar, kotak naik + membesar halus
    let tl
    if (!reducedMotion() && ref.current) {
      tl = gsap.timeline()
      tl.fromTo(ref.current.parentElement, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.22, ease: 'power1.out', clearProps: 'opacity,visibility' }, 0)
      tl.fromTo(ref.current, { y: 28, scale: 0.95, autoAlpha: 0 }, { y: 0, scale: 1, autoAlpha: 1, duration: 0.4, ease: 'back.out(1.5)', clearProps: 'transform,opacity,visibility' }, 0.02)
    }
    const onKey = (e) => e.key === 'Escape' && closeRef.current()
    window.addEventListener('keydown', onKey)
    // kunci scroll halaman di belakang selama alert terbuka (agar yang bergulir adalah isi alert)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      tl?.kill()
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
      if (prev && prev !== document.body && document.contains(prev)) prev.focus?.()
    }
  }, [])
  // Dirender di <body> agar selalu di lapisan paling depan (tidak terkurung stacking context halaman)
  return createPortal(
    <div className="modal-wrap" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${tone || ''}`} role="alertdialog" aria-modal="true" aria-labelledby="modal-title" tabIndex={-1} ref={ref}>
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Tutup">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}

export const Qty = ({ children }) => <span className="tnum">{typeof children === 'number' ? num(children) : children}</span>

export function NoAccess() {
  return (
    <div className="card">
      <Empty icon={Lock} title="Akun ini tidak punya akses ke halaman ini">
        <p className="muted">Hubungi PPIC bila Anda memerlukan akses.</p>
      </Empty>
    </div>
  )
}

// Pemakaian: const { confirm, dialog } = useConfirm()
//   if (!(await confirm({ title, message, confirmLabel, danger: true }))) return
//   ... render {dialog} di dalam komponen
export function useConfirm() {
  const [st, setSt] = useState(null)
  const cur = useRef(null)
  const confirm = (opts) =>
    new Promise((res) => {
      cur.current?.(false)
      cur.current = res
      setSt(opts)
    })
  const close = (v) => {
    cur.current?.(v)
    cur.current = null
    setSt(null)
  }
  const dialog = st && (
    <Modal title={st.title} onClose={() => close(false)} tone={st.danger ? 'danger' : ''}>
      <div className="modal-body">
        <p>{st.message}</p>
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={() => close(false)}>
          {st.cancelLabel || 'Batal'}
        </button>
        <button className={`btn ${st.danger ? 'danger' : 'primary'}`} onClick={() => close(true)}>
          {st.confirmLabel || 'Ya'}
        </button>
      </div>
    </Modal>
  )
  return { confirm, dialog }
}
