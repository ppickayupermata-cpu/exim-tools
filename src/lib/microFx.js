import { gsap, reducedMotion } from './motion.js'

const PRESS = '.btn, .icon-btn, .chip, .seg button, .rail-tab, .tt-opt, .rw-chip, .rw-clear'
const HOVER = '.btn:not(:disabled), .icon-btn:not(:disabled)'
const POP = '.dl-pop, .notice, .field-error, .rinci-ok, .rinci-warn'

export function initMicroFx() {
  let held = null

  const down = (e) => {
    if (reducedMotion()) return
    const el = e.target.closest?.(PRESS)
    if (!el || el.disabled) return
    held = el
    gsap.to(el, { scale: 0.95, duration: 0.12, ease: 'power2.out', overwrite: 'auto' })
  }
  const up = () => {
    if (!held) return
    gsap.to(held, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.45)', overwrite: 'auto', clearProps: 'transform' })
    held = null
  }
  const over = (e) => {
    if (e.pointerType !== 'mouse' || reducedMotion()) return
    const el = e.target.closest?.(HOVER)
    if (el && !el.contains(e.relatedTarget)) gsap.to(el, { y: -1.5, duration: 0.25, ease: 'power2.out', overwrite: 'auto' })
    const link = e.target.closest?.('.nav-link:not(.active)')
    if (link && !link.contains(e.relatedTarget)) gsap.to(link, { x: 4, duration: 0.3, ease: 'power2.out', overwrite: 'auto' })
  }
  const out = (e) => {
    if (e.pointerType !== 'mouse') return
    const el = e.target.closest?.('.btn, .icon-btn, .nav-link')
    if (el && !el.contains(e.relatedTarget) && el !== held) gsap.to(el, { x: 0, y: 0, duration: 0.4, ease: 'power2.out', overwrite: 'auto', clearProps: 'transform' })
  }

  const observer = new MutationObserver((records) => {
    if (reducedMotion()) return
    for (const r of records) {
      for (const node of r.addedNodes) {
        if (node.nodeType !== 1 || !node.matches(POP)) continue
        const menu = node.matches('.dl-pop')
        gsap.fromTo(
          node,
          { autoAlpha: 0, y: menu ? -8 : -6, scale: menu ? 0.96 : 1, transformOrigin: 'top right' },
          { autoAlpha: 1, y: 0, scale: 1, duration: menu ? 0.28 : 0.35, ease: 'power3.out', clearProps: 'transform,opacity,visibility' },
        )
      }
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })

  document.addEventListener('pointerdown', down)
  document.addEventListener('pointerup', up)
  document.addEventListener('pointercancel', up)
  document.addEventListener('pointerover', over)
  document.addEventListener('pointerout', out)
  return () => {
    observer.disconnect()
    document.removeEventListener('pointerdown', down)
    document.removeEventListener('pointerup', up)
    document.removeEventListener('pointercancel', up)
    document.removeEventListener('pointerover', over)
    document.removeEventListener('pointerout', out)
  }
}
