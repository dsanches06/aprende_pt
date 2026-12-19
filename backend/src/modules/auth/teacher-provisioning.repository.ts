import type { Pool } from "pg";

type NewTeacher = {
  name: string;
  email: string;
  passwordHash: string;
};

/** Cria a única conta docente permitida para a demonstração do portfólio. */
export async function createSingleTeacher(
  pool: Pool,
  teacher: NewTeacher,
): Promise<number> {
  const existingTeacher = await pool.query<{ id: number }>(
    `SELECT id
     FROM users
     WHERE user_type = 'teacher'
     LIMIT 1`,
  );
  if (existingTeacher.rows[0]) {
    throw new Error(
      "A única conta teacher já existe; não foi criada nem alterada outra conta.",
    );
  }

  const result = await pool.query<{ id: number }>(
    `INSERT INTO users (name, email, password_hash, user_type, status)
     VALUES ($1, $2, $3, 'teacher', 'active')
     ON CONFLICT (email) DO NOTHING
     RETURNING id`,
    [teacher.name, teacher.email, teacher.passwordHash],
  );
  const user = result.rows[0];
  if (!user) {
    throw new Error("Já existe uma conta com este email; nenhuma conta foi alterada.");
  }
  return user.id;
}
