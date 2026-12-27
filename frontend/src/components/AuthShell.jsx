import { AgentVerseMark } from './AgentVerseLogo'
import { AlertBanner } from './ui'
import { isSupabaseConfigured } from '../services/supabaseClient'

export default function AuthShell({ title, subtitle, children, footer }) {
  return (
    <div className="av-grid-bg relative flex min-h-screen items-center justify-center overflow-hidden px-4 py-10">
      {/* Ambient glow blobs */}
      <div className="pointer-events-none absolute -left-32 top-0 h-96 w-96 rounded-full bg-violet-600/20 blur-3xl" />
      <div className="pointer-events-none absolute -right-28 bottom-0 h-96 w-96 rounded-full bg-cyan-500/18 blur-3xl" />

      <div className="relative w-full max-w-md animate-fade-in space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="relative mb-3">
            <div className="pointer-events-none absolute -inset-3 rounded-3xl bg-gradient-to-tr from-violet-600/35 via-blue-500/25 to-cyan-400/30 blur-xl" />
            <AgentVerseMark size={58} className="relative" />
          </div>
          <div className="text-xl font-extrabold tracking-tight">
            <span className="text-white">Agent</span>
            <span className="bg-gradient-to-r from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
              Verse
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-white">{title}</h1>
          {subtitle && <p className="mt-1 text-xs leading-relaxed text-slate-400">{subtitle}</p>}
        </div>

        {!isSupabaseConfigured && (
          <AlertBanner type="warning" title="Supabase Not Configured Yet">
            Add <code className="rounded bg-black/35 px-1 font-mono">VITE_SUPABASE_URL</code> and{' '}
            <code className="rounded bg-black/35 px-1 font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code>{' '}
            in <code className="rounded bg-black/35 px-1 font-mono">frontend/.env</code>, then restart Vite.
          </AlertBanner>
        )}

        {/* Glass Card */}
        <div className="av-card relative overflow-hidden border-slate-700/75 p-6 shadow-2xl shadow-black/50 sm:p-7">
          <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-violet-500 via-blue-500 to-cyan-400" />
          {children}
        </div>

        {footer && <div className="text-center text-xs text-slate-400">{footer}</div>}

        {/* Subtle Commercial Trust Strip */}
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-2 text-[10.5px] font-medium text-slate-500">
          <span>Private Vector Storage</span>
          <span className="h-1 w-1 rounded-full bg-slate-700" />
          <span>6 Autonomous AI Agents</span>
          <span className="h-1 w-1 rounded-full bg-slate-700" />
          <span>Verified Source Citations</span>
        </div>
      </div>
    </div>
  )
}

export function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z"
      />
      <path
        fill="#34A853"
        d="M3.6 7.3l3.2 2.4C7.7 7.6 9.7 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.7 3.4 14.6 2.5 12 2.5c-3.7 0-6.9 2.1-8.4 4.8z"
      />
      <path
        fill="#FBBC05"
        d="M12 21.5c2.5 0 4.6-.8 6.1-2.3l-2.9-2.4c-.8.6-1.9 1-3.2 1-2.5 0-4.6-1.7-5.3-4l-3.2 2.5C5 19.3 8.2 21.5 12 21.5z"
      />
      <path
        fill="#4285F4"
        d="M21.1 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.5-2.3 3.2l2.9 2.4c1.7-1.6 3-4.1 3-7.9z"
      />
    </svg>
  )
}
