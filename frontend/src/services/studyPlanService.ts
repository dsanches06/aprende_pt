import { apiRequest } from "./apiClient";

export type StudyPlanPurpose =
  | "exam_preparation"
  | "revision"
  | "reinforcement"
  | "personalized";
export type StudyPlanAudienceType = "class" | "students" | "group";
export type StudyPlanDurationType = "4_weeks" | "8_weeks" | "12_weeks" | "custom";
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

export type StudyPlanCompetency = {
  id: number;
  name: string;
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

export type StudyPlanSchoolYear = {
  id: number;
  name: string;
  level: string;
  subjects: Array<{
    id: number;
    name: string;
    topics: StudyPlanTopic[];
  }>;
};

export type StudyPlanStudent = {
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

export type StudyPlanInput = {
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

export type StudyPlanUpdateInput = Omit<StudyPlanInput, "sessions"> & {
  sessions: Array<StudyPlanSessionInput & { id?: number }>;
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
  topics: Array<{ id: number; name: string }>;
  sessionCount: number;
  assignedStudentCount: number;
  progressPercent: number;
  createdAt: string;
};

export type StudyPlanDetail = StudyPlanListItem & {
  sessions: Array<
    StudyPlanSessionInput & {
      id: number;
      topic: string;
      subtopic: string;
      status: "planned" | "in_progress" | "completed" | "cancelled";
    }
  >;
  students: StudyPlanStudent[];
  observations: string;
  weekObservations: string[];
  competencies: StudyPlanCompetency[];
  learningObjectives: Array<
    StudyPlanLearningObjective & { subtopic: string }
  >;
  resources: Array<{
    id: number;
    title: string;
    description: string | null;
    subject: string;
    schoolYear: string;
    resourceType: "manual" | "summary" | "worksheet" | "exam" | "video" | "other";
    url: string | null;
    fileUrl: string | null;
  }>;
};

function listCatalog(token: string, signal?: AbortSignal) {
  return apiRequest<StudyPlanSchoolYear[]>(
    "/api/teacher/study-plans/catalog",
    { token, signal },
  );
}

function listCompetencies(token: string, signal?: AbortSignal) {
  return apiRequest<StudyPlanCompetency[]>(
    "/api/teacher/study-plans/competencies",
    { token, signal },
  );
}

function listStudents(
  token: string,
  schoolYearId: number,
  signal?: AbortSignal,
) {
  return apiRequest<StudyPlanStudent[]>(
    `/api/teacher/study-plans/students?schoolYearId=${schoolYearId}`,
    { token, signal },
  );
}

function listPlans(token: string, signal?: AbortSignal) {
  return apiRequest<StudyPlanListItem[]>("/api/teacher/study-plans", {
    token,
    signal,
  });
}

function findPlan(token: string, id: number, signal?: AbortSignal) {
  return apiRequest<StudyPlanDetail>(`/api/teacher/study-plans/${id}`, {
    token,
    signal,
  });
}

function suggestSchedule(token: string, input: StudyPlanInput) {
  return apiRequest<StudyPlanSessionInput[]>(
    "/api/teacher/study-plans/schedule-suggestions",
    { method: "POST", token, body: input },
  );
}

function create(token: string, input: StudyPlanInput) {
  return apiRequest<StudyPlanDetail>("/api/teacher/study-plans", {
    method: "POST",
    token,
    body: input,
  });
}

function update(token: string, id: number, input: StudyPlanUpdateInput) {
  return apiRequest<StudyPlanDetail>(`/api/teacher/study-plans/${id}`, {
    method: "PUT",
    token,
    body: input,
  });
}

export const studyPlanService = {
  listCatalog,
  listCompetencies,
  listStudents,
  listPlans,
  findPlan,
  suggestSchedule,
  create,
  update,
};
