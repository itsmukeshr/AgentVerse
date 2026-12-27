import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Layout from './components/Layout'
import WelcomeSplash from './components/WelcomeSplash'
import { getHealth } from './services/api'

// Auth Pages
import LoginPage from './pages/auth/LoginPage'
import RegisterPage from './pages/auth/RegisterPage'
import VerifyEmailPage from './pages/auth/VerifyEmailPage'
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage'
import ResetPasswordPage from './pages/auth/ResetPasswordPage'
import AuthCallbackPage from './pages/auth/AuthCallbackPage'

// User & Admin Portal Pages
import DashboardPage from './pages/DashboardPage'
import KnowledgeBasePage from './pages/KnowledgeBasePage'
import RagChatPage from './pages/RagChatPage'
import MultiAgentPage from './pages/MultiAgentPage'
import DocumentAnalysisPage from './pages/DocumentAnalysisPage'
import ReportsPage from './pages/ReportsPage'
import EvaluationPage from './pages/EvaluationPage'
import SettingsPage from './pages/SettingsPage'
import AdminDashboardPage from './pages/AdminDashboardPage'

function RootRedirect() {
  const { loading, isAuthenticated, isVerified, isAdmin } = useAuth()
  if (loading) return null
  if (!isAuthenticated) return <Navigate to="/login" replace />
  if (!isVerified) return <Navigate to="/verify-email" replace />
  return <Navigate to={isAdmin ? '/admin/dashboard' : '/user/dashboard'} replace />
}

function DashboardRouteWrapper({ health }) {
  const navigate = useNavigate()
  const handleNav = (id) => navigate(`/user/${id}`)
  return <DashboardPage health={health} onNavigate={handleNav} />
}

function PortalShell({ children, health }) {
  return <Layout health={health}>{children}</Layout>
}

function WelcomeRoute() {
  const navigate = useNavigate()
  const { isAuthenticated, isVerified, isAdmin, profile } = useAuth()
  const handleDone = useCallback(() => {
    if (!isAuthenticated) {
      navigate('/login', { replace: true })
    } else if (!isVerified) {
      navigate('/verify-email', { replace: true })
    } else {
      navigate(isAdmin ? '/admin/dashboard' : '/user/dashboard', { replace: true })
    }
  }, [isAuthenticated, isVerified, isAdmin, navigate])

  return <WelcomeSplash userName={profile?.full_name || ''} onDone={handleDone} />
}

function AppRoutes() {
  const [health, setHealth] = useState(null)
  const { profile } = useAuth()
  const location = useLocation()
  const [showSplash, setShowSplash] = useState(true)

  useEffect(() => {
    try {
      if (sessionStorage.getItem('av_show_welcome') === '1') {
        sessionStorage.removeItem('av_show_welcome')
        setShowSplash(true)
      }
    } catch {
      // ignore storage errors
    }
  }, [location.pathname])

  const refreshHealth = useCallback(() => {
    getHealth()
      .then(setHealth)
      .catch(() => setHealth({ status: 'degraded', chromadb_chunks: 0, gemini_configured: false }))
  }, [])

  useEffect(() => {
    refreshHealth()
  }, [refreshHealth])

  return (
    <>
      {showSplash && location.pathname !== '/welcome' && (
        <WelcomeSplash
          userName={profile?.full_name || ''}
          onDone={() => setShowSplash(false)}
        />
      )}
      <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/welcome" element={<WelcomeRoute />} />

      {/* Public Authentication Routes */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />

      {/* Protected User Portal Routes */}
      <Route
        path="/user/dashboard"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <DashboardRouteWrapper health={health} />
            </PortalShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/knowledge"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <KnowledgeBasePage onHealthRefresh={refreshHealth} />
            </PortalShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/chat"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <RagChatPage />
            </PortalShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/agents"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <MultiAgentPage />
            </PortalShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/analysis"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <DocumentAnalysisPage />
            </PortalShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/reports"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <ReportsPage />
            </PortalShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/evaluation"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <EvaluationPage />
            </PortalShell>
          </ProtectedRoute>
        }
      />
      <Route
        path="/user/settings"
        element={
          <ProtectedRoute>
            <PortalShell health={health}>
              <SettingsPage onHealthRefresh={refreshHealth} />
            </PortalShell>
          </ProtectedRoute>
        }
      />

      {/* Protected Admin-Only Portal */}
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute requiredRole="ADMIN">
            <PortalShell health={health}>
              <AdminDashboardPage />
            </PortalShell>
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<RootRedirect />} />
      </Routes>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
