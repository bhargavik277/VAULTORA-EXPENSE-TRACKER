import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pencil,
  PiggyBank,
  Plus,
  RotateCcw,
  Tag,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import BudgetFormDialog from '../components/BudgetFormDialog'
import CountUp from '../components/CountUp'
import ConfirmDialog from '../components/ConfirmDialog'
import Notice from '../components/Notice'
import { getApiErrorMessage } from '../lib/api-error'
import { formatCurrency } from '../lib/format'
import {
  createBudget,
  deleteBudget,
  listBudgets,
  updateBudget,
} from '../services/budgets'
import { listCategories } from '../services/categories'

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

const STATUS_META = {
  ON_TRACK: {
    label: 'On Track',
    badgeClass: 'border-success/35 bg-success/10 text-success',
    barClass: 'bg-primary',
    icon: CheckCircle2,
  },
  NEAR_LIMIT: {
    label: 'Near Limit',
    badgeClass: 'border-warning/40 bg-warning/10 text-warning',
    barClass: 'bg-warning',
    icon: AlertTriangle,
  },
  OVER_BUDGET: {
    label: 'Over Budget',
    badgeClass: 'border-danger/40 bg-danger/10 text-danger',
    barClass: 'bg-danger',
    icon: AlertOctagon,
  },
}

function BudgetSkeletons() {
  return (
    <div role="status" aria-label="Loading budgets" className="mt-6 space-y-6">
      <div className="grid gap-3 sm:grid-cols-3 rounded-xl border border-border bg-surface p-5 animate-pulse">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-20 rounded-md bg-surface-2 border border-border"
          />
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className="h-52 rounded-xl border border-border bg-surface p-6 animate-pulse space-y-4"
          >
            <div className="h-5 w-1/2 rounded bg-surface-2" />
            <div className="h-3 w-full rounded bg-surface-2" />
            <div className="h-8 w-2/3 rounded bg-surface-2" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading budgets…</span>
    </div>
  )
}

