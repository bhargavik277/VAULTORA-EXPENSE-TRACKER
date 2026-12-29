import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { getCurrentUser } from '../services/auth'
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../services/categories'
import Categories from './Categories'

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(),
  loginUser: vi.fn(),
  registerUser: vi.fn(),
}))

vi.mock('../services/categories', () => ({
  listCategories: vi.fn(),
  createCategory: vi.fn(),
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
}))

const sampleUser = {
  id: 1,
  name: 'Alice Kumar',
  email: 'alice@example.com',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const defaultExpense = {
  id: 1,
  user_id: 1,
  name: 'Food & Dining',
  type: 'EXPENSE',
  is_default: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const defaultIncome = {
  id: 12,
  user_id: 1,
  name: 'Salary',
  type: 'INCOME',
  is_default: true,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

const customExpense = {
  id: 18,
  user_id: 1,
  name: 'Coffee',
  type: 'EXPENSE',
  is_default: false,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

function setupStore(initialCategories) {
  let store = initialCategories.map((category) => ({ ...category }))
  let nextId = 100

  listCategories.mockImplementation(async (type) =>
    type ? store.filter((category) => category.type === type) : [...store]
  )
  createCategory.mockImplementation(async ({ name, type }) => {
    const created = {
      id: nextId++,
      user_id: 1,
      name,
      type,
      is_default: false,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    }
    store = [...store, created]
    return created
  })
  updateCategory.mockImplementation(async (id, payload) => {
    const current = store.find((category) => category.id === id)
    const updated = { ...current, ...payload }
    store = store.map((category) => (category.id === id ? updated : category))
    return updated
  })
  deleteCategory.mockImplementation(async (id) => {
    store = store.filter((category) => category.id !== id)
  })

  return { getStore: () => store }
}

function renderCategories() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/categories']}>
        <Routes>
          <Route path="/categories" element={<Categories />} />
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

describe('Categories page', () => {
  it('shows a loading state while categories load', async () => {
    let resolveList
    listCategories.mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve
      })
    )

    renderCategories()

    expect(screen.getByText('Loading categories…')).toBeInTheDocument()

    resolveList([defaultExpense])
    expect(await screen.findByText('Food & Dining')).toBeInTheDocument()
  })

  it('renders expense and income sections with default and custom cards', async () => {
    setupStore([defaultExpense, customExpense, defaultIncome])
    renderCategories()

    expect(await screen.findByText('Food & Dining')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /expense categories/i })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /income categories/i })
    ).toBeInTheDocument()
    expect(screen.getByText('Salary')).toBeInTheDocument()
    expect(screen.getAllByText('Default')).toHaveLength(2)
    expect(screen.getByText('Custom')).toBeInTheDocument()
    expect(screen.getByText('3 categories')).toBeInTheDocument()

    expect(
      screen.queryByRole('button', { name: 'Edit Food & Dining' })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Delete Food & Dining' })
    ).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Edit Salary' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Edit Coffee' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete Coffee' })).toBeInTheDocument()
    expect(listCategories).toHaveBeenCalledWith(undefined)
  })

  it('filters categories by expense and income', async () => {
    const user = userEvent.setup()
    setupStore([defaultExpense, customExpense, defaultIncome])
    renderCategories()

    await screen.findByText('Food & Dining')

    const filterGroup = screen.getByRole('group', {
      name: 'Filter categories by type',
    })
    const expenseTab = within(filterGroup).getByRole('button', { name: 'Expense' })
    expect(expenseTab).toHaveAttribute('aria-pressed', 'false')

    await user.click(expenseTab)

    await waitFor(() => expect(listCategories).toHaveBeenCalledWith('EXPENSE'))
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: /income categories/i })
      ).not.toBeInTheDocument()
    )
    expect(screen.getByRole('heading', { name: /expense categories/i })).toBeInTheDocument()
    expect(screen.getByText('Food & Dining')).toBeInTheDocument()
    expect(screen.getByText('Coffee')).toBeInTheDocument()
    expect(screen.queryByText('Salary')).not.toBeInTheDocument()
    expect(expenseTab).toHaveAttribute('aria-pressed', 'true')

    await user.click(within(filterGroup).getByRole('button', { name: 'Income' }))

    await waitFor(() => expect(listCategories).toHaveBeenCalledWith('INCOME'))
    expect(await screen.findByText('Salary')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /expense categories/i })
    ).not.toBeInTheDocument()
    expect(screen.queryByText('Food & Dining')).not.toBeInTheDocument()
  })

  it('validates and creates a new category in the selected type', async () => {
    const user = userEvent.setup()
    setupStore([defaultExpense, defaultIncome])
    renderCategories()

    await screen.findByText('Food & Dining')
    await user.click(screen.getByRole('button', { name: /add category/i }))

    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('heading', { name: 'Add category' })
    ).toBeInTheDocument()
    expect(within(dialog).getByLabelText('Category name')).toHaveFocus()

    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))

    expect(
      await within(dialog).findByText('Category name is required.')
    ).toBeInTheDocument()
    expect(createCategory).not.toHaveBeenCalled()

    await user.type(within(dialog).getByLabelText('Category name'), '  Coffee   Shops ')
    await user.click(within(dialog).getByRole('radio', { name: 'Income' }))
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))

    await waitFor(() =>
      expect(createCategory).toHaveBeenCalledWith({
        name: 'Coffee Shops',
        type: 'INCOME',
      })
    )
    expect(await screen.findByText('Category created')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(await screen.findByText('Coffee Shops')).toBeInTheDocument()
  })

  it('shows the server error inside the dialog when creation fails', async () => {
    const user = userEvent.setup()
    setupStore([defaultExpense, defaultIncome])
    createCategory.mockRejectedValueOnce({
      response: {
        status: 409,
        data: { detail: 'A category with this name already exists for this type' },
      },
    })
    renderCategories()

    await screen.findByText('Food & Dining')
    await user.click(screen.getByRole('button', { name: /add category/i }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('Category name'), 'Food & Dining')
    await user.click(within(dialog).getByRole('button', { name: 'Create category' }))

    expect(
      await within(dialog).findByText(
        'A category with this name already exists for this type'
      )
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(
      within(dialog).getByRole('button', { name: 'Create category' })
    ).toBeEnabled()
    expect(screen.queryByText('Category created')).not.toBeInTheDocument()
  })

  it('edits a custom category', async () => {
    const user = userEvent.setup()
    setupStore([defaultExpense, customExpense])
    renderCategories()

    await screen.findByText('Coffee')
    await user.click(screen.getByRole('button', { name: 'Edit Coffee' }))

    const dialog = await screen.findByRole('dialog')
    expect(
      within(dialog).getByRole('heading', { name: 'Edit category' })
    ).toBeInTheDocument()
    const nameInput = within(dialog).getByLabelText('Category name')
    expect(nameInput).toHaveValue('Coffee')
    expect(within(dialog).getByRole('radio', { name: 'Expense' })).toBeChecked()

    await user.clear(nameInput)
    await user.type(nameInput, 'Cafes')
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }))

    await waitFor(() =>
      expect(updateCategory).toHaveBeenCalledWith(customExpense.id, {
        name: 'Cafes',
        type: 'EXPENSE',
      })
    )
    expect(await screen.findByText('Category updated')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
    expect(await screen.findByText('Cafes')).toBeInTheDocument()
    expect(screen.queryByText('Coffee')).not.toBeInTheDocument()
  })

  it('deletes a custom category only after confirmation', async () => {
    const user = userEvent.setup()
    setupStore([defaultExpense, customExpense])
    renderCategories()

    await screen.findByText('Coffee')
    await user.click(screen.getByRole('button', { name: 'Delete Coffee' }))

    let confirmDialog = await screen.findByRole('alertdialog')
    expect(
      within(confirmDialog).getByRole('heading', { name: /delete "coffee"\?/i })
    ).toBeInTheDocument()

    await user.click(within(confirmDialog).getByRole('button', { name: 'Cancel' }))

    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
    expect(deleteCategory).not.toHaveBeenCalled()
    expect(screen.getByText('Coffee')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Delete Coffee' }))
    confirmDialog = await screen.findByRole('alertdialog')
    await user.click(
      within(confirmDialog).getByRole('button', { name: 'Delete category' })
    )

    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith(customExpense.id))
    expect(await screen.findByText('Category deleted')).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByText('Coffee')).not.toBeInTheDocument()
    )
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    )
  })

  it('shows the server error when deletion fails', async () => {
    const user = userEvent.setup()
    setupStore([defaultExpense, customExpense])
    deleteCategory.mockRejectedValueOnce({
      response: {
        status: 403,
        data: { detail: 'Default categories cannot be deleted' },
      },
    })
    renderCategories()

    await screen.findByText('Coffee')
    await user.click(screen.getByRole('button', { name: 'Delete Coffee' }))
    const confirmDialog = await screen.findByRole('alertdialog')
    await user.click(
      within(confirmDialog).getByRole('button', { name: 'Delete category' })
    )

    expect(
      await within(confirmDialog).findByText('Default categories cannot be deleted')
    ).toBeInTheDocument()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
    expect(
      within(confirmDialog).getByRole('button', { name: 'Delete category' })
    ).toBeEnabled()
    expect(screen.getByText('Coffee')).toBeInTheDocument()
  })

  it('shows an error state when loading fails and retries', async () => {
    const user = userEvent.setup()
    setupStore([defaultExpense])
    listCategories.mockRejectedValueOnce({
      response: { status: 500, data: {} },
    })
    renderCategories()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(
      'Unable to load your categories. Please try again.'
    )
    expect(screen.queryByText('Food & Dining')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /try again/i }))

    expect(await screen.findByText('Food & Dining')).toBeInTheDocument()
    expect(listCategories).toHaveBeenCalledTimes(2)
  })

  it('shows empty states and preselects the filtered type in the add dialog', async () => {
    const user = userEvent.setup()
    setupStore([])
    renderCategories()

    expect(await screen.findByText('No expense categories yet.')).toBeInTheDocument()
    expect(screen.getByText('No income categories yet.')).toBeInTheDocument()
    expect(screen.getByText('0 categories')).toBeInTheDocument()

    const filterGroup = screen.getByRole('group', {
      name: 'Filter categories by type',
    })
    await user.click(within(filterGroup).getByRole('button', { name: 'Income' }))

    await waitFor(() => expect(listCategories).toHaveBeenCalledWith('INCOME'))
    expect(
      await screen.findByText('No income categories yet.')
    ).toBeInTheDocument()
    expect(screen.queryByText('No expense categories yet.')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /add category/i }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('radio', { name: 'Income' })).toBeChecked()
    expect(within(dialog).getByRole('radio', { name: 'Expense' })).not.toBeChecked()

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    )
  })
})
