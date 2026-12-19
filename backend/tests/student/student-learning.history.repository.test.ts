import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import { createStudentLearningRepository } from "../../src/modules/student/student-learning.repository.js";

test("filtra o progresso e o histórico por aluno, ano e exercício", async () => {
  const timestamp = new Date("2026-12-19T04:30:00.000Z");
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const pool = {
    async query(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      if (sql.includes("FROM learning_progress")) {
        return {
          rows: [
            {
              subject: "Matemática A",
              topic: "Probabilidades",
              subtopic: "Distribuição binomial",
              completionPercentage: "50.00",
              masteryLevel: "in_progress",
              lastActivityAt: timestamp,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes("FROM assessments AS a")) {
        return {
          rows: [
            {
              assessmentId: 61,
              exerciseId: 41,
              attempt: 1,
              status: "completed",
              score: "2.00",
              maxScore: "2.00",
              startedAt: timestamp,
              completedAt: timestamp,
            },
          ],
          rowCount: 1,
        };
      }
      return {
        rows: [
          {
            assessmentId: 61,
            questionId: 51,
            answer: "1/2",
            correct: true,
            scoreAwarded: "2.00",
            feedback: "Resposta correta.",
            answeredAt: timestamp,
          },
        ],
        rowCount: 1,
      };
    },
  } as unknown as Pool;
  const repository = createStudentLearningRepository(pool);

  assert.deepEqual(await repository.listProgress(21, 12), [
    {
      subject: "Matemática A",
      topic: "Probabilidades",
      subtopic: "Distribuição binomial",
      completionPercentage: 50,
      masteryLevel: "in_progress",
      lastActivityAt: timestamp.toISOString(),
    },
  ]);
  assert.deepEqual(await repository.listAttempts(21, 12, 41), [
    {
      assessmentId: 61,
      exerciseId: 41,
      attempt: 1,
      status: "completed",
      score: 2,
      maxScore: 2,
      startedAt: timestamp.toISOString(),
      completedAt: timestamp.toISOString(),
      answers: [
        {
          questionId: 51,
          answer: "1/2",
          correct: true,
          scoreAwarded: 2,
          feedback: "Resposta correta.",
          answeredAt: timestamp.toISOString(),
        },
      ],
    },
  ]);
  assert.deepEqual(calls.map((call) => call.values), [
    [21, 12],
    [21, 12, 41],
    [[61]],
  ]);
  assert.equal(
    calls.some((call) => call.sql.includes("correct_answer")),
    false,
  );
});
