import { House, Info } from 'lucide-react'
import { Link, NavLink } from 'react-router'
import logo from '../assets/logo.png'

const menuItems = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Sobre', to: '/sobre', Icon: Info },
]

function Header() {
  return (
    <header className="w-full border-b border-blue-100 bg-white">
      <div className="mx-auto flex h-16 w-[calc(100%_-_2rem)] max-w-[1160px] flex-wrap items-center justify-between gap-y-1 py-2 sm:h-20 sm:w-[calc(100%_-_3rem)] sm:flex-nowrap sm:gap-6 sm:py-0">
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
          <ul className="flex items-center justify-center gap-2 whitespace-nowrap py-1 text-[11px] font-medium sm:gap-3 sm:text-xs">
            {menuItems.map(({ label, to, Icon }) => (
              <li key={label}>
                <NavLink
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-full px-3 py-2 transition-colors duration-150 ease-in-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0878F9] ${
                      isActive
                        ? 'bg-[#0055CC] text-white shadow-sm'
                        : 'text-blue-950 hover:bg-[#0055CC]/10 hover:text-[#0055CC]'
                    }`
                  }
                  end={to === '/'}
                  to={to}
                >
                  <Icon aria-hidden="true" size={15} strokeWidth={2} />
                  <span>
                    {label}
                  </span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

      </div>
    </header>
  )
}

export default Header
