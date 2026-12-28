import api from './api'

export async function listBudgets(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/budgets', { params: cleanParams })
  return data
}

export async function createBudget(payload) {
  const { data } = await api.post('/api/v1/budgets', payload)
  return data
}

export async function updateBudget(budgetId, payload) {
  const { data } = await api.patch(`/api/v1/budgets/${budgetId}`, payload)
  return data
}

export async function deleteBudget(budgetId) {
  await api.delete(`/api/v1/budgets/${budgetId}`)
}
