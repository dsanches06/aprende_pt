import { createDatabasePool } from "../../database/pool.js";
import {
  createCurriculumAIProviders,
  readCurriculumAIConfig,
} from "./ai/providers.js";
import { generateMathA12CurriculumReference } from "./curriculum-generation.repository.js";

/** Gera rascunhos originais a partir da referência curricular da DGE. */
async function main(): Promise<void> {
  /** Identificador da referência fornecido como argumento do comando. */
  const documentId = Number(process.argv[2]);
  if (!Number.isInteger(documentId) || documentId < 1) {
    throw new Error(
      "Indica o ID da referência DGE: npm run generate:curriculum-reference -- <document-id>.",
    );
  }

  /** URL da base de dados usada para carregar e guardar conteúdos. */
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL tem de estar definida para gerar conteúdos.");
  }

  /** Fornecedores de IA configurados para gerar rascunhos curriculares. */
  const providers = createCurriculumAIProviders(readCurriculumAIConfig());
  /** Pool PostgreSQL partilhado durante a execução do comando. */
  const pool = createDatabasePool(databaseUrl);
  try {
    await pool.query("SELECT 1");
    /** Resumo da geração apresentado ao operador no terminal. */
    const result = await generateMathA12CurriculumReference(
      pool,
      documentId,
      providers,
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await pool.end();
  }
}

// Converte falhas da execução manual num código de saída não nulo.
main().catch((error: unknown) => {
  console.error("Falha na geração por referência curricular:", error);
  process.exitCode = 1;
});
