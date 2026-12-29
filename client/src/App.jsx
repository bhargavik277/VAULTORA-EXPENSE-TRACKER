import { MotionConfig } from 'framer-motion'
import { Loader2 } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'

import AppLayout from './components/AppLayout'
import ProtectedRoute from './components/ProtectedRoute'
import { AuthProvider } from './contexts/AuthContext'
import Login from './pages/Login'
import Register from './pages/Register'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Categories = lazy(() => import('./pages/Categories'))
const Transactions = lazy(() => import('./pages/Transactions'))
const Budgets = lazy(() => import('./pages/Budgets'))
const Reports = lazy(() => import('./pages/Reports'))

function RouteFallback({ label }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="min-h-screen flex flex-col items-center justify-center gap-3 text-text-muted"
    >
      <Loader2 className="w-6 h-6 animate-spin text-primary" aria-hidden="true" />
      <p className="text-sm">{label}</p>
    </div>
  )
}

function lazyPage(element, label) {
  return <Suspense fallback={<RouteFallback label={label} />}>{element}</Suspense>
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route
                  index
                  element={lazyPage(<Dashboard />, 'Loading dashboard…')}
                />
                <Route
                  path="transactions"
                  element={lazyPage(<Transactions />, 'Loading transactions…')}
                />
                <Route
                  path="budgets"
                  element={lazyPage(<Budgets />, 'Loading budgets…')}
                />
                <Route
                  path="reports"
                  element={lazyPage(<Reports />, 'Loading reports…')}
                />
                <Route
                  path="categories"
                  element={lazyPage(<Categories />, 'Loading categories…')}
                />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </MotionConfig>
  )
}
