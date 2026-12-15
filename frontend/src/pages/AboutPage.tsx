function AboutPage() {
  return (
    <section
      aria-labelledby="about-title"
      className="mx-auto w-[calc(100%_-_2rem)] max-w-[1160px] flex-1 py-12 sm:w-[calc(100%_-_3rem)] sm:py-16"
    >
      <h1
        className="text-3xl font-extrabold tracking-tight text-blue-950 sm:text-4xl"
        id="about-title"
      >
        Sobre a Aprende<span className="text-amber-500">+</span> PT
      </h1>
      <p className="mt-5 max-w-3xl text-base leading-relaxed text-blue-950/85 sm:text-lg">
        A Aprende+ PT é uma plataforma de educação personalizada impulsionada
        por Inteligência Artificial, que adapta planos de estudo, exercícios e
        acompanhamento escolar ao perfil e ritmo de cada aluno em Portugal.
      </p>
    </section>
  )
}

export default AboutPage
