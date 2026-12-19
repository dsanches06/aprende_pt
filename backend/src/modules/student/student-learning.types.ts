/** Exercício publicado associado a um conteúdo visível para o aluno. */
export type StudentExerciseSummary = {
  id: number;
  title: string;
  difficulty: "easy" | "medium" | "hard";
};

/** Conteúdo publicado do ano escolar do aluno. */
export type StudentLearningContent = {
  id: number;
  title: string;
  explanation: string;
  examples: string[];
  learningObjectives: string[];
  difficulty: "easy" | "medium" | "hard";
  subject: string;
  topic: string;
  subtopic: string;
  exercises: StudentExerciseSummary[];
};

/** Tipo de pergunta publicado sem incluir a resposta correta. */
export type StudentQuestionType =
  | "multiple_choice"
  | "free_response"
  | "true_false";

/** Dados de uma pergunta que podem ser apresentados antes da resposta. */
export type StudentExerciseQuestion = {
  id: number;
  prompt: string;
  type: StudentQuestionType;
  /** É null em perguntas abertas e verdadeiro/falso. */
  options: string[] | null;
  /** Pontuação máxima atribuída a uma resposta correta. */
  score: number;
};

/** Exercício publicado com perguntas sem respostas ou explicações ocultas. */
export type StudentLearningExercise = StudentExerciseSummary & {
  instructions: string;
  questions: StudentExerciseQuestion[];
};

/** Resposta submetida para uma pergunta do exercício. */
export type StudentAnswerInput = {
  questionId: number;
  answer: string | boolean;
};

/** Resultado público da correção de uma resposta. */
export type StudentAnswerResult = {
  questionId: number;
  /** É null quando a resposta aberta ainda requer avaliação manual. */
  correct: boolean | null;
  scoreAwarded: number;
  feedback: string;
};

/** Resultado de uma tentativa guardada. */
export type StudentAttemptResult = {
  assessmentId: number;
  attempt: number;
  score: number;
  maxScore: number;
  /** Número de respostas abertas que aguardam revisão docente. */
  pendingReviewCount: number;
  answers: StudentAnswerResult[];
};

/** Progresso de um subtema do ano escolar do aluno. */
export type StudentLearningProgress = {
  subject: string;
  topic: string;
  subtopic: string;
  /** Percentagem de exercícios publicados já concluídos, entre 0 e 100. */
  completionPercentage: number;
  /** Só é mastered com todos os exercícios concluídos e pelo menos 80% da pontuação. */
  masteryLevel: "not_started" | "in_progress" | "mastered";
  /** Data ISO da atividade mais recente, ou null quando ainda não existe. */
  lastActivityAt: string | null;
};

/** Resposta anteriormente guardada para uma tentativa do aluno. */
export type StudentAttemptAnswerHistory = {
  questionId: number;
  answer: string | boolean;
  correct: boolean | null;
  scoreAwarded: number;
  feedback: string | null;
  answeredAt: string;
};

/** Tentativa anterior de um exercício pertencente ao próprio aluno. */
export type StudentAttemptHistory = {
  assessmentId: number;
  exerciseId: number;
  attempt: number;
  /** Estado da tentativa, incluindo submissões ainda não concluídas. */
  status: "not_started" | "in_progress" | "completed" | "expired";
  /** Pontuações podem ser null enquanto a tentativa não estiver concluída. */
  score: number | null;
  maxScore: number | null;
  /** Datas ISO podem ser null antes do início ou da conclusão da tentativa. */
  startedAt: string | null;
  completedAt: string | null;
  answers: StudentAttemptAnswerHistory[];
};

/** Falha de validação sem persistir uma tentativa parcial. */
export class InvalidStudentSubmissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidStudentSubmissionError";
  }
}

/** Consultas de conteúdo publicado e registo de tentativas dos alunos. */
export interface StudentLearningRepository {
  /** Lista conteúdos e exercícios publicados para o ano escolar indicado. */
  listPublishedContents(
    schoolYearId: number,
  ): Promise<StudentLearningContent[]>;
  /** Devolve um exercício publicado sem informação de correção, ou null se indisponível. */
  findPublishedExercise(
    schoolYearId: number,
    exerciseId: number,
  ): Promise<StudentLearningExercise | null>;
  /** Regista respostas para todas as perguntas; devolve null se o exercício estiver indisponível. */
  submitAttempt(
    userId: number,
    schoolYearId: number,
    exerciseId: number,
    answers: StudentAnswerInput[],
  ): Promise<StudentAttemptResult | null>;
  /** Lista apenas o progresso associado ao aluno e ano escolar indicados. */
  listProgress(
    userId: number,
    schoolYearId: number,
  ): Promise<StudentLearningProgress[]>;
  /** Lista até 50 tentativas mais recentes do aluno para o exercício indicado. */
  listAttempts(
    userId: number,
    schoolYearId: number,
    exerciseId: number,
  ): Promise<StudentAttemptHistory[]>;
}
