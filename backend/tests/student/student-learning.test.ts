import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../../src/app.js";
import type { AuthRepository, AuthUser } from "../../src/modules/auth/auth.types.js";
import type { CurriculumReviewRepository } from "../../src/modules/curriculum/curriculum-review.types.js";
import type { StudentLearningRepository } from "../../src/modules/student/student-learning.types.js";
import type { StudentProfileRepository } from "../../src/modules/student/student-profile.types.js";

const jwtSecret = "test-secret-with-more-than-thirty-two-characters";
const student: AuthUser = {
  id: 21,
  name: "Aluno Exemplo",
  email: "aluno@example.pt",
  passwordHash: "bcrypt-hash",
  userType: "student",
  status: "active",
};
const teacher: AuthUser = {
  ...student,
  id: 22,
  email: "professor@example.pt",
  userType: "teacher",
};
const profile = {
  userId: student.id,
  schoolYear: {
    id: 12,
    name: "12.º ano",
    level: "Ensino secundário",
  },
  academicGoal: "Preparar Matemática A",
  learningPreferences: null,
};
const content = {
  id: 31,
  title: "Probabilidade",
  explanation: "Explicação publicada.",
  examples: ["Exemplo."],
  learningObjectives: ["Calcular probabilidades."],
  difficulty: "medium" as const,
  subject: "Matemática A",
  topic: "Probabilidades",
  subtopic: "Distribuição binomial",
  exercises: [{ id: 41, title: "Exercício de probabilidade", difficulty: "medium" as const }],
};
const exercise = {
  id: 41,
  title: "Exercício de probabilidade",
  instructions: "Resolve as perguntas.",
  difficulty: "medium" as const,
  questions: [
    {
      id: 51,
      prompt: "Qual é a probabilidade?",
      type: "multiple_choice" as const,
      options: ["1/2", "1/3"],
      score: 2,
    },
  ],
};
const progress = [
  {
    subject: "Matemática A",
    topic: "Probabilidades",
    subtopic: "Distribuição binomial",
    completionPercentage: 50,
    masteryLevel: "in_progress" as const,
    lastActivityAt: "2026-12-19T04:30:00.000Z",
  },
];
const attempts = [
  {
    assessmentId: 61,
    exerciseId: 41,
    attempt: 1,
    status: "completed" as const,
    score: 2,
    maxScore: 2,
    startedAt: "2026-12-19T04:20:00.000Z",
    completedAt: "2026-12-19T04:21:00.000Z",
    answers: [
      {
        questionId: 51,
        answer: "1/2",
        correct: true,
        scoreAwarded: 2,
        feedback: "Resposta correta.",
        answeredAt: "2026-12-19T04:21:00.000Z",
      },
    ],
  },
];

async function createTestApp(hasProfile = true) {
  let submitted:
    | {
        userId: number;
        schoolYearId: number;
        exerciseId: number;
        answers: Array<{ questionId: number; answer: string | boolean }>;
      }
    | undefined;
  let progressQuery: { userId: number; schoolYearId: number } | undefined;
  let attemptsQuery:
    | { userId: number; schoolYearId: number; exerciseId: number }
    | undefined;
  const authRepository: AuthRepository = {
    findByEmail: async () => null,
    findById: async (id) =>
      [student, teacher].find((user) => user.id === id) ?? null,
    createStudent: async () => null,
  };
  const curriculumReview: CurriculumReviewRepository = {
    list: async () => [],
    updateContent: async () => false,
    updateExercise: async () => false,
    updateQuestion: async () => false,
    decide: async () => undefined,
  };
  const studentProfiles: StudentProfileRepository = {
    listSchoolYears: async () => [],
    findByUserId: async (userId) =>
      hasProfile && userId === student.id ? profile : null,
    save: async () => null,
  };
  const studentLearning: StudentLearningRepository = {
    listPublishedContents: async (schoolYearId) =>
      schoolYearId === profile.schoolYear.id ? [content] : [],
    findPublishedExercise: async (schoolYearId, exerciseId) =>
      schoolYearId === profile.schoolYear.id && exerciseId === exercise.id
        ? exercise
        : null,
    submitAttempt: async (userId, schoolYearId, exerciseId, answers) => {
      submitted = { userId, schoolYearId, exerciseId, answers };
      return {
        assessmentId: 61,
        attempt: 1,
        score: 2,
        maxScore: 2,
        pendingReviewCount: 0,
        answers: [
          {
            questionId: 51,
            correct: true,
            scoreAwarded: 2,
            feedback: "Resposta correta.",
          },
        ],
      };
    },
    listProgress: async (userId, schoolYearId) => {
      progressQuery = { userId, schoolYearId };
      return progress;
    },
    listAttempts: async (userId, schoolYearId, exerciseId) => {
      attemptsQuery = { userId, schoolYearId, exerciseId };
      return attempts;
    },
  };
  const app = buildApp({
    sources: {
      list: async () => [],
      findById: async () => null,
    },
    auth: authRepository,
    curriculumReview,
    studentProfiles,
    studentLearning,
    jwtSecret,
  });
  await app.ready();

  return {
    app,
    studentToken: app.jwt.sign({ sub: String(student.id) }),
    teacherToken: app.jwt.sign({ sub: String(teacher.id) }),
    getSubmitted: () => submitted,
    getProgressQuery: () => progressQuery,
    getAttemptsQuery: () => attemptsQuery,
  };
}

