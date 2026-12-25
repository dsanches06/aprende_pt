import { apiRequest, apiStreamRequest } from "./apiClient";

/** Nível de dificuldade usado nos conteúdos curriculares. */
export type CurriculumDifficulty = "easy" | "medium" | "hard";

/** Tipo de pergunta aceite pela edição da revisão curricular. */
export type CurriculumQuestionType =
  | "multiple_choice"
  | "free_response"
  | "true_false";

/** Estado de revisão atual de uma pergunta da fila docente. */
export type CurriculumReviewStatus =
  | "pending"
  | "validated"
  | "adjustments_required"
  | "rejected";

/** Decisões que o professor pode guardar para uma pergunta. */
export type CurriculumReviewAssessmentStatus = Exclude<
  CurriculumReviewStatus,
  "pending"
>;

/** Pergunta guardada num rascunho curricular em revisão. */
export type CurriculumReviewQuestion = {
  id: number;
  prompt: string;
  type: CurriculumQuestionType;
  options: string[] | null;
  correctAnswer: string | boolean;
  explanationAnswer: string;
  score: number;
};

/** Exercício e perguntas apresentados ao professor para revisão. */
export type CurriculumReviewExercise = {
  id: number;
  title: string;
  instructions: string;
  difficulty: CurriculumDifficulty;
  questions: CurriculumReviewQuestion[];
};

/** Conteúdo curricular completo apresentado na fila de revisão docente. */
export type CurriculumReviewContent = {
  id: number;
  title: string;
  explanation: string;
  examples: string[];
  learningObjectives: string[];
  difficulty: CurriculumDifficulty;
  status: "draft" | "in_review";
  createdAt: string;
  schoolYear: string;
  subject: string;
  topic: string;
  subtopic: string;
  exercises: CurriculumReviewExercise[];
};

/** Pergunta pendente com o contexto necessário para revisão docente. */
export type CurriculumReviewQuestionEntry =
  CurriculumReviewQuestion & {
    contentId: number;
    contentTitle: string;
    contentExplanation: string;
    contentExamples: string[];
    learningObjectives: string[];
    contentDifficulty: CurriculumDifficulty;
    status: "draft" | "in_review";
    createdAt: string;
    schoolYear: string;
    subject: string;
    topic: string;
    subtopic: string;
    exerciseId: number;
    exerciseTitle: string;
    exerciseInstructions: string;
    exerciseDifficulty: CurriculumDifficulty;
    reviewStatus: CurriculumReviewStatus;
    reviewObservations: string | null;
    reviewedAt: string | null;
    reviewerName: string | null;
  };

/** Contagens atuais da fila docente e da última avaliação guardada. */
export type CurriculumReviewStatistics = {
  total: number;
  pending: number;
  validated: number;
  adjustmentsRequired: number;
  rejected: number;
  lastReviewedAt: string | null;
};

/** Página de resultados da fila docente e respetiva contagem total. */
export type CurriculumReviewPage = {
  items: CurriculumReviewQuestionEntry[];
  total: number;
  totalContents: number;
  page: number;
  pageSize: number;
  stats: CurriculumReviewStatistics;
};

/** Resultado de uma avaliação guardada pela API. */
export type CurriculumReviewSaveResult = {
  id: number;
  status: CurriculumReviewAssessmentStatus;
  observations: string | null;
  reviewedAt: string;
};

/** Campos que podem ser atualizados no conteúdo sem alterar os exercícios. */
export type CurriculumContentUpdate = {
  title: string;
  explanation: string;
  examples: string[];
  learningObjectives: string[];
  difficulty: CurriculumDifficulty;
};

/** Campos editáveis de um exercício, sem as perguntas associadas. */
export type CurriculumExerciseUpdate = {
  title: string;
  instructions: string;
  difficulty: CurriculumDifficulty;
};

/** Campos editáveis de uma pergunta da fila de revisão. */
export type CurriculumQuestionUpdate = Omit<
  CurriculumReviewQuestion,
  "id"
>;

/** Resultado de uma edição aceite pela API. */
export type CurriculumUpdateResult = {
  id: number;
  updated: true;
};

