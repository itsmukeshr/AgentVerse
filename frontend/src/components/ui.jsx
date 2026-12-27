import { AlertTriangle, CheckCircle2, Info, Loader2, ShieldAlert } from 'lucide-react'

export function StatusBadge({ status, label }) {
  const styles = {
    ready: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    completed: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    rag_verified: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    connected: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    processing: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    running: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    retried: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    partially_supported: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    rag_limited: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    retrieval_only: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    unverified_no_llm: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    insufficient_context: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    unsupported: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    failed: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    error: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    skipped: 'bg-slate-700/40 text-slate-400 border-slate-600/40',
  }
  const text = label || (status || 'unknown').replaceAll('_', ' ')
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${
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
    <div className={`flex gap-3 rounded-xl border p-3.5 text-sm ${map[type]?.cls || map.info.cls}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <div className="font-semibold">{title}</div>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
    </div>
  )
}

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-10 text-sm text-slate-400">
      <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
      <span>{label}</span>
    </div>
  )
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="av-card flex flex-col items-center justify-center px-6 py-12 text-center">
      {Icon && (
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-700/80 bg-slate-900/90 text-cyan-400">
          <Icon className="h-6 w-6" />
        </div>
      )}
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-slate-400">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function StatCard({ icon: Icon, label, value, subtitle, accent = 'violet' }) {
  const accents = {
    violet: 'from-violet-500/20 to-violet-500/5 text-violet-300 border-violet-500/25',
    blue: 'from-blue-500/20 to-blue-500/5 text-blue-300 border-blue-500/25',
    cyan: 'from-cyan-500/20 to-cyan-500/5 text-cyan-300 border-cyan-500/25',
    emerald: 'from-emerald-500/20 to-emerald-500/5 text-emerald-300 border-emerald-500/25',
  }
  return (
    <div className="av-card p-4 transition hover:border-slate-700">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-400">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-white">{value}</p>
          {subtitle && <p className="mt-1 text-[11px] text-slate-500">{subtitle}</p>}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl border bg-gradient-to-br ${accents[accent] || accents.violet}`}>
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