test("aluno consulta conteúdos e exercícios publicados sem respostas corretas", async (t) => {
  const { app, studentToken } = await createTestApp();
  t.after(async () => app.close());

  const contents = await app.inject({
    method: "GET",
    url: "/api/student/contents",
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(contents.statusCode, 200);
  assert.deepEqual(contents.json().data, [content]);

  const exerciseResponse = await app.inject({
    method: "GET",
    url: "/api/student/exercises/41",
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(exerciseResponse.statusCode, 200);
  assert.deepEqual(exerciseResponse.json().data, exercise);
  assert.equal(JSON.stringify(exerciseResponse.json()).includes("correctAnswer"), false);
  assert.equal(JSON.stringify(exerciseResponse.json()).includes("explanationAnswer"), false);
});

test("submete respostas associadas ao aluno autenticado e ao ano do seu perfil", async (t) => {
  const { app, studentToken, getSubmitted } = await createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "POST",
    url: "/api/student/exercises/41/attempts",
    headers: { authorization: `Bearer ${studentToken}` },
    payload: {
      userId: 999,
      answers: [{ questionId: 51, answer: "1/2" }],
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json().data.score, 2);
  assert.deepEqual(getSubmitted(), {
    userId: student.id,
    schoolYearId: profile.schoolYear.id,
    exerciseId: exercise.id,
    answers: [{ questionId: 51, answer: "1/2" }],
  });
});

test("consulta o progresso do aluno autenticado", async (t) => {
  const { app, studentToken, getProgressQuery } = await createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/student/progress",
    headers: { authorization: `Bearer ${studentToken}` },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json().data, progress);
  assert.deepEqual(getProgressQuery(), {
    userId: student.id,
    schoolYearId: profile.schoolYear.id,
  });
});

test("consulta apenas as tentativas do aluno e não expõe respostas corretas", async (t) => {
  const { app, studentToken, getAttemptsQuery } = await createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/student/exercises/41/attempts?userId=999",
    headers: { authorization: `Bearer ${studentToken}` },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json().data, attempts);
  assert.deepEqual(getAttemptsQuery(), {
    userId: student.id,
    schoolYearId: profile.schoolYear.id,
    exerciseId: exercise.id,
  });
  assert.equal(JSON.stringify(response.json()).includes("correctAnswer"), false);
});

test("exige perfil escolar e impede acesso docente ao conteúdo de aluno", async (t) => {
  const { app: noProfileApp, studentToken } = await createTestApp(false);
  t.after(async () => noProfileApp.close());
  const noProfile = await noProfileApp.inject({
    method: "GET",
    url: "/api/student/contents",
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(noProfile.statusCode, 409);
  assert.equal(noProfile.json().error.code, "STUDENT_PROFILE_REQUIRED");

  const { app, teacherToken } = await createTestApp();
  t.after(async () => app.close());
  const forbidden = await app.inject({
    method: "GET",
    url: "/api/student/contents",
    headers: { authorization: `Bearer ${teacherToken}` },
  });
  assert.equal(forbidden.statusCode, 403);
});

test("rejeita respostas duplicadas ou inválidas", async (t) => {
  const { app, studentToken, getSubmitted } = await createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "POST",
    url: "/api/student/exercises/41/attempts",
    headers: { authorization: `Bearer ${studentToken}` },
    payload: {
      answers: [
        { questionId: 51, answer: "1/2" },
        { questionId: 51, answer: "1/3" },
      ],
    },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(getSubmitted(), undefined);

  const emptyAnswer = await app.inject({
    method: "POST",
    url: "/api/student/exercises/41/attempts",
    headers: { authorization: `Bearer ${studentToken}` },
    payload: { answers: [{ questionId: 51, answer: "   " }] },
  });
  assert.equal(emptyAnswer.statusCode, 400);
  assert.equal(getSubmitted(), undefined);
});
