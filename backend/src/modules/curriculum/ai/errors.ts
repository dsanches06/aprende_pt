/** Erro de configuração que não deve provocar fallback para outro modelo. */
export class AIConfigurationError extends Error {
  /** Identificador estável usado por comandos e testes. */
  readonly code = "AI_CONFIGURATION_ERROR";

  /** Cria um erro por falta de configuração do fornecedor. */
  constructor(message: string) {
    super(message);
    this.name = "AIConfigurationError";
  }
}

/** Erro de fornecedor com indicação explícita de possibilidade de fallback. */
export class AIProviderError extends Error {
  /** Identificador estável usado pelo pipeline. */
  readonly code = "AI_PROVIDER_ERROR";

  /** Indica se é seguro tentar outro modelo ou fornecedor. */
  readonly retryable: boolean;

  /** Cria um erro de fornecedor preservando a causa original. */
  constructor(
    message: string,
    cause: unknown,
    options: { retryable?: boolean } = {},
  ) {
    super(message, { cause });
    this.name = "AIProviderError";
    this.retryable = options.retryable ?? false;
  }
}

const RETRYABLE_STATUS_CODES = new Set([408, 429, 500, 502, 503, 504]);
const RETRYABLE_ERROR_CODES = new Set([
  "DEADLINE_EXCEEDED",
  "INTERNAL",
  "RESOURCE_EXHAUSTED",
  "UNAVAILABLE",
]);

/** Lê um campo de um objeto de erro sem assumir a forma do SDK. */
function errorField(error: unknown, key: string): unknown {
  if (typeof error !== "object" || error === null) {
    return undefined;
  }

  return (error as Record<string, unknown>)[key];
}

/** Reconhece falhas transitórias de quota, disponibilidade e rede. */
export function isRetryableProviderError(error: unknown): boolean {
  const cause = errorField(error, "cause");
  const response = errorField(error, "response");
  const causeResponse = errorField(cause, "response");
  const statuses = [
    errorField(error, "status"),
    errorField(cause, "status"),
    errorField(response, "status"),
    errorField(causeResponse, "status"),
  ];

  for (const status of statuses) {
    const numericStatus =
      typeof status === "number"
        ? status
        : typeof status === "string" && /^\d+$/.test(status)
          ? Number(status)
          : undefined;
    if (
      numericStatus !== undefined &&
      RETRYABLE_STATUS_CODES.has(numericStatus)
    ) {
      return true;
    }
  }

  const codes = [
    errorField(error, "code"),
    errorField(cause, "code"),
    errorField(errorField(cause, "error"), "status"),
  ];
  if (codes.some((code) => typeof code === "string" && RETRYABLE_ERROR_CODES.has(code))) {
    return true;
  }

  const errorMessage = errorField(error, "message");
  const causeMessage = errorField(cause, "message");
  const message = `${String(errorMessage ?? "")} ${String(causeMessage ?? "")}`.toLowerCase();
  return /rate limit|resource_exhausted|temporarily unavailable|high demand|tokens? per minute|context length/.test(
    message,
  );
}
