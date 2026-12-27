import { useEffect, useState } from 'react'
import { KeyRound, Loader2, Save, Server } from 'lucide-react'
import { extractErrorMessage, getHealth, getSettings, updateSettings } from '../services/api'
import { AlertBanner, LoadingSpinner, StatusBadge } from '../components/ui'

export default function SettingsPage({ onHealthRefresh }) {
  const [form, setForm] = useState(null)
  const [health, setHealth] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    Promise.all([getSettings(), getHealth()])
      .then(([s, h]) => {
        setForm(s)
        setHealth(h)
      })
      .catch((err) => setMessage({ type: 'error', text: extractErrorMessage(err) }))
      .finally(() => setLoading(false))
  }, [])

  const handleSave = async (e) => {
    e.preventDefault()
    setSaving(true)
    setMessage(null)
    try {
      const updated = await updateSettings({
        default_chunk_size: Number(form.default_chunk_size),
        default_chunk_overlap: Number(form.default_chunk_overlap),
        default_top_k: Number(form.default_top_k),
        default_score_threshold: Number(form.default_score_threshold),
        enable_reranking: Boolean(form.enable_reranking),
        agent_max_retries: Number(form.agent_max_retries),
      })
      setForm(updated)
      setMessage({ type: 'success', text: 'Runtime RAG & Multi-Agent defaults saved to SQLite.' })
      onHealthRefresh?.()
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingSpinner label="Loading settings..." />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Settings & Diagnostics</h1>
        <p className="text-xs text-slate-400">
          Configure default RAG parameters and inspect backend health. API keys remain strictly server-side.
        </p>
      </div>

      {message && <AlertBanner type={message.type}>{message.text}</AlertBanner>}

      {/* System Diagnostics */}
      <div className="av-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Server className="h-4 w-4 text-cyan-400" />
          <h2 className="text-sm font-semibold text-white">Backend Health</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-500">API Status</div>
            <div className="mt-1"><StatusBadge status={health?.status === 'ok' ? 'connected' : 'error'} label={health?.status} /></div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-500">ChromaDB</div>
            <div className="mt-1 flex items-center gap-2">
              <StatusBadge status={health?.chromadb_status} />
              <span className="font-mono text-slate-300">{health?.chromadb_chunks} chunks</span>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-500">SQLite</div>
            <div className="mt-1"><StatusBadge status={health?.sqlite_status} /></div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <div className="text-slate-500">Gemini API Key</div>
            <div className="mt-1 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-violet-400" />
              <span className={health?.gemini_configured ? 'text-emerald-400' : 'text-amber-400'}>
                {health?.gemini_configured ? 'Configured (hidden)' : 'Not set in .env'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Model Info */}
      {form && (
        <div className="av-card p-5">
          <h2 className="mb-3 text-sm font-semibold text-white">Active Models & Storage</h2>
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-slate-500">LLM Model</div>
              <div className="mt-1 font-mono text-cyan-300">{form.gemini_model}</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-slate-500">Embedding Model</div>
              <div className="mt-1 truncate font-mono text-violet-300" title={form.embedding_model}>
                {form.embedding_model}
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="text-slate-500">Chroma Collection</div>
              <div className="mt-1 font-mono text-slate-200">{form.chroma_collection_name}</div>
            </div>
          </div>
        </div>
      )}

      {/* Editable Defaults */}
      {form && (
        <form onSubmit={handleSave} className="av-card space-y-4 p-5">
          <h2 className="text-sm font-semibold text-white">RAG & Agent Defaults</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs text-slate-400">
              Default Chunk Size (chars)
              <input
                type="number"
                min={100}
                max={4000}
                value={form.default_chunk_size}
                onChange={(e) => setForm({ ...form, default_chunk_size: e.target.value })}
                className="av-input mt-1"
              />
            </label>
            <label className="text-xs text-slate-400">
              Default Chunk Overlap (chars)
              <input
                type="number"
                min={0}
                max={1000}
                value={form.default_chunk_overlap}
                onChange={(e) => setForm({ ...form, default_chunk_overlap: e.target.value })}
                className="av-input mt-1"
              />
            </label>
            <label className="text-xs text-slate-400">
              Default Top-K Retrieval
              <input
                type="number"
                min={1}
                max={20}
                value={form.default_top_k}
                onChange={(e) => setForm({ ...form, default_top_k: e.target.value })}
                className="av-input mt-1"
              />
            </label>
            <label className="text-xs text-slate-400">
              Minimum Score Threshold (0–1)
              <input
                type="number"
                step={0.05}
                min={0}
                max={1}
                value={form.default_score_threshold}
                onChange={(e) => setForm({ ...form, default_score_threshold: e.target.value })}
                className="av-input mt-1"
              />
            </label>
            <label className="text-xs text-slate-400">
              Verification Max Retries
              <input
                type="number"
                min={0}
                max={5}
                value={form.agent_max_retries}
                onChange={(e) => setForm({ ...form, agent_max_retries: e.target.value })}
                className="av-input mt-1"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 self-end pb-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={Boolean(form.enable_reranking)}
                onChange={(e) => setForm({ ...form, enable_reranking: e.target.checked })}
                className="accent-cyan-500"
              />
              Enable Hybrid Reranking by default
            </label>
          </div>
          <button type="submit" disabled={saving} className="av-btn-primary">
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save Defaults
          </button>
        </form>
      )}
    </div>
  )
}
