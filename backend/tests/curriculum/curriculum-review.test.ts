import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import { buildApp } from "../../src/app.js";
import type { AuthRepository, AuthUser } from "../../src/modules/auth/auth.types.js";
import type { CurriculumContentUpdate } from "../../src/modules/curriculum/curriculum-review.types.js";
import type { CurriculumReviewRepository } from "../../src/modules/curriculum/curriculum-review.types.js";
import { AIProviderError } from "../../src/modules/curriculum/ai/errors.js";
import type { StreamingTextGenerationProvider } from "../../src/modules/curriculum/ai/ai-provider.js";
import type { StudentProfileRepository } from "../../src/modules/student/student-profile.types.js";
import type { StudentLearningRepository } from "../../src/modules/student/student-learning.types.js";

const jwtSecret = "test-secret-with-more-than-thirty-two-characters";
const passwordHash = await bcrypt.hash("correct-password", 4);
const teacher: AuthUser = {
  id: 12,
  name: "Professora Exemplo",
  email: "professora@example.pt",
  passwordHash,
  userType: "teacher",
  status: "active",
};
const student: AuthUser = {
  ...teacher,
  id: 13,
  email: "aluno@example.pt",
  userType: "student",
};
const inactiveTeacher: AuthUser = {
  ...teacher,
  id: 14,
  email: "inativa@example.pt",
  status: "inactive",
};
const users = [teacher, student, inactiveTeacher];
const decisions: Array<{ ids: number[]; decision: "approve" | "reject" }> = [];
const reviewPageQueries: Array<{
  page: number;
  pageSize: number;
  status: "all" | "pending" | "validated" | "adjustments_required" | "rejected";
  search: string;
}> = [];
const assessmentCalls: Array<{
  questionId: number;
  teacherId: number;
  status: "validated" | "adjustments_required" | "rejected";
  observations: string | null;
}> = [];
let questionUpdates = 0;
let exerciseUpdates = 0;
const contentUpdates: Array<{ id: number; content: CurriculumContentUpdate }> = [];

const authRepository: AuthRepository = {
  findByEmail: async (email) =>
    users.find((user) => user.email === email) ?? null,
  findById: async (id) => users.find((user) => user.id === id) ?? null,
  createStudent: async () => null,
};

const reviewRepository: CurriculumReviewRepository = {
  list: async (options) => {
    reviewPageQueries.push(options);
    return {
      items: [],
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
      ...options,
    };
  },
  saveAssessment: async (questionId, teacherId, status, observations) => {
    assessmentCalls.push({ questionId, teacherId, status, observations });
    return {
      id: 501,
      status,
      observations,
      reviewedAt: "2026-12-19T16:45:00.000Z",
    };
  },
  listHistory: async () => [],
  updateContent: async (id, content) => {
    contentUpdates.push({ id, content });
    return true;
  },
  updateExercise: async () => {
    exerciseUpdates += 1;
    return true;
  },
  updateQuestion: async () => {
    questionUpdates += 1;
    return true;
  },
  decide: async (ids, decision) => {
    decisions.push({ ids, decision });
  },
};
const studentProfileRepository: StudentProfileRepository = {
  listSchoolYears: async () => [],
  findByUserId: async () => null,
  save: async () => null,
};
const studentLearningRepository: StudentLearningRepository = {
  listPublishedContents: async () => [],
  findPublishedExercise: async () => null,
  submitAttempt: async () => null,
  listProgress: async () => [],
  listAttempts: async () => [],
};

function createTestApp(aiProviders?: StreamingTextGenerationProvider[]) {
  return buildApp({
    sources: {
      list: async () => [],
      findById: async () => null,
    },
    auth: authRepository,
    curriculumReview: reviewRepository,
    studentProfiles: studentProfileRepository,
    studentLearning: studentLearningRepository,
    curriculumAIProviders: aiProviders,
    jwtSecret,
  });
}

