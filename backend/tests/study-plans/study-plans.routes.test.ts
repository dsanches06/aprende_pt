import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../../src/app.js";
import type { AuthRepository, AuthUser } from "../../src/modules/auth/auth.types.js";
import type { CurriculumReviewRepository } from "../../src/modules/curriculum/curriculum-review.types.js";
import type {
  EducationalSource,
  SourceRepository,
} from "../../src/modules/sources/source.types.js";
import type { StudentLearningRepository } from "../../src/modules/student/student-learning.types.js";
import type { StudentProfileRepository } from "../../src/modules/student/student-profile.types.js";
import type {
  CreateStudyPlanInput,
  StudyPlanDetail,
  StudyPlanRepository,
  StudyPlanSchoolYear,
  StudyPlanUpdateResult,
  UpdateStudyPlanInput,
} from "../../src/modules/study-plans/study-plans.types.js";

const teacher: AuthUser = {
  id: 2,
  name: "Docente",
  email: "docente@example.pt",
  passwordHash: "unused",
  userType: "teacher",
  status: "active",
};
const student: AuthUser = {
  ...teacher,
  id: 3,
  userType: "student",
};
const competencies = [
  { id: 1, name: "Compreender e aplicar conceitos matemáticos" },
  { id: 2, name: "Resolver problemas com rigor" },
  { id: 3, name: "Interpretar e analisar resultados" },
];
const schoolYear: StudyPlanSchoolYear = {
  id: 5,
  name: "12.º ano",
  level: "Secundário",
  subjects: [
    {
      id: 10,
      name: "Matemática A",
      topics: [
        {
          id: 100,
          name: "Funções",
          description: null,
          subtopics: [
            {
              id: 1000,
              name: "Limites",
              description: null,
              learningObjectives: [],
            },
          ],
        },
      ],
    },
  ],
};
const planInput: CreateStudyPlanInput = {
  title: "Preparação para exame",
  goal: "Consolidar os conhecimentos curriculares.",
  subjectId: 10,
  purpose: "exam_preparation",
  durationType: "4_weeks",
  durationWeeks: 4,
  startDate: "2027-01-01",
  endDate: "2027-01-28",
  audienceType: "class",
  audienceLabel: "12.º A",
  observations: "",
  weekObservations: ["", "", "", ""],
  studentIds: [],
  topicSelections: [{ topicId: 100, subtopicIds: [1000] }],
  learningObjectiveIds: [],
  competencyIds: [1],
  libraryResourceIds: [],
  sessions: [
    {
      topicId: 100,
      subtopicId: 1000,
      title: "Rever limites",
      description: "",
      date: "2027-01-01",
      durationMinutes: 45,
    },
  ],
  status: "draft",
  aiGenerated: false,
};
const plan: StudyPlanDetail = {
  id: 8,
  title: planInput.title,
  goal: planInput.goal,
  purpose: planInput.purpose,
  status: "draft",
  type: "weekly",
  durationWeeks: 4,
  startDate: planInput.startDate,
  endDate: planInput.endDate,
  aiGenerated: false,
  audienceType: "class",
  audienceLabel: "12.º A",
  subjectId: 10,
  subject: "Matemática A",
  schoolYearId: 5,
  schoolYear: "12.º ano",
  schoolYearLevel: "Secundário",
  topics: [{ id: 100, name: "Funções" }],
  sessionCount: 1,
  assignedStudentCount: 0,
  progressPercent: 0,
  createdAt: "2027-01-01T00:00:00.000Z",
  sessions: [
    {
      ...planInput.sessions[0],
      id: 11,
      topic: "Funções",
      subtopic: "Limites",
      status: "planned",
    },
  ],
  students: [],
  observations: "",
  weekObservations: ["", "", "", ""],
  learningObjectives: [],
  competencies: competencies.slice(0, 1),
  resources: [],
};

