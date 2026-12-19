import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { extname } from "node:path";
import type { Pool } from "pg";
import { isOpenLicenseUrl } from "../ingestion/connectors/pdf-license.js";
import { extractPdfPages, withTemporaryPdf } from "../ingestion/pdf-text-extractor.js";
import { PDF_MIME_TYPE } from "../../utils/constants.js";

/** Tamanho máximo do PDF local aceite pelo importador curricular. */
const MAX_SOURCE_PDF_BYTES = 50 * 1024 * 1024;

/** Metadados do documento local e da sua licença verificada. */
export type CurriculumPdfImport = {
  sourceId: number;
  pdfPath: string;
  title: string;
  documentUrl: string;
  licenseUrl: string;
};

/** Resultado de uma importação nova ou de um PDF já existente. */
export type CurriculumPdfImportResult = {
  documentId: number;
  pageCount: number;
  extractedCharacters: number;
  alreadyImported: boolean;
};

/** Confirma que o documento de referência usa uma origem HTTPS. */
function validateDocumentUrl(documentUrl: string): void {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(documentUrl);
  } catch (error) {
    throw new Error("O URL do documento tem de ser válido.", { cause: error });
  }

  if (
    parsedUrl.protocol !== "https:" ||
    parsedUrl.username ||
    parsedUrl.password
  ) {
    throw new Error("O URL do documento tem de usar HTTPS e não conter credenciais.");
  }
}

/** Extrai e guarda texto de um PDF local, preservando a fonte e a licença. */
export async function importCurriculumPdf(
  pool: Pool,
  input: CurriculumPdfImport,
): Promise<CurriculumPdfImportResult> {
  if (!Number.isInteger(input.sourceId) || input.sourceId < 1) {
    throw new Error("O ID da fonte tem de ser um inteiro positivo.");
  }
  if (!input.title.trim() || input.title.length > 255) {
    throw new Error("O título tem de conter entre 1 e 255 caracteres.");
  }
  if (!isOpenLicenseUrl(input.licenseUrl)) {
    throw new Error(
      "A importação requer uma licença CC BY, CC BY-SA ou CC0 explicitamente verificada.",
    );
  }
  validateDocumentUrl(input.documentUrl);

  if (extname(input.pdfPath).toLowerCase() !== ".pdf") {
    throw new Error("O ficheiro indicado tem de ter extensão .pdf.");
  }

  /** Metadados do ficheiro local antes da leitura do PDF. */
  const fileStats = await stat(input.pdfPath);
  if (!fileStats.isFile() || fileStats.size === 0) {
    throw new Error("O caminho indicado não é um ficheiro PDF válido.");
  }
  if (fileStats.size > MAX_SOURCE_PDF_BYTES) {
    throw new Error("O PDF excede o limite de 50 MB.");
  }

  /** Conteúdo binário do PDF validado antes da extração. */
  const pdfBytes = await readFile(input.pdfPath);
  /** Cabeçalho inicial usado para confirmar o formato do ficheiro. */
  const pdfHeader = pdfBytes.subarray(0, 1_024).toString("ascii");
  if (!pdfHeader.includes("%PDF-")) {
    throw new Error("O ficheiro não contém um cabeçalho PDF válido.");
  }

  /** Páginas extraídas do PDF sem manter uma cópia temporária após o uso. */
  const pages = await withTemporaryPdf(pdfBytes, extractPdfPages);
  /** Hash do documento usado para detetar importações duplicadas. */
  const contentHash = createHash("sha256").update(pdfBytes).digest("hex");
  /** Total de caracteres extraídos de todas as páginas. */
  const extractedCharacters = pages.reduce(
    (total, page) => total + page.extractedText.length,
    0,
  );
  /** Cliente PostgreSQL reservado para a transação de importação. */
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    /** Confirma a existência da fonte educativa indicada. */
    const sourceResult = await client.query<{ id: number }>(
      "SELECT id FROM educational_sources WHERE id = $1",
      [input.sourceId],
    );
    if (!sourceResult.rows[0]) {
      throw new Error(`A fonte ${input.sourceId} não existe na base de dados.`);
    }

    /** Resultado da inserção, omitida quando o hash já existe. */
    const documentResult = await client.query<{ id: number }>(
      `INSERT INTO documents
         (source_id, title, url, mime_type, license_url, content_hash,
          processing_status)
         VALUES ($1, $2, $3, $4, $5, $6, 'processing')
       ON CONFLICT (content_hash) DO NOTHING
       RETURNING id`,
      [
        input.sourceId,
        input.title.trim(),
        input.documentUrl,
          PDF_MIME_TYPE,
        input.licenseUrl,
        contentHash,
      ],
    );
    /** Identificador do documento criado, se ainda não tinha sido importado. */
    const newDocumentId = documentResult.rows[0]?.id;

    if (newDocumentId === undefined) {
      /** Registo existente encontrado pelo hash do PDF. */
      const existingResult = await client.query<{
        id: number;
        source_id: number | null;
        license_url: string | null;
        processing_status: string;
      }>(
        `SELECT id, source_id, license_url, processing_status
         FROM documents
         WHERE content_hash = $1`,
        [contentHash],
      );
      /** Documento existente validado contra fonte, licença e estado. */
      const existingDocument = existingResult.rows[0];
      if (!existingDocument) {
        throw new Error("Não foi possível localizar o PDF já importado.");
      }
      if (
        existingDocument.source_id !== input.sourceId ||
        existingDocument.license_url !== input.licenseUrl ||
        existingDocument.processing_status !== "processed"
      ) {
        throw new Error(
          "O PDF já existe com outra fonte, licença ou estado; verifica o registo antes de continuar.",
        );
      }

      /** Quantidade de páginas já persistidas para o documento existente. */
      const existingPagesResult = await client.query<{ page_count: string }>(
        `SELECT count(*)::text AS page_count
         FROM document_pages
         WHERE document_id = $1`,
        [existingDocument.id],
      );
      await client.query("COMMIT");
      return {
        documentId: existingDocument.id,
        pageCount: Number(existingPagesResult.rows[0]?.page_count ?? 0),
        extractedCharacters,
        alreadyImported: true,
      };
    }

    /** Persiste o texto extraído de cada página do documento. */
    for (const page of pages) {
      await client.query(
        `INSERT INTO document_pages
           (document_id, page_number, extracted_text, metadata)
         VALUES ($1, $2, $3, $4::jsonb)`,
        [
          newDocumentId,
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
      [newDocumentId],
    );
    await client.query(
      `INSERT INTO ingestion_jobs
         (source_id, document_id, job_type, status, result,
          started_at, completed_at)
       VALUES ($1, $2, 'extraction', 'completed', $3::jsonb,
               CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
      [
        input.sourceId,
        newDocumentId,
        JSON.stringify({
          pageCount: pages.length,
          extractedCharacters,
          extractionMethod: "pdfjs-text",
        }),
      ],
    );
    await client.query("COMMIT");

    return {
      documentId: newDocumentId,
      pageCount: pages.length,
      extractedCharacters,
      alreadyImported: false,
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
