import {
  ArrowLeftRight,
  ChartColumn,
  LayoutDashboard,
  LogOut,
  PiggyBank,
  Tags,
} from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, end: false },
  { to: '/budgets', label: 'Budgets', icon: PiggyBank, end: false },
  { to: '/reports', label: 'Reports', icon: ChartColumn, end: false },
  { to: '/categories', label: 'Categories', icon: Tags, end: false },
]

export default function AppLayout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const shouldReduceMotion = useReducedMotion()

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  const initials = user?.name
    ?.split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  return (
    <div className="min-h-screen bg-bg text-text">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-60 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:shadow-primary/25"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b border-border/80 bg-surface/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-5 pt-3 pb-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-md bg-gradient-to-br from-primary to-primary-hover ring-1 ring-white/10 flex items-center justify-center shadow-lg shadow-primary/25">
                <span className="text-white font-bold leading-none">V</span>
              </div>
              <span className="font-semibold text-lg tracking-tight">Vaultora</span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <div
                className="hidden sm:flex items-center gap-2.5 rounded-full border border-border bg-surface-2/60 py-1 pl-1 pr-3"
                title={user?.name}
              >
                <span
                  className="w-7 h-7 rounded-full bg-primary-soft text-primary text-xs font-semibold flex items-center justify-center ring-1 ring-primary/20"
                  aria-hidden="true"
                >
                  {initials}
                </span>
                <span className="text-sm text-text-muted max-w-40 truncate">{user?.name}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-sm text-text-muted hover:text-text bg-surface-2/40 hover:bg-surface-2 border border-border hover:border-text-muted/60 rounded-md px-3 py-1.5 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                Sign out
              </button>
            </div>
          </div>

          <nav aria-label="Primary" className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-md px-2.5 sm:px-3 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-primary-soft text-primary shadow-sm shadow-primary/10 ring-1 ring-primary/20'
                      : 'text-text-muted hover:text-text hover:bg-surface-2'
                  }`
                }
              >
                <item.icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <motion.main
        key={location.pathname}
        id="main-content"
        initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="max-w-5xl mx-auto px-4 sm:px-5 py-7 sm:py-10"
      >
        {children}
      </motion.main>
    </div>
  )
}
