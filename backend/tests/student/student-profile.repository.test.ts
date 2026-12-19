import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import { createStudentProfileRepository } from "../../src/modules/student/student-profile.repository.js";

const profileRow = {
  user_id: 7,
  school_year_id: 12,
  school_year_name: "12.º ano",
  school_year_level: "Ensino secundário",
  academic_goal: "Preparar Matemática A",
  learning_preferences: { preferredFormat: "text" },
};

test("consulta e guarda o perfil usando o utilizador do JWT", async () => {
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const pool = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (sql.includes("FROM school_years") && !sql.includes("WITH saved")) {
        return {
          rows: [{ id: 12, name: "12.º ano", level: "Ensino secundário" }],
          rowCount: 1,
        };
      }
      return { rows: [profileRow], rowCount: 1 };
    },
  } as unknown as Pool;
  const repository = createStudentProfileRepository(pool);

  assert.deepEqual(await repository.listSchoolYears(), [
    { id: 12, name: "12.º ano", level: "Ensino secundário" },
  ]);
  assert.deepEqual(await repository.findByUserId(7), {
    userId: 7,
    schoolYear: {
      id: 12,
      name: "12.º ano",
      level: "Ensino secundário",
    },
    academicGoal: "Preparar Matemática A",
    learningPreferences: { preferredFormat: "text" },
  });

  const saved = await repository.save(7, {
    schoolYearId: 12,
    academicGoal: "Preparar Matemática A",
    learningPreferences: { preferredFormat: "text" },
  });
  assert.equal(saved?.userId, 7);
  assert.match(calls[2]?.sql ?? "", /ON CONFLICT \(user_id\) DO UPDATE/);
  assert.deepEqual(calls[2]?.values, [
    7,
    12,
    "Preparar Matemática A",
    JSON.stringify({ preferredFormat: "text" }),
  ]);
});

test("devolve null quando o ano escolar não existe", async () => {
  const pool = {
    async query() {
      return { rows: [], rowCount: 0 };
    },
  } as unknown as Pool;
  const repository = createStudentProfileRepository(pool);

  const profile = await repository.save(7, {
    schoolYearId: 999,
    academicGoal: null,
    learningPreferences: null,
  });

  assert.equal(profile, null);
});
