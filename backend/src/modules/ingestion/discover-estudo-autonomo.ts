import { createDatabasePool } from "../../database/pool.js";
import {
  discoverEstudoAutonomoPdfLinks,
  ESTUDO_AUTONOMO_URL,
} from "./connectors/estudo-autonomo.connector.js";
import { runSourceDiscovery } from "./source-discovery.repository.js";

/** Executa a descoberta de metadados do Estudo Autónomo. */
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
      ESTUDO_AUTONOMO_URL,
      discoverEstudoAutonomoPdfLinks,
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end();
  }
}

// Converte falhas da execução manual num código de saída não nulo.
main().catch((error: unknown) => {
  console.error("Falha na descoberta de referências do Estudo Autónomo:", error);
  process.exitCode = 1;
});
