import type { Pool } from "pg";
import { isOpenLicenseUrl } from "./connectors/pdf-license.js";
import type { PdfReference } from "./connectors/pdf-link-parser.js";
import type { PdfSourceDiscovery } from "./connectors/pdf-source-discovery.js";
import { extractPdfPages, withTemporaryPdf } from "./pdf-text-extractor.js";

/** Resultado da descoberta e extração de documentos de uma fonte. */
export type SourceDiscoveryResult = {
  jobId: number;
  discoveredCount: number;
  insertedCount: number;
  licensedCount: number;
  processedCount: number;
  skippedLicenseCount: number;
  failedCount: number;
};

/** Documento persistido que pode ser processado pelo conector da fonte. */
type StoredDocument = {
  id: number;
  reference: PdfReference;
  licenseUrl: string | null;
  processingStatus: string;
};

/** Converte uma falha numa mensagem útil para o registo do trabalho. */
function describeError(error: unknown): string {
  if (!(error instanceof Error)) {
    return "Erro desconhecido na descoberta.";
  }

  /** Causa original incluída no erro, quando disponível. */
  const cause = error.cause;
  return cause instanceof Error
    ? `${error.message}: ${cause.message}`
    : error.message;
}

/** Persiste referências e obtém os IDs usados na extração dos PDFs licenciados. */
async function storeReferences(
  pool: Pool,
  sourceId: number,
  references: PdfReference[],
): Promise<{ documents: StoredDocument[]; insertedCount: number }> {
  /** Cliente PostgreSQL reservado para guardar referências atomicamente. */
  const client = await pool.connect();
  /** Documentos encontrados ou inseridos durante a descoberta. */
  const documents: StoredDocument[] = [];
  let insertedCount = 0;

  try {
    await client.query("BEGIN");

    /** Processa cada referência recolhida pelo conector da fonte. */
    for (const reference of references) {
      /** Licença aberta normalizada ou null quando não foi verificada. */
      const licenseUrl = isOpenLicenseUrl(reference.licenseUrl)
        ? reference.licenseUrl
        : null;
      /** Documento existente para a fonte e URL em processamento. */
      const existingResult = await client.query<{
        id: number;
        processing_status: string;
        license_url: string | null;
      }>(
        `SELECT id, processing_status, license_url
         FROM documents
         WHERE source_id = $1 AND url = $2
         LIMIT 1
         FOR UPDATE`,
        [sourceId, reference.url],
      );

      let document = existingResult.rows[0];
      if (document) {
        if (licenseUrl && !isOpenLicenseUrl(document.license_url ?? undefined)) {
          /** Resultado da atualização da licença do documento existente. */
          const updatedResult = await client.query<{
            id: number;
            processing_status: string;
            license_url: string | null;
          }>(
            `UPDATE documents
             SET license_url = $1, updated_at = CURRENT_TIMESTAMP
             WHERE id = $2
             RETURNING id, processing_status, license_url`,
            [licenseUrl, document.id],
          );
          document = updatedResult.rows[0];
        }
      } else {
        /** Resultado da criação de um documento ainda não registado. */
        const insertedResult = await client.query<{
          id: number;
          processing_status: string;
          license_url: string | null;
        }>(
          `INSERT INTO documents
             (source_id, title, url, mime_type, license_url, processing_status)
           VALUES ($1, $2, $3, $4, $5, 'pending')
           RETURNING id, processing_status, license_url`,
          [
            sourceId,
            reference.title,
            reference.url,
            reference.mimeType,
            licenseUrl,
          ],
        );
        document = insertedResult.rows[0];
        insertedCount += 1;
      }

      if (!document) {
        throw new Error(`Não foi possível persistir ${reference.url}.`);
      }

      documents.push({
        id: document.id,
        reference,
        licenseUrl: document.license_url,
        processingStatus: document.processing_status,
      });
    }

    await client.query("COMMIT");
    return { documents, insertedCount };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Guarda o texto extraído por página e marca o documento como processado. */
async function persistExtractedPages(
  pool: Pool,
  documentId: number,
  pages: Awaited<ReturnType<typeof extractPdfPages>>,
): Promise<void> {
  /** Cliente reservado para persistir páginas e estado do documento. */
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    /** Grava cada página extraída na base de dados. */
    for (const page of pages) {
      await client.query(
        `INSERT INTO document_pages
           (document_id, page_number, extracted_text, metadata)
         VALUES ($1, $2, $3, $4::jsonb)
         ON CONFLICT (document_id, page_number)
         DO UPDATE SET
           extracted_text = EXCLUDED.extracted_text,
           metadata = EXCLUDED.metadata`,
        [
          documentId,
          page.pageNumber,
          page.extractedText,
          JSON.stringify({ extractionMethod: "pdfjs-text" }),
        ],
      );
    }

    await client.query(
      `UPDATE documents
       SET processing_status = 'processed', updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [documentId],
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Transfere, extrai e persiste o PDF, apagando sempre o ficheiro temporário. */
async function processLicensedDocument(
  pool: Pool,
  document: StoredDocument,
  fetchPdf: PdfSourceDiscovery["fetchPdf"],
): Promise<void> {
  await pool.query(
    `UPDATE documents
     SET processing_status = 'processing', updated_at = CURRENT_TIMESTAMP
     WHERE id = $1`,
    [document.id],
  );

  try {
    /** Bytes descarregados do PDF para extração temporária. */
    const pdfBytes = await fetchPdf(document.reference.url);
    await withTemporaryPdf(pdfBytes, async (filePath) => {
      /** Páginas extraídas antes de serem persistidas. */
      const pages = await extractPdfPages(filePath);
      await persistExtractedPages(pool, document.id, pages);
    });
  } catch (error) {
    await pool.query(
      `UPDATE documents
       SET processing_status = 'error', updated_at = CURRENT_TIMESTAMP
       WHERE id = $1`,
      [document.id],
    );
    throw error;
  }
}

/** Executa descoberta e extração, processando apenas PDFs com licença aberta. */
export async function runSourceDiscovery(
  pool: Pool,
  sourceUrl: string,
  discover: () => Promise<PdfSourceDiscovery>,
): Promise<SourceDiscoveryResult> {
  /** Fonte educativa correspondente ao URL pedido. */
  const sourceResult = await pool.query<{ id: number }>(
    "SELECT id FROM educational_sources WHERE url = $1",
    [sourceUrl],
  );
  /** Identificador usado para relacionar o trabalho de descoberta. */
  const sourceId = sourceResult.rows[0]?.id;

  if (sourceId === undefined) {
    throw new Error(`A fonte ${sourceUrl} não existe; executa primeiro seed.sql.`);
  }

  /** Registo inicial do trabalho de recolha da fonte. */
  const jobResult = await pool.query<{ id: number }>(
    `INSERT INTO ingestion_jobs (source_id, job_type, status, started_at)
     VALUES ($1, 'collection', 'processing', CURRENT_TIMESTAMP)
     RETURNING id`,
    [sourceId],
  );
  /** Identificador do trabalho atualizado ao terminar o processamento. */
  const jobId = jobResult.rows[0]?.id;

  if (jobId === undefined) {
    throw new Error("Não foi possível criar o trabalho de descoberta.");
  }

  let jobFinalized = false;
  try {
    /** Referências e método de transferência devolvidos pelo conector. */
    const source = await discover();
    /** Documentos persistidos associados às referências descobertas. */
    const stored = await storeReferences(pool, sourceId, source.references);
    /** Falhas individuais acumuladas durante o processamento dos PDFs. */
    const failures: string[] = [];
    let licensedCount = 0;
    let processedCount = 0;
    let skippedLicenseCount = 0;

    /** Processa apenas documentos que têm uma licença aberta verificada. */
    for (const document of stored.documents) {
      if (!isOpenLicenseUrl(document.licenseUrl ?? undefined)) {
        skippedLicenseCount += 1;
        continue;
      }

      licensedCount += 1;
      if (document.processingStatus === "processed") {
        continue;
      }

      try {
        await processLicensedDocument(pool, document, source.fetchPdf);
        processedCount += 1;
      } catch (error) {
        failures.push(
          `${document.reference.url}: ${describeError(error)}`,
        );
      }
    }

    /** Contadores finais usados para atualizar o trabalho de descoberta. */
    const result: SourceDiscoveryResult = {
      jobId,
      discoveredCount: source.references.length,
      insertedCount: stored.insertedCount,
      licensedCount,
      processedCount,
      skippedLicenseCount,
      failedCount: failures.length,
    };

    await pool.query(
      `UPDATE ingestion_jobs
       SET status = $1, result = $2::jsonb, error_message = $3,
           completed_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [
        failures.length > 0 ? "failed" : "completed",
        JSON.stringify(result),
        failures.length > 0 ? failures.join("\n") : null,
        jobId,
      ],
    );
    jobFinalized = true;

    if (failures.length > 0) {
      throw new Error(
        `A descoberta ${jobId} falhou ao processar ${failures.length} PDF(s).`,
      );
    }

    return result;
  } catch (error) {
    if (!jobFinalized) {
      await pool.query(
        `UPDATE ingestion_jobs
         SET status = 'failed', error_message = $1, completed_at = CURRENT_TIMESTAMP
         WHERE id = $2`,
        [describeError(error), jobId],
      );
    }
    throw error;
  }
}
