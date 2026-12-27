import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Loader2, Mail } from 'lucide-react'
import AuthShell from '../../components/AuthShell'
import { AlertBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

export default function ForgotPasswordPage() {
  const { requestPasswordReset, configured } = useAuth()
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email.trim()) {
      setError('Please enter your registered email address.')
      return
    }
    setLoading(true)
    try {
      await requestPasswordReset(email)
      setSent(true)
    } catch (err) {
      setError(err?.message || 'Could not send reset email. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Forgot Password"
      subtitle="Enter your email and we'll send you a secure password reset link."
      footer={
        <Link to="/login" className="font-semibold text-cyan-400 hover:text-cyan-300 hover:underline">
          Back to Sign In
        </Link>
      }
    >
      <div className="space-y-4">
        {error && <AlertBanner type="error">{error}</AlertBanner>}
        {sent ? (
          <AlertBanner type="success" title="Reset Link Sent">
            If an account exists for <strong>{email}</strong>, a password reset link has been sent to
            your inbox.
          </AlertBanner>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <label className="block text-xs font-medium text-slate-300">
              Registered Email Address
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="av-input mt-1.5"
              />
            </label>
            <button type="submit" disabled={loading || !configured} className="av-btn-primary w-full">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
              Send Reset Link
            </button>
          </form>
        )}
      </div>
    </AuthShell>
  )
}
