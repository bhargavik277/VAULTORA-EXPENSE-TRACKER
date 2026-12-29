import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { getCurrentUser } from '../services/auth'
import {
  createBudget,
  deleteBudget,
  listBudgets,
  updateBudget,
} from '../services/budgets'
import { listCategories } from '../services/categories'
import Budgets from './Budgets'

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(),
  loginUser: vi.fn(),
  registerUser: vi.fn(),
}))

vi.mock('../services/categories', () => ({
  listCategories: vi.fn(),
}))

vi.mock('../services/budgets', () => ({
  listBudgets: vi.fn(),
  createBudget: vi.fn(),
  updateBudget: vi.fn(),
  deleteBudget: vi.fn(),
}))

const sampleUser = {
  id: 1,
  name: 'Alice Kumar',
  email: 'alice@example.com',
}

const sampleExpenseCategories = [
  { id: 1, user_id: 1, name: 'Food & Dining', type: 'EXPENSE', is_default: true },
  { id: 2, user_id: 1, name: 'Travel', type: 'EXPENSE', is_default: true },
  { id: 3, user_id: 1, name: 'Shopping', type: 'EXPENSE', is_default: true },
]

const now = new Date()
const CURRENT_MONTH = now.getMonth() + 1
const CURRENT_YEAR = now.getFullYear()

const sampleBudgets = [
  {
    id: 11,
    user_id: 1,
    category_id: 1,
    category: { id: 1, name: 'Food & Dining', type: 'EXPENSE' },
    amount_limit: '1000.00',
    currency: 'INR',
    month: CURRENT_MONTH,
    year: CURRENT_YEAR,
    amount_spent: '850.00',
    remaining_amount: '150.00',
    percentage_used: '85.00',
    is_over_budget: false,
    status: 'NEAR_LIMIT',
  },
  {
    id: 12,
    user_id: 1,
    category_id: 2,
    category: { id: 2, name: 'Travel', type: 'EXPENSE' },
    amount_limit: '500.00',
    currency: 'USD',
    month: CURRENT_MONTH,
    year: CURRENT_YEAR,
    amount_spent: '625.00',
    remaining_amount: '-125.00',
    percentage_used: '125.00',
    is_over_budget: true,
    status: 'OVER_BUDGET',
  },
]

const sampleSummaries = [
  {
    currency: 'INR',
    total_limit: '1000.00',
    total_spent: '850.00',
    total_remaining: '150.00',
    percentage_used: '85.00',
    budget_count: 1,
    over_budget_count: 0,
  },
  {
    currency: 'USD',
    total_limit: '500.00',
    total_spent: '625.00',
    total_remaining: '-125.00',
    percentage_used: '125.00',
    budget_count: 1,
    over_budget_count: 1,
  },
]

function setupStore(initialBudgets = sampleBudgets) {
  let store = initialBudgets.map((b) => ({ ...b }))
  let nextId = 100

  listCategories.mockResolvedValue(sampleExpenseCategories)

  listBudgets.mockImplementation(async ({ month, year } = {}) => {
    const items = store.filter(
      (b) =>
        (month === undefined || b.month === month) &&
        (year === undefined || b.year === year)
    )
    const byCurrency = {}
    for (const b of items) {
      if (!byCurrency[b.currency]) {
        byCurrency[b.currency] = { limit: 0, spent: 0, count: 0, over: 0 }
      }
      byCurrency[b.currency].limit += Number(b.amount_limit)
      byCurrency[b.currency].spent += Number(b.amount_spent)
      byCurrency[b.currency].count += 1
      if (b.is_over_budget) byCurrency[b.currency].over += 1
    }
    const summaries = Object.entries(byCurrency).map(([currency, s]) => ({
      currency,
      total_limit: s.limit.toFixed(2),
      total_spent: s.spent.toFixed(2),
      total_remaining: (s.limit - s.spent).toFixed(2),
      percentage_used: s.limit > 0 ? ((s.spent / s.limit) * 100).toFixed(2) : '0.00',
      budget_count: s.count,
      over_budget_count: s.over,
    }))
    return { items, month, year, summaries }
  })

  createBudget.mockImplementation(async (payload) => {
    const cat = sampleExpenseCategories.find((c) => c.id === payload.category_id)
    const created = {
      id: nextId++,
      user_id: 1,
      ...payload,
      category: { id: cat.id, name: cat.name, type: cat.type },
      amount_spent: '0.00',
      remaining_amount: Number(payload.amount_limit).toFixed(2),
      percentage_used: '0.00',
      is_over_budget: false,
      status: 'ON_TRACK',
    }
    store = [...store, created]
    return created
  })

  updateBudget.mockImplementation(async (id, payload) => {
    const current = store.find((b) => b.id === id)
    const limitNum = Number(payload.amount_limit ?? current.amount_limit)
    const spentNum = Number(current.amount_spent)
    const pct = limitNum > 0 ? (spentNum / limitNum) * 100 : 0
    const updated = {
      ...current,
      ...payload,
      amount_limit: limitNum.toFixed(2),
      remaining_amount: (limitNum - spentNum).toFixed(2),
      percentage_used: pct.toFixed(2),
      is_over_budget: spentNum > limitNum,
      status:
        spentNum > limitNum ? 'OVER_BUDGET' : pct >= 80 ? 'NEAR_LIMIT' : 'ON_TRACK',
    }
    store = store.map((b) => (b.id === id ? updated : b))
    return updated
  })

  deleteBudget.mockImplementation(async (id) => {
    store = store.filter((b) => b.id !== id)
  })
}

