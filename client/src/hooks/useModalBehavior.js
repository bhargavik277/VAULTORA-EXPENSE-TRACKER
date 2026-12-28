import { useEffect, useRef, useState } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Accessible dialog behaviour: Escape to close, keep Tab focus inside the
// panel, and return focus to the trigger on unmount.
export default function useModalBehavior(containerRef, { onClose, canClose = true } = {}) {
  const onCloseRef = useRef(onClose)
  const canCloseRef = useRef(canClose)
  const [previousFocus] = useState(() => document.activeElement)

  useEffect(() => {
    onCloseRef.current = onClose
    canCloseRef.current = canClose
  })

  useEffect(() => {
    const node = containerRef.current
    if (node && !node.contains(document.activeElement)) {
      const initial = node.querySelector('[data-dialog-autofocus]') || node.querySelector(FOCUSABLE)
      initial?.focus()
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        if (canCloseRef.current) {
          event.stopPropagation()
          onCloseRef.current?.()
        }
        return
      }
      if (event.key !== 'Tab') return
      const node = containerRef.current
      if (!node) return
      const items = Array.from(node.querySelectorAll(FOCUSABLE))
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      const active = document.activeElement
      if (!node.contains(active)) {
        event.preventDefault()
        ;(event.shiftKey ? last : first).focus()
      } else if (event.shiftKey && active === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && active === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    // Scroll‑lock: prevent background scrolling while a dialog is open.
    // The cleanup restores the exact original body styles.
    const scrollLock = () => {
      const saved = {
        overflow: document.body.style.overflow,
        paddingRight: document.body.style.paddingRight,
        position: document.body.style.position,
        top: document.body.style.top,
      }
      const scrollBarWidth = window.innerWidth - document.documentElement.clientWidth
      document.body.style.overflow = 'hidden'
      if (scrollBarWidth > 0) {
        document.body.style.paddingRight = `${scrollBarWidth}px`
      }
      return () => {
        document.body.style.overflow = saved.overflow
        document.body.style.paddingRight = saved.paddingRight
        document.body.style.position = saved.position
        document.body.style.top = saved.top
      }
    }
    const cleanupScroll = scrollLock()

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      cleanupScroll()
      if (previousFocus instanceof HTMLElement && document.contains(previousFocus)) {
        previousFocus.focus()
      }
    }
  }, [containerRef, previousFocus])
}
