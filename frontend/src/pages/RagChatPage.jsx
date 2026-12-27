import { useEffect, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Loader2,
  MessageSquarePlus,
  Send,
  Sparkles,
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
import { AgentVerseMark } from '../components/AgentVerseLogo'
import MarkdownRenderer from '../components/MarkdownRenderer'
import { AlertBanner, StatusBadge } from '../components/ui'

const STARTER_PROMPTS = [
  'How does AgentVerse prevent indirect prompt injection?',
  'Compare single-agent RAG vs multi-agent RAG workflows.',
  'How are embeddings generated and ranked in ChromaDB?',
]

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

  const submitQuery = async (rawQuery) => {
    const query = rawQuery.trim()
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

  const handleSend = (e) => {
    e.preventDefault()
    submitQuery(input)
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
          <h3 className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Conversations
          </h3>
          <div className="mt-2 max-h-52 space-y-1 overflow-y-auto pr-0.5">
            {conversations.length === 0 ? (
              <p className="py-3 text-xs text-slate-500">No conversations yet.</p>
            ) : (
              conversations.map((c) => (
                <div
                  key={c.id}
                  onClick={() => openConversation(c.id)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition ${
                    activeConvId === c.id
                      ? 'border border-violet-500/30 bg-violet-500/18 text-white'
                      : 'border border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <span className="truncate">{c.title}</span>
                  <button
                    onClick={(e) => handleDeleteConv(c.id, e)}
                    className="shrink-0 text-slate-500 transition hover:text-rose-400"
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
          <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
            Knowledge Filter
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-400">
            {selectedDocIds.length === 0 ? 'All ready documents' : `${selectedDocIds.length} selected`}
          </p>
          <div className="mt-2.5 max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
            {docs.length === 0 ? (
              <p className="text-xs text-slate-500">Upload docs in Knowledge Base first.</p>
            ) : (
              docs.map((d) => (
                <label
                  key={d.id}
                  className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-800/80 bg-[#070b16]/75 px-2.5 py-1.5 text-xs text-slate-300 transition hover:border-slate-700"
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

          <div className="mt-4 space-y-2.5 border-t border-slate-800/80 pt-3 text-xs text-slate-400">
            <label className="flex items-center justify-between">
              <span>Top-K Chunks</span>
              <input
                type="number"
                min={1}
                max={15}
                value={topK}
                onChange={(e) => setTopK(e.target.value)}
                className="w-16 rounded-lg border border-slate-700 bg-[#070b16] px-2 py-1 text-right font-mono text-xs text-white"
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
      <div className="av-card flex h-[calc(100vh-8.5rem)] flex-col overflow-hidden xl:col-span-6">
        <div className="flex items-center justify-between border-b border-slate-800/80 bg-[#070b16]/60 px-5 py-3.5">
          <div>
            <h1 className="text-sm font-semibold text-white">RAG Chat Assistant</h1>
            <p className="text-[11px] text-slate-400">
              Grounded answers with verifiable citations from ChromaDB
            </p>
          </div>
          <span className="rounded-full border border-cyan-500/25 bg-cyan-500/10 px-2.5 py-0.5 font-mono text-[10px] text-cyan-300">
            top-{topK}
          </span>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 md:p-5">
          {error && <AlertBanner type="error">{error}</AlertBanner>}

          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center px-4 text-center">
              <div className="relative">
                <div className="pointer-events-none absolute -inset-4 rounded-full bg-violet-600/20 blur-2xl" />
                <AgentVerseMark size={64} animated className="relative" />
              </div>
              <h3 className="mt-4 text-base font-bold text-white">Ask your knowledge base</h3>
              <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                Every response retrieves top matching passages from ChromaDB, cites exact filenames and
                page numbers, and flags insufficient context honestly.
              </p>

              <div className="mt-6 grid w-full max-w-md gap-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => submitQuery(prompt)}
                    className="group flex items-center gap-2.5 rounded-xl border border-slate-800 bg-[#070b16]/80 px-3.5 py-2.5 text-left text-xs text-slate-300 transition hover:border-violet-500/40 hover:bg-slate-900/90 hover:text-white"
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-cyan-400 transition group-hover:scale-110" />
                    <span>{prompt}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[92%] rounded-2xl p-4 ${
                  m.role === 'user'
                    ? 'bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-600 text-sm font-medium text-white shadow-lg shadow-violet-950/50'
                    : 'w-full border border-slate-800/90 bg-[#070b16]/90 text-slate-200'
                }`}
              >
                {m.role === 'assistant' ? (
                  <>
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <StatusBadge status={m.mode || 'rag_verified'} />
                      <div className="flex items-center gap-2.5 font-mono text-[10.5px] text-slate-400">
                        {m.context_relevance !== undefined && (
                          <span className="text-cyan-300">rel {Number(m.context_relevance).toFixed(2)}</span>
                        )}
                        {m.answer_faithfulness > 0 && (
                          <span className="text-emerald-300">
                            faith {Number(m.answer_faithfulness).toFixed(2)}
                          </span>
                        )}
                        {m.latency_ms > 0 && <span>{Number(m.latency_ms).toFixed(0)} ms</span>}
                      </div>
                    </div>

                    <MarkdownRenderer content={m.content} />

                    {m.citations?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-800/80 pt-2.5">
                        {m.citations.map((c) => (
                          <span
                            key={c.source_number}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[10.5px] font-medium text-cyan-300"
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
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 transition hover:text-cyan-300"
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
                            className={`rounded-lg p-1.5 transition ${
                              feedbackMap[m.query_id] === 'up'
                                ? 'bg-emerald-500/20 text-emerald-400'
                                : 'text-slate-500 hover:bg-slate-800 hover:text-emerald-400'
                            }`}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleFeedback(m.query_id, 'down')}
                            className={`rounded-lg p-1.5 transition ${
                              feedbackMap[m.query_id] === 'down'
                                ? 'bg-rose-500/20 text-rose-400'
                                : 'text-slate-500 hover:bg-slate-800 hover:text-rose-400'
                            }`}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    {expandedCtxMsg === m.id && m.retrieved_chunks?.length > 0 && (
                      <div className="mt-2.5 space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
                        {m.retrieved_chunks.map((c, idx) => (
                          <div key={c.chunk_id} className="text-[11px] text-slate-300">
                            <span className="font-semibold text-violet-300">
                              [Source {idx + 1}] {c.filename} (score {Number(c.score).toFixed(2)})
                            </span>
                            <p className="mt-0.5 leading-relaxed text-slate-400">{c.content}</p>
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
            <div className="flex items-center gap-2.5 rounded-xl border border-violet-500/25 bg-violet-500/10 px-3.5 py-2.5 text-xs text-violet-200">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              Retrieving from ChromaDB & generating grounded response...
            </div>
          )}
          <div ref={endRef} />
        </div>

        <form onSubmit={handleSend} className="border-t border-slate-800/80 bg-[#070b16]/60 p-3.5">
          <div className="flex gap-2.5">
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
      <div className="av-card flex h-[calc(100vh-8.5rem)] flex-col p-4 xl:col-span-3">
        <h3 className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
          Retrieved Context
        </h3>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Live ChromaDB excerpts & similarity scores
        </p>
        <div className="mt-3 flex-1 space-y-2.5 overflow-y-auto pr-1">
          {activeChunks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 bg-[#070b16]/40 px-4 py-10 text-center text-xs text-slate-500">
              Retrieved passages will appear here after you submit a question.
            </div>
          ) : (
            activeChunks.map((c, idx) => (
              <div
                key={c.chunk_id}
                className="rounded-xl border border-slate-800/90 bg-[#070b16]/85 p-3 transition hover:border-cyan-500/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-semibold text-cyan-300">
                    [S{idx + 1}] {c.filename}
                  </span>
                  <span className="shrink-0 rounded-md bg-violet-500/15 px-1.5 py-0.5 font-mono text-[10px] text-violet-300">
                    {Number(c.score).toFixed(2)}
                  </span>
                </div>
                <div className="mt-1 text-[10px] text-slate-500">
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
