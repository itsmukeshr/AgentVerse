import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Bot,
  Database,
  FileBarChart2,
  Layers,
  MessageSquareText,
  Sparkles,
  Upload,
} from 'lucide-react'
import { extractErrorMessage, getDashboardStats } from '../services/api'
import { AlertBanner, LoadingSpinner, StatCard, StatusBadge } from '../components/ui'

export default function DashboardPage({ health, onNavigate }) {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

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
      {/* Hero Banner */}
      <div className="av-card relative overflow-hidden p-6 md:p-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-medium text-cyan-300">
              <Sparkles className="h-3 w-3" />
              RAG-Powered · LangGraph Multi-Agent Orchestration
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight text-white md:text-3xl">
              Welcome to AgentVerse
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
              Upload your documents into ChromaDB, embed with Sentence Transformers, collaborate across
              six specialized LangGraph agents, verify citations against retrieved evidence, and export
              executive PDF reports.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button onClick={() => onNavigate('knowledge')} className="av-btn-primary">
              <Upload className="h-4 w-4" /> Upload Docs
            </button>
            <button onClick={() => onNavigate('chat')} className="av-btn-secondary">
              <MessageSquareText className="h-4 w-4" /> Open RAG Chat
            </button>
          </div>
        </div>
      </div>

      {!health?.gemini_configured && (
        <AlertBanner type="warning" title="Gemini API Key Not Configured">
          Document ingestion, Sentence Transformers embeddings, ChromaDB vector search, and retrieval-only
          inspection are fully active. To enable Gemini-synthesized answers, multi-agent reasoning, and
          verification, add <code className="rounded bg-black/30 px-1">GEMINI_API_KEY</code> to{' '}
          <code className="rounded bg-black/30 px-1">backend/.env</code> and restart the backend.
        </AlertBanner>
      )}

      {error && <AlertBanner type="error" title="Dashboard Error">{error}</AlertBanner>}

      {loading ? (
        <LoadingSpinner label="Loading workspace metrics..." />
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Database}
              label="Indexed Documents"
              value={stats?.ready_documents ?? 0}
              subtitle={`${stats?.documents_count ?? 0} total uploaded`}
              accent="violet"
            />
            <StatCard
              icon={Layers}
              label="Vector Chunks"
              value={stats?.total_chunks ?? 0}
              subtitle="Stored in ChromaDB"
              accent="blue"
            />
            <StatCard
              icon={MessageSquareText}
              label="RAG Queries"
              value={stats?.total_queries ?? 0}
              subtitle={`Avg relevance: ${(stats?.avg_context_relevance ?? 0).toFixed(2)}`}
              accent="cyan"
            />
            <StatCard
              icon={Bot}
              label="Multi-Agent Runs"
              value={stats?.total_agent_runs ?? 0}
              subtitle={`${stats?.total_reports ?? 0} reports generated`}
              accent="emerald"
            />
          </div>

          {/* Pipeline Overview + Quick Actions */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="av-card p-5 lg:col-span-2">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">End-to-End RAG Architecture</h2>
                <StatusBadge status={health?.chromadb_status || 'unknown'} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ['1. Ingest', 'PDF / DOCX / TXT / MD', 'Validated & cleaned'],
                  ['2. Chunk', 'Recursive Splitter', 'Overlap + metadata'],
                  ['3. Embed', 'Sentence Transformers', 'all-MiniLM-L6-v2'],
                  ['4. Index', 'ChromaDB Persistent', 'Cosine vector space'],
                  ['5. Agents', 'LangGraph StateGraph', '6 specialized agents'],
                  ['6. Verify', 'Citation Auditor', 'Bounded retry loop'],
                ].map(([step, tech, desc]) => (
                  <div key={step} className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3">
                    <div className="text-[11px] font-semibold text-cyan-400">{step}</div>
                    <div className="mt-0.5 text-xs font-medium text-white">{tech}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">{desc}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="av-card flex flex-col justify-between p-5">
              <div>
                <h2 className="text-sm font-semibold text-white">Quick Workflows</h2>
                <div className="mt-3 space-y-2">
                  {[
                    ['agents', Bot, 'Launch Multi-Agent Research', 'Router → Research → Verify'],
                    ['analysis', Activity, 'Compare Documents', 'Summaries, topics & Q&A'],
                    ['reports', FileBarChart2, 'Generate PDF Report', 'Structured brief + citations'],
                  ].map(([page, Icon, title, sub]) => (
                    <button
                      key={page}
                      onClick={() => onNavigate(page)}
                      className="flex w-full items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-left transition hover:border-violet-500/40 hover:bg-slate-900"
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="h-4 w-4 text-violet-400" />
                        <div>
                          <div className="text-xs font-medium text-white">{title}</div>
                          <div className="text-[11px] text-slate-500">{sub}</div>
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="av-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Recent RAG Queries</h2>
                <button onClick={() => onNavigate('evaluation')} className="text-xs text-cyan-400 hover:underline">
                  View metrics
                </button>
              </div>
              {stats?.recent_queries?.length ? (
                <div className="space-y-2.5">
                  {stats.recent_queries.slice(0, 5).map((q) => (
                    <div key={q.id} className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-medium text-slate-200">{q.query}</p>
                        <StatusBadge status={q.mode} />
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-slate-500">
                        <span>Chunks: {q.retrieved_count}</span>
                        <span>Rel: {Number(q.context_relevance).toFixed(2)}</span>
                        <span>{Number(q.latency_ms).toFixed(0)} ms</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-500">
                  No queries yet. Upload a document and ask your first question in RAG Chat.
                </p>
              )}
            </div>

            <div className="av-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Recent Multi-Agent Runs</h2>
                <button onClick={() => onNavigate('agents')} className="text-xs text-cyan-400 hover:underline">
                  Open workspace
                </button>
              </div>
              {stats?.recent_agent_runs?.length ? (
                <div className="space-y-2.5">
                  {stats.recent_agent_runs.slice(0, 5).map((r) => (
                    <div key={r.task_id} className="rounded-xl border border-slate-800/80 bg-slate-950/50 p-3">
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-medium text-slate-200">{r.task}</p>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="mt-1.5 flex gap-3 text-[11px] text-slate-500">
                        <span className="capitalize">{r.task_type}</span>
                        <span>{Number(r.total_latency_ms).toFixed(0)} ms</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-500">
                  No agent runs yet. Submit a complex research task in the Multi-Agent Workspace.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
