import { Suspense, useEffect, useState } from 'react'
import { gsap, reducedMotion, toastIn, useStagger } from '../lib/motion.js'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import DanzMark from './DanzMark.jsx'
import { GROUPS } from '../projects.js'
import { prefetchIdle, prefetchPath } from '../lib/pages.js'

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true" />
      <strong>Exim Tools</strong>
    </div>
  )
}

export default function Layout({ onLogout }) {
  const [drawer, setDrawer] = useState(false)
  const [openGroups, setOpenGroups] = useState({})
  const { pathname } = useLocation()
  const { toasts, user, role, error, clearError } = useApp()

  const toggleNav = () => setDrawer((v) => !v)
  const mainRef = useStagger(':scope > .page-wrap > *', [pathname], { limit: 8, y: 18, stagger: 0.07, duration: 0.55 })
  useEffect(() => {
    if (!drawer || reducedMotion()) return undefined
    const items = document.querySelectorAll('.sidebar .nav-link, .sidebar .nav-group > button, .sidebar .user-box')
    const tw = gsap.fromTo(items, { x: -18, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.4, stagger: 0.04, delay: 0.12, ease: 'power3.out', clearProps: 'transform,opacity,visibility' })
    return () => tw.kill()
  }, [drawer])

  useEffect(() => setDrawer(false), [pathname])
  useEffect(() => {
    const paths = GROUPS.flatMap((g) => g.items.filter((i) => !i.need || role[i.need]).map((i) => i.path))
    return prefetchIdle(paths)
  }, [])
  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [drawer])
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setDrawer(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.need || role[i.need]) }))
  const active = groups.find((g) => pathname === g.base || pathname.startsWith(g.base + '/'))
  const isOpen = (g) => openGroups[g.id] ?? active?.id === g.id
  const current = active?.items.find((i) => pathname === (i.path ? `${active.base}/${i.path}` : active.base))

  return (
    <div className="shell">
      <div className={`overlay ${drawer ? 'show' : ''}`} onClick={() => setDrawer(false)} />
      <aside className={`sidebar ${drawer ? 'is-open' : ''}`} aria-label="Menu utama">
        <div className="sidebar-head">
          <button className="icon-btn close-nav" onClick={() => setDrawer(false)} aria-label="Tutup menu">
            <Menu size={22} />
          </button>
          <Brand />
        </div>
        <nav>
          {groups.map((g) => {
            const open = isOpen(g)
            const GIcon = g.icon
            return (
              <div key={g.id} className="nav-group">
                <button className={`group-btn ${active?.id === g.id ? 'on' : ''}`} onClick={() => setOpenGroups((s) => ({ ...s, [g.id]: !open }))} aria-expanded={open}>
                  <GIcon size={19} aria-hidden="true" />
                  <span>{g.label}</span>
                  <ChevronDown size={16} className={`chev ${open ? 'up' : ''}`} aria-hidden="true" />
                </button>
                {open && (
                  <div className="group-items">
                    {g.items.map(({ path, label, icon: Icon }) => (
                      <NavLink key={path} to={path ? `${g.base}/${path}` : g.base} end onMouseEnter={() => prefetchPath(path)} onFocus={() => prefetchPath(path)} onTouchStart={() => prefetchPath(path)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                        <Icon size={18} aria-hidden="true" />
                        {label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </nav>
        <div className="sidebar-foot">
          <p>
            <strong>{user.username}</strong>
            <small>{role.label}</small>
          </p>
          <button className="btn side-btn" onClick={onLogout}>
            <LogOut size={17} aria-hidden="true" /> Keluar
          </button>
        </div>
      </aside>

      <div className="content-col">
        <header className="topbar">
          <button className="icon-btn" onClick={toggleNav} aria-label="Buka atau sembunyikan menu" aria-expanded={drawer} title="Menu">
            <Menu size={22} />
          </button>
          <span className="crumb">
            {active ? (
              <>
                <span className="muted">{active.label}</span>
                {current && <b>{current.label}</b>}
              </>
            ) : (
              <b>Exim Tools</b>
            )}
          </span>
          <ThemeToggle />
          <DanzMark />
        </header>
        <main className="main" ref={mainRef}>
          {error && (
            <div className="notice err" role="alert">
              <span className="grow">{error}</span>
              <button className="icon-btn small" onClick={clearError} aria-label="Tutup pesan">
                <X size={16} />
              </button>
            </div>
          )}
          <div key={pathname} className="page-wrap">
            <Suspense fallback={<div className="page-wrap" role="status" aria-busy="true"><p className="muted">Memuat halaman…</p></div>}>
              <Outlet />
            </Suspense>
          </div>
        </main>
      </div>

      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`} ref={toastIn}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  )
}
