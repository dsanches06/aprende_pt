import { useState } from 'react'
import heroImage from '../assets/hero.png'
import AuthActions from '../components/auth/AuthActions'
import AuthModal, { type AuthMode } from '../components/auth/AuthModal'
import FeatureHighlights from '../components/FeatureHighlights'
import FeatureWave from '../components/FeatureWave'
import StudyPlans from '../components/StudyPlans'
import { useAuth } from '../context/useAuth'

function HomePage() {
  const [authMode, setAuthMode] = useState<AuthMode | null>(null)
  const { signIn } = useAuth()

  return (
    <div className="flex flex-1 flex-col">
      <section
        aria-labelledby="home-title"
        className="relative isolate flex w-full flex-1 flex-col overflow-hidden bg-gradient-to-br from-blue-50 via-white to-blue-100 lg:h-[460px] lg:flex-none"
        id="inicio"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 -z-10 h-72 w-72 rounded-full bg-blue-200/50 blur-3xl"
        />

        <div className="mx-auto flex w-[calc(100%_-_2rem)] max-w-[1160px] flex-wrap items-center justify-between gap-3 pt-4 sm:w-[calc(100%_-_3rem)] sm:pt-5">
          <p className="inline-flex h-7 items-center rounded-full border border-blue-100 bg-white/80 px-3 text-xs font-semibold text-blue-800">
            Aprendizagem personalizada com Inteligência Artificial
          </p>
          <AuthActions onOpenAuth={setAuthMode} />
        </div>

        <div className="mx-auto grid w-[calc(100%_-_2rem)] max-w-[1160px] flex-1 grid-cols-1 items-center gap-6 py-5 sm:w-[calc(100%_-_3rem)] sm:py-7 lg:w-[calc(100%_-_3rem)] lg:grid-cols-[.9fr_1.1fr] lg:gap-0">
          <div className="relative z-10 max-w-xl lg:-translate-y-1.5">
            <h1
              className="text-4xl font-extrabold leading-none tracking-tight text-blue-950 sm:text-5xl lg:text-6xl"
              id="home-title"
            >
              Aprende<span className="text-amber-500">+</span> PT
            </h1>
            <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-blue-950 sm:text-3xl lg:text-[28px]">
              Educação Personalizada para Todos
            </h2>
            <p className="mt-4 text-justify text-sm leading-relaxed text-blue-950/85 sm:text-base">
              Estuda de forma inteligente, com o apoio da IA, e alcança os teus
              objetivos académicos através de planos de estudo personalizados,
              aulas interativas e preparação para exames.
            </p>
            <FeatureHighlights />
          </div>

          <img
            alt="Aluno a estudar com um robô, auscultadores, caderno, computador e recursos educativos digitais"
            className="mx-auto mt-5 w-full max-w-[500px] object-contain sm:max-h-[340px] lg:mt-0 lg:ml-auto lg:mr-0 lg:w-full lg:max-h-[360px] lg:max-w-[550px] lg:translate-y-0.5"
            src={heroImage}
          />
        </div>
      </section>
      {authMode && (
        <AuthModal
          key={authMode}
          mode={authMode}
          onAuthenticated={signIn}
          onClose={() => setAuthMode(null)}
          onSwitchMode={setAuthMode}
        />
      )}
      <StudyPlans />
      <FeatureWave />
    </div>
  )
}

export default HomePage
