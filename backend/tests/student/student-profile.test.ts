import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../../src/app.js";
import type { AuthRepository, AuthUser } from "../../src/modules/auth/auth.types.js";
import type { CurriculumReviewRepository } from "../../src/modules/curriculum/curriculum-review.types.js";
import type {
  SchoolYear,
  StudentProfile,
  StudentProfileRepository,
} from "../../src/modules/student/student-profile.types.js";
import type { StudentLearningRepository } from "../../src/modules/student/student-learning.types.js";

const jwtSecret = "test-secret-with-more-than-thirty-two-characters";
const schoolYears: SchoolYear[] = [
  { id: 12, name: "12.º ano", level: "Ensino secundário" },
  { id: 10, name: "10.º ano", level: "Ensino secundário" },
];
const student: AuthUser = {
  id: 7,
  name: "Aluna Exemplo",
  email: "aluna@example.pt",
  passwordHash: "bcrypt-hash",
  userType: "student",
  status: "active",
};
const teacher: AuthUser = {
  ...student,
  id: 9,
  email: "professor@example.pt",
  userType: "teacher",
};

async function createTestApp() {
  const profiles = new Map<number, StudentProfile>();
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
    listSchoolYears: async () => schoolYears,
    findByUserId: async (userId) => profiles.get(userId) ?? null,
    save: async (userId, input) => {
      const schoolYear = schoolYears.find(
        (year) => year.id === input.schoolYearId,
      );
      if (!schoolYear) {
        return null;
      }

      const profile: StudentProfile = {
        userId,
        schoolYear,
        academicGoal: input.academicGoal,
        learningPreferences: input.learningPreferences,
      };
      profiles.set(userId, profile);
      return profile;
    },
  };
  const studentLearning: StudentLearningRepository = {
    listPublishedContents: async () => [],
    findPublishedExercise: async () => null,
    submitAttempt: async () => null,
    listProgress: async () => [],
    listAttempts: async () => [],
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
  };
}

test("aluno consulta anos escolares e cria o próprio perfil", async (t) => {
  const { app, studentToken } = await createTestApp();
  t.after(async () => app.close());

  const years = await app.inject({
    method: "GET",
    url: "/api/student/school-years",
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(years.statusCode, 200);
  assert.deepEqual(years.json().data, schoolYears);

  const missingProfile = await app.inject({
    method: "GET",
    url: "/api/student/profile",
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(missingProfile.statusCode, 200);
  assert.equal(missingProfile.json().data, null);

  const saved = await app.inject({
    method: "PUT",
    url: "/api/student/profile",
    headers: { authorization: `Bearer ${studentToken}` },
    payload: {
      userId: 99,
      schoolYearId: 12,
      academicGoal: "  Preparar Matemática A  ",
      learningPreferences: { studyPace: "flexible", preferredFormat: "text" },
    },
  });
  assert.equal(saved.statusCode, 200);
  assert.deepEqual(saved.json().data, {
    userId: student.id,
    schoolYear: schoolYears[0],
    academicGoal: "Preparar Matemática A",
    learningPreferences: {
      studyPace: "flexible",
      preferredFormat: "text",
    },
  });

  const profile = await app.inject({
    method: "GET",
    url: "/api/student/profile?userId=99",
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.deepEqual(profile.json().data, saved.json().data);
});

test("rotas do perfil exigem JWT de aluno e rejeitam anos inexistentes", async (t) => {
  const { app, studentToken, teacherToken } = await createTestApp();
  t.after(async () => app.close());

  const unauthorized = await app.inject({
    method: "GET",
    url: "/api/student/profile",
  });
  assert.equal(unauthorized.statusCode, 401);

  const forbidden = await app.inject({
    method: "GET",
    url: "/api/student/profile",
    headers: { authorization: `Bearer ${teacherToken}` },
  });
  assert.equal(forbidden.statusCode, 403);

  const missingYear = await app.inject({
    method: "PUT",
    url: "/api/student/profile",
    headers: { authorization: `Bearer ${studentToken}` },
    payload: { schoolYearId: 999 },
  });
  assert.equal(missingYear.statusCode, 404);
  assert.equal(missingYear.json().error.code, "SCHOOL_YEAR_NOT_FOUND");
});

test("rejeita dados inválidos no perfil do aluno", async (t) => {
  const { app, studentToken } = await createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "PUT",
    url: "/api/student/profile",
    headers: { authorization: `Bearer ${studentToken}` },
    payload: {
      schoolYearId: 12.5,
      academicGoal: "x".repeat(2001),
      learningPreferences: ["not", "an object"],
    },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "INVALID_STUDENT_PROFILE");
});
