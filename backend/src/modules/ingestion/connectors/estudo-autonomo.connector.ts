import { discoverPdfSource } from "./pdf-source-discovery.js";
import type { PdfReference } from "./pdf-link-parser.js";
import type { PdfSourceDiscovery } from "./pdf-source-discovery.js";

/** URL principal da plataforma Estudo Autónomo. */
export const ESTUDO_AUTONOMO_URL = "https://estudoautonomo.dge.mec.pt/";

/** Descobre referências e conserva a política robots para cada PDF. */
export function discoverEstudoAutonomoSource(
  fetchPage: typeof fetch = fetch,
): Promise<PdfSourceDiscovery> {
  return discoverPdfSource(ESTUDO_AUTONOMO_URL, fetchPage);
}

/** Devolve apenas as referências, sem descarregar os PDFs. */
export async function discoverEstudoAutonomoPdfLinks(
  fetchPage: typeof fetch = fetch,
): Promise<PdfReference[]> {
  return (await discoverEstudoAutonomoSource(fetchPage)).references;
}
