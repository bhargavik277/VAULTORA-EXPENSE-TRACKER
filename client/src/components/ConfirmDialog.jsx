import { motion, useReducedMotion } from 'framer-motion'
import { Loader2, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'

import useModalBehavior from '../hooks/useModalBehavior'
import { getApiErrorMessage } from '../lib/api-error'

export default function ConfirmDialog({
  title,
  description,
  confirmLabel = 'Delete',
  onConfirm,
  onClose,
}) {
  const shouldReduceMotion = useReducedMotion()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const panelRef = useRef(null)

  useModalBehavior(panelRef, { onClose, canClose: !submitting })

  async function handleConfirm() {
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      await onConfirm()
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to delete the category. Please try again.'))
      setSubmitting(false)
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-text/30 backdrop-blur-sm p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.15, ease: 'easeOut' }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose()
      }}
    >
      <motion.div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-md"
      >
        <div className="w-10 h-10 rounded-md bg-danger/10 text-danger flex items-center justify-center">
          <Trash2 className="w-5 h-5" aria-hidden="true" />
        </div>
        <h2
          id="confirm-dialog-title"
          className="text-lg font-bold tracking-tight mt-4 break-words"
        >
          {title}
        </h2>
        <p id="confirm-dialog-description" className="text-sm text-text-muted mt-1.5">
          {description}
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-md border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
          >
            {error}
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            autoFocus
            data-dialog-autofocus
            className="rounded-md border border-border px-4 py-2.5 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-danger hover:bg-danger/90 px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                Deleting…
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}
