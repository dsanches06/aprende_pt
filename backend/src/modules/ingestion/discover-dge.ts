import { createDatabasePool } from "../../database/pool.js";
import {
  discoverDgePdfLinks,
  DGE_CURRICULUM_URL,
  type DiscoveredDocument,
} from "./connectors/dge.connector.js";
import type { Pool, PoolClient } from "pg";

/** Intervalo mínimo entre pedidos consecutivos ao site DGE, conforme robots.txt. */
const DGE_REQUEST_INTERVAL_MS = 10_000;

/** Resultado da execução de descoberta da fonte DGE. */
type DgeDiscoveryResult = {
  jobId: number;
  discoveredCount: number;
  insertedCount: number;
};

/** Mensagem segura e útil para guardar no registo do trabalho de ingestão. */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Erro desconhecido na descoberta DGE.";
}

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

/** Regista os PDFs descobertos como referências sem descarregar os ficheiros. */
async function insertDocumentReferences(
  client: PoolClient,
  sourceId: number,
  documents: DiscoveredDocument[],
): Promise<number> {
  const titles = documents.map((document) => document.title);
  const urls = documents.map((document) => document.url);
  const result = await client.query(
    `INSERT INTO documents (source_id, title, url, mime_type, processing_status)
     SELECT $1, discovered.title, discovered.url, 'application/pdf', 'pending'
     FROM unnest($2::text[], $3::text[]) AS discovered(title, url)
     WHERE NOT EXISTS (
       SELECT 1
       FROM documents AS existing
       WHERE existing.source_id = $1 AND existing.url = discovered.url
     )`,
    [sourceId, titles, urls],
  );

  return result.rowCount ?? 0;
}

/** Persiste o resultado e o estado final do trabalho numa transação. */
async function completeDgeJob(
  pool: Pool,
  sourceId: number,
  jobId: number,
  documents: DiscoveredDocument[],
): Promise<DgeDiscoveryResult> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const insertedCount = await insertDocumentReferences(
      client,
      sourceId,
      documents,
    );
    const result: DgeDiscoveryResult = {
      jobId,
      discoveredCount: documents.length,
      insertedCount,
    };

    await client.query(
      `UPDATE ingestion_jobs
       SET status = 'completed', result = $1::jsonb, completed_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [JSON.stringify(result), jobId],
    );
    await client.query("COMMIT");

    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Descobre links PDF DGE e regista-os como documentos pendentes de revisão. */
export async function runDgeDiscovery(
  pool: Pool,
  discover = discoverDgePdfLinks,
): Promise<DgeDiscoveryResult> {
  const sourceResult = await pool.query<{ id: number }>(
    "SELECT id FROM educational_sources WHERE url = $1",
    [DGE_CURRICULUM_URL],
  );
  const sourceId = sourceResult.rows[0]?.id;

  if (sourceId === undefined) {
    throw new Error("A fonte DGE não existe; executa primeiro seed.sql.");
  }

  await respectDgeRequestInterval(pool, sourceId);

  const jobResult = await pool.query<{ id: number }>(
    `INSERT INTO ingestion_jobs (source_id, job_type, status, started_at)
     VALUES ($1, 'collection', 'processing', CURRENT_TIMESTAMP)
     RETURNING id`,
    [sourceId],
  );
  const jobId = jobResult.rows[0]?.id;

  if (jobId === undefined) {
    throw new Error("Não foi possível criar o trabalho de descoberta DGE.");
  }

  try {
    const documents = await discover();
    return await completeDgeJob(pool, sourceId, jobId, documents);
  } catch (error) {
    await pool.query(
      `UPDATE ingestion_jobs
       SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [errorMessage(error), jobId],
    );
    throw error;
  }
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
