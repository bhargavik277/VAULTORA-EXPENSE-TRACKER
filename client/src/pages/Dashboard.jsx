import {
  ArrowRight,
  BarChart3,
  CreditCard,
  Plus,
  RefreshCw,
  Tags,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'

import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import CountUp from '../components/CountUp'
import { motion, useReducedMotion } from 'framer-motion'
import { fadeUp, staggerContainer } from '../lib/motion'
import { useAuth } from '../hooks/useAuth'
import { formatCurrency, formatDate } from '../lib/format'
import { getApiErrorMessage } from '../lib/api-error'
import {
  CHART_AXIS_TICK,
  CHART_COLORS,
  CHART_GRID_STROKE,
  CHART_TOOLTIP_LABEL_STYLE,
  CHART_TOOLTIP_STYLE,
} from '../lib/chart-theme'
import {
  getDashboardBudgetOverview,
  getDashboardCategoryBreakdown,
  getDashboardOverview,
  getDashboardRecentTransactions,
  getDashboardTrends,
} from '../services/dashboard'

const PRESETS = [
  { value: 'thisMonth', label: 'This month' },
  { value: 'lastMonth', label: 'Last month' },
  { value: 'last3Months', label: 'Last 3 months' },
  { value: 'thisYear', label: 'This year' },
  { value: 'custom', label: 'Custom' },
]

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function toIso(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function presetRange(preset, customStart, customEnd) {
  const now = new Date()
  const y = now.getFullYear()
  const m = now.getMonth()
  switch (preset) {
    case 'thisMonth':
      return { start: new Date(y, m, 1), end: new Date(y, m + 1, 0) }
    case 'lastMonth':
      return { start: new Date(y, m - 1, 1), end: new Date(y, m, 0) }
    case 'last3Months':
      return { start: new Date(y, m - 2, 1), end: new Date(y, m + 1, 0) }
    case 'thisYear':
      return { start: new Date(y, 0, 1), end: new Date(y, 11, 31) }
    case 'custom': {
      const s = customStart ? new Date(customStart) : new Date(y, m, 1)
      const e = customEnd ? new Date(customEnd) : new Date(y, m + 1, 0)
      return { start: s, end: e }
    }
    default:
      return { start: new Date(y, m, 1), end: new Date(y, m + 1, 0) }
  }
}

function formatPeriod(period) {
  if (!period || period.length < 7) return period
  const parts = period.split('-')
  const m = Number(parts[1])
  if (!m || m < 1 || m > 12) return period
  return `${MONTH_SHORT[m - 1]} ${parts[0].slice(2)}`
}

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const shouldReduceMotion = useReducedMotion()
  const [preset, setPreset] = useState('thisMonth')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [chartCurrency, setChartCurrency] = useState('')
  const [breakdownCurrency, setBreakdownCurrency] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)

  const [overview, setOverview] = useState(null)
  const [trends, setTrends] = useState(null)
  const [breakdown, setBreakdown] = useState(null)
  const [recent, setRecent] = useState(null)
  const [budgetOverview, setBudgetOverview] = useState(null)

  const range = useMemo(
    () => presetRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  )
  const startIso = toIso(range.start)
  const endIso = toIso(range.end)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError('')
      try {
        const [ov, tr, bd, rc, bo] = await Promise.all([
          getDashboardOverview({ start_date: startIso, end_date: endIso }),
          getDashboardTrends({ start_date: startIso, end_date: endIso, group_by: 'month' }),
          getDashboardCategoryBreakdown({ start_date: startIso, end_date: endIso }),
          getDashboardRecentTransactions({ start_date: startIso, end_date: endIso, limit: 8 }),
          getDashboardBudgetOverview({}),
        ])
        if (cancelled) return
        setOverview(ov)
        setTrends(tr)
        setBreakdown(bd)
        setRecent(rc)
        setBudgetOverview(bo)
      } catch (err) {
        if (!cancelled) setError(getApiErrorMessage(err, 'Unable to load dashboard.'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [startIso, endIso, refreshKey])

  const currencies = overview?.totals?.map((t) => t.currency) || []
  const effectiveChartCurrency = chartCurrency || (currencies.length ? currencies[0] : '')
  const effectiveBreakdownCurrency = breakdownCurrency || (currencies.length ? currencies[0] : '')

  const trendData = (() => {
    if (!trends?.items) return []
    const filtered = trends.items.filter((i) => i.currency === effectiveChartCurrency)
    const byPeriod = {}
    for (const item of filtered) {
      byPeriod[item.period] = {
        period: item.period,
        label: formatPeriod(item.period),
        income: Number(item.income),
        expenses: Number(item.expenses),
      }
    }
    return Object.values(byPeriod).sort((a, b) => a.period.localeCompare(b.period))
  })()

  const breakdownData = breakdown?.items
    ? breakdown.items
        .filter((i) => i.currency === effectiveBreakdownCurrency)
        .map((i) => ({ name: i.category_name, value: Number(i.total), percentage: Number(i.percentage) }))
    : []

  const firstName = user?.name?.split(' ')[0] || 'there'

  return (
    <>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold mb-2">
            01 — Overview
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.05]">
            Good to see you, {firstName}.
          </h1>
          <p className="text-base text-text-muted mt-3 max-w-xl leading-relaxed">
            A clear picture of your finances for the selected period.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range"
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="rounded-md bg-surface-2 border border-border px-3 py-1.5 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
          >
            {PRESETS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
          {preset === 'custom' && (
            <>
              <input
                type="date"
                aria-label="Custom start date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-md bg-surface-2 border border-border px-3 py-1.5 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
              />
              <input
                type="date"
                aria-label="Custom end date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-md bg-surface-2 border border-border px-3 py-1.5 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
              />
            </>
          )}
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-3 py-1.5 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <p className="text-sm text-text-muted mt-3 font-medium">
        {formatDate(startIso)} — {formatDate(endIso)}
      </p>

      {loading && (
        <div role="status" aria-label="Loading dashboard" className="mt-4 space-y-4">
          <div className="h-40 rounded-2xl border border-border bg-surface animate-pulse" />
          <div className="h-64 rounded-2xl border border-border bg-surface animate-pulse" />
          <span className="sr-only">Loading dashboard…</span>
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="mt-4 rounded-lg border border-danger/40 bg-danger/10 p-6 text-center">
          <p className="text-sm text-danger">{error}</p>
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="mt-4 inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {!loading && !error && overview && (
        <motion.div variants={staggerContainer} initial="hidden" animate="show" className="space-y-0">
          {/* Financial overview (prominent focal point) */}
          <motion.section variants={fadeUp} aria-label="Financial overview" className="mt-6 rounded-3xl border border-border bg-surface overflow-hidden shadow-sm">
            {overview.totals.length === 0 ? (
              <div className="px-8 py-14 text-center">
                <p className="text-base text-text-muted">No transactions in this period.</p>
              </div>
            ) : (
              <>
                {/* Deep plum balance panel */}
                <div className="bg-plum px-8 py-10 text-white relative overflow-hidden">
                  <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-white/5 blur-3xl" />
                  <div className="relative">
                    <div className="flex items-center justify-between gap-3 mb-8">
                      <div className="flex items-center gap-2.5">
                        <Wallet className="w-5 h-5 text-white/60" aria-hidden="true" />
                        <h2 className="text-sm font-medium text-white/70 tracking-wide uppercase">Net Balance</h2>
                      </div>
                      <span className="text-xs text-white/50 font-medium">Selected period</span>
                    </div>
                    <div className="divide-y divide-white/10">
                      {overview.totals.map((t) => (
                        <div key={t.currency} className="py-4 first:pt-0 last:pb-0">
                          <span className="inline-flex items-center rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold text-white/90 mb-3">
                            {t.currency}
                          </span>
                          <p className={`font-display text-5xl sm:text-6xl font-semibold tabular-nums leading-none ${Number(t.net) >= 0 ? 'text-white' : 'text-danger'}`}>
                            <CountUp value={Number(t.net)} format={(value) => formatCurrency(value, t.currency)} />
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
                {/* Compact supporting metrics */}
                <div className="grid grid-cols-2 divide-x divide-border">
                  <div className="px-8 py-6">
                    <p className="text-xs uppercase tracking-[0.15em] text-text-muted font-semibold">Total Income</p>
                    {overview.totals.map((t) => (
                      <p key={t.currency} className="mt-2 font-display text-2xl font-semibold tabular-nums text-success">
                        <CountUp value={Number(t.income)} format={(value) => formatCurrency(value, t.currency)} />
                      </p>
                    ))}
                  </div>
                  <div className="px-8 py-6">
                    <p className="text-xs uppercase tracking-[0.15em] text-text-muted font-semibold">Total Expenses</p>
                    {overview.totals.map((t) => (
                      <p key={t.currency} className="mt-2 font-display text-2xl font-semibold tabular-nums text-danger">
                        <CountUp value={Number(t.expenses)} format={(value) => formatCurrency(value, t.currency)} />
                      </p>
                    ))}
                  </div>
                </div>
              </>
            )}
          </motion.section>

          {/* Income vs Expense chart */}
          <motion.section variants={fadeUp} aria-label="Income vs expense trend" className="mt-6 rounded-2xl border border-border bg-surface p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold">Income vs Expenses</h2>
              </div>
              {currencies.length > 1 && (
                <select
                  aria-label="Chart currency"
                  value={effectiveChartCurrency}
                  onChange={(e) => setChartCurrency(e.target.value)}
                  className="rounded-md bg-surface-2 border border-border px-3 py-1.5 text-sm text-text"
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}
            </div>
            {trendData.length === 0 ? (
              <div className="h-56 flex items-center justify-center text-sm text-text-muted">
                No data for this period.
              </div>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1A7A60" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#1A7A60" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#B84A6A" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#B84A6A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_STROKE} vertical={false} />
                    <XAxis dataKey="label" tick={CHART_AXIS_TICK} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={CHART_AXIS_TICK}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v)}
                      width={40}
                    />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                      formatter={(v, name) => [formatCurrency(v, effectiveChartCurrency), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12, color: '#6B5A6B' }} />
                    <Area
                      isAnimationActive={!shouldReduceMotion}
                      animationDuration={900}
                      type="monotone"
                      dataKey="income"
                      stroke="#1A7A60"
                      strokeWidth={2}
                      fill="url(#incomeGrad)"
                      name="Income"
                      dot={{ r: 3, strokeWidth: 2, fill: '#FFFFFF' }}
                      activeDot={{ r: 4 }}
                    />
                    <Area
                      isAnimationActive={!shouldReduceMotion}
                      animationDuration={900}
                      type="monotone"
                      dataKey="expenses"
                      stroke="#B84A6A"
                      strokeWidth={2}
                      fill="url(#expenseGrad)"
                      name="Expenses"
                      dot={{ r: 3, strokeWidth: 2, fill: '#FFFFFF' }}
                      activeDot={{ r: 4 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </motion.section>

          {/* Category breakdown + Budget overview side by side */}
          <motion.div variants={fadeUp} className="mt-4 grid gap-4 lg:grid-cols-2">
            <section aria-label="Expense category breakdown" className="rounded-2xl border border-border bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <Tags className="w-4 h-4 text-primary" aria-hidden="true" />
                  <h2 className="font-display text-xl font-semibold">Expense Breakdown</h2>
                </div>
                {currencies.length > 1 && (
                  <select
                    aria-label="Breakdown currency"
                    value={effectiveBreakdownCurrency}
                    onChange={(e) => setBreakdownCurrency(e.target.value)}
                    className="rounded-md bg-surface-2 border border-border px-3 py-1.5 text-sm text-text"
                  >
                    {currencies.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                )}
              </div>
              {breakdownData.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-sm text-text-muted">
                  No expenses in this period.
                </div>
              ) : (
                <div className="space-y-3">
                  {breakdownData.map((item, idx) => {
                    const max = Math.max(...breakdownData.map((d) => d.value), 1)
                    const width = (item.value / max) * 100
                    const color = CHART_COLORS[idx % CHART_COLORS.length]
                    return (
                      <div
                        key={item.name}
                        className="group relative"
                        title={`${item.name}: ${formatCurrency(item.value, effectiveBreakdownCurrency)} (${item.percentage}%)`}
                      >
                        <div className="flex items-center justify-between gap-3 text-sm mb-1.5">
                          <span className="flex items-center gap-2 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: color }} />
                            <span className="truncate font-medium">{item.name}</span>
                          </span>
                          <span className="tabular-nums shrink-0">
                            <span className="font-semibold">{formatCurrency(item.value, effectiveBreakdownCurrency)}</span>
                            <span className="text-text-muted ml-2">{item.percentage}%</span>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
                          <motion.div
                            className="h-full rounded-full"
                            style={{ background: color }}
                            initial={shouldReduceMotion ? { width: `${width}%` } : { width: 0 }}
                            animate={{ width: `${width}%` }}
                            transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : 0.1 + idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                          />
                        </div>
                        <div className="pointer-events-none absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity z-10 rounded-md border border-border bg-surface px-2 py-1 text-xs shadow-sm whitespace-nowrap">
                          {item.name} · {formatCurrency(item.value, effectiveBreakdownCurrency)} · {item.percentage}%
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <section aria-label="Budget overview" className="rounded-2xl border border-border bg-surface p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-primary" aria-hidden="true" />
                  <h2 className="font-display text-xl font-semibold">Budget Overview</h2>
                </div>
                <Link
                  to="/budgets"
                  className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                >
                  Manage budgets <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              </div>
              {budgetOverview && budgetOverview.items.length > 0 ? (
                <>
                  <div className="flex flex-wrap gap-2 mb-3 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-0.5 text-warning">
                      {budgetOverview.near_limit_count} Near Limit
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-danger/40 bg-danger/10 px-2.5 py-0.5 text-danger">
                      {budgetOverview.over_budget_count} Over Budget
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {budgetOverview.items.slice(0, 6).map((b) => {
                      const pct = Number(b.percentage_used)
                      const barWidth = Math.min(Math.max(pct, 0), 100)
                      const barColor =
                        b.is_over_budget ? 'bg-danger' : pct >= 80 ? 'bg-warning' : 'bg-primary'
                      return (
                        <div key={b.id} className="rounded-md border border-border bg-surface-2/50 p-3">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-sm font-medium truncate">{b.category?.name}</span>
                            <span className="text-xs text-text-muted">{b.currency}</span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                            <motion.div
                              className={`h-full rounded-full ${barColor}`}
                              initial={shouldReduceMotion ? { width: `${barWidth}%` } : { width: 0 }}
                              animate={{ width: `${barWidth}%` }}
                              transition={{ duration: shouldReduceMotion ? 0 : 0.5, delay: shouldReduceMotion ? 0 : 0.05, ease: [0.22, 1, 0.36, 1] }}
                            />
                          </div>
                          <div className="flex justify-between mt-1.5 text-xs text-text-muted tabular-nums">
                            <span>{formatCurrency(b.amount_spent, b.currency)}</span>
                            <span>{formatCurrency(b.amount_limit, b.currency)}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </>
              ) : (
                <p className="text-sm text-text-muted">No budgets for this period.</p>
              )}
            </section>
          </motion.div>

          {/* Recent transactions */}
          <motion.section variants={fadeUp} aria-label="Recent transactions" className="mt-4 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="font-display text-xl font-semibold">Recent Transactions</h2>
              </div>
              <Link
                to="/transactions"
                className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
              >
                View all <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
            {recent?.items?.length ? (
              <ul className="divide-y divide-border">
                {recent.items.map((t, index) => (
                  <motion.li
                    key={t.id}
                    initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: shouldReduceMotion ? 0 : 0.2, delay: shouldReduceMotion ? 0 : Math.min(index * 0.035, 0.2) }}
                    className="flex items-center justify-between py-2 gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-8 h-8 shrink-0 rounded-md flex items-center justify-center bg-surface-2 ${
                          t.type === 'INCOME' ? 'text-success' : 'text-danger'
                        }`}
                      >
                        {t.type === 'INCOME' ? (
                          <TrendingUp className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <TrendingDown className="w-4 h-4" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {t.description || t.category?.name}
                        </p>
                        <p className="text-xs text-text-muted">
                          {t.category?.name} · {t.transaction_date}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-semibold tabular-nums shrink-0 ${
                        t.type === 'INCOME' ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {t.type === 'INCOME' ? '+' : '-'}
                      {formatCurrency(t.amount, t.currency)}
                    </span>
                  </motion.li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">No recent transactions.</p>
            )}
          </motion.section>

          {/* Quick actions */}
          <motion.section variants={fadeUp} aria-label="Quick actions" className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Add Transaction', icon: Plus, to: '/transactions' },
              { label: 'View Transactions', icon: CreditCard, to: '/transactions' },
              { label: 'Manage Budgets', icon: Wallet, to: '/budgets' },
              { label: 'Manage Categories', icon: Tags, to: '/categories' },
            ].map((a) => (
              <motion.button
                key={a.label}
                type="button"
                whileHover={shouldReduceMotion ? undefined : { y: -1 }}
                whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                onClick={() => navigate(a.to)}
                className="flex items-center gap-2.5 rounded-md border border-border bg-surface px-3 py-2.5 text-sm font-medium text-text hover:border-primary/50 hover:bg-surface-2 transition cursor-pointer"
              >
                <a.icon className="w-4 h-4 text-primary" aria-hidden="true" />
                {a.label}
              </motion.button>
            ))}
          </motion.section>
        </motion.div>
      )}
    </>
  )
}