import type { Pool, PoolClient } from "pg";
import type {
  CurriculumReviewContent,
  CurriculumReviewRepository,
} from "./curriculum-review.types.js";

/** Linha SQL de conteúdo de revisão antes de normalizar os campos públicos. */
type ReviewContentRow = Omit<
  CurriculumReviewContent,
  | "createdAt"
  | "schoolYear"
  | "subject"
  | "topic"
  | "subtopic"
> & {
  created_at: Date;
  school_year: string;
  subject: string;
  topic: string;
  subtopic: string;
};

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
    async list() {
      /** Conteúdos e campos associados pendentes de revisão docente. */
      const result = await pool.query<ReviewContentRow>(
        `SELECT lc.id, lc.title, lc.explanation,
                COALESCE(lc.examples, '[]'::jsonb) AS examples,
                lc.learning_objectives AS "learningObjectives",
                lc.difficulty, lc.status, lc.created_at,
                sy.name AS school_year, s.name AS subject,
                t.name AS topic, st.name AS subtopic,
                COALESCE((
                  SELECT jsonb_agg(
                    jsonb_build_object(
                      'id', e.id,
                      'title', e.title,
                      'instructions', COALESCE(e.instructions, ''),
                      'difficulty', e.difficulty,
                      'questions', COALESCE((
                        SELECT jsonb_agg(
                          jsonb_build_object(
                            'id', q.id,
                            'prompt', q.prompt,
                            'type', q.type,
                            'options', q.options,
                            'correctAnswer', q.correct_answer,
                            'explanationAnswer', COALESCE(q.explanation_answer, ''),
                            'score', q.score
                          ) ORDER BY q.display_order
                        )
                        FROM questions AS q
                        WHERE q.exercise_id = e.id
                      ), '[]'::jsonb)
                    ) ORDER BY e.id
                  )
                  FROM exercises AS e
                  WHERE e.learning_content_id = lc.id
                    AND e.status = 'draft'
                ), '[]'::jsonb) AS exercises
         FROM learning_contents AS lc
         JOIN subtopics AS st ON st.id = lc.subtopic_id
         JOIN topics AS t ON t.id = st.topic_id
         JOIN subjects AS s ON s.id = t.subject_id
         JOIN school_years AS sy ON sy.id = s.school_year_id
         WHERE lc.status IN ('draft', 'in_review')
         ORDER BY lc.created_at, lc.id
         LIMIT 100`,
      );

      return result.rows.map((row) => ({
        ...row,
        createdAt: row.created_at.toISOString(),
        schoolYear: row.school_year,
        subject: row.subject,
        topic: row.topic,
        subtopic: row.subtopic,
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
