import type { JsonGenerationProvider } from "../curriculum/ai/ai-provider.js";
import { generateJsonWithFallback } from "../curriculum/ai/fallback.js";
import { isRecord } from "../../utils/validation.js";
import type {
  StudyPlanPurpose,
  StudyPlanTopicSelection,
} from "./study-plans.types.js";

export type StudyPlanScheduleSuggestion = {
  topicId: number;
  subtopicId: number;
  title: string;
  description: string;
  dayOffset: number;
  durationMinutes: number;
};

export type StudyPlanScheduleContext = {
  title: string;
  goal: string;
  purpose: StudyPlanPurpose;
  durationWeeks: number;
  subject: string;
  startDate: string;
  endDate: string;
  topicSelections: StudyPlanTopicSelection[];
  selectedTopics: Array<{
    id: number;
    name: string;
    subtopics: Array<{ id: number; name: string }>;
  }>;
};

function parseSuggestions(
  text: string,
  context: StudyPlanScheduleContext,
): StudyPlanScheduleSuggestion[] {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("A resposta da IA não é JSON válido.");
  }

  if (
    !isRecord(value) ||
    !Array.isArray(value.sessions) ||
    value.sessions.length === 0 ||
    value.sessions.length > 100
  ) {
    throw new Error("A IA não devolveu uma lista válida de sessões.");
  }

  const topics = new Map(
    context.selectedTopics.map((topic) => [
      topic.id,
      new Set(topic.subtopics.map((subtopic) => subtopic.id)),
    ]),
  );
  const startDate = Date.parse(`${context.startDate}T00:00:00.000Z`);
  const endDate = Date.parse(`${context.endDate}T00:00:00.000Z`);
  const totalDays = (endDate - startDate) / 86_400_000;
  const suggestions: StudyPlanScheduleSuggestion[] = [];
  for (const entry of value.sessions) {
    if (
      !isRecord(entry) ||
      !Number.isSafeInteger(entry.topicId) ||
      !Number.isSafeInteger(entry.subtopicId) ||
      !topics.get(entry.topicId as number)?.has(entry.subtopicId as number) ||
      typeof entry.title !== "string" ||
      !entry.title.trim() ||
      entry.title.trim().length > 200 ||
      typeof entry.description !== "string" ||
      entry.description.length > 1500 ||
      !Number.isInteger(entry.dayOffset) ||
      (entry.dayOffset as number) < 0 ||
      (entry.dayOffset as number) > totalDays ||
      !Number.isInteger(entry.durationMinutes) ||
      (entry.durationMinutes as number) < 15 ||
      (entry.durationMinutes as number) > 180
    ) {
      throw new Error("A IA devolveu sessões fora do currículo selecionado.");
    }
    suggestions.push({
      topicId: entry.topicId as number,
      subtopicId: entry.subtopicId as number,
      title: entry.title.trim(),
      description: entry.description.trim(),
      dayOffset: entry.dayOffset as number,
      durationMinutes: entry.durationMinutes as number,
    });
  }

  const scheduledSubtopics = new Set(
    suggestions.map((session) => `${session.topicId}:${session.subtopicId}`),
  );
  const missingSubtopics = context.topicSelections.some((selection) =>
    selection.subtopicIds.some(
      (subtopicId) =>
        !scheduledSubtopics.has(`${selection.topicId}:${subtopicId}`),
    ),
  );
  if (missingSubtopics) {
    throw new Error("A IA não distribuiu todos os subtemas selecionados.");
  }

  return suggestions;
}

export async function suggestStudyPlanSchedule(
  providers: JsonGenerationProvider[],
  context: StudyPlanScheduleContext,
): Promise<StudyPlanScheduleSuggestion[]> {
  const selectedTopics = context.selectedTopics
    .map(
      (topic) =>
        `- ${topic.name} (id ${topic.id}): ${topic.subtopics
          .map((subtopic) => `${subtopic.name} (id ${subtopic.id})`)
          .join(", ")}`,
    )
    .join("\n");
  const response = await generateJsonWithFallback(
    providers,
    {
      systemPrompt:
        "És um assistente pedagógico. Distribui ao longo do período os conteúdos curriculares selecionados pelo professor e propõe atividades concretas. Os temas e subtemas são dados curriculares oficiais: não inventes, alteres nem omitas nenhum. Devolve apenas JSON válido com a forma {\"sessions\":[{\"topicId\":1,\"subtopicId\":1,\"title\":\"...\",\"description\":\"...\",\"dayOffset\":0,\"durationMinutes\":45}]}. Inclui pelo menos uma sessão para cada subtema selecionado. dayOffset é o número de dias desde a data inicial; durationMinutes deve estar entre 15 e 180. Cada título tem até 200 caracteres e descrição até 1500.",
      userPrompt: JSON.stringify({
        plano: context.title,
        objetivo: context.goal,
        finalidade: context.purpose,
        disciplina: context.subject,
        duracaoEmSemanas: context.durationWeeks,
        dataInicial: context.startDate,
        dataFinal: context.endDate,
        temasESubtemasSelecionados: selectedTopics,
      }),
      temperature: 0.2,
      maxTokens: 7000,
    },
    (text) => {
      parseSuggestions(text, context);
    },
  );
  return parseSuggestions(response.text, context);
}
