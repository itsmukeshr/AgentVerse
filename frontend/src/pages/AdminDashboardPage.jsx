import { useEffect, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Bot,
  Database,
  RefreshCw,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react'
import {
  extractErrorMessage,
  getAdminOverview,
  listAdminUsers,
  updateAdminUserRole,
  updateAdminUserStatus,
} from '../services/api'
import { AlertBanner, LoadingSpinner, StatCard, StatusBadge } from '../components/ui'
import { useAuth } from '../context/AuthContext'

export default function AdminDashboardPage() {
  const { profile } = useAuth()
  const [overview, setOverview] = useState(null)
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [message, setMessage] = useState(null)

  const loadAll = async () => {
    setLoading(true)
    try {
      const [ov, usr] = await Promise.all([getAdminOverview(), listAdminUsers()])
      setOverview(ov)
      setUsers(usr.users || [])
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const handleRoleToggle = async (u) => {
    const nextRole = u.role === 'ADMIN' ? 'USER' : 'ADMIN'
    setBusyId(u.id)
    setMessage(null)
    try {
      await updateAdminUserRole(u.id, nextRole)
      setMessage({ type: 'success', text: `Updated ${u.email} role to ${nextRole}.` })
      await loadAll()
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setBusyId('')
    }
  }

  const handleStatusToggle = async (u) => {
    setBusyId(u.id)
    setMessage(null)
    try {
      await updateAdminUserStatus(u.id, !u.is_active)
      setMessage({
        type: 'success',
        text: `${!u.is_active ? 'Activated' : 'Deactivated'} account ${u.email}.`,
      })
      await loadAll()
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setBusyId('')
    }
  }

  if (loading) return <LoadingSpinner label="Loading Admin Portal telemetry..." />

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/30 bg-violet-500/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-violet-300">
            <Shield className="h-3 w-3" /> Administrator Portal
          </div>
          <h1 className="mt-2 text-2xl font-bold text-white">System & User Management</h1>
          <p className="text-xs text-slate-400">
            Manage roles, account access, RAG usage metrics, and health. Private user document contents remain isolated.
          </p>
        </div>
        <button onClick={loadAll} className="av-btn-secondary">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {message && <AlertBanner type={message.type}>{message.text}</AlertBanner>}

      {/* User KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Users}
          label="Total Users"
          value={overview?.users?.total ?? 0}
          subtitle={`${overview?.users?.admins ?? 0} admin(s)`}
          accent="violet"
        />
        <StatCard
          icon={UserCheck}
          label="Verified Users"
          value={overview?.users?.verified ?? 0}
          subtitle={`${overview?.users?.active ?? 0} active accounts`}
          accent="emerald"
        />
        <StatCard
          icon={Database}
          label="Indexed Docs / Chunks"
          value={`${overview?.system?.documents_ready ?? 0} / ${overview?.system?.total_chunks ?? 0}`}
          subtitle={`${overview?.system?.documents_failed ?? 0} failed`}
          accent="cyan"
        />
        <StatCard
          icon={Bot}
          label="Queries / Agent Runs"
          value={`${overview?.system?.total_queries ?? 0} / ${overview?.system?.total_agent_runs ?? 0}`}
          subtitle={`Avg latency ${overview?.system?.avg_query_latency_ms ?? 0} ms`}
          accent="blue"
        />
      </div>

      {/* System Health Row */}
      <div className="av-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Activity className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">Infrastructure Health</h2>
        </div>
        <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/80 p-3">
            <div className="text-slate-500">ChromaDB</div>
            <div className="mt-1"><StatusBadge status={overview?.health?.chromadb_status} /></div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/80 p-3">
            <div className="text-slate-500">SQLite</div>
            <div className="mt-1"><StatusBadge status={overview?.health?.sqlite_status} /></div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/80 p-3">
            <div className="text-slate-500">Supabase Auth</div>
            <div className="mt-1">
              <StatusBadge status={overview?.health?.supabase_configured ? 'connected' : 'error'} />
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#070b16]/80 p-3">
            <div className="text-slate-500">Gemini API</div>
            <div className="mt-1">
              <StatusBadge
                status={overview?.health?.gemini_configured ? 'connected' : 'retrieval_only'}
                label={overview?.health?.gemini_configured ? 'connected' : 'no key'}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Users Table */}
      <div className="av-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-sm font-semibold text-white">Registered Accounts ({users.length})</h2>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> RBAC enforced server-side
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#070b16]/80 text-[10.5px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Provider</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Verified</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {users.map((u) => {
                const isSelf = u.id === profile?.id
                return (
                  <tr key={u.id} className="hover:bg-slate-900/40">
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{u.full_name || '—'}</div>
                      <div className="text-[11px] text-slate-400">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-300">{u.auth_provider || 'email'}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                          u.role === 'ADMIN'
                            ? 'border-violet-500/40 bg-violet-500/15 text-violet-300'
                            : 'border-slate-700 bg-slate-800/70 text-slate-300'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={u.email_verified ? 'verified' : 'insufficient_context'}
                        label={u.email_verified ? 'verified' : 'pending'}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        status={u.is_active ? 'ready' : 'failed'}
                        label={u.is_active ? 'active' : 'disabled'}
                      />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <button
                          disabled={busyId === u.id || isSelf}
                          onClick={() => handleRoleToggle(u)}
                          className="av-btn-secondary py-1 px-2.5 text-[11px]"
                        >
                          {u.role === 'ADMIN' ? 'Set USER' : 'Make ADMIN'}
                        </button>
                        <button
                          disabled={busyId === u.id || isSelf}
                          onClick={() => handleStatusToggle(u)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition disabled:opacity-40 ${
                            u.is_active
                              ? 'border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          }`}
                        >
                          {u.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Agent Activity + Errors */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="av-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">Recent AI Agent Telemetry</h2>
          {overview?.system?.recent_agent_activity?.length ? (
            <div className="space-y-2">
              {overview.system.recent_agent_activity.slice(0, 6).map((a) => (
                <div
                  key={a.task_id}
                  className="flex items-center justify-between rounded-xl border border-slate-800/80 bg-[#070b16]/70 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="capitalize text-slate-200">{a.task_type}</span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {Number(a.total_latency_ms).toFixed(0)} ms
                    </span>
                  </div>
                  <StatusBadge status={a.status} />
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-slate-500">No agent activity recorded yet.</p>
          )}
        </div>

        <div className="av-card p-5">
          <div className="mb-3 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">Recent Server Errors</h2>
          </div>
          {overview?.system?.recent_errors?.length ? (
            <div className="space-y-2">
              {overview.system.recent_errors.slice(0, 6).map((e) => (
                <div key={e.id} className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-2.5 text-xs">
                  <div className="font-mono text-[11px] text-rose-300">
                    {e.error_type} · {e.path}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">{e.message}</div>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-xs text-emerald-400/80">Zero server errors logged.</p>
          )}
        </div>
      </div>
    </div>
  )
}
