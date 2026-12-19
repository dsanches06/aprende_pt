/** Parâmetros comuns para pedir uma resposta JSON a um modelo. */
export type JsonGenerationRequest = {
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
};

/** Resposta JSON e modelo que a produziu. */
export type JsonGenerationResponse = {
  text: string;
  model: string;
};

/** Interface comum aos fornecedores de geração curricular. */
export interface JsonGenerationProvider {
  name: string;
  model: string;

  /** Gera uma resposta JSON para o pedido indicado. */
  generateJson(
    request: JsonGenerationRequest,
  ): Promise<JsonGenerationResponse>;
}
