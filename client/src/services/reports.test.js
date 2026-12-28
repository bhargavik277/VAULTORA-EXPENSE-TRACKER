import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import api from './api'
import {
  downloadCsv,
  exportReport,
  FALLBACK_CSV_FILENAME,
  parseCsvFilename,
} from './reports'

vi.mock('./api', () => ({
  default: { get: vi.fn() },
}))

function csvResponse(filename) {
  const headers = filename
    ? { 'content-disposition': `attachment; filename="${filename}"` }
    : {}
  return {
    data: new Blob(['Currency,Income,Expenses,Net\nINR,0.00,100.00,-100.00\n'], {
      type: 'text/csv; charset=utf-8',
    }),
    headers,
  }
}

describe('parseCsvFilename', () => {
  it('reads a quoted filename', () => {
    expect(parseCsvFilename('attachment; filename="vaultora_summary.csv"')).toBe(
      'vaultora_summary.csv'
    )
  })

  it('reads an unquoted filename', () => {
    expect(parseCsvFilename('attachment; filename=vaultora_monthly_summary.csv')).toBe(
      'vaultora_monthly_summary.csv'
    )
  })

  it('reads an RFC 5987 filename* value and decodes it', () => {
    expect(
      parseCsvFilename("attachment; filename*=UTF-8''vaultora%20report.csv")
    ).toBe('vaultora report.csv')
  })

  it('reads an escaped quoted filename', () => {
    expect(parseCsvFilename('attachment; filename="vaultora \\"final\\".csv"')).toBe(
      'vaultora "final".csv'
    )
  })

  it('uses the fallback when the header is missing or empty', () => {
    expect(parseCsvFilename('')).toBe(FALLBACK_CSV_FILENAME)
    expect(parseCsvFilename(null)).toBe(FALLBACK_CSV_FILENAME)
    expect(parseCsvFilename(undefined)).toBe(FALLBACK_CSV_FILENAME)
    expect(parseCsvFilename('attachment')).toBe(FALLBACK_CSV_FILENAME)
  })
})

describe('CSV downloads', () => {
  let clicked

  beforeEach(() => {
    vi.clearAllMocks()
    clicked = null
    URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
      clicked = { download: this.download, href: this.href }
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reads the filename from the response Content-Disposition header', async () => {
    api.get.mockResolvedValue(csvResponse('vaultora_summary.csv'))

    await downloadCsv('/api/v1/reports/summary/export.csv')

    expect(api.get).toHaveBeenCalledWith('/api/v1/reports/summary/export.csv', {
      responseType: 'blob',
    })
    expect(clicked).toEqual({ download: 'vaultora_summary.csv', href: 'blob:mock-url' })
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
  })

  it('uses a sensible fallback filename when the header is missing', async () => {
    api.get.mockResolvedValue(csvResponse(null))

    await downloadCsv('/api/v1/reports/summary/export.csv')

    expect(clicked.download).toBe(FALLBACK_CSV_FILENAME)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
  })

  it.each([
    ['summary', 'vaultora_summary.csv'],
    ['income-vs-expense', 'vaultora_income_vs_expense.csv'],
    ['category-breakdown', 'vaultora_category_breakdown.csv'],
    ['monthly', 'vaultora_monthly_summary.csv'],
  ])('saves the %s export with the correct filename', async (kind, filename) => {
    api.get.mockResolvedValue(csvResponse(filename))

    await exportReport(kind, { start_date: '2026-12-01', end_date: '2026-12-31' })

    expect(clicked.download).toBe(filename)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
  })

  it('does not create a download for an error response', async () => {
    api.get.mockResolvedValue({
      data: new Blob([JSON.stringify({ detail: 'Bad range' })], {
        type: 'application/json',
      }),
      headers: {},
    })

    await expect(downloadCsv('/api/v1/reports/summary/export.csv')).rejects.toThrow(
      'Bad range'
    )
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(clicked).toBeNull()
  })

  it('revokes the blob URL even when the click fails', async () => {
    api.get.mockResolvedValue(csvResponse('vaultora_summary.csv'))
    HTMLAnchorElement.prototype.click.mockImplementation(() => {
      throw new Error('click failed')
    })

    await expect(downloadCsv('/api/v1/reports/summary/export.csv')).rejects.toThrow(
      'click failed'
    )
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
  })
})
