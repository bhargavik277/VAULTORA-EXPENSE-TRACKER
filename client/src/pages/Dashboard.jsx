import {
  ArrowRight,
  BarChart3,
  CreditCard,
  PieChart as PieChartIcon,
  Plus,
  RefreshCw,
  Tags,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react'
import { motion, useReducedMotion } from 'framer-motion'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import AppLayout from '../components/AppLayout'
import CountUp from '../components/CountUp'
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

export default function Dashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const shouldReduceMotion = useReducedMotion()
  const [preset, setPreset] = useState('thisMonth')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [chartCurrency, setChartCurrency] = useState('')
  const [pieCurrency, setPieCurrency] = useState('')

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
  const effectivePieCurrency = pieCurrency || (currencies.length ? currencies[0] : '')

  const trendData = (() => {
    if (!trends?.items) return []
    const filtered = trends.items.filter((i) => i.currency === effectiveChartCurrency)
    const byPeriod = {}
    for (const item of filtered) {
      byPeriod[item.period] = {
        period: item.period,
        income: Number(item.income),
        expenses: Number(item.expenses),
      }
    }
    return Object.values(byPeriod).sort((a, b) => a.period.localeCompare(b.period))
  })()

  const pieData = breakdown?.items
    ? breakdown.items
        .filter((i) => i.currency === effectivePieCurrency)
        .map((i) => ({ name: i.category_name, value: Number(i.total), percentage: Number(i.percentage) }))
    : []

  const firstName = user?.name?.split(' ')[0] || 'there'

  return (
    <AppLayout>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="text-sm sm:text-base text-text-muted mt-1.5 max-w-xl">
            Welcome back, {firstName}. Here is your financial overview for the selected period.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Date range"
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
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
                className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
              />
              <input
                type="date"
                aria-label="Custom end date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-md bg-surface-2 border border-border px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/25 transition"
              />
            </>
          )}
          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm font-medium text-text hover:border-text-muted/60 transition cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <p className="text-xs text-text-muted mt-2">
        Period: {formatDate(startIso)} → {formatDate(endIso)}
      </p>

      {loading && (
        <div role="status" aria-label="Loading dashboard" className="mt-6 space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-lg border border-border bg-surface animate-pulse" />
            ))}
          </div>
          <div className="h-64 rounded-lg border border-border bg-surface animate-pulse" />
          <span className="sr-only">Loading dashboard…</span>
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="mt-6 rounded-lg border border-danger/40 bg-danger/10 p-6 text-center">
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
        <>
          {/* Summary cards per currency */}
          {overview.totals.map((t) => (
            <section key={t.currency} aria-label={`${t.currency} summary`} className="mt-6">
              <div className="flex items-center gap-2 mb-3">
                <span className="inline-flex items-center rounded-md bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary">
                  {t.currency}
                </span>
                <span className="text-xs text-text-muted">Summary</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: 'easeOut' }}
                  className="rounded-lg border border-border bg-gradient-to-br from-surface to-surface-2/60 p-5 transition-shadow hover:shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wide text-text-muted">Total Income</span>
                    <TrendingUp className="w-4 h-4 text-success" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-success">
                    <CountUp value={Number(t.income)} format={(value) => formatCurrency(value, t.currency)} />
                  </p>
                </motion.div>
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.18, delay: shouldReduceMotion ? 0 : 0.05, ease: 'easeOut' }}
                  className="rounded-lg border border-border bg-gradient-to-br from-surface to-surface-2/60 p-5 transition-shadow hover:shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wide text-text-muted">Total Expenses</span>
                    <TrendingDown className="w-4 h-4 text-danger" aria-hidden="true" />
                  </div>
                  <p className="mt-2 text-2xl font-bold tabular-nums text-danger">
                    <CountUp value={Number(t.expenses)} format={(value) => formatCurrency(value, t.currency)} />
                  </p>
                </motion.div>
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: shouldReduceMotion ? 0 : 0.18, delay: shouldReduceMotion ? 0 : 0.1, ease: 'easeOut' }}
                  className="rounded-lg border border-border bg-gradient-to-br from-surface to-surface-2/60 p-5 transition-shadow hover:shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase tracking-wide text-text-muted">Net Balance</span>
                    <Wallet className="w-4 h-4 text-primary" aria-hidden="true" />
                  </div>
                  <p className={`mt-2 text-2xl font-bold tabular-nums ${Number(t.net) >= 0 ? 'text-success' : 'text-danger'}`}>
                    <CountUp value={Number(t.net)} format={(value) => formatCurrency(value, t.currency)} />
                  </p>
                </motion.div>
              </div>
            </section>
          ))}

          {overview.totals.length === 0 && (
            <div className="mt-6 rounded-lg border border-dashed border-border bg-surface/60 px-6 py-10 text-center">
              <p className="text-sm text-text-muted">No transactions in this period.</p>
            </div>
          )}

          {/* Income vs Expense chart */}
          <section aria-label="Income vs expense trend" className="mt-6 rounded-lg border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold">Income vs Expenses</h2>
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
              <div className="h-64 flex items-center justify-center text-sm text-text-muted">
                No data for this period.
              </div>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trendData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID_STROKE} vertical={false} />
                    <XAxis dataKey="period" tick={CHART_AXIS_TICK} axisLine={false} tickLine={false} />
                    <YAxis tick={CHART_AXIS_TICK} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={CHART_TOOLTIP_STYLE}
                      labelStyle={CHART_TOOLTIP_LABEL_STYLE}
                    />
                    <Area
                      type="monotone"
                      dataKey="income"
                      stroke={CHART_COLORS[1]}
                      strokeWidth={2}
                      fill="url(#incomeGrad)"
                      name="Income"
                      dot={{ r: 3, strokeWidth: 2, fill: '#1a1d23' }}
                      activeDot={{ r: 4 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="expenses"
                      stroke={CHART_COLORS[3]}
                      strokeWidth={2}
                      fill="url(#expenseGrad)"
                      name="Expenses"
                      dot={{ r: 3, strokeWidth: 2, fill: '#1a1d23' }}
                      activeDot={{ r: 4 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>

          {/* Category breakdown */}
          <section aria-label="Expense category breakdown" className="mt-6 rounded-lg border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <PieChartIcon className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold">Expense Breakdown</h2>
              </div>
              {currencies.length > 1 && (
                <select
                  aria-label="Breakdown currency"
                  value={effectivePieCurrency}
                  onChange={(e) => setPieCurrency(e.target.value)}
                  className="rounded-md bg-surface-2 border border-border px-3 py-1.5 text-sm text-text"
                >
                  {currencies.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              )}
            </div>
            {pieData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-sm text-text-muted">
                No expenses in this period.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 items-center">
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={90}
                        paddingAngle={2}
                      >
                        {pieData.map((_, idx) => (
                          <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={CHART_TOOLTIP_STYLE}
                        formatter={(v, n, p) => [formatCurrency(v, effectivePieCurrency), `${p.payload.percentage}%`]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <ul className="space-y-2">
                  {pieData.map((item, idx) => (
                    <li key={item.name} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3 h-3 rounded-sm shrink-0"
                          style={{ background: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="text-text-muted tabular-nums">
                        {item.percentage}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Budget overview */}
          <section aria-label="Budget overview" className="mt-6 rounded-lg border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold">Budget Overview</h2>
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
                <div className="flex flex-wrap gap-3 mb-4 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-0.5 text-warning">
                    {budgetOverview.near_limit_count} near limit
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full border border-danger/40 bg-danger/10 px-2.5 py-0.5 text-danger">
                    {budgetOverview.over_budget_count} over budget
                  </span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {budgetOverview.items.slice(0, 6).map((b) => {
                    const pct = Number(b.percentage_used)
                    const barWidth = Math.min(Math.max(pct, 0), 100)
                    const barColor =
                      b.is_over_budget ? 'bg-danger' : pct >= 80 ? 'bg-warning' : 'bg-primary'
                    return (
                      <div key={b.id} className="rounded-md border border-border bg-surface-2/60 p-4">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium truncate">{b.category?.name}</span>
                          <span className="text-xs text-text-muted">{b.currency}</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface">
                          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${barWidth}%` }} />
                        </div>
                        <div className="flex justify-between mt-2 text-xs text-text-muted tabular-nums">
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

          {/* Recent transactions */}
          <section aria-label="Recent transactions" className="mt-6 rounded-lg border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-primary" aria-hidden="true" />
                <h2 className="text-base font-semibold">Recent Transactions</h2>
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
                {recent.items.map((t) => (
                  <li key={t.id} className="flex items-center justify-between py-3 gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {t.description || t.category?.name}
                      </p>
                      <p className="text-xs text-text-muted">
                        {t.category?.name} · {t.transaction_date}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-semibold tabular-nums shrink-0 ${
                        t.type === 'INCOME' ? 'text-success' : 'text-danger'
                      }`}
                    >
                      {t.type === 'INCOME' ? '+' : '-'}
                      {formatCurrency(t.amount, t.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">No recent transactions.</p>
            )}
          </section>

          {/* Quick actions */}
          <section aria-label="Quick actions" className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Add Transaction', icon: Plus, to: '/transactions' },
              { label: 'View Transactions', icon: CreditCard, to: '/transactions' },
              { label: 'Manage Budgets', icon: Wallet, to: '/budgets' },
              { label: 'Manage Categories', icon: Tags, to: '/categories' },
            ].map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={() => navigate(a.to)}
                className="flex items-center gap-3 rounded-lg border border-border bg-surface p-4 text-sm font-medium text-text hover:border-primary/50 hover:bg-surface-2 transition cursor-pointer"
              >
                <a.icon className="w-5 h-5 text-primary" aria-hidden="true" />
                {a.label}
              </button>
            ))}
          </section>
        </>
      )}
    </AppLayout>
  )
}