function BudgetOverview({ summaries, shouldReduceMotion }) {
  if (!summaries || summaries.length === 0) return null

  return (
    <section aria-label="Budget overview" className="mt-6 space-y-3">
      {summaries.map((summary) => {
        const pct = Number(summary.percentage_used)
        const barWidth = Math.min(Math.max(pct, 0), 100)
        const remainingNum = Number(summary.total_remaining)
        const barColor =
          remainingNum < 0
            ? 'bg-danger'
            : pct >= 80
              ? 'bg-warning'
              : 'bg-primary'

        return (
          <div
            key={summary.currency}
            className="rounded-xl border border-border bg-surface p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-md bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                  {summary.currency} Overview
                </span>
                <span className="text-xs text-text-muted">
                  {summary.budget_count}{' '}
                  {summary.budget_count === 1 ? 'budget' : 'budgets'}
                </span>
              </div>
              {summary.over_budget_count > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-danger/40 bg-danger/10 px-2.5 py-0.5 text-xs font-medium text-danger">
                  <AlertOctagon className="w-3 h-3" aria-hidden="true" />
                  {summary.over_budget_count} Over Budget
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md bg-surface-2/80 border border-border px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-text-muted">
                  Total Budgeted ({summary.currency})
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  <CountUp value={Number(summary.total_limit)} format={(value) => formatCurrency(value, summary.currency)} />
                </p>
              </div>
              <div className="rounded-md bg-surface-2/80 border border-border px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-text-muted">
                  Total Spent ({summary.currency})
                </p>
                <p className="mt-1 text-lg font-semibold tabular-nums">
                  <CountUp value={Number(summary.total_spent)} format={(value) => formatCurrency(value, summary.currency)} />
                </p>
              </div>
              <div className="rounded-md bg-surface-2/80 border border-border px-4 py-3">
                <p className="text-xs uppercase tracking-wide text-text-muted">
                  Remaining ({summary.currency})
                </p>
                <p
                  className={`mt-1 text-lg font-semibold tabular-nums ${
                    remainingNum < 0 ? 'text-danger' : 'text-success'
                  }`}
                >
                  <CountUp value={Number(summary.total_remaining)} format={(value) => formatCurrency(value, summary.currency)} />
                </p>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex items-center justify-between text-xs text-text-muted mb-1.5">
                <span>Overall utilization</span>
                <span className="font-medium text-text tabular-nums">
                  {pct.toFixed(1)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
                <motion.div
                  initial={shouldReduceMotion ? { width: `${barWidth}%` } : { width: 0 }}
                  animate={{ width: `${barWidth}%` }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.45, ease: 'easeOut' }}
                  className={`h-full rounded-full ${barColor}`}
                />
              </div>
            </div>
          </div>
        )
      })}
    </section>
  )
}

function BudgetCard({ budget, index, shouldReduceMotion, onEdit, onDelete }) {
  const meta = STATUS_META[budget.status] || STATUS_META.ON_TRACK
  const StatusIcon = meta.icon
  const pct = Number(budget.percentage_used)
  const barWidth = Math.min(Math.max(pct, 0), 100)
  const remainingNum = Number(budget.remaining_amount)

  return (
    <motion.article
      initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: shouldReduceMotion ? 0 : 0.2,
        delay: shouldReduceMotion ? 0 : Math.min(index * 0.04, 0.2),
      }}
      className={`rounded-lg border p-5 flex flex-col justify-between gap-4 bg-surface transition-colors ${
        budget.is_over_budget
          ? 'border-danger/45 hover:border-danger/70'
          : 'border-border hover:border-primary/50'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-md bg-primary-soft text-primary flex items-center justify-center">
              <Tag className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-semibold truncate">
                {budget.category?.name}
              </h3>
              <motion.span
                key={budget.status}
                initial={shouldReduceMotion ? false : { opacity: 0, y: -2 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
                className={`mt-1.5 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
              >
                <StatusIcon className="w-3 h-3" aria-hidden="true" />
                {meta.label}
              </motion.span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(budget)}
              aria-label={`Edit ${budget.category?.name} budget`}
              className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-2 transition cursor-pointer"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(budget)}
              aria-label={`Delete ${budget.category?.name} budget`}
              className="p-1.5 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2 text-xs text-text-muted mb-1.5">
            <span>
              Spent{' '}
              <strong className="text-text font-semibold tabular-nums">
                {formatCurrency(budget.amount_spent, budget.currency)}
              </strong>
            </span>
            <span className="font-semibold tabular-nums text-text">
              {pct.toFixed(1)}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`${budget.category?.name} budget usage`}
            className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
          >
            <motion.div
              initial={shouldReduceMotion ? { width: `${barWidth}%` } : { width: 0 }}
              animate={{ width: `${barWidth}%` }}
              transition={{ duration: shouldReduceMotion ? 0 : 0.45, ease: 'easeOut' }}
              className={`h-full rounded-full ${meta.barClass}`}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 pt-3 border-t border-border/80 text-xs">
        <div>
          <p className="text-text-muted">Monthly limit</p>
          <p className="mt-0.5 font-semibold text-text tabular-nums">
            {formatCurrency(budget.amount_limit, budget.currency)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-text-muted">
            {remainingNum < 0 ? 'Over by' : 'Remaining'}
          </p>
          <p
            className={`mt-0.5 font-semibold tabular-nums ${
              remainingNum < 0 ? 'text-danger' : 'text-success'
            }`}
          >
            {formatCurrency(
              remainingNum < 0 ? Math.abs(remainingNum) : budget.remaining_amount,
              budget.currency
            )}
          </p>
        </div>
      </div>
    </motion.article>
  )
}

