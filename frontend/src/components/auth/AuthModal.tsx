import { Eye, EyeOff, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { authService, type AuthSession } from '../../services/authService'
import {
  acceptEmailAliasInput,
  buildDemoEmailAddress,
  DEMO_EMAIL_DOMAIN,
  isValidEmailAlias,
} from './emailAlias'

/** Modo selecionado no modal de autenticação. */
export type AuthMode = 'login' | 'register'

/** Campos usados pelos formulários de entrada e registo. */
type AuthFormState = {
  name: string
  emailAlias: string
  password: string
  passwordConfirmation: string
}

/** Campos iniciais do formulário, reiniciados ao abrir ou trocar de modo. */
const EMPTY_FORM: AuthFormState = {
  name: '',
  emailAlias: '',
  password: '',
  passwordConfirmation: '',
}

type EmailAliasFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  autoFocus?: boolean
}

/** Propriedades de um campo de texto dos formulários de autenticação. */
type FormFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
  type?: 'text' | 'email' | 'password'
  autoComplete: string
  autoFocus?: boolean
  maxLength?: number
  showPassword?: boolean
  onTogglePassword?: () => void
}

/** Modal de autenticação ligado aos endpoints existentes do backend. */
type AuthModalProps = {
  mode: AuthMode
  onClose: () => void
  onSwitchMode: (mode: AuthMode) => void
  onAuthenticated: (session: AuthSession) => void
}

/** Campo acessível com alternância opcional para revelar a palavra-passe. */
function FormField({
  id,
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  autoComplete,
  autoFocus = false,
  maxLength,
  showPassword = false,
  onTogglePassword,
}: FormFieldProps) {
  const isPassword = type === 'password'
  const inputType = isPassword && showPassword ? 'text' : type

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label
        className="text-[11px] font-semibold uppercase tracking-wide text-slate-600"
        htmlFor={id}
      >
        {label}
      </label>
      <div className="relative">
        <input
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          className={`h-10 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100 ${
            isPassword ? 'pr-10' : ''
          }`}
          id={id}
          maxLength={maxLength}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          required
          type={inputType}
          value={value}
        />
        {isPassword && onTogglePassword && (
          <button
            aria-label={
              showPassword ? 'Ocultar palavra-passe' : 'Mostrar palavra-passe'
            }
            className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
            onClick={onTogglePassword}
            type="button"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" size={16} />
            ) : (
              <Eye aria-hidden="true" size={16} />
            )}
          </button>
        )}
      </div>
    </div>
  )
}

function EmailAliasField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoFocus = false,
}: EmailAliasFieldProps) {
  const domainId = `${id}-domain`

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label
        className="text-[11px] font-semibold uppercase tracking-wide text-slate-600"
        htmlFor={id}
      >
        {label}
      </label>
      <div className="flex h-10 min-w-0 items-center rounded-lg border border-slate-200 bg-slate-50 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100">
        <input
          aria-describedby={domainId}
          autoCapitalize="none"
          autoComplete="username"
          autoFocus={autoFocus}
          className="h-full min-w-0 flex-1 rounded-l-lg bg-transparent px-3 text-sm text-slate-900 outline-none"
          id={id}
          maxLength={64}
          name="username"
          onChange={(event) => {
            const alias = acceptEmailAliasInput(event.target.value)
            if (alias !== null) onChange(alias)
          }}
          placeholder={placeholder}
          required
          autoCorrect="off"
          spellCheck={false}
          type="text"
          value={value}
        />
        <span
          className="shrink-0 pr-2 text-sm text-blue-700"
          id={domainId}
        >
          @{DEMO_EMAIL_DOMAIN}
        </span>
      </div>
    </div>
  )
}

/** Valida os campos de forma alinhada com os limites da rota de autenticação. */
function validateForm(mode: AuthMode, form: AuthFormState): string | null {
  if (!isValidEmailAlias(form.emailAlias)) {
    return 'Indica um alias válido para o email.'
  }

  if (form.password.length === 0) {
    return 'Indica a palavra-passe.'
  }
  if (mode === 'register' && form.password.length < 6) {
    return 'A palavra-passe deve ter pelo menos 6 caracteres.'
  }
  if (new TextEncoder().encode(form.password).length > 72) {
    return 'A palavra-passe tem de ter até 72 bytes UTF-8.'
  }

  if (mode === 'login') return null

  if (form.name.trim().length === 0 || form.name.trim().length > 200) {
    return 'Indica o teu nome (até 200 caracteres).'
  }
  if (form.password !== form.passwordConfirmation) {
    return 'As palavras-passe não coincidem.'
  }

  return null
}

