export function AgentVerseMark({ size = 40, className = '', animated = false }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${animated ? 'av-logo-float' : ''} ${className}`}
      aria-label="AgentVerse Logo"
    >
      <defs>
        <linearGradient id="avMarkBg" x1="10" y1="6" x2="118" y2="122" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E1B4B" />
          <stop offset="50%" stopColor="#0D1526" />
          <stop offset="100%" stopColor="#082F49" />
        </linearGradient>
        <linearGradient id="avMarkPrimary" x1="16" y1="16" x2="112" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A78BFA" />
          <stop offset="48%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#22D3EE" />
        </linearGradient>
        <linearGradient id="avMarkCore" x1="40" y1="30" x2="88" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#8B5CF6" />
          <stop offset="52%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
        <radialGradient id="avMarkRadial" cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#7C3AED" stopOpacity="0.4" />
          <stop offset="60%" stopColor="#0EA5E9" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
        <filter id="avMarkGlow" x="-25%" y="-25%" width="150%" height="150%">
          <feGaussianBlur stdDeviation="3.2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#avMarkBg)" />
      <rect x="4" y="4" width="120" height="120" rx="28" fill="url(#avMarkRadial)" />
      <rect
        x="4.75"
        y="4.75"
        width="118.5"
        height="118.5"
        rx="27.25"
        stroke="url(#avMarkPrimary)"
        strokeOpacity="0.5"
        strokeWidth="1.5"
      />

      {/* 6-node multi-agent hex lattice */}
      <polygon
        points="64,19 101,40.5 101,87.5 64,109 27,87.5 27,40.5"
        stroke="url(#avMarkPrimary)"
        strokeWidth="1.8"
        strokeOpacity="0.42"
        strokeLinejoin="round"
      />

      {/* Orbital ring representing autonomous RAG feedback loop */}
      <g className={animated ? 'origin-center animate-[spin_18s_linear_infinite]' : ''}>
        <ellipse
          cx="64"
          cy="64"
          rx="44"
          ry="18.5"
          transform="rotate(-24 64 64)"
          stroke="url(#avMarkPrimary)"
          strokeWidth="1.5"
          strokeOpacity="0.55"
        />
      </g>

      {/* Connector rays from the 6 specialized agents to the central RAG core */}
      <g stroke="url(#avMarkPrimary)" strokeWidth="1.8" strokeOpacity="0.65" strokeLinecap="round">
        <line x1="64" y1="21" x2="64" y2="41" />
        <line x1="100" y1="42" x2="80" y2="54" />
        <line x1="100" y1="86" x2="80" y2="74" />
        <line x1="28" y1="42" x2="48" y2="54" />
        <line x1="28" y1="86" x2="48" y2="74" />
        <line x1="64" y1="107" x2="64" y2="86" />
      </g>

      {/* Stylized geometric "A" prism */}
      <g filter="url(#avMarkGlow)">
        <path
          d="M64 34 L88 86 L76.5 86 L71.2 73.5 L56.8 73.5 L51.5 86 L40 86 L64 34 Z M64 51.5 L59.8 64.5 L68.2 64.5 L64 51.5 Z"
          fill="url(#avMarkCore)"
          stroke="#E0F2FE"
          strokeOpacity="0.4"
          strokeWidth="0.9"
          strokeLinejoin="round"
        />
      </g>

      {/* Agent satellite nodes */}
      <g filter="url(#avMarkGlow)">
        <circle cx="64" cy="19" r="5" fill="#C4B5FD" />
        <circle cx="101" cy="40.5" r="4.5" fill="#67E8F9" />
        <circle cx="101" cy="87.5" r="4.5" fill="#60A5FA" />
        <circle cx="64" cy="109" r="5" fill="#22D3EE" />
        <circle cx="27" cy="87.5" r="4.5" fill="#818CF8" />
        <circle cx="27" cy="40.5" r="4.5" fill="#A78BFA" />
      </g>

      <circle cx="64" cy="60.5" r="2.6" fill="#FFFFFF" />
    </svg>
  )
}

export default function AgentVerseLogo({ size = 38, showTagline = true, animated = false }) {
  return (
    <div className="flex items-center gap-3 select-none">
      <div className="relative">
        <div className="pointer-events-none absolute -inset-1 rounded-2xl bg-gradient-to-tr from-violet-600/30 via-blue-500/20 to-cyan-400/30 blur-md" />
        <AgentVerseMark size={size} animated={animated} className="relative" />
      </div>
      <div className="leading-none">
        <div className="flex items-baseline gap-0.5 text-[17px] font-bold tracking-tight">
          <span className="text-white">Agent</span>
          <span className="bg-gradient-to-r from-violet-400 via-blue-400 to-cyan-300 bg-clip-text text-transparent">
            Verse
          </span>
        </div>
        {showTagline && (
          <div className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-cyan-400/85">
            RAG · Multi-Agent AI
          </div>
        )}
      </div>
    </div>
  )
}
