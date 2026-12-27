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
  X,
} from 'lucide-react'

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'knowledge', label: 'Knowledge Base', icon: Database },
  { id: 'chat', label: 'RAG Chat', icon: MessageSquareText },
  { id: 'agents', label: 'Multi-Agent Workspace', icon: Bot },
  { id: 'analysis', label: 'Document Analysis', icon: FileSearch },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'evaluation', label: 'Evaluation', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export default function Layout({ activePage, onNavigate, health, children }) {
  const [mobileOpen, setMobileOpen] = useState(false)

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 via-blue-600 to-cyan-500 shadow-lg shadow-violet-900/40">
          <Sparkles className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="text-base font-bold tracking-tight text-white">AgentVerse</div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-cyan-400">
            RAG · Multi-Agent AI
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = activePage === item.id
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id)
                setMobileOpen(false)
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                active
                  ? 'border border-violet-500/30 bg-gradient-to-r from-violet-600/20 via-blue-600/15 to-cyan-500/10 text-white shadow-sm'
                  : 'border border-transparent text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          )
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-4">
        <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-300">System Status</span>
            <span
              className={`h-2 w-2 rounded-full ${
                health?.status === 'ok' ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
            />
          </div>
          <div className="mt-2 space-y-1 text-[11px] text-slate-400">
            <div className="flex justify-between">
              <span>ChromaDB</span>
              <span className="font-mono text-slate-300">{health?.chromadb_chunks ?? '—'} chunks</span>
            </div>
            <div className="flex justify-between">
              <span>Gemini API</span>
              <span className={health?.gemini_configured ? 'text-emerald-400' : 'text-amber-400'}>
                {health?.gemini_configured ? 'Connected' : 'No Key'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-canvas text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/80 bg-[#0a0f1c] lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-64 border-r border-slate-800 bg-[#0a0f1c]">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-lg p-1 text-slate-400 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/80 bg-[#070a12]/85 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            onClick={() => setMobileOpen(true)}
            className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="text-sm font-bold text-white">AgentVerse</span>
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              health?.status === 'ok' ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
          />
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 md:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  )
}