/** Apresenta o modal de login ou registo, conforme o modo escolhido. */
function AuthModal({
  mode,
  onClose,
  onSwitchMode,
  onAuthenticated,
}: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [form, setForm] = useState<AuthFormState>({ ...EMPTY_FORM })
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const isRegistering = mode === 'register'

  useEffect(() => {
    const dialog = dialogRef.current
    if (dialog && !dialog.open) {
      dialog.showModal()
    }
  }, [])

  /** Atualiza apenas o campo controlado que recebeu nova entrada. */
  function updateField(field: keyof AuthFormState, value: string) {
    setForm((currentForm) => ({ ...currentForm, [field]: value }))
  }

  /** Envia credenciais e comunica a sessão criada ao contexto da aplicação. */
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const validationError = validateForm(mode, form)
    if (validationError) {
      setErrorMessage(validationError)
      return
    }

    setErrorMessage(null)
    setIsSubmitting(true)
    try {
      const session = isRegistering
        ? await authService.registerStudent({
            name: form.name.trim(),
            email: buildDemoEmailAddress(form.emailAlias),
            password: form.password,
          })
        : await authService.login(
            buildDemoEmailAddress(form.emailAlias),
            form.password,
          )

      onAuthenticated(session)
      onClose()
    } catch (error: unknown) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível concluir a autenticação.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <dialog
      aria-labelledby="auth-modal-title"
      className="auth-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%_-_2rem)] max-w-xs overflow-y-auto rounded-2xl border border-blue-100 bg-white p-0 text-blue-950 shadow-2xl backdrop:bg-blue-950/35 backdrop:backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
      onClose={onClose}
      ref={dialogRef}
    >
      <div className={isRegistering ? 'p-4' : 'p-5 sm:p-6'}>
        <div
          className={`flex items-center justify-between gap-4 ${
            isRegistering ? 'mb-4' : 'mb-5'
          }`}
        >
          <h2 className="text-lg font-bold text-blue-950" id="auth-modal-title">
            {isRegistering ? 'Criar conta' : 'Entrar na conta'}
          </h2>
          <button
            aria-label="Fechar janela"
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
            onClick={onClose}
            type="button"
          >
            <X aria-hidden="true" size={18} />
          </button>
        </div>

        <form
          className={`flex flex-col ${isRegistering ? 'gap-3' : 'gap-4'}`}
          noValidate
          onSubmit={handleSubmit}
        >
          {isRegistering ? (
            <>
              <FormField
                autoComplete="name"
                autoFocus
                id="register-name"
                label="Nome completo *"
                maxLength={200}
                onChange={(value) => updateField('name', value)}
                placeholder="O teu nome"
                value={form.name}
              />
              <EmailAliasField
                id="register-email"
                label="Email *"
                onChange={(value) => updateField('emailAlias', value)}
                placeholder="nome de utilizador"
                value={form.emailAlias}
              />
              <div className="flex flex-col gap-4">
                <FormField
                  autoComplete="new-password"
                  id="register-password"
                  label="Palavra-passe *"
                  onChange={(value) => updateField('password', value)}
                  onTogglePassword={() => setShowPassword((visible) => !visible)}
                  placeholder="Mínimo de 6 caracteres"
                  showPassword={showPassword}
                  type="password"
                  value={form.password}
                />
                <FormField
                  autoComplete="new-password"
                  id="register-password-confirmation"
                  label="Confirmar palavra-passe *"
                  onChange={(value) =>
                    updateField('passwordConfirmation', value)
                  }
                  onTogglePassword={() => setShowPassword((visible) => !visible)}
                  placeholder="Repete a palavra-passe"
                  showPassword={showPassword}
                  type="password"
                  value={form.passwordConfirmation}
                />
              </div>
            </>
          ) : (
            <>
              <EmailAliasField
                autoFocus
                id="login-email"
                label="Email"
                onChange={(value) => updateField('emailAlias', value)}
                placeholder="nome de utilizador"
                value={form.emailAlias}
              />
              <FormField
                autoComplete="current-password"
                id="login-password"
                label="Palavra-passe"
                onChange={(value) => updateField('password', value)}
                onTogglePassword={() => setShowPassword((visible) => !visible)}
                placeholder="A tua palavra-passe"
                showPassword={showPassword}
                type="password"
                value={form.password}
              />
            </>
          )}

          {errorMessage && (
            <p
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
              role="alert"
            >
              {errorMessage}
            </p>
          )}

          <button
            className="min-h-10 w-full cursor-pointer rounded-xl border border-blue-600 bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-blue-700 hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:opacity-60"
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting
              ? isRegistering
                ? 'A criar conta...'
                : 'A entrar...'
              : isRegistering
                ? 'Criar conta'
                : 'Entrar'}
          </button>
        </form>

        <p
          className={`text-center text-xs text-slate-600 ${
            isRegistering ? 'mt-3' : 'mt-4'
          }`}
        >
          {isRegistering ? 'Já tens conta?' : 'Ainda não tens conta?'}{' '}
          <button
            className="cursor-pointer font-semibold text-blue-700 underline underline-offset-2 hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
            onClick={() =>
              onSwitchMode(isRegistering ? 'login' : 'register')
            }
            type="button"
          >
            {isRegistering ? 'Entrar' : 'Registar'}
          </button>
        </p>
      </div>
    </dialog>
  )
}

export default AuthModal
