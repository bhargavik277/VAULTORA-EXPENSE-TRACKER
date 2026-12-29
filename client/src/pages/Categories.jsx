import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react'
import { useEffect, useState } from 'react'

import CategoryFormDialog from '../components/CategoryFormDialog'
import ConfirmDialog from '../components/ConfirmDialog'
import Notice from '../components/Notice'
import { getApiErrorMessage } from '../lib/api-error'
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../services/categories'

const FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'EXPENSE', label: 'Expense' },
  { value: 'INCOME', label: 'Income' },
]

const SECTIONS = [
  {
    key: 'EXPENSE',
    title: 'Expense categories',
    subtitle: 'Buckets for the money you spend.',
    empty: 'No expense categories yet.',
    icon: ArrowDownLeft,
    iconClass: 'bg-danger/10 text-danger',
  },
  {
    key: 'INCOME',
    title: 'Income categories',
    subtitle: 'Sources for the money you earn.',
    empty: 'No income categories yet.',
    icon: ArrowUpRight,
    iconClass: 'bg-success/10 text-success',
  },
]

function CategoryCard({ category, section, index, onEdit, onDelete }) {
  const TypeIcon = section.icon
  const shouldReduceMotion = useReducedMotion()

  return (
    <motion.article
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: shouldReduceMotion ? 0 : 0.18,
        delay: shouldReduceMotion ? 0 : Math.min(index * 0.02, 0.12),
      }}
      className={`rounded-md border p-3 flex items-center justify-between gap-2 transition-colors ${
        category.is_default
          ? 'bg-surface border-border'
          : 'bg-surface border-border hover:border-primary/50'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-8 h-8 shrink-0 rounded-md flex items-center justify-center ${section.iconClass}`}
        >
          <TypeIcon className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <h3 className="text-sm font-medium truncate">{category.name}</h3>
          <span
            className={`mt-1 inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${
              category.is_default
                ? 'border-border bg-surface-2 text-text-muted'
                : 'border-primary/30 bg-primary-soft text-primary'
            }`}
          >
            {category.is_default && (
              <ShieldCheck className="w-2.5 h-2.5" aria-hidden="true" />
            )}
            {category.is_default ? 'Default' : 'Custom'}
          </span>
        </div>
      </div>

      {!category.is_default && (
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(category)}
            aria-label={`Edit ${category.name}`}
            className="p-1.5 rounded-md text-text-muted hover:text-text hover:bg-surface-2 transition cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(category)}
            aria-label={`Delete ${category.name}`}
            className="p-1.5 rounded-md text-text-muted hover:text-danger hover:bg-danger/10 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </motion.article>
  )
}

export default function Categories() {
  const shouldReduceMotion = useReducedMotion()
  const [filter, setFilter] = useState('ALL')
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const [dialog, setDialog] = useState(null)
  const [pendingDelete, setPendingDelete] = useState(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setLoadError('')
      try {
        const data = await listCategories(filter === 'ALL' ? undefined : filter)
        if (!cancelled) setCategories(data)
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            getApiErrorMessage(error, 'Unable to load your categories. Please try again.')
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [filter, refreshKey])

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  const visibleSections = SECTIONS.filter(
    (section) => filter === 'ALL' || filter === section.key
  )

  function openCreateDialog() {
    setNotice('')
    setDialog({
      mode: 'create',
      initialValues: { name: '', type: filter === 'INCOME' ? 'INCOME' : 'EXPENSE' },
    })
  }

  function openEditDialog(category) {
    setNotice('')
    setDialog({
      mode: 'edit',
      category,
      initialValues: { name: category.name, type: category.type },
    })
  }

  async function handleSave(payload) {
    if (dialog.mode === 'edit') {
      await updateCategory(dialog.category.id, payload)
      setNotice('Category updated')
    } else {
      await createCategory(payload)
      setNotice('Category created')
    }
    setDialog(null)
    setRefreshKey((key) => key + 1)
  }

  async function handleDelete() {
    await deleteCategory(pendingDelete.id)
    setNotice('Category deleted')
    setPendingDelete(null)
    setRefreshKey((key) => key + 1)
  }

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight">Categories</h1>
          <p className="text-sm text-text-muted mt-1 max-w-xl">
            Organize your spending and income with clear categories.
          </p>
        </div>
        <motion.button
          type="button"
          whileHover={shouldReduceMotion ? undefined : { y: -1 }}
          whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
          onClick={openCreateDialog}
          className="inline-flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-white font-semibold text-sm rounded-md px-4 py-2 transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add category
        </motion.button>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div
          role="group"
          aria-label="Filter categories by type"
          className="inline-flex rounded-lg border border-border bg-surface p-0.5 gap-0.5"
        >
          {FILTERS.map((option) => {
            const active = filter === option.value
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(option.value)}
                className={`rounded-sm px-3 py-1.5 text-sm font-medium transition cursor-pointer ${
                  active
                    ? 'bg-primary text-white'
                    : 'text-text-muted hover:text-text hover:bg-surface-2'
                }`}
              >
                {option.label}
              </button>
            )
          })}
        </div>
        {!loading && !loadError && (
          <p className="text-xs text-text-muted">
            {categories.length} {categories.length === 1 ? 'category' : 'categories'}
          </p>
        )}
      </div>

      <AnimatePresence>
        {notice && <Notice key="notice" className="mt-4">{notice}</Notice>}
      </AnimatePresence>

      {loading && (
        <div
          role="status"
          className="mt-6 flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-surface py-12 text-text-muted"
        >
          <Loader2 className="w-5 h-5 animate-spin text-primary" aria-hidden="true" />
          <p className="text-sm">Loading categories…</p>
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
            className="mt-4 inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {!loading && !loadError && (
        <div className="mt-4 space-y-6">
          {visibleSections.map((section) => {
            const items = categories.filter(
              (category) => category.type === section.key
            )
            const SectionIcon = section.icon
            return (
              <section
                key={section.key}
                aria-labelledby={`section-${section.key}`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center ${section.iconClass}`}
                  >
                    <SectionIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2
                      id={`section-${section.key}`}
                      className="text-base font-semibold tracking-tight flex items-center gap-2"
                    >
                      {section.title}
                      <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-xs font-medium text-text-muted">
                        {items.length}
                      </span>
                    </h2>
                    <p className="text-xs text-text-muted">{section.subtitle}</p>
                  </div>
                </div>

                {items.length === 0 ? (
                  <motion.div
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
                    className="mt-3 flex flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border bg-surface/60 px-5 py-8 text-center"
                  >
                    <Tag className="w-4 h-4 text-text-muted" aria-hidden="true" />
                    <p className="text-sm text-text-muted">{section.empty}</p>
                  </motion.div>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {items.map((category, index) => (
                      <CategoryCard
                        key={category.id}
                        category={category}
                        section={section}
                        index={index}
                        onEdit={openEditDialog}
                        onDelete={setPendingDelete}
                      />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      <AnimatePresence>
        {dialog && (
          <CategoryFormDialog
            key="category-dialog"
            mode={dialog.mode}
            initialValues={dialog.initialValues}
            onClose={() => setDialog(null)}
            onSubmit={handleSave}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingDelete && (
          <ConfirmDialog
            key="delete-category"
            title={`Delete "${pendingDelete.name}"?`}
            description="This category will be removed permanently. This action cannot be undone."
            confirmLabel="Delete category"
            onConfirm={handleDelete}
            onClose={() => setPendingDelete(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}