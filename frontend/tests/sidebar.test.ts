import { describe, expect, it } from 'vitest'
import { getSidebarMenuItems } from '../src/components/sidebarMenuItems'

describe('sidebar menu by user type', () => {
  it('shows only the public navigation when signed out', () => {
    expect(getSidebarMenuItems(null).map(({ label }) => label)).toEqual([
      'Início',
      'Biblioteca',
      'Sobre',
    ])
  })

  it('shows the student navigation for student accounts', () => {
    expect(getSidebarMenuItems('student').map(({ label }) => label)).toEqual([
      'Início',
      'Biblioteca',
      'Dashboard',
      'Plano de Estudo',
      'Exercícios',
      'Resultados',
      'Relatórios',
      'Sobre',
    ])
  })

  it('shows the teacher navigation with its panel route', () => {
    const items = getSidebarMenuItems('teacher')

    expect(items.map(({ label }) => label)).toEqual([
      'Início',
      'Biblioteca',
      'Planos de Estudo',
      'Avaliações',
      'Análises',
      'Painel do Professor',
      'Sobre',
    ])
    expect(items.find(({ label }) => label === 'Painel do Professor')?.to).toBe(
      '/professor',
    )
  })
})
