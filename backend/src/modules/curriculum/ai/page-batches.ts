/** Limite de caracteres de texto curricular enviado em cada pedido ao modelo. */
export const MAX_BATCH_CHARACTERS = 16_000;

/** Limite de chamadas por documento para controlar custo, quota e duração. */
export const MAX_BATCHES_PER_DOCUMENT = 20;

/** Página de origem usada para construir um pedido ao modelo. */
export type CurriculumTextPage = {
  pageNumber: number;
  extractedText: string;
};

/** Lote limitado de páginas preservando os números originais. */
export type CurriculumPageBatch = {
  pages: CurriculumTextPage[];
  characterCount: number;
};

/** Divide páginas em lotes limitados sem perder as referências de origem. */
export function createCurriculumPageBatches(
  pages: CurriculumTextPage[],
): CurriculumPageBatch[] {
  /** Páginas com conteúdo útil, excluindo as que não têm texto extraído. */
  const nonEmptyPages = pages.filter((page) => page.extractedText.trim());
  if (nonEmptyPages.length === 0) {
    throw new Error("O documento não contém texto curricular para processar.");
  }

  /** Lotes construídos respeitando o limite de caracteres por pedido. */
  const batches: CurriculumPageBatch[] = [];
  let currentPages: CurriculumTextPage[] = [];
  let currentCharacters = 0;

  /** Distribui as páginas válidas pelos lotes, mantendo a ordem original. */
  for (const page of nonEmptyPages) {
    if (page.extractedText.length > MAX_BATCH_CHARACTERS) {
      throw new Error(
        `A página ${page.pageNumber} excede o limite de texto por pedido ao modelo.`,
      );
    }

    if (
      currentPages.length > 0 &&
      currentCharacters + page.extractedText.length > MAX_BATCH_CHARACTERS
    ) {
      batches.push({
        pages: currentPages,
        characterCount: currentCharacters,
      });
      currentPages = [];
      currentCharacters = 0;
    }

    currentPages.push(page);
    currentCharacters += page.extractedText.length;
  }

  if (currentPages.length > 0) {
    batches.push({ pages: currentPages, characterCount: currentCharacters });
  }

  if (batches.length > MAX_BATCHES_PER_DOCUMENT) {
    throw new Error(
      `O documento exige mais de ${MAX_BATCHES_PER_DOCUMENT} pedidos ao modelo.`,
    );
  }

  return batches;
}
