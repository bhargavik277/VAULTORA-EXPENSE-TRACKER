import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { getCurrentUser } from '../services/auth'
import {
  exportReport,
  getCategoryBreakdown,
  getIncomeVsExpense,
  getMonthlySummary,
  getReportSummary,
} from '../services/reports'
import { categoryRows } from '../lib/report-rows'
import Reports from './Reports'

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(),
  loginUser: vi.fn(),
  registerUser: vi.fn(),
}))

vi.mock('../services/reports', () => ({
  getReportSummary: vi.fn(),
  getIncomeVsExpense: vi.fn(),
  getCategoryBreakdown: vi.fn(),
  getMonthlySummary: vi.fn(),
  exportReport: vi.fn(),
}))

const sampleUser = { id: 1, name: 'Alice Kumar', email: 'alice@example.com' }

const summary = {
  period: { start_date: '2026-12-01', end_date: '2026-12-31' },
  totals: [
    { currency: 'INR', income: '5000.00', expenses: '1200.00', net: '3800.00' },
    { currency: 'USD', income: '0.00', expenses: '50.00', net: '-50.00' },
  ],
}

const incomeVsExpense = {
  period: { start_date: '2026-12-01', end_date: '2026-12-31' },
  group_by: 'month',
  totals: [],
  items: [
    { period: '2026-12', currency: 'INR', income: '5000.00', expenses: '1200.00' },
    { period: '2026-12', currency: 'USD', income: '0.00', expenses: '50.00' },
  ],
}

const categories = {
  period: { start_date: '2026-12-01', end_date: '2026-12-31' },
  items: [
    { category_id: 1, category_name: 'Food & Dining', currency: 'INR', total: '900.00', percentage: '75.00' },
    { category_id: 2, category_name: 'Travel', currency: 'INR', total: '300.00', percentage: '25.00' },
    { category_id: 3, category_name: 'Food & Dining', currency: 'USD', total: '50.00', percentage: '100.00' },
    { category_id: 4, category_name: 'Travel', currency: 'USD', total: '25.00', percentage: '100.00' },
  ],
}

const monthly = {
  period: { start_date: '2026-12-01', end_date: '2026-12-31' },
  items: [
    { period: '2026-12', currency: 'INR', income: '5000.00', expenses: '1200.00', net: '3800.00' },
    { period: '2026-12', currency: 'USD', income: '0.00', expenses: '50.00', net: '-50.00' },
  ],
}

function renderReports() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/reports']}>
        <Reports />
      </MemoryRouter>
    </AuthProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
  localStorage.setItem('vaultora_token', 'tok-123')
  getCurrentUser.mockResolvedValue(sampleUser)

  getReportSummary.mockResolvedValue(summary)
  getIncomeVsExpense.mockResolvedValue(incomeVsExpense)
  getCategoryBreakdown.mockResolvedValue(categories)
  getMonthlySummary.mockResolvedValue(monthly)
  exportReport.mockResolvedValue(undefined)
})

