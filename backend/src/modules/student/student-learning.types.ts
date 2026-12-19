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
  options: string[] | null;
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
  pendingReviewCount: number;
  answers: StudentAnswerResult[];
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
  /** Devolve um exercício publicado sem informação de correção. */
  findPublishedExercise(
    schoolYearId: number,
    exerciseId: number,
  ): Promise<StudentLearningExercise | null>;
  /** Corrige e regista uma tentativa numa transação. */
  submitAttempt(
    userId: number,
    schoolYearId: number,
    exerciseId: number,
    answers: StudentAnswerInput[],
  ): Promise<StudentAttemptResult | null>;
}
