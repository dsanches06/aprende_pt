import type {
  CurriculumBatchDraft,
  CurriculumDraft,
  CurriculumTopicDraft,
} from "../curriculum-draft.js";
import { parseCurriculumBatch } from "../curriculum-draft.js";
import type { JsonGenerationProvider } from "./ai-provider.js";
import { generateJsonWithFallback } from "./fallback.js";
import type { GeneratedBatch } from "./fallback.js";
import type { CurriculumPageBatch, CurriculumTextPage } from "./page-batches.js";
import { createCurriculumPageBatches } from "./page-batches.js";
import { PT_PT_LOCALE } from "../../../utils/constants.js";
import { normalizeTextForComparison } from "../../../utils/strings.js";

/** Prompt que pede conteúdo original e devolve JSON limitado ao contrato esperado. */
function createCurriculumRequest(
  batch: CurriculumPageBatch,
  referenceOnly: boolean,
): {
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
} {
  /** Texto das páginas com marcadores que distinguem cada origem. */
  const pagesText = batch.pages
    .map(
      (page) =>
        `${
          referenceOnly
            ? "[[RESUMO CURRICULAR]]"
            : `[[PÁGINA ${page.pageNumber}]]`
        }\n${page.extractedText}`,
    )
    .join("\n\n");

  return {
    systemPrompt: [
      "És um assistente pedagógico para o currículo escolar português.",
      `Escreve em português europeu (${PT_PT_LOCALE}), com vocabulário e ortografia de Portugal.`,
      "Usa o texto fornecido apenas para identificar ano escolar, disciplina, temas, subtemas e objetivos curriculares.",
      "Escreve explicações, exemplos e exercícios originais; não copies frases longas, exercícios ou soluções do documento.",
      "Confirma que cada resposta correta resolve a pergunta e que cada pergunta de escolha múltipla tem exatamente uma opção correta.",
      referenceOnly
        ? "A entrada é um resumo curricular de referência sem paginação. Define pageNumber como null em todos os objetivos."
        : "Cada objetivo deve indicar o número da página de origem, usando apenas os marcadores de página fornecidos.",
      ...(referenceOnly
        ? [
            "Preserva exatamente os nomes de temas e subtemas apresentados no resumo; não acrescentes nem omitas nenhum.",
          ]
        : []),
      "Gera exatamente um conteúdo e um exercício por subtema, com três perguntas por exercício.",
      "learningObjectives deve conter as descrições exatas dos objetivos apresentados no array objectives do mesmo subtema.",
      "Mantém as explicações, exemplos, enunciados e justificações concisos. Escreve expressões matemáticas em texto simples, sem LaTeX nem barras invertidas.",
      "Não uses opções vazias: perguntas free_response e true_false usam options null; perguntas multiple_choice usam entre 2 e 8 opções.",
      "Devolve exclusivamente um objeto JSON válido, sem Markdown nem texto fora do JSON.",
      "Usa este formato:",
      JSON.stringify({
        schoolYear: { name: "7.º ano", level: "Ensino básico" },
        subject: "Matemática",
        topics: [
          {
            name: "Tema",
            description: "Descrição breve",
            displayOrder: 0,
            subtopics: [
              {
                name: "Subtema",
                description: "Descrição breve",
                displayOrder: 0,
                objectives: [
                  {
                    code: null,
                    description: "Objetivo curricular",
                    pageNumber: referenceOnly ? null : 1,
                    displayOrder: 0,
                  },
                ],
                contents: [
                  {
                    title: "Título original",
                    explanation: "Explicação original",
                    examples: ["Exemplo original"],
                    learningObjectives: ["Objetivo curricular"],
                    difficulty: "easy",
                    exercises: [
                      {
                        title: "Exercício original",
                        instructions: "Instruções",
                        difficulty: "easy",
                        questions: [
                          {
                            prompt: "Pergunta original",
                            type: "multiple_choice",
                            options: ["A", "B"],
                            correctAnswer: "A",
                            explanationAnswer: "Justificação",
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
      }),
      "Cada pergunta deve usar type multiple_choice, free_response ou true_false.",
      "Para multiple_choice, inclui 2 a 8 opções e faz correctAnswer coincidir exatamente com uma delas; para free_response e true_false, options tem de ser null; true_false usa resposta booleana e free_response usa texto.",
      "Usa difficulty easy, medium ou hard; code pode ser null quando o documento não fornecer código.",
      "Usa índices displayOrder inteiros a partir de zero.",
    ].join("\n"),
    userPrompt: `Analisa este lote de páginas e devolve a estrutura curricular e os rascunhos solicitados:\n\n${pagesText}`,
    temperature: 0.2,
    maxTokens: 8192,
  };
}

/** Junta rascunhos de lotes do mesmo ano e disciplina sem duplicar nomes. */
function mergeBatch(
  target: CurriculumDraft | undefined,
  incoming: CurriculumBatchDraft,
): CurriculumDraft {
  if (!target) {
    return structuredClone(incoming);
  }

  if (
    normalizeTextForComparison(target.schoolYear.name) !==
      normalizeTextForComparison(incoming.schoolYear.name) ||
    normalizeTextForComparison(target.schoolYear.level) !==
      normalizeTextForComparison(incoming.schoolYear.level) ||
    normalizeTextForComparison(target.subject) !==
      normalizeTextForComparison(incoming.subject)
  ) {
    throw new Error(
      "O documento contém mais de um ano escolar ou disciplina; divide-o antes de gerar os rascunhos.",
    );
  }

  /** Temas recebidos para acrescentar ou combinar com o rascunho existente. */
  for (const incomingTopic of incoming.topics) {
    let targetTopic = target.topics.find(
      (topic) =>
        normalizeTextForComparison(topic.name) ===
        normalizeTextForComparison(incomingTopic.name),
    );
    if (!targetTopic) {
      target.topics.push(structuredClone(incomingTopic));
      continue;
    }

    mergeTopic(targetTopic, incomingTopic);
  }

  return target;
}

/** Agrega os subtemas de um tema já identificado. */
function mergeTopic(
  target: CurriculumTopicDraft,
  incoming: CurriculumTopicDraft,
): void {
  /** Subtemas recebidos para acrescentar ou combinar no tema atual. */
  for (const incomingSubtopic of incoming.subtopics) {
    let targetSubtopic = target.subtopics.find(
      (subtopic) =>
        normalizeTextForComparison(subtopic.name) ===
        normalizeTextForComparison(incomingSubtopic.name),
    );
    if (!targetSubtopic) {
      target.subtopics.push(structuredClone(incomingSubtopic));
      continue;
    }

    /** Chaves normalizadas para evitar repetir objetivos curriculares. */
    const objectiveKeys = new Set(
      targetSubtopic.objectives.map((objective) =>
        normalizeTextForComparison(
          `${objective.code ?? ""}|${objective.description}`,
        ),
      ),
    );
    /** Objetivos novos do subtema recebido. */
    for (const objective of incomingSubtopic.objectives) {
      /** Chave normalizada usada para comparar objetivos equivalentes. */
      const key = normalizeTextForComparison(
        `${objective.code ?? ""}|${objective.description}`,
      );
      if (!objectiveKeys.has(key)) {
        targetSubtopic.objectives.push(objective);
        objectiveKeys.add(key);
      }
    }

    /** Títulos existentes usados para evitar conteúdos duplicados. */
    const contentTitles = new Set(
      targetSubtopic.contents.map((content) =>
        normalizeTextForComparison(content.title),
      ),
    );
    /** Conteúdos do subtema recebido que ainda não existem no rascunho. */
    for (const content of incomingSubtopic.contents) {
      if (!contentTitles.has(normalizeTextForComparison(content.title))) {
        targetSubtopic.contents.push(content);
        contentTitles.add(normalizeTextForComparison(content.title));
      }
    }
  }
}

/** Resposta de geração com fornecedores e modelos efetivamente utilizados. */
export type CurriculumGeneration = {
  draft: CurriculumDraft;
  modelsUsed: string[];
};

/** Gera e valida rascunhos curriculares em lotes a partir das páginas extraídas. */
export async function generateCurriculumDraft(
  pages: CurriculumTextPage[],
  providers: JsonGenerationProvider[],
  options: { referenceOnly?: boolean } = {},
): Promise<CurriculumGeneration> {
  /** Lotes de páginas preparados para respeitar os limites de entrada do modelo. */
  const batches = createCurriculumPageBatches(pages);
  let draft: CurriculumDraft | undefined;
  /** Fornecedores e modelos usados durante o processamento dos lotes. */
  const modelsUsed = new Set<string>();

  /** Processa cada lote e agrega o respetivo rascunho validado. */
  for (const batch of batches) {
    /** Páginas permitidas para validar as referências dos objetivos. */
    const allowedPageNumbers = new Set(
      batch.pages.map((page) => page.pageNumber),
    );
    let parsed: CurriculumBatchDraft | undefined;
    /** Resposta obtida do fornecedor de IA, incluindo o modelo usado. */
    const generated: GeneratedBatch = await generateJsonWithFallback(
      providers,
      createCurriculumRequest(batch, options.referenceOnly === true),
      (text) => {
        parsed = parseCurriculumBatch(
          text,
          allowedPageNumbers,
          options.referenceOnly === true,
        );
      },
    );
    if (!parsed) {
      throw new Error("Não foi possível validar a estrutura curricular.");
    }

    draft = mergeBatch(draft, parsed);
    modelsUsed.add(`${generated.provider}:${generated.model}`);
  }

  if (!draft) {
    throw new Error("Não foram gerados rascunhos curriculares.");
  }

  return { draft, modelsUsed: [...modelsUsed] };
}
