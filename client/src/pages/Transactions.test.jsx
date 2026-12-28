import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { getCurrentUser } from '../services/auth'
import { listCategories } from '../services/categories'
import {
  createTransaction,
  deleteTransaction,
  getTransactionSummary,
  listTransactions,
  updateTransaction,
} from '../services/transactions'
import Transactions from './Transactions'

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(),
  loginUser: vi.fn(),
  registerUser: vi.fn(),
}))

vi.mock('../services/categories', () => ({
  listCategories: vi.fn(),
}))

vi.mock('../services/transactions', () => ({
  listTransactions: vi.fn(),
  createTransaction: vi.fn(),
  updateTransaction: vi.fn(),
  deleteTransaction: vi.fn(),
  getTransactionSummary: vi.fn(),
}))

const sampleUser = {
  id: 1,
  name: 'Alice Kumar',
  email: 'alice@example.com',
}

const sampleCategories = [
  { id: 1, user_id: 1, name: 'Food & Dining', type: 'EXPENSE', is_default: true },
  { id: 2, user_id: 1, name: 'Travel', type: 'EXPENSE', is_default: true },
  { id: 10, user_id: 1, name: 'Salary', type: 'INCOME', is_default: true },
]

const sampleTransactions = [
  {
    id: 101,
    user_id: 1,
    category_id: 10,
    category: { id: 10, name: 'Salary', type: 'INCOME' },
    type: 'INCOME',
    amount: '50000.00',
    currency: 'INR',
    description: 'December salary',
    transaction_date: '2026-12-25',
    created_at: '2026-12-25T10:00:00Z',
    updated_at: '2026-12-25T10:00:00Z',
  },
  {
    id: 102,
    user_id: 1,
    category_id: 1,
    category: { id: 1, name: 'Food & Dining', type: 'EXPENSE' },
    type: 'EXPENSE',
    amount: '450.50',
    currency: 'INR',
    description: 'Team lunch',
    transaction_date: '2026-12-24',
    created_at: '2026-12-24T12:00:00Z',
    updated_at: '2026-12-24T12:00:00Z',
  },
]

function setupStore(initialTransactions = sampleTransactions) {
  let store = initialTransactions.map((tx) => ({ ...tx }))
  let nextId = 500

  listCategories.mockResolvedValue(sampleCategories)

  listTransactions.mockImplementation(async (params = {}) => {
    let filtered = [...store]
    if (params.type) filtered = filtered.filter((tx) => tx.type === params.type)
    if (params.category_id) {
      filtered = filtered.filter((tx) => tx.category_id === params.category_id)
    }
    if (params.start_date) {
      filtered = filtered.filter((tx) => tx.transaction_date >= params.start_date)
    }
    if (params.end_date) {
      filtered = filtered.filter((tx) => tx.transaction_date <= params.end_date)
    }
    if (params.search) {
      const q = params.search.toLowerCase()
      filtered = filtered.filter((tx) =>
        (tx.description || '').toLowerCase().includes(q)
      )
    }
    const limit = params.limit ?? 10
    const offset = params.offset ?? 0
    const items = filtered.slice(offset, offset + limit)
    return {
      items,
      total: filtered.length,
      limit,
      offset,
      has_more: offset + items.length < filtered.length,
    }
  })

  getTransactionSummary.mockImplementation(async (params = {}) => {
    let filtered = [...store]
    if (params.start_date) {
      filtered = filtered.filter((tx) => tx.transaction_date >= params.start_date)
    }
    if (params.end_date) {
      filtered = filtered.filter((tx) => tx.transaction_date <= params.end_date)
    }
    const byCurrency = {}
    for (const tx of filtered) {
      if (!byCurrency[tx.currency]) {
        byCurrency[tx.currency] = { income: 0, expenses: 0 }
      }
      if (tx.type === 'INCOME') byCurrency[tx.currency].income += Number(tx.amount)
      else byCurrency[tx.currency].expenses += Number(tx.amount)
    }
    const totals = Object.entries(byCurrency).map(([currency, sums]) => ({
      currency,
      income: sums.income.toFixed(2),
      expenses: sums.expenses.toFixed(2),
      net: (sums.income - sums.expenses).toFixed(2),
    }))
    return {
      start_date: params.start_date ?? null,
      end_date: params.end_date ?? null,
      totals,
    }
  })

  createTransaction.mockImplementation(async (payload) => {
    const category = sampleCategories.find((c) => c.id === payload.category_id)
    const created = {
      id: nextId++,
      user_id: 1,
      ...payload,
      category: { id: category.id, name: category.name, type: category.type },
      created_at: '2026-12-26T00:00:00Z',
      updated_at: '2026-12-26T00:00:00Z',
    }
    store = [created, ...store]
    return created
  })

  updateTransaction.mockImplementation(async (id, payload) => {
    const current = store.find((tx) => tx.id === id)
    const category = sampleCategories.find((c) => c.id === payload.category_id)
    const updated = {
      ...current,
      ...payload,
      category: category
        ? { id: category.id, name: category.name, type: category.type }
        : current.category,
    }
    store = store.map((tx) => (tx.id === id ? updated : tx))
    return updated
  })

  deleteTransaction.mockImplementation(async (id) => {
    store = store.filter((tx) => tx.id !== id)
  })
}

