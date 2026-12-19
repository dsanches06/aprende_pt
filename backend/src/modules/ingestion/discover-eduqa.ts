import { createDatabasePool } from "../../database/pool.js";
import {
  discoverEduqaSource,
  EDUQA_ARCHIVE_URL,
} from "./connectors/eduqa.connector.js";
import { runSourceDiscovery } from "./source-discovery.repository.js";

/** Executa a descoberta do arquivo oficial de provas e exames da EduQA. */
async function main(): Promise<void> {
  /** URL da base de dados usada para executar a descoberta. */
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL tem de estar definida para descobrir documentos.");
  }

  /** Pool PostgreSQL partilhado durante o trabalho de descoberta. */
  const pool = createDatabasePool(databaseUrl);
  try {
    await pool.query("SELECT 1");
    /** Resultado resumido da descoberta apresentado ao operador. */
    const result = await runSourceDiscovery(
      pool,
      EDUQA_ARCHIVE_URL,
      discoverEduqaSource,
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end();
  }
}

// Converte falhas da execução manual num código de saída não nulo.
main().catch((error: unknown) => {
  console.error("Falha na descoberta de referências EduQA:", error);
  process.exitCode = 1;
});
