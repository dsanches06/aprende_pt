import { ArrowRight, BarChart3, CalendarDays, Star, Target } from 'lucide-react'

const plans = [
  {
    title: 'Plano Básico',
    description: 'Estudo essencial para o teu progresso.',
    Icon: Target,
    cardClass:
      'border-teal-100 from-teal-50 to-emerald-100/70',
    iconClass: 'bg-teal-500 text-white',
  },
  {
    title: 'Plano Avançado',
    description: 'Aprofunda os teus conhecimentos.',
    Icon: Star,
    cardClass:
      'border-blue-100 from-blue-50 to-indigo-100/80',
    iconClass: 'bg-blue-500 text-white',
  },
  {
    title: 'Plano de Exames',
    description: 'Prepara-te para os teus exames.',
    Icon: BarChart3,
    cardClass:
      'border-violet-100 from-violet-50 to-fuchsia-100/60',
    iconClass: 'bg-violet-500 text-white',
  },
]

function StudyPlans() {
  return (
    <section
      aria-labelledby="study-plans-title"
      className="bg-gradient-to-br from-white via-blue-50/70 to-white py-6 sm:py-7"
      id="planos-de-estudo"
    >
      <div className="mx-auto w-[calc(100%_-_2rem)] max-w-[1160px] sm:w-[calc(100%_-_3rem)]">
        <div className="mb-3 flex items-center justify-between gap-4">
          <h3
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-blue-950 sm:text-xl"
            id="study-plans-title"
          >
            <CalendarDays
              aria-hidden="true"
              className="h-5 w-5 shrink-0 text-blue-950 sm:h-6 sm:w-6"
            />
            Planos de Estudo
          </h3>
          <span className="mr-5 flex shrink-0 cursor-pointer items-center gap-1.5 text-xs font-semibold text-blue-800 sm:mr-6 sm:text-sm lg:mr-12">
            Ver Todos
            <span className="group inline-flex cursor-pointer">
              <ArrowRight
                aria-hidden="true"
                className="h-3.5 w-3.5 transition-transform duration-200 ease-out group-hover:scale-125 sm:h-4 sm:w-4"
              />
            </span>
          </span>
        </div>

        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {plans.map(({ title, description, Icon, cardClass, iconClass }) => (
            <li className="last:lg:pr-6" key={title}>
              <article
                className={`flex min-h-[112px] items-center gap-2 rounded-2xl border bg-gradient-to-r p-3 sm:p-4 ${cardClass}`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full shadow-sm sm:h-9 sm:w-9 ${iconClass}`}
                >
                  <Icon
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={2}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold leading-tight text-blue-950 sm:text-base">
                    {title}
                  </h4>
                  <p className="mt-1 text-xs leading-4 text-blue-800 sm:text-[13px] sm:leading-5">
                    {description}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/50 text-blue-900 transition-transform duration-200 ease-out hover:scale-110"
                >
                  <ArrowRight className="h-4 w-4" />
                </span>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default StudyPlans
