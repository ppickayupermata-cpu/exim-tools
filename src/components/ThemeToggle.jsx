import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Moon, Sun, SunMoon } from 'lucide-react'
import { Draggable } from 'gsap/Draggable'
import { gsap, reducedMotion } from '../lib/motion.js'
import { THEMES, getTheme, setTheme } from '../lib/theme.js'

gsap.registerPlugin(Draggable)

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
  const [preview, setPreview] = useState(null)
  const root = useRef(null)
  const thumb = useRef(null)
  const drag = useRef(null)
  const first = useRef(true)
  const live = useRef({ theme, preview: null })
  live.current.theme = theme

  const index = THEMES.indexOf(theme)
  const shown = preview ?? index
  const ThumbIcon = OPTIONS[shown].Icon

  const apply = (id, origin) => {
    if (id === live.current.theme) return
    setTheme(id, origin)
    setThemeState(id)
  }

  useLayoutEffect(() => {
    const btn = root.current?.querySelectorAll('button')[index]
    if (!btn || !thumb.current) return undefined
    const x = btn.offsetLeft
    if (first.current || reducedMotion()) {
      gsap.set(thumb.current, { x })
      drag.current?.update()
    } else {
      gsap.to(thumb.current, { x, duration: 0.55, ease: 'back.out(1.6)', onComplete: () => drag.current?.update() })
      const spin = SPIN[theme]
      gsap.fromTo(thumb.current.querySelector('svg'), spin.from, { ...spin.to, clearProps: 'transform' })
    }
    first.current = false
    return undefined
  }, [theme, index])

  useLayoutEffect(() => {
    if (preview === null || reducedMotion()) return
    gsap.fromTo(thumb.current.querySelector('svg'), { scale: 0.55, rotate: -60 }, { scale: 1, rotate: 0, duration: 0.35, ease: 'back.out(2.4)', clearProps: 'transform' })
  }, [preview])

  useEffect(() => {
    const el = thumb.current
    const box = root.current
    const btns = box.querySelectorAll('button')
    const base = btns[0].offsetLeft
    const step = btns[1].offsetLeft - btns[0].offsetLeft
    const last = btns.length - 1
    const nearest = (x) => Math.max(0, Math.min(last, Math.round((x - base) / step)))
    const [d] = Draggable.create(el, {
      type: 'x',
      bounds: { minX: base, maxX: base + step * last },
      minimumMovement: 3,
      cursor: 'grab',
      activeCursor: 'grabbing',
      onPress() {
        gsap.to(el, { scale: 1.12, duration: 0.2, ease: 'power2.out' })
      },
      onRelease() {
        gsap.to(el, { scale: 1, duration: 0.45, ease: 'elastic.out(1, 0.5)' })
      },
      onDrag() {
        const i = nearest(this.x)
        if (i !== live.current.preview) {
          live.current.preview = i
          setPreview(i)
        }
      },
      onDragEnd() {
        const i = nearest(this.x)
        live.current.preview = null
        setPreview(null)
        const id = THEMES[i]
        if (id === live.current.theme) {
          gsap.to(el, { x: base + i * step, duration: 0.45, ease: 'back.out(1.8)', onComplete: () => d.update() })
          return
        }
        const r = box.getBoundingClientRect()
        gsap.set(el, { x: base + i * step })
        d.update()
        apply(id, { x: r.left + base + i * step + 18, y: r.top + r.height / 2 })
      },
    })
    drag.current = d
    return () => {
      d.kill()
      drag.current = null
    }
  }, [])

  const choose = (id, e) => {
    const r = e.currentTarget.getBoundingClientRect()
    apply(id, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
  }

  const onKeyDown = (e) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = THEMES[(index + dir + THEMES.length) % THEMES.length]
    const r = root.current.getBoundingClientRect()
    apply(next, { x: r.left + r.width / 2, y: r.top + r.height / 2 })
    root.current.querySelectorAll('button')[THEMES.indexOf(next)].focus()
  }

  return (
    <div className="theme-toggle" role="radiogroup" aria-label="Tema tampilan" ref={root} onKeyDown={onKeyDown}>
      {OPTIONS.map(({ id, label, Icon }, i) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={theme === id}
          tabIndex={theme === id ? 0 : -1}
          className={`tt-opt ${shown === i ? 'under' : ''}`}
          title={label}
          onClick={(e) => choose(id, e)}
        >
          <Icon size={18} aria-hidden="true" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
      <span className="tt-thumb" ref={thumb} aria-hidden="true">
        <ThumbIcon size={18} />
      </span>
    </div>
  )
}
