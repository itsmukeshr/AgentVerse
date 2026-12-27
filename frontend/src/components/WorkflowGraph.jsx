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
  { id: 'Router', label: 'Router', sub: 'Task Routing', icon: GitBranch },
  { id: 'Research', label: 'Research', sub: 'RAG / ChromaDB', icon: Search },
  { id: 'Analysis', label: 'Analysis', sub: 'Synthesis', icon: BrainCircuit },
  { id: 'Generation', label: 'Generation', sub: 'Gemini Draft', icon: Sparkles },
  { id: 'Verification', label: 'Verification', sub: 'Fact Audit', icon: ShieldCheck },
  { id: 'Report', label: 'Report', sub: 'PDF / Brief', icon: FileText },
]

export default function WorkflowGraph({ route = [], steps = [], running = false }) {
  const stepMap = {}
  for (const s of steps) {
    const key = s.agent.replace(' Agent', '')
    stepMap[key] = s
  }

  return (
    <div className="av-card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">LangGraph Multi-Agent Workflow</h3>
          <p className="text-xs text-slate-400">
            Conditional routing with bounded Verification → Generation self-correction loop
          </p>
        </div>
        {running && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-500/40 bg-violet-500/15 px-3 py-1 text-xs text-violet-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-cyan-400" />
            Executing graph...
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
        {AGENT_NODES.map((node, idx) => {
          const Icon = node.icon
          const step = stepMap[node.id]
          const inRoute = route.length === 0 || route.includes(node.id)
          const status = step?.status

          let cardCls = 'border-slate-800 bg-slate-950/60 text-slate-400'
          if (running && inRoute && !step) {
            cardCls = 'border-violet-500/40 bg-violet-500/10 text-violet-200 animate-pulse-slow'
          } else if (status === 'completed') {
            cardCls = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
          } else if (status === 'retried') {
            cardCls = 'border-amber-500/50 bg-amber-500/10 text-amber-100'
          } else if (status === 'failed') {
            cardCls = 'border-rose-500/50 bg-rose-500/10 text-rose-100'
          } else if (route.length > 0 && !inRoute) {
            cardCls = 'border-slate-800/50 bg-slate-950/30 text-slate-600 opacity-60'
          }

          return (
            <div key={node.id} className="flex flex-1 items-center gap-2 min-w-[125px]">
              <div className={`relative flex w-full flex-col rounded-xl border p-3 transition ${cardCls}`}>
                <div className="flex items-center justify-between">
                  <Icon className="h-4 w-4 text-cyan-400" />
                  {status === 'completed' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                  {status === 'retried' && <RotateCcw className="h-3.5 w-3.5 text-amber-400" />}
                  {status === 'failed' && <XCircle className="h-3.5 w-3.5 text-rose-400" />}
                </div>
                <span className="mt-2 text-xs font-semibold">{node.label}</span>
                <span className="text-[10px] opacity-75">{node.sub}</span>
                {step && (
                  <span className="mt-1.5 font-mono text-[10px] text-cyan-300/90">
                    {step.latency_ms.toFixed(0)} ms
                  </span>
                )}
              </div>
              {idx < AGENT_NODES.length - 1 && (
                <ArrowRight className="hidden h-4 w-4 shrink-0 text-slate-600 lg:block" />
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
