import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CheckCircle2, Eye, EyeOff, Loader2, UserPlus } from 'lucide-react'
import AuthShell, { GoogleIcon } from '../../components/AuthShell'
import { AlertBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

export default function RegisterPage() {
  const { signUpWithEmail, signInWithGoogle, configured } = useAuth()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState('')

  const checks = [
    { ok: password.length >= 8, label: 'At least 8 characters' },
    { ok: /[A-Z]/.test(password) && /[a-z]/.test(password), label: 'Upper & lowercase letters' },
    { ok: /\d/.test(password), label: 'Contains a number' },
  ]
  const passwordValid = checks.every((c) => c.ok)

  const handleGoogle = async () => {
    setError('')
    setGoogleLoading(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(err?.message || 'Google sign-up could not be started.')
      setGoogleLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (fullName.trim().length < 2) {
      setError('Please enter your full name.')
      return
    }
    if (!email.includes('@')) {
      setError('Please enter a valid email address.')
      return
    }
    if (!passwordValid) {
      setError('Please satisfy all password strength requirements.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setLoading(true)
    try {
      const data = await signUpWithEmail({ fullName, email, password })
      // Supabase returns empty identities if the email is already registered when email confirmation is enabled.
      if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        setError('An account with this email already exists. Try signing in or using Continue with Google.')
        return
      }
      navigate('/verify-email', {
        state: {
          email: email.trim().toLowerCase(),
          justRegistered: true,
        },
      })
    } catch (err) {
      setError(err?.message || 'Could not create your account. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Create Your Account"
      subtitle="Start building with RAG-powered multi-agent workflows."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-cyan-400 hover:text-cyan-300 hover:underline">
            Sign In
          </Link>
        </>
      }
    >
      <div className="space-y-4">
        {error && <AlertBanner type="error">{error}</AlertBanner>}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={googleLoading || loading || !configured}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-700/90 bg-white/95 px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {googleLoading ? <Loader2 className="h-4 w-4 animate-spin text-slate-700" /> : <GoogleIcon />}
          Continue with Google
        </button>

        <div className="relative flex items-center py-0.5">
          <div className="flex-1 border-t border-slate-800" />
          <span className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            or
          </span>
          <div className="flex-1 border-t border-slate-800" />
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <label className="block text-xs font-medium text-slate-300">
            Full Name
            <input
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Mukesh Kumar"
              className="av-input mt-1"
            />
          </label>

          <label className="block text-xs font-medium text-slate-300">
            Email Address
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="av-input mt-1"
            />
          </label>

          <label className="block text-xs font-medium text-slate-300">
            Password
            <div className="relative mt-1">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Create a strong password"
                className="av-input pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-2.5 text-slate-500 hover:text-slate-300"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <div className="grid grid-cols-1 gap-1 pt-0.5">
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
            Confirm Password
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="av-input mt-1"
            />
          </label>

          <button
            type="submit"
            disabled={loading || googleLoading || !configured}
            className="av-btn-primary mt-2 w-full"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
            Create Account
          </button>
        </form>
      </div>
    </AuthShell>
  )
}
