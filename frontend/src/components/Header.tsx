import logo from '../assets/logo.png'

function Header() {
  return (
    <header className="w-full border-b border-blue-100 bg-white">
      <div className="mx-auto flex h-16 w-[calc(100%_-_2rem)] max-w-7xl items-center justify-between sm:h-20 sm:w-[calc(100%_-_3rem)]">
        <a
          aria-label="Aprende+ PT - Início"
          className="flex shrink-0 items-center gap-2"
          href="/"
        >
          <img alt="" className="h-10 w-10 object-contain" src={logo} />
          <span className="text-sm font-bold tracking-tight text-blue-950 sm:text-base">
            Aprende<span className="text-amber-500">+</span> PT
          </span>
        </a>

        <button
          className="rounded-full bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
          type="button"
        >
          Entrar
        </button>
      </div>
    </header>
  )
}

export default Header
