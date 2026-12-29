import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import ConfirmDialog from '../components/ConfirmDialog'
import Notice from '../components/Notice'
import TransactionFormDialog from '../components/TransactionFormDialog'
import { getApiErrorMessage } from '../lib/api-error'
import { formatCurrency, formatDate } from '../lib/format'
import { listCategories } from '../services/categories'
import {
  createTransaction,
  deleteTransaction,
  getTransactionSummary,
  listTransactions,
  updateTransaction,
} from '../services/transactions'

const PAGE_SIZE = 10

const TYPE_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'INCOME', label: 'Income' },
]

function SummarySection({ totals }) {
  if (!totals || totals.length === 0) return null

  return (
    <section aria-label="Transaction summary" className="mt-6 space-y-3">
      {totals.map((item) => {
        const netNum = Number(item.net)
        return (
          <div
            key={item.currency}
            className="grid gap-3 sm:grid-cols-3 rounded-xl border border-border bg-surface p-5"
          >
            <div className="rounded-md bg-surface-2 border border-border px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-text-muted">
                Income ({item.currency})
              </p>
              <p className="mt-1 text-lg font-semibold text-success tabular-nums">
                +{formatCurrency(item.income, item.currency)}
              </p>
            </div>
            <div className="rounded-md bg-surface-2 border border-border px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-text-muted">
                Expenses ({item.currency})
              </p>
              <p className="mt-1 text-lg font-semibold text-danger tabular-nums">
                -{formatCurrency(item.expenses, item.currency)}
              </p>
            </div>
            <div className="rounded-md bg-surface-2 border border-border px-4 py-3">
              <p className="text-xs uppercase tracking-wide text-text-muted">
                Net ({item.currency})
              </p>
              <p
                className={`mt-1 text-lg font-semibold tabular-nums ${
                  netNum >= 0 ? 'text-text' : 'text-danger'
                }`}
              >
                {formatCurrency(item.net, item.currency)}
              </p>
            </div>
          </div>
        )
      })}
    </section>
  )
}

