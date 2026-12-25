import { isPositiveSafeInteger, isRecord } from "../../utils/validation.js";
import type {
  CreateStudyPlanInput,
  StudyPlanAudienceType,
  StudyPlanDurationType,
  StudyPlanPurpose,
  StudyPlanSchoolYear,
  StudyPlanTopicSelection,
  UpdateStudyPlanInput,
} from "./study-plans.types.js";

const purposes: StudyPlanPurpose[] = [
  "exam_preparation",
  "revision",
  "reinforcement",
  "personalized",
];
const audienceTypes: StudyPlanAudienceType[] = [
  "class",
  "students",
  "group",
];
const durationTypes: StudyPlanDurationType[] = [
  "4_weeks",
  "8_weeks",
  "12_weeks",
  "custom",
];

function isOneOf<T extends string>(
  value: unknown,
  choices: readonly T[],
): value is T {
  return typeof value === "string" && choices.includes(value as T);
}

export type StudyPlanHeader = Pick<
  CreateStudyPlanInput,
  | "title"
  | "goal"
  | "subjectId"
  | "purpose"
  | "durationType"
  | "durationWeeks"
  | "startDate"
  | "endDate"
  | "audienceType"
  | "audienceLabel"
  | "studentIds"
  | "status"
>;

export function isDateOnly(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseStudyPlanHeader(
  value: unknown,
): StudyPlanHeader | undefined {
  if (!isRecord(value)) return undefined;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  const goal = typeof value.goal === "string" ? value.goal.trim() : "";
  const durationType = isOneOf(value.durationType, durationTypes)
    ? value.durationType
    : undefined;
  const purpose = isOneOf(value.purpose, purposes)
    ? value.purpose
    : undefined;
  const audienceType = isOneOf(value.audienceType, audienceTypes)
    ? value.audienceType
    : undefined;
  const audienceLabel =
    typeof value.audienceLabel === "string" &&
    value.audienceLabel.trim().length > 0
      ? value.audienceLabel.trim()
      : null;
  const studentIds =
    Array.isArray(value.studentIds) &&
    value.studentIds.every(isPositiveSafeInteger)
      ? value.studentIds
    : undefined;
  const durationWeeks = value.durationWeeks;
  const status =
    value.status === "active" || value.status === "draft"
      ? value.status
      : undefined;

  if (
    !title ||
    title.length > 200 ||
    goal.length > 1000 ||
    !isPositiveSafeInteger(value.subjectId) ||
    !purpose ||
    !durationType ||
    typeof durationWeeks !== "number" ||
    !Number.isInteger(durationWeeks) ||
    durationWeeks < 1 ||
    durationWeeks > 52 ||
    !isDateOnly(value.startDate) ||
    !isDateOnly(value.endDate) ||
    value.endDate < value.startDate ||
    !audienceType ||
    (audienceLabel !== null && audienceLabel.length > 200) ||
    !studentIds ||
    studentIds.length > 100 ||
    new Set(studentIds).size !== studentIds.length ||
    !status
  ) {
    return undefined;
  }

  const durationDays =
    (Date.parse(`${value.endDate}T00:00:00.000Z`) -
      Date.parse(`${value.startDate}T00:00:00.000Z`)) /
      86_400_000 +
    1;
  if (
    durationDays > 366 ||
    Math.ceil(durationDays / 7) !== durationWeeks ||
    (audienceType === "students" &&
      (studentIds.length === 0 || audienceLabel !== null)) ||
    (audienceType !== "students" &&
      (studentIds.length > 0 || audienceLabel === null))
  ) {
    return undefined;
  }

  const expectedWeeks: Partial<Record<StudyPlanDurationType, number>> = {
    "4_weeks": 4,
    "8_weeks": 8,
    "12_weeks": 12,
  };
  if (
    durationType !== "custom" &&
    (expectedWeeks[durationType] !== durationWeeks ||
      durationDays !== durationWeeks * 7)
  ) {
    return undefined;
  }

  return {
    title,
    goal,
    subjectId: value.subjectId,
    purpose,
    durationType,
    durationWeeks,
    startDate: value.startDate,
    endDate: value.endDate,
    audienceType,
    audienceLabel,
    studentIds,
    status,
  };
}

export function parseTopicSelections(
  value: unknown,
): StudyPlanTopicSelection[] | undefined {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) {
    return undefined;
  }

  const selections: StudyPlanTopicSelection[] = [];
  const topicIds = new Set<number>();
  let selectedSubtopicCount = 0;
  for (const entry of value) {
    if (
      !isRecord(entry) ||
      !isPositiveSafeInteger(entry.topicId) ||
      topicIds.has(entry.topicId) ||
      !Array.isArray(entry.subtopicIds) ||
      entry.subtopicIds.length === 0 ||
      entry.subtopicIds.length > 30 ||
      entry.subtopicIds.some((id) => !isPositiveSafeInteger(id)) ||
      new Set(entry.subtopicIds).size !== entry.subtopicIds.length
    ) {
      return undefined;
    }
    selectedSubtopicCount += entry.subtopicIds.length;
    if (selectedSubtopicCount > 100) return undefined;
    const subtopicIds: number[] = [];
    for (const id of entry.subtopicIds) {
      if (!isPositiveSafeInteger(id)) return undefined;
      subtopicIds.push(id);
    }
    topicIds.add(entry.topicId);
    selections.push({
      topicId: entry.topicId,
      subtopicIds,
    });
  }
  return selections;
}

