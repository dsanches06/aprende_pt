import assert from "node:assert/strict";
import test from "node:test";
import { parseCurriculumBatch } from "../../src/modules/curriculum/curriculum-draft.js";

const validDraft = {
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
              code: null,
              description: "Comparar frações.",
              pageNumber: 2,
              displayOrder: 0,
            },
          ],
          contents: [
            {
              title: "Comparação de frações",
              explanation: "Uma explicação original.",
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

/** Confirma que a estrutura válida mantém a proveniência da página. */
test("valida o rascunho completo e mantém a página de origem", () => {
  const parsed = parseCurriculumBatch(
    JSON.stringify(validDraft),
    new Set([2]),
  );

  assert.equal(parsed.schoolYear.name, "7.º ano");
  assert.equal(parsed.topics[0]?.subtopics[0]?.objectives[0]?.pageNumber, 2);
  assert.equal(
    parsed.topics[0]?.subtopics[0]?.contents[0]?.exercises[0]?.questions[0]
      ?.correctAnswer,
    "1/2",
  );
});

/** Rejeita objetivos que apontam para páginas fora do lote enviado ao modelo. */
test("rejeita referências a páginas que não pertencem ao lote", () => {
  const invalidDraft = structuredClone(validDraft);
  invalidDraft.topics[0].subtopics[0].objectives[0].pageNumber = 9;

  assert.throws(
    () => parseCurriculumBatch(JSON.stringify(invalidDraft), new Set([2])),
    /não pertence ao lote de origem/,
  );
});

/** Rejeita respostas corretas que não correspondem às opções apresentadas. */
test("rejeita respostas múltipla escolha ausentes das opções", () => {
  const invalidDraft = structuredClone(validDraft);
  invalidDraft.topics[0].subtopics[0].contents[0].exercises[0].questions[0]
    .correctAnswer = "1/4";

  assert.throws(
    () => parseCurriculumBatch(JSON.stringify(invalidDraft), new Set([2])),
    /tem de corresponder a uma opção/,
  );
});
