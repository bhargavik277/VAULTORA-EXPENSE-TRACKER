import { useCallback, useEffect, useMemo, useState } from 'react'

import { clearToken, getToken, setToken as persistToken } from '../lib/token'
import { getCurrentUser, loginUser, registerUser } from '../services/auth'
import { AuthContext } from './auth-context'

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getToken())
  const [user, setUser] = useState(null)
  const [initializing, setInitializing] = useState(true)

  // Restore the session from the stored token on first load.
  useEffect(() => {
    let active = true

    async function restoreSession() {
      if (!getToken()) {
        setInitializing(false)
        return
      }
      try {
        const currentUser = await getCurrentUser()
        if (active) setUser(currentUser)
      } catch {
        if (active) {
          clearToken()
          setToken(null)
          setUser(null)
        }
      } finally {
        if (active) setInitializing(false)
      }
    }

    restoreSession()
    return () => {
      active = false
    }
  }, [])

  // Clear auth state when the API client receives a 401.
  useEffect(() => {
    function handleUnauthorized() {
      setToken(null)
      setUser(null)
    }
    window.addEventListener('vaultora:unauthorized', handleUnauthorized)
    return () => window.removeEventListener('vaultora:unauthorized', handleUnauthorized)
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await loginUser({ email, password })
    persistToken(data.access_token)
    setToken(data.access_token)
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async ({ name, email, password }) => {
    await registerUser({ name, email, password })
    const data = await loginUser({ email, password })
    persistToken(data.access_token)
    setToken(data.access_token)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(() => {
    clearToken()
    setToken(null)
    setUser(null)
  }, [])

  const value = useMemo(
    () => ({
      user,
      token,
      initializing,
      isAuthenticated: Boolean(user),
      login,
      register,
      logout,
    }),
    [user, token, initializing, login, register, logout]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