async function login(app: ReturnType<typeof createTestApp>): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: {
      email: teacher.email,
      password: "correct-password",
    },
  });
  assert.equal(response.statusCode, 200);
  return response.json().data.token as string;
}

test("chat docente transmite a resposta e recorre ao Groq se o Gemini falhar", async (t) => {
  const providerCalls: string[] = [];
  const providers: StreamingTextGenerationProvider[] = [
    {
      name: "Gemini",
      model: "gemini-test",
      async streamText(_request, onChunk) {
        providerCalls.push("Gemini");
        await onChunk("resposta parcial");
        throw new AIProviderError(
          "Gemini temporariamente indisponível.",
          new Error("Indisponível."),
          { retryable: true },
        );
      },
    },
    {
      name: "Groq",
      model: "groq-test",
      async streamText(request, onChunk) {
        providerCalls.push("Groq");
        assert.match(request.userPrompt, /2\+2/);
        assert.match(request.userPrompt, /Por que a resposta é 4/);
        await onChunk("Porque 2 + 2 ");
        await onChunk("é igual a 4.");
      },
    },
  ];
  const app = createTestApp(providers);
  t.after(async () => app.close());
  const token = await login(app);

  const response = await app.inject({
    method: "POST",
    url: "/api/teacher/review/questions/42/chat",
    headers: {
      authorization: `Bearer ${token}`,
      origin: "http://localhost:5173",
    },
    payload: {
      question: {
        prompt: "Quanto é 2+2?",
        type: "multiple_choice",
        options: ["3", "4"],
        correctAnswer: "4",
        explanationAnswer: "A soma de 2 com 2 é 4.",
        subject: "Matemática",
        schoolYear: "5.º ano",
        topic: "Números",
        subtopic: "Adição",
      },
      message: "Por que a resposta é 4?",
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(
    response.headers["access-control-allow-origin"],
    "http://localhost:5173",
  );
  assert.match(response.body, /event: chunk\ndata: \{"text":"resposta parcial"\}/);
  assert.match(response.body, /event: reset\ndata: \{\}/);
  assert.match(response.body, /event: chunk\ndata: \{"text":"Porque 2 \+ 2 "\}/);
  assert.match(response.body, /event: chunk\ndata: \{"text":"é igual a 4\."\}/);
  assert.match(response.body, /event: done\ndata: \{\}/);
  assert.deepEqual(providerCalls, ["Gemini", "Groq"]);

  const invalidRequest = await app.inject({
    method: "POST",
    url: "/api/teacher/review/questions/42/chat",
    headers: { authorization: `Bearer ${token}` },
    payload: { question: null, message: "" },
  });
  assert.equal(invalidRequest.statusCode, 400);
});

test("chat docente devolve erro claro quando não há fornecedores configurados", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);

  const response = await app.inject({
    method: "POST",
    url: "/api/teacher/review/questions/42/chat",
    headers: { authorization: `Bearer ${token}` },
    payload: {},
  });

  assert.equal(response.statusCode, 503);
  assert.equal(
    response.json().error.code,
    "TEACHER_AI_CHAT_UNAVAILABLE",
  );
});

test("login docente devolve JWT sem expor o hash da palavra-passe", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: {
      email: "  PROFESSORA@example.pt ",
      password: "correct-password",
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json().data.user.userType, "teacher");
  assert.equal(typeof response.json().data.token, "string");
  assert.equal(JSON.stringify(response.json()).includes("passwordHash"), false);
});

test("login de aluno devolve uma sessão com o tipo student", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "POST",
    url: "/api/auth/login",
    payload: {
      email: student.email,
      password: "correct-password",
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.json().data.user.userType, "student");
});

