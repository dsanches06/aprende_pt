import assert from "node:assert/strict";
import test from "node:test";
import { buildApp } from "../src/app.js";

test("GET /health reports that the API is available", async (t) => {
  const app = buildApp();
  t.after(async () => app.close());

  const response = await app.inject({ method: "GET", url: "/health" });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.json(), { status: "ok" });
});

test("GET /api/v1/sources lists only the approved initial sources", async (t) => {
  const app = buildApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/v1/sources",
  });
  const body = response.json();

  assert.equal(response.statusCode, 200);
  assert.deepEqual(
    body.data.map((source: { slug: string }) => source.slug),
    ["dge", "iave", "estudo-autonomo"],
  );
  assert.ok(
    body.data.every(
      (source: { collectionStatus: string }) =>
        source.collectionStatus === "catalog_only",
    ),
  );
});

test("GET /api/v1/sources/:slug returns 404 for an unknown source", async (t) => {
  const app = buildApp();
  t.after(async () => app.close());

  const response = await app.inject({
    method: "GET",
    url: "/api/v1/sources/unknown",
  });

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.json(), {
    error: {
      code: "SOURCE_NOT_FOUND",
      message: "A fonte educativa solicitada não foi encontrada.",
    },
  });
});
