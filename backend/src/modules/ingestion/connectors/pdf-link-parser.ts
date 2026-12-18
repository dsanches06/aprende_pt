import { Parser } from "htmlparser2";

/** Metadados mínimos de um PDF referenciado por uma fonte educativa. */
export type PdfReference = {
  title: string;
  url: string;
  mimeType: "application/pdf";
};

/** Estado temporário do link HTML que está a ser analisado. */
type AnchorState = {
  href?: string;
  text: string;
};

/** Extrai links PDF HTTPS que pertencem ao mesmo domínio da página de origem. */
export function parseSameOriginPdfLinks(
  html: string,
  pageUrl: string,
): PdfReference[] {
  const page = new URL(pageUrl);
  const documents = new Map<string, PdfReference>();
  let currentAnchor: AnchorState | null = null;

  const parser = new Parser({
    /** Inicia a recolha do destino e do texto de cada âncora. */
    onopentag(name, attributes) {
      if (name === "a") {
        currentAnchor = { href: attributes.href, text: "" };
      }
    },

    /** Junta o texto visível das âncoras abertas. */
    ontext(text) {
      if (currentAnchor) {
        currentAnchor.text += text;
      }
    },

    /** Valida, normaliza e deduplica cada referência PDF encontrada. */
    onclosetag(name) {
      if (name !== "a" || !currentAnchor) {
        return;
      }

      const { href, text } = currentAnchor;
      currentAnchor = null;
      if (!href) {
        return;
      }

      let documentUrl: URL;
      try {
        documentUrl = new URL(href, page);
      } catch {
        return;
      }

      if (
        documentUrl.protocol !== "https:" ||
        documentUrl.origin !== page.origin ||
        !documentUrl.pathname.toLowerCase().endsWith(".pdf")
      ) {
        return;
      }

      if (documents.has(documentUrl.href)) {
        return;
      }

      const filename = documentUrl.pathname.split("/").pop() ?? "document.pdf";
      const title =
        text.replace(/\s+/g, " ").trim() ||
        filename.replace(/[_-]+/g, " ").replace(/\.pdf$/i, "");

      documents.set(documentUrl.href, {
        title: title.slice(0, 255),
        url: documentUrl.href,
        mimeType: "application/pdf",
      });
    },
  });

  parser.write(html);
  parser.end();

  return [...documents.values()];
}