export function hasValidCurriculumSelection(
  years: StudyPlanSchoolYear[],
  subjectId: number,
  selections: StudyPlanTopicSelection[],
): boolean {
  const subject = years
    .flatMap((year) => year.subjects)
    .find((item) => item.id === subjectId);
  if (!subject) return false;

  return selections.every((selection) => {
    const topic = subject.topics.find(
      (item) => item.id === selection.topicId,
    );
    if (!topic) return false;
    const validSubtopicIds = new Set(
      topic.subtopics.map((subtopic) => subtopic.id),
    );
    return selection.subtopicIds.every((id) => validSubtopicIds.has(id));
  });
}

export function hasValidLearningObjectiveSelection(
  years: StudyPlanSchoolYear[],
  subjectId: number,
  topicSelections: StudyPlanTopicSelection[],
  learningObjectiveIds: number[],
): boolean {
  const subject = years
    .flatMap((year) => year.subjects)
    .find((item) => item.id === subjectId);
  if (!subject) return false;

  const selectedSubtopicIds = new Set(
    topicSelections.flatMap((selection) => selection.subtopicIds),
  );
  const validObjectiveIds = new Set(
    subject.topics.flatMap((topic) =>
      topic.subtopics
        .filter((subtopic) => selectedSubtopicIds.has(subtopic.id))
        .flatMap((subtopic) =>
          subtopic.learningObjectives.map((objective) => objective.id),
        ),
    ),
  );
  return learningObjectiveIds.every((id) => validObjectiveIds.has(id));
}

