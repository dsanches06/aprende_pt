import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { isOpenLicenseUrl } from "../ingestion/connectors/pdf-license.js";
import type { CurriculumDraft } from "./curriculum-draft.js";
import { generateCurriculumDraft } from "./ai/curriculum-generator.js";
import type { JsonGenerationProvider } from "./ai/ai-provider.js";
import {
  formatMathA12CurriculumReference,
  MATH_A_12_CURRICULUM_REFERENCE,
} from "./math-a-12-reference.js";
import { DGE_CURRICULUM_URL } from "../ingestion/connectors/dge.connector.js";

/** Documento extraído que pode originar rascunhos curriculares. */
type CurriculumDocument = {
  id: number;
  source_id: number | null;
  title: string;
  license_url: string | null;
  processing_status: string;
};

/** Texto extraído com os identificadores persistidos da página. */
type CurriculumDocumentPage = {
  id: number;
  page_number: number;
  extracted_text: string;
};

/** Normaliza rótulos para validar o ano e a disciplina devolvidos pelo modelo. */
function normalizeCurriculumName(value: string): string {
  return value.normalize("NFC").trim().toLocaleLowerCase("pt-PT");
}

/** Contadores apresentados no resultado do comando de geração. */
export type CurriculumGenerationResult = {
  jobId: number;
  documentId: number;
  schoolYear: string;
  subject: string;
  topicCount: number;
  subtopicCount: number;
  objectiveCount: number;
  contentCount: number;
  exerciseCount: number;
  questionCount: number;
  modelsUsed: string[];
  reviewStatus: "review_required";
};

/** Conta os elementos curriculares antes de os persistir. */
function countDraftItems(draft: CurriculumDraft): Omit<
  CurriculumGenerationResult,
  | "jobId"
  | "documentId"
  | "schoolYear"
  | "subject"
  | "modelsUsed"
  | "reviewStatus"
> {
  /** Contadores acumulados durante o percurso da estrutura curricular. */
  const result = {
    topicCount: draft.topics.length,
    subtopicCount: 0,
    objectiveCount: 0,
    contentCount: 0,
    exerciseCount: 0,
    questionCount: 0,
  };

  /** Percorre os temas para contar todos os elementos do rascunho. */
  for (const topic of draft.topics) {
    /** Subtemas associados ao tema atualmente processado. */
    for (const subtopic of topic.subtopics) {
      result.subtopicCount += 1;
      result.objectiveCount += subtopic.objectives.length;
      result.contentCount += subtopic.contents.length;
      /** Conteúdos do subtema usados para contar exercícios e perguntas. */
      for (const content of subtopic.contents) {
        result.exerciseCount += content.exercises.length;
        /** Exercícios do conteúdo usados para contar as perguntas. */
        for (const exercise of content.exercises) {
          result.questionCount += exercise.questions.length;
        }
      }
    }
  }

  return result;
}

/** Cria um código estável quando a fonte não fornece código curricular. */
function objectiveCode(
  documentId: number,
  pageNumber: number,
  suppliedCode: string | null,
  description: string,
): string {
  if (suppliedCode) {
    return suppliedCode;
  }

  /** Resumo estável da origem usado para gerar o código automático. */
  const digest = createHash("sha256")
    .update(`${documentId}|${pageNumber}|${description.normalize("NFC").trim()}`)
    .digest("hex")
    .slice(0, 32);
  return `AUTO-${digest}`;
}

