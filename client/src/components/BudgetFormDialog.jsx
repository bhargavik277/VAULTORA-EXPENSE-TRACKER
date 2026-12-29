import { motion, useReducedMotion } from 'framer-motion'
import { Loader2, Tag, X } from 'lucide-react'
import { useRef, useState } from 'react'

import useModalBehavior from '../hooks/useModalBehavior'
import { getApiErrorMessage } from '../lib/api-error'
import { SUPPORTED_CURRENCIES } from '../lib/format'
import { validateBudget } from '../lib/validation'

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

export default function BudgetFormDialog({
  mode,
  initialValues,
  categories,
  onClose,
  onSubmit,
}) {
  const isEdit = mode === 'edit'
  const shouldReduceMotion = useReducedMotion()

  const [values, setValues] = useState(() => {
    const now = new Date()
    return {
      category_id: initialValues?.category_id ? String(initialValues.category_id) : '',
      amount_limit: initialValues?.amount_limit ?? '',
      currency: initialValues?.currency ?? 'INR',
      month: String(initialValues?.month ?? now.getMonth() + 1),
      year: String(initialValues?.year ?? now.getFullYear()),
    }
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const panelRef = useRef(null)

  useModalBehavior(panelRef, { onClose, canClose: !submitting })

  const expenseCategories = categories.filter(
    (category) => category.type === 'EXPENSE'
  )

  function handleChange(field) {
    return (event) => {
      const { value } = event.target
      setValues((prev) => ({ ...prev, [field]: value }))
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validateBudget(values)
    setErrors(nextErrors)
    setServerError('')
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      await onSubmit({
        category_id: Number(values.category_id),
        amount_limit: values.amount_limit.trim(),
        currency: values.currency,
        month: Number(values.month),
        year: Number(values.year),
      })
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to save the budget. Please try again.')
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
        aria-labelledby="budget-dialog-title"
        aria-describedby="budget-dialog-description"
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
        className="w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-md"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="budget-dialog-title" className="text-lg font-bold tracking-tight">
              {isEdit ? 'Edit budget' : 'Add budget'}
            </h2>
            <p id="budget-dialog-description" className="text-sm text-text-muted mt-1">
              {isEdit
                ? 'Adjust the monthly spending limit or period.'
                : 'Set a monthly spending limit for an expense category.'}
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

          <div>
            <label
              htmlFor="budget-category"
              className="block text-sm font-medium text-text mb-1.5"
            >
              Expense category
            </label>
            <div className="relative">
              <Tag
                className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <select
                id="budget-category"
                value={values.category_id}
                onChange={handleChange('category_id')}
                disabled={submitting}
                aria-invalid={Boolean(errors.category_id)}
                className={`w-full rounded-md bg-surface-2 border pl-10 pr-3.5 py-2.5 text-sm text-text focus:outline-none focus:ring-2 transition ${
                  errors.category_id
                    ? 'border-danger focus:ring-danger/30'
                    : 'border-border focus:border-primary focus:ring-primary/25'
                }`}
              >
                <option value="">Select an expense category</option>
                {expenseCategories.map((category) => (
                  <option key={category.id} value={String(category.id)}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
            {errors.category_id && (
              <p className="text-xs text-danger mt-1.5">{errors.category_id}</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label
                htmlFor="budget-limit"
                className="block text-sm font-medium text-text mb-1.5"
              >
                Spending limit
              </label>
              <input
                id="budget-limit"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                value={values.amount_limit}
                onChange={handleChange('amount_limit')}
                placeholder="0.00"
                disabled={submitting}
                autoFocus
                data-dialog-autofocus
                aria-invalid={Boolean(errors.amount_limit)}
                className={`w-full rounded-md bg-surface-2 border px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted/60 focus:outline-none focus:ring-2 transition ${
                  errors.amount_limit
                    ? 'border-danger focus:ring-danger/30'
                    : 'border-border focus:border-primary focus:ring-primary/25'
                }`}
              />
              {errors.amount_limit && (
                <p className="text-xs text-danger mt-1.5">{errors.amount_limit}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="budget-currency"
                className="block text-sm font-medium text-text mb-1.5"
              >
                Currency
              </label>
              <select
                id="budget-currency"
                value={values.currency}
                onChange={handleChange('currency')}
                disabled={submitting}
                className="w-full rounded-md bg-surface-2 border border-border px-3 py-2.5 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="budget-month"
                className="block text-sm font-medium text-text mb-1.5"
              >
                Month
              </label>
              <select
                id="budget-month"
                value={values.month}
                onChange={handleChange('month')}
                disabled={submitting}
                aria-invalid={Boolean(errors.month)}
                className="w-full rounded-md bg-surface-2 border border-border px-3 py-2.5 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
              >
                {MONTH_NAMES.map((label, index) => (
                  <option key={label} value={String(index + 1)}>
                    {label}
                  </option>
                ))}
              </select>
              {errors.month && (
                <p className="text-xs text-danger mt-1.5">{errors.month}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="budget-year"
                className="block text-sm font-medium text-text mb-1.5"
              >
                Year
              </label>
              <input
                id="budget-year"
                type="number"
                min="2000"
                max="2100"
                value={values.year}
                onChange={handleChange('year')}
                disabled={submitting}
                aria-invalid={Boolean(errors.year)}
                className={`w-full rounded-md bg-surface-2 border px-3.5 py-2.5 text-sm text-text focus:outline-none focus:ring-2 transition ${
                  errors.year
                    ? 'border-danger focus:ring-danger/30'
                    : 'border-border focus:border-primary focus:ring-primary/25'
                }`}
              />
              {errors.year && (
                <p className="text-xs text-danger mt-1.5">{errors.year}</p>
              )}
            </div>
          </div>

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
                'Create budget'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
}
