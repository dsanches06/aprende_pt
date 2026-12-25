import {
  BookOpen,
  CalendarDays,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  PlayCircle,
  Plus,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../context/useAuth'
import {
  libraryResourceTypes,
  libraryService,
  type LibraryResource,
  type LibraryResourceType,
  type NewLibraryResource,
} from '../services/libraryService'

type CategoryFilter =
  | 'all'
  | 'manuals'
  | 'worksheets'
  | 'exams'
  | 'videos'
  | 'other'

type LibraryFormState = {
  title: string
  description: string
  subject: string
  schoolYear: string
  resourceType: LibraryResourceType
  url: string
  file: File | null
}

const resourceTypeLabels: Record<LibraryResourceType, string> = {
  manual: 'Manual',
  summary: 'Resumo',
  worksheet: 'Ficha',
  exam: 'Exame',
  video: 'Vídeo',
  other: 'Outro',
}

const categoryFilters: Array<{
  value: CategoryFilter
  label: string
  types: LibraryResourceType[] | null
}> = [
  { value: 'all', label: 'Todos os Recursos', types: null },
  { value: 'manuals', label: 'Manuais e Resumos', types: ['manual', 'summary'] },
  {
    value: 'worksheets',
    label: 'Fichas e Exercícios',
    types: ['worksheet'],
  },
  { value: 'exams', label: 'Exames e Modelos', types: ['exam'] },
  { value: 'videos', label: 'Vídeos e Aulas', types: ['video'] },
  { value: 'other', label: 'Outros Recursos', types: ['other'] },
]

const initialForm: LibraryFormState = {
  title: '',
  description: '',
  subject: '',
  schoolYear: '',
  resourceType: 'manual',
  url: '',
  file: null,
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Não foi possível concluir a operação.'
}

function ResourceTypeIcon({ type }: { type: LibraryResourceType }) {
  if (type === 'video') {
    return <PlayCircle aria-hidden="true" className="text-red-600" size={18} />
  }
  if (type === 'manual' || type === 'summary') {
    return <BookOpen aria-hidden="true" className="text-blue-700" size={18} />
  }
  return <FileText aria-hidden="true" className="text-blue-700" size={18} />
}

function SummaryCard({
  label,
  value,
  Icon,
  tone,
}: {
  label: string
  value: number
  Icon: typeof BookOpen
  tone: string
}) {
  return (
    <article className="flex min-h-[68px] min-w-0 items-center gap-2 rounded-xl border border-blue-100 bg-white px-3 py-2 shadow-sm">
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${tone}`}>
        <Icon aria-hidden="true" size={19} />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[10px] leading-4 text-blue-900/70 sm:text-[11px]">
          {label}
        </p>
        <p className="text-sm font-bold leading-5 text-[#102d5f]">{value}</p>
      </div>
    </article>
  )
}

function LibraryPage() {
  const { session } = useAuth()
  const isTeacher = session?.user.userType === 'teacher'
  const [resources, setResources] = useState<LibraryResource[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [form, setForm] = useState<LibraryFormState>(initialForm)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [typeFilter, setTypeFilter] = useState<LibraryResourceType | 'all'>(
    'all',
  )
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [schoolYearFilter, setSchoolYearFilter] = useState('all')

  useEffect(() => {
    const controller = new AbortController()
    libraryService
      .list(controller.signal)
      .then(setResources)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        setLoadError(getErrorMessage(error))
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false)
      })

    return () => controller.abort()
  }, [])

  const subjects = useMemo(
    () =>
      [...new Set(resources.map((resource) => resource.subject))].sort(
        (left, right) => left.localeCompare(right, 'pt-PT'),
      ),
    [resources],
  )
  const schoolYears = useMemo(
    () =>
      [...new Set(resources.map((resource) => resource.schoolYear))].sort(
        (left, right) => left.localeCompare(right, 'pt-PT'),
      ),
    [resources],
  )
  const filteredResources = useMemo(() => {
    const selectedCategory = categoryFilters.find(
      (filter) => filter.value === category,
    )
    const normalizedSearch = search.trim().toLocaleLowerCase('pt-PT')

    return resources.filter((resource) => {
      const matchesCategory =
        !selectedCategory?.types ||
        selectedCategory.types.includes(resource.resourceType)
      const matchesType =
        typeFilter === 'all' || resource.resourceType === typeFilter
      const matchesSubject =
        subjectFilter === 'all' || resource.subject === subjectFilter
      const matchesSchoolYear =
        schoolYearFilter === 'all' ||
        resource.schoolYear === schoolYearFilter
      const matchesSearch =
        !normalizedSearch ||
        `${resource.title} ${resource.description ?? ''} ${resource.subject}`
          .toLocaleLowerCase('pt-PT')
          .includes(normalizedSearch)

      return (
        matchesCategory &&
        matchesType &&
        matchesSubject &&
        matchesSchoolYear &&
        matchesSearch
      )
    })
  }, [
    category,
    resources,
    schoolYearFilter,
    search,
    subjectFilter,
    typeFilter,
  ])

  const manualAndSummaryCount = resources.filter(
    (resource) =>
      resource.resourceType === 'manual' ||
      resource.resourceType === 'summary',
  ).length
  const worksheetCount = resources.filter(
    (resource) => resource.resourceType === 'worksheet',
  ).length
  const examCount = resources.filter(
    (resource) => resource.resourceType === 'exam',
  ).length
  const videoCount = resources.filter(
    (resource) => resource.resourceType === 'video',
  ).length

  function categoryCount(filter: CategoryFilter): number {
    const selectedCategory = categoryFilters.find(
      (item) => item.value === filter,
    )
    if (!selectedCategory?.types) return resources.length
    return resources.filter((resource) =>
      selectedCategory.types?.includes(resource.resourceType),
    ).length
  }

  async function submitResource(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session || !isTeacher || isSubmitting) return

    const uploadedFile = form.file
    if (form.resourceType !== 'video' && !uploadedFile) {
      setCreateError('Seleciona um ficheiro PDF.')
      return
    }

    if (uploadedFile && uploadedFile.size > 20 * 1024 * 1024) {
      setCreateError('O PDF não pode exceder 20 MB.')
      return
    }

    let resource: NewLibraryResource
    if (form.resourceType === 'video') {
      resource = {
        title: form.title,
        description: form.description,
        subject: form.subject,
        schoolYear: form.schoolYear,
        resourceType: 'video',
        url: form.url,
      }
    } else if (uploadedFile) {
      resource = {
        title: form.title,
        description: form.description,
        subject: form.subject,
        schoolYear: form.schoolYear,
        resourceType: form.resourceType,
        file: uploadedFile,
      }
    } else {
      setCreateError('Seleciona um ficheiro PDF.')
      return
    }

    setIsSubmitting(true)
    setCreateError(null)
    setSuccessMessage(null)
    try {
      const createdResource = await libraryService.create(
        session.token,
        resource,
      )
      setResources((current) => [createdResource, ...current])
      setForm(initialForm)
      setIsDialogOpen(false)
      setSuccessMessage('Recurso adicionado à Biblioteca.')
    } catch (error) {
      setCreateError(getErrorMessage(error))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 px-3 py-4 sm:px-5 sm:py-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-blue-950 sm:text-2xl">
            Biblioteca
          </h1>
          <p className="text-xs text-blue-900/70 sm:text-sm">
            Acede a manuais, recursos educativos, fichas, exames e vídeos.
          </p>
        </div>
        {isTeacher && (
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0055cc] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            onClick={() => {
              setCreateError(null)
              setSuccessMessage(null)
              setIsDialogOpen(true)
            }}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Adicionar Recurso
          </button>
        )}
      </header>

      {successMessage && (
        <p
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
          role="status"
        >
          {successMessage}
        </p>
      )}
      {loadError && (
        <p
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          role="alert"
        >
          {loadError}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        <SummaryCard
          Icon={BookOpen}
          label="Total de Recursos"
          tone="bg-blue-50 text-blue-700"
          value={resources.length}
        />
        <SummaryCard
          Icon={FileText}
          label="Manuais / Resumos"
          tone="bg-sky-50 text-sky-700"
          value={manualAndSummaryCount}
        />
        <SummaryCard
          Icon={GraduationCap}
          label="Fichas e Exercícios"
          tone="bg-violet-50 text-violet-700"
          value={worksheetCount}
        />
        <SummaryCard
          Icon={CalendarDays}
          label="Exames e Modelos"
          tone="bg-amber-50 text-amber-700"
          value={examCount}
        />
        <SummaryCard
          Icon={PlayCircle}
          label="Vídeos / Aulas"
          tone="bg-rose-50 text-rose-700"
          value={videoCount}
        />
      </div>

      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
          <h2 className="mb-2 text-sm font-bold text-blue-950">Categorias</h2>
          <nav aria-label="Categorias de recursos" className="space-y-1">
            {categoryFilters.map((filter) => (
              <button
                aria-pressed={category === filter.value}
                className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[11px] transition-colors ${
                  category === filter.value
                    ? 'bg-blue-50 font-semibold text-blue-800'
                    : 'text-blue-950 hover:bg-slate-50'
                }`}
                key={filter.value}
                onClick={() => setCategory(filter.value)}
                type="button"
              >
                <span>{filter.label}</span>
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold">
                  {categoryCount(filter.value)}
                </span>
              </button>
            ))}
          </nav>
        </aside>

        <section className="min-w-0 overflow-hidden rounded-xl border border-blue-100 bg-white shadow-sm">
          <div className="grid gap-2 border-b border-blue-100 p-3 md:grid-cols-[minmax(180px,1fr)_repeat(3,minmax(120px,160px))]">
            <label className="relative block">
              <span className="sr-only">Pesquisar recursos</span>
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-blue-700"
                size={15}
              />
              <input
                className="min-h-9 w-full rounded-lg border border-blue-200 bg-white pl-9 pr-3 text-xs text-blue-950 outline-none placeholder:text-blue-900/50 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Pesquisar por título, tema ou conteúdo..."
                value={search}
              />
            </label>
            <label className="text-[10px] font-medium text-blue-900">
              <span className="sr-only">Disciplina</span>
              <select
                className="min-h-9 w-full rounded-lg border border-blue-200 bg-white px-2 text-xs text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                onChange={(event) => setSubjectFilter(event.target.value)}
                value={subjectFilter}
              >
                <option value="all">Todas as Disciplinas</option>
                {subjects.map((subject) => (
                  <option key={subject} value={subject}>
                    {subject}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[10px] font-medium text-blue-900">
              <span className="sr-only">Ano escolar</span>
              <select
                className="min-h-9 w-full rounded-lg border border-blue-200 bg-white px-2 text-xs text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                onChange={(event) => setSchoolYearFilter(event.target.value)}
                value={schoolYearFilter}
              >
                <option value="all">Todos os Anos</option>
                {schoolYears.map((schoolYear) => (
                  <option key={schoolYear} value={schoolYear}>
                    {schoolYear}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[10px] font-medium text-blue-900">
              <span className="sr-only">Tipo de recurso</span>
              <select
                className="min-h-9 w-full rounded-lg border border-blue-200 bg-white px-2 text-xs text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                onChange={(event) => {
                  const value = event.target.value
                  if (value === 'all') {
                    setTypeFilter('all')
                    return
                  }
                  const resourceType = libraryResourceTypes.find(
                    (type) => type === value,
                  )
                  if (resourceType) setTypeFilter(resourceType)
                }}
                value={typeFilter}
              >
                <option value="all">Todos os Tipos</option>
                {libraryResourceTypes.map((type) => (
                  <option key={type} value={type}>
                    {resourceTypeLabels[type]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 text-[10px] font-semibold text-blue-900">
                  <th className="px-3 py-2.5">Recurso</th>
                  <th className="px-3 py-2.5">Disciplina</th>
                  <th className="px-3 py-2.5">Ano</th>
                  <th className="px-3 py-2.5">Tipo</th>
                  <th className="px-3 py-2.5">Data</th>
                  <th className="px-3 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-50">
                {isLoading ? (
                  <tr>
                    <td
                      className="px-3 py-12 text-center text-xs text-blue-900/70"
                      colSpan={6}
                    >
                      A carregar recursos...
                    </td>
                  </tr>
                ) : loadError ? (
                  <tr>
                    <td
                      className="px-3 py-12 text-center text-xs text-red-700"
                      colSpan={6}
                    >
                      Não foi possível carregar a Biblioteca.
                    </td>
                  </tr>
                ) : filteredResources.length === 0 ? (
                  <tr>
                    <td
                      className="px-3 py-12 text-center text-xs text-blue-900/70"
                      colSpan={6}
                    >
                      {resources.length === 0
                        ? 'Ainda não existem recursos. Os professores podem adicioná-los à Biblioteca.'
                        : 'Não foram encontrados recursos com estes filtros.'}
                    </td>
                  </tr>
                ) : (
                  filteredResources.map((resource) => (
                    <ResourceRow key={resource.id} resource={resource} />
                  ))
                )}
              </tbody>
            </table>
          </div>
          {!isLoading && (
            <p className="border-t border-blue-50 px-3 py-2 text-[10px] text-blue-900/60">
              {filteredResources.length} recurso
              {filteredResources.length === 1 ? '' : 's'}
            </p>
          )}
        </section>
      </div>

      {isDialogOpen && (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/40 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSubmitting) {
              setIsDialogOpen(false)
            }
          }}
        >
          <section
            aria-labelledby="library-dialog-title"
            aria-modal="true"
            className="my-auto w-full max-w-xl rounded-2xl border border-blue-100 bg-white p-4 shadow-xl sm:p-6"
            role="dialog"
          >
            <header className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2
                  className="text-lg font-bold text-blue-950"
                  id="library-dialog-title"
                >
                  Adicionar Recurso
                </h2>
                <p className="mt-1 text-xs text-blue-900/65">
                  Guarda o recurso e disponibiliza-o na Biblioteca. Adiciona apenas materiais que possas partilhar.
                </p>
              </div>
              <button
                aria-label="Fechar formulário"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-blue-900 hover:bg-blue-50 disabled:opacity-50"
                disabled={isSubmitting}
                onClick={() => setIsDialogOpen(false)}
                type="button"
              >
                <X aria-hidden="true" size={17} />
              </button>
            </header>

            <form className="space-y-3" onSubmit={submitResource}>
              <label className="block text-xs font-semibold text-blue-950">
                Título *
                <input
                  className="mt-1 block min-h-10 w-full rounded-lg border border-blue-200 px-3 text-xs font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  maxLength={180}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      title: event.target.value,
                    }))
                  }
                  required
                  value={form.title}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-blue-950">
                  Disciplina *
                  <input
                    className="mt-1 block min-h-10 w-full rounded-lg border border-blue-200 px-3 text-xs font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    maxLength={120}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        subject: event.target.value,
                      }))
                    }
                    placeholder="Ex.: Matemática A"
                    required
                    value={form.subject}
                  />
                </label>
                <label className="block text-xs font-semibold text-blue-950">
                  Ano Escolar *
                  <input
                    className="mt-1 block min-h-10 w-full rounded-lg border border-blue-200 px-3 text-xs font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    maxLength={80}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        schoolYear: event.target.value,
                      }))
                    }
                    placeholder="Ex.: 12.º ano"
                    required
                    value={form.schoolYear}
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-blue-950">
                Tipo de Recurso *
                <select
                  className="mt-1 block min-h-10 w-full rounded-lg border border-blue-200 bg-white px-3 text-xs font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  onChange={(event) => {
                    const resourceType = libraryResourceTypes.find(
                      (type) => type === event.target.value,
                    )
                    if (!resourceType) return
                    setForm((current) => ({
                      ...current,
                      resourceType,
                      file: null,
                      url: '',
                    }))
                  }}
                  value={form.resourceType}
                >
                  {libraryResourceTypes.map((type) => (
                    <option key={type} value={type}>
                      {resourceTypeLabels[type]}
                    </option>
                  ))}
                </select>
              </label>

              {form.resourceType === 'video' ? (
                <label className="block text-xs font-semibold text-blue-950">
                  URL do Vídeo *
                  <input
                    className="mt-1 block min-h-10 w-full rounded-lg border border-blue-200 px-3 text-xs font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        url: event.target.value,
                      }))
                    }
                    placeholder="https://..."
                    required
                    type="url"
                    value={form.url}
                  />
                </label>
              ) : (
                <label className="block text-xs font-semibold text-blue-950">
                  Ficheiro PDF * (máximo 20 MB)
                  <input
                    accept="application/pdf,.pdf"
                    className="mt-1 block min-h-10 w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-normal file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-2 file:py-1 file:text-xs file:font-semibold file:text-blue-800"
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        file: event.target.files?.[0] ?? null,
                      }))
                    }
                    required
                    type="file"
                  />
                </label>
              )}

              <label className="block text-xs font-semibold text-blue-950">
                Descrição
                <textarea
                  className="mt-1 block min-h-20 w-full resize-y rounded-lg border border-blue-200 px-3 py-2 text-xs font-normal outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  maxLength={1500}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      description: event.target.value,
                    }))
                  }
                  value={form.description}
                />
              </label>

              {createError && (
                <p className="text-xs text-red-700" role="alert">
                  {createError}
                </p>
              )}

              <footer className="flex justify-end gap-2 pt-1">
                <button
                  className="min-h-10 rounded-lg border border-blue-200 px-4 text-xs font-semibold text-blue-900 hover:bg-blue-50 disabled:opacity-50"
                  disabled={isSubmitting}
                  onClick={() => setIsDialogOpen(false)}
                  type="button"
                >
                  Cancelar
                </button>
                <button
                  className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0055cc] px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
                  disabled={isSubmitting}
                  type="submit"
                >
                  <Plus aria-hidden="true" size={15} />
                  {isSubmitting ? 'A guardar...' : 'Adicionar Recurso'}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}

