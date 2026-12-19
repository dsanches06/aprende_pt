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

/** Aceita objetivos sem página apenas no fluxo de referência curricular. */
test("permite objetivos sem página no modo de referência", () => {
  const referenceDraft = JSON.stringify(validDraft).replace(
    '"pageNumber":2',
    '"pageNumber":null',
  );

  assert.throws(
    () => parseCurriculumBatch(referenceDraft, new Set()),
    /não pertence ao lote de origem/,
  );

  const parsed = parseCurriculumBatch(
    referenceDraft,
    new Set([1]),
    true,
  );
  assert.equal(
    parsed.topics[0]?.subtopics[0]?.objectives[0]?.pageNumber,
    null,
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

/** Rejeita opções desnecessárias nos tipos sem escolha múltipla. */
test("valida opções de acordo com o tipo de pergunta", () => {
  const invalidDraft = structuredClone(validDraft);
  const question =
    invalidDraft.topics[0].subtopics[0].contents[0].exercises[0].questions[0];
  question.type = "free_response";
  question.options = [];
  question.correctAnswer = "1/2";

  assert.throws(
    () => parseCurriculumBatch(JSON.stringify(invalidDraft), new Set([2])),
    /options tem de ser null para este tipo/,
  );
});

/** Rejeita opções repetidas que tornariam uma pergunta ambígua. */
test("rejeita opções de escolha múltipla duplicadas", () => {
  const invalidDraft = structuredClone(validDraft);
  const question =
    invalidDraft.topics[0].subtopics[0].contents[0].exercises[0].questions[0];
  question.options = ["1/2", "1/2"];

  assert.throws(
    () => parseCurriculumBatch(JSON.stringify(invalidDraft), new Set([2])),
    /options não pode conter opções duplicadas/,
  );
});

/** Confere cálculos numéricos explícitos entre a explicação e a resposta. */
test("valida resposta numérica contra a conta final da explicação", () => {
  const draft = structuredClone(validDraft);
  const question =
    draft.topics[0].subtopics[0].contents[0].exercises[0].questions[0];
  question.type = "free_response";
  question.options = null;
  question.correctAnswer = "2,5";
  question.explanationAnswer =
    "E(X)=0×0,2+2×0,5+5×0,3=2,5.";

  assert.doesNotThrow(() =>
    parseCurriculumBatch(JSON.stringify(draft), new Set([2])),
  );

  question.correctAnswer = "2,4";
  assert.throws(
    () => parseCurriculumBatch(JSON.stringify(draft), new Set([2])),
    /não coincide com o cálculo numérico explícito/,
  );
});