function createApp() {
  const users = new Map([
    [teacher.id, teacher],
    [student.id, student],
  ]);
  const auth: AuthRepository = {
    findByEmail: async () => null,
    findById: async (id) => users.get(id) ?? null,
    createStudent: async () => null,
  };
  const sources: SourceRepository = {
    list: async (): Promise<EducationalSource[]> => [],
    findById: async () => null,
  };
  const curriculumReview: CurriculumReviewRepository = {
    list: async () => ({
      items: [],
      page: 1,
      pageSize: 10,
      total: 0,
      totalContents: 0,
      stats: {
        total: 0,
        pending: 0,
        validated: 0,
        adjustmentsRequired: 0,
        rejected: 0,
        lastReviewedAt: null,
      },
    }),
    updateContent: async () => false,
    updateExercise: async () => false,
    updateQuestion: async () => false,
    decide: async () => undefined,
  };
  const studentProfiles: StudentProfileRepository = {
    listSchoolYears: async () => [],
    findByUserId: async () => null,
    save: async () => null,
  };
  const studentLearning: StudentLearningRepository = {
    listPublishedContents: async () => [],
    findPublishedExercise: async () => null,
    submitAttempt: async () => null,
    listProgress: async () => [],
    listAttempts: async () => [],
  };
  let createCalls = 0;
  let receivedInput: CreateStudyPlanInput | undefined;
  let updateCalls = 0;
  let receivedUpdateInput: UpdateStudyPlanInput | undefined;
  const repository: StudyPlanRepository = {
    listCurriculum: async () => [schoolYear],
    listCompetencies: async () => competencies,
    listStudents: async () => [],
    listPlans: async () => [plan],
    findById: async () => plan,
    create: async (_teacherId, input) => {
      createCalls += 1;
      receivedInput = input;
      return plan;
    },
    update: async (_teacherId, _id, input): Promise<StudyPlanUpdateResult> => {
      updateCalls += 1;
      receivedUpdateInput = input;
      return {
        kind: "updated",
        plan: { ...plan, title: input.title },
      };
    },
  };
  const app = buildApp({
    sources,
    auth,
    curriculumReview,
    studentProfiles,
    studentLearning,
    studyPlans: repository,
    jwtSecret: "test-secret-with-more-than-thirty-two-characters",
  });
  return {
    app,
    getCreateCalls: () => createCalls,
    getReceivedInput: () => receivedInput,
    getUpdateCalls: () => updateCalls,
    getReceivedUpdateInput: () => receivedUpdateInput,
  };
}

test("o catálogo e os planos de estudo exigem um professor ativo", async (t) => {
  const { app } = createApp();
  await app.ready();
  t.after(async () => app.close());
  const teacherToken = app.jwt.sign({ sub: String(teacher.id) });
  const studentToken = app.jwt.sign({ sub: String(student.id) });

  const catalogResponse = await app.inject({
    method: "GET",
    url: "/api/teacher/study-plans/catalog",
    headers: { authorization: `Bearer ${teacherToken}` },
  });
  const competenciesResponse = await app.inject({
    method: "GET",
    url: "/api/teacher/study-plans/competencies",
    headers: { authorization: `Bearer ${teacherToken}` },
  });
  const forbiddenResponse = await app.inject({
    method: "GET",
    url: "/api/teacher/study-plans",
    headers: { authorization: `Bearer ${studentToken}` },
  });

  assert.equal(catalogResponse.statusCode, 200);
  assert.deepEqual(catalogResponse.json().data, [schoolYear]);
  assert.equal(competenciesResponse.statusCode, 200);
  assert.deepEqual(competenciesResponse.json().data, competencies);
  assert.equal(forbiddenResponse.statusCode, 403);
});

test("cria o plano apenas quando as referências curriculares são válidas", async (t) => {
  const { app, getCreateCalls, getReceivedInput } = createApp();
  await app.ready();
  t.after(async () => app.close());
  const token = app.jwt.sign({ sub: String(teacher.id) });
  const headers = {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  };

  const invalidResponse = await app.inject({
    method: "POST",
    url: "/api/teacher/study-plans",
    headers,
    payload: {
      ...planInput,
      topicSelections: [{ topicId: 100, subtopicIds: [9999] }],
    },
  });
  assert.equal(invalidResponse.statusCode, 400);
  assert.equal(getCreateCalls(), 0);

  const invalidObjectiveResponse = await app.inject({
    method: "POST",
    url: "/api/teacher/study-plans",
    headers,
    payload: {
      ...planInput,
      learningObjectiveIds: [5000],
    },
  });
  assert.equal(invalidObjectiveResponse.statusCode, 400);
  assert.equal(getCreateCalls(), 0);

  const createdResponse = await app.inject({
    method: "POST",
    url: "/api/teacher/study-plans",
    headers,
    payload: planInput,
  });
  assert.equal(createdResponse.statusCode, 201);
  assert.equal(createdResponse.json().data.id, plan.id);
  assert.equal(getCreateCalls(), 1);
  assert.deepEqual(getReceivedInput(), planInput);
});

test("encaminha a edição do plano existente com os IDs das sessões", async (t) => {
  const { app, getUpdateCalls, getReceivedUpdateInput } = createApp();
  await app.ready();
  t.after(async () => app.close());
  const token = app.jwt.sign({ sub: String(teacher.id) });
  const title = "Plano com título corrigido";
  const response = await app.inject({
    method: "PUT",
    url: `/api/teacher/study-plans/${plan.id}`,
    headers: { authorization: `Bearer ${token}` },
    payload: {
      ...planInput,
      title,
      sessions: planInput.sessions.map((session) => ({
        ...session,
        id: plan.sessions[0].id,
      })),
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json().data.title, title);
  assert.equal(getUpdateCalls(), 1);
  assert.equal(getReceivedUpdateInput()?.title, title);
  assert.equal(getReceivedUpdateInput()?.sessions[0].id, plan.sessions[0].id);
});
