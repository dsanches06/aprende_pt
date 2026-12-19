import type { Pool, PoolClient } from "pg";
import type {
  StudentAnswerResult,
  StudentAttemptHistory,
  StudentExerciseQuestion,
  StudentLearningContent,
  StudentLearningProgress,
  StudentLearningRepository,
  StudentQuestionType,
} from "./student-learning.types.js";
import { InvalidStudentSubmissionError } from "./student-learning.types.js";

type PublishedExerciseQuestionRow = StudentExerciseQuestion & {
  exerciseId: number;
  title: string;
  instructions: string | null;
  difficulty: "easy" | "medium" | "hard";
};

type GradingQuestionRow = {
  id: number;
  type: StudentQuestionType;
  options: string[] | null;
  correct_answer: string | boolean;
  score: number | string;
};

type LockedExerciseRow = {
  id: number;
  subtopic_id: number;
};

type LearningProgressRow = Omit<
  StudentLearningProgress,
  "completionPercentage" | "lastActivityAt"
> & {
  completionPercentage: number | string;
  lastActivityAt: Date | string | null;
};

type AssessmentHistoryRow = {
  assessmentId: number;
  exerciseId: number;
  attempt: number;
  status: StudentAttemptHistory["status"];
  score: number | string | null;
  maxScore: number | string | null;
  startedAt: Date | string | null;
  completedAt: Date | string | null;
};

type AnswerHistoryRow = {
  assessmentId: number;
  questionId: number;
  answer: string | boolean;
  correct: boolean | null;
  scoreAwarded: number | string;
  feedback: string | null;
  answeredAt: Date | string;
};

