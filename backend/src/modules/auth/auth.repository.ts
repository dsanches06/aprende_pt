import type { Pool } from "pg";
import type { AuthRepository, AuthUser } from "./auth.types.js";

/** Formato snake_case devolvido pela tabela PostgreSQL users. */
type AuthUserRow = {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  user_type: "student" | "teacher";
  status: "active" | "inactive" | "suspended";
};

/** Repositório PostgreSQL dos dados de autenticação dos utilizadores. */
export function createAuthRepository(pool: Pool): AuthRepository {
  async function findBy(
    column: "email" | "id",
    value: string | number,
  ): Promise<AuthUser | null> {
    const result = await pool.query<AuthUserRow>(
      `SELECT id, name, email, password_hash, user_type, status
       FROM users
       WHERE ${column} = $1`,
      [value],
    );
    const row = result.rows[0];
    if (!row) {
      return null;
    }

    return {
      id: row.id,
      name: row.name,
      email: row.email,
      passwordHash: row.password_hash,
      userType: row.user_type,
      status: row.status,
    };
  }

  return {
    findByEmail: (email) => findBy("email", email),
    findById: (id) => findBy("id", id),
  };
}
