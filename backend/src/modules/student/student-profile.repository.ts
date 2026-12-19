import type { Pool } from "pg";
import type {
  SchoolYear,
  StudentProfile,
  StudentProfileInput,
  StudentProfileRepository,
} from "./student-profile.types.js";

/** Linha devolvida pelo PostgreSQL ao carregar dados do perfil escolar. */
type StudentProfileRow = {
  user_id: number;
  school_year_id: number;
  school_year_name: string;
  school_year_level: string;
  academic_goal: string | null;
  learning_preferences: Record<string, unknown> | null;
};

/** Converte os aliases SQL para a representação pública do perfil. */
function mapStudentProfile(row: StudentProfileRow): StudentProfile {
  return {
    userId: row.user_id,
    schoolYear: {
      id: row.school_year_id,
      name: row.school_year_name,
      level: row.school_year_level,
    },
    academicGoal: row.academic_goal,
    learningPreferences: row.learning_preferences,
  };
}

/** Repositório PostgreSQL de perfis de aluno e anos escolares. */
export function createStudentProfileRepository(
  pool: Pool,
): StudentProfileRepository {
  return {
    async listSchoolYears(): Promise<SchoolYear[]> {
      /** Anos escolares disponíveis ordenados para apresentação. */
      const result = await pool.query<SchoolYear>(
        `SELECT id, name, level
         FROM school_years
         ORDER BY name, level, id`,
      );
      return result.rows;
    },

    async findByUserId(userId: number): Promise<StudentProfile | null> {
      /** Resultado da consulta ao perfil associado à conta. */
      const result = await pool.query<StudentProfileRow>(
        `SELECT sp.user_id, sp.school_year_id,
                sy.name AS school_year_name, sy.level AS school_year_level,
                sp.academic_goal, sp.learning_preferences
         FROM student_profiles AS sp
         JOIN school_years AS sy ON sy.id = sp.school_year_id
         WHERE sp.user_id = $1`,
        [userId],
      );
      /** Linha encontrada para conversão ao modelo público. */
      const row = result.rows[0];
      return row ? mapStudentProfile(row) : null;
    },

    async save(
      userId: number,
      profile: StudentProfileInput,
    ): Promise<StudentProfile | null> {
      /** Perfil inserido ou atualizado, incluindo os dados do ano escolar. */
      const result = await pool.query<StudentProfileRow>(
        `WITH saved AS (
           INSERT INTO student_profiles
             (user_id, school_year_id, academic_goal, learning_preferences)
           SELECT $1, sy.id, $3, $4::jsonb
           FROM school_years AS sy
           WHERE sy.id = $2
           ON CONFLICT (user_id) DO UPDATE
           SET school_year_id = EXCLUDED.school_year_id,
               academic_goal = EXCLUDED.academic_goal,
               learning_preferences = EXCLUDED.learning_preferences,
               updated_at = CURRENT_TIMESTAMP
           RETURNING user_id, school_year_id, academic_goal, learning_preferences
         )
         SELECT saved.user_id, saved.school_year_id,
                sy.name AS school_year_name, sy.level AS school_year_level,
                saved.academic_goal, saved.learning_preferences
         FROM saved
         JOIN school_years AS sy ON sy.id = saved.school_year_id`,
        [
          userId,
          profile.schoolYearId,
          profile.academicGoal,
          JSON.stringify(profile.learningPreferences),
        ],
      );
      /** Linha persistida usada para devolver o perfil atualizado. */
      const row = result.rows[0];
      return row ? mapStudentProfile(row) : null;
    },
  };
}
