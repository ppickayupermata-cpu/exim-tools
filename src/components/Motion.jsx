import { useEffect, useLayoutEffect, useRef } from 'react'
import { gsap, reducedMotion } from '../lib/motion.js'

// Bar progres: tumbuh dari 0 saat pertama tampil, lalu bergeser halus bila nilainya berubah.
//  mode "width" (bar buatan sendiri) atau "scale" (ProgressBar umum, transform-origin kiri).
export function Fill({ pct, mode = 'width', className, style }) {
  const ref = useRef(null)
  const first = useRef(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const p = Math.max(0, Math.min(100, Number(pct) || 0))
    const to = mode === 'scale' ? { scaleX: p / 100 } : { width: `${p}%` }
    if (reducedMotion()) {
      gsap.set(el, to)
      return undefined
    }
    let tw
    if (first.current) {
      tw = gsap.fromTo(el, mode === 'scale' ? { scaleX: 0 } : { width: '0%' }, { ...to, duration: 1, delay: 0.15, ease: 'power3.out' })
    } else {
      tw = gsap.to(el, { ...to, duration: 0.6, ease: 'power2.out' })
    }
    first.current = false
    return () => tw.kill()
  }, [pct, mode])
  return <span ref={ref} className={className} style={style} />
}

// Angka berhitung naik/turun ke nilai baru
export function CountUp({ value, format }) {
  const ref = useRef(null)
  const prev = useRef(0)
  const fmt = format || ((n) => String(Math.round(n)))
  useLayoutEffect(() => {
    const el = ref.current
    const to = Number(value) || 0
    if (!el) return undefined
    if (reducedMotion() || prev.current === to) {
      el.textContent = fmt(to)
      prev.current = to
      return undefined
    }
    const o = { v: prev.current }
    const tw = gsap.to(o, {
      v: to,
      duration: 0.9,
      ease: 'power2.out',
      onUpdate: () => {
        el.textContent = fmt(Math.round(o.v))
      },
      onComplete: () => {
        prev.current = to
        el.textContent = fmt(to)
      },
    })
    return () => tw.kill()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return <span ref={ref}>{fmt(Number(value) || 0)}</span>
}

// Sorot singkat saat nilai berubah (mis. qty berpindah WH -> Vendor -> RR), supaya perubahan tidak terasa tiba-tiba
export function Flash({ value, children, className }) {
  const ref = useRef(null)
  const prev = useRef(value)
  useEffect(() => {
    if (prev.current === value) return
    prev.current = value
    if (reducedMotion() || !ref.current) return
    gsap.fromTo(
      ref.current,
      { backgroundColor: 'rgba(242, 176, 30, 0.6)', scale: 1.14 },
      { backgroundColor: 'rgba(242, 176, 30, 0)', scale: 1, duration: 1.1, ease: 'power2.out', clearProps: 'backgroundColor,transform' },
    )
  }, [value])
  return (
    <span ref={ref} className={className} style={{ display: 'inline-block', borderRadius: 4, padding: '0 2px' }}>
      {children}
    </span>
  )
}
