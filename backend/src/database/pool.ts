import { Pool } from "pg";

/** Cria o pool PostgreSQL a partir de uma URL de ligação. */
export function createDatabasePool(connectionString: string): Pool {
  return new Pool({ connectionString });
}
