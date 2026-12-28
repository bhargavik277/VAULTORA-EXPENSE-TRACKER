import api from './api'

export async function registerUser(payload) {
  const { data } = await api.post('/api/v1/auth/register', payload)
  return data
}

export async function loginUser(credentials) {
  const { data } = await api.post('/api/v1/auth/login', credentials)
  return data
}

export async function getCurrentUser() {
  const { data } = await api.get('/api/v1/auth/me')
  return data
}
