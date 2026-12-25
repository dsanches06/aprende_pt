import {
  BrainCircuit,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  CircleAlert,
  Clock3,
  ListChecks,
  MessageCircle,
  Search,
  Send,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import Skeleton from '../components/Skeleton'
import { useAuth } from '../context/useAuth'
import {
  curriculumReviewService,
  type CurriculumReviewAssessmentStatus,
  type CurriculumReviewPage,
  type CurriculumReviewQuestionEntry,
} from '../services/curriculumReviewService'

type SummaryCardTone = 'blue' | 'green' | 'orange' | 'purple'
type ReviewTab = 'review' | 'ai' | 'chat'
const QUESTIONS_PER_PAGE = 6

const reviewTabs: Array<{
  value: ReviewTab
  label: string
  Icon: LucideIcon
}> = [
  { value: 'review', label: 'Revisão', Icon: CheckCircle2 },
  { value: 'ai', label: 'Análise da IA', Icon: BrainCircuit },
  { value: 'chat', label: 'Chatbot', Icon: MessageCircle },
]

const assessmentOptions: Array<{
  value: CurriculumReviewAssessmentStatus
  label: string
  description: string
  activeClass: string
}> = [
  {
    value: 'validated',
    label: 'Validada',
    description: 'Conteúdo correto e alinhado',
    activeClass: 'border-emerald-300 bg-emerald-50 text-emerald-950',
  },
  {
    value: 'adjustments_required',
    label: 'Requer Ajustes',
    description: 'Pequenos detalhes a rever',
    activeClass: 'border-orange-300 bg-orange-50 text-orange-950',
  },
  {
    value: 'rejected',
    label: 'Rejeitada',
    description: 'Pergunta inadequada',
    activeClass: 'border-red-300 bg-red-50 text-red-950',
  },
]

type SummaryCardProps = {
  label: string
  value: string
  detail?: string
  Icon: LucideIcon
  tone?: SummaryCardTone
  isLoading?: boolean
}

/** Apresenta uma métrica da fila com a cor adequada ao seu estado. */
function SummaryCard({
  label,
  value,
  detail,
  Icon,
  tone = 'blue',
  isLoading = false,
}: SummaryCardProps) {
  const iconTones: Record<SummaryCardTone, string> = {
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-emerald-50 text-emerald-700',
    orange: 'bg-orange-50 text-orange-700',
    purple: 'bg-violet-50 text-violet-700',
  }
  const detailTones: Record<SummaryCardTone, string> = {
    blue: 'bg-blue-100 text-blue-800',
    green: 'bg-emerald-100 text-emerald-800',
    orange: 'bg-orange-100 text-orange-800',
    purple: 'bg-violet-100 text-violet-800',
  }

  return (
    <article className="flex min-h-[76px] min-w-0 items-center gap-2 rounded-xl border border-blue-100 bg-white px-2 py-2 shadow-sm">
      <span
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${iconTones[tone]}`}
      >
        <Icon aria-hidden="true" size={19} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] leading-4 text-blue-900/70 sm:text-[11px]">
          {label}
        </p>
        <p className="flex items-center gap-3 whitespace-nowrap text-xs font-bold leading-5 text-[#102d5f] sm:text-sm">
          {isLoading ? (
            <Skeleton className="inline-block h-3 w-16 max-w-full rounded-sm sm:w-20" />
          ) : (
            <span className="truncate">{value}</span>
          )}
          {isLoading ? (
            tone === 'green' || tone === 'orange' ? (
              <Skeleton className="inline-block h-4 w-7 shrink-0 rounded-full" />
            ) : null
          ) : detail ? (
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${detailTones[tone]}`}
            >
              {detail}
            </span>
          ) : null}
        </p>
      </div>
    </article>
  )
}

function QuestionListSkeleton() {
  return (
    <>
      <ol aria-hidden="true" className="divide-y divide-blue-50">
        {Array.from({ length: QUESTIONS_PER_PAGE }, (_, index) => (
          <li key={`question-skeleton-${index}`}>
            <div className="flex items-start gap-2 px-2.5 py-2.5">
              <Skeleton className="mt-0.5 block h-3 w-4 shrink-0 rounded-sm" />
              <span className="min-w-0 flex-1">
                <Skeleton className="block h-3 w-3/5 rounded-sm" />
                <Skeleton className="mt-1 block h-2.5 w-4/5 rounded-sm" />
              </span>
              <Skeleton className="mt-0.5 block h-4 w-12 shrink-0 rounded-full" />
              <Skeleton className="mt-1 block h-3.5 w-3.5 shrink-0 rounded-sm" />
            </div>
          </li>
        ))}
      </ol>
      <nav
        aria-hidden="true"
        className="flex w-full items-center justify-center gap-1 border-t border-blue-100 px-2 py-2 xl:mt-auto"
      >
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton
            className="block h-7 w-7 shrink-0 rounded-lg"
            key={`pagination-skeleton-${index}`}
          />
        ))}
      </nav>
    </>
  )
}

