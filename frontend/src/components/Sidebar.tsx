import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router'
import logo from '../assets/logo.png'
import { useAuth } from '../context/useAuth'
import Skeleton from './Skeleton'
import SessionFooter from './auth/SessionFooter'
import { getSidebarMenuItems } from './sidebarMenuItems'

function Sidebar() {
  const [collapsed, setCollapsed] = useState(false)
  const { session, isRestoringSession } = useAuth()
  const menuItems = getSidebarMenuItems(session?.user.userType ?? null)
  const activeItemClass = 'bg-[#0055CC]/10 text-[#0055CC]'
  const inactiveItemClass = 'text-blue-950 hover:bg-[#0055CC]/10 hover:text-[#0055CC]'

  return (
    <aside
      className={`flex shrink-0 flex-col border-r border-blue-100 bg-gradient-to-b from-white to-blue-50 transition-[width] duration-100 ease-in-out ${
        collapsed
          ? 'w-20 p-2'
          : 'w-[clamp(9rem,18vw,13rem)] p-2 sm:p-3 sm:pb-2'
      }`}
    >
      <Link
        aria-label="Aprende+ PT - Início"
        className={`mb-2 flex min-h-16 items-center rounded-lg bg-white ${
          collapsed ? 'justify-center px-0' : 'gap-2 px-1.5 sm:gap-2.5 sm:px-2'
        }`}
        to="/"
      >
        <img
          alt=""
          className={`shrink-0 object-contain ${
            collapsed ? 'h-10 w-10' : 'h-12 w-12 sm:h-14 sm:w-14'
          }`}
          src={logo}
        />
        {!collapsed && (
          <span className="whitespace-nowrap text-[11px] font-bold tracking-tight text-blue-950 sm:text-base">
            Aprende<span className="text-amber-500">+</span> PT
          </span>
        )}
      </Link>

      <button
        aria-controls="primary-navigation"
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
        className={`mb-7 flex min-h-9 items-center rounded-lg text-blue-950 transition-colors hover:bg-[#0055CC]/10 hover:text-[#0055CC] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0878F9] ${
          collapsed ? 'w-full justify-center px-0' : 'gap-2 px-2'
        }`}
        onClick={() => setCollapsed(!collapsed)}
        title={collapsed ? 'Expandir menu' : undefined}
        type="button"
      >
        {collapsed ? (
          <ChevronRight aria-hidden="true" size={18} />
        ) : (
          <ChevronLeft aria-hidden="true" size={18} />
        )}
        {!collapsed && <span className="text-xs font-medium">Recolher menu</span>}
      </button>

      <nav
        aria-label="Navegação principal"
        aria-busy={isRestoringSession}
        className="flex-1"
        id="primary-navigation"
      >
        <ul
          aria-hidden={isRestoringSession}
          className="space-y-1 text-[10px] font-medium sm:text-xs"
        >
          {isRestoringSession
            ? Array.from({ length: 7 }, (_, index) => (
                <li key={`menu-skeleton-${index}`}>
                  <div
                    className={`flex min-h-9 items-center rounded-lg ${
                      collapsed
                        ? 'w-full justify-center px-0'
                        : 'gap-2 pl-3.5 pr-2'
                    }`}
                  >
                    <Skeleton className="block h-3.5 w-3.5 shrink-0 rounded-sm" />
                    {!collapsed && (
                      <Skeleton className="block h-3 w-20 rounded-sm sm:w-28" />
                    )}
                  </div>
                </li>
              ))
            : menuItems.map(({ label, to, Icon }) => (
                <li key={label}>
                  {to ? (
                    <NavLink
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        [
                          'flex min-h-9 items-center rounded-lg transition-colors duration-150 ease-in-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0878F9]',
                          collapsed
                            ? 'w-full justify-center px-0'
                            : 'gap-1.5 pl-3 pr-1.5 sm:gap-2 sm:pl-3.5 sm:pr-2',
                          isActive ? activeItemClass : inactiveItemClass,
                        ].join(' ')
                      }
                      end={to === '/'}
                      to={to}
                    >
                      <Icon aria-hidden="true" className="shrink-0" size={14} />
                      <span className={collapsed ? 'sr-only' : 'whitespace-nowrap'}>
                        {label}
                      </span>
                    </NavLink>
                  ) : (
                    <span
                      aria-disabled="true"
                      className={[
                        'flex min-h-9 items-center rounded-lg',
                        collapsed
                          ? 'w-full justify-center px-0'
                          : 'gap-1.5 pl-3 pr-1.5 sm:gap-2 sm:pl-3.5 sm:pr-2',
                        inactiveItemClass,
                      ].join(' ')}
                      title={collapsed ? label : undefined}
                    >
                      <Icon aria-hidden="true" className="shrink-0" size={14} />
                      <span className={collapsed ? 'sr-only' : 'whitespace-nowrap'}>
                        {label}
                      </span>
                    </span>
                  )}
                </li>
              ))}
        </ul>
      </nav>
      <SessionFooter collapsed={collapsed} />
    </aside>
  )
}

export default Sidebar
