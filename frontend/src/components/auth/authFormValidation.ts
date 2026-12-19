import { isValidEmailAlias } from './emailAlias'

export type AuthFormValues = {
  name: string
  emailAlias: string
  password: string
  passwordConfirmation: string
}

export function getPasswordValidity(password: string): boolean | null {
  if (password.length === 0) return null
  return password.length >= 4 && new TextEncoder().encode(password).length <= 72
}

export function isAuthFormValid(
  mode: 'login' | 'register',
  form: AuthFormValues,
): boolean {
  if (!isValidEmailAlias(form.emailAlias)) return false
  if (getPasswordValidity(form.password) !== true) return false
  if (mode === 'login') return true

  return (
    form.name.trim().length > 0 &&
    form.name.trim().length <= 200 &&
    form.password === form.passwordConfirmation
  )
}