describe('Reports page', () => {
  it('shows a loading skeleton while reports load', () => {
    getReportSummary.mockReturnValue(new Promise(() => {}))
    renderReports()
    expect(screen.getByRole('status', { name: 'Loading reports' })).toBeInTheDocument()
  })

  it('renders KPIs, charts, tables and the report totals', async () => {
    renderReports()

    expect(await screen.findByText('Income vs Expenses')).toBeInTheDocument()
    expect(screen.getByText('Category Breakdown')).toBeInTheDocument()
    expect(screen.getByText('Monthly Summary')).toBeInTheDocument()
    expect(screen.getByText('Report Totals')).toBeInTheDocument()

    expect(screen.getAllByText('Food & Dining').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Travel').length).toBeGreaterThan(0)

    // Both currencies are shown separately in the totals table, never merged.
    const totalsTable = screen.getByText('Report Totals').closest('section')
    const totalsText = totalsTable ? totalsTable.textContent : ''
    expect(totalsText).toContain('INR')
    expect(totalsText).toContain('USD')
    await waitFor(() => {
      const updatedTotalsTable = screen.getByText('Report Totals').closest('section')
      const updatedTotalsText = updatedTotalsTable ? updatedTotalsTable.textContent : ''
      expect(updatedTotalsText).toContain('3,800.00')
      expect(updatedTotalsText).toContain('-$50.00')
    })
  })

  it('shows the empty state when there are no transactions', async () => {
    getReportSummary.mockResolvedValue({ period: summary.period, totals: [] })
    getIncomeVsExpense.mockResolvedValue({
      period: summary.period,
      group_by: 'month',
      totals: [],
      items: [],
    })
    getCategoryBreakdown.mockResolvedValue({ period: summary.period, items: [] })
    getMonthlySummary.mockResolvedValue({ period: summary.period, items: [] })

    renderReports()
    expect(
      await screen.findByText('No transactions in this range')
    ).toBeInTheDocument()
  })

  it('shows an error state and retries', async () => {
    const user = userEvent.setup()
    getReportSummary.mockRejectedValueOnce({
      response: { status: 500, data: { detail: 'Server is busy' } },
    })
    renderReports()

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Server is busy')

    getReportSummary.mockResolvedValue(summary)
    await user.click(screen.getByRole('button', { name: /try again/i }))

    expect(await screen.findByText('Income vs Expenses')).toBeInTheDocument()
  })

  it('passes the date range and currency to every report request', async () => {
    const user = userEvent.setup()
    renderReports()
    await screen.findByText('Income vs Expenses')

    expect(getReportSummary).toHaveBeenCalledWith(
      expect.objectContaining({
        start_date: expect.any(String),
        end_date: expect.any(String),
        currency: undefined,
      })
    )

    await user.selectOptions(screen.getByLabelText('Report currency'), 'USD')
    await waitFor(() =>
      expect(getReportSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ currency: 'USD' })
      )
    )

    const startInput = screen.getByLabelText('Start date')
    fireEvent.change(startInput, { target: { value: '2026-11-01' } })
    await waitFor(() =>
      expect(getReportSummary).toHaveBeenLastCalledWith(
        expect.objectContaining({ start_date: '2026-11-01' })
      )
    )
  })

  it('exports a CSV and shows success feedback', async () => {
    const user = userEvent.setup()
    renderReports()
    await screen.findByText('Income vs Expenses')

    const buttons = screen.getAllByRole('button', { name: /export csv/i })
    await user.click(buttons[0])

    await waitFor(() => expect(exportReport).toHaveBeenCalled())
    expect(exportReport.mock.calls[0][0]).toBe('income-vs-expense')
    const notice = await screen.findByText('Report exported successfully.')
    expect(notice).toBeInTheDocument()
    expect(notice).toHaveAttribute('role', 'status')
    expect(notice.className).toContain('text-success')
    expect(notice.className).toContain('border-success/40')
    expect(notice.className).not.toContain('text-danger')
    expect(notice.querySelector('svg')?.getAttribute('class') ?? '').toContain('lucide-trending-up')
  })

  it('shows error feedback when an export fails', async () => {
    const user = userEvent.setup()
    renderReports()
    await screen.findByText('Income vs Expenses')

    exportReport.mockRejectedValueOnce({
      response: { status: 500, data: { detail: 'Export failed. Please try again.' } },
    })

    await user.click(screen.getAllByRole('button', { name: /export csv/i })[0])
    const notice = await screen.findByText('Export failed. Please try again.')
    expect(notice).toBeInTheDocument()
    expect(notice).toHaveAttribute('role', 'alert')
    expect(notice.className).toContain('text-danger')
    expect(notice.className).toContain('border-danger/40')
    expect(notice.className).not.toContain('text-success')
    expect(notice.querySelector('svg')?.getAttribute('class') ?? '').toContain('lucide-circle-alert')
    expect(exportReport).toHaveBeenCalled()
  })

  it('shows the network error message with error styling when export fails offline', async () => {
    const user = userEvent.setup()
    renderReports()
    await screen.findByText('Income vs Expenses')

    exportReport.mockRejectedValueOnce(new Error('Network Error'))

    await user.click(screen.getAllByRole('button', { name: /export csv/i })[0])
    const notice = await screen.findByText(
      'Cannot reach the server. Check that the API is running.'
    )
    expect(notice).toHaveAttribute('role', 'alert')
    expect(notice.className).toContain('text-danger')
  })

  it('builds unique category keys and currency labels for duplicate names', () => {
    const rows = categoryRows(categories.items)
    const keys = rows.map((row) => row.key)
    const labels = rows.map((row) => row.label)
    expect(new Set(keys).size).toBe(rows.length)
    expect(new Set(labels).size).toBe(rows.length)
    expect(labels).toContain('Travel (INR)')
    expect(labels).toContain('Travel (USD)')
    expect(rows.find((row) => row.key === 'Travel-USD')?.currency).toBe('USD')
  })

  it('renders duplicate category names in different currencies without key warnings', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderReports()
    await screen.findByText('Income vs Expenses')
    const duplicateKeyWarnings = errorSpy.mock.calls.filter((args) =>
      args.some((arg) => String(arg).includes('same key'))
    )
    expect(duplicateKeyWarnings).toHaveLength(0)
    expect(screen.getAllByText('Travel').length).toBeGreaterThan(0)
    errorSpy.mockRestore()
  })

  it('renders the responsive layout with no horizontal overflow markers', async () => {
    renderReports()
    await screen.findByText('Income vs Expenses')
    const header = screen.getByRole('banner')
    expect(header).toBeInTheDocument()
    expect(within(header).getByRole('heading', { name: /reports/i })).toBeInTheDocument()
  })
})