export default function Transactions() {
  const shouldReduceMotion = useReducedMotion()
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [offset, setOffset] = useState(0)

  const [transactions, setTransactions] = useState([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [summaryTotals, setSummaryTotals] = useState([])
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
        const data = await listCategories()
        if (!cancelled) setCategories(data)
      } catch {
        // Categories are also loaded on demand; main loader reports errors.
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
        const listParams = {
          limit: PAGE_SIZE,
          offset,
          type: typeFilter === 'ALL' ? undefined : typeFilter,
          category_id: categoryFilter ? Number(categoryFilter) : undefined,
          start_date: startDate || undefined,
          end_date: endDate || undefined,
          search: searchInput.trim() || undefined,
        }
        const summaryParams = {
          start_date: startDate || undefined,
          end_date: endDate || undefined,
        }

        const [listResult, summaryResult] = await Promise.all([
          listTransactions(listParams),
          getTransactionSummary(summaryParams),
        ])

        if (!cancelled) {
          setTransactions(listResult.items)
          setTotal(listResult.total)
          setHasMore(listResult.has_more)
          setSummaryTotals(summaryResult.totals || [])
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            getApiErrorMessage(error, 'Unable to load your transactions. Please try again.')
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
  }, [typeFilter, categoryFilter, startDate, endDate, searchInput, offset, refreshKey])

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const filterableCategories =
    typeFilter === 'ALL'
      ? categories
      : categories.filter((category) => category.type === typeFilter)

  const hasActiveFilters =
    typeFilter !== 'ALL' ||
    categoryFilter !== '' ||
    startDate !== '' ||
    endDate !== '' ||
    searchInput.trim() !== ''

  function handleTypeFilterChange(nextType) {
    setTypeFilter(nextType)
    if (
      nextType !== 'ALL' &&
      categoryFilter &&
      !categories.some(
        (c) => String(c.id) === categoryFilter && c.type === nextType
      )
    ) {
      setCategoryFilter('')
    }
    setOffset(0)
  }

  function clearFilters() {
    setTypeFilter('ALL')
    setCategoryFilter('')
    setStartDate('')
    setEndDate('')
    setSearchInput('')
    setOffset(0)
  }

  function openCreateDialog() {
    setNotice('')
    setDialog({
      mode: 'create',
      initialValues: {
        type: typeFilter === 'INCOME' ? 'INCOME' : 'EXPENSE',
      },
    })
  }

  function openEditDialog(transaction) {
    setNotice('')
    setDialog({
      mode: 'edit',
      transaction,
      initialValues: {
        type: transaction.type,
        category_id: transaction.category_id,
        amount: transaction.amount,
        currency: transaction.currency,
        transaction_date: transaction.transaction_date,
        description: transaction.description ?? '',
      },
    })
  }

  async function handleSave(payload) {
    if (dialog.mode === 'edit') {
      await updateTransaction(dialog.transaction.id, payload)
      setNotice('Transaction updated')
    } else {
      await createTransaction(payload)
      setNotice('Transaction created')
      setOffset(0)
    }
    setDialog(null)
    setRefreshKey((key) => key + 1)
  }

  async function handleDelete() {
    await deleteTransaction(pendingDelete.id)
    setNotice('Transaction deleted')
    setPendingDelete(null)
    if (transactions.length === 1 && offset > 0) {
      setOffset((prev) => Math.max(0, prev - PAGE_SIZE))
    } else {
      setRefreshKey((key) => key + 1)
    }
  }

  const startItem = total === 0 ? 0 : offset + 1
  const endItem = offset + transactions.length

  return (
    <>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight">Transactions</h1>
          <p className="text-sm sm:text-base text-text-muted mt-1.5 max-w-xl">
            Track your expenses and income with exact financial precision, category
            organization, and date-range summaries.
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
          Add transaction
        </motion.button>
      </div>

      {!loading && !loadError && <SummarySection totals={summaryTotals} />}

      <section
        aria-label="Filter transactions"
        className="mt-6 rounded-xl border border-border bg-surface p-5 space-y-3"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter transactions by type"
            className="inline-flex rounded-xl border border-border bg-surface-2 p-1 gap-1 self-start"
          >
            {TYPE_FILTERS.map((option) => {
              const active = typeFilter === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleTypeFilterChange(option.value)}
                  className={`rounded-sm px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                    active
                      ? 'bg-primary text-white shadow-sm'
                      : 'text-text-muted hover:text-text hover:bg-surface'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>

          <div className="relative flex-1 lg:max-w-xs">
            <Search
              className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search description"
              value={searchInput}
              onChange={(event) => {
                setSearchInput(event.target.value)
                setOffset(0)
              }}
              placeholder="Search description…"
              className="w-full rounded-md bg-surface-2 border border-border pl-10 pr-3.5 py-2 text-sm text-text placeholder:text-text-muted/60 focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
          <div>
            <label
              htmlFor="filter-category"
              className="block text-xs font-medium text-text-muted mb-1"
            >
              Category
            </label>
            <select
              id="filter-category"
              value={categoryFilter}
              onChange={(event) => {
                setCategoryFilter(event.target.value)
                setOffset(0)
              }}
              className="w-full rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
            >
              <option value="">All categories</option>
              {filterableCategories.map((category) => (
                <option key={category.id} value={String(category.id)}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="filter-start-date"
              className="block text-xs font-medium text-text-muted mb-1"
            >
              From date
            </label>
            <input
              id="filter-start-date"
              type="date"
              value={startDate}
              onChange={(event) => {
                setStartDate(event.target.value)
                setOffset(0)
              }}
              className="w-full rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
            />
          </div>

          <div>
            <label
              htmlFor="filter-end-date"
              className="block text-xs font-medium text-text-muted mb-1"
            >
              To date
            </label>
            <input
              id="filter-end-date"
              type="date"
              value={endDate}
              onChange={(event) => {
                setEndDate(event.target.value)
                setOffset(0)
              }}
              className="w-full rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
            />
          </div>

          <div className="flex items-center justify-between lg:justify-end gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium text-text-muted hover:text-text hover:border-text-muted/60 transition cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                Clear filters
              </button>
            )}
          </div>
        </div>
      </section>

      <AnimatePresence>
        {notice && <Notice key="notice" className="mt-5">{notice}</Notice>}
      </AnimatePresence>

      {loading && (
        <div
          role="status"
          className="mt-6 flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface py-16 text-text-muted"
        >
          <Loader2 className="w-6 h-6 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm">Loading transactions…</p>
        </div>
      )}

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

      {!loading && !loadError && transactions.length === 0 && (
        <div className="mt-6 flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-surface/60 px-6 py-14 text-center">
          <div className="w-11 h-11 rounded-md bg-primary-soft text-primary flex items-center justify-center">
            <ArrowLeftRight className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold">
              {hasActiveFilters
                ? 'No matching transactions'
                : 'No transactions yet'}
            </h2>
            <p className="text-sm text-text-muted mt-1 max-w-sm">
              {hasActiveFilters
                ? 'Try adjusting or clearing your filters to see more entries.'
                : 'Add your first expense or income transaction to start tracking your money.'}
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-1 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer"
            >
              Clear filters
            </button>
          ) : (
            <button
              type="button"
              onClick={openCreateDialog}
              className="mt-1 inline-flex items-center gap-2 rounded-md bg-primary hover:bg-primary-hover px-4 py-2 text-sm font-semibold text-white transition cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Add transaction
            </button>
          )}
        </div>
      )}

      {!loading && !loadError && transactions.length > 0 && (
        <>
          {/* Desktop table */}
          <div className="mt-6 hidden lg:block overflow-hidden rounded-xl border border-border bg-surface">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-surface-2/60 text-xs uppercase tracking-wide text-text-muted">
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium">Description</th>
                  <th className="py-3 px-4 font-medium">Type</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-sm">
                {transactions.map((tx, index) => {
                  const isIncome = tx.type === 'INCOME'
                  const TypeIcon = isIncome ? ArrowUpRight : ArrowDownLeft
                  return (
                    <motion.tr
                      key={tx.id}
                      initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: shouldReduceMotion ? 0 : 0.16,
                        delay: shouldReduceMotion ? 0 : Math.min(index * 0.025, 0.15),
                      }}
                      className="hover:bg-surface-2/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap text-text-muted">
                        {formatDate(tx.transaction_date)}
                      </td>
                      <td className="py-3.5 px-4 font-medium">
                        {tx.category?.name}
                      </td>
                      <td className="py-3.5 px-4 text-text-muted max-w-xs truncate">
                        {tx.description || '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            isIncome
                              ? 'border-success/30 bg-success/10 text-success'
                              : 'border-primary/30 bg-primary-soft text-primary'
                          }`}
                        >
                          <TypeIcon className="w-3 h-3" aria-hidden="true" />
                          {isIncome ? 'Income' : 'Expense'}
                        </span>
                      </td>
                      <td
                        className={`py-3.5 px-4 whitespace-nowrap text-right font-semibold tabular-nums ${
                          isIncome ? 'text-success' : 'text-text'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {formatCurrency(tx.amount, tx.currency)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDialog(tx)}
                            aria-label={`Edit transaction ${tx.description || tx.category?.name}`}
                            className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-2 transition cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(tx)}
                            aria-label={`Delete transaction ${tx.description || tx.category?.name}`}
                            className="p-1.5 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/25"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </motion.tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile & tablet cards */}
          <div className="mt-6 space-y-3 lg:hidden">
            {transactions.map((tx, index) => {
              const isIncome = tx.type === 'INCOME'
              const TypeIcon = isIncome ? ArrowUpRight : ArrowDownLeft
              return (
                <motion.article
                  key={tx.id}
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: shouldReduceMotion ? 0 : 0.18,
                    delay: shouldReduceMotion ? 0 : Math.min(index * 0.03, 0.15),
                  }}
                  className="rounded-xl border border-border bg-surface p-5 flex items-start justify-between gap-3 transition-colors hover:border-text-muted/40"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 shrink-0 rounded-md flex items-center justify-center ${
                        isIncome
                          ? 'bg-success/10 text-success'
                          : 'bg-primary-soft text-primary'
                      }`}
                    >
                      <TypeIcon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {tx.category?.name}
                      </p>
                      <p className="text-xs text-text-muted mt-0.5 truncate">
                        {tx.description || 'No description'}
                      </p>
                      <p className="text-xs text-text-muted mt-1">
                        {formatDate(tx.transaction_date)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        isIncome ? 'text-success' : 'text-text'
                      }`}
                    >
                      {isIncome ? '+' : '-'}
                      {formatCurrency(tx.amount, tx.currency)}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditDialog(tx)}
                        aria-label={`Edit transaction ${tx.description || tx.category?.name}`}
                        className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-2 transition cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(tx)}
                        aria-label={`Delete transaction ${tx.description || tx.category?.name}`}
                        className="p-1.5 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/25"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </motion.article>
              )
            })}
          </div>

          {/* Pagination */}
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-text-muted">
              Showing {startItem}–{endItem} of {total}{' '}
              {total === 1 ? 'transaction' : 'transactions'}
            </p>
            <nav aria-label="Pagination" className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_SIZE))}
                disabled={offset === 0}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                Previous
              </button>
              <button
                type="button"
                onClick={() => setOffset((prev) => prev + PAGE_SIZE)}
                disabled={!hasMore}
                className="inline-flex items-center gap-1 rounded-xl border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </nav>
          </div>
        </>
      )}

      <AnimatePresence>
        {dialog && (
          <TransactionFormDialog
            key="transaction-dialog"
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
            key="delete-transaction"
            title="Delete transaction?"
            description={`Remove this ${pendingDelete.type.toLowerCase()} of ${formatCurrency(
              pendingDelete.amount,
              pendingDelete.currency
            )}? This action cannot be undone.`}
            confirmLabel="Delete transaction"
            onConfirm={handleDelete}
            onClose={() => setPendingDelete(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}
