import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import type { JsonGenerationProvider } from "../../src/modules/curriculum/ai/ai-provider.js";
import {
  generateCurriculumForDocument,
  generateMathA12CurriculumReference,
} from "../../src/modules/curriculum/curriculum-generation.repository.js";
import { MATH_A_12_CURRICULUM_REFERENCE } from "../../src/modules/curriculum/math-a-12-reference.js";
import { DGE_CURRICULUM_URL } from "../../src/modules/ingestion/connectors/dge.connector.js";

const generatedDraft = {
  schoolYear: { name: "7.º ano", level: "Ensino básico" },
  subject: "Matemática",
  topics: [
    {
      name: "Números",
      description: "Operações com números.",
      displayOrder: 0,
      subtopics: [
        {
          name: "Frações",
          description: "Representação e operações.",
          displayOrder: 0,
          objectives: [
            {
              code: "MAT7-01",
              description: "Comparar frações.",
              pageNumber: 1,
              displayOrder: 0,
            },
          ],
          contents: [
            {
              title: "Comparação de frações",
              explanation: "Explicação original.",
              examples: ["Exemplo original."],
              learningObjectives: ["Comparar frações."],
              difficulty: "easy",
              exercises: [
                {
                  title: "Praticar comparação",
                  instructions: "Resolve a questão.",
                  difficulty: "easy",
                  questions: [
                    {
                      prompt: "Qual fração é maior?",
                      type: "multiple_choice",
                      options: ["1/2", "1/3"],
                      correctAnswer: "1/2",
                      explanationAnswer: "Uma metade supera um terço.",
                      score: 1,
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

/** Cria um Pool falso que regista a persistência sem aceder a uma base real. */
function createPool(documentLicense: string | null, referenceOnly = false): {
  pool: Pool;
  statements: string[];
  flags: {
    pagesRead: boolean;
    referencePagesChecked: boolean;
    objectiveHasNoPage: boolean;
    jobCreated: boolean;
    reviewRequired: boolean;
  };
} {
  const statements: string[] = [];
  const flags = {
    pagesRead: false,
    referencePagesChecked: false,
    objectiveHasNoPage: false,
    jobCreated: false,
    reviewRequired: false,
  };
  const page = {
    id: 21,
    page_number: 1,
    extracted_text: "Objetivo curricular para gerar conteúdos.",
  };
  const document = {
    id: 5,
    source_id: 2,
    title: "Currículo autorizado",
    license_url: documentLicense,
    processing_status: referenceOnly ? "pending" : "processed",
    url: referenceOnly ? MATH_A_12_CURRICULUM_REFERENCE.documentUrl : null,
    source_url: referenceOnly ? DGE_CURRICULUM_URL : null,
  };

  const client = {
    async query(sql: string, values?: unknown[]) {
      statements.push(sql);
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("FROM documents WHERE id = $1 FOR UPDATE")) {
        return { rows: [{ id: document.id }], rowCount: 1 };
      }
      if (sql.includes("FROM learning_contents")) {
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("INSERT INTO school_years")) {
        return { rows: [{ id: 10 }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO subjects")) {
        return { rows: [{ id: 11 }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO topics")) {
        return { rows: [{ id: 12 }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO subtopics")) {
        return { rows: [{ id: 13 }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO learning_objectives")) {
        flags.objectiveHasNoPage = values?.[1] === null;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO learning_contents")) {
        return { rows: [{ id: 14 }], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO exercises")) {
        return { rows: [{ id: 15 }], rowCount: 1 };
      }
      if (sql.includes("SET status = 'review_required'")) {
        flags.reviewRequired = true;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };

  const pool = {
    async query(sql: string) {
      statements.push(sql);
      if (sql.includes("JOIN educational_sources")) {
        return { rows: [document], rowCount: 1 };
      }
      if (sql === "SELECT id FROM document_pages WHERE document_id = $1 LIMIT 1") {
        flags.referencePagesChecked = true;
        return { rows: [], rowCount: 0 };
      }
      if (sql.includes("FROM documents") && sql.includes("WHERE id = $1")) {
        return { rows: [document], rowCount: 1 };
      }
      if (sql.includes("FROM document_pages")) {
        flags.pagesRead = true;
        return { rows: [page], rowCount: 1 };
      }
      if (sql.includes("INSERT INTO ingestion_jobs")) {
        flags.jobCreated = true;
        return { rows: [{ id: 50 }], rowCount: 1 };
      }
      return { rows: [], rowCount: 1 };
    },
    async connect() {
      return client;
    },
  } as unknown as Pool;

  return { pool, statements, flags };
}

/** Fornece JSON determinístico sem contactar um modelo externo. */
const provider: JsonGenerationProvider = {
  name: "Gemini",
  model: "gemini-test",
  async generateJson() {
    return { text: JSON.stringify(generatedDraft), model: "gemini-test" };
  },
};

/** Garante que um documento autorizado gera apenas conteúdo em revisão. */
test("persiste a estrutura e os exercícios como rascunhos para revisão", async () => {
  const { pool, statements, flags } = createPool(
    "https://creativecommons.org/licenses/by/4.0/",
  );

  const result = await generateCurriculumForDocument(pool, 5, [provider]);

  assert.equal(result.topicCount, 1);
  assert.equal(result.subtopicCount, 1);
  assert.equal(result.objectiveCount, 1);
  assert.equal(result.contentCount, 1);
  assert.equal(result.exerciseCount, 1);
  assert.equal(result.questionCount, 1);
  assert.equal(result.reviewStatus, "review_required");
  assert.equal(flags.jobCreated, true);
  assert.equal(flags.reviewRequired, true);
  assert.ok(statements.includes("COMMIT"));
  assert.ok(
    statements.some((statement) =>
      statement.includes("'draft'"),
    ),
  );
});

/** Bloqueia a geração sem licença e não cria trabalho de IA nem lê páginas. */
test("recusa documento sem licença aberta antes de criar o trabalho", async () => {
  const { pool, flags } = createPool(
    "https://creativecommons.org/licenses/by-nc/4.0/",
  );

  await assert.rejects(
    generateCurriculumForDocument(pool, 5, [provider]),
    /licença aberta suportada/,
  );

  assert.equal(flags.pagesRead, false);
  assert.equal(flags.jobCreated, false);
});

/** Gera conteúdo original da referência DGE sem ler nem importar o PDF. */
test("gera rascunhos a partir da referência curricular sem página de origem", async () => {
  const { pool, statements, flags } = createPool(null, true);
  const referenceSubtopics = MATH_A_12_CURRICULUM_REFERENCE.topics.flatMap(
    (topic) => topic.subtopics.map((subtopic) => ({ topic, subtopic })),
  );
  let generatedSubtopicCount = 0;
  let providerCallCount = 0;
  const referenceProvider: JsonGenerationProvider = {
    name: "Gemini",
    model: "gemini-test",
    async generateJson(request) {
      assert.match(request.userPrompt, /RESUMO CURRICULAR/);
      assert.match(request.systemPrompt, /pageNumber como null/);
      assert.match(request.systemPrompt, /Preserva exatamente os nomes/);
      assert.match(request.systemPrompt, /português europeu/);
      providerCallCount += 1;
      const reference = referenceSubtopics[generatedSubtopicCount];
      assert.ok(reference);
      const text = JSON.stringify({
        schoolYear: {
          name: "12.º ano",
          level: "Ensino secundário",
        },
        subject: "Matemática A",
        topics: [
          {
            name: reference.topic.name,
            description: "Tema curricular.",
            displayOrder: 0,
            subtopics: [
              {
                name: reference.subtopic.name,
              description: "Subtema curricular.",
                displayOrder: 0,
              objectives: [
                {
                  code: null,
                  description: reference.subtopic.objective,
                  pageNumber: null,
                  displayOrder: 0,
                },
              ],
              contents: [
                {
                  title: "Explicação original",
                  explanation: "Explicação criada para o exercício.",
                  examples: ["Exemplo original."],
                  learningObjectives: [reference.subtopic.objective],
                  difficulty: "easy",
                  exercises: [
                    {
                      title: "Exercício original",
                      instructions: "Resolve a questão.",
                      difficulty: "easy",
                      questions: [
                        {
                          prompt: "Qual é o resultado?",
                          type: "free_response",
                          options: null,
                          correctAnswer: "1",
                          explanationAnswer: "Justificação original.",
                          score: 1,
                        },
                      ],
                    },
                  ],
                },
              ],
              },
            ],
          },
        ],
      });
      generatedSubtopicCount += 1;
      return { text, model: "gemini-test" };
    },
  };

  const result = await generateMathA12CurriculumReference(
    pool,
    5,
    [referenceProvider],
  );

  assert.equal(providerCallCount, 12);
  assert.equal(generatedSubtopicCount, 12);
  assert.equal(result.topicCount, 3);
  assert.equal(result.subtopicCount, 12);
  assert.equal(result.schoolYear, "12.º ano");
  assert.equal(result.subject, "Matemática A");
  assert.equal(result.reviewStatus, "review_required");
  assert.equal(flags.referencePagesChecked, true);
  assert.equal(flags.pagesRead, false);
  assert.equal(flags.objectiveHasNoPage, true);
  assert.equal(flags.reviewRequired, true);
  assert.ok(statements.includes("COMMIT"));
});
