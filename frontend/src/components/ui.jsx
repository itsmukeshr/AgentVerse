import { AlertTriangle, CheckCircle2, Info, Loader2, ShieldAlert } from 'lucide-react'

export function StatusBadge({ status, label }) {
  const styles = {
    ready: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30 shadow-[0_0_12px_-4px_rgba(16,185,129,0.5)]',
    completed: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    verified: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30 shadow-[0_0_12px_-4px_rgba(16,185,129,0.5)]',
    rag_verified: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    connected: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/30',
    processing: 'bg-blue-500/12 text-blue-300 border-blue-500/30',
    running: 'bg-blue-500/12 text-blue-300 border-blue-500/30',
    retried: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
    partially_supported: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
    rag_limited: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
    retrieval_only: 'bg-cyan-500/12 text-cyan-300 border-cyan-500/30',
    unverified_no_llm: 'bg-cyan-500/12 text-cyan-300 border-cyan-500/30',
    insufficient_context: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
    unsupported: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
    failed: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
    error: 'bg-rose-500/12 text-rose-300 border-rose-500/30',
    skipped: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
  }
  const text = label || (status || 'unknown').replaceAll('_', ' ')
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold capitalize tracking-wide ${
        styles[status] || 'bg-slate-800 text-slate-300 border-slate-700'
      }`}
    >
      {text}
    </span>
  )
}

export function AlertBanner({ type = 'info', title, children }) {
  const map = {
    info: { icon: Info, cls: 'border-blue-500/30 bg-blue-500/10 text-blue-200' },
    success: { icon: CheckCircle2, cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200' },
    warning: { icon: AlertTriangle, cls: 'border-amber-500/30 bg-amber-500/10 text-amber-200' },
    error: { icon: ShieldAlert, cls: 'border-rose-500/30 bg-rose-500/10 text-rose-200' },
  }
  const Icon = map[type]?.icon || Info
  return (
    <div className={`flex gap-3 rounded-2xl border p-4 text-sm backdrop-blur-sm ${map[type]?.cls || map.info.cls}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <div className="text-xs font-semibold tracking-wide">{title}</div>}
        <div className="mt-0.5 text-xs leading-relaxed opacity-90">{children}</div>
      </div>
    </div>
  )
}

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-sm text-slate-400">
      <div className="relative flex h-10 w-10 items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-violet-500/20 blur-md" />
        <Loader2 className="relative h-6 w-6 animate-spin text-cyan-400" />
      </div>
      <span className="text-xs font-medium tracking-wide">{label}</span>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="av-card av-grid-bg flex flex-col items-center justify-center px-6 py-14 text-center">
      {Icon && (
        <div className="relative mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-600/20 via-blue-600/15 to-cyan-500/15 text-cyan-300 shadow-glow">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function StatCard({ icon: Icon, label, value, subtitle, accent = 'violet' }) {
  const accents = {
    violet: {
      box: 'from-violet-500/25 to-violet-600/5 text-violet-300 border-violet-500/30',
      bar: 'from-violet-500 via-fuchsia-400 to-transparent',
    },
    blue: {
      box: 'from-blue-500/25 to-blue-600/5 text-blue-300 border-blue-500/30',
      bar: 'from-blue-500 via-indigo-400 to-transparent',
    },
    cyan: {
      box: 'from-cyan-500/25 to-cyan-600/5 text-cyan-300 border-cyan-500/30',
      bar: 'from-cyan-400 via-sky-400 to-transparent',
    },
    emerald: {
      box: 'from-emerald-500/25 to-emerald-600/5 text-emerald-300 border-emerald-500/30',
      bar: 'from-emerald-400 via-teal-400 to-transparent',
    },
  }
  const style = accents[accent] || accents.violet
  return (
    <div className="av-card group relative overflow-hidden p-5 hover:border-slate-700/90">
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r opacity-75 ${style.bar}`} />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-white">{value}</p>
          {subtitle && <p className="mt-1.5 text-[11px] text-slate-400">{subtitle}</p>}
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br transition group-hover:scale-105 ${style.box}`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  )
}

export function formatBytes(bytes) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}
