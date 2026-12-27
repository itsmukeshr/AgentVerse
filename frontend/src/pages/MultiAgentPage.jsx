import { useEffect, useState } from 'react'
import { Bot, ChevronDown, ChevronUp, Loader2, Play, ShieldCheck } from 'lucide-react'
import { extractErrorMessage, listAgentHistory, listDocuments, runAgents } from '../services/api'
import MarkdownRenderer from '../components/MarkdownRenderer'
import WorkflowGraph from '../components/WorkflowGraph'
import { AlertBanner, StatusBadge } from '../components/ui'

export default function MultiAgentPage() {
  const [task, setTask] = useState('')
  const [docs, setDocs] = useState([])
  const [selectedDocs, setSelectedDocs] = useState([])
  const [includeReport, setIncludeReport] = useState(true)
  const [allowGeneral, setAllowGeneral] = useState(false)
  const [topK, setTopK] = useState(6)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [openStepIdx, setOpenStepIdx] = useState(null)

  const loadData = async () => {
    try {
      const [d, h] = await Promise.all([listDocuments(), listAgentHistory()])
      setDocs(d.filter((x) => x.status === 'ready'))
      setHistory(h)
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const toggleDoc = (id) => {
    setSelectedDocs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleRun = async (e) => {
    e.preventDefault()
    if (!task.trim() || running) return
    setRunning(true)
    setError('')
    setOpenStepIdx(null)
    try {
      const res = await runAgents({
        task: task.trim(),
        document_ids: selectedDocs.length ? selectedDocs : null,
        top_k: Number(topK),
        include_report: includeReport,
        allow_general_knowledge: allowGeneral,
      })
      setResult(res)
      await loadData()
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Multi-Agent Workspace</h1>
        <p className="text-xs text-slate-400">
          Submit complex research tasks orchestrated through a real LangGraph StateGraph across 6 specialized agents.
        </p>
      </div>

      <WorkflowGraph
        route={result?.route || []}
        steps={result?.steps || []}
        running={running}
      />

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      <form onSubmit={handleRun} className="av-card space-y-4 p-5">
        <div>
          <label className="text-xs font-medium text-slate-300">Research Task / Objective</label>
          <textarea
            rows={3}
            value={task}
            onChange={(e) => setTask(e.target.value)}
            placeholder="e.g., Compare single-agent RAG vs multi-agent LangGraph RAG, analyze security risks like prompt injection, and produce a verified research brief."
            className="av-input mt-1.5 resize-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={includeReport}
              onChange={(e) => setIncludeReport(e.target.checked)}
              className="accent-cyan-500"
            />
            Generate Executive Report (Report Agent)
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={allowGeneral}
              onChange={(e) => setAllowGeneral(e.target.checked)}
              className="accent-violet-500"
            />
            Allow general knowledge fallback
          </label>
          <label className="flex items-center gap-2">
            <span>Top-K:</span>
            <input
              type="number"
              min={1}
              max={20}
              value={topK}
              onChange={(e) => setTopK(e.target.value)}
              className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-center text-xs text-white"
            />
          </label>
        </div>

        {docs.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] text-slate-500">
              Optional document scope ({selectedDocs.length === 0 ? 'all documents' : `${selectedDocs.length} selected`}):
            </p>
            <div className="flex flex-wrap gap-2">
              {docs.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => toggleDoc(d.id)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] transition ${
                    selectedDocs.includes(d.id)
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {d.filename}
                </button>
              ))}
            </div>
          </div>
        )}

        <button type="submit" disabled={running || task.trim().length < 3} className="av-btn-primary">
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          {running ? 'Running LangGraph Agents...' : 'Execute Multi-Agent Workflow'}
        </button>
      </form>

      {result && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Main Combined Output */}
          <div className="space-y-4 lg:col-span-2">
            <div className="av-card p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">Final Synthesized Answer</h2>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={result.status} />
                  {result.verification && <StatusBadge status={result.verification.verdict} />}
                  <span className="font-mono text-[11px] text-slate-500">
                    {Number(result.total_latency_ms).toFixed(0)} ms
                  </span>
                </div>
              </div>
              <MarkdownRenderer content={result.final_answer} />

              {result.citations?.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3">
                  {result.citations.map((c) => (
                    <span
                      key={c.source_number}
                      className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300"
                    >
                      [Source {c.source_number}] {c.filename}
                      {c.page_number ? ` p.${c.page_number}` : ''} ({Number(c.score).toFixed(2)})
                    </span>
                  ))}
                </div>
              )}
            </div>

            {result.verification && (
              <div className="av-card p-5">
                <div className="mb-2 flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-sm font-semibold text-white">Verification Audit</h3>
                </div>
                <div className="grid grid-cols-3 gap-3 text-center text-xs">
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                    <div className="font-semibold text-white capitalize">
                      {result.verification.verdict.replaceAll('_', ' ')}
                    </div>
                    <div className="text-[10px] text-slate-500">Verdict</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                    <div className="font-mono font-semibold text-cyan-300">
                      {Number(result.verification.confidence).toFixed(2)}
                    </div>
                    <div className="text-[10px] text-slate-500">Confidence</div>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-2.5">
                    <div className="font-mono font-semibold text-violet-300">
                      {result.verification.retries_used}
                    </div>
                    <div className="text-[10px] text-slate-500">Retries Used</div>
                  </div>
                </div>
                {result.verification.feedback && (
                  <p className="mt-3 text-xs text-slate-300">{result.verification.feedback}</p>
                )}
              </div>
            )}

            {result.report_markdown && (
              <div className="av-card p-5">
                <h3 className="mb-2 text-sm font-semibold text-white">Report Agent Output</h3>
                <MarkdownRenderer content={result.report_markdown} />
              </div>
            )}
          </div>

          {/* Right: Per-Agent Activity Log */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Agent Execution Trace ({result.steps?.length || 0})
            </h3>
            {result.steps?.map((s, idx) => (
              <div key={`${s.agent}-${idx}`} className="av-card p-3.5">
                <button
                  onClick={() => setOpenStepIdx(openStepIdx === idx ? null : idx)}
                  className="flex w-full items-start justify-between gap-2 text-left"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white">{s.agent}</span>
                      <StatusBadge status={s.status} />
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400">{s.summary}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-cyan-400">
                      {Number(s.latency_ms).toFixed(0)} ms
                    </p>
                  </div>
                  {openStepIdx === idx ? (
                    <ChevronUp className="h-4 w-4 text-slate-500" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-500" />
                  )}
                </button>
                {s.error && <p className="mt-2 text-[11px] text-amber-300">{s.error}</p>}
                {openStepIdx === idx && (
                  <div className="mt-3 max-h-64 overflow-y-auto border-t border-slate-800 pt-2.5">
                    <MarkdownRenderer content={s.output} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <div className="av-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Previous Runs</h3>
          <div className="space-y-2">
            {history.slice(0, 6).map((h) => (
              <button
                key={h.task_id}
                onClick={() => setResult(h)}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/50 px-3.5 py-2.5 text-left transition hover:border-violet-500/40"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-slate-200">{h.task}</p>
                  <p className="text-[11px] text-slate-500">
                    {h.task_type} · {h.route?.join(' → ')}
                  </p>
                </div>
                <StatusBadge status={h.status} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
