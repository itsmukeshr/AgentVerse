import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Loader2, MailCheck, RefreshCw } from 'lucide-react'
import AuthShell from '../../components/AuthShell'
import { AlertBanner } from '../../components/ui'
import { useAuth } from '../../context/AuthContext'

export default function VerifyEmailPage() {
  const { user, resendVerificationEmail, signOut } = useAuth()
  const location = useLocation()
  const initialEmail = location.state?.email || user?.email || ''

  const [email, setEmail] = useState(initialEmail)
  const [sending, setSending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    if (cooldown <= 0) return undefined
    const timer = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  const handleResend = async () => {
    if (!email.trim() || cooldown > 0) return
    setSending(true)
    setMessage(null)
    try {
      await resendVerificationEmail(email)
      setMessage({
        type: 'success',
        text: `A fresh verification link has been sent to ${email}. Please check your inbox and spam folder.`,
      })
      setCooldown(60)
    } catch (err) {
      setMessage({
        type: 'error',
        text: err?.message || 'Unable to resend verification email. Please wait and try again.',
      })
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthShell
      title="Verify Your Email"
      subtitle="Activate your AgentVerse account to access your AI workspace."
      footer={
        <Link
          to="/login"
          onClick={() => signOut()}
          className="font-semibold text-cyan-400 hover:text-cyan-300 hover:underline"
        >
          Back to Sign In
        </Link>
      }
    >
      <div className="space-y-4 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 shadow-glow-cyan">
          <MailCheck className="h-7 w-7" />
        </div>

        <p className="text-xs leading-relaxed text-slate-300">
          We&apos;ve sent a verification link to your email address. Click the link in that email to
          confirm your account and automatically redirect back to AgentVerse.
        </p>

        {message && <AlertBanner type={message.type}>{message.text}</AlertBanner>}

        <div className="space-y-2.5 text-left">
          <label className="block text-xs font-medium text-slate-400">
            Email address for resend
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="av-input mt-1"
            />
          </label>

          <button
            type="button"
            onClick={handleResend}
            disabled={sending || cooldown > 0 || !email.trim()}
            className="av-btn-secondary w-full"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Resend Verification Email'}
          </button>
        </div>

        <p className="text-[11px] text-slate-500">
          Tip: Check your spam/junk folder if you don&apos;t see the email within a minute.
        </p>
      </div>
    </AuthShell>
  )
}
