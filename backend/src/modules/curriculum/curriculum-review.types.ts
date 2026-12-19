import type {
  CurriculumContentFields,
  CurriculumDifficulty,
  CurriculumExerciseFields,
  CurriculumQuestionDraft,
} from "./curriculum-draft.js";

export type CurriculumReviewQuestion = CurriculumQuestionDraft & {
  id: number;
};

export type CurriculumReviewExercise = {
  id: number;
  title: string;
  instructions: string;
  difficulty: CurriculumDifficulty;
  questions: CurriculumReviewQuestion[];
};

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

export type CurriculumContentUpdate = CurriculumContentFields;

export interface CurriculumReviewRepository {
  list(): Promise<CurriculumReviewContent[]>;
  updateContent(
    id: number,
    content: CurriculumContentUpdate,
  ): Promise<boolean>;
  updateExercise(
    contentId: number,
    exerciseId: number,
    exercise: CurriculumExerciseFields,
  ): Promise<boolean>;
  updateQuestion(
    contentId: number,
    questionId: number,
    question: CurriculumQuestionDraft,
  ): Promise<boolean>;
  decide(
    ids: number[],
    decision: "approve" | "reject",
  ): Promise<void>;
}
