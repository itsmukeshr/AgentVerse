import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react'
import AuthShell, { GoogleIcon } from '../../components/AuthShell'
import { AlertBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

export default function LoginPage() {
  const { signInWithGoogle, signInWithEmail, configured } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState(location.state?.error || '')
  const [success, setSuccess] = useState(location.state?.message || '')

  const handleGoogle = async () => {
    setError('')
    setGoogleLoading(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(err?.message || 'Google sign-in could not be started.')
      setGoogleLoading(false)
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.')
      return
    }
    setLoading(true)
    try {
      const res = await signInWithEmail({ email, password })
      if (res.needsVerification) {
        navigate('/verify-email', { state: { email: email.trim().toLowerCase() } })
        return
      }
      sessionStorage.setItem('av_show_welcome', '1')
      if (res.profile?.role === 'ADMIN') {
        navigate('/admin/dashboard', { replace: true })
      } else {
        navigate('/user/dashboard', { replace: true })
      }
    } catch (err) {
      const msg = err?.message || 'Sign-in failed. Please check your credentials.'
      if (msg.toLowerCase().includes('email not confirmed')) {
        navigate('/verify-email', { state: { email: email.trim().toLowerCase() } })
        return
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Welcome Back"
      subtitle="Sign in to continue to your AI workspace."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-cyan-400 hover:text-cyan-300 hover:underline">
            Create Account
          </Link>
        </>
      }
    >
      <div className="space-y-4">
        {error && <AlertBanner type="error">{error}</AlertBanner>}
        {success && <AlertBanner type="success">{success}</AlertBanner>}

        {/* Continue with Google */}
        <button
          type="button"
          onClick={handleGoogle}
          disabled={googleLoading || loading || !configured}
          className="av-tab-pop flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-700/90 bg-white/95 px-4 py-2.5 text-sm font-semibold text-slate-900 shadow-sm hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {googleLoading ? <Loader2 className="h-4 w-4 animate-spin text-slate-700" /> : <GoogleIcon />}
          Continue with Google
        </button>

        {/* Divider */}
        <div className="relative flex items-center py-1">
          <div className="flex-1 border-t border-slate-800" />
          <span className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            or
          </span>
          <div className="flex-1 border-t border-slate-800" />
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <label className="block text-xs font-medium text-slate-300">
            Email Address
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="av-input mt-1.5"
            />
          </label>

          <label className="block text-xs font-medium text-slate-300">
            Password
            <div className="relative mt-1.5">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="av-input pr-10"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-2.5 text-slate-500 transition hover:text-slate-300"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <div className="flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-violet-300 hover:text-cyan-300 hover:underline"
            >
              Forgot Password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading || googleLoading || !configured}
            className="av-btn-primary w-full"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
            Sign In
          </button>
        </form>
      </div>
    </AuthShell>
  )
}
