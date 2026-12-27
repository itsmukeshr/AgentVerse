import { useEffect, useState } from 'react'
import { FileSearch, GitCompare, Loader2, Sparkles } from 'lucide-react'
import {
  compareDocuments,
  extractErrorMessage,
  listDocuments,
  summarizeDocument,
} from '../services/api'
import MarkdownRenderer from '../components/MarkdownRenderer'
import { AlertBanner, EmptyState } from '../components/ui'

export default function DocumentAnalysisPage() {
  const [docs, setDocs] = useState([])
  const [tab, setTab] = useState('single')
  const [selectedDocId, setSelectedDocId] = useState('')
  const [mode, setMode] = useState('summary')
  const [numItems, setNumItems] = useState(6)

  const [compareIds, setCompareIds] = useState([])
  const [focus, setFocus] = useState('')

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [output, setOutput] = useState(null)

  useEffect(() => {
    listDocuments()
      .then((list) => {
        const ready = list.filter((d) => d.status === 'ready')
        setDocs(ready)
        if (ready.length > 0) setSelectedDocId(ready[0].id)
      })
      .catch((err) => setError(extractErrorMessage(err)))
  }, [])

  const toggleCompare = (id) => {
    setCompareIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleAnalyze = async (e) => {
    e.preventDefault()
    if (!selectedDocId) return
    setLoading(true)
    setError('')
    try {
      const res = await summarizeDocument({
        document_id: selectedDocId,
        mode,
        num_items: Number(numItems),
      })
      setOutput(res)
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const handleCompare = async (e) => {
    e.preventDefault()
    if (compareIds.length < 2) {
      setError('Select at least 2 documents to compare.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await compareDocuments({
        document_ids: compareIds,
        focus: focus.trim() || null,
      })
      setOutput(res)
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Intelligent Document Analysis</h1>
          <p className="text-xs text-slate-400">
            Summarize documents, extract key points & topics, generate Q&A sets, or compare multiple sources.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950 p-1">
          <button
            onClick={() => {
              setTab('single')
              setError('')
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === 'single' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Single Document
          </button>
          <button
            onClick={() => {
              setTab('compare')
              setError('')
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              tab === 'compare' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Compare Docs
          </button>
        </div>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {docs.length === 0 ? (
        <EmptyState
          icon={FileSearch}
          title="No ready documents to analyze"
          description="Upload documents or load the sample documents in the Knowledge Base first."
        />
      ) : tab === 'single' ? (
        <form onSubmit={handleAnalyze} className="av-card space-y-4 p-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="text-xs text-slate-400">
              Document
              <select
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="av-input mt-1"
              >
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.filename}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs text-slate-400">
              Analysis Mode
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value)}
                className="av-input mt-1"
              >
                <option value="summary">Executive Summary</option>
                <option value="key_points">Extract Key Points</option>
                <option value="topics">Identify Key Topics</option>
                <option value="qa_set">Generate Q&A Study Set</option>
              </select>
            </label>
            <label className="text-xs text-slate-400">
              Items Count (points / topics / Q&A)
              <input
                type="number"
                min={2}
                max={20}
                value={numItems}
                onChange={(e) => setNumItems(e.target.value)}
                className="av-input mt-1"
              />
            </label>
          </div>
          <button type="submit" disabled={loading || !selectedDocId} className="av-btn-primary">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Analyzing document...' : 'Run Analysis'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleCompare} className="av-card space-y-4 p-5">
          <div>
            <p className="mb-2 text-xs text-slate-400">
              Select 2 or more documents to compare ({compareIds.length} selected):
            </p>
            <div className="flex flex-wrap gap-2">
              {docs.map((d) => (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => toggleCompare(d.id)}
                  className={`rounded-xl border px-3 py-1.5 text-xs transition ${
                    compareIds.includes(d.id)
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {d.filename}
                </button>
              ))}
            </div>
          </div>
          <label className="block text-xs text-slate-400">
            Optional Comparison Focus
            <input
              type="text"
              value={focus}
              onChange={(e) => setFocus(e.target.value)}
              placeholder="e.g., Security guarantees, trade-offs, latency, architecture"
              className="av-input mt-1"
            />
          </label>
          <button type="submit" disabled={loading || compareIds.length < 2} className="av-btn-primary">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
            {loading ? 'Comparing documents...' : 'Compare Selected Documents'}
          </button>
        </form>
      )}

      {output && (
        <div className="av-card p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold capitalize text-white">
              {output.mode.replaceAll('_', ' ')} Result
            </h2>
            {output.warning && (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] text-amber-300">
                Retrieval-only preview
              </span>
            )}
          </div>
          <MarkdownRenderer content={output.result_markdown} />
          {output.citations?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-800 pt-3">
              {output.citations.map((c) => (
                <span
                  key={c.source_number}
                  className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300"
                >
                  [Source {c.source_number}] {c.filename}
                  {c.page_number ? ` p.${c.page_number}` : ''}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
