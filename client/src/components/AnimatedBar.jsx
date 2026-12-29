import { motion } from 'framer-motion'

import { EASE_OUT } from '../lib/motion'

// A horizontal progress bar that grows from 0 to its value on mount and
// animates between values when the percentage changes.
export default function AnimatedBar({
  value,
  className = '',
  barClassName = '',
  trackClassName = '',
  delay = 0,
  duration = 0.55,
  ...rest
}) {
  const pct = Math.min(Math.max(Number(value) || 0, 0), 100)

  return (
    <div className={`w-full overflow-hidden bg-surface-2 ${trackClassName} ${className}`} {...rest}>
      <motion.div
        className={`h-full rounded-full ${barClassName}`}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration, delay, ease: EASE_OUT }}
      />
    </div>
  )
}
