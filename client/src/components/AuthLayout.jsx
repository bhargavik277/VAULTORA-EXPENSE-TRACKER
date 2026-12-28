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
      <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center shadow-lg shadow-primary/30">
        <span className="text-white font-bold text-lg leading-none">V</span>
      </div>
      <span className="text-text font-semibold text-xl tracking-tight">Vaultora</span>
    </div>
  )
}

export default function AuthLayout({ title, subtitle, children }) {
  const shouldReduceMotion = useReducedMotion()
  return (
    <div className="min-h-screen bg-bg text-text flex">
      <aside className="hidden lg:flex lg:w-[46%] relative overflow-hidden border-r border-border bg-surface">
        <div className="absolute -top-32 -left-24 w-96 h-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute bottom-0 right-0 w-80 h-80 rounded-full bg-primary/10 blur-3xl" />

        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <BrandMark />

          <motion.div
            initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: shouldReduceMotion ? 0 : 0.45 }}
          >
            <h2 className="text-4xl font-bold leading-tight tracking-tight">
              Your money,
              <span className="text-primary"> clearly in view.</span>
            </h2>
            <p className="mt-4 text-text-muted max-w-md">
              Vaultora is your personal expense dashboard. Track spending, stay on budget, and
              make confident decisions.
            </p>

            <ul className="mt-10 space-y-6">
              {highlights.map((item) => (
                <li key={item.title} className="flex items-start gap-4">
                  <div className="w-10 h-10 shrink-0 rounded-md bg-primary-soft text-primary flex items-center justify-center">
                    <item.icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="font-medium text-text">{item.title}</p>
                    <p className="text-sm text-text-muted mt-0.5">{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </motion.div>

          <p className="text-xs text-text-muted">© {COPYRIGHT_YEAR} Vaultora</p>
        </div>
      </aside>

      <main className="flex-1 flex items-center justify-center px-5 py-10 sm:px-8">
        <motion.div
          initial={shouldReduceMotion ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.35 }}
          className="w-full max-w-md"
        >
          <div className="lg:hidden mb-8">
            <BrandMark />
          </div>

          <div className="bg-surface border border-border rounded-lg p-6 sm:p-8 shadow-2xl shadow-black/30">
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            <p className="text-sm text-text-muted mt-1.5">{subtitle}</p>
            <div className="mt-6">{children}</div>
          </div>
        </motion.div>
      </main>
    </div>
  )
}