function toIsoString(value: Date | string): string;
function toIsoString(value: Date | string | null): string | null;
function toIsoString(value: Date | string | null): string | null {
  if (value === null) {
    return null;
  }
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function isCorrectAnswer(
  question: GradingQuestionRow,
  answer: string | boolean,
): boolean | null {
  if (question.type === "free_response") {
    return null;
  }
  return answer === question.correct_answer;
}

function validateAnswerType(
  question: GradingQuestionRow,
  answer: string | boolean,
): void {
  const validAnswer =
    question.type === "multiple_choice"
      ? typeof answer === "string" &&
        question.options !== null &&
        question.options.includes(answer)
      : question.type === "true_false"
        ? typeof answer === "boolean"
        : typeof answer === "string";
  if (!validAnswer) {
    throw new InvalidStudentSubmissionError(
      `A resposta da pergunta ${question.id} não corresponde ao formato esperado.`,
    );
  }
}

function answerFeedback(correct: boolean | null): string {
  if (correct === null) {
    return "Resposta aberta guardada; precisa de avaliação.";
  }
  return correct ? "Resposta correta." : "Resposta incorreta.";
}

async function updateLearningProgress(
  client: PoolClient,
  userId: number,
  subtopicId: number,
): Promise<void> {
  await client.query(
    `WITH published_exercises AS (
       SELECT e.id
       FROM exercises AS e
       JOIN learning_contents AS lc ON lc.id = e.learning_content_id
       WHERE e.subtopic_id = $2
         AND e.status = 'published'
         AND lc.status = 'published'
     ),
     latest_assessments AS (
       SELECT DISTINCT ON (a.exercise_id)
              a.exercise_id, a.score, a.max_score
       FROM assessments AS a
       JOIN published_exercises AS pe ON pe.id = a.exercise_id
       WHERE a.user_id = $1 AND a.status = 'completed'
       ORDER BY a.exercise_id, a.attempt DESC
     ),
     progress_summary AS (
       SELECT
         (SELECT COUNT(*) FROM published_exercises)::integer AS total_count,
         COUNT(la.exercise_id)::integer AS completed_count,
         COALESCE(SUM(la.score), 0) AS score_sum,
         COALESCE(SUM(la.max_score), 0) AS max_score_sum
       FROM latest_assessments AS la
     )
     INSERT INTO learning_progress
       (user_id, subtopic_id, completion_percentage, mastery_level,
        last_activity_at, updated_at)
     SELECT
       $1,
       $2,
       CASE
         WHEN total_count = 0 THEN 0
         ELSE ROUND(completed_count * 100.0 / total_count, 2)
       END,
       CASE
         WHEN completed_count = 0 THEN 'not_started'
         WHEN completed_count = total_count
           AND max_score_sum > 0
           AND score_sum / max_score_sum >= 0.8 THEN 'mastered'
         ELSE 'in_progress'
       END,
       CURRENT_TIMESTAMP,
       CURRENT_TIMESTAMP
     FROM progress_summary
     ON CONFLICT (user_id, subtopic_id) DO UPDATE
     SET completion_percentage = EXCLUDED.completion_percentage,
         mastery_level = EXCLUDED.mastery_level,
         last_activity_at = EXCLUDED.last_activity_at,
         updated_at = CURRENT_TIMESTAMP`,
    [userId, subtopicId],
  );
}

/** Repositório PostgreSQL de conteúdos, exercícios e tentativas dos alunos. */
export function createStudentLearningRepository(
  pool: Pool,
): StudentLearningRepository {
  return {
    async listPublishedContents(schoolYearId) {
      const result = await pool.query<StudentLearningContent>(
        `SELECT lc.id, lc.title, lc.explanation,
                COALESCE(lc.examples, '[]'::jsonb) AS examples,
                lc.learning_objectives AS "learningObjectives",
                lc.difficulty, s.name AS subject, t.name AS topic,
                st.name AS subtopic,
                COALESCE((
                  SELECT jsonb_agg(
                    jsonb_build_object(
                      'id', e.id,
                      'title', e.title,
                      'difficulty', e.difficulty
                    ) ORDER BY e.id
                  )
                  FROM exercises AS e
                  WHERE e.learning_content_id = lc.id
                    AND e.status = 'published'
                ), '[]'::jsonb) AS exercises
         FROM learning_contents AS lc
         JOIN subtopics AS st ON st.id = lc.subtopic_id
         JOIN topics AS t ON t.id = st.topic_id
         JOIN subjects AS s ON s.id = t.subject_id
         WHERE s.school_year_id = $1
           AND lc.status = 'published'
         ORDER BY s.name, t.display_order, st.display_order, lc.id`,
        [schoolYearId],
      );
      return result.rows;
    },

    async findPublishedExercise(schoolYearId, exerciseId) {
      const result = await pool.query<PublishedExerciseQuestionRow>(
        `SELECT e.id AS "exerciseId", e.title,
                COALESCE(e.instructions, '') AS instructions,
                e.difficulty, q.id, q.prompt, q.type, q.options, q.score
         FROM exercises AS e
         JOIN learning_contents AS lc ON lc.id = e.learning_content_id
         JOIN subtopics AS st ON st.id = e.subtopic_id
         JOIN topics AS t ON t.id = st.topic_id
         JOIN subjects AS s ON s.id = t.subject_id
         JOIN questions AS q ON q.exercise_id = e.id
         WHERE e.id = $1
           AND s.school_year_id = $2
           AND e.status = 'published'
           AND lc.status = 'published'
         ORDER BY q.display_order`,
        [exerciseId, schoolYearId],
      );
      const rows = result.rows;
      const first = rows[0];
      if (!first) {
        return null;
      }

      return {
        id: first.exerciseId,
        title: first.title,
        instructions: first.instructions ?? "",
        difficulty: first.difficulty,
        questions: rows.map(({ id, prompt, type, options, score }) => ({
          id,
          prompt,
          type,
          options,
          score: Number(score),
        })),
      };
    },

    async submitAttempt(userId, schoolYearId, exerciseId, answers) {
      const client = await pool.connect();
      let transactionStarted = false;
      try {
        await client.query("BEGIN");
        transactionStarted = true;
        const exerciseResult = await client.query<LockedExerciseRow>(
          `SELECT e.id, e.subtopic_id
           FROM exercises AS e
           JOIN learning_contents AS lc ON lc.id = e.learning_content_id
           JOIN subtopics AS st ON st.id = e.subtopic_id
           JOIN topics AS t ON t.id = st.topic_id
           JOIN subjects AS s ON s.id = t.subject_id
           WHERE e.id = $1
             AND s.school_year_id = $2
             AND e.status = 'published'
             AND lc.status = 'published'
           FOR UPDATE OF e`,
          [exerciseId, schoolYearId],
        );
        const exercise = exerciseResult.rows[0];
        if (!exercise) {
          await client.query("ROLLBACK");
          transactionStarted = false;
          return null;
        }

        const questionResult = await client.query<GradingQuestionRow>(
          `SELECT id, type, options, correct_answer, score
           FROM questions
           WHERE exercise_id = $1
           ORDER BY display_order
           FOR SHARE`,
          [exerciseId],
        );
        const questions = questionResult.rows;
        const answersByQuestion = new Map(
          answers.map((answer) => [answer.questionId, answer.answer]),
        );
        if (
          questions.length === 0 ||
          answers.length !== questions.length ||
          answersByQuestion.size !== answers.length ||
          questions.some((question) => !answersByQuestion.has(question.id))
        ) {
          throw new InvalidStudentSubmissionError(
            "É necessário responder uma vez a cada pergunta do exercício.",
          );
        }

        const gradedAnswers: Array<{
          question: GradingQuestionRow;
          answer: string | boolean;
          result: StudentAnswerResult;
        }> = [];
        for (const question of questions) {
          const answer = answersByQuestion.get(question.id);
          if (answer === undefined) {
            throw new InvalidStudentSubmissionError(
              "A submissão contém uma pergunta inválida.",
            );
          }
          validateAnswerType(question, answer);
          const correct = isCorrectAnswer(question, answer);
          const score = Number(question.score);
          const scoreAwarded = correct === true ? score : 0;
          gradedAnswers.push({
            question,
            answer,
            result: {
              questionId: question.id,
              correct,
              scoreAwarded,
              feedback: answerFeedback(correct),
            },
          });
        }

        const score = gradedAnswers.reduce(
          (total, graded) => total + graded.result.scoreAwarded,
          0,
        );
        const maxScore = gradedAnswers.reduce(
          (total, graded) => total + Number(graded.question.score),
          0,
        );
        const attemptResult = await client.query<{
          id: number;
          attempt: number;
        }>(
          `INSERT INTO assessments
             (user_id, exercise_id, attempt, status, score, max_score,
              started_at, completed_at)
           SELECT $1, $2, COALESCE(MAX(attempt), 0) + 1, 'completed', $3, $4,
                  CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
           FROM assessments
           WHERE user_id = $1 AND exercise_id = $2
           RETURNING id, attempt`,
          [userId, exerciseId, score, maxScore],
        );
        const assessment = attemptResult.rows[0];
        if (!assessment) {
          throw new Error("Não foi possível guardar a tentativa do exercício.");
        }

        for (const graded of gradedAnswers) {
          await client.query(
            `INSERT INTO student_answers
               (assessment_id, question_id, answer, correct, score_awarded, feedback)
             VALUES ($1, $2, $3::jsonb, $4, $5, $6)`,
            [
              assessment.id,
              graded.question.id,
              JSON.stringify(graded.answer),
              graded.result.correct,
              graded.result.scoreAwarded,
              graded.result.feedback,
            ],
          );
        }

        await updateLearningProgress(client, userId, exercise.subtopic_id);
        await client.query("COMMIT");
        transactionStarted = false;
        return {
          assessmentId: assessment.id,
          attempt: assessment.attempt,
          score,
          maxScore,
          pendingReviewCount: gradedAnswers.filter(
            ({ result }) => result.correct === null,
          ).length,
          answers: gradedAnswers.map(({ result }) => result),
        };
      } catch (error) {
        if (transactionStarted) {
          await client.query("ROLLBACK");
        }
        throw error;
      } finally {
        client.release();
      }
    },

    async listProgress(userId, schoolYearId) {
      const result = await pool.query<LearningProgressRow>(
        `SELECT s.name AS subject, t.name AS topic, st.name AS subtopic,
                lp.completion_percentage AS "completionPercentage",
                lp.mastery_level AS "masteryLevel",
                lp.last_activity_at AS "lastActivityAt"
         FROM learning_progress AS lp
         JOIN subtopics AS st ON st.id = lp.subtopic_id
         JOIN topics AS t ON t.id = st.topic_id
         JOIN subjects AS s ON s.id = t.subject_id
         WHERE lp.user_id = $1 AND s.school_year_id = $2
         ORDER BY s.name, t.display_order, st.display_order`,
        [userId, schoolYearId],
      );
      return result.rows.map((row) => ({
        ...row,
        completionPercentage: Number(row.completionPercentage),
        lastActivityAt: toIsoString(row.lastActivityAt),
      }));
    },

    async listAttempts(userId, schoolYearId, exerciseId) {
      const assessments = await pool.query<AssessmentHistoryRow>(
        `SELECT a.id AS "assessmentId", a.exercise_id AS "exerciseId",
                a.attempt, a.status, a.score, a.max_score AS "maxScore",
                a.started_at AS "startedAt", a.completed_at AS "completedAt"
         FROM assessments AS a
         JOIN exercises AS e ON e.id = a.exercise_id
         JOIN subtopics AS st ON st.id = e.subtopic_id
         JOIN topics AS t ON t.id = st.topic_id
         JOIN subjects AS s ON s.id = t.subject_id
         WHERE a.user_id = $1
           AND s.school_year_id = $2
           AND e.id = $3
         ORDER BY a.attempt DESC
         LIMIT 50`,
        [userId, schoolYearId, exerciseId],
      );
      if (assessments.rows.length === 0) {
        return [];
      }

      const assessmentIds = assessments.rows.map((row) => row.assessmentId);
      const answers = await pool.query<AnswerHistoryRow>(
        `SELECT sa.assessment_id AS "assessmentId",
                sa.question_id AS "questionId", sa.answer, sa.correct,
                sa.score_awarded AS "scoreAwarded", sa.feedback,
                sa.answered_at AS "answeredAt"
         FROM student_answers AS sa
         JOIN questions AS q ON q.id = sa.question_id
         WHERE sa.assessment_id = ANY($1::integer[])
         ORDER BY sa.assessment_id, q.display_order`,
        [assessmentIds],
      );
      const answersByAssessment = new Map<number, AnswerHistoryRow[]>();
      for (const answer of answers.rows) {
        const history = answersByAssessment.get(answer.assessmentId) ?? [];
        history.push(answer);
        answersByAssessment.set(answer.assessmentId, history);
      }

      return assessments.rows.map((assessment) => ({
        assessmentId: assessment.assessmentId,
        exerciseId: assessment.exerciseId,
        attempt: assessment.attempt,
        status: assessment.status,
        score: assessment.score === null ? null : Number(assessment.score),
        maxScore:
          assessment.maxScore === null ? null : Number(assessment.maxScore),
        startedAt: toIsoString(assessment.startedAt),
        completedAt: toIsoString(assessment.completedAt),
        answers: (answersByAssessment.get(assessment.assessmentId) ?? []).map(
          (answer) => ({
            questionId: answer.questionId,
            answer: answer.answer,
            correct: answer.correct,
            scoreAwarded: Number(answer.scoreAwarded),
            feedback: answer.feedback,
            answeredAt: toIsoString(answer.answeredAt),
          }),
        ),
      }));
    },
  };
}
