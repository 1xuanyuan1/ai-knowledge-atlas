import { BookMarked, BrainCircuit, ClipboardCheck, Cloud, LibraryBig, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'

const navItems = [
  { to: '/', label: '知识地图', icon: BrainCircuit, end: true },
  { to: '/knowledge', label: '知识点', icon: LibraryBig },
  { to: '/practice', label: '模拟答题', icon: ClipboardCheck },
  { to: '/review', label: '错题复盘', icon: BookMarked },
]

export function Layout() {
  const [open, setOpen] = useState(false)
  return (
    <div className="site-shell">
      <header className="site-header">
        <NavLink className="brand" to="/" onClick={() => setOpen(false)}>
          <span className="brand-star" aria-hidden="true">☆</span>
          <span>
            <strong>AI 知识图鉴</strong>
            <small>KNOWLEDGE ATLAS</small>
          </span>
        </NavLink>
        <button
          className="menu-button"
          type="button"
          aria-label={open ? '关闭导航' : '打开导航'}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <nav className={open ? 'main-nav is-open' : 'main-nav'} aria-label="主导航">
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? 'nav-link active' : 'nav-link')}
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="site-main">
        <Outlet />
      </main>
      <footer className="site-footer">
        <span>从概念到落地，把 AI 知识真正连成图。</span>
        <span className="cloud-note"><Cloud size={15} /> 学习数据由 Supabase 云端保存</span>
      </footer>
    </div>
  )
}
