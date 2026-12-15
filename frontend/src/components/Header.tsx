import { Link } from 'react-router'
import logo from '../assets/logo.png'

const menuItems = [
  { label: 'Início', to: '/' },
  { label: 'Funcionalidades' },
  { label: 'Planos' },
]

function Header() {
  return (
    <header className="w-full border-b border-blue-100 bg-white">
      <div className="mx-auto flex w-[calc(100%_-_2rem)] max-w-7xl flex-wrap items-center justify-between gap-y-1 py-2 sm:h-20 sm:w-[calc(100%_-_3rem)] sm:flex-nowrap sm:gap-6 sm:py-0">
        <Link
          aria-label="Aprende+ PT - Início"
          className="flex shrink-0 items-center gap-2"
          to="/"
        >
          <img alt="" className="h-10 w-10 object-contain" src={logo} />
          <span className="text-sm font-bold tracking-tight text-blue-950 sm:text-base">
            Aprende<span className="text-amber-500">+</span> PT
          </span>
        </Link>

        <nav
          aria-label="Menu informativo"
          className="order-3 w-full overflow-x-auto sm:order-none sm:w-auto sm:flex-1"
        >
          <ul className="flex items-center justify-center gap-5 whitespace-nowrap py-1 text-[11px] font-medium text-blue-950 sm:gap-7 sm:text-xs">
            {menuItems.map(({ label, to }) => (
              <li key={label}>
                {to ? (
                  <Link className="transition-colors hover:text-blue-700" to={to}>
                    {label}
                  </Link>
                ) : (
                  <span>{label}</span>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <button
          className="order-2 rounded-full bg-blue-700 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-800 sm:order-none"
          type="button"
        >
          Entrar
        </button>
      </div>
    </header>
  )
}

export default Header
