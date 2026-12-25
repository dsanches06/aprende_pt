/** URL base da API, configurável por ambiente e apontada localmente ao backend. */
const API_BASE_URL = (
  import.meta.env.VITE_API_URL?.trim() || "http://localhost:3000"
).replace(/\/+$/, "");

/** Opções partilhadas pelos pedidos HTTP autenticados e públicos. */
type ApiRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH";
  token?: string;
  body?: unknown;
  signal?: AbortSignal;
};

type ApiStreamRequestOptions = {
  token: string;
  body: unknown;
  signal?: AbortSignal;
};

type ApiStreamHandlers = {
  onChunk: (text: string) => void;
  onReset: () => void;
};

/** Erro HTTP com o estado e código devolvidos pela API, quando disponíveis. */
export class ApiError extends Error {
  /** Código estável do erro devolvido pelo backend. */
  readonly code: string | null;

  /** Estado HTTP devolvido pela API. */
  readonly status: number;

  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Confirma que um valor JSON é um objeto simples antes de ler propriedades. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Converte uma resposta HTTP num erro tipado usando a mensagem do backend. */
function createApiError(payload: unknown, status: number): ApiError {
  const error = isRecord(payload) ? payload.error : undefined;
  const errorRecord = isRecord(error) ? error : undefined;
  const message =
    typeof errorRecord?.message === "string"
      ? errorRecord.message
      : `O pedido à API falhou (HTTP ${status}).`;
  const code =
    typeof errorRecord?.code === "string" ? errorRecord.code : null;

  return new ApiError(message, status, code);
}

async function readApiResponse<T>(response: Response): Promise<T> {
  const responseText = await response.text();
  let payload: unknown;

  if (responseText.length > 0) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      throw new ApiError(
        `A API devolveu uma resposta inválida (HTTP ${response.status}).`,
        response.status,
      );
    }
  }

  if (!response.ok) {
    throw createApiError(payload, response.status);
  }

  if (!isRecord(payload) || !("data" in payload)) {
    throw new ApiError(
      "A resposta da API não contém o campo esperado.",
      response.status,
    );
  }

  return payload.data as T;
}

/** Envia um pedido JSON e devolve o campo `data` validado pelo backend. */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  /** Indica se o pedido inclui um corpo que deve ser serializado como JSON. */
  const hasBody = options.body !== undefined;
  /** Cabeçalhos comuns, com autenticação Bearer apenas quando fornecida. */
  const headers: Record<string, string> = {
    Accept: "application/json",
    ...(hasBody ? { "Content-Type": "application/json" } : {}),
    ...(options.token
      ? { Authorization: `Bearer ${options.token}` }
      : {}),
  };

  /** Resposta HTTP recebida do servidor da API. */
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: hasBody ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });
  return readApiResponse<T>(response);
}

/** Envia um formulário multipart autenticado sem alterar o seu boundary. */
export async function apiMultipartRequest<T>(
  path: string,
  token: string,
  body: FormData,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token}`,
    },
    body,
  });

  return readApiResponse<T>(response);
}

/** Envia um pedido autenticado e processa eventos SSE de uma resposta textual. */
export async function apiStreamRequest(
  path: string,
  options: ApiStreamRequestOptions,
  handlers: ApiStreamHandlers,
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: "POST",
    headers: {
      Accept: "text/event-stream",
      "Content-Type": "application/json",
      Authorization: `Bearer ${options.token}`,
    },
    body: JSON.stringify(options.body),
    signal: options.signal,
  });

  if (!response.ok) {
    const responseText = await response.text();
    let payload: unknown;
    if (responseText) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        throw new ApiError(
          `A API devolveu uma resposta inválida (HTTP ${response.status}).`,
          response.status,
        );
      }
    }
    throw createApiError(payload, response.status);
  }

  if (!response.body) {
    throw new ApiError(
      "A API não iniciou o stream de respostas.",
      response.status,
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "";
  let eventData = "";
  let completed = false;

  function dispatchEvent() {
    if (!eventName) return;

    let payload: unknown;
    if (eventData) {
      try {
        payload = JSON.parse(eventData);
      } catch {
        throw new ApiError(
          "A API enviou um evento inválido no stream.",
          response.status,
        );
      }
    }

    if (eventName === "chunk") {
      if (!isRecord(payload) || typeof payload.text !== "string") {
        throw new ApiError(
          "A API enviou um fragmento inválido no stream.",
          response.status,
        );
      }
      handlers.onChunk(payload.text);
    } else if (eventName === "reset") {
      handlers.onReset();
    } else if (eventName === "done") {
      completed = true;
    } else if (eventName === "error") {
      const error = isRecord(payload) ? payload : undefined;
      throw new ApiError(
        typeof error?.message === "string"
          ? error.message
          : "A IA não conseguiu completar a resposta.",
        502,
        typeof error?.code === "string" ? error.code : null,
      );
    }

    eventName = "";
    eventData = "";
  }

  function processLine(line: string) {
    const normalizedLine = line.endsWith("\r") ? line.slice(0, -1) : line;
    if (!normalizedLine) {
      dispatchEvent();
    } else if (normalizedLine.startsWith("event:")) {
      eventName = normalizedLine.slice("event:".length).trim();
    } else if (normalizedLine.startsWith("data:")) {
      eventData += `${eventData ? "\n" : ""}${normalizedLine
        .slice("data:".length)
        .trimStart()}`;
    }
  }

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) processLine(line);
    }

    buffer += decoder.decode();
    if (buffer) processLine(buffer);
    dispatchEvent();
  } finally {
    reader.releaseLock();
  }

  if (!completed) {
    throw new ApiError(
      "O stream terminou antes de a IA concluir a resposta.",
      response.status,
    );
  }
}
