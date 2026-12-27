import { useEffect, useState } from 'react'
import { Download, FileBarChart2, Loader2, Plus, Trash2 } from 'lucide-react'
import {
  deleteReport,
  downloadReportPdf,
  extractErrorMessage,
  generateReport,
  listDocuments,
  listReports,
} from '../services/api'
import MarkdownRenderer from '../components/MarkdownRenderer'
import { AlertBanner, EmptyState, LoadingSpinner } from '../components/ui'

export default function ReportsPage() {
  const [reports, setReports] = useState([])
  const [docs, setDocs] = useState([])
  const [selectedDocs, setSelectedDocs] = useState([])
  const [title, setTitle] = useState('')
  const [topic, setTopic] = useState('')
  const [topK, setTopK] = useState(8)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [activeReport, setActiveReport] = useState(null)
  const [error, setError] = useState('')

  const loadAll = async () => {
    try {
      const [rList, dList] = await Promise.all([listReports(), listDocuments()])
      setReports(rList)
      setDocs(dList.filter((d) => d.status === 'ready'))
      if (rList.length > 0 && !activeReport) setActiveReport(rList[0])
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  const toggleDoc = (id) => {
    setSelectedDocs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleGenerate = async (e) => {
    e.preventDefault()
    if (!title.trim() || !topic.trim() || generating) return
    setGenerating(true)
    setError('')
    try {
      const created = await generateReport({
        title: title.trim(),
        topic: topic.trim(),
        document_ids: selectedDocs.length ? selectedDocs : null,
        top_k: Number(topK),
      })
      setTitle('')
      setTopic('')
      setActiveReport(created)
      await loadAll()
    } catch (err) {
      setError(extractErrorMessage(err))
    } finally {
      setGenerating(false)
    }
  }

  const handleDelete = async (id) => {
    try {
      await deleteReport(id)
      if (activeReport?.id === id) setActiveReport(null)
      await loadAll()
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">AI Research Reports</h1>
        <p className="text-xs text-slate-400">
          Generate structured reports grounded in ChromaDB citations and export them directly as PDF.
        </p>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      <form onSubmit={handleGenerate} className="av-card space-y-4 p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="text-xs text-slate-400 md:col-span-2">
            Report Title
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Enterprise RAG & Multi-Agent Architecture Brief"
              className="av-input mt-1"
            />
          </label>
          <label className="text-xs text-slate-400">
            Top-K Sources
            <input
              type="number"
              min={2}
              max={20}
              value={topK}
              onChange={(e) => setTopK(e.target.value)}
              className="av-input mt-1"
            />
          </label>
        </div>

        <label className="block text-xs text-slate-400">
          Research Topic / Scope
          <textarea
            rows={2}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Describe what the report should investigate, synthesize, and conclude..."
            className="av-input mt-1 resize-none"
          />
        </label>

        {docs.length > 0 && (
          <div>
            <p className="mb-1.5 text-[11px] text-slate-500">
              Filter source documents ({selectedDocs.length === 0 ? 'all documents' : `${selectedDocs.length} selected`}):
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

        <button
          type="submit"
          disabled={generating || title.trim().length < 3 || topic.trim().length < 3}
          className="av-btn-primary"
        >
          {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {generating ? 'Generating report & PDF...' : 'Generate Report'}
        </button>
      </form>

      {loading ? (
        <LoadingSpinner label="Loading reports..." />
      ) : reports.length === 0 ? (
        <EmptyState
          icon={FileBarChart2}
          title="No reports generated yet"
          description="Fill out the form above to generate your first citation-backed PDF research report."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-2.5">
            {reports.map((r) => (
              <div
                key={r.id}
                onClick={() => setActiveReport(r)}
                className={`av-card cursor-pointer p-4 transition ${
                  activeReport?.id === r.id ? 'border-violet-500/60 bg-violet-500/10' : 'hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-white">{r.title}</h3>
                    <p className="mt-1 truncate text-[11px] text-slate-400">{r.topic}</p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      {new Date(r.created_at).toLocaleString()} · {r.citations?.length || 0} sources
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      handleDelete(r.id)
                    }}
                    className="text-slate-500 hover:text-rose-400"
                    title="Delete report"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-2">
            {activeReport && (
              <div className="av-card p-6">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-white">{activeReport.title}</h2>
                    <p className="mt-0.5 text-xs text-slate-400">{activeReport.topic}</p>
                  </div>
                  {activeReport.pdf_available && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadReportPdf(activeReport.id, activeReport.title).catch((err) =>
                          setError(extractErrorMessage(err))
                        )
                      }
                      className="av-btn-primary py-2 text-xs"
                    >
                      <Download className="h-4 w-4" /> Export PDF
                    </button>
                  )}
                </div>

                <MarkdownRenderer content={activeReport.content_markdown} />

                {activeReport.citations?.length > 0 && (
                  <div className="mt-5 border-t border-slate-800 pt-4">
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      References
                    </h3>
                    <div className="space-y-1.5">
                      {activeReport.citations.map((c) => (
                        <div key={c.source_number} className="text-[11px] text-slate-400">
                          <span className="font-semibold text-cyan-300">[Source {c.source_number}]</span>{' '}
                          {c.filename}
                          {c.page_number ? `, Page ${c.page_number}` : ''} — score{' '}
                          {Number(c.score).toFixed(2)}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
