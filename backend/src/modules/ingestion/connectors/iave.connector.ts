import { discoverPdfSource } from "./pdf-source-discovery.js";
import type { PdfReference } from "./pdf-link-parser.js";
import type { PdfSourceDiscovery } from "./pdf-source-discovery.js";

/** URL oficial do arquivo de provas e exames do IAVE. */
export const IAVE_ARCHIVE_URL = "https://iave.pt/provas-e-exames/arquivo/";

/** Descobre referências do IAVE e mantém a política robots para cada PDF. */
export function discoverIaveSource(
  fetchPage: typeof fetch = fetch,
): Promise<PdfSourceDiscovery> {
  return discoverPdfSource(IAVE_ARCHIVE_URL, fetchPage);
}

/** Devolve apenas as referências, sem descarregar os PDFs. */
export async function discoverIavePdfLinks(
  fetchPage: typeof fetch = fetch,
): Promise<PdfReference[]> {
  return (await discoverIaveSource(fetchPage)).references;
}
