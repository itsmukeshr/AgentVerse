import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Bot,
  Database,
  FileBarChart2,
  Layers,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { extractErrorMessage, getDashboardStats } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { AgentVerseMark } from '../components/AgentVerseLogo'
import { AlertBanner, LoadingSpinner, StatCard, StatusBadge } from '../components/ui'

export default function DashboardPage({ health, onNavigate }) {
  const { profile } = useAuth()
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const firstName =
    (profile?.full_name || profile?.email?.split('@')[0] || 'there').split(/\s+/)[0]

  useEffect(() => {
    let active = true
    getDashboardStats()
      .then((data) => {
        if (active) setStats(data)
      })
      .catch((err) => {
        if (active) setError(extractErrorMessage(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="space-y-6">
      {/* Showcase SaaS Hero Banner */}
      <div className="av-card av-grid-bg relative overflow-hidden border-slate-700/60 p-7 md:p-10">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-violet-600/22 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-6 h-80 w-80 rounded-full bg-cyan-500/18 blur-3xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent via-violet-400/70 to-transparent" />

        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3.5 py-1 text-[11px] font-semibold tracking-wide text-cyan-200">
              <Sparkles className="h-3.5 w-3.5" />
              Welcome back, {firstName}
            </span>
            <h1 className="text-3xl font-extrabold leading-[1.12] tracking-tight text-white md:text-[42px]">
              Turn Your Documents Into{' '}
              <span className="bg-gradient-to-r from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
                Verified Intelligence.
              </span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-slate-300/90 md:text-[15px]">
              Ask complex questions across your private files, collaborate with six specialized AI
              agents that verify every citation, and generate executive-ready PDF reports in seconds.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button onClick={() => onNavigate('chat')} className="av-btn-primary px-5 py-2.5">
                <MessageSquareText className="h-4 w-4" /> Start AI Chat
              </button>
              <button onClick={() => onNavigate('knowledge')} className="av-btn-secondary px-5 py-2.5">
                <Upload className="h-4 w-4 text-cyan-300" /> Upload Documents
              </button>
              <button onClick={() => onNavigate('agents')} className="av-btn-secondary px-4 py-2.5">
                <Bot className="h-4 w-4 text-violet-300" /> Multi-Agent Studio
              </button>
            </div>
          </div>

          {/* Glowing Brand Showcase */}
          <div className="hidden shrink-0 lg:flex lg:flex-col lg:items-center lg:gap-4">
            <div className="relative">
              <div className="pointer-events-none absolute -inset-8 rounded-full bg-gradient-to-tr from-violet-600/35 via-blue-500/20 to-cyan-400/30 blur-2xl" />
              <AgentVerseMark
                size={136}
                animated
                className="relative drop-shadow-[0_14px_34px_rgba(34,211,238,0.3)]"
              />
            </div>
          </div>
        </div>
      </div>

      {error && (
        <AlertBanner type="error" title="Could not load dashboard metrics">
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <LoadingSpinner label="Preparing your workspace..." />
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Database}
              label="My Documents"
              value={stats?.ready_documents ?? 0}
              subtitle="Indexed & private to you"
              accent="violet"
            />
            <StatCard
              icon={Layers}
              label="Knowledge Chunks"
              value={stats?.total_chunks ?? 0}
              subtitle="Semantic vectors searchable"
              accent="blue"
            />
            <StatCard
              icon={MessageSquareText}
              label="AI Queries"
              value={stats?.total_queries ?? 0}
              subtitle={`Avg relevance ${(stats?.avg_context_relevance ?? 0).toFixed(2)}`}
              accent="cyan"
            />
            <StatCard
              icon={Bot}
              label="Agent Runs"
              value={stats?.total_agent_runs ?? 0}
              subtitle={`${stats?.total_reports ?? 0} reports exported`}
              accent="emerald"
            />
          </div>

          {/* Signature Capabilities Showcase */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {[
              {
                page: 'knowledge',
                icon: Database,
                title: 'Private Knowledge Base',
                desc: 'Upload PDF, DOCX, and TXT files into your isolated vector workspace.',
                gradient: 'from-violet-500/20 via-violet-500/5 to-transparent border-violet-500/25',
                iconCls: 'text-violet-300 bg-violet-500/15 border-violet-500/30',
              },
              {
                page: 'chat',
                icon: MessageSquareText,
                title: 'Cited RAG Chat',
                desc: 'Get direct answers backed by exact filenames, page numbers, and snippets.',
                gradient: 'from-cyan-500/20 via-cyan-500/5 to-transparent border-cyan-500/25',
                iconCls: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/30',
              },
              {
                page: 'agents',
                icon: Bot,
                title: 'Multi-Agent Research',
                desc: 'Route, research, compare, generate, and fact-check autonomously.',
                gradient: 'from-blue-500/20 via-blue-500/5 to-transparent border-blue-500/25',
                iconCls: 'text-blue-300 bg-blue-500/15 border-blue-500/30',
              },
              {
                page: 'reports',
                icon: FileBarChart2,
                title: 'Executive PDF Reports',
                desc: 'Compile structured findings and export polished PDF briefs in one click.',
                gradient: 'from-emerald-500/20 via-emerald-500/5 to-transparent border-emerald-500/25',
                iconCls: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30',
              },
            ].map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.page}
                  onClick={() => onNavigate(item.page)}
                  className={`group flex flex-col justify-between rounded-2xl border bg-gradient-to-b p-5 text-left backdrop-blur-md transition duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-black/40 ${item.gradient}`}
                >
                  <div>
                    <div className={`flex h-10 w-10 items-center justify-center rounded-xl border ${item.iconCls}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-sm font-bold text-white">{item.title}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{item.desc}</p>
                  </div>
                  <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 transition group-hover:translate-x-0.5">
                    Explore <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </button>
              )
            })}
          </div>

          {/* Recent Activity Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="av-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Activity className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">Recent Questions</h2>
                </div>
                <button
                  onClick={() => onNavigate('evaluation')}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300 hover:underline"
                >
                  View insights
                </button>
              </div>
              {stats?.recent_queries?.length ? (
                <div className="space-y-2.5">
                  {stats.recent_queries.slice(0, 5).map((q) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-800/80 bg-[#070b16]/75 p-3.5 transition hover:border-slate-700"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-medium text-slate-100">{q.query}</p>
                        <StatusBadge status={q.mode} />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-[10.5px] text-slate-400">
                        <span>{q.retrieved_count} sources</span>
                        <span className="text-cyan-300/90">
                          relevance {Number(q.context_relevance).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-800 bg-[#070b16]/40 px-4 py-10 text-center text-xs text-slate-500">
                  No questions yet. Upload a document and start chatting in AI Chat.
                </div>
              )}
            </div>

            <div className="av-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-violet-400" />
                  <h2 className="text-sm font-semibold text-white">Recent Research Runs</h2>
                </div>
                <button
                  onClick={() => onNavigate('agents')}
                  className="text-xs font-medium text-cyan-400 hover:text-cyan-300 hover:underline"
                >
                  Open studio
                </button>
              </div>
              {stats?.recent_agent_runs?.length ? (
                <div className="space-y-2.5">
                  {stats.recent_agent_runs.slice(0, 5).map((r) => (
                    <div
                      key={r.task_id}
                      className="rounded-xl border border-slate-800/80 bg-[#070b16]/75 p-3.5 transition hover:border-slate-700"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-medium text-slate-100">{r.task}</p>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="mt-2 flex gap-3 font-mono text-[10.5px] text-slate-400">
                        <span className="capitalize text-violet-300/90">{r.task_type}</span>
                        <span>{(Number(r.total_latency_ms) / 1000).toFixed(1)}s</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-800 bg-[#070b16]/40 px-4 py-10 text-center text-xs text-slate-500">
                  No research runs yet. Submit your first task in Multi-Agent Studio.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