test("JWT de estudante ou conta inativa não autoriza a fila docente", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  await app.ready();

  const studentToken = app.jwt.sign({ sub: String(student.id) });
  const studentResponse = await app.inject({
    method: "GET",
    url: "/api/teacher/review-queue",
    headers: { authorization: `Bearer ${studentToken}` },
  });
  assert.equal(studentResponse.statusCode, 403);

  const inactiveToken = app.jwt.sign({ sub: String(inactiveTeacher.id) });
  const inactiveResponse = await app.inject({
    method: "GET",
    url: "/api/teacher/review-queue",
    headers: { authorization: `Bearer ${inactiveToken}` },
  });
  assert.equal(inactiveResponse.statusCode, 401);
});

test("fila de revisão exige JWT e papel docente ativo", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const unauthorized = await app.inject({
    method: "GET",
    url: "/api/teacher/review-queue",
  });
  assert.equal(unauthorized.statusCode, 401);

  const token = await login(app);
  const authorized = await app.inject({
    method: "GET",
    url: "/api/teacher/review-queue?page=2&pageSize=7&status=validated&search=complex",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(authorized.statusCode, 200);
  assert.deepEqual(authorized.json(), {
    data: {
      items: [],
      total: 0,
      totalContents: 0,
      page: 2,
      pageSize: 7,
      status: "validated",
      search: "complex",
      stats: {
        total: 0,
        pending: 0,
        validated: 0,
        adjustmentsRequired: 0,
        rejected: 0,
        lastReviewedAt: null,
      },
    },
  });
  assert.deepEqual(reviewPageQueries.at(-1), {
    page: 2,
    pageSize: 7,
    status: "validated",
    search: "complex",
  });

  const defaults = await app.inject({
    method: "GET",
    url: "/api/teacher/review-queue",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.deepEqual(reviewPageQueries.at(-1), {
    page: 1,
    pageSize: 10,
    status: "all",
    search: "",
  });
  assert.deepEqual(defaults.json().data, {
    items: [],
    total: 0,
    totalContents: 0,
    page: 1,
    pageSize: 10,
    status: "all",
    search: "",
    stats: {
      total: 0,
      pending: 0,
      validated: 0,
      adjustmentsRequired: 0,
      rejected: 0,
      lastReviewedAt: null,
    },
  });
});

test("fila de revisão rejeita parâmetros de paginação inválidos", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);

  for (const query of [
    "page=0",
    "pageSize=101",
    "page=abc",
    "status=unknown",
    `search=${"x".repeat(121)}`,
  ]) {
    const response = await app.inject({
      method: "GET",
      url: `/api/teacher/review-queue?${query}`,
      headers: { authorization: `Bearer ${token}` },
    });
    assert.equal(response.statusCode, 400);
    assert.equal(
      response.json().error.code,
      "INVALID_REVIEW_QUEUE_FILTER",
    );
  }
});

test("guarda avaliação por pergunta e devolve o histórico", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);

  const assessmentResponse = await app.inject({
    method: "POST",
    url: "/api/teacher/review/questions/31/assessment",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      status: "adjustments_required",
      observations: "Rever a explicação da resposta.",
    },
  });
  assert.equal(assessmentResponse.statusCode, 200);
  assert.deepEqual(assessmentResponse.json().data, {
    id: 501,
    status: "adjustments_required",
    observations: "Rever a explicação da resposta.",
    reviewedAt: "2026-12-19T16:45:00.000Z",
  });
  assert.deepEqual(assessmentCalls.at(-1), {
    questionId: 31,
    teacherId: teacher.id,
    status: "adjustments_required",
    observations: "Rever a explicação da resposta.",
  });

  const historyResponse = await app.inject({
    method: "GET",
    url: "/api/teacher/review/questions/31/history",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(historyResponse.statusCode, 200);
  assert.deepEqual(historyResponse.json().data, []);
});

test("avaliação por pergunta valida a decisão e o limite das observações", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);

  for (const payload of [
    { status: "pending" },
    { status: "unknown" },
    { status: "validated", observations: "x".repeat(2001) },
  ]) {
    const response = await app.inject({
      method: "POST",
      url: "/api/teacher/review/questions/31/assessment",
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
    assert.equal(response.statusCode, 400);
    assert.equal(
      response.json().error.code,
      "INVALID_QUESTION_ASSESSMENT",
    );
  }
});

