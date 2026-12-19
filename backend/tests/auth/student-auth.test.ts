import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../../src/app.js";
import type { AuthRepository, AuthUser } from "../../src/modules/auth/auth.types.js";
import type { CurriculumReviewRepository } from "../../src/modules/curriculum/curriculum-review.types.js";
import type { StudentProfileRepository } from "../../src/modules/student/student-profile.types.js";
import type { StudentLearningRepository } from "../../src/modules/student/student-learning.types.js";

const jwtSecret = "test-secret-with-more-than-thirty-two-characters";

function createTestApp() {
  const users: AuthUser[] = [];
  const authRepository: AuthRepository = {
    findByEmail: async (email) =>
      users.find((user) => user.email === email) ?? null,
    findById: async (id) => users.find((user) => user.id === id) ?? null,
    createStudent: async (student) => {
      if (users.some((user) => user.email === student.email)) {
        return null;
      }

      const user: AuthUser = {
        id: users.length + 1,
        ...student,
        userType: "student",
        status: "active",
      };
      users.push(user);
      return user;
    },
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

  return buildApp({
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
}

test("regista aluno, inicia sessão e devolve dados públicos", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const registration = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      name: "  Ana Silva  ",
      email: "  ANA@example.pt ",
      password: "123456",
      userType: "teacher",
    },
  });

  assert.equal(registration.statusCode, 201);
  assert.deepEqual(registration.json().data.user, {
    id: 1,
    name: "Ana Silva",
    email: "ana@example.pt",
    userType: "student",
  });
  assert.equal("passwordHash" in registration.json().data.user, false);

  const token = registration.json().data.token;
  const profile = await app.inject({
    method: "GET",
    url: "/api/auth/me",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(profile.statusCode, 200);
  assert.equal(profile.json().data.userType, "student");

  const login = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: { email: "ana@example.pt", password: "123456" },
  });
  assert.equal(login.statusCode, 200);
  assert.equal(login.json().data.user.userType, "student");
});

test("impede o registo de um email já utilizado", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      name: "Ana Silva",
      email: "ana@example.pt",
      password: "123456",
    },
  });
  const duplicate = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      name: "Outra Ana",
      email: "ANA@example.pt",
      password: "654321",
    },
  });

  assert.equal(duplicate.statusCode, 409);
  assert.equal(duplicate.json().error.code, "EMAIL_ALREADY_REGISTERED");
});

test("rejeita registos com dados inválidos ou palavra-passe curta", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: {
      name: "Ana Silva",
      email: "ana@example.pt",
      password: "12345",
    },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "INVALID_REGISTRATION_FORMAT");
});
