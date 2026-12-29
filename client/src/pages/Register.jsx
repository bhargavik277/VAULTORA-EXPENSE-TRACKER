import { ArrowRight, Loader2, Lock, Mail, User } from 'lucide-react'
import { motion } from 'framer-motion'
import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'

import AuthLayout from '../components/AuthLayout'
import FormField from '../components/FormField'
import Notice from '../components/Notice'
import { useAuth } from '../hooks/useAuth'
import { getApiErrorMessage } from '../lib/api-error'
import { validateRegister } from '../lib/validation'

export default function Register() {
  const { register, user, initializing } = useAuth()
  const navigate = useNavigate()

  const [values, setValues] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  if (!initializing && user) {
    return <Navigate to="/" replace />
  }

  function handleChange(event) {
    const { name, value } = event.target
    setValues((prev) => ({ ...prev, [name]: value }))
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: '' }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const nextErrors = validateRegister(values)
    setErrors(nextErrors)
    setServerError('')
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      await register({
        name: values.name.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
      })
      navigate('/', { replace: true })
    } catch (error) {
      setServerError(
        getApiErrorMessage(error, 'Unable to create your account. Please try again.')
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Start tracking your expenses with Vaultora.">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError && <Notice tone="error">{serverError}</Notice>}

        <FormField
          id="name"
          label="Full name"
          icon={User}
          value={values.name}
          onChange={handleChange}
          placeholder="Alice Kumar"
          autoComplete="name"
          autoFocus
          error={errors.name}
        />

        <FormField
          id="email"
          label="Email"
          icon={Mail}
          type="email"
          value={values.email}
          onChange={handleChange}
          placeholder="you@example.com"
          autoComplete="email"
          error={errors.email}
        />

        <FormField
          id="password"
          label="Password"
          icon={Lock}
          type="password"
          value={values.password}
          onChange={handleChange}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          error={errors.password}
          showToggle
          revealed={showPassword}
          onToggleReveal={() => setShowPassword((prev) => !prev)}
        />

        <FormField
          id="confirmPassword"
          label="Confirm password"
          icon={Lock}
          type="password"
          value={values.confirmPassword}
          onChange={handleChange}
          placeholder="Repeat your password"
          autoComplete="new-password"
          error={errors.confirmPassword}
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
              Creating account…
            </>
          ) : (
            <>
              Create account
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </>
          )}
        </motion.button>
      </form>

      <p className="text-sm text-text-muted text-center mt-6">
        Already have an account?{' '}
        <Link to="/login" className="text-primary hover:text-primary-hover font-medium">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