/** Persiste a hierarquia, objetivos e exercícios numa única transação. */
async function persistCurriculumDraft(
  client: PoolClient,
  document: CurriculumDocument,
  pages: CurriculumDocumentPage[],
  draft: CurriculumDraft,
  jobId: number,
  modelsUsed: string[],
): Promise<void> {
  /** Mapeamento das páginas do documento para os respetivos identificadores. */
  const pageIds = new Map(
    pages.map((page) => [page.page_number, page.id] as const),
  );

  await client.query("BEGIN");
  try {
    await client.query(
      "SELECT id FROM documents WHERE id = $1 FOR UPDATE",
      [document.id],
    );
    /** Conteúdo pré-existente que impediria gerar duplicados. */
    const existingDrafts = await client.query<{ id: number }>(
      `SELECT id
       FROM learning_contents
       WHERE document_id = $1
       LIMIT 1`,
      [document.id],
    );
    if (existingDrafts.rowCount) {
      throw new Error(
        "Este documento já tem conteúdos associados; a geração foi interrompida para evitar duplicados.",
      );
    }

    /** Resultado da criação ou reutilização do ano escolar. */
    const yearResult = await client.query<{ id: number }>(
      `INSERT INTO school_years (name, level)
       VALUES ($1, $2)
       ON CONFLICT (name, level) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [draft.schoolYear.name, draft.schoolYear.level],
    );
    /** Identificador do ano escolar persistido. */
    const schoolYearId = yearResult.rows[0]?.id;
    if (schoolYearId === undefined) {
      throw new Error("Não foi possível guardar o ano escolar.");
    }

    /** Resultado da criação ou reutilização da disciplina. */
    const subjectResult = await client.query<{ id: number }>(
      `INSERT INTO subjects (school_year_id, name)
       VALUES ($1, $2)
       ON CONFLICT (school_year_id, name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [schoolYearId, draft.subject],
    );
    /** Identificador da disciplina persistida. */
    const subjectId = subjectResult.rows[0]?.id;
    if (subjectId === undefined) {
      throw new Error("Não foi possível guardar a disciplina.");
    }

    /** Persiste os temas curriculares do rascunho. */
    for (const topic of draft.topics) {
      /** Resultado da inserção do tema atual. */
      const topicResult = await client.query<{ id: number }>(
        `INSERT INTO topics (subject_id, name, description, display_order)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (subject_id, name) DO NOTHING
         RETURNING id`,
        [subjectId, topic.name, topic.description, topic.displayOrder],
      );
      /** Identificador do tema existente ou recém-criado. */
      const topicId =
        topicResult.rows[0]?.id ??
        (
          await client.query<{ id: number }>(
            "SELECT id FROM topics WHERE subject_id = $1 AND name = $2",
            [subjectId, topic.name],
          )
        ).rows[0]?.id;
      if (topicId === undefined) {
        throw new Error(`Não foi possível guardar o tema ${topic.name}.`);
      }

      /** Persiste os subtemas associados ao tema atual. */
      for (const subtopic of topic.subtopics) {
        /** Resultado da inserção do subtema atual. */
        const subtopicResult = await client.query<{ id: number }>(
          `INSERT INTO subtopics (topic_id, name, description, display_order)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (topic_id, name) DO NOTHING
           RETURNING id`,
          [topicId, subtopic.name, subtopic.description, subtopic.displayOrder],
        );
        /** Identificador do subtema existente ou recém-criado. */
        const subtopicId =
          subtopicResult.rows[0]?.id ??
          (
            await client.query<{ id: number }>(
              "SELECT id FROM subtopics WHERE topic_id = $1 AND name = $2",
              [topicId, subtopic.name],
            )
          ).rows[0]?.id;
        if (subtopicId === undefined) {
          throw new Error(`Não foi possível guardar o subtema ${subtopic.name}.`);
        }

        /** Persiste objetivos e referências às páginas de origem. */
        for (const objective of subtopic.objectives) {
          /** Página persistida associada ao objetivo, quando existe. */
          const pageId =
            objective.pageNumber === null
              ? null
              : pageIds.get(objective.pageNumber);
          if (pageId === undefined && pages.length > 0) {
            throw new Error(
              `A página ${objective.pageNumber} do objetivo não existe no documento.`,
            );
          }

          await client.query(
            `INSERT INTO learning_objectives
               (subtopic_id, document_page_id, code, description, display_order)
             VALUES ($1, $2, $3, $4, $5)
               ON CONFLICT (subtopic_id, code) DO NOTHING`,
            [
              subtopicId,
              pageId ?? null,
              objectiveCode(
                document.id,
                objective.pageNumber ?? 0,
                objective.code,
                objective.description,
              ),
              objective.description,
              objective.displayOrder,
            ],
          );
        }

        /** Persiste conteúdos de aprendizagem como rascunhos. */
        for (const content of subtopic.contents) {
          /** Resultado da inserção do conteúdo atual. */
          const contentResult = await client.query<{ id: number }>(
            `INSERT INTO learning_contents
               (subtopic_id, source_id, document_id, title, explanation,
                examples, learning_objectives, difficulty, status)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, 'draft')
             RETURNING id`,
            [
              subtopicId,
              document.source_id,
              document.id,
              content.title,
              content.explanation,
              JSON.stringify(content.examples),
              JSON.stringify(content.learningObjectives),
              content.difficulty,
            ],
          );
          /** Identificador do conteúdo persistido. */
          const contentId = contentResult.rows[0]?.id;
          if (contentId === undefined) {
            throw new Error(`Não foi possível guardar o conteúdo ${content.title}.`);
          }

          /** Persiste os exercícios associados ao conteúdo atual. */
          for (const exercise of content.exercises) {
            /** Resultado da inserção do exercício atual. */
            const exerciseResult = await client.query<{ id: number }>(
              `INSERT INTO exercises
                 (subtopic_id, learning_content_id, title, instructions, difficulty)
               VALUES ($1, $2, $3, $4, $5)
               RETURNING id`,
              [
                subtopicId,
                contentId,
                exercise.title,
                exercise.instructions,
                exercise.difficulty,
              ],
            );
            /** Identificador do exercício persistido. */
            const exerciseId = exerciseResult.rows[0]?.id;
            if (exerciseId === undefined) {
              throw new Error(`Não foi possível guardar o exercício ${exercise.title}.`);
            }

            /** Persiste perguntas com a ordem definida no rascunho. */
            for (const [index, question] of exercise.questions.entries()) {
              await client.query(
                `INSERT INTO questions
                   (exercise_id, prompt, type, options, correct_answer,
                    explanation_answer, score, display_order)
                 VALUES ($1, $2, $3, $4::jsonb, $5::jsonb, $6, $7, $8)`,
                [
                  exerciseId,
                  question.prompt,
                  question.type,
                  JSON.stringify(question.options),
                  JSON.stringify(question.correctAnswer),
                  question.explanationAnswer,
                  question.score,
                  index,
                ],
              );
            }
          }
        }
      }
    }

    /** Contagem dos elementos curriculares registados no resultado do trabalho. */
    const counts = countDraftItems(draft);
    await client.query(
      `UPDATE ingestion_jobs
       SET status = 'review_required',
           ai_model = $1,
           result = $2::jsonb,
           completed_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
      [
        modelsUsed.join(", ").slice(0, 150),
        JSON.stringify({
          ...counts,
          schoolYear: draft.schoolYear,
          subject: draft.subject,
          modelsUsed,
          reviewStatus: "review_required",
        }),
        jobId,
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

/** Gera conteúdos originais a partir do resumo curricular, sem importar o PDF. */
export async function generateMathA12CurriculumReference(
  pool: Pool,
  documentId: number,
  providers: JsonGenerationProvider[],
): Promise<CurriculumGenerationResult> {
  if (!Number.isInteger(documentId) || documentId < 1) {
    throw new Error("O ID do documento tem de ser um inteiro positivo.");
  }

  /** Documento de referência e fonte associados ao identificador recebido. */
  const documentResult = await pool.query<
    CurriculumDocument & { url: string | null; source_url: string | null }
  >(
    `SELECT d.id, d.source_id, d.title, d.url, d.license_url,
            d.processing_status, s.url AS source_url
     FROM documents AS d
     JOIN educational_sources AS s ON s.id = d.source_id
     WHERE d.id = $1`,
    [documentId],
  );
  /** Documento encontrado para validar a origem e o estado de processamento. */
  const document = documentResult.rows[0];
  if (!document) {
    throw new Error(`O documento ${documentId} não existe.`);
  }
  if (
    document.source_url !== DGE_CURRICULUM_URL ||
    document.url !== MATH_A_12_CURRICULUM_REFERENCE.documentUrl
  ) {
    throw new Error(
      "A geração por referência está disponível apenas para as Aprendizagens Essenciais de Matemática A do 12.º ano da DGE.",
    );
  }
  if (isOpenLicenseUrl(document.license_url ?? undefined)) {
    throw new Error(
      "Este documento tem uma licença aberta; usa a geração normal baseada no PDF licenciado.",
    );
  }
  if (document.processing_status !== "pending") {
    throw new Error(
      "A geração por referência exige que o PDF permaneça por importar.",
    );
  }

  /** Página extraída que impediria usar a geração por referência. */
  const pageResult = await pool.query<{ id: number }>(
    "SELECT id FROM document_pages WHERE document_id = $1 LIMIT 1",
    [document.id],
  );
  if (pageResult.rows.length > 0) {
    throw new Error(
      "Este documento já tem páginas extraídas; usa o fluxo de geração licenciado.",
    );
  }

  /** Trabalho de geração curricular criado para acompanhar o processo. */
  const jobResult = await pool.query<{ id: number }>(
    `INSERT INTO ingestion_jobs
       (source_id, document_id, job_type, status, started_at)
     VALUES ($1, $2, 'classification', 'processing', CURRENT_TIMESTAMP)
     RETURNING id`,
    [document.source_id, document.id],
  );
  /** Identificador do trabalho que será atualizado no final da geração. */
  const jobId = jobResult.rows[0]?.id;
  if (jobId === undefined) {
    throw new Error("Não foi possível criar o trabalho de geração curricular.");
  }

  try {
    /** Temas gerados e validados para persistência curricular. */
    const generatedTopics: CurriculumDraft["topics"] = [];
    /** Modelos usados durante a geração, sem repetições. */
    const modelsUsed = new Set<string>();

    /** Percorre os temas de referência para preservar a respetiva ordem. */
    for (const [topicIndex, topic] of
      MATH_A_12_CURRICULUM_REFERENCE.topics.entries()) {
      /** Subtemas gerados para o tema de referência atual. */
      const generatedSubtopics: CurriculumDraft["topics"][number]["subtopics"] =
        [];
      let topicDescription: string | undefined;

      /** Gera cada subtema sem alterar a estrutura curricular de referência. */
      for (const [subtopicIndex, subtopic] of topic.subtopics.entries()) {
        /** Resultado gerado pelo fornecedor de IA para o subtema atual. */
        const generation = await generateCurriculumDraft(
          [
            {
              pageNumber: 1,
              extractedText: formatMathA12CurriculumReference(
                topic,
                subtopic,
              ),
            },
          ],
          providers,
          { referenceOnly: true },
        );
        if (
          normalizeCurriculumName(generation.draft.schoolYear.name) !==
            normalizeCurriculumName(MATH_A_12_CURRICULUM_REFERENCE.schoolYear) ||
          normalizeCurriculumName(generation.draft.schoolYear.level) !==
            normalizeCurriculumName(MATH_A_12_CURRICULUM_REFERENCE.level) ||
          normalizeCurriculumName(generation.draft.subject) !==
            normalizeCurriculumName(MATH_A_12_CURRICULUM_REFERENCE.subject)
        ) {
          throw new Error(
            "O modelo devolveu um ano, nível ou disciplina diferente da referência Matemática A do 12.º ano.",
          );
        }

        /** Tema devolvido pelo modelo para a referência atual. */
        const generatedTopic = generation.draft.topics[0];
        /** Subtema devolvido pelo modelo para a referência atual. */
        const generatedSubtopic = generatedTopic?.subtopics[0];
        if (
          !generatedTopic ||
          generation.draft.topics.length !== 1 ||
          normalizeCurriculumName(generatedTopic.name) !==
            normalizeCurriculumName(topic.name) ||
          generatedTopic.subtopics.length !== 1 ||
          !generatedSubtopic ||
          normalizeCurriculumName(generatedSubtopic.name) !==
            normalizeCurriculumName(subtopic.name)
        ) {
          throw new Error(
            `O modelo não preservou a estrutura curricular de referência do subtema ${subtopic.name}.`,
          );
        }

        topicDescription ??= generatedTopic.description;
        generatedSubtopics.push({
          ...generatedSubtopic,
          displayOrder: subtopicIndex,
        });
        generation.modelsUsed.forEach((model) => modelsUsed.add(model));
      }

      generatedTopics.push({
        name: topic.name,
        description: topicDescription ?? topic.name,
        displayOrder: topicIndex,
        subtopics: generatedSubtopics,
      });
    }

    /** Rascunho completo combinado com os dados curriculares de referência. */
    const draft: CurriculumDraft = {
      schoolYear: {
        name: MATH_A_12_CURRICULUM_REFERENCE.schoolYear,
        level: MATH_A_12_CURRICULUM_REFERENCE.level,
      },
      subject: MATH_A_12_CURRICULUM_REFERENCE.subject,
      topics: generatedTopics,
    };

    /** Cliente PostgreSQL reservado para a transação de persistência. */
    const client = await pool.connect();
    try {
      await persistCurriculumDraft(
        client,
        document,
        [],
        draft,
        jobId,
        [...modelsUsed],
      );
    } finally {
      client.release();
    }

    return {
      jobId,
      documentId,
      schoolYear: draft.schoolYear.name,
      subject: draft.subject,
      ...countDraftItems(draft),
      modelsUsed: [...modelsUsed],
      reviewStatus: "review_required",
    };
  } catch (error) {
    await pool.query(
      `UPDATE ingestion_jobs
       SET status = 'failed',
           error_message = $1,
           completed_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [
        error instanceof Error
          ? error.message.slice(0, 4_000)
          : "Erro desconhecido na geração curricular por referência.",
        jobId,
      ],
    );
    throw error;
  }
}

/** Gera conteúdos originais em rascunho a partir de um documento licenciado. */
export async function generateCurriculumForDocument(
  pool: Pool,
  documentId: number,
  providers: JsonGenerationProvider[],
): Promise<CurriculumGenerationResult> {
  if (!Number.isInteger(documentId) || documentId < 1) {
    throw new Error("O ID do documento tem de ser um inteiro positivo.");
  }

  /** Documento licenciado que será usado para gerar conteúdos curriculares. */
  const documentResult = await pool.query<CurriculumDocument>(
    `SELECT id, source_id, title, license_url, processing_status
     FROM documents
     WHERE id = $1`,
    [documentId],
  );
  /** Documento encontrado para validar licença e estado de processamento. */
  const document = documentResult.rows[0];
  if (!document) {
    throw new Error(`O documento ${documentId} não existe.`);
  }
  if (!document.source_id) {
    throw new Error("O documento não está associado a uma fonte educativa.");
  }
  if (!isOpenLicenseUrl(document.license_url ?? undefined)) {
    throw new Error(
      "A geração requer uma licença aberta suportada e explicitamente associada ao documento.",
    );
  }
  if (document.processing_status !== "processed") {
    throw new Error("O documento tem de ter o texto extraído antes da geração.");
  }

  /** Páginas extraídas que serão enviadas ao gerador curricular. */
  const pagesResult = await pool.query<CurriculumDocumentPage>(
    `SELECT id, page_number, extracted_text
     FROM document_pages
     WHERE document_id = $1
     ORDER BY page_number`,
    [documentId],
  );
  if (pagesResult.rows.length === 0) {
    throw new Error("O documento não tem páginas com texto extraído.");
  }

  /** Trabalho criado para acompanhar a geração do documento. */
  const jobResult = await pool.query<{ id: number }>(
    `INSERT INTO ingestion_jobs
       (source_id, document_id, job_type, status, started_at)
     VALUES ($1, $2, 'classification', 'processing', CURRENT_TIMESTAMP)
     RETURNING id`,
    [document.source_id, document.id],
  );
  /** Identificador do trabalho atualizado após a geração. */
  const jobId = jobResult.rows[0]?.id;
  if (jobId === undefined) {
    throw new Error("Não foi possível criar o trabalho de geração curricular.");
  }

  try {
    /** Rascunho curricular gerado a partir das páginas extraídas. */
    const generation = await generateCurriculumDraft(
      pagesResult.rows.map((page) => ({
        pageNumber: page.page_number,
        extractedText: page.extracted_text,
      })),
      providers,
    );
    /** Cliente PostgreSQL reservado para a transação de persistência. */
    const client = await pool.connect();
    try {
      await persistCurriculumDraft(
        client,
        document,
        pagesResult.rows,
        generation.draft,
        jobId,
        generation.modelsUsed,
      );
    } finally {
      client.release();
    }

    return {
      jobId,
      documentId,
      schoolYear: generation.draft.schoolYear.name,
      subject: generation.draft.subject,
      ...countDraftItems(generation.draft),
      modelsUsed: generation.modelsUsed,
      reviewStatus: "review_required",
    };
  } catch (error) {
    await pool.query(
      `UPDATE ingestion_jobs
       SET status = 'failed',
           error_message = $1,
           completed_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [
        error instanceof Error
          ? error.message.slice(0, 4_000)
          : "Erro desconhecido na geração curricular.",
        jobId,
      ],
    );
    throw error;
  }
}
