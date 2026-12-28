import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { AuthProvider } from '../contexts/AuthContext'
import { loginUser } from '../services/auth'
import Login from './Login'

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

function renderLogin() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<div>dashboard page</div>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
})

describe('Login page', () => {
  it('shows validation errors for empty fields', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('Email is required.')).toBeInTheDocument()
    expect(screen.getByText('Password is required.')).toBeInTheDocument()
    expect(loginUser).not.toHaveBeenCalled()
  })

  it('shows a validation error for an invalid email', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.type(screen.getByLabelText('Email'), 'bad-email')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument()
    expect(loginUser).not.toHaveBeenCalled()
  })

  it('signs in with valid credentials and navigates to the dashboard', async () => {
    const user = userEvent.setup()
    loginUser.mockResolvedValue({
      access_token: 'tok-123',
      token_type: 'bearer',
      user: sampleUser,
    })
    renderLogin()

    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('dashboard page')).toBeInTheDocument()
    expect(loginUser).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'StrongPass123',
    })
    expect(localStorage.getItem('vaultora_token')).toBe('tok-123')
  })

  it('shows the server error message when login fails', async () => {
    const user = userEvent.setup()
    loginUser.mockRejectedValue({
      response: { status: 401, data: { detail: 'Incorrect email or password' } },
    })
    renderLogin()

    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Password'), 'WrongPassword123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByText('Incorrect email or password')).toBeInTheDocument()
    expect(screen.queryByText('dashboard page')).not.toBeInTheDocument()
  })

  it('shows a loading state while signing in', async () => {
    const user = userEvent.setup()
    let resolveLogin
    loginUser.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve
      })
    )
    renderLogin()

    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Password'), 'StrongPass123')
    await user.click(screen.getByRole('button', { name: /sign in/i }))

    expect(await screen.findByRole('button', { name: /signing in/i })).toBeDisabled()

    resolveLogin({ access_token: 'tok-123', token_type: 'bearer', user: sampleUser })
    await waitFor(() => expect(screen.getByText('dashboard page')).toBeInTheDocument())
  })
})
