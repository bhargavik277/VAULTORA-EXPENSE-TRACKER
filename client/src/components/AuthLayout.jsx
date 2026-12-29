import { motion, useReducedMotion } from 'framer-motion'
import { ShieldCheck, TrendingUp, Wallet } from 'lucide-react'

const COPYRIGHT_YEAR = new Date().getFullYear()

const highlights = [
  {
    icon: Wallet,
    title: 'Every expense in one place',
    text: 'Keep your spending organized and easy to review.',
  },
  {
    icon: TrendingUp,
    title: 'See where your money goes',
    text: 'Understand your habits with clear, simple insights.',
  },
  {
    icon: ShieldCheck,
    title: 'Protected by design',
    text: 'Argon2 password hashing and short-lived access tokens.',
  },
]

function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-primary to-primary-hover flex items-center justify-center shadow-lg shadow-primary-glow ring-1 ring-primary/20">
        <span className="text-white font-bold text-lg leading-none tracking-tight">V</span>
      </div>
      <span className="text-text font-semibold text-xl tracking-tight">Vaultora</span>
    </div>
  )
}

export default function AuthLayout({ title, subtitle, children }) {
  const shouldReduceMotion = useReducedMotion()
  return (
    <div className="min-h-screen bg-bg text-text flex">
      <aside className="hidden lg:flex lg:w-[52%] relative overflow-hidden border-r border-border bg-surface">
        {/* Editorial gradient composition */}
        <div className="absolute inset-0 bg-gradient-to-br from-surface via-surface-2 to-bg" />
        <div className="absolute -top-40 -left-24 w-[400px] h-[400px] rounded-full bg-primary/12 blur-[100px]" />
        <div className="absolute bottom-[-100px] right-[-60px] w-[320px] h-[320px] rounded-full bg-secondary/8 blur-[80px]" />

        <div className="relative z-10 flex flex-col justify-between p-14 w-full">
          <BrandMark />

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.55, ease: 'easeOut' }}
            className="max-w-lg"
          >
            <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold mb-4">
              Personal finance, reimagined
            </p>
            <h2 className="font-display text-5xl font-semibold leading-[1.05] tracking-tight">
              Your money,
              <span className="block text-primary">clearly in view.</span>
            </h2>
            <p className="mt-5 text-text-muted text-base leading-relaxed max-w-md">
              Vaultora is your personal expense dashboard. Track spending, stay on budget,
              and make confident decisions with clarity.
            </p>

            <ul className="mt-12 space-y-5">
              {highlights.map((item, i) => (
                <motion.li
                  key={item.title}
                  initial={shouldReduceMotion ? false : { opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.4, delay: shouldReduceMotion ? 0 : 0.15 + i * 0.08, ease: 'easeOut' }}
                  className="flex items-start gap-4"
                >
                  <div className="w-10 h-10 shrink-0 rounded-lg bg-primary-soft border border-primary/20 text-primary flex items-center justify-center">
                    <item.icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-medium text-text">{item.title}</p>
                    <p className="text-sm text-text-muted mt-0.5 leading-relaxed">{item.text}</p>
                  </div>
                </motion.li>
              ))}
            </ul>
          </motion.div>

          <p className="text-xs text-text-subtle">© {COPYRIGHT_YEAR} Vaultora · All rights reserved</p>
        </div>
      </aside>

      <main className="flex-1 flex items-center justify-center px-6 py-10 sm:px-10 relative">
        <div className="absolute inset-0 lg:hidden bg-gradient-to-br from-bg via-surface to-bg" />
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.45, ease: 'easeOut' }}
          className="w-full max-w-[420px] relative z-10"
        >
          <div className="lg:hidden mb-10">
            <BrandMark />
          </div>

          <div className="mb-8">
            <h1 className="font-display text-4xl font-semibold tracking-tight text-text">{title}</h1>
            <p className="text-sm text-text-muted mt-2 leading-relaxed">{subtitle}</p>
          </div>

          {children}

          <p className="text-xs text-text-subtle text-center mt-8">
            © {COPYRIGHT_YEAR} Vaultora
          </p>
        </motion.div>
      </main>
    </div>
  )
}
