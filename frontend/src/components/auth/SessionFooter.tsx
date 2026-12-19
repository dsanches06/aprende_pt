import { LogOut, UserRound } from 'lucide-react'
import { useAuth } from '../../context/useAuth'
import Skeleton from '../Skeleton'

type SessionFooterProps = {
  collapsed: boolean
}

/** Identidade e saída da sessão no rodapé da navegação autenticada. */
function SessionFooter({ collapsed }: SessionFooterProps) {
  const { session, signOut, isRestoringSession } = useAuth()

  if (isRestoringSession) {
    return (
      <div
        aria-hidden="true"
        className="mt-auto -translate-y-[46px] border-t border-blue-100 pt-3"
      >
        <div
          className={`${
            collapsed
              ? 'flex min-h-[100px] flex-col items-center justify-between py-2'
              : 'flex min-h-[100px] flex-col justify-between rounded-xl border border-blue-200 bg-white/80 p-2'
          }`}
        >
          <div
            className={`flex min-w-0 items-center ${
              collapsed ? 'justify-center' : 'gap-2'
            }`}
          >
            <Skeleton className="block h-8 w-8 shrink-0 rounded-full" />
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <Skeleton className="mb-1 block h-3 w-24 max-w-full rounded-sm" />
                <Skeleton className="block h-2.5 w-16 rounded-sm" />
              </span>
            )}
          </div>
          <Skeleton
            className={
              collapsed
                ? 'block h-8 w-8 rounded-full'
                : 'mt-2 block h-8 w-full rounded-lg'
            }
          />
        </div>
      </div>
    )
  }

  if (!session) return null

  const roleLabel =
    session.user.userType === 'teacher' ? 'Professor' : 'Aluno'
  const initials = session.user.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  return (
    <div
      className="mt-auto -translate-y-[46px] border-t border-blue-100 pt-3"
    >
      <div
        className={`${
          collapsed
            ? 'flex min-h-[100px] flex-col items-center justify-between py-2'
            : 'flex min-h-[100px] flex-col justify-between rounded-xl border border-blue-200 bg-white/80 p-2'
        }`}
      >
        <div
          className={`flex min-w-0 items-center ${
            collapsed ? 'justify-center' : 'gap-2'
          }`}
        >
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white"
          >
            {initials || <UserRound size={15} />}
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1">
              <span
                className="block truncate text-xs font-semibold text-blue-950"
                title={session.user.name}
              >
                {session.user.name}
              </span>
              <span className="block truncate text-[11px] text-blue-700">
                {roleLabel}
              </span>
            </span>
          )}
        </div>
        <button
          aria-label="Sair"
          className={
            collapsed
              ? 'inline-flex h-8 w-8 items-center justify-center rounded-full text-blue-800 transition-colors hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
              : 'mt-2 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-white px-2 text-xs font-semibold text-blue-800 transition-colors hover:border-blue-400 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600'
          }
          onClick={signOut}
          title={collapsed ? 'Sair' : undefined}
          type="button"
        >
          <LogOut aria-hidden="true" size={14} />
          {!collapsed && <span>Sair</span>}
        </button>
      </div>
    </div>
  )
}

export default SessionFooter
