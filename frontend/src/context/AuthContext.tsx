import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { authService, type AuthSession } from '../services/authService'
import { AuthContext, SESSION_TOKEN_KEY } from './auth-context'

/** Propriedades do fornecedor de autenticação da aplicação. */
type AuthProviderProps = {
  children: ReactNode
}

/** Fornece a sessão e valida qualquer token guardado no separador atual. */
export function AuthProvider({ children }: AuthProviderProps) {
  const [session, setSession] = useState<AuthSession | null>(null)
  const [isRestoringSession, setIsRestoringSession] = useState(
    () => window.sessionStorage.getItem(SESSION_TOKEN_KEY) !== null,
  )
  const [sessionError, setSessionError] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    /** Token guardado pela sessão anterior do separador, se existir. */
    const storedToken = window.sessionStorage.getItem(SESSION_TOKEN_KEY)

    if (!storedToken) {
      return () => {
        isMounted = false
      }
    }

    authService
      .getCurrentUser(storedToken)
      .then((user) => {
        if (isMounted) {
          setSession({ token: storedToken, user })
        }
      })
      .catch((error: unknown) => {
        if (!isMounted) return

        window.sessionStorage.removeItem(SESSION_TOKEN_KEY)
        setSessionError(
          error instanceof Error
            ? error.message
            : 'Não foi possível validar a sessão atual.',
        )
      })
      .finally(() => {
        if (isMounted) {
          setIsRestoringSession(false)
        }
      })

    return () => {
      isMounted = false
    }
  }, [])

  const signIn = useCallback((nextSession: AuthSession) => {
    window.sessionStorage.setItem(SESSION_TOKEN_KEY, nextSession.token)
    setSession(nextSession)
    setSessionError(null)
  }, [])

  const signOut = useCallback(() => {
    window.sessionStorage.removeItem(SESSION_TOKEN_KEY)
    setSession(null)
    setSessionError(null)
  }, [])

  /** Valor memoizado para evitar atualizações desnecessárias dos consumidores. */
  const contextValue = useMemo(
    () => ({
      session,
      isRestoringSession,
      sessionError,
      signIn,
      signOut,
    }),
    [session, isRestoringSession, sessionError, signIn, signOut],
  )

  return (
    <AuthContext.Provider value={contextValue}>{children}</AuthContext.Provider>
  )
}
