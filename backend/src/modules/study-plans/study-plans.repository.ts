import type { Pool, PoolClient } from "pg";
import type {
  CreateStudyPlanInput,
  StudyPlanCompetency,
  StudyPlanDetail,
  StudyPlanLearningObjective,
  StudyPlanListItem,
  StudyPlanRepository,
  StudyPlanResource,
  StudyPlanSchoolYear,
  StudyPlanSession,
  StudyPlanSubtopic,
  StudyPlanStudentOption,
  StudyPlanTopic,
  StudyPlanTopicSummary,
  StudyPlanUpdateResult,
} from "./study-plans.types.js";

type CurriculumRow = {
  school_year_id: number;
  school_year_name: string;
  school_year_level: string;
  subject_id: number | null;
  subject_name: string | null;
  topic_id: number | null;
  topic_name: string | null;
  topic_description: string | null;
  subtopic_id: number | null;
  subtopic_name: string | null;
  subtopic_description: string | null;
  learning_objective_id: number | null;
  learning_objective_code: string | null;
  learning_objective_description: string | null;
  learning_objective_status: StudyPlanLearningObjective["status"] | null;
};

type StudyPlanRow = {
  id: number;
  title: string;
  goal: string | null;
  observations: string | null;
  week_observations: string[];
  purpose: StudyPlanListItem["purpose"];
  status: StudyPlanListItem["status"];
  type: StudyPlanListItem["type"];
  duration_weeks: number;
  start_date: string | Date;
  end_date: string | Date | null;
  ai_generated: boolean;
  audience_type: StudyPlanListItem["audienceType"];
  audience_label: string | null;
  subject_id: number;
  subject: string;
  school_year_id: number;
  school_year: string;
  school_year_level: string;
  topics: StudyPlanTopicSummary[];
  session_count: number;
  assigned_student_count: number;
  completed_session_count: number;
  created_at: Date;
};

type StudyPlanSessionRow = {
  id: number;
  topic_id: number;
  subtopic_id: number;
  topic: string;
  subtopic: string;
  title: string;
  description: string | null;
  study_date: string | Date;
  duration_minutes: number;
  status: StudyPlanSession["status"];
};

type StudyPlanStudentRow = StudyPlanStudentOption;
type StudyPlanObjectiveRow = {
  id: number;
  code: string | null;
  description: string;
  status: StudyPlanLearningObjective["status"];
  subtopic: string;
};
type StudyPlanCompetencyRow = StudyPlanCompetency;
type StudyPlanResourceRow = Pick<
  StudyPlanResource,
  | "id"
  | "title"
  | "description"
  | "subject"
  | "schoolYear"
  | "resourceType"
  | "url"
> & {
  storage_key: string | null;
};

const studyPlanSummarySelect = `
  SELECT plan.id, plan.title, plan.goal, plan.observations,
         plan.week_observations, plan.purpose, plan.status, plan.type,
         plan.duration_weeks, plan.start_date, plan.end_date,
         plan.ai_generated, plan.audience_type, plan.audience_label,
         subject.id AS subject_id, subject.name AS subject,
         school_year.id AS school_year_id, school_year.name AS school_year,
         school_year.level AS school_year_level,
         COALESCE(topic_data.topics, '[]'::json) AS topics,
         COALESCE(session_data.session_count, 0)::int AS session_count,
         COALESCE(session_data.completed_count, 0)::int AS completed_session_count,
         COALESCE(student_data.student_count, 0)::int AS assigned_student_count,
         plan.created_at
  FROM study_plans AS plan
  JOIN study_plan_subjects AS plan_subject
    ON plan_subject.study_plan_id = plan.id
  JOIN subjects AS subject ON subject.id = plan_subject.subject_id
  JOIN school_years AS school_year
    ON school_year.id = subject.school_year_id
  LEFT JOIN LATERAL (
    SELECT json_agg(
             json_build_object('id', topic.id, 'name', topic.name)
             ORDER BY selected_topic.display_order, topic.id
           ) AS topics
    FROM study_plan_topics AS selected_topic
    JOIN topics AS topic ON topic.id = selected_topic.topic_id
    WHERE selected_topic.study_plan_id = plan.id
  ) AS topic_data ON true
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS session_count,
           COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_count
    FROM study_sessions
    WHERE study_plan_id = plan.id
  ) AS session_data ON true
  LEFT JOIN LATERAL (
    SELECT COUNT(*)::int AS student_count
    FROM study_plan_students
    WHERE study_plan_id = plan.id
  ) AS student_data ON true`;

