import { createDatabasePool } from "../../database/pool.js";
import {
  createCurriculumAIProviders,
  readCurriculumAIConfig,
} from "./ai/providers.js";
import { generateMathA12CurriculumReference } from "./curriculum-generation.repository.js";

/** Gera rascunhos originais a partir da referência curricular da DGE. */
async function main(): Promise<void> {
  const documentId = Number(process.argv[2]);
  if (!Number.isInteger(documentId) || documentId < 1) {
    throw new Error(
      "Indica o ID da referência DGE: npm run generate:curriculum-reference -- <document-id>.",
    );
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error("DATABASE_URL tem de estar definida para gerar conteúdos.");
  }

  const providers = createCurriculumAIProviders(readCurriculumAIConfig());
  const pool = createDatabasePool(databaseUrl);
  try {
    await pool.query("SELECT 1");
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
