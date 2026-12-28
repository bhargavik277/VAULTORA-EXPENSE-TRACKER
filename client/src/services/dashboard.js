import api from './api'

export async function getDashboardOverview(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/dashboard/overview', {
    params: cleanParams,
  })
  return data
}

export async function getDashboardTrends(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/dashboard/trends', {
    params: cleanParams,
  })
  return data
}

export async function getDashboardCategoryBreakdown(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/dashboard/category-breakdown', {
    params: cleanParams,
  })
  return data
}

export async function getDashboardRecentTransactions(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/dashboard/recent-transactions', {
    params: cleanParams,
  })
  return data
}

export async function getDashboardBudgetOverview(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/dashboard/budget-overview', {
    params: cleanParams,
  })
  return data
}
