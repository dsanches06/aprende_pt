import { describe, expect, it } from 'vitest'
import {
  getPasswordValidity,
  isAuthFormValid,
} from '../src/components/auth/authFormValidation'

const validRegistration = {
  name: 'Dani Sanches',
  emailAlias: 'dani',
  password: '1234',
  passwordConfirmation: '1234',
}

describe('authentication form validation', () => {
  it('marks empty passwords neutral and enforces the four-character minimum', () => {
    expect(getPasswordValidity('')).toBeNull()
    expect(getPasswordValidity('123')).toBe(false)
    expect(getPasswordValidity('1234')).toBe(true)
    expect(getPasswordValidity('é'.repeat(37))).toBe(false)
  })

  it('requires a valid alias and a four-character password for login', () => {
    expect(
      isAuthFormValid('login', {
        ...validRegistration,
        emailAlias: '',
      }),
    ).toBe(false)
    expect(
      isAuthFormValid('login', {
        ...validRegistration,
        password: '123',
      }),
    ).toBe(false)
    expect(isAuthFormValid('login', validRegistration)).toBe(true)
  })

  it('requires registration fields and matching passwords', () => {
    expect(
      isAuthFormValid('register', {
        ...validRegistration,
        passwordConfirmation: '123',
      }),
    ).toBe(false)
    expect(
      isAuthFormValid('register', {
        ...validRegistration,
        name: '',
      }),
    ).toBe(false)
    expect(isAuthFormValid('register', validRegistration)).toBe(true)
  })
})
