import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../src/app.js";
import type {
  EducationalSource,
  SourceRepository,
} from "../src/modules/sources/source.types.js";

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
    name: "Instituto de Avaliação Educativa (IAVE)",
    url: "https://iave.pt/provas-e-exames/arquivo/",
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

function createTestRepository(
  entries: EducationalSource[] = sources,
): SourceRepository {
  return {
    list: async () => entries,
    findById: async (id) => entries.find((source) => source.id === id) ?? null,
  };
}

test("GET /health reports that the API is available", async (t) => {
  const app = buildApp({ sources: createTestRepository() });
  t.after(async () => app.close());

  const response = await app.inject({ method: "GET", url: "/health" });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
});

test("GET /api/sources returns sources from the repository", async (t) => {
  const app = buildApp({ sources: createTestRepository() });
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/sources",
  });
  const body = response.json();

  assert.equal(response.statusCode, 200);
  assert.deepEqual(body.data, sources);
});

test("GET /api/sources/:id returns a source by database ID", async (t) => {
  const app = buildApp({ sources: createTestRepository() });
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/sources/2",
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { data: sources[1] });
});

test("GET /api/sources/:id returns 404 for an unknown source", async (t) => {
  const app = buildApp({ sources: createTestRepository() });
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

test("GET /api/sources/:id rejects invalid IDs", async (t) => {
  const app = buildApp({ sources: createTestRepository() });
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/sources/unknown",
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.json().error.code, "INVALID_SOURCE_ID");
});
