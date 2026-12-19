import { createContext } from 'react'
import type { AuthSession } from '../services/authService'

/** Chave de sessão usada para manter a autenticação no separador atual. */
export const SESSION_TOKEN_KEY = 'aprende-pt.session-token'

/** Estado e ações de autenticação partilhados pela interface. */
export type AuthContextValue = {
  session: AuthSession | null
  isRestoringSession: boolean
  sessionError: string | null
  signIn: (session: AuthSession) => void
  signOut: () => void
}

/** Contexto opcional, validado pelo hook antes de ser utilizado. */
export const AuthContext = createContext<AuthContextValue | undefined>(
  undefined,
)
