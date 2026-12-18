import { parseSameOriginPdfLinks } from "./pdf-link-parser.js";
import type { PdfReference } from "./pdf-link-parser.js";
import { fetchRobotsAllowedHtmlPage } from "./robots-policy.js";

/** URL oficial do arquivo de provas e exames do IAVE. */
export const IAVE_ARCHIVE_URL = "https://iave.pt/provas-e-exames/arquivo/";

/** Descobre referências PDF no arquivo do IAVE, respeitando robots.txt. */
export async function discoverIavePdfLinks(
  fetchPage: typeof fetch = fetch,
): Promise<PdfReference[]> {
  const html = await fetchRobotsAllowedHtmlPage(IAVE_ARCHIVE_URL, fetchPage);
  return parseSameOriginPdfLinks(html, IAVE_ARCHIVE_URL);
}
