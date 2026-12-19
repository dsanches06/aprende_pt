import type { Pool, PoolClient } from "pg";
import type {
  CurriculumReviewAssessmentStatus,
  CurriculumReviewHistoryEntry,
  CurriculumReviewListOptions,
  CurriculumReviewPage,
  CurriculumReviewQuestionEntry,
  CurriculumReviewRepository,
  CurriculumReviewSaveResult,
  CurriculumReviewStatistics,
} from "./curriculum-review.types.js";

/** Linha SQL de uma pergunta pendente antes de normalizar as datas e relações. */
type ReviewQuestionRow = Pick<
  CurriculumReviewQuestionEntry,
  "id" | "prompt" | "type" | "options" | "score"
> & {
  correct_answer: string | boolean;
  explanation_answer: string;
  created_at: Date;
  content_id: number;
  content_title: string;
  content_explanation: string;
  content_examples: string[];
  learning_objectives: string[];
  content_difficulty: CurriculumReviewQuestionEntry["contentDifficulty"];
  content_status: CurriculumReviewQuestionEntry["status"];
  school_year: string;
  subject: string;
  topic: string;
  subtopic: string;
  exercise_id: number;
  exercise_title: string;
  exercise_instructions: string;
  exercise_difficulty: CurriculumReviewQuestionEntry["exerciseDifficulty"];
  review_status: CurriculumReviewQuestionEntry["reviewStatus"] | null;
  review_observations: string | null;
  reviewed_at: Date | null;
  reviewer_name: string | null;
};

type ReviewStatisticsRow = Omit<CurriculumReviewStatistics, "lastReviewedAt"> & {
  filtered_total: number;
  total_contents: number;
  last_reviewed_at: Date | null;
};

type ReviewHistoryRow = Omit<CurriculumReviewHistoryEntry, "reviewedAt"> & {
  reviewed_at: Date;
};

const pendingQuestionCte = `
  WITH pending_questions AS (
    SELECT q.id, q.prompt, q.type, q.options,
           q.correct_answer AS correct_answer,
           COALESCE(q.explanation_answer, '') AS explanation_answer,
           q.score, lc.id AS content_id, lc.title AS content_title,
           lc.explanation AS content_explanation,
           COALESCE(lc.examples, '[]'::jsonb) AS content_examples,
           lc.learning_objectives AS learning_objectives,
           lc.difficulty AS content_difficulty, lc.status AS content_status,
           lc.created_at, sy.name AS school_year, s.name AS subject,
           t.name AS topic, st.name AS subtopic,
           e.id AS exercise_id, e.title AS exercise_title,
           COALESCE(e.instructions, '') AS exercise_instructions,
           e.difficulty AS exercise_difficulty,
           latest.status AS review_status,
           latest.observations AS review_observations,
           latest.reviewed_at, latest.reviewer_name
    FROM learning_contents AS lc
    JOIN exercises AS e
      ON e.learning_content_id = lc.id AND e.status = 'draft'
    JOIN questions AS q ON q.exercise_id = e.id
    JOIN subtopics AS st ON st.id = lc.subtopic_id
    JOIN topics AS t ON t.id = st.topic_id
    JOIN subjects AS s ON s.id = t.subject_id
    JOIN school_years AS sy ON sy.id = s.school_year_id
    LEFT JOIN LATERAL (
      SELECT review.status, review.observations, review.reviewed_at,
             teacher.name AS reviewer_name
      FROM curriculum_question_reviews AS review
      JOIN users AS teacher ON teacher.id = review.teacher_id
      WHERE review.question_id = q.id
      ORDER BY review.reviewed_at DESC, review.id DESC
      LIMIT 1
    ) AS latest ON true
    WHERE lc.status IN ('draft', 'in_review')
  )
`;

/** Indica que um ou mais rascunhos mudaram antes da conclusão da revisão. */
export class CurriculumReviewConflictError extends Error {
  constructor() {
    super("Um ou mais rascunhos já não estão disponíveis para revisão.");
    this.name = "CurriculumReviewConflictError";
  }
}

