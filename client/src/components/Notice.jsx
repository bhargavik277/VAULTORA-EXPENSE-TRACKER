import { motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, CircleAlert } from 'lucide-react'

const TONES = {
  success: {
    icon: CheckCircle2,
    className: 'border-success/40 bg-success/10 text-success',
  },
  error: {
    icon: CircleAlert,
    className: 'border-danger/40 bg-danger/10 text-danger',
  },
}

export default function Notice({ tone = 'success', children, className = '' }) {
  const shouldReduceMotion = useReducedMotion()
  const meta = TONES[tone] || TONES.success
  const Icon = meta.icon

  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm ${meta.className} ${className}`}
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">{children}</span>
    </motion.div>
  )
}
