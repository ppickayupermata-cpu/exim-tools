import { useLayoutEffect, useRef, useState } from 'react'
import { Moon, Sun, SunMoon } from 'lucide-react'
import { gsap, reducedMotion } from '../lib/motion.js'
import { THEMES, getTheme, setTheme } from '../lib/theme.js'

const OPTIONS = [
  { id: 'default', label: 'Default', Icon: SunMoon },
  { id: 'light', label: 'Terang', Icon: Sun },
  { id: 'dark', label: 'Gelap', Icon: Moon },
]

const SPIN = {
  default: { from: { rotate: -180, scale: 0.5 }, to: { rotate: 0, scale: 1, duration: 0.7, ease: 'back.out(2)' } },
  light: { from: { rotate: -120, scale: 0.4 }, to: { rotate: 0, scale: 1, duration: 0.8, ease: 'elastic.out(1, 0.5)' } },
  dark: { from: { rotate: 50, scale: 0.4, y: 6 }, to: { rotate: 0, scale: 1, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.55)' } },
}

export default function ThemeToggle() {
  const [theme, setThemeState] = useState(getTheme)
  const root = useRef(null)
  const thumb = useRef(null)
  const first = useRef(true)

  useLayoutEffect(() => {
    const index = THEMES.indexOf(theme)
    const btn = root.current?.querySelectorAll('button')[index]
    if (!btn || !thumb.current) return
    const x = btn.offsetLeft
    if (first.current || reducedMotion()) {
      gsap.set(thumb.current, { x })
    } else {
      gsap.to(thumb.current, { x, duration: 0.55, ease: 'back.out(1.6)' })
      const icon = btn.querySelector('svg')
      const spin = SPIN[theme]
      gsap.fromTo(icon, spin.from, { ...spin.to, clearProps: 'transform' })
    }
    first.current = false
  }, [theme])

  const choose = (id, e) => {
    const r = e.currentTarget.getBoundingClientRect()
    setTheme(id, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
    setThemeState(id)
  }

  return (
    <div className="theme-toggle" role="radiogroup" aria-label="Tema tampilan" ref={root}>
      <span className="tt-thumb" ref={thumb} aria-hidden="true" />
      {OPTIONS.map(({ id, label, Icon }) => (
        <button key={id} type="button" role="radio" aria-checked={theme === id} className={`tt-opt ${theme === id ? 'on' : ''}`} title={label} onClick={(e) => choose(id, e)}>
          <Icon size={18} aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  )
}
