export type StudyPlanPurpose =
  | "exam_preparation"
  | "revision"
  | "reinforcement"
  | "personalized";

export type StudyPlanAudienceType = "class" | "students" | "group";

export type StudyPlanDurationType =
  | "4_weeks"
  | "8_weeks"
  | "12_weeks"
  | "custom";

export type StudyPlanStatus =
  | "draft"
  | "active"
  | "paused"
  | "completed"
  | "archived";

export type StudyPlanLearningObjective = {
  id: number;
  code: string | null;
  description: string;
  status: "pending" | "validated";
};

export type StudyPlanSubtopic = {
  id: number;
  name: string;
  description: string | null;
  learningObjectives: StudyPlanLearningObjective[];
};

export type StudyPlanTopic = {
  id: number;
  name: string;
  description: string | null;
  subtopics: StudyPlanSubtopic[];
};

export type StudyPlanSubject = {
  id: number;
  name: string;
  topics: StudyPlanTopic[];
};

export type StudyPlanSchoolYear = {
  id: number;
  name: string;
  level: string;
  subjects: StudyPlanSubject[];
};

export type StudyPlanStudentOption = {
  id: number;
  name: string;
  email: string;
};

export type StudyPlanSessionInput = {
  topicId: number;
  subtopicId: number;
  title: string;
  description: string;
  date: string;
  durationMinutes: number;
};

export type StudyPlanTopicSelection = {
  topicId: number;
  subtopicIds: number[];
};

export type CreateStudyPlanInput = {
  title: string;
  goal: string;
  subjectId: number;
  purpose: StudyPlanPurpose;
  durationType: StudyPlanDurationType;
  durationWeeks: number;
  startDate: string;
  endDate: string;
  observations: string;
  weekObservations: string[];
  audienceType: StudyPlanAudienceType;
  audienceLabel: string | null;
  studentIds: number[];
  topicSelections: StudyPlanTopicSelection[];
  learningObjectiveIds: number[];
  competencyIds: number[];
  libraryResourceIds: number[];
  sessions: StudyPlanSessionInput[];
  status: "draft" | "active";
  aiGenerated: boolean;
};

export type UpdateStudyPlanInput = Omit<CreateStudyPlanInput, "sessions"> & {
  sessions: Array<StudyPlanSessionInput & { id?: number }>;
};

export type StudyPlanTopicSummary = {
  id: number;
  name: string;
};

export type StudyPlanListItem = {
  id: number;
  title: string;
  goal: string | null;
  purpose: StudyPlanPurpose;
  status: StudyPlanStatus;
  type: "weekly" | "monthly" | "custom";
  durationWeeks: number;
  startDate: string;
  endDate: string | null;
  aiGenerated: boolean;
  audienceType: StudyPlanAudienceType;
  audienceLabel: string | null;
  subjectId: number;
  subject: string;
  schoolYearId: number;
  schoolYear: string;
  schoolYearLevel: string;
  topics: StudyPlanTopicSummary[];
  sessionCount: number;
  assignedStudentCount: number;
  progressPercent: number;
  createdAt: string;
};

export type StudyPlanSession = StudyPlanSessionInput & {
  id: number;
  topic: string;
  subtopic: string;
  status: "planned" | "in_progress" | "completed" | "cancelled";
};

export type StudyPlanSelectedObjective = StudyPlanLearningObjective & {
  subtopic: string;
};

export type StudyPlanCompetency = {
  id: number;
  name: string;
};

export type StudyPlanResource = {
  id: number;
  title: string;
  description: string | null;
  subject: string;
  schoolYear: string;
  resourceType:
    | "manual"
    | "summary"
    | "worksheet"
    | "exam"
    | "video"
    | "other";
  url: string | null;
  fileUrl: string | null;
};

export type StudyPlanDetail = StudyPlanListItem & {
  sessions: StudyPlanSession[];
  students: StudyPlanStudentOption[];
  observations: string;
  weekObservations: string[];
  learningObjectives: StudyPlanSelectedObjective[];
  competencies: StudyPlanCompetency[];
  resources: StudyPlanResource[];
};

export type StudyPlanUpdateResult =
  | { kind: "updated"; plan: StudyPlanDetail }
  | { kind: "not_found" }
  | { kind: "not_editable" }
  | { kind: "invalid_references" }
  | { kind: "protected_sessions" };

export interface StudyPlanRepository {
  listCurriculum(schoolYearId?: number): Promise<StudyPlanSchoolYear[]>;
  listCompetencies(): Promise<StudyPlanCompetency[]>;
  listStudents(schoolYearId: number): Promise<StudyPlanStudentOption[]>;
  listPlans(teacherId: number): Promise<StudyPlanListItem[]>;
  findById(teacherId: number, id: number): Promise<StudyPlanDetail | null>;
  create(
    teacherId: number,
    input: CreateStudyPlanInput,
  ): Promise<StudyPlanDetail | null>;
  update(
    teacherId: number,
    id: number,
    input: UpdateStudyPlanInput,
  ): Promise<StudyPlanUpdateResult>;
}
