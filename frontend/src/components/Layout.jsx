import { useState } from 'react'
import {
  BarChart3,
  Bot,
  Database,
  FileBarChart2,
  FileSearch,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Settings,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import AgentVerseLogo from './AgentVerseLogo'

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'knowledge', label: 'Knowledge Base', icon: Database },
      { id: 'chat', label: 'RAG Chat', icon: MessageSquareText },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { id: 'agents', label: 'Multi-Agent Studio', icon: Bot },
      { id: 'analysis', label: 'Document Analysis', icon: FileSearch },
      { id: 'reports', label: 'Research Reports', icon: FileBarChart2 },
    ],
  },
  {
    label: 'Observability',
    items: [
      { id: 'evaluation', label: 'Evaluation', icon: BarChart3 },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
]

const PAGE_META = {
  dashboard: { title: 'Command Center', sub: 'RAG overview, system diagnostics & recent activity' },
  knowledge: { title: 'Knowledge Base', sub: 'Ingest, chunk, embed & search your ChromaDB corpus' },
  chat: { title: 'RAG Chat Assistant', sub: 'Source-grounded answers with inline citations' },
  agents: { title: 'Multi-Agent Studio', sub: '6-agent LangGraph orchestration & verification' },
  analysis: { title: 'Document Analysis', sub: 'Summaries, key points, Q&A sets & comparisons' },
  reports: { title: 'Research Reports', sub: 'Generate cited briefs & export polished PDFs' },
  evaluation: { title: 'Evaluation Metrics', sub: 'Relevance, faithfulness, latency & user feedback' },
  settings: { title: 'Settings & Diagnostics', sub: 'Safe runtime defaults & service health checks' },
}

export default function Layout({ activePage, onNavigate, health, children }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const meta = PAGE_META[activePage] || PAGE_META.dashboard

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand Header */}
      <div className="border-b border-slate-800/70 px-5 py-5">
        <button
          onClick={() => {
            onNavigate('dashboard')
            setMobileOpen(false)
          }}
          className="text-left transition hover:opacity-95"
        >
          <AgentVerseLogo size={38} showTagline />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500">
              {group.label}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon
                const active = activePage === item.id
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id)
                      setMobileOpen(false)
                    }}
                    className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition duration-150 ${
                      active
                        ? 'bg-gradient-to-r from-violet-600/22 via-blue-600/14 to-cyan-500/8 text-white shadow-sm ring-1 ring-violet-500/30'
                        : 'text-slate-400 hover:bg-slate-800/55 hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-violet-400 via-blue-400 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.6)]" />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 transition ${
                        active ? 'text-cyan-300' : 'text-slate-500 group-hover:text-slate-300'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Health Card */}
      <div className="border-t border-slate-800/70 p-4">
        <div className="rounded-2xl border border-slate-800/90 bg-gradient-to-b from-slate-900/90 to-[#070b16]/95 p-3.5 text-xs shadow-inner">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">Cluster Status</span>
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-emerald-300">
              <span className="relative flex h-2 w-2">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                    health?.status === 'ok' ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    health?.status === 'ok' ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
              </span>
              {health?.status === 'ok' ? 'Online' : 'Standby'}
            </span>
          </div>
          <div className="mt-2.5 space-y-1.5 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span>ChromaDB Vectors</span>
              <span className="rounded bg-slate-800/80 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                {health?.chromadb_chunks ?? 0}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Gemini LLM</span>
              <span
                className={`font-medium ${
                  health?.gemini_configured ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                {health?.gemini_configured ? 'Connected' : 'Retrieval Only'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/75 bg-[#070b16]/90 backdrop-blur-xl lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-slate-800 bg-[#070b16]">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Command Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/70 bg-[#050814]/80 px-4 backdrop-blur-xl md:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-sm font-semibold text-white">{meta.title}</h2>
                <span className="hidden rounded-full border border-violet-500/25 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-300 sm:inline-flex">
                  v{health?.version || '1.0.0'}
                </span>
              </div>
              <p className="hidden truncate text-[11px] text-slate-400 sm:block">{meta.sub}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => onNavigate('knowledge')}
              className="hidden items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/75 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-cyan-500/40 hover:text-white sm:inline-flex"
            >
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
              Upload
            </button>
            <button
              onClick={() => onNavigate('agents')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600/90 to-cyan-500/90 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-violet-900/30 ring-1 ring-white/15 transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Run Agents</span>
            </button>
          </div>
        </header>

        <main
          key={activePage}
          className="mx-auto w-full max-w-7xl flex-1 animate-fade-in p-4 md:p-6 lg:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  )
}
