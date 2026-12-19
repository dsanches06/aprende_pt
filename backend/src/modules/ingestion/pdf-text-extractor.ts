import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Limite do número de páginas aceites num único documento. */
const MAX_PDF_PAGES = 2_000;

/** Limite do texto extraído para evitar documentos desproporcionados. */
const MAX_EXTRACTED_TEXT_CHARACTERS = 10 * 1024 * 1024;

/** Texto extraído de uma página, indexado pelo número original. */
export type ExtractedPdfPage = {
  pageNumber: number;
  extractedText: string;
};

/** Guarda um PDF num diretório temporário e remove-o após a operação indicada. */
export async function withTemporaryPdf<T>(
  pdfBytes: Uint8Array,
  processFile: (filePath: string) => Promise<T>,
): Promise<T> {
  /** Diretório temporário isolado para guardar o PDF durante o processamento. */
  const temporaryDirectory = await mkdtemp(
    join(tmpdir(), "aprende-pt-pdf-"),
  );
  /** Caminho do ficheiro temporário que será entregue ao processador. */
  const temporaryPath = join(temporaryDirectory, "document.pdf");

  try {
    await writeFile(temporaryPath, pdfBytes);
    return await processFile(temporaryPath);
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }
}

/** Extrai texto página a página de um PDF com camada de texto digital. */
export async function extractPdfPages(
  filePath: string,
): Promise<ExtractedPdfPage[]> {
  /** Bytes do PDF carregados do caminho temporário ou local. */
  const bytes = new Uint8Array(await readFile(filePath));
  /** Tarefa PDF.js mantida até concluir a extração de todas as páginas. */
  const loadingTask = getDocument({
    data: bytes,
    useSystemFonts: true,
  });

  try {
    /** Documento PDF carregado para validar limites e percorrer páginas. */
    const document = await loadingTask.promise;
    if (document.numPages > MAX_PDF_PAGES) {
      throw new Error("O PDF excede o limite de páginas permitido.");
    }

    /** Páginas extraídas que serão devolvidas ao chamador. */
    const pages: ExtractedPdfPage[] = [];
    let totalCharacters = 0;

    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      /** Página PDF atualmente processada. */
      const page = await document.getPage(pageNumber);
      /** Elementos de texto fornecidos pelo PDF.js para esta página. */
      const content = await page.getTextContent();
      /** Texto da página unido e normalizado para consumo posterior. */
      const extractedText = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      totalCharacters += extractedText.length;
      if (totalCharacters > MAX_EXTRACTED_TEXT_CHARACTERS) {
        throw new Error("O texto extraído excede o limite permitido.");
      }

      pages.push({ pageNumber, extractedText });
    }

    if (!pages.some((page) => page.extractedText.length > 0)) {
      throw new Error(
        "O PDF não contém texto extraível; documentos digitalizados requerem OCR.",
      );
    }

    return pages;
  } finally {
    await loadingTask.destroy();
  }
}
