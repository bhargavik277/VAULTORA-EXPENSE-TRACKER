import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { getCurrentUser } from '../services/auth'
import {
  getDashboardBudgetOverview,
  getDashboardCategoryBreakdown,
  getDashboardOverview,
  getDashboardRecentTransactions,
  getDashboardTrends,
} from '../services/dashboard'
import Dashboard from './Dashboard'

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(),
  loginUser: vi.fn(),
  registerUser: vi.fn(),
}))

vi.mock('../services/dashboard', () => ({
  getDashboardOverview: vi.fn(),
  getDashboardTrends: vi.fn(),
  getDashboardCategoryBreakdown: vi.fn(),
  getDashboardRecentTransactions: vi.fn(),
  getDashboardBudgetOverview: vi.fn(),
}))

const sampleUser = {
  id: 1,
  name: 'Alice Kumar',
  email: 'alice@example.com',
}

const now = new Date()
const startIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`

const sampleOverview = {
  period: { start_date: startIso, end_date: startIso },
  totals: [
    { currency: 'INR', income: '5000.00', expenses: '1200.00', net: '3800.00' },
  ],
}

const sampleTrends = {
  period: { start_date: startIso, end_date: startIso },
  group_by: 'month',
  items: [
    { period: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`, currency: 'INR', income: '5000.00', expenses: '1200.00' },
  ],
}

const sampleBreakdown = {
  period: { start_date: startIso, end_date: startIso },
  items: [
    { category_id: 1, category_name: 'Food & Dining', currency: 'INR', total: '720.00', percentage: '60.00' },
    { category_id: 2, category_name: 'Travel', currency: 'INR', total: '480.00', percentage: '40.00' },
  ],
}

const sampleRecent = {
  items: [
    {
      id: 10,
      user_id: 1,
      category_id: 1,
      category: { id: 1, name: 'Food & Dining', type: 'EXPENSE' },
      type: 'EXPENSE',
      amount: '120.00',
      currency: 'INR',
      description: 'Lunch',
      transaction_date: '2026-12-15',
      created_at: '2026-12-15T10:00:00+05:30',
      updated_at: '2026-12-15T10:00:00+05:30',
    },
  ],
}

const sampleBudgetOverview = {
  month: now.getMonth() + 1,
  year: now.getFullYear(),
  items: [
    {
      id: 21,
      user_id: 1,
      category_id: 1,
      category: { id: 1, name: 'Food & Dining', type: 'EXPENSE' },
      amount_limit: '1000.00',
      currency: 'INR',
      month: now.getMonth() + 1,
      year: now.getFullYear(),
      amount_spent: '850.00',
      remaining_amount: '150.00',
      percentage_used: '85.00',
      is_over_budget: false,
      status: 'NEAR_LIMIT',
    },
  ],
  summaries: [
    { currency: 'INR', total_limit: '1000.00', total_spent: '850.00', total_remaining: '150.00', percentage_used: '85.00', budget_count: 1, over_budget_count: 0 },
  ],
  near_limit_count: 1,
  over_budget_count: 0,
}

function renderDashboard() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/transactions" element={<div>transactions page</div>} />
          <Route path="/budgets" element={<div>budgets page</div>} />
          <Route path="/categories" element={<div>categories page</div>} />
          <Route path="/login" element={<div>login page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
  localStorage.setItem('vaultora_token', 'tok-123')
  getCurrentUser.mockResolvedValue(sampleUser)
  getDashboardOverview.mockResolvedValue(sampleOverview)
  getDashboardTrends.mockResolvedValue(sampleTrends)
  getDashboardCategoryBreakdown.mockResolvedValue(sampleBreakdown)
  getDashboardRecentTransactions.mockResolvedValue(sampleRecent)
  getDashboardBudgetOverview.mockResolvedValue(sampleBudgetOverview)
})

describe('Dashboard page', () => {
  it('renders loading state then summary cards, charts, budget and recent transactions', async () => {
    renderDashboard()
    expect(screen.getByRole('status', { name: /loading dashboard/i })).toBeInTheDocument()
    expect(await screen.findByText('Total Income')).toBeInTheDocument()
    expect(screen.getByText('Total Expenses')).toBeInTheDocument()
    expect(screen.getByText('Net Balance')).toBeInTheDocument()
    expect(screen.getByText('Income vs Expenses')).toBeInTheDocument()
    expect(screen.getByText('Expense Breakdown')).toBeInTheDocument()
    expect(screen.getByText('Budget Overview')).toBeInTheDocument()
    expect(screen.getByText('Recent Transactions')).toBeInTheDocument()
    expect(screen.getByText('Lunch')).toBeInTheDocument()
    expect(screen.getAllByText('Food & Dining').length).toBeGreaterThan(0)
  })

  it('shows empty states when no data', async () => {
    getDashboardOverview.mockResolvedValue({ period: sampleOverview.period, totals: [] })
    getDashboardTrends.mockResolvedValue({ period: sampleOverview.period, group_by: 'month', items: [] })
    getDashboardCategoryBreakdown.mockResolvedValue({ period: sampleOverview.period, items: [] })
    getDashboardRecentTransactions.mockResolvedValue({ items: [] })
    getDashboardBudgetOverview.mockResolvedValue({ ...sampleBudgetOverview, items: [] })

    renderDashboard()
    expect(await screen.findByText('No transactions in this period.')).toBeInTheDocument()
    expect(screen.getByText('No data for this period.')).toBeInTheDocument()
    expect(screen.getByText('No expenses in this period.')).toBeInTheDocument()
    expect(screen.getByText('No recent transactions.')).toBeInTheDocument()
    expect(screen.getByText('No budgets for this period.')).toBeInTheDocument()
  })

  it('shows error state and retries', async () => {
    const user = userEvent.setup()
    getDashboardOverview.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    renderDashboard()
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Unable to load dashboard.')
    getDashboardOverview.mockResolvedValue(sampleOverview)
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('Total Income')).toBeInTheDocument()
  })

  it('changes date range preset', async () => {
    const user = userEvent.setup()
    renderDashboard()
    await screen.findByText('Total Income')
    const select = screen.getByLabelText('Date range')
    await user.selectOptions(select, 'lastMonth')
    await waitFor(() => expect(getDashboardOverview).toHaveBeenCalledTimes(2))
  })

  it('passes the selected date range to recent transactions', async () => {
    const user = userEvent.setup()
    renderDashboard()
    await screen.findByText('Total Income')
    const select = screen.getByLabelText('Date range')
    await user.selectOptions(select, 'lastMonth')
    await waitFor(() =>
      expect(getDashboardRecentTransactions).toHaveBeenCalledWith({
        start_date: expect.any(String),
        end_date: expect.any(String),
        limit: 8,
      })
    )
    const lastCall = getDashboardRecentTransactions.mock.calls.at(-1)[0]
    expect(lastCall.start_date).not.toBe(lastCall.end_date)
    expect(lastCall.start_date.slice(5)).toBe('11-01')
    expect(lastCall.end_date.slice(5)).toBe('11-30')
  })

  it('quick actions navigate', async () => {
    const user = userEvent.setup()
    renderDashboard()
    await screen.findByText('Total Income')
    await user.click(screen.getByRole('button', { name: /manage budgets/i }))
    expect(await screen.findByText('budgets page')).toBeInTheDocument()
  })
})
