import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDownLeft, ArrowUpRight, Loader2, Tag, X } from 'lucide-react'
import { useRef, useState } from 'react'

import useModalBehavior from '../hooks/useModalBehavior'
import { getApiErrorMessage } from '../lib/api-error'
import { validateCategoryName } from '../lib/validation'
import FormField from './FormField'

const TYPE_OPTIONS = [
  { value: 'EXPENSE', label: 'Expense', icon: ArrowDownLeft },
  { value: 'INCOME', label: 'Income', icon: ArrowUpRight },
]

export default function CategoryFormDialog({ mode, initialValues, onClose, onSubmit }) {
  const shouldReduceMotion = useReducedMotion()
  const isEdit = mode === 'edit'
  const [values, setValues] = useState({
    name: initialValues?.name ?? '',
    type: initialValues?.type ?? 'EXPENSE',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const panelRef = useRef(null)

  useModalBehavior(panelRef, { onClose, canClose: !submitting })

  function handleNameChange(event) {
    const { value } = event.target
    setValues((prev) => ({ ...prev, name: value }))
    if (errors.name) setErrors((prev) => ({ ...prev, name: '' }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nameError = validateCategoryName(values.name)
    const nextErrors = nameError ? { name: nameError } : {}
    setErrors(nextErrors)
    setServerError('')
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      await onSubmit({
        name: values.name.trim().replace(/\s+/g, ' '),
        type: values.type,
      })
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to save the category. Please try again.')
      )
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
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-dialog-title"
        aria-describedby="category-dialog-description"
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
        className="w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-md"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="category-dialog-title" className="text-lg font-bold tracking-tight">
              {isEdit ? 'Edit category' : 'Add category'}
            </h2>
            <p id="category-dialog-description" className="text-sm text-text-muted mt-1">
              {isEdit
                ? 'Update the name or type of this custom category.'
                : 'Create a custom category for your expenses or income.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
            className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
          {serverError && (
            <motion.div
              initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="rounded-md border border-danger/40 bg-danger/10 px-3.5 py-2.5 text-sm text-danger"
            >
              {serverError}
            </motion.div>
          )}

          <FormField
            id="category-name"
            label="Category name"
            icon={Tag}
            value={values.name}
            onChange={handleNameChange}
            placeholder="e.g. Coffee shops"
            autoComplete="off"
            autoFocus
            error={errors.name}
          />

          <fieldset>
            <legend className="block text-sm font-medium text-text mb-1.5">Type</legend>
            <div className="grid grid-cols-2 gap-2">
              {TYPE_OPTIONS.map((option) => {
                const Icon = option.icon
                const selected = values.type === option.value
                return (
                  <label
                    key={option.value}
                    className={`flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm font-medium transition cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40 ${
                      selected
                        ? 'border-primary bg-primary-soft text-primary'
                        : 'border-border bg-surface-2 text-text-muted hover:text-text'
                    }`}
                  >
                    <input
                      type="radio"
                      name="category-type"
                      value={option.value}
                      checked={selected}
                      onChange={() =>
                        setValues((prev) => ({ ...prev, type: option.value }))
                      }
                      disabled={submitting}
                      className="sr-only"
                    />
                    <Icon className="w-4 h-4" aria-hidden="true" />
                    {option.label}
                  </label>
                )
              })}
            </div>
          </fieldset>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="rounded-md border border-border px-4 py-2.5 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary hover:bg-primary-hover px-4 py-2.5 text-sm font-semibold text-white transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  Saving…
                </>
              ) : isEdit ? (
                'Save changes'
              ) : (
                'Create category'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
}
