import { createDatabasePool } from "../../database/pool.js";
import {
  DGE_CURRICULUM_URL,
  discoverDgeSource,
} from "./connectors/dge.connector.js";
import type { PdfSourceDiscovery } from "./connectors/pdf-source-discovery.js";
import { runSourceDiscovery } from "./source-discovery.repository.js";
import type { SourceDiscoveryResult } from "./source-discovery.repository.js";
import type { Pool } from "pg";

/** Intervalo mínimo entre execuções consecutivas do conector DGE. */
const DGE_REQUEST_INTERVAL_MS = 10_000;

/** Aguarda o intervalo de rastreio indicado pela DGE desde o último trabalho. */
async function respectDgeRequestInterval(
  pool: Pool,
  sourceId: number,
): Promise<void> {
  const result = await pool.query<{ created_at: Date }>(
    `SELECT created_at
     FROM ingestion_jobs
     WHERE source_id = $1 AND job_type = 'collection'
     ORDER BY created_at DESC
     LIMIT 1`,
    [sourceId],
  );
  const lastJobAt = result.rows[0]?.created_at;

  if (!lastJobAt) {
    return;
  }

  const waitMilliseconds =
    DGE_REQUEST_INTERVAL_MS - (Date.now() - lastJobAt.getTime());

  if (waitMilliseconds > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMilliseconds));
  }
}

/** Descobre e processa PDFs DGE através do repositório partilhado de ingestão. */
export async function runDgeDiscovery(
  pool: Pool,
  discover: () => Promise<PdfSourceDiscovery> = discoverDgeSource,
): Promise<SourceDiscoveryResult> {
  const sourceResult = await pool.query<{ id: number }>(
    "SELECT id FROM educational_sources WHERE url = $1",
    [DGE_CURRICULUM_URL],
  );
  const sourceId = sourceResult.rows[0]?.id;

  if (sourceId === undefined) {
    throw new Error("A fonte DGE não existe; executa primeiro seed.sql.");
  }

  await respectDgeRequestInterval(pool, sourceId);
  return runSourceDiscovery(pool, DGE_CURRICULUM_URL, discover);
}

/** Executa a descoberta DGE e fecha o pool mesmo quando ocorre uma falha. */
async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL tem de estar definida para descobrir documentos.");
  }

  const pool = createDatabasePool(databaseUrl);
  try {
    await pool.query("SELECT 1");
    const result = await runDgeDiscovery(pool);
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end();
  }
}

// Converte falhas da execução manual num código de saída não nulo.
main().catch((error: unknown) => {
  console.error("Falha na descoberta de referências DGE:", error);
  process.exitCode = 1;
});
