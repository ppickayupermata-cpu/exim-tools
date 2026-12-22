import { gsap, reducedMotion } from './motion.js'

const KEY = 'kaca_theme'

export const THEMES = ['default', 'light', 'dark']
export const getTheme = () => document.documentElement.dataset.theme || 'default'

const commit = (theme) => {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem(KEY, theme)
  } catch {
  }
}

export function setTheme(next, origin) {
  if (next === getTheme()) return
  const root = document.documentElement
  if (reducedMotion()) return commit(next)
  if (!document.startViewTransition) {
    root.classList.add('theme-fade')
    commit(next)
    setTimeout(() => root.classList.remove('theme-fade'), 600)
    return
  }
  const x = origin?.x ?? window.innerWidth / 2
  const y = origin?.y ?? 0
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))
  root.style.setProperty('--rx', `${x}px`)
  root.style.setProperty('--ry', `${y}px`)
  root.style.setProperty('--reveal', '0px')
  const transition = document.startViewTransition(() => commit(next))
  transition.ready.then(() => {
    gsap.fromTo(root, { '--reveal': '0px' }, { '--reveal': `${radius}px`, duration: 0.85, ease: 'power3.inOut' })
  })
  transition.finished.finally(() => {
    gsap.killTweensOf(root)
    root.style.removeProperty('--reveal')
    root.style.removeProperty('--rx')
    root.style.removeProperty('--ry')
  })
}
