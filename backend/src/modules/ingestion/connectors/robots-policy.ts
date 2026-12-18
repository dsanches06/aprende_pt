import robotsParser from "robots-parser";

/** Identificador enviado aos sites ao consultar regras e recursos. */
const USER_AGENT = "AprendePTResourceCatalog/0.1";

/** Limite de tamanho aceite para páginas HTML e ficheiros robots.txt. */
const MAX_TEXT_RESPONSE_BYTES = 2 * 1024 * 1024;

/** Limite de tamanho aceite para cada PDF transferido temporariamente. */
const MAX_PDF_BYTES = 25 * 1024 * 1024;

/** Tempo máximo de espera para cada pedido HTTP. */
const REQUEST_TIMEOUT_MS = 15_000;

/** Maior intervalo que o temporizador do Node.js consegue representar em milissegundos. */
const MAX_CRAWL_DELAY_MS = 2_147_483_647;

/** Cliente que valida robots.txt e limita os pedidos à origem da fonte. */
export type RobotsAwareSourceClient = {
  fetchHtml(url: string): Promise<string>;
  fetchPdf(url: string): Promise<Uint8Array>;
};

/** Cria um cliente que só lê URLs HTTPS permitidos pelo robots.txt da fonte. */
export async function createRobotsAwareSourceClient(
  sourceUrl: string,
  fetchResource: typeof fetch = fetch,
): Promise<RobotsAwareSourceClient> {
  const source = new URL(sourceUrl);
  if (source.protocol !== "https:") {
    throw new Error("Os conectores só podem consultar fontes HTTPS.");
  }

  const robotsUrl = new URL("/robots.txt", source.origin);
  const robotsResponse = await fetchResource(robotsUrl, {
    headers: { "User-Agent": USER_AGENT },
    redirect: "error",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!robotsResponse.ok) {
    throw new Error(
      `Não foi possível confirmar as regras robots.txt de ${source.host} (HTTP ${robotsResponse.status}).`,
    );
  }

  const rules = robotsParser(
    robotsUrl.href,
    await readLimitedResponseText(robotsResponse),
  );
  const crawlDelaySeconds = rules.getCrawlDelay(USER_AGENT) ?? 0;
  if (!Number.isFinite(crawlDelaySeconds) || crawlDelaySeconds < 0) {
    throw new Error("robots.txt contém um Crawl-delay inválido.");
  }
  if (crawlDelaySeconds * 1000 > MAX_CRAWL_DELAY_MS) {
    throw new Error("robots.txt contém um Crawl-delay demasiado elevado.");
  }

  let lastRequestAt: number | undefined;

  /** Obtém um recurso HTTPS permitido e valida a resposta antes de a devolver. */
  async function fetchAllowedResponse(url: string): Promise<Response> {
    const target = new URL(url);
    if (target.protocol !== "https:" || target.origin !== source.origin) {
      throw new Error("O recurso pertence a uma origem não autorizada.");
    }
    if (rules.isAllowed(target.href, USER_AGENT) !== true) {
      throw new Error(`robots.txt não permite consultar ${target.pathname}.`);
    }

    const waitMilliseconds =
      crawlDelaySeconds * 1000 -
      (lastRequestAt === undefined ? 0 : Date.now() - lastRequestAt);
    if (waitMilliseconds > 0) {
      await wait(waitMilliseconds);
    }

    const response = await fetchResource(target.href, {
      headers: { "User-Agent": USER_AGENT },
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`O recurso respondeu com HTTP ${response.status}.`);
    }
    const finalUrl = new URL(response.url || target.href);
    if (finalUrl.origin !== source.origin) {
      throw new Error("O recurso redirecionou para um domínio não autorizado.");
    }

    lastRequestAt = Date.now();
    return response;
  }

  return {
    /** Obtém HTML permitido e limita a quantidade de texto lida. */
    async fetchHtml(url) {
      const response = await fetchAllowedResponse(url);
      const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
      if (!contentType.includes("text/html")) {
        throw new Error("A resposta da fonte não é uma página HTML.");
      }

      return readLimitedResponseText(response);
    },

    /** Obtém um PDF permitido, valida o formato e limita o tamanho transferido. */
    async fetchPdf(url) {
      const response = await fetchAllowedResponse(url);
      const contentLength = Number(response.headers.get("content-length") ?? 0);
      if (contentLength > MAX_PDF_BYTES) {
        throw new Error("O PDF excede o limite de tamanho permitido.");
      }

      const bytes = await readLimitedPdfBytes(response);
      if (!hasPdfSignature(bytes)) {
        throw new Error("A resposta do recurso não contém um PDF válido.");
      }

      return bytes;
    },
  };
}

/** Obtém uma página HTTPS apenas quando robots.txt permite a consulta. */
export async function fetchRobotsAllowedHtmlPage(
  pageUrl: string,
  fetchResource: typeof fetch = fetch,
): Promise<string> {
  const sourceClient = await createRobotsAwareSourceClient(
    pageUrl,
    fetchResource,
  );
  return sourceClient.fetchHtml(pageUrl);
}

/** Lê texto HTTP até ao limite de tamanho definido para a ingestão. */
async function readLimitedResponseText(response: Response): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length") ?? 0);
  if (declaredLength > MAX_TEXT_RESPONSE_BYTES) {
    throw new Error("A resposta excede o limite de tamanho permitido.");
  }

  const text = await response.text();
  if (Buffer.byteLength(text, "utf8") > MAX_TEXT_RESPONSE_BYTES) {
    throw new Error("A resposta excede o limite de tamanho permitido.");
  }

  return text;
}

/** Lê o corpo do PDF em blocos e interrompe a transferência ao exceder o limite. */
async function readLimitedPdfBytes(response: Response): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("A resposta do PDF não contém um corpo transferível.");
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }

      totalBytes += value.byteLength;
      if (totalBytes > MAX_PDF_BYTES) {
        await reader.cancel();
        throw new Error("O PDF excede o limite de tamanho permitido.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return bytes;
}

/** Confirma a assinatura inicial de um ficheiro PDF. */
function hasPdfSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 5 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  );
}

/** Aguarda o intervalo de rastreio definido pela fonte. */
function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
