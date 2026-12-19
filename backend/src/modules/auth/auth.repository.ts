import type { Pool } from "pg";
import type { AuthRepository, AuthUser, NewStudent } from "./auth.types.js";

/** Formato snake_case devolvido pela tabela PostgreSQL users. */
type AuthUserRow = {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  user_type: "student" | "teacher";
  status: "active" | "inactive" | "suspended";
};

/** Converte uma linha da base de dados para o modelo usado pela API. */
function mapAuthUser(row: AuthUserRow): AuthUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    userType: row.user_type,
    status: row.status,
  };
}

/** Repositório PostgreSQL dos dados de autenticação dos utilizadores. */
export function createAuthRepository(pool: Pool): AuthRepository {
  /** Procura um utilizador pelo email ou identificador da coluna indicada. */
  async function findBy(
    column: "email" | "id",
    value: string | number,
  ): Promise<AuthUser | null> {
    /** Resultado da consulta autenticada ao utilizador. */
    const result = await pool.query<AuthUserRow>(
      `SELECT id, name, email, password_hash, user_type, status
       FROM users
       WHERE ${column} = $1`,
      [value],
    );
    /** Linha encontrada para conversão ao modelo da API. */
    const row = result.rows[0];
    return row ? mapAuthUser(row) : null;
  }

  return {
    findByEmail: (email) => findBy("email", email),
    findById: (id) => findBy("id", id),
    async createStudent(student: NewStudent) {
      /** Resultado da criação de uma conta com papel de aluno. */
      const result = await pool.query<AuthUserRow>(
        `INSERT INTO users (name, email, password_hash, user_type, status)
         VALUES ($1, $2, $3, 'student', 'active')
         ON CONFLICT (email) DO NOTHING
         RETURNING id, name, email, password_hash, user_type, status`,
        [student.name, student.email, student.passwordHash],
      );
      /** Conta criada, ou ausência de linha se o email já estiver registado. */
      const row = result.rows[0];
      return row ? mapAuthUser(row) : null;
    },
  };
}
