import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import { createSingleTeacher } from "../../src/modules/auth/teacher-provisioning.repository.js";

test("cria a conta docente única quando ainda não existe", async () => {
  const calls: string[] = [];
  const pool = {
    async query(sql: string) {
      calls.push(sql);
      return sql.includes("SELECT id")
        ? { rows: [], rowCount: 0 }
        : { rows: [{ id: 7 }], rowCount: 1 };
    },
  } as unknown as Pool;

  const userId = await createSingleTeacher(pool, {
    name: "Professora Exemplo",
    email: "professora@example.pt",
    passwordHash: "bcrypt-hash",
  });

  assert.equal(userId, 7);
  assert.equal(calls.length, 2);
  assert.match(calls[1] ?? "", /'teacher', 'active'/);
});

test("não cria nem altera uma segunda conta docente", async () => {
  const calls: string[] = [];
  const pool = {
    async query(sql: string) {
      calls.push(sql);
      return { rows: [{ id: 7 }], rowCount: 1 };
    },
  } as unknown as Pool;

  await assert.rejects(
    createSingleTeacher(pool, {
      name: "Outro professor",
      email: "outro@example.pt",
      passwordHash: "bcrypt-hash",
    }),
    /A única conta teacher já existe/,
  );
  assert.equal(calls.length, 1);
});
