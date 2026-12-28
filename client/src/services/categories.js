import api from './api'

export async function listCategories(type) {
  const params = type ? { type } : {}
  const { data } = await api.get('/api/v1/categories', { params })
  return data
}

export async function createCategory(payload) {
  const { data } = await api.post('/api/v1/categories', payload)
  return data
}

export async function updateCategory(categoryId, payload) {
  const { data } = await api.patch(`/api/v1/categories/${categoryId}`, payload)
  return data
}

export async function deleteCategory(categoryId) {
  await api.delete(`/api/v1/categories/${categoryId}`)
}
