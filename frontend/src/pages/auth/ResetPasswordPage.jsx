import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2 } from 'lucide-react'
import AuthShell from '../../components/AuthShell'
import { AlertBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

export default function ResetPasswordPage() {
  const { updatePassword, signOut } = useAuth()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const checks = [
    { ok: password.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Z]/.test(password) && /[a-z]/.test(password), label: 'Upper & lowercase letters' },
    { ok: /\d/.test(password), label: 'Contains a number' },
  ]
  const passwordValid = checks.every((c) => c.ok)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!passwordValid) {
      setError('Please meet all password requirements.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    try {
      await updatePassword(password)
      await signOut()
      navigate('/login', {
        replace: true,
        state: { message: 'Password updated successfully! Please sign in with your new password.' },
      })
    } catch (err) {
      setError(
        err?.message ||
          'Reset session may have expired. Request a new password reset link and try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Set New Password"
      subtitle="Choose a strong new password for your AgentVerse account."
      footer={
        <Link to="/login" className="font-semibold text-cyan-400 hover:text-cyan-300 hover:underline">
          Back to Sign In
        </Link>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {error && <AlertBanner type="error">{error}</AlertBanner>}

        <label className="block text-xs font-medium text-slate-300">
          New Password
          <div className="relative mt-1">
            <input
              type={show ? 'text' : 'password'}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter new password"
              className="av-input pr-10"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        <div className="grid grid-cols-1 gap-1">
          {checks.map((c) => (
            <div
              key={c.label}
              className={`flex items-center gap-1.5 text-[11px] ${
                c.ok ? 'text-emerald-400' : 'text-slate-500'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {c.label}
            </div>
          ))}
        </div>

        <label className="block text-xs font-medium text-slate-300">
          Confirm New Password
          <input
            type={show ? 'text' : 'password'}
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            placeholder="Re-enter new password"
            className="av-input mt-1"
          />
        </label>

        <button type="submit" disabled={loading} className="av-btn-primary w-full">
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          Update Password
        </button>
      </form>
    </AuthShell>
  )
}