/** Bloqueia o conteúdo durante a edição de um exercício ou pergunta dependente. */
async function updateDraftChild(
  pool: Pool,
  contentId: number,
  updateSql: string,
  values: unknown[],
): Promise<boolean> {
  /** Cliente reservado para bloquear e atualizar o conteúdo em transação. */
  const client: PoolClient = await pool.connect();
  try {
    await client.query("BEGIN");
    /** Conteúdo bloqueado para confirmar que ainda pode ser editado. */
    const content = await client.query(
      `SELECT id
       FROM learning_contents
       WHERE id = $1 AND status IN ('draft', 'in_review')
       FOR UPDATE`,
      [contentId],
    );
    if (content.rowCount !== 1) {
      await client.query("ROLLBACK");
      return false;
    }

    /** Resultado da atualização do exercício ou pergunta dependente. */
    const result = await client.query(updateSql, values);
    await client.query("COMMIT");
    return result.rowCount === 1;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Repositório transacional para a fila de revisão curricular docente. */
export function createCurriculumReviewRepository(
  pool: Pool,
): CurriculumReviewRepository {
  return {
    async list({
      page,
      pageSize,
      status,
      search,
    }: CurriculumReviewListOptions): Promise<CurriculumReviewPage> {
      /** Padrão de pesquisa contém apenas o termo recebido, nunca SQL. */
      const searchPattern = search.length > 0 ? `%${search}%` : null;
      /** Contagens agregadas usadas nos cartões e na paginação filtrada. */
      const countResult = await pool.query<ReviewStatisticsRow>(
        `${pendingQuestionCte}
         SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (
                  WHERE review_status IS NULL
                )::int AS pending,
                COUNT(*) FILTER (
                  WHERE review_status = 'validated'
                )::int AS validated,
                COUNT(*) FILTER (
                  WHERE review_status = 'adjustments_required'
                )::int AS "adjustmentsRequired",
                COUNT(*) FILTER (
                  WHERE review_status = 'rejected'
                )::int AS rejected,
                COUNT(*) FILTER (
                  WHERE (
                    $1::text = 'all'
                    OR COALESCE(review_status, 'pending') = $1
                  )
                  AND (
                    $2::text IS NULL
                    OR prompt ILIKE $2
                    OR content_title ILIKE $2
                    OR exercise_title ILIKE $2
                    OR topic ILIKE $2
                    OR subtopic ILIKE $2
                  )
                )::int AS filtered_total,
                COUNT(DISTINCT content_id)::int AS total_contents,
                MAX(reviewed_at) AS last_reviewed_at
         FROM pending_questions`,
        [status, searchPattern],
      );
      /** Perguntas da página e respetivas avaliações mais recentes. */
      const result = await pool.query<ReviewQuestionRow>(
        `${pendingQuestionCte}
         SELECT id, prompt, type, options, correct_answer, explanation_answer,
                score, content_id, content_title, content_explanation,
                content_examples, learning_objectives, content_difficulty,
                content_status, created_at, school_year, subject, topic, subtopic,
                exercise_id, exercise_title, exercise_instructions,
                exercise_difficulty, review_status, review_observations,
                reviewed_at, reviewer_name
         FROM pending_questions
         WHERE (
            $3::text = 'all'
            OR COALESCE(review_status, 'pending') = $3
         )
         AND (
            $4::text IS NULL
            OR prompt ILIKE $4
            OR content_title ILIKE $4
            OR exercise_title ILIKE $4
            OR topic ILIKE $4
            OR subtopic ILIKE $4
         )
         ORDER BY created_at, content_id, exercise_id, id
         LIMIT $1 OFFSET $2`,
        [pageSize, (page - 1) * pageSize, status, searchPattern],
      );
      /** Estatísticas normalizadas para o contrato público da API. */
      const counts = countResult.rows[0];
      const stats: CurriculumReviewStatistics = {
        total: counts?.total ?? 0,
        pending: counts?.pending ?? 0,
        validated: counts?.validated ?? 0,
        adjustmentsRequired: counts?.adjustmentsRequired ?? 0,
        rejected: counts?.rejected ?? 0,
        lastReviewedAt: counts?.last_reviewed_at?.toISOString() ?? null,
      };

      return {
        items: result.rows.map((row) => ({
          id: row.id,
          prompt: row.prompt,
          type: row.type,
          options: row.options,
          correctAnswer: row.correct_answer,
          explanationAnswer: row.explanation_answer,
          score: row.score,
          contentId: row.content_id,
          contentTitle: row.content_title,
          contentExplanation: row.content_explanation,
          contentExamples: row.content_examples,
          learningObjectives: row.learning_objectives,
          contentDifficulty: row.content_difficulty,
          status: row.content_status,
          createdAt: row.created_at.toISOString(),
          schoolYear: row.school_year,
          subject: row.subject,
          topic: row.topic,
          subtopic: row.subtopic,
          exerciseId: row.exercise_id,
          exerciseTitle: row.exercise_title,
          exerciseInstructions: row.exercise_instructions,
          exerciseDifficulty: row.exercise_difficulty,
          reviewStatus: row.review_status ?? "pending",
          reviewObservations: row.review_observations,
          reviewedAt: row.reviewed_at?.toISOString() ?? null,
          reviewerName: row.reviewer_name,
        })),
        total: counts?.filtered_total ?? 0,
        totalContents: counts?.total_contents ?? 0,
        page,
        pageSize,
        stats,
      };
    },

    async saveAssessment(
      questionId: number,
      teacherId: number,
      status: CurriculumReviewAssessmentStatus,
      observations: string | null,
    ): Promise<CurriculumReviewSaveResult | null> {
      /** Cliente reservado para impedir avaliações após a saída da fila. */
      const client: PoolClient = await pool.connect();
      try {
        await client.query("BEGIN");
        /** Conteúdo bloqueado para sincronizar a decisão com publicação/rejeição. */
        const content = await client.query(
          `SELECT lc.id
           FROM questions AS q
           JOIN exercises AS e ON e.id = q.exercise_id
           JOIN learning_contents AS lc ON lc.id = e.learning_content_id
           WHERE q.id = $1 AND e.status = 'draft'
             AND lc.status IN ('draft', 'in_review')
           FOR UPDATE OF lc`,
          [questionId],
        );
        if (content.rowCount !== 1) {
          await client.query("ROLLBACK");
          return null;
        }

        /** Avaliação acrescentada ao histórico imutável da pergunta. */
        const result = await client.query<{
          id: number;
          status: CurriculumReviewAssessmentStatus;
          observations: string | null;
          reviewed_at: Date;
        }>(
          `INSERT INTO curriculum_question_reviews
             (question_id, teacher_id, status, observations)
           VALUES ($1, $2, $3, $4)
           RETURNING id, status, observations, reviewed_at`,
          [questionId, teacherId, status, observations],
        );
        const assessment = result.rows[0];
        if (!assessment) {
          throw new Error("A avaliação da pergunta não foi persistida.");
        }
        await client.query("COMMIT");

        return {
          id: assessment.id,
          status: assessment.status,
          observations: assessment.observations,
          reviewedAt: assessment.reviewed_at.toISOString(),
        };
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },

    async listHistory(
      questionId: number,
    ): Promise<CurriculumReviewHistoryEntry[] | null> {
      /** Confirma que a pergunta continua na fila curricular do professor. */
      const question = await pool.query(
        `SELECT q.id
         FROM questions AS q
         JOIN exercises AS e ON e.id = q.exercise_id
         JOIN learning_contents AS lc ON lc.id = e.learning_content_id
         WHERE q.id = $1 AND e.status = 'draft'
           AND lc.status IN ('draft', 'in_review')`,
        [questionId],
      );
      if (question.rowCount !== 1) return null;

      /** Histórico ordenado cronologicamente para apresentação no painel. */
      const result = await pool.query<ReviewHistoryRow>(
        `SELECT review.id, review.status, review.observations,
                review.reviewed_at, teacher.name AS "reviewerName"
         FROM curriculum_question_reviews AS review
         JOIN users AS teacher ON teacher.id = review.teacher_id
         WHERE review.question_id = $1
         ORDER BY review.reviewed_at DESC, review.id DESC`,
        [questionId],
      );
      return result.rows.map((row) => ({
        ...row,
        reviewedAt: row.reviewed_at.toISOString(),
      }));
    },

    async updateContent(id, content) {
      /** Resultado da atualização dos campos editáveis do conteúdo. */
      const result = await pool.query(
        `UPDATE learning_contents
         SET title = $2, explanation = $3, examples = $4::jsonb,
             learning_objectives = $5::jsonb, difficulty = $6,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $1 AND status IN ('draft', 'in_review')
         RETURNING id`,
        [
          id,
          content.title,
          content.explanation,
          JSON.stringify(content.examples),
          JSON.stringify(content.learningObjectives),
          content.difficulty,
        ],
      );
      return result.rowCount === 1;
    },

    async updateQuestion(contentId, questionId, question) {
      return updateDraftChild(
        pool,
        contentId,
        `UPDATE questions AS q
         SET prompt = $3, type = $4, options = $5::jsonb,
             correct_answer = $6::jsonb, explanation_answer = $7,
             score = $8
         FROM exercises AS e
         WHERE q.id = $2 AND q.exercise_id = e.id
           AND e.learning_content_id = $1 AND e.status = 'draft'
         RETURNING q.id`,
        [
          contentId,
          questionId,
          question.prompt,
          question.type,
          JSON.stringify(question.options),
          JSON.stringify(question.correctAnswer),
          question.explanationAnswer,
          question.score,
        ],
      );
    },

    async updateExercise(contentId, exerciseId, exercise) {
      return updateDraftChild(
        pool,
        contentId,
        `UPDATE exercises AS e
         SET title = $3, instructions = $4, difficulty = $5
         WHERE e.id = $2 AND e.learning_content_id = $1
           AND e.status = 'draft'
         RETURNING e.id`,
        [
          contentId,
          exerciseId,
          exercise.title,
          exercise.instructions,
          exercise.difficulty,
        ],
      );
    },

    async decide(ids, decision) {
      /** Cliente reservado para aplicar a decisão de revisão atomicamente. */
      const client = await pool.connect();
      /** Estado final correspondente à decisão docente recebida. */
      const status = decision === "approve" ? "published" : "archived";
      try {
        await client.query("BEGIN");
        /** Conteúdos atualizados que ainda estavam disponíveis para revisão. */
        const result = await client.query<{ id: number }>(
          `UPDATE learning_contents
           SET status = $2, updated_at = CURRENT_TIMESTAMP
           WHERE id = ANY($1::integer[])
             AND status IN ('draft', 'in_review')
           RETURNING id`,
          [ids, status],
        );
        if (result.rowCount !== ids.length) {
          throw new CurriculumReviewConflictError();
        }

        await client.query(
          `UPDATE exercises
           SET status = $2
           WHERE learning_content_id = ANY($1::integer[])
             AND status = 'draft'`,
          [ids, status],
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
  };
}
