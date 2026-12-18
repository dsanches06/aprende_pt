import { Parser } from "htmlparser2";

/** URL oficial da página de Aprendizagens Essenciais do ensino secundário. */
export const DGE_CURRICULUM_URL =
  "https://www.dge.mec.pt/aprendizagens-essenciais-ensino-secundario";

/** Metadados de um PDF descoberto, sem transferir o seu conteúdo. */
export type DiscoveredDocument = {
  title: string;
  url: string;
  mimeType: "application/pdf";
};

/** Extrai links PDF da página DGE e ignora destinos fora do domínio oficial. */
export function parseDgePdfLinks(html: string): DiscoveredDocument[] {
  const documents = new Map<string, DiscoveredDocument>();
  let currentAnchor: { href?: string; text: string } | null = null;

  const parser = new Parser({
    /** Inicia a recolha do texto e do destino de cada link. */
    onopentag(name, attributes) {
      if (name === "a") {
        currentAnchor = { href: attributes.href, text: "" };
      }
    },

    /** Guarda o texto visível do link para usar como título do documento. */
    ontext(text) {
      if (currentAnchor) {
        currentAnchor.text += text;
      }
    },

    /** Valida e regista o PDF quando o respetivo link termina. */
    onclosetag(name) {
      if (name !== "a" || !currentAnchor) {
        return;
      }

      const href = currentAnchor.href;
      const label = currentAnchor.text.replace(/\s+/g, " ").trim();
      currentAnchor = null;
      if (!href) {
        return;
      }

      let documentUrl: URL;
      try {
        documentUrl = new URL(href, DGE_CURRICULUM_URL);
      } catch {
        return;
      }

      if (
        documentUrl.protocol !== "https:" ||
        documentUrl.hostname !== "www.dge.mec.pt" ||
        !documentUrl.pathname.toLowerCase().endsWith(".pdf")
      ) {
        return;
      }

      const filename = documentUrl.pathname.split("/").pop() ?? "Documento PDF";
      const title = label || filename.replace(/[_-]+/g, " ").replace(/\.pdf$/i, "");

      if (!documents.has(documentUrl.href)) {
        documents.set(documentUrl.href, {
          title,
          url: documentUrl.href,
          mimeType: "application/pdf",
        });
      }
    },
  });

  parser.write(html);
  parser.end();

  return [...documents.values()];
}

/** Obtém a página oficial DGE e devolve apenas metadados dos links PDF. */
export async function discoverDgePdfLinks(
  fetchPage: typeof fetch = fetch,
): Promise<DiscoveredDocument[]> {
  const response = await fetchPage(DGE_CURRICULUM_URL, {
    headers: { "User-Agent": "AprendePTResourceCatalog/0.1" },
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`A página DGE respondeu com HTTP ${response.status}.`);
  }

  const finalUrl = new URL(response.url || DGE_CURRICULUM_URL);
  if (finalUrl.hostname !== "www.dge.mec.pt") {
    throw new Error("A página DGE redirecionou para um domínio não autorizado.");
  }

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("text/html")) {
    throw new Error("A resposta da DGE não é uma página HTML.");
  }

  return parseDgePdfLinks(await response.text());
}
