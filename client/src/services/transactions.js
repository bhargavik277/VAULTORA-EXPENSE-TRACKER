import api from './api'

export async function listTransactions(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/transactions', { params: cleanParams })
  return data
}

export async function createTransaction(payload) {
  const { data } = await api.post('/api/v1/transactions', payload)
  return data
}

export async function updateTransaction(transactionId, payload) {
  const { data } = await api.patch(`/api/v1/transactions/${transactionId}`, payload)
  return data
}

export async function deleteTransaction(transactionId) {
  await api.delete(`/api/v1/transactions/${transactionId}`)
}

export async function getTransactionSummary(params = {}) {
  const cleanParams = Object.fromEntries(
    Object.entries(params).filter(
      ([, value]) => value !== undefined && value !== null && value !== ''
    )
  )
  const { data } = await api.get('/api/v1/transactions/summary', {
    params: cleanParams,
  })
  return data
}
