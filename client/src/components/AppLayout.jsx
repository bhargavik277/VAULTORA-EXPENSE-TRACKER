import { ArrowLeftRight, ChartColumn, LayoutDashboard, LogOut, PiggyBank, Tags } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useNavigate, useOutlet } from 'react-router-dom'

import { useAuth } from '../hooks/useAuth'
import { EASE_OUT } from '../lib/motion'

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
  const outlet = useOutlet()
  const content = children ?? outlet
  const shouldReduceMotion = useReducedMotion()
  const navRef = useRef(null)
  const [showNavFade, setShowNavFade] = useState(false)

  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const update = () => {
      const hasOverflow = nav.scrollWidth > nav.clientWidth + 1
      const atEnd = nav.scrollLeft + nav.clientWidth >= nav.scrollWidth - 2
      setShowNavFade(hasOverflow && !atEnd)
    }
    update()
    nav.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    observer?.observe(nav)
    return () => {
      nav.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
      observer?.disconnect()
    }
  }, [])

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

      <header className="sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-sm shadow-primary/20">
                <span className="text-white font-bold leading-none tracking-tight text-sm font-display">V</span>
              </div>
              <span className="font-display font-semibold text-lg tracking-tight">Vaultora</span>
            </div>

            <div className="flex items-center gap-3 sm:gap-4">
              <div
                className="hidden sm:flex items-center gap-2 rounded-full border border-border bg-surface-2/60 py-1 pl-1 pr-3.5"
                title={user?.name}
              >
                <span
                  className="w-7 h-7 rounded-full bg-primary text-white text-xs font-semibold flex items-center justify-center"
                  aria-hidden="true"
                >
                  {initials}
                </span>
                <span className="text-xs text-text-muted max-w-32 truncate font-medium">{user?.name}</span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 text-sm text-text-muted hover:text-text rounded-lg px-3 py-2 transition cursor-pointer hover:bg-surface-2"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </div>
          </div>

          <div className="relative -mb-px">
            <nav ref={navRef} aria-label="Primary" className="flex items-center gap-1 pb-3 overflow-x-auto">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `relative flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive ? 'text-white' : 'text-text-muted hover:text-text hover:bg-surface-2'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="nav-active"
                        className="absolute inset-0 rounded-lg bg-primary shadow-sm shadow-primary/20"
                        transition={{ duration: 0.3, ease: EASE_OUT }}
                        aria-hidden="true"
                      />
                    )}
                    <item.icon className="relative w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="relative">{item.label}</span>
                  </>
                )}
              </NavLink>
            ))}
            </nav>
            {showNavFade && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 bottom-3 w-10 bg-gradient-to-l from-surface via-surface/80 to-transparent transition-opacity sm:hidden"
              />
            )}
          </div>
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={location.pathname}
          id="main-content"
          initial={shouldReduceMotion ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.3, ease: EASE_OUT }}
          className="max-w-7xl mx-auto px-5 sm:px-8 py-8 sm:py-10"
        >
          {content}
        </motion.main>
      </AnimatePresence>
    </div>
  )
}