function dateString(value: string | Date): string {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value;
}

function mapPlan(row: StudyPlanRow): StudyPlanListItem {
  const sessionCount = row.session_count;
  return {
    id: row.id,
    title: row.title,
    goal: row.goal,
    purpose: row.purpose,
    status: row.status,
    type: row.type,
    durationWeeks: row.duration_weeks,
    startDate: dateString(row.start_date),
    endDate: row.end_date ? dateString(row.end_date) : null,
    aiGenerated: row.ai_generated,
    audienceType: row.audience_type,
    audienceLabel: row.audience_label,
    subjectId: row.subject_id,
    subject: row.subject,
    schoolYearId: row.school_year_id,
    schoolYear: row.school_year,
    schoolYearLevel: row.school_year_level,
    topics: row.topics,
    sessionCount,
    assignedStudentCount: row.assigned_student_count,
    progressPercent:
      sessionCount === 0
        ? 0
        : Math.round((row.completed_session_count / sessionCount) * 100),
    createdAt: row.created_at.toISOString(),
  };
}

async function findPlan(
  pool: Pool,
  teacherId: number,
  id: number,
): Promise<StudyPlanDetail | null> {
  const planResult = await pool.query<StudyPlanRow>(
    `${studyPlanSummarySelect}
     WHERE plan.user_id = $1 AND plan.id = $2`,
    [teacherId, id],
  );
  const planRow = planResult.rows[0];
  if (!planRow) return null;

  const [
    sessionResult,
    studentResult,
    objectiveResult,
    competencyResult,
    resourceResult,
  ] = await Promise.all([
      pool.query<StudyPlanSessionRow>(
        `SELECT session.id, session.topic_id, session.subtopic_id,
                topic.name AS topic, subtopic.name AS subtopic,
                session.title, session.description, session.study_date,
                session.duration_minutes, session.status
         FROM study_sessions AS session
         JOIN topics AS topic ON topic.id = session.topic_id
         JOIN subtopics AS subtopic ON subtopic.id = session.subtopic_id
         WHERE session.study_plan_id = $1
         ORDER BY session.study_date, session.daily_order, session.id`,
        [id],
      ),
      pool.query<StudyPlanStudentRow>(
        `SELECT student.id, student.name, student.email
         FROM study_plan_students AS assigned
         JOIN users AS student ON student.id = assigned.student_id
         WHERE assigned.study_plan_id = $1
         ORDER BY student.name, student.id`,
        [id],
      ),
      pool.query<StudyPlanObjectiveRow>(
        `SELECT objective.id, objective.code, objective.description,
                objective.status, subtopic.name AS subtopic
         FROM study_plan_learning_objectives AS selected
         JOIN learning_objectives AS objective
           ON objective.id = selected.learning_objective_id
         JOIN subtopics AS subtopic ON subtopic.id = objective.subtopic_id
         WHERE selected.study_plan_id = $1
         ORDER BY selected.display_order, objective.id`,
        [id],
      ),
      pool.query<StudyPlanCompetencyRow>(
        `SELECT competency.id, competency.name
         FROM study_plan_competencies AS selected
         JOIN study_competencies AS competency
           ON competency.id = selected.competency_id
         WHERE selected.study_plan_id = $1
         ORDER BY selected.display_order, competency.id`,
        [id],
      ),
      pool.query<StudyPlanResourceRow>(
        `SELECT resource.id, resource.title, resource.description,
                resource.subject, resource.school_year AS "schoolYear",
                resource.resource_type AS "resourceType",
                resource.resource_url AS url,
                resource.storage_key
         FROM study_plan_library_resources AS selected
         JOIN library_resources AS resource
           ON resource.id = selected.library_resource_id
         WHERE selected.study_plan_id = $1
         ORDER BY selected.display_order, resource.id`,
        [id],
      ),
    ]);

  return {
    ...mapPlan(planRow),
    sessions: sessionResult.rows.map((row) => ({
      id: row.id,
      topicId: row.topic_id,
      subtopicId: row.subtopic_id,
      topic: row.topic,
      subtopic: row.subtopic,
      title: row.title,
      description: row.description ?? "",
      date: dateString(row.study_date),
      durationMinutes: row.duration_minutes,
      status: row.status,
    })),
    students: studentResult.rows,
    observations: planRow.observations ?? "",
    weekObservations: planRow.week_observations,
    learningObjectives: objectiveResult.rows,
    competencies: competencyResult.rows,
    resources: resourceResult.rows.map((row) => ({
      id: row.id,
      title: row.title,
      description: row.description,
      subject: row.subject,
      schoolYear: row.schoolYear,
      resourceType: row.resourceType,
      url: row.url,
      fileUrl: row.storage_key ? `/api/library/resources/${row.id}/file` : null,
    })),
  };
}

