import assert from "node:assert/strict";
import test from "node:test";
import type { JsonGenerationProvider } from "../../src/modules/curriculum/ai/ai-provider.js";
import { AIProviderError } from "../../src/modules/curriculum/ai/errors.js";
import {
  suggestStudyPlanSchedule,
  type StudyPlanScheduleContext,
} from "../../src/modules/study-plans/study-plan-ai.js";

const context: StudyPlanScheduleContext = {
  title: "Preparação para exame",
  goal: "Consolidar funções.",
  purpose: "exam_preparation",
  durationWeeks: 4,
  subject: "Matemática A",
  startDate: "2027-01-01",
  endDate: "2027-01-28",
  topicSelections: [{ topicId: 100, subtopicIds: [1000, 1001] }],
  selectedTopics: [
    {
      id: 100,
      name: "Funções",
      subtopics: [
        { id: 1000, name: "Limites" },
        { id: 1001, name: "Continuidade" },
      ],
    },
  ],
};

function providerWithResponse(text: string): JsonGenerationProvider {
  return {
    name: "Teste",
    model: "modelo-teste",
    generateJson: async () => ({ text, model: "modelo-teste" }),
  };
}

test("aceita sugestões que usam o currículo selecionado e cobrem os subtemas", async () => {
  const text = JSON.stringify({
    sessions: [
      {
        topicId: 100,
        subtopicId: 1000,
        title: "Rever limites",
        description: "Resolver problemas.",
        dayOffset: 0,
        durationMinutes: 45,
      },
      {
        topicId: 100,
        subtopicId: 1001,
        title: "Estudar continuidade",
        description: "Analisar funções.",
        dayOffset: 7,
        durationMinutes: 60,
      },
    ],
  });

  await assert.doesNotReject(() =>
    suggestStudyPlanSchedule([providerWithResponse(text)], context),
  );
});

test("rejeita sugestões com IDs inventados ou subtemas omitidos", async () => {
  const unknownTopic = JSON.stringify({
    sessions: [
      {
        topicId: 999,
        subtopicId: 1000,
        title: "Tema inexistente",
        description: "",
        dayOffset: 0,
        durationMinutes: 45,
      },
    ],
  });
  const missingSubtopic = JSON.stringify({
    sessions: [
      {
        topicId: 100,
        subtopicId: 1000,
        title: "Rever limites",
        description: "",
        dayOffset: 0,
        durationMinutes: 45,
      },
    ],
  });

  await assert.rejects(
    () => suggestStudyPlanSchedule([providerWithResponse(unknownTopic)], context),
    AIProviderError,
  );
  await assert.rejects(
    () => suggestStudyPlanSchedule([providerWithResponse(missingSubtopic)], context),
    AIProviderError,
  );
});
