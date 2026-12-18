import { createDatabasePool } from "../../database/pool.js";
import {
  discoverIaveSource,
  IAVE_ARCHIVE_URL,
} from "./connectors/iave.connector.js";
import { runSourceDiscovery } from "./source-discovery.repository.js";

/** Executa a descoberta de metadados do arquivo IAVE. */
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL tem de estar definida para descobrir documentos.");
  }

  const pool = createDatabasePool(databaseUrl);
  try {
    await pool.query("SELECT 1");
    const result = await runSourceDiscovery(
      pool,
      IAVE_ARCHIVE_URL,
      discoverIaveSource,
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end();
  }
}

// Converte falhas da execução manual num código de saída não nulo.
main().catch((error: unknown) => {
  console.error("Falha na descoberta de referências IAVE:", error);
  process.exitCode = 1;
});
