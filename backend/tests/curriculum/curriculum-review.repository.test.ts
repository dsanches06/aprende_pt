import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import {
  createCurriculumReviewRepository,
  CurriculumReviewConflictError,
} from "../../src/modules/curriculum/curriculum-review.repository.js";

type MockQueryResult = {
  rows: Array<{ id: number }>;
  rowCount: number | null;
};

function createTransactionPool(
  contentRowCount: number,
  calls: string[],
): Pool {
  const client = {
    async query(sql: string): Promise<MockQueryResult> {
      calls.push(sql);
      if (sql.includes("UPDATE learning_contents")) {
        return {
          rows: Array.from({ length: contentRowCount }, (_, index) => ({
            id: index + 1,
          })),
          rowCount: contentRowCount,
        };
      }
      return { rows: [], rowCount: null };
    },
    release() {
      calls.push("RELEASE");
    },
  };
  return {
    connect: async () => client,
  } as unknown as Pool;
}

function createLockedUpdatePool(
  contentExists: boolean,
  calls: string[],
): Pool {
  const client = {
    async query(sql: string): Promise<MockQueryResult> {
      calls.push(sql);
      if (sql.includes("SELECT id")) {
        return {
          rows: contentExists ? [{ id: 21 }] : [],
          rowCount: contentExists ? 1 : 0,
        };
      }
      if (sql.includes("UPDATE exercises")) {
        return { rows: [{ id: 34 }], rowCount: 1 };
      }
      return { rows: [], rowCount: null };
    },
    release() {
      calls.push("RELEASE");
    },
  };
  return {
    connect: async () => client,
  } as unknown as Pool;
}

function createAssessmentPool(
  questionExists: boolean,
  calls: string[],
): Pool {
  const client = {
    async query(sql: string): Promise<MockQueryResult> {
      calls.push(sql);
      if (sql.includes("SELECT lc.id")) {
        return {
          rows: questionExists ? [{ id: 21 }] : [],
          rowCount: questionExists ? 1 : 0,
        };
      }
      if (sql.includes("INSERT INTO curriculum_question_reviews")) {
        return {
          rows: [{
            id: 501,
            status: "validated",
            observations: "Tudo correto.",
            reviewed_at: new Date("2026-12-19T16:45:00.000Z"),
          }],
          rowCount: 1,
        } as unknown as MockQueryResult;
      }
      return { rows: [], rowCount: null };
    },
    release() {
      calls.push("RELEASE");
    },
  };
  return {
    connect: async () => client,
  } as unknown as Pool;
}

test("lista a página pedida e devolve a contagem total da fila", async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const pool = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (sql.includes("COUNT(*)::int AS total")) {
        return {
          rows: [{
            total: 23,
            pending: 10,
            validated: 8,
            adjustmentsRequired: 3,
            rejected: 2,
            filtered_total: 5,
            total_contents: 9,
            last_reviewed_at: new Date("2026-12-19T16:45:00.000Z"),
          }],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;
  const repository = createCurriculumReviewRepository(pool);

  const result = await repository.list({
    page: 3,
    pageSize: 10,
    status: "all",
    search: "complex",
  });

  assert.deepEqual(result, {
    items: [],
    total: 5,
    totalContents: 9,
    page: 3,
    pageSize: 10,
    stats: {
      total: 23,
      pending: 10,
      validated: 8,
      adjustmentsRequired: 3,
      rejected: 2,
      lastReviewedAt: "2026-12-19T16:45:00.000Z",
    },
  });
  assert.match(calls[1]?.sql ?? "", /LIMIT \$1 OFFSET \$2/);
  assert.match(calls[1]?.sql ?? "", /ILIKE \$4/);
  assert.deepEqual(calls[1]?.values, [10, 20, "all", "%complex%"]);
});

test("guarda a avaliação numa transação enquanto bloqueia o conteúdo", async () => {
  const calls: string[] = [];
  const repository = createCurriculumReviewRepository(
    createAssessmentPool(true, calls),
  );

  const result = await repository.saveAssessment(
    21,
    12,
    "validated",
    "Tudo correto.",
  );

  assert.deepEqual(result, {
    id: 501,
    status: "validated",
    observations: "Tudo correto.",
    reviewedAt: "2026-12-19T16:45:00.000Z",
  });
  assert.equal(calls[0], "BEGIN");
  assert.match(calls[1] ?? "", /FOR UPDATE OF lc/);
  assert.match(calls[2] ?? "", /INSERT INTO curriculum_question_reviews/);
  assert.equal(calls[3], "COMMIT");
  assert.equal(calls[4], "RELEASE");
});

test("não regista avaliação para pergunta fora da fila", async () => {
  const calls: string[] = [];
  const repository = createCurriculumReviewRepository(
    createAssessmentPool(false, calls),
  );

  const result = await repository.saveAssessment(
    21,
    12,
    "rejected",
    null,
  );

  assert.equal(result, null);
  assert.equal(calls.some((call) => call.includes("INSERT INTO")), false);
  assert.equal(calls.at(-2), "ROLLBACK");
  assert.equal(calls.at(-1), "RELEASE");
});

test("decisão em lote reverte a transação quando um rascunho já foi revisto", async () => {
  const calls: string[] = [];
  const repository = createCurriculumReviewRepository(
    createTransactionPool(1, calls),
  );

  await assert.rejects(
    repository.decide([1, 2], "approve"),
    CurriculumReviewConflictError,
  );
  assert.equal(calls.some((call) => call === "COMMIT"), false);
  assert.equal(calls.some((call) => call === "ROLLBACK"), true);
  assert.equal(calls.some((call) => call.includes("UPDATE exercises")), false);
  assert.equal(calls.at(-1), "RELEASE");
});

test("decisão em lote publica conteúdos e exercícios na mesma transação", async () => {
  const calls: string[] = [];
  const repository = createCurriculumReviewRepository(
    createTransactionPool(2, calls),
  );

  await repository.decide([1, 2], "approve");

  assert.equal(calls.some((call) => call.includes("UPDATE exercises")), true);
  assert.equal(calls.some((call) => call === "COMMIT"), true);
  assert.equal(calls.some((call) => call === "ROLLBACK"), false);
  assert.equal(calls.at(-1), "RELEASE");
});

test("edição de exercício bloqueia o conteúdo e só altera rascunhos", async () => {
  const calls: string[] = [];
  const repository = createCurriculumReviewRepository(
    createLockedUpdatePool(true, calls),
  );

  const updated = await repository.updateExercise(21, 34, {
    title: "Exercício revisto",
    instructions: "Apresenta os cálculos.",
    difficulty: "medium",
  });

  assert.equal(updated, true);
  assert.equal(calls[0], "BEGIN");
  assert.match(calls[1] ?? "", /FOR UPDATE/);
  assert.match(calls[2] ?? "", /e\.status = 'draft'/);
  assert.equal(calls[3], "COMMIT");
  assert.equal(calls[4], "RELEASE");
});

test("não edita o exercício quando o conteúdo já saiu da fila de revisão", async () => {
  const calls: string[] = [];
  const repository = createCurriculumReviewRepository(
    createLockedUpdatePool(false, calls),
  );

  const updated = await repository.updateExercise(21, 34, {
    title: "Exercício revisto",
    instructions: "Apresenta os cálculos.",
    difficulty: "medium",
  });

  assert.equal(updated, false);
  assert.equal(calls.some((call) => call.includes("UPDATE exercises")), false);
  assert.equal(calls.at(-2), "ROLLBACK");
  assert.equal(calls.at(-1), "RELEASE");
});
