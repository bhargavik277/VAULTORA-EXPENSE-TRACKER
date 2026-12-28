import { motion, useMotionValue, useTransform, animate, useReducedMotion } from 'framer-motion'
import { useEffect } from 'react'

export default function CountUp({ value, format = (v) => String(v), className = '', duration = 0.7 }) {
  const shouldReduceMotion = useReducedMotion()
  const numericValue = Number(value)
  const safeValue = Number.isFinite(numericValue) ? numericValue : 0
  const count = useMotionValue(shouldReduceMotion ? safeValue : 0)
  const display = useTransform(count, (latest) => format(latest))

  useEffect(() => {
    if (shouldReduceMotion) {
      count.set(safeValue)
      return
    }
    const controls = animate(count, safeValue, { duration, ease: 'easeOut' })
    return () => controls.stop()
  }, [count, safeValue, shouldReduceMotion, duration])

  return (
    <motion.span className={className} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {display}
    </motion.span>
  )
}