async function rollback(client: PoolClient): Promise<void> {
  await client.query("ROLLBACK");
}

async function validatePlanReferences(
  client: PoolClient,
  input: CreateStudyPlanInput,
): Promise<{ id: number; school_year_id: number } | null> {
  const subjectResult = await client.query<{
    id: number;
    school_year_id: number;
  }>(
    `SELECT id, school_year_id
     FROM subjects
     WHERE id = $1`,
    [input.subjectId],
  );
  const subject = subjectResult.rows[0];
  if (!subject) return null;

  const topicIds = input.topicSelections.map((selection) => selection.topicId);
  const topicResult = await client.query<{ id: number }>(
    `SELECT id
     FROM topics
     WHERE subject_id = $1 AND id = ANY($2::int[])`,
    [input.subjectId, topicIds],
  );
  if (
    topicResult.rows.length !== topicIds.length ||
    input.sessions.some((session) => !topicIds.includes(session.topicId))
  ) {
    return null;
  }

  const validSubtopicPairs = await client.query<{
    topic_id: number;
    subtopic_id: number;
  }>(
    `SELECT topic.id AS topic_id, subtopic.id AS subtopic_id
     FROM topics AS topic
     JOIN subtopics AS subtopic ON subtopic.topic_id = topic.id
     WHERE topic.subject_id = $1
       AND (topic.id, subtopic.id) IN (
         SELECT selection.topic_id, selection.subtopic_id
         FROM UNNEST($2::int[], $3::int[]) AS selection(topic_id, subtopic_id)
       )`,
    [
      input.subjectId,
      input.sessions.map((session) => session.topicId),
      input.sessions.map((session) => session.subtopicId),
    ],
  );
  if (validSubtopicPairs.rows.length !== input.sessions.length) return null;

  const selectedSubtopicIds = input.topicSelections.flatMap(
    (selection) => selection.subtopicIds,
  );
  const objectiveResult = await client.query<{ id: number }>(
    `SELECT id
     FROM learning_objectives
     WHERE id = ANY($1::int[])
       AND subtopic_id = ANY($2::int[])
       AND status <> 'archived'`,
    [input.learningObjectiveIds, selectedSubtopicIds],
  );
  if (objectiveResult.rows.length !== input.learningObjectiveIds.length) {
    return null;
  }

  const competencyResult = await client.query<{ id: number }>(
    `SELECT id
     FROM study_competencies
     WHERE id = ANY($1::int[]) AND is_active`,
    [input.competencyIds],
  );
  if (competencyResult.rows.length !== input.competencyIds.length) {
    return null;
  }

  const resourceResult = await client.query<{ id: number }>(
    `SELECT id
     FROM library_resources
     WHERE id = ANY($1::int[])`,
    [input.libraryResourceIds],
  );
  if (resourceResult.rows.length !== input.libraryResourceIds.length) {
    return null;
  }

  if (input.audienceType === "students") {
    const studentsResult = await client.query<{ id: number }>(
      `SELECT student.id
       FROM users AS student
       JOIN student_profiles AS profile ON profile.user_id = student.id
       WHERE student.user_type = 'student'
         AND student.status = 'active'
         AND profile.school_year_id = $1
         AND student.id = ANY($2::int[])`,
      [subject.school_year_id, input.studentIds],
    );
    if (studentsResult.rows.length !== input.studentIds.length) return null;
  }

  return subject;
}

