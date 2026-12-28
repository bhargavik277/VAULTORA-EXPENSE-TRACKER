import api from './api'

export const FALLBACK_CSV_FILENAME = 'vaultora_report.csv'

function cleanParams(params) {
  return Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
}

export async function getReportSummary(params = {}) {
  const { data } = await api.get('/api/v1/reports/summary', {
    params: cleanParams(params),
  })
  return data
}

export async function getIncomeVsExpense(params = {}) {
  const { data } = await api.get('/api/v1/reports/income-vs-expense', {
    params: cleanParams(params),
  })
  return data
}

export async function getCategoryBreakdown(params = {}) {
  const { data } = await api.get('/api/v1/reports/category-breakdown', {
    params: cleanParams(params),
  })
  return data
}

export async function getMonthlySummary(params = {}) {
  const { data } = await api.get('/api/v1/reports/monthly', {
    params: cleanParams(params),
  })
  return data
}

function readHeader(headers, name) {
  if (!headers) return ''
  if (typeof headers.get === 'function') {
    const value = headers.get(name)
    if (value) return String(value)
  }
  const lower = name.toLowerCase()
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === lower) {
      const value = headers[key]
      return value == null ? '' : String(value)
    }
  }
  return ''
}

// Read the download filename from a Content-Disposition header value.
// Supports quoted names, unquoted names and RFC 5987 filename* values.
export function parseCsvFilename(disposition) {
  if (typeof disposition !== 'string' || !disposition.trim()) {
    return FALLBACK_CSV_FILENAME
  }

  const extended = disposition.match(/filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i)
  if (extended) {
    const raw = extended[1].trim().replace(/^"|"$/g, '')
    try {
      const decoded = decodeURIComponent(raw)
      if (decoded) return decoded
    } catch {
      // Ignore malformed encoding and try the plain filename value.
    }
  }

  const quoted = disposition.match(/filename\s*=\s*"((?:\\.|[^"\\])*)"/i)
  if (quoted && quoted[1].trim()) {
    return quoted[1].replace(/\\(.)/g, '$1')
  }

  const bare = disposition.match(/filename\s*=\s*([^;]+)/i)
  if (bare) {
    const value = bare[1].trim().replace(/^"|"$/g, '')
    if (value) return value
  }

  return FALLBACK_CSV_FILENAME
}

export async function downloadCsv(path) {
  const response = await api.get(path, { responseType: 'blob' })
  const data = response.data
  const headers = response.headers || {}
  const type = data?.type || ''
  const isCsv = type.includes('csv') || type.includes('text/csv')
  if (!isCsv) {
    // The API returns JSON for errors; surface a readable message.
    let message = 'Export failed. Please try again.'
    try {
      const text = await data.text()
      if (text) {
        try {
          const parsed = JSON.parse(text)
          if (parsed?.detail) message = parsed.detail
        } catch {
          // Non-JSON body; keep the fallback message.
        }
      }
    } catch {
      // Ignore parsing failures and keep the fallback.
    }
    throw new Error(message)
  }
  const filename = parseCsvFilename(readHeader(headers, 'content-disposition'))
  const objectUrl = URL.createObjectURL(data)
  const link = document.createElement('a')
  try {
    link.href = objectUrl
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export async function exportReport(kind, params = {}) {
  const clean = cleanParams(params)
  const query = new URLSearchParams()
  Object.entries(clean).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.append(key, value)
    }
  })
  const suffix = query.toString() ? `?${query.toString()}` : ''
  await downloadCsv(`/api/v1/reports/${kind}/export.csv${suffix}`)
}