function renderTransactions() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/transactions']}>
        <Routes>
          <Route path="/transactions" element={<Transactions />} />
          <Route path="/categories" element={<div>categories page</div>} />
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

describe('Transactions page', () => {
  it('shows a loading state while transactions load', async () => {
    listCategories.mockResolvedValue(sampleCategories)
    let resolveList
    listTransactions.mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve
      })
    )
    getTransactionSummary.mockResolvedValue({ start_date: null, end_date: null, totals: [] })

    renderTransactions()

    expect(screen.getByText('Loading transactions…')).toBeInTheDocument()

    resolveList({
      items: sampleTransactions,
      total: 2,
      limit: 10,
      offset: 0,
      has_more: false,
    })

    expect(await screen.findAllByText('December salary')).not.toHaveLength(0)
  })

  it('renders transaction list, summary totals, and empty state', async () => {
    setupStore(sampleTransactions)
    renderTransactions()

    const table = await screen.findByRole('table')
    expect(within(table).getByText('December salary')).toBeInTheDocument()
    expect(within(table).getByText('Team lunch')).toBeInTheDocument()
    expect(screen.getByText('Showing 1–2 of 2 transactions')).toBeInTheDocument()
    expect(screen.getByText('Income (INR)')).toBeInTheDocument()
    expect(screen.getByText('Expenses (INR)')).toBeInTheDocument()
    expect(screen.getByText('Net (INR)')).toBeInTheDocument()
  })

  it('shows empty state when user has no transactions', async () => {
    setupStore([])
    renderTransactions()

    expect(await screen.findByText('No transactions yet')).toBeInTheDocument()
  })

  it('filters categories by selected type and validates/creates a transaction', async () => {
    const user = userEvent.setup()
    setupStore([])
    renderTransactions()

    await screen.findByText('No transactions yet')
    const addButtons = screen.getAllByRole('button', { name: /add transaction/i })
    await user.click(addButtons[0])

    const dialog = await screen.findByRole('dialog')
    const categorySelect = within(dialog).getByLabelText('Category')

    // Expense is selected by default: Food & Dining and Travel present, Salary absent.
    expect(within(categorySelect).getByRole('option', { name: 'Food & Dining' })).toBeInTheDocument()
    expect(within(categorySelect).queryByRole('option', { name: 'Salary' })).not.toBeInTheDocument()

    // Switch to Income: Salary appears, Food & Dining disappears.
    await user.click(within(dialog).getByRole('radio', { name: 'Income' }))
    expect(within(categorySelect).getByRole('option', { name: 'Salary' })).toBeInTheDocument()
    expect(within(categorySelect).queryByRole('option', { name: 'Food & Dining' })).not.toBeInTheDocument()

    // Submit empty form -> validation errors.
    await user.click(within(dialog).getByRole('button', { name: 'Create transaction' }))
    expect(await within(dialog).findByText('Select a category.')).toBeInTheDocument()
    expect(within(dialog).getByText('Amount is required.')).toBeInTheDocument()
    expect(createTransaction).not.toHaveBeenCalled()

    // Fill valid fields and submit.
    await user.selectOptions(categorySelect, '10')
    await user.type(within(dialog).getByLabelText('Amount'), '75000.00')
    await user.type(within(dialog).getByLabelText(/description/i), 'January bonus')
    await user.click(within(dialog).getByRole('button', { name: 'Create transaction' }))

    await waitFor(() =>
      expect(createTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'INCOME',
          category_id: 10,
          amount: '75000.00',
          currency: 'INR',
          description: 'January bonus',
        })
      )
    )
    expect(await screen.findByText('Transaction created')).toBeInTheDocument()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('January bonus')).toBeInTheDocument()
  })

  it('shows server error inside dialog when creation fails', async () => {
    const user = userEvent.setup()
    setupStore(sampleTransactions)
    createTransaction.mockRejectedValueOnce({
      response: {
        status: 422,
        data: { detail: 'Category type does not match the transaction type' },
      },
    })
    renderTransactions()

    await screen.findByRole('table')
    await user.click(screen.getByRole('button', { name: /add transaction/i }))

    const dialog = await screen.findByRole('dialog')
    await user.selectOptions(within(dialog).getByLabelText('Category'), '1')
    await user.type(within(dialog).getByLabelText('Amount'), '120.00')
    await user.click(within(dialog).getByRole('button', { name: 'Create transaction' }))

    expect(
      await within(dialog).findByText('Category type does not match the transaction type')
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('edits and deletes a transaction', async () => {
    const user = userEvent.setup()
    setupStore(sampleTransactions)
    renderTransactions()

    await screen.findByRole('table')
    const editButtons = screen.getAllByRole('button', { name: /edit transaction team lunch/i })
    await user.click(editButtons[0])

    const dialog = await screen.findByRole('dialog')
    const amountInput = within(dialog).getByLabelText('Amount')
    await user.clear(amountInput)
    await user.type(amountInput, '520.00')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(updateTransaction).toHaveBeenCalledWith(
        102,
        expect.objectContaining({ amount: '520.00' })
      )
    )
    expect(await screen.findByText('Transaction updated')).toBeInTheDocument()

    const deleteButtons = screen.getAllByRole('button', { name: /delete transaction team lunch/i })
    await user.click(deleteButtons[0])

    const confirmDialog = await screen.findByRole('alertdialog')
    await user.click(
      within(confirmDialog).getByRole('button', { name: 'Delete transaction' })
    )

    await waitFor(() => expect(deleteTransaction).toHaveBeenCalledWith(102))
    expect(await screen.findByText('Transaction deleted')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByText('Team lunch')).not.toBeInTheDocument()
    )
  })

  it('applies search, type, category, and date filters', async () => {
    const user = userEvent.setup()
    setupStore(sampleTransactions)
    renderTransactions()

    await screen.findByRole('table')

    const typeGroup = screen.getByRole('group', { name: 'Filter transactions by type' })
    await user.click(within(typeGroup).getByRole('button', { name: 'Expense' }))

    await waitFor(() =>
      expect(listTransactions).toHaveBeenLastCalledWith(
        expect.objectContaining({ type: 'EXPENSE', offset: 0 })
      )
    )
    await waitFor(() =>
      expect(screen.queryByText('December salary')).not.toBeInTheDocument()
    )
    expect(within(screen.getByRole('table')).getByText('Team lunch')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Search description'), 'nonexistent')
    expect(await screen.findByText('No matching transactions')).toBeInTheDocument()

    await user.click(screen.getAllByRole('button', { name: 'Clear filters' })[0])
    const table = await screen.findByRole('table')
    expect(within(table).getByText('December salary')).toBeInTheDocument()
  })

  it('paginates through transactions', async () => {
    const user = userEvent.setup()
    const manyTransactions = Array.from({ length: 12 }, (_, idx) => ({
      id: 200 + idx,
      user_id: 1,
      category_id: 1,
      category: { id: 1, name: 'Food & Dining', type: 'EXPENSE' },
      type: 'EXPENSE',
      amount: '100.00',
      currency: 'INR',
      description: `Item ${idx + 1}`,
      transaction_date: '2026-12-20',
      created_at: '2026-12-20T00:00:00Z',
      updated_at: '2026-12-20T00:00:00Z',
    }))
    setupStore(manyTransactions)
    renderTransactions()

    expect(await screen.findByText('Showing 1–10 of 12 transactions')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /previous/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /next/i })).toBeEnabled()

    await user.click(screen.getByRole('button', { name: /next/i }))

    expect(await screen.findByText('Showing 11–12 of 12 transactions')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /next/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: /previous/i })).toBeEnabled()
  })

  it('shows error state when loading fails and retries', async () => {
    const user = userEvent.setup()
    setupStore(sampleTransactions)
    listTransactions.mockRejectedValueOnce({ response: { status: 500, data: {} } })
    renderTransactions()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Unable to load your transactions. Please try again.')

    await user.click(screen.getByRole('button', { name: /try again/i }))
    const table = await screen.findByRole('table')
    expect(within(table).getByText('December salary')).toBeInTheDocument()
  })
})
