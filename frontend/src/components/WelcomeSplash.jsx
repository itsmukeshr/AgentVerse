import { useEffect } from 'react'
import { AgentVerseMark } from './AgentVerseLogo'

export default function WelcomeSplash({ onDone, userName = '' }) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onDone?.()
    }, 1150)
    return () => clearTimeout(timer)
  }, [onDone])

  const first = userName ? userName.split(/\s+/)[0] : ''

  return (
    <div className="av-splash-overlay av-grid-bg fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#050814]">
      {/* Cinematic nebula glows */}
      <div className="pointer-events-none absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-violet-600/28 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 bottom-1/4 h-96 w-96 rounded-full bg-cyan-500/24 blur-3xl" />
      <div className="pointer-events-none absolute h-72 w-72 rounded-full bg-blue-600/20 blur-3xl" />

      {/* Center Logo + Expanding Halo */}
      <div className="av-splash-logo relative flex items-center justify-center">
        <div className="pointer-events-none absolute -inset-7 rounded-full border border-cyan-400/25 animate-ping" />
        <div className="pointer-events-none absolute -inset-10 rounded-full bg-gradient-to-tr from-violet-600/40 via-blue-500/25 to-cyan-400/35 blur-2xl" />
        <AgentVerseMark
          size={112}
          className="relative drop-shadow-[0_14px_40px_rgba(34,211,238,0.45)]"
        />
      </div>

      {/* Spectacular Animated Project Title */}
      <div className="av-splash-text relative mt-7 text-center">
        <h1 className="av-brand-title text-5xl font-extrabold tracking-tight md:text-6xl">
          AgentVerse
        </h1>
        <p className="mt-2.5 text-[11px] font-semibold uppercase tracking-[0.28em] text-cyan-300/90">
          {first ? `Welcome, ${first} · Launching Workspace` : 'RAG-Powered Multi-Agent AI'}
        </p>

        {/* Smooth 1-Second Progress Bar */}
        <div className="mx-auto mt-6 h-1 w-56 overflow-hidden rounded-full bg-slate-800/90 ring-1 ring-white/10">
          <div className="av-splash-bar h-full w-full rounded-full bg-gradient-to-r from-violet-500 via-blue-400 to-cyan-300 shadow-[0_0_14px_rgba(34,211,238,0.8)]" />
        </div>
      </div>
    </div>
  )
}
