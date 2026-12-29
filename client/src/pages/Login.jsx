import { ArrowRight, Loader2, Lock, Mail } from 'lucide-react'
import { motion } from 'framer-motion'
import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'

import AuthLayout from '../components/AuthLayout'
import FormField from '../components/FormField'
import Notice from '../components/Notice'
import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../lib/api-error'
import { validateLogin } from '../lib/validation'

export default function Login() {
  const { login, user, initializing } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [values, setValues] = useState({ email: '', password: '' })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const from = location.state?.from?.pathname || '/'

  if (!initializing && user) {
    return <Navigate to={from} replace />
  }

  function handleChange(event) {
    const { name, value } = event.target
    setValues((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validateLogin(values)
    setErrors(nextErrors)
    setServerError('')
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      await login(values.email.trim().toLowerCase(), values.password)
      navigate(from, { replace: true })
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to sign in. Check your details and try again.')
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your Vaultora account.">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError && <Notice tone="error">{serverError}</Notice>}

        <FormField
          id="email"
          label="Email"
          icon={Mail}
          type="email"
          value={values.email}
          onChange={handleChange}
          placeholder="you@example.com"
          autoComplete="email"
          autoFocus
          error={errors.email}
        />

        <FormField
          id="password"
          label="Password"
          icon={Lock}
          type="password"
          value={values.password}
          onChange={handleChange}
          placeholder="Enter your password"
          autoComplete="current-password"
          error={errors.password}
          showToggle
          revealed={showPassword}
          onToggleReveal={() => setShowPassword((prev) => !prev)}
        />

        <motion.button
          type="submit"
          disabled={submitting}
          whileTap={{ scale: 0.98 }}
          className="w-full bg-primary hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-xl py-3 flex items-center justify-center gap-2 transition-colors duration-200 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              Signing in…
            </>
          ) : (
            <>
              Sign in
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </motion.button>
      </form>

      <p className="text-sm text-text-muted text-center mt-6">
        New to Vaultora?{' '}
        <Link to="/register" className="text-primary hover:text-primary-hover font-medium">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}
