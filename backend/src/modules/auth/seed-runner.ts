import type { Pool } from "pg";

/** Executa o seed SQL com o hash docente apenas na sessão PostgreSQL atual. */
export async function executeSeed(
  pool: Pool,
  passwordHash: string,
  seedSql: string,
): Promise<void> {
  /** Cliente reservado para executar o seed na mesma sessão PostgreSQL. */
  const client = await pool.connect();
  let sessionConfigured = false;
  try {
    await client.query(
      "SELECT set_config('app.teacher_password_hash', $1, false)",
      [passwordHash],
    );
    sessionConfigured = true;
    await client.query(seedSql);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      throw new AggregateError(
        [error, rollbackError],
        "O seed falhou e a transação não pôde ser revertida.",
      );
    }
    throw error;
  } finally {
    try {
      if (sessionConfigured) {
        await client.query("RESET app.teacher_password_hash");
      }
    } finally {
      client.release();
    }
  }
}
