import Groq from "groq-sdk";
import type {
  CurriculumAIProvider,
  JsonGenerationRequest,
  JsonGenerationResponse,
  TextGenerationChunkHandler,
  TextGenerationRequest,
} from "./ai-provider.js";
import { AIConfigurationError, AIProviderError, isRetryableProviderError } from "./errors.js";

/** Cliente Groq injetável nos testes sem chamadas externas. */
type GroqClient = {
  chat: {
    completions: {
      create(request: {
        model: string;
        messages: Array<{ role: "system" | "user"; content: string }>;
        temperature: number;
        max_tokens: number;
        response_format: { type: "json_object" };
      }): Promise<{
        choices: Array<{ message?: { content?: string | null } }>;
      }>;
      createStream?(request: {
        model: string;
        messages: Array<{ role: "system" | "user"; content: string }>;
        temperature: number;
        max_tokens: number;
        stream: true;
      }): Promise<
        AsyncIterable<{
          choices: Array<{ delta: { content?: string | null } }>;
        }>
      >;
    };
  };
};

/** Opções para o fornecedor alternativo Groq. */
export type GroqProviderOptions = {
  apiKey: string;
  model: string;
  client?: GroqClient;
};

/** Gera respostas JSON com Groq para fallback do Gemini. */
export class GroqProvider implements CurriculumAIProvider {
  /** Nome público do fornecedor para registo e mensagens de erro. */
  readonly name = "Groq";
  /** Modelo configurado para este fornecedor. */
  readonly model: string;
  /** Cliente usado para enviar pedidos ao serviço Groq. */
  private readonly client: GroqClient;

  /** Cria o cliente Groq e valida a chave de acesso. */
  constructor(options: GroqProviderOptions) {
    if (!options.apiKey) {
      throw new AIConfigurationError("GROQ_API_KEY não está configurada.");
    }

    this.model = options.model;
    if (options.client) {
      this.client = options.client;
    } else {
      /** Cliente oficial criado quando não é injetado um substituto. */
      const sdkClient = new Groq({ apiKey: options.apiKey });
      this.client = {
        chat: {
          completions: {
            async create(request) {
              /** Resposta produzida pelo cliente oficial Groq. */
              const response =
                await sdkClient.chat.completions.create(request);
              return {
                choices: response.choices.map((choice) => ({
                  message: { content: choice.message.content },
                })),
              };
            },
            async createStream(request) {
              return sdkClient.chat.completions.create(request);
            },
          },
        },
      };
    }
  }

  /** Solicita JSON ao modelo e classifica falhas transitórias para o fallback. */
  async generateJson(
    request: JsonGenerationRequest,
  ): Promise<JsonGenerationResponse> {
    try {
      /** Resposta bruta recebida do cliente Groq. */
      const response = await this.client.chat.completions.create({
        model: this.model,
        messages: [
          { role: "system", content: request.systemPrompt },
          { role: "user", content: request.userPrompt },
        ],
        temperature: request.temperature,
        max_tokens: request.maxTokens,
        response_format: { type: "json_object" },
      });
      /** Texto JSON devolvido pelo modelo, ou string vazia sem conteúdo. */
      const text = response.choices[0]?.message?.content ?? "";

      if (!text.trim()) {
        throw new AIProviderError(
          `Groq ${this.model} devolveu uma resposta vazia.`,
          new Error("Resposta vazia."),
          { retryable: true },
        );
      }

      return { text, model: this.model };
    } catch (error) {
      if (error instanceof AIProviderError) {
        throw error;
      }

      throw new AIProviderError(
        `Falha ao chamar o modelo Groq ${this.model}.`,
        error,
        { retryable: isRetryableProviderError(error) },
      );
    }
  }

  /** Transmite os fragmentos de texto devolvidos pelo stream do Groq. */
  async streamText(
    request: TextGenerationRequest,
    onChunk: TextGenerationChunkHandler,
  ): Promise<void> {
    const createStream = this.client.chat.completions.createStream;
    if (!createStream) {
      throw new AIProviderError(
        "O cliente Groq não suporta respostas em streaming.",
        new Error("Método createStream indisponível."),
      );
    }

    let hasText = false;
    try {
      const stream = await createStream({
        model: this.model,
        messages: [
          { role: "system", content: request.systemPrompt },
          { role: "user", content: request.userPrompt },
        ],
        temperature: request.temperature,
        max_tokens: request.maxTokens,
        stream: true,
      });

      for await (const chunk of stream) {
        const text = chunk.choices[0]?.delta.content ?? "";
        if (!text) continue;
        if (text.trim()) hasText = true;
        await onChunk(text);
      }

      if (!hasText) {
        throw new AIProviderError(
          `Groq ${this.model} devolveu uma resposta vazia.`,
          new Error("Resposta vazia."),
          { retryable: true },
        );
      }
    } catch (error) {
      if (error instanceof AIProviderError) throw error;
      throw new AIProviderError(
        `Falha ao transmitir a resposta do Groq ${this.model}.`,
        error,
        { retryable: isRetryableProviderError(error) },
      );
    }
  }
}
