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

export type StudyPlanSubtopic = {
  id: number;
  name: string;
  description: string | null;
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
  audienceType: StudyPlanAudienceType;
  audienceLabel: string | null;
  studentIds: number[];
  topicSelections: StudyPlanTopicSelection[];
  sessions: StudyPlanSessionInput[];
  status: "draft" | "active";
  aiGenerated: boolean;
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

export type StudyPlanDetail = StudyPlanListItem & {
  sessions: StudyPlanSession[];
  students: StudyPlanStudentOption[];
};

export interface StudyPlanRepository {
  listCurriculum(schoolYearId?: number): Promise<StudyPlanSchoolYear[]>;
  listStudents(schoolYearId: number): Promise<StudyPlanStudentOption[]>;
  listPlans(teacherId: number): Promise<StudyPlanListItem[]>;
  findById(teacherId: number, id: number): Promise<StudyPlanDetail | null>;
  create(
    teacherId: number,
    input: CreateStudyPlanInput,
  ): Promise<StudyPlanDetail | null>;
}
