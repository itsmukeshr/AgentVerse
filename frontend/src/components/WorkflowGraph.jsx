import {
  ArrowRight,
  BrainCircuit,
  CheckCircle2,
  FileText,
  GitBranch,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react'

const AGENT_NODES = [
  { id: 'Router', label: 'Router', sub: 'Task Routing', icon: GitBranch, tint: 'text-violet-300', ring: 'border-violet-500/35 bg-violet-500/12' },
  { id: 'Research', label: 'Research', sub: 'RAG / ChromaDB', icon: Search, tint: 'text-cyan-300', ring: 'border-cyan-500/35 bg-cyan-500/12' },
  { id: 'Analysis', label: 'Analysis', sub: 'Synthesis', icon: BrainCircuit, tint: 'text-blue-300', ring: 'border-blue-500/35 bg-blue-500/12' },
  { id: 'Generation', label: 'Generation', sub: 'Gemini Draft', icon: Sparkles, tint: 'text-fuchsia-300', ring: 'border-fuchsia-500/35 bg-fuchsia-500/12' },
  { id: 'Verification', label: 'Verification', sub: 'Fact Audit', icon: ShieldCheck, tint: 'text-emerald-300', ring: 'border-emerald-500/35 bg-emerald-500/12' },
  { id: 'Report', label: 'Report', sub: 'PDF / Brief', icon: FileText, tint: 'text-sky-300', ring: 'border-sky-500/35 bg-sky-500/12' },
]

export default function WorkflowGraph({ route = [], steps = [], running = false }) {
  const stepMap = {}
  for (const s of steps) {
    const key = s.agent.replace(' Agent', '')
    stepMap[key] = s
  }

  return (
    <div className="av-card av-grid-bg relative overflow-hidden p-5">
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-violet-600/15 blur-3xl" />
      <div className="relative mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">LangGraph Multi-Agent Orchestration Graph</h3>
          <p className="text-xs text-slate-400">
            Conditional routing with bounded Verification → Generation self-correction loop
          </p>
        </div>
        {running ? (
          <span className="inline-flex items-center gap-2 rounded-full border border-cyan-500/40 bg-cyan-500/12 px-3 py-1 text-[11px] font-medium text-cyan-200 shadow-glow-cyan">
            <span className="h-2 w-2 animate-ping rounded-full bg-cyan-400" />
            Executing graph...
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/80 px-2.5 py-1 font-mono text-[10px] text-slate-400">
            <RotateCcw className="h-3 w-3 text-amber-400" /> max retry guard active
          </span>
        )}
      </div>

      <div className="relative flex flex-wrap items-center gap-2.5 lg:flex-nowrap">
        {AGENT_NODES.map((node, idx) => {
          const Icon = node.icon
          const step = stepMap[node.id]
          const inRoute = route.length === 0 || route.includes(node.id)
          const status = step?.status

          let cardCls = 'border-slate-800/90 bg-[#070b16]/90 text-slate-300 hover:border-slate-700'
          if (running && inRoute && !step) {
            cardCls = 'border-violet-400/50 bg-violet-500/12 text-white animate-pulse-slow shadow-glow'
          } else if (status === 'completed') {
            cardCls = 'border-emerald-500/45 bg-emerald-500/10 text-emerald-50 shadow-[0_0_24px_-12px_rgba(16,185,129,0.55)]'
          } else if (status === 'retried') {
            cardCls = 'border-amber-500/50 bg-amber-500/12 text-amber-50'
          } else if (status === 'failed') {
            cardCls = 'border-rose-500/50 bg-rose-500/12 text-rose-50'
          } else if (route.length > 0 && !inRoute) {
            cardCls = 'border-slate-800/40 bg-[#070b16]/40 text-slate-600 opacity-50'
          }

          return (
            <div key={node.id} className="flex min-w-[130px] flex-1 items-center gap-2">
              <div className={`relative flex w-full flex-col rounded-2xl border p-3.5 transition duration-200 ${cardCls}`}>
                <div className="flex items-center justify-between">
                  <div className={`flex h-8 w-8 items-center justify-center rounded-xl border ${node.ring}`}>
                    <Icon className={`h-4 w-4 ${node.tint}`} />
                  </div>
                  {status === 'completed' && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                  {status === 'retried' && <RotateCcw className="h-4 w-4 text-amber-400" />}
                  {status === 'failed' && <XCircle className="h-4 w-4 text-rose-400" />}
                </div>
                <span className="mt-2.5 text-xs font-semibold tracking-tight">{node.label}</span>
                <span className="text-[10.5px] text-slate-400">{node.sub}</span>
                <div className="mt-2 flex items-center justify-between border-t border-slate-800/60 pt-1.5 text-[10px]">
                  <span className="font-mono text-slate-500">0{idx + 1}</span>
                  <span className="font-mono text-cyan-300/90">
                    {step ? `${step.latency_ms.toFixed(0)} ms` : 'ready'}
                  </span>
                </div>
              </div>
              {idx < AGENT_NODES.length - 1 && (
                <ArrowRight className={`hidden h-4 w-4 shrink-0 lg:block ${running ? 'text-cyan-400 animate-pulse' : 'text-slate-600'}`} />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
