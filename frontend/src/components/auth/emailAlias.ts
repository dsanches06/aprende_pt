const EMAIL_ALIAS_PATTERN = /^[A-Za-z0-9._+-]{1,64}$/

export const DEMO_EMAIL_DOMAIN = 'aprende-pt.local'

export function isValidEmailAlias(value: string): boolean {
  return EMAIL_ALIAS_PATTERN.test(value.trim())
}

export function acceptEmailAliasInput(value: string): string | null {
  const alias = value.split('@', 1)[0] ?? ''
  return /^[A-Za-z0-9._+-]*$/.test(alias) ? alias : null
}

export function buildDemoEmailAddress(alias: string): string {
  return `${alias.trim().toLowerCase()}@${DEMO_EMAIL_DOMAIN}`
}
