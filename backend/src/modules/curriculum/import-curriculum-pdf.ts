import { createDatabasePool } from "../../database/pool.js";
import {
  importCurriculumPdf,
} from "./curriculum-pdf-importer.js";

/** Importa um PDF local com a respetiva fonte e licença aberta verificada. */
async function main(): Promise<void> {
  /** Argumentos do ficheiro PDF, fonte, título e URLs de referência. */
  const [
    sourceIdArgument,
    pdfPath,
    title,
    documentUrl,
    licenseUrl,
  ] = process.argv.slice(2);
  /** Identificador numérico da fonte indicada na linha de comandos. */
  const sourceId = Number(sourceIdArgument);

  if (
    !sourceIdArgument ||
    !pdfPath ||
    !title ||
    !documentUrl ||
    !licenseUrl ||
    !Number.isInteger(sourceId) ||
    sourceId < 1
  ) {
    throw new Error(
      'Uso: npm run import:curriculum-pdf -- <source-id> "<pdf-path>" "<title>" <https-document-url> <creative-commons-license-url>.',
    );
  }

  /** URL da base de dados onde o documento será importado. */
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL tem de estar definida para importar o PDF.");
  }

  /** Pool PostgreSQL partilhado durante a execução da importação. */
  const pool = createDatabasePool(databaseUrl);
  try {
    await pool.query("SELECT 1");
    /** Resultado da importação apresentado ao operador no terminal. */
    const result = await importCurriculumPdf(pool, {
      sourceId,
      pdfPath,
      title,
      documentUrl,
      licenseUrl,
    });
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end();
  }
}

// Converte falhas da execução manual num código de saída não nulo.
main().catch((error: unknown) => {
  console.error("Falha na importação do PDF curricular:", error);
  process.exitCode = 1;
});
