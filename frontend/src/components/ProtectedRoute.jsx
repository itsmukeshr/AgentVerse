import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LoadingSpinner } from './ui'

export default function ProtectedRoute({ children, requiredRole = null }) {
  const { loading, isAuthenticated, isVerified, profile, role } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas">
        <LoadingSpinner label="Verifying your AgentVerse session..." />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (!isVerified) {
    return <Navigate to="/verify-email" replace />
  }

  if (!profile) {
    return <Navigate to="/login" state={{ error: 'Could not verify your account profile. Please sign in again.' }} replace />
  }

  // Strictly block normal USER accounts from opening /admin/* URLs.
  if (requiredRole === 'ADMIN' && role !== 'ADMIN') {
    return <Navigate to="/user/dashboard" replace />
  }

  return children
}
