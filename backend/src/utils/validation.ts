/** Valida valores reutilizados na leitura de pedidos HTTP. */

/** Confirma que um valor não nulo é um objeto e não um array. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Confirma que um valor é um inteiro seguro maior do que zero. */
export function isPositiveSafeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

/** Converte um parâmetro textual num identificador inteiro positivo seguro. */
export function parsePositiveId(value: string): number | undefined {
  /** Valor numérico convertido a partir do parâmetro recebido. */
  const id = Number(value);
  return isPositiveSafeInteger(id) ? id : undefined;
}
