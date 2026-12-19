import {
  BarChart3,
  BookOpen,
  CircleHelp,
  ClipboardCheck,
  FileText,
  House,
  Info,
  LayoutDashboard,
  LibraryBig,
  Settings,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { AuthUser } from '../services/authService'

type MenuItem = {
  label: string
  to?: string
  Icon: LucideIcon
  selected?: boolean
}

const publicMenuItems: MenuItem[] = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Sobre', to: '/sobre', Icon: Info },
]

const studentMenuItems: MenuItem[] = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Dashboard', Icon: LayoutDashboard },
  { label: 'Plano de Estudo', Icon: BookOpen },
  { label: 'Exercícios', Icon: ClipboardCheck },
  { label: 'Resultados', Icon: BarChart3 },
  { label: 'Relatórios', Icon: FileText },
  { label: 'Sobre', to: '/sobre', Icon: Info },
]

const teacherMenuItems: MenuItem[] = [
  { label: 'Início', to: '/', Icon: House },
  { label: 'Biblioteca', Icon: LibraryBig },
  { label: 'Planos de Estudo', Icon: BookOpen },
  { label: 'Avaliações', Icon: ClipboardCheck },
  { label: 'Análises', Icon: BarChart3 },
  { label: 'Painel do Professor', Icon: UserRound, selected: true },
  { label: 'Definições', Icon: Settings },
  { label: 'Ajuda', Icon: CircleHelp },
]

export function getSidebarMenuItems(
  userType: AuthUser['userType'] | null,
): MenuItem[] {
  if (userType === 'teacher') return teacherMenuItems
  if (userType === 'student') return studentMenuItems
  return publicMenuItems
}
