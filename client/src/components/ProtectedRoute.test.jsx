import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { getCurrentUser } from '../services/auth'
import ProtectedRoute from './ProtectedRoute'

vi.mock('../services/auth', () => ({
  getCurrentUser: vi.fn(),
  loginUser: vi.fn(),
  registerUser: vi.fn(),
}))

const sampleUser = {
  id: 1,
  name: 'Alice Kumar',
  email: 'alice@example.com',
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
}

function renderProtected() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/" element={<div>secret dashboard</div>} />
          </Route>
          <Route path="/login" element={<div>login page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
})

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to the login page', async () => {
    renderProtected()
    expect(await screen.findByText('login page')).toBeInTheDocument()
  })

  it('shows the protected content for an authenticated user', async () => {
    localStorage.setItem('vaultora_token', 'valid-token')
    getCurrentUser.mockResolvedValue(sampleUser)

    renderProtected()

    expect(await screen.findByText('secret dashboard')).toBeInTheDocument()
  })
})
