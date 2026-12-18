import { Parser } from "htmlparser2";
import { isOpenLicenseUrl } from "./pdf-license.js";

/** Metadados de um PDF e da licença aberta explicitamente associada ao link. */
export type PdfReference = {
  title: string;
  url: string;
  mimeType: "application/pdf";
  licenseUrl?: string;
};

/** Estado temporário do link HTML que está a ser analisado. */
type AnchorState = {
  href?: string;
  licenseUrl?: string;
  isLicenseLink: boolean;
  text: string;
};

/** Cartão HTML que associa links PDF às respetivas licenças declaradas. */
type ResourceContext = {
  pdfUrls: Set<string>;
  licenseUrls: Set<string>;
};

/** Elemento da pilha HTML e contexto de recurso, quando aplicável. */
type ElementFrame = {
  tagName: string;
  resourceContext?: ResourceContext;
};

/** Elementos HTML sem etiqueta de fecho que não devem entrar na pilha. */
const VOID_HTML_TAGS = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

/** Extrai links PDF HTTPS que pertencem ao mesmo domínio da página de origem. */
export function parseSameOriginPdfLinks(
  html: string,
  pageUrl: string,
): PdfReference[] {
  const page = new URL(pageUrl);
  const documents = new Map<string, PdfReference>();
  const elementStack: ElementFrame[] = [];
  let currentAnchor: AnchorState | null = null;

  const parser = new Parser({
    /** Inicia a recolha do destino e do texto de cada âncora. */
    onopentag(name, attributes) {
      const frame: ElementFrame = { tagName: name };
      if (isResourceContainer(name, attributes.class)) {
        frame.resourceContext = {
          pdfUrls: new Set<string>(),
          licenseUrls: new Set<string>(),
        };
      }
      if (!VOID_HTML_TAGS.has(name)) {
        elementStack.push(frame);
      }

      if (name === "a") {
        const relationTokens = `${attributes.rel ?? ""} ${attributes.itemprop ?? ""}`
          .toLowerCase()
          .split(/\s+/);
        currentAnchor = {
          href: attributes.href,
          text: "",
          licenseUrl:
            attributes["data-license-url"] ?? attributes["data-license"],
          isLicenseLink:
            relationTokens.includes("license") ||
            relationTokens.includes("licenses"),
        };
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
      if (name === "a" && currentAnchor) {
        registerAnchor(
          currentAnchor,
          page,
          documents,
          elementStack,
        );
        currentAnchor = null;
      }

      let frameIndex = -1;
      for (let index = elementStack.length - 1; index >= 0; index -= 1) {
        if (elementStack[index]?.tagName === name) {
          frameIndex = index;
          break;
        }
      }
      if (frameIndex === -1) {
        return;
      }

      const closedFrames = elementStack.splice(frameIndex);
      for (const frame of closedFrames.reverse()) {
        applyResourceLicense(frame.resourceContext, documents);
      }
    },
  });

  parser.write(html);
  parser.end();

  return [...documents.values()];
}

/** Regista um PDF ou uma licença explicitamente ligada ao mesmo cartão. */
function registerAnchor(
  anchor: AnchorState,
  page: URL,
  documents: Map<string, PdfReference>,
  elementStack: ElementFrame[],
): void {
  if (!anchor.href) {
    return;
  }

  let linkUrl: URL;
  try {
    linkUrl = new URL(anchor.href, page);
  } catch {
    return;
  }

  const nearestContext = [...elementStack]
    .reverse()
    .find((frame) => frame.resourceContext)?.resourceContext;
  if (anchor.isLicenseLink) {
    if (
      nearestContext &&
      linkUrl.protocol === "https:" &&
      isOpenLicenseUrl(linkUrl.href)
    ) {
      nearestContext.licenseUrls.add(linkUrl.href);
    }
    return;
  }

  if (
    linkUrl.protocol !== "https:" ||
    linkUrl.origin !== page.origin ||
    !linkUrl.pathname.toLowerCase().endsWith(".pdf")
  ) {
    return;
  }

  const filename = linkUrl.pathname.split("/").pop() ?? "document.pdf";
  const title =
    anchor.text.replace(/\s+/g, " ").trim() ||
    filename.replace(/[_-]+/g, " ").replace(/\.pdf$/i, "");
  const document = documents.get(linkUrl.href) ?? {
    title: title.slice(0, 255),
    url: linkUrl.href,
    mimeType: "application/pdf" as const,
  };
  const licenseUrl = anchor.licenseUrl;
  if (licenseUrl && isOpenLicenseUrl(licenseUrl)) {
    document.licenseUrl = new URL(licenseUrl).href;
  }
  documents.set(linkUrl.href, document);
  nearestContext?.pdfUrls.add(linkUrl.href);
}

/** Aplica a licença apenas quando um cartão contém um único PDF e licença. */
function applyResourceLicense(
  context: ResourceContext | undefined,
  documents: Map<string, PdfReference>,
): void {
  if (context?.pdfUrls.size !== 1 || context.licenseUrls.size !== 1) {
    return;
  }

  const [pdfUrl] = context.pdfUrls;
  const [licenseUrl] = context.licenseUrls;
  const document = pdfUrl ? documents.get(pdfUrl) : undefined;
  if (document && licenseUrl && !document.licenseUrl) {
    document.licenseUrl = licenseUrl;
  }
}

/** Identifica cartões de conteúdo onde uma licença pode aplicar a um PDF. */
function isResourceContainer(
  tagName: string,
  className: string | undefined,
): boolean {
  if (tagName === "article" || tagName === "li") {
    return true;
  }

  if (tagName !== "div" || !className) {
    return false;
  }

  return className.split(/\s+/).some((classToken) =>
    /^(resource|document|material|card|item)(-(card|item|row|entry|block|teaser))?$|^(views-row|node(?:-article)?)$/i.test(
      classToken,
    ),
  );
}
