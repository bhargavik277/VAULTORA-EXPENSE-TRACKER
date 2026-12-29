// Shared animation language for Vaultora.
// Keep motion restrained: short durations, one easing curve, opacity and
// transform only. MotionConfig in App.jsx turns transforms off when the user
// asks for reduced motion.

export const EASE_OUT = [0.22, 1, 0.36, 1]

export const PAGE_DURATION = 0.3
export const SECTION_DURATION = 0.32
export const ROW_DURATION = 0.2
export const DIALOG_DURATION = 0.18

export const pageMotion = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: PAGE_DURATION, ease: EASE_OUT },
}

export const staggerContainer = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
}

export const fadeUp = {
  hidden: { opacity: 0, y: 10 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: SECTION_DURATION, ease: EASE_OUT },
  },
}

export const fadeUpSmall = {
  hidden: { opacity: 0, y: 6 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: ROW_DURATION, ease: EASE_OUT },
  },
}

export const pressable = {
  whileHover: { scale: 1.01 },
  whileTap: { scale: 0.97 },
  transition: { duration: 0.15, ease: EASE_OUT },
}

export const dialogPanel = {
  initial: { opacity: 0, scale: 0.96, y: 8 },
  animate: { opacity: 1, scale: 1, y: 0 },
  exit: { opacity: 0, scale: 0.97, y: 6 },
  transition: { duration: DIALOG_DURATION, ease: EASE_OUT },
}
