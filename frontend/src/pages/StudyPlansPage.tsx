import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  LoaderCircle,
  Plus,
  Sparkles,
  Target,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router";
import { useAuth } from "../context/useAuth";
import {
  studyPlanService,
  type StudyPlanAudienceType,
  type StudyPlanDetail,
  type StudyPlanDurationType,
  type StudyPlanInput,
  type StudyPlanListItem,
  type StudyPlanPurpose,
  type StudyPlanSchoolYear,
  type StudyPlanSessionInput,
  type StudyPlanStudent,
} from "../services/studyPlanService";

const steps = [
  "Informações básicas",
  "Conteúdos e temas",
  "Organização semanal",
  "Revisão e finalização",
];

type PlanForm = Omit<StudyPlanInput, "audienceLabel"> & {
  audienceLabel: string;
  schoolYearId: number;
};

function localDateString(date: Date): string {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
}

function dateAfterWeeks(startDate: string, weeks: number): string {
  const endDate = new Date(`${startDate}T00:00:00.000Z`);
  endDate.setUTCDate(endDate.getUTCDate() + weeks * 7 - 1);
  return endDate.toISOString().slice(0, 10);
}

function createInitialForm(years: StudyPlanSchoolYear[]): PlanForm {
  const startDate = localDateString(new Date());
  const durationWeeks = 4;
  const firstYear = years[0];
  const firstSubject = firstYear?.subjects[0];
  return {
    title: "",
    goal: "",
    subjectId: firstSubject?.id ?? 0,
    schoolYearId: firstYear?.id ?? 0,
    purpose: "revision",
    durationType: "4_weeks",
    durationWeeks,
    startDate,
    endDate: dateAfterWeeks(startDate, durationWeeks),
    audienceType: "class",
    audienceLabel: "",
    studentIds: [],
    topicSelections: [],
    sessions: [],
    status: "draft",
    aiGenerated: false,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Não foi possível concluir a operação.";
}

function purposeLabel(purpose: StudyPlanPurpose): string {
  return {
    exam_preparation: "Preparação para exame",
    revision: "Revisão",
    reinforcement: "Reforço",
    personalized: "Personalizado",
  }[purpose];
}

function statusLabel(status: StudyPlanListItem["status"]): string {
  return {
    draft: "Rascunho",
    active: "Ativo",
    paused: "Pausado",
    completed: "Concluído",
    archived: "Arquivado",
  }[status];
}

function audienceLabel(plan: StudyPlanListItem): string {
  return plan.audienceType === "students"
    ? `${plan.assignedStudentCount} aluno${plan.assignedStudentCount === 1 ? "" : "s"}`
    : plan.audienceLabel ?? "Turma";
}

function makeInitialSessions(
  form: PlanForm,
  curriculumTopics: StudyPlanSchoolYear["subjects"][number]["topics"],
): StudyPlanSessionInput[] {
  const previousSessions = new Map(
    form.sessions.map((session) => [
      `${session.topicId}:${session.subtopicId}`,
      session,
    ]),
  );
  const selected = form.topicSelections.flatMap((selection) =>
    selection.subtopicIds.map((subtopicId) => ({
      topicId: selection.topicId,
      subtopicId,
    })),
  );
  return selected.map(({ topicId, subtopicId }, index) => {
    const saved = previousSessions.get(`${topicId}:${subtopicId}`);
    if (saved) return saved;
    const dayOffset =
      selected.length < 2
        ? 0
        : Math.round(
            (index / (selected.length - 1)) *
              (form.durationWeeks * 7 - 1),
          );
    const date = new Date(
      Date.parse(`${form.startDate}T00:00:00.000Z`) +
        dayOffset * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);
    const subtopic = curriculumTopics
      .find((topic) => topic.id === topicId)
      ?.subtopics.find((item) => item.id === subtopicId);
    return {
      topicId,
      subtopicId,
      title: subtopic ? `Estudar ${subtopic.name}` : "Sessão de estudo",
      description: "",
      date,
      durationMinutes: 45,
    };
  });
}

function StudyPlanCard({
  plan,
  onOpen,
}: {
  plan: StudyPlanListItem;
  onOpen: (id: number) => void;
}) {
  return (
    <article className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-800">
            <BookOpen aria-hidden="true" size={12} />
            {plan.subject} · {plan.schoolYear}
          </span>
          <h2 className="mt-2 truncate text-sm font-bold text-blue-950 sm:text-base">
            {plan.title}
          </h2>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-blue-900/70">
            {plan.goal}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${
            plan.status === "active"
              ? "bg-emerald-50 text-emerald-800"
              : plan.status === "draft"
                ? "bg-amber-50 text-amber-800"
                : "bg-slate-100 text-slate-700"
          }`}
        >
          {statusLabel(plan.status)}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 text-[11px] text-blue-900/70 sm:grid-cols-4">
        <span className="inline-flex items-center gap-1.5">
          <Target aria-hidden="true" size={14} />
          {purposeLabel(plan.purpose)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays aria-hidden="true" size={14} />
          {plan.durationWeeks} semanas
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Users aria-hidden="true" size={14} />
          {audienceLabel(plan)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <FileText aria-hidden="true" size={14} />
          {plan.sessionCount} sessões
        </span>
      </div>
      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-[10px] text-blue-900/70">
          <span>Progresso</span>
          <span>{plan.progressPercent}%</span>
        </div>
        <div
          aria-label={`Progresso: ${plan.progressPercent}%`}
          className="h-1.5 overflow-hidden rounded-full bg-blue-50"
          role="img"
        >
          <div
            className="h-full rounded-full bg-[#0878F9]"
            style={{ width: `${plan.progressPercent}%` }}
          />
        </div>
      </div>
      <button
        className="mt-4 min-h-9 rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50"
        onClick={() => onOpen(plan.id)}
        type="button"
      >
        Ver plano
      </button>
    </article>
  );
}

function StudyPlansPage() {
  const { session, isRestoringSession } = useAuth();
  const token = session?.token;
  const isTeacher = session?.user.userType === "teacher";
  const [catalog, setCatalog] = useState<StudyPlanSchoolYear[]>([]);
  const [plans, setPlans] = useState<StudyPlanListItem[]>([]);
  const [studentListState, setStudentListState] = useState<{
    schoolYearId: number;
    students: StudyPlanStudent[];
  }>({ schoolYearId: 0, students: [] });
  const [form, setForm] = useState<PlanForm | null>(null);
  const [step, setStep] = useState(0);
  const [selectedPlan, setSelectedPlan] = useState<StudyPlanDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const loadPlans = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return;
      setPlans(await studyPlanService.listPlans(token, signal));
    },
    [token],
  );

  useEffect(() => {
    if (!token || !isTeacher) return;
    const controller = new AbortController();
    Promise.all([
      studyPlanService.listCatalog(token, controller.signal),
      studyPlanService.listPlans(token, controller.signal),
    ])
      .then(([years, studyPlans]) => {
        setCatalog(years);
        setPlans(studyPlans);
        setForm(createInitialForm(years));
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [isTeacher, token]);

  useEffect(() => {
    if (!token || !form?.schoolYearId) return;
    const controller = new AbortController();
    studyPlanService
      .listStudents(token, form.schoolYearId, controller.signal)
      .then((students) =>
        setStudentListState({ schoolYearId: form.schoolYearId, students }),
      )
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setStudentListState({
            schoolYearId: form.schoolYearId,
            students: [],
          });
          setFormError(errorMessage(error));
        }
      })
    return () => controller.abort();
  }, [form?.schoolYearId, token]);

  const hasCurrentStudentList =
    studentListState.schoolYearId === form?.schoolYearId;
  const students = hasCurrentStudentList ? studentListState.students : [];
  const isLoadingStudents = Boolean(
    form?.schoolYearId && !hasCurrentStudentList,
  );

  const selectedYear = useMemo(
    () => catalog.find((year) => year.id === form?.schoolYearId),
    [catalog, form?.schoolYearId],
  );
  const selectedSubject = selectedYear?.subjects.find(
    (subject) => subject.id === form?.subjectId,
  );
  const selectedTopics = useMemo(
    () =>
      form?.topicSelections.flatMap((selection) => {
        const topic = selectedSubject?.topics.find(
          (item) => item.id === selection.topicId,
        );
        if (!topic) return [];
        return selection.subtopicIds.flatMap((subtopicId) => {
          const subtopic = topic.subtopics.find(
            (item) => item.id === subtopicId,
          );
          return subtopic
            ? [{ topicId: topic.id, topic: topic.name, subtopic }]
            : [];
        });
      }) ?? [],
    [form?.topicSelections, selectedSubject],
  );

  if (!isRestoringSession && !isTeacher) {
    return <Navigate replace to="/" />;
  }

  function openWizard() {
    setForm((current) => {
      const next = createInitialForm(catalog);
      const schoolYearId = current?.schoolYearId ?? next.schoolYearId;
      const year = catalog.find((item) => item.id === schoolYearId);
      return {
        ...next,
        schoolYearId,
        subjectId: year?.subjects[0]?.id ?? 0,
      };
    });
    setStep(0);
    setFormError(null);
    setSuccessMessage(null);
    setIsWizardOpen(true);
  }

  function updateForm<K extends keyof PlanForm>(key: K, value: PlanForm[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  function changeStartDate(startDate: string) {
    setForm((current) =>
      current
        ? {
            ...current,
            startDate,
            endDate: dateAfterWeeks(startDate, current.durationWeeks),
            sessions: [],
            aiGenerated: false,
          }
        : current,
    );
  }

  function changeDuration(
    durationType: StudyPlanDurationType,
    customWeeks = 4,
  ) {
    const durationWeeks =
      durationType === "custom"
        ? Math.max(1, Math.min(52, customWeeks))
        : Number.parseInt(durationType, 10);
    setForm((current) =>
      current
        ? {
            ...current,
            durationType,
            durationWeeks,
            endDate: dateAfterWeeks(current.startDate, durationWeeks),
            sessions: [],
            aiGenerated: false,
          }
        : current,
    );
  }

  function toggleTopic(topicId: number, checked: boolean) {
    setForm((current) => {
      if (!current) return current;
      const topic = selectedSubject?.topics.find((item) => item.id === topicId);
      if (!topic) return current;
      const topicSelections = checked
        ? [
            ...current.topicSelections,
            {
              topicId,
              subtopicIds: topic.subtopics.map((subtopic) => subtopic.id),
            },
          ]
        : current.topicSelections.filter(
            (selection) => selection.topicId !== topicId,
          );
      return { ...current, topicSelections };
    });
  }

  function toggleSubtopic(
    topicId: number,
    subtopicId: number,
    checked: boolean,
  ) {
    setForm((current) => {
      if (!current) return current;
      const existing = current.topicSelections.find(
        (selection) => selection.topicId === topicId,
      );
      const subtopicIds = new Set(existing?.subtopicIds ?? []);
      if (checked) subtopicIds.add(subtopicId);
      else subtopicIds.delete(subtopicId);
      const topicSelections = current.topicSelections.filter(
        (selection) => selection.topicId !== topicId,
      );
      if (subtopicIds.size > 0) {
        topicSelections.push({ topicId, subtopicIds: [...subtopicIds] });
      }
      return { ...current, topicSelections };
    });
  }

  function nextStep() {
    if (!form) return;
    setFormError(null);
    if (step === 0) {
      if (!form.title.trim() || !form.goal.trim() || !form.subjectId) {
        setFormError("Preenche o título, o objetivo, o ano e a disciplina.");
        return;
      }
      if (
        form.audienceType === "students" &&
        form.studentIds.length === 0
      ) {
        setFormError("Seleciona pelo menos um aluno para o plano.");
        return;
      }
      if (
        form.audienceType !== "students" &&
        !form.audienceLabel.trim()
      ) {
        setFormError("Indica o nome da turma ou do grupo.");
        return;
      }
    } else if (step === 1 && form.topicSelections.length === 0) {
      setFormError("Seleciona pelo menos um tema e um subtema curricular.");
      return;
    } else if (step === 2) {
      if (form.sessions.length === 0) {
        setFormError("Adiciona pelo menos uma sessão à organização semanal.");
        return;
      }
      const coveredSubtopics = new Set(
        form.sessions.map(
          (session) => `${session.topicId}:${session.subtopicId}`,
        ),
      );
      if (
        selectedTopics.some(
          ({ topicId, subtopic }) =>
            !coveredSubtopics.has(`${topicId}:${subtopic.id}`),
        )
      ) {
        setFormError(
          "Inclui pelo menos uma sessão para cada subtema selecionado.",
        );
        return;
      }
    }

    if (step === 1) {
      setForm((current) =>
        current
          ? {
              ...current,
              sessions: makeInitialSessions(
                current,
                selectedSubject?.topics ?? [],
              ),
            }
          : current,
      );
    }
    setStep((current) => Math.min(current + 1, steps.length - 1));
  }

  function previousStep() {
    setFormError(null);
    setStep((current) => Math.max(current - 1, 0));
  }

  function updateSession(
    index: number,
    key: keyof StudyPlanSessionInput,
    value: string | number,
  ) {
    setForm((current) =>
      current
        ? {
            ...current,
            sessions: current.sessions.map((session, sessionIndex) =>
              sessionIndex === index
                ? { ...session, [key]: value }
                : session,
            ),
          }
        : current,
    );
  }

  function addSession() {
    if (!form || selectedTopics.length === 0) return;
    const counts = new Map<string, number>();
    for (const session of form.sessions) {
      const key = `${session.topicId}:${session.subtopicId}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const nextSubtopic = [...selectedTopics].sort(
      (first, second) =>
        (counts.get(`${first.topicId}:${first.subtopic.id}`) ?? 0) -
        (counts.get(`${second.topicId}:${second.subtopic.id}`) ?? 0),
    )[0];
    if (!nextSubtopic) return;
    setForm((current) =>
      current
        ? {
            ...current,
            sessions: [
              ...current.sessions,
              {
                topicId: nextSubtopic.topicId,
                subtopicId: nextSubtopic.subtopic.id,
                title: "Nova sessão",
                description: "",
                date: current.startDate,
                durationMinutes: 45,
              },
            ],
          }
        : current,
    );
  }

  async function suggestSchedule() {
    if (!token || !form) return;
    setIsSuggesting(true);
    setFormError(null);
    try {
      const { schoolYearId: _schoolYearId, audienceLabel: label, ...fields } =
        form;
      const suggestions = await studyPlanService.suggestSchedule(token, {
        ...fields,
        audienceLabel: form.audienceType === "students" ? null : label.trim(),
      });
      setForm((current) =>
        current
          ? { ...current, sessions: suggestions, aiGenerated: true }
          : current,
      );
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setIsSuggesting(false);
    }
  }

  async function submitPlan() {
    if (!token || !form) return;
    setIsSaving(true);
    setFormError(null);
    try {
      const { schoolYearId: _schoolYearId, audienceLabel: label, ...fields } =
        form;
      await studyPlanService.create(token, {
        ...fields,
        audienceLabel: form.audienceType === "students" ? null : label.trim(),
      });
      await loadPlans();
      setIsWizardOpen(false);
      setSuccessMessage("Plano de estudo criado com sucesso.");
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  async function openPlan(id: number) {
    if (!token) return;
    setSelectedPlan(null);
    setFormError(null);
    try {
      setSelectedPlan(await studyPlanService.findPlan(token, id));
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  const planStats = {
    total: plans.length,
    active: plans.filter((plan) => plan.status === "active").length,
    drafts: plans.filter((plan) => plan.status === "draft").length,
  };

  const fieldClass =
    "min-h-10 w-full rounded-lg border border-blue-200 bg-white px-3 text-sm text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
  const labelClass = "grid gap-1.5 text-xs font-semibold text-blue-900";

  return (
    <section
      aria-busy={isLoading}
      className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-4 px-3 py-4 text-blue-950 sm:px-5 sm:py-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight text-blue-950 sm:text-2xl">
            Planos de Estudo
          </h1>
          <p className="mt-1 text-xs text-blue-900/70 sm:text-sm">
            Cria, organiza e acompanha planos alinhados com o currículo.
          </p>
        </div>
        {!isWizardOpen && (
          <button
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0055cc] px-4 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            onClick={openWizard}
            type="button"
          >
            <Plus aria-hidden="true" size={16} />
            Criar Novo Plano
          </button>
        )}
      </header>

      {successMessage && !isWizardOpen && (
        <p
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900"
          role="status"
        >
          <CheckCircle2 aria-hidden="true" size={15} />
          {successMessage}
        </p>
      )}
      {(loadError || formError) && (
        <p
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
          role="alert"
        >
          <AlertCircle aria-hidden="true" size={15} />
          {formError ?? loadError}
        </p>
      )}

      {isWizardOpen && form ? (
        <section
          aria-labelledby="study-plan-wizard-title"
          className="rounded-2xl border border-blue-100 bg-white shadow-sm"
        >
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 p-4 sm:p-5">
            <div>
              <button
                className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-950"
                onClick={() => setIsWizardOpen(false)}
                type="button"
              >
                <ArrowLeft aria-hidden="true" size={14} />
                Voltar aos planos
              </button>
              <h2
                className="text-lg font-bold text-blue-950 sm:text-xl"
                id="study-plan-wizard-title"
              >
                Criar Novo Plano de Estudo
              </h2>
            </div>
            <span className="text-xs font-semibold text-blue-700">
              Etapa {step + 1} de {steps.length}
            </span>
          </header>

          <ol
            aria-label="Etapas de criação do plano"
            className="grid grid-cols-2 gap-2 border-b border-blue-100 p-3 sm:grid-cols-4 sm:p-4"
          >
            {steps.map((label, index) => (
              <li
                aria-current={step === index ? "step" : undefined}
                className={`flex items-center gap-2 rounded-lg px-2 py-2 text-[10px] font-semibold sm:text-xs ${
                  step === index
                    ? "bg-blue-50 text-blue-800"
                    : step > index
                      ? "text-emerald-800"
                      : "text-blue-900/55"
                }`}
                key={label}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                    step > index
                      ? "bg-emerald-100"
                      : step === index
                        ? "bg-[#0055cc] text-white"
                        : "bg-slate-100"
                  }`}
                >
                  {step > index ? (
                    <Check aria-hidden="true" size={13} />
                  ) : (
                    index + 1
                  )}
                </span>
                <span>{label}</span>
              </li>
            ))}
          </ol>

          <div className="min-h-[380px] p-4 sm:p-6">
            {step === 0 && (
              <div className="mx-auto max-w-4xl">
                <h3 className="text-base font-bold text-blue-950">
                  Informações Básicas
                </h3>
                <p className="mb-5 mt-1 text-xs text-blue-900/65">
                  Define o objetivo, a duração e os alunos a quem se destina.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className={labelClass}>
                    Ano escolar
                    <select
                      className={fieldClass}
                      onChange={(event) => {
                        const schoolYearId = Number(event.target.value);
                        const year = catalog.find(
                          (item) => item.id === schoolYearId,
                        );
                        setForm((current) =>
                          current
                            ? {
                                ...current,
                                schoolYearId,
                                subjectId: year?.subjects[0]?.id ?? 0,
                                topicSelections: [],
                                sessions: [],
                                studentIds: [],
                              }
                            : current,
                        );
                      }}
                      value={form.schoolYearId}
                    >
                      <option value={0}>Seleciona o ano escolar</option>
                      {catalog.map((year) => (
                        <option key={year.id} value={year.id}>
                          {year.name} · {year.level}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={labelClass}>
                    Disciplina
                    <select
                      className={fieldClass}
                      onChange={(event) => {
                        const subjectId = Number(event.target.value);
                        setForm((current) =>
                          current
                            ? {
                                ...current,
                                subjectId,
                                topicSelections: [],
                                sessions: [],
                              }
                            : current,
                        );
                      }}
                      value={form.subjectId}
                    >
                      <option value={0}>Seleciona a disciplina</option>
                      {(selectedYear?.subjects ?? []).map((subject) => (
                        <option key={subject.id} value={subject.id}>
                          {subject.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={`${labelClass} sm:col-span-2`}>
                    Título do plano
                    <input
                      className={fieldClass}
                      maxLength={200}
                      onChange={(event) =>
                        updateForm("title", event.target.value)
                      }
                      placeholder="Ex.: Preparação para o exame de Matemática"
                      value={form.title}
                    />
                  </label>
                  <label className={`${labelClass} sm:col-span-2`}>
                    Objetivo
                    <textarea
                      className="min-h-24 w-full rounded-lg border border-blue-200 bg-white p-3 text-sm text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                      maxLength={1000}
                      onChange={(event) =>
                        updateForm("goal", event.target.value)
                      }
                      placeholder="Descreve o que os alunos deverão alcançar."
                      value={form.goal}
                    />
                  </label>
                  <label className={labelClass}>
                    Finalidade
                    <select
                      className={fieldClass}
                      onChange={(event) =>
                        updateForm(
                          "purpose",
                          event.target.value as StudyPlanPurpose,
                        )
                      }
                      value={form.purpose}
                    >
                      <option value="exam_preparation">
                        Preparação para exame
                      </option>
                      <option value="revision">Revisão</option>
                      <option value="reinforcement">Reforço</option>
                      <option value="personalized">Personalizado</option>
                    </select>
                  </label>
                  <div className={labelClass}>
                    Duração
                    <div className="flex gap-2">
                      <select
                        aria-label="Tipo de duração"
                        className={fieldClass}
                        onChange={(event) =>
                          changeDuration(
                            event.target.value as StudyPlanDurationType,
                          )
                        }
                        value={form.durationType}
                      >
                        <option value="4_weeks">4 semanas</option>
                        <option value="8_weeks">8 semanas</option>
                        <option value="12_weeks">12 semanas</option>
                        <option value="custom">Personalizada</option>
                      </select>
                      {form.durationType === "custom" && (
                        <input
                          aria-label="Duração personalizada em semanas"
                          className={`${fieldClass} max-w-24`}
                          max={52}
                          min={1}
                          onChange={(event) =>
                            changeDuration("custom", Number(event.target.value))
                          }
                          type="number"
                          value={form.durationWeeks}
                        />
                      )}
                    </div>
                  </div>
                  <label className={labelClass}>
                    Data de início
                    <input
                      className={fieldClass}
                      onChange={(event) => changeStartDate(event.target.value)}
                      type="date"
                      value={form.startDate}
                    />
                  </label>
                  <label className={labelClass}>
                    Data de fim
                    <input
                      aria-readonly="true"
                      className={`${fieldClass} bg-slate-50`}
                      readOnly
                      type="date"
                      value={form.endDate}
                    />
                  </label>
                  <label className={labelClass}>
                    Público-alvo
                    <select
                      className={fieldClass}
                      onChange={(event) =>
                        setForm((current) =>
                          current
                            ? {
                                ...current,
                                audienceType: event.target
                                  .value as StudyPlanAudienceType,
                                audienceLabel: "",
                                studentIds: [],
                              }
                            : current,
                        )
                      }
                      value={form.audienceType}
                    >
                      <option value="class">Turma</option>
                      <option value="group">Grupo</option>
                      <option value="students">Alunos específicos</option>
                    </select>
                  </label>
                  {form.audienceType !== "students" ? (
                    <label className={labelClass}>
                      Nome da {form.audienceType === "class" ? "turma" : "grupo"}
                      <input
                        className={fieldClass}
                        maxLength={200}
                        onChange={(event) =>
                          updateForm("audienceLabel", event.target.value)
                        }
                        placeholder={
                          form.audienceType === "class"
                            ? "Ex.: 12.º A"
                            : "Ex.: Grupo de apoio"
                        }
                        value={form.audienceLabel}
                      />
                    </label>
                  ) : (
                    <fieldset className="grid gap-2 sm:col-span-2">
                      <legend className="mb-1 text-xs font-semibold text-blue-900">
                        Selecionar alunos do ano escolar
                      </legend>
                      {isLoadingStudents ? (
                        <p className="text-xs text-blue-900/65">
                          A carregar alunos…
                        </p>
                      ) : students.length === 0 ? (
                        <p className="text-xs text-blue-900/65">
                          Não existem alunos registados neste ano escolar.
                        </p>
                      ) : (
                        <div className="grid max-h-48 gap-2 overflow-y-auto rounded-lg border border-blue-100 p-3 sm:grid-cols-2">
                          {students.map((student) => (
                            <label
                              className="flex items-center gap-2 text-xs text-blue-900"
                              key={student.id}
                            >
                              <input
                                checked={form.studentIds.includes(student.id)}
                                onChange={(event) =>
                                  setForm((current) =>
                                    current
                                      ? {
                                          ...current,
                                          studentIds: event.target.checked
                                            ? [
                                                ...current.studentIds,
                                                student.id,
                                              ]
                                            : current.studentIds.filter(
                                                (id) => id !== student.id,
                                              ),
                                        }
                                      : current,
                                  )
                                }
                                type="checkbox"
                              />
                              <span>
                                {student.name}
                                <span className="ml-1 text-blue-900/55">
                                  {student.email}
                                </span>
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                    </fieldset>
                  )}
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="mx-auto max-w-4xl">
                <h3 className="text-base font-bold text-blue-950">
                  Conteúdos e Temas
                </h3>
                <p className="mb-5 mt-1 text-xs text-blue-900/65">
                  Seleciona os temas e subtemas do currículo de{" "}
                  {selectedSubject?.name ?? "—"}. A IA não cria conteúdos
                  curriculares.
                </p>
                {!selectedSubject?.topics.length ? (
                  <p className="rounded-lg bg-amber-50 p-4 text-xs text-amber-900">
                    Não existem temas curriculares disponíveis para esta
                    disciplina.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedSubject.topics.map((topic) => {
                      const selected = form.topicSelections.find(
                        (selection) => selection.topicId === topic.id,
                      );
                      return (
                        <fieldset
                          className="rounded-xl border border-blue-100 p-3 sm:p-4"
                          key={topic.id}
                        >
                          <legend className="px-1">
                            <label className="inline-flex items-center gap-2 text-sm font-bold text-blue-950">
                              <input
                                checked={Boolean(selected)}
                                disabled={topic.subtopics.length === 0}
                                onChange={(event) =>
                                  toggleTopic(topic.id, event.target.checked)
                                }
                                type="checkbox"
                              />
                              {topic.name}
                            </label>
                          </legend>
                          {topic.description && (
                            <p className="mb-3 text-xs text-blue-900/65">
                              {topic.description}
                            </p>
                          )}
                          {topic.subtopics.length === 0 ? (
                            <p className="text-xs text-amber-800">
                              Este tema ainda não tem subtemas curriculares.
                            </p>
                          ) : (
                            <div className="grid gap-2 sm:grid-cols-2">
                              {topic.subtopics.map((subtopic) => (
                                <label
                                  className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-xs text-blue-900"
                                  key={subtopic.id}
                                >
                                  <input
                                    checked={Boolean(
                                      selected?.subtopicIds.includes(
                                        subtopic.id,
                                      ),
                                    )}
                                    onChange={(event) =>
                                      toggleSubtopic(
                                        topic.id,
                                        subtopic.id,
                                        event.target.checked,
                                      )
                                    }
                                    type="checkbox"
                                  />
                                  <span>
                                    <span className="font-semibold">
                                      {subtopic.name}
                                    </span>
                                    {subtopic.description && (
                                      <span className="mt-1 block leading-4 text-blue-900/60">
                                        {subtopic.description}
                                      </span>
                                    )}
                                  </span>
                                </label>
                              ))}
                            </div>
                          )}
                        </fieldset>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div>
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-blue-950">
                      Organização Semanal
                    </h3>
                    <p className="mt-1 text-xs text-blue-900/65">
                      Revê ou edita as sessões. As sugestões da IA são opcionais
                      e ficam sempre editáveis.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-blue-200 px-3 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={isSuggesting || selectedTopics.length === 0}
                      onClick={suggestSchedule}
                      type="button"
                    >
                      {isSuggesting ? (
                        <LoaderCircle
                          aria-hidden="true"
                          className="animate-spin"
                          size={15}
                        />
                      ) : (
                        <Sparkles aria-hidden="true" size={15} />
                      )}
                      {isSuggesting ? "A sugerir…" : "Sugerir com IA"}
                    </button>
                    <button
                      className="inline-flex min-h-9 items-center gap-2 rounded-lg bg-blue-50 px-3 text-xs font-semibold text-blue-800 transition-colors hover:bg-blue-100"
                      onClick={addSession}
                      type="button"
                    >
                      <Plus aria-hidden="true" size={15} />
                      Adicionar sessão
                    </button>
                  </div>
                </div>
                {form.aiGenerated && (
                  <p className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-1 text-[10px] font-semibold text-violet-800">
                    <Sparkles aria-hidden="true" size={12} />
                    Organização sugerida por IA — pode ser editada
                  </p>
                )}
                {form.sessions.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-blue-200 p-6 text-center text-xs text-blue-900/65">
                    Seleciona temas na etapa anterior para preparar as sessões.
                  </p>
                ) : (
                  <ol className="space-y-3">
                    {form.sessions.map((session, index) => {
                      const topic = selectedSubject?.topics.find(
                        (item) => item.id === session.topicId,
                      );
                      const subtopic = topic?.subtopics.find(
                        (item) => item.id === session.subtopicId,
                      );
                      return (
                        <li
                          className="grid gap-3 rounded-xl border border-blue-100 p-3 sm:grid-cols-[minmax(180px,0.8fr)_minmax(220px,1.4fr)_repeat(2,minmax(130px,0.6fr))]"
                          key={`${session.topicId}:${session.subtopicId}:${index}`}
                        >
                          <div className="min-w-0">
                            <span className="text-[10px] font-semibold text-blue-700">
                              Sessão {index + 1}
                            </span>
                            <p className="mt-1 truncate text-xs font-semibold text-blue-950">
                              {topic?.name ?? "Tema"}
                            </p>
                            <p className="truncate text-[11px] text-blue-900/65">
                              {subtopic?.name ?? "Subtema"}
                            </p>
                          </div>
                          <label className={labelClass}>
                            Atividade
                            <input
                              className={`${fieldClass} min-h-9 text-xs`}
                              maxLength={200}
                              onChange={(event) =>
                                updateSession(index, "title", event.target.value)
                              }
                              value={session.title}
                            />
                          </label>
                          <label className={labelClass}>
                            Data
                            <input
                              className={`${fieldClass} min-h-9 text-xs`}
                              max={form.endDate}
                              min={form.startDate}
                              onChange={(event) =>
                                updateSession(index, "date", event.target.value)
                              }
                              type="date"
                              value={session.date}
                            />
                          </label>
                          <label className={labelClass}>
                            Duração (min.)
                            <input
                              className={`${fieldClass} min-h-9 text-xs`}
                              max={180}
                              min={15}
                              onChange={(event) =>
                                updateSession(
                                  index,
                                  "durationMinutes",
                                  Number(event.target.value),
                                )
                              }
                              type="number"
                              value={session.durationMinutes}
                            />
                          </label>
                          <label className={`${labelClass} sm:col-span-4`}>
                            Descrição / tarefas
                            <textarea
                              className="min-h-16 w-full rounded-lg border border-blue-200 bg-white p-2.5 text-xs text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                              maxLength={1500}
                              onChange={(event) =>
                                updateSession(
                                  index,
                                  "description",
                                  event.target.value,
                                )
                              }
                              value={session.description}
                            />
                          </label>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            )}

            {step === 3 && (
              <div className="mx-auto max-w-4xl">
                <h3 className="text-base font-bold text-blue-950">
                  Revisão e Finalização
                </h3>
                <p className="mb-5 mt-1 text-xs text-blue-900/65">
                  Confirma os dados antes de guardar ou publicar o plano.
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <section className="rounded-xl border border-blue-100 p-4">
                    <h4 className="mb-3 text-sm font-bold text-blue-950">
                      Informações do plano
                    </h4>
                    <dl className="space-y-2 text-xs">
                      <div>
                        <dt className="text-blue-900/60">Título</dt>
                        <dd className="font-semibold">{form.title}</dd>
                      </div>
                      <div>
                        <dt className="text-blue-900/60">Objetivo</dt>
                        <dd>{form.goal}</dd>
                      </div>
                      <div>
                        <dt className="text-blue-900/60">Disciplina e ano</dt>
                        <dd>
                          {selectedSubject?.name} · {selectedYear?.name}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-blue-900/60">Finalidade</dt>
                        <dd>{purposeLabel(form.purpose)}</dd>
                      </div>
                      <div>
                        <dt className="text-blue-900/60">Período</dt>
                        <dd>
                          {form.startDate} — {form.endDate} (
                          {form.durationWeeks} semanas)
                        </dd>
                      </div>
                      <div>
                        <dt className="text-blue-900/60">Público-alvo</dt>
                        <dd>
                          {form.audienceType === "students"
                            ? `${form.studentIds.length} aluno(s)`
                            : form.audienceLabel}
                        </dd>
                      </div>
                    </dl>
                  </section>
                  <section className="rounded-xl border border-blue-100 p-4">
                    <h4 className="mb-3 text-sm font-bold text-blue-950">
                      Conteúdos e organização
                    </h4>
                    <p className="mb-2 text-xs text-blue-900/70">
                      {selectedTopics.length} subtemas ·{" "}
                      {form.sessions.length} sessões
                    </p>
                    <ul className="max-h-48 space-y-2 overflow-y-auto text-xs">
                      {form.sessions.map((item, index) => {
                        const topic = selectedSubject?.topics.find(
                          (candidate) => candidate.id === item.topicId,
                        );
                        const subtopic = topic?.subtopics.find(
                          (candidate) => candidate.id === item.subtopicId,
                        );
                        return (
                          <li
                            className="border-b border-blue-50 pb-2"
                            key={`${item.topicId}:${item.subtopicId}:${index}`}
                          >
                            <span className="font-semibold">{item.title}</span>
                            <span className="block text-blue-900/65">
                              {subtopic?.name} · {item.date} ·{" "}
                              {item.durationMinutes} min.
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                </div>
                <fieldset className="mt-5 flex flex-wrap gap-3">
                  <legend className="mb-2 text-xs font-semibold text-blue-900">
                    Estado ao guardar
                  </legend>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-blue-100 px-3 py-2 text-xs">
                    <input
                      checked={form.status === "draft"}
                      onChange={() => updateForm("status", "draft")}
                      name="study-plan-status"
                      type="radio"
                    />
                    Guardar como rascunho
                  </label>
                  <label className="inline-flex items-center gap-2 rounded-lg border border-blue-100 px-3 py-2 text-xs">
                    <input
                      checked={form.status === "active"}
                      onChange={() => updateForm("status", "active")}
                      name="study-plan-status"
                      type="radio"
                    />
                    Publicar plano
                  </label>
                </fieldset>
              </div>
            )}
          </div>

          <footer className="flex items-center justify-between gap-3 border-t border-blue-100 p-4 sm:p-5">
            <button
              className="inline-flex min-h-10 items-center gap-1 rounded-lg px-3 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-40"
              disabled={step === 0}
              onClick={previousStep}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={16} />
              Anterior
            </button>
            {step < steps.length - 1 ? (
              <button
                className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-[#0055cc] px-4 text-xs font-semibold text-white hover:bg-blue-700"
                onClick={nextStep}
                type="button"
              >
                Seguinte
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            ) : (
              <button
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#0055cc] px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={isSaving}
                onClick={submitPlan}
                type="button"
              >
                {isSaving ? (
                  <LoaderCircle
                    aria-hidden="true"
                    className="animate-spin"
                    size={15}
                  />
                ) : (
                  <Check aria-hidden="true" size={15} />
                )}
                {isSaving
                  ? "A guardar…"
                  : form.status === "active"
                    ? "Publicar Plano"
                    : "Guardar Rascunho"}
              </button>
            )}
          </footer>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              { label: "Total de Planos", value: planStats.total, Icon: BookOpen },
              { label: "Planos Ativos", value: planStats.active, Icon: Target },
              { label: "Rascunhos", value: planStats.drafts, Icon: FileText },
            ].map(({ label, value, Icon }) => (
              <article
                className="flex items-center gap-3 rounded-xl border border-blue-100 bg-white p-3 shadow-sm"
                key={label}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <Icon aria-hidden="true" size={17} />
                </span>
                <span>
                  <span className="block text-[10px] font-medium text-blue-900/65">
                    {label}
                  </span>
                  <span className="text-lg font-bold text-blue-950">{value}</span>
                </span>
              </article>
            ))}
          </div>

          {isLoading ? (
            <p className="py-8 text-center text-xs text-blue-900/65">
              A carregar planos de estudo…
            </p>
          ) : plans.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-blue-200 bg-white p-8 text-center">
              <BookOpen
                aria-hidden="true"
                className="mx-auto text-blue-400"
                size={28}
              />
              <h2 className="mt-3 text-sm font-bold text-blue-950">
                Ainda não tens planos de estudo
              </h2>
              <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-blue-900/65">
                Cria um plano com temas do currículo, define as sessões e
                distribui as atividades ao longo das semanas.
              </p>
              <button
                className="mt-4 inline-flex min-h-9 items-center gap-2 rounded-lg bg-[#0055cc] px-3 text-xs font-semibold text-white hover:bg-blue-700"
                onClick={openWizard}
                type="button"
              >
                <Plus aria-hidden="true" size={15} />
                Criar Novo Plano
              </button>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {plans.map((plan) => (
                <StudyPlanCard key={plan.id} onOpen={openPlan} plan={plan} />
              ))}
            </div>
          )}

          {selectedPlan && (
            <section
              aria-labelledby="selected-plan-title"
              className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    className="text-base font-bold text-blue-950"
                    id="selected-plan-title"
                  >
                    {selectedPlan.title}
                  </h2>
                  <p className="mt-1 text-xs text-blue-900/70">
                    {selectedPlan.subject} · {selectedPlan.schoolYear} ·{" "}
                    {statusLabel(selectedPlan.status)}
                  </p>
                </div>
                <button
                  className="text-xs font-semibold text-blue-700 hover:text-blue-950"
                  onClick={() => setSelectedPlan(null)}
                  type="button"
                >
                  Fechar detalhe
                </button>
              </div>
              <p className="mt-3 text-xs text-blue-900/80">
                {selectedPlan.goal}
              </p>
              <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {selectedPlan.sessions.map((item) => (
                  <article
                    className="rounded-lg bg-slate-50 p-3"
                    key={item.id}
                  >
                    <p className="text-xs font-semibold text-blue-950">
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11px] text-blue-900/65">
                      {item.topic} · {item.subtopic}
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-blue-900/60">
                      <Clock3 aria-hidden="true" size={12} />
                      {item.date} · {item.durationMinutes} min. ·{" "}
                      {item.status === "completed" ? "Concluída" : "Planeada"}
                    </p>
                    {item.description && (
                      <p className="mt-2 text-[11px] text-blue-900/70">
                        {item.description}
                      </p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </section>
  );
}

export default StudyPlansPage;
