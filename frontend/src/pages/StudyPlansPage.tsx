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
  Pencil,
  PlayCircle,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router";
import { useAuth } from "../context/useAuth";
import { libraryService, type LibraryResource } from "../services/libraryService";
import {
  studyPlanService,
  type StudyPlanAudienceType,
  type StudyPlanDetail,
  type StudyPlanCompetency,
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

type PlanFormSession = StudyPlanSessionInput & {
  id?: number;
  status?: StudyPlanDetail["sessions"][number]["status"];
};

type PlanForm = Omit<StudyPlanInput, "audienceLabel" | "sessions"> & {
  audienceLabel: string;
  sessions: PlanFormSession[];
  schoolYearId: number;
  confirmationAccepted: boolean;
};

function localDateString(date: Date): string {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return localDate.toISOString().slice(0, 10);
}

function dateAfterWeeks(startDate: string, weeks: number): string {
  if (!startDate || weeks < 1) return "";
  const endDate = new Date(`${startDate}T00:00:00.000Z`);
  endDate.setUTCDate(endDate.getUTCDate() + weeks * 7 - 1);
  return endDate.toISOString().slice(0, 10);
}

function dateAfterDays(startDate: string, days: number): string {
  if (!startDate) return "";
  const date = new Date(`${startDate}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function resourceTypeLabel(type: LibraryResource["resourceType"]): string {
  return {
    manual: "Manual",
    summary: "Resumo",
    worksheet: "Ficha",
    exam: "Exercício / exame",
    video: "Vídeo",
    other: "Outro",
  }[type];
}

function resourceTypeIcon(type: LibraryResource["resourceType"]) {
  if (type === "video") {
    return <PlayCircle aria-hidden="true" className="text-red-600" size={16} />;
  }
  if (type === "manual" || type === "summary") {
    return <BookOpen aria-hidden="true" className="text-blue-700" size={16} />;
  }
  return <FileText aria-hidden="true" className="text-blue-700" size={16} />;
}

function validationClass(isValid: boolean): string {
  return isValid
    ? "border-2 border-blue-600 focus:border-blue-700 focus:ring-blue-500/20"
    : "border-2 border-red-500 focus:border-red-600 focus:ring-red-500/20";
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
    observations: "",
    weekObservations: Array.from({ length: durationWeeks }, () => ""),
    audienceType: "class",
    audienceLabel: "",
    studentIds: [],
    topicSelections: [],
    learningObjectiveIds: [],
    competencyIds: [],
    libraryResourceIds: [],
    sessions: [],
    status: "draft",
    aiGenerated: false,
    confirmationAccepted: false,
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
): PlanFormSession[] {
  const previousSessions = new Map<string, PlanFormSession[]>();
  for (const session of form.sessions) {
    const key = `${session.topicId}:${session.subtopicId}`;
    const sessions = previousSessions.get(key) ?? [];
    sessions.push(session);
    previousSessions.set(key, sessions);
  }
  const selected = form.topicSelections.flatMap((selection) =>
    selection.subtopicIds.map((subtopicId) => ({
      topicId: selection.topicId,
      subtopicId,
    })),
  );
  return selected.flatMap(({ topicId, subtopicId }, index) => {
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
    return [{
      topicId,
      subtopicId,
      title: subtopic ? `Estudar ${subtopic.name}` : "Sessão de estudo",
      description: "",
      date,
      durationMinutes: 45,
    }];
  });
}

function createFormFromPlan(
  plan: StudyPlanDetail,
  catalog: StudyPlanSchoolYear[],
): PlanForm | null {
  if (!plan.endDate) return null;
  const year = catalog.find((item) => item.id === plan.schoolYearId);
  if (!year?.subjects.some((subject) => subject.id === plan.subjectId)) {
    return null;
  }

  const selectedSubtopics = new Map<number, Set<number>>();
  for (const session of plan.sessions) {
    const subtopics = selectedSubtopics.get(session.topicId) ?? new Set();
    subtopics.add(session.subtopicId);
    selectedSubtopics.set(session.topicId, subtopics);
  }
  const durationType: StudyPlanDurationType =
    plan.type === "custom"
      ? "custom"
      : plan.durationWeeks === 4
        ? "4_weeks"
        : plan.durationWeeks === 8
          ? "8_weeks"
          : plan.durationWeeks === 12
            ? "12_weeks"
            : "custom";

  return {
    title: plan.title,
    goal: plan.goal ?? "",
    subjectId: plan.subjectId,
    schoolYearId: plan.schoolYearId,
    purpose: plan.purpose,
    durationType,
    durationWeeks: plan.durationWeeks,
    startDate: plan.startDate,
    endDate: plan.endDate,
    observations: plan.observations,
    weekObservations: Array.from(
      { length: plan.durationWeeks },
      (_, index) => plan.weekObservations[index] ?? "",
    ),
    audienceType: plan.audienceType,
    audienceLabel: plan.audienceLabel ?? "",
    studentIds: plan.students.map((student) => student.id),
    topicSelections: [...selectedSubtopics].map(([topicId, subtopicIds]) => ({
      topicId,
      subtopicIds: [...subtopicIds],
    })),
    learningObjectiveIds: plan.learningObjectives.map(
      (objective) => objective.id,
    ),
    competencyIds: plan.competencies.map((competency) => competency.id),
    libraryResourceIds: plan.resources.map((resource) => resource.id),
    sessions: plan.sessions.map((session) => ({
      id: session.id,
      status: session.status,
      topicId: session.topicId,
      subtopicId: session.subtopicId,
      title: session.title,
      description: session.description,
      date: session.date,
      durationMinutes: session.durationMinutes,
    })),
    status: plan.status === "active" ? "active" : "draft",
    aiGenerated: plan.aiGenerated,
    confirmationAccepted: false,
  };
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
  const [competencies, setCompetencies] = useState<StudyPlanCompetency[]>([]);
  const [libraryResources, setLibraryResources] = useState<LibraryResource[]>([]);
  const [plans, setPlans] = useState<StudyPlanListItem[]>([]);
  const [studentListState, setStudentListState] = useState<{
    schoolYearId: number;
    students: StudyPlanStudent[];
  }>({ schoolYearId: 0, students: [] });
  const [form, setForm] = useState<PlanForm | null>(null);
  const [step, setStep] = useState(0);
  const [contentView, setContentView] = useState<"topics" | "subtopics">(
    "topics",
  );
  const [activeWeek, setActiveWeek] = useState(0);
  const [selectedPlan, setSelectedPlan] = useState<StudyPlanDetail | null>(null);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingResources, setIsLoadingResources] = useState(true);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [resourceError, setResourceError] = useState<string | null>(null);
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
      studyPlanService.listCompetencies(token, controller.signal),
      studyPlanService.listPlans(token, controller.signal),
    ])
      .then(([years, studyCompetencies, studyPlans]) => {
        setCatalog(years);
        setCompetencies(studyCompetencies);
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
    if (!isTeacher) return;
    const controller = new AbortController();
    libraryService
      .list(controller.signal)
      .then(setLibraryResources)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResourceError(errorMessage(error));
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingResources(false);
      });
    return () => controller.abort();
  }, [isTeacher]);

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
  const selectedCompetencies = useMemo(() => {
    if (!form) return [];
    const selectedIds = new Set(form.competencyIds);
    return competencies.filter((competency) => selectedIds.has(competency.id));
  }, [competencies, form]);
  const selectedResources = useMemo(() => {
    if (!form) return [];
    const selectedIds = new Set(form.libraryResourceIds);
    return libraryResources.filter((resource) => selectedIds.has(resource.id));
  }, [form, libraryResources]);
  const weeks = useMemo(() => {
    if (!form || !form.startDate || !form.endDate) return [];
    return Array.from({ length: form.durationWeeks }, (_, index) => {
      const startDate = dateAfterDays(form.startDate, index * 7);
      const endDate =
        index === form.durationWeeks - 1
          ? form.endDate
          : dateAfterDays(startDate, 6);
      const sessions = form.sessions.flatMap((item, sessionIndex) =>
        item.date >= startDate && item.date <= endDate
          ? [{ item, sessionIndex }]
          : [],
      );
      return { number: index + 1, startDate, endDate, sessions };
    });
  }, [form]);
  const canContinue = (() => {
    if (!form) return false;
    if (step === 0) {
      return Boolean(
        form.title.trim() &&
          form.schoolYearId &&
          form.subjectId &&
          form.purpose &&
          form.durationWeeks > 0 &&
          form.startDate &&
          form.endDate &&
          (form.audienceType === "students"
            ? form.studentIds.length > 0
            : form.audienceLabel.trim()),
      );
    }
    if (step === 1) return selectedTopics.length > 0;
    if (step === 2) {
      const coveredSubtopics = new Set(
        form.sessions.map(
          (item) => `${item.topicId}:${item.subtopicId}`,
        ),
      );
      return Boolean(
        form.sessions.length > 0 &&
          form.sessions.every(
            (item) =>
              item.title.trim() &&
              item.date >= form.startDate &&
              item.date <= form.endDate &&
              Number.isInteger(item.durationMinutes) &&
              item.durationMinutes >= 15 &&
              item.durationMinutes <= 180,
          ) &&
          selectedTopics.every(({ topicId, subtopic }) =>
            coveredSubtopics.has(`${topicId}:${subtopic.id}`),
          ),
      );
    }
    return form.confirmationAccepted;
  })();

  if (!isRestoringSession && !isTeacher) {
    return <Navigate replace to="/" />;
  }

  function openWizard() {
    setEditingPlanId(null);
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
    setActiveWeek(0);
    setFormError(null);
    setSuccessMessage(null);
    setIsWizardOpen(true);
  }

  function updateForm<K extends keyof PlanForm>(key: K, value: PlanForm[K]) {
    setForm((current) =>
      current
        ? { ...current, [key]: value, confirmationAccepted: false }
        : current,
    );
  }

  function changeStartDate(startDate: string) {
    setForm((current) =>
      current
        ? {
            ...current,
            startDate,
            endDate:
              current.durationWeeks > 0
                ? dateAfterWeeks(startDate, current.durationWeeks)
                : "",
            sessions: editingPlanId === null ? [] : current.sessions,
            aiGenerated: false,
            confirmationAccepted: false,
          }
        : current,
    );
    setActiveWeek(0);
  }

  function changeDuration(
    durationType: StudyPlanDurationType,
    customWeeks = 4,
  ) {
    const durationWeeks =
      durationType === "custom"
        ? Number.isInteger(customWeeks)
          ? Math.max(0, Math.min(52, customWeeks))
          : 0
        : Number.parseInt(durationType, 10);
    setForm((current) =>
      current
        ? {
            ...current,
            durationType,
            durationWeeks,
            endDate:
              durationWeeks > 0
                ? dateAfterWeeks(current.startDate, durationWeeks)
                : "",
            weekObservations: Array.from(
              { length: durationWeeks },
              (_, index) => current.weekObservations[index] ?? "",
            ),
            sessions: editingPlanId === null ? [] : current.sessions,
            aiGenerated: false,
            confirmationAccepted: false,
          }
        : current,
    );
    setActiveWeek(0);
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
      const selectedSubtopicIds = new Set(
        topicSelections.flatMap((selection) => selection.subtopicIds),
      );
      const selectedObjectiveIds = new Set(
        selectedSubject?.topics
          .flatMap((selectedTopic) =>
            selectedTopic.subtopics
            .filter((subtopic) => selectedSubtopicIds.has(subtopic.id))
            .flatMap((subtopic) =>
              subtopic.learningObjectives.map((objective) => objective.id),
            ),
          )
          ?? [],
      );
      return {
        ...current,
        topicSelections,
        learningObjectiveIds: current.learningObjectiveIds.filter((id) =>
          selectedObjectiveIds.has(id),
        ),
        confirmationAccepted: false,
      };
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
      const selectedSubtopicIds = new Set(
        topicSelections.flatMap((selection) => selection.subtopicIds),
      );
      const selectedObjectiveIds = new Set(
        selectedSubject?.topics
          .flatMap((item) => item.subtopics)
          .filter((subtopic) => selectedSubtopicIds.has(subtopic.id))
          .flatMap((subtopic) =>
            subtopic.learningObjectives.map((objective) => objective.id),
          ) ?? [],
      );
      return {
        ...current,
        topicSelections,
        learningObjectiveIds: current.learningObjectiveIds.filter((id) =>
          selectedObjectiveIds.has(id),
        ),
        confirmationAccepted: false,
      };
    });
  }

  function toggleCompetency(competencyId: number, checked: boolean) {
    setForm((current) => {
      if (!current) return current;
      const ids = new Set(current.competencyIds);
      if (checked) ids.add(competencyId);
      else ids.delete(competencyId);
      return {
        ...current,
        competencyIds: [...ids],
        confirmationAccepted: false,
      };
    });
  }

  function toggleLibraryResource(resourceId: number, checked: boolean) {
    setForm((current) => {
      if (!current) return current;
      const ids = new Set(current.libraryResourceIds);
      if (checked) ids.add(resourceId);
      else ids.delete(resourceId);
      return {
        ...current,
        libraryResourceIds: [...ids],
        confirmationAccepted: false,
      };
    });
  }

  function updateWeekObservation(index: number, observation: string) {
    setForm((current) =>
      current
        ? {
            ...current,
            weekObservations: current.weekObservations.map((item, weekIndex) =>
              weekIndex === index ? observation : item,
            ),
            confirmationAccepted: false,
          }
        : current,
    );
  }

  function nextStep() {
    if (!form) return;
    setFormError(null);
    if (!canContinue) {
      setFormError(
        step === 0
          ? "Preenche os campos obrigatórios desta etapa."
          : step === 1
            ? "Seleciona pelo menos um subtema curricular."
            : "Completa as atividades obrigatórias de cada subtema.",
      );
      return;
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
            confirmationAccepted: false,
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
                date: weeks[activeWeek]?.startDate ?? current.startDate,
                durationMinutes: 45,
              },
            ],
            confirmationAccepted: false,
          }
        : current,
    );
  }

  function removeSession(index: number) {
    setForm((current) => {
      if (!current) return current;
      const session = current.sessions[index];
      if (session?.id !== undefined && session.status !== "planned") {
        return current;
      }
      return {
        ...current,
        sessions: current.sessions.filter(
          (_, sessionIndex) => sessionIndex !== index,
        ),
        confirmationAccepted: false,
      };
    });
  }

  async function suggestSchedule() {
    if (!token || !form) return;
    setIsSuggesting(true);
    setFormError(null);
    try {
      const {
        schoolYearId: _schoolYearId,
        audienceLabel: label,
        confirmationAccepted: _confirmationAccepted,
        ...fields
      } = form;
      const existingSessions = new Map<string, PlanFormSession[]>();
      for (const session of form.sessions) {
        const key = `${session.topicId}:${session.subtopicId}`;
        const matches = existingSessions.get(key) ?? [];
        matches.push(session);
        existingSessions.set(key, matches);
      }
      const suggestions = await studyPlanService.suggestSchedule(token, {
        ...fields,
        audienceLabel: form.audienceType === "students" ? null : label.trim(),
        sessions: form.sessions.map(
          ({ id: _id, status: _status, ...session }) => session,
        ),
      });
      setForm((current) =>
        current
          ? {
              ...current,
              sessions: suggestions.map((suggestion) => {
                const matches = existingSessions.get(
                  `${suggestion.topicId}:${suggestion.subtopicId}`,
                );
                const previous = matches?.shift();
                return previous
                  ? { ...suggestion, id: previous.id, status: previous.status }
                  : suggestion;
              }),
              aiGenerated: true,
              confirmationAccepted: false,
            }
          : current,
      );
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setIsSuggesting(false);
    }
  }

  async function submitPlan() {
    if (!token || !form || !canContinue) return;
    setIsSaving(true);
    setFormError(null);
    try {
      const {
        schoolYearId: _schoolYearId,
        audienceLabel: label,
        confirmationAccepted: _confirmationAccepted,
        ...fields
      } = form;
      const input = {
        ...fields,
        audienceLabel: form.audienceType === "students" ? null : label.trim(),
        sessions: form.sessions.map(
          ({ id: _id, status: _status, ...session }) => session,
        ),
      };
      if (editingPlanId !== null) {
        const updatedPlan = await studyPlanService.update(
          token,
          editingPlanId,
          {
            ...input,
            sessions: form.sessions.map(
              ({ status: _status, ...session }) => session,
            ),
          },
        );
        setSelectedPlan(updatedPlan);
      } else {
        await studyPlanService.create(token, input);
      }
      await loadPlans();
      setIsWizardOpen(false);
      setEditingPlanId(null);
      setSuccessMessage(
        editingPlanId !== null
          ? "Plano de estudo atualizado com sucesso."
          : "Plano de estudo criado com sucesso.",
      );
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setIsSaving(false);
    }
  }

  async function openPlan(id: number) {
    if (!token) return;
    setEditingPlanId(null);
    setSelectedPlan(null);
    setFormError(null);
    try {
      setSelectedPlan(await studyPlanService.findPlan(token, id));
    } catch (error) {
      setFormError(errorMessage(error));
    }
  }

  function editPlan(plan: StudyPlanDetail) {
    const nextForm = createFormFromPlan(plan, catalog);
    if (!nextForm) {
      setFormError(
        "Não foi possível abrir este plano para edição porque os dados do currículo ou do período já não estão disponíveis.",
      );
      return;
    }
    setForm(nextForm);
    setEditingPlanId(plan.id);
    setStep(0);
    setActiveWeek(0);
    setFormError(null);
    setSuccessMessage(null);
    setIsWizardOpen(true);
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
      className="mx-auto flex min-h-0 w-full max-w-[1600px] flex-1 flex-col gap-4 px-3 py-4 text-blue-950 sm:px-5 sm:py-5 lg:pb-6"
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
          className="flex flex-col rounded-2xl border border-blue-100 bg-white shadow-sm lg:min-h-0 lg:flex-1"
        >
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-100 p-4 sm:p-5">
            <div>
              <button
                className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-950"
                onClick={() => setIsWizardOpen(false)}
                type="button"
              >
                <ArrowLeft aria-hidden="true" size={14} />
                {editingPlanId === null ? "Voltar aos planos" : "Voltar ao detalhe"}
              </button>
              <h2
                className="text-lg font-bold text-blue-950 sm:text-xl"
                id="study-plan-wizard-title"
              >
                {editingPlanId === null
                  ? "Criar Novo Plano de Estudo"
                  : "Editar Plano de Estudo"}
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

          <div className="p-4 sm:p-6 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
            {step === 0 && (
              <div className="mx-auto max-w-6xl">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-blue-950">
                      Informações Básicas
                    </h3>
                    <p className="mt-1 text-xs text-blue-900/65">
                      Define os dados, o período e o público do plano.
                    </p>
                  </div>
                </div>
                <div className="grid items-stretch gap-3 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.85fr)]">
                  <section className="h-full rounded-xl border border-blue-100 p-3 sm:p-4">
                    <h4 className="mb-3 text-xs font-bold text-blue-950">
                      Dados do plano
                    </h4>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={labelClass}>
                        Ano escolar *
                        <select
                          className={`${fieldClass} ${validationClass(
                            form.schoolYearId > 0,
                          )}`}
                          aria-invalid={form.schoolYearId <= 0}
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
                                    learningObjectiveIds: [],
                                    sessions: [],
                                    studentIds: [],
                                    confirmationAccepted: false,
                                  }
                                : current,
                            );
                          }}
                          required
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
                        Disciplina *
                        <select
                          className={`${fieldClass} ${validationClass(
                            form.subjectId > 0,
                          )}`}
                          aria-invalid={form.subjectId <= 0}
                          onChange={(event) => {
                            const subjectId = Number(event.target.value);
                            setForm((current) =>
                              current
                                ? {
                                    ...current,
                                    subjectId,
                                    topicSelections: [],
                                    learningObjectiveIds: [],
                                    sessions: [],
                                    confirmationAccepted: false,
                                  }
                                : current,
                            );
                          }}
                          required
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
                        Título do plano *
                        <input
                          className={`${fieldClass} ${validationClass(
                            form.title.trim().length > 0 &&
                              form.title.trim().length <= 200,
                          )}`}
                          aria-invalid={
                            form.title.trim().length === 0 ||
                            form.title.trim().length > 200
                          }
                          maxLength={200}
                          onChange={(event) =>
                            updateForm("title", event.target.value)
                          }
                          placeholder="Ex.: Preparação para o exame de Matemática"
                          required
                          value={form.title}
                        />
                      </label>
                      <label className={`${labelClass} sm:col-span-2`}>
                        Objetivo (opcional)
                        <textarea
                          className={`min-h-32 w-full resize-y rounded-lg border border-blue-200 bg-white p-2.5 text-sm text-blue-950 outline-none ${validationClass(
                            form.goal.length <= 1000,
                          )}`}
                          aria-invalid={form.goal.length > 1000}
                          maxLength={1000}
                          onChange={(event) =>
                            updateForm("goal", event.target.value)
                          }
                          placeholder="O que os alunos deverão alcançar?"
                          value={form.goal}
                        />
                      </label>
                    </div>
                  </section>

                  <div className="flex h-full flex-col gap-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className={labelClass}>
                        Tipo de plano *
                        <select
                          className={`${fieldClass} ${validationClass(
                            Boolean(form.purpose),
                          )}`}
                          aria-invalid={!form.purpose}
                          onChange={(event) =>
                            updateForm(
                              "purpose",
                              event.target.value as StudyPlanPurpose,
                            )
                          }
                          required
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
                        Duração *
                        <div className="flex gap-2">
                          <select
                            aria-label="Tipo de duração"
                            className={`${fieldClass} ${validationClass(
                              form.durationWeeks >= 1 &&
                                form.durationWeeks <= 52,
                            )}`}
                            aria-invalid={
                              form.durationWeeks < 1 || form.durationWeeks > 52
                            }
                            onChange={(event) =>
                              changeDuration(
                                event.target.value as StudyPlanDurationType,
                              )
                            }
                            required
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
                              className={`${fieldClass} max-w-20 ${validationClass(
                                Number.isInteger(form.durationWeeks) &&
                                  form.durationWeeks >= 1 &&
                                  form.durationWeeks <= 52,
                              )}`}
                              aria-invalid={
                                !Number.isInteger(form.durationWeeks) ||
                                form.durationWeeks < 1 ||
                                form.durationWeeks > 52
                              }
                              max={52}
                              min={1}
                              onChange={(event) =>
                                changeDuration(
                                  "custom",
                                  Number(event.target.value),
                                )
                              }
                              required
                              type="number"
                              value={form.durationWeeks}
                            />
                          )}
                        </div>
                      </div>
                    </div>
                    <section className="rounded-xl border border-blue-100 p-3 sm:p-4">
                      <h4 className="mb-3 text-xs font-bold text-blue-950">
                        Período *
                      </h4>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={labelClass}>
                          Data de início *
                          <input
                            className={`${fieldClass} ${validationClass(
                              Boolean(form.startDate && form.endDate),
                            )}`}
                            aria-invalid={!form.startDate || !form.endDate}
                            onChange={(event) =>
                              changeStartDate(event.target.value)
                            }
                            required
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
                      </div>
                    </section>
                    <section
                      className={`mt-auto rounded-xl border p-3 sm:p-4 ${validationClass(
                        form.audienceType === "students"
                          ? form.studentIds.length > 0
                          : form.audienceLabel.trim().length > 0,
                      )}`}
                    >
                      <h4 className="mb-3 text-xs font-bold text-blue-950">
                        Público-alvo *
                      </h4>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className={labelClass}>
                          Tipo de público *
                          <select
                            className={`${fieldClass} ${validationClass(
                              Boolean(form.audienceType),
                            )}`}
                            aria-invalid={!form.audienceType}
                            onChange={(event) =>
                              setForm((current) =>
                                current
                                  ? {
                                      ...current,
                                      audienceType: event.target
                                        .value as StudyPlanAudienceType,
                                      audienceLabel: "",
                                      studentIds: [],
                                      confirmationAccepted: false,
                                    }
                                  : current,
                              )
                            }
                            required
                            value={form.audienceType}
                          >
                            <option value="class">Turma</option>
                            <option value="group">Grupo</option>
                            <option value="students">Alunos específicos</option>
                          </select>
                        </label>
                        {form.audienceType !== "students" ? (
                          <label className={labelClass}>
                            Nome da{" "}
                            {form.audienceType === "class" ? "turma" : "grupo"} *
                            <input
                              className={`${fieldClass} ${validationClass(
                                form.audienceLabel.trim().length > 0 &&
                                  form.audienceLabel.trim().length <= 200,
                              )}`}
                              aria-invalid={
                                form.audienceLabel.trim().length === 0 ||
                                form.audienceLabel.trim().length > 200
                              }
                              maxLength={200}
                              onChange={(event) =>
                                updateForm("audienceLabel", event.target.value)
                              }
                              placeholder={
                                form.audienceType === "class"
                                  ? "Ex.: 12.º A"
                                  : "Ex.: Grupo de apoio"
                              }
                              required
                              value={form.audienceLabel}
                            />
                          </label>
                        ) : (
                          <fieldset className="grid gap-2 sm:col-span-2">
                            <legend className="mb-1 text-xs font-semibold text-blue-900">
                              Alunos do ano escolar *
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
                              <div
                                className={`grid max-h-32 gap-2 overflow-y-auto rounded-lg border p-2 sm:grid-cols-2 ${validationClass(
                                  form.studentIds.length > 0,
                                )}`}
                              >
                                {students.map((student) => (
                                  <label
                                    className="flex items-center gap-2 text-xs text-blue-900"
                                    key={student.id}
                                  >
                                    <input
                                      checked={form.studentIds.includes(
                                        student.id,
                                      )}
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
                                                      (id) =>
                                                        id !== student.id,
                                                    ),
                                                confirmationAccepted: false,
                                              }
                                            : current,
                                        )
                                      }
                                      type="checkbox"
                                    />
                                    <span>{student.name}</span>
                                  </label>
                                ))}
                              </div>
                            )}
                          </fieldset>
                        )}
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {step === 1 && (
              <div className="mx-auto max-w-6xl">
                <div className="mb-4">
                  <h3 className="text-base font-bold text-blue-950">
                    Conteúdos e Temas
                  </h3>
                  <p className="mt-1 text-xs text-blue-900/65">
                    Seleciona temas, subtemas e competências de forma
                    independente, além de recursos da Biblioteca.
                  </p>
                </div>
                <div className="grid gap-3 xl:grid-cols-[minmax(0,1.1fr)_minmax(320px,0.9fr)]">
                  <section
                    aria-label="Temas e subtemas curriculares"
                    className={`rounded-xl border p-3 ${validationClass(
                      selectedTopics.length > 0,
                    )}`}
                  >
                    {!selectedSubject?.topics.length ? (
                      <div className="mb-3">
                        <h4 className="text-xs font-bold text-blue-950">
                          Seleção de conteúdos
                        </h4>
                      </div>
                    ) : (
                      <>
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <h4 className="text-xs font-bold text-blue-950">
                            Seleção de conteúdos
                          </h4>
                          <span className="text-[10px] text-blue-900/60">
                            {selectedTopics.length} subtema(s)
                          </span>
                        </div>
                        <div
                          aria-label="Tipo de conteúdo"
                          className="mb-2 grid grid-cols-2 gap-2"
                          role="group"
                        >
                          {(
                            [
                              ["topics", "Temas"],
                              ["subtopics", "Subtemas"],
                            ] as const
                          ).map(([view, label]) => (
                            <button
                              aria-pressed={contentView === view}
                              className={`min-h-8 rounded-lg px-3 text-[11px] font-semibold transition-colors ${
                                contentView === view
                                  ? "bg-[#0878F9] text-white"
                                  : "border border-blue-100 text-blue-800 hover:bg-blue-50"
                              }`}
                              key={view}
                              onClick={() => setContentView(view)}
                              type="button"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    {!selectedSubject?.topics.length ? (
                      <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                        Não existem temas curriculares disponíveis para esta
                        disciplina.
                      </p>
                    ) : (
                      <div className="max-h-[500px] space-y-2 overflow-y-auto pr-1">
                        {selectedSubject.topics.map((topic) => {
                          const selected = form.topicSelections.find(
                            (selection) => selection.topicId === topic.id,
                          );
                          return (
                            <div
                              className="rounded-lg border-b border-blue-50 px-1 pb-2 last:border-b-0"
                              key={topic.id}
                            >
                              {contentView === "topics" && (
                                <label className="flex items-center gap-2 rounded-lg px-1 py-1.5 text-[11px] font-bold text-blue-950 hover:bg-blue-50">
                                  <input
                                    checked={Boolean(
                                      selected &&
                                        selected.subtopicIds.length ===
                                          topic.subtopics.length,
                                    )}
                                    disabled={topic.subtopics.length === 0}
                                    onChange={(event) =>
                                      toggleTopic(topic.id, event.target.checked)
                                    }
                                    type="checkbox"
                                  />
                                  {topic.name}
                                </label>
                              )}
                              {contentView === "topics" && topic.description && (
                                <p className="mb-1 ml-6 text-[10px] text-blue-900/60">
                                  {topic.description}
                                </p>
                              )}
                              {topic.subtopics.length === 0 ? (
                                <p className="ml-6 text-[10px] text-amber-800">
                                  Este tema ainda não tem subtemas curriculares.
                                </p>
                              ) : (
                                <div
                                  className={`ml-3 space-y-1 border-l border-blue-100 pl-3 ${
                                    contentView === "subtopics" ? "mt-1" : ""
                                  }`}
                                >
                                  {topic.subtopics.map((subtopic) => (
                                    <label
                                      className={`flex items-start gap-2 rounded-lg p-1.5 text-[10px] text-blue-900 transition-colors ${
                                        selected?.subtopicIds.includes(
                                          subtopic.id,
                                        )
                                          ? "bg-blue-50"
                                          : "hover:bg-slate-50"
                                      }`}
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
                                          <span className="mt-0.5 block leading-4 text-blue-900/60">
                                            {subtopic.description}
                                          </span>
                                        )}
                                      </span>
                                    </label>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  <div className="grid content-start gap-3">
                    <section className="rounded-xl border border-blue-100 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-blue-950">
                          Competências a desenvolver
                        </h4>
                        <span className="text-[10px] text-blue-900/60">
                          {form.competencyIds.length} selecionada(s)
                        </span>
                      </div>
                      {competencies.length === 0 ? (
                        <p className="text-[10px] text-blue-900/60">
                          Não existem competências disponíveis na base de
                          dados.
                        </p>
                      ) : (
                        <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1">
                          {competencies.map((competency) => {
                            const isSelected = form.competencyIds.includes(
                              competency.id,
                            );
                            return (
                              <label
                                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-[10px] text-blue-900 transition-colors ${
                                  isSelected
                                    ? "border-blue-300 bg-blue-50"
                                    : "border-slate-100 bg-slate-50 hover:border-blue-200"
                                }`}
                                key={competency.id}
                              >
                                <input
                                  checked={isSelected}
                                  onChange={(event) =>
                                    toggleCompetency(
                                      competency.id,
                                      event.target.checked,
                                    )
                                  }
                                  type="checkbox"
                                />
                                <span className="font-semibold">
                                  {competency.name}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    <section className="rounded-xl border border-blue-100 p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <h4 className="text-xs font-bold text-blue-950">
                          Recursos adicionais · Biblioteca
                        </h4>
                        <span className="text-[10px] text-blue-900/60">
                          {form.libraryResourceIds.length} selecionado(s)
                        </span>
                      </div>
                      {resourceError ? (
                        <p className="rounded-lg bg-red-50 p-2 text-[10px] text-red-800">
                          Não foi possível carregar os recursos: {resourceError}
                        </p>
                      ) : isLoadingResources ? (
                        <p className="text-[10px] text-blue-900/60">
                          A carregar recursos da Biblioteca…
                        </p>
                      ) : libraryResources.length === 0 ? (
                        <p className="text-[10px] text-blue-900/60">
                          Ainda não existem recursos na Biblioteca. Podes
                          adicioná-los na respetiva página.
                        </p>
                      ) : (
                        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                          {libraryResources.map((resource) => {
                            const isSelected =
                              form.libraryResourceIds.includes(resource.id);
                            return (
                              <label
                                className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 text-[10px] text-blue-900 transition-colors ${
                                  isSelected
                                    ? "border-blue-300 bg-blue-50"
                                    : "border-slate-100 bg-slate-50 hover:border-blue-200"
                                }`}
                                key={resource.id}
                              >
                                <input
                                  checked={isSelected}
                                  onChange={(event) =>
                                    toggleLibraryResource(
                                      resource.id,
                                      event.target.checked,
                                    )
                                  }
                                  type="checkbox"
                                />
                                <span className="mt-0.5">
                                  {resourceTypeIcon(resource.resourceType)}
                                </span>
                                <span className="min-w-0">
                                  <span className="block truncate font-semibold">
                                    {resource.title}
                                  </span>
                                  <span className="text-blue-900/60">
                                    {resourceTypeLabel(resource.resourceType)} ·{" "}
                                    {resource.subject} · {resource.schoolYear}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    <label className={labelClass}>
                      Observações do professor
                      <textarea
                        className="min-h-16 w-full rounded-lg border border-blue-200 bg-white p-2.5 text-xs text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        maxLength={2000}
                        onChange={(event) =>
                          updateForm("observations", event.target.value)
                        }
                        placeholder="Notas gerais sobre o plano."
                        value={form.observations}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {step === 2 && (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-blue-950">
                      Organização Semanal
                    </h3>
                    <p className="mt-1 text-xs text-blue-900/65">
                      Distribui atividades e tarefas por semana. As sugestões
                      da IA são opcionais e editáveis.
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
                <div className="grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
                  <nav
                    aria-label="Semanas do plano"
                    className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible"
                  >
                    {weeks.map((week, index) => (
                      <button
                        aria-current={activeWeek === index ? "step" : undefined}
                        className={`min-w-32 rounded-xl border p-3 text-left transition-colors lg:min-w-0 ${
                          activeWeek === index
                            ? "border-blue-400 bg-blue-50"
                            : "border-blue-100 bg-white hover:bg-blue-50/50"
                        }`}
                        key={week.number}
                        onClick={() => setActiveWeek(index)}
                        type="button"
                      >
                        <span className="block text-xs font-bold text-blue-950">
                          Semana {week.number}
                        </span>
                        <span className="mt-1 block text-[10px] text-blue-900/60">
                          {week.startDate} — {week.endDate}
                        </span>
                        <span className="mt-1 block text-[10px] text-blue-700">
                          {week.sessions.length} atividade(s)
                        </span>
                      </button>
                    ))}
                  </nav>

                  {weeks[activeWeek] && (
                    <section className="min-w-0 rounded-xl border border-blue-100 p-3 sm:p-4">
                      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h4 className="text-sm font-bold text-blue-950">
                            Semana {weeks[activeWeek].number}
                          </h4>
                          <p className="mt-1 text-[10px] text-blue-900/60">
                            {weeks[activeWeek].startDate} —{" "}
                            {weeks[activeWeek].endDate} ·{" "}
                            {weeks[activeWeek].sessions.reduce(
                              (total, entry) =>
                                total + entry.item.durationMinutes,
                              0,
                            )}{" "}
                            minutos planeados
                          </p>
                        </div>
                      </div>
                      <label className={`${labelClass} mb-3`}>
                        Observações desta semana
                        <textarea
                          className="min-h-14 w-full rounded-lg border border-blue-200 bg-white p-2.5 text-xs text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                          maxLength={1000}
                          onChange={(event) =>
                            updateWeekObservation(
                              activeWeek,
                              event.target.value,
                            )
                          }
                          placeholder="Revisões, tarefas ou notas específicas."
                          value={form.weekObservations[activeWeek] ?? ""}
                        />
                      </label>
                      {weeks[activeWeek].sessions.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-blue-200 p-4 text-center text-[11px] text-blue-900/65">
                          Ainda não há atividades nesta semana. Adiciona uma
                          sessão ou mantém apenas as observações.
                        </p>
                      ) : (
                        <ol className="space-y-2">
                          {weeks[activeWeek].sessions.map(
                            ({ item: session, sessionIndex }) => {
                              const topic = selectedSubject?.topics.find(
                                (candidate) =>
                                  candidate.id === session.topicId,
                              );
                              const subtopic = topic?.subtopics.find(
                                (candidate) =>
                                  candidate.id === session.subtopicId,
                              );
                              const validDate =
                                session.date >= weeks[activeWeek].startDate &&
                                session.date <= weeks[activeWeek].endDate;
                              const validDuration =
                                Number.isInteger(session.durationMinutes) &&
                                session.durationMinutes >= 15 &&
                                session.durationMinutes <= 180;
                              return (
                                <li
                                  className="grid gap-2 rounded-lg bg-slate-50 p-3 sm:grid-cols-[minmax(120px,0.8fr)_minmax(170px,1.2fr)_130px_100px_auto]"
                                  key={`${session.topicId}:${session.subtopicId}:${sessionIndex}`}
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-[11px] font-semibold text-blue-950">
                                      {topic?.name ?? "Tema"}
                                    </p>
                                    <p className="truncate text-[10px] text-blue-900/60">
                                      {subtopic?.name ?? "Subtema"}
                                    </p>
                                  </div>
                                  <label className={labelClass}>
                                    Atividade *
                                    <input
                                      className={`${fieldClass} min-h-9 text-xs ${validationClass(
                                        session.title.trim().length > 0 &&
                                          session.title.trim().length <= 200,
                                      )}`}
                                      aria-invalid={
                                        session.title.trim().length === 0 ||
                                        session.title.trim().length > 200
                                      }
                                      maxLength={200}
                                      onChange={(event) =>
                                        updateSession(
                                          sessionIndex,
                                          "title",
                                          event.target.value,
                                        )
                                      }
                                      required
                                      value={session.title}
                                    />
                                  </label>
                                  <label className={labelClass}>
                                    Data *
                                    <input
                                      className={`${fieldClass} min-h-9 text-xs ${validationClass(
                                        validDate,
                                      )}`}
                                      aria-invalid={!validDate}
                                      max={weeks[activeWeek].endDate}
                                      min={weeks[activeWeek].startDate}
                                      onChange={(event) =>
                                        updateSession(
                                          sessionIndex,
                                          "date",
                                          event.target.value,
                                        )
                                      }
                                      required
                                      type="date"
                                      value={session.date}
                                    />
                                  </label>
                                  <label className={labelClass}>
                                    Duração *
                                    <input
                                      className={`${fieldClass} min-h-9 text-xs ${validationClass(
                                        validDuration,
                                      )}`}
                                      aria-invalid={!validDuration}
                                      max={180}
                                      min={15}
                                      onChange={(event) =>
                                        updateSession(
                                          sessionIndex,
                                          "durationMinutes",
                                          Number(event.target.value),
                                        )
                                      }
                                      required
                                      type="number"
                                      value={session.durationMinutes}
                                    />
                                  </label>
                                  <button
                                    aria-label={`Remover atividade ${session.title}`}
                                    className="inline-flex h-9 w-9 items-center justify-center self-end rounded-lg text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                                    disabled={
                                      session.id !== undefined &&
                                      session.status !== "planned"
                                    }
                                    onClick={() => removeSession(sessionIndex)}
                                    title={
                                      session.id !== undefined &&
                                      session.status !== "planned"
                                        ? "Esta sessão já tem progresso e não pode ser removida."
                                        : undefined
                                    }
                                    type="button"
                                  >
                                    <Trash2 aria-hidden="true" size={15} />
                                  </button>
                                  <label
                                    className={`${labelClass} sm:col-span-5`}
                                  >
                                    Exercícios e tarefas
                                    <textarea
                                      className="min-h-14 w-full rounded-lg border border-blue-200 bg-white p-2.5 text-xs text-blue-950 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                      maxLength={1500}
                                      onChange={(event) =>
                                        updateSession(
                                          sessionIndex,
                                          "description",
                                          event.target.value,
                                        )
                                      }
                                      value={session.description}
                                    />
                                  </label>
                                </li>
                              );
                            },
                          )}
                        </ol>
                      )}
                    </section>
                  )}
                </div>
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
                <div className="grid gap-3 lg:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.2fr)]">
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
                      Conteúdos, recursos e organização
                    </h4>
                    <p className="mb-2 text-xs text-blue-900/70">
                      {selectedTopics.length} subtema(s) ·{" "}
                      {selectedCompetencies.length} competência(s) ·{" "}
                      {selectedResources.length} recurso(s)
                    </p>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <h5 className="text-[10px] font-bold text-blue-900">
                          Temas e subtemas
                        </h5>
                        <ul className="mt-1 space-y-1 text-[10px] text-blue-900/75">
                          {selectedTopics.map(({ topicId, topic, subtopic }) => (
                            <li key={`${topicId}:${subtopic.id}`}>
                              {topic} · {subtopic.name}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <h5 className="text-[10px] font-bold text-blue-900">
                          Competências e recursos
                        </h5>
                        <ul className="mt-1 space-y-1 text-[10px] text-blue-900/75">
                          {selectedCompetencies.map((competency) => (
                            <li key={competency.id}>
                              {competency.name}
                            </li>
                          ))}
                          {selectedResources.map((resource) => (
                            <li key={resource.id}>
                              {resourceTypeLabel(resource.resourceType)} ·{" "}
                              {resource.title}
                            </li>
                          ))}
                          {selectedCompetencies.length === 0 &&
                            selectedResources.length === 0 && (
                              <li>Nenhum selecionado.</li>
                            )}
                        </ul>
                      </div>
                    </div>
                    {form.observations && (
                      <p className="mt-3 rounded-lg bg-slate-50 p-2 text-[10px] text-blue-900/75">
                        <span className="font-semibold">
                          Observações do professor:{" "}
                        </span>
                        {form.observations}
                      </p>
                    )}
                    <div className="mt-3 max-h-56 space-y-2 overflow-y-auto">
                      {weeks.map((week) => (
                        <section
                          className="rounded-lg bg-slate-50 p-2"
                          key={week.number}
                        >
                          <h5 className="text-[10px] font-bold text-blue-950">
                            Semana {week.number} · {week.startDate} —{" "}
                            {week.endDate}
                          </h5>
                          <ul className="mt-1 space-y-1 text-[10px] text-blue-900/75">
                            {week.sessions.map(({ item, sessionIndex }) => (
                              <li key={`${item.topicId}:${sessionIndex}`}>
                                {item.title} · {item.date} ·{" "}
                                {item.durationMinutes} min.
                              </li>
                            ))}
                            {week.sessions.length === 0 && (
                              <li>Sem sessões planeadas.</li>
                            )}
                          </ul>
                          {form.weekObservations[week.number - 1] && (
                            <p className="mt-1 text-[10px] text-blue-900/65">
                              {form.weekObservations[week.number - 1]}
                            </p>
                          )}
                        </section>
                      ))}
                    </div>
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
                <label
                  className={`mt-4 flex items-start gap-2 rounded-lg border p-3 text-xs text-blue-900 ${validationClass(
                    form.confirmationAccepted,
                  )}`}
                >
                  <input
                    aria-invalid={!form.confirmationAccepted}
                    checked={form.confirmationAccepted}
                    onChange={(event) =>
                      setForm((current) =>
                        current
                          ? {
                              ...current,
                              confirmationAccepted: event.target.checked,
                            }
                          : current,
                      )
                    }
                    type="checkbox"
                    required
                  />
                  <span>
                    Confirmo que revi os dados, os conteúdos e a organização
                    semanal do plano. *
                  </span>
                </label>
              </div>
            )}
          </div>

          <footer className="mt-auto flex items-center justify-between gap-3 border-t border-blue-100 p-3 sm:px-4 sm:py-3">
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
                className="inline-flex min-h-8 items-center gap-1 rounded-lg bg-[#0055cc] px-3 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!canContinue}
                onClick={nextStep}
                type="button"
              >
                Seguinte
                <ChevronRight aria-hidden="true" size={14} />
              </button>
            ) : (
              <button
                className="inline-flex min-h-8 items-center gap-2 rounded-lg bg-[#0055cc] px-3 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!canContinue || isSaving}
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
                  : editingPlanId !== null
                    ? "Guardar Alterações"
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
                <div className="flex items-center gap-3">
                  {(selectedPlan.status === "active" ||
                    selectedPlan.status === "draft") && (
                    <button
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50"
                      onClick={() => editPlan(selectedPlan)}
                      type="button"
                    >
                      <Pencil aria-hidden="true" size={14} />
                      Editar plano
                    </button>
                  )}
                  <button
                    className="text-xs font-semibold text-blue-700 hover:text-blue-950"
                    onClick={() => setSelectedPlan(null)}
                    type="button"
                  >
                    Fechar detalhe
                  </button>
                </div>
              </div>
              <p className="mt-3 text-xs text-blue-900/80">
                {selectedPlan.goal}
              </p>
              {selectedPlan.observations && (
                <p className="mt-2 rounded-lg bg-blue-50 p-3 text-xs text-blue-900/75">
                  <span className="font-semibold">
                    Observações do professor:{" "}
                  </span>
                  {selectedPlan.observations}
                </p>
              )}
              {(selectedPlan.competencies.length > 0 ||
                selectedPlan.resources.length > 0) && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {selectedPlan.competencies.length > 0 && (
                    <section className="rounded-lg border border-blue-100 p-3">
                      <h3 className="text-xs font-bold text-blue-950">
                        Competências a desenvolver
                      </h3>
                      <ul className="mt-2 space-y-1 text-[11px] text-blue-900/75">
                        {selectedPlan.competencies.map((competency) => (
                          <li key={competency.id}>{competency.name}</li>
                        ))}
                      </ul>
                    </section>
                  )}
                  {selectedPlan.resources.length > 0 && (
                    <section className="rounded-lg border border-blue-100 p-3">
                      <h3 className="text-xs font-bold text-blue-950">
                        Recursos da Biblioteca
                      </h3>
                      <ul className="mt-2 space-y-1 text-[11px]">
                        {selectedPlan.resources.map((resource) => {
                          const href = resource.url ?? resource.fileUrl;
                          return (
                            <li key={resource.id}>
                              {href ? (
                                <a
                                  className="font-medium text-blue-700 underline"
                                  href={href}
                                  rel="noreferrer"
                                  target="_blank"
                                >
                                  {resource.title}
                                </a>
                              ) : (
                                <span className="text-blue-900">
                                  {resource.title}
                                </span>
                              )}
                              <span className="ml-1 text-blue-900/60">
                                ({resourceTypeLabel(resource.resourceType)})
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )}
                </div>
              )}
              {selectedPlan.weekObservations.some((item) => item.trim()) && (
                <div className="mt-3 space-y-1">
                  {selectedPlan.weekObservations.map((observation, index) =>
                    observation.trim() ? (
                      <p
                        className="text-[11px] text-blue-900/70"
                        key={index}
                      >
                        <span className="font-semibold">
                          Semana {index + 1}:{" "}
                        </span>
                        {observation}
                      </p>
                    ) : null,
                  )}
                </div>
              )}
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
