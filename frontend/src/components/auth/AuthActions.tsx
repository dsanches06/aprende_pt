import { LogIn, UserPlus } from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import type { AuthMode } from './AuthModal'

/** Propriedades dos controlos de autenticação mostrados no cabeçalho. */
type AuthActionsProps = {
  onOpenAuth: (mode: AuthMode) => void
}

/** Apresenta ações para visitantes ou o estado da conta autenticada. */
function AuthActions({ onOpenAuth }: AuthActionsProps) {
  const { session, isRestoringSession, sessionError } = useAuth()
  if (session) return null

  return (
    <div className="flex w-[324px] max-w-full flex-wrap items-center justify-end gap-2 sm:mr-6">
      {isRestoringSession ? (
        <span
          aria-live="polite"
          className="inline-flex h-7 items-center rounded-full border border-blue-100 bg-white/80 px-3 text-xs font-medium text-blue-800"
        >
          A validar sessão...
        </span>
      ) : (
        <>
          <button
            className="inline-flex h-7 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-blue-200 bg-white/80 px-3 text-xs font-semibold text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            onClick={() => onOpenAuth('login')}
            type="button"
          >
            <LogIn aria-hidden="true" size={15} />
            Entrar
          </button>
          <button
            className="inline-flex h-7 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-blue-600 bg-blue-600 px-3 text-xs font-semibold text-white transition-colors hover:border-blue-700 hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            onClick={() => onOpenAuth('register')}
            type="button"
          >
            <UserPlus aria-hidden="true" size={15} />
            Registar
          </button>
        </>
      )}
      {sessionError && (
        <p className="basis-full text-right text-xs text-red-700" role="alert">
          Não foi possível validar a sessão: {sessionError}
        </p>
      )}
    </div>
  )
}

export default AuthActions
