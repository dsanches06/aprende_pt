/** Parâmetros comuns para pedir uma resposta JSON a um modelo. */
export type TextGenerationRequest = {
  systemPrompt: string;
  userPrompt: string;
  temperature: number;
  maxTokens: number;
};

export type JsonGenerationRequest = TextGenerationRequest;

export type TextGenerationChunkHandler = (
  chunk: string,
) => void | Promise<void>;

export interface StreamingTextGenerationProvider {
  name: string;
  model: string;

  streamText(
    request: TextGenerationRequest,
    onChunk: TextGenerationChunkHandler,
  ): Promise<void>;
}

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

export type CurriculumAIProvider = JsonGenerationProvider &
  StreamingTextGenerationProvider;
