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

/** Campos editáveis sem alterar o estado de revisão do conteúdo. */
export type CurriculumContentUpdate = CurriculumContentFields;

/** Operações de persistência disponíveis para as rotas de revisão. */
export interface CurriculumReviewRepository {
  /** Lista conteúdos ainda pendentes de revisão. */
  list(): Promise<CurriculumReviewContent[]>;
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
