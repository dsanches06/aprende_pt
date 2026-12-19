import Groq from "groq-sdk";
import type {
  JsonGenerationProvider,
  JsonGenerationRequest,
  JsonGenerationResponse,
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
export class GroqProvider implements JsonGenerationProvider {
  readonly name = "Groq";
  readonly model: string;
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
      const sdkClient = new Groq({ apiKey: options.apiKey });
      this.client = {
        chat: {
          completions: {
            async create(request) {
              const response =
                await sdkClient.chat.completions.create(request);
              return {
                choices: response.choices.map((choice) => ({
                  message: { content: choice.message.content },
                })),
              };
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
}
