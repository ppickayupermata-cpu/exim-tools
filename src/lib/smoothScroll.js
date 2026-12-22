import Lenis from 'lenis'

export function initSmoothScroll() {
  const lenis = new Lenis({
    autoRaf: true,
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    allowNestedScroll: true,
  })
  const sync = () => (document.body.style.overflow === 'hidden' ? lenis.stop() : lenis.start())
  const observer = new MutationObserver(sync)
  observer.observe(document.body, { attributes: true, attributeFilter: ['style'] })
  return () => {
    observer.disconnect()
    lenis.destroy()
  }
}
