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
  /** Corpo JSON recebido, ou valor indefinido quando a resposta está vazia. */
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
