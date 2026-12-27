import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2, ShieldAlert } from 'lucide-react'
import AuthShell from '../../components/AuthShell'
import { LoadingSpinner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

export default function AuthCallbackPage() {
  const { loading, isAuthenticated, isVerified, profile, authError, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [statusError, setStatusError] = useState('')
  const [verifiedSuccess, setVerifiedSuccess] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const errDesc = params.get('error_description') || hashParams.get('error_description')
    if (errDesc) {
      setStatusError(decodeURIComponent(errDesc.replace(/\+/g, ' ')))
      return
    }
    if (loading) return

    if (!isAuthenticated) {
      setStatusError('Verification link may have expired or is invalid. Please request a new link or sign in.')
      return
    }

    if (!isVerified) {
      navigate('/verify-email', { replace: true })
      return
    }

    const resolveDestination = async () => {
      const me = profile || (await refreshProfile())
      if (!me) {
        setStatusError(
          authError ||
            'Could not load your account profile. Please ensure the backend API is running and try signing in.'
        )
        return
      }
      setVerifiedSuccess(true)
      sessionStorage.setItem('av_show_welcome', '1')
      setTimeout(() => {
        if (me.role === 'ADMIN') {
          navigate('/admin/dashboard', { replace: true })
        } else {
          navigate('/user/dashboard', { replace: true })
        }
      }, 450)
    }
    resolveDestination()
  }, [loading, isAuthenticated, isVerified, profile, authError, refreshProfile, navigate])

  return (
    <AuthShell
      title={statusError ? 'Verification Failed' : verifiedSuccess ? 'Email Verified!' : 'Signing You In...'}
      subtitle={statusError ? 'We could not complete authentication.' : 'Completing secure Supabase session handshake.'}
    >
      {statusError ? (
        <div className="space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <p className="text-xs text-rose-200">{statusError}</p>
          <div className="flex justify-center gap-2.5">
            <Link to="/verify-email" className="av-btn-secondary text-xs">
              Resend Link
            </Link>
            <Link to="/login" className="av-btn-primary text-xs">
              Back to Login
            </Link>
          </div>
        </div>
      ) : verifiedSuccess ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-400" />
          <p className="text-xs text-emerald-200">Authentication confirmed! Redirecting to your dashboard...</p>
        </div>
      ) : (
        <LoadingSpinner label="Establishing verified session..." />
      )}
    </AuthShell>
  )
}
