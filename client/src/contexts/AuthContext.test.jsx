import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useAuth } from '../hooks/useAuth'
import { getCurrentUser, loginUser, registerUser } from '../services/auth'
import { AuthProvider } from './AuthContext'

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

function Harness() {
  const { user, initializing, login, register, logout } = useAuth()
  return (
    <div>
      <p data-testid="status">
        {initializing ? 'loading' : user ? `user:${user.email}` : 'anon'}
      </p>
      <button onClick={() => login('alice@example.com', 'StrongPass123')}>do-login</button>
      <button
        onClick={() =>
          register({ name: 'Alice Kumar', email: 'alice@example.com', password: 'StrongPass123' })
        }
      >
        do-register
      </button>
      <button onClick={logout}>do-logout</button>
    </div>
  )
}

function renderHarness() {
  return render(
    <AuthProvider>
      <Harness />
    </AuthProvider>
  )
}

beforeEach(() => {
  localStorage.clear()
  vi.resetAllMocks()
})

describe('AuthProvider', () => {
  it('starts anonymous when no token is stored', async () => {
    renderHarness()
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anon'))
    expect(getCurrentUser).not.toHaveBeenCalled()
  })

  it('restores the current user from a stored token', async () => {
    localStorage.setItem('vaultora_token', 'stored-token')
    getCurrentUser.mockResolvedValue(sampleUser)

    renderHarness()

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('user:alice@example.com')
    )
  })

  it('clears an invalid stored token', async () => {
    localStorage.setItem('vaultora_token', 'bad-token')
    getCurrentUser.mockRejectedValue({ response: { status: 401 } })

    renderHarness()

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anon'))
    expect(localStorage.getItem('vaultora_token')).toBeNull()
  })

  it('logs in and stores the token', async () => {
    const user = userEvent.setup()
    loginUser.mockResolvedValue({
      access_token: 'tok-123',
      token_type: 'bearer',
      user: sampleUser,
    })

    renderHarness()
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anon'))
    await user.click(screen.getByRole('button', { name: 'do-login' }))

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('user:alice@example.com')
    )
    expect(loginUser).toHaveBeenCalledWith({
      email: 'alice@example.com',
      password: 'StrongPass123',
    })
    expect(localStorage.getItem('vaultora_token')).toBe('tok-123')
  })

  it('registers then signs in automatically', async () => {
    const user = userEvent.setup()
    registerUser.mockResolvedValue(sampleUser)
    loginUser.mockResolvedValue({
      access_token: 'tok-new',
      token_type: 'bearer',
      user: sampleUser,
    })

    renderHarness()
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anon'))
    await user.click(screen.getByRole('button', { name: 'do-register' }))

    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('user:alice@example.com')
    )
    expect(registerUser).toHaveBeenCalledWith({
      name: 'Alice Kumar',
      email: 'alice@example.com',
      password: 'StrongPass123',
    })
    expect(loginUser).toHaveBeenCalled()
    expect(localStorage.getItem('vaultora_token')).toBe('tok-new')
  })

  it('logs out and clears the token', async () => {
    const user = userEvent.setup()
    loginUser.mockResolvedValue({
      access_token: 'tok-123',
      token_type: 'bearer',
      user: sampleUser,
    })

    renderHarness()
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anon'))
    await user.click(screen.getByRole('button', { name: 'do-login' }))
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('user:alice@example.com')
    )

    await user.click(screen.getByRole('button', { name: 'do-logout' }))

    expect(screen.getByTestId('status')).toHaveTextContent('anon')
    expect(localStorage.getItem('vaultora_token')).toBeNull()
  })

  it('clears auth state on the unauthorized event', async () => {
    const user = userEvent.setup()
    loginUser.mockResolvedValue({
      access_token: 'tok-123',
      token_type: 'bearer',
      user: sampleUser,
    })

    renderHarness()
    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anon'))
    await user.click(screen.getByRole('button', { name: 'do-login' }))
    await waitFor(() =>
      expect(screen.getByTestId('status')).toHaveTextContent('user:alice@example.com')
    )

    localStorage.removeItem('vaultora_token')
    act(() => {
      window.dispatchEvent(new Event('vaultora:unauthorized'))
    })

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('anon'))
  })
})