function ResourceRow({ resource }: { resource: LibraryResource }) {
  const actionUrl = resource.fileUrl ?? resource.url
  const date = new Date(resource.createdAt).toLocaleDateString('pt-PT')

  return (
    <tr className="text-[11px] text-blue-950">
      <td className="max-w-[300px] px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <ResourceTypeIcon type={resource.resourceType} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{resource.title}</p>
            {resource.description && (
              <p className="truncate text-[10px] text-blue-900/60">
                {resource.description}
              </p>
            )}
          </div>
        </div>
      </td>
      <td className="px-3 py-2.5">
        <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800">
          {resource.subject}
        </span>
      </td>
      <td className="whitespace-nowrap px-3 py-2.5">{resource.schoolYear}</td>
      <td className="px-3 py-2.5">
        <span className="rounded-full bg-violet-50 px-2 py-1 text-[10px] font-semibold text-violet-800">
          {resourceTypeLabels[resource.resourceType]}
        </span>
      </td>
      <td className="whitespace-nowrap px-3 py-2.5">{date}</td>
      <td className="px-3 py-2.5">
        <div className="flex justify-end gap-1.5">
          {actionUrl && (
            <a
              aria-label={`Abrir ${resource.title}`}
              className="grid h-8 w-8 place-items-center rounded-lg border border-blue-200 text-blue-800 transition-colors hover:bg-blue-50"
              href={actionUrl}
              rel={resource.url ? 'noreferrer' : undefined}
              target="_blank"
              title={resource.url ? 'Abrir vídeo' : 'Visualizar PDF'}
            >
              <ExternalLink aria-hidden="true" size={15} />
            </a>
          )}
          {resource.fileUrl && (
            <a
              aria-label={`Descarregar ${resource.title}`}
              className="grid h-8 w-8 place-items-center rounded-lg border border-blue-200 text-blue-800 transition-colors hover:bg-blue-50"
              href={`${resource.fileUrl}?download=1`}
              title="Descarregar PDF"
            >
              <Download aria-hidden="true" size={15} />
            </a>
          )}
        </div>
      </td>
    </tr>
  )
}

export default LibraryPage
