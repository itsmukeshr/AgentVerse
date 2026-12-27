import { useEffect, useState } from 'react'
import { BarChart3, CheckCircle2, Clock, Layers, ThumbsUp } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { extractErrorMessage, getDashboardStats } from '../services/api'
import { AlertBanner, LoadingSpinner, StatCard, StatusBadge } from '../components/ui'

const PIE_COLORS = ['#8b5cf6', '#06b6d4', '#f59e0b', '#10b981', '#f43f5e']

export default function EvaluationPage() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    getDashboardStats()
      .then(setStats)
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <LoadingSpinner label="Computing evaluation metrics..." />
  if (error) return <AlertBanner type="error">{error}</AlertBanner>

  const modeData = Object.entries(stats?.query_mode_breakdown || {}).map(([name, value]) => ({
    name: name.replaceAll('_', ' '),
    value,
  }))
  const dailyData = stats?.daily_activity || []
  const totalFeedback = (stats?.feedback_up || 0) + (stats?.feedback_down || 0)
  const approvalRate = totalFeedback > 0 ? Math.round((stats.feedback_up / totalFeedback) * 100) : 0

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Evaluation Dashboard</h1>
        <p className="text-xs text-slate-400">
          Track RAG retrieval relevance, answer faithfulness, latency, user feedback, and corpus growth.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Layers}
          label="Docs / Chunks"
          value={`${stats.documents_count} / ${stats.total_chunks}`}
          subtitle="Indexed in ChromaDB"
          accent="violet"
        />
        <StatCard
          icon={BarChart3}
          label="Avg Context Relevance"
          value={Number(stats.avg_context_relevance).toFixed(3)}
          subtitle="Top-K similarity average"
          accent="cyan"
        />
        <StatCard
          icon={CheckCircle2}
          label="Avg Faithfulness"
          value={Number(stats.avg_answer_faithfulness).toFixed(3)}
          subtitle="Lexical & citation grounding"
          accent="emerald"
        />
        <StatCard
          icon={ThumbsUp}
          label="Feedback Approval"
          value={totalFeedback ? `${approvalRate}%` : '—'}
          subtitle={`${stats.feedback_up} up · ${stats.feedback_down} down`}
          accent="blue"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="av-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Daily Query Volume</h2>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Clock className="h-3.5 w-3.5" /> Avg latency: {Number(stats.avg_latency_ms).toFixed(0)} ms
            </span>
          </div>
          {dailyData.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              Run queries in RAG Chat to populate activity charts.
            </p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="day" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0e1320', borderColor: '#334155', fontSize: 12 }}
                  />
                  <Bar dataKey="queries" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="av-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">Response Mode Breakdown</h2>
          {modeData.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">
              No query records logged yet.
            </p>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={modeData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {modeData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0e1320', borderColor: '#334155', fontSize: 12 }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Query Logs Table */}
      <div className="av-card overflow-hidden">
        <div className="border-b border-slate-800 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">Recent Evaluation Log</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Query</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Chunks</th>
                <th className="px-4 py-3">Relevance</th>
                <th className="px-4 py-3">Faithfulness</th>
                <th className="px-4 py-3">Latency</th>
                <th className="px-4 py-3">Feedback</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {stats.recent_queries?.length ? (
                stats.recent_queries.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-900/40">
                    <td className="max-w-xs truncate px-4 py-3 text-slate-200">{q.query}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={q.mode} />
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-300">{q.retrieved_count}</td>
                    <td className="px-4 py-3 font-mono text-cyan-300">
                      {Number(q.context_relevance).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-300">
                      {Number(q.answer_faithfulness).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-400">
                      {Number(q.latency_ms).toFixed(0)} ms
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-300">{q.feedback || '—'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-500">
                    No queries evaluated yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
