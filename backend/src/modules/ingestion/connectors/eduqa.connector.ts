import { Parser } from "htmlparser2";
import { parseSameOriginPdfLinks } from "./pdf-link-parser.js";
import type { PdfReference } from "./pdf-link-parser.js";
import { createRobotsAwareSourceClient } from "./robots-policy.js";
import type { PdfSourceDiscovery } from "./pdf-source-discovery.js";

/** Página oficial da EduQA que aponta para o arquivo de provas e exames. */
export const EDUQA_ARCHIVE_URL = "https://eduqa.pt/arquivo-de-provas-e-exames/";

/** Host S3 do índice oficial indicado pela página EduQA. */
const EDUQA_ARCHIVE_HOST = "arquivo-provas.s3.eu-west-1.amazonaws.com";

/** Encontra o índice do arquivo apenas no host S3 oficial esperado. */
export function parseEduqaArchiveIndexUrl(html: string): string {
  let currentHref: string | undefined;
  let archiveIndexUrl: string | undefined;
  /** Parser HTML usado para recolher o destino do índice oficial. */
  const parser = new Parser({
    /** Guarda o href de cada âncora do catálogo oficial. */
    onopentag(name, attributes) {
      if (name === "a") {
        currentHref = attributes.href;
      }
    },

    /** Aceita somente o índice HTTPS do host oficial do arquivo. */
    onclosetag(name) {
      if (name !== "a" || !currentHref) {
        return;
      }

      try {
        /** URL candidata resolvida a partir do link encontrado na página. */
        const candidate = new URL(currentHref, EDUQA_ARCHIVE_URL);
        if (
          candidate.protocol === "https:" &&
          candidate.hostname === EDUQA_ARCHIVE_HOST &&
          candidate.pathname === "/index.html" &&
          !candidate.search &&
          !candidate.hash
        ) {
          archiveIndexUrl = candidate.href;
        }
      } catch {
        currentHref = undefined;
        return;
      }

      currentHref = undefined;
    },
  });

  parser.write(html);
  parser.end();

  if (!archiveIndexUrl) {
    throw new Error("A página oficial não indicou o índice esperado do arquivo.");
  }

  return archiveIndexUrl;
}

/** Descobre PDFs e mantém regras robots separadas para o site e o arquivo. */
export async function discoverEduqaSource(
  fetchPage: typeof fetch = fetch,
): Promise<PdfSourceDiscovery> {
  /** Cliente limitado pela política robots do site oficial da EduQA. */
  const officialClient = await createRobotsAwareSourceClient(
    EDUQA_ARCHIVE_URL,
    fetchPage,
  );
  /** HTML da página oficial que aponta para o arquivo S3. */
  const officialPage = await officialClient.fetchHtml(EDUQA_ARCHIVE_URL);
  /** URL do índice S3 validado contra o host oficial esperado. */
  const archiveIndexUrl = parseEduqaArchiveIndexUrl(officialPage);
  /** Cliente limitado pela política robots do arquivo S3. */
  const archiveClient = await createRobotsAwareSourceClient(
    archiveIndexUrl,
    fetchPage,
  );
  /** HTML do índice que contém as referências dos documentos. */
  const archiveHtml = await archiveClient.fetchHtml(archiveIndexUrl);

  return {
    references: parseSameOriginPdfLinks(archiveHtml, archiveIndexUrl),
    fetchPdf: (url) => archiveClient.fetchPdf(url),
  };
}

/** Devolve apenas as referências, sem descarregar os PDFs. */
export async function discoverEduqaPdfLinks(
  fetchPage: typeof fetch = fetch,
): Promise<PdfReference[]> {
  return (await discoverEduqaSource(fetchPage)).references;
}
