import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import { executeSeed } from "../../src/modules/auth/seed-runner.js";

type MockQuery = {
  sql: string;
  values?: unknown[];
};

function createPool(
  calls: MockQuery[],
  failOnSeed = false,
): Pool {
  const seedSql = "BEGIN; INSERT INTO users ...; COMMIT;";
  const client = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (failOnSeed && sql === seedSql) {
        throw new Error("seed failed");
      }
      return { rows: [], rowCount: 1 };
    },
    release() {
      calls.push({ sql: "RELEASE" });
    },
  };
  return {
    connect: async () => client,
  } as unknown as Pool;
}

test("executa o seed na mesma sessão e limpa o hash depois", async () => {
  const calls: MockQuery[] = [];
  const seedSql = "BEGIN; INSERT INTO users ...; COMMIT;";

  await executeSeed(createPool(calls), "$2b$12$hash", seedSql);

  assert.deepEqual(calls, [
    {
      sql: "SELECT set_config('app.teacher_password_hash', $1, false)",
      values: ["$2b$12$hash"],
    },
    { sql: seedSql, values: undefined },
    { sql: "RESET app.teacher_password_hash", values: undefined },
    { sql: "RELEASE" },
  ]);
});

test("reverte o seed e limpa o hash quando a execução falha", async () => {
  const calls: MockQuery[] = [];
  const seedSql = "BEGIN; INSERT INTO users ...; COMMIT;";

  await assert.rejects(
    executeSeed(createPool(calls, true), "$2b$12$hash", seedSql),
    /seed failed/,
  );
  assert.deepEqual(
    calls.map((call) => call.sql),
    [
      "SELECT set_config('app.teacher_password_hash', $1, false)",
      seedSql,
      "ROLLBACK",
      "RESET app.teacher_password_hash",
      "RELEASE",
    ],
  );
});
