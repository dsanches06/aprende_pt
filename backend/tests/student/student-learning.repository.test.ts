import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import { createStudentLearningRepository } from "../../src/modules/student/student-learning.repository.js";
import { InvalidStudentSubmissionError } from "../../src/modules/student/student-learning.types.js";

const publicExerciseRows = [
  {
    exerciseId: 41,
    title: "Probabilidade",
    instructions: "Resolve.",
    difficulty: "medium",
    id: 51,
    prompt: "Escolhe a resposta.",
    type: "multiple_choice",
    options: ["A", "B"],
    score: "2.00",
  },
];

const gradingQuestions = [
  {
    id: 51,
    type: "multiple_choice",
    options: ["A", "B"],
    correct_answer: "A",
    score: "2.00",
  },
  {
    id: 52,
    type: "true_false",
    options: null,
    correct_answer: false,
    score: "1.00",
  },
  {
    id: 53,
    type: "free_response",
    options: null,
    correct_answer: "5",
    score: "2.00",
  },
];

test("lista apenas conteúdos publicados do ano escolar indicado", async () => {
  let query = "";
  let values: unknown[] | undefined;
  const contents = [
    {
      id: 31,
      title: "Probabilidade",
      explanation: "Explicação.",
      examples: ["Exemplo."],
      learningObjectives: ["Calcular probabilidades."],
      difficulty: "medium",
      subject: "Matemática A",
      topic: "Probabilidades",
      subtopic: "Distribuição binomial",
      exercises: [],
    },
  ];
  const pool = {
    async query(sql: string, parameters?: unknown[]) {
      query = sql;
      values = parameters;
      return { rows: contents, rowCount: contents.length };
    },
  } as unknown as Pool;
  const repository = createStudentLearningRepository(pool);

  assert.deepEqual(await repository.listPublishedContents(12), contents);
  assert.deepEqual(values, [12]);
  assert.match(query, /lc\.status = 'published'/);
  assert.match(query, /e\.status = 'published'/);
});

test("devolve exercício sem selecionar respostas ou explicações corretas", async () => {
  let query = "";
  const pool = {
    async query(sql: string) {
      query = sql;
      return { rows: publicExerciseRows, rowCount: publicExerciseRows.length };
    },
  } as unknown as Pool;
  const repository = createStudentLearningRepository(pool);

  const exercise = await repository.findPublishedExercise(12, 41);

  assert.deepEqual(exercise, {
    id: 41,
    title: "Probabilidade",
    instructions: "Resolve.",
    difficulty: "medium",
    questions: [
      {
        id: 51,
        prompt: "Escolhe a resposta.",
        type: "multiple_choice",
        options: ["A", "B"],
        score: 2,
      },
    ],
  });
  assert.equal(query.includes("correct_answer"), false);
  assert.equal(query.includes("explanation_answer"), false);
});

test("guarda tentativa, corrige respostas objetivas e deixa resposta aberta sem classificação", async () => {
  const statements: Array<{ sql: string; values?: unknown[] }> = [];
  let released = false;
  const client = {
    async query(sql: string, values?: unknown[]) {
      statements.push({ sql, values });
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("FOR UPDATE OF e")) {
        return { rows: [{ id: 41, subtopic_id: 7 }], rowCount: 1 };
      }
      if (sql.includes("FROM questions")) {
        return { rows: gradingQuestions, rowCount: gradingQuestions.length };
      }
      if (sql.includes("INSERT INTO assessments")) {
        return { rows: [{ id: 91, attempt: 2 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {
      released = true;
    },
  };
  const pool = {
    async query() {
      return { rows: [], rowCount: 0 };
    },
    async connect() {
      return client;
    },
  } as unknown as Pool;
  const repository = createStudentLearningRepository(pool);

  const result = await repository.submitAttempt(21, 12, 41, [
    { questionId: 51, answer: "A" },
    { questionId: 52, answer: true },
    { questionId: 53, answer: "5" },
  ]);

  assert.deepEqual(result, {
    assessmentId: 91,
    attempt: 2,
    score: 2,
    maxScore: 5,
    pendingReviewCount: 1,
    answers: [
      {
        questionId: 51,
        correct: true,
        scoreAwarded: 2,
        feedback: "Resposta correta.",
      },
      {
        questionId: 52,
        correct: false,
        scoreAwarded: 0,
        feedback: "Resposta incorreta.",
      },
      {
        questionId: 53,
        correct: null,
        scoreAwarded: 0,
        feedback: "Resposta aberta guardada; precisa de avaliação.",
      },
    ],
  });
  assert.equal(result?.pendingReviewCount, 1);
  assert.equal(
    statements.some((statement) =>
      statement.sql.includes("INSERT INTO learning_progress"),
    ),
    true,
  );
  assert.equal(statements.at(-1)?.sql, "COMMIT");
  assert.equal(released, true);
});

test("reverte a tentativa se faltarem respostas", async () => {
  const statements: string[] = [];
  const client = {
    async query(sql: string) {
      statements.push(sql);
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("FOR UPDATE OF e")) {
        return { rows: [{ id: 41, subtopic_id: 7 }], rowCount: 1 };
      }
      if (sql.includes("FROM questions")) {
        return { rows: gradingQuestions, rowCount: gradingQuestions.length };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const pool = {
    async connect() {
      return client;
    },
  } as unknown as Pool;
  const repository = createStudentLearningRepository(pool);

  await assert.rejects(
    repository.submitAttempt(21, 12, 41, [
      { questionId: 51, answer: "A" },
    ]),
    InvalidStudentSubmissionError,
  );
  assert.ok(statements.includes("ROLLBACK"));
  assert.equal(statements.some((sql) => sql.includes("INSERT INTO assessments")), false);
});