export function parseCreateStudyPlanInput(
  value: unknown,
): CreateStudyPlanInput | undefined {
  if (!isRecord(value)) return undefined;
  const header = parseStudyPlanHeader(value);
  const topicSelections = parseTopicSelections(value.topicSelections);
  const learningObjectiveIds = value.learningObjectiveIds;
  const competencyIds = value.competencyIds;
  const libraryResourceIds = value.libraryResourceIds;
  const observations =
    typeof value.observations === "string" ? value.observations.trim() : "";
  const weekObservations = value.weekObservations;
  if (
    !header ||
    !topicSelections ||
    !Array.isArray(learningObjectiveIds) ||
    learningObjectiveIds.length > 100 ||
    learningObjectiveIds.some((id) => !isPositiveSafeInteger(id)) ||
    new Set(learningObjectiveIds).size !== learningObjectiveIds.length ||
    !Array.isArray(competencyIds) ||
    competencyIds.length > 100 ||
    competencyIds.some((id) => !isPositiveSafeInteger(id)) ||
    new Set(competencyIds).size !== competencyIds.length ||
    !Array.isArray(libraryResourceIds) ||
    libraryResourceIds.length > 100 ||
    libraryResourceIds.some((id) => !isPositiveSafeInteger(id)) ||
    new Set(libraryResourceIds).size !== libraryResourceIds.length ||
    typeof value.observations !== "string" ||
    observations.length > 2000 ||
    !Array.isArray(weekObservations) ||
    weekObservations.length !== header.durationWeeks ||
    weekObservations.some(
      (observation) =>
        typeof observation !== "string" || observation.trim().length > 1000,
    ) ||
    typeof value.aiGenerated !== "boolean" ||
    !Array.isArray(value.sessions) ||
    value.sessions.length === 0 ||
    value.sessions.length > 100
  ) {
    return undefined;
  }

  const selectedSubtopics = new Map<number, Set<number>>();
  for (const selection of topicSelections) {
    selectedSubtopics.set(
      selection.topicId,
      new Set(selection.subtopicIds),
    );
  }
  const sessions: CreateStudyPlanInput["sessions"] = [];
  for (const entry of value.sessions) {
    if (
      !isRecord(entry) ||
      !isPositiveSafeInteger(entry.topicId) ||
      !isPositiveSafeInteger(entry.subtopicId) ||
      !selectedSubtopics.get(entry.topicId)?.has(entry.subtopicId) ||
      typeof entry.title !== "string" ||
      !entry.title.trim() ||
      entry.title.trim().length > 200 ||
      typeof entry.description !== "string" ||
      entry.description.length > 1500 ||
      !isDateOnly(entry.date) ||
      entry.date < header.startDate ||
      entry.date > header.endDate ||
      !Number.isInteger(entry.durationMinutes) ||
      (entry.durationMinutes as number) < 15 ||
      (entry.durationMinutes as number) > 180
    ) {
      return undefined;
    }
    sessions.push({
      topicId: entry.topicId,
      subtopicId: entry.subtopicId,
      title: entry.title.trim(),
      description: entry.description.trim(),
      date: entry.date,
      durationMinutes: entry.durationMinutes as number,
    });
  }
  const coveredSubtopics = new Set(
    sessions.map((session) => `${session.topicId}:${session.subtopicId}`),
  );
  if (
    topicSelections.some((selection) =>
      selection.subtopicIds.some(
        (subtopicId) =>
          !coveredSubtopics.has(`${selection.topicId}:${subtopicId}`),
      ),
    )
  ) {
    return undefined;
  }

  return {
    ...header,
    topicSelections,
    learningObjectiveIds,
    competencyIds,
    libraryResourceIds,
    observations,
    weekObservations: weekObservations.map((observation) => observation.trim()),
    sessions,
    aiGenerated: value.aiGenerated,
  };
}

export function parseUpdateStudyPlanInput(
  value: unknown,
): UpdateStudyPlanInput | undefined {
  if (!isRecord(value)) return undefined;
  const input = parseCreateStudyPlanInput(value);
  if (!input || !Array.isArray(value.sessions)) return undefined;

  const sessionIds: Array<number | undefined> = [];
  for (const entry of value.sessions) {
    if (!isRecord(entry)) return undefined;
    if (entry.id === undefined) {
      sessionIds.push(undefined);
      continue;
    }
    if (!isPositiveSafeInteger(entry.id)) return undefined;
    sessionIds.push(entry.id);
  }
  const existingIds = sessionIds.filter(
    (id): id is number => id !== undefined,
  );
  if (new Set(existingIds).size !== existingIds.length) return undefined;

  return {
    ...input,
    sessions: input.sessions.map((session, index) => ({
      ...session,
      ...(sessionIds[index] === undefined ? {} : { id: sessionIds[index] }),
    })),
  };
}
