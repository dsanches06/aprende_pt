import { apiRequest } from "./apiClient";

/** Dificuldade usada nos conteúdos e exercícios publicados. */
export type LearningDifficulty = "easy" | "medium" | "hard";

/** Resumo de um exercício visível para o aluno. */
export type StudentExerciseSummary = {
  id: number;
  title: string;
  difficulty: LearningDifficulty;
};

/** Conteúdo publicado para o ano escolar do aluno autenticado. */
export type StudentLearningContent = {
  id: number;
  title: string;
  explanation: string;
  examples: string[];
  learningObjectives: string[];
  difficulty: LearningDifficulty;
  subject: string;
  topic: string;
  subtopic: string;
  exercises: StudentExerciseSummary[];
};

/** Tipo de pergunta publicado para os exercícios do aluno. */
export type StudentQuestionType =
  | "multiple_choice"
  | "free_response"
  | "true_false";

/** Pergunta apresentada sem resposta correta ou explicação de correção. */
export type StudentExerciseQuestion = {
  id: number;
  prompt: string;
  type: StudentQuestionType;
  options: string[] | null;
  score: number;
};

/** Exercício publicado com as perguntas que o aluno pode responder. */
export type StudentLearningExercise = StudentExerciseSummary & {
  instructions: string;
  questions: StudentExerciseQuestion[];
};

/** Resposta submetida para uma pergunta do exercício. */
export type StudentAnswerInput = {
  questionId: number;
  answer: string | boolean;
};

/** Resultado público da correção de uma resposta do aluno. */
export type StudentAnswerResult = {
  questionId: number;
  correct: boolean | null;
  scoreAwarded: number;
  feedback: string;
};

/** Resultado da tentativa criada após submissão das respostas. */
export type StudentAttemptResult = {
  assessmentId: number;
  attempt: number;
  score: number;
  maxScore: number;
  pendingReviewCount: number;
  answers: StudentAnswerResult[];
};

/** Progresso de um subtema para o ano escolar do aluno. */
export type StudentLearningProgress = {
  subject: string;
  topic: string;
  subtopic: string;
  completionPercentage: number;
  masteryLevel: "not_started" | "in_progress" | "mastered";
  lastActivityAt: string | null;
};

/** Resposta guardada anteriormente numa tentativa. */
export type StudentAttemptAnswerHistory = {
  questionId: number;
  answer: string | boolean;
  correct: boolean | null;
  scoreAwarded: number;
  feedback: string | null;
  answeredAt: string;
};

/** Tentativa anterior do aluno para um exercício publicado. */
export type StudentAttemptHistory = {
  assessmentId: number;
  exerciseId: number;
  attempt: number;
  status: "not_started" | "in_progress" | "completed" | "expired";
  score: number | null;
  maxScore: number | null;
  startedAt: string | null;
  completedAt: string | null;
  answers: StudentAttemptAnswerHistory[];
};

/** Lista conteúdos e exercícios publicados para o aluno autenticado. */
async function listContents(
  token: string,
): Promise<StudentLearningContent[]> {
  return apiRequest<StudentLearningContent[]>("/api/student/contents", {
    token,
  });
}

/** Consulta o progresso do aluno no respetivo ano escolar. */
async function listProgress(
  token: string,
): Promise<StudentLearningProgress[]> {
  return apiRequest<StudentLearningProgress[]>("/api/student/progress", {
    token,
  });
}

/** Devolve um exercício publicado sem expor as respostas corretas. */
async function getExercise(
  token: string,
  exerciseId: number,
): Promise<StudentLearningExercise> {
  return apiRequest<StudentLearningExercise>(
    `/api/student/exercises/${exerciseId}`,
    { token },
  );
}

/** Consulta o histórico de tentativas do aluno para um exercício. */
async function listAttempts(
  token: string,
  exerciseId: number,
): Promise<StudentAttemptHistory[]> {
  return apiRequest<StudentAttemptHistory[]>(
    `/api/student/exercises/${exerciseId}/attempts`,
    { token },
  );
}

/** Submete as respostas de um exercício e devolve o resultado da tentativa. */
async function submitAttempt(
  token: string,
  exerciseId: number,
  answers: StudentAnswerInput[],
): Promise<StudentAttemptResult> {
  return apiRequest<StudentAttemptResult>(
    `/api/student/exercises/${exerciseId}/attempts`,
    { method: "POST", token, body: { answers } },
  );
}

/** Operações autenticadas de conteúdos, exercícios e progresso do aluno. */
export const studentLearningService = {
  listContents,
  listProgress,
  getExercise,
  listAttempts,
  submitAttempt,
};
