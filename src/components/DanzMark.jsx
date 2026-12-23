import { useEffect, useRef, useState } from 'react'
import { gsap, reducedMotion } from '../lib/motion.js'

const LOGO = 'https://files.catbox.moe/ktmmku.jpg'
const LINK = 'https://danztech.vercel.app/portofolio'

export default function DanzMark() {
  const root = useRef(null)
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    const el = root.current
    if (!el || reducedMotion()) return undefined
    const q = (s) => el.querySelector(s)
    const ctx = gsap.context(() => {
      gsap.set(q('.dz-ring'), { xPercent: -50, yPercent: -50 })
      gsap.from(el, { autoAlpha: 0, x: 26, scale: 0.88, duration: 0.9, delay: 0.5, ease: 'power3.out', clearProps: 'opacity,visibility,transform' })

      const spin = gsap.to(q('.dz-ring'), { rotation: 360, duration: 5, repeat: -1, ease: 'none' })

      gsap.fromTo(q('.dz-shine'), { xPercent: -160 }, { xPercent: 420, duration: 1.1, ease: 'power2.inOut', repeat: -1, repeatDelay: 4.2, delay: 1.8 })

      gsap.to(q('.dz-name'), { backgroundPosition: '200% 0', duration: 3.2, repeat: -1, ease: 'none' })

      gsap.to(q('.dz-photo'), { boxShadow: '0 0 0 2px #e8b923, 0 0 22px rgba(255, 214, 102, 0.95)', duration: 1.2, repeat: -1, yoyo: true, ease: 'sine.inOut' })

      el.querySelectorAll('.dz-spark').forEach((s, i) => {
        const tl = gsap.timeline({ repeat: -1, repeatDelay: 1.2 + i * 0.9, delay: 0.9 + i * 0.7 })
        tl.fromTo(s, { autoAlpha: 0, scale: 0.2, rotate: -30 }, { autoAlpha: 1, scale: 1, rotate: 45, duration: 0.35, ease: 'back.out(2.5)' }).to(s, { autoAlpha: 0, scale: 0.3, rotate: 120, duration: 0.45, ease: 'power2.in' }, '+=0.12')
      })

      const a = q('.dz-tag .a')
      const b = q('.dz-tag .b')
      gsap.set(b, { autoAlpha: 0 })
      gsap
        .timeline({ repeat: -1 })
        .to(a, { autoAlpha: 0, y: -4, duration: 0.6, ease: 'power2.in' }, 2.8)
        .fromTo(b, { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 3.1)
        .to(b, { autoAlpha: 0, y: -4, duration: 0.6, ease: 'power2.in' }, 6)
        .fromTo(a, { autoAlpha: 0, y: 4 }, { autoAlpha: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 6.3)
        .to({}, { duration: 0.6 })

      const over = () => {
        gsap.to(spin, { timeScale: 6, duration: 0.5, ease: 'power2.out' })
        gsap.to(el, { y: -2, scale: 1.04, duration: 0.35, ease: 'back.out(2)' })
        gsap.to(q('.dz-photo img'), { scale: 1.12, duration: 0.5, ease: 'power3.out' })
      }
      const out = () => {
        gsap.to(spin, { timeScale: 1, duration: 0.8, ease: 'power2.inOut' })
        gsap.to(el, { y: 0, scale: 1, duration: 0.5, ease: 'power3.out' })
        gsap.to(q('.dz-photo img'), { scale: 1, duration: 0.6, ease: 'power3.out' })
      }
      el.addEventListener('pointerenter', over)
      el.addEventListener('pointerleave', out)
      el.addEventListener('focus', over)
      el.addEventListener('blur', out)
    }, el)
    return () => ctx.revert()
  }, [])

  return (
    <a ref={root} className="dz" href={LINK} target="_blank" rel="noopener noreferrer" aria-label="Danz Tech, buka portofolio di tab baru">
      <span className="dz-ring" aria-hidden="true" />
      <span className="dz-photo" aria-hidden="true">
        {broken ? <b>D</b> : <img src={LOGO} alt="" width="36" height="36" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />}
      </span>
      <span className="dz-text" aria-hidden="true">
        <b className="dz-name">Danz Tech</b>
        <small className="dz-tag">
          <span className="a">Portfolio</span>
          <span className="b">Crafted by Danz</span>
        </small>
      </span>
      <i className="dz-spark s1" aria-hidden="true" />
      <i className="dz-spark s2" aria-hidden="true" />
      <i className="dz-spark s3" aria-hidden="true" />
      <span className="dz-shine" aria-hidden="true" />
    </a>
  )
}