export default function Budgets() {
  const shouldReduceMotion = useReducedMotion()
  const [month, setMonth] = useState(() => new Date().getMonth() + 1)
  const [year, setYear] = useState(() => new Date().getFullYear())

  const [budgets, setBudgets] = useState([])
  const [summaries, setSummaries] = useState([])
  const [categories, setCategories] = useState([])

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function loadCategoriesList() {
      try {
        const data = await listCategories('EXPENSE')
        if (!cancelled) setCategories(data)
      } catch {
        // Handled by main loader or empty state.
      }
    }
    loadCategoriesList()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    async function loadData() {
      setLoading(true)
      setLoadError('')
      try {
        const result = await listBudgets({ month, year })
        if (!cancelled) {
          setBudgets(result.items)
          setSummaries(result.summaries || [])
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            getApiErrorMessage(error, 'Unable to load your budgets. Please try again.')
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    loadData()
    return () => {
      cancelled = true
    }
  }, [month, year, refreshKey])

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  function shiftMonth(delta) {
    let nextMonth = month + delta
    let nextYear = year
    if (nextMonth < 1) {
      nextMonth = 12
      nextYear -= 1
    } else if (nextMonth > 12) {
      nextMonth = 1
      nextYear += 1
    }
    setMonth(nextMonth)
    setYear(nextYear)
  }

  function openCreateDialog() {
    setNotice('')
    setDialog({
      mode: 'create',
      initialValues: { month, year },
    })
  }

  function openEditDialog(budget) {
    setNotice('')
    setDialog({
      mode: 'edit',
      budget,
      initialValues: {
        category_id: budget.category_id,
        amount_limit: budget.amount_limit,
        currency: budget.currency,
        month: budget.month,
        year: budget.year,
      },
    })
  }

  async function handleSave(payload) {
    if (dialog.mode === 'edit') {
      await updateBudget(dialog.budget.id, payload)
      setNotice('Budget updated')
    } else {
      await createBudget(payload)
      setNotice('Budget created')
    }
    setDialog(null)
    if (payload.month !== month || payload.year !== year) {
      setMonth(payload.month)
      setYear(payload.year)
    } else {
      setRefreshKey((key) => key + 1)
    }
  }

  async function handleDelete() {
    await deleteBudget(pendingDelete.id)
    setNotice('Budget deleted')
    setPendingDelete(null)
    setRefreshKey((key) => key + 1)
  }

  const baseYear = Math.max(year, 2026)
  const yearOptions = Array.from({ length: 11 }, (_, idx) => baseYear - 5 + idx)
  const monthLabel = MONTH_NAMES[month - 1]

  return (
    <>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight">Budgets</h1>
          <p className="text-sm sm:text-base text-text-muted mt-1.5 max-w-xl">
            Set monthly spending limits per expense category and track real-time
            progress from your recorded expenses.
          </p>
        </div>
        <motion.button
          type="button"
          whileHover={shouldReduceMotion ? undefined : { y: -1 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
          onClick={openCreateDialog}
          className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-white font-semibold text-sm rounded-md px-4 py-2.5 transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add budget
        </motion.button>
      </div>

      {/* Month / Year selector */}
      <section
        aria-label="Select budget period"
        className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3.5"
      >
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-primary" aria-hidden="true" />
          <span className="text-sm font-medium">
            {monthLabel} {year}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="p-2 rounded-xl border border-border bg-surface-2 text-text-muted hover:text-text hover:border-text-muted/60 transition cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          <select
            aria-label="Budget month"
            value={String(month)}
            onChange={(event) => setMonth(Number(event.target.value))}
            className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
          >
            {MONTH_NAMES.map((label, idx) => (
              <option key={label} value={String(idx + 1)}>
                {label}
              </option>
            ))}
          </select>

          <select
            aria-label="Budget year"
            value={String(year)}
            onChange={(event) => setYear(Number(event.target.value))}
            className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
          >
            {yearOptions.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="p-2 rounded-xl border border-border bg-surface-2 text-text-muted hover:text-text hover:border-text-muted/60 transition cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </section>

      <AnimatePresence>
        {notice && <Notice key="notice" className="mt-5">{notice}</Notice>}
      </AnimatePresence>

      {loading && <BudgetSkeletons />}

      {!loading && loadError && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-danger/40 bg-danger/10 p-6 text-center"
        >
          <p className="text-sm text-danger">{loadError}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((key) => key + 1)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {!loading && !loadError && budgets.length === 0 && (
        <div className="mt-6 flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-surface/60 px-6 py-14 text-center">
          <div className="w-11 h-11 rounded-md bg-primary-soft text-primary flex items-center justify-center">
            <PiggyBank className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold">
              No budgets for {monthLabel} {year}
            </h2>
            <p className="text-sm text-text-muted mt-1 max-w-sm">
              Create a monthly spending limit for an expense category to monitor
              your progress automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateDialog}
            className="mt-1 inline-flex items-center gap-2 rounded-md bg-primary hover:bg-primary-hover px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Create budget
          </button>
        </div>
      )}

      {!loading && !loadError && budgets.length > 0 && (
        <>
          <BudgetOverview
            summaries={summaries}
            shouldReduceMotion={shouldReduceMotion}
          />
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {budgets.map((budget, index) => (
              <BudgetCard
                key={budget.id}
                budget={budget}
                index={index}
                shouldReduceMotion={shouldReduceMotion}
                onEdit={openEditDialog}
                onDelete={setPendingDelete}
              />
            ))}
          </div>
        </>
      )}

      <AnimatePresence>
        {dialog && (
          <BudgetFormDialog
            key="budget-dialog"
            mode={dialog.mode}
            initialValues={dialog.initialValues}
            categories={categories}
            onClose={() => setDialog(null)}
            onSubmit={handleSave}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingDelete && (
          <ConfirmDialog
            key="delete-budget"
            title={`Delete ${pendingDelete.category?.name} budget?`}
            description={`Remove the ${MONTH_NAMES[pendingDelete.month - 1]} ${pendingDelete.year} budget of ${formatCurrency(
              pendingDelete.amount_limit,
              pendingDelete.currency
            )}? Your transactions will not be affected.`}
            confirmLabel="Delete budget"
            onConfirm={handleDelete}
            onClose={() => setPendingDelete(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}
