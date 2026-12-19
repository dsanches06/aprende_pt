import { describe, expect, it } from 'vitest'
import {
  acceptEmailAliasInput,
  buildDemoEmailAddress,
  DEMO_EMAIL_DOMAIN,
  isValidEmailAlias,
} from '../src/components/auth/emailAlias'

describe('email aliases', () => {
  it('builds a project email address from an alias', () => {
    expect(buildDemoEmailAddress('Dani')).toBe(
      `dani@${DEMO_EMAIL_DOMAIN}`,
    )
  })

  it('accepts supported aliases and rejects full emails or invalid characters', () => {
    expect(isValidEmailAlias('dani.sanches-1')).toBe(true)
    expect(isValidEmailAlias('dani@example.com')).toBe(false)
    expect(isValidEmailAlias('dani sanches')).toBe(false)
    expect(isValidEmailAlias('a'.repeat(65))).toBe(false)
  })

  it('keeps only the alias when a full email is entered', () => {
    expect(acceptEmailAliasInput('dani.sanches')).toBe('dani.sanches')
    expect(acceptEmailAliasInput('dani@gmail.com')).toBe('dani')
  })
})
