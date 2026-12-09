import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useState } from 'react'
import LoginPage from '../features/auth/LoginPage.jsx'
import DashboardPage from '../features/dashboard/DashboardPage.jsx'
import LandingPage from '../features/landing/LandingPage.jsx'
import { api } from '../lib/api.js'
import { clearSession, getSession } from '../lib/auth.js'

function ProtectedRoute({ session, children }) {
  if (!session?.accessToken || !['student', 'hod', 'admin'].includes(session.role)) return <Navigate to="/login" replace />
  return children
}

export default function App() {
  const [session, setSession] = useState(getSession())
  const location = useLocation()
  const navigate = useNavigate()

  const syncSession = useCallback(() => setSession(getSession()), [])
  const expireSession = useCallback(() => {
    clearSession()
    setSession(null)
    navigate('/login', { replace: true, state: { expired: true } })
  }, [navigate])

  useEffect(() => {
    window.addEventListener('storage', syncSession)
    window.addEventListener('campus-session-updated', syncSession)
    window.addEventListener('campus-session-expired', expireSession)
    return () => {
      window.removeEventListener('storage', syncSession)
      window.removeEventListener('campus-session-updated', syncSession)
      window.removeEventListener('campus-session-expired', expireSession)
    }
  }, [syncSession, expireSession])

  useEffect(() => { setSession(getSession()) }, [location.pathname])

  async function logout() {
    const current = getSession()
    try {
      if (current?.refreshToken) await api.post('/logout', { refreshToken: current.refreshToken })
    } catch { /* Local sign-out still completes if the API is unavailable. */ }
    clearSession()
    setSession(null)
    navigate('/', { replace: true })
  }

  return <Routes>
    <Route path="/" element={session?.accessToken ? <Navigate to="/dashboard" replace /> : <LandingPage />} />
    <Route path="/login" element={session?.accessToken ? <Navigate to="/dashboard" replace /> : <LoginPage onLogin={setSession} />} />
    <Route path="/dashboard/*" element={<ProtectedRoute session={session}><DashboardPage session={session} onLogout={logout} /></ProtectedRoute>} />
    <Route path="*" element={<Navigate to={session?.accessToken ? '/dashboard' : '/'} replace />} />
  </Routes>
}
