import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../src/app.js";
import type { AuthRepository } from "../src/modules/auth/auth.types.js";
import type { CurriculumReviewRepository } from "../src/modules/curriculum/curriculum-review.types.js";
import type {
  EducationalSource,
  SourceRepository,
} from "../src/modules/sources/source.types.js";
import type { StudentProfileRepository } from "../src/modules/student/student-profile.types.js";
import type { StudentLearningRepository } from "../src/modules/student/student-learning.types.js";

/** Fontes de exemplo usadas para testar as rotas sem uma base real. */
const sources: EducationalSource[] = [
  {
    id: 1,
    name: "Direção-Geral da Educação (DGE)",
    url: "https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario",
    documentVersion: null,
    accessType: "reference_only",
    lastUpdated: null,
  },
  {
    id: 2,
    name: "Instituto de Educação, Qualidade e Avaliação (EduQA)",
    url: "https://eduqa.pt/arquivo-de-provas-e-exames/",
    documentVersion: null,
    accessType: "reference_only",
    lastUpdated: null,
  },
  {
    id: 3,
    name: "Estudo Autónomo",
    url: "https://estudoautonomo.dge.mec.pt/",
    documentVersion: null,
    accessType: "reference_only",
    lastUpdated: null,
  },
];

/** Cria um repositório em memória para os testes HTTP isolados. */
function createTestRepository(
  entries: EducationalSource[] = sources,
): SourceRepository {
  return {
    list: async () => entries,
    findById: async (id) => entries.find((source) => source.id === id) ?? null,
  };
}

const authRepository: AuthRepository = {
  findByEmail: async () => null,
  findById: async () => null,
  createStudent: async () => null,
};

const curriculumReviewRepository: CurriculumReviewRepository = {
  list: async () => [],
  updateContent: async () => false,
  updateExercise: async () => false,
  updateQuestion: async () => false,
  decide: async () => undefined,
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

function createTestApp() {
  return buildApp({
    sources: createTestRepository(),
    auth: authRepository,
    curriculumReview: curriculumReviewRepository,
    studentProfiles: studentProfileRepository,
    studentLearning: studentLearningRepository,
    jwtSecret: "test-secret-with-more-than-thirty-two-characters",
  });
}

/** Confirma que o health check responde sem consultar o repositório. */
test("GET /health indica que a API está disponível", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({ method: "GET", url: "/health" });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
});

/** Confirma que a rota lista os dados fornecidos pelo repositório. */
test("GET /api/sources devolve as fontes do repositório", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/sources",
  });
  const body = response.json();

  assert.equal(response.statusCode, 200);
  assert.deepEqual(body.data, sources);
});

/** Confirma a consulta individual de uma fonte pelo ID. */
test("GET /api/sources/:id devolve a fonte pelo ID", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/sources/2",
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { data: sources[1] });
});

/** Confirma que um ID válido sem correspondência devolve 404. */
test("GET /api/sources/:id devolve 404 para uma fonte inexistente", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/sources/999",
  });

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), {
    error: {
      code: "SOURCE_NOT_FOUND",
      message: "A fonte educativa solicitada não foi encontrada.",
    },
  });
});

/** Confirma que IDs não numéricos são rejeitados com 400. */
test("GET /api/sources/:id rejeita IDs inválidos", async (t) => {
  const app = createTestApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/sources/unknown",
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "INVALID_SOURCE_ID");
});
