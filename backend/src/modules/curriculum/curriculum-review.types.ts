import type {
  CurriculumContentFields,
  CurriculumDifficulty,
  CurriculumExerciseFields,
  CurriculumQuestionDraft,
} from "./curriculum-draft.js";

/** Pergunta persistida com o identificador necessário para edição docente. */
export type CurriculumReviewQuestion = CurriculumQuestionDraft & {
  id: number;
};

/** Exercício e perguntas apresentados ao professor para revisão. */
export type CurriculumReviewExercise = {
  id: number;
  title: string;
  instructions: string;
  difficulty: CurriculumDifficulty;
  questions: CurriculumReviewQuestion[];
};

/** Conteúdo curricular completo apresentado na fila de revisão. */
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

/** Estado da avaliação docente persistida para uma pergunta. */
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

/** Pergunta pendente com o contexto necessário para revisão docente. */
export type CurriculumReviewQuestionEntry = {
  id: number;
  prompt: string;
  type: CurriculumReviewQuestion["type"];
  options: string[] | null;
  correctAnswer: string | boolean;
  explanationAnswer: string;
  score: number;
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

/** Parâmetros de paginação da fila docente. */
export type CurriculumReviewListOptions = {
  page: number;
  pageSize: number;
  status: CurriculumReviewStatus | "all";
  search: string;
};

/** Registo histórico de uma avaliação docente. */
export type CurriculumReviewHistoryEntry = {
  id: number;
  status: CurriculumReviewAssessmentStatus;
  observations: string | null;
  reviewedAt: string;
  reviewerName: string;
};

/** Avaliação persistida para uma pergunta ainda pendente de revisão. */
export type CurriculumReviewSaveResult = {
  id: number;
  status: CurriculumReviewAssessmentStatus;
  observations: string | null;
  reviewedAt: string;
};

/** Campos editáveis sem alterar o estado de revisão do conteúdo. */
export type CurriculumContentUpdate = CurriculumContentFields;

/** Operações de persistência disponíveis para as rotas de revisão. */
export interface CurriculumReviewRepository {
  /** Lista conteúdos ainda pendentes de revisão. */
  list(options: CurriculumReviewListOptions): Promise<CurriculumReviewPage>;
  /** Guarda uma decisão e respetivas observações para uma pergunta. */
  saveAssessment(
    questionId: number,
    teacherId: number,
    status: CurriculumReviewAssessmentStatus,
    observations: string | null,
  ): Promise<CurriculumReviewSaveResult | null>;
  /** Lista avaliações anteriores para uma pergunta pendente. */
  listHistory(questionId: number): Promise<CurriculumReviewHistoryEntry[] | null>;
  /** Atualiza os campos do conteúdo enquanto ainda está em rascunho. */
  updateContent(
    id: number,
    content: CurriculumContentUpdate,
  ): Promise<boolean>;
  /** Atualiza um exercício pertencente ao conteúdo pendente. */
  updateExercise(
    contentId: number,
    exerciseId: number,
    exercise: CurriculumExerciseFields,
  ): Promise<boolean>;
  /** Atualiza uma pergunta pertencente ao conteúdo pendente. */
  updateQuestion(
    contentId: number,
    questionId: number,
    question: CurriculumQuestionDraft,
  ): Promise<boolean>;
  /** Aprova ou arquiva todos os conteúdos da operação de forma atómica. */
  decide(
    ids: number[],
    decision: "approve" | "reject",
  ): Promise<void>;
}
