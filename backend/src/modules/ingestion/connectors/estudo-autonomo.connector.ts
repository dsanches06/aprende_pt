import { parseSameOriginPdfLinks } from "./pdf-link-parser.js";
import type { PdfReference } from "./pdf-link-parser.js";
import { fetchRobotsAllowedHtmlPage } from "./robots-policy.js";

/** URL principal da plataforma Estudo Autónomo. */
export const ESTUDO_AUTONOMO_URL = "https://estudoautonomo.dge.mec.pt/";

/** Descobre referências PDF do Estudo Autónomo, respeitando robots.txt. */
export async function discoverEstudoAutonomoPdfLinks(
  fetchPage: typeof fetch = fetch,
): Promise<PdfReference[]> {
  const html = await fetchRobotsAllowedHtmlPage(
    ESTUDO_AUTONOMO_URL,
    fetchPage,
  );
  return parseSameOriginPdfLinks(html, ESTUDO_AUTONOMO_URL);
}