export function createStudyPlanRepository(pool: Pool): StudyPlanRepository {
  return {
    async listCompetencies() {
      const result = await pool.query<StudyPlanCompetencyRow>(
        `SELECT id, name
         FROM study_competencies
         WHERE is_active
         ORDER BY display_order, id`,
      );
      return result.rows;
    },

    async listCurriculum(schoolYearId) {
      const result = await pool.query<CurriculumRow>(
        `SELECT school_year.id AS school_year_id,
                school_year.name AS school_year_name,
                school_year.level AS school_year_level,
                subject.id AS subject_id, subject.name AS subject_name,
                topic.id AS topic_id, topic.name AS topic_name,
                topic.description AS topic_description,
                subtopic.id AS subtopic_id, subtopic.name AS subtopic_name,
                subtopic.description AS subtopic_description,
                objective.id AS learning_objective_id,
                objective.code AS learning_objective_code,
                objective.description AS learning_objective_description,
                objective.status AS learning_objective_status
         FROM school_years AS school_year
         LEFT JOIN subjects AS subject
           ON subject.school_year_id = school_year.id
         LEFT JOIN topics AS topic ON topic.subject_id = subject.id
         LEFT JOIN subtopics AS subtopic ON subtopic.topic_id = topic.id
         LEFT JOIN learning_objectives AS objective
           ON objective.subtopic_id = subtopic.id
          AND objective.status <> 'archived'
         WHERE $1::int IS NULL OR school_year.id = $1
         ORDER BY school_year.name, school_year.level, subject.name,
                  topic.display_order, topic.id, subtopic.display_order,
                    subtopic.id, objective.display_order, objective.id`,
        [schoolYearId ?? null],
      );

      const years = new Map<number, StudyPlanSchoolYear>();
      const subjects = new Map<number, StudyPlanSchoolYear["subjects"][number]>();
      const topics = new Map<number, StudyPlanTopic>();
      const subtopics = new Map<number, StudyPlanSubtopic>();
      for (const row of result.rows) {
        let year = years.get(row.school_year_id);
        if (!year) {
          year = {
            id: row.school_year_id,
            name: row.school_year_name,
            level: row.school_year_level,
            subjects: [],
          };
          years.set(year.id, year);
        }
        if (row.subject_id === null || row.subject_name === null) continue;

        let subject = subjects.get(row.subject_id);
        if (!subject) {
          subject = { id: row.subject_id, name: row.subject_name, topics: [] };
          subjects.set(subject.id, subject);
          year.subjects.push(subject);
        }
        if (row.topic_id === null || row.topic_name === null) continue;
        let topic = topics.get(row.topic_id);
        if (!topic) {
          topic = {
            id: row.topic_id,
            name: row.topic_name,
            description: row.topic_description,
            subtopics: [],
          };
          topics.set(topic.id, topic);
          subject.topics.push(topic);
        }
        if (row.subtopic_id === null || row.subtopic_name === null) continue;
        let subtopic = subtopics.get(row.subtopic_id);
        if (!subtopic) {
          subtopic = {
            id: row.subtopic_id,
            name: row.subtopic_name,
            description: row.subtopic_description,
            learningObjectives: [],
          };
          subtopics.set(subtopic.id, subtopic);
          topic.subtopics.push(subtopic);
        }
        if (
          row.learning_objective_id !== null &&
          row.learning_objective_description !== null &&
          row.learning_objective_status !== null
        ) {
          subtopic.learningObjectives.push({
            id: row.learning_objective_id,
            code: row.learning_objective_code,
            description: row.learning_objective_description,
            status: row.learning_objective_status,
          });
        }
      }

      return [...years.values()];
    },

    async listStudents(schoolYearId) {
      const result = await pool.query<StudyPlanStudentOption>(
        `SELECT student.id, student.name, student.email
         FROM users AS student
         JOIN student_profiles AS profile ON profile.user_id = student.id
         WHERE student.user_type = 'student'
           AND student.status = 'active'
           AND profile.school_year_id = $1
         ORDER BY student.name, student.id`,
        [schoolYearId],
      );
      return result.rows;
    },

    async listPlans(teacherId) {
      const result = await pool.query<StudyPlanRow>(
        `${studyPlanSummarySelect}
         WHERE plan.user_id = $1
         ORDER BY plan.created_at DESC, plan.id DESC`,
        [teacherId],
      );
      return result.rows.map(mapPlan);
    },

    async findById(teacherId, id) {
      return findPlan(pool, teacherId, id);
    },

    async create(teacherId, input) {
      const client = await pool.connect();
      let transactionStarted = false;
      try {
        await client.query("BEGIN");
        transactionStarted = true;

        const subject = await validatePlanReferences(client, input);
        if (!subject) {
          await rollback(client);
          transactionStarted = false;
          return null;
        }

        const topicIds = input.topicSelections.map((selection) => selection.topicId);
        const planType =
          input.durationType === "4_weeks"
            ? "weekly"
            : input.durationType === "custom"
              ? "custom"
              : "monthly";
        const planResult = await client.query<{ id: number }>(
          `INSERT INTO study_plans
             (user_id, title, goal, observations, week_observations,
              type, status, purpose, duration_weeks,
              audience_type, audience_label, start_date, end_date, ai_generated)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8, $9, $10,
                   $11, $12, $13, $14)
           RETURNING id`,
          [
            teacherId,
            input.title,
            input.goal,
            input.observations,
            JSON.stringify(input.weekObservations),
            planType,
            input.status,
            input.purpose,
            input.durationWeeks,
            input.audienceType,
            input.audienceLabel,
            input.startDate,
            input.endDate,
            input.aiGenerated,
          ],
        );
        const planId = planResult.rows[0].id;

        await client.query(
          `INSERT INTO study_plan_subjects (study_plan_id, subject_id)
           VALUES ($1, $2)`,
          [planId, input.subjectId],
        );
        await client.query(
          `INSERT INTO study_plan_topics (study_plan_id, topic_id, display_order)
           SELECT $1, selected.topic_id, selected.position - 1
           FROM UNNEST($2::int[]) WITH ORDINALITY
                AS selected(topic_id, position)`,
          [planId, topicIds],
        );
        if (input.learningObjectiveIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_learning_objectives
               (study_plan_id, learning_objective_id, display_order)
             SELECT $1, selected.objective_id, selected.position - 1
             FROM UNNEST($2::int[]) WITH ORDINALITY
                  AS selected(objective_id, position)`,
            [planId, input.learningObjectiveIds],
          );
        }
        if (input.competencyIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_competencies
               (study_plan_id, competency_id, display_order)
             SELECT $1, selected.competency_id, selected.position - 1
             FROM UNNEST($2::int[]) WITH ORDINALITY
                  AS selected(competency_id, position)`,
            [planId, input.competencyIds],
          );
        }
        if (input.libraryResourceIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_library_resources
               (study_plan_id, library_resource_id, display_order)
             SELECT $1, selected.resource_id, selected.position - 1
             FROM UNNEST($2::int[]) WITH ORDINALITY
                  AS selected(resource_id, position)`,
            [planId, input.libraryResourceIds],
          );
        }
        if (input.studentIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_students (study_plan_id, student_id)
             SELECT $1, selected_student.student_id
             FROM UNNEST($2::int[]) AS selected_student(student_id)`,
            [planId, input.studentIds],
          );
        }
        for (const [index, session] of input.sessions.entries()) {
          await client.query(
            `INSERT INTO study_sessions
               (study_plan_id, subject_id, topic_id, subtopic_id, title,
                description, study_date, duration_minutes, daily_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
            [
              planId,
              input.subjectId,
              session.topicId,
              session.subtopicId,
              session.title,
              session.description,
              session.date,
              session.durationMinutes,
              index,
            ],
          );
        }

        await client.query("COMMIT");
        transactionStarted = false;
        return findPlan(pool, teacherId, planId);
      } catch (error) {
        if (transactionStarted) await rollback(client);
        throw error;
      } finally {
        client.release();
      }
    },

    async update(teacherId, id, input): Promise<StudyPlanUpdateResult> {
      const client = await pool.connect();
      let transactionStarted = false;
      let clientReleased = false;
      try {
        await client.query("BEGIN");
        transactionStarted = true;

        const planResult = await client.query<{
          status: StudyPlanListItem["status"];
        }>(
          `SELECT status
           FROM study_plans
           WHERE id = $1 AND user_id = $2
           FOR UPDATE`,
          [id, teacherId],
        );
        const currentPlan = planResult.rows[0];
        if (!currentPlan) {
          await rollback(client);
          transactionStarted = false;
          return { kind: "not_found" };
        }
        if (currentPlan.status !== "draft" && currentPlan.status !== "active") {
          await rollback(client);
          transactionStarted = false;
          return { kind: "not_editable" };
        }

        const subject = await validatePlanReferences(client, input);
        if (!subject) {
          await rollback(client);
          transactionStarted = false;
          return { kind: "invalid_references" };
        }

        const currentSessionsResult = await client.query<{
          id: number;
          status: StudyPlanDetail["sessions"][number]["status"];
        }>(
          `SELECT id, status
           FROM study_sessions
           WHERE study_plan_id = $1
           FOR UPDATE`,
          [id],
        );
        const currentSessions = new Map(
          currentSessionsResult.rows.map((session) => [session.id, session]),
        );
        const submittedSessionIds = new Set(
          input.sessions.flatMap((session) =>
            session.id === undefined ? [] : [session.id],
          ),
        );
        if (
          [...submittedSessionIds].some(
            (sessionId) => !currentSessions.has(sessionId),
          )
        ) {
          await rollback(client);
          transactionStarted = false;
          return { kind: "invalid_references" };
        }

        const removedSessions = currentSessionsResult.rows.filter(
          (session) => !submittedSessionIds.has(session.id),
        );
        if (removedSessions.some((session) => session.status !== "planned")) {
          await rollback(client);
          transactionStarted = false;
          return { kind: "protected_sessions" };
        }

        const topicIds = input.topicSelections.map(
          (selection) => selection.topicId,
        );
        const planType =
          input.durationType === "4_weeks"
            ? "weekly"
            : input.durationType === "custom"
              ? "custom"
              : "monthly";
        await client.query(
          `UPDATE study_plans
           SET title = $3, goal = $4, observations = $5,
               week_observations = $6::jsonb, type = $7, status = $8,
               purpose = $9, duration_weeks = $10, audience_type = $11,
               audience_label = $12, start_date = $13, end_date = $14,
               ai_generated = $15
           WHERE id = $1 AND user_id = $2`,
          [
            id,
            teacherId,
            input.title,
            input.goal,
            input.observations,
            JSON.stringify(input.weekObservations),
            planType,
            input.status,
            input.purpose,
            input.durationWeeks,
            input.audienceType,
            input.audienceLabel,
            input.startDate,
            input.endDate,
            input.aiGenerated,
          ],
        );

        await client.query(
          "DELETE FROM study_plan_subjects WHERE study_plan_id = $1",
          [id],
        );
        await client.query(
          `INSERT INTO study_plan_subjects (study_plan_id, subject_id)
           VALUES ($1, $2)`,
          [id, input.subjectId],
        );

        await client.query(
          "DELETE FROM study_plan_topics WHERE study_plan_id = $1",
          [id],
        );
        await client.query(
          `INSERT INTO study_plan_topics (study_plan_id, topic_id, display_order)
           SELECT $1, selected.topic_id, selected.position - 1
           FROM UNNEST($2::int[]) WITH ORDINALITY
                AS selected(topic_id, position)`,
          [id, topicIds],
        );

        await client.query(
          "DELETE FROM study_plan_learning_objectives WHERE study_plan_id = $1",
          [id],
        );
        if (input.learningObjectiveIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_learning_objectives
               (study_plan_id, learning_objective_id, display_order)
             SELECT $1, selected.objective_id, selected.position - 1
             FROM UNNEST($2::int[]) WITH ORDINALITY
                  AS selected(objective_id, position)`,
            [id, input.learningObjectiveIds],
          );
        }

        await client.query(
          "DELETE FROM study_plan_competencies WHERE study_plan_id = $1",
          [id],
        );
        if (input.competencyIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_competencies
               (study_plan_id, competency_id, display_order)
             SELECT $1, selected.competency_id, selected.position - 1
             FROM UNNEST($2::int[]) WITH ORDINALITY
                  AS selected(competency_id, position)`,
            [id, input.competencyIds],
          );
        }

        await client.query(
          "DELETE FROM study_plan_library_resources WHERE study_plan_id = $1",
          [id],
        );
        if (input.libraryResourceIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_library_resources
               (study_plan_id, library_resource_id, display_order)
             SELECT $1, selected.resource_id, selected.position - 1
             FROM UNNEST($2::int[]) WITH ORDINALITY
                  AS selected(resource_id, position)`,
            [id, input.libraryResourceIds],
          );
        }

        await client.query(
          "DELETE FROM study_plan_students WHERE study_plan_id = $1",
          [id],
        );
        if (input.studentIds.length > 0) {
          await client.query(
            `INSERT INTO study_plan_students (study_plan_id, student_id)
             SELECT $1, selected_student.student_id
             FROM UNNEST($2::int[]) AS selected_student(student_id)`,
            [id, input.studentIds],
          );
        }

        if (removedSessions.length > 0) {
          await client.query(
            `DELETE FROM study_sessions
             WHERE study_plan_id = $1 AND id = ANY($2::int[])`,
            [id, removedSessions.map((session) => session.id)],
          );
        }
        for (const [index, session] of input.sessions.entries()) {
          if (session.id === undefined) {
            await client.query(
              `INSERT INTO study_sessions
                 (study_plan_id, subject_id, topic_id, subtopic_id, title,
                  description, study_date, duration_minutes, daily_order)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
              [
                id,
                input.subjectId,
                session.topicId,
                session.subtopicId,
                session.title,
                session.description,
                session.date,
                session.durationMinutes,
                index,
              ],
            );
          } else {
            await client.query(
              `UPDATE study_sessions
               SET subject_id = $3, topic_id = $4, subtopic_id = $5,
                   title = $6, description = $7, study_date = $8,
                   duration_minutes = $9, daily_order = $10
               WHERE study_plan_id = $1 AND id = $2`,
              [
                id,
                session.id,
                input.subjectId,
                session.topicId,
                session.subtopicId,
                session.title,
                session.description,
                session.date,
                session.durationMinutes,
                index,
              ],
            );
          }
        }

        await client.query("COMMIT");
        transactionStarted = false;
        client.release();
        clientReleased = true;
        const updatedPlan = await findPlan(pool, teacherId, id);
        if (!updatedPlan) {
          throw new Error("O plano atualizado não pôde ser carregado.");
        }
        return { kind: "updated", plan: updatedPlan };
      } catch (error) {
        if (transactionStarted) await rollback(client);
        throw error;
      } finally {
        if (!clientReleased) client.release();
      }
    },
  };
}
