import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { loginUser, registerUser } from '../services/auth'
import Register from './Register'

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

function renderRegister() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="/" element={<div>dashboard page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  )
}

async function fillForm(user, { name = 'Alice Kumar', email = 'alice@example.com', password = 'StrongPass123', confirm = 'StrongPass123' } = {}) {
  if (name) await user.type(screen.getByLabelText('Full name'), name)
  if (email) await user.type(screen.getByLabelText('Email'), email)
  if (password) await user.type(screen.getByLabelText('Password'), password)
  if (confirm) await user.type(screen.getByLabelText('Confirm password'), confirm)
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
})

describe('Register page', () => {
  it('shows an error when passwords do not match', async () => {
    const user = userEvent.setup()
    renderRegister()

    await fillForm(user, { confirm: 'DifferentPass123' })
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()
    expect(registerUser).not.toHaveBeenCalled()
  })

  it('rejects a short password', async () => {
    const user = userEvent.setup()
    renderRegister()

    await fillForm(user, { password: 'short', confirm: 'short' })
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText('Password must be at least 8 characters.')).toBeInTheDocument()
    expect(registerUser).not.toHaveBeenCalled()
  })

  it('shows a server error for a duplicate email', async () => {
    const user = userEvent.setup()
    registerUser.mockRejectedValue({
      response: { status: 409, data: { detail: 'An account with this email already exists' } },
    })
    renderRegister()

    await fillForm(user)
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(
      await screen.findByText('An account with this email already exists')
    ).toBeInTheDocument()
    expect(loginUser).not.toHaveBeenCalled()
  })

  it('registers, signs in automatically, and navigates to the dashboard', async () => {
    const user = userEvent.setup()
    registerUser.mockResolvedValue(sampleUser)
    loginUser.mockResolvedValue({
      access_token: 'tok-new',
      token_type: 'bearer',
      user: sampleUser,
    })
    renderRegister()

    await fillForm(user, { name: 'Alice Kumar', email: 'Alice@Example.com' })
    await user.click(screen.getByRole('button', { name: /create account/i }))

    expect(await screen.findByText('dashboard page')).toBeInTheDocument()
    expect(registerUser).toHaveBeenCalledWith({
      name: 'Alice Kumar',
      email: 'alice@example.com',
      password: 'StrongPass123',
    })
    expect(loginUser).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'StrongPass123',
    })
    expect(localStorage.getItem('vaultora_token')).toBe('tok-new')
  })
})
