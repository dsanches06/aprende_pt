import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileText,
  House,
  Info,
  LayoutDashboard,
} from 'lucide-react'
import { Link, NavLink } from 'react-router'
import logo from '../assets/logo.png'

const menuItems = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Dashboard', Icon: LayoutDashboard },
  { label: 'Plano de Estudo', Icon: BookOpen },
  { label: 'Exercícios', Icon: ClipboardCheck },
  { label: 'Resultados', Icon: BarChart3 },
  { label: 'Relatórios', Icon: FileText },
  { label: 'Sobre', to: '/sobre', Icon: Info },
]

function Sidebar() {
  return (
    <aside className="flex w-[clamp(9rem,18vw,13rem)] shrink-0 flex-col border-r border-blue-100 bg-gradient-to-b from-white to-blue-50 p-2 sm:p-3">
      <Link
        aria-label="Aprende+ PT - Início"
        className="mb-6 flex min-h-16 items-center gap-2 rounded-lg bg-white px-1.5 sm:gap-2.5 sm:px-2"
        to="/"
      >
        <img
          alt=""
          className="h-12 w-12 shrink-0 object-contain sm:h-14 sm:w-14"
          src={logo}
        />
        <span className="whitespace-nowrap text-[11px] font-bold tracking-tight text-blue-950 sm:text-base">
          Aprende<span className="text-amber-500">+</span> PT
        </span>
      </Link>

      <nav aria-label="Navegação principal" className="flex-1">
        <ul className="space-y-1 text-[10px] font-medium sm:text-xs">
          {menuItems.map(({ label, to, Icon }) => (
            <li key={label}>
              {to ? (
                <NavLink
                  className={({ isActive }) =>
                    `flex min-h-9 items-center gap-1.5 rounded-lg pl-3 pr-1.5 transition-colors duration-150 ease-in-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0878F9] sm:gap-2 sm:pl-3.5 sm:pr-2 ${
                      isActive
                        ? 'bg-[#0055CC]/10 text-[#0055CC]'
                        : 'text-blue-950 hover:bg-[#0055CC]/10 hover:text-[#0055CC]'
                    }`
                  }
                  end={to === '/'}
                  to={to}
                >
                  <Icon aria-hidden="true" className="shrink-0" size={14} />
                  <span className="whitespace-nowrap">{label}</span>
                </NavLink>
              ) : (
                <span
                  aria-disabled="true"
                  className="flex min-h-9 items-center gap-1.5 rounded-lg pl-3 pr-1.5 text-blue-950 sm:gap-2 sm:pl-3.5 sm:pr-2"
                >
                  <Icon aria-hidden="true" className="shrink-0" size={14} />
                  <span className="whitespace-nowrap">{label}</span>
                </span>
              )}
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  )
}

export default Sidebar
