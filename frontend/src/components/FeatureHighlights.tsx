import {
  BookOpen,
  BrainCircuit,
  ClipboardCheck,
  GraduationCap,
  HeartPulse,
  Target,
} from 'lucide-react'

const features = [
  { label: 'Planos Personalizados', Icon: BookOpen },
  { label: 'Tutor Inteligente', Icon: BrainCircuit },
  { label: 'Exercícios Adaptados', Icon: ClipboardCheck },
  { label: 'Acompanhamento Real', Icon: HeartPulse },
  { label: 'Preparação para Exames', Icon: GraduationCap },
  { label: 'Objetivos Académicos', Icon: Target },
]

function FeatureHighlights() {
  return (
    <section
      aria-label="Funcionalidades principais"
      className="relative isolate flex-1 min-h-[146px] w-full overflow-hidden bg-gradient-to-b from-white via-blue-50 to-white pb-7 pt-7"
      id="funcionalidades"
    >
      <svg
        aria-hidden="true"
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
          d="M0 94 C120 94 180 104 300 104 C420 104 500 88 620 86 C760 84 840 90 960 96 C1120 101 1280 91 1440 90 L1440 146 L0 146 Z"
          fill="url(#feature-wave-gradient)"
        />
      </svg>
      <ul className="-translate-y-1 mx-auto grid w-[calc(100%_-_2rem)] max-w-[1160px] grid-cols-6 divide-x divide-blue-100 sm:w-[calc(100%_-_3rem)]">
        {features.map(({ label, Icon }, index) => (
          <li
            className="flex min-w-0 items-center text-[9px] font-semibold leading-tight text-blue-950 sm:text-[11px]"
            key={label}
          >
            <div
              className={`flex w-fit max-w-full flex-col items-center gap-1.5 sm:gap-2 ${
                index === 0
                  ? 'mr-auto'
                  : index === features.length - 1
                    ? 'ml-auto'
                    : 'mx-auto'
              }`}
            >
              <Icon
                aria-hidden="true"
                className="h-[18px] w-[18px] shrink-0 text-blue-600 sm:h-5 sm:w-5"
                strokeWidth={2.2}
              />
              <span
                className={
                  index === 0
                    ? 'text-left'
                    : index === features.length - 1
                      ? 'text-right'
                      : 'text-center'
                }
              >
                {label}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export default FeatureHighlights
