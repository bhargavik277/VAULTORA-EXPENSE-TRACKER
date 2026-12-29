import { motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  FileText,
  Loader2,
  Tag,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'

import useModalBehavior from '../hooks/useModalBehavior'
import { getApiErrorMessage } from '../lib/api-error'
import { SUPPORTED_CURRENCIES, todayIsoDate } from '../lib/format'
import { validateTransaction } from '../lib/validation'

const TYPE_OPTIONS = [
  { value: 'EXPENSE', label: 'Expense', icon: ArrowDownLeft },
  { value: 'INCOME', label: 'Income', icon: ArrowUpRight },
]

export default function TransactionFormDialog({
  mode,
  initialValues,
  categories,
  onClose,
  onSubmit,
}) {
  const shouldReduceMotion = useReducedMotion()
  const isEdit = mode === 'edit'
  const [values, setValues] = useState({
    type: initialValues?.type ?? 'EXPENSE',
    category_id: initialValues?.category_id ? String(initialValues.category_id) : '',
    amount: initialValues?.amount ?? '',
    currency: initialValues?.currency ?? 'INR',
    transaction_date: initialValues?.transaction_date ?? todayIsoDate(),
    description: initialValues?.description ?? '',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const panelRef = useRef(null)

  useModalBehavior(panelRef, { onClose, canClose: !submitting })

  const matchingCategories = categories.filter(
    (category) => category.type === values.type
  )

  function handleTypeChange(nextType) {
    setValues((prev) => {
      const stillValid = categories.some(
        (c) => String(c.id) === prev.category_id && c.type === nextType
      )
      return {
        ...prev,
        type: nextType,
        category_id: stillValid ? prev.category_id : '',
      }
    })
    setErrors((prev) => ({ ...prev, category_id: '' }))
  }

  function handleChange(field) {
    return (event) => {
      const { value } = event.target
      setValues((prev) => ({ ...prev, [field]: value }))
      if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }))
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validateTransaction(values)
    setErrors(nextErrors)
    setServerError('')
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      const trimmedDescription = values.description.trim()
      await onSubmit({
        type: values.type,
        category_id: Number(values.category_id),
        amount: values.amount.trim(),
        currency: values.currency,
        transaction_date: values.transaction_date,
        description: trimmedDescription || null,
      })
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to save the transaction. Please try again.')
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
        aria-labelledby="transaction-dialog-title"
        aria-describedby="transaction-dialog-description"
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
        className="w-full max-w-md max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-md"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="transaction-dialog-title" className="text-lg font-bold tracking-tight">
              {isEdit ? 'Edit transaction' : 'Add transaction'}
            </h2>
            <p id="transaction-dialog-description" className="text-sm text-text-muted mt-1">
              {isEdit
                ? 'Update the details of this transaction.'
                : 'Record a new expense or income entry.'}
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
                        ? option.value === 'INCOME'
                          ? 'border-success/60 bg-success/10 text-success'
                          : 'border-primary bg-primary-soft text-primary'
                        : 'border-border bg-surface-2 text-text-muted hover:text-text'
                    }`}
                  >
                    <input
                      type="radio"
                      name="transaction-type"
                      value={option.value}
                      checked={selected}
                      onChange={() => handleTypeChange(option.value)}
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

          <div>
            <label
              htmlFor="tx-category"
              className="block text-sm font-medium text-text mb-1.5"
            >
              Category
            </label>
            <div className="relative">
              <Tag
                className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <select
                id="tx-category"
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
                <option value="">Select a category</option>
                {matchingCategories.map((category) => (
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
                htmlFor="tx-amount"
                className="block text-sm font-medium text-text mb-1.5"
              >
                Amount
              </label>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                value={values.amount}
                onChange={handleChange('amount')}
                placeholder="0.00"
                disabled={submitting}
                autoFocus
                data-dialog-autofocus
                aria-invalid={Boolean(errors.amount)}
                className={`w-full rounded-md bg-surface-2 border px-3.5 py-2.5 text-sm text-text placeholder:text-text-muted/60 focus:outline-none focus:ring-2 transition ${
                  errors.amount
                    ? 'border-danger focus:ring-danger/30'
                    : 'border-border focus:border-primary focus:ring-primary/25'
                }`}
              />
              {errors.amount && (
                <p className="text-xs text-danger mt-1.5">{errors.amount}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="tx-currency"
                className="block text-sm font-medium text-text mb-1.5"
              >
                Currency
              </label>
              <select
                id="tx-currency"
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

          <div>
            <label
              htmlFor="tx-date"
              className="block text-sm font-medium text-text mb-1.5"
            >
              Date
            </label>
            <div className="relative">
              <Calendar
                className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="tx-date"
                type="date"
                value={values.transaction_date}
                onChange={handleChange('transaction_date')}
                disabled={submitting}
                aria-invalid={Boolean(errors.transaction_date)}
                className={`w-full rounded-md bg-surface-2 border pl-10 pr-3.5 py-2.5 text-sm text-text focus:outline-none focus:ring-2 transition ${
                  errors.transaction_date
                    ? 'border-danger focus:ring-danger/30'
                    : 'border-border focus:border-primary focus:ring-primary/25'
                }`}
              />
            </div>
            {errors.transaction_date && (
              <p className="text-xs text-danger mt-1.5">{errors.transaction_date}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="tx-description"
              className="block text-sm font-medium text-text mb-1.5"
            >
              Description <span className="text-text-muted font-normal">(optional)</span>
            </label>
            <div className="relative">
              <FileText
                className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="tx-description"
                type="text"
                maxLength={255}
                value={values.description}
                onChange={handleChange('description')}
                placeholder="e.g. Grocery run or monthly salary"
                disabled={submitting}
                aria-invalid={Boolean(errors.description)}
                className={`w-full rounded-md bg-surface-2 border pl-10 pr-3.5 py-2.5 text-sm text-text placeholder:text-text-muted/60 focus:outline-none focus:ring-2 transition ${
                  errors.description
                    ? 'border-danger focus:ring-danger/30'
                    : 'border-border focus:border-primary focus:ring-primary/25'
                }`}
              />
            </div>
            {errors.description && (
              <p className="text-xs text-danger mt-1.5">{errors.description}</p>
            )}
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
                'Create transaction'
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  )
}
