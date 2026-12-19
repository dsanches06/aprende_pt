import { discoverPdfSource } from "./pdf-source-discovery.js";
import { parseSameOriginPdfLinks } from "./pdf-link-parser.js";
import type { PdfReference } from "./pdf-link-parser.js";
import type { PdfSourceDiscovery } from "./pdf-source-discovery.js";

/** URL oficial da página de Aprendizagens Essenciais do ensino secundário. */
export const DGE_CURRICULUM_URL =
  "https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario";

/** Metadados de um PDF descoberto, incluindo licença quando explícita. */
export type DiscoveredDocument = PdfReference;

/** Extrai links PDF da página DGE e ignora destinos fora do domínio oficial. */
export function parseDgePdfLinks(html: string): DiscoveredDocument[] {
  return parseSameOriginPdfLinks(html, DGE_CURRICULUM_URL);
}

/** Descobre referências e conserva a política robots para cada PDF. */
export function discoverDgeSource(
  fetchPage: typeof fetch = fetch,
): Promise<PdfSourceDiscovery> {
  return discoverPdfSource(DGE_CURRICULUM_URL, fetchPage);
}

/** Devolve apenas as referências, sem descarregar os PDFs. */
export async function discoverDgePdfLinks(
  fetchPage: typeof fetch = fetch,
): Promise<DiscoveredDocument[]> {
  /** Resultado do conector usado para obter apenas as referências. */
  const source = await discoverDgeSource(fetchPage);
  return source.references;
}

/** Mantém a tipagem de documentos PDF usada pelos conectores DGE. */
export type { PdfReference };
