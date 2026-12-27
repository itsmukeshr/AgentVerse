import { useEffect, useState } from 'react'
import {
  Activity,
  ArrowRight,
  Bot,
  ChevronRight,
  Database,
  FileBarChart2,
  Layers,
  MessageSquareText,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { extractErrorMessage, getDashboardStats } from '../services/api'
import { AgentVerseMark } from '../components/AgentVerseLogo'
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
      {/* Flagship Hero Banner */}
      <div className="av-card av-grid-bg relative overflow-hidden border-slate-700/70 p-6 md:p-9">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-violet-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-10 h-72 w-72 rounded-full bg-cyan-500/18 blur-3xl" />
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-400/60 to-transparent" />

        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              RAG-Powered · LangGraph Multi-Agent Platform
            </span>
            <h1 className="av-gradient-text text-3xl font-extrabold tracking-tight md:text-4xl">
              Autonomous Intelligence,
              <br />
              Grounded in Your Knowledge.
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Ingest PDF, DOCX, and TXT files into ChromaDB, embed with Hugging Face Sentence Transformers,
              orchestrate six specialized LangGraph agents, verify every claim against source citations,
              and export executive PDF reports.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button onClick={() => onNavigate('knowledge')} className="av-btn-primary px-5 py-2.5">
                <Upload className="h-4 w-4" /> Upload Documents
              </button>
              <button onClick={() => onNavigate('chat')} className="av-btn-secondary px-5 py-2.5">
                <MessageSquareText className="h-4 w-4 text-cyan-300" /> Open RAG Chat
              </button>
              <button onClick={() => onNavigate('agents')} className="av-btn-secondary px-4 py-2.5">
                <Bot className="h-4 w-4 text-violet-300" /> Multi-Agent Studio
              </button>
            </div>
          </div>

          {/* Glowing Brand Centerpiece */}
          <div className="hidden shrink-0 lg:flex lg:flex-col lg:items-center lg:gap-3">
            <div className="relative">
              <div className="pointer-events-none absolute -inset-6 rounded-full bg-gradient-to-tr from-violet-600/35 via-blue-500/20 to-cyan-400/30 blur-2xl" />
              <AgentVerseMark size={126} animated className="relative drop-shadow-[0_12px_32px_rgba(6,182,212,0.28)]" />
            </div>
            <div className="flex items-center gap-2 rounded-full border border-slate-700/80 bg-slate-950/80 px-3 py-1 font-mono text-[10px] text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
              6 Agents · ChromaDB · Gemini
            </div>
          </div>
        </div>
      </div>

      {!health?.gemini_configured && (
        <AlertBanner type="warning" title="Gemini API Key Not Configured">
          Document ingestion, Sentence Transformers embeddings, ChromaDB vector search, and retrieval-only
          inspection are fully active. Add{' '}
          <code className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px] text-amber-200">
            GEMINI_API_KEY
          </code>{' '}
          in <code className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px]">backend/.env</code>{' '}
          and restart the backend to enable Gemini-synthesized answers, multi-agent reasoning, and claim verification.
        </AlertBanner>
      )}

      {error && (
        <AlertBanner type="error" title="Dashboard Error">
          {error}
        </AlertBanner>
      )}

      {loading ? (
        <LoadingSpinner label="Loading workspace metrics..." />
      ) : (
        <>
          {/* KPI Grid */}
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
              subtitle={`Avg relevance ${(stats?.avg_context_relevance ?? 0).toFixed(2)}`}
              accent="cyan"
            />
            <StatCard
              icon={Bot}
              label="Multi-Agent Runs"
              value={stats?.total_agent_runs ?? 0}
              subtitle={`${stats?.total_reports ?? 0} PDF reports generated`}
              accent="emerald"
            />
          </div>

          {/* Pipeline Overview + Quick Actions */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="av-card p-6 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-white">End-to-End RAG Architecture</h2>
                  <p className="text-[11px] text-slate-400">
                    Every agent queries the same verified vector knowledge base
                  </p>
                </div>
                <StatusBadge status={health?.chromadb_status || 'unknown'} />
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  ['01', 'Ingest', 'PDF / DOCX / TXT / MD', 'Validated & cleaned', 'text-violet-300 border-violet-500/25'],
                  ['02', 'Chunk', 'Recursive Splitter', 'Overlap + safety scan', 'text-indigo-300 border-indigo-500/25'],
                  ['03', 'Embed', 'Sentence Transformers', 'all-MiniLM-L6-v2', 'text-blue-300 border-blue-500/25'],
                  ['04', 'Index', 'ChromaDB Persistent', 'Cosine vector space', 'text-cyan-300 border-cyan-500/25'],
                  ['05', 'Orchestrate', 'LangGraph StateGraph', '6 specialized agents', 'text-teal-300 border-teal-500/25'],
                  ['06', 'Verify', 'Citation Auditor', 'Bounded retry loop', 'text-emerald-300 border-emerald-500/25'],
                ].map(([num, step, tech, desc, accent]) => (
                  <div
                    key={num}
                    className={`rounded-2xl border bg-[#070b16]/80 p-3.5 transition duration-200 hover:-translate-y-0.5 hover:bg-slate-900/80 ${accent}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-semibold opacity-80">{num}</span>
                      <ChevronRight className="h-3.5 w-3.5 opacity-40" />
                    </div>
                    <div className="mt-1.5 text-xs font-bold text-white">{step}</div>
                    <div className="mt-0.5 text-[11px] font-medium opacity-90">{tech}</div>
                    <div className="mt-1 text-[10.5px] text-slate-500">{desc}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="av-card flex flex-col justify-between p-6">
              <div>
                <h2 className="text-sm font-semibold text-white">Launch Workflows</h2>
                <p className="text-[11px] text-slate-400">Jump straight into an AI studio</p>
                <div className="mt-4 space-y-2.5">
                  {[
                    ['agents', Bot, 'Multi-Agent Research', 'Router → Research → Verify', 'text-violet-300 bg-violet-500/15 border-violet-500/25'],
                    ['analysis', Activity, 'Document Analysis', 'Summaries, topics & Q&A', 'text-cyan-300 bg-cyan-500/15 border-cyan-500/25'],
                    ['reports', FileBarChart2, 'PDF Report Studio', 'Executive brief + citations', 'text-blue-300 bg-blue-500/15 border-blue-500/25'],
                    ['evaluation', ShieldCheck, 'Evaluation Metrics', 'Relevance & faithfulness', 'text-emerald-300 bg-emerald-500/15 border-emerald-500/25'],
                  ].map(([page, Icon, title, sub, cls]) => (
                    <button
                      key={page}
                      onClick={() => onNavigate(page)}
                      className="group flex w-full items-center justify-between rounded-2xl border border-slate-800/90 bg-[#070b16]/75 p-3 text-left transition hover:border-violet-500/40 hover:bg-slate-900/80"
                    >
                      <div className="flex items-center gap-3">
                        <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${cls}`}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-white">{title}</div>
                          <div className="text-[11px] text-slate-400">{sub}</div>
                        </div>
                      </div>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-cyan-300" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Activity */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="av-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Recent RAG Queries</h2>
                <button
                  onClick={() => onNavigate('evaluation')}
                  className="text-xs font-medium text-cyan-400 transition hover:text-cyan-300 hover:underline"
                >
                  View all metrics
                </button>
              </div>
              {stats?.recent_queries?.length ? (
                <div className="space-y-2.5">
                  {stats.recent_queries.slice(0, 5).map((q) => (
                    <div
                      key={q.id}
                      className="rounded-xl border border-slate-800/80 bg-[#070b16]/70 p-3.5 transition hover:border-slate-700"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-medium text-slate-100">{q.query}</p>
                        <StatusBadge status={q.mode} />
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 font-mono text-[10.5px] text-slate-400">
                        <span>{q.retrieved_count} chunks</span>
                        <span className="text-cyan-300/90">rel {Number(q.context_relevance).toFixed(2)}</span>
                        <span>{Number(q.latency_ms).toFixed(0)} ms</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-800 bg-[#070b16]/40 px-4 py-8 text-center text-xs text-slate-500">
                  No queries yet. Upload a document and ask your first question in RAG Chat.
                </div>
              )}
            </div>

            <div className="av-card p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Recent Multi-Agent Runs</h2>
                <button
                  onClick={() => onNavigate('agents')}
                  className="text-xs font-medium text-cyan-400 transition hover:text-cyan-300 hover:underline"
                >
                  Open studio
                </button>
              </div>
              {stats?.recent_agent_runs?.length ? (
                <div className="space-y-2.5">
                  {stats.recent_agent_runs.slice(0, 5).map((r) => (
                    <div
                      key={r.task_id}
                      className="rounded-xl border border-slate-800/80 bg-[#070b16]/70 p-3.5 transition hover:border-slate-700"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="truncate text-xs font-medium text-slate-100">{r.task}</p>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="mt-2 flex gap-3 font-mono text-[10.5px] text-slate-400">
                        <span className="capitalize text-violet-300/90">{r.task_type}</span>
                        <span>{Number(r.total_latency_ms).toFixed(0)} ms</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-800 bg-[#070b16]/40 px-4 py-8 text-center text-xs text-slate-500">
                  No agent runs yet. Submit a complex research task in Multi-Agent Studio.
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