function QuestionReviewSkeleton() {
  return (
    <>
      <section
        aria-hidden="true"
        className="flex min-w-0 flex-col self-start overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm xl:h-[505px]"
      >
        <nav className="flex shrink-0 gap-0 overflow-hidden border-b border-blue-100 px-2 pt-1.5">
          {reviewTabs.map(({ value }) => (
            <div
              className="flex min-w-0 flex-1 justify-center rounded-t-lg px-2 py-1.5"
              key={value}
            >
              <Skeleton className="block h-3 w-24 max-w-full rounded-sm" />
            </div>
          ))}
        </nav>
        <header className="shrink-0 border-b border-blue-100 px-4 py-2 sm:px-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <Skeleton className="block h-6 w-24 rounded-full" />
              <Skeleton className="mt-2 block h-5 w-2/3 rounded-sm" />
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Skeleton className="block h-5 w-16 rounded-full" />
              <Skeleton className="block h-5 w-24 rounded-full" />
            </div>
          </div>
        </header>
        <div className="grid min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          <div className="col-start-1 row-start-1 space-y-3">
            <article>
              <p className="mb-3 text-sm font-bold text-[#102d5f]">
                Enunciado da Questão
              </p>
              <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3">
                <Skeleton className="block h-4 w-full rounded-sm" />
                <Skeleton className="block h-4 w-4/5 rounded-sm" />
                <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                  <Skeleton className="mt-0.5 block h-4 w-4 shrink-0 rounded-full" />
                  <span className="min-w-0 flex-1 space-y-1">
                    <Skeleton className="block h-3 w-36 max-w-full rounded-sm" />
                    <Skeleton className="block h-3 w-3/4 rounded-sm" />
                  </span>
                </div>
              </div>
            </article>
            <article className="rounded-xl border border-violet-100 bg-violet-50/60 p-3">
              <Skeleton className="mb-1.5 block h-4 w-36 max-w-full rounded-sm" />
              <Skeleton className="block h-4 w-full rounded-sm" />
              <Skeleton className="mt-1.5 block h-4 w-4/5 rounded-sm" />
            </article>
          </div>
        </div>
      </section>
      <aside className="space-y-2 lg:col-span-2 xl:col-span-1 xl:grid xl:h-[505px] xl:grid-rows-[1.7fr_1fr] xl:gap-2 xl:space-y-0">
        <section
          aria-hidden="true"
          className="min-h-0 rounded-2xl border border-blue-100 bg-white p-3 shadow-sm"
        >
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#102d5f]">
            <CheckCircle2
              aria-hidden="true"
              className="text-emerald-600"
              size={19}
            />
            Avaliação do Professor
          </h2>
          <div className="space-y-1">
            {assessmentOptions.map(({ value }) => (
              <div
                className="flex min-w-0 items-center gap-2 rounded-lg px-2 py-1.5"
                key={value}
              >
                <Skeleton className="block h-4 w-4 shrink-0 rounded-full" />
                <Skeleton className="block h-3 w-20 rounded-sm" />
                <Skeleton className="block h-3 w-28 max-w-full rounded-sm" />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-blue-950">
              Observações (opcional)
            </span>
            <Skeleton className="block h-3 w-8 rounded-sm" />
          </div>
          <Skeleton className="mt-1 block h-16 w-full rounded-lg" />
          <Skeleton className="mt-4 block h-8 w-full rounded-lg" />
        </section>
        <section
          aria-hidden="true"
          className="min-h-0 rounded-2xl border border-blue-100 bg-white p-3 shadow-sm"
        >
          <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#102d5f]">
            <BookOpen
              aria-hidden="true"
              className="text-blue-700"
              size={17}
            />
            Alinhamento Curricular
          </h2>
          <div className="space-y-1.5">
            {Array.from({ length: 3 }, (_, index) => (
              <div className="flex items-start gap-2" key={`curriculum-skeleton-${index}`}>
                <Skeleton className="mt-0.5 block h-3.5 w-3.5 shrink-0 rounded-full" />
                <span className="min-w-0 flex-1">
                  <Skeleton className="block h-3 w-3/4 rounded-sm" />
                  <Skeleton className="mt-1 block h-3 w-full rounded-sm" />
                </span>
              </div>
            ))}
          </div>
        </section>
      </aside>
    </>
  )
}

/** Formata a última revisão com uma indicação curta para datas recentes. */
function formatReviewDate(value: string | null): string {
  if (!value) return 'N/A'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'

  const time = new Intl.DateTimeFormat('pt-PT', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
  if (date.toDateString() === new Date().toDateString()) {
    return `Hoje, ${time}`
  }

  const day = new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: '2-digit',
  }).format(date)
  return `${day}, ${time}`
}

function normalizeSearchValue(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-PT')
    .trim()
}

function formatAnswer(answer: string | boolean): string {
  if (typeof answer === 'boolean') return answer ? 'Verdadeiro' : 'Falso'
  return answer
}

function QuestionReviewPanel({
  question,
  questionNumber,
  onAssessmentSaved,
}: {
  question: CurriculumReviewQuestionEntry
  questionNumber: number
  onAssessmentSaved: (
    questionId: number,
    status: CurriculumReviewAssessmentStatus,
    observations: string,
    reviewedAt: string,
  ) => void
}) {
  const { session } = useAuth()
  const token = session?.token
  const [reviewTab, setReviewTab] = useState<ReviewTab>('review')
  const [selectedStatus, setSelectedStatus] =
    useState<CurriculumReviewAssessmentStatus | null>(
      question.reviewStatus === 'pending' ? null : question.reviewStatus,
    )
  const [observations, setObservations] = useState(
    question.reviewObservations ?? '',
  )
  const [isSaving, setIsSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)
  const [chatExchange, setChatExchange] = useState<{
    question: string
    answer: string | null
  } | null>(null)
  const [chatInput, setChatInput] = useState('')
  const [isChatSending, setIsChatSending] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const chatEndRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!saveError && !saveSuccess) return

    const timeoutId = window.setTimeout(() => {
      setSaveError(null)
      setSaveSuccess(null)
    }, 4000)

    return () => window.clearTimeout(timeoutId)
  }, [saveError, saveSuccess])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chatExchange, isChatSending])

  const statusLabel = {
    pending: 'Em análise',
    validated: 'Validada',
    adjustments_required: 'Revisar',
    rejected: 'Rejeitada',
  }[question.reviewStatus]
  const statusClass = {
    pending: 'bg-blue-100 text-blue-800',
    validated: 'bg-emerald-100 text-emerald-800',
    adjustments_required: 'bg-amber-100 text-amber-800',
    rejected: 'bg-red-100 text-red-800',
  }[question.reviewStatus]
  const correctAnswer = formatAnswer(question.correctAnswer)

  async function saveAssessment() {
    if (!selectedStatus) return
    if (!token) {
      setSaveError('Inicia sessão como professor para guardar a avaliação.')
      return
    }

    setIsSaving(true)
    setSaveError(null)
    setSaveSuccess(null)

    try {
      const result = await curriculumReviewService.submitAssessment(
        token,
        question.id,
        selectedStatus,
        observations,
      )
      const savedObservations = result.observations ?? ''
      setSelectedStatus(result.status)
      setObservations(savedObservations)
      setSaveSuccess('Avaliação guardada.')
      onAssessmentSaved(
        question.id,
        result.status,
        savedObservations,
        result.reviewedAt,
      )
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Não foi possível guardar a avaliação.',
      )
    } finally {
      setIsSaving(false)
    }
  }

  async function sendChatMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const message = chatInput.trim()
    if (!message || isChatSending) return
    if (!token) {
      setChatError('A sessão docente não está disponível.')
      return
    }

    setChatExchange({ question: message, answer: null })
    setIsChatSending(true)
    setChatError(null)

    try {
      await curriculumReviewService.streamQuestion(
        token,
        question.id,
        {
          prompt: question.prompt,
          type: question.type,
          options: question.options,
          correctAnswer: question.correctAnswer,
          explanationAnswer: question.explanationAnswer,
          subject: question.subject,
          schoolYear: question.schoolYear,
          topic: question.topic,
          subtopic: question.subtopic,
        },
        message,
        (chunk) => {
          setChatExchange((current) =>
            current
              ? { ...current, answer: `${current.answer ?? ''}${chunk}` }
              : current,
          )
        },
        () => {
          setChatExchange((current) =>
            current ? { ...current, answer: '' } : current,
          )
        },
      )
      setChatInput('')
    } catch (error) {
      setChatExchange((current) =>
        current ? { ...current, answer: null } : current,
      )
      setChatError(
        error instanceof Error
          ? error.message
          : 'Não foi possível obter uma resposta da IA.',
      )
    } finally {
      setIsChatSending(false)
    }
  }

  return (
    <>
    <section className="flex min-w-0 flex-col self-start overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm xl:h-[505px]">
      <nav
        aria-label="Separadores da revisão"
        className="flex shrink-0 gap-0 overflow-x-auto border-b border-blue-100 px-2 pt-1.5"
        role="tablist"
      >
        {reviewTabs.map(({ value, label, Icon }) => (
          <button
            aria-selected={reviewTab === value}
            aria-controls={`review-tabpanel-${value}`}
            className={`inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-t-lg px-2 py-1.5 text-[10px] font-semibold transition-colors sm:px-3 sm:text-xs ${
              reviewTab === value
                ? 'bg-[#0055cc] text-white'
                : 'text-blue-900/70 hover:bg-blue-50 hover:text-blue-900'
            }`}
            id={`review-tab-${value}`}
            key={value}
            onClick={() => setReviewTab(value)}
            role="tab"
            type="button"
          >
            <Icon aria-hidden="true" size={14} />
            {label}
          </button>
        ))}
      </nav>

      <header className="shrink-0 border-b border-blue-100 px-4 py-2 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-[#0055cc]">
              Questão N.º {questionNumber}
            </span>
            <h2 className="mt-2 truncate text-base font-bold text-[#102d5f]">
              {question.contentTitle}
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span
              className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusClass}`}
            >
              {statusLabel}
            </span>
            <span className="rounded-full border border-blue-200 px-2.5 py-1 text-[10px] text-blue-800">
              {question.subject} · {question.schoolYear}
            </span>
          </div>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        <div
          aria-hidden={reviewTab !== 'review'}
          aria-labelledby="review-tab-review"
          className={`col-start-1 row-start-1 ${
            reviewTab === 'review' ? 'visible' : 'invisible'
          }`}
          id="review-tabpanel-review"
          role="tabpanel"
        >
          <div className="space-y-3">
            <article>
              <h3 className="mb-3 text-sm font-bold text-[#102d5f]">
                Enunciado da Questão
              </h3>
              <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-3">
                <p className="whitespace-pre-wrap text-sm leading-6 text-blue-950">
                  {question.prompt}
                </p>
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-950">
                  <CheckCircle2
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-emerald-700"
                    size={16}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">
                      Resposta correta indicada pela IA
                    </p>
                    <p className="mt-0.5 whitespace-pre-wrap">
                      {correctAnswer}
                    </p>
                  </div>
                </div>
              </div>
            </article>
            <article className="rounded-xl border border-violet-100 bg-violet-50/60 p-3">
              <h3 className="mb-1.5 text-sm font-semibold text-violet-950">
                Explicação associada
              </h3>
              <p className="whitespace-pre-wrap text-sm leading-6 text-blue-950/85">
                {question.explanationAnswer ||
                  'Não existe explicação registada para esta pergunta.'}
              </p>
            </article>
          </div>
        </div>

        <div
          aria-hidden={reviewTab !== 'ai'}
          aria-labelledby="review-tab-ai"
          className={`col-start-1 row-start-1 ${
            reviewTab === 'ai' ? 'visible' : 'invisible'
          }`}
          id="review-tabpanel-ai"
          role="tabpanel"
        >
          <div className="space-y-3">
            <article className="rounded-xl border border-violet-100 bg-violet-50/60 p-3">
              <h3 className="mb-1.5 text-sm font-semibold text-violet-950">
                Resposta sugerida
              </h3>
              <p className="text-sm text-blue-950">
                {formatAnswer(question.correctAnswer)}
              </p>
            </article>
            <article className="rounded-xl border border-violet-100 bg-violet-50/60 p-3">
              <h3 className="mb-1.5 text-sm font-semibold text-violet-950">
                Explicação associada
              </h3>
              <p className="whitespace-pre-wrap text-sm leading-6 text-blue-950/85">
                {question.explanationAnswer ||
                  'Não existe explicação registada para esta pergunta.'}
              </p>
            </article>
          </div>
        </div>

        <div
          aria-hidden={reviewTab !== 'chat'}
          aria-labelledby="review-tab-chat"
          className={`col-start-1 row-start-1 flex h-full min-h-0 flex-col ${
            reviewTab === 'chat' ? 'visible' : 'invisible'
          }`}
          id="review-tabpanel-chat"
          role="tabpanel"
        >
          <p className="mb-2 rounded-lg border border-violet-100 bg-violet-50/60 px-3 py-2 text-[11px] leading-4 text-violet-950">
            Pergunta à IA por que indicou esta resposta. Cada envio é
            independente e usa apenas esta pergunta e a tua dúvida atual.
          </p>
          <div
            aria-live="polite"
            className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-lg border border-blue-100 bg-slate-50 p-3"
          >
            {!chatExchange && !isChatSending && (
              <p className="py-8 text-center text-xs leading-5 text-blue-900/65">
                Podes perguntar, por exemplo:
                <br />
                <span className="font-medium">
                  «Podes explicar passo a passo como chegaste a esta resposta?»
                </span>
              </p>
            )}
            {chatExchange && (
              <>
                <div className="flex justify-end">
                  <article className="max-w-[88%] rounded-xl bg-[#0055cc] px-3 py-2 text-xs leading-5 text-white">
                    <p className="mb-1 text-[10px] font-bold opacity-75">
                      Professor
                    </p>
                    <p className="whitespace-pre-wrap">
                      {chatExchange.question}
                    </p>
                  </article>
                </div>
                {chatExchange.answer !== null && (
                  <div className="flex justify-start">
                    <article className="max-w-[88%] rounded-xl border border-blue-100 bg-white px-3 py-2 text-xs leading-5 text-blue-950">
                      <p className="mb-1 text-[10px] font-bold text-blue-700">
                        IA
                      </p>
                      <p className="whitespace-pre-wrap">
                        {chatExchange.answer}
                      </p>
                    </article>
                  </div>
                )}
              </>
            )}
            {isChatSending && !chatExchange?.answer && (
              <div className="flex justify-start">
                <article
                  aria-label="A IA está a responder"
                  className="max-w-[88%] rounded-xl border border-blue-100 bg-white px-3 py-2 text-xs leading-5 text-blue-950"
                >
                  <p className="mb-1 text-[10px] font-bold opacity-75">
                    IA
                  </p>
                  <p className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 animate-pulse rounded-full bg-[#0055cc]"
                    />
                    A IA está a analisar a resposta...
                  </p>
                </article>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
          {chatError && (
            <p className="mt-2 text-xs text-red-700" role="alert">
              {chatError}
            </p>
          )}
          <form className="mt-2 flex items-center gap-2" onSubmit={sendChatMessage}>
            <label className="block min-w-0 flex-1">
              <span className="sr-only">Mensagem para a IA</span>
              <textarea
                className="block max-h-28 min-h-10 w-full resize-y rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs leading-4 text-blue-950 outline-none placeholder:text-blue-900/50 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50"
                disabled={isChatSending}
                maxLength={2000}
                onChange={(event) => {
                  setChatInput(event.target.value)
                  setChatError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    event.currentTarget.form?.requestSubmit()
                  }
                }}
                placeholder="Escreve a tua dúvida sobre esta resposta..."
                rows={2}
                value={chatInput}
              />
            </label>
            <button
              aria-label="Enviar mensagem à IA"
              className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-lg bg-[#0055cc] text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={isChatSending || !chatInput.trim()}
              type="submit"
            >
              <Send aria-hidden="true" size={16} />
            </button>
          </form>
          <p className="mt-1 text-[10px] text-blue-900/55">
            A resposta da IA é um apoio à revisão; confirma o raciocínio antes de validar.
          </p>
        </div>
      </div>
    </section>
    <aside className="space-y-2 lg:col-span-2 xl:col-span-1 xl:grid xl:h-[505px] xl:grid-rows-[1.7fr_1fr] xl:gap-2 xl:space-y-0">
      <section className="min-h-0 rounded-2xl border border-blue-100 bg-white p-3 shadow-sm">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#102d5f]">
          <CheckCircle2
            aria-hidden="true"
            className="text-emerald-600"
            size={19}
          />
          Avaliação do Professor
        </h2>
        <fieldset className="space-y-1">
          <legend className="sr-only">Escolhe o resultado da avaliação</legend>
          {assessmentOptions.map((option) => {
            const isSelected = selectedStatus === option.value
            return (
              <label
                className={`flex min-w-0 cursor-pointer items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors ${
                  isSelected
                    ? option.activeClass
                    : 'border-transparent hover:bg-blue-50'
                }`}
                key={option.value}
              >
                <input
                  checked={isSelected}
                  className="h-4 w-4 shrink-0 accent-[#0055cc]"
                  name={`assessment-${question.id}`}
                  onChange={() => {
                    setSelectedStatus(option.value)
                    setSaveError(null)
                    setSaveSuccess(null)
                  }}
                  type="radio"
                  value={option.value}
                />
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-1">
                  <span className="text-[11px] font-semibold">
                    {option.label}
                  </span>
                  <span className="text-[10px] leading-4 opacity-75">
                    — {option.description}
                  </span>
                </span>
              </label>
            )
          })}
        </fieldset>

        <label
          className="mt-3 flex items-center justify-between gap-2 text-[11px] font-semibold text-blue-950"
          htmlFor={`review-observations-${question.id}`}
        >
          <span>Observações (opcional)</span>
          <span className="shrink-0 text-[10px] font-normal text-blue-900/55">
            {observations.length}/2000
          </span>
        </label>
        <textarea
          className="mt-1 min-h-16 w-full resize-y rounded-lg border border-blue-200 bg-white px-2 py-1.5 text-[11px] leading-4 text-blue-950 outline-none placeholder:text-blue-900/45 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          id={`review-observations-${question.id}`}
          maxLength={2000}
          onChange={(event) => {
            setObservations(event.target.value)
            setSaveError(null)
            setSaveSuccess(null)
          }}
          placeholder="Adiciona comentários ou sugestões..."
          value={observations}
        />
        <button
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0055cc] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!selectedStatus || isSaving}
          onClick={saveAssessment}
          type="button"
        >
          <CheckCircle2 aria-hidden="true" size={17} />
          {isSaving ? 'A guardar...' : 'Guardar Avaliação'}
        </button>
      </section>

      <section className="min-h-0 rounded-2xl border border-blue-100 bg-white p-3 shadow-sm">
        <h2 className="mb-2 flex items-center gap-2 text-sm font-bold text-[#102d5f]">
          <BookOpen
            aria-hidden="true"
            className="text-blue-700"
            size={17}
          />
          Alinhamento Curricular
        </h2>
        <ul className="space-y-1.5 text-[11px] leading-4">
          <li className="flex items-start gap-2">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-emerald-600"
              size={15}
            />
            <span>
              <strong>Tema:</strong> {question.topic}
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-emerald-600"
              size={15}
            />
            <span>
              <strong>Tópico:</strong> {question.subtopic}
            </span>
          </li>
          {question.learningObjectives.map((objective) => (
            <li className="flex items-start gap-2" key={objective}>
              <CheckCircle2
                aria-hidden="true"
                className="mt-0.5 shrink-0 text-emerald-600"
                size={15}
              />
              <span>
                <strong>Objetivo:</strong> {objective}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </aside>
    {(saveError || saveSuccess) && (
      <div
        aria-atomic="true"
        className={`fixed bottom-10 right-6 z-50 flex w-80 max-w-[calc(100vw-3rem)] items-start gap-2 rounded-lg border px-4 py-3 text-sm shadow-lg ${
          saveError
            ? 'border-red-200 bg-red-50 text-red-800'
            : 'border-emerald-200 bg-emerald-50 text-emerald-800'
        }`}
        role={saveError ? 'alert' : 'status'}
      >
        {saveError ? (
          <CircleAlert aria-hidden="true" className="mt-0.5 shrink-0" size={16} />
        ) : (
          <CheckCircle2
            aria-hidden="true"
            className="mt-0.5 shrink-0"
            size={16}
          />
        )}
        <span>{saveError ?? saveSuccess}</span>
      </div>
    )}
    </>
  )
}

function TeacherDashboardPage() {
  const { session, isRestoringSession } = useAuth()
  const token = session?.token
  const isTeacher = session?.user.userType === 'teacher'
  const [queueState, setQueueState] = useState<{
    token: string
    page: CurriculumReviewPage
  } | null>(null)
  const [selectedQuestionId, setSelectedQuestionId] = useState<number | null>(
    null,
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTopic, setSelectedTopic] = useState('all')
  const [questionPage, setQuestionPage] = useState(1)
  const [loadErrorState, setLoadErrorState] = useState<{
    token: string
    message: string
  } | null>(null)
  const queue =
    queueState && queueState.token === token ? queueState.page : null
  const loadError =
    loadErrorState && loadErrorState.token === token
      ? loadErrorState.message
      : null
  const isLoading =
    isRestoringSession || Boolean(token && isTeacher && !queue && !loadError)

  useEffect(() => {
    if (isRestoringSession || !token || !isTeacher) return

    const controller = new AbortController()

    curriculumReviewService
      .listQueue(token, {
        page: 1,
        pageSize: 100,
        status: 'all',
        signal: controller.signal,
      })
      .then((result) => {
        setQueueState({ token, page: result })
        setSelectedQuestionId(result.items[0]?.id ?? null)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setLoadErrorState({
          token,
          message:
            error instanceof Error
              ? error.message
              : 'Não foi possível carregar a fila de perguntas.',
        })
      })

    return () => controller.abort()
  }, [isRestoringSession, isTeacher, token])

  const firstQuestion = queue?.items[0]
  const stats = queue?.stats
  const questions = queue?.items ?? []
  const topics = [...new Set(questions.map((question) => question.topic))].sort(
    (first, second) => first.localeCompare(second, 'pt-PT'),
  )
  const normalizedSearchTerm = normalizeSearchValue(searchTerm)
  const filteredQuestions = questions
    .map((question, index) => ({ question, number: index + 1 }))
    .filter(({ question, number }) => {
      const matchesTopic =
        selectedTopic === 'all' || question.topic === selectedTopic
      const searchableText = normalizeSearchValue(
        `${question.topic} ${question.subtopic} ${number}`,
      )
      return matchesTopic && searchableText.includes(normalizedSearchTerm)
    })

  const pageCount = Math.max(
    1,
    Math.ceil(filteredQuestions.length / QUESTIONS_PER_PAGE),
  )
  const currentPage = Math.min(questionPage, pageCount)
  const pageQuestions = filteredQuestions.slice(
    (currentPage - 1) * QUESTIONS_PER_PAGE,
    currentPage * QUESTIONS_PER_PAGE,
  )
  const visiblePageCount = Math.min(pageCount, 6)
  const firstVisiblePage = Math.max(
    1,
    Math.min(currentPage - 2, pageCount - visiblePageCount + 1),
  )
  const visiblePages = Array.from(
    { length: visiblePageCount },
    (_, index) => firstVisiblePage + index,
  )
  const selectedQuestion =
    pageQuestions.find(
      ({ question }) => question.id === selectedQuestionId,
    )?.question ??
    pageQuestions[0]?.question ??
    null
  const selectedQuestionNumber = selectedQuestion
    ? questions.findIndex((question) => question.id === selectedQuestion.id) + 1
    : null

  // Junta pendentes e pedidos de ajuste, as duas situações que ainda requerem ação.
  const needsReview = stats
    ? stats.pending + stats.adjustmentsRequired
    : null
  const validatedPercent =
    stats && stats.total > 0
      ? Math.round((stats.validated / stats.total) * 100)
      : 0
  const reviewPercent =
    stats && stats.total > 0 && needsReview !== null
      ? Math.round((needsReview / stats.total) * 100)
      : 0

  // Usa o resumo agregado da API, sem calcular totais a partir da página atual.
  const summaryCards: SummaryCardProps[] = [
    {
      label: 'Disciplina',
      value: firstQuestion?.subject ?? '—',
      Icon: BookOpen,
    },
    {
      label: 'Ano Escolar',
      value: firstQuestion?.schoolYear ?? '—',
      Icon: CalendarDays,
    },
    {
      label: 'Total de Perguntas',
      value: stats ? String(stats.total) : '—',
      Icon: ListChecks,
    },
    {
      label: 'Validadas',
      value: stats ? String(stats.validated) : '—',
      detail: stats ? `${validatedPercent}%` : undefined,
      Icon: CheckCircle2,
      tone: 'green',
    },
    {
      label: 'Requerem Revisão',
      value: needsReview === null ? '—' : String(needsReview),
      detail: stats ? `${reviewPercent}%` : undefined,
      Icon: CircleAlert,
      tone: 'orange',
    },
    {
      label: 'Última Revisão',
      value: stats ? formatReviewDate(stats.lastReviewedAt) : '—',
      Icon: Clock3,
      tone: 'purple',
    },
  ]

  function handleAssessmentSaved(
    questionId: number,
    status: CurriculumReviewAssessmentStatus,
    observations: string,
    reviewedAt: string,
  ) {
    setQueueState((current) => {
      if (!current || current.token !== token) return current
      const currentPage = current.page
      const currentQuestion = currentPage.items.find(
        (question) => question.id === questionId,
      )
      if (!currentQuestion) return current

      const previousCountKey =
        currentQuestion.reviewStatus === 'adjustments_required'
          ? 'adjustmentsRequired'
          : currentQuestion.reviewStatus
      const nextCountKey =
        status === 'adjustments_required' ? 'adjustmentsRequired' : status
      const updatedStats = { ...currentPage.stats }

      if (currentQuestion.reviewStatus !== status) {
        updatedStats[previousCountKey] = Math.max(
          0,
          updatedStats[previousCountKey] - 1,
        )
        updatedStats[nextCountKey] += 1
      }
      updatedStats.lastReviewedAt = reviewedAt

      return {
        ...current,
        page: {
          ...currentPage,
          items: currentPage.items.map((question) =>
            question.id === questionId
              ? {
                  ...question,
                  reviewStatus: status,
                  reviewObservations: observations || null,
                  reviewedAt,
                }
              : question,
          ),
          stats: updatedStats,
        },
      }
    })
  }

  function changeQuestionPage(page: number) {
    const nextPage = Math.max(1, Math.min(page, pageCount))
    setQuestionPage(nextPage)
    setSelectedQuestionId(
      filteredQuestions[(nextPage - 1) * QUESTIONS_PER_PAGE]?.question.id ??
        null,
    )
  }

  if (!isRestoringSession && !isTeacher) {
    return <Navigate replace to="/" />
  }

  return (
    <section
      aria-busy={isLoading}
      className="min-h-full flex-1 bg-white px-4 py-4 text-blue-950 sm:px-6 sm:py-5"
    >
      <header className="mb-7">
        <h1 className="text-2xl font-bold tracking-tight text-[#102d5f] sm:text-3xl">
          Revisão de Conteúdos e Questões
        </h1>
      </header>
      {loadError && (
        <p className="text-sm text-red-700" role="alert">
          {loadError}
        </p>
      )}
      {/* Dá espaço ao ano escolar retirando-o do cartão de revisão, sem alterar os gaps. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-[1.15fr_1fr_1.1fr_1fr_1.15fr_1.15fr]">
        {summaryCards.map((card) => (
          <SummaryCard isLoading={isLoading} key={card.label} {...card} />
        ))}
      </div>
      <div className="mt-6 grid w-full items-start gap-3 lg:grid-cols-[minmax(300px,0.82fr)_minmax(0,1.4fr)] xl:grid-cols-[minmax(250px,0.82fr)_minmax(380px,1.1fr)_minmax(240px,0.7fr)]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm xl:flex xl:h-[505px] xl:min-h-0 xl:flex-col">
          <header className="border-b border-blue-100 p-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#102d5f]">
              <ListChecks aria-hidden="true" className="text-[#0055cc]" size={18} />
              Lista de Perguntas (
              {isLoading ? (
                <Skeleton className="inline-block h-3 w-5 align-middle rounded-sm" />
              ) : stats ? (
                stats.total
              ) : (
                '—'
              )}
              )
            </h2>
          </header>
          <div className="flex items-center gap-2 border-b border-blue-100 px-2 py-2">
            <label className="relative min-w-0 flex-1">
              <Search
                aria-hidden="true"
                className="absolute left-2 top-1/2 -translate-y-1/2 text-blue-700"
                size={15}
              />
              <input
                aria-label="Pesquisar por tema, tópico ou número"
                className="h-9 w-full rounded-lg border border-blue-200 bg-white py-2 pl-8 pr-2 text-[10px] text-blue-950 outline-none placeholder:text-blue-900/65 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                onChange={(event) => {
                  setSearchTerm(event.target.value)
                  setQuestionPage(1)
                }}
                placeholder="Pesquisar por tema, tópico ou nº..."
                type="search"
                value={searchTerm}
              />
            </label>
            <select
              aria-label="Filtrar por tema"
              className="h-9 w-[122px] shrink-0 rounded-lg border border-blue-200 bg-white px-2 text-[10px] font-semibold text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              onChange={(event) => {
                setSelectedTopic(event.target.value)
                setQuestionPage(1)
              }}
              value={selectedTopic}
            >
              <option value="all">Todos os Temas</option>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>
          </div>

          {isLoading ? (
            <QuestionListSkeleton />
          ) : questions.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-blue-900/65">
              Não foram encontradas perguntas.
            </p>
          ) : filteredQuestions.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-blue-900/65">
              Nenhuma pergunta corresponde à pesquisa ou ao tema selecionado.
            </p>
          ) : (
            <>
            <ol className="divide-y divide-blue-50">
              {pageQuestions.map(({ question, number }) => {
                const isSelected = question.id === selectedQuestion?.id
                const statusLabel = {
                  pending: 'Em análise',
                  validated: 'Validada',
                  adjustments_required: 'Revisar',
                  rejected: 'Rejeitada',
                }[question.reviewStatus]
                const statusClass = {
                  pending: 'bg-blue-100 text-blue-800',
                  validated: 'bg-emerald-100 text-emerald-800',
                  adjustments_required: 'bg-amber-100 text-amber-800',
                  rejected: 'bg-red-100 text-red-800',
                }[question.reviewStatus]

                return (
                  <li key={question.id}>
                    <button
                      aria-current={isSelected ? 'true' : undefined}
                      className={`flex w-full cursor-pointer items-start gap-2 px-2.5 py-2.5 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#0055cc] ${
                        isSelected
                          ? 'bg-blue-50 ring-1 ring-inset ring-blue-300'
                          : 'hover:bg-blue-50/60'
                      }`}
                      onClick={() => setSelectedQuestionId(question.id)}
                      type="button"
                    >
                      <span className="pt-0.5 text-[11px] font-bold text-blue-900/60">
                        {number}.
                      </span>
                      <span className="min-w-0 flex-1">
                        {/* O subtópico mantém o título da pergunta curto e reconhecível. */}
                        <span className="block truncate text-xs font-semibold leading-4 text-blue-950">
                          {question.subtopic}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] leading-4 text-blue-900/65">
                          {question.topic} · {question.subtopic}
                        </span>
                      </span>
                      <span
                        className={`mt-0.5 shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${statusClass}`}
                      >
                        {statusLabel}
                      </span>
                      <ChevronRight
                        aria-hidden="true"
                        className="mt-1 shrink-0 text-blue-500"
                        size={15}
                      />
                    </button>
                  </li>
                )
              })}
            </ol>
            {pageCount > 1 && (
              <nav
                aria-label="Paginação das perguntas"
                className="flex w-full items-center justify-center gap-1 border-t border-blue-100 px-2 py-2 xl:mt-auto"
              >
                <button
                  aria-label="Página anterior"
                  className="grid h-7 w-7 place-items-center rounded-lg border border-blue-200 text-blue-800 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={currentPage === 1}
                  onClick={() => changeQuestionPage(currentPage - 1)}
                  type="button"
                >
                  <ChevronLeft aria-hidden="true" size={14} />
                </button>
                {visiblePages.map((page) => (
                  <button
                    aria-current={page === currentPage ? 'page' : undefined}
                    aria-label={`Página ${page}`}
                    className={`grid h-7 min-w-7 place-items-center rounded-lg border px-1 text-[10px] font-semibold transition-colors ${
                      page === currentPage
                        ? 'border-blue-300 bg-blue-100 text-blue-900'
                        : 'border-blue-200 text-blue-800 hover:bg-blue-50'
                    }`}
                    key={page}
                    onClick={() => changeQuestionPage(page)}
                    type="button"
                  >
                    {page}
                  </button>
                ))}
                <button
                  aria-label="Próxima página"
                  className="grid h-7 w-7 place-items-center rounded-lg border border-blue-200 text-blue-800 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={currentPage === pageCount}
                  onClick={() => changeQuestionPage(currentPage + 1)}
                  type="button"
                >
                  <ChevronRight aria-hidden="true" size={14} />
                </button>
              </nav>
            )}
            </>
          )}
        </section>
        {isLoading ? (
          <QuestionReviewSkeleton />
        ) : selectedQuestion && selectedQuestionNumber !== null ? (
          <QuestionReviewPanel
            key={selectedQuestion.id}
            onAssessmentSaved={handleAssessmentSaved}
            question={selectedQuestion}
            questionNumber={selectedQuestionNumber}
          />
        ) : null}
      </div>
    </section>
  )
}

export default TeacherDashboardPage
