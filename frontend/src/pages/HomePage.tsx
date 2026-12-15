import { ArrowRight, Info } from 'lucide-react'
import { Link } from 'react-router'
import heroImage from '../assets/hero.png'
import FeatureHighlights from '../components/FeatureHighlights'

function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <section
        aria-labelledby="home-title"
        className="relative isolate flex w-full flex-1 flex-col overflow-hidden bg-gradient-to-br from-blue-50 via-white to-blue-100 lg:h-[380px] lg:flex-none"
        id="inicio"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 -z-10 h-72 w-72 rounded-full bg-blue-200/50 blur-3xl"
        />

        <div className="mx-auto grid w-[calc(100%_-_2rem)] max-w-[1160px] flex-1 grid-cols-1 items-center gap-6 py-7 sm:w-[calc(100%_-_3rem)] sm:py-9 lg:grid-cols-[.9fr_1.1fr] lg:gap-0">
          <div className="relative z-10 max-w-xl">
            <p className="inline-flex rounded-full border border-blue-100 bg-white/80 px-3 py-1 text-xs font-semibold text-blue-800">
              Aprendizagem personalizada com Inteligência Artificial
            </p>
            <h1
              className="mt-5 text-4xl font-extrabold leading-none tracking-tight text-blue-950 sm:text-5xl lg:text-6xl"
              id="home-title"
            >
              Aprende<span className="text-amber-500">+</span> PT
            </h1>
            <p className="mt-3 text-2xl font-bold leading-tight tracking-tight text-blue-950 sm:text-3xl lg:text-[28px]">
              Educação Personalizada para Todos
            </p>
            <p className="mt-4 max-w-md text-justify text-sm leading-relaxed text-blue-950/85 sm:text-base">
              Estuda de forma inteligente, com o apoio da IA, e alcança os teus
              objetivos académicos através de planos de estudo personalizados,
              aulas interativas e preparação para exames.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-blue-700 px-5 text-sm font-semibold text-white shadow-md disabled:cursor-default disabled:opacity-100"
                disabled
                title="Disponível em breve"
                type="button"
              >
                Começar Agora
                <ArrowRight aria-hidden="true" size={17} />
              </button>
              <Link
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-blue-200 bg-white/90 px-5 text-sm font-semibold text-blue-950 transition-colors hover:border-blue-300 hover:bg-blue-50"
                to="/sobre"
              >
                <Info aria-hidden="true" size={16} />
                Saber Mais
              </Link>
            </div>
          </div>

          <img
            alt="Aluno a estudar com auscultadores, caderno e computador"
            className="mx-auto mt-5 w-full max-w-[500px] object-contain sm:max-h-[340px] lg:mt-0 lg:ml-auto lg:mr-0 lg:w-[86%] lg:max-h-[400px] lg:max-w-none lg:translate-x-7"
            src={heroImage}
          />
        </div>
      </section>
      <FeatureHighlights />
    </div>
  )
}

export default HomePage
