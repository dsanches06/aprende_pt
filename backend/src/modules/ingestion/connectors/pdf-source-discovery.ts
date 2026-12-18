import { parseSameOriginPdfLinks } from "./pdf-link-parser.js";
import type { PdfReference } from "./pdf-link-parser.js";
import { createRobotsAwareSourceClient } from "./robots-policy.js";

/** Resultado da descoberta e cliente de transferência autorizado para a fonte. */
export type PdfSourceDiscovery = {
  references: PdfReference[];
  fetchPdf(url: string): Promise<Uint8Array>;
};

/** Lê referências PDF e conserva a política robots para a fase de processamento. */
export async function discoverPdfSource(
  sourceUrl: string,
  fetchResource: typeof fetch = fetch,
): Promise<PdfSourceDiscovery> {
  const client = await createRobotsAwareSourceClient(sourceUrl, fetchResource);
  const html = await client.fetchHtml(sourceUrl);

  return {
    references: parseSameOriginPdfLinks(html, sourceUrl),
    fetchPdf: (url) => client.fetchPdf(url),
  };
}
