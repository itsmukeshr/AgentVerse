import { useEffect, useRef, useState } from 'react'
import {
  BookOpen,
  Database,
  FileText,
  Loader2,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  deleteDocument,
  extractErrorMessage,
  getDocumentChunks,
  listDocuments,
  loadSampleDocuments,
  searchDocuments,
  uploadDocuments,
} from '../services/api'
import {
  AlertBanner,
  EmptyState,
  LoadingSpinner,
  StatusBadge,
  formatBytes,
} from '../components/ui'

export default function KnowledgeBasePage({ onHealthRefresh }) {
  const fileInputRef = useRef(null)
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [loadingSamples, setLoadingSamples] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [message, setMessage] = useState(null)

  const [chunkSize, setChunkSize] = useState(800)
  const [chunkOverlap, setChunkOverlap] = useState(150)

  // Semantic search state
  const [searchQuery, setSearchQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [searchResults, setSearchResults] = useState(null)

  // Chunk preview modal/drawer
  const [inspectedDoc, setInspectedDoc] = useState(null)
  const [inspectedChunks, setInspectedChunks] = useState([])
  const [loadingChunks, setLoadingChunks] = useState(false)

  const fetchDocs = async () => {
    try {
      const data = await listDocuments()
      setDocs(data)
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDocs()
  }, [])

  const handleFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return
    setUploading(true)
    setMessage(null)
    try {
      const res = await uploadDocuments(Array.from(fileList), Number(chunkSize), Number(chunkOverlap))
      const okCount = res.uploaded?.length || 0
      const failCount = res.failed?.length || 0
      if (failCount > 0) {
        setMessage({
          type: 'warning',
          text: `Indexed ${okCount} document(s). ${failCount} failed: ${res.failed
            .map((f) => `${f.filename} (${f.error})`)
            .join('; ')}`,
        })
      } else {
        setMessage({
          type: 'success',
          text: `Successfully ingested, embedded, and indexed ${okCount} document(s) in ChromaDB.`,
        })
      }
      await fetchDocs()
      onHealthRefresh?.()
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleLoadSamples = async () => {
    setLoadingSamples(true)
    setMessage(null)
    try {
      const res = await loadSampleDocuments()
      const count = res.uploaded?.length || 0
      setMessage({
        type: 'success',
        text:
          count > 0
            ? `Loaded ${count} sample document(s) into ChromaDB for instant testing.`
            : 'All sample documents are already loaded in your Knowledge Base.',
      })
      await fetchDocs()
      onHealthRefresh?.()
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setLoadingSamples(false)
    }
  }

  const handleDelete = async (doc) => {
    try {
      await deleteDocument(doc.id)
      setMessage({ type: 'info', text: `Deleted "${doc.filename}" and removed its vectors from ChromaDB.` })
      if (inspectedDoc?.id === doc.id) {
        setInspectedDoc(null)
        setInspectedChunks([])
      }
      await fetchDocs()
      onHealthRefresh?.()
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    }
  }

  const handleInspect = async (doc) => {
    setInspectedDoc(doc)
    setLoadingChunks(true)
    try {
      const data = await getDocumentChunks(doc.id)
      setInspectedChunks(data.chunks || [])
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setLoadingChunks(false)
    }
  }

  const handleSearch = async (e) => {
    e.preventDefault()
    if (!searchQuery.trim()) return
    setSearching(true)
    try {
      const data = await searchDocuments({
        query: searchQuery.trim(),
        top_k: 5,
        score_threshold: 0.0,
        enable_reranking: true,
      })
      setSearchResults(data)
    } catch (err) {
      setMessage({ type: 'error', text: extractErrorMessage(err) })
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Knowledge Base</h1>
          <p className="text-xs text-slate-400">
            Upload PDF, DOCX, TXT, or MD files to chunk, embed with Sentence Transformers, and index in ChromaDB.
          </p>
        </div>
        <button onClick={handleLoadSamples} disabled={loadingSamples} className="av-btn-secondary">
          {loadingSamples ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4 text-cyan-400" />}
          Load Sample Docs
        </button>
      </div>

      {message && (
        <AlertBanner type={message.type}>{message.text}</AlertBanner>
      )}

      {/* Upload Dropzone */}
      <div className="av-card p-5">
        <div
          onDragOver={(e) => {
            e.preventDefault()
            setDragActive(true)
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragActive(false)
            handleFiles(e.dataTransfer.files)
          }}
          className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
            dragActive
              ? 'border-cyan-400 bg-cyan-500/10'
              : 'border-slate-700/80 bg-slate-950/50 hover:border-violet-500/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.md"
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
            {uploading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Upload className="h-6 w-6" />}
          </div>
          <p className="mt-3 text-sm font-medium text-white">
            {uploading ? 'Processing, chunking & generating embeddings...' : 'Drag & drop documents here'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Supports PDF, DOCX, TXT, and MD (up to 20 MB each)
          </p>
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="av-btn-primary mt-4"
          >
            Select Files
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 md:max-w-md">
          <label className="text-xs text-slate-400">
            Chunk Size (chars)
            <input
              type="number"
              min={100}
              max={4000}
              value={chunkSize}
              onChange={(e) => setChunkSize(e.target.value)}
              className="av-input mt-1"
            />
          </label>
          <label className="text-xs text-slate-400">
            Chunk Overlap (chars)
            <input
              type="number"
              min={0}
              max={1000}
              value={chunkOverlap}
              onChange={(e) => setChunkOverlap(e.target.value)}
              className="av-input mt-1"
            />
          </label>
        </div>
      </div>

      {/* Semantic Search */}
      <div className="av-card p-5">
        <h2 className="text-sm font-semibold text-white">Semantic Knowledge Search</h2>
        <p className="mt-0.5 text-xs text-slate-400">
          Directly test ChromaDB cosine retrieval + lexical reranking across indexed chunks.
        </p>
        <form onSubmit={handleSearch} className="mt-3 flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search concepts, architectures, definitions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="av-input pl-9"
            />
          </div>
          <button type="submit" disabled={searching || !searchQuery.trim()} className="av-btn-primary">
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            Search
          </button>
        </form>

        {searchResults && (
          <div className="mt-4 space-y-2.5">
            <div className="text-xs text-slate-400">
              Found <span className="font-semibold text-white">{searchResults.total_results}</span> matching chunk(s)
            </div>
            {searchResults.results.length === 0 ? (
              <p className="text-xs text-slate-500">No chunks found. Upload documents first.</p>
            ) : (
              searchResults.results.map((r) => (
                <div key={r.chunk_id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-cyan-300">
                      {r.filename} {r.page_number ? `· Page ${r.page_number}` : ''} · Chunk #{r.chunk_index}
                    </span>
                    <span className="rounded-full bg-violet-500/15 px-2 py-0.5 font-mono text-[11px] text-violet-300">
                      score {r.score.toFixed(3)}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">{r.content}</p>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Document List */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-white">Uploaded Documents ({docs.length})</h2>
        {loading ? (
          <LoadingSpinner label="Loading knowledge base..." />
        ) : docs.length === 0 ? (
          <EmptyState
            icon={Database}
            title="Your Knowledge Base is empty"
            description="Upload PDF, DOCX, TXT, or Markdown files above — or click Load Sample Docs to explore AgentVerse immediately."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {docs.map((doc) => (
              <div key={doc.id} className="av-card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-blue-300">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white" title={doc.filename}>
                          {doc.filename}
                        </p>
                        <p className="text-[11px] uppercase text-slate-500">
                          {doc.file_type} · {formatBytes(doc.file_size_bytes)}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={doc.status} />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl border border-slate-800/80 bg-slate-950/50 p-2.5 text-center text-xs">
                    <div>
                      <div className="font-mono font-semibold text-white">{doc.page_count}</div>
                      <div className="text-[10px] text-slate-500">Pages</div>
                    </div>
                    <div>
                      <div className="font-mono font-semibold text-cyan-300">{doc.chunk_count}</div>
                      <div className="text-[10px] text-slate-500">Chunks</div>
                    </div>
                    <div>
                      <div className="font-mono font-semibold text-slate-200">
                        {Math.round(doc.char_count / 1000)}k
                      </div>
                      <div className="text-[10px] text-slate-500">Chars</div>
                    </div>
                  </div>

                  {doc.injection_warnings > 0 && (
                    <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-300">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      {doc.injection_warnings} chunk(s) flagged with potential prompt-injection phrases (isolated).
                    </div>
                  )}
                  {doc.error_message && (
                    <p className="mt-2 text-[11px] text-rose-400">{doc.error_message}</p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-2">
                  <button onClick={() => handleInspect(doc)} className="av-btn-secondary py-1.5 text-xs">
                    Inspect Chunks
                  </button>
                  <button
                    onClick={() => handleDelete(doc)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-rose-400 transition hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Chunk Inspector */}
      {inspectedDoc && (
        <div className="av-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-white">Chunks: {inspectedDoc.filename}</h3>
              <p className="text-xs text-slate-400">
                Chunk size {inspectedDoc.chunk_size} · overlap {inspectedDoc.chunk_overlap}
              </p>
            </div>
            <button onClick={() => setInspectedDoc(null)} className="av-btn-secondary py-1 text-xs">
              Close
            </button>
          </div>
          {loadingChunks ? (
            <LoadingSpinner label="Loading stored chunks..." />
          ) : (
            <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1">
              {inspectedChunks.map((c) => (
                <div key={c.chunk_id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                  <div className="mb-1 flex justify-between text-[11px] text-cyan-400">
                    <span>Chunk #{c.chunk_index} · Page {c.page_number || 1}</span>
                    <span className="font-mono text-slate-500">{c.content.length} chars</span>
                  </div>
                  <p className="whitespace-pre-wrap text-xs text-slate-300">{c.content}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
