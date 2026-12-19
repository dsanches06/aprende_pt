import { GoogleGenAI } from "@google/genai";
import type {
  JsonGenerationProvider,
  JsonGenerationRequest,
  JsonGenerationResponse,
} from "./ai-provider.js";
import { AIConfigurationError, AIProviderError, isRetryableProviderError } from "./errors.js";

/** Formato mínimo do cliente Gemini, injetável nos testes sem chamadas externas. */
type GeminiClient = {
  models: {
    generateContent(request: GeminiGenerateContentRequest): Promise<{ text?: string }>;
  };
};

/** Pedido Gemini limitado ao formato JSON usado pelo gerador curricular. */
type GeminiGenerateContentRequest = {
  model: string;
  contents: string;
  config: {
    responseMimeType: "application/json";
    temperature?: number;
    maxOutputTokens: number;
  };
};

/** Configuração do Gemini e do modelo alternativo. */
export type GeminiProviderOptions = {
  apiKey: string;
  model: string;
  fallbackModel?: string;
  client?: GeminiClient;
};

/** Indica se o modelo Gemini suporta o parâmetro temperature. */
function supportsTemperature(model: string): boolean {
  const version = /^gemini-(\d+)(?:\.(\d+))?/.exec(model);
  if (!version) {
    return true;
  }

  const major = Number(version[1]);
  const minor = Number(version[2] ?? 0);
  return major < 3 || (major === 3 && minor < 6);
}

/** Cliente Gemini com fallback entre modelos antes de passar ao próximo fornecedor. */
export class GeminiProvider implements JsonGenerationProvider {
  readonly name = "Gemini";
  readonly model: string;
  private readonly models: string[];
  private readonly client: GeminiClient;

  /** Cria o fornecedor Gemini e valida a chave antes de qualquer pedido. */
  constructor(options: GeminiProviderOptions) {
    if (!options.apiKey) {
      throw new AIConfigurationError("GEMINI_API_KEY não está configurada.");
    }

    this.model = options.model;
    this.models = [...new Set([options.model, options.fallbackModel].filter(
      (model): model is string => Boolean(model),
    ))];
    if (options.client) {
      this.client = options.client;
    } else {
      const sdkClient = new GoogleGenAI({ apiKey: options.apiKey });
      this.client = {
        models: {
          async generateContent(request) {
            const response = await sdkClient.models.generateContent(request);
            return { text: response.text };
          },
        },
      };
    }
  }

  /** Gera JSON e tenta o modelo alternativo em erros transitórios, incluindo HTTP 503. */
  async generateJson(
    request: JsonGenerationRequest,
  ): Promise<JsonGenerationResponse> {
    for (const [index, model] of this.models.entries()) {
      try {
        const config: GeminiGenerateContentRequest["config"] = {
          responseMimeType: "application/json",
          maxOutputTokens: request.maxTokens,
          ...(supportsTemperature(model)
            ? { temperature: request.temperature }
            : {}),
        };
        const response = await this.client.models.generateContent({
          model,
          contents: `${request.systemPrompt}\n\n${request.userPrompt}`,
          config,
        });
        const text = response.text ?? "";

        if (!text.trim()) {
          throw new AIProviderError(
            `Gemini ${model} devolveu uma resposta vazia.`,
            new Error("Resposta vazia."),
            { retryable: true },
          );
        }

        if (index > 0) {
          console.warn(`Fallback Gemini utilizado: ${model}.`);
        }
        return { text, model };
      } catch (error) {
        const nextModel = this.models[index + 1];
        const retryable =
          error instanceof AIProviderError
            ? error.retryable
            : isRetryableProviderError(error);
        if (!nextModel || !retryable) {
          throw error instanceof AIProviderError
            ? error
            : new AIProviderError(
                `Falha ao chamar o modelo Gemini ${model}.`,
                error,
                { retryable },
              );
        }

        console.warn(
          `Falha transitória no Gemini ${model}; a tentar o modelo alternativo ${nextModel}.`,
        );
      }
    }

    throw new AIProviderError(
      "Não há modelos Gemini configurados.",
      new Error("Lista de modelos vazia."),
    );
  }
}
