import type { Pool, PoolClient } from "pg";
import type { PdfReference } from "./connectors/pdf-link-parser.js";

/** Resultado persistido de uma execução manual de descoberta. */
export type SourceDiscoveryResult = {
  jobId: number;
  discoveredCount: number;
  insertedCount: number;
};

/** Converte uma falha de descoberta numa mensagem adequada ao registo do trabalho. */
function describeError(error: unknown): string {
  return error instanceof Error ? error.message : "Erro desconhecido na descoberta.";
}

/** Guarda referências novas de uma fonte sem duplicar URLs já registados. */
async function insertReferences(
  client: PoolClient,
  sourceId: number,
  references: PdfReference[],
): Promise<number> {
  const titles = references.map((reference) => reference.title);
  const urls = references.map((reference) => reference.url);
  const mimeTypes = references.map((reference) => reference.mimeType);
  const result = await client.query(
    `INSERT INTO documents (source_id, title, url, mime_type, processing_status)
     SELECT $1, reference.title, reference.url, reference.mime_type, 'pending'
     FROM unnest($2::text[], $3::text[], $4::text[])
       AS reference(title, url, mime_type)
     WHERE NOT EXISTS (
       SELECT 1
       FROM documents AS existing
       WHERE existing.source_id = $1 AND existing.url = reference.url
     )`,
    [sourceId, titles, urls, mimeTypes],
  );

  return result.rowCount ?? 0;
}

/** Persiste documentos e resultado do trabalho numa transação PostgreSQL. */
async function completeJob(
  pool: Pool,
  sourceId: number,
  jobId: number,
  references: PdfReference[],
): Promise<SourceDiscoveryResult> {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const insertedCount = await insertReferences(client, sourceId, references);
    const result: SourceDiscoveryResult = {
      jobId,
      discoveredCount: references.length,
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

/** Executa uma descoberta para a fonte indicada e regista o estado do trabalho. */
export async function runSourceDiscovery(
  pool: Pool,
  sourceUrl: string,
  discover: () => Promise<PdfReference[]>,
): Promise<SourceDiscoveryResult> {
  const sourceResult = await pool.query<{ id: number }>(
    "SELECT id FROM educational_sources WHERE url = $1",
    [sourceUrl],
  );
  const sourceId = sourceResult.rows[0]?.id;

  if (sourceId === undefined) {
    throw new Error(`A fonte ${sourceUrl} não existe; executa primeiro seed.sql.`);
  }

  const jobResult = await pool.query<{ id: number }>(
    `INSERT INTO ingestion_jobs (source_id, job_type, status, started_at)
     VALUES ($1, 'collection', 'processing', CURRENT_TIMESTAMP)
     RETURNING id`,
    [sourceId],
  );
  const jobId = jobResult.rows[0]?.id;

  if (jobId === undefined) {
    throw new Error("Não foi possível criar o trabalho de descoberta.");
  }

  try {
    const references = await discover();
    return await completeJob(pool, sourceId, jobId, references);
  } catch (error) {
    await pool.query(
      `UPDATE ingestion_jobs
       SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [describeError(error), jobId],
    );
    throw error;
  }
}
