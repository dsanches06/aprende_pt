import { createHash } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { isOpenLicenseUrl } from "../ingestion/connectors/pdf-license.js";
import type { CurriculumDraft } from "./curriculum-draft.js";
import { generateCurriculumDraft } from "./ai/curriculum-generator.js";
import type { JsonGenerationProvider } from "./ai/ai-provider.js";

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
  const result = {
    topicCount: draft.topics.length,
    subtopicCount: 0,
    objectiveCount: 0,
    contentCount: 0,
    exerciseCount: 0,
    questionCount: 0,
  };

  for (const topic of draft.topics) {
    for (const subtopic of topic.subtopics) {
      result.subtopicCount += 1;
      result.objectiveCount += subtopic.objectives.length;
      result.contentCount += subtopic.contents.length;
      for (const content of subtopic.contents) {
        result.exerciseCount += content.exercises.length;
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
  const pageIds = new Map(
    pages.map((page) => [page.page_number, page.id] as const),
  );

  await client.query("BEGIN");
  try {
    await client.query(
      "SELECT id FROM documents WHERE id = $1 FOR UPDATE",
      [document.id],
    );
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

    const yearResult = await client.query<{ id: number }>(
      `INSERT INTO school_years (name, level)
       VALUES ($1, $2)
       ON CONFLICT (name, level) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [draft.schoolYear.name, draft.schoolYear.level],
    );
    const schoolYearId = yearResult.rows[0]?.id;
    if (schoolYearId === undefined) {
      throw new Error("Não foi possível guardar o ano escolar.");
    }

    const subjectResult = await client.query<{ id: number }>(
      `INSERT INTO subjects (school_year_id, name)
       VALUES ($1, $2)
       ON CONFLICT (school_year_id, name) DO UPDATE SET name = EXCLUDED.name
       RETURNING id`,
      [schoolYearId, draft.subject],
    );
    const subjectId = subjectResult.rows[0]?.id;
    if (subjectId === undefined) {
      throw new Error("Não foi possível guardar a disciplina.");
    }

    for (const topic of draft.topics) {
      const topicResult = await client.query<{ id: number }>(
        `INSERT INTO topics (subject_id, name, description, display_order)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (subject_id, name) DO NOTHING
         RETURNING id`,
        [subjectId, topic.name, topic.description, topic.displayOrder],
      );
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

      for (const subtopic of topic.subtopics) {
        const subtopicResult = await client.query<{ id: number }>(
          `INSERT INTO subtopics (topic_id, name, description, display_order)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (topic_id, name) DO NOTHING
           RETURNING id`,
          [topicId, subtopic.name, subtopic.description, subtopic.displayOrder],
        );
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

        for (const objective of subtopic.objectives) {
          const pageId = pageIds.get(objective.pageNumber);
          if (pageId === undefined) {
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
              pageId,
              objectiveCode(
                document.id,
                objective.pageNumber,
                objective.code,
                objective.description,
              ),
              objective.description,
              objective.displayOrder,
            ],
          );
        }

        for (const content of subtopic.contents) {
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
          const contentId = contentResult.rows[0]?.id;
          if (contentId === undefined) {
            throw new Error(`Não foi possível guardar o conteúdo ${content.title}.`);
          }

          for (const exercise of content.exercises) {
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
            const exerciseId = exerciseResult.rows[0]?.id;
            if (exerciseId === undefined) {
              throw new Error(`Não foi possível guardar o exercício ${exercise.title}.`);
            }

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

/** Gera conteúdos originais em rascunho a partir de um documento licenciado. */
export async function generateCurriculumForDocument(
  pool: Pool,
  documentId: number,
  providers: JsonGenerationProvider[],
): Promise<CurriculumGenerationResult> {
  if (!Number.isInteger(documentId) || documentId < 1) {
    throw new Error("O ID do documento tem de ser um inteiro positivo.");
  }

  const documentResult = await pool.query<CurriculumDocument>(
    `SELECT id, source_id, title, license_url, processing_status
     FROM documents
     WHERE id = $1`,
    [documentId],
  );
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

  const jobResult = await pool.query<{ id: number }>(
    `INSERT INTO ingestion_jobs
       (source_id, document_id, job_type, status, started_at)
     VALUES ($1, $2, 'classification', 'processing', CURRENT_TIMESTAMP)
     RETURNING id`,
    [document.source_id, document.id],
  );
  const jobId = jobResult.rows[0]?.id;
  if (jobId === undefined) {
    throw new Error("Não foi possível criar o trabalho de geração curricular.");
  }

  try {
    const generation = await generateCurriculumDraft(
      pagesResult.rows.map((page) => ({
        pageNumber: page.page_number,
        extractedText: page.extracted_text,
      })),
      providers,
    );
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