function renderBudgets() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/budgets']}>
        <Routes>
          <Route path="/budgets" element={<Budgets />} />
          <Route path="/" element={<div>dashboard page</div>} />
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
})

describe('Budgets page', () => {
  it('shows loading skeletons while budgets load', async () => {
    listCategories.mockResolvedValue(sampleExpenseCategories)
    let resolveBudgets
    listBudgets.mockReturnValue(
      new Promise((resolve) => {
        resolveBudgets = resolve
      })
    )

    renderBudgets()

    expect(screen.getByRole('status', { name: /loading budgets/i })).toBeInTheDocument()

    resolveBudgets({
      items: sampleBudgets,
      month: CURRENT_MONTH,
      year: CURRENT_YEAR,
      summaries: sampleSummaries,
    })

    expect(await screen.findByText('Food & Dining')).toBeInTheDocument()
  })

  it('renders budget cards, statuses, progress bars, and currency-separated summaries', async () => {
    setupStore(sampleBudgets)
    renderBudgets()

    expect(await screen.findByText('Food & Dining')).toBeInTheDocument()
    expect(screen.getByText('Travel')).toBeInTheDocument()
    expect(screen.getByText('Near Limit')).toBeInTheDocument()
    expect(screen.getByText('Over Budget')).toBeInTheDocument()
    expect(screen.getByText('INR Overview')).toBeInTheDocument()
    expect(screen.getByText('USD Overview')).toBeInTheDocument()
    expect(screen.getByText('1 Over Budget')).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Food & Dining budget usage' })).toHaveAttribute(
      'aria-valuenow',
      '85'
    )
    expect(screen.getByRole('progressbar', { name: 'Travel budget usage' })).toHaveAttribute(
      'aria-valuenow',
      '125'
    )
  })

  it('switches month and year and shows empty state when no budgets exist', async () => {
    const user = userEvent.setup()
    setupStore(sampleBudgets)
    renderBudgets()

    await screen.findByText('Food & Dining')
    await user.click(screen.getByRole('button', { name: 'Next month' }))

    expect(await screen.findByText(/no budgets for/i)).toBeInTheDocument()
    expect(listBudgets).toHaveBeenCalledTimes(2)
  })

  it('validates and creates a new budget', async () => {
    const user = userEvent.setup()
    setupStore([])
    renderBudgets()

    await screen.findByText(/no budgets for/i)
    await user.click(screen.getByRole('button', { name: /add budget/i }))

    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('button', { name: 'Create budget' }))

    expect(await within(dialog).findByText('Select an expense category.')).toBeInTheDocument()
    expect(within(dialog).getByText('Spending limit is required.')).toBeInTheDocument()
    expect(createBudget).not.toHaveBeenCalled()

    await user.selectOptions(within(dialog).getByLabelText('Expense category'), '3')
    await user.type(within(dialog).getByLabelText('Spending limit'), '3000.00')
    await user.click(within(dialog).getByRole('button', { name: 'Create budget' }))

    await waitFor(() =>
      expect(createBudget).toHaveBeenCalledWith(
        expect.objectContaining({
          category_id: 3,
          amount_limit: '3000.00',
          currency: 'INR',
          month: CURRENT_MONTH,
          year: CURRENT_YEAR,
        })
      )
    )
    expect(await screen.findByText('Budget created')).toBeInTheDocument()
    expect(await screen.findByText('Shopping')).toBeInTheDocument()
    expect(screen.getByText('On Track')).toBeInTheDocument()
  })

  it('shows duplicate error inside dialog and supports edit and delete', async () => {
    const user = userEvent.setup()
    setupStore(sampleBudgets)
    createBudget.mockRejectedValueOnce({
      response: {
        status: 409,
        data: { detail: 'A budget already exists for this category, currency, and month' },
      },
    })
    renderBudgets()

    await screen.findByText('Food & Dining')
    await user.click(screen.getByRole('button', { name: /add budget/i }))
    let dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Expense category'), '1')
    await user.type(within(dialog).getByLabelText('Spending limit'), '1000.00')
    await user.click(within(dialog).getByRole('button', { name: 'Create budget' }))

    expect(
      await within(dialog).findByText(
        'A budget already exists for this category, currency, and month'
      )
    ).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))

    await user.click(screen.getByRole('button', { name: 'Edit Food & Dining budget' }))
    dialog = await screen.findByRole('dialog')
    const limitInput = within(dialog).getByLabelText('Spending limit')
    await user.clear(limitInput)
    await user.type(limitInput, '2000.00')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(updateBudget).toHaveBeenCalledWith(
        11,
        expect.objectContaining({ amount_limit: '2000.00' })
      )
    )
    expect(await screen.findByText('Budget updated')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete Travel budget' }))
    const confirm = await screen.findByRole('alertdialog')
    await user.click(within(confirm).getByRole('button', { name: 'Delete budget' }))

    await waitFor(() => expect(deleteBudget).toHaveBeenCalledWith(12))
    expect(await screen.findByText('Budget deleted')).toBeInTheDocument()
    expect(screen.queryByText('Travel')).not.toBeInTheDocument()
  })

  it('shows error state and retries loading', async () => {
    const user = userEvent.setup()
    setupStore(sampleBudgets)
    listBudgets.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    renderBudgets()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Unable to load your budgets. Please try again.')

    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByText('Food & Dining')).toBeInTheDocument()
  })
})
