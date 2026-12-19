import {
  BrainCircuit,
  BookOpen,
  CalendarDays,
  ChevronRight,
  CheckCircle2,
  CircleAlert,
  Clock3,
  History,
  ListChecks,
  Search,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../context/useAuth'
import {
  curriculumReviewService,
  type CurriculumReviewAssessmentStatus,
  type CurriculumReviewHistoryEntry,
  type CurriculumReviewPage,
  type CurriculumReviewQuestionEntry,
} from '../services/curriculumReviewService'

type SummaryCardTone = 'blue' | 'green' | 'orange' | 'purple'
type ReviewTab = 'review' | 'context' | 'ai' | 'history'

const reviewTabs: Array<{
  value: ReviewTab
  label: string
  Icon: LucideIcon
}> = [
  { value: 'review', label: 'Revisão da Questão', Icon: CheckCircle2 },
  { value: 'context', label: 'Contexto Curricular', Icon: BookOpen },
  { value: 'ai', label: 'Análise da IA', Icon: BrainCircuit },
  { value: 'history', label: 'Histórico', Icon: History },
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
}

/** Apresenta uma métrica da fila com a cor adequada ao seu estado. */
function SummaryCard({
  label,
  value,
  detail,
  Icon,
  tone = 'blue',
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
          <span className="truncate">{value}</span>
          {detail && (
            <span
              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${detailTones[tone]}`}
            >
              {detail}
            </span>
          )}
        </p>
      </div>
    </article>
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
  const [history, setHistory] = useState<CurriculumReviewHistoryEntry[]>([])
  const [historyRefresh, setHistoryRefresh] = useState(0)
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState<string | null>(null)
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

  useEffect(() => {
    if (reviewTab !== 'history') return
    if (!token) {
      setHistoryError('Inicia sessão como professor para consultar o histórico.')
      return
    }

    const controller = new AbortController()
    setHistoryLoading(true)
    setHistoryError(null)
    setHistory([])

    curriculumReviewService
      .listHistory(token, question.id, controller.signal)
      .then(setHistory)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setHistoryError(
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar o histórico da pergunta.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setHistoryLoading(false)
      })

    return () => controller.abort()
  }, [historyRefresh, question.id, reviewTab, token])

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
      setHistoryRefresh((version) => version + 1)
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

  return (
    <>
    <section className="flex min-h-[380px] max-h-[min(70vh,760px)] min-w-0 flex-col overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
      <nav
        aria-label="Separadores da revisão"
        className="flex shrink-0 gap-1 overflow-x-auto border-b border-blue-100 px-2 pt-2"
        role="tablist"
      >
        {reviewTabs.map(({ value, label, Icon }) => (
          <button
            aria-selected={reviewTab === value}
            aria-controls="review-tabpanel"
            className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-t-lg px-2.5 py-2 text-[10px] font-semibold transition-colors sm:px-3 sm:text-xs ${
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

      <header className="shrink-0 border-b border-blue-100 px-4 py-3 sm:px-5">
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

      <div
        aria-labelledby={`review-tab-${reviewTab}`}
        className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5"
        id="review-tabpanel"
        role="tabpanel"
      >
        {reviewTab === 'review' && (
          <div className="space-y-4">
            <article>
              <h3 className="mb-2 text-sm font-bold text-[#102d5f]">
                Enunciado da Questão
              </h3>
              <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                <p className="whitespace-pre-wrap text-sm leading-6 text-blue-950">
                  {question.prompt}
                </p>
                {question.options && question.options.length > 0 && (
                  <ol className="mt-4 space-y-2">
                    {question.options.map((option, index) => {
                      const correctAnswer = formatAnswer(question.correctAnswer)
                      const isCorrect = option === correctAnswer
                      return (
                        <li
                          className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${
                            isCorrect
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                              : 'border-blue-100 bg-white text-blue-950'
                          }`}
                          key={`${question.id}-${index}`}
                        >
                          <span className="font-semibold">
                            {String.fromCharCode(65 + index)}.
                          </span>
                          <span className="flex-1">{option}</span>
                          {isCorrect && (
                            <CheckCircle2
                              aria-label="Resposta correta"
                              className="shrink-0 text-emerald-700"
                              size={16}
                            />
                          )}
                        </li>
                      )
                    })}
                  </ol>
                )}
              </div>
            </article>

            <article>
              <h3 className="mb-2 text-sm font-bold text-[#102d5f]">
                Resposta Proposta
              </h3>
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-950">
                {formatAnswer(question.correctAnswer)}
              </p>
            </article>

            {question.explanationAnswer && (
              <article>
                <h3 className="mb-2 text-sm font-bold text-[#102d5f]">
                  Explicação Gerada pela IA
                </h3>
                <p className="whitespace-pre-wrap rounded-lg border border-violet-100 bg-violet-50/60 px-3 py-2.5 text-sm leading-6 text-blue-950/85">
                  {question.explanationAnswer}
                </p>
              </article>
            )}
          </div>
        )}

        {reviewTab === 'context' && (
          <div className="space-y-4">
            <article>
              <h3 className="mb-2 text-sm font-bold text-[#102d5f]">
                Contexto Curricular
              </h3>
              <p className="whitespace-pre-wrap rounded-xl border border-blue-100 bg-blue-50/60 p-4 text-sm leading-6 text-blue-950/85">
                {question.contentExplanation || 'Sem explicação curricular.'}
              </p>
            </article>
            {question.contentExamples.length > 0 && (
              <article>
                <h3 className="mb-2 text-sm font-bold text-[#102d5f]">
                  Exemplos
                </h3>
                <ul className="space-y-2">
                  {question.contentExamples.map((example, index) => (
                    <li
                      className="rounded-lg border border-blue-100 px-3 py-2 text-sm leading-5"
                      key={`${question.id}-${index}`}
                    >
                      {example}
                    </li>
                  ))}
                </ul>
              </article>
            )}
            {question.learningObjectives.length > 0 && (
              <article>
                <h3 className="mb-2 text-sm font-bold text-[#102d5f]">
                  Objetivos de Aprendizagem
                </h3>
                <ul className="list-disc space-y-1 pl-5 text-sm leading-5 text-blue-950/85">
                  {question.learningObjectives.map((objective) => (
                    <li key={objective}>{objective}</li>
                  ))}
                </ul>
              </article>
            )}
          </div>
        )}

        {reviewTab === 'ai' && (
          <div className="space-y-4">
            <article className="rounded-xl border border-violet-100 bg-violet-50/60 p-4">
              <h3 className="mb-2 text-sm font-semibold text-violet-950">
                Resposta sugerida
              </h3>
              <p className="text-sm text-blue-950">
                {formatAnswer(question.correctAnswer)}
              </p>
            </article>
            <article className="rounded-xl border border-violet-100 bg-violet-50/60 p-4">
              <h3 className="mb-2 text-sm font-semibold text-violet-950">
                Explicação associada
              </h3>
              <p className="whitespace-pre-wrap text-sm leading-6 text-blue-950/85">
                {question.explanationAnswer ||
                  'Não existe explicação registada para esta pergunta.'}
              </p>
            </article>
          </div>
        )}

        {reviewTab === 'history' && (
          <div>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#102d5f]">
              <History aria-hidden="true" size={17} />
              Histórico de Revisão
            </h3>
            {historyLoading ? (
              <p className="py-8 text-center text-sm text-blue-900/65">
                A carregar o histórico...
              </p>
            ) : historyError ? (
              <p
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
                role="alert"
              >
                {historyError}
              </p>
            ) : history.length === 0 ? (
              <p className="py-8 text-center text-sm text-blue-900/65">
                Ainda não existem avaliações para esta pergunta.
              </p>
            ) : (
              <ol className="space-y-3">
                {history.map((entry) => (
                  <li
                    className="rounded-xl border border-blue-100 p-3"
                    key={entry.id}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-800">
                        {entry.status === 'validated'
                          ? 'Validada'
                          : entry.status === 'adjustments_required'
                            ? 'Revisar'
                            : 'Rejeitada'}
                      </span>
                      <time
                        className="text-xs text-blue-900/65"
                        dateTime={entry.reviewedAt}
                      >
                        {formatReviewDate(entry.reviewedAt)}
                      </time>
                    </div>
                    <p className="mt-2 text-xs text-blue-900/70">
                      Por {entry.reviewerName}
                    </p>
                    {entry.observations && (
                      <p className="mt-1 whitespace-pre-wrap text-sm text-blue-950/85">
                        {entry.observations}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </div>
    </section>
    <aside className="space-y-3 lg:col-span-2 xl:col-span-1">
      <section className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#102d5f]">
          <CheckCircle2
            aria-hidden="true"
            className="text-emerald-600"
            size={19}
          />
          Avaliação do Professor
        </h2>
        <fieldset className="space-y-2">
          <legend className="sr-only">Escolhe o resultado da avaliação</legend>
          {assessmentOptions.map((option) => {
            const isSelected = selectedStatus === option.value
            return (
              <label
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border px-2.5 py-2 transition-colors ${
                  isSelected
                    ? option.activeClass
                    : 'border-transparent hover:bg-blue-50'
                }`}
                key={option.value}
              >
                <input
                  checked={isSelected}
                  className="mt-0.5 h-4 w-4 accent-[#0055cc]"
                  name={`assessment-${question.id}`}
                  onChange={() => {
                    setSelectedStatus(option.value)
                    setSaveError(null)
                    setSaveSuccess(null)
                  }}
                  type="radio"
                  value={option.value}
                />
                <span>
                  <span className="block text-xs font-semibold">
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-[10px] opacity-75">
                    {option.description}
                  </span>
                </span>
              </label>
            )
          })}
        </fieldset>

        <label
          className="mt-3 block text-xs font-semibold text-blue-950"
          htmlFor={`review-observations-${question.id}`}
        >
          Observações (opcional)
        </label>
        <textarea
          className="mt-1.5 min-h-20 w-full resize-y rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs leading-5 text-blue-950 outline-none placeholder:text-blue-900/45 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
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
        <p className="mt-1 text-right text-[10px] text-blue-900/55">
          {observations.length}/2000
        </p>
        {saveError && (
          <p
            className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            role="alert"
          >
            {saveError}
          </p>
        )}
        {saveSuccess && (
          <p
            className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800"
            role="status"
          >
            {saveSuccess}
          </p>
        )}
        <button
          className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0055cc] px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!selectedStatus || isSaving}
          onClick={saveAssessment}
          type="button"
        >
          <CheckCircle2 aria-hidden="true" size={17} />
          {isSaving ? 'A guardar...' : 'Guardar Avaliação'}
        </button>
      </section>

      <section className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-[#102d5f]">
          <BookOpen
            aria-hidden="true"
            className="text-blue-700"
            size={19}
          />
          Alinhamento Curricular
        </h2>
        <ul className="space-y-2.5 text-xs">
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
        <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-[11px] leading-5 text-blue-900/75">
          A avaliação fica registada no histórico desta pergunta.
        </div>
      </section>
    </aside>
    </>
  )
}

function TeacherDashboardPage() {
  const { session } = useAuth()
  const token = session?.token
  const [queue, setQueue] = useState<CurriculumReviewPage | null>(null)
  const [selectedQuestionId, setSelectedQuestionId] = useState<number | null>(
    null,
  )
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedTopic, setSelectedTopic] = useState('all')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!token) {
      setLoadError('Inicia sessão como professor para consultar as perguntas.')
      setIsLoading(false)
      return
    }

    const controller = new AbortController()
    setIsLoading(true)
    setLoadError(null)

    curriculumReviewService
      .listQueue(token, {
        page: 1,
        pageSize: 100,
        status: 'all',
        signal: controller.signal,
      })
      .then((result) => {
        setQueue(result)
        setSelectedQuestionId(result.items[0]?.id ?? null)
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(
          error instanceof Error
            ? error.message
            : 'Não foi possível carregar a fila de perguntas.',
        )
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [token])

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
  const selectedQuestion =
    filteredQuestions.find(
      ({ question }) => question.id === selectedQuestionId,
    )?.question ??
    filteredQuestions[0]?.question ??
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
    setQueue((current) => {
      if (!current) return current
      const currentQuestion = current.items.find(
        (question) => question.id === questionId,
      )
      if (!currentQuestion) return current

      const previousCountKey =
        currentQuestion.reviewStatus === 'adjustments_required'
          ? 'adjustmentsRequired'
          : currentQuestion.reviewStatus
      const nextCountKey =
        status === 'adjustments_required' ? 'adjustmentsRequired' : status
      const updatedStats = { ...current.stats }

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
        items: current.items.map((question) =>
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
      }
    })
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
          <SummaryCard key={card.label} {...card} />
        ))}
      </div>
      <div className="mt-6 grid w-full items-start gap-3 lg:grid-cols-[minmax(300px,0.82fr)_minmax(0,1.4fr)] xl:grid-cols-[minmax(250px,0.82fr)_minmax(380px,1.5fr)_minmax(240px,0.85fr)]">
        <section className="min-w-0 overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-sm">
          <header className="border-b border-blue-100 p-3">
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#102d5f]">
              <ListChecks aria-hidden="true" className="text-[#0055cc]" size={18} />
              Lista de Perguntas ({stats ? stats.total : '—'})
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
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Pesquisar por tema, tópico ou nº..."
                type="search"
                value={searchTerm}
              />
            </label>
            <select
              aria-label="Filtrar por tema"
              className="h-9 w-[122px] shrink-0 rounded-lg border border-blue-200 bg-white px-2 text-[10px] font-semibold text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              onChange={(event) => setSelectedTopic(event.target.value)}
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
            <p className="px-4 py-8 text-center text-sm text-blue-900/65">
              A carregar perguntas...
            </p>
          ) : questions.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-blue-900/65">
              Não foram encontradas perguntas.
            </p>
          ) : filteredQuestions.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-blue-900/65">
              Nenhuma pergunta corresponde à pesquisa ou ao tema selecionado.
            </p>
          ) : (
            <ol className="max-h-[min(56vh,620px)] divide-y divide-blue-50 overflow-y-auto">
              {filteredQuestions.map(({ question, number }) => {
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
          )}
        </section>
        {selectedQuestion && selectedQuestionNumber !== null && (
          <QuestionReviewPanel
            key={selectedQuestion.id}
            onAssessmentSaved={handleAssessmentSaved}
            question={selectedQuestion}
            questionNumber={selectedQuestionNumber}
          />
        )}
      </div>
    </section>
  )
}

export default TeacherDashboardPage
