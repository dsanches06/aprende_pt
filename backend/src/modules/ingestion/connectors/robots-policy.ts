import robotsParser from "robots-parser";

/** Identificador enviado aos sites ao consultar regras e páginas. */
const USER_AGENT = "AprendePTResourceCatalog/0.1";

/** Limite de tamanho aceite para páginas HTML e ficheiros robots.txt. */
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

/** Tempo máximo de espera para cada pedido HTTP. */
const REQUEST_TIMEOUT_MS = 15_000;

/** Maior intervalo que o temporizador do Node.js consegue representar em milissegundos. */
const MAX_CRAWL_DELAY_MS = 2_147_483_647;

/** Obtém uma página HTTPS apenas quando robots.txt permite a consulta. */
export async function fetchRobotsAllowedHtmlPage(
  pageUrl: string,
  fetchPage: typeof fetch = fetch,
): Promise<string> {
  const page = new URL(pageUrl);
  if (page.protocol !== "https:") {
    throw new Error("Os conectores só podem consultar páginas HTTPS.");
  }

  const robotsUrl = new URL("/robots.txt", page.origin);
  const robotsResponse = await fetchPage(robotsUrl, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!robotsResponse.ok) {
    throw new Error(
      `Não foi possível confirmar as regras robots.txt de ${page.host} (HTTP ${robotsResponse.status}).`,
    );
  }

  const robotsText = await readLimitedResponseText(robotsResponse);
  const rules = robotsParser(robotsUrl.href, robotsText);

  if (rules.isAllowed(page.href, USER_AGENT) !== true) {
    throw new Error(`robots.txt não permite consultar ${page.pathname}.`);
  }

  const crawlDelaySeconds = rules.getCrawlDelay(USER_AGENT) ?? 0;
  if (!Number.isFinite(crawlDelaySeconds) || crawlDelaySeconds < 0) {
    throw new Error("robots.txt contém um Crawl-delay inválido.");
  }
  if (crawlDelaySeconds * 1000 > MAX_CRAWL_DELAY_MS) {
    throw new Error("robots.txt contém um Crawl-delay demasiado elevado.");
  }
  if (crawlDelaySeconds > 0) {
    await wait(crawlDelaySeconds * 1000);
  }

  const pageResponse = await fetchPage(page.href, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!pageResponse.ok) {
    throw new Error(`A página respondeu com HTTP ${pageResponse.status}.`);
  }

  const finalUrl = new URL(pageResponse.url || page.href);
  if (finalUrl.origin !== page.origin) {
    throw new Error("A página redirecionou para um domínio não autorizado.");
  }

  const contentType = pageResponse.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("text/html")) {
    throw new Error("A resposta da fonte não é uma página HTML.");
  }

  return readLimitedResponseText(pageResponse);
}

/** Lê texto HTTP até ao limite de tamanho definido para a ingestão. */
async function readLimitedResponseText(response: Response): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_RESPONSE_BYTES) {
    throw new Error("A resposta excede o limite de tamanho permitido.");
  }

  const text = await response.text();
  if (Buffer.byteLength(text, "utf8") > MAX_RESPONSE_BYTES) {
    throw new Error("A resposta excede o limite de tamanho permitido.");
  }

  return text;
}

/** Aguarda o intervalo de rastreio definido pela fonte. */
function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
