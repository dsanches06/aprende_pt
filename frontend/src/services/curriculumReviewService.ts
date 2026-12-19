import { apiRequest } from "./apiClient";

/** Nível de dificuldade usado nos conteúdos curriculares. */
export type CurriculumDifficulty = "easy" | "medium" | "hard";

/** Tipo de pergunta aceite pela edição da revisão curricular. */
export type CurriculumQuestionType =
  | "multiple_choice"
  | "free_response"
  | "true_false";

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

/** Lista os conteúdos pendentes de revisão para o professor autenticado. */
async function listQueue(token: string): Promise<CurriculumReviewContent[]> {
  return apiRequest<CurriculumReviewContent[]>("/api/teacher/review-queue", {
    token,
  });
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

/** Operações de revisão curricular protegidas por autenticação docente. */
export const curriculumReviewService = {
  listQueue,
  updateContent,
  updateExercise,
  updateQuestion,
  submitDecision,
};
