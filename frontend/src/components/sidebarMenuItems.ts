import {
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FileText,
  House,
  Info,
  LayoutDashboard,
  LibraryBig,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { AuthUser } from '../services/authService'

type MenuItem = {
  label: string
  to?: string
  Icon: LucideIcon
}

const publicMenuItems: MenuItem[] = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Biblioteca', to: '/biblioteca', Icon: LibraryBig },
  { label: 'Sobre', to: '/sobre', Icon: Info },
]

const studentMenuItems: MenuItem[] = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Biblioteca', to: '/biblioteca', Icon: LibraryBig },
  { label: 'Dashboard', Icon: LayoutDashboard },
  { label: 'Plano de Estudo', Icon: BookOpen },
  { label: 'Exercícios', Icon: ClipboardCheck },
  { label: 'Resultados', Icon: BarChart3 },
  { label: 'Relatórios', Icon: FileText },
  { label: 'Sobre', to: '/sobre', Icon: Info },
]

const teacherMenuItems: MenuItem[] = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Biblioteca', to: '/biblioteca', Icon: LibraryBig },
  {
    label: 'Planos de Estudo',
    to: '/professor/planos-de-estudo',
    Icon: BookOpen,
  },
  { label: 'Avaliações', Icon: ClipboardCheck },
  { label: 'Análises', Icon: BarChart3 },
  { label: 'Painel do Professor', to: '/professor', Icon: UserRound },
  { label: 'Sobre', to: '/sobre', Icon: Info },
]

export function getSidebarMenuItems(
  userType: AuthUser['userType'] | null,
): MenuItem[] {
  if (userType === 'teacher') return teacherMenuItems
  if (userType === 'student') return studentMenuItems
  return publicMenuItems
}
