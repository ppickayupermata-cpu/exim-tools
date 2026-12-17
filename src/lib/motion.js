import { useLayoutEffect, useRef } from 'react'
import gsap from 'gsap'

export { gsap }

// Hormati pengaturan "kurangi gerakan" di perangkat: animasi dilewati, tampilan langsung final.
export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Munculkan elemen berurutan (fade + naik sedikit). Pasang `ref` di wadahnya; animasi diputar tiap `deps` berubah.
//   const rows = useStagger('tr', [loading, month], { limit: 25, y: 8, stagger: 0.02 })  ->  <tbody ref={rows}>
export function useStagger(selector, deps, opts = {}) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || reducedMotion()) return undefined
    const els = [...root.querySelectorAll(selector)].slice(0, opts.limit ?? 30)
    if (!els.length) return undefined
    const tw = gsap.fromTo(
      els,
      { autoAlpha: 0, y: opts.y ?? 12 },
      { autoAlpha: 1, y: 0, duration: opts.duration ?? 0.45, stagger: opts.stagger ?? 0.04, delay: opts.delay ?? 0, ease: 'power3.out', clearProps: 'opacity,visibility,transform' },
    )
    return () => {
      tw.kill()
      gsap.set(els, { clearProps: 'opacity,visibility,transform' })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return ref
}

// Toast masuk dari kanan (dipasang sebagai ref callback)
export function toastIn(el) {
  if (!el || el.dataset.in) return
  el.dataset.in = '1'
  if (reducedMotion()) return
  gsap.from(el, { x: 56, autoAlpha: 0, duration: 0.45, ease: 'power3.out', clearProps: 'transform,opacity,visibility' })
}
