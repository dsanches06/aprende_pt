function FeatureWave() {
  return (
    <div
      aria-hidden="true"
      className="relative isolate min-h-[126px] flex-1 overflow-hidden bg-gradient-to-b from-white via-blue-50 to-white"
    >
      <svg
        className="pointer-events-none absolute bottom-0 left-0 -z-10 h-full w-full"
        preserveAspectRatio="none"
        viewBox="0 0 1440 146"
      >
        <defs>
          <linearGradient id="feature-wave-gradient" x1="0" x2="1">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
        <path
          d="M0 119 C120 119 180 125 300 125 C420 125 500 115 620 114 C760 113 840 117 960 120 C1120 123 1280 118 1440 117 L1440 146 L0 146 Z"
          fill="url(#feature-wave-gradient)"
        />
      </svg>
    </div>
  )
}

export default FeatureWave