test("CORS permite preflight PUT da origem configurada do frontend", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "OPTIONS",
    url: "/api/auth/login",
    headers: {
      origin: "http://localhost:5173",
      "access-control-request-method": "PUT",
    },
  });

  assert.equal(response.statusCode, 204);
  assert.equal(
    response.headers["access-control-allow-origin"],
    "http://localhost:5173",
  );
  assert.ok(
    response.headers["access-control-allow-methods"]
      ?.split(",")
      .map((method) => method.trim())
      .includes("PUT"),
  );
});

test("edição de conteúdo valida os campos e persiste o rascunho", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);
  const updatesBefore = contentUpdates.length;

  const response = await app.inject({
    method: "PATCH",
    url: "/api/teacher/review/21",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      title: "Distribuição de probabilidade",
      explanation: "Explicação revista.",
      examples: ["Exemplo revisto."],
      learningObjectives: ["Calcular valores esperados."],
      difficulty: "medium",
    },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(contentUpdates[updatesBefore], {
    id: 21,
    content: {
      title: "Distribuição de probabilidade",
      explanation: "Explicação revista.",
      examples: ["Exemplo revisto."],
      learningObjectives: ["Calcular valores esperados."],
      difficulty: "medium",
    },
  });

  const invalid = await app.inject({
    method: "PATCH",
    url: "/api/teacher/review/21",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      title: "",
      explanation: "Explicação revista.",
      examples: ["Exemplo revisto."],
      learningObjectives: ["Calcular valores esperados."],
      difficulty: "medium",
    },
  });
  assert.equal(invalid.statusCode, 400);
  assert.equal(contentUpdates.length, updatesBefore + 1);
});

test("edições de perguntas passam pela validação curricular", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);
  const updatesBefore = questionUpdates;

  const response = await app.inject({
    method: "PATCH",
    url: "/api/teacher/review/21/questions/34",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      prompt: "Qual é o resultado?",
      type: "multiple_choice",
      options: ["2,5", " 2,5 "],
      correctAnswer: "2,5",
      explanationAnswer: "O resultado é 2,5.",
      score: 1,
    },
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "INVALID_QUESTION");
  assert.equal(questionUpdates, updatesBefore);
});

test("edição de exercício valida e guarda os seus campos curriculares", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);
  const updatesBefore = exerciseUpdates;

  const response = await app.inject({
    method: "PATCH",
    url: "/api/teacher/review/21/exercises/34",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      title: "Exercício revisto",
      instructions: "Apresenta os cálculos.",
      difficulty: "medium",
    },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(exerciseUpdates, updatesBefore + 1);

  const invalid = await app.inject({
    method: "PATCH",
    url: "/api/teacher/review/21/exercises/34",
    headers: { authorization: `Bearer ${token}` },
    payload: {
      title: "Exercício revisto",
      instructions: "Apresenta os cálculos.",
      difficulty: "very_hard",
    },
  });
  assert.equal(invalid.statusCode, 400);
  assert.equal(exerciseUpdates, updatesBefore + 1);
});

test("decisões em lote validam IDs e encaminham a ação ao repositório", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());
  const token = await login(app);
  const decisionsBefore = decisions.length;

  const response = await app.inject({
    method: "POST",
    url: "/api/teacher/review/decisions",
    headers: { authorization: `Bearer ${token}` },
    payload: { contentIds: [4, 8], decision: "approve" },
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(decisions[decisionsBefore], {
    ids: [4, 8],
    decision: "approve",
  });

  const invalid = await app.inject({
    method: "POST",
    url: "/api/teacher/review/decisions",
    headers: { authorization: `Bearer ${token}` },
    payload: { contentIds: [4, 4], decision: "approve" },
  });
  assert.equal(invalid.statusCode, 400);
});
