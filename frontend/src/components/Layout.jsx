import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bot,
  Database,
  FileBarChart2,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Settings,
  Shield,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import AgentVerseLogo from './AgentVerseLogo'
import { useAuth } from '../context/AuthContext'

const BASE_NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { path: '/user/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/user/knowledge', label: 'Knowledge Base', icon: Database },
      { path: '/user/chat', label: 'AI Chat', icon: MessageSquareText },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { path: '/user/agents', label: 'Multi-Agent Studio', icon: Bot },
      { path: '/user/analysis', label: 'Document Analysis', icon: FileSearch },
      { path: '/user/reports', label: 'Research Reports', icon: FileBarChart2 },
    ],
  },
  {
    label: 'Account',
    items: [
      { path: '/user/evaluation', label: 'Insights & Metrics', icon: BarChart3 },
      { path: '/user/settings', label: 'Settings', icon: Settings },
    ],
  },
]

const PAGE_META = {
  '/user/dashboard': { title: 'Dashboard', sub: 'Your autonomous AI research workspace' },
  '/user/knowledge': { title: 'Knowledge Base', sub: 'Upload, organize & search your private documents' },
  '/user/chat': { title: 'AI Chat Assistant', sub: 'Accurate, citation-backed answers from your files' },
  '/user/agents': { title: 'Multi-Agent Studio', sub: 'Collaborative research, synthesis & fact verification' },
  '/user/analysis': { title: 'Document Analysis', sub: 'Executive summaries, Q&A sets & comparisons' },
  '/user/reports': { title: 'Research Reports', sub: 'Publication-ready briefs with PDF export' },
  '/user/evaluation': { title: 'Insights & Metrics', sub: 'Track relevance, grounding & workspace usage' },
  '/user/settings': { title: 'Account & Settings', sub: 'Manage your profile, security & preferences' },
  '/admin/dashboard': { title: 'Admin Console', sub: 'Users, roles & platform operations' },
}

function UserAvatar({ profile, size = 'md' }) {
  const dim = size === 'sm' ? 'h-8 w-8 text-xs' : 'h-9 w-9 text-xs'
  const initials = (profile?.full_name || profile?.email || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  if (profile?.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={profile.full_name || 'User'}
        className={`${dim} shrink-0 rounded-full object-cover ring-2 ring-violet-500/40`}
        referrerPolicy="no-referrer"
      />
    )
  }
  return (
    <div
      className={`${dim} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 via-blue-600 to-cyan-500 font-bold text-white ring-2 ring-white/15`}
    >
      {initials}
    </div>
  )
}

export default function Layout({ children }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const { profile, isAdmin, signOut } = useAuth()

  const navGroups = isAdmin
    ? [
        {
          label: 'Administration',
          items: [{ path: '/admin/dashboard', label: 'Admin Console', icon: Shield }],
        },
        ...BASE_NAV_GROUPS,
      ]
    : BASE_NAV_GROUPS

  const meta = PAGE_META[location.pathname] || PAGE_META['/user/dashboard']

  const handleLogout = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  const sidebarContent = (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className="border-b border-slate-800/60 px-5 py-5">
        <button
          onClick={() => {
            navigate(isAdmin ? '/admin/dashboard' : '/user/dashboard')
            setMobileOpen(false)
          }}
          className="text-left transition hover:opacity-95"
        >
          <AgentVerseLogo size={38} showTagline />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            <div className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              {group.label}
            </div>
            <div className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon
                const active = location.pathname === item.path
                return (
                  <button
                    key={item.path}
                    onClick={() => {
                      navigate(item.path)
                      setMobileOpen(false)
                    }}
                    className={`group relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-[13px] font-medium transition duration-150 ${
                      active
                        ? 'bg-gradient-to-r from-violet-600/22 via-blue-600/14 to-cyan-500/8 text-white shadow-sm ring-1 ring-violet-500/30'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-gradient-to-b from-violet-400 via-blue-400 to-cyan-400 shadow-[0_0_12px_rgba(34,211,238,0.65)]" />
                    )}
                    <Icon
                      className={`h-4 w-4 shrink-0 transition ${
                        active ? 'text-cyan-300' : 'text-slate-500 group-hover:text-slate-200'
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

      {/* Clean Account Footer (no developer API Online / Gemini Ready bar) */}
      {profile && (
        <div className="border-t border-slate-800/60 p-4">
          <div className="rounded-2xl border border-slate-800/80 bg-gradient-to-b from-slate-900/80 to-[#070b16]/90 p-3">
            <div className="flex items-center gap-2.5">
              <UserAvatar profile={profile} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-xs font-semibold text-white">
                    {profile.full_name || profile.email?.split('@')[0]}
                  </span>
                  {isAdmin && (
                    <span className="shrink-0 rounded-full border border-violet-500/40 bg-violet-500/15 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-violet-300">
                      ADMIN
                    </span>
                  )}
                </div>
                <div className="truncate text-[10.5px] text-slate-400">{profile.email}</div>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/70 py-1.5 text-[11px] font-medium text-slate-300 transition hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-300"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex min-h-screen text-slate-100">
      <aside className="hidden w-64 shrink-0 border-r border-slate-800/65 bg-[#070b16]/90 backdrop-blur-xl lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-black/75 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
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

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Clean Commercial SaaS Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-800/60 bg-[#050814]/80 px-4 backdrop-blur-xl md:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-800 bg-slate-900/80 p-2 text-slate-300 hover:bg-slate-800 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h2 className="truncate text-[15px] font-semibold tracking-tight text-white">
                {meta.title}
              </h2>
              <p className="hidden truncate text-[11px] text-slate-400 sm:block">{meta.sub}</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => navigate('/user/knowledge')}
              className="hidden items-center gap-1.5 rounded-xl border border-slate-700/75 bg-slate-900/70 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/40 hover:bg-slate-800/90 hover:text-white sm:inline-flex"
            >
              <Upload className="h-3.5 w-3.5 text-cyan-400" />
              Upload Docs
            </button>
            <button
              onClick={() => navigate('/user/agents')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 via-blue-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-violet-900/30 ring-1 ring-white/15 transition hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Research</span>
            </button>
            {profile && (
              <button
                onClick={() => navigate('/user/settings')}
                className="ml-1 hidden rounded-full transition hover:scale-105 md:inline-flex"
                title={profile.full_name || profile.email}
              >
                <UserAvatar profile={profile} size="sm" />
              </button>
            )}
          </div>
        </header>

        <main
          key={location.pathname}
          className="mx-auto w-full max-w-7xl flex-1 animate-fade-in p-4 md:p-6 lg:p-8"
        >
          {children}
        </main>
      </div>
    </div>
  )
}
