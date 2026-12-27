import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Loader2,
  MessageSquarePlus,
  Send,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from 'lucide-react'
import {
  deleteConversation,
  extractErrorMessage,
  getConversation,
  listConversations,
  listDocuments,
  runRagQuery,
  submitFeedback,
} from '../services/api'
import MarkdownRenderer from '../components/MarkdownRenderer'
import { AlertBanner, StatusBadge } from '../components/ui'

export default function RagChatPage() {
  const endRef = useRef(null)
  const [docs, setDocs] = useState([])
  const [selectedDocIds, setSelectedDocIds] = useState([])
  const [conversations, setConversations] = useState([])
  const [activeConvId, setActiveConvId] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [allowGeneral, setAllowGeneral] = useState(false)
  const [enableReranking, setEnableReranking] = useState(true)
  const [topK, setTopK] = useState(5)
  const [activeChunks, setActiveChunks] = useState([])
  const [expandedCtxMsg, setExpandedCtxMsg] = useState(null)
  const [feedbackMap, setFeedbackMap] = useState({})

  const loadSidebar = async () => {
    try {
      const [docList, convList] = await Promise.all([listDocuments(), listConversations()])
      setDocs(docList.filter((d) => d.status === 'ready'))
      setConversations(convList)
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  useEffect(() => {
    loadSidebar()
  }, [])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const openConversation = async (id) => {
    try {
      const detail = await getConversation(id)
      setActiveConvId(id)
      setMessages(detail.messages || [])
      const lastAssistant = [...(detail.messages || [])].reverse().find((m) => m.role === 'assistant')
      setActiveChunks(lastAssistant?.retrieved_chunks || [])
      setError('')
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  const startNewChat = () => {
    setActiveConvId(null)
    setMessages([])
    setActiveChunks([])
    setError('')
  }

  const handleDeleteConv = async (id, e) => {
    e.stopPropagation()
    try {
      await deleteConversation(id)
      if (activeConvId === id) startNewChat()
      await loadSidebar()
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  const toggleDocFilter = (id) => {
    setSelectedDocIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  const handleSend = async (e) => {
    e.preventDefault()
    const query = input.trim()
    if (!query || sending) return
    setInput('')
    setError('')
    setSending(true)

    const tempUser = { id: `tmp-${Date.now()}`, role: 'user', content: query }
    setMessages((prev) => [...prev, tempUser])

    try {
      const res = await runRagQuery({
        query,
        conversation_id: activeConvId,
        document_ids: selectedDocIds.length ? selectedDocIds : null,
        top_k: Number(topK),
        enable_reranking: enableReranking,
        allow_general_knowledge: allowGeneral,
      })
      setActiveConvId(res.conversation_id)
      setActiveChunks(res.retrieved_chunks || [])
      const assistantMsg = {
        id: res.query_id,
        role: 'assistant',
        content: res.answer,
        query_id: res.query_id,
        mode: res.mode,
        citations: res.citations || [],
        retrieved_chunks: res.retrieved_chunks || [],
        context_relevance: res.context_relevance,
        answer_faithfulness: res.answer_faithfulness,
        latency_ms: res.latency_ms,
        warning: res.warning,
      }
      setMessages((prev) => [...prev, assistantMsg])
      await loadSidebar()
    } catch (err) {
      setError(extractErrorMessage(err))
      setMessages((prev) => prev.filter((m) => m.id !== tempUser.id))
    } finally {
      setSending(false)
    }
  }

  const handleFeedback = async (queryId, rating) => {
    if (!queryId) return
    try {
      await submitFeedback({ query_id: queryId, rating })
      setFeedbackMap((prev) => ({ ...prev, [queryId]: rating }))
    } catch (err) {
      setError(extractErrorMessage(err))
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left: Conversations & Doc Filter */}
      <div className="space-y-4 xl:col-span-3">
        <div className="av-card p-4">
          <button onClick={startNewChat} className="av-btn-primary w-full">
            <MessageSquarePlus className="h-4 w-4" /> New Chat
          </button>
          <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
            History
          </h3>
          <div className="mt-2 max-h-52 space-y-1 overflow-y-auto">
            {conversations.length === 0 ? (
              <p className="py-3 text-xs text-slate-500">No conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  onClick={() => openConversation(c.id)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                    activeConvId === c.id
                      ? 'bg-violet-500/20 text-white'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <span className="truncate">{c.title}</span>
                  <button
                    onClick={(e) => handleDeleteConv(c.id, e)}
                    className="shrink-0 text-slate-500 hover:text-rose-400"
                    title="Delete conversation"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="av-card p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Document Filter
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {selectedDocIds.length === 0 ? 'Searching all documents' : `${selectedDocIds.length} selected`}
          </p>
          <div className="mt-2 max-h-48 space-y-1.5 overflow-y-auto">
            {docs.length === 0 ? (
              <p className="text-xs text-slate-500">Upload docs in Knowledge Base first.</p>
            ) : (
              docs.map((d) => (
                <label
                  key={d.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-700"
                >
                  <input
                    type="checkbox"
                    checked={selectedDocIds.includes(d.id)}
                    onChange={() => toggleDocFilter(d.id)}
                    className="accent-violet-500"
                  />
                  <span className="truncate">{d.filename}</span>
                </label>
              ))
            )}
          </div>

          <div className="mt-4 space-y-2.5 border-t border-slate-800 pt-3 text-xs text-slate-400">
            <label className="flex items-center justify-between">
              <span>Top-K Chunks</span>
              <input
                type="number"
                min={1}
                max={15}
                value={topK}
                onChange={(e) => setTopK(e.target.value)}
                className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-right text-xs text-white"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={enableReranking}
                onChange={(e) => setEnableReranking(e.target.checked)}
                className="accent-cyan-500"
              />
              <span>Hybrid Reranking</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={allowGeneral}
                onChange={(e) => setAllowGeneral(e.target.checked)}
                className="accent-violet-500"
              />
              <span>Allow general knowledge</span>
            </label>
          </div>
        </div>
      </div>

      {/* Center: Chat Window */}
      <div className="av-card flex h-[calc(100vh-8rem)] flex-col xl:col-span-6">
        <div className="border-b border-slate-800/80 px-5 py-3.5">
          <h1 className="text-sm font-semibold text-white">RAG Chat Assistant</h1>
          <p className="text-[11px] text-slate-400">
            Grounded answers with inline citations from ChromaDB & Sentence Transformers
          </p>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {error && <AlertBanner type="error">{error}</AlertBanner>}

          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300">
                <FileText className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-sm font-semibold text-white">Ask your documents anything</h3>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Every answer retrieves relevant passages from ChromaDB, cites exact filenames & pages, and
                flags insufficient context honestly.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[92%] rounded-2xl p-4 ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-violet-600/80 to-blue-600/80 text-sm text-white'
                    : 'w-full border border-slate-800 bg-slate-950/80 text-slate-200'
                }`}
              >
                {m.role === 'assistant' ? (
                  <>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge status={m.mode || 'rag_verified'} />
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        {m.context_relevance !== undefined && (
                          <span>Rel: {Number(m.context_relevance).toFixed(2)}</span>
                        )}
                        {m.answer_faithfulness > 0 && (
                          <span>Faith: {Number(m.answer_faithfulness).toFixed(2)}</span>
                        )}
                        {m.latency_ms > 0 && <span>{Number(m.latency_ms).toFixed(0)} ms</span>}
                      </div>
                    </div>

                    <MarkdownRenderer content={m.content} />

                    {m.citations?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800 pt-2.5">
                        {m.citations.map((c) => (
                          <span
                            key={c.source_number}
                            className="inline-flex items-center gap-1 rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300"
                            title={c.snippet}
                          >
                            [Source {c.source_number}] {c.filename}
                            {c.page_number ? ` p.${c.page_number}` : ''}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/70 pt-2">
                      <button
                        onClick={() => {
                          setActiveChunks(m.retrieved_chunks || [])
                          setExpandedCtxMsg(expandedCtxMsg === m.id ? null : m.id)
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-300"
                      >
                        {expandedCtxMsg === m.id ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                        {m.retrieved_chunks?.length || 0} retrieved chunk(s)
                      </button>

                      {m.query_id && (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleFeedback(m.query_id, 'up')}
                            className={`rounded p-1 transition ${
                              feedbackMap[m.query_id] === 'up'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'text-slate-500 hover:text-emerald-400'
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleFeedback(m.query_id, 'down')}
                            className={`rounded p-1 transition ${
                              feedbackMap[m.query_id] === 'down'
                                ? 'bg-rose-500/20 text-rose-400'
                                : 'text-slate-500 hover:text-rose-400'
                            }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {expandedCtxMsg === m.id && m.retrieved_chunks?.length > 0 && (
                      <div className="mt-2 space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                        {m.retrieved_chunks.map((c, idx) => (
                          <div key={c.chunk_id} className="text-[11px] text-slate-300">
                            <span className="font-semibold text-violet-300">
                              [Source {idx + 1}] {c.filename} (score {Number(c.score).toFixed(2)})
                            </span>
                            <p className="mt-0.5 text-slate-400">{c.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="whitespace-pre-wrap">{m.content}</p>
                )}
              </div>
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
              Retrieving from ChromaDB & generating grounded response...
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSend} className="border-t border-slate-800/80 p-3.5">
          <div className="flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a question grounded in your uploaded documents..."
              className="av-input"
              disabled={sending}
            />
            <button type="submit" disabled={sending || !input.trim()} className="av-btn-primary px-4">
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>

      {/* Right: Retrieved Context Panel */}
      <div className="av-card flex h-[calc(100vh-8rem)] flex-col p-4 xl:col-span-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Retrieved Context Panel
        </h3>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Live ChromaDB excerpts used for the latest answer
        </p>
        <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {activeChunks.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Retrieved passages will appear here after you ask a question.
            </p>
          ) : (
            activeChunks.map((c, idx) => (
              <div key={c.chunk_id} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-semibold text-cyan-300">
                    [S{idx + 1}] {c.filename}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-violet-300">
                    {Number(c.score).toFixed(2)}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] text-slate-500">
                  Page {c.page_number || 1} · Chunk #{c.chunk_index}
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed text-slate-300">
                  {c.content}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
