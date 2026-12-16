import {
  Bot,
  CalendarDays,
  ClipboardCheck,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react'

const features = [
  { label: 'Planos Personalizados', Icon: CalendarDays },
  { label: 'Exercícios Interativos', Icon: ClipboardCheck },
  { label: 'Assistente IA', Icon: Bot },
  { label: 'Acompanhar Resultados', Icon: TrendingUp },
  { label: 'Preparação para Exames', Icon: Trophy },
  { label: 'Objetivos Académicos', Icon: Target },
]

function FeatureHighlights() {
  return (
    <section
      aria-label="Funcionalidades principais"
      className="mt-3"
      id="funcionalidades"
    >
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {features.map(({ label, Icon }) => (
          <li key={label}>
            <div className="flex h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border border-blue-100 bg-gradient-to-b from-white to-blue-50 px-1.5 py-1 text-center shadow-sm transition duration-200 ease-out motion-reduce:transition-none hover:z-10 hover:scale-[1.04] hover:shadow-md">
              <Icon
                aria-hidden="true"
                className="h-6 w-6 shrink-0 text-[#0878F9] sm:h-7 sm:w-7"
                strokeWidth={2.2}
              />
              <span className="text-[9px] font-semibold leading-tight text-blue-950 sm:text-[11px]">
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
