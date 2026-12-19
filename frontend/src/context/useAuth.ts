import { useContext } from 'react'
import { AuthContext, type AuthContextValue } from './auth-context'

/** Obtém o estado de autenticação e falha claramente fora do fornecedor. */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth tem de ser utilizado dentro de AuthProvider.')
  }
  return context
}