/** Resultado da decisão aplicada a uma fila de conteúdos. */
export type CurriculumDecisionResult = {
  contentIds: number[];
  decision: "approve" | "reject";
  updated: number;
};

export type TeacherAIQuestionContext = Pick<
  CurriculumReviewQuestionEntry,
  | "prompt"
  | "type"
  | "options"
  | "correctAnswer"
  | "explanationAnswer"
  | "subject"
  | "schoolYear"
  | "topic"
  | "subtopic"
>;

/** Parâmetros da pesquisa paginada da fila de revisão docente. */
export type CurriculumReviewQueueOptions = {
  page?: number;
  pageSize?: number;
  status?: CurriculumReviewStatus | "all";
  search?: string;
  signal?: AbortSignal;
};

/** Lista uma página de perguntas pendentes para o professor autenticado. */
async function listQueue(
  token: string,
  options: CurriculumReviewQueueOptions = {},
): Promise<CurriculumReviewPage> {
  const {
    page = 1,
    pageSize = 10,
    status = "all",
    search = "",
    signal,
  } = options;
  const query = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
    status,
    ...(search.trim() ? { search: search.trim() } : {}),
  });
  return apiRequest<CurriculumReviewPage>(
    `/api/teacher/review-queue?${query.toString()}`,
    { token, signal },
  );
}

/** Guarda a avaliação docente e as observações opcionais da pergunta. */
async function submitAssessment(
  token: string,
  questionId: number,
  status: CurriculumReviewAssessmentStatus,
  observations: string,
): Promise<CurriculumReviewSaveResult> {
  return apiRequest<CurriculumReviewSaveResult>(
    `/api/teacher/review/questions/${questionId}/assessment`,
    {
      method: "POST",
      token,
      body: { status, observations },
    },
  );
}

/** Atualiza os campos editáveis de um conteúdo em revisão. */
async function updateContent(
  token: string,
  contentId: number,
  content: CurriculumContentUpdate,
): Promise<CurriculumUpdateResult> {
  return apiRequest<CurriculumUpdateResult>(
    `/api/teacher/review/${contentId}`,
    { method: "PATCH", token, body: content },
  );
}

/** Atualiza os campos editáveis de um exercício em revisão. */
async function updateExercise(
  token: string,
  contentId: number,
  exerciseId: number,
  exercise: CurriculumExerciseUpdate,
): Promise<CurriculumUpdateResult> {
  return apiRequest<CurriculumUpdateResult>(
    `/api/teacher/review/${contentId}/exercises/${exerciseId}`,
    { method: "PATCH", token, body: exercise },
  );
}

/** Atualiza uma pergunta associada a um conteúdo em revisão. */
async function updateQuestion(
  token: string,
  contentId: number,
  questionId: number,
  question: CurriculumQuestionUpdate,
): Promise<CurriculumUpdateResult> {
  return apiRequest<CurriculumUpdateResult>(
    `/api/teacher/review/${contentId}/questions/${questionId}`,
    { method: "PATCH", token, body: question },
  );
}

/** Aprova ou rejeita em lote conteúdos pendentes de revisão. */
async function submitDecision(
  token: string,
  contentIds: number[],
  decision: "approve" | "reject",
): Promise<CurriculumDecisionResult> {
  return apiRequest<CurriculumDecisionResult>(
    "/api/teacher/review/decisions",
    { method: "POST", token, body: { contentIds, decision } },
  );
}

/** Envia uma dúvida independente e recebe a resposta da IA em streaming. */
async function streamQuestion(
  token: string,
  questionId: number,
  question: TeacherAIQuestionContext,
  message: string,
  onChunk: (text: string) => void,
  onReset: () => void,
): Promise<void> {
  return apiStreamRequest(
    `/api/teacher/review/questions/${questionId}/chat`,
    { token, body: { question, message } },
    { onChunk, onReset },
  );
}

/** Operações de revisão curricular protegidas por autenticação docente. */
export const curriculumReviewService = {
  listQueue,
  submitAssessment,
  updateContent,
  updateExercise,
  updateQuestion,
  submitDecision,
  streamQuestion,
};
