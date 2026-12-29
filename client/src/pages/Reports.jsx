import {
  ArrowDownToLine,
  Calendar,
  ChartColumn,
  CircleAlert,
  Loader2,
  RotateCcw,
  TrendingUp,
} from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import { getApiErrorMessage } from '../lib/api-error'
import { CHART_COLORS, CHART_GRID_STROKE, CHART_AXIS_TICK, CHART_TOOLTIP_STYLE, CHART_TOOLTIP_LABEL_STYLE } from '../lib/chart-theme'
import { formatCurrency, formatDate } from '../lib/format'
import CountUp from '../components/CountUp'
import { categoryRows } from '../lib/report-rows'
import {
  exportReport,
  getCategoryBreakdown,
  getIncomeVsExpense,
  getMonthlySummary,
  getReportSummary,
} from '../services/reports'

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

function currentMonthRange() {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth(), 1)
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0)
  return {
    start: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`,
    end: `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(
      end.getDate(),
    ).padStart(2, '0')}`,
  }
}

function lastMonthRange() {
  const now = new Date()
  const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const end = new Date(now.getFullYear(), now.getMonth(), 0)
  const iso = (value) =>
    `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(
      value.getDate(),
    ).padStart(2, '0')}`
  return { start: iso(start), end: iso(end) }
}

const PRESETS = [
  { id: 'current', label: 'This month', range: currentMonthRange },
  { id: 'last', label: 'Last month', range: lastMonthRange },
]

function ReportSkeleton() {
  return (
    <div role="status" aria-label="Loading reports" className="mt-6 space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-32 rounded-xl border border-border bg-surface p-6 animate-pulse space-y-3"
          >
            <div className="h-4 w-1/2 rounded bg-surface-2" />
            <div className="h-7 w-3/4 rounded bg-surface-2" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[1, 2].map((item) => (
          <div
            key={item}
            className="h-72 rounded-xl border border-border bg-surface p-6 animate-pulse"
          >
            <div className="h-5 w-1/3 rounded bg-surface-2" />
            <div className="mt-6 h-40 rounded-md bg-surface-2" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading reports…</span>
    </div>
  )
}

function ErrorState({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="mt-6 rounded-lg border border-danger/40 bg-danger/10 p-6 text-center"
    >
      <p className="text-sm text-danger">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer"
      >
        <RotateCcw className="w-4 h-4" aria-hidden="true" />
        Try again
      </button>
    </div>
  )
}

function EmptyState({ title, description }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-surface/60 px-6 py-12 text-center">
      <div className="w-10 h-10 rounded-md bg-primary-soft text-primary flex items-center justify-center">
        <ChartColumn className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-sm text-text-muted max-w-sm">{description}</p>
    </div>
  )
}

function KpiCard({ label, value, hint, tone = 'default', index = 0 }) {
  const shouldReduceMotion = useReducedMotion()
  return (
    <motion.div
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.28, delay: shouldReduceMotion ? 0 : index * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-xl border border-border bg-surface p-4"
    >
      <p className="text-xs uppercase tracking-wide text-text-muted">{label}</p>
      <p
        className={`mt-1 text-lg font-semibold tabular-nums ${
          tone === 'danger' ? 'text-danger' : 'text-text'
        }`}
      >
        {value}
      </p>
      {hint && <p className="mt-1 text-xs text-text-muted">{hint}</p>}
    </motion.div>
  )
}

function IncomeVsExpenseChart({ data, currency }) {
  if (!data || data.items.length === 0) {
    return (
      <EmptyState
        title="No income or expense data"
        description="There is nothing to chart for this period and currency."
      />
    )
  }
  return (
    <div className="h-72 w-full">
      <IncomeVsExpenseRecharts data={data} currency={currency} />
    </div>
  )
}


function IncomeVsExpenseRecharts({ data, currency }) {
  const shouldReduceMotion = useReducedMotion()
  const points = data.items
    .filter((item) => item.currency === currency)
    .map((item) => ({
      period: item.period,
      income: Number(item.income),
      expenses: Number(item.expenses),
    }))

  if (points.length === 0) {
    return <EmptyState title="No data for this currency" description="Select All currencies or another currency to see the chart." />
  }

  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_STROKE} />
        <XAxis dataKey="period" tick={CHART_AXIS_TICK} />
        <YAxis tick={CHART_AXIS_TICK} />
        <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelStyle={CHART_TOOLTIP_LABEL_STYLE} cursor={{ fill: 'rgba(168, 90, 122, 0.06)' }} />
        <Legend />
        <Bar dataKey="income" name="Income" fill="#1A7A60" radius={[4, 4, 0, 0]} isAnimationActive={!shouldReduceMotion} animationDuration={900} />
        <Bar dataKey="expenses" name="Expenses" fill="#B84A6A" radius={[4, 4, 0, 0]} isAnimationActive={!shouldReduceMotion} animationDuration={900} />
      </BarChart>
    </ResponsiveContainer>
  )
}

function CategoryChart({ items }) {
  const shouldReduceMotion = useReducedMotion()
  if (!items || items.length === 0) {
    return <EmptyState title="No expense categories" description="Add expenses to see a category breakdown." />
  }
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={items}
            dataKey="value"
            nameKey="label"
            innerRadius="55%"
            outerRadius="90%"
            paddingAngle={2}
            isAnimationActive={!shouldReduceMotion}
            animationDuration={900}
          >
            {items.map((entry, index) => (
              <Cell key={entry.key} fill={CHART_COLORS[index % CHART_COLORS.length]} />
            ))}
          </Pie>
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelStyle={CHART_TOOLTIP_LABEL_STYLE} />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}

function MonthlyChart({ items, currency }) {
  const shouldReduceMotion = useReducedMotion()
  if (!items || items.length === 0) {
    return <EmptyState title="No monthly data" description="There is no data in this range to chart." />
  }
  const points = items
    .filter((item) => item.currency === currency)
    .map((item) => ({
      period: item.period,
      income: Number(item.income),
      expenses: Number(item.expenses),
      net: Number(item.net),
    }))

  if (points.length === 0) {
    return <EmptyState title="No data for this currency" description="Choose All currencies or another currency to see the chart." />
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_STROKE} />
          <XAxis dataKey="period" tick={CHART_AXIS_TICK} />
          <YAxis tick={CHART_AXIS_TICK} />
          <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelStyle={CHART_TOOLTIP_LABEL_STYLE} cursor={{ fill: 'rgba(168, 90, 122, 0.06)' }} />
          <Legend />
          <Bar dataKey="income" name="Income" fill="#1A7A60" radius={[4, 4, 0, 0]} isAnimationActive={!shouldReduceMotion} animationDuration={900} />
          <Bar dataKey="expenses" name="Expenses" fill="#B84A6A" radius={[4, 4, 0, 0]} isAnimationActive={!shouldReduceMotion} animationDuration={900} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function ReportCard({ title, description, children, actions, index = 0 }) {
  const shouldReduceMotion = useReducedMotion()
  return (
    <motion.section
      initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: shouldReduceMotion ? 0 : 0.3, delay: shouldReduceMotion ? 0 : 0.06 + index * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className="min-w-0 rounded-xl border border-border bg-surface p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-text-muted">{description}</p>
        </div>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </motion.section>
  )
}

function ExportButton({ label, onClick, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-text-muted/60 transition disabled:opacity-60 cursor-pointer"
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <ArrowDownToLine className="w-3.5 h-3.5" aria-hidden="true" />
      )}
      {loading ? 'Exporting…' : label}
    </button>
  )
}

export default function Reports() {
  const shouldReduceMotion = useReducedMotion()
  const defaults = useMemo(() => currentMonthRange(), [])
  const [startDate, setStartDate] = useState(defaults.start)
  const [endDate, setEndDate] = useState(defaults.end)
  const [currency, setCurrency] = useState('ALL')

  const [summary, setSummary] = useState(null)
  const [incomeVsExpense, setIncomeVsExpense] = useState(null)
  const [categories, setCategories] = useState(null)
  const [monthly, setMonthly] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(null)
  const [notice, setNotice] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(null), 4000)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      const params = {
        start_date: startDate,
        end_date: endDate,
        currency: currency === 'ALL' ? undefined : currency,
      }
      try {
        const [summaryData, iveData, categoryData, monthlyData] = await Promise.all([
          getReportSummary(params),
          getIncomeVsExpense({ ...params, group_by: 'month' }),
          getCategoryBreakdown(params),
          getMonthlySummary(params),
        ])
        if (!cancelled) {
          setSummary(summaryData)
          setIncomeVsExpense(iveData)
          setCategories(categoryData)
          setMonthly(monthlyData)
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, 'Unable to load reports. Please try again.'))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [startDate, endDate, currency, refreshKey])

  async function handleExport(kind) {
    setExporting(kind)
    try {
      await exportReport(kind, {
        start_date: startDate,
        end_date: endDate,
        currency: currency === 'ALL' ? undefined : currency,
      })
      setNotice({ tone: 'success', message: 'Report exported successfully.' })
    } catch (err) {
      setNotice({
        tone: 'error',
        message: getApiErrorMessage(err, 'Export failed. Please try again.'),
      })
    } finally {
      setExporting(null)
    }
  }

  const presetLabel = `${MONTH_NAMES[new Date(startDate).getMonth()]} ${new Date(
    startDate,
  ).getFullYear()}`

  const allCurrencies = useMemo(() => {
    const seen = new Set()
    const add = (list) => list.forEach((item) => seen.add(item.currency))
    add(summary?.totals || [])
    add(incomeVsExpense?.items || [])
    add(categories?.items || [])
    add(monthly?.items || [])
    return Array.from(seen).sort()
  }, [summary, incomeVsExpense, categories, monthly])

  const chartCurrency = currency === 'ALL' ? allCurrencies[0] : currency

  if (loading) {
    return (
      <>
        <PageHeader />
        <ReportSkeleton />
      </>
    )
  }

  return (
    <>
      <PageHeader />

      <section
        aria-label="Report filters"
        className="mt-6 flex flex-wrap items-end justify-between gap-3 rounded-xl border border-border bg-surface p-3.5"
      >
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs text-text-muted">
            Start date
            <input
              type="date"
              aria-label="Start date"
              value={startDate}
              max={endDate || undefined}
              onChange={(event) => setStartDate(event.target.value)}
              className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-text-muted">
            End date
            <input
              type="date"
              aria-label="End date"
              value={endDate}
              min={startDate || undefined}
              onChange={(event) => setEndDate(event.target.value)}
              className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-text-muted">
            Currency
            <select
              aria-label="Report currency"
              value={currency}
              onChange={(event) => setCurrency(event.target.value)}
              className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
            >
              <option value="ALL">All currencies</option>
              {allCurrencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                const range = preset.range()
                setStartDate(range.start)
                setEndDate(range.end)
              }}
              className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs font-medium text-text-muted hover:text-text hover:border-text-muted/60 transition cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      <AnimatePresence>
        {notice && (
          <motion.div
            key="notice"
            initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
            role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`mt-4 flex items-center gap-2 rounded-md border px-3.5 py-2.5 text-sm ${
            notice.tone === 'error'
              ? 'border-danger/40 bg-danger/10 text-danger'
              : 'border-success/40 bg-success/10 text-success'
          }`}
        >
          {notice.tone === 'error' ? (
            <CircleAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <TrendingUp className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          {notice.message}
        </motion.div>
        )}
      </AnimatePresence>

      {error && <ErrorState message={error} onRetry={() => setRefreshKey((key) => key + 1)} />}

      {!error && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              index={0}
              label="Income"
              value={summary ? formatCurrency(
                summary.totals
                  .filter((item) => item.currency === (chartCurrency || 'INR'))
                  .reduce((sum, item) => sum + Number(item.income), 0),
                chartCurrency || 'INR',
              ) : '—'}
              hint="Selected period"
            />
            <KpiCard
              index={1}
              label="Expenses"
              value={summary ? formatCurrency(
                summary.totals
                  .filter((item) => item.currency === (chartCurrency || 'INR'))
                  .reduce((sum, item) => sum + Number(item.expenses), 0),
                chartCurrency || 'INR',
              ) : '—'}
              hint="Selected period"
            />
            <KpiCard
              index={2}
              label="Net"
              value={summary ? formatCurrency(
                summary.totals
                  .filter((item) => item.currency === (chartCurrency || 'INR'))
                  .reduce((sum, item) => sum + Number(item.net), 0),
                chartCurrency || 'INR',
              ) : '—'}
              hint="Income minus expenses"
              tone="danger"
            />
            <KpiCard
              index={3}
              label="Currencies"
              value={String(allCurrencies.length)}
              hint="Separate per currency"
            />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <ReportCard
              index={0}
              title="Income vs Expenses"
              description="Monthly totals for the selected period."
              actions={
                <ExportButton
                  label="Export CSV"
                  loading={exporting === 'income-vs-expense'}
                  onClick={() => handleExport('income-vs-expense')}
                />
              }
            >
              <IncomeVsExpenseChart data={incomeVsExpense} currency={chartCurrency} />
            </ReportCard>

            <ReportCard
              index={1}
              title="Category Breakdown"
              description="Expenses by category, percentages within each currency."
              actions={
                <ExportButton
                  label="Export CSV"
                  loading={exporting === 'category-breakdown'}
                  onClick={() => handleExport('category-breakdown')}
                />
              }
            >
              <CategoryChart items={categoryRows(categories?.items || [])} />
            </ReportCard>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <ReportCard
              index={2}
              title="Monthly Summary"
              description="Income, expenses and net per month."
              actions={
                <ExportButton
                  label="Export CSV"
                  loading={exporting === 'monthly'}
                  onClick={() => handleExport('monthly')}
                />
              }
            >
              <MonthlyChart items={monthly?.items || []} currency={chartCurrency} />
            </ReportCard>

            <ReportCard
              index={3}
              title="Report Totals"
              description="Summary totals for each currency."
              actions={
                <ExportButton
                  label="Export CSV"
                  loading={exporting === 'summary'}
                  onClick={() => handleExport('summary')}
                />
              }
            >
              {!summary || summary.totals.length === 0 ? (
                <EmptyState
                  title="No transactions in this range"
                  description="Try a different date range or add transactions to see totals."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-text-muted uppercase tracking-wide">
                        <th className="py-2 pr-3">Currency</th>
                        <th className="py-2 pr-3 text-right">Income</th>
                        <th className="py-2 pr-3 text-right">Expenses</th>
                        <th className="py-2 text-right">Net</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.totals.map((item) => (
                        <tr key={item.currency} className="border-t border-border/80">
                          <td className="py-2 pr-3 font-medium">{item.currency}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            <CountUp value={Number(item.income)} format={(value) => formatCurrency(value, item.currency)} />
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            <CountUp value={Number(item.expenses)} format={(value) => formatCurrency(value, item.currency)} />
                          </td>
                          <td className="py-2 text-right tabular-nums">
                            <CountUp value={Number(item.net)} format={(value) => formatCurrency(value, item.currency)} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </ReportCard>
          </div>

          <div className="mt-4">
            <ReportCard
              index={4}
              title="Category Detail"
              description="Every category and currency in the selected period."
              actions={
                <ExportButton
                  label="Export CSV"
                  loading={exporting === 'category-breakdown'}
                  onClick={() => handleExport('category-breakdown')}
                />
              }
            >
              {!categories || categories.items.length === 0 ? (
                <EmptyState
                  title="No expenses in this range"
                  description="There are no expense transactions to list for this period and currency."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-text-muted uppercase tracking-wide">
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Currency</th>
                        <th className="py-2 pr-3 text-right">Total</th>
                        <th className="py-2 text-right">Share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.items.map((item) => (
                        <tr
                          key={`${item.category_id}-${item.currency}`}
                          className="border-t border-border/80"
                        >
                          <td className="py-2 pr-3">{item.category_name}</td>
                          <td className="py-2 pr-3 text-text-muted">{item.currency}</td>
                          <td className="py-2 pr-3 text-right tabular-nums">
                            {formatCurrency(item.total, item.currency)}
                          </td>
                          <td className="py-2 text-right tabular-nums text-text-muted">
                            {item.percentage}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </ReportCard>
          </div>

          <p className="mt-4 text-xs text-text-muted">
            Period: {formatDate(startDate)} → {formatDate(endDate)} · Preset:{' '}
            {presetLabel}
          </p>
        </>
      )}
    </>
  )
}

function PageHeader() {
  return (
    <div role="banner" className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h1 className="font-display text-4xl font-semibold tracking-tight">Reports</h1>
        <p className="text-sm sm:text-base text-text-muted mt-1.5 max-w-xl">
          Income versus expense, category breakdowns and monthly summaries for any
          date range. Currencies are always reported separately.
        </p>
      </div>
      <div         className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-muted">
        <Calendar className="w-4 h-4 text-primary" aria-hidden="true" />
        Date and currency filters apply to every report.
      </div>
    </div>
  )
}