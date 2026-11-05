import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { ChevronDown, LogOut, Menu, X } from 'lucide-react'
import { useApp } from './AppContext.jsx'
import { GROUPS } from '../projects.js'

const isMobile = () => window.matchMedia('(max-width: 768px)').matches
const readCollapsed = () => {
  try {
    return localStorage.getItem('app.nav') === 'closed'
  } catch {
    return false
  }
}

function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark" aria-hidden="true" />
      <strong>Exim Tools</strong>
    </div>
  )
}

export default function Layout({ onLogout }) {
  const [drawer, setDrawer] = useState(false) // HP: menu geser
  const [collapsed, setCollapsed] = useState(readCollapsed) // desktop: sidebar disembunyikan
  const [openGroups, setOpenGroups] = useState({})
  const { pathname } = useLocation()
  const { toasts, user, role, error, clearError } = useApp()

  const toggleNav = () => {
    if (isMobile()) return setDrawer((v) => !v)
    setCollapsed((v) => {
      try {
        localStorage.setItem('app.nav', v ? 'open' : 'closed')
      } catch {
        /* penyimpanan tidak tersedia */
      }
      return !v
    })
  }

  useEffect(() => setDrawer(false), [pathname])
  // kunci scroll halaman saat menu geser terbuka di HP; tutup bila layar melebar
  useEffect(() => {
    document.body.style.overflow = drawer ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [drawer])
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)')
    const on = () => !mq.matches && setDrawer(false)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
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
    <div className={`shell ${collapsed ? 'nav-closed' : ''}`}>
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
                      <NavLink key={path} to={path ? `${g.base}/${path}` : g.base} end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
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
          <button className="icon-btn" onClick={toggleNav} aria-label="Buka atau sembunyikan menu" aria-expanded={drawer || !collapsed} title="Menu">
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
        </header>
        <main className="main">
          {error && (
            <div className="notice err" role="alert">
              <span className="grow">{error}</span>
              <button className="icon-btn small" onClick={clearError} aria-label="Tutup pesan">
                <X size={16} />
              </button>
            </div>
          )}
          <div key={pathname} className="page">
            <Outlet />
          </div>
        </main>
      </div>

      <div className="toasts" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.kind}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  )
}